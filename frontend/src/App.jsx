import React, { useEffect, useState, useCallback } from 'react';
import {
  HeartPulse,
  LayoutDashboard,
  Users,
  ShieldAlert,
  BellRing,
  Siren,
  LogOut,
  RefreshCw,
  Play,
  RotateCcw,
  BookOpen,
  CheckCircle2,
  Activity,
  Award,
  Radio,
  Bell,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import AuthView from './components/AuthView';
import RadarMap from './components/RadarMap';
import EmergencyModal from './components/EmergencyModal';
import DonorPortal from './components/DonorPortal';
import AdminConsole from './components/AdminConsole';

function statusBadge(status) {
  switch (status) {
    case 'FULFILLED':
      return <span className="badge badge-emerald">FULFILLED</span>;
    case 'DONOR_ACCEPTED':
      return <span className="badge badge-emerald">DONOR ACCEPTED</span>;
    case 'ESCALATED':
      return <span className="badge badge-amber">ESCALATED</span>;
    case 'EXPANDED_20KM':
      return <span className="badge badge-crimson">20 KM WAVE</span>;
    case 'EXPANDED_10KM':
      return <span className="badge badge-crimson">10 KM WAVE</span>;
    default:
      return <span className="badge badge-indigo">5 KM SEARCH</span>;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('command');
  const [stats, setStats] = useState(null);
  const [requests, setRequests] = useState([]);
  const [selectedReqId, setSelectedReqId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [donors, setDonors] = useState([]);
  const [donations, setDonations] = useState([]);
  const [donorInbox, setDonorInbox] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);
  const [donorSearch, setDonorSearch] = useState('');
  const [donorBloodFilter, setDonorBloodFilter] = useState('ALL');
  const [onlyCompatible, setOnlyCompatible] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((curr) => (curr && Date.now() - curr.id >= 3800 ? null : curr));
    }, 4000);
  }, []);

  const triggerWebNotification = useCallback((title, body) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  }, []);

  const loadCandidates = useCallback(async (reqId) => {
    if (!reqId) return;
    try {
      const res = await api.getRequestCandidates(reqId, 25);
      setCandidates(res.candidates || []);
    } catch {
      setCandidates([]);
    }
  }, []);

  const refreshAll = useCallback(
    async (currentUser = user, preferredReqId = undefined) => {
      if (!currentUser) return;
      try {
        const [st, reqRes, donRes, donsRes] = await Promise.all([
          api.getStats(),
          api.getRequests(),
          api.getDonors(),
          api.getDonations(),
        ]);
        setStats(st);
        setRequests(reqRes.requests || []);
        setDonors(donRes.donors || []);
        setDonations(donsRes.donations || []);

        const targetId = preferredReqId === undefined ? selectedReqId : preferredReqId;
        const firstId =
          targetId && reqRes.requests.some((r) => r.id === targetId)
            ? targetId
            : reqRes.requests[0]?.id || null;
        setSelectedReqId(firstId);
        if (firstId) {
          await loadCandidates(firstId);
        }

        if (currentUser.role === 'DONOR') {
          const inboxRes = await api.getDonorInbox();
          setDonorInbox(inboxRes);
        } else {
          setDonorInbox(null);
        }

        if (currentUser.role === 'ADMIN') {
          const usrRes = await api.getAdminUsers();
          setAdminUsers(usrRes.users || []);
        } else {
          setAdminUsers([]);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [user, selectedReqId, loadCandidates, showToast]
  );

  useEffect(() => {
    async function init() {
      const token = getStoredToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const me = await api.me();
        setUser(me.user);
        await refreshAll(me.user);
      } catch {
        setStoredToken('');
      } finally {
        setBooting(false);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAuthenticated(token, authedUser) {
    setStoredToken(token);
    setUser(authedUser);
    setActiveTab(authedUser.role === 'DONOR' ? 'donor' : 'command');
    await refreshAll(authedUser);
    showToast(`Signed in as ${authedUser.full_name} (${authedUser.role})`);
  }

  async function switchDemoRole(role) {
    try {
      const res = await api.demoLogin(role);
      setStoredToken(res.token);
      setUser(res.user);
      if (role === 'DONOR') setActiveTab('donor');
      else if (role === 'ADMIN') setActiveTab('admin');
      else setActiveTab('command');
      await refreshAll(res.user);
      showToast(`Switched demo view to ${role}: ${res.user.full_name}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function handleLogout() {
    setStoredToken('');
    setUser(null);
    setRequests([]);
    setStats(null);
  }

  const selectedRequest = requests.find((r) => r.id === selectedReqId) || requests[0] || null;

  const filteredDonors = donors.filter((d) => {
    const matchBlood = donorBloodFilter === 'ALL' || d.blood_group === donorBloodFilter;
    const matchCompat =
      !onlyCompatible ||
      !selectedRequest?.compatibleBloodGroups ||
      selectedRequest.compatibleBloodGroups.includes(d.blood_group);
    const q = donorSearch.trim().toLowerCase();
    const matchText =
      !q ||
      d.full_name.toLowerCase().includes(q) ||
      d.city.toLowerCase().includes(q) ||
      d.address.toLowerCase().includes(q);
    return matchBlood && matchCompat && matchText;
  });

  async function handleSelectRequest(reqId) {
    setSelectedReqId(reqId);
    setActiveTab('command');
    await loadCandidates(reqId);
  }

  async function handleExpandSearch(reqId = selectedRequest?.id) {
    if (!reqId) return;
    setExpanding(true);
    try {
      const res = await api.expandRequest(reqId);
      if (res.action === 'ESCALATED') {
        showToast('20 km exhausted! Emergency escalated to Hospital Administrator.', 'amber');
        triggerWebNotification('BloodLink Escalation Alert', `Request #${reqId} escalated to Hospital Admin.`);
      } else {
        showToast(
          `${res.action.replaceAll('_', ' ')}: ${res.newlyNotified?.length || 0} new eligible donor(s) notified.`
        );
      }
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setExpanding(false);
    }
  }

  async function handleEscalate(reqId = selectedRequest?.id) {
    if (!reqId) return;
    setExpanding(true);
    try {
      await api.escalateRequest(reqId, 'Critical SLA alert — manual escalation to Hospital Administrator.');
      showToast('Emergency escalated to Hospital Administrator.', 'amber');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setExpanding(false);
    }
  }

  // One-click animated Client Demo Walkthrough
  async function runGuidedClientDemo() {
    if (demoRunning) return;
    setDemoRunning(true);
    setActiveTab('command');
    try {
      showToast('Demo Step 1/4: Raising CRITICAL B- Emergency Request at SRGEC Hospital...');
      const created = await api.createRequest({
        patientName: 'Kiran Kumar V. (Live Demo)',
        bloodGroup: 'B-',
        unitsRequired: 2,
        urgency: 'CRITICAL',
        hospitalName: 'SRGEC Teaching & Emergency Hospital',
        locationName: 'Emergency Trauma Ward, Gudlavalleru',
        latitude: 16.3547,
        longitude: 81.0454,
        contactPhone: '+91-98480-99112',
        notes: 'Live Demo Simulation: 5km -> 10km -> 20km Progressive AI Search',
      });
      const newId = created.request.id;
      setSelectedReqId(newId);
      await refreshAll(user, newId);

      await new Promise((r) => setTimeout(r, 1800));
      showToast('Demo Step 2/4: Expanding to 10 km wave to discover Gudivada & Pamarru donors...');
      await api.expandRequest(newId);
      await refreshAll(user, newId);

      await new Promise((r) => setTimeout(r, 1800));
      showToast('Demo Step 3/4: Expanding to 20 km wave & notifying ranked regional donors...');
      const wave20 = await api.expandRequest(newId);
      await refreshAll(user, newId);

      triggerWebNotification(
        'BloodLink Live Demo Alert',
        `Matched ${wave20.newlyNotified?.length || 0} donors across progressive waves!`
      );
      showToast('Demo Complete! Try switching to "Donor (O-)" or "Admin" in the sidebar to Accept or Escalate.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDemoRunning(false);
    }
  }

  async function handleResetDemo() {
    try {
      await api.resetDemo();
      setSelectedReqId(null);
      let activeUser = user;
      try {
        const me = await api.me();
        activeUser = me.user;
        setUser(activeUser);
      } catch {
        const demo = await api.demoLogin(user?.role || 'ADMIN');
        setStoredToken(demo.token);
        activeUser = demo.user;
        setUser(activeUser);
      }
      await refreshAll(activeUser, null);
      showToast('Demo dataset reset to clean initial state.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function enableBrowserNotifications() {
    if (!('Notification' in window)) {
      showToast('Browser does not support Web Notifications API.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('BloodLink Notifications Enabled', {
        body: 'You will receive real-time emergency donor alerts here.',
      });
      showToast('Web Notifications enabled!');
    } else {
      showToast('Notification permission not granted.', 'amber');
    }
  }

  if (booting) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b1120', color: '#fff' }}>
        <div style={{ textAlign: 'center' }}>
          <HeartPulse size={38} color="#e11d48" />
          <div style={{ marginTop: 10, fontWeight: 700 }}>Initializing BloodLink AI Engine...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '4px 8px 18px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: 'linear-gradient(135deg, #e11d48, #be123c)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HeartPulse size={21} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: '#fff', letterSpacing: '-0.02em' }}>BloodLink</div>
            <div style={{ fontSize: 11, color: '#fda4af', fontWeight: 600 }}>AI Emergency Grid</div>
          </div>
        </div>

        {/* Navigation */}
        <div style={{ display: 'grid', gap: 6, marginTop: 16 }}>
          <button
            className={`nav-item ${activeTab === 'command' ? 'active' : ''}`}
            onClick={() => setActiveTab('command')}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <LayoutDashboard size={17} /> Command & AI Radar
            </span>
            {stats?.activeRequests > 0 && (
              <span className="badge badge-crimson" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                {stats.activeRequests}
              </span>
            )}
          </button>

          <button
            className={`nav-item ${activeTab === 'donors' ? 'active' : ''}`}
            onClick={() => setActiveTab('donors')}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Users size={17} /> Donor Registry
            </span>
            <span style={{ fontSize: 11.5, color: '#94a3b8' }}>{donors.length}</span>
          </button>

          {user.role === 'DONOR' && (
            <button
              className={`nav-item ${activeTab === 'donor' ? 'active' : ''}`}
              onClick={() => setActiveTab('donor')}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BellRing size={17} /> Donor Inbox & Profile
              </span>
              {donorInbox?.notifications?.filter((n) => n.status === 'PENDING').length > 0 && (
                <span className="badge badge-amber" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                  {donorInbox.notifications.filter((n) => n.status === 'PENDING').length}
                </span>
              )}
            </button>
          )}

          {user.role === 'ADMIN' && (
            <button
              className={`nav-item ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldAlert size={17} /> Admin & Escalations
              </span>
              {stats?.escalatedCount > 0 && (
                <span className="badge badge-amber" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                  {stats.escalatedCount}
                </span>
              )}
            </button>
          )}

          <button
            className={`nav-item ${activeTab === 'about' ? 'active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <BookOpen size={17} /> Project & AI Scoring
            </span>
          </button>
        </div>

        {/* Instant Role Switcher for Client Presentation */}
        <div
          style={{
            marginTop: 'auto',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: 8 }}>
            Quick Role Switch (Demo)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
            {['ADMIN', 'REQUESTER', 'DONOR'].map((r) => (
              <button
                key={r}
                onClick={() => switchDemoRole(r)}
                style={{
                  padding: '6px 4px',
                  borderRadius: 7,
                  border: `1px solid ${user.role === r ? '#fb7185' : 'rgba(255,255,255,0.12)'}`,
                  background: user.role === r ? 'rgba(225,29,72,0.28)' : 'transparent',
                  color: user.role === r ? '#fff' : '#cbd5e1',
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {r === 'REQUESTER' ? 'REQ' : r}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>{user.full_name}</div>
          <div style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 10 }}>
            {user.role} • {user.city}
          </div>
          <button
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', borderColor: 'rgba(255,255,255,0.12)' }}
            onClick={handleLogout}
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        {/* Topbar */}
        <header className="topbar">
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.01em' }}>
              {activeTab === 'command' && 'Emergency Matching Command Center'}
              {activeTab === 'donors' && 'Regional Blood Donor Registry'}
              {activeTab === 'donor' && 'Donor Response Inbox & Profile'}
              {activeTab === 'admin' && 'Hospital Administrator Control Console'}
              {activeTab === 'about' && 'BloodLink System Architecture & Credits'}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <span className="live-dot" />
              <span>Live Clinical Grid • Krishna District • Haversine + Progressive Wave Engine</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={enableBrowserNotifications} title="Enable browser push alerts">
              <Bell size={14} /> Web Alerts
            </button>
            <button
              className="btn btn-amber btn-sm"
              onClick={runGuidedClientDemo}
              disabled={demoRunning}
            >
              <Play size={14} /> {demoRunning ? 'Running Demo...' : 'Run Quick Demo'}
            </button>
            <button className="btn btn-secondary btn-sm" onClick={handleResetDemo} title="Reset seeded database">
              <RotateCcw size={14} /> Reset
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => refreshAll()}>
              <RefreshCw size={14} />
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowEmergencyModal(true)}>
              <Siren size={15} /> New Emergency Request
            </button>
          </div>
        </header>

        {/* Toast notification */}
        {toast && (
          <div
            style={{
              position: 'fixed',
              bottom: 22,
              right: 22,
              zIndex: 60,
              background:
                toast.type === 'error'
                  ? '#991b1b'
                  : toast.type === 'amber'
                    ? '#92400e'
                    : '#0f172a',
              color: '#fff',
              padding: '12px 18px',
              borderRadius: 12,
              boxShadow: '0 14px 30px rgba(0,0,0,0.22)',
              fontSize: 13.5,
              fontWeight: 600,
              maxWidth: 420,
              border: '1px solid rgba(255,255,255,0.14)',
            }}
          >
            {toast.message}
          </div>
        )}

        <main className="content-wrap">
          {/* COMMAND CENTER TAB */}
          {activeTab === 'command' && (
            <div style={{ display: 'grid', gap: 22 }}>
              {/* KPI Strip */}
              <div className="grid-4">
                <div className="card card-hover" style={{ padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>ACTIVE EMERGENCIES</span>
                    <Siren size={16} color="#e11d48" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6, color: '#e11d48' }}>
                    {stats?.activeRequests ?? 0}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {stats?.escalatedCount ?? 0} escalated to Admin
                  </div>
                </div>
                <div className="card card-hover" style={{ padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>READY COMPATIBLE DONORS</span>
                    <Users size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6, color: '#10b981' }}>
                    {stats?.availableDonors ?? 0} <span style={{ fontSize: 15, color: '#94a3b8' }}>/ {stats?.totalDonors ?? 0}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Eligibility & 90-day cooldown verified
                  </div>
                </div>
                <div className="card card-hover" style={{ padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>SMART ALERTS DISPATCHED</span>
                    <BellRing size={16} color="#4f46e5" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6, color: '#4f46e5' }}>
                    {stats?.notificationsSent ?? 0}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {stats?.acceptedNotifications ?? 0} donor acceptances
                  </div>
                </div>
                <div className="card card-hover" style={{ padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>VERIFIED DONATIONS</span>
                    <CheckCircle2 size={16} color="#0f172a" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6, color: '#0f172a' }}>
                    {stats?.completedDonations ?? 0}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Audited hospital transfusions
                  </div>
                </div>
              </div>

              {/* Blood Group Readiness Strip */}
              {stats?.bloodGroupDistribution?.length > 0 && (
                <div className="card" style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Regional Blood Group Readiness (Available / Registered)
                    </span>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      Live verified pool across Krishna District
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 8 }}>
                    {stats.bloodGroupDistribution.map((bg) => (
                      <div
                        key={bg.bloodGroup}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: 9,
                          background: bg.ready > 0 ? '#f8fafc' : '#fff1f2',
                          border: `1px solid ${bg.ready > 0 ? '#e2e8f0' : '#fecdd3'}`,
                        }}
                      >
                        <span className="blood-pill" style={{ minWidth: 34, height: 26, fontSize: 12 }}>{bg.bloodGroup}</span>
                        <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: bg.ready > 0 ? '#059669' : '#be123c' }}>
                          {bg.ready}/{bg.total}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {demoRunning && (
                <div
                  style={{
                    background: 'linear-gradient(135deg, #fffbeb 0%, #fff1f2 100%)',
                    border: '1px solid #fda4af',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: '#9f1239',
                  }}
                >
                  <span>Live Guided Emergency Demo Running: Watching 5 km → 10 km → 20 km AI Geo-Waves...</span>
                  <span className="badge badge-crimson">SIMULATION ACTIVE</span>
                </div>
              )}

              {/* Active Requests Selector + Live Haversine Radar */}
              <div className="grid-radar">
                <RadarMap
                  request={selectedRequest}
                  candidates={candidates}
                  onExpand={() => handleExpandSearch(selectedRequest?.id)}
                  onEscalate={() => handleEscalate(selectedRequest?.id)}
                  expanding={expanding}
                />

                {/* Right: Active Emergency Queue */}
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16 }}>Emergency Blood Requests</h3>
                    <button className="btn btn-primary btn-sm" onClick={() => setShowEmergencyModal(true)}>
                      + Raise Request
                    </button>
                  </div>

                  <div style={{ display: 'grid', gap: 10, maxHeight: 465, overflowY: 'auto', paddingRight: 2 }}>
                    {requests.map((r) => {
                      const isSel = selectedRequest?.id === r.id;
                      const pct = Math.min(100, Math.round(((r.units_fulfilled || 0) / Math.max(1, r.units_required)) * 100));
                      const urgencyColor =
                        r.urgency === 'CRITICAL' ? '#e11d48' : r.urgency === 'URGENT' ? '#f59e0b' : '#4f46e5';
                      return (
                        <div
                          key={r.id}
                          onClick={() => handleSelectRequest(r.id)}
                          style={{
                            border: `1.5px solid ${isSel ? '#e11d48' : '#e2e8f0'}`,
                            borderLeft: `4px solid ${urgencyColor}`,
                            background: isSel ? '#fff1f2' : '#ffffff',
                            borderRadius: 11,
                            padding: 13,
                            cursor: 'pointer',
                            transition: 'all 0.14s ease',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                              <span className="blood-pill">{r.blood_group}</span>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: 14 }}>{r.patient_name}</div>
                                <div style={{ fontSize: 12, color: '#64748b' }}>{r.hospital_name}</div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                              {statusBadge(r.status)}
                              <span className="tabular" style={{ fontSize: 11, fontWeight: 700, color: r.urgency === 'CRITICAL' ? '#be123c' : '#475569' }}>
                                {r.urgency} • {r.units_fulfilled}/{r.units_required} units
                              </span>
                            </div>
                          </div>

                          <div className="progress-track" style={{ marginTop: 9, height: 5 }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${pct}%`,
                                background: r.status === 'FULFILLED' ? '#10b981' : urgencyColor,
                              }}
                            />
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 12, color: '#475569' }}>
                            <span>
                              Radius: <strong className="mono">{r.current_radius_km} km</strong> • Notified:{' '}
                              <strong className="tabular">{r.notifications?.length || 0}</strong>
                            </span>
                            <span style={{ color: '#e11d48', fontWeight: 600 }}>
                              {isSel ? 'Inspecting on Radar ●' : 'Click to Inspect →'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* AI Priority Ranking & Transparent Score Breakdown */}
              {selectedRequest && (
                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16 }}>
                        AI Weighted Priority Ranking — Request #{selectedRequest.id} ({selectedRequest.blood_group} for {selectedRequest.patient_name})
                      </h3>
                      <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                        Compatible Groups: <strong>{selectedRequest.compatibleBloodGroups?.join(', ')}</strong> • Formula: Distance (40) + Compatibility (25) + Reliability (20) + Readiness (15)
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span className="badge badge-indigo">
                        <Radio size={12} /> Current Wave: {selectedRequest.current_radius_km} km
                      </span>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Rank & Donor</th>
                          <th>Group</th>
                          <th>Haversine Dist.</th>
                          <th>AI Score</th>
                          <th>Score Breakdown (D / C / R / S)</th>
                          <th>Eligibility & Alert Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidates.map((c, idx) => (
                          <tr key={c.donorId} style={{ opacity: c.qualified || c.notificationStatus ? 1 : 0.65 }}>
                            <td>
                              <div style={{ fontWeight: 700 }}>
                                #{idx + 1} {c.fullName}
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>{c.address}</div>
                            </td>
                            <td>
                              <span className="blood-pill">{c.bloodGroup}</span>
                            </td>
                            <td className="mono" style={{ fontWeight: 700 }}>
                              {c.distanceKm} km
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span className="mono" style={{ fontWeight: 800, fontSize: 15, color: c.qualified ? '#0f172a' : '#64748b' }}>
                                  {c.priorityScore}
                                </span>
                                <div className="progress-track" style={{ width: 64 }}>
                                  <div
                                    className="progress-fill"
                                    style={{
                                      width: `${Math.min(100, c.priorityScore)}%`,
                                      background: c.priorityScore >= 85 ? '#10b981' : c.priorityScore >= 70 ? '#4f46e5' : '#94a3b8',
                                    }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                <span className="badge badge-indigo mono" title="Distance Score (max 40)">
                                  D {c.scoreBreakdown.distanceScore}
                                </span>
                                <span className="badge badge-crimson mono" title="Compatibility Score (max 25)">
                                  C {c.scoreBreakdown.compatibilityScore}
                                </span>
                                <span className="badge badge-emerald mono" title="Reliability Score (max 20)">
                                  R {c.scoreBreakdown.reliabilityScore}
                                </span>
                                <span className="badge badge-amber mono" title="Readiness & Urgency (max 15)">
                                  S {c.scoreBreakdown.readinessScore}
                                </span>
                              </div>
                            </td>
                            <td>
                              {c.notificationStatus ? (
                                <span
                                  className={`badge ${
                                    c.notificationStatus === 'ACCEPTED'
                                      ? 'badge-emerald'
                                      : c.notificationStatus === 'REJECTED'
                                        ? 'badge-crimson'
                                        : 'badge-amber'
                                  }`}
                                >
                                  {c.notificationStatus} (Wave {c.notifiedWaveKm}km)
                                </span>
                              ) : c.qualified ? (
                                <span className="badge badge-indigo">Qualified (Queued)</span>
                              ) : (
                                <span className="badge badge-slate">{c.filterReason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Activity Audit Stream */}
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Activity size={18} color="#e11d48" />
                  <h3 style={{ margin: 0, fontSize: 16 }}>Live System Telemetry & Audit Log</h3>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {(stats?.recentLogs || []).slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '8px 12px',
                        background: '#f8fafc',
                        borderRadius: 9,
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <span className="badge badge-slate" style={{ marginRight: 8 }}>{log.event_type}</span>
                        <strong>{log.actor_name}:</strong> {log.message}
                      </div>
                      <span className="mono" style={{ fontSize: 11.5, color: '#64748b', flexShrink: 0 }}>
                        {log.created_at?.slice(11, 19)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* DONORS REGISTRY TAB */}
          {activeTab === 'donors' && (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Registered Regional Donors</h3>
                  <div style={{ fontSize: 12.5, color: '#64748b' }}>
                    Real-time eligibility, 90-day cooldown tracking & geolocation coordinates
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ width: 220 }}
                    placeholder="Search donor or city..."
                    value={donorSearch}
                    onChange={(e) => setDonorSearch(e.target.value)}
                  />
                  <select
                    className="select"
                    style={{ width: 130 }}
                    value={donorBloodFilter}
                    onChange={(e) => setDonorBloodFilter(e.target.value)}
                  >
                    <option value="ALL">All Groups</option>
                    {['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                  {selectedRequest && (
                    <button
                      type="button"
                      className={`btn btn-sm ${onlyCompatible ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setOnlyCompatible((v) => !v)}
                    >
                      {onlyCompatible
                        ? `Compatible w/ ${selectedRequest.blood_group} ✓`
                        : `Match ${selectedRequest.blood_group}`}
                    </button>
                  )}
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Donor</th>
                      <th>Blood Group</th>
                      <th>Location & Coordinates</th>
                      <th>Availability</th>
                      <th>Eligibility</th>
                      <th>Donations & Reliability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDonors.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{d.full_name}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>{d.phone}</div>
                        </td>
                        <td><span className="blood-pill">{d.blood_group}</span></td>
                        <td>
                          <div>{d.address}</div>
                          <div className="mono" style={{ fontSize: 11.5, color: '#64748b' }}>
                            {d.latitude.toFixed(4)}°N, {d.longitude.toFixed(4)}°E
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${d.is_available ? 'badge-emerald' : 'badge-slate'}`}>
                            {d.is_available ? 'Available' : 'Unavailable'}
                          </span>
                        </td>
                        <td>
                          {d.eligibilityDetails?.eligible ? (
                            <span className="badge badge-emerald">
                              <CheckCircle2 size={12} /> Eligible
                            </span>
                          ) : (
                            <span className="badge badge-amber">
                              Cooldown ({d.eligibilityDetails?.daysRemainingCooldown}d left)
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{d.total_donations} completed</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {Math.round(d.response_rate * 100)}% response • ~{d.avg_response_minutes} min
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DONOR PORTAL TAB */}
          {activeTab === 'donor' && (
            <DonorPortal
              user={user}
              inbox={donorInbox}
              onRefresh={() => refreshAll()}
              onToast={showToast}
            />
          )}

          {/* ADMIN CONSOLE TAB */}
          {activeTab === 'admin' && (
            <AdminConsole
              requests={requests}
              donations={donations}
              adminUsers={adminUsers}
              onRefresh={() => refreshAll()}
              onToast={showToast}
              onSelectRequest={handleSelectRequest}
            />
          )}

          {/* ABOUT & PROJECT BRIEF TAB */}
          {activeTab === 'about' && (
            <div style={{ display: 'grid', gap: 20 }}>
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <Award size={22} color="#e11d48" />
                  <h2 style={{ margin: 0, fontSize: 20 }}>
                    BloodLink — AI-Driven Smart Blood Donor Matching & Emergency Response System
                  </h2>
                </div>
                <p style={{ color: '#475569', lineHeight: 1.7, margin: '0 0 16px' }}>
                  Developed by <strong>Batch D13</strong> (Dept. of Information Technology, Seshadri Rao Gudlavalleru Engineering College, 2026–2027) under the guidance of <strong>Mrs. M. Swathi, M.Tech</strong> (Assistant Professor, Dept. of IT).
                </p>
                <div className="grid-4">
                  {[
                    { name: 'V. Hemaja', roll: '23481A12P0' },
                    { name: 'V. Hema Latha Kumari', roll: '23481A12P3' },
                    { name: 'S. Madhu Pavan', roll: '23481A12M1' },
                    { name: 'Y. Keerthi Sai', roll: '23481A12P5' },
                  ].map((m) => (
                    <div key={m.roll} style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{m.name}</div>
                      <div className="mono" style={{ fontSize: 12.5, color: '#e11d48', marginTop: 2 }}>{m.roll}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <div className="card">
                  <h3 style={{ marginTop: 0, fontSize: 16 }}>Intelligent Matching & Priority Formula</h3>
                  <ul style={{ color: '#475569', lineHeight: 1.8, paddingLeft: 18, margin: 0, fontSize: 13.5 }}>
                    <li><strong>Blood Compatibility Matrix:</strong> Strict ABO + Rh recipient-donor validation.</li>
                    <li><strong>Medical Eligibility Filter:</strong> Availability flag, age (18–65), weight (&ge;50 kg), Hb (&ge;12.5 g/dL), and 90-day post-donation cooldown.</li>
                    <li><strong>Haversine Distance (40 pts):</strong> Great-circle Earth radius distance (R = 6,371 km).</li>
                    <li><strong>Compatibility Weight (25 pts):</strong> Exact group match (25 pts), Universal O- (20 pts), compatible (17.5 pts).</li>
                    <li><strong>Reliability & Readiness (35 pts):</strong> Historical response rate, completed donations, average response latency, and urgency boost.</li>
                  </ul>
                </div>

                <div className="card">
                  <h3 style={{ marginTop: 0, fontSize: 16 }}>Progressive Search & Escalation Architecture</h3>
                  <ul style={{ color: '#475569', lineHeight: 1.8, paddingLeft: 18, margin: 0, fontSize: 13.5 }}>
                    <li><strong>Wave 1 (5 km):</strong> Immediately notifies top-ranked local donors on request creation.</li>
                    <li><strong>Wave 2 (10 km) & Wave 3 (20 km):</strong> Expands search radius while enforcing unique <code className="mono">(request_id, donor_id)</code> deduplication.</li>
                    <li><strong>Emergency Escalation:</strong> Unresolved 20 km cases alert Hospital Administrators with full rejection & response telemetry.</li>
                    <li><strong>Dual Backend Deliverables:</strong> Live runnable Node + SQLite API (<code className="mono">backend/</code>) + Reference Java Spring Boot + MySQL codebase (<code className="mono">backend-springboot/</code>).</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {showEmergencyModal && (
        <EmergencyModal
          onClose={() => setShowEmergencyModal(false)}
          onCreated={async (res) => {
            setShowEmergencyModal(false);
            setSelectedReqId(res.request.id);
            setActiveTab('command');
            await refreshAll(user, res.request.id);
            showToast(
              `Emergency broadcast live! 5 km wave notified ${res.newlyNotified?.length || 0} top-ranked donor(s).`
            );
            triggerWebNotification(
              `CRITICAL: ${res.request.blood_group} Needed`,
              `${res.request.hospital_name} — ${res.newlyNotified?.length || 0} donors alerted in 5 km wave.`
            );
          }}
        />
      )}
    </div>
  );
}
