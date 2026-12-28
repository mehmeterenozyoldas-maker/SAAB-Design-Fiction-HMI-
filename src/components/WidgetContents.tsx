import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  Flame,
  Minus,
  Navigation,
  Pause,
  Play,
  Plus,
  Radar,
  RotateCcw,
  Route,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  MAX_DRONES,
  MIN_DRONES,
  type FormationPreset,
  type RoeMode,
} from '../scene/tacticalSim';
import {
  Shuffle,
  Layers,
} from 'lucide-react';
import {
  countActiveOverlayLayers,
  getPresetTerrainLayers,
  randomizeTerrainLayers,
  sceneModeFromBase,
  type BaseTerrainId,
  type EngineConfig,
  type EngineTelemetry,
  type HudWidget,
  type SceneState,
  type TerrainLayers,
} from '../engine/widgetTypes';

interface RotaryKnobProps {
  value: number; // 0..1
  label: string;
  accent: string;
  onChange: (next: number) => void;
}

function RotaryKnob({ value, label, accent, onChange }: RotaryKnobProps) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ y: number; orig: number } | null>(null);

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startRef.current = { y: e.clientY, orig: value };
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !startRef.current) return;
    e.stopPropagation();
    const dy = startRef.current.y - e.clientY;
    const next = (startRef.current.orig + dy * 0.0055 + 10) % 1;
    onChange(Math.round(next * 100) / 100);
  };

  const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    startRef.current = null;
  };

  const deg = -135 + value * 270;

  return (
    <div className="flex h-full w-full items-center justify-between gap-3 px-3 py-2">
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={Number(value.toFixed(2))}
        tabIndex={0}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange((value + 0.05) % 1);
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange((value + 0.95) % 1);
        }}
        className="relative flex h-[64px] w-[64px] shrink-0 cursor-ns-resize items-center justify-center rounded-full border border-white/25 bg-[#090e16] touch-none"
      >
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="2.5"
          />
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke={accent}
            strokeWidth="2.5"
            strokeDasharray={`${(value * 169.6).toFixed(1)} 170`}
          />
        </svg>
        <div
          className="relative h-[44px] w-[44px] rounded-full border border-white/15 bg-[#101826]"
          style={{ transform: `rotate(${deg}deg)` }}
        >
          <span
            className="absolute left-1/2 top-1 h-2.5 w-0.5 -translate-x-1/2"
            style={{ backgroundColor: accent }}
          />
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-center font-mono">
        <span className="text-[9px] tracking-wider text-white/50">{label}</span>
        <span className="mt-0.5 text-lg font-semibold leading-none tabular-nums" style={{ color: accent }}>
          {Math.round(value * 360)}°
        </span>
        <span className="mt-1 text-[8px] text-white/40 tabular-nums">
          NORM {value.toFixed(2)} · DRAG
        </span>
      </div>
    </div>
  );
}

interface WidgetContentsProps {
  widget: HudWidget;
  sceneState: SceneState;
  engineConfig: EngineConfig;
  telemetry: EngineTelemetry;
  miniMapRef?: React.RefObject<HTMLDivElement | null>;
  replayActive: boolean;
  replayPlaying: boolean;
  replayCursor: number;
  replaySpeed: 1 | 2;
  onUpdateScene: (patch: Partial<SceneState>) => void;
  onUpdateWidget: (id: string, patch: Partial<HudWidget>) => void;
  onSpawnDrone: () => void;
  onRecallDrone: () => void;
  onSpawnThreat: () => void;
  onDeployFlares: () => void;
  onClearPinOverrides: () => void;
  onAssignDronePin: (droneId: string, pinId: string | null) => void;
  onRadarVector: (u: number, v: number) => void;
  onLockTarget: (threatId: string) => void;
  onClearRoutes: () => void;
  onForceRtb: (droneId: string) => void;
  onReplayToggle: () => void;
  onReplayPlayToggle: () => void;
  onReplayScrub: (cursor: number) => void;
  onReplaySpeedToggle: () => void;
  onCollapseComms: () => void;
}

const FORMATION_OPTIONS: Array<{ id: FormationPreset; label: string; tag: string }> = [
  { id: 'escort_shield', label: 'SHIELD', tag: 'DOME' },
  { id: 'intercept', label: 'INTERCEPT', tag: 'WEDGE' },
  { id: 'ew_screen', label: 'EW', tag: 'JAM' },
  { id: 'recon', label: 'RECON', tag: 'HIGH' },
];

const ROE_OPTIONS: Array<{ id: RoeMode; label: string; title: string }> = [
  { id: 'weapons_free', label: 'FREE', title: 'Weapons Free (auto-engage)' },
  { id: 'pilot_consent', label: 'CONS', title: 'Pilot Consent (approve shots)' },
  { id: 'weapons_hold', label: 'HOLD', title: 'Weapons Hold (defensive only)' },
];

