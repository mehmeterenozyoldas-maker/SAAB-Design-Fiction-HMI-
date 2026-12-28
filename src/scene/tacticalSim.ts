export type ViewMode = 'c2' | 'pilot';

export type FormationPreset = 'escort_shield' | 'intercept' | 'ew_screen' | 'recon';

export type RoeMode = 'weapons_free' | 'pilot_consent' | 'weapons_hold';

export type MfdMode = 'bvr_wez' | 'eoir';

export type DroneRole = 'INTERCEPT' | 'ESCORT' | 'EW' | 'RECON';

export type DroneStatus =
  | 'FORMATION'
  | 'INTERCEPTING'
  | 'VECTORED'
  | 'PATROL'
  | 'RTB'
  | 'REARMING';

export type RtbReason = 'DAMAGE' | 'BINGO' | 'WINCHESTER' | null;

export type ThreatKind = 'missile' | 'hostile_drone';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SamSite {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  active: boolean;
}

export interface PendingShot {
  id: string;
  droneId: string;
  callsign: string;
  targetId: string;
  targetKind: ThreatKind;
  distanceNm: number;
  age: number;
}

export interface TacticalAudioEvent {
  kind:
    | 'rwr_alert'
    | 'lock'
    | 'fox3'
    | 'flare'
    | 'splash'
    | 'rtb'
    | 'consent'
    | 'ui_click';
}

export interface GripenState {
  position: Vec3;
  velocity: Vec3;
  heading: number; // radians, 0 = +Z, atan2(vx, vz)
  bankAngle: number;
  pitchAngle: number;
  airspeed: number;
  altitude: number;
  integrity: number;
  flares: number;
  maxFlares: number;
  underThreat: boolean;
  afterburner: number;
  aesaAzimuth: number; // radians relative to heading (-PI/3 .. +PI/3 sweep)
}

export interface WingmanDrone {
  id: string;
  callsign: string; // ACP-01 .. ACP-06
  role: DroneRole;
  status: DroneStatus;
  integrity: number; // 0..100
  rtbReason: RtbReason;
  rtbTimer: number;
  jammingActive: boolean;
  fuel: number;
  ammo: number;
  maxAmmo: number;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  bankAngle: number;
  linkedTargetId: string | null;
  assignedPinId: string | null;
  vectorWaypoint: Vec3 | null;
  assignedRoute: Vec3[];
  routeIndex: number;
  fireCooldown: number;
  rearmTimer: number;
}

export interface BvrMissile {
  id: string;
  shooterId: string;
  targetId: string;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  pitch: number;
  age: number;
  maxAge: number;
  trail: Vec3[];
}

export interface ThreatEntity {
  id: string;
  kind: ThreatKind;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  lockedByDroneId: string | null;
  eta: number;
  hp: number;
  maxHp: number;
  jammed: boolean;
  trail: Vec3[];
}

export interface FlareParticle {
  id: string;
  position: Vec3;
  velocity: Vec3;
  age: number;
  duration: number;
}

export interface InterceptFlash {
  id: string;
  position: Vec3;
  age: number;
  duration: number;
  color: string;
  radius: number;
}

export interface DatalinkMessage {
  id: string;
  time: string;
  sender: string;
  text: string;
  level: 'info' | 'warn' | 'alert';
}

export interface TacticalPinRef {
  id: string;
  indexLabel: string;
  label: string;
  x: number;
  z: number;
}

export interface RwrBearing {
  id: string;
  relativeDeg: number; // 0 = dead ahead, 90 = right, 180 = aft, 270 = left
  kind: ThreatKind;
  eta: number;
  locked: boolean;
  distance: number;
}

export interface ReplayFrame {
  simTime: number;
  gripen: {
    position: Vec3;
    heading: number;
    bankAngle: number;
    pitchAngle: number;
    afterburner: number;
    aesaAzimuth: number;
    underThreat: boolean;
  };
  drones: Array<{
    id: string;
    position: Vec3;
    heading: number;
    bankAngle: number;
    jammingActive: boolean;
    status: DroneStatus;
    linkedTargetId: string | null;
    vectorWaypoint: Vec3 | null;
  }>;
  threats: Array<{
    id: string;
    kind: ThreatKind;
    position: Vec3;
    heading: number;
    lockedByDroneId: string | null;
    eta: number;
    trail: Vec3[];
  }>;
  bvrMissiles: Array<{
    id: string;
    position: Vec3;
    heading: number;
    pitch: number;
    trail: Vec3[];
  }>;
  flares: Array<{
    position: Vec3;
    age: number;
    duration: number;
  }>;
  flashes: Array<{
    position: Vec3;
    age: number;
    duration: number;
    color: string;
    radius: number;
  }>;
  interceptCount: number;
}

export interface TacticalState {
  simTime: number;
  gripen: GripenState;
  drones: WingmanDrone[];
  bvrMissiles: BvrMissile[];
  threats: ThreatEntity[];
  flares: FlareParticle[];
  flashes: InterceptFlash[];
  comms: DatalinkMessage[];
  samSites: SamSite[];
  pendingShots: PendingShot[];
  priorityTargetId: string | null;
  activeVectorBeacon: { x: number; y: number; z: number; label: string; age: number } | null;
  audioQueue: TacticalAudioEvent[];
  replayFrames: ReplayFrame[];
  lastReplaySampleTime: number;
  interceptCount: number;
  flareCooldown: number;
  threatCooldown: number;
  nextThreatSeq: number;
  nextMissileSeq: number;
  nextFlareSeq: number;
  nextFlashSeq: number;
  nextMsgSeq: number;
  nextDroneSeq: number;
  nextShotSeq: number;
}

export interface TacticalParams {
  formation: FormationPreset;
  roeMode: RoeMode;
  activeStep: number;
  autoPulse: boolean;
  pins: TacticalPinRef[];
  activePinId: string;
}

export interface TacticalHudSnapshot {
  simTime: number;
  gripen: {
    headingDeg: number;
    bankDeg: number;
    pitchDeg: number;
    airspeedKt: number;
    altitudeFt: number;
    integrity: number;
    flares: number;
    maxFlares: number;
    aesaDeg: number;
    underThreat: boolean;
  };
  drones: Array<{
    id: string;
    callsign: string;
    role: DroneRole;
    status: DroneStatus;
    integrity: number;
    rtbReason: RtbReason;
    jammingActive: boolean;
    fuel: number;
    ammo: number;
    maxAmmo: number;
    linkedTargetId: string | null;
    assignedPinId: string | null;
    hasVector: boolean;
    routeCount: number;
  }>;
  threats: Array<{
    id: string;
    kind: ThreatKind;
    eta: number;
    lockedByDroneId: string | null;
    jammed: boolean;
    isPriority: boolean;
  }>;
  samSites: SamSite[];
  pendingShots: PendingShot[];
  priorityTargetId: string | null;
  activeMissiles: number;
  rwrBearings: RwrBearing[];
  comms: DatalinkMessage[];
  interceptCount: number;
  threatLevel: 'CLEAR' | 'ADVISORY' | 'HOSTILE';
  hasVectorBeacon: boolean;
  replayLengthSec: number;
  replayFrameCount: number;
}

