import type {
  FormationPreset,
  MfdMode,
  RoeMode,
  TacticalHudSnapshot,
  Vec3,
  ViewMode,
} from '../scene/tacticalSim';
import { DEFAULT_SAM_SITES } from '../scene/tacticalSim';

export type WidgetMode = 'interactive' | 'rearrange' | 'locked';

export type WidgetType =
  | 'stepper'
  | 'fps_bars'
  | 'telemetry'
  | 'minimap'
  | 'wheel_light'
  | 'slider_amp'
  | 'toggle_pulse'
  | 'mode_select'
  | 'formation_cmd'
  | 'datalink_comms'
  | 'signal_notes'
  | 'extra_wheel'
  | 'extra_toggle'
  | 'extra_graph'
  | 'extra_note';

export type SceneModeId = 'tactical_mesh' | 'mineral_pops' | 'spatial_cubes';

export type BaseTerrainId = 'tactical' | 'nordic' | 'sar';

export interface TerrainLayers {
  base: BaseTerrainId;
  contours: boolean;   // Crisp cyan/amber elevation isolines + NATO grid
  forests: boolean;    // Grounded boreal spruce groves, radar relay mast & SAM bunker
  lidar: boolean;      // 576 precision elevation telemetry columns
  pulse: boolean;      // Sweeping radial SAR radar scan pulse wave
  samDomes: boolean;   // Red Fresnel SAM engagement domes
  corridors: boolean;  // Elevated airspace corridors
  clouds: boolean;     // Drifting high-altitude cirrus cloud decks
}

export const DEFAULT_TERRAIN_LAYERS: TerrainLayers = {
  base: 'tactical',
  contours: true,
  forests: false,
  lidar: false,
  pulse: false,
  samDomes: true,
  corridors: true,
  clouds: true,
};

export function getPresetTerrainLayers(mode: SceneModeId): TerrainLayers {
  if (mode === 'mineral_pops') {
    return {
      base: 'nordic',
      contours: false,
      forests: true,
      lidar: false,
      pulse: false,
      samDomes: true,
      corridors: true,
      clouds: true,
    };
  }
  if (mode === 'spatial_cubes') {
    return {
      base: 'sar',
      contours: true,
      forests: false,
      lidar: true,
      pulse: true,
      samDomes: true,
      corridors: true,
      clouds: true,
    };
  }
  return { ...DEFAULT_TERRAIN_LAYERS };
}

export function sceneModeFromBase(base: BaseTerrainId): SceneModeId {
  if (base === 'nordic') return 'mineral_pops';
  if (base === 'sar') return 'spatial_cubes';
  return 'tactical_mesh';
}

export function randomizeTerrainLayers(seed: number, currentBase?: BaseTerrainId): TerrainLayers {
  const s = Math.abs(Math.sin(seed * 12.9898) * 43758.5453);
  const f = (n: number) => ((Math.sin((seed + n) * 78.233) * 43758.5453) % 1 + 1) % 1;
  const bases: BaseTerrainId[] = ['tactical', 'nordic', 'sar'];
  let base = bases[Math.floor(f(1) * 3)];
  if (currentBase && base === currentBase) {
    base = bases[(bases.indexOf(base) + 1) % 3];
  }
  const contours = f(2) > 0.35;
  const forests = f(3) > 0.38;
  const lidar = f(4) > 0.42;
  const pulse = f(5) > 0.32;
  // Guarantee at least 2 active visual overlay modules so mixes always feel dramatic
  const ensuredLidar = !contours && !forests && !lidar ? true : lidar;
  const ensuredPulse = !contours && !pulse ? true : pulse;
  return {
    base,
    contours,
    forests,
    lidar: ensuredLidar,
    pulse: ensuredPulse,
    samDomes: s > 0 ? f(6) > 0.25 : true,
    corridors: f(7) > 0.22,
    clouds: f(8) > 0.28,
  };
}

