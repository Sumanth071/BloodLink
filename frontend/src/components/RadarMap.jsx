import React, { useState } from 'react';
import { Crosshair, Radio, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function RadarMap({ request, candidates = [], onExpand, onEscalate, expanding }) {
  const [hovered, setHovered] = useState(null);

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

  const size = 420;
  const cx = size / 2;
  const cy = size / 2;
  // 22 km maps to outer edge (186px radius)
  const maxKm = 22;
  const pxPerKm = 182 / maxKm;

  const currentRadius = request.current_radius_km || 5;

  function projectPoint(lat, lng) {
    const dLatKm = (lat - request.latitude) * 111.32;
    const dLngKm =
      (lng - request.longitude) * 111.32 * Math.cos((request.latitude * Math.PI) / 180);
    // Clamp slightly inside SVG boundary
    const dist = Math.hypot(dLatKm, dLngKm);
    const scale = dist > maxKm ? maxKm / dist : 1;
    const x = cx + dLngKm * scale * pxPerKm;
    const y = cy - dLatKm * scale * pxPerKm;
    return { x, y, clamped: dist > maxKm };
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
        background: 'linear-gradient(160deg, #0b1120 0%, #111c33 100%)',
        color: '#f8fafc',
        border: '1px solid rgba(255,255,255,0.09)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#fb7185', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Radio size={14} /> Haversine Progressive Geo-Radar
          </div>
          <h3 style={{ margin: '4px 0 2px', fontSize: 17, fontWeight: 700 }}>
            {request.hospital_name}
          </h3>
          <div style={{ fontSize: 12.5, color: '#94a3b8' }} className="mono">
            Origin: {request.latitude.toFixed(4)}°N, {request.longitude.toFixed(4)}°E • Need {request.blood_group} ({request.units_fulfilled}/{request.units_required} units)
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {request.status !== 'FULFILLED' && request.status !== 'CANCELLED' && (
            <>
              <button
                className="btn btn-primary btn-sm"
                onClick={onExpand}
                disabled={expanding || request.status === 'ESCALATED'}
                title="Expand progressive search wave (5km -> 10km -> 20km -> Escalate)"
              >
                <Crosshair size={14} />
                {currentRadius < 10
                  ? 'Expand to 10 km'
                  : currentRadius < 20
                    ? 'Expand to 20 km'
                    : 'Check / Escalate'}
              </button>
              {request.status !== 'ESCALATED' && (
                <button
                  className="btn btn-amber btn-sm"
                  onClick={onEscalate}
                  disabled={expanding}
                >
                  <AlertTriangle size={14} /> Escalate
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Progressive Stepper */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {[
          { step: 1, label: '5 km Wave' },
          { step: 2, label: '10 km Wave' },
          { step: 3, label: '20 km Wave' },
          { step: 4, label: 'Admin Escalation' },
        ].map((item) => {
          const reached = activeStep >= item.step;
          const isEscalated = item.step === 4 && request.status === 'ESCALATED';
          return (
            <div
              key={item.step}
              style={{
                padding: '7px 10px',
                borderRadius: 9,
                fontSize: 11.5,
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
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          style={{ width: '100%', maxWidth: 356, height: 'auto', overflow: 'visible' }}
        >
          <defs>
            <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(225, 29, 72, 0.16)" />
              <stop offset="65%" stopColor="rgba(15, 23, 42, 0.4)" />
              <stop offset="100%" stopColor="rgba(11, 17, 32, 0.9)" />
            </radialGradient>
            <linearGradient id="sweepGrad" x1="50%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(244, 63, 94, 0.35)" />
              <stop offset="100%" stopColor="rgba(244, 63, 94, 0)" />
            </linearGradient>
          </defs>

          {/* Outer circle */}
          <circle cx={cx} cy={cy} r={190} fill="url(#radarBg)" stroke="rgba(148,163,184,0.18)" />

          {/* Crosshairs */}
          <line x1={cx - 190} y1={cy} x2={cx + 190} y2={cy} stroke="rgba(148,163,184,0.12)" strokeDasharray="4 4" />
          <line x1={cx} y1={cy - 190} x2={cx} y2={cy + 190} stroke="rgba(148,163,184,0.12)" strokeDasharray="4 4" />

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
                  fill={isActive ? 'rgba(225, 29, 72, 0.07)' : 'none'}
                  stroke={isActive ? '#fb7185' : covered ? 'rgba(251, 113, 133, 0.35)' : 'rgba(148, 163, 184, 0.22)'}
                  strokeWidth={isActive ? 2 : 1}
                  strokeDasharray={isActive ? 'none' : '5 4'}
                />
                <text
                  x={cx + 4}
                  y={cy - rPx + 12}
                  fill={isActive ? '#fda4af' : '#94a3b8'}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {rKm}km
                </text>
              </g>
            );
          })}

          {/* Rotating sweep wedge */}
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
            const isSelected = hovered?.donorId === c.donorId;
            return (
              <g
                key={c.donorId}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHovered(c)}
                onClick={() => setHovered(c)}
              >
                {(c.notificationStatus === 'PENDING' || c.notificationStatus === 'ACCEPTED') && (
                  <circle cx={x} cy={y} r={11} fill={color} opacity={0.25} className="pulse-dot" />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 7.5 : 5.5}
                  fill={color}
                  stroke="#0b1120"
                  strokeWidth={2}
                />
                <text
                  x={x + 8}
                  y={y + 3}
                  fill="#e2e8f0"
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {c.bloodGroup}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Hovered Donor Tooltip Card */}
        {hovered && (
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              right: 8,
              background: 'rgba(15, 23, 42, 0.94)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: 12,
              padding: '10px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              backdropFilter: 'blur(8px)',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{hovered.fullName}</span>
                <span className="badge badge-crimson">{hovered.bloodGroup}</span>
                {hovered.notificationStatus && (
                  <span className="badge badge-amber">{hovered.notificationStatus}</span>
                )}
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                {hovered.city} • {hovered.distanceKm} km away • {hovered.filterReason || 'Eligible & Ready'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#38bdf8' }} className="mono">
                {hovered.priorityScore}
              </div>
              <div style={{ fontSize: 10.5, color: '#94a3b8' }}>AI PRIORITY PTS</div>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 11.5, color: '#cbd5e1', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#e11d48' }} /> Hospital Origin
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#10b981' }} /> Accepted
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#f59e0b' }} /> Notified (Pending)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#38bdf8' }} /> Qualified Candidate
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#64748b' }} /> Filtered / Outside Radius
        </span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#34d399' }}>
          <ShieldCheck size={13} /> Duplicate Alert Guard Active
        </span>
      </div>
    </div>
  );
}
