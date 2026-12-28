import * as THREE from 'three';

export interface AircraftHandle {
  group: THREE.Group;
  afterburner?: THREE.Group;
  beacon?: THREE.Mesh;
  canardL?: THREE.Object3D;
  canardR?: THREE.Object3D;
  elevonL?: THREE.Object3D;
  elevonR?: THREE.Object3D;
  rudder?: THREE.Object3D;
  rudderL?: THREE.Object3D;
  rudderR?: THREE.Object3D;
  eoirTurret?: THREE.Object3D;
  dispose: () => void;
}

interface AirframeTextureSet {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

let cachedGripenTex: AirframeTextureSet | null = null;
let cachedStealthTex: AirframeTextureSet | null = null;
let cachedHostileTex: AirframeTextureSet | null = null;
let cachedRoundelTex: THREE.CanvasTexture | null = null;
let cachedTailDecalTex: THREE.CanvasTexture | null = null;

function createAerospaceTextures(opts: {
  baseHex: string;
  altHex: string;
  seamHex: string;
  accentLine: string;
  stealth: boolean;
}): AirframeTextureSet {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = opts.baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = opts.stealth ? '#707070' : '#646464';
  rctx.fillRect(0, 0, size, size);

  // Subtle dual-tone composite / splinter panel variation
  const tile = 64;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const hash = ((x * 13 + y * 29) ^ (x * 3)) % 17;
      if (hash < 5) {
        ctx.fillStyle = opts.altHex;
        ctx.fillRect(x, y, tile, tile);
        rctx.fillStyle = '#868686';
        rctx.fillRect(x, y, tile, tile);
      } else {
        const delta = ((hash - 9) * 0.009);
        ctx.fillStyle = delta > 0 ? `rgba(255,255,255,${delta})` : `rgba(0,0,0,${-delta * 1.4})`;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
      // Subtle airflow weathering streak
      const grad = ctx.createLinearGradient(x, y, x, y + tile);
      grad.addColorStop(0, 'rgba(0,0,0,0.08)');
      grad.addColorStop(0.18, 'rgba(0,0,0,0.0)');
      grad.addColorStop(1, 'rgba(255,255,255,0.025)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, tile, tile);
    }
  }

  // Primary panel seam lines (dark recessed)
  ctx.strokeStyle = opts.seamHex;
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#262626';
  bctx.lineWidth = 2.6;
  rctx.strokeStyle = '#b4b4b4';
  rctx.lineWidth = 2.5;
  for (let i = 0; i <= size; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, size);
    bctx.moveTo(0, i);
    bctx.lineTo(size, i);
    bctx.stroke();

    rctx.beginPath();
    rctx.moveTo(i, 0);
    rctx.lineTo(i, size);
    rctx.moveTo(0, i);
    rctx.lineTo(size, i);
    rctx.stroke();
  }

  // Secondary sub-panel lines
  ctx.strokeStyle = opts.seamHex;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1;
  bctx.strokeStyle = '#4c4c4c';
  bctx.lineWidth = 1.2;
  for (let i = tile / 2; i < size; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, size);
    bctx.moveTo(0, i);
    bctx.lineTo(size, i);
    bctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Stealth carbon-RAM diagonal micro-weave OR Gripen panel weathering & stencils
  if (opts.stealth) {
    ctx.strokeStyle = 'rgba(255,255,255,0.032)';
    ctx.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }
  } else {
    // Low-vis exhaust soot streaking & tactical NO STEP walkway borders
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 200, 140);
    for (let sx = 40; sx < size; sx += 96) {
      const soot = ctx.createLinearGradient(sx, 0, sx, 110);
      soot.addColorStop(0, 'rgba(10,14,20,0.16)');
      soot.addColorStop(1, 'rgba(10,14,20,0)');
      ctx.fillStyle = soot;
      ctx.fillRect(sx - 8, 0, 16, 110);
    }
  }

  // Inspection hatches, stealth sawtooth tape & fastener rows
  ctx.strokeStyle = opts.accentLine;
  ctx.lineWidth = 1.6;
  for (let y = 0; y < size; y += 128) {
    for (let x = 0; x < size; x += 128) {
      if (opts.stealth) {
        // Sawtooth RAM seam tape
        ctx.beginPath();
        ctx.moveTo(x + 12, y + 64);
        ctx.lineTo(x + 28, y + 52);
        ctx.lineTo(x + 44, y + 64);
        ctx.lineTo(x + 60, y + 52);
        ctx.lineTo(x + 76, y + 64);
        ctx.stroke();
        // Micro latch diamond
        ctx.fillStyle = opts.accentLine;
        ctx.fillRect(x + 92, y + 26, 6, 6);
      } else {
        // Service hatch with clipped corner
        ctx.strokeRect(x + 18, y + 18, 28, 20);
        bctx.strokeStyle = '#333333';
        bctx.strokeRect(x + 18, y + 18, 28, 20);
        // Tiny amber/cyan rescue & stencil mark
        ctx.fillStyle = 'rgba(245,158,11,0.52)';
        ctx.fillRect(x + 22, y + 42, 12, 2.8);
        ctx.fillStyle = 'rgba(56,189,248,0.28)';
        ctx.fillRect(x + 56, y + 24, 18, 2.2);
      }
    }
  }

  // Fine fastener/rivet rows along seams
  ctx.fillStyle = 'rgba(10,16,24,0.46)';
  bctx.fillStyle = '#404040';
  for (let i = 0; i < size; i += tile) {
    for (let r = 8; r < size; r += 12) {
      ctx.fillRect(i + 4, r, 1.8, 1.8);
      ctx.fillRect(i - 6, r, 1.8, 1.8);
      bctx.fillRect(i + 4, r, 1.8, 1.8);
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.5, 3.5);
    tex.anisotropy = 4;
    return tex;
  };

  return {
    albedo: configure(albedoCanvas, true),
    bump: configure(bumpCanvas, false),
    roughness: configure(roughCanvas, false),
  };
}

