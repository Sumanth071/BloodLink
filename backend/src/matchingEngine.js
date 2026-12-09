import { db } from './db.js';

export const BLOOD_COMPATIBILITY = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function daysSinceDate(isoDate) {
  if (!isoDate) return null;
  const diffMs = Date.now() - new Date(isoDate).getTime();
  return Math.floor(diffMs / (86400 * 1000));
}

export function checkDonorEligibility(donor) {
  const days = daysSinceDate(donor.last_donation_date);
  const cooldownOk = days === null || days >= 90;
  const medicalOk =
    donor.age >= 18 &&
    donor.age <= 65 &&
    donor.weight_kg >= 50 &&
    donor.hemoglobin_g_dl >= 12.5;
  return {
    eligible: Boolean(donor.is_eligible) && cooldownOk && medicalOk,
    cooldownOk,
    daysSinceLastDonation: days,
    daysRemainingCooldown: cooldownOk ? 0 : Math.max(0, 90 - (days ?? 0)),
    medicalOk,
  };
}

export function computePriorityScore(donor, request, distanceKm) {
  const distanceScore = Math.round(40 * Math.max(0, 1 - distanceKm / 25) * 10) / 10;

  let compatibilityScore = 17.5;
  if (donor.blood_group === request.blood_group) {
    compatibilityScore = 25.0;
  } else if (donor.blood_group === 'O-') {
    compatibilityScore = 20.0;
  }

  const reliabilityScore =
    Math.round(
      (Math.min(1, donor.response_rate || 0.85) * 15 +
        Math.min(donor.total_donations || 0, 10) * 0.5) *
        10
    ) / 10;

  const urgencyBonus =
    request.urgency === 'CRITICAL' ? 5.0 : request.urgency === 'URGENT' ? 3.5 : 2.0;
  const speedPart = Math.max(0, 10 - (donor.avg_response_minutes || 10) * 0.5);
  const readinessScore = Math.round((speedPart + urgencyBonus) * 10) / 10;

  const totalScore =
    Math.round((distanceScore + compatibilityScore + reliabilityScore + readinessScore) * 10) / 10;

  return {
    totalScore,
    breakdown: {
      distanceScore,
      compatibilityScore,
      reliabilityScore,
      readinessScore,
    },
  };
}

export function evaluateCandidatesForRequest(requestId, radiusKm = 20) {
  const request = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
  if (!request) return null;

  const compatibleGroups = BLOOD_COMPATIBILITY[request.blood_group] || [request.blood_group];
  const donors = db
    .prepare(`
      SELECT dp.*, u.full_name, u.phone, u.email, u.city, u.is_active, u.is_verified
      FROM donor_profiles dp
      JOIN users u ON u.id = dp.user_id
      WHERE u.is_active = 1
    `)
    .all();

  const existingNotifs = db
    .prepare('SELECT donor_id, status, radius_wave_km, notified_at, responded_at FROM match_notifications WHERE request_id = ?')
    .all(requestId);
  const notifMap = new Map(existingNotifs.map((n) => [n.donor_id, n]));

  const evaluated = donors.map((donor) => {
    const distanceKm = haversineKm(
      request.latitude,
      request.longitude,
      donor.latitude,
      donor.longitude
    );
    const isCompatible = compatibleGroups.includes(donor.blood_group);
    const eligCheck = checkDonorEligibility(donor);
    const isAvailable = Boolean(donor.is_available);
    const withinRadius = distanceKm <= radiusKm;
    const { totalScore, breakdown } = computePriorityScore(donor, request, distanceKm);
    const notif = notifMap.get(donor.id) || null;

    let filterReason = null;
    if (!isCompatible) filterReason = `Incompatible blood group (${donor.blood_group})`;
    else if (!isAvailable) filterReason = 'Donor marked unavailable';
    else if (!eligCheck.cooldownOk) {
      filterReason = `90-day cooldown (${eligCheck.daysRemainingCooldown}d remaining)`;
    } else if (!eligCheck.eligible) filterReason = 'Ineligible medical profile';
    else if (!withinRadius) filterReason = `Outside ${radiusKm} km radius (${distanceKm} km)`;

    return {
      donorId: donor.id,
      userId: donor.user_id,
      fullName: donor.full_name,
      bloodGroup: donor.blood_group,
      city: donor.city,
      address: donor.address,
      phone: donor.phone,
      latitude: donor.latitude,
      longitude: donor.longitude,
      distanceKm,
      isCompatible,
      isAvailable,
      isEligible: eligCheck.eligible,
      withinRadius,
      totalDonations: donor.total_donations,
      responseRate: donor.response_rate,
      avgResponseMinutes: donor.avg_response_minutes,
      priorityScore: totalScore,
      scoreBreakdown: breakdown,
      notificationStatus: notif ? notif.status : null,
      notifiedWaveKm: notif ? notif.radius_wave_km : null,
      qualified: isCompatible && isAvailable && eligCheck.eligible && withinRadius,
      filterReason,
    };
  });

  evaluated.sort((a, b) => {
    if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
    return b.priorityScore - a.priorityScore;
  });

  return { request, candidates: evaluated };
}

