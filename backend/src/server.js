import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initSchema, seedDatabaseIfEmpty, hashPassword, verifyPassword } from './db.js';
import {
  BLOOD_COMPATIBILITY,
  checkDonorEligibility,
  evaluateCandidatesForRequest,
  runMatchingWave,
  expandProgressiveSearch,
  escalateRequest,
} from './matchingEngine.js';

initSchema();
seedDatabaseIfEmpty();

const PORT = Number(process.env.PORT || 8080);
const TOKEN_SECRET = process.env.BLOODLINK_SECRET || 'bloodlink-srg-d13-secret-2026';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStaticFrontend(reqPath, res) {
  if (!fs.existsSync(frontendDistDir)) {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      '<html><body style="font-family:sans-serif;padding:40px;background:#0b1120;color:#fff;">' +
        '<h2>BloodLink UI bundle not built yet</h2>' +
        '<p>Run <code>npm run setup</code> (or <code>npm run build</code>) and refresh this page.</p>' +
        '</body></html>'
    );
    return true;
  }
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  let filePath = path.join(frontendDistDir, cleanPath);
  if (!filePath.startsWith(frontendDistDir)) return false;

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(frontendDistDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) return false;

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const user = db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name, created_at FROM users WHERE id = ?').get(decoded.userId);
  if (!user || !user.is_active) return null;
  return user;
}

function buildUserResponse(user) {
  let donorProfile = null;
  if (user.role === 'DONOR') {
    const dp = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(user.id);
    if (dp) {
      donorProfile = { ...dp, eligibilityDetails: checkDonorEligibility(dp) };
    }
  }
  return { ...user, donorProfile };
}