function getGripenTextures(): AirframeTextureSet {
  if (!cachedGripenTex) {
    cachedGripenTex = createAerospaceTextures({
      baseHex: '#637388',
      altHex: '#526174',
      seamHex: 'rgba(12, 19, 30, 0.72)',
      accentLine: 'rgba(226, 232, 240, 0.24)',
      stealth: false,
    });
  }
  return cachedGripenTex;
}

function getStealthTextures(): AirframeTextureSet {
  if (!cachedStealthTex) {
    cachedStealthTex = createAerospaceTextures({
      baseHex: '#2f3c50',
      altHex: '#253042',
      seamHex: 'rgba(7, 12, 20, 0.85)',
      accentLine: 'rgba(34, 211, 238, 0.30)',
      stealth: true,
    });
  }
  return cachedStealthTex;
}

function getHostileTextures(): AirframeTextureSet {
  if (!cachedHostileTex) {
    cachedHostileTex = createAerospaceTextures({
      baseHex: '#43141c',
      altHex: '#2e0d13',
      seamHex: 'rgba(14, 4, 7, 0.88)',
      accentLine: 'rgba(239, 68, 68, 0.42)',
      stealth: true,
    });
  }
  return cachedHostileTex;
}

/** Procedural low-vis Nordic / SAAB Tre Kronor inspired tactical wing marking. */
function getLowVisRoundel(): THREE.CanvasTexture {
  if (cachedRoundelTex) return cachedRoundelTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Outer low-vis ring
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 32, 48, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner stylized 3-crown triad dots/chevrons (subtle Swedish low-vis homage)
  ctx.fillStyle = '#38bdf8';
  const crowns: Array<[number, number]> = [
    [46, 52],
    [82, 52],
    [64, 80],
  ];
  for (const [cx, cy] of crowns) {
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 6);
    ctx.lineTo(cx - 12, cy - 6);
    ctx.lineTo(cx - 4, cy);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx + 12, cy - 6);
    ctx.lineTo(cx + 10, cy + 6);
    ctx.closePath();
    ctx.fill();
  }

  cachedRoundelTex = new THREE.CanvasTexture(c);
  cachedRoundelTex.colorSpace = THREE.SRGBColorSpace;
  return cachedRoundelTex;
}

/** Procedural low-vis Gripen E vertical stabilizer tactical fin flash ("39-E"). */
function getTailFinDecal(): THREE.CanvasTexture {
  if (cachedTailDecalTex) return cachedTailDecalTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Subtle horizontal low-vis Nordic tactical stripe
  ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.fillRect(14, 34, 100, 6);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.fillRect(14, 44, 100, 4);

  // Crisp stenciled callout
  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('39E', 64, 78);

  cachedTailDecalTex = new THREE.CanvasTexture(c);
  cachedTailDecalTex.colorSpace = THREE.SRGBColorSpace;
  return cachedTailDecalTex;
}

function collectAndDispose(group: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => materials.add(m));
      } else {
        materials.add(obj.material);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Volumetric 3-layer jet afterburner plume with Mach-diamond shock rings (+Z forward -> -Z plume).
 */
function createAfterburnerPlume(
  radius: number,
  length: number,
  coreColor: number,
  outerColor: number,
  includeDiamonds = true
): THREE.Group {
  const g = new THREE.Group();

  const outerGeo = new THREE.ConeGeometry(radius, length, 16, 1, true);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -length * 0.5);
  const outerMat = new THREE.MeshBasicMaterial({
    color: outerColor,
    transparent: true,
    opacity: 0.54,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  g.add(new THREE.Mesh(outerGeo, outerMat));

  const innerGeo = new THREE.ConeGeometry(radius * 0.56, length * 0.68, 12);
  innerGeo.rotateX(-Math.PI / 2);
  innerGeo.translate(0, 0, -length * 0.34);
  const innerMat = new THREE.MeshBasicMaterial({
    color: coreColor,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  g.add(new THREE.Mesh(innerGeo, innerMat));

  if (includeDiamonds) {
    const diamondGeo = new THREE.OctahedronGeometry(radius * 0.42, 0);
    const diamondMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 3; i++) {
      const dm = new THREE.Mesh(diamondGeo, diamondMat);
      const t = 0.22 + i * 0.24;
      dm.scale.set(1 - i * 0.2, 1 - i * 0.2, 1.45 - i * 0.15);
      dm.position.z = -length * t;
      g.add(dm);
    }
  }

  return g;
}

/** Sculpted Meteor-style BVRAAM missile for underwing fighter pylons. */
function createMountedMeteor(missileMat: THREE.Material, darkMat: THREE.Material, bandMat: THREE.Material): THREE.Group {
  const m = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0033, 0.0033, 0.058, 10).rotateX(Math.PI / 2), missileMat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0033, 0.012, 10).rotateX(Math.PI / 2), darkMat);
  nose.position.z = 0.035;
  const bandF = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 10).rotateX(Math.PI / 2), bandMat);
  bandF.position.z = 0.020;
  const bandTelemetry = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.0024, 10).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  bandTelemetry.position.z = 0.008;
  // Twin chin ramjet intake pods distinctive to MBDA Meteor
  const ramGeo = new THREE.BoxGeometry(0.0022, 0.0036, 0.024);
  const ramL = new THREE.Mesh(ramGeo, darkMat);
  ramL.position.set(-0.0025, -0.0022, -0.006);
  const ramR = new THREE.Mesh(ramGeo, darkMat);
  ramR.position.set(0.0025, -0.0022, -0.006);
  // Cruciform tail fins
  const finGeo = new THREE.BoxGeometry(0.012, 0.001, 0.008);
  const finH = new THREE.Mesh(finGeo, darkMat);
  finH.position.z = -0.024;
  const finV = new THREE.Mesh(finGeo, darkMat);
  finV.rotation.z = Math.PI / 2;
  finV.position.z = -0.024;
  m.add(body, nose, bandF, bandTelemetry, ramL, ramR, finH, finV);
  return m;
}