export function countActiveOverlayLayers(layers: TerrainLayers): number {
  let count = 0;
  if (layers.contours) count++;
  if (layers.forests) count++;
  if (layers.lidar) count++;
  if (layers.pulse) count++;
  if (layers.samDomes) count++;
  if (layers.corridors) count++;
  if (layers.clouds) count++;
  return count;
}

export type OutputModeId = 'composite' | '3d_only' | 'ui_only';

export type CornerStyleId = 'rounded' | 'square';

export type TextOrientationMode = 'perpendicular' | 'billboard' | 'object_locked';

export interface SpatialPin {
  id: string;
  indexLabel: string; // "01", "02", "03"
  label: string;
  pointIndex: number; // selects from predefined terrain anchor points
  x: number;          // local slab X [-0.8..0.8]
  z: number;          // local slab Z [-0.8..0.8]
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  stemHeight: number;
  scale: number;
  orientation: TextOrientationMode;
  showGroundRing: boolean;
}

export interface SpatialConnector {
  id: string;
  targetA: string; // pin id
  targetB: string; // pin id
  chevronSpacing: number; // 0.06..0.28
  flowSpeed: number;      // 0.0..2.5
  arcHeight: number;      // 0.08..0.75
  accentColor: string;
  visible: boolean;
}

export interface HudWidget {
  id: string;
  name: string;
  module: string;
  type: WidgetType;
  x: number; // px from viewport left
  y: number; // px from viewport top
  width: number;
  height: number;
  scale: number; // 0.5..2.5
  mode: WidgetMode;
  visible: boolean;
  isManuallyPlaced?: boolean;
  customValue?: number;
  customBool?: boolean;
  customTitle?: string;
  customBody?: string;
}

export interface EngineStyle {
  primaryAccent: string;   // SAAB laser cyan default #22d3ee
  secondaryAccent: string; // SAAB signal amber default #f59e0b
  bgOpacity: number;       // 0.3..0.98
  cornerStyle: CornerStyleId;
}

export interface SceneState {
  sceneMode: SceneModeId;
  terrainLayers: TerrainLayers;
  viewMode: ViewMode;
  formation: FormationPreset;
  roeMode: RoeMode;
  mfdMode: MfdMode;
  routeDrawMode: boolean;
  selectedDroneId: string | 'ALL';
  activeStep: number;       // 1..4 camera/stage preset
  terrainAmplitude: number; // 0.04..0.42
  lightAzimuth: number;     // 0..1 normalized (0..360 deg)
  autoPulse: boolean;
  noiseSpeed: number;       // 0.1..2.0
  activePinId: string;
  pins: SpatialPin[];
  connector: SpatialConnector;
}

export interface EngineConfig {
  globalUiScale: number;   // 0.7..1.35
  limitToFrame: boolean;
  outputMode: OutputModeId;
  style: EngineStyle;
}

export interface ProjectedPin {
  id: string;
  indexLabel: string;
  label: string;
  orientation: TextOrientationMode;
  scale: number;
  screenX: number;
  screenY: number;
  anchorX: number;
  anchorY: number;
  visible: boolean;
  distance: number;
}

export interface ProjectedTrack {
  id: string;
  label: string;
  kind: 'gripen' | 'drone' | 'threat_missile' | 'threat_drone';
  screenX: number;
  screenY: number;
  visible: boolean;
  locked: boolean;
  eta?: number;
  status?: string;
}

export interface MiniMapTrack {
  id: string;
  kind: 'gripen' | 'drone' | 'threat';
  u: number; // 0..1
  v: number; // 0..1
  heading: number;
  locked?: boolean;
  isPriority?: boolean;
  jammed?: boolean;
}

export interface MiniMapRoute {
  droneId: string;
  points: Array<{ u: number; v: number }>;
}

export interface EngineTelemetry {
  fps: number;
  pointCount: number;
  activity: number;
  projectedPins: ProjectedPin[];
  projectedTracks: ProjectedTrack[];
  miniMapPins: Array<{ id: string; label: string; u: number; v: number; active: boolean }>;
  miniMapTracks: MiniMapTrack[];
  miniMapRoutes: MiniMapRoute[];
  eoirTargetLabel: string;
  eoirRangeNm: number;
  eoirCallsign: string;
  tactical: TacticalHudSnapshot;
  routeWaypoints?: Vec3[];
}