export function runMatchingWave(requestId, targetRadiusKm = 5, batchSize = 4, actorName = 'BloodLink AI Engine') {
  const result = evaluateCandidatesForRequest(requestId, targetRadiusKm);
  if (!result) return { error: 'Request not found' };

  const { request, candidates } = result;
  if (request.status === 'FULFILLED' || request.status === 'CANCELLED') {
    return { request, newlyNotified: [], candidates };
  }

  // Prevent duplicate notifications: filter out donors already notified for this request
  const eligibleUnnotified = candidates.filter(
    (c) => c.qualified && c.notificationStatus === null
  );

  const selected = eligibleUnnotified.slice(0, batchSize);
  const insertNotif = db.prepare(`
    INSERT OR IGNORE INTO match_notifications (
      request_id, donor_id, radius_wave_km, distance_km, priority_score, score_breakdown_json, channel, status
    ) VALUES (?, ?, ?, ?, ?, ?, 'WEB_PUSH', 'PENDING')
  `);

  const newlyNotified = [];
  for (const donor of selected) {
    const res = insertNotif.run(
      requestId,
      donor.donorId,
      targetRadiusKm,
      donor.distanceKm,
      donor.priorityScore,
      JSON.stringify(donor.scoreBreakdown)
    );
    if (res.changes > 0) {
      newlyNotified.push({ ...donor, notificationStatus: 'PENDING', notifiedWaveKm: targetRadiusKm });
    }
  }

  const nextStatus =
    request.status === 'DONOR_ACCEPTED'
      ? 'DONOR_ACCEPTED'
      : targetRadiusKm <= 5
        ? 'SEARCHING_5KM'
        : targetRadiusKm <= 10
          ? 'EXPANDED_10KM'
          : 'EXPANDED_20KM';

  db.prepare(`
    UPDATE blood_requests
    SET current_radius_km = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(targetRadiusKm, nextStatus, requestId);

  db.prepare(`
    INSERT INTO activity_logs (request_id, actor_name, event_type, message)
    VALUES (?, ?, ?, ?)
  `).run(
    requestId,
    actorName,
    `MATCH_WAVE_${targetRadiusKm}KM`,
    newlyNotified.length > 0
      ? `Scanned ${targetRadiusKm} km radius: notified ${newlyNotified.length} top-ranked compatible donor(s) (${newlyNotified.map((d) => `${d.fullName} [${d.priorityScore}pts]`).join(', ')}).`
      : `Scanned ${targetRadiusKm} km radius: 0 new unnotified eligible donors found.`
  );

  const updatedRequest = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
  return {
    request: updatedRequest,
    newlyNotified,
    totalQualifiedInRadius: candidates.filter((c) => c.qualified).length,
  };
}

export function escalateRequest(requestId, reason, actorName = 'BloodLink Escalation Monitor') {
  const request = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
  if (!request) return null;

  const stats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalNotified,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedCount
      FROM match_notifications
      WHERE request_id = ?
    `)
    .get(requestId);

  const finalReason =
    reason ||
    `Unresolved after ${request.current_radius_km} km progressive search (${stats.totalNotified} notified, ${stats.rejectedCount || 0} declined).`;

  db.prepare(`
    UPDATE blood_requests
    SET status = 'ESCALATED', escalated_at = datetime('now'), escalation_reason = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(finalReason, requestId);

  db.prepare(`
    INSERT INTO escalations (request_id, reason, notified_donors_count, rejected_count, status)
    VALUES (?, ?, ?, ?, 'OPEN')
    ON CONFLICT(request_id) DO UPDATE SET
      reason = excluded.reason,
      notified_donors_count = excluded.notified_donors_count,
      rejected_count = excluded.rejected_count,
      status = 'OPEN'
  `).run(requestId, finalReason, stats.totalNotified || 0, stats.rejectedCount || 0);

  db.prepare(`
    INSERT INTO activity_logs (request_id, actor_name, event_type, message)
    VALUES (?, ?, 'ESCALATION_TRIGGERED', ?)
  `).run(requestId, actorName, `Emergency escalated to Hospital Administrator: ${finalReason}`);

  return db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
}

export function expandProgressiveSearch(requestId, actorName = 'BloodLink Progressive Search') {
  const request = db.prepare('SELECT * FROM blood_requests WHERE id = ?').get(requestId);
  if (!request) return { error: 'Request not found' };

  if (request.status === 'FULFILLED' || request.status === 'CANCELLED') {
    return { error: `Request is already ${request.status}`, request };
  }

  if (request.current_radius_km < 10) {
    const res = runMatchingWave(requestId, 10, 4, actorName);
    return { action: 'EXPANDED_TO_10KM', ...res };
  }
  if (request.current_radius_km < 20) {
    const res = runMatchingWave(requestId, 20, 5, actorName);
    return { action: 'EXPANDED_TO_20KM', ...res };
  }

  // Already at 20 km -> escalate if still unresolved
  const acceptedCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM match_notifications WHERE request_id = ? AND status = 'ACCEPTED'`)
    .get(requestId).cnt;

  if (acceptedCount < request.units_required) {
    const escalated = escalateRequest(
      requestId,
      'Progressive search exhausted (5 km -> 10 km -> 20 km) without sufficient donor confirmations.',
      actorName
    );
    return { action: 'ESCALATED', request: escalated, newlyNotified: [] };
  }

  return { action: 'SUFFICIENT_ACCEPTANCES', request, newlyNotified: [] };
}
