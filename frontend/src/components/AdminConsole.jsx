import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Users,
  ClipboardCheck,
  AlertTriangle,
  UserCheck,
  Ban,
} from 'lucide-react';
import { api } from '../api';

export default function AdminConsole({
  requests = [],
  donations = [],
  adminUsers = [],
  onRefresh,
  onToast,
  onSelectRequest,
}) {
  const [busyId, setBusyId] = useState(null);

  const escalatedRequests = requests.filter((r) => r.status === 'ESCALATED' || r.escalation?.status === 'OPEN');
  const pendingVerifications = donations.filter((d) => d.status !== 'COMPLETED').length;
  const completedCount = donations.filter((d) => d.status === 'COMPLETED').length;

  async function handleVerifyDonation(donationId) {
    setBusyId(`don-${donationId}`);
    try {
      await api.verifyDonation(donationId, 'Verified by Hospital Administrator');
      onToast('Donation verified! Donor cooldown & request fulfillment updated.');
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolveEscalation(escId) {
    setBusyId(`esc-${escId}`);
    try {
      await api.resolveEscalation(
        escId,
        'Coordinated emergency blood bank reserve dispatch & verified fulfillment.'
      );
      onToast('Escalation resolved and marked fulfilled.');
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUser(u, field) {
    setBusyId(`usr-${u.id}`);
    try {
      await api.toggleAdminUser(u.id, {
        [field]: field === 'isActive' ? !u.is_active : !u.is_verified,
      });
      onToast(`Updated user ${u.full_name}.`);
      await onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Admin Summary KPIs */}
      <div className="grid-4">
        <div className="card" style={{ padding: '15px 18px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>OPEN ESCALATIONS</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: escalatedRequests.length > 0 ? '#d97706' : '#059669' }}>
            {escalatedRequests.length}
          </div>
        </div>
        <div className="card" style={{ padding: '15px 18px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>AWAITING VERIFICATION</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: '#e11d48' }}>
            {pendingVerifications}
          </div>
        </div>
        <div className="card" style={{ padding: '15px 18px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>COMPLETED DONATIONS</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: '#059669' }}>
            {completedCount}
          </div>
        </div>
        <div className="card" style={{ padding: '15px 18px' }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>MANAGED ACCOUNTS</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: '#4f46e5' }}>
            {adminUsers.length}
          </div>
        </div>
      </div>

      {/* Escalations Queue */}
      <div className="card" style={{ borderColor: escalatedRequests.length > 0 ? '#fcd34d' : undefined }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={19} color="#d97706" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Emergency Escalation Queue</h3>
          </div>
          <span className={`badge ${escalatedRequests.length > 0 ? 'badge-amber' : 'badge-emerald'}`}>
            {escalatedRequests.length} Open Escalation(s)
          </span>
        </div>

        {escalatedRequests.length === 0 ? (
          <div style={{ padding: 20, background: '#f8fafc', borderRadius: 12, color: '#64748b', fontSize: 13.5 }}>
            No unresolved escalations right now. All emergency waves are within SLA.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {escalatedRequests.map((r) => (
              <div
                key={r.id}
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 14,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="blood-pill">{r.blood_group}</span>
                    <strong>{r.patient_name}</strong>
                    <span style={{ color: '#64748b', fontSize: 13 }}>at {r.hospital_name}</span>
                    <span className="badge badge-crimson">{r.urgency}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#92400e', marginTop: 6 }}>
                    {r.escalation?.reason || r.escalation_reason}
                  </div>
                  <div style={{ fontSize: 12, color: '#78350f', marginTop: 4 }}>
                    Notified: <strong>{r.notifications?.length || 0}</strong> donors • Radius searched:{' '}
                    <strong>{r.current_radius_km} km</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSelectRequest(r.id)}
                  >
                    Inspect Radar
                  </button>
                  {r.escalation && (
                    <button
                      className="btn btn-emerald btn-sm"
                      onClick={() => handleResolveEscalation(r.escalation.id)}
                      disabled={busyId === `esc-${r.escalation.id}`}
                    >
                      <CheckCircle2 size={14} /> Coordinate & Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Donation Verification Queue */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ClipboardCheck size={19} color="#10b981" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Donation Coordination & Verification</h3>
          </div>
          <span className="badge badge-slate">{donations.length} Total Records</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Donor</th>
                <th>Blood</th>
                <th>Patient & Hospital</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {donations.map((d) => (
                <tr key={d.id}>
                  <td className="mono" style={{ fontWeight: 700 }}>{d.verification_code}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{d.donor_name}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>{d.donor_phone}</div>
                  </td>
                  <td><span className="blood-pill">{d.blood_group}</span></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{d.patient_name}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>{d.hospital_name}</div>
                  </td>
                  <td>
                    <span className={`badge ${d.status === 'COMPLETED' ? 'badge-emerald' : 'badge-amber'}`}>
                      {d.status}
                    </span>
                  </td>
                  <td>
                    {d.status !== 'COMPLETED' ? (
                      <button
                        className="btn btn-emerald btn-sm"
                        onClick={() => handleVerifyDonation(d.id)}
                        disabled={busyId === `don-${d.id}`}
                      >
                        <CheckCircle2 size={14} /> Verify Completed
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: '#059669', fontWeight: 600 }}>Verified & Logged</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User & Donor Directory Management */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={19} color="#4f46e5" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Platform Users & Donor Registry</h3>
          </div>
          <span className="badge badge-indigo">{adminUsers.length} Registered Accounts</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Blood / City</th>
                <th>Donations</th>
                <th>Status</th>
                <th>Controls</th>
              </tr>
            </thead>
            <tbody>
              {adminUsers.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.full_name}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }} className="mono">{u.email}</div>
                  </td>
                  <td>
                    <span className={`badge ${u.role === 'ADMIN' ? 'badge-indigo' : u.role === 'REQUESTER' ? 'badge-amber' : 'badge-crimson'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {u.blood_group && <span className="blood-pill">{u.blood_group}</span>}
                      <span>{u.city}</span>
                    </div>
                  </td>
                  <td>{u.role === 'DONOR' ? u.total_donations || 0 : '—'}</td>
                  <td>
                    <span className={`badge ${u.is_active ? 'badge-emerald' : 'badge-slate'}`}>
                      {u.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleToggleUser(u, 'isVerified')}
                        disabled={busyId === `usr-${u.id}`}
                        title="Toggle verification status"
                      >
                        <UserCheck size={13} /> {u.is_verified ? 'Verified' : 'Verify'}
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleToggleUser(u, 'isActive')}
                        disabled={busyId === `usr-${u.id}`}
                      >
                        <Ban size={13} /> {u.is_active ? 'Suspend' : 'Enable'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