export const EMPTY_TACTICAL_SNAPSHOT: TacticalHudSnapshot = {
  simTime: 0,
  gripen: {
    headingDeg: 90,
    bankDeg: 0,
    pitchDeg: 0,
    airspeedKt: 485,
    altitudeFt: 24200,
    integrity: 100,
    flares: 24,
    maxFlares: 24,
    aesaDeg: 0,
    underThreat: false,
  },
  drones: [],
  threats: [],
  samSites: DEFAULT_SAM_SITES,
  pendingShots: [],
  priorityTargetId: null,
  activeMissiles: 0,
  rwrBearings: [],
  comms: [],
  interceptCount: 0,
  threatLevel: 'CLEAR',
  hasVectorBeacon: false,
  replayLengthSec: 0,
  replayFrameCount: 0,
};

export const TERRAIN_ANCHOR_PRESETS: Array<{ label: string; x: number; z: number }> = [
  { label: 'Ridge Center', x: 0.0, z: 0.04 },
  { label: 'South Corridor', x: -0.44, z: 0.42 },
  { label: 'North Ridge', x: 0.48, z: -0.38 },
  { label: 'West Shelf', x: -0.56, z: -0.22 },
  { label: 'East Spire', x: 0.56, z: 0.34 },
  { label: 'NW Caldera', x: -0.22, z: -0.54 },
];

export const DEFAULT_PINS: SpatialPin[] = [
  {
    id: 'pin-01',
    indexLabel: '01',
    label: 'Alpha CAP',
    pointIndex: 0,
    x: 0.0,
    z: 0.04,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    stemHeight: 0.25,
    scale: 1.0,
    orientation: 'billboard',
    showGroundRing: true,
  },
  {
    id: 'pin-02',
    indexLabel: '02',
    label: 'South SAM',
    pointIndex: 1,
    x: -0.44,
    z: 0.42,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    stemHeight: 0.22,
    scale: 1.0,
    orientation: 'billboard',
    showGroundRing: true,
  },
  {
    id: 'pin-03',
    indexLabel: '03',
    label: 'North Relay',
    pointIndex: 2,
    x: 0.48,
    z: -0.38,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    stemHeight: 0.27,
    scale: 1.0,
    orientation: 'billboard',
    showGroundRing: true,
  },
];

export const DEFAULT_CONNECTOR: SpatialConnector = {
  id: 'conn-01',
  targetA: 'pin-01',
  targetB: 'pin-03',
  chevronSpacing: 0.11,
  flowSpeed: 0.65,
  arcHeight: 0.30,
  accentColor: '#f59e0b',
  visible: true,
};

export const DEFAULT_SCENE_STATE: SceneState = {
  sceneMode: 'tactical_mesh',
  terrainLayers: { ...DEFAULT_TERRAIN_LAYERS },
  viewMode: 'c2',
  formation: 'escort_shield',
  roeMode: 'weapons_free',
  mfdMode: 'bvr_wez',
  routeDrawMode: false,
  selectedDroneId: 'ALL',
  activeStep: 1,
  terrainAmplitude: 0.19,
  lightAzimuth: 0.18,
  autoPulse: true,
  noiseSpeed: 0.65,
  activePinId: 'pin-01',
  pins: DEFAULT_PINS,
  connector: DEFAULT_CONNECTOR,
};

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  globalUiScale: 1.0,
  limitToFrame: true,
  outputMode: 'composite',
  style: {
    primaryAccent: '#22d3ee',
    secondaryAccent: '#f59e0b',
    bgOpacity: 0.9,
    cornerStyle: 'square',
  },
};