export const MIN_DRONES = 2;
export const MAX_DRONES = 6;
export const MAX_COMMS_LOG = 18;
export const MAX_THREATS = 6;
export const MAX_BVR_MISSILES = 12;
export const MAX_FLARES = 32;
export const MAX_TRAIL_POINTS = 14;
export const MAX_ROUTE_WAYPOINTS = 6;
export const MAX_REPLAY_FRAMES = 220; // ~26 seconds at 0.12s intervals
export const REPLAY_SAMPLE_INTERVAL = 0.12;
export const RECOVERY_POINT: Vec3 = { x: -0.78, y: 0.56, z: -0.74 };

export const DEFAULT_SAM_SITES: SamSite[] = [
  { id: 'sam-01', label: 'SA-21 SOUTH', x: -0.44, z: 0.42, radius: 0.34, active: true },
  { id: 'sam-02', label: 'SA-22 NORTH', x: 0.48, z: -0.34, radius: 0.29, active: true },
];

const DRONE_ROLE_BY_FORMATION: Record<FormationPreset, DroneRole[]> = {
  escort_shield: ['ESCORT', 'ESCORT', 'INTERCEPT', 'INTERCEPT', 'EW', 'RECON'],
  intercept: ['INTERCEPT', 'INTERCEPT', 'INTERCEPT', 'INTERCEPT', 'ESCORT', 'EW'],
  ew_screen: ['EW', 'EW', 'ESCORT', 'RECON', 'INTERCEPT', 'EW'],
  recon: ['RECON', 'RECON', 'EW', 'ESCORT', 'INTERCEPT', 'RECON'],
};

