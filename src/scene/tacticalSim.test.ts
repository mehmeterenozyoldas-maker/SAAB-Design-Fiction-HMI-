import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendRouteWaypoint,
  assignDroneToPin,
  authorizePendingShot,
  buildTacticalHudSnapshot,
  clearAllPinOverrides,
  clearRoutes,
  createInitialTacticalState,
  deployCountermeasures,
  forceDroneRtb,
  getFormationOffset,
  lockPriorityTarget,
  MAX_DRONES,
  MIN_DRONES,
  recallWingmanDrone,
  sampleReplayFrame,
  spawnThreatWave,
  spawnWingmanDrone,
  stepTacticalSim,
  vectorDronesToPoint,
  type TacticalParams,
} from './tacticalSim';

const BASE_PARAMS: TacticalParams = {
  formation: 'escort_shield',
  roeMode: 'weapons_free',
  activeStep: 1,
  autoPulse: true,
  pins: [{ id: 'pin-02', indexLabel: '02', label: 'South SAM', x: -0.44, z: 0.42 }],
  activePinId: 'pin-01',
};

test('initializes Gripen E with bounded loyal wingman swarm, flares, and SAM sites', () => {
  const state = createInitialTacticalState(4);
  assert.equal(state.drones.length, 4);
  assert.equal(state.gripen.flares, 24);
  assert.equal(state.samSites.length, 2);
  assert.ok(state.replayFrames.length >= 1);
  assert.ok(state.drones.every((d) => d.status === 'FORMATION' && d.integrity === 100));
});

test('spawnWingmanDrone and recallWingmanDrone enforce 2..6 bounds', () => {
  const state = createInitialTacticalState(4);
  assert.equal(spawnWingmanDrone(state, 'intercept'), true);
  assert.equal(spawnWingmanDrone(state, 'intercept'), true);
  assert.equal(state.drones.length, MAX_DRONES);
  assert.equal(spawnWingmanDrone(state, 'intercept'), false);

  for (let i = 0; i < 6; i++) recallWingmanDrone(state);
  assert.equal(state.drones.length, MIN_DRONES);
});

test('formation offsets produce distinct spatial geometry across all 4 presets', () => {
  const shield = getFormationOffset('escort_shield', 0, 4, 0);
  const wedge = getFormationOffset('intercept', 0, 4, 0);
  const ew = getFormationOffset('ew_screen', 0, 4, 0);
  const recon = getFormationOffset('recon', 0, 4, 0);
  assert.notDeepEqual(shield, wedge);
  assert.notDeepEqual(wedge, ew);
  assert.notDeepEqual(ew, recon);
});

test('ROE pilot_consent queues shot instead of auto-firing until authorized', () => {
  const state = createInitialTacticalState(4);
  spawnThreatWave(state, 1, 0);
  const consentParams: TacticalParams = { ...BASE_PARAMS, roeMode: 'pilot_consent' };

  for (let i = 0; i < 30; i++) {
    stepTacticalSim(state, consentParams, 0.05);
  }
  assert.equal(state.bvrMissiles.length, 0);
  assert.ok(state.pendingShots.length >= 1);

  const fired = authorizePendingShot(state, 'ALL');
  assert.ok(fired >= 1);
  assert.equal(state.bvrMissiles.length, fired);
  assert.equal(state.pendingShots.length, 0);
});

test('EW screen drones activate jamming field and slow inbound threats', () => {
  const state = createInitialTacticalState(4);
  spawnThreatWave(state, 1, 0);
  const ewParams: TacticalParams = {
    ...BASE_PARAMS,
    formation: 'ew_screen',
    roeMode: 'weapons_hold',
  };
  for (let i = 0; i < 20; i++) {
    stepTacticalSim(state, ewParams, 0.05);
  }
  assert.ok(state.drones.some((d) => d.jammingActive));
  assert.ok(state.threats.some((t) => t.jammed));
});

test('RTB and rearm cycle restores wingman ammo, fuel, and integrity', () => {
  const state = createInitialTacticalState(4);
  const drone = state.drones[0];
  drone.ammo = 0;
  drone.fuel = 18;
  drone.integrity = 30;
  assert.equal(forceDroneRtb(state, drone.id, 'DAMAGE'), true);
  assert.equal(drone.status, 'RTB');

  for (let i = 0; i < 220; i++) {
    stepTacticalSim(state, { ...BASE_PARAMS, roeMode: 'weapons_hold' }, 0.05);
    if ((drone.status as string) === 'FORMATION') break;
  }
  assert.equal(drone.status, 'FORMATION');
  assert.equal(drone.ammo, drone.maxAmmo);
  assert.equal(drone.fuel, 100);
  assert.equal(drone.integrity, 100);
});

test('multi-waypoint patrol routes loop cleanly and clear on command', () => {
  const state = createInitialTacticalState(4);
  appendRouteWaypoint(state, 'acp-01', -0.4, -0.3);
  appendRouteWaypoint(state, 'acp-01', 0.4, -0.3);
  appendRouteWaypoint(state, 'acp-01', 0.2, 0.4);
  assert.equal(state.drones[0].assignedRoute.length, 3);
  assert.equal(state.drones[0].status, 'PATROL');

  clearRoutes(state, 'acp-01');
  assert.equal(state.drones[0].assignedRoute.length, 0);
  assert.equal(state.drones[0].status, 'FORMATION');
});

test('priority target lock, click-to-vector, countermeasures, pin override, and replay buffer work', () => {
  const state = createInitialTacticalState(4);
  const count = vectorDronesToPoint(state, 'ALL', 0.35, -0.28);
  assert.equal(count, 4);
  assert.ok(state.activeVectorBeacon);

  const released = deployCountermeasures(state, 6);
  assert.equal(released, 6);
  assert.equal(state.gripen.flares, 18);

  spawnThreatWave(state, 1, 0.4);
  assert.equal(lockPriorityTarget(state, 'ALL', state.threats[0].id), true);
  assert.equal(state.priorityTargetId, state.threats[0].id);

  for (let i = 0; i < 65; i++) {
    stepTacticalSim(state, BASE_PARAMS, 0.05);
  }
  assert.ok(state.interceptCount >= 1);
  assert.ok(state.replayFrames.length >= 5);
  assert.ok(sampleReplayFrame(state, 0.5) !== null);

  assignDroneToPin(state, 'acp-01', BASE_PARAMS.pins[0]);
  assert.equal(state.drones[0].assignedPinId, 'pin-02');
  clearAllPinOverrides(state);
  assert.equal(state.drones[0].assignedPinId, null);

  const snap = buildTacticalHudSnapshot(state);
  assert.equal(snap.samSites.length, 2);
  assert.ok(snap.replayFrameCount >= 5);
});
