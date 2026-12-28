import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countActiveOverlayLayers,
  createDefaultWidgets,
  getPresetTerrainLayers,
  randomizeTerrainLayers,
  sceneModeFromBase,
} from './widgetTypes';
import {
  autoFitWidgetsToViewport,
  clampWidgetPosition,
  clampWidgetScale,
  formatHoverPill,
  moveWidget,
  resetWidgetScale,
  scaleWidget,
  setAllWidgetsMode,
  setWidgetMode,
  spawnExtraWidget,
  toggleWidgetVisibility,
} from './widgetStore';
import { estimateTerrainElevation, sampleArcPoint } from '../scene/terrainMath';

test('createDefaultWidgets populates all 11 SAAB WAD edge-rail and command-dock widgets', () => {
  const widgets = createDefaultWidgets(1440, 900);
  assert.equal(widgets.length, 11);
  const types = new Set(widgets.map((w) => w.type));
  assert.ok(types.has('stepper'));
  assert.ok(types.has('formation_cmd'));
  assert.ok(types.has('datalink_comms'));
  assert.ok(types.has('fps_bars'));
  assert.ok(types.has('telemetry'));
  assert.ok(types.has('minimap'));
  assert.ok(types.has('wheel_light'));
  assert.ok(types.has('slider_amp'));
  assert.ok(types.has('toggle_pulse'));
  assert.ok(types.has('mode_select'));
  assert.ok(types.has('signal_notes'));
});

test('clampWidgetScale bounds scale strictly between 0.5 and 2.5', () => {
  assert.equal(clampWidgetScale(0.1), 0.5);
  assert.equal(clampWidgetScale(4.0), 2.5);
  assert.equal(clampWidgetScale(1.236), 1.24);
  assert.equal(clampWidgetScale(Number.NaN), 1.0);
});

test('clampWidgetPosition keeps scaled widgets inside viewport when limitToFrame is true', () => {
  const inside = clampWidgetPosition(1350, 860, 200, 100, 1.0, 1440, 900, true);
  assert.equal(inside.x, 1240);
  assert.equal(inside.y, 800);

  const free = clampWidgetPosition(-120, 950, 200, 100, 1.0, 1440, 900, false);
  assert.equal(free.x, -120);
  assert.equal(free.y, 950);
});

test('locked widgets ignore move and scale operations', () => {
  let widgets = createDefaultWidgets(1440, 900);
  const target = widgets[0];
  widgets = setWidgetMode(widgets, target.id, 'locked');

  const afterMove = moveWidget(widgets, target.id, 999, 777, 1440, 900, true);
  assert.equal(afterMove[0].x, target.x);
  assert.equal(afterMove[0].y, target.y);

  const afterScale = scaleWidget(widgets, target.id, 1.8, 1440, 900, true);
  assert.equal(afterScale[0].scale, 1.0);
});

test('global modes, visibility toggle, reset scale, and spawning work cleanly', () => {
  let widgets = createDefaultWidgets(1440, 900);
  widgets = setAllWidgetsMode(widgets, 'rearrange');
  assert.ok(widgets.every((w) => w.mode === 'rearrange'));

  widgets = scaleWidget(widgets, 'w-stepper', 1.75, 1440, 900, true);
  assert.equal(widgets.find((w) => w.id === 'w-stepper')?.scale, 1.75);

  widgets = resetWidgetScale(widgets, 'w-stepper');
  assert.equal(widgets.find((w) => w.id === 'w-stepper')?.scale, 1.0);

  widgets = toggleWidgetVisibility(widgets, 'w-stepper', false);
  assert.equal(widgets.find((w) => w.id === 'w-stepper')?.visible, false);

  const expanded = spawnExtraWidget(widgets, 'extra_wheel', 1440, 900);
  assert.equal(expanded.length, widgets.length + 1);
  assert.equal(expanded[expanded.length - 1].type, 'extra_wheel');
});

test('formatHoverPill outputs exact requested format', () => {
  const [w] = createDefaultWidgets(1440, 900);
  const pill = formatHoverPill({ ...w, scale: 1.25, x: 100, y: 20, mode: 'rearrange' });
  assert.equal(pill, '125% | Sector Stepper | Navigation | REARRANGE | (100, 20)');
});