export function formatMissionClock(simTime: number): string {
  const total = Math.max(0, Math.floor(simTime));
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function pushAudio(state: TacticalState, kind: TacticalAudioEvent['kind']): void {
  if (state.audioQueue.length > 12) state.audioQueue.shift();
  state.audioQueue.push({ kind });
}

export function drainAudioEvents(state: TacticalState): TacticalAudioEvent[] {
  if (state.audioQueue.length === 0) return [];
  const events = state.audioQueue.slice();
  state.audioQueue.length = 0;
  return events;
}

function pushComms(
  state: TacticalState,
  sender: string,
  text: string,
  level: DatalinkMessage['level']
): void {
  const entry: DatalinkMessage = {
    id: `msg-${state.nextMsgSeq++}`,
    time: formatMissionClock(state.simTime),
    sender,
    text,
    level,
  };
  state.comms.unshift(entry);
  if (state.comms.length > MAX_COMMS_LOG) {
    state.comms.length = MAX_COMMS_LOG;
  }
}

export function getFormationOffset(
  formation: FormationPreset,
  slotIndex: number,
  totalDrones: number,
  simTime: number
): Vec3 {
  const count = Math.max(1, totalDrones);
  const spread = count === 1 ? 0 : slotIndex / (count - 1) - 0.5;
  const side = slotIndex % 2 === 0 ? 1 : -1;
  const rank = Math.floor(slotIndex / 2);

  switch (formation) {
    case 'escort_shield': {
      const angle = (slotIndex / count) * Math.PI * 2 + simTime * 0.24;
      const radius = 0.24 + (slotIndex % 2) * 0.05;
      return {
        x: Math.sin(angle) * radius,
        y: Math.sin(angle * 2 + slotIndex) * 0.02 + 0.015,
        z: Math.cos(angle) * radius + 0.03,
      };
    }
    case 'intercept': {
      return {
        x: side * (0.18 + rank * 0.14),
        y: 0.03 - rank * 0.018,
        z: 0.24 - rank * 0.06,
      };
    }
    case 'ew_screen': {
      return {
        x: spread * 0.72,
        y: 0.07 + Math.sin(simTime * 0.85 + slotIndex) * 0.02,
        z: -0.05 + Math.cos(spread * Math.PI) * 0.16,
      };
    }
    case 'recon': {
      const orbitA = (slotIndex / count) * Math.PI * 2 - simTime * 0.18;
      return {
        x: Math.sin(orbitA) * 0.38,
        y: 0.11,
        z: Math.cos(orbitA) * 0.32 + 0.06,
      };
    }
  }
}

export function createInitialTacticalState(initialDrones = 4): TacticalState {
  const count = clamp(initialDrones, MIN_DRONES, MAX_DRONES);
  const startPos: Vec3 = { x: 0, y: 0.52, z: 0.30 };
  const drones: WingmanDrone[] = [];

  for (let i = 0; i < count; i++) {
    const off = getFormationOffset('escort_shield', i, count, 0);
    drones.push({
      id: `acp-0${i + 1}`,
      callsign: `ACP-0${i + 1}`,
      role: DRONE_ROLE_BY_FORMATION.escort_shield[i] ?? 'ESCORT',
      status: 'FORMATION',
      integrity: 100,
      rtbReason: null,
      rtbTimer: 0,
      jammingActive: false,
      fuel: 94 - i * 2,
      ammo: 4,
      maxAmmo: 4,
      position: {
        x: startPos.x + off.x,
        y: startPos.y + off.y,
        z: startPos.z + off.z,
      },
      velocity: { x: 0.12, y: 0, z: 0 },
      heading: Math.PI * 0.5,
      bankAngle: 0,
      linkedTargetId: null,
      assignedPinId: null,
      vectorWaypoint: null,
      assignedRoute: [],
      routeIndex: 0,
      fireCooldown: 0.6 + i * 0.3,
      rearmTimer: 0,
    });
  }

  const state: TacticalState = {
    simTime: 0,
    gripen: {
      position: startPos,
      velocity: { x: 0.24, y: 0, z: 0 },
      heading: Math.PI * 0.5,
      bankAngle: 0,
      pitchAngle: 0,
      airspeed: 490,
      altitude: 24200,
      integrity: 100,
      flares: 24,
      maxFlares: 24,
      underThreat: false,
      afterburner: 0.55,
      aesaAzimuth: 0,
    },
    drones,
    bvrMissiles: [],
    threats: [],
    flares: [],
    flashes: [],
    comms: [
      {
        id: 'msg-init-3',
        time: '00:00',
        sender: 'ACP-01',
        text: 'Datalink locked. SAM domes mapped.',
        level: 'info',
      },
      {
        id: 'msg-init-2',
        time: '00:00',
        sender: 'AESA',
        text: `Tracking ${count} loyal wingmen · ROE active.`,
        level: 'info',
      },
      {
        id: 'msg-init-1',
        time: '00:00',
        sender: 'GRIPEN-1',
        text: 'Click threat to lock, terrain to vector or draw route.',
        level: 'info',
      },
    ],
    samSites: DEFAULT_SAM_SITES.map((s) => ({ ...s })),
    pendingShots: [],
    priorityTargetId: null,
    activeVectorBeacon: null,
    audioQueue: [],
    replayFrames: [],
    lastReplaySampleTime: -1,
    interceptCount: 0,
    flareCooldown: 0,
    threatCooldown: 6.0,
    nextThreatSeq: 1,
    nextMissileSeq: 1,
    nextFlareSeq: 1,
    nextFlashSeq: 1,
    nextMsgSeq: 4,
    nextDroneSeq: count + 1,
    nextShotSeq: 1,
  };
  recordReplaySnapshot(state);
  return state;
}

export function spawnWingmanDrone(
  state: TacticalState,
  formation: FormationPreset
): boolean {
  if (state.drones.length >= MAX_DRONES) return false;
  const idx = state.drones.length;
  const num = state.nextDroneSeq++;
  const callsign = `ACP-${String(num).padStart(2, '0')}`;
  const off = getFormationOffset(formation, idx, idx + 1, state.simTime);
  const role = DRONE_ROLE_BY_FORMATION[formation][idx % 6] ?? 'ESCORT';

  state.drones.push({
    id: `acp-${num}`,
    callsign,
    role,
    status: 'FORMATION',
    integrity: 100,
    rtbReason: null,
    rtbTimer: 0,
    jammingActive: false,
    fuel: 100,
    ammo: 4,
    maxAmmo: 4,
    position: {
      x: state.gripen.position.x + off.x,
      y: state.gripen.position.y + off.y + 0.08,
      z: state.gripen.position.z + off.z,
    },
    velocity: { ...state.gripen.velocity },
    heading: state.gripen.heading,
    bankAngle: 0,
    linkedTargetId: null,
    assignedPinId: null,
    vectorWaypoint: null,
    assignedRoute: [],
    routeIndex: 0,
    fireCooldown: 0.8,
    rearmTimer: 0,
  });

  pushComms(state, callsign, `Joined flight · ${formation.replace('_', ' ').toUpperCase()}.`, 'info');
  pushAudio(state, 'ui_click');
  return true;
}

export function recallWingmanDrone(state: TacticalState): boolean {
  if (state.drones.length <= MIN_DRONES) return false;
  const removed = state.drones.pop();
  if (!removed) return false;
  if (removed.linkedTargetId) {
    const t = state.threats.find((th) => th.id === removed.linkedTargetId);
    if (t && t.lockedByDroneId === removed.id) {
      t.lockedByDroneId = null;
    }
  }
  state.pendingShots = state.pendingShots.filter((p) => p.droneId !== removed.id);
  pushComms(state, removed.callsign, 'Recalled to base vector.', 'info');
  pushAudio(state, 'ui_click');
  return true;
}

export function assignDroneToPin(
  state: TacticalState,
  droneId: string,
  pin: TacticalPinRef | null
): void {
  const drone = state.drones.find((d) => d.id === droneId);
  if (!drone || drone.status === 'RTB' || drone.status === 'REARMING') return;
  drone.assignedPinId = pin ? pin.id : null;
  drone.vectorWaypoint = null;
  drone.assignedRoute = [];
  drone.routeIndex = 0;
  if (pin) {
    drone.status = 'PATROL';
    pushComms(
      state,
      drone.callsign,
      `Orbiting sector ${pin.indexLabel} ${pin.label.toUpperCase()}.`,
      'warn'
    );
  } else {
    drone.status = 'FORMATION';
    pushComms(state, drone.callsign, 'Rejoining Gripen E formation.', 'info');
  }
}

/** Explicit priority target lock (assigns up to 2 available ACPs on pincer intercept vectors). */
export function lockPriorityTarget(
  state: TacticalState,
  targetDroneId: string | 'ALL',
  threatId: string
): boolean {
  const thr = state.threats.find((t) => t.id === threatId);
  if (!thr) return false;

  state.priorityTargetId = thr.id;
  const pool =
    targetDroneId === 'ALL'
      ? state.drones.filter((d) => d.status !== 'RTB' && d.status !== 'REARMING' && d.ammo > 0)
      : state.drones.filter(
          (d) => d.id === targetDroneId && d.status !== 'RTB' && d.status !== 'REARMING'
        );
  if (pool.length === 0) return false;

  const shooters = pool.slice(0, targetDroneId === 'ALL' ? 2 : 1);
  shooters.forEach((s) => {
    s.linkedTargetId = thr.id;
    s.vectorWaypoint = null;
    s.assignedPinId = null;
    s.status = 'INTERCEPTING';
  });
  thr.lockedByDroneId = shooters[0].id;
  state.activeVectorBeacon = {
    x: thr.position.x,
    y: thr.position.y,
    z: thr.position.z,
    label: `PRI ${thr.id.toUpperCase()}`,
    age: 0,
  };
  pushComms(
    state,
    shooters.length > 1 ? 'PINCER' : shooters[0].callsign,
    `Priority lock on ${thr.id.toUpperCase()}.`,
    'warn'
  );
  pushAudio(state, 'lock');
  return true;
}

/** Direct click-to-vector command from 3D terrain or BVR Radar Scope. */
export function vectorDronesToPoint(
  state: TacticalState,
  targetDroneId: string | 'ALL',
  x: number,
  z: number,
  y = 0.46
): number {
  const cx = clamp(x, -0.82, 0.82);
  const cz = clamp(z, -0.82, 0.82);
  const cy = clamp(y, 0.34, 0.72);

  // If clicked very close to an active threat, prioritize locking that contact
  const nearThreat = state.threats.find(
    (th) => Math.hypot(th.position.x - cx, th.position.z - cz) < 0.22
  );
  if (nearThreat) {
    return lockPriorityTarget(state, targetDroneId, nearThreat.id) ? 1 : 0;
  }

  const targets =
    targetDroneId === 'ALL'
      ? state.drones.filter((d) => d.status !== 'RTB' && d.status !== 'REARMING')
      : state.drones.filter(
          (d) => d.id === targetDroneId && d.status !== 'RTB' && d.status !== 'REARMING'
        );
  if (targets.length === 0) return 0;

  targets.forEach((d, idx) => {
    const spreadAngle = (idx / Math.max(1, targets.length)) * Math.PI * 2;
    const spreadR = targets.length > 1 ? 0.10 : 0;
    d.vectorWaypoint = {
      x: clamp(cx + Math.cos(spreadAngle) * spreadR, -0.84, 0.84),
      y: cy + (idx % 2) * 0.025,
      z: clamp(cz + Math.sin(spreadAngle) * spreadR, -0.84, 0.84),
    };
    d.assignedPinId = null;
    d.assignedRoute = [];
    d.routeIndex = 0;
    d.status = 'VECTORED';
  });

  state.activeVectorBeacon = {
    x: cx,
    y: cy,
    z: cz,
    label: targetDroneId === 'ALL' ? 'SWARM WP' : targets[0].callsign,
    age: 0,
  };
  pushComms(
    state,
    targetDroneId === 'ALL' ? 'SWARM' : targets[0].callsign,
    `Vectored to [${cx.toFixed(2)}, ${cz.toFixed(2)}].`,
    'warn'
  );
  pushAudio(state, 'ui_click');
  return targets.length;
}

/** Append waypoint to closed multi-waypoint patrol route loop. */
export function appendRouteWaypoint(
  state: TacticalState,
  targetDroneId: string | 'ALL',
  x: number,
  z: number,
  y = 0.49
): number {
  const wp: Vec3 = {
    x: clamp(x, -0.82, 0.82),
    y: clamp(y, 0.36, 0.72),
    z: clamp(z, -0.82, 0.82),
  };
  const targets =
    targetDroneId === 'ALL'
      ? state.drones.filter((d) => d.status !== 'RTB' && d.status !== 'REARMING')
      : state.drones.filter(
          (d) => d.id === targetDroneId && d.status !== 'RTB' && d.status !== 'REARMING'
        );
  if (targets.length === 0) return 0;

  targets.forEach((d) => {
    if (d.assignedRoute.length >= MAX_ROUTE_WAYPOINTS) {
      d.assignedRoute.shift();
    }
    d.assignedRoute.push({ ...wp });
    d.assignedPinId = null;
    d.vectorWaypoint = null;
    d.status = 'PATROL';
  });
  pushComms(
    state,
    targetDroneId === 'ALL' ? 'SWARM' : targets[0].callsign,
    `Route WP${targets[0].assignedRoute.length} plotted [${wp.x.toFixed(2)}, ${wp.z.toFixed(2)}].`,
    'info'
  );
  pushAudio(state, 'ui_click');
  return targets[0].assignedRoute.length;
}

export function clearRoutes(state: TacticalState, targetDroneId: string | 'ALL'): void {
  const targets =
    targetDroneId === 'ALL'
      ? state.drones
      : state.drones.filter((d) => d.id === targetDroneId);
  targets.forEach((d) => {
    d.assignedRoute = [];
    d.routeIndex = 0;
    if (d.status === 'PATROL' && !d.assignedPinId) {
      d.status = 'FORMATION';
    }
  });
  pushComms(state, 'GRIPEN-1', 'Patrol route cleared.', 'info');
}

export function forceDroneRtb(state: TacticalState, droneId: string, reason: RtbReason = 'DAMAGE'): boolean {
  const d = state.drones.find((dr) => dr.id === droneId);
  if (!d || d.status === 'RTB' || d.status === 'REARMING') return false;
  d.status = 'RTB';
  d.rtbReason = reason;
  d.rtbTimer = 0;
  d.linkedTargetId = null;
  d.vectorWaypoint = null;
  d.assignedPinId = null;
  state.pendingShots = state.pendingShots.filter((p) => p.droneId !== d.id);
  pushComms(state, d.callsign, `RTB initiated (${reason ?? 'MANUAL'}).`, 'warn');
  pushAudio(state, 'rtb');
  return true;
}

export function authorizePendingShot(state: TacticalState, shotId: string | 'ALL'): number {
  const toFire =
    shotId === 'ALL'
      ? state.pendingShots.slice()
      : state.pendingShots.filter((s) => s.id === shotId);
  if (toFire.length === 0) return 0;

  let fired = 0;
  const remaining = state.pendingShots.filter(
    (s) => !toFire.some((f) => f.id === s.id)
  );
  state.pendingShots = remaining;

  for (const shot of toFire) {
    const drone = state.drones.find((d) => d.id === shot.droneId);
    const threat = state.threats.find((t) => t.id === shot.targetId);
    if (drone && threat && drone.ammo > 0) {
      launchBvrMissile(state, drone, threat);
      fired += 1;
    }
  }
  return fired;
}

export function dismissPendingShot(state: TacticalState, shotId: string): void {
  state.pendingShots = state.pendingShots.filter((s) => s.id !== shotId);
}

export function clearAllPinOverrides(state: TacticalState): void {
  for (const d of state.drones) {
    if (d.status === 'RTB' || d.status === 'REARMING') continue;
    d.assignedPinId = null;
    d.vectorWaypoint = null;
    d.assignedRoute = [];
    d.routeIndex = 0;
    if (d.status === 'PATROL' || d.status === 'VECTORED') d.status = 'FORMATION';
  }
  state.activeVectorBeacon = null;
  pushComms(state, 'GRIPEN-1', 'All wingmen rejoined formation.', 'info');
  pushAudio(state, 'ui_click');
}

export function notifyFormationChange(state: TacticalState, formation: FormationPreset): void {
  const roles = DRONE_ROLE_BY_FORMATION[formation];
  state.drones.forEach((d, idx) => {
    d.role = roles[idx % roles.length] ?? 'ESCORT';
  });
  pushComms(
    state,
    'GRIPEN-1',
    `Formation: ${formation.replace('_', ' ').toUpperCase()}.`,
    'info'
  );
  pushAudio(state, 'ui_click');
}

export function deployCountermeasures(state: TacticalState, count = 6): number {
  const g = state.gripen;
  if (g.flares <= 0) return 0;
  const released = Math.min(count, g.flares);
  g.flares -= released;

  const sinH = Math.sin(g.heading);
  const cosH = Math.cos(g.heading);
  const rightX = cosH;
  const rightZ = -sinH;

  for (let i = 0; i < released; i++) {
    if (state.flares.length >= MAX_FLARES) state.flares.shift();
    const side = i % 2 === 0 ? 1 : -1;
    const eject = 0.14 + (i % 3) * 0.04;
    state.flares.push({
      id: `flr-${state.nextFlareSeq++}`,
      position: {
        x: g.position.x - sinH * 0.07 + rightX * side * 0.03,
        y: g.position.y - 0.015,
        z: g.position.z - cosH * 0.07 + rightZ * side * 0.03,
      },
      velocity: {
        x: rightX * side * eject - sinH * 0.06,
        y: -0.09 - (i % 2) * 0.03,
        z: rightZ * side * eject - cosH * 0.06,
      },
      age: 0,
      duration: 1.85 + (i % 3) * 0.25,
    });
  }

  pushComms(state, 'GRIPEN-1', `Chaff/Flares out (${released}). ${g.flares} rem.`, 'warn');
  pushAudio(state, 'flare');
  return released;
}

export function spawnThreatWave(
  state: TacticalState,
  count = 2,
  seedAngleOffset = 0
): number {
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    if (state.threats.length >= MAX_THREATS) break;
    const seq = state.nextThreatSeq++;
    const angle = seedAngleOffset + seq * 2.15 + i * 1.45;
    const radius = 1.24;
    const isMissile = seq % 2 === 1;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = isMissile ? 0.45 + (seq % 3) * 0.045 : 0.56 + (seq % 2) * 0.05;

    const dx = state.gripen.position.x - x;
    const dz = state.gripen.position.z - z;
    const dy = state.gripen.position.y - y;
    const dist = Math.max(0.01, Math.hypot(dx, dy, dz));
    const speed = isMissile ? 0.25 : 0.17;

    state.threats.push({
      id: `thr-${seq}`,
      kind: isMissile ? 'missile' : 'hostile_drone',
      position: { x, y, z },
      velocity: { x: (dx / dist) * speed, y: (dy / dist) * speed, z: (dz / dist) * speed },
      heading: Math.atan2(dx, dz),
      lockedByDroneId: null,
      eta: dist / speed,
      hp: isMissile ? 1 : 2,
      maxHp: isMissile ? 1 : 2,
      jammed: false,
      trail: [{ x, y, z }],
    });
    spawned += 1;
  }

  if (spawned > 0) {
    pushComms(
      state,
      'RWR',
      `${spawned} hostile vector${spawned > 1 ? 's' : ''} inbound.`,
      'alert'
    );
    pushAudio(state, 'rwr_alert');
  }
  return spawned;
}

