/**
 * Pure deterministic terrain elevation estimator matching the GPU GLSL shader
 * macro-wave ridges so 3D Spatial Tags & Ground Markers sit accurately on the slab.
 */
export const TERRAIN_SLAB_SIZE = 1.8; // X/Z span: [-0.9, 0.9]

function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Smooth 3D value noise [-1..1] approximating low-frequency terrain ridges. */
function valueNoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return (nxy0 + (nxy1 - nxy0) * uz) * 2 - 1;
}

/**
 * Shared macro elevation function used by both terrain shader aesthetics
 * and CPU Spatial Pin / Arrow Guide anchoring.
 */
export function estimateTerrainElevation(
  x: number,
  z: number,
  amplitude: number,
  time: number
): number {
  const slowT = time * 0.14;
  // Strong deterministic ridge shaping centered around a sculptural peak + flanking basins
  const radial = Math.hypot(x, z);
  const ridgeA = Math.sin(x * 3.1 + slowT * 0.4) * Math.cos(z * 2.8 - slowT * 0.3);
  const ridgeB = Math.sin((x - z) * 4.2 + 0.6) * 0.45;
  const valleyDip = -0.35 * Math.exp(-Math.pow((x + 0.42) * 2.4, 2) - Math.pow((z - 0.38) * 2.4, 2));
  const peakLift = 0.58 * Math.exp(-Math.pow((x - 0.38) * 2.1, 2) - Math.pow((z + 0.32) * 2.1, 2));
  const centerDome = 0.32 * Math.exp(-radial * radial * 2.8);
  const micro = valueNoise3(x * 2.4 + slowT * 0.15, z * 2.4, 0.5) * 0.25;

  const edgeFade = 1 - Math.max(0, Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - 0.68) / 0.28));
  return (ridgeA * 0.48 + ridgeB * 0.3 + valleyDip + peakLift + centerDome + micro) * amplitude * (0.35 + 0.65 * edgeFade);
}

/**
 * Quadratic Bezier arc sample connecting two 3D terrain points with configurable lift.
 */
export function sampleArcPoint(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  arcHeight: number,
  t: number
): { x: number; y: number; z: number } {
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  const cx = (ax + bx) * 0.5;
  const cy = Math.max(ay, by) + arcHeight;
  const cz = (az + bz) * 0.5;

  return {
    x: inv * inv * ax + 2 * inv * u * cx + u * u * bx,
    y: inv * inv * ay + 2 * inv * u * cy + u * u * by,
    z: inv * inv * az + 2 * inv * u * cz + u * u * bz,
  };
}
