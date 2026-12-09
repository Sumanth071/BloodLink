import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'bloodlink.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('DONOR', 'REQUESTER', 'ADMIN')),
      is_verified INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      city TEXT NOT NULL DEFAULT 'Gudlavalleru',
      hospital_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donor_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      address TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      is_eligible INTEGER NOT NULL DEFAULT 1,
      age INTEGER NOT NULL DEFAULT 24,
      weight_kg REAL NOT NULL DEFAULT 65,
      hemoglobin_g_dl REAL NOT NULL DEFAULT 13.8,
      last_donation_date TEXT,
      total_donations INTEGER NOT NULL DEFAULT 0,
      response_rate REAL NOT NULL DEFAULT 0.92,
      avg_response_minutes INTEGER NOT NULL DEFAULT 8,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blood_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      patient_name TEXT NOT NULL,
      blood_group TEXT NOT NULL CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
      units_required INTEGER NOT NULL DEFAULT 1,
      units_fulfilled INTEGER NOT NULL DEFAULT 0,
      urgency TEXT NOT NULL CHECK (urgency IN ('CRITICAL', 'URGENT', 'NORMAL')),
      hospital_name TEXT NOT NULL,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      contact_phone TEXT NOT NULL,
      notes TEXT DEFAULT '',
      current_radius_km INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'SEARCHING_5KM' CHECK (
        status IN (
          'PENDING_VERIFICATION',
          'SEARCHING_5KM',
          'EXPANDED_10KM',
          'EXPANDED_20KM',
          'ESCALATED',
          'DONOR_ACCEPTED',
          'FULFILLED',
          'CANCELLED'
        )
      ),
      is_verified INTEGER NOT NULL DEFAULT 1,
      escalated_at TEXT,
      escalation_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS match_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
      donor_id INTEGER NOT NULL REFERENCES donor_profiles(id) ON DELETE CASCADE,
      radius_wave_km INTEGER NOT NULL,
      distance_km REAL NOT NULL,
      priority_score REAL NOT NULL,
      score_breakdown_json TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'WEB_PUSH',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED')),
      donor_note TEXT,
      notified_at TEXT NOT NULL DEFAULT (datetime('now')),
      responded_at TEXT,
      UNIQUE (request_id, donor_id)
    );

    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
      donor_id INTEGER NOT NULL REFERENCES donor_profiles(id) ON DELETE CASCADE,
      notification_id INTEGER REFERENCES match_notifications(id) ON DELETE SET NULL,
      hospital_name TEXT NOT NULL,
      units_donated INTEGER NOT NULL DEFAULT 1,
      verification_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
      verified_by_admin_id INTEGER REFERENCES users(id),
      scheduled_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS escalations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL UNIQUE REFERENCES blood_requests(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      notified_donors_count INTEGER NOT NULL DEFAULT 0,
      rejected_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_REVIEW', 'RESOLVED')),
      admin_notes TEXT DEFAULT '',
      resolved_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER REFERENCES blood_requests(id) ON DELETE CASCADE,
      actor_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function daysAgoIso(days) {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

export function seedDatabaseIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (countRow.cnt > 0) return;

  const defaultPass = hashPassword('BloodLink@2026');

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, phone, role, is_verified, city, hospital_name)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
  `);

  // 1. Hospital Administrator
  const adminRes = insertUser.run(
    'Dr. M. Swathi Rao (Chief Medical Officer)',
    'admin@bloodlink.org',
    defaultPass,
    '+91-98480-11001',
    'ADMIN',
    'Gudlavalleru',
    'SRGEC Teaching & Emergency Hospital'
  );
  const adminId = Number(adminRes.lastInsertRowid);

  // 2. Requesters
  const req1Res = insertUser.run(
    'V. Hemaja (Emergency Desk)',
    'requester@bloodlink.org',
    defaultPass,
    '+91-98480-22001',
    'REQUESTER',
    'Gudlavalleru',
    'Gudlavalleru Community Medical Centre'
  );
  const req1Id = Number(req1Res.lastInsertRowid);

  const req2Res = insertUser.run(
    'K. Srinivas (ICU Coordinator)',
    'icu.gudivada@bloodlink.org',
    defaultPass,
    '+91-98480-22002',
    'REQUESTER',
    'Gudivada',
    'Area Hospital Gudivada'
  );
  const req2Id = Number(req2Res.lastInsertRowid);

  // 3. Donors across 5km, 10km, 20km and >20km around Gudlavalleru (16.3547, 81.0454)
  const donorsSeed = [
    {
      name: 'S. Madhu Pavan',
      email: 'donor@bloodlink.org',
      phone: '+91-98480-33001',
      city: 'Gudlavalleru',
      blood: 'O-',
      lat: 16.3568,
      lng: 81.0479,
      address: 'Knowledge Village Road, Gudlavalleru',
      avail: 1,
      elig: 1,
      age: 22,
      weight: 68,
      hb: 14.6,
      lastDays: 140,
      total: 5,
      rate: 0.98,
      respMin: 4,
    },
    {
      name: 'Y. Keerthi Sai',
      email: 'keerthi.donor@bloodlink.org',
      phone: '+91-98480-33002',
      city: 'Angaluru',
      blood: 'O+',
      lat: 16.3402,
      lng: 81.0281,
      address: 'Main Bazaar, Angaluru (2.4 km)',
      avail: 1,
      elig: 1,
      age: 21,
      weight: 56,
      hb: 13.2,
      lastDays: 180,
      total: 3,
      rate: 0.95,
      respMin: 6,
    },
    {
      name: 'V. Hema Latha Kumari',
      email: 'hemalatha.donor@bloodlink.org',
      phone: '+91-98480-33003',
      city: 'Kavutaram',
      blood: 'A+',
      lat: 16.3785,
      lng: 81.0692,
      address: 'Station Colony, Kavutaram (3.7 km)',
      avail: 1,
      elig: 1,
      age: 23,
      weight: 58,
      hb: 13.4,
      lastDays: 115,
      total: 4,
      rate: 0.91,
      respMin: 7,
    },
    {
      name: 'R. Karthik Reddy',
      email: 'karthik.donor@bloodlink.org',
      phone: '+91-98480-33004',
      city: 'Gudlavalleru',
      blood: 'B+',
      lat: 16.3612,
      lng: 81.0315,
      address: 'Temple Street, Gudlavalleru (1.6 km)',
      avail: 1,
      elig: 1,
      age: 26,
      weight: 72,
      hb: 15.1,
      lastDays: 210,
      total: 6,
      rate: 0.94,
      respMin: 5,
    },
    {
      name: 'P. Ananya Sharma',
      email: 'ananya.donor@bloodlink.org',
      phone: '+91-98480-33005',
      city: 'Vemavaram',
      blood: 'AB-',
      lat: 16.3291,
      lng: 81.0612,
      address: 'Canal Road, Vemavaram (3.3 km)',
      avail: 1,
      elig: 1,
      age: 24,
      weight: 59,
      hb: 13.5,
      lastDays: null,
      total: 1,
      rate: 0.88,
      respMin: 9,
    },
    {
      name: 'T. Sai Teja',
      email: 'saiteja.donor@bloodlink.org',
      phone: '+91-98480-33006',
      city: 'Gudivada',
      blood: 'O-',
      lat: 16.4180,
      lng: 81.0020,
      address: 'Nehru Chowk, Gudivada (8.4 km)',
      avail: 1,
      elig: 1,
      age: 28,
      weight: 75,
      hb: 14.9,
      lastDays: 125,
      total: 8,
      rate: 0.96,
      respMin: 5,
    },
    {
      name: 'N. Bhavana Devi',
      email: 'bhavana.donor@bloodlink.org',
      phone: '+91-98480-33007',
      city: 'Pamarru',
      blood: 'A-',
      lat: 16.3210,
      lng: 80.9625,
      address: 'Bypass Road, Pamarru (9.6 km)',
      avail: 1,
      elig: 1,
      age: 25,
      weight: 60,
      hb: 13.6,
      lastDays: 98,
      total: 3,
      rate: 0.90,
      respMin: 10,
    },
    {
      name: 'D. Venkata Rao',
      email: 'venkat.donor@bloodlink.org',
      phone: '+91-98480-33008',
      city: 'Gudivada',
      blood: 'B-',
      lat: 16.4310,
      lng: 80.9960,
      address: 'Eluru Road, Gudivada (10.0 km)',
      avail: 1,
      elig: 1,
      age: 31,
      weight: 78,
      hb: 15.2,
      lastDays: 155,
      total: 9,
      rate: 0.93,
      respMin: 6,
    },
    {
      name: 'G. Lakshmi Narayana',
      email: 'lakshmi.donor@bloodlink.org',
      phone: '+91-98480-33009',
      city: 'Pedana',
      blood: 'O+',
      lat: 16.2590,
      lng: 81.1420,
      address: 'Handloom Park, Pedana (14.8 km)',
      avail: 1,
      elig: 1,
      age: 29,
      weight: 70,
      hb: 14.4,
      lastDays: 102,
      total: 4,
      rate: 0.89,
      respMin: 11,
    },
    {
      name: 'M. Harika Chowdary',
      email: 'harika.donor@bloodlink.org',
      phone: '+91-98480-33010',
      city: 'Mudinepalli',
      blood: 'AB+',
      lat: 16.4620,
      lng: 81.1190,
      address: 'Market Centre, Mudinepalli (14.3 km)',
      avail: 1,
      elig: 1,
      age: 27,
      weight: 61,
      hb: 13.9,
      lastDays: 200,
      total: 2,
      rate: 0.85,
      respMin: 12,
    },
    {
      name: 'C. Praveen Kumar',
      email: 'praveen.donor@bloodlink.org',
      phone: '+91-98480-33011',
      city: 'Dokiparru',
      blood: 'B+',
      lat: 16.2710,
      lng: 80.9350,
      address: 'Main Road, Dokiparru (15.0 km)',
      avail: 1,
      elig: 1,
      age: 30,
      weight: 74,
      hb: 14.8,
      lastDays: 160,
      total: 7,
      rate: 0.91,
      respMin: 8,
    },
    {
      name: 'K. Meghana',
      email: 'meghana.donor@bloodlink.org',
      phone: '+91-98480-33012',
      city: 'Gudlavalleru',
      blood: 'A+',
      lat: 16.3510,
      lng: 81.0510,
      address: 'Hostel Block B, Gudlavalleru (0.7 km)',
      avail: 1,
      elig: 0,
      age: 20,
      weight: 51,
      hb: 12.6,
      lastDays: 32, // Recently donated -> in 90-day cooldown!
      total: 2,
      rate: 0.92,
      respMin: 5,
    },
    {
      name: 'S. Rajesh Verma',
      email: 'rajesh.donor@bloodlink.org',
      phone: '+91-98480-33013',
      city: 'Machilipatnam',
      blood: 'O-',
      lat: 16.1885,
      lng: 81.1390,
      address: 'Chilakalapudi, Machilipatnam (21.0 km)',
      avail: 1,
      elig: 1,
      age: 34,
      weight: 79,
      hb: 15.0,
      lastDays: 135,
      total: 11,
      rate: 0.97,
      respMin: 6,
    },
  ];

  const insertDonor = db.prepare(`
    INSERT INTO donor_profiles (
      user_id, blood_group, latitude, longitude, address,
      is_available, is_eligible, age, weight_kg, hemoglobin_g_dl,
      last_donation_date, total_donations, response_rate, avg_response_minutes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const donorIds = [];
  for (const d of donorsSeed) {
    const u = insertUser.run(d.name, d.email, defaultPass, d.phone, 'DONOR', d.city, null);
    const uid = Number(u.lastInsertRowid);
    const prof = insertDonor.run(
      uid,
      d.blood,
      d.lat,
      d.lng,
      d.address,
      d.avail,
      d.elig,
      d.age,
      d.weight,
      d.hb,
      d.lastDays ? daysAgoIso(d.lastDays) : null,
      d.total,
      d.rate,
      d.respMin
    );
    donorIds.push(Number(prof.lastInsertRowid));
  }

  // Seed 2 realistic blood requests:
  // Request 1: Active CRITICAL A+ emergency in Gudlavalleru (at 5km stage with top-ranked donors notified)
  const insertReq = db.prepare(`
    INSERT INTO blood_requests (
      requester_id, patient_name, blood_group, units_required, units_fulfilled,
      urgency, hospital_name, location_name, latitude, longitude,
      contact_phone, notes, current_radius_km, status, is_verified, escalated_at, escalation_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const r1 = insertReq.run(
    req1Id,
    'Ramesh Babu K.',
    'A+',
    2,
    0,
    'CRITICAL',
    'SRGEC Teaching & Emergency Hospital',
    'Gudlavalleru Medical Campus',
    16.3547,
    81.0454,
    '+91-98480-22001',
    'Emergency trauma surgery – immediate cross-matched A+ or O-/O+ units needed.',
    5,
    'SEARCHING_5KM',
    null,
    null
  );
  const r1Id = Number(r1.lastInsertRowid);

  // Request 2: An ESCALATED B- request at 20km so Admin Escalation Queue has live data out-of-the-box!
  const r2 = insertReq.run(
    req2Id,
    'Lakshmi Devi M.',
    'B-',
    2,
    0,
    'CRITICAL',
    'Area Hospital Gudivada',
    'Gudivada Emergency Wing',
    16.4345,
    80.9955,
    '+91-98480-22002',
    'Post-operative ICU requirement for rare B- blood group.',
    20,
    'ESCALATED',
    new Date(Date.now() - 18 * 60000).toISOString(),
    '20 km radius searched; insufficient confirmed units within SLA window.'
  );
  const r2Id = Number(r2.lastInsertRowid);

  // Request 3: A FULFILLED historical request so donation history & admin verification tabs look rich
  const r3 = insertReq.run(
    req1Id,
    'Suresh Kumar P.',
    'O+',
    1,
    1,
    'URGENT',
    'Gudlavalleru Community Medical Centre',
    'Gudlavalleru',
    16.3547,
    81.0454,
    '+91-98480-22001',
    'Completed platelet/whole blood transfusion.',
    5,
    'FULFILLED',
    null,
    null
  );
  const r3Id = Number(r3.lastInsertRowid);

  // Seed initial notifications for Request 1 (S. Madhu Pavan O-, V. Hema Latha Kumari A+, Y. Keerthi Sai O+)
  const insertNotif = db.prepare(`
    INSERT INTO match_notifications (
      request_id, donor_id, radius_wave_km, distance_km, priority_score, score_breakdown_json, channel, status, responded_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'WEB_PUSH', ?, ?)
  `);

  insertNotif.run(
    r1Id,
    donorIds[2], // V. Hema Latha Kumari (A+, 3.7 km)
    5,
    3.67,
    91.4,
    JSON.stringify({ distanceScore: 34.1, compatibilityScore: 25.0, reliabilityScore: 18.2, readinessScore: 14.1 }),
    'PENDING',
    null
  );
  insertNotif.run(
    r1Id,
    donorIds[0], // S. Madhu Pavan (O-, 0.35 km)
    5,
    0.35,
    89.8,
    JSON.stringify({ distanceScore: 39.4, compatibilityScore: 17.5, reliabilityScore: 19.6, readinessScore: 13.3 }),
    'PENDING',
    null
  );
  insertNotif.run(
    r1Id,
    donorIds[1], // Y. Keerthi Sai (O+, 2.4 km)
    5,
    2.45,
    85.2,
    JSON.stringify({ distanceScore: 36.1, compatibilityScore: 17.5, reliabilityScore: 19.0, readinessScore: 12.6 }),
    'PENDING',
    null
  );

  // Seed notifications + escalation for Request 2 (B- in Gudivada)
  insertNotif.run(
    r2Id,
    donorIds[7], // D. Venkata Rao (B-, 0.4 km from Gudivada)
    5,
    0.39,
    94.2,
    JSON.stringify({ distanceScore: 39.4, compatibilityScore: 25.0, reliabilityScore: 18.6, readinessScore: 11.2 }),
    'REJECTED',
    new Date(Date.now() - 25 * 60000).toISOString()
  );
  insertNotif.run(
    r2Id,
    donorIds[5], // T. Sai Teja (O-, 1.9 km)
    5,
    1.96,
    88.6,
    JSON.stringify({ distanceScore: 36.9, compatibilityScore: 17.5, reliabilityScore: 19.2, readinessScore: 15.0 }),
    'PENDING',
    null
  );

  db.prepare(`
    INSERT INTO escalations (request_id, reason, notified_donors_count, rejected_count, status)
    VALUES (?, ?, 2, 1, 'OPEN')
  `).run(
    r2Id,
    '20 km progressive search exhausted for rare B- blood group; 1 donor declined due to travel.'
  );

  // Seed completed donation for Request 3
  const notif3 = insertNotif.run(
    r3Id,
    donorIds[0],
    5,
    0.35,
    93.5,
    JSON.stringify({ distanceScore: 39.4, compatibilityScore: 21.0, reliabilityScore: 19.6, readinessScore: 13.5 }),
    'ACCEPTED',
    new Date(Date.now() - 140 * 86400 * 1000).toISOString()
  );

  db.prepare(`
    INSERT INTO donations (
      request_id, donor_id, notification_id, hospital_name, units_donated,
      verification_code, status, verified_by_admin_id, scheduled_at, completed_at, notes
    ) VALUES (?, ?, ?, ?, 1, 'BL-9042', 'COMPLETED', ?, ?, ?, 'Verified & transfused safely.')
  `).run(
    r3Id,
    donorIds[0],
    Number(notif3.lastInsertRowid),
    'Gudlavalleru Community Medical Centre',
    adminId,
    new Date(Date.now() - 140 * 86400 * 1000).toISOString(),
    new Date(Date.now() - 140 * 86400 * 1000).toISOString()
  );

  // Seed activity logs
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (request_id, actor_name, event_type, message)
    VALUES (?, ?, ?, ?)
  `);
  insertLog.run(r1Id, 'BloodLink AI Engine', 'MATCH_WAVE_5KM', 'Evaluated 12 donors within 5 km; dispatched top 3 priority notifications.');
  insertLog.run(r2Id, 'BloodLink AI Engine', 'ESCALATION_TRIGGERED', 'Progressive search reached 20 km with 0 confirmed units; escalated to Hospital Administrator.');
  insertLog.run(r3Id, 'Dr. M. Swathi Rao', 'DONATION_VERIFIED', 'Verified completed O- donation by S. Madhu Pavan (Code BL-9042).');
}
