import React, { useState } from 'react';
import { Crosshair, Radio, ShieldCheck, AlertTriangle, Compass } from 'lucide-react';

export default function RadarMap({ request, candidates = [], onExpand, onEscalate, expanding }) {
  const [selectedDonorId, setSelectedDonorId] = useState(null);

  if (!request) {
    return (
      <div
        className="card"
        style={{
          background: '#0b1120',
          color: '#cbd5e1',
          minHeight: 420,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        Select an active blood request to launch the Haversine AI Radar.
      </div>
    );
  }

  const size = 400;
  const cx = size / 2;
  const cy = size / 2;
  const maxKm = 22;
  const pxPerKm = 166 / maxKm;
  const currentRadius = request.current_radius_km || 5;

  const inspected =
    candidates.find((c) => c.donorId === selectedDonorId) ||
    candidates.find((c) => c.notificationStatus === 'ACCEPTED') ||
    candidates.find((c) => c.notificationStatus === 'PENDING') ||
    candidates[0] ||
    null;

  function projectPoint(lat, lng) {
    const dLatKm = (lat - request.latitude) * 111.32;
    const dLngKm =
      (lng - request.longitude) * 111.32 * Math.cos((request.latitude * Math.PI) / 180);
    const dist = Math.hypot(dLatKm, dLngKm);
    const scale = dist > maxKm ? maxKm / dist : 1;
    const x = cx + dLngKm * scale * pxPerKm;
    const y = cy - dLatKm * scale * pxPerKm;
    return { x, y };
  }

  function getMarkerColor(c) {
    if (c.notificationStatus === 'ACCEPTED') return '#10b981';
    if (c.notificationStatus === 'PENDING') return '#f59e0b';
    if (c.notificationStatus === 'REJECTED') return '#ef4444';
    if (c.qualified) return '#38bdf8';
    return '#64748b';
  }

  const activeStep =
    request.status === 'ESCALATED'
      ? 4
      : currentRadius >= 20
        ? 3
        : currentRadius >= 10
          ? 2
          : 1;

  return (
    <div
      className="card"
      style={{
        background: 'linear-gradient(165deg, #0b1120 0%, #111c33 100%)',
        color: '#f8fafc',
        border: '1px solid rgba(255,255,255,0.1)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 14,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: '#fb7185', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <Radio size={13} /> Haversine Progressive Geo-Radar
          </div>
          <h3 style={{ margin: '4px 0 3px', fontSize: 16.5, fontWeight: 700, color: '#ffffff' }}>
            {request.hospital_name}
          </h3>
          <div style={{ fontSize: 12, color: '#94a3b8' }} className="mono">
            {request.latitude.toFixed(4)}°N, {request.longitude.toFixed(4)}°E • Need {request.blood_group} ({request.units_fulfilled}/{request.units_required} units)
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {request.status !== 'FULFILLED' && request.status !== 'CANCELLED' && (
            <>
              <button
                className="btn btn-primary btn-sm"
                onClick={onExpand}
                disabled={expanding || request.status === 'ESCALATED'}
              >
                <Crosshair size={13} />
                {currentRadius < 10
                  ? 'Expand 10 km'
                  : currentRadius < 20
                    ? 'Expand 20 km'
                    : 'Check / Escalate'}
              </button>
              {request.status !== 'ESCALATED' && (
                <button
                  className="btn btn-amber btn-sm"
                  onClick={onEscalate}
                  disabled={expanding}
                >
                  <AlertTriangle size={13} /> Escalate
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Progressive Stepper */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
        {[
          { step: 1, label: '1. 5 km Wave' },
          { step: 2, label: '2. 10 km Wave' },
          { step: 3, label: '3. 20 km Wave' },
          { step: 4, label: '4. Escalation' },
        ].map((item) => {
          const reached = activeStep >= item.step;
          const isEscalated = item.step === 4 && request.status === 'ESCALATED';
          return (
            <div
              key={item.step}
              style={{
                padding: '6px 8px',
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 700,
                textAlign: 'center',
                background: isEscalated
                  ? 'rgba(245, 158, 11, 0.2)'
                  : reached
                    ? 'rgba(225, 29, 72, 0.22)'
                    : 'rgba(255, 255, 255, 0.04)',
                border: `1px solid ${
                  isEscalated
                    ? 'rgba(251, 191, 36, 0.55)'
                    : reached
                      ? 'rgba(251, 113, 133, 0.5)'
                      : 'rgba(255, 255, 255, 0.08)'
                }`,
                color: isEscalated ? '#fcd34d' : reached ? '#fecdd3' : '#64748b',
              }}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {/* SVG Radar */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          style={{ width: '100%', maxWidth: 332, height: 'auto', overflow: 'visible' }}
        >
          <defs>
            <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(225, 29, 72, 0.16)" />
              <stop offset="65%" stopColor="rgba(15, 23, 42, 0.45)" />
              <stop offset="100%" stopColor="rgba(11, 17, 32, 0.92)" />
            </radialGradient>
            <linearGradient id="sweepGrad" x1="50%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(244, 63, 94, 0.34)" />
              <stop offset="100%" stopColor="rgba(244, 63, 94, 0)" />
            </linearGradient>
          </defs>

          <circle cx={cx} cy={cy} r={176} fill="url(#radarBg)" stroke="rgba(148,163,184,0.22)" />
          <line x1={cx - 176} y1={cy} x2={cx + 176} y2={cy} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
          <line x1={cx} y1={cy - 176} x2={cx} y2={cy + 176} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />

          {/* Compass Bearings */}
          <text x={cx} y={cy - 183} textAnchor="middle" fill="#64748b" fontSize="10" fontWeight="700">N</text>
          <text x={cx + 184} y={cy + 3} textAnchor="start" fill="#64748b" fontSize="10" fontWeight="700">E</text>
          <text x={cx} y={cy + 191} textAnchor="middle" fill="#64748b" fontSize="10" fontWeight="700">S</text>
          <text x={cx - 184} y={cy + 3} textAnchor="end" fill="#64748b" fontSize="10" fontWeight="700">W</text>

          {/* 5km, 10km, 20km concentric rings */}
          {[5, 10, 20].map((rKm) => {
            const rPx = rKm * pxPerKm;
            const isActive = currentRadius === rKm;
            const covered = currentRadius >= rKm;
            return (
              <g key={rKm}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={rPx}
                  fill={isActive ? 'rgba(225, 29, 72, 0.08)' : 'none'}
                  stroke={isActive ? '#fb7185' : covered ? 'rgba(251, 113, 133, 0.35)' : 'rgba(148, 163, 184, 0.22)'}
                  strokeWidth={isActive ? 2 : 1}
                  strokeDasharray={isActive ? 'none' : '4 4'}
                />
                <text
                  x={cx + 4}
                  y={cy - rPx + 11}
                  fill={isActive ? '#fda4af' : '#94a3b8'}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {rKm}km
                </text>
              </g>
            );
          })}

          {request.status !== 'FULFILLED' && (
            <g className="radar-sweep" style={{ transformOrigin: `${cx}px ${cy}px` }}>
              <path
                d={`M ${cx} ${cy} L ${cx} ${cy - currentRadius * pxPerKm} A ${currentRadius * pxPerKm} ${currentRadius * pxPerKm} 0 0 1 ${cx + currentRadius * pxPerKm * 0.72} ${cy - currentRadius * pxPerKm * 0.69} Z`}
                fill="url(#sweepGrad)"
              />
            </g>
          )}

          {/* Hospital Origin Pin */}
          <circle cx={cx} cy={cy} r={11} fill="rgba(225, 29, 72, 0.28)" className="pulse-dot" />
          <circle cx={cx} cy={cy} r={5.5} fill="#e11d48" stroke="#ffffff" strokeWidth={2} />

          {/* Donor Nodes */}
          {candidates.map((c) => {
            const { x, y } = projectPoint(c.latitude, c.longitude);
            const color = getMarkerColor(c);
            const isSelected = inspected?.donorId === c.donorId;
            return (
              <g
                key={c.donorId}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setSelectedDonorId(c.donorId)}
                onClick={() => setSelectedDonorId(c.donorId)}
              >
                {(c.notificationStatus === 'PENDING' || c.notificationStatus === 'ACCEPTED' || isSelected) && (
                  <circle cx={x} cy={y} r={isSelected ? 12 : 10} fill={color} opacity={0.28} />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 7 : 5.2}
                  fill={color}
                  stroke={isSelected ? '#ffffff' : '#0b1120'}
                  strokeWidth={2}
                />
                <text
                  x={x + 8}
                  y={y + 3}
                  fill={isSelected ? '#ffffff' : '#cbd5e1'}
                  fontSize="9"
                  fontWeight={isSelected ? '700' : '600'}
                >
                  {c.bloodGroup}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Fixed Telemetry Inspector Strip (No Layout Shift) */}
      <div
        style={{
          background: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: 11,
          padding: '10px 13px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        {inspected ? (
          <>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <Compass size={13} color="#38bdf8" />
                <span>{inspected.fullName}</span>
                <span className="badge badge-crimson">{inspected.bloodGroup}</span>
                {inspected.notificationStatus && (
                  <span className="badge badge-amber">{inspected.notificationStatus}</span>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
                {inspected.city} • <span className="mono">{inspected.distanceKm} km</span> •{' '}
                {inspected.filterReason || 'Eligible & Ready'}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#38bdf8' }} className="mono">
                {inspected.priorityScore}
              </div>
              <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: '0.05em' }}>PRIORITY PTS</div>
            </div>
          </>
        ) : (
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            Hover or click any donor node on the radar to inspect Haversine distance & AI score.
          </div>
        )}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 11, color: '#cbd5e1', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: '#e11d48' }} /> Origin
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: '#10b981' }} /> Accepted
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: '#f59e0b' }} /> Pending
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: '#38bdf8' }} /> Qualified
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: '#64748b' }} /> Filtered
        </span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#34d399' }}>
          <ShieldCheck size={12} /> Duplicate Guard On
        </span>
      </div>
    </div>
  );
}