function enrichRequest(reqRow) {
  const requester = db
    .prepare('SELECT id, full_name, email, phone, hospital_name FROM users WHERE id = ?')
    .get(reqRow.requester_id);

  const notifications = db
    .prepare(`
      SELECT mn.*, dp.blood_group, dp.latitude, dp.longitude, dp.address, dp.total_donations,
             u.full_name AS donor_name, u.phone AS donor_phone, u.city AS donor_city
      FROM match_notifications mn
      JOIN donor_profiles dp ON dp.id = mn.donor_id
      JOIN users u ON u.id = dp.user_id
      WHERE mn.request_id = ?
      ORDER BY mn.priority_score DESC
    `)
    .all(reqRow.id)
    .map((n) => ({
      ...n,
      scoreBreakdown: JSON.parse(n.score_breakdown_json || '{}'),
    }));

  const donations = db
    .prepare(`
      SELECT d.*, u.full_name AS donor_name, u.phone AS donor_phone, dp.blood_group
      FROM donations d
      JOIN donor_profiles dp ON dp.id = d.donor_id
      JOIN users u ON u.id = dp.user_id
      WHERE d.request_id = ?
      ORDER BY d.scheduled_at DESC
    `)
    .all(reqRow.id);

  const escalation = db.prepare('SELECT * FROM escalations WHERE request_id = ?').get(reqRow.id) || null;
  const logs = db
    .prepare('SELECT * FROM activity_logs WHERE request_id = ? ORDER BY id DESC LIMIT 20')
    .all(reqRow.id);

  return {
    ...reqRow,
    requester,
    notifications,
    donations,
    escalation,
    logs,
    compatibleBloodGroups: BLOOD_COMPATIBILITY[reqRow.blood_group] || [reqRow.blood_group],
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { status: 'UP', service: 'BloodLink API', engine: 'Node + SQLite' });
    }

    // AUTH: Register
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readBody(req);
      const {
        fullName,
        email,
        password,
        phone,
        role = 'DONOR',
        city = 'Gudlavalleru',
        hospitalName = null,
        bloodGroup = 'O+',
        latitude = 16.3547,
        longitude = 81.0454,
        address = 'Gudlavalleru, AP',
        age = 24,
        weightKg = 65,
        hemoglobinGDl = 13.5,
      } = body;

      if (!fullName || !email || !password || !phone) {
        return sendJson(res, 400, { error: 'fullName, email, password, and phone are required.' });
      }
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
      if (existing) {
        return sendJson(res, 409, { error: 'Email already registered.' });
      }
      const safeRole = ['DONOR', 'REQUESTER', 'ADMIN'].includes(role) ? role : 'DONOR';
      const userRes = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, phone, role, is_verified, city, hospital_name)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        `)
        .run(fullName, email.toLowerCase(), hashPassword(password), phone, safeRole, city, hospitalName);

      const userId = Number(userRes.lastInsertRowid);
      if (safeRole === 'DONOR') {
        db.prepare(`
          INSERT INTO donor_profiles (
            user_id, blood_group, latitude, longitude, address, is_available, is_eligible, age, weight_kg, hemoglobin_g_dl
          ) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, ?)
        `).run(userId, bloodGroup, Number(latitude), Number(longitude), address, Number(age), Number(weightKg), Number(hemoglobinGDl));
      }

      const user = db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name, created_at FROM users WHERE id = ?').get(userId);
      const token = signToken({ userId: user.id, role: user.role });
      return sendJson(res, 201, { token, user: buildUserResponse(user) });
    }

    // AUTH: Login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const { email, password } = await readBody(req);
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }
      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
      if (!row || !verifyPassword(password, row.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid credentials.' });
      }
      if (!row.is_active) {
        return sendJson(res, 403, { error: 'Account deactivated by administrator.' });
      }
      const { password_hash: _, ...safeUser } = row;
      const token = signToken({ userId: safeUser.id, role: safeUser.role });
      return sendJson(res, 200, { token, user: buildUserResponse(safeUser) });
    }

    // AUTH: One-click Demo Login by role (client presentation convenience)
    if (method === 'POST' && pathname === '/api/auth/demo-login') {
      const { role = 'ADMIN', email } = await readBody(req);
      const user = email
        ? db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name, created_at FROM users WHERE email = ?').get(email)
        : db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name, created_at FROM users WHERE role = ? ORDER BY id ASC LIMIT 1').get(role);
      if (!user) return sendJson(res, 404, { error: 'Demo account not found.' });
      const token = signToken({ userId: user.id, role: user.role });
      return sendJson(res, 200, { token, user: buildUserResponse(user) });
    }

    // AUTH: Current user
    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { user: buildUserResponse(user) });
    }

    // DASHBOARD OVERVIEW STATS
    if (method === 'GET' && pathname === '/api/dashboard/stats') {
      const totalDonors = db.prepare('SELECT COUNT(*) AS cnt FROM donor_profiles').get().cnt;
      const availableDonors = db.prepare('SELECT COUNT(*) AS cnt FROM donor_profiles WHERE is_available = 1 AND is_eligible = 1').get().cnt;
      const activeRequests = db
        .prepare(`SELECT COUNT(*) AS cnt FROM blood_requests WHERE status NOT IN ('FULFILLED', 'CANCELLED')`)
        .get().cnt;
      const escalatedCount = db
        .prepare(`SELECT COUNT(*) AS cnt FROM blood_requests WHERE status = 'ESCALATED'`)
        .get().cnt;
      const completedDonations = db
        .prepare(`SELECT COUNT(*) AS cnt FROM donations WHERE status = 'COMPLETED'`)
        .get().cnt;
      const notificationsSent = db.prepare('SELECT COUNT(*) AS cnt FROM match_notifications').get().cnt;
      const acceptedNotifications = db
        .prepare(`SELECT COUNT(*) AS cnt FROM match_notifications WHERE status = 'ACCEPTED'`)
        .get().cnt;

      const bloodGroupDistribution = db
        .prepare(`
          SELECT blood_group AS bloodGroup, COUNT(*) AS total,
                 SUM(CASE WHEN is_available = 1 AND is_eligible = 1 THEN 1 ELSE 0 END) AS ready
          FROM donor_profiles
          GROUP BY blood_group
          ORDER BY blood_group
        `)
        .all();

      const recentLogs = db
        .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 15')
        .all();

      return sendJson(res, 200, {
        totalDonors,
        availableDonors,
        activeRequests,
        escalatedCount,
        completedDonations,
        notificationsSent,
        acceptedNotifications,
        bloodGroupDistribution,
        recentLogs,
      });
    }

    // DONORS LIST (with optional bloodGroup filter & coordinates for distance preview)
    if (method === 'GET' && pathname === '/api/donors') {
      const donors = db
        .prepare(`
          SELECT dp.*, u.full_name, u.email, u.phone, u.city, u.is_active, u.is_verified
          FROM donor_profiles dp
          JOIN users u ON u.id = dp.user_id
          ORDER BY dp.total_donations DESC, dp.id ASC
        `)
        .all()
        .map((d) => ({ ...d, eligibilityDetails: checkDonorEligibility(d) }));
      return sendJson(res, 200, { donors });
    }

    // DONOR: Update own profile / availability / location / eligibility
    if (method === 'PUT' && pathname === '/api/donors/me') {
      const user = getAuthUser(req);
      if (!user || user.role !== 'DONOR') {
        return sendJson(res, 403, { error: 'Donor authentication required.' });
      }
      const body = await readBody(req);
      const current = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(user.id);
      if (!current) return sendJson(res, 404, { error: 'Donor profile not found.' });

      const bloodGroup = body.bloodGroup || current.blood_group;
      const latitude = body.latitude !== undefined ? Number(body.latitude) : current.latitude;
      const longitude = body.longitude !== undefined ? Number(body.longitude) : current.longitude;
      const address = body.address !== undefined ? body.address : current.address;
      const isAvailable = body.isAvailable !== undefined ? (body.isAvailable ? 1 : 0) : current.is_available;
      const isEligible = body.isEligible !== undefined ? (body.isEligible ? 1 : 0) : current.is_eligible;
      const age = body.age !== undefined ? Number(body.age) : current.age;
      const weightKg = body.weightKg !== undefined ? Number(body.weightKg) : current.weight_kg;
      const hemoglobinGDl = body.hemoglobinGDl !== undefined ? Number(body.hemoglobinGDl) : current.hemoglobin_g_dl;

      if (body.fullName || body.city || body.phone) {
        db.prepare('UPDATE users SET full_name = ?, city = ?, phone = ? WHERE id = ?').run(
          body.fullName || user.full_name,
          body.city || user.city,
          body.phone || user.phone,
          user.id
        );
      }

      db.prepare(`
        UPDATE donor_profiles
        SET blood_group = ?, latitude = ?, longitude = ?, address = ?,
            is_available = ?, is_eligible = ?, age = ?, weight_kg = ?, hemoglobin_g_dl = ?,
            updated_at = datetime('now')
        WHERE user_id = ?
      `).run(bloodGroup, latitude, longitude, address, isAvailable, isEligible, age, weightKg, hemoglobinGDl, user.id);

      const updatedUser = db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name, created_at FROM users WHERE id = ?').get(user.id);
      return sendJson(res, 200, { user: buildUserResponse(updatedUser) });
    }

    // DONOR: My notifications & donation history
    if (method === 'GET' && pathname === '/api/donors/me/inbox') {
      const user = getAuthUser(req);
      if (!user || user.role !== 'DONOR') {
        return sendJson(res, 403, { error: 'Donor authentication required.' });
      }
      const profile = db.prepare('SELECT * FROM donor_profiles WHERE user_id = ?').get(user.id);
      if (!profile) return sendJson(res, 404, { error: 'Donor profile not found.' });

      const notifications = db
        .prepare(`
          SELECT mn.*, br.patient_name, br.blood_group AS requested_blood_group, br.units_required,
                 br.urgency, br.hospital_name, br.location_name, br.contact_phone, br.status AS request_status,
                 br.current_radius_km, br.notes AS request_notes, br.created_at AS request_created_at
          FROM match_notifications mn
          JOIN blood_requests br ON br.id = mn.request_id
          WHERE mn.donor_id = ?
          ORDER BY mn.id DESC
        `)
        .all(profile.id)
        .map((n) => ({ ...n, scoreBreakdown: JSON.parse(n.score_breakdown_json || '{}') }));

      const donations = db
        .prepare(`
          SELECT d.*, br.patient_name, br.blood_group
          FROM donations d
          JOIN blood_requests br ON br.id = d.request_id
          WHERE d.donor_id = ?
          ORDER BY d.id DESC
        `)
        .all(profile.id);

      return sendJson(res, 200, {
        profile: { ...profile, eligibilityDetails: checkDonorEligibility(profile) },
        notifications,
        donations,
      });
    }

    // BLOOD REQUESTS: List all
    if (method === 'GET' && pathname === '/api/requests') {
      const rows = db.prepare('SELECT * FROM blood_requests ORDER BY id DESC').all();
      return sendJson(res, 200, { requests: rows.map(enrichRequest) });
    }

    // BLOOD REQUESTS: Create & immediately run 5km initial AI matching wave
    if (method === 'POST' && pathname === '/api/requests') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });

      const body = await readBody(req);
      const {
        patientName,
        bloodGroup,
        unitsRequired = 1,
        urgency = 'CRITICAL',
        hospitalName,
        locationName,
        latitude = 16.3547,
        longitude = 81.0454,
        contactPhone,
        notes = '',
      } = body;

      if (!patientName || !bloodGroup || !hospitalName) {
        return sendJson(res, 400, { error: 'patientName, bloodGroup, and hospitalName are required.' });
      }

      const safeUnits = Math.max(1, Number(unitsRequired) || 1);
      const safeLat = latitude !== '' && Number.isFinite(Number(latitude)) ? Number(latitude) : 16.3547;
      const safeLng = longitude !== '' && Number.isFinite(Number(longitude)) ? Number(longitude) : 81.0454;

      const reqRes = db
        .prepare(`
          INSERT INTO blood_requests (
            requester_id, patient_name, blood_group, units_required, urgency,
            hospital_name, location_name, latitude, longitude, contact_phone, notes,
            current_radius_km, status, is_verified
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5, 'SEARCHING_5KM', 1)
        `)
        .run(
          user.id,
          patientName,
          bloodGroup,
          safeUnits,
          urgency,
          hospitalName,
          locationName || hospitalName,
          safeLat,
          safeLng,
          contactPhone || user.phone,
          notes
        );

      const requestId = Number(reqRes.lastInsertRowid);
      db.prepare(`
        INSERT INTO activity_logs (request_id, actor_name, event_type, message)
        VALUES (?, ?, 'REQUEST_CREATED', ?)
      `).run(requestId, user.full_name, `Created ${urgency} emergency request for ${unitsRequired} unit(s) of ${bloodGroup} at ${hospitalName}.`);

      // Immediately execute intelligent matching wave at 5 km
      const matchResult = runMatchingWave(requestId, 5, 4, 'BloodLink AI Engine');
      const fullRequest = enrichRequest(db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId));
      const evaluation = evaluateCandidatesForRequest(requestId, 20);

      return sendJson(res, 201, {
        request: fullRequest,
        newlyNotified: matchResult.newlyNotified,
        candidates: evaluation.candidates,
      });
    }

    // BLOOD REQUEST: Candidate ranking / radar inspection
    const matchEvalMatch = pathname.match(/^\/api\/requests\/(\d+)\/candidates$/);
    if (method === 'GET' && matchEvalMatch) {
      const requestId = Number(matchEvalMatch[1]);
      const radiusKm = Number(url.searchParams.get('radiusKm') || 20);
      const evaluation = evaluateCandidatesForRequest(requestId, radiusKm);
      if (!evaluation) return sendJson(res, 404, { error: 'Request not found' });
      return sendJson(res, 200, {
        request: enrichRequest(evaluation.request),
        candidates: evaluation.candidates,
      });
    }

    // BLOOD REQUEST: Progressive search expansion (5 -> 10 -> 20 -> escalate)
    const expandMatch = pathname.match(/^\/api\/requests\/(\d+)\/expand$/);
    if (method === 'POST' && expandMatch) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const requestId = Number(expandMatch[1]);
      const out = expandProgressiveSearch(requestId, user.full_name);
      if (out.error && !out.request) return sendJson(res, 404, out);
      const updated = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
      const evaluation = evaluateCandidatesForRequest(requestId, 20);
      return sendJson(res, 200, {
        action: out.action,
        newlyNotified: out.newlyNotified || [],
        request: enrichRequest(updated),
        candidates: evaluation.candidates,
      });
    }

    // BLOOD REQUEST: Manual Escalation to Hospital Administrator
    const escalateMatch = pathname.match(/^\/api\/requests\/(\d+)\/escalate$/);
    if (method === 'POST' && escalateMatch) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const requestId = Number(escalateMatch[1]);
      const { reason } = await readBody(req);
      const escalated = escalateRequest(requestId, reason || `Manual escalation triggered by ${user.full_name}`, user.full_name);
      if (!escalated) return sendJson(res, 404, { error: 'Request not found' });
      return sendJson(res, 200, { request: enrichRequest(escalated) });
    }

    // NOTIFICATION: Donor Accept or Reject
    const notifRespondMatch = pathname.match(/^\/api\/notifications\/(\d+)\/respond$/);
    if (method === 'POST' && notifRespondMatch) {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const notifId = Number(notifRespondMatch[1]);
      const { decision, note = '' } = await readBody(req);
      if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
        return sendJson(res, 400, { error: 'decision must be ACCEPTED or REJECTED.' });
      }

      const notif = db.prepare('SELECT * FROM match_notifications WHERE id = ?').get(notifId);
      if (!notif) return sendJson(res, 404, { error: 'Notification not found.' });
      if (notif.status !== 'PENDING') {
        return sendJson(res, 409, { error: `Notification already ${notif.status.toLowerCase()}.` });
      }

      const donorProfile = db.prepare('SELECT * FROM donor_profiles WHERE id = ?').get(notif.donor_id);
      if (user.role === 'DONOR' && donorProfile.user_id !== user.id) {
        return sendJson(res, 403, { error: 'Cannot respond to another donor notification.' });
      }

      db.prepare(`
        UPDATE match_notifications
        SET status = ?, donor_note = ?, responded_at = datetime('now')
        WHERE id = ?
      `).run(decision, note, notifId);

      const request = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(notif.request_id);
      const donorUser = db.prepare('SELECT full_name FROM users WHERE id = ?').get(donorProfile.user_id);

      let createdDonation = null;
      if (decision === 'ACCEPTED') {
        const code = `BL-${Math.floor(1000 + Math.random() * 9000)}`;
        const existingDonation = db.prepare('SELECT id FROM donations WHERE notification_id = ?').get(notifId);
        if (!existingDonation) {
          const dRes = db
            .prepare(`
              INSERT INTO donations (request_id, donor_id, notification_id, hospital_name, units_donated, verification_code, status, notes)
              VALUES (?, ?, ?, ?, 1, ?, 'SCHEDULED', ?)
            `)
            .run(request.id, donorProfile.id, notifId, request.hospital_name, code, note || 'Donor en route to hospital');
          createdDonation = db.prepare('SELECT * FROM donations WHERE id = ?').get(Number(dRes.lastInsertRowid));
        }

        if (request.status !== 'FULFILLED') {
          db.prepare(`UPDATE blood_requests SET status = 'DONOR_ACCEPTED', updated_at = datetime('now') WHERE id = ?`).run(request.id);
        }
        db.prepare(`UPDATE escalations SET status = 'IN_REVIEW', admin_notes = 'Donor accepted; awaiting donation verification.' WHERE request_id = ? AND status = 'OPEN'`).run(request.id);

        db.prepare(`
          INSERT INTO activity_logs (request_id, actor_name, event_type, message)
          VALUES (?, ?, 'DONOR_ACCEPTED', ?)
        `).run(request.id, donorUser.full_name, `Accepted request #${request.id} (${request.blood_group}). Verification code: ${createdDonation?.verification_code || code}.`);
      } else {
        db.prepare(`
          INSERT INTO activity_logs (request_id, actor_name, event_type, message)
          VALUES (?, ?, 'DONOR_REJECTED', ?)
        `).run(request.id, donorUser.full_name, `Declined request #${request.id}${note ? `: ${note}` : '.'}`);
      }

      return sendJson(res, 200, {
        notification: db.prepare('SELECT * FROM match_notifications WHERE id = ?').get(notifId),
        donation: createdDonation,
        request: enrichRequest(db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(request.id)),
      });
    }

    // DONATIONS: List all
    if (method === 'GET' && pathname === '/api/donations') {
      const donations = db
        .prepare(`
          SELECT d.*, u.full_name AS donor_name, u.phone AS donor_phone, dp.blood_group,
                 br.patient_name, br.urgency, br.units_required, br.units_fulfilled
          FROM donations d
          JOIN donor_profiles dp ON dp.id = d.donor_id
          JOIN users u ON u.id = dp.user_id
          JOIN blood_requests br ON br.id = d.request_id
          ORDER BY d.id DESC
        `)
        .all();
      return sendJson(res, 200, { donations });
    }

    // ADMIN: Verify completed donation -> updates history, donor cooldown, and request fulfillment
    const verifyDonationMatch = pathname.match(/^\/api\/donations\/(\d+)\/verify$/);
    if (method === 'POST' && verifyDonationMatch) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'ADMIN') {
        return sendJson(res, 403, { error: 'Hospital Administrator privileges required.' });
      }
      const donationId = Number(verifyDonationMatch[1]);
      const donation = db.prepare('SELECT * FROM donations WHERE id = ?').get(donationId);
      if (!donation) return sendJson(res, 404, { error: 'Donation record not found.' });
      if (donation.status === 'COMPLETED') {
        return sendJson(res, 200, { donation, message: 'Already verified.' });
      }

      const { notes = 'Verified by Hospital Blood Bank Officer' } = await readBody(req);
      db.prepare(`
        UPDATE donations
        SET status = 'COMPLETED', verified_by_admin_id = ?, completed_at = datetime('now'), notes = ?
        WHERE id = ?
      `).run(user.id, notes, donationId);

      // Update donor profile history & start 90-day cooldown
      const todayIso = new Date().toISOString().slice(0, 10);
      db.prepare(`
        UPDATE donor_profiles
        SET total_donations = total_donations + 1,
            last_donation_date = ?,
            is_eligible = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(todayIso, donation.donor_id);

      // Update request fulfillment
      const reqRow = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(donation.request_id);
      const newFulfilled = reqRow.units_fulfilled + donation.units_donated;
      const newStatus = newFulfilled >= reqRow.units_required ? 'FULFILLED' : reqRow.status;

      db.prepare(`
        UPDATE blood_requests
        SET units_fulfilled = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(newFulfilled, newStatus, reqRow.id);

      if (newStatus === 'FULFILLED') {
        db.prepare(`
          UPDATE escalations
          SET status = 'RESOLVED', resolved_by = ?, resolved_at = datetime('now'), admin_notes = 'Fulfilled via verified donation.'
          WHERE request_id = ?
        `).run(user.id, reqRow.id);
      }

      db.prepare(`
        INSERT INTO activity_logs (request_id, actor_name, event_type, message)
        VALUES (?, ?, 'DONATION_VERIFIED', ?)
      `).run(reqRow.id, user.full_name, `Verified donation #${donationId} (${donation.verification_code}). Units fulfilled: ${newFulfilled}/${reqRow.units_required}.`);

      return sendJson(res, 200, {
        donation: db.prepare('SELECT * FROM donations WHERE id = ?').get(donationId),
        request: enrichRequest(db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(reqRow.id)),
      });
    }

    // ADMIN: Users list & toggle verify/active
    if (method === 'GET' && pathname === '/api/admin/users') {
      const user = getAuthUser(req);
      if (!user || user.role !== 'ADMIN') {
        return sendJson(res, 403, { error: 'Admin access required.' });
      }
      const users = db
        .prepare(`
          SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_verified, u.is_active, u.city, u.hospital_name, u.created_at,
                 dp.blood_group, dp.is_available, dp.is_eligible, dp.total_donations
          FROM users u
          LEFT JOIN donor_profiles dp ON dp.user_id = u.id
          ORDER BY u.id ASC
        `)
        .all();
      return sendJson(res, 200, { users });
    }

    const toggleUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/toggle$/);
    if (method === 'PATCH' && toggleUserMatch) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'ADMIN') {
        return sendJson(res, 403, { error: 'Admin access required.' });
      }
      const targetId = Number(toggleUserMatch[1]);
      const body = await readBody(req);
      const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
      if (!target) return sendJson(res, 404, { error: 'User not found' });

      const nextActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : target.is_active;
      const nextVerified = body.isVerified !== undefined ? (body.isVerified ? 1 : 0) : target.is_verified;
      db.prepare('UPDATE users SET is_active = ?, is_verified = ? WHERE id = ?').run(nextActive, nextVerified, targetId);
      return sendJson(res, 200, { user: db.prepare('SELECT id, full_name, email, phone, role, is_verified, is_active, city, hospital_name FROM users WHERE id = ?').get(targetId) });
    }

    // ADMIN: Verify blood request & resolve escalations
    const verifyReqMatch = pathname.match(/^\/api\/admin\/requests\/(\d+)\/verify$/);
    if (method === 'POST' && verifyReqMatch) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'ADMIN') return sendJson(res, 403, { error: 'Admin access required.' });
      const reqId = Number(verifyReqMatch[1]);
      db.prepare(`UPDATE blood_requests SET is_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(reqId);
      return sendJson(res, 200, { request: enrichRequest(db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(reqId)) });
    }

    const resolveEscMatch = pathname.match(/^\/api\/admin\/escalations\/(\d+)\/resolve$/);
    if (method === 'POST' && resolveEscMatch) {
      const user = getAuthUser(req);
      if (!user || user.role !== 'ADMIN') return sendJson(res, 403, { error: 'Admin access required.' });
      const escId = Number(resolveEscMatch[1]);
      const { adminNotes = 'Coordinated emergency blood bank transfer by Hospital Admin.' } = await readBody(req);
      const esc = db.prepare('SELECT * FROM escalations WHERE id = ?').get(escId);
      if (!esc) return sendJson(res, 404, { error: 'Escalation not found' });

      db.prepare(`
        UPDATE escalations
        SET status = 'RESOLVED', admin_notes = ?, resolved_by = ?, resolved_at = datetime('now')
        WHERE id = ?
      `).run(adminNotes, user.id, escId);

      db.prepare(`
        UPDATE blood_requests
        SET status = 'FULFILLED', units_fulfilled = units_required, updated_at = datetime('now')
        WHERE id = ?
      `).run(esc.request_id);

      db.prepare(`
        INSERT INTO activity_logs (request_id, actor_name, event_type, message)
        VALUES (?, ?, 'ESCALATION_RESOLVED', ?)
      `).run(esc.request_id, user.full_name, `Escalation #${escId} resolved: ${adminNotes}`);

      return sendJson(res, 200, {
        escalation: db.prepare('SELECT * FROM escalations WHERE id = ?').get(escId),
        request: enrichRequest(db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(esc.request_id)),
      });
    }

    // ADMIN: Reset demo database cleanly for fresh client presentation
    if (method === 'POST' && pathname === '/api/demo/reset') {
      db.exec(`
        DELETE FROM activity_logs;
        DELETE FROM escalations;
        DELETE FROM donations;
        DELETE FROM match_notifications;
        DELETE FROM blood_requests;
        DELETE FROM donor_profiles;
        DELETE FROM users;
      `);
      seedDatabaseIfEmpty();
      return sendJson(res, 200, { message: 'Demo database reset to clean initial state.' });
    }

    if (!pathname.startsWith('/api/')) {
      if (method === 'GET' && serveStaticFrontend(pathname, res)) {
        return;
      }
    }

    return sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
  } catch (err) {
    console.error('API Error:', err);
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  console.log(`BloodLink Full-Stack App running at http://localhost:${PORT}`);
});
