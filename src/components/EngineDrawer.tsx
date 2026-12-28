import React, { useState } from 'react';
import { Camera, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  TERRAIN_ANCHOR_PRESETS,
  type EngineConfig,
  type OutputModeId,
  type SceneState,
  type SpatialPin,
  type TextOrientationMode,
  type WidgetMode,
} from '../engine/widgetTypes';

type DrawerTab = 'engine' | 'output' | 'style' | 'spatial';

interface EngineDrawerProps {
  open: boolean;
  sceneState: SceneState;
  engineConfig: EngineConfig;
  onClose: () => void;
  onUpdateScene: (patch: Partial<SceneState>) => void;
  onUpdatePin: (id: string, patch: Partial<SpatialPin>) => void;
  onAddPin: () => void;
  onUpdateConfig: (patch: Partial<EngineConfig>) => void;
  onUpdateStyle: (patch: Partial<EngineConfig['style']>) => void;
  onSpawnWidget: (kind: 'extra_wheel' | 'extra_toggle' | 'extra_graph' | 'extra_note') => void;
  onSetAllMode: (mode: WidgetMode) => void;
  onResetModules: () => void;
  onClearAllWidgets: () => void;
  onExportPng: () => void;
  onSpawnDrone: () => void;
  onSpawnThreat: () => void;
  onDeployFlares: () => void;
  onClearPinOverrides: () => void;
  onClearRoutes: () => void;
}