function launchBvrMissile(state: TacticalState, drone: WingmanDrone, threat: ThreatEntity): void {
  if (drone.ammo <= 0 || state.bvrMissiles.length >= MAX_BVR_MISSILES) return;
  drone.ammo -= 1;
  drone.fireCooldown = 2.6;

  const dx = threat.position.x - drone.position.x;
  const dy = threat.position.y - drone.position.y;
  const dz = threat.position.z - drone.position.z;
  const dist = Math.max(0.01, Math.hypot(dx, dy, dz));
  const speed = 0.85;

  state.bvrMissiles.push({
    id: `bvr-${state.nextMissileSeq++}`,
    shooterId: drone.id,
    targetId: threat.id,
    position: { ...drone.position },
    velocity: {
      x: (dx / dist) * speed,
      y: (dy / dist) * speed + 0.16,
      z: (dz / dist) * speed,
    },
    heading: Math.atan2(dx, dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    age: 0,
    maxAge: 3.8,
    trail: [{ ...drone.position }],
  });

  pushComms(state, drone.callsign, `Fox 3 away on ${threat.id.toUpperCase()}.`, 'warn');
  pushAudio(state, 'fox3');
}

function sampleGripenGoal(t: number, activeStep: number): Vec3 {
  const speed = 0.27;
  const phase = t * speed + (activeStep - 1) * 0.45;
  const x = Math.sin(phase) * 0.48;
  const z = Math.sin(phase * 2) * 0.23;
  const y = 0.51 + Math.cos(phase * 1.4) * 0.04;
  return { x, y, z };
}

function appendTrail(trail: Vec3[], pos: Vec3): void {
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z) > 0.025) {
    trail.push({ x: pos.x, y: pos.y, z: pos.z });
    if (trail.length > MAX_TRAIL_POINTS) trail.shift();
  }
}