test('terrain elevation and 3D Bezier arc math return finite well-behaved coords', () => {
  const peak = estimateTerrainElevation(0.38, -0.32, 0.2, 0);
  const basin = estimateTerrainElevation(-0.42, 0.38, 0.2, 0);
  assert.ok(peak > basin);

  const start = sampleArcPoint(0, 0, 0, 1, 0, 1, 0.5, 0);
  const mid = sampleArcPoint(0, 0, 0, 1, 0, 1, 0.5, 0.5);
  const end = sampleArcPoint(0, 0, 0, 1, 0, 1, 0.5, 1);
  assert.equal(start.x, 0);
  assert.equal(end.x, 1);
  assert.ok(mid.y > start.y && mid.y > end.y);
});

test('autoFitWidgetsToViewport prevents edge clipping and left-rail/MFD overlap at 1280x720 and 1440x900', () => {
  const viewports = [
    { w: 1280, h: 720 },
    { w: 1440, h: 900 },
    { w: 1024, h: 640 },
  ];

  for (const vp of viewports) {
    const initial = createDefaultWidgets(1920, 1080);
    const fitted = autoFitWidgetsToViewport(initial, vp.w, vp.h, true);

    for (const w of fitted) {
      assert.ok(w.x >= 0, `${w.id} clipped left at ${vp.w}x${vp.h}: x=${w.x}`);
      assert.ok(w.y >= 0, `${w.id} clipped top at ${vp.w}x${vp.h}: y=${w.y}`);
      assert.ok(
        w.x + w.width <= vp.w,
        `${w.id} clipped right at ${vp.w}x${vp.h}: right=${w.x + w.width} > ${vp.w}`
      );
      assert.ok(
        w.y + w.height <= vp.h,
        `${w.id} clipped bottom at ${vp.w}x${vp.h}: bottom=${w.y + w.height} > ${vp.h}`
      );
    }

    const comms = fitted.find((w) => w.id === 'w-datalink-comms');
    const minimap = fitted.find((w) => w.id === 'w-minimap');
    assert.ok(comms && minimap);
    assert.ok(
      comms.y + comms.height <= minimap.y,
      `ACP drawer overlaps MFD at ${vp.w}x${vp.h}: ${comms.y + comms.height} > ${minimap.y}`
    );
  }
});

test('modular terrain layer presets and scene mode mapping round-trip cleanly', () => {
  const tac = getPresetTerrainLayers('tactical_mesh');
  assert.equal(tac.base, 'tactical');
  assert.equal(tac.contours, true);
  assert.equal(tac.forests, false);
  assert.equal(tac.lidar, false);
  assert.equal(tac.pulse, false);
  assert.equal(countActiveOverlayLayers(tac), 4);
  assert.equal(sceneModeFromBase(tac.base), 'tactical_mesh');

  const nrd = getPresetTerrainLayers('mineral_pops');
  assert.equal(nrd.base, 'nordic');
  assert.equal(nrd.forests, true);
  assert.equal(nrd.contours, false);
  assert.equal(countActiveOverlayLayers(nrd), 4);
  assert.equal(sceneModeFromBase(nrd.base), 'mineral_pops');

  const sar = getPresetTerrainLayers('spatial_cubes');
  assert.equal(sar.base, 'sar');
  assert.equal(sar.contours, true);
  assert.equal(sar.lidar, true);
  assert.equal(sar.pulse, true);
  assert.equal(countActiveOverlayLayers(sar), 6);
  assert.equal(sceneModeFromBase(sar.base), 'spatial_cubes');
});

test('randomizeTerrainLayers rotates away from current base and keeps mixes visually active', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const current = (['tactical', 'nordic', 'sar'] as const)[seed % 3];
    const mixed = randomizeTerrainLayers(seed * 3.7, current);
    assert.notEqual(mixed.base, current, `seed ${seed} failed to change base from ${current}`);
    const hasCoreVisual = mixed.contours || mixed.forests || mixed.lidar || mixed.pulse;
    assert.ok(hasCoreVisual, `seed ${seed} produced empty terrain overlays`);
    assert.ok(countActiveOverlayLayers(mixed) >= 1);
  }
});