/**
 * Showcase procedural SAAB Gripen E (JAS 39E) multirole fighter (+Z forward, Y up).
 * Includes PBR panel/bump/roughness maps, gold-ITO clearcoat canopy over HUD & ejection seat,
 * Skyward-G IRST nose ball, animated canards/elevons/rudder, 4x Meteor + 2x IRIS-T + drop tanks,
 * twin diverterless intakes, 12-petal F414G nozzle, Mach-diamond afterburner, Tre Kronor roundels.
 */
export function createGripenEModel(): AircraftHandle {
  const group = new THREE.Group();
  group.name = 'SAAB_Gripen_E';

  const { albedo, bump, roughness } = getGripenTextures();
  const roundelTex = getLowVisRoundel();

  const airframeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    bumpMap: bump,
    bumpScale: 0.0032,
    roughnessMap: roughness,
    roughness: 0.72,
    metalness: 0.52,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a2433,
    roughness: 0.48,
    metalness: 0.68,
  });
  const radomeMat = new THREE.MeshStandardMaterial({
    color: 0x2a3444,
    roughness: 0.62,
    metalness: 0.16,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162b38,
    roughness: 0.05,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.76,
    emissive: 0x6b4f1d, // Authentic gold-ITO radar-absorbing canopy tint hint
    emissiveIntensity: 0.28,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0x222832,
    roughness: 0.22,
    metalness: 0.94,
  });
  const turbineGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.85,
  });
  const missileMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    roughness: 0.32,
    metalness: 0.28,
  });
  const bandAmberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const roundelMat = new THREE.MeshBasicMaterial({
    map: roundelTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const cyanLightMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const amberLightMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // 1. Multi-Station Lofted Fuselage (subtle area-rule shaping)
  const profile = [
    new THREE.Vector2(0.002, -0.108),
    new THREE.Vector2(0.016, -0.102),
    new THREE.Vector2(0.022, -0.072),
    new THREE.Vector2(0.0245, -0.032),
    new THREE.Vector2(0.027, 0.008),
    new THREE.Vector2(0.026, 0.048),
    new THREE.Vector2(0.0205, 0.090),
    new THREE.Vector2(0.0115, 0.128),
    new THREE.Vector2(0.001, 0.160),
  ];
  const fuselageGeo = new THREE.LatheGeometry(profile, 22);
  fuselageGeo.rotateX(Math.PI / 2);
  fuselageGeo.scale(1.06, 0.65, 1.0);
  const fuselage = new THREE.Mesh(fuselageGeo, airframeMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // ES-05 Raven Radome with subtle metallic lightning diverter strips
  const noseGeo = new THREE.ConeGeometry(0.0148, 0.052, 18);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.scale(1.06, 0.66, 1.0);
  const nose = new THREE.Mesh(noseGeo, radomeMat);
  nose.position.set(0, 0, 0.135);
  group.add(nose);

  const diverterGeo = new THREE.BoxGeometry(0.0008, 0.0008, 0.036);
  for (const ang of [0.35, -0.35, Math.PI * 0.5, -Math.PI * 0.5]) {
    const d = new THREE.Mesh(diverterGeo, nozzleMat);
    d.position.set(Math.sin(ang) * 0.009, Math.cos(ang) * 0.006, 0.132);
    d.rotation.x = Math.cos(ang) * 0.14;
    d.rotation.y = -Math.sin(ang) * 0.14;
    group.add(d);
  }

  // Pitot boom + twin AOA nose probes
  const pitot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0011, 0.0021, 0.032, 8).rotateX(Math.PI / 2),
    nozzleMat
  );
  pitot.position.set(0, 0, 0.172);
  group.add(pitot);

  // 2. Sculpted Dorsal Spine, Cooling Scoops & SATCOM/GPS Blade Antennas
  const spineGeo = new THREE.CylinderGeometry(0.0095, 0.014, 0.125, 10);
  spineGeo.rotateX(Math.PI / 2);
  spineGeo.scale(0.88, 0.72, 1.0);
  const spine = new THREE.Mesh(spineGeo, airframeMat);
  spine.position.set(0, 0.014, -0.026);
  group.add(spine);

  const antGeo = new THREE.BoxGeometry(0.0018, 0.009, 0.012);
  const ant1 = new THREE.Mesh(antGeo, trimDarkMat);
  ant1.position.set(0, 0.022, -0.012);
  ant1.rotation.x = -0.3;
  const ant2 = new THREE.Mesh(antGeo, trimDarkMat);
  ant2.scale.set(1, 0.75, 0.8);
  ant2.position.set(0, 0.019, 0.006);
  group.add(ant1, ant2);

  // Dorsal spine cooling louver grilles & starboard refueling probe housing
  for (let i = 0; i < 3; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.0015, 0.004), trimDarkMat);
    louver.position.set(0, 0.0205, -0.028 - i * 0.009);
    group.add(louver);
  }
  const refuelProbe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0022, 0.0028, 0.032, 8).rotateX(Math.PI / 2),
    trimDarkMat
  );
  refuelProbe.position.set(0.0185, 0.0095, 0.068);
  const refuelTip = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), nozzleMat);
  refuelTip.position.set(0.0185, 0.0095, 0.084);
  group.add(refuelProbe, refuelTip);

  // 3. Detailed Cockpit Tub, HUD Combiner, Ejection Seat, Pilot Helmet & Gold-ITO Canopy
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.010, 0.048), trimDarkMat);
  tub.position.set(0, 0.010, 0.050);
  group.add(tub);

  const seatHead = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.010, 0.006), trimDarkMat);
  seatHead.position.set(0, 0.017, 0.036);
  const pullRing = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.002, 0.002), bandAmberMat);
  pullRing.position.set(0, 0.022, 0.036);
  group.add(seatHead, pullRing);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.0064, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.35 })
  );
  helmet.position.set(0, 0.017, 0.048);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.0052, 8, 6, 0, Math.PI, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x09131e, roughness: 0.08, metalness: 0.9 })
  );
  visor.position.set(0, 0.0172, 0.0505);
  group.add(helmet, visor);

  // Glowing holographic HUD combiner pane & twin cockpit MFD displays
  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.011, 0.009),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.56, side: THREE.DoubleSide })
  );
  hudGlass.position.set(0, 0.018, 0.068);
  hudGlass.rotation.x = -0.58;
  const mfdGeo = new THREE.PlaneGeometry(0.006, 0.0045);
  const mfdMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
  const mfdL = new THREE.Mesh(mfdGeo, mfdMat);
  mfdL.position.set(-0.004, 0.0135, 0.062);
  mfdL.rotation.x = -0.45;
  const mfdR = new THREE.Mesh(mfdGeo, mfdMat);
  mfdR.position.set(0.004, 0.0135, 0.062);
  mfdR.rotation.x = -0.45;
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.006, 0.010), new THREE.MeshStandardMaterial({ color: 0x273545, roughness: 0.8 }));
  shoulders.position.set(0, 0.011, 0.047);
  group.add(hudGlass, mfdL, mfdR, shoulders);

  // Skyward-G IRST sensor ball ahead of canopy
  const irstBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0044, 0.006, 10), trimDarkMat);
  irstBase.position.set(0.005, 0.014, 0.095);
  const irstBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.0036, 10, 8),
    new THREE.MeshPhysicalMaterial({ color: 0x0b2e3d, roughness: 0.05, metalness: 0.6, clearcoat: 1 })
  );
  irstBall.position.set(0.005, 0.0175, 0.095);
  group.add(irstBase, irstBall);

  // Teardrop canopy & dual metal bow frames
  const canopyGeo = new THREE.SphereGeometry(0.0148, 20, 14);
  canopyGeo.scale(0.92, 0.82, 2.65);
  const canopy = new THREE.Mesh(canopyGeo, canopyGlassMat);
  canopy.position.set(0, 0.0142, 0.052);
  canopy.renderOrder = 2;
  group.add(canopy);

  const bowGeo = new THREE.TorusGeometry(0.0132, 0.0014, 8, 18, Math.PI);
  const bowFront = new THREE.Mesh(bowGeo, trimDarkMat);
  bowFront.position.set(0, 0.012, 0.066);
  const bowRear = new THREE.Mesh(bowGeo, trimDarkMat);
  bowRear.scale.set(0.94, 0.92, 1);
  bowRear.position.set(0, 0.0125, 0.032);
  group.add(bowFront, bowRear);

  // 4. Sculpted Beveled Side Air Intakes, Splitter Plates & Ventral Strakes
  const intakeCross = new THREE.Shape();
  intakeCross.moveTo(-0.009, -0.0075);
  intakeCross.lineTo(0.0055, -0.0075);
  intakeCross.lineTo(0.010, -0.001);
  intakeCross.lineTo(0.007, 0.0085);
  intakeCross.lineTo(-0.009, 0.0085);
  intakeCross.closePath();
  const intakeGeo = new THREE.ExtrudeGeometry(intakeCross, {
    depth: 0.090,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0014,
    bevelSegments: 2,
  });
  intakeGeo.translate(0, 0, -0.045);

  const inletMat = new THREE.MeshBasicMaterial({ color: 0x04070d });
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeGeo, airframeMat);
    intake.scale.x = side;
    intake.position.set(side * 0.0255, -0.001, 0.005);
    intake.castShadow = true;
    intake.receiveShadow = true;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.0125, 0.0125, 0.004), inletMat);
    lip.position.set(side * 0.0265, -0.0005, 0.052);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0024, 0.024), trimDarkMat);
    cowl.position.set(side * 0.025, 0.0092, 0.044);
    cowl.rotation.z = side * -0.18;
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.019, 0.030), trimDarkMat);
    splitter.position.set(side * 0.0195, -0.0005, 0.049);
    // Subtle intake formation slime light
    const formStrip = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.0022, 0.022), cyanLightMat);
    formStrip.position.set(side * 0.0365, 0.001, 0.020);
    // Ventral fuselage strake
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.011, 0.044), trimDarkMat);
    strake.position.set(side * 0.018, -0.014, -0.068);
    strake.rotation.z = side * 0.35;
    group.add(intake, lip, cowl, splitter, formStrip, strake);
  }

  // 5. Beveled Swept Delta Main Wings + Animated Elevons + Low-Vis Roundels
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.016, 0.028);
  wingShape.lineTo(0.132, -0.064);
  wingShape.lineTo(0.132, -0.080);
  wingShape.lineTo(0.016, -0.084);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.0040,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0018,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  const wingR = new THREE.Mesh(wingGeo, airframeMat);
  wingR.position.set(0, 0.001, 0);
  wingR.castShadow = true;
  wingR.receiveShadow = true;
  const wingL = new THREE.Mesh(wingGeo, airframeMat);
  wingL.scale.x = -1;
  wingL.position.set(0, 0.001, 0);
  wingL.castShadow = true;
  wingL.receiveShadow = true;
  group.add(wingL, wingR);

  // Wing Tre Kronor low-vis roundel decals (top surfaces)
  const decalGeo = new THREE.PlaneGeometry(0.024, 0.024).rotateX(-Math.PI / 2);
  const decR = new THREE.Mesh(decalGeo, roundelMat);
  decR.position.set(0.072, 0.0032, -0.056);
  const decL = new THREE.Mesh(decalGeo, roundelMat);
  decL.position.set(-0.072, 0.0032, -0.056);
  group.add(decL, decR);

  // Animated split trailing-edge elevon flaps
  const elevonGeo = new THREE.BoxGeometry(0.088, 0.0028, 0.014);
  const elevonL = new THREE.Group();
  elevonL.position.set(-0.068, -0.001, -0.082);
  const elMeshL = new THREE.Mesh(elevonGeo, trimDarkMat);
  elMeshL.position.z = -0.006;
  elevonL.add(elMeshL);

  const elevonR = new THREE.Group();
  elevonR.position.set(0.068, -0.001, -0.082);
  const elMeshR = new THREE.Mesh(elevonGeo, trimDarkMat);
  elMeshR.position.z = -0.006;
  elevonR.add(elMeshR);
  group.add(elevonL, elevonR);

  // 6. Active Close-Coupled Forward Canards (animated pitch pivots)
  const canardShape = new THREE.Shape();
  canardShape.moveTo(0.0, 0.014);
  canardShape.lineTo(0.044, -0.018);
  canardShape.lineTo(0.044, -0.028);
  canardShape.lineTo(0.0, -0.010);
  canardShape.closePath();

  const canardGeo = new THREE.ExtrudeGeometry(canardShape, {
    depth: 0.0028,
    bevelEnabled: true,
    bevelThickness: 0.0011,
    bevelSize: 0.0012,
    bevelSegments: 2,
  });
  canardGeo.rotateX(Math.PI / 2);

  const canardR = new THREE.Group();
  canardR.position.set(0.016, 0.004, 0.058);
  canardR.rotation.z = 0.06;
  canardR.add(new THREE.Mesh(canardGeo, airframeMat));

  const canardL = new THREE.Group();
  canardL.position.set(-0.016, 0.004, 0.058);
  canardL.rotation.z = -0.06;
  const cMeshL = new THREE.Mesh(canardGeo, airframeMat);
  cMeshL.scale.x = -1;
  canardL.add(cMeshL);
  group.add(canardL, canardR);

  // 7. Full Gripen E Combat Loadout: 4x Meteor, 2x IRIS-T wingtip, 2x Drop Tanks
  const pylonGeo = new THREE.BoxGeometry(0.0032, 0.011, 0.036);
  const tankGeo = new THREE.CylinderGeometry(0.0068, 0.0068, 0.068, 12).rotateX(Math.PI / 2);
  const tankCapGeo = new THREE.ConeGeometry(0.0068, 0.018, 12).rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    // Outer Meteor pylon
    const pOuter = new THREE.Mesh(pylonGeo, trimDarkMat);
    pOuter.position.set(side * 0.094, -0.006, -0.056);
    const mOuter = createMountedMeteor(missileMat, trimDarkMat, bandAmberMat);
    mOuter.position.set(side * 0.094, -0.013, -0.052);
    mOuter.scale.setScalar(0.86);

    // Mid-wing Meteor pylon
    const pMid = new THREE.Mesh(pylonGeo, trimDarkMat);
    pMid.position.set(side * 0.064, -0.006, -0.046);
    const mMid = createMountedMeteor(missileMat, trimDarkMat, bandAmberMat);
    mMid.position.set(side * 0.064, -0.014, -0.040);

    // Inner pylon + aerodynamic drop tank
    const pInner = new THREE.Mesh(pylonGeo, trimDarkMat);
    pInner.position.set(side * 0.037, -0.008, -0.036);
    const tank = new THREE.Group();
    tank.position.set(side * 0.037, -0.017, -0.032);
    const tBody = new THREE.Mesh(tankGeo, airframeMat);
    const tNose = new THREE.Mesh(tankCapGeo, airframeMat);
    tNose.position.z = 0.043;
    const tTail = new THREE.Mesh(tankCapGeo, trimDarkMat);
    tTail.rotation.x = Math.PI;
    tTail.position.z = -0.043;
    const tBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0070, 0.0070, 0.004, 12).rotateX(Math.PI / 2), bandAmberMat);
    tBand.position.z = 0.016;
    const tFinH = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.0012, 0.012), trimDarkMat);
    tFinH.position.z = -0.032;
    const tFinV = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.014, 0.012), trimDarkMat);
    tFinV.position.z = -0.032;
    tank.add(tBody, tNose, tTail, tBand, tFinH, tFinV);

    // Ventral BOL chaff/flare dispenser pod & wingtip static discharge wick
    const bolPod = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0042, 0.022), trimDarkMat);
    bolPod.position.set(side * 0.016, -0.012, -0.094);
    const staticWick = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0006, 0.014, 4).rotateX(Math.PI / 2), nozzleMat);
    staticWick.position.set(side * 0.132, 0.001, -0.094);
    group.add(bolPod, staticWick);

    // Sleek wingtip launch rail + detailed IRIS-T missile + red/cyan nav lights
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0034, 0.048), trimDarkMat);
    rail.position.set(side * 0.133, 0.001, -0.070);
    const irisT = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.050, 8).rotateX(Math.PI / 2), missileMat);
    irisT.position.set(side * 0.1375, 0.001, -0.068);
    const irisTip = new THREE.Mesh(new THREE.ConeGeometry(0.0025, 0.007, 8).rotateX(Math.PI / 2), trimDarkMat);
    irisTip.position.set(side * 0.1375, 0.001, -0.040);
    const irisFinH = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0009, 0.007), trimDarkMat);
    irisFinH.position.set(side * 0.1375, 0.001, -0.090);
    const irisFinV = new THREE.Mesh(new THREE.BoxGeometry(0.0009, 0.009, 0.007), trimDarkMat);
    irisFinV.position.set(side * 0.1375, 0.001, -0.090);
    const navLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.0036, 8, 8),
      side < 0 ? redLightMat : cyanLightMat
    );
    navLight.position.set(side * 0.134, 0.0038, -0.052);

    group.add(pOuter, mOuter, pMid, mMid, pInner, tank, rail, irisT, irisTip, irisFinH, irisFinV, navLight);
  }

  // 8. Vertical Stabilizer with Animated Rudder, EW Pod, Low-Vis Fin Marking & Strobe
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0.010);
  tailShape.lineTo(-0.044, 0.068);
  tailShape.lineTo(-0.068, 0.068);
  tailShape.lineTo(-0.076, 0.008);
  tailShape.closePath();

  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.0040,
    bevelEnabled: true,
    bevelThickness: 0.0013,
    bevelSize: 0.0013,
    bevelSegments: 2,
  });
  tailGeo.rotateY(-Math.PI / 2);
  tailGeo.translate(0.002, 0, 0);
  const tail = new THREE.Mesh(tailGeo, airframeMat);
  tail.castShadow = true;
  group.add(tail);

  // Dorsal spine-to-tail fillet fairing
  const filletShape = new THREE.Shape();
  filletShape.moveTo(0.022, 0.011);
  filletShape.lineTo(-0.002, 0.026);
  filletShape.lineTo(-0.012, 0.010);
  filletShape.closePath();
  const filletGeo = new THREE.ExtrudeGeometry(filletShape, {
    depth: 0.0046,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0008,
    bevelSegments: 1,
  });
  filletGeo.rotateY(-Math.PI / 2);
  filletGeo.translate(0.0023, 0, 0);
  group.add(new THREE.Mesh(filletGeo, airframeMat));

  // Swept trapezoidal rudder matching tail trailing edge
  const rudderShape = new THREE.Shape();
  rudderShape.moveTo(0, 0.024);
  rudderShape.lineTo(-0.014, 0.024);
  rudderShape.lineTo(-0.020, -0.026);
  rudderShape.lineTo(-0.004, -0.026);
  rudderShape.closePath();
  const rudderGeo = new THREE.ExtrudeGeometry(rudderShape, {
    depth: 0.0028,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0006,
    bevelSegments: 1,
  });
  rudderGeo.rotateY(-Math.PI / 2);
  rudderGeo.translate(0.0014, 0, 0);

  const rudder = new THREE.Group();
  rudder.position.set(0, 0.036, -0.068);
  rudder.add(new THREE.Mesh(rudderGeo, trimDarkMat));
  group.add(rudder);

  // Arexis EW Tail Cap Pod
  const ewPod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0046, 0.0048, 0.046, 10).rotateX(Math.PI / 2),
    trimDarkMat
  );
  ewPod.position.set(0, 0.069, -0.058);
  const ewNose = new THREE.Mesh(new THREE.ConeGeometry(0.0046, 0.012, 10).rotateX(Math.PI / 2), radomeMat);
  ewNose.position.set(0, 0.069, -0.030);
  group.add(ewPod, ewNose);

  // Low-vis "39E" vertical stabilizer markings on both sides
  const finDecalMat = new THREE.MeshBasicMaterial({
    map: getTailFinDecal(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const finDecalGeo = new THREE.PlaneGeometry(0.032, 0.032);
  const finDecL = new THREE.Mesh(finDecalGeo, finDecalMat);
  finDecL.rotation.y = -Math.PI / 2;
  finDecL.position.set(-0.0038, 0.042, -0.048);
  const finDecR = new THREE.Mesh(finDecalGeo, finDecalMat);
  finDecR.rotation.y = Math.PI / 2;
  finDecR.position.set(0.0038, 0.042, -0.048);
  // Tailhook arrestor bumper fairing beneath exhaust
  const tailhook = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.0045, 0.034), trimDarkMat);
  tailhook.position.set(0, -0.014, -0.098);
  tailhook.rotation.x = 0.14;
  group.add(finDecL, finDecR, tailhook);

  // Blinking dorsal anti-collision strobe beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), amberLightMat);
  beacon.position.set(0, 0.075, -0.062);
  group.add(beacon);

  // 9. 12-Petal Variable F414G Nozzle, Inner Turbine Glow & Mach-Diamond Afterburner
  const nozzleGroup = new THREE.Group();
  nozzleGroup.position.set(0, 0, -0.106);
  const nozzleCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0115, 0.0158, 0.026, 16).rotateX(Math.PI / 2),
    nozzleMat
  );
  nozzleGroup.add(nozzleCore);

  const petalGeo = new THREE.BoxGeometry(0.0036, 0.0018, 0.016);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, nozzleMat);
    petal.position.set(Math.cos(a) * 0.0128, Math.sin(a) * 0.0128, -0.007);
    petal.rotation.z = a + Math.PI / 2;
    nozzleGroup.add(petal);
  }
  const burnRing = new THREE.Mesh(
    new THREE.RingGeometry(0.005, 0.0102, 16),
    turbineGlowMat
  );
  burnRing.rotation.y = Math.PI;
  burnRing.position.z = -0.0135;
  nozzleGroup.add(burnRing);
  group.add(nozzleGroup);

  const afterburner = createAfterburnerPlume(0.0122, 0.105, 0xe0f2fe, 0x22d3ee, true);
  afterburner.position.set(0, 0, -0.118);
  group.add(afterburner);

  group.scale.setScalar(1.16);

  return {
    group,
    afterburner,
    beacon,
    canardL,
    canardR,
    elevonL,
    elevonR,
    rudder,
    dispose: () => collectAndDispose(group),
  };
}