export function createDefaultWidgets(vw = 1440, vh = 900): HudWidget[] {
  const safeW = Math.max(820, vw);
  const safeH = Math.max(580, vh);
  const pad = Math.max(10, Math.min(18, Math.round(safeW * 0.012)));
  const gap = safeH < 760 ? 6 : 9;

  const railW = Math.max(194, Math.min(220, Math.round(safeW * 0.165)));
  const leftW = Math.max(204, Math.min(228, Math.round(safeW * 0.172)));
  const mfdSize = Math.max(156, Math.min(212, Math.round(safeH * 0.245)));
  const leftTop = pad + 40;
  const leftDrawerH = Math.max(180, safeH - leftTop - mfdSize - pad - gap);

  const dockH = safeH < 740 ? 94 : 102;
  const dockMaxW = Math.max(460, safeW - leftW - railW - pad * 4 - 24);
  const dockW = Math.min(646, dockMaxW);

  // Proportional right rail heights guaranteed to fit strictly inside [pad .. safeH - pad]
  const usableRight = safeH - pad * 2 - gap * 6;
  const baseHeights = [114, 72, 138, 54, 46, 88, 76];
  const baseSum = baseHeights.reduce((a, b) => a + b, 0);
  const hScale = Math.min(1.06, usableRight / baseSum);
  const rH = baseHeights.map((h) => Math.max(42, Math.round(h * hScale)));
  let ry = pad;
  const rightY: number[] = [];
  for (let i = 0; i < rH.length; i++) {
    rightY.push(ry);
    ry += rH[i] + gap;
  }

  return [
    {
      id: 'w-stepper',
      name: 'Sector Stepper',
      module: 'Navigation',
      type: 'stepper',
      x: Math.round(safeW / 2 - 122),
      y: pad,
      width: 244,
      height: 36,
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-datalink-comms',
      name: 'Datalink & ACP',
      module: 'MUMT_Comms',
      type: 'datalink_comms',
      x: pad,
      y: leftTop,
      width: leftW,
      height: leftDrawerH,
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-minimap',
      name: 'WAD MFD PiP',
      module: 'CameraViewport',
      type: 'minimap',
      x: pad,
      y: safeH - mfdSize - pad,
      width: mfdSize,
      height: mfdSize,
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-formation-cmd',
      name: 'Swarm Command',
      module: 'ACP_Control',
      type: 'formation_cmd',
      x: Math.round(safeW / 2 - dockW / 2),
      y: safeH - dockH - pad,
      width: dockW,
      height: dockH,
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-telemetry',
      name: 'WAD Telemetry',
      module: 'Telemetry',
      type: 'telemetry',
      x: safeW - railW - pad,
      y: rightY[0],
      width: railW,
      height: rH[0],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-fps-bars',
      name: 'Radar Spectrum',
      module: 'bars_vertical',
      type: 'fps_bars',
      x: safeW - railW - pad,
      y: rightY[1],
      width: railW,
      height: rH[1],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-mode-select',
      name: 'Scene Mode',
      module: 'Segmented_Mode',
      type: 'mode_select',
      x: safeW - railW - pad,
      y: rightY[2],
      width: railW,
      height: rH[2],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-slider-amp',
      name: 'Terrain Amplitude',
      module: 'Horizontal_Index',
      type: 'slider_amp',
      x: safeW - railW - pad,
      y: rightY[3],
      width: railW,
      height: rH[3],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-toggle-pulse',
      name: 'Sim Live Toggle',
      module: 'Toggle',
      type: 'toggle_pulse',
      x: safeW - railW - pad,
      y: rightY[4],
      width: railW,
      height: rH[4],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-wheel-light',
      name: 'Light Azimuth',
      module: 'Wheels',
      type: 'wheel_light',
      x: safeW - railW - pad,
      y: rightY[5],
      width: railW,
      height: rH[5],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
    },
    {
      id: 'w-signal-notes',
      name: 'Mission Brief',
      module: 'Editorial_Plate',
      type: 'signal_notes',
      x: safeW - railW - pad,
      y: rightY[6],
      width: railW,
      height: rH[6],
      scale: 1.0,
      mode: 'interactive',
      visible: true,
      customTitle: 'GRIPEN E · MUM-T',
      customBody:
        'Click threat to lock, terrain to vector. F flares · M audio · V Pilot HUD · H hide.',
    },
  ];
}