export function recordReplaySnapshot(state: TacticalState): void {
  const g = state.gripen;
  const frame: ReplayFrame = {
    simTime: state.simTime,
    gripen: {
      position: { ...g.position },
      heading: g.heading,
      bankAngle: g.bankAngle,
      pitchAngle: g.pitchAngle,
      afterburner: g.afterburner,
      aesaAzimuth: g.aesaAzimuth,
      underThreat: g.underThreat,
    },
    drones: state.drones.map((d) => ({
      id: d.id,
      position: { ...d.position },
      heading: d.heading,
      bankAngle: d.bankAngle,
      jammingActive: d.jammingActive,
      status: d.status,
      linkedTargetId: d.linkedTargetId,
      vectorWaypoint: d.vectorWaypoint ? { ...d.vectorWaypoint } : null,
    })),
    threats: state.threats.map((th) => ({
      id: th.id,
      kind: th.kind,
      position: { ...th.position },
      heading: th.heading,
      lockedByDroneId: th.lockedByDroneId,
      eta: th.eta,
      trail: th.trail.map((p) => ({ ...p })),
    })),
    bvrMissiles: state.bvrMissiles.map((m) => ({
      id: m.id,
      position: { ...m.position },
      heading: m.heading,
      pitch: m.pitch,
      trail: m.trail.map((p) => ({ ...p })),
    })),
    flares: state.flares.map((f) => ({
      position: { ...f.position },
      age: f.age,
      duration: f.duration,
    })),
    flashes: state.flashes.map((f) => ({
      position: { ...f.position },
      age: f.age,
      duration: f.duration,
      color: f.color,
      radius: f.radius,
    })),
    interceptCount: state.interceptCount,
  };
  state.replayFrames.push(frame);
  if (state.replayFrames.length > MAX_REPLAY_FRAMES) {
    state.replayFrames.shift();
  }
  state.lastReplaySampleTime = state.simTime;
}

export function sampleReplayFrame(state: TacticalState, cursorNorm: number): ReplayFrame | null {
  const frames = state.replayFrames;
  if (frames.length === 0) return null;
  const idx = clamp(Math.round(cursorNorm * (frames.length - 1)), 0, frames.length - 1);
  return frames[idx];
}