export function EngineDrawer({
  open,
  sceneState,
  engineConfig,
  onClose,
  onUpdateScene,
  onUpdatePin,
  onAddPin,
  onUpdateConfig,
  onUpdateStyle,
  onSpawnWidget,
  onSetAllMode,
  onResetModules,
  onClearAllWidgets,
  onExportPng,
  onSpawnDrone,
  onSpawnThreat,
  onDeployFlares,
  onClearPinOverrides,
  onClearRoutes,
}: EngineDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('engine');
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const activePin = sceneState.pins.find((p) => p.id === sceneState.activePinId) ?? sceneState.pins[0];
  const accent = engineConfig.style.primaryAccent;

  const tabs: Array<{ id: DrawerTab; label: string }> = [
    { id: 'engine', label: 'Engine' },
    { id: 'output', label: 'Output' },
    { id: 'style', label: 'Style' },
    { id: 'spatial', label: 'Spatial' },
  ];

  return (
    <aside
      aria-label="UI Engine v2 Inspector"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed left-4 top-14 z-40 flex max-h-[calc(100vh-74px)] w-[316px] max-w-[calc(100vw-32px)] flex-col border border-white/20 bg-[#080c14] text-[#e6edf5] shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/14 px-3 py-2">
        <div className="font-mono text-[11px] font-semibold tracking-wider text-white">
          UI_ENGINE <span style={{ color: accent }}>V2</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close UI Engine drawer"
          className="p-0.5 text-white/55 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div role="tablist" className="grid grid-cols-4 border-b border-white/12 bg-white/[0.02]">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              style={active ? { borderBottomColor: accent, color: accent } : undefined}
              className={`border-b-2 py-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                active ? 'border-b-2 bg-white/[0.04]' : 'border-transparent text-white/55 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="td-scroll flex-1 overflow-y-auto p-3 space-y-4">
        {tab === 'engine' && (
          <>
            <div className="space-y-2">
              <div className="font-mono text-[10px] text-white/50">INSTALL MODULE</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onSpawnWidget('extra_wheel')}
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Wheel
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('extra_toggle')}
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Toggle
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('extra_graph')}
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Graph
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnWidget('extra_note')}
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Editorial
                </button>
                <button
                  type="button"
                  onClick={onAddPin}
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" /> Spatial Tag
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, visible: !sceneState.connector.visible },
                    })
                  }
                  className="flex items-center justify-center gap-1 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                >
                  Arrow: {sceneState.connector.visible ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="pt-2 space-y-1.5">
                <div className="font-mono text-[10px] text-white/50">TACTICAL ACTIONS</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onSpawnDrone}
                    className="border border-[#22d3ee]/45 bg-[#22d3ee]/10 py-1.5 font-mono text-[10px] text-[#22d3ee] hover:bg-[#22d3ee]/20"
                  >
                    + ACP Drone
                  </button>
                  <button
                    type="button"
                    onClick={onSpawnThreat}
                    className="border border-[#ef4444]/45 bg-[#ef4444]/10 py-1.5 font-mono text-[10px] text-[#fca5a5] hover:bg-[#ef4444]/20"
                  >
                    + Threat Wave
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onDeployFlares}
                    className="border border-[#f59e0b]/45 bg-[#f59e0b]/12 py-1 font-mono text-[9px] text-[#fcd34d] hover:bg-[#f59e0b]/22"
                  >
                    Deploy Flares (F)
                  </button>
                  <button
                    type="button"
                    onClick={onClearPinOverrides}
                    className="border border-white/15 bg-white/[0.03] py-1 font-mono text-[9px] text-white/70 hover:text-white"
                  >
                    Rejoin Flight
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1 pt-0.5">
                  {(
                    [
                      { id: 'weapons_free', label: 'ROE FREE' },
                      { id: 'pilot_consent', label: 'CONSENT' },
                      { id: 'weapons_hold', label: 'HOLD' },
                    ] as const
                  ).map((r) => {
                    const active = sceneState.roeMode === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => onUpdateScene({ roeMode: r.id })}
                        style={active ? { borderColor: accent, color: accent } : undefined}
                        className={`border py-1 font-mono text-[8px] ${
                          active ? 'bg-white/[0.06]' : 'border-white/12 text-white/55 hover:text-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onClearRoutes}
                  className="w-full border border-[#fde047]/35 bg-[#fde047]/10 py-1 font-mono text-[9px] text-[#fef08a] hover:bg-[#fde047]/20"
                >
                  Clear Patrol Routes
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <label htmlFor="global-ui-scale" className="text-white/60">
                  GLOBAL UI SCALE
                </label>
                <span className="tabular-nums" style={{ color: accent }}>
                  {Math.round(engineConfig.globalUiScale * 100)}%
                </span>
              </div>
              <input
                id="global-ui-scale"
                type="range"
                min={0.7}
                max={1.3}
                step={0.02}
                value={engineConfig.globalUiScale}
                onChange={(e) => onUpdateConfig({ globalUiScale: parseFloat(e.target.value) })}
                className="td-slider"
              />

              <label className="flex cursor-pointer items-center justify-between pt-1 font-mono text-[10px] text-white/75">
                <span>LIMIT TO FRAME</span>
                <input
                  type="checkbox"
                  checked={engineConfig.limitToFrame}
                  onChange={(e) => onUpdateConfig({ limitToFrame: e.target.checked })}
                  className="accent-[#22d3ee]"
                />
              </label>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={onResetModules}
                className="flex w-full items-center justify-center gap-1.5 border border-white/18 bg-white/[0.03] py-1.5 font-mono text-[10px] text-white/85 hover:bg-white/[0.08]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                RESTORE DEFAULT LAYOUT
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex w-full items-center justify-center border border-white/12 py-1.5 font-mono text-[10px] text-white/65 hover:text-white"
              >
                CLOSE OPEN PANELS
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex w-full items-center justify-center gap-1.5 border border-red-500/35 bg-red-500/10 py-1.5 font-mono text-[10px] text-red-300 hover:bg-red-500/20"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  CLEAR ALL MODULES
                </button>
              ) : (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllWidgets();
                      setConfirmClear(false);
                    }}
                    className="flex-1 border border-red-500 bg-red-600 py-1.5 font-mono text-[10px] font-semibold text-white"
                  >
                    CONFIRM CLEAR
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="border border-white/20 px-3 py-1.5 font-mono text-[10px] text-white/75"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'output' && (
          <>
            <div className="space-y-2">
              <div className="font-mono text-[10px] text-white/50">GLOBAL WIDGET MODE</div>
              <div className="grid grid-cols-3 gap-1">
                {(['interactive', 'rearrange', 'locked'] as WidgetMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetAllMode(m)}
                    className="border border-white/18 bg-white/[0.03] py-1.5 font-mono text-[9px] uppercase text-white/80 hover:border-white/40 hover:text-white"
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-white/45">
                Tip: Right-click any module to change its individual mode or visibility.
              </p>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="font-mono text-[10px] text-white/50">OUTPUT MODE</div>
              {(
                [
                  { id: 'composite', label: 'Composite (3D + UI)' },
                  { id: '3d_only', label: '3D Only' },
                  { id: 'ui_only', label: 'UI Only (Transparent Grid)' },
                ] as Array<{ id: OutputModeId; label: string }>
              ).map((o) => {
                const active = engineConfig.outputMode === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ outputMode: o.id })}
                    style={active ? { borderColor: accent, color: accent } : undefined}
                    className={`flex w-full items-center justify-between border px-2.5 py-2 font-mono text-[10px] transition-colors ${
                      active ? 'bg-white/[0.06]' : 'border-white/12 text-white/70 hover:text-white'
                    }`}
                  >
                    <span>{o.label}</span>
                    {active && <span>●</span>}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={onExportPng}
                style={{ backgroundColor: accent, color: '#07080a' }}
                className="flex w-full items-center justify-center gap-1.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-wide hover:brightness-110"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Snapshot / Export PNG
              </button>
            </div>
          </>
        )}

        {tab === 'style' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between font-mono text-[10px] text-white/75">
              <span>PRIMARY ACCENT</span>
              <input
                type="color"
                value={engineConfig.style.primaryAccent}
                onChange={(e) => onUpdateStyle({ primaryAccent: e.target.value })}
                className="h-6 w-12 cursor-pointer border border-white/20 bg-transparent"
              />
            </label>
            <label className="flex items-center justify-between font-mono text-[10px] text-white/75">
              <span>SECONDARY ACCENT</span>
              <input
                type="color"
                value={engineConfig.style.secondaryAccent}
                onChange={(e) => onUpdateStyle({ secondaryAccent: e.target.value })}
                className="h-6 w-12 cursor-pointer border border-white/20 bg-transparent"
              />
            </label>

            <div className="space-y-1 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <label htmlFor="bg-opacity" className="text-white/65">
                  WIDGET BG OPACITY
                </label>
                <span className="tabular-nums text-white/85">
                  {Math.round(engineConfig.style.bgOpacity * 100)}%
                </span>
              </div>
              <input
                id="bg-opacity"
                type="range"
                min={0.25}
                max={0.98}
                step={0.02}
                value={engineConfig.style.bgOpacity}
                onChange={(e) => onUpdateStyle({ bgOpacity: parseFloat(e.target.value) })}
                className="td-slider"
              />
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-3">
              <div className="font-mono text-[10px] text-white/50">CORNER STYLE</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['square', 'rounded'] as const).map((cs) => {
                  const active = engineConfig.style.cornerStyle === cs;
                  return (
                    <button
                      key={cs}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateStyle({ cornerStyle: cs })}
                      style={active ? { borderColor: accent, color: accent } : undefined}
                      className={`border py-1.5 font-mono text-[10px] uppercase ${
                        active ? 'bg-white/[0.06]' : 'border-white/14 text-white/60 hover:text-white'
                      }`}
                    >
                      {cs}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'spatial' && activePin && (
          <>
            {/* Spatial Tag Pin selector */}
            <div className="space-y-2">
              <div className="font-mono text-[10px] text-white/50">INDEX_PIN TAGS</div>
              <div className="flex flex-wrap gap-1">
                {sceneState.pins.map((p) => {
                  const selected = p.id === activePin.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onUpdateScene({ activePinId: p.id })}
                      style={selected ? { borderColor: accent, backgroundColor: accent, color: '#07080a' } : undefined}
                      className={`border px-2 py-1 font-mono text-[10px] font-semibold ${
                        selected ? '' : 'border-white/15 text-white/70 hover:text-white'
                      }`}
                    >
                      {p.indexLabel}
                    </button>
                  );
                })}
              </div>

              <label className="block space-y-1">
                <span className="font-mono text-[9px] text-white/50">LABEL</span>
                <input
                  type="text"
                  value={activePin.label}
                  onChange={(e) => onUpdatePin(activePin.id, { label: e.target.value })}
                  className="w-full border border-white/18 bg-[#05080d] px-2 py-1 font-mono text-[11px] text-white focus:border-[#22d3ee] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[9px] text-white/50">POINT INDEX</span>
                <select
                  value={activePin.pointIndex}
                  onChange={(e) => {
                    const idx = parseInt(e.target.value, 10);
                    const preset = TERRAIN_ANCHOR_PRESETS[idx];
                    if (preset) {
                      onUpdatePin(activePin.id, { pointIndex: idx, x: preset.x, z: preset.z });
                    }
                  }}
                  className="w-full border border-white/18 bg-[#050608] px-2 py-1 font-mono text-[10px] text-white focus:outline-none"
                >
                  {TERRAIN_ANCHOR_PRESETS.map((pt, idx) => (
                    <option key={pt.label} value={idx}>
                      {idx}: {pt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="font-mono text-[9px] text-white/50">TEXT ORIENTATION</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'perpendicular', label: 'Upright' },
                      { id: 'billboard', label: 'Billboard' },
                      { id: 'object_locked', label: '3D Lock' },
                    ] as Array<{ id: TextOrientationMode; label: string }>
                  ).map((o) => {
                    const sel = activePin.orientation === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={sel}
                        onClick={() => onUpdatePin(activePin.id, { orientation: o.id })}
                        style={sel ? { borderColor: accent, color: accent } : undefined}
                        className={`border py-1 font-mono text-[9px] ${
                          sel ? 'bg-white/[0.07]' : 'border-white/12 text-white/60 hover:text-white'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between font-mono text-[9px] text-white/55">
                    <span>STEM</span>
                    <span>{activePin.stemHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.65}
                    step={0.01}
                    value={activePin.stemHeight}
                    onChange={(e) => onUpdatePin(activePin.id, { stemHeight: parseFloat(e.target.value) })}
                    className="td-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-mono text-[9px] text-white/55">
                    <span>SCALE</span>
                    <span>{activePin.scale.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={activePin.scale}
                    onChange={(e) => onUpdatePin(activePin.id, { scale: parseFloat(e.target.value) })}
                    className="td-slider"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['offsetX', 'offsetY', 'offsetZ'] as const).map((axis) => (
                  <div key={axis}>
                    <div className="font-mono text-[8px] text-white/45">
                      {axis.replace('offset', 'OFF ')} {activePin[axis].toFixed(2)}
                    </div>
                    <input
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.01}
                      value={activePin[axis]}
                      onChange={(e) => onUpdatePin(activePin.id, { [axis]: parseFloat(e.target.value) })}
                      className="td-slider"
                    />
                  </div>
                ))}
              </div>

              <label className="flex cursor-pointer items-center justify-between font-mono text-[10px] text-white/75">
                <span>SHOW GROUND RING</span>
                <input
                  type="checkbox"
                  checked={activePin.showGroundRing}
                  onChange={(e) => onUpdatePin(activePin.id, { showGroundRing: e.target.checked })}
                  className="accent-[#22d3ee]"
                />
              </label>
            </div>

            {/* Arrow Guide Connector */}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-white/50">ARROW_GUIDE CONNECTOR</span>
                <input
                  type="checkbox"
                  checked={sceneState.connector.visible}
                  onChange={(e) =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, visible: e.target.checked },
                    })
                  }
                  className="accent-[#22d3ee]"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block space-y-0.5">
                  <span className="font-mono text-[9px] text-white/45">TARGET A</span>
                  <select
                    value={sceneState.connector.targetA}
                    onChange={(e) =>
                      onUpdateScene({
                        connector: { ...sceneState.connector, targetA: e.target.value },
                      })
                    }
                    className="w-full border border-white/16 bg-[#050608] px-1.5 py-1 font-mono text-[10px] text-white"
                  >
                    {sceneState.pins.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.indexLabel} {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-0.5">
                  <span className="font-mono text-[9px] text-white/45">TARGET B</span>
                  <select
                    value={sceneState.connector.targetB}
                    onChange={(e) =>
                      onUpdateScene({
                        connector: { ...sceneState.connector, targetB: e.target.value },
                      })
                    }
                    className="w-full border border-white/16 bg-[#050608] px-1.5 py-1 font-mono text-[10px] text-white"
                  >
                    {sceneState.pins.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.indexLabel} {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-white/55">
                  <span>CHEVRON SPACING</span>
                  <span>{sceneState.connector.chevronSpacing.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.06}
                  max={0.26}
                  step={0.01}
                  value={sceneState.connector.chevronSpacing}
                  onChange={(e) =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, chevronSpacing: parseFloat(e.target.value) },
                    })
                  }
                  className="td-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-white/55">
                  <span>FLOW SPEED</span>
                  <span>{sceneState.connector.flowSpeed.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.4}
                  step={0.05}
                  value={sceneState.connector.flowSpeed}
                  onChange={(e) =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, flowSpeed: parseFloat(e.target.value) },
                    })
                  }
                  className="td-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-white/55">
                  <span>LIFT / ARC HEIGHT</span>
                  <span>{sceneState.connector.arcHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.75}
                  step={0.02}
                  value={sceneState.connector.arcHeight}
                  onChange={(e) =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, arcHeight: parseFloat(e.target.value) },
                    })
                  }
                  className="td-slider"
                />
              </div>

              <label className="flex items-center justify-between font-mono text-[10px] text-white/75">
                <span>CONNECTOR COLOR</span>
                <input
                  type="color"
                  value={sceneState.connector.accentColor}
                  onChange={(e) =>
                    onUpdateScene({
                      connector: { ...sceneState.connector, accentColor: e.target.value },
                    })
                  }
                  className="h-6 w-12 cursor-pointer border border-white/20 bg-transparent"
                />
              </label>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
