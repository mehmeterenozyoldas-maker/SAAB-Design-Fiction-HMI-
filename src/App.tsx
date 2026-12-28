/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Crosshair,
  Globe2,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AvionicsAudio } from './audio/avionicsAudio';
import { EngineDrawer } from './components/EngineDrawer';
import { HudWidgetFrame } from './components/HudWidgetFrame';
import { PilotHudOverlay } from './components/PilotHudOverlay';
import { WidgetContents } from './components/WidgetContents';
import { WidgetContextMenu } from './components/WidgetContextMenu';
import {
  autoFitWidgetsToViewport,
  formatHoverPill,
  loadPersistedWidgets,
  moveWidget,
  resetWidgetScale,
  savePersistedWidgets,
  scaleWidget,
  setAllWidgetsMode,
  setWidgetMode,
  spawnExtraWidget,
  toggleWidgetVisibility,
} from './engine/widgetStore';
import {
  createDefaultWidgets,
  DEFAULT_ENGINE_CONFIG,
  DEFAULT_SCENE_STATE,
  EMPTY_TACTICAL_SNAPSHOT,
  TERRAIN_ANCHOR_PRESETS,
  type EngineConfig,
  type EngineTelemetry,
  type HudWidget,
  type SceneState,
  type SpatialPin,
  type WidgetMode,
} from './engine/widgetTypes';
import { TerrainSceneEngine } from './scene/terrainEngine';
import { TERRAIN_SLAB_SIZE } from './scene/terrainMath';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const miniMapViewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrainSceneEngine | null>(null);
  const audioRef = useRef<AvionicsAudio | null>(null);

  const [sceneState, setSceneState] = useState<SceneState>(DEFAULT_SCENE_STATE);
  const [engineConfig, setEngineConfig] = useState<EngineConfig>(DEFAULT_ENGINE_CONFIG);
  const [widgets, setWidgets] = useState<HudWidget[]>(() =>
    typeof window !== 'undefined'
      ? loadPersistedWidgets(window.innerWidth, window.innerHeight)
      : createDefaultWidgets(1440, 900)
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commsCollapsed, setCommsCollapsed] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [replayActive, setReplayActive] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayCursor, setReplayCursor] = useState(1);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2>(1);
  const [hoveredWidget, setHoveredWidget] = useState<HudWidget | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    widget: HudWidget;
    x: number;
    y: number;
  } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    fps: 60,
    pointCount: 25088,
    activity: 0.45,
    projectedPins: [],
    projectedTracks: [],
    miniMapPins: [],
    miniMapTracks: [],
    miniMapRoutes: [],
    eoirTargetLabel: 'FWD SCAN',
    eoirRangeNm: 0,
    eoirCallsign: 'ACP-01',
    tactical: EMPTY_TACTICAL_SNAPSHOT,
  });

  useEffect(() => {
    const audio = new AvionicsAudio();
    audioRef.current = audio;

    const unlock = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    const mount = canvasMountRef.current;
    if (!mount) {
      return () => {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
        audio.dispose();
        audioRef.current = null;
      };
    }

    const engine = new TerrainSceneEngine(
      mount,
      DEFAULT_SCENE_STATE,
      DEFAULT_ENGINE_CONFIG,
      () => miniMapViewportRef.current?.getBoundingClientRect() ?? null,
      {
        onTelemetry: (t) => setTelemetry(t),
        onPinSelect: (pinId) => setSceneState((prev) => ({ ...prev, activePinId: pinId })),
        onAudioEvents: (events) => {
          events.forEach((ev) => audio.play(ev.kind));
        },
        onContextLost: (lost) => setContextLost(lost),
        onWebGLUnsupported: () => setWebglUnsupported(true),
      }
    );
    engineRef.current = engine;

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateState(sceneState, engineConfig);
  }, [sceneState, engineConfig]);

  useEffect(() => {
    engineRef.current?.setReplayState(replayActive, replayCursor);
  }, [replayActive, replayCursor]);

  useEffect(() => {
    if (!replayActive || !replayPlaying) return;
    let raf = 0;
    let last = performance.now();
    const durationSec = Math.max(4, telemetry.tactical.replayLengthSec || 12);
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) * 0.001);
      last = now;
      setReplayCursor((prev) => {
        const next = prev + (dt * replaySpeed) / durationSec;
        if (next >= 1) {
          setReplayPlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [replayActive, replayPlaying, replaySpeed, telemetry.tactical.replayLengthSec]);

  useEffect(() => {
    const onResize = () => {
      setWidgets((prev) =>
        autoFitWidgetsToViewport(prev, window.innerWidth, window.innerHeight, engineConfig.limitToFrame)
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [engineConfig.limitToFrame]);

  useEffect(() => {
    savePersistedWidgets(widgets);
  }, [widgets]);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    const nextMuted = audio.toggleMute();
    setAudioMuted(nextMuted);
  }, []);

  // Keyboard shortcuts: F flares, M mute, Enter authorize pending ROE shot, V Pilot HUD, U drawer, H hide chrome
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        engineRef.current?.deployFlares();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Enter') {
        engineRef.current?.authorizeShot('ALL');
      } else if (e.key === 'u' || e.key === 'U') {
        setChromeHidden(false);
        setDrawerOpen((prev) => !prev);
      } else if (e.key === 'v' || e.key === 'V') {
        setSceneState((prev) => ({
          ...prev,
          viewMode: prev.viewMode === 'c2' ? 'pilot' : 'c2',
        }));
      } else if (e.key === 'h' || e.key === 'H') {
        setChromeHidden((prev) => {
          const next = !prev;
          if (next) setDrawerOpen(false);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleMute]);

  const handleUpdateScene = useCallback((patch: Partial<SceneState>) => {
    setSceneState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdatePin = useCallback((id: string, patch: Partial<SpatialPin>) => {
    setSceneState((prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const handleAddPin = useCallback(() => {
    setSceneState((prev) => {
      const num = prev.pins.length + 1;
      const preset = TERRAIN_ANCHOR_PRESETS[(num - 1) % TERRAIN_ANCHOR_PRESETS.length];
      const newPin: SpatialPin = {
        id: `pin-0${num}-${Date.now()}`,
        indexLabel: num < 10 ? `0${num}` : `${num}`,
        label: `Sector ${num}`,
        pointIndex: (num - 1) % TERRAIN_ANCHOR_PRESETS.length,
        x: preset.x,
        z: preset.z,
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        stemHeight: 0.24,
        scale: 1.0,
        orientation: 'billboard',
        showGroundRing: true,
      };
      return {
        ...prev,
        activePinId: newPin.id,
        pins: [...prev.pins, newPin],
      };
    });
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<EngineConfig>) => {
    setEngineConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateStyle = useCallback((patch: Partial<EngineConfig['style']>) => {
    setEngineConfig((prev) => ({ ...prev, style: { ...prev.style, ...patch } }));
  }, []);

  const handleMoveWidget = useCallback(
    (id: string, x: number, y: number) => {
      setWidgets((prev) =>
        moveWidget(prev, id, x, y, window.innerWidth, window.innerHeight, engineConfig.limitToFrame)
      );
    },
    [engineConfig.limitToFrame]
  );

  const handleScaleWidget = useCallback(
    (id: string, nextScale: number) => {
      setWidgets((prev) =>
        scaleWidget(
          prev,
          id,
          nextScale,
          window.innerWidth,
          window.innerHeight,
          engineConfig.limitToFrame
        )
      );
    },
    [engineConfig.limitToFrame]
  );

  const handleUpdateWidget = useCallback((id: string, patch: Partial<HudWidget>) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }, []);

  const handleRestoreValues = useCallback((id: string) => {
    const defaults = createDefaultWidgets(window.innerWidth, window.innerHeight);
    const match = defaults.find((d) => d.id === id);
    if (match) {
      setWidgets((prev) => prev.map((w) => (w.id === id ? { ...match, mode: w.mode } : w)));
    }
    if (id === 'w-slider-amp') {
      setSceneState((prev) => ({ ...prev, terrainAmplitude: DEFAULT_SCENE_STATE.terrainAmplitude }));
    } else if (id === 'w-wheel-light') {
      setSceneState((prev) => ({ ...prev, lightAzimuth: DEFAULT_SCENE_STATE.lightAzimuth }));
    } else if (id === 'w-toggle-pulse') {
      setSceneState((prev) => ({ ...prev, autoPulse: DEFAULT_SCENE_STATE.autoPulse }));
    } else if (id === 'w-mode-select') {
      setSceneState((prev) => ({
        ...prev,
        sceneMode: DEFAULT_SCENE_STATE.sceneMode,
        terrainLayers: { ...DEFAULT_SCENE_STATE.terrainLayers },
      }));
    } else if (id === 'w-formation-cmd') {
      setSceneState((prev) => ({ ...prev, formation: DEFAULT_SCENE_STATE.formation }));
    }
  }, []);

  const handleSetAllMode = useCallback((mode: WidgetMode) => {
    setWidgets((prev) => setAllWidgetsMode(prev, mode));
  }, []);

  const handleExportPng = useCallback(() => {
    const url = engineRef.current?.exportPngDataUrl();
    if (!url) return;
    const link = document.createElement('a');
    link.download = `saab-wad-${sceneState.viewMode}-${Date.now()}.png`;
    link.href = url;
    link.click();
  }, [sceneState.viewMode]);

  const handleRadarVector = useCallback((u: number, v: number) => {
    const x = (u - 0.5) * TERRAIN_SLAB_SIZE;
    const z = (v - 0.5) * TERRAIN_SLAB_SIZE;
    engineRef.current?.vectorTo(x, z);
  }, []);

  const showUi = engineConfig.outputMode !== '3d_only';
  const showDraftingGrid = engineConfig.outputMode === 'ui_only';
  const showHoverPill =
    hoveredWidget &&
    (hoveredWidget.mode === 'rearrange' || drawerOpen || hoveredWidget.mode === 'locked');
  const formationLabel = sceneState.formation.replace('_', ' ').toUpperCase();
  const roeLabel =
    sceneState.roeMode === 'weapons_free'
      ? 'ROE FREE'
      : sceneState.roeMode === 'pilot_consent'
      ? 'ROE CONS'
      : 'ROE HOLD';
  const pendingShots = telemetry.tactical.pendingShots ?? [];

  return (
    <main
      className={`relative h-screen w-screen overflow-hidden ${
        showDraftingGrid ? 'ui-only-grid' : 'bg-[#060a12]'
      } text-[#e6edf5]`}
    >
      {/* Dedicated WebGL2 Canvas */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Pilot HUD SVG Avionics Overlay */}
      {showUi && engineConfig.outputMode !== 'ui_only' && sceneState.viewMode === 'pilot' && (
        <PilotHudOverlay
          telemetry={telemetry}
          formationLabel={formationLabel}
          roeLabel={roeLabel}
        />
      )}

      {/* 3D Projected Spatial Tags (Billboard & Perpendicular/Upright modes) */}
      {engineConfig.outputMode !== 'ui_only' && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {telemetry.projectedPins.map((pin) => {
            if (!pin.visible || pin.orientation === 'object_locked') return null;
            const active = pin.id === sceneState.activePinId;
            const depthScale =
              pin.orientation === 'perpendicular'
                ? Math.max(0.75, Math.min(1.22, 2.8 / Math.max(1.2, pin.distance)))
                : 1.0;

            return (
              <button
                key={pin.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => handleUpdateScene({ activePinId: pin.id })}
                style={{
                  left: `${pin.screenX.toFixed(1)}px`,
                  top: `${pin.screenY.toFixed(1)}px`,
                  transform: `translate(-50%, -115%) scale(${(pin.scale * depthScale).toFixed(2)})`,
                  borderColor: active ? engineConfig.style.primaryAccent : 'rgba(255,255,255,0.28)',
                }}
                className="pointer-events-auto absolute flex items-center gap-1.5 border bg-[#060a12]/90 px-1.5 py-1 font-mono text-[10px] tracking-wide whitespace-nowrap transition-colors hover:border-[#22d3ee]"
              >
                <span
                  style={{
                    backgroundColor: active ? engineConfig.style.primaryAccent : '#162030',
                    color: active ? '#060a12' : '#e6edf5',
                  }}
                  className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-semibold"
                >
                  {pin.indexLabel}
                </span>
                <span className="uppercase text-white/92">{pin.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* WebGL Error / Context Lost Fallback */}
      {(webglUnsupported || contextLost) && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#060a12]/95 p-6">
          <div className="max-w-sm border border-white/20 bg-[#090e16] p-6 text-center">
            <h1 className="font-display text-sm font-semibold text-white">
              {webglUnsupported ? 'WEBGL2 UNAVAILABLE' : 'CONTEXT INTERRUPTED'}
            </h1>
            <p className="mt-2 text-xs text-white/65">
              {webglUnsupported
                ? 'Enable WebGL2 hardware acceleration in your browser to view the interactive 3D airspace.'
                : 'Graphics context was lost. Reload the page to restore the 3D scene.'}
            </p>
          </div>
        </div>
      )}

      {/* Top Hover Info Pill */}
      {showUi && showHoverPill && hoveredWidget && (
        <div
          data-testid="hover-info-pill"
          className="pointer-events-none fixed left-1/2 top-[102px] z-30 -translate-x-1/2 border border-white/22 bg-[#060a12]/92 px-3 py-1 font-mono text-[10px] text-white/90 whitespace-nowrap"
        >
          {formatHoverPill(hoveredWidget)}
        </div>
      )}

      {/* Top-Left UI ENGINE V2 & Audio Mute Controls */}
      {!chromeHidden && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-[18px] top-[18px] z-40 flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            style={{
              borderColor: drawerOpen ? engineConfig.style.primaryAccent : 'rgba(255,255,255,0.22)',
            }}
            className="flex h-8 items-center gap-2 border bg-[#080e18]/95 px-3 font-mono text-[10px] font-semibold tracking-wider text-white transition-colors hover:border-[#22d3ee]"
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5"
              style={{ color: engineConfig.style.primaryAccent }}
              aria-hidden="true"
            />
            <span className="font-display">UI ENGINE</span>
            <span className="text-white/40">V2</span>
          </button>
          <button
            type="button"
            data-testid="btn-audio-mute"
            onClick={handleToggleMute}
            aria-pressed={audioMuted}
            title={audioMuted ? 'Unmute synthesized RWR audio (M)' : 'Mute synthesized RWR audio (M)'}
            className={`flex h-8 w-8 items-center justify-center border bg-[#080e18]/95 transition-colors ${
              audioMuted
                ? 'border-white/18 text-white/45 hover:text-white'
                : 'border-[#22d3ee]/45 text-[#22d3ee] hover:border-[#22d3ee]'
            }`}
          >
            {audioMuted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      )}

      {/* Sleek Left Edge Rail Toggle when Wingman & Comms Drawer is collapsed */}
      {!chromeHidden && showUi && commsCollapsed && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setCommsCollapsed(false)}
          data-testid="btn-expand-comms"
          className="pointer-events-auto fixed left-[18px] top-[58px] z-30 flex items-center gap-1.5 border border-white/22 bg-[#080e18]/94 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-white/90 hover:border-[#22d3ee]"
        >
          <span style={{ color: engineConfig.style.primaryAccent }}>
            ACP ({telemetry.tactical.drones.length})
          </span>
          <ChevronRight className="h-3 w-3 text-white/60" aria-hidden="true" />
        </button>
      )}

      {/* Top-Center View Mode Switcher (C2 TACTICAL / PILOT HUD) */}
      {!chromeHidden && showUi && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 top-[62px] z-30 flex -translate-x-1/2 border border-white/20 bg-[#080e18]/94 font-mono text-[10px]"
        >
          <button
            type="button"
            data-testid="btn-view-c2"
            aria-pressed={sceneState.viewMode === 'c2'}
            onClick={() => handleUpdateScene({ viewMode: 'c2' })}
            style={
              sceneState.viewMode === 'c2'
                ? { backgroundColor: engineConfig.style.primaryAccent, color: '#060a12' }
                : undefined
            }
            className={`flex items-center gap-1.5 px-3 py-1 font-semibold transition-colors ${
              sceneState.viewMode === 'c2' ? '' : 'text-white/65 hover:text-white'
            }`}
          >
            <Globe2 className="h-3 w-3" aria-hidden="true" />
            <span>C2 TACTICAL</span>
          </button>
          <button
            type="button"
            data-testid="btn-view-pilot"
            aria-pressed={sceneState.viewMode === 'pilot'}
            onClick={() => handleUpdateScene({ viewMode: 'pilot' })}
            style={
              sceneState.viewMode === 'pilot'
                ? { backgroundColor: engineConfig.style.secondaryAccent, color: '#060a12' }
                : undefined
            }
            className={`flex items-center gap-1.5 px-3 py-1 font-semibold transition-colors ${
              sceneState.viewMode === 'pilot' ? '' : 'text-white/65 hover:text-white'
            }`}
          >
            <Crosshair className="h-3 w-3" aria-hidden="true" />
            <span>PILOT HUD</span>
          </button>
        </div>
      )}

      {/* ROE Pilot Consent Authorization Banner */}
      {!chromeHidden && showUi && sceneState.roeMode === 'pilot_consent' && pendingShots.length > 0 && (
        <div
          data-testid="roe-consent-banner"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-1/2 top-[98px] z-30 flex -translate-x-1/2 items-center gap-2 border border-[#f59e0b]/80 bg-[#080e18]/95 px-3 py-1.5 font-mono text-[10px]"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#f59e0b]" aria-hidden="true" />
          <span className="text-[#fde68a] font-semibold">
            {pendingShots[0].callsign} → {pendingShots[0].targetId.toUpperCase()} ({pendingShots[0].distanceNm.toFixed(1)} NM)
          </span>
          {pendingShots.length > 1 && (
            <span className="text-white/55">+{pendingShots.length - 1}</span>
          )}
          <button
            type="button"
            data-testid="btn-authorize-fire"
            onClick={() => engineRef.current?.authorizeShot('ALL')}
            className="border border-[#f59e0b] bg-[#f59e0b] px-2 py-0.5 text-[9px] font-semibold text-[#060a12] hover:brightness-110"
          >
            FIRE [ENTER]
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.dismissShot(pendingShots[0].id)}
            className="border border-white/20 px-1.5 py-0.5 text-[9px] text-white/70 hover:text-white"
          >
            DENY
          </button>
        </div>
      )}

      {/* Collapsible UI_ENGINE Master Control Drawer */}
      {!chromeHidden && (
        <EngineDrawer
          open={drawerOpen}
          sceneState={sceneState}
          engineConfig={engineConfig}
          onClose={() => setDrawerOpen(false)}
          onUpdateScene={handleUpdateScene}
          onUpdatePin={handleUpdatePin}
          onAddPin={handleAddPin}
          onUpdateConfig={handleUpdateConfig}
          onUpdateStyle={handleUpdateStyle}
          onSpawnWidget={(kind) =>
            setWidgets((prev) =>
              spawnExtraWidget(prev, kind, window.innerWidth, window.innerHeight)
            )
          }
          onSetAllMode={handleSetAllMode}
          onResetModules={() =>
            setWidgets(createDefaultWidgets(window.innerWidth, window.innerHeight))
          }
          onClearAllWidgets={() => setWidgets([])}
          onExportPng={handleExportPng}
          onSpawnDrone={() => engineRef.current?.spawnDrone()}
          onSpawnThreat={() => engineRef.current?.spawnThreat(2)}
          onDeployFlares={() => engineRef.current?.deployFlares()}
          onClearPinOverrides={() => engineRef.current?.clearPinOverrides()}
          onClearRoutes={() => engineRef.current?.clearPatrolRoutes()}
        />
      )}

      {/* Modular 2D HUD Widget Layer */}
      {showUi && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {widgets.map((widget) => {
            if (widget.type === 'datalink_comms' && commsCollapsed) {
              return null;
            }
            return (
              <HudWidgetFrame
                key={widget.id}
                widget={widget}
                styleConfig={engineConfig.style}
                globalScale={engineConfig.globalUiScale}
                transparentBody={widget.type === 'minimap'}
                onMove={handleMoveWidget}
                onScale={handleScaleWidget}
                onHover={setHoveredWidget}
                onContextMenu={(w, x, y) => setContextMenu({ widget: w, x, y })}
              >
                <WidgetContents
                  widget={widget}
                  sceneState={sceneState}
                  engineConfig={engineConfig}
                  telemetry={telemetry}
                  miniMapRef={widget.type === 'minimap' ? miniMapViewportRef : undefined}
                  replayActive={replayActive}
                  replayPlaying={replayPlaying}
                  replayCursor={replayCursor}
                  replaySpeed={replaySpeed}
                  onUpdateScene={handleUpdateScene}
                  onUpdateWidget={handleUpdateWidget}
                  onSpawnDrone={() => engineRef.current?.spawnDrone()}
                  onRecallDrone={() => engineRef.current?.recallDrone()}
                  onSpawnThreat={() => engineRef.current?.spawnThreat(2)}
                  onDeployFlares={() => engineRef.current?.deployFlares()}
                  onClearPinOverrides={() => engineRef.current?.clearPinOverrides()}
                  onAssignDronePin={(droneId, pinId) =>
                    engineRef.current?.assignDronePin(droneId, pinId)
                  }
                  onRadarVector={handleRadarVector}
                  onLockTarget={(threatId) => engineRef.current?.lockTarget(threatId)}
                  onClearRoutes={() => engineRef.current?.clearPatrolRoutes()}
                  onForceRtb={(droneId) => engineRef.current?.forceRtb(droneId)}
                  onReplayToggle={() => {
                    if (replayActive) {
                      setReplayActive(false);
                      setReplayPlaying(false);
                      setReplayCursor(1);
                    } else {
                      setReplayActive(true);
                      setReplayPlaying(false);
                      setReplayCursor(0.5);
                    }
                  }}
                  onReplayPlayToggle={() => {
                    if (!replayActive) {
                      setReplayActive(true);
                      setReplayCursor(0);
                      setReplayPlaying(true);
                    } else {
                      if (replayCursor >= 0.99) setReplayCursor(0);
                      setReplayPlaying((p) => !p);
                    }
                  }}
                  onReplayScrub={(cursor) => {
                    setReplayActive(true);
                    setReplayPlaying(false);
                    setReplayCursor(cursor);
                  }}
                  onReplaySpeedToggle={() => setReplaySpeed((s) => (s === 1 ? 2 : 1))}
                  onCollapseComms={() => setCommsCollapsed(true)}
                />
              </HudWidgetFrame>
            );
          })}
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <WidgetContextMenu
          widget={contextMenu.widget}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onSetMode={(id, mode) => setWidgets((prev) => setWidgetMode(prev, id, mode))}
          onToggleVisible={(id) => setWidgets((prev) => toggleWidgetVisibility(prev, id))}
          onResetScale={(id) => setWidgets((prev) => resetWidgetScale(prev, id))}
          onRestoreValues={handleRestoreValues}
          onSetAllMode={handleSetAllMode}
        />
      )}
    </main>
  );
}