export function stepTacticalSim(
  state: TacticalState,
  params: TacticalParams,
  rawDt: number
): void {
  const dt = clamp(rawDt, 0.001, 0.1);
  if (!params.autoPulse) return;

  state.simTime += dt;
  const t = state.simTime;

  // 1. Update Gripen E flight dynamics & AESA radar scan
  const g = state.gripen;
  const prevHeading = g.heading;
  const nextGoal = sampleGripenGoal(t, params.activeStep);
  const aheadGoal = sampleGripenGoal(t + 0.08, params.activeStep);

  const gvx = (aheadGoal.x - nextGoal.x) / 0.08;
  const gvy = (aheadGoal.y - nextGoal.y) / 0.08;
  const gvz = (aheadGoal.z - nextGoal.z) / 0.08;

  g.position.x = lerp(g.position.x, nextGoal.x, clamp(dt * 4.5, 0, 1));
  g.position.y = lerp(g.position.y, nextGoal.y, clamp(dt * 4.5, 0, 1));
  g.position.z = lerp(g.position.z, nextGoal.z, clamp(dt * 4.5, 0, 1));
  g.velocity.x = gvx;
  g.velocity.y = gvy;
  g.velocity.z = gvz;

  const targetHeading = Math.atan2(gvx, gvz);
  const dHeading = wrapAngle(targetHeading - prevHeading);
  g.heading = targetHeading;

  const turnRate = dHeading / dt;
  g.bankAngle = lerp(g.bankAngle, clamp(-turnRate * 0.65, -0.78, 0.78), clamp(dt * 5.0, 0, 1));
  g.pitchAngle = lerp(g.pitchAngle, clamp(gvy * 1.4, -0.25, 0.25), clamp(dt * 4.0, 0, 1));

  // Sweeping AESA radar cone (±52 deg scan)
  g.aesaAzimuth = Math.sin(t * 1.55) * 0.91;

  const threatBoost = state.threats.length > 0 ? 110 : 0;
  g.airspeed = lerp(g.airspeed, 490 + threatBoost + Math.sin(t * 0.7) * 14, clamp(dt * 2.5, 0, 1));
  g.altitude = Math.round(18400 + g.position.y * 12400);
  g.underThreat = state.threats.length > 0;
  g.afterburner = g.underThreat ? 0.96 : 0.48 + Math.abs(g.bankAngle) * 0.3;

  if (state.activeVectorBeacon) {
    state.activeVectorBeacon.age += dt;
  }
  if (state.flareCooldown > 0) state.flareCooldown -= dt;

  // Prune expired pending ROE shots
  state.pendingShots = state.pendingShots.filter((shot) => {
    shot.age += dt;
    return (
      shot.age < 12.0 &&
      state.threats.some((th) => th.id === shot.targetId) &&
      state.drones.some((d) => d.id === shot.droneId && d.ammo > 0 && d.status !== 'RTB')
    );
  });

  // 2. Periodic autonomous threat wave spawner
  state.threatCooldown -= dt;
  if (state.threatCooldown <= 0) {
    if (state.threats.length < 2) {
      spawnThreatWave(state, 1, t * 0.7);
    }
    state.threatCooldown = 9.0;
  }

  // 3. Assign idle ACP drones to unlocked inbound threats (respecting RTB/REARM)
  const priThreat = state.priorityTargetId
    ? state.threats.find((th) => th.id === state.priorityTargetId)
    : undefined;
  if (!priThreat) state.priorityTargetId = null;

  for (const threat of state.threats) {
    if (threat.lockedByDroneId) {
      const assigned = state.drones.find(
        (d) => d.id === threat.lockedByDroneId && d.status !== 'RTB' && d.status !== 'REARMING'
      );
      if (!assigned) threat.lockedByDroneId = null;
    }
    if (!threat.lockedByDroneId) {
      let bestDrone: WingmanDrone | null = null;
      let bestDist = Infinity;
      for (const d of state.drones) {
        if (
          d.linkedTargetId ||
          d.ammo <= 0 ||
          d.status === 'RTB' ||
          d.status === 'REARMING'
        ) {
          continue;
        }
        const overridePenalty = d.assignedPinId || d.vectorWaypoint || d.assignedRoute.length > 0 ? 0.42 : 0;
        const dist =
          Math.hypot(
            d.position.x - threat.position.x,
            d.position.y - threat.position.y,
            d.position.z - threat.position.z
          ) + overridePenalty;
        if (dist < bestDist) {
          bestDist = dist;
          bestDrone = d;
        }
      }
      if (bestDrone) {
        bestDrone.linkedTargetId = threat.id;
        bestDrone.status = 'INTERCEPTING';
        threat.lockedByDroneId = bestDrone.id;
        pushComms(
          state,
          bestDrone.callsign,
          `Locked ${threat.kind === 'missile' ? 'MSL' : 'UAV'} ${threat.id.toUpperCase()}.`,
          'warn'
        );
      }
    }
  }

  // Update active EW jamming status per drone
  for (const d of state.drones) {
    const canJam =
      (d.role === 'EW' || params.formation === 'ew_screen') &&
      d.status !== 'RTB' &&
      d.status !== 'REARMING';
    const hasNearbyThreat = state.threats.some(
      (th) => Math.hypot(th.position.x - d.position.x, th.position.z - d.position.z) < 0.92
    );
    d.jammingActive = canJam && hasNearbyThreat;
  }

  // 4. Advance hostile threats + EW jamming slowdown + auto chaff/flare bursts
  const survivingThreats: ThreatEntity[] = [];
  for (const threat of state.threats) {
    const dx = g.position.x - threat.position.x;
    const dy = g.position.y - threat.position.y;
    const dz = g.position.z - threat.position.z;
    const dist = Math.hypot(dx, dy, dz);

    // Check if threat falls inside any active EW jamming dome
    threat.jammed = state.drones.some(
      (d) =>
        d.jammingActive &&
        Math.hypot(d.position.x - threat.position.x, d.position.z - threat.position.z) < 0.48
    );
    const baseSpeed = threat.kind === 'missile' ? 0.25 : 0.17;
    const speed = threat.jammed ? baseSpeed * 0.62 : baseSpeed;
    threat.eta = dist / speed;

    if (dist < 0.44 && state.flareCooldown <= 0 && g.flares > 0) {
      deployCountermeasures(state, 4);
      state.flareCooldown = 3.2;
    }

    if (dist > 0.01) {
      threat.velocity.x = lerp(threat.velocity.x, (dx / dist) * speed, clamp(dt * 3.0, 0, 1));
      threat.velocity.y = lerp(threat.velocity.y, (dy / dist) * speed, clamp(dt * 3.0, 0, 1));
      threat.velocity.z = lerp(threat.velocity.z, (dz / dist) * speed, clamp(dt * 3.0, 0, 1));
    }
    threat.position.x += threat.velocity.x * dt;
    threat.position.y += threat.velocity.y * dt;
    threat.position.z += threat.velocity.z * dt;
    threat.heading = Math.atan2(threat.velocity.x, threat.velocity.z);
    appendTrail(threat.trail, threat.position);

    if (dist < 0.085) {
      state.flashes.push({
        id: `fl-${state.nextFlashSeq++}`,
        position: { ...threat.position },
        age: 0,
        duration: 0.75,
        color: '#ef4444',
        radius: 0.12,
      });
      g.integrity = Math.max(55, g.integrity - 4);
      if (threat.lockedByDroneId) {
        const d = state.drones.find((dr) => dr.id === threat.lockedByDroneId);
        if (d) {
          d.linkedTargetId = null;
          d.status = d.vectorWaypoint ? 'VECTORED' : d.assignedPinId || d.assignedRoute.length > 0 ? 'PATROL' : 'FORMATION';
        }
      }
      pushComms(state, 'GRIPEN-1', 'Proximity decoy defeat. Holding course.', 'alert');
      continue;
    }

    survivingThreats.push(threat);
  }
  state.threats = survivingThreats;

  // 5. Update ACP wingmen (formation, route patrol, vector, pincer intercept, damage/RTB/rearm)
  const cosH = Math.cos(g.heading);
  const sinH = Math.sin(g.heading);

  state.drones.forEach((d, idx) => {
    if (d.fireCooldown > 0) d.fireCooldown -= dt;

    // Slight SAM dome attrition if wingman lingers deep inside active SAM dome
    if (d.status !== 'RTB' && d.status !== 'REARMING') {
      const inSam = state.samSites.some(
        (s) => s.active && Math.hypot(d.position.x - s.x, d.position.z - s.z) < s.radius * 0.78
      );
      if (inSam) {
        d.integrity = Math.max(15, d.integrity - dt * 1.4);
      }
      const fuelBurn = d.status === 'INTERCEPTING' ? 0.16 : 0.055;
      d.fuel = Math.max(0, d.fuel - dt * fuelBurn);

      // Automatic RTB triggers (damage, bingo fuel, or winchester ammo)
      if (d.integrity < 38) {
        forceDroneRtb(state, d.id, 'DAMAGE');
      } else if (d.fuel < 22) {
        forceDroneRtb(state, d.id, 'BINGO');
      } else if (d.ammo === 0 && !d.linkedTargetId) {
        forceDroneRtb(state, d.id, 'WINCHESTER');
      }
    }

    let targetPos: Vec3;
    let maxSpeed = 0.68;

    if (d.status === 'REARMING') {
      d.rtbTimer += dt;
      d.fuel = Math.min(100, d.fuel + dt * 28);
      d.integrity = Math.min(100, d.integrity + dt * 28);
      targetPos = { ...RECOVERY_POINT };
      maxSpeed = 0.25;
      if (d.rtbTimer >= 3.2) {
        d.ammo = d.maxAmmo;
        d.fuel = 100;
        d.integrity = 100;
        d.rtbReason = null;
        d.rtbTimer = 0;
        d.status = 'FORMATION';
        pushComms(state, d.callsign, 'Rearmed & refueled. Rejoining flight.', 'info');
      }
    } else if (d.status === 'RTB') {
      targetPos = { ...RECOVERY_POINT };
      maxSpeed = 0.74;
      const distHome = Math.hypot(
        d.position.x - RECOVERY_POINT.x,
        d.position.z - RECOVERY_POINT.z
      );
      if (distHome < 0.12) {
        d.status = 'REARMING';
        d.rtbTimer = 0;
        pushComms(state, d.callsign, 'Touchdown corridor. Rearming...', 'info');
      }
    } else {
      const lockedThreat = d.linkedTargetId
        ? state.threats.find((th) => th.id === d.linkedTargetId)
        : undefined;

      if (lockedThreat) {
        const distToThreat = Math.hypot(
          lockedThreat.position.x - d.position.x,
          lockedThreat.position.y - d.position.y,
          lockedThreat.position.z - d.position.z
        );

        // ROE-gated BVR launch logic
        if (
          distToThreat < 1.18 &&
          d.fireCooldown <= 0 &&
          d.ammo > 0 &&
          params.roeMode !== 'weapons_hold'
        ) {
          if (params.roeMode === 'weapons_free') {
            launchBvrMissile(state, d, lockedThreat);
          } else if (params.roeMode === 'pilot_consent') {
            const alreadyQueued = state.pendingShots.some(
              (s) => s.droneId === d.id && s.targetId === lockedThreat.id
            );
            if (!alreadyQueued) {
              d.fireCooldown = 3.6;
              state.pendingShots.push({
                id: `shot-${state.nextShotSeq++}`,
                droneId: d.id,
                callsign: d.callsign,
                targetId: lockedThreat.id,
                targetKind: lockedThreat.kind,
                distanceNm: Number((distToThreat * 24).toFixed(1)),
                age: 0,
              });
              pushComms(
                state,
                d.callsign,
                `Consent req: Fox 3 vs ${lockedThreat.id.toUpperCase()}.`,
                'alert'
              );
              pushAudio(state, 'consent');
            }
          }
        }

        // Coordinated pincer offset when multiple drones target the same threat
        const flankSide = idx % 2 === 0 ? 1 : -1;
        const flankOff = distToThreat > 0.25 ? 0.14 * flankSide : 0;
        const tDirX = lockedThreat.velocity.x;
        const tDirZ = lockedThreat.velocity.z;
        const tNorm = Math.max(0.01, Math.hypot(tDirX, tDirZ));
        targetPos = {
          x: lockedThreat.position.x + (-tDirZ / tNorm) * flankOff,
          y: lockedThreat.position.y,
          z: lockedThreat.position.z + (tDirX / tNorm) * flankOff,
        };
        maxSpeed = 0.82;
        d.status = 'INTERCEPTING';

        // Close-range backup intercept if weapons free or consent bypassed close-in
        if (distToThreat < 0.12 && params.roeMode === 'weapons_free') {
          resolveThreatKill(state, lockedThreat.id, d.callsign);
        }
      } else {
        d.linkedTargetId = null;

        if (d.assignedRoute.length > 0) {
          const wp = d.assignedRoute[d.routeIndex % d.assignedRoute.length];
          targetPos = wp;
          const distWp = Math.hypot(wp.x - d.position.x, wp.z - d.position.z);
          if (distWp < 0.12 && d.assignedRoute.length > 1) {
            d.routeIndex = (d.routeIndex + 1) % d.assignedRoute.length;
          }
          d.status = 'PATROL';
        } else if (d.vectorWaypoint) {
          const orbitA = t * 1.1 + idx * 1.4;
          targetPos = {
            x: d.vectorWaypoint.x + Math.cos(orbitA) * 0.09,
            y: d.vectorWaypoint.y + Math.sin(orbitA * 1.4) * 0.02,
            z: d.vectorWaypoint.z + Math.sin(orbitA) * 0.09,
          };
          d.status = 'VECTORED';
        } else {
          const pinOverride = d.assignedPinId
            ? params.pins.find((p) => p.id === d.assignedPinId)
            : undefined;

          if (pinOverride) {
            const orbitA = t * 1.15 + idx * 1.7;
            targetPos = {
              x: pinOverride.x + Math.cos(orbitA) * 0.14,
              y: 0.45 + Math.sin(orbitA * 1.5) * 0.025,
              z: pinOverride.z + Math.sin(orbitA) * 0.14,
            };
            d.status = 'PATROL';
          } else {
            const localOff = getFormationOffset(params.formation, idx, state.drones.length, t);
            const wx = localOff.z * sinH + localOff.x * cosH;
            const wz = localOff.z * cosH - localOff.x * sinH;
            targetPos = {
              x: g.position.x + wx,
              y: clamp(g.position.y + localOff.y, 0.30, 0.84),
              z: g.position.z + wz,
            };
            d.status = 'FORMATION';
          }
        }
      }
    }

    const dx = targetPos.x - d.position.x;
    const dy = targetPos.y - d.position.y;
    const dz = targetPos.z - d.position.z;
    const dist = Math.hypot(dx, dy, dz);

    if (dist > 0.005) {
      const desiredSpeed =
        d.status === 'INTERCEPTING' ? maxSpeed : Math.min(maxSpeed, dist * 3.0 + 0.12);
      d.velocity.x = lerp(d.velocity.x, (dx / dist) * desiredSpeed, clamp(dt * 5.0, 0, 1));
      d.velocity.y = lerp(d.velocity.y, (dy / dist) * desiredSpeed, clamp(dt * 5.0, 0, 1));
      d.velocity.z = lerp(d.velocity.z, (dz / dist) * desiredSpeed, clamp(dt * 5.0, 0, 1));
    }

    const prevDH = d.heading;
    d.position.x += d.velocity.x * dt;
    d.position.y += d.velocity.y * dt;
    d.position.z += d.velocity.z * dt;
    if (Math.hypot(d.velocity.x, d.velocity.z) > 0.02) {
      d.heading = Math.atan2(d.velocity.x, d.velocity.z);
    } else {
      d.heading = g.heading;
    }
    const turn = wrapAngle(d.heading - prevDH) / dt;
    d.bankAngle = lerp(d.bankAngle, clamp(-turn * 0.45, -0.82, 0.82), clamp(dt * 6.0, 0, 1));
  });

  // 6. Update guided BVR interceptor missiles
  const activeMissiles: BvrMissile[] = [];
  for (const m of state.bvrMissiles) {
    m.age += dt;
    if (m.age > m.maxAge) continue;
    const thr = state.threats.find((th) => th.id === m.targetId);
    if (!thr) continue;

    const leadX = thr.position.x + thr.velocity.x * 0.18;
    const leadY = thr.position.y + thr.velocity.y * 0.18;
    const leadZ = thr.position.z + thr.velocity.z * 0.18;
    const dx = leadX - m.position.x;
    const dy = leadY - m.position.y;
    const dz = leadZ - m.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const speed = 1.05;

    if (dist > 0.01) {
      m.velocity.x = lerp(m.velocity.x, (dx / dist) * speed, clamp(dt * 6.5, 0, 1));
      m.velocity.y = lerp(m.velocity.y, (dy / dist) * speed, clamp(dt * 5.2, 0, 1));
      m.velocity.z = lerp(m.velocity.z, (dz / dist) * speed, clamp(dt * 6.5, 0, 1));
    }

    m.position.x += m.velocity.x * dt;
    m.position.y += m.velocity.y * dt;
    m.position.z += m.velocity.z * dt;
    m.heading = Math.atan2(m.velocity.x, m.velocity.z);
    m.pitch = Math.atan2(m.velocity.y, Math.hypot(m.velocity.x, m.velocity.z));
    appendTrail(m.trail, m.position);

    const exactDist = Math.hypot(
      thr.position.x - m.position.x,
      thr.position.y - m.position.y,
      thr.position.z - m.position.z
    );
    if (exactDist < 0.095) {
      const shooter = state.drones.find((d) => d.id === m.shooterId);
      resolveThreatKill(state, thr.id, shooter?.callsign ?? 'ACP');
      continue;
    }

    activeMissiles.push(m);
  }
  state.bvrMissiles = activeMissiles;

  // 7. Advance flare decoy particles
  const activeFlares: FlareParticle[] = [];
  for (const fl of state.flares) {
    fl.age += dt;
    if (fl.age >= fl.duration) continue;
    fl.velocity.y -= 0.055 * dt;
    fl.velocity.x *= 1 - 0.8 * dt;
    fl.velocity.z *= 1 - 0.8 * dt;
    fl.position.x += fl.velocity.x * dt;
    fl.position.y += fl.velocity.y * dt;
    fl.position.z += fl.velocity.z * dt;
    activeFlares.push(fl);
  }
  state.flares = activeFlares;

  // 8. Advance explosion shockwave flashes
  const activeFlashes: InterceptFlash[] = [];
  for (const f of state.flashes) {
    f.age += dt;
    if (f.age < f.duration) activeFlashes.push(f);
  }
  state.flashes = activeFlashes;

  // 9. Sample replay ring buffer
  if (state.simTime - state.lastReplaySampleTime >= REPLAY_SAMPLE_INTERVAL) {
    recordReplaySnapshot(state);
  }
}

