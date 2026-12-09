import React, { useState } from 'react';
import { X, Siren, MapPin, Zap } from 'lucide-react';
import { api } from '../api';

const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

const PRESET_HOSPITALS = [
  {
    name: 'SRGEC Teaching & Emergency Hospital',
    location: 'Gudlavalleru Medical Campus',
    lat: 16.3547,
    lng: 81.0454,
  },
  {
    name: 'Area Hospital Gudivada',
    location: 'Gudivada Central Wing',
    lat: 16.4345,
    lng: 80.9955,
  },
  {
    name: 'District Govt Hospital Machilipatnam',
    location: 'Machilipatnam Coastal Zone',
    lat: 16.1875,
    lng: 81.1389,
  },
];

export default function EmergencyModal({ onClose, onCreated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    patientName: '',
    bloodGroup: 'A+',
    unitsRequired: 2,
    urgency: 'CRITICAL',
    hospitalName: PRESET_HOSPITALS[0].name,
    locationName: PRESET_HOSPITALS[0].location,
    latitude: PRESET_HOSPITALS[0].lat,
    longitude: PRESET_HOSPITALS[0].lng,
    contactPhone: '+91-98480-22001',
    notes: 'Urgent emergency transfusion required.',
  });

  function applyPreset(idx) {
    const p = PRESET_HOSPITALS[idx];
    setForm((prev) => ({
      ...prev,
      hospitalName: p.name,
      locationName: p.location,
      latitude: p.lat,
      longitude: p.lng,
    }));
  }

  function useBrowserGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setForm((prev) => ({
        ...prev,
        latitude: Number(pos.coords.latitude.toFixed(4)),
        longitude: Number(pos.coords.longitude.toFixed(4)),
      }));
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.createRequest(form);
      onCreated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(11, 17, 32, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
        padding: 16,
      }}
    >
      <div className="card" style={{ maxWidth: 580, width: '100%', padding: 24, maxHeight: '92vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: '#ffe4e6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Siren size={20} color="#e11d48" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>Raise Emergency Blood Request</h3>
              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                Immediately triggers 5 km AI donor ranking & notification wave
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && (
          <div style={{ background: '#fef2f2', color: '#b91c1c', padding: 10, borderRadius: 8, fontSize: 13, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 13 }}>
          <div className="grid-2" style={{ gap: 12 }}>
            <div>
              <label className="field-label">Patient Name</label>
              <input
                className="input"
                placeholder="e.g. Anand Rao G."
                value={form.patientName}
                onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="field-label">Contact Phone</label>
              <input
                className="input"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid-3" style={{ gap: 12 }}>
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
              <label className="field-label">Units Required</label>
              <input
                className="input"
                type="number"
                min={1}
                max={10}
                value={form.unitsRequired}
                onChange={(e) => setForm({ ...form, unitsRequired: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="field-label">Urgency</label>
              <select
                className="select"
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              >
                <option value="CRITICAL">CRITICAL (Immediate)</option>
                <option value="URGENT">URGENT (&lt; 2 hrs)</option>
                <option value="NORMAL">NORMAL (Scheduled)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Hospital Location Preset (Quick Select)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PRESET_HOSPITALS.map((h, i) => (
                <button
                  key={h.name}
                  type="button"
                  className={`btn btn-sm ${form.hospitalName === h.name ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => applyPreset(i)}
                >
                  {h.name.split(' ')[0]} ({h.location.split(' ')[0]})
                </button>
              ))}
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div>
              <label className="field-label">Hospital Name</label>
              <input
                className="input"
                value={form.hospitalName}
                onChange={(e) => setForm({ ...form, hospitalName: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="field-label">Ward / Area</label>
              <input
                className="input"
                value={form.locationName}
                onChange={(e) => setForm({ ...form, locationName: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label className="field-label">Latitude</label>
              <input
                className="input mono"
                type="number"
                step="0.0001"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="field-label">Longitude</label>
              <input
                className="input mono"
                type="number"
                step="0.0001"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
              />
            </div>
            <button type="button" className="btn btn-secondary" onClick={useBrowserGps}>
              <MapPin size={15} /> GPS
            </button>
          </div>

          <div>
            <label className="field-label">Clinical Notes</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Zap size={15} /> {loading ? 'Matching Donors...' : 'Broadcast & Run 5 km AI Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