export function WidgetContents({
  widget,
  sceneState,
  engineConfig,
  telemetry,
  miniMapRef,
  replayActive,
  replayPlaying,
  replayCursor,
  replaySpeed,
  onUpdateScene,
  onUpdateWidget,
  onSpawnDrone,
  onRecallDrone,
  onSpawnThreat,
  onDeployFlares,
  onClearPinOverrides,
  onAssignDronePin,
  onRadarVector,
  onLockTarget,
  onClearRoutes,
  onForceRtb,
  onReplayToggle,
  onReplayPlayToggle,
  onReplayScrub,
  onReplaySpeedToggle,
  onCollapseComms,
}: WidgetContentsProps) {
  const accent = engineConfig.style.primaryAccent;
  const secondary = engineConfig.style.secondaryAccent;

  switch (widget.type) {
    case 'stepper': {
      return (
        <div className="flex h-full w-full items-center justify-between px-3">
          {[1, 2, 3, 4].map((step, idx) => {
            const active = sceneState.activeStep === step;
            return (
              <React.Fragment key={step}>
                <button
                  type="button"
                  onClick={() => onUpdateScene({ activeStep: step })}
                  aria-pressed={active}
                  style={
                    active
                      ? { backgroundColor: accent, color: '#060a12', borderColor: accent }
                      : undefined
                  }
                  className={`flex h-6 w-8 items-center justify-center border font-mono text-[10px] font-semibold transition-colors ${
                    active
                      ? ''
                      : 'border-white/20 bg-white/[0.03] text-white/70 hover:text-white'
                  }`}
                >
                  0{step}
                </button>
                {idx < 3 && (
                  <span aria-hidden="true" className="mx-1.5 h-px flex-1 bg-white/18" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      );
    }

    case 'formation_cmd': {
      const droneCount = telemetry.tactical.drones.length;
      const flares = telemetry.tactical.gripen.flares;
      const canSpawn = droneCount < MAX_DRONES;
      const canRecall = droneCount > MIN_DRONES;
      const replayLen = telemetry.tactical.replayLengthSec ?? 0;
      const offsetSec = replayActive ? -((1 - replayCursor) * replayLen) : 0;
      return (
        <div className="flex h-full w-full flex-col justify-between px-2.5 py-1.5 font-mono overflow-hidden">
          {/* Top Engagement Replay Scrubber Strip */}
          <div className="flex items-center gap-1.5 border-b border-white/10 pb-1">
            <span className="font-display text-[9px] font-semibold tracking-wider text-white/85 whitespace-nowrap">
              SWARM CMD
            </span>
            <button
              type="button"
              onClick={onReplayToggle}
              data-testid="btn-replay-toggle"
              className={`border px-1.5 py-0.5 text-[7.5px] font-semibold transition-colors whitespace-nowrap ${
                replayActive
                  ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-[#fde68a]'
                  : 'border-[#22d3ee]/55 bg-[#22d3ee]/14 text-[#22d3ee]'
              }`}
            >
              {replayActive ? 'REPLAY' : 'LIVE'}
            </button>
            <button
              type="button"
              onClick={onReplayPlayToggle}
              aria-label={replayPlaying && replayActive ? 'Pause replay' : 'Play replay'}
              title={replayPlaying && replayActive ? 'Pause replay' : 'Play replay'}
              className="flex h-4 w-4 shrink-0 items-center justify-center border border-white/18 bg-white/[0.03] text-white/80 hover:border-[#22d3ee]"
            >
              {replayPlaying && replayActive ? (
                <Pause className="h-2.5 w-2.5" aria-hidden="true" />
              ) : (
                <Play className="h-2.5 w-2.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              aria-label="Mission replay timeline scrubber"
              min={0}
              max={1}
              step={0.005}
              value={replayActive ? replayCursor : 1}
              onChange={(e) => onReplayScrub(parseFloat(e.target.value))}
              className="td-slider flex-1"
            />
            <span className="w-[44px] text-right text-[7.5px] tabular-nums text-white/60 whitespace-nowrap">
              {replayActive ? `${offsetSec.toFixed(1)}s` : `${droneCount}/${MAX_DRONES}`}
            </span>
            <button
              type="button"
              onClick={onReplaySpeedToggle}
              className="border border-white/15 bg-white/[0.03] px-1 py-0.5 text-[7.5px] tabular-nums text-white/70 hover:text-white"
            >
              {replaySpeed}x
            </button>
          </div>

          {/* Bottom Controls Row: Formations | ROE | Route Draw | Actions */}
          <div className="flex items-center gap-1 pt-1">
            {/* Formation Preset Group */}
            <div className="flex flex-[1.35] gap-1 min-w-0">
              {FORMATION_OPTIONS.map((f) => {
                const active = sceneState.formation === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateScene({ formation: f.id })}
                    style={
                      active
                        ? {
                            borderColor: accent,
                            backgroundColor: 'rgba(34,211,238,0.16)',
                            color: '#ffffff',
                          }
                        : undefined
                    }
                    className={`flex h-9 flex-1 min-w-0 flex-col items-center justify-center border px-0.5 transition-colors ${
                      active
                        ? ''
                        : 'border-white/14 bg-white/[0.02] text-white/65 hover:text-white'
                    }`}
                  >
                    <span className="truncate text-[8px] font-semibold leading-none">{f.label}</span>
                    <span className="mt-0.5 text-[6.5px] opacity-60 leading-none">{f.tag}</span>
                  </button>
                );
              })}
            </div>

            <span className="h-7 w-px bg-white/14 shrink-0" aria-hidden="true" />

            {/* ROE Selector */}
            <div className="flex shrink-0 flex-col gap-0.5">
              <div className="flex gap-0.5">
                {ROE_OPTIONS.map((r) => {
                  const active = sceneState.roeMode === r.id;
                  const activeColor =
                    r.id === 'weapons_free'
                      ? '#22d3ee'
                      : r.id === 'pilot_consent'
                      ? '#f59e0b'
                      : '#94a3b8';
                  return (
                    <button
                      key={r.id}
                      type="button"
                      title={r.title}
                      data-testid={`btn-roe-${r.id}`}
                      aria-pressed={active}
                      onClick={() => onUpdateScene({ roeMode: r.id })}
                      style={
                        active
                          ? { borderColor: activeColor, color: activeColor, backgroundColor: 'rgba(255,255,255,0.06)' }
                          : undefined
                      }
                      className={`flex h-9 items-center justify-center border px-1.5 text-[7.5px] font-semibold transition-colors ${
                        active ? '' : 'border-white/12 bg-white/[0.02] text-white/45 hover:text-white'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <span className="h-7 w-px bg-white/14 shrink-0" aria-hidden="true" />

            {/* Route Draw & Clear */}
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                data-testid="btn-route-draw"
                aria-pressed={sceneState.routeDrawMode}
                title="Toggle multi-waypoint patrol route plotting on 3D terrain or radar"
                onClick={() => onUpdateScene({ routeDrawMode: !sceneState.routeDrawMode })}
                style={
                  sceneState.routeDrawMode
                    ? { borderColor: '#fde047', backgroundColor: 'rgba(253,224,71,0.18)', color: '#fef08a' }
                    : undefined
                }
                className={`flex h-9 items-center gap-0.5 border px-1.5 text-[7.5px] font-semibold ${
                  sceneState.routeDrawMode
                    ? ''
                    : 'border-white/16 bg-white/[0.03] text-white/70 hover:text-white'
                }`}
              >
                <Route className="h-3 w-3" aria-hidden="true" />
                <span>RT</span>
              </button>
              <button
                type="button"
                onClick={onClearRoutes}
                title="Clear plotted patrol routes"
                aria-label="Clear patrol routes"
                className="flex h-9 w-6 items-center justify-center border border-white/14 bg-white/[0.03] text-white/55 hover:border-[#fde047] hover:text-white"
              >
                <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </div>

            <span className="h-7 w-px bg-white/14 shrink-0" aria-hidden="true" />

            {/* Action Buttons */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!canSpawn}
                onClick={onSpawnDrone}
                title="Spawn ACP Wingman"
                className="flex h-9 items-center justify-center border border-white/18 bg-white/[0.03] px-1.5 text-[8px] text-white/90 hover:border-[#22d3ee] disabled:opacity-35"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canRecall}
                onClick={onRecallDrone}
                title="Recall one wingman drone"
                className="flex h-9 w-6 items-center justify-center border border-white/18 bg-white/[0.03] text-white/75 hover:border-white/40 disabled:opacity-35"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onSpawnThreat}
                data-testid="btn-spawn-threat"
                title="Spawn incoming hostile wave"
                className="flex h-9 items-center justify-center gap-1 border border-[#ef4444]/70 bg-[#ef4444]/18 px-2 text-[8px] font-semibold text-[#fca5a5] hover:bg-[#ef4444]/30"
              >
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                <span>THR</span>
              </button>
              <button
                type="button"
                onClick={onDeployFlares}
                disabled={flares <= 0}
                data-testid="btn-deploy-flares"
                title="Deploy chaff & flare burst (F)"
                className="flex h-9 items-center justify-center gap-0.5 border border-[#f59e0b]/65 bg-[#f59e0b]/14 px-1.5 text-[8px] font-semibold text-[#fcd34d] hover:bg-[#f59e0b]/25 disabled:opacity-35"
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                <span className="tabular-nums">{flares}</span>
              </button>
              <button
                type="button"
                onClick={onClearPinOverrides}
                title="Clear vectors and rejoin formation"
                aria-label="Rejoin formation"
                className="flex h-9 w-6 items-center justify-center border border-white/18 bg-white/[0.03] text-white/75 hover:border-[#22d3ee]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    case 'datalink_comms': {
      const { drones, comms } = telemetry.tactical;
      const selectedTarget = sceneState.selectedDroneId;
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5 font-mono overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[10.5px] font-semibold tracking-wider text-white">
                ACP WINGMEN
              </span>
              <span className="text-[9px] tabular-nums" style={{ color: accent }}>
                {drones.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onCollapseComms}
              aria-label="Collapse wingman drawer"
              title="Collapse drawer to edge rail"
              className="flex items-center gap-0.5 border border-white/15 bg-white/[0.03] px-1 py-0.5 text-[8px] text-white/70 hover:border-[#22d3ee] hover:text-white"
            >
              <ChevronLeft className="h-2.5 w-2.5" aria-hidden="true" />
              <span>HIDE</span>
            </button>
          </div>

          {/* Click-to-Vector target selector */}
          <div className="mt-1.5 flex items-center justify-between gap-1 text-[8px]">
            <button
              type="button"
              onClick={() => onUpdateScene({ selectedDroneId: 'ALL' })}
              style={
                selectedTarget === 'ALL'
                  ? {
                      borderColor: secondary,
                      backgroundColor: 'rgba(245,158,11,0.16)',
                      color: '#fde68a',
                    }
                  : undefined
              }
              className={`flex flex-1 items-center justify-center gap-1 border py-1 font-semibold transition-colors ${
                selectedTarget === 'ALL'
                  ? ''
                  : 'border-white/12 bg-white/[0.02] text-white/55 hover:text-white'
              }`}
            >
              <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
              <span>VECTOR ALL</span>
            </button>
            <span className="px-1 text-[7.5px] text-white/40 whitespace-nowrap">
              OR CLICK ACP
            </span>
          </div>

          {/* Wingman status cards */}
          <div className="td-scroll my-1 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {drones.map((d) => {
              const isSelected = selectedTarget === d.id;
              const statusColor =
                d.status === 'INTERCEPTING'
                  ? '#ef4444'
                  : d.status === 'RTB' || d.status === 'REARMING'
                  ? '#fb923c'
                  : d.status === 'VECTORED'
                  ? '#f59e0b'
                  : d.status === 'PATROL'
                  ? '#fde047'
                  : '#22d3ee';
              const statusLabel =
                d.status === 'RTB' && d.rtbReason
                  ? `RTB·${d.rtbReason.slice(0, 3)}`
                  : d.status === 'REARMING'
                  ? 'REARM'
                  : d.status;
              return (
                <div
                  key={d.id}
                  onClick={() =>
                    onUpdateScene({ selectedDroneId: isSelected ? 'ALL' : d.id })
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onUpdateScene({ selectedDroneId: isSelected ? 'ALL' : d.id });
                    }
                  }}
                  style={
                    isSelected
                      ? {
                          borderColor: secondary,
                          backgroundColor: 'rgba(245,158,11,0.09)',
                        }
                      : undefined
                  }
                  className="cursor-pointer border border-white/12 bg-white/[0.025] px-2 py-1 text-[8.5px] transition-colors hover:border-[#22d3ee]/60"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-white truncate">
                      {d.callsign}
                      {d.jammingActive && (
                        <span className="ml-1 text-[7px] text-[#38bdf8]">JAM</span>
                      )}
                      {d.routeCount > 0 && (
                        <span className="ml-1 text-[7px] text-[#fde047]">WP{d.routeCount}</span>
                      )}
                    </span>
                    <span className="text-[7.5px] font-semibold shrink-0" style={{ color: statusColor }}>
                      {statusLabel}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1 text-[7.5px] text-white/60">
                    <span className="tabular-nums">
                      HP {d.integrity}% · F {d.fuel}%
                    </span>
                    <span className="tabular-nums">
                      M {d.ammo}/{d.maxAmmo}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-1 flex-col gap-0.5">
                      <div className="h-[3px] w-full overflow-hidden bg-white/10">
                        <div
                          className="h-full"
                          style={{
                            width: `${d.integrity}%`,
                            backgroundColor:
                              d.integrity > 65 ? '#10b981' : d.integrity > 35 ? '#f59e0b' : '#ef4444',
                          }}
                        />
                      </div>
                      <div className="h-[3px] w-full overflow-hidden bg-white/10">
                        <div
                          className="h-full"
                          style={{
                            width: `${d.fuel}%`,
                            backgroundColor: d.fuel > 40 ? accent : secondary,
                          }}
                        />
                      </div>
                    </div>
                    <select
                      aria-label={`Assign ${d.callsign} spatial pin`}
                      value={d.assignedPinId ?? ''}
                      onChange={(e) => onAssignDronePin(d.id, e.target.value || null)}
                      className="border border-white/15 bg-[#060a12] px-0.5 py-0 text-[7.5px] text-white/85 focus:outline-none"
                    >
                      <option value="">FRM</option>
                      {sceneState.pins.map((p) => (
                        <option key={p.id} value={p.id}>
                          P{p.indexLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      title={`Order ${d.callsign} RTB / Rearm`}
                      onClick={() => onForceRtb(d.id)}
                      disabled={d.status === 'RTB' || d.status === 'REARMING'}
                      className="border border-white/15 bg-[#060a12] px-1 py-0 text-[7px] text-[#fb923c] hover:border-[#fb923c] disabled:opacity-30"
                    >
                      RTB
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Datalink Comms Feed */}
          <div className="max-h-[76px] space-y-0.5 overflow-hidden border-t border-white/10 pt-1">
            <div className="text-[7px] tracking-wider text-white/40">DATALINK LOG</div>
            {comms.slice(0, 3).map((m) => (
              <div key={m.id} className="flex items-start gap-1 text-[7.5px] leading-tight">
                <span className="shrink-0 tabular-nums text-white/40">{m.time}</span>
                <span
                  className="shrink-0 font-semibold"
                  style={{
                    color:
                      m.level === 'alert'
                        ? '#ef4444'
                        : m.level === 'warn'
                        ? '#f59e0b'
                        : '#22d3ee',
                  }}
                >
                  {m.sender}
                </span>
                <span className="truncate text-white/75">{m.text}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'fps_bars': {
      const bars = 12;
      const t = telemetry.activity;
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <div className="flex items-baseline justify-between font-mono">
            <span className="flex items-center gap-1 text-[9px] text-white/55">
              <Radar className="h-3 w-3" style={{ color: accent }} aria-hidden="true" />
              FPS
            </span>
            <span className="text-base font-semibold leading-none tabular-nums" style={{ color: accent }}>
              {telemetry.fps}
            </span>
          </div>
          <div className="flex h-8 items-end gap-1" aria-hidden="true">
            {Array.from({ length: bars }).map((_, i) => {
              const wave = Math.abs(Math.sin(t * 7.2 + i * 0.65));
              const hPct = Math.max(16, Math.min(100, Math.round((wave * 0.72 + t * 0.35) * 100)));
              return (
                <div
                  key={i}
                  className="flex-1 transition-all duration-100"
                  style={{
                    height: `${hPct}%`,
                    backgroundColor:
                      telemetry.tactical.threatLevel === 'HOSTILE' && i > 7
                        ? '#ef4444'
                        : i > 8
                        ? secondary
                        : accent,
                    opacity: 0.45 + wave * 0.55,
                  }}
                />
              );
            })}
          </div>
          <div className="flex justify-between font-mono text-[8.5px] text-white/45">
            <span>AESA {telemetry.tactical.gripen.aesaDeg >= 0 ? '+' : ''}{telemetry.tactical.gripen.aesaDeg}°</span>
            <span className="tabular-nums">{Math.round(t * 100)}%</span>
          </div>
        </div>
      );
    }

    case 'telemetry': {
      const activePin = sceneState.pins.find((p) => p.id === sceneState.activePinId);
      const { threatLevel, interceptCount, threats, activeMissiles, gripen } = telemetry.tactical;
      const threatColor =
        threatLevel === 'HOSTILE' ? '#ef4444' : threatLevel === 'ADVISORY' ? '#f59e0b' : '#22d3ee';
      const outputLabel =
        engineConfig.outputMode === 'composite'
          ? 'UI ENGINE V2'
          : engineConfig.outputMode === '3d_only'
          ? '3D PASS ONLY'
          : 'UI ONLY GRID';
      return (
        <div className="flex h-full w-full flex-col justify-between overflow-hidden px-2.5 py-1.5 font-mono text-[9px] leading-tight">
          <div className="flex items-center justify-between border-b border-white/10 pb-0.5">
            <span className="text-white/45">THREAT</span>
            <span className="font-semibold tabular-nums" style={{ color: threatColor }}>
              {threatLevel} ({threats.length})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/45">INTERCEPTS</span>
            <span className="tabular-nums font-semibold" style={{ color: secondary }}>
              {interceptCount} SPL
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/45">FOX-3 / FLR</span>
            <span className="tabular-nums text-white/90">
              {activeMissiles} / {gripen.flares}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/45">ACTIVE PIN</span>
            <span className="max-w-[104px] truncate" style={{ color: accent }}>
              {activePin ? `${activePin.indexLabel} ${activePin.label}` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-0.5">
            <span className="text-white/45">MODE</span>
            <span className="text-[8px]" style={{ color: secondary }}>
              {outputLabel}
            </span>
          </div>
        </div>
      );
    }

    case 'signal_notes': {
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <div className="font-display text-[10px] font-semibold tracking-wider" style={{ color: accent }}>
            {widget.customTitle ?? 'GRIPEN E · MUM-T'}
          </div>
          <p className="text-[10px] leading-snug text-white/72">
            {widget.customBody}
          </p>
          <div className="flex items-center justify-between border-t border-white/10 pt-1 font-mono text-[8px] text-white/45">
            <span>WAD · ACP</span>
            <span>REV 03</span>
          </div>
        </div>
      );
    }

    case 'minimap': {
      const isEoir = sceneState.mfdMode === 'eoir';
      const gripenTrack = telemetry.miniMapTracks.find((t) => t.kind === 'gripen');
      const aesaRad = ((telemetry.tactical.gripen.aesaDeg ?? 0) * Math.PI) / 180;
      const fanHeading = gripenTrack ? gripenTrack.heading + aesaRad : 0;
      const wezHeading = gripenTrack ? gripenTrack.heading : 0;
      const samSites = telemetry.tactical.samSites ?? [];

      const handleRadarClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (isEoir) return;
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const u = Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width));
        const v = Math.max(0.04, Math.min(0.96, (e.clientY - rect.top) / rect.height));
        onRadarVector(u, v);
      };

      return (
        <div className="relative flex h-full w-full flex-col p-1.5">
          {/* Dual-Mode WAD MFD Header */}
          <div className="flex items-center justify-between gap-1 px-0.5 pb-1 font-mono text-[8px] text-white/70">
            <div className="flex border border-white/18 bg-[#060a12]">
              <button
                type="button"
                data-testid="btn-mfd-bvr"
                aria-pressed={!isEoir}
                onClick={() => onUpdateScene({ mfdMode: 'bvr_wez' })}
                style={!isEoir ? { backgroundColor: accent, color: '#060a12' } : undefined}
                className={`px-1.5 py-0.5 text-[7.5px] font-semibold ${
                  !isEoir ? '' : 'text-white/55 hover:text-white'
                }`}
              >
                BVR WEZ
              </button>
              <button
                type="button"
                data-testid="btn-mfd-eoir"
                aria-pressed={isEoir}
                onClick={() => onUpdateScene({ mfdMode: 'eoir' })}
                style={isEoir ? { backgroundColor: secondary, color: '#060a12' } : undefined}
                className={`px-1.5 py-0.5 text-[7.5px] font-semibold ${
                  isEoir ? '' : 'text-white/55 hover:text-white'
                }`}
              >
                EO/IR
              </button>
            </div>
            <span className="truncate text-[7.5px]" style={{ color: sceneState.routeDrawMode ? '#fde047' : secondary }}>
              {isEoir
                ? telemetry.eoirCallsign
                : sceneState.routeDrawMode
                ? 'PLOT WP'
                : 'VEC/LOCK'}
            </span>
          </div>

          <div
            ref={miniMapRef}
            data-testid="minimap-viewport"
            onClick={handleRadarClick}
            title={
              isEoir
                ? 'Live wingman EO/IR targeting camera feed'
                : sceneState.routeDrawMode
                ? 'Click to append patrol waypoint'
                : 'Click hostile diamond to lock target or empty airspace to vector'
            }
            className={`relative flex-1 overflow-hidden border border-white/20 bg-transparent ${
              isEoir ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            {isEoir ? (
              /* Live EO/IR Targeting Camera Reticle Overlay (transparent center shows WebGL scissor pass) */
              <div className="pointer-events-none absolute inset-0 font-mono">
                {/* Subtle monochrome thermal scanline tint frame border */}
                <div className="absolute inset-0 border-2 border-[#10b981]/35" />
                {/* Corner brackets */}
                <span className="absolute left-2 top-2 h-3 w-3 border-l border-t border-[#10b981]/80" />
                <span className="absolute right-2 top-2 h-3 w-3 border-r border-t border-[#10b981]/80" />
                <span className="absolute bottom-2 left-2 h-3 w-3 border-b border-l border-[#10b981]/80" />
                <span className="absolute bottom-2 right-2 h-3 w-3 border-b border-r border-[#10b981]/80" />
                {/* Center targeting crosshair */}
                <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 border border-[#fde047]/70">
                  <span className="absolute -left-3 top-1/2 h-px w-2.5 -translate-y-1/2 bg-[#10b981]/85" />
                  <span className="absolute -right-3 top-1/2 h-px w-2.5 -translate-y-1/2 bg-[#10b981]/85" />
                  <span className="absolute left-1/2 -top-3 h-2.5 w-px -translate-x-1/2 bg-[#10b981]/85" />
                  <span className="absolute left-1/2 -bottom-3 h-2.5 w-px -translate-x-1/2 bg-[#10b981]/85" />
                </div>
                <div className="absolute left-1.5 top-1 bg-[#050d0b]/80 px-1 text-[7px] font-semibold text-[#6ee7b7]">
                  FLIR · WHOT
                </div>
                <div className="absolute bottom-1 left-1.5 bg-[#050d0b]/80 px-1 text-[7px] text-[#fde68a]">
                  {telemetry.eoirTargetLabel}
                </div>
                <div className="absolute bottom-1 right-1.5 bg-[#050d0b]/80 px-1 text-[7px] tabular-nums text-[#6ee7b7]">
                  RNG {telemetry.eoirRangeNm.toFixed(1)} NM
                </div>
              </div>
            ) : (
              /* Interactive BVR Radar Scope with WEZ, SAM rings, Patrol Routes & Clickable Targets */
              <>
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/12" />
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/12" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-[68%] w-[68%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#22d3ee]/22" />

                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {/* SAM Exclusion Circles */}
                  {samSites.map((s) => {
                    const cx = ((s.x + 0.96) / 1.92) * 100;
                    const cy = ((s.z + 0.96) / 1.92) * 100;
                    const r = (s.radius / 1.92) * 100;
                    return (
                      <circle
                        key={s.id}
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill="#ef4444"
                        fillOpacity="0.10"
                        stroke="#ef4444"
                        strokeOpacity="0.58"
                        strokeWidth="0.7"
                        strokeDasharray="2 2"
                      />
                    );
                  })}

                  {/* Multi-Waypoint Patrol Routes */}
                  {(telemetry.miniMapRoutes ?? []).map((rt) => {
                    const pts = rt.points
                      .map((p) => `${(p.u * 100).toFixed(1)},${(p.v * 100).toFixed(1)}`)
                      .join(' ');
                    return (
                      <polygon
                        key={rt.droneId}
                        points={pts}
                        fill="none"
                        stroke="#fde047"
                        strokeOpacity="0.82"
                        strokeWidth="0.9"
                        strokeDasharray="2 1.5"
                      />
                    );
                  })}

                  {/* Gripen E Weapon Engagement Zone (WEZ) + AESA Sweep Fan */}
                  {gripenTrack && (
                    <>
                      <g
                        transform={`translate(${(gripenTrack.u * 100).toFixed(1)}, ${(gripenTrack.v * 100).toFixed(1)}) rotate(${((wezHeading * 180) / Math.PI).toFixed(1)})`}
                      >
                        <path
                          d="M 0 0 L -22 46 A 51 51 0 0 0 22 46 Z"
                          fill="#f59e0b"
                          fillOpacity="0.06"
                          stroke="#f59e0b"
                          strokeOpacity="0.45"
                          strokeWidth="0.6"
                          strokeDasharray="2.5 1.8"
                        />
                      </g>
                      <g
                        transform={`translate(${(gripenTrack.u * 100).toFixed(1)}, ${(gripenTrack.v * 100).toFixed(1)}) rotate(${((fanHeading * 180) / Math.PI).toFixed(1)})`}
                      >
                        <path
                          d="M 0 0 L -14 34 A 36 36 0 0 0 14 34 Z"
                          fill={telemetry.tactical.gripen.underThreat ? '#f59e0b' : '#22d3ee'}
                          fillOpacity="0.22"
                          stroke={telemetry.tactical.gripen.underThreat ? '#f59e0b' : '#22d3ee'}
                          strokeOpacity="0.58"
                          strokeWidth="0.65"
                        />
                      </g>
                    </>
                  )}
                </svg>

                {/* Spatial Pin Markers */}
                {telemetry.miniMapPins.map((p) => {
                  const left = `${Math.max(4, Math.min(96, p.u * 100)).toFixed(1)}%`;
                  const top = `${Math.max(4, Math.min(96, p.v * 100)).toFixed(1)}%`;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={`Select Pin ${p.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateScene({ activePinId: p.id });
                      }}
                      style={{ left, top }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {p.active ? (
                        <span
                          className="flex h-3.5 w-3.5 items-center justify-center rounded-full border"
                          style={{ borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.22)' }}
                        >
                          <span className="h-1 w-1 rounded-full bg-[#f59e0b]" />
                        </span>
                      ) : (
                        <span className="flex h-1.5 w-1.5 rounded-full bg-white/65" />
                      )}
                    </button>
                  );
                })}

                {/* Live Tactical Radar Tracks */}
                {telemetry.miniMapTracks.map((tr) => {
                  const left = `${Math.max(2, Math.min(98, tr.u * 100)).toFixed(1)}%`;
                  const top = `${Math.max(2, Math.min(98, tr.v * 100)).toFixed(1)}%`;
                  if (tr.kind === 'gripen') {
                    const rot = Math.round((tr.heading * 180) / Math.PI);
                    return (
                      <span
                        key={tr.id}
                        style={{
                          left,
                          top,
                          transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                        }}
                        className="pointer-events-none absolute"
                        aria-label="Gripen E radar track"
                      >
                        <svg width="11" height="11" viewBox="0 0 12 12">
                          <polygon points="6,11 1.5,2 6,4 10.5,2" fill="#f59e0b" />
                        </svg>
                      </span>
                    );
                  }
                  if (tr.kind === 'drone') {
                    const sel = sceneState.selectedDroneId === tr.id;
                    return (
                      <span
                        key={tr.id}
                        style={{ left, top }}
                        className={`pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                          sel
                            ? 'border-[#fde68a] bg-[#f59e0b] ring-2 ring-[#f59e0b]/45'
                            : 'border-[#22d3ee] bg-[#22d3ee]/50'
                        }`}
                      />
                    );
                  }
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      title={`Lock target ${tr.id.toUpperCase()}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onLockTarget(tr.id);
                      }}
                      style={{ left, top }}
                      className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-pointer border ${
                        tr.isPriority
                          ? 'border-[#fde047] bg-[#ef4444] ring-2 ring-[#fde047]/70'
                          : tr.jammed
                          ? 'border-[#38bdf8] bg-[#ef4444]'
                          : 'border-[#ef4444] bg-[#ef4444]/90'
                      }`}
                    />
                  );
                })}
              </>
            )}
          </div>
        </div>
      );
    }

    case 'slider_amp': {
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <div className="flex items-center justify-between font-mono text-[9px]">
            <label htmlFor={`slider-${widget.id}`} className="text-white/65">
              TERRAIN AMP
            </label>
            <span className="tabular-nums" style={{ color: accent }}>
              {sceneState.terrainAmplitude.toFixed(3)}
            </span>
          </div>
          <input
            id={`slider-${widget.id}`}
            type="range"
            min={0.04}
            max={0.42}
            step={0.005}
            value={sceneState.terrainAmplitude}
            onChange={(e) => onUpdateScene({ terrainAmplitude: parseFloat(e.target.value) })}
            className="td-slider"
          />
          <div className="flex justify-between font-mono text-[7.5px] text-white/35">
            <span>0.04</span>
            <span>0.23</span>
            <span>0.42</span>
          </div>
        </div>
      );
    }

    case 'toggle_pulse': {
      const on = sceneState.autoPulse;
      return (
        <div className="flex h-full w-full items-center justify-between px-2.5">
          <span className="font-mono text-[9px] text-white/65">SIM LIVE</span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => onUpdateScene({ autoPulse: !on })}
            className="flex h-7 w-[108px] items-center justify-between border border-white/20 bg-white/[0.04] px-1.5 transition-colors"
          >
            <span className="font-mono text-[9px]" style={{ color: on ? accent : 'rgba(255,255,255,0.45)' }}>
              {on ? 'ACTIVE' : 'HOLD'}
            </span>
            <span className="relative flex h-4 w-9 items-center border border-white/20 bg-[#060a12] p-0.5">
              <span
                className={`h-2.5 w-3.5 transition-transform ${on ? 'translate-x-4' : 'translate-x-0'}`}
                style={{ backgroundColor: on ? accent : 'rgba(255,255,255,0.35)' }}
              />
            </span>
          </button>
        </div>
      );
    }

    case 'mode_select': {
      const layers = sceneState.terrainLayers;
      const activeCount = countActiveOverlayLayers(layers);
      const bases: Array<{ id: BaseTerrainId; tag: string; label: string }> = [
        { id: 'tactical', tag: 'A', label: 'TAC' },
        { id: 'nordic', tag: 'B', label: 'NRD' },
        { id: 'sar', tag: 'C', label: 'SAR' },
      ];
      const chips: Array<{ key: keyof Omit<TerrainLayers, 'base'>; label: string; title: string }> = [
        { key: 'contours', label: 'ISO', title: 'Toggle elevation contour isolines & NATO grid' },
        { key: 'forests', label: 'BIO', title: 'Toggle boreal spruce groves, SAM bunker & relay mast' },
        { key: 'lidar', label: 'VOX', title: 'Toggle 576 LiDAR elevation telemetry pillars' },
        { key: 'pulse', label: 'SWP', title: 'Toggle sweeping radial SAR radar scan pulse' },
        { key: 'samDomes', label: 'SAM', title: 'Toggle red SAM engagement domes' },
        { key: 'corridors', label: 'COR', title: 'Toggle elevated airspace flight corridors' },
        { key: 'clouds', label: 'CLD', title: 'Toggle high-altitude cirrus cloud decks' },
      ];

      const selectBase = (base: BaseTerrainId) => {
        onUpdateScene({
          sceneMode: sceneModeFromBase(base),
          terrainLayers: { ...layers, base },
        });
      };

      const toggleLayer = (key: keyof Omit<TerrainLayers, 'base'>) => {
        onUpdateScene({
          terrainLayers: { ...layers, [key]: !layers[key] },
        });
      };

      const enableAll = () => {
        onUpdateScene({
          terrainLayers: {
            ...layers,
            contours: true,
            forests: true,
            lidar: true,
            pulse: true,
            samDomes: true,
            corridors: true,
            clouds: true,
          },
        });
      };

      const randomize = () => {
        const next = randomizeTerrainLayers(Date.now() * 0.001 + activeCount, layers.base);
        onUpdateScene({
          sceneMode: sceneModeFromBase(next.base),
          terrainLayers: next,
        });
      };

      const resetPreset = () => {
        const preset = getPresetTerrainLayers(sceneModeFromBase(layers.base));
        onUpdateScene({ terrainLayers: preset });
      };

      return (
        <div className="flex h-full w-full flex-col justify-between p-1.5">
          <div className="flex items-center justify-between px-0.5 font-mono text-[8px]">
            <span className="flex items-center gap-1 text-white/60">
              <Layers className="h-2.5 w-2.5" style={{ color: accent }} />
              LAYER MIX
            </span>
            <div className="flex items-center gap-1">
              <span className="text-[7.5px] text-white/45">{activeCount}/7</span>
              <button
                type="button"
                onClick={enableAll}
                title="Stack all visual modules together"
                className="border border-white/15 px-1 py-[1px] text-[7.5px] text-white/70 transition-colors hover:border-cyan-400/60 hover:text-cyan-300"
              >
                ALL
              </button>
              <button
                type="button"
                onClick={randomize}
                title="Randomize terrain base & module combination"
                className="flex items-center gap-0.5 border border-amber-400/35 bg-amber-400/10 px-1 py-[1px] text-[7.5px] text-amber-300 transition-colors hover:bg-amber-400/20"
              >
                <Shuffle className="h-2 w-2" />
                MIX
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {bases.map((b) => {
              const active = layers.base === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  title={`Switch base terrain to ${b.id.toUpperCase()} while keeping stacked layers`}
                  onClick={() => selectBase(b.id)}
                  style={
                    active
                      ? {
                          borderColor: accent,
                          color: '#ffffff',
                          backgroundColor: 'rgba(34,211,238,0.18)',
                        }
                      : undefined
                  }
                  className={`flex items-center justify-center gap-1 border py-0.5 font-mono text-[8.5px] transition-colors ${
                    active ? '' : 'border-white/12 text-white/55 hover:text-white'
                  }`}
                >
                  <span className="text-[7.5px] opacity-65">{b.tag}</span>
                  <span>{b.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-1">
            {chips.map((c) => {
              const on = layers[c.key];
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={on}
                  title={c.title}
                  onClick={() => toggleLayer(c.key)}
                  style={
                    on
                      ? {
                          borderColor: accent,
                          color: '#e0f2fe',
                          backgroundColor: 'rgba(34,211,238,0.16)',
                        }
                      : undefined
                  }
                  className={`border py-[3px] text-center font-mono text-[8px] transition-colors ${
                    on ? '' : 'border-white/10 bg-black/25 text-white/35 hover:text-white/70'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={resetPreset}
              title="Reset layers to the current base mode's default preset"
              className="border border-white/12 bg-black/25 py-[3px] text-center font-mono text-[8px] text-white/50 transition-colors hover:border-white/30 hover:text-white"
            >
              RST
            </button>
          </div>
        </div>
      );
    }

    case 'wheel_light': {
      return (
        <RotaryKnob
          value={sceneState.lightAzimuth}
          label="LIGHT AZIM"
          accent={accent}
          onChange={(lightAzimuth) => onUpdateScene({ lightAzimuth })}
        />
      );
    }

    case 'extra_wheel': {
      return (
        <RotaryKnob
          value={widget.customValue ?? 0.5}
          label={widget.customTitle ?? 'AUX'}
          accent={secondary}
          onChange={(v) => onUpdateWidget(widget.id, { customValue: v })}
        />
      );
    }

    case 'extra_toggle': {
      const on = Boolean(widget.customBool);
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <span className="font-mono text-[10px] text-white/60">
            {widget.customTitle ?? 'GATE'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => onUpdateWidget(widget.id, { customBool: !on })}
            className="flex h-7 w-full items-center justify-between border border-white/20 bg-white/[0.04] px-2 font-mono text-[10px]"
          >
            <span style={{ color: on ? secondary : 'rgba(255,255,255,0.45)' }}>
              {on ? 'ACTIVE' : 'BYPASS'}
            </span>
            <span
              className="h-2.5 w-2.5"
              style={{ backgroundColor: on ? secondary : 'rgba(255,255,255,0.25)' }}
            />
          </button>
        </div>
      );
    }

    case 'extra_graph': {
      const a = telemetry.activity;
      const pts = Array.from({ length: 18 })
        .map((_, i) => {
          const x = (i / 17) * 188;
          const y = 30 - Math.sin(i * 0.7 + a * 8) * (10 + a * 12);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <span className="font-mono text-[9px] text-white/55">
            {widget.customTitle ?? 'SIGNAL TRACE'}
          </span>
          <svg viewBox="0 0 188 60" className="h-14 w-full border border-white/10 bg-[#05080d]">
            <polyline fill="none" stroke={secondary} strokeWidth="1.5" points={pts} />
          </svg>
        </div>
      );
    }

    case 'extra_note': {
      return (
        <div className="flex h-full w-full flex-col justify-between p-2.5">
          <span className="font-mono text-[10px] font-semibold" style={{ color: accent }}>
            {widget.customTitle ?? 'Note'}
          </span>
          <p className="text-[11px] leading-snug text-white/70">{widget.customBody}</p>
        </div>
      );
    }
  }
}