/**
 * Showcase procedural SAAB ACP Loyal Wingman uncrewed stealth combat aircraft (+Z forward).
 * Beveled cranked-kite diamond hull with PBR stealth panels & sawtooth tape, dorsal S-duct intake,
 * twin canted V-tails with rudders, articulated sapphire EO/IR belly turret, wingtip EW pods,
 * sawtooth exhaust shroud, glowing cyan slime strips, and blinking strobe.
 */
export function createAcpWingmanModel(): AircraftHandle {
  const group = new THREE.Group();
  group.name = 'SAAB_ACP_Wingman';

  const { albedo, bump, roughness } = getStealthTextures();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    bumpMap: bump,
    bumpScale: 0.0028,
    roughnessMap: roughness,
    roughness: 0.68,
    metalness: 0.64,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x131c29,
    roughness: 0.48,
    metalness: 0.78,
  });
  const sensorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x052e2b,
    roughness: 0.06,
    metalness: 0.45,
    clearcoat: 1.0,
    emissive: 0x10b981,
    emissiveIntensity: 0.42,
  });
  const glowCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.1,
    roughness: 0.2,
    metalness: 0.3,
  });
  const amberLightMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const cyanLightMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // 1. Sculpted Cranked-Kite Faceted Stealth Hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 0.088);
  hullShape.lineTo(0.026, 0.036);
  hullShape.lineTo(0.082, -0.024);
  hullShape.lineTo(0.056, -0.044);
  hullShape.lineTo(0.024, -0.034);
  hullShape.lineTo(0, -0.052);
  hullShape.lineTo(-0.024, -0.034);
  hullShape.lineTo(-0.056, -0.044);
  hullShape.lineTo(-0.082, -0.024);
  hullShape.lineTo(-0.026, 0.036);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.0062,
    bevelEnabled: true,
    bevelThickness: 0.0034,
    bevelSize: 0.0046,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.0031, 0);
  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Subtle recessed underside weapon bay seam doors
  const bayOutline = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0014, 0.046), darkMat);
  bayOutline.position.set(0, -0.0082, -0.002);
  group.add(bayOutline);

  // 2. Dorsal Blended Spine + Beveled Chevron S-Duct Hood + Conformal MADL/SATCOM Arrays
  const spineGeo = new THREE.CylinderGeometry(0.0085, 0.014, 0.082, 10);
  spineGeo.rotateX(Math.PI / 2);
  spineGeo.scale(1.25, 0.68, 1.0);
  const spine = new THREE.Mesh(spineGeo, bodyMat);
  spine.position.set(0, 0.012, 0.012);
  group.add(spine);

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.013, 0);
  hoodShape.lineTo(0.013, 0);
  hoodShape.lineTo(0.008, 0.008);
  hoodShape.lineTo(-0.008, 0.008);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0008,
    bevelSegments: 1,
  });
  const intakeHood = new THREE.Mesh(hoodGeo, darkMat);
  intakeHood.position.set(0, 0.009, 0.038);
  const intakeBaffle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0048, 0.004), new THREE.MeshBasicMaterial({ color: 0x04070c }));
  intakeBaffle.position.set(0, 0.0125, 0.056);
  const splitterRib = new THREE.Mesh(new THREE.BoxGeometry(0.0014, 0.0052, 0.008), bodyMat);
  splitterRib.position.set(0, 0.0125, 0.054);
  const satcomDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.0068, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    darkMat
  );
  satcomDome.scale.set(1.0, 0.52, 1.55);
  satcomDome.position.set(0, 0.016, -0.016);
  const madlL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0018, 0.018), glowCyanMat);
  madlL.position.set(-0.013, 0.010, -0.010);
  const madlR = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0018, 0.018), glowCyanMat);
  madlR.position.set(0.013, 0.010, -0.010);
  // Starboard chin laser designator optical window
  const laserWin = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0022, 0.009), sensorGlassMat);
  laserWin.position.set(0.014, -0.003, 0.044);
  // Micro ventral stability strakes
  const vStrakeL = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.008, 0.026), darkMat);
  vStrakeL.position.set(-0.019, -0.009, -0.026);
  const vStrakeR = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.008, 0.026), darkMat);
  vStrakeR.position.set(0.019, -0.009, -0.026);
  group.add(intakeHood, intakeBaffle, splitterRib, satcomDome, madlL, madlR, laserWin, vStrakeL, vStrakeR);

  // 3. Articulated Belly EO/IR Targeting Turret (sapphire optical dome)
  const eoirTurret = new THREE.Group();
  eoirTurret.position.set(0, -0.008, 0.032);
  const turretHousing = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 12, 10), darkMat);
  const lensDome = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 10, 8), sensorGlassMat);
  lensDome.position.set(0, -0.001, 0.0042);
  eoirTurret.add(turretHousing, lensDome);
  group.add(eoirTurret);

  // 4. Swept Canted Twin V-Tail Stabilizers with Rudder Tips
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-0.028, 0.035);
  finShape.lineTo(-0.044, 0.035);
  finShape.lineTo(-0.036, 0);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.0026,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 1,
  });
  finGeo.rotateY(-Math.PI / 2);

  let rudderL: THREE.Object3D | undefined;
  let rudderR: THREE.Object3D | undefined;
  for (const side of [-1, 1]) {
    const finGroup = new THREE.Group();
    finGroup.position.set(side * 0.020, 0.007, -0.016);
    finGroup.rotation.z = -side * 0.58;
    const fin = new THREE.Mesh(finGeo, bodyMat);
    finGroup.add(fin);

    // Animated V-tail ruddervator control flap
    const rvPivot = new THREE.Group();
    rvPivot.position.set(0, 0.018, -0.036);
    const rvBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0020, 0.026, 0.010), darkMat);
    rvBlade.position.z = -0.004;
    rvPivot.add(rvBlade);
    finGroup.add(rvPivot);
    if (side < 0) rudderL = rvPivot;
    else rudderR = rvPivot;
    group.add(finGroup);

    // Wingtip miniature Arexis EW jammer pod + static wick + nav light
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.028, 8).rotateX(Math.PI / 2), darkMat);
    pod.position.set(side * 0.082, 0.002, -0.026);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0006, 0.012, 4).rotateX(Math.PI / 2), darkMat);
    wick.position.set(side * 0.082, 0.002, -0.044);
    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.0030, 8, 8),
      side < 0 ? redLightMat : cyanLightMat
    );
    tipLight.position.set(side * 0.083, 0.004, -0.014);
    // Illuminated cyan leading-edge formation slime strips
    const slime = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0018, 0.028), glowCyanMat);
    slime.position.set(side * 0.044, 0.009, 0.006);
    slime.rotation.y = side * -0.78;
    group.add(pod, wick, tipLight, slime);
  }

  // 5. Dorsal Cyan Datalink Spine & Blinking Anti-Collision Strobe
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.0032, 0.042), glowCyanMat);
  strip.position.set(0, 0.0185, 0.016);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 8, 8), amberLightMat);
  beacon.position.set(0, 0.021, -0.016);
  group.add(strip, beacon);

  // 6. Beveled Stealth Trapezoidal Exhaust Shroud + Glowing Slot + Mach-Diamond Plume
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.015, -0.0035);
  shroudShape.lineTo(0.015, -0.0035);
  shroudShape.lineTo(0.010, 0.0052);
  shroudShape.lineTo(-0.010, 0.0052);
  shroudShape.closePath();
  const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.001,
    bevelSegments: 1,
  });
  const shroud = new THREE.Mesh(shroudGeo, darkMat);
  shroud.position.set(0, 0.001, -0.056);
  group.add(shroud);

  const slotGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.017, 0.0048),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  slotGlow.rotation.y = Math.PI;
  slotGlow.position.set(0, 0.0015, -0.0575);
  group.add(slotGlow);

  const afterburner = createAfterburnerPlume(0.0084, 0.058, 0xe0f2fe, 0x22d3ee, true);
  afterburner.position.set(0, 0.0015, -0.058);
  group.add(afterburner);

  group.scale.setScalar(1.06);

  return {
    group,
    afterburner,
    beacon,
    rudderL,
    rudderR,
    eoirTurret,
    dispose: () => collectAndDispose(group),
  };
}

