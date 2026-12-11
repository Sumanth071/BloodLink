import React, { useState } from 'react';
import { HeartPulse, ShieldAlert, UserCheck, MapPin, Sparkles, Lock, Mail, ArrowRight } from 'lucide-react';
import { api } from '../api';

const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login form
  const [email, setEmail] = useState('admin@bloodlink.org');
  const [password, setPassword] = useState('BloodLink@2026');

  // Register form
  const [reg, setReg] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    role: 'DONOR',
    city: 'Gudlavalleru',
    hospitalName: '',
    bloodGroup: 'O+',
    latitude: 16.3547,
    longitude: 81.0454,
    address: 'Knowledge Village, Gudlavalleru',
    age: 23,
    weightKg: 65,
    hemoglobinGDl: 13.8,
  });

  async function handleDemoLogin(role) {
    setError('');
    setLoading(true);
    try {
      const res = await api.demoLogin(role);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(email, password);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.register(reg);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function captureGeolocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReg((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        }));
      },
      () => {
        setError('Could not retrieve GPS location; using Gudlavalleru coordinates.');
      }
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at 12% 15%, #1e1b4b 0%, #0b1120 55%, #190913 100%)',
        color: '#f8fafc',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          maxWidth: 1120,
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 28,
          alignItems: 'stretch',
        }}
      >
        {/* Left Hero Panel */}
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 22,
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #e11d48, #be123c)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 8px 24px rgba(225, 29, 72, 0.4)',
                }}
              >
                <HeartPulse size={25} color="#fff" />
              </div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>BloodLink</div>
                <div style={{ fontSize: 12.5, color: '#fda4af', fontWeight: 600 }}>
                  AI-Driven Smart Donor Matching & Emergency Response
                </div>
              </div>
            </div>

            <h1 style={{ fontSize: 30, lineHeight: 1.2, fontWeight: 800, margin: '0 0 14px' }}>
              Every second counts when saving a life.
            </h1>
            <p style={{ color: '#cbd5e1', fontSize: 14.5, lineHeight: 1.65, margin: '0 0 24px' }}>
              BloodLink replaces fragmented phone calls with an intelligent Haversine priority engine,
              progressive radius search waves (5 km → 10 km → 20 km), duplicate-proof batch alerts,
              and automated hospital escalation.
            </p>

            <div style={{ display: 'grid', gap: 12 }}>
              {[
                {
                  title: 'Weighted AI Priority Ranking',
                  desc: 'Scores donors by distance, ABO/Rh compatibility, response reliability & readiness.',
                },
                {
                  title: 'Progressive Geo-Wave Search',
                  desc: 'Starts at 5 km, expands to 10 km & 20 km automatically without duplicate alerts.',
                },
                {
                  title: 'Emergency Hospital Escalation',
                  desc: 'Flags unresolved critical cases to Hospital Administrators with full telemetry.',
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  style={{
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: 12,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: '#ffffff' }}>{feat.title}</div>
                  <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 2 }}>{feat.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: '1px solid rgba(255,255,255,0.1)',
              fontSize: 12,
              color: '#94a3b8',
              lineHeight: 1.6,
            }}
          >
            <strong style={{ color: '#e2e8f0' }}>Final Project • Batch D13 (2026–2027)</strong>
            <div>Dept. of IT, Seshadri Rao Gudlavalleru Engineering College</div>
            <div>V. Hemaja • V. Hema Latha Kumari • S. Madhu Pavan • Y. Keerthi Sai</div>
            <div style={{ color: '#fda4af' }}>Guided by Mrs. M. Swathi, M.Tech (Assistant Professor)</div>
          </div>
        </div>

        {/* Right Auth & Quick Demo Card */}
        <div
          style={{
            background: '#ffffff',
            color: '#0f172a',
            borderRadius: 22,
            padding: 26,
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          }}
        >
          {/* Quick Client Demo Section */}
          <div
            style={{
              background: 'linear-gradient(135deg, #fff1f2 0%, #eef2ff 100%)',
              border: '1px solid #fecdd3',
              borderRadius: 14,
              padding: 16,
              marginBottom: 22,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: '#be123c', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 10 }}>
              <Sparkles size={14} /> Quick Client Demo — 1-Click Role Access
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleDemoLogin('ADMIN')}
                disabled={loading}
                style={{ flexDirection: 'column', padding: '10px 8px', gap: 3 }}
              >
                <ShieldAlert size={16} />
                <span>Hospital Admin</span>
                <span style={{ fontSize: 10, opacity: 0.85, fontWeight: 500 }}>Console & Verify</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleDemoLogin('REQUESTER')}
                disabled={loading}
                style={{ flexDirection: 'column', padding: '10px 8px', gap: 3, background: '#fff' }}
              >
                <HeartPulse size={16} color="#e11d48" />
                <span>Requester</span>
                <span style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>Raise & Track</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleDemoLogin('DONOR')}
                disabled={loading}
                style={{ flexDirection: 'column', padding: '10px 8px', gap: 3, background: '#fff' }}
              >
                <UserCheck size={16} color="#059669" />
                <span>Donor (O-)</span>
                <span style={{ fontSize: 10, color: '#64748b', fontWeight: 500 }}>Inbox & Profile</span>
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 20, borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => { setMode('login'); setError(''); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => { setMode('register'); setError(''); }}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '10px 12px',
                borderRadius: 10,
                fontSize: 13,
                marginBottom: 14,
              }}
            >
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Email Address</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} color="#64748b" style={{ position: 'absolute', left: 12, top: 11 }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 36 }}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} color="#64748b" style={{ position: 'absolute', left: 12, top: 11 }} />
                  <input
                    className="input"
                    style={{ paddingLeft: 36 }}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={loading} style={{ marginTop: 4 }}>
                {loading ? 'Signing in...' : 'Sign In to BloodLink'} <ArrowRight size={15} />
              </button>
              <div style={{ fontSize: 12, color: '#64748b', background: '#f8fafc', padding: 10, borderRadius: 10 }}>
                <strong>Demo Password:</strong> <span className="mono">BloodLink@2026</span>
                <div>Accounts: <span className="mono">admin@bloodlink.org</span> • <span className="mono">requester@bloodlink.org</span> • <span className="mono">donor@bloodlink.org</span></div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} style={{ display: 'grid', gap: 12 }}>
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="field-label">Full Name</label>
                  <input className="input" value={reg.fullName} onChange={(e) => setReg({ ...reg, fullName: e.target.value })} required />
                </div>
                <div>
                  <label className="field-label">Role</label>
                  <select className="select" value={reg.role} onChange={(e) => setReg({ ...reg, role: e.target.value })}>
                    <option value="DONOR">Blood Donor</option>
                    <option value="REQUESTER">Recipient / Requester</option>
                    <option value="ADMIN">Hospital Administrator</option>
                  </select>
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="field-label">Email</label>
                  <input className="input" type="email" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} required />
                </div>
                <div>
                  <label className="field-label">Phone</label>
                  <input className="input" value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} placeholder="+91-98480-..." required />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="field-label">Password</label>
                  <input className="input" type="password" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} required />
                </div>
                <div>
                  <label className="field-label">City / Area</label>
                  <input className="input" value={reg.city} onChange={(e) => setReg({ ...reg, city: e.target.value })} required />
                </div>
              </div>

              {reg.role === 'DONOR' ? (
                <>
                  <div className="grid-3" style={{ gap: 10 }}>
                    <div>
                      <label className="field-label">Blood Group</label>
                      <select className="select" value={reg.bloodGroup} onChange={(e) => setReg({ ...reg, bloodGroup: e.target.value })}>
                        {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="field-label">Age</label>
                      <input className="input" type="number" min={18} max={65} value={reg.age} onChange={(e) => setReg({ ...reg, age: Number(e.target.value) })} />
                    </div>
                    <div>
                      <label className="field-label">Weight (kg)</label>
                      <input className="input" type="number" min={45} value={reg.weightKg} onChange={(e) => setReg({ ...reg, weightKg: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                      <label className="field-label">Lat / Lng Coordinates</label>
                      <div className="mono" style={{ fontSize: 12.5, padding: '9px 10px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        {reg.latitude}, {reg.longitude}
                      </div>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={captureGeolocation}>
                      <MapPin size={14} /> Use GPS
                    </button>
                  </div>
                </>
              ) : (
                <div>
                  <label className="field-label">Hospital / Organization Name</label>
                  <input className="input" value={reg.hospitalName} onChange={(e) => setReg({ ...reg, hospitalName: e.target.value })} placeholder="e.g. SRGEC Emergency Hospital" />
                </div>
              )}

              <button className="btn btn-primary" type="submit" disabled={loading}>
                {loading ? 'Creating account...' : 'Register & Enter BloodLink'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
