import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCircle2,
  XCircle,
  MapPin,
  HeartHandshake,
  Activity,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { api } from '../api';

const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

export default function DonorPortal({ user, inbox, onRefresh, onToast }) {
  const profile = inbox?.profile || user?.donorProfile;
  const notifications = inbox?.notifications || [];
  const donations = inbox?.donations || [];

  const [saving, setSaving] = useState(false);
  const [respondingId, setRespondingId] = useState(null);
  const [form, setForm] = useState({
    bloodGroup: profile?.blood_group || 'O-',
    address: profile?.address || '',
    latitude: profile?.latitude || 16.3547,
    longitude: profile?.longitude || 81.0454,
    age: profile?.age || 24,
    weightKg: profile?.weight_kg || 65,
    hemoglobinGDl: profile?.hemoglobin_g_dl || 13.8,
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      bloodGroup: profile.blood_group || 'O-',
      address: profile.address || '',
      latitude: profile.latitude || 16.3547,
      longitude: profile.longitude || 81.0454,
      age: profile.age || 24,
      weightKg: profile.weight_kg || 65,
      hemoglobinGDl: profile.hemoglobin_g_dl || 13.8,
    });
  }, [profile]);

  async function toggleAvailability() {
    if (!profile) return;
    setSaving(true);
    try {
      await api.updateDonorProfile({ isAvailable: !profile.is_available });
      onToast(
        !profile.is_available
          ? 'You are now ONLINE and visible to the AI Matching Engine.'
          : 'You are now marked UNAVAILABLE.'
      );
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateDonorProfile(form);
      onToast('Donor profile & coordinates updated.');
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function updateGps() {
    if (!navigator.geolocation) {
      onToast('Browser geolocation unavailable.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        }));
        onToast('GPS coordinates captured. Click Save Profile to apply.');
      },
      () => onToast('Location permission denied.', 'error')
    );
  }

  async function respond(notifId, decision) {
    setRespondingId(notifId);
    try {
      const res = await api.respondNotification(
        notifId,
        decision,
        decision === 'ACCEPTED' ? 'Available immediately; heading to hospital.' : 'Unable to reach within SLA window.'
      );
      if (decision === 'ACCEPTED') {
        onToast(`Accepted! Verification code: ${res.donation?.verification_code || 'Assigned'}`);
      } else {
        onToast('Request declined. Matching engine can expand to next candidates.');
      }
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setRespondingId(null);
    }
  }

  const elig = profile?.eligibilityDetails || {};

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Top Status Banner */}
      <div className="grid-3">
        <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>DONOR AVAILABILITY</div>
            <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4, color: profile?.is_available ? '#059669' : '#64748b' }}>
              {profile?.is_available ? 'Active & Ready' : 'Paused / Offline'}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Blood Group: <strong style={{ color: '#be123c' }}>{profile?.blood_group}</strong>
            </div>
          </div>
          <button
            className={`btn btn-sm ${profile?.is_available ? 'btn-emerald' : 'btn-secondary'}`}
            onClick={toggleAvailability}
            disabled={saving}
          >
            {profile?.is_available ? 'Go Offline' : 'Go Online'}
          </button>
        </div>

        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>MEDICAL ELIGIBILITY</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <ShieldCheck size={20} color={elig.eligible ? '#10b981' : '#f59e0b'} />
            <span style={{ fontSize: 18, fontWeight: 800 }}>
              {elig.eligible ? 'Eligible to Donate' : 'Cooldown / Ineligible'}
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            {elig.cooldownOk
              ? `Last donation: ${profile?.last_donation_date || 'Never donated'}`
              : `${elig.daysRemainingCooldown} days left in 90-day recovery window`}
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>IMPACT & RELIABILITY</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {profile?.total_donations || 0} Donations
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Response Rate: {Math.round((profile?.response_rate || 0.9) * 100)}% • Avg {profile?.avg_response_minutes || 6} min
          </div>
        </div>
      </div>

      <div className="grid-2">
        {/* Emergency Notification Inbox */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Bell size={18} color="#e11d48" />
              <h3 style={{ margin: 0, fontSize: 16 }}>Emergency Alert Inbox</h3>
            </div>
            <span className="badge badge-crimson">
              {notifications.filter((n) => n.status === 'PENDING').length} Pending
            </span>
          </div>

          {notifications.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: 12 }}>
              No emergency alerts matched to your profile yet.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    border: `1px solid ${n.status === 'PENDING' ? '#fda4af' : '#e2e8f0'}`,
                    background: n.status === 'PENDING' ? '#fff1f2' : '#f8fafc',
                    borderRadius: 12,
                    padding: 14,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="blood-pill">{n.requested_blood_group}</span>
                        <strong style={{ fontSize: 14.5 }}>{n.hospital_name}</strong>
                        <span className={`badge ${n.urgency === 'CRITICAL' ? 'badge-crimson' : 'badge-amber'}`}>
                          {n.urgency}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, color: '#475569', marginTop: 6 }}>
                        Patient: <strong>{n.patient_name}</strong> • Need {n.units_required} unit(s) •{' '}
                        <span className="mono">{n.distance_km} km</span> away ({n.radius_wave_km} km wave)
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                        AI Priority Score: <strong className="mono">{n.priority_score}</strong>/100 • Contact: {n.contact_phone}
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        n.status === 'ACCEPTED'
                          ? 'badge-emerald'
                          : n.status === 'REJECTED'
                            ? 'badge-slate'
                            : 'badge-amber'
                      }`}
                    >
                      {n.status}
                    </span>
                  </div>

                  {n.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        className="btn btn-emerald btn-sm"
                        onClick={() => respond(n.id, 'ACCEPTED')}
                        disabled={respondingId === n.id}
                      >
                        <CheckCircle2 size={14} /> Accept & Coordinate
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => respond(n.id, 'REJECTED')}
                        disabled={respondingId === n.id}
                      >
                        <XCircle size={14} /> Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Profile & Geolocation Manager */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={18} color="#4f46e5" />
              <h3 style={{ margin: 0, fontSize: 16 }}>Donor Profile & Geolocation</h3>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={updateGps}>
              <MapPin size={14} /> Capture GPS
            </button>
          </div>

          <form onSubmit={saveProfile} style={{ display: 'grid', gap: 12 }}>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="field-label">Blood Group</label>
                <select
                  className="select"
                  value={form.bloodGroup}
                  onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Address / Landmark</label>
                <input
                  className="input"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
            </div>

            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="field-label">Latitude</label>
                <input
                  className="input mono"
                  type="number"
                  step="0.0001"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="field-label">Longitude</label>
                <input
                  className="input mono"
                  type="number"
                  step="0.0001"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="grid-3" style={{ gap: 10 }}>
              <div>
                <label className="field-label">Age</label>
                <input
                  className="input"
                  type="number"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="field-label">Weight (kg)</label>
                <input
                  className="input"
                  type="number"
                  value={form.weightKg}
                  onChange={(e) => setForm({ ...form, weightKg: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="field-label">Hemoglobin (g/dL)</label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={form.hemoglobinGDl}
                  onChange={(e) => setForm({ ...form, hemoglobinGDl: Number(e.target.value) })}
                />
              </div>
            </div>

            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile & Location'}
            </button>
          </form>
        </div>
      </div>

      {/* Donation History */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <HeartHandshake size={18} color="#10b981" />
          <h3 style={{ margin: 0, fontSize: 16 }}>My Donation Coordination & History</h3>
        </div>
        {donations.length === 0 ? (
          <div style={{ fontSize: 13.5, color: '#64748b' }}>No donation records yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Hospital</th>
                  <th>Patient</th>
                  <th>Blood</th>
                  <th>Units</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{d.verification_code}</td>
                    <td>{d.hospital_name}</td>
                    <td>{d.patient_name}</td>
                    <td><span className="blood-pill">{d.blood_group}</span></td>
                    <td>{d.units_donated}</td>
                    <td>
                      <span className={`badge ${d.status === 'COMPLETED' ? 'badge-emerald' : 'badge-amber'}`}>
                        {d.status === 'COMPLETED' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                        {d.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 12.5, color: '#64748b' }}>
                      {(d.completed_at || d.scheduled_at || '').slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