/**
 * Detailed Guided BVR Interceptor Missile (Meteor-class friendly Fox-3).
 */
export function createBvrMissileModel(): AircraftHandle {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.28,
    metalness: 0.34,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const radomeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const bandMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0046, 0.060, 10).rotateX(Math.PI / 2), bodyMat);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0044, 0.017, 10).rotateX(Math.PI / 2), radomeMat);
  nose.position.z = 0.038;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0047, 0.0047, 0.004, 10).rotateX(Math.PI / 2), bandMat);
  band.position.z = 0.022;

  const ramGeo = new THREE.BoxGeometry(0.003, 0.0048, 0.028);
  const ramL = new THREE.Mesh(ramGeo, darkMat);
  ramL.position.set(-0.0032, -0.0028, -0.006);
  const ramR = new THREE.Mesh(ramGeo, darkMat);
  ramR.position.set(0.0032, -0.0028, -0.006);

  const finGeo = new THREE.BoxGeometry(0.020, 0.0016, 0.012);
  const fh = new THREE.Mesh(finGeo, darkMat);
  fh.position.z = -0.022;
  const fv = new THREE.Mesh(finGeo, darkMat);
  fv.rotation.z = Math.PI / 2;
  fv.position.z = -0.022;
  group.add(body, nose, band, ramL, ramR, fh, fv);

  const afterburner = createAfterburnerPlume(0.0046, 0.044, 0xffffff, 0xf59e0b, false);
  afterburner.position.z = -0.031;
  group.add(afterburner);

  return { group, afterburner, dispose: () => collectAndDispose(group) };
}

