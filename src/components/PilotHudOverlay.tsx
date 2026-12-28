import React from 'react';
import type { EngineTelemetry } from '../engine/widgetTypes';

interface PilotHudOverlayProps {
  telemetry: EngineTelemetry;
  formationLabel: string;
  roeLabel: string;
}

export function PilotHudOverlay({ telemetry, formationLabel, roeLabel }: PilotHudOverlayProps) {
  const { gripen, threatLevel, interceptCount, rwrBearings, activeMissiles } = telemetry.tactical;
  const heading = gripen.headingDeg;
  const bank = gripen.bankDeg;
  const pitch = gripen.pitchDeg;
  const speed = gripen.airspeedKt;
  const alt = gripen.altitudeFt;
  const underThreat = threatLevel !== 'CLEAR';

  const hudColor = '#22d3ee';
  const warnColor = underThreat ? '#ef4444' : '#f59e0b';

  // Compass ticks centered around current heading
  const compassTicks = [-30, -20, -10, 0, 10, 20, 30].map((offset) => {
    const deg = ((heading + offset) % 360 + 360) % 360;
    return { offset, label: String(Math.round(deg)).padStart(3, '0') };
  });

  // AESA scan arc path relative to RWR center (forward = -90deg in SVG)
  const aesaRad = (gripen.aesaDeg * Math.PI) / 180;
  const fanHalf = (22 * Math.PI) / 180;
  const rFan = 39;
  const ax1 = Math.sin(aesaRad - fanHalf) * rFan;
  const ay1 = -Math.cos(aesaRad - fanHalf) * rFan;
  const ax2 = Math.sin(aesaRad + fanHalf) * rFan;
  const ay2 = -Math.cos(aesaRad + fanHalf) * rFan;
  const aesaArcPath = `M 0 0 L ${ax1.toFixed(1)} ${ay1.toFixed(1)} A ${rFan} ${rFan} 0 0 1 ${ax2.toFixed(1)} ${ay2.toFixed(1)} Z`;

  return (
    <div
      data-testid="pilot-hud-overlay"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden font-mono"
    >
      {/* Center SVG Pitch Ladder, Flight Path Reticle, Heading Tape, RWR & CM Readout */}
      <svg
        viewBox="0 0 1000 620"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Top Heading Compass Tape */}
        <g transform="translate(500, 128)">
          <line x1="-180" y1="0" x2="180" y2="0" stroke={hudColor} strokeOpacity="0.45" strokeWidth="1" />
          <polygon points="0,4 -6,12 6,12" fill={hudColor} />
          {compassTicks.map((t) => {
            const x = t.offset * 5.2;
            const isMajor = t.offset % 20 === 0 || t.offset === 0;
            return (
              <g key={t.offset} transform={`translate(${x}, 0)`}>
                <line
                  x1="0"
                  y1={isMajor ? -10 : -5}
                  x2="0"
                  y2="0"
                  stroke={hudColor}
                  strokeOpacity={t.offset === 0 ? '1' : '0.65'}
                  strokeWidth={t.offset === 0 ? '1.8' : '1'}
                />
                {isMajor && t.offset !== 0 && (
                  <text
                    x="0"
                    y="-16"
                    fill={hudColor}
                    fillOpacity="0.82"
                    fontSize="11"
                    textAnchor="middle"
                  >
                    {t.label}
                  </text>
                )}
              </g>
            );
          })}
          <rect
            x="-26"
            y="-34"
            width="52"
            height="18"
            fill="#060a12"
            fillOpacity="0.9"
            stroke={hudColor}
            strokeWidth="1"
          />
          <text x="0" y="-21" fill="#e6edf5" fontSize="11" fontWeight="600" textAnchor="middle">
            {String(heading).padStart(3, '0')}°
          </text>
        </g>

        {/* Left Airspeed Tape */}
        <g transform="translate(274, 294)">
          <line x1="0" y1="-96" x2="0" y2="96" stroke={hudColor} strokeOpacity="0.45" strokeWidth="1" />
          {[-40, -20, 0, 20, 40].map((d) => (
            <g key={d} transform={`translate(0, ${d * 2.05})`}>
              <line x1="-10" y1="0" x2="0" y2="0" stroke={hudColor} strokeOpacity="0.6" strokeWidth="1" />
              {d !== 0 && (
                <text x="-15" y="4" fill={hudColor} fillOpacity="0.65" fontSize="10" textAnchor="end">
                  {speed - d}
                </text>
              )}
            </g>
          ))}
          <rect
            x="-64"
            y="-13"
            width="58"
            height="26"
            fill="#060a12"
            fillOpacity="0.88"
            stroke={hudColor}
            strokeWidth="1.2"
          />
          <text x="-35" y="4" fill="#e6edf5" fontSize="13" fontWeight="600" textAnchor="middle">
            {speed}
          </text>
          <text x="-35" y="-20" fill={hudColor} fontSize="9" textAnchor="middle" fillOpacity="0.85">
            KIAS
          </text>
        </g>

        {/* Right Altitude Tape */}
        <g transform="translate(726, 294)">
          <line x1="0" y1="-96" x2="0" y2="96" stroke={hudColor} strokeOpacity="0.45" strokeWidth="1" />
          {[-400, -200, 0, 200, 400].map((d) => (
            <g key={d} transform={`translate(0, ${(d / 10) * 2.05})`}>
              <line x1="0" y1="0" x2="10" y2="0" stroke={hudColor} strokeOpacity="0.6" strokeWidth="1" />
              {d !== 0 && (
                <text x="16" y="4" fill={hudColor} fillOpacity="0.65" fontSize="10" textAnchor="start">
                  {Math.round((alt - d) / 100)}00
                </text>
              )}
            </g>
          ))}
          <rect
            x="6"
            y="-13"
            width="68"
            height="26"
            fill="#060a12"
            fillOpacity="0.88"
            stroke={hudColor}
            strokeWidth="1.2"
          />
          <text x="40" y="4" fill="#e6edf5" fontSize="12" fontWeight="600" textAnchor="middle">
            {alt.toLocaleString()}
          </text>
          <text x="40" y="-20" fill={hudColor} fontSize="9" textAnchor="middle" fillOpacity="0.85">
            FT MSL
          </text>
        </g>

        {/* Horizon & Pitch Ladder */}
        <g transform={`translate(500, 294) rotate(${(-bank * 0.5).toFixed(1)}) translate(0, ${(pitch * 3).toFixed(1)})`}>
          <line x1="-150" y1="0" x2="-40" y2="0" stroke={hudColor} strokeOpacity="0.65" strokeWidth="1.2" />
          <line x1="40" y1="0" x2="150" y2="0" stroke={hudColor} strokeOpacity="0.65" strokeWidth="1.2" />
          {[-20, -10, 10, 20].map((deg) => {
            const y = -deg * 4.2;
            const dashed = deg < 0 ? '6 4' : undefined;
            return (
              <g key={deg} transform={`translate(0, ${y})`}>
                <line
                  x1="-70"
                  y1="0"
                  x2="-28"
                  y2="0"
                  stroke={hudColor}
                  strokeOpacity="0.52"
                  strokeWidth="1"
                  strokeDasharray={dashed}
                />
                <line
                  x1="28"
                  y1="0"
                  x2="70"
                  y2="0"
                  stroke={hudColor}
                  strokeOpacity="0.52"
                  strokeWidth="1"
                  strokeDasharray={dashed}
                />
                <text x="-78" y="4" fill={hudColor} fillOpacity="0.72" fontSize="9" textAnchor="end">
                  {Math.abs(deg)}
                </text>
                <text x="78" y="4" fill={hudColor} fillOpacity="0.72" fontSize="9" textAnchor="start">
                  {Math.abs(deg)}
                </text>
              </g>
            );
          })}
        </g>

        {/* Fixed Flight Path Vector / Gun Reticle */}
        <g transform="translate(500, 294)">
          <circle cx="0" cy="0" r="9" fill="none" stroke={hudColor} strokeWidth="1.6" />
          <line x1="-22" y1="0" x2="-9" y2="0" stroke={hudColor} strokeWidth="1.6" />
          <line x1="9" y1="0" x2="22" y2="0" stroke={hudColor} strokeWidth="1.6" />
          <line x1="0" y1="-16" x2="0" y2="-9" stroke={hudColor} strokeWidth="1.6" />
        </g>

        {/* Lower-Left Countermeasures & AESA Telemetry Block */}
        <g transform="translate(274, 466)">
          <rect
            x="-58"
            y="-34"
            width="116"
            height="68"
            fill="#060a12"
            fillOpacity="0.86"
            stroke={underThreat ? '#ef4444' : hudColor}
            strokeOpacity="0.55"
            strokeWidth="1"
          />
          <text x="-48" y="-17" fill={hudColor} fontSize="8.5" fillOpacity="0.8">
            EW / SENSORS
          </text>
          <text x="-48" y="0" fill="#e6edf5" fontSize="10" fontWeight="600">
            FLR {String(gripen.flares).padStart(2, '0')}/{gripen.maxFlares}
          </text>
          <text x="-48" y="14" fill="#f59e0b" fontSize="9.5">
            AESA {gripen.aesaDeg >= 0 ? '+' : ''}{gripen.aesaDeg}°
          </text>
          <text x="-48" y="27" fill="#94a3b8" fontSize="8.5">
            FOX-3 ACT {activeMissiles}
          </text>
        </g>

        {/* Lower-Right Directional RWR Threat Bearing Circle */}
        <g transform="translate(726, 466)">
          <circle cx="0" cy="0" r="42" fill="#060a12" fillOpacity="0.86" stroke={underThreat ? '#ef4444' : hudColor} strokeOpacity="0.65" strokeWidth="1.1" />
          <circle cx="0" cy="0" r="24" fill="none" stroke={hudColor} strokeOpacity="0.22" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1="-42" y1="0" x2="42" y2="0" stroke={hudColor} strokeOpacity="0.16" strokeWidth="0.8" />
          <line x1="0" y1="-42" x2="0" y2="42" stroke={hudColor} strokeOpacity="0.16" strokeWidth="0.8" />

          {/* Sweeping AESA scan fan */}
          <path d={aesaArcPath} fill={underThreat ? '#f59e0b' : '#22d3ee'} fillOpacity="0.18" stroke={underThreat ? '#f59e0b' : '#22d3ee'} strokeOpacity="0.55" strokeWidth="0.8" />

          {/* Ownship nose marker */}
          <polygon points="0,-5 -4,4 0,2 4,4" fill="#f59e0b" />

          {/* RWR threat bearing pips */}
          {rwrBearings.map((rb) => {
            const rad = (rb.relativeDeg * Math.PI) / 180;
            const ringR = rb.eta < 5 ? 18 : Math.min(36, Math.max(18, rb.distance * 24));
            const px = Math.sin(rad) * ringR;
            const py = -Math.cos(rad) * ringR;
            return (
              <g key={rb.id} transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)})`}>
                <line
                  x1="0"
                  y1="0"
                  x2={(-px * 0.35).toFixed(1)}
                  y2={(-py * 0.35).toFixed(1)}
                  stroke="#ef4444"
                  strokeOpacity="0.55"
                  strokeWidth="0.9"
                />
                <polygon
                  points="0,-4.5 4.5,0 0,4.5 -4.5,0"
                  fill="#ef4444"
                  stroke={rb.locked ? '#f59e0b' : '#fca5a5'}
                  strokeWidth="1"
                />
              </g>
            );
          })}

          <rect x="-26" y="-56" width="52" height="12" fill="#060a12" fillOpacity="0.88" stroke={underThreat ? '#ef4444' : hudColor} strokeOpacity="0.45" strokeWidth="0.6" />
          <text x="0" y="-47" fill={underThreat ? '#fca5a5' : hudColor} fontSize="8" fontWeight="600" textAnchor="middle">
            RWR {rwrBearings.length > 0 ? `(${rwrBearings.length})` : 'CLR'}
          </text>
        </g>

        {/* Top-Center Mode Status Readout (clear of aircraft silhouette & afterburner) */}
        <g transform="translate(500, 174)">
          <rect
            x="-138"
            y="-12"
            width="276"
            height="24"
            fill="#060a12"
            fillOpacity="0.86"
            stroke={warnColor}
            strokeOpacity="0.7"
            strokeWidth="1"
          />
          <text x="0" y="3.5" fill={warnColor} fontSize="9" fontWeight="600" textAnchor="middle">
            {underThreat ? `WARNING · ${threatLevel}` : `MUM-T · ${formationLabel}`} · {roeLabel} · SPL {interceptCount}
          </text>
        </g>
      </svg>

      {/* 3D Projected Wingman & Threat Target Lock Boxes */}
      {telemetry.projectedTracks.map((tr) => {
        if (!tr.visible || tr.kind === 'gripen') return null;
        if (tr.screenX < 24 || tr.screenX > window.innerWidth - 24 || tr.screenY < 24 || tr.screenY > window.innerHeight - 24) {
          return null;
        }
        const isThreat = tr.kind === 'threat_missile' || tr.kind === 'threat_drone';
        const color = isThreat ? '#ef4444' : tr.locked ? '#f59e0b' : '#22d3ee';
        return (
          <div
            key={tr.id}
            style={{
              left: `${tr.screenX.toFixed(1)}px`,
              top: `${tr.screenY.toFixed(1)}px`,
              transform: 'translate(-50%, -50%)',
              borderColor: color,
              color,
            }}
            className="absolute flex flex-col items-center pointer-events-none"
          >
            <div
              className="h-5 w-5 border-2"
              style={{
                borderColor: color,
                transform: isThreat ? 'rotate(45deg)' : undefined,
              }}
            />
            <span className="mt-1 whitespace-nowrap bg-[#060a12]/90 px-1 text-[9px] font-semibold">
              {tr.label}
              {isThreat && tr.eta !== undefined ? ` ${tr.eta.toFixed(1)}s` : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}