function resolveThreatKill(state: TacticalState, threatId: string, killerCallsign: string): void {
  const thr = state.threats.find((th) => th.id === threatId);
  if (!thr) return;
  state.interceptCount += 1;
  state.flashes.push({
    id: `fl-${state.nextFlashSeq++}`,
    position: { ...thr.position },
    age: 0,
    duration: 0.9,
    color: '#f59e0b',
    radius: 0.16,
  });
  state.threats = state.threats.filter((th) => th.id !== threatId);
  state.pendingShots = state.pendingShots.filter((s) => s.targetId !== threatId);
  if (state.priorityTargetId === threatId) state.priorityTargetId = null;

  for (const d of state.drones) {
    if (d.linkedTargetId === threatId) {
      d.linkedTargetId = null;
      if (d.status !== 'RTB' && d.status !== 'REARMING') {
        d.status = d.assignedRoute.length > 0 || d.assignedPinId
          ? 'PATROL'
          : d.vectorWaypoint
          ? 'VECTORED'
          : 'FORMATION';
      }
    }
  }
  pushComms(
    state,
    killerCallsign,
    `Splash ${threatId.toUpperCase()} (${thr.kind === 'missile' ? 'MSL' : 'UAV'}).`,
    'info'
  );
  pushAudio(state, 'splash');
}