/**
 * Hostile inbound threat model (crimson cruise missile or faceted stealth enemy UAV).
 */
export function createThreatModel(kind: 'missile' | 'hostile_drone'): AircraftHandle {
  const group = new THREE.Group();
  const { albedo, bump, roughness } = getHostileTextures();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedo,
    bumpMap: bump,
    bumpScale: 0.0026,
    roughnessMap: roughness,
    roughness: 0.54,
    metalness: 0.65,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.48,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a090c,
    roughness: 0.44,
    metalness: 0.78,
  });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  if (kind === 'missile') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0082, 0.086, 12).rotateX(Math.PI / 2), hullMat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0082, 0.032, 12).rotateX(Math.PI / 2), tipMat);
    nose.position.z = 0.058;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 12).rotateX(Math.PI / 2), darkMat);
    collar.position.z = 0.032;

    // Swept folding delta cruise wings + ventral turbine scoop intake
    const cwShape = new THREE.Shape();
    cwShape.moveTo(0.005, 0.006);
    cwShape.lineTo(0.036, -0.018);
    cwShape.lineTo(0.036, -0.026);
    cwShape.lineTo(0.005, -0.012);
    cwShape.closePath();
    const cwGeo = new THREE.ExtrudeGeometry(cwShape, { depth: 0.0022, bevelEnabled: false });
    cwGeo.rotateX(Math.PI / 2);
    const cwR = new THREE.Mesh(cwGeo, darkMat);
    const cwL = new THREE.Mesh(cwGeo, darkMat);
    cwL.scale.x = -1;
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.022), darkMat);
    scoop.position.set(0, -0.009, -0.014);

    const finGeo = new THREE.BoxGeometry(0.036, 0.0026, 0.018);
    const finH = new THREE.Mesh(finGeo, hullMat);
    finH.position.z = -0.028;
    const finV = new THREE.Mesh(finGeo, hullMat);
    finV.rotation.z = Math.PI / 2;
    finV.position.z = -0.028;
    group.add(shaft, nose, collar, cwL, cwR, scoop, finH, finV);

    const afterburner = createAfterburnerPlume(0.0078, 0.062, 0xfff7ed, 0xf97316, true);
    afterburner.position.z = -0.044;
    group.add(afterburner);

    return { group, afterburner, dispose: () => collectAndDispose(group) };
  }

  // Hostile stealth chevron UAV with faceted dorsal hump, twin intakes & sensor slit
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.058);
  shape.lineTo(0.064, -0.026);
  shape.lineTo(0.042, -0.034);
  shape.lineTo(0.018, -0.014);
  shape.lineTo(0, -0.036);
  shape.lineTo(-0.018, -0.014);
  shape.lineTo(-0.042, -0.034);
  shape.lineTo(-0.064, -0.026);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0075,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0024,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.0038, 0);
  group.add(new THREE.Mesh(geo, hullMat));

  const hump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.012, 0.052, 8).rotateX(Math.PI / 2).scale(1.15, 0.58, 1),
    darkMat
  );
  hump.position.set(0, 0.009, 0.004);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0042, 0.008), tipMat);
  eye.position.set(0, 0.008, 0.030);
  const bellyPod = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 8, 6), tipMat);
  bellyPod.position.set(0, -0.006, 0.018);
  group.add(hump, eye, bellyPod);

  // Twin canted stealth tail fins & wingtip EW stubs
  const hFinGeo = new THREE.BoxGeometry(0.0020, 0.022, 0.018);
  for (const side of [-1, 1]) {
    const hFin = new THREE.Mesh(hFinGeo, darkMat);
    hFin.position.set(side * 0.018, 0.011, -0.018);
    hFin.rotation.z = -side * 0.56;
    const hStub = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.016, 6).rotateX(Math.PI / 2), darkMat);
    hStub.position.set(side * 0.063, 0.001, -0.024);
    const hTip = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 6, 6), tipMat);
    hTip.position.set(side * 0.064, 0.003, -0.016);
    group.add(hFin, hStub, hTip);
  }

  const afterburner = createAfterburnerPlume(0.007, 0.044, 0xffedd5, 0xef4444, true);
  afterburner.position.set(0, 0, -0.034);
  group.add(afterburner);

  return { group, afterburner, dispose: () => collectAndDispose(group) };
}