export function buildTacticalHudSnapshot(state: TacticalState): TacticalHudSnapshot {
  const g = state.gripen;
  const headingDeg = ((Math.round((g.heading * 180) / Math.PI) % 360) + 360) % 360;
  const threatLevel: TacticalHudSnapshot['threatLevel'] =
    state.threats.length >= 2 ? 'HOSTILE' : state.threats.length === 1 ? 'ADVISORY' : 'CLEAR';

  const rwrBearings: RwrBearing[] = state.threats.map((th) => {
    const dx = th.position.x - g.position.x;
    const dz = th.position.z - g.position.z;
    const absBearing = Math.atan2(dx, dz);
    const rel = wrapAngle(absBearing - g.heading);
    const relativeDeg = ((Math.round((rel * 180) / Math.PI) % 360) + 360) % 360;
    return {
      id: th.id,
      relativeDeg,
      kind: th.kind,
      eta: Number(th.eta.toFixed(1)),
      locked: Boolean(th.lockedByDroneId),
      distance: Number(Math.hypot(dx, dz).toFixed(2)),
    };
  });

  const replayLen =
    state.replayFrames.length > 1
      ? state.replayFrames[state.replayFrames.length - 1].simTime - state.replayFrames[0].simTime
      : 0;

  return {
    simTime: state.simTime,
    gripen: {
      headingDeg,
      bankDeg: Math.round((g.bankAngle * 180) / Math.PI),
      pitchDeg: Math.round((g.pitchAngle * 180) / Math.PI),
      airspeedKt: Math.round(g.airspeed),
      altitudeFt: g.altitude,
      integrity: Math.round(g.integrity),
      flares: g.flares,
      maxFlares: g.maxFlares,
      aesaDeg: Math.round((g.aesaAzimuth * 180) / Math.PI),
      underThreat: g.underThreat,
    },
    drones: state.drones.map((d) => ({
      id: d.id,
      callsign: d.callsign,
      role: d.role,
      status: d.status,
      integrity: Math.round(d.integrity),
      rtbReason: d.rtbReason,
      jammingActive: d.jammingActive,
      fuel: Math.round(d.fuel),
      ammo: d.ammo,
      maxAmmo: d.maxAmmo,
      linkedTargetId: d.linkedTargetId,
      assignedPinId: d.assignedPinId,
      hasVector: Boolean(d.vectorWaypoint),
      routeCount: d.assignedRoute.length,
    })),
    threats: state.threats.map((t) => ({
      id: t.id,
      kind: t.kind,
      eta: Number(t.eta.toFixed(1)),
      lockedByDroneId: t.lockedByDroneId,
      jammed: t.jammed,
      isPriority: state.priorityTargetId === t.id,
    })),
    samSites: state.samSites,
    pendingShots: state.pendingShots,
    priorityTargetId: state.priorityTargetId,
    activeMissiles: state.bvrMissiles.length,
    rwrBearings,
    comms: state.comms.slice(0, 12),
    interceptCount: state.interceptCount,
    threatLevel,
    hasVectorBeacon: Boolean(state.activeVectorBeacon),
    replayLengthSec: Number(replayLen.toFixed(1)),
    replayFrameCount: state.replayFrames.length,
  };
}
