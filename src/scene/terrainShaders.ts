import * as THREE from 'three';

export interface TerrainUniforms {
  uTime: { value: number };
  uAmplitude: { value: number };
  uStyleMix: { value: number }; // 0 = cobalt & amber, 1 = volcanic rust
  uHoverXZ: { value: THREE.Vector2 };
  uHoverStrength: { value: number };
  uPrimaryAccent: { value: THREE.Color };
  uSecondaryAccent: { value: THREE.Color };
  uShowContours: { value: number };
  uShowPulse: { value: number };
}

export function createTerrainUniforms(): TerrainUniforms {
  return {
    uTime: { value: 0 },
    uAmplitude: { value: 0.2 },
    uStyleMix: { value: 0 },
    uHoverXZ: { value: new THREE.Vector2(0, 0) },
    uHoverStrength: { value: 0 },
    uPrimaryAccent: { value: new THREE.Color('#22d3ee') },
    uSecondaryAccent: { value: new THREE.Color('#f59e0b') },
    uShowContours: { value: 1 },
    uShowPulse: { value: 0 },
  };
}

const GLSL_TERRAIN_COMMON = /* glsl */ `
attribute vec3 aInitialPos;
attribute vec4 aRandomRot;
attribute float aRandomSeed;

uniform float uTime;
uniform float uAmplitude;
uniform float uStyleMix;
uniform vec2 uHoverXZ;
uniform float uHoverStrength;

vec3 tmMod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 tmMod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 tmPermute(vec4 x) { return tmMod289(((x * 34.0) + 10.0) * x); }
vec4 tmTaylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float tmSnoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = tmMod289(i);
  vec4 p = tmPermute(tmPermute(tmPermute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = tmTaylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

vec3 tmQuatRotate(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

struct TerrainSample {
  vec3 pos;
  float normHeight;
  float fineNoise;
  float hoverWeight;
};

TerrainSample evaluateTerrainPoint(vec3 initPos) {
  TerrainSample s;
  float x = initPos.x;
  float z = initPos.z;
  float slowT = uTime * 0.14;

  float radial = length(vec2(x, z));
  float ridgeA = sin(x * 3.1 + slowT * 0.4) * cos(z * 2.8 - slowT * 0.3);
  float ridgeB = sin((x - z) * 4.2 + 0.6) * 0.45;
  float valleyDip = -0.35 * exp(-pow((x + 0.42) * 2.4, 2.0) - pow((z - 0.38) * 2.4, 2.0));
  float peakLift = 0.58 * exp(-pow((x - 0.38) * 2.1, 2.0) - pow((z + 0.32) * 2.1, 2.0));
  float centerDome = 0.32 * exp(-radial * radial * 2.8);

  float n1 = tmSnoise(vec3(x * 4.6, z * 4.6, slowT * 0.35));
  float n2 = tmSnoise(vec3(x * 9.8 + 4.1, z * 9.8 - 2.3, slowT * 0.2));
  float crag = pow(max(abs(n1), 0.0001), 2.4) * sign(n1) * 0.32 + n2 * 0.12;

  float edgeFade = 1.0 - clamp((max(abs(x), abs(z)) - 0.68) / 0.28, 0.0, 1.0);
  float rawH = ridgeA * 0.48 + ridgeB * 0.30 + valleyDip + peakLift + centerDome + crag;

  float hDist = length(vec2(x, z) - uHoverXZ);
  float hWeight = (1.0 - smoothstep(0.05, 0.36, hDist)) * uHoverStrength;
  float hoverRipple = sin(hDist * 18.0 - uTime * 3.6) * 0.05 * hWeight;

  float y = initPos.y + rawH * uAmplitude * (0.35 + 0.65 * edgeFade) + hWeight * 0.08 + hoverRipple;
  s.pos = vec3(x, y, z);
  s.normHeight = clamp(rawH * 1.15, -1.0, 1.0);
  s.fineNoise = n2 * 0.5 + 0.5;
  s.hoverWeight = hWeight;
  return s;
}
`;

/**
 * Continuous Tactical Heightmap Mesh Material (Default MODE A).
 * Smooth PBR terrain surface shaded with crisp topographic contour isolines,
 * NATO coordinate grid lines, Nordic slate rock, deep cobalt basins, and subtle amber peaks.
 */
export function createTacticalMeshMaterial(uniforms: TerrainUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.12,
  });
  mat.customProgramCacheKey = () => 'saab-tactical-contour-mesh-v2';

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uAmplitude;
uniform vec2 uHoverXZ;
uniform float uHoverStrength;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vHoverW;

float tacHeightAt(float x, float z) {
  float slowT = uTime * 0.14;
  float radial = length(vec2(x, z));
  float ridgeA = sin(x * 3.1 + slowT * 0.4) * cos(z * 2.8 - slowT * 0.3);
  float ridgeB = sin((x - z) * 4.2 + 0.6) * 0.45;
  float valleyDip = -0.35 * exp(-pow((x + 0.42) * 2.4, 2.0) - pow((z - 0.38) * 2.4, 2.0));
  float peakLift = 0.58 * exp(-pow((x - 0.38) * 2.1, 2.0) - pow((z + 0.32) * 2.1, 2.0));
  float centerDome = 0.32 * exp(-radial * radial * 2.8);
  float micro = sin(x * 11.0 + z * 9.0 + slowT * 0.2) * 0.045 + cos(x * 16.0 - z * 13.0) * 0.025;
  float edgeFade = 1.0 - clamp((max(abs(x), abs(z)) - 0.68) / 0.28, 0.0, 1.0);
  float rawH = ridgeA * 0.48 + ridgeB * 0.30 + valleyDip + peakLift + centerDome + micro;
  float h = rawH * uAmplitude * (0.35 + 0.65 * edgeFade);
  return max(-0.12, h);
}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float eps = 0.018;
float hL = tacHeightAt(position.x - eps, position.z);
float hR = tacHeightAt(position.x + eps, position.z);
float hD = tacHeightAt(position.x, position.z - eps);
float hU = tacHeightAt(position.x, position.z + eps);
objectNormal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float hC = tacHeightAt(position.x, position.z);
float hd = length(position.xz - uHoverXZ);
float hw = (1.0 - smoothstep(0.02, 0.26, hd)) * uHoverStrength;
transformed.y = hC;
vElev = hC;
vNormH = clamp(hC / max(0.04, uAmplitude * 0.92), -1.0, 1.0);
vWorldXZ = position.xz;
vHoverW = hw;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uPrimaryAccent;
uniform vec3 uSecondaryAccent;
uniform float uShowContours;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vHoverW;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
// True dark linear Nordic tactical hypsometric palette (prevents IBL washout)
vec3 deepBasin = vec3(0.004, 0.016, 0.048);
vec3 slateLow  = vec3(0.008, 0.024, 0.052);
vec3 rockMid   = vec3(0.016, 0.023, 0.036);
vec3 ridgeHigh = vec3(0.055, 0.042, 0.025);
vec3 peakAmber = vec3(0.16, 0.078, 0.014);

vec3 col = mix(deepBasin, slateLow, smoothstep(-0.85, -0.22, vNormH));
col = mix(col, rockMid, smoothstep(-0.28, 0.22, vNormH));
col = mix(col, ridgeHigh, smoothstep(0.18, 0.62, vNormH));
col = mix(col, peakAmber, smoothstep(0.55, 0.98, vNormH));

// Crisp elevation contour isolines (minor + major), gated by modular uShowContours
float cMinor = abs(fract(vElev * 36.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 36.0));
float lineMinor = (1.0 - smoothstep(0.0, 1.35, cMinor)) * uShowContours;

float cMajor = abs(fract(vElev * 9.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 9.0));
float lineMajor = (1.0 - smoothstep(0.0, 1.75, cMajor)) * uShowContours;

// Subtle NATO tactical coordinate grid
vec2 gridCoord = vWorldXZ * 5.0;
vec2 gDist = abs(fract(gridCoord - 0.5) - 0.5) / max(vec2(0.0001), fwidth(gridCoord));
float gridLine = (1.0 - min(smoothstep(0.0, 1.25, gDist.x), smoothstep(0.0, 1.25, gDist.y))) * uShowContours;

// Edge trim highlight
float edgeDist = max(abs(vWorldXZ.x), abs(vWorldXZ.y));
float borderGlow = smoothstep(0.86, 0.90, edgeDist);

col = mix(col, mix(uPrimaryAccent, vec3(0.32, 0.55, 0.72), 0.3), lineMinor * 0.20);
col = mix(col, mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.20, 0.80, vNormH)), lineMajor * 0.52);
col = mix(col, uPrimaryAccent * 0.42, gridLine * 0.14);
col = mix(col, uPrimaryAccent * 0.85, borderGlow * 0.26 + vHoverW * 0.40);

diffuseColor.rgb = col;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float emMinor = (1.0 - smoothstep(0.0, 1.35, abs(fract(vElev * 36.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 36.0)))) * uShowContours;
float emMajor = (1.0 - smoothstep(0.0, 1.75, abs(fract(vElev * 9.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 9.0)))) * uShowContours;
vec3 lineTint = mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.22, 0.78, vNormH));
totalEmissiveRadiance += lineTint * (emMajor * 0.44 + emMinor * 0.10) + uPrimaryAccent * vHoverW * 0.28;`
      );
  };

  return mat;
}

/**
 * Atmospheric Nordic dusk-obsidian sky dome shader giving altitude depth behind horizon fog.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#04070d') },
      uMid: { value: new THREE.Color('#091322') },
      uHorizon: { value: new THREE.Color('#142840') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vLocalPos;
      void main() {
        float h = clamp(vLocalPos.y * 0.5 + 0.5, 0.0, 1.0);
        float horizonBand = exp(-pow((vLocalPos.y + 0.04) * 5.2, 2.0));
        vec3 col = mix(uHorizon, uMid, smoothstep(0.45, 0.68, h));
        col = mix(col, uZenith, smoothstep(0.62, 0.96, h));
        col += vec3(0.025, 0.085, 0.14) * horizonBand;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Shared GLSL heightfield matching terrainMath.ts `estimateTerrainElevation` 1:1.
 */
const GLSL_TAC_HEIGHT_FN = /* glsl */ `
float tacHeightAt(float x, float z) {
  float slowT = uTime * 0.14;
  float radial = length(vec2(x, z));
  float ridgeA = sin(x * 3.1 + slowT * 0.4) * cos(z * 2.8 - slowT * 0.3);
  float ridgeB = sin((x - z) * 4.2 + 0.6) * 0.45;
  float valleyDip = -0.35 * exp(-pow((x + 0.42) * 2.4, 2.0) - pow((z - 0.38) * 2.4, 2.0));
  float peakLift = 0.58 * exp(-pow((x - 0.38) * 2.1, 2.0) - pow((z + 0.32) * 2.1, 2.0));
  float centerDome = 0.32 * exp(-radial * radial * 2.8);
  float micro = sin(x * 11.0 + z * 9.0 + slowT * 0.2) * 0.045 + cos(x * 16.0 - z * 13.0) * 0.025;
  float edgeFade = 1.0 - clamp((max(abs(x), abs(z)) - 0.68) / 0.28, 0.0, 1.0);
  float rawH = ridgeA * 0.48 + ridgeB * 0.30 + valleyDip + peakLift + centerDome + micro;
  float h = rawH * uAmplitude * (0.35 + 0.65 * edgeFade);
  return max(-0.12, h);
}
`;

/**
 * MODE B: Nordic Relief — photorealistic alpine fjord & coastal defense terrain.
 * Slope-aware basalt cliffs, deep Baltic water basin with animated ripples & shallow shelf,
 * boreal forest belts, snow-dusted mountain ridges, drifting cloud shadows, and crisp faint isolines.
 */
export function createNordicReliefMaterial(uniforms: TerrainUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.08,
  });
  mat.customProgramCacheKey = () => 'saab-nordic-relief-v1';

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uAmplitude;
uniform vec2 uHoverXZ;
uniform float uHoverStrength;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vSlope;
varying float vHoverW;
${GLSL_TAC_HEIGHT_FN}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float eps = 0.015;
float hL = tacHeightAt(position.x - eps, position.z);
float hR = tacHeightAt(position.x + eps, position.z);
float hD = tacHeightAt(position.x, position.z - eps);
float hU = tacHeightAt(position.x, position.z + eps);
objectNormal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float hC = tacHeightAt(position.x, position.z);
float waterLevel = -0.022;
float isWater = step(hC, waterLevel);
float wave = sin(position.x * 28.0 + uTime * 1.4) * cos(position.z * 24.0 - uTime * 1.1) * 0.0018;
transformed.y = mix(hC, waterLevel + wave, isWater);
float hd = length(position.xz - uHoverXZ);
float hw = (1.0 - smoothstep(0.02, 0.25, hd)) * uHoverStrength;
vElev = hC;
vNormH = clamp(hC / max(0.04, uAmplitude * 0.92), -1.0, 1.0);
vWorldXZ = position.xz;
vSlope = 1.0 - clamp(objectNormal.y, 0.0, 1.0);
vHoverW = hw;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uPrimaryAccent;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vSlope;
varying float vHoverW;

float nrHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float nrNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(nrHash(i), nrHash(i + vec2(1.0, 0.0)), f.x),
    mix(nrHash(i + vec2(0.0, 1.0)), nrHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float waterLevel = -0.022;
float detailN = nrNoise(vWorldXZ * 18.0) * 0.65 + nrNoise(vWorldXZ * 42.0) * 0.35;
float cloudShadow = smoothstep(0.32, 0.78, nrNoise(vWorldXZ * 2.8 + vec2(uTime * 0.035, -uTime * 0.02)));

// Authentic Nordic archipelago/alpine hypsometric + material palette (linear space)
vec3 deepSea    = vec3(0.005, 0.022, 0.048);
vec3 shallowSea = vec3(0.014, 0.068, 0.095);
vec3 wetShore   = vec3(0.032, 0.034, 0.038);
vec3 pineLow    = vec3(0.014, 0.038, 0.024);
vec3 borealMid  = vec3(0.024, 0.048, 0.030);
vec3 tundraHigh = vec3(0.036, 0.034, 0.024);
vec3 granite    = vec3(0.038, 0.042, 0.048) * (0.68 + detailN * 0.55);
vec3 snowCap    = vec3(0.16, 0.19, 0.24) * (0.78 + detailN * 0.32);

vec3 col;
if (vElev <= waterLevel) {
  float depthT = clamp((waterLevel - vElev) / 0.07, 0.0, 1.0);
  col = mix(shallowSea, deepSea, smoothstep(0.0, 0.85, depthT));
  float foam = smoothstep(waterLevel - 0.006, waterLevel, vElev);
  col = mix(col, vec3(0.18, 0.30, 0.36), foam * 0.38);
  // Animated coastal shimmer glints
  float ripple = sin(vWorldXZ.x * 46.0 + uTime * 2.1 + detailN * 4.0) * cos(vWorldXZ.y * 42.0 - uTime * 1.6);
  col += vec3(0.02, 0.07, 0.11) * max(0.0, ripple) * (1.0 - depthT * 0.5);
} else {
  float hShore = smoothstep(waterLevel, waterLevel + 0.018, vElev);
  float hMid   = smoothstep(0.02, 0.38, vNormH);
  float hHigh  = smoothstep(0.32, 0.68, vNormH);
  float hSnow  = smoothstep(0.68, 0.96, vNormH + (detailN - 0.5) * 0.24 - vSlope * 0.62);

  col = mix(wetShore, pineLow, hShore);
  col = mix(col, borealMid * (0.75 + detailN * 0.5), hMid);
  col = mix(col, tundraHigh * (0.82 + detailN * 0.36), hHigh);
  // Exposed Nordic basalt rock on steep cliffs
  col = mix(col, granite, smoothstep(0.14, 0.36, vSlope));
  // Crisp snow caps on ridges & flatter alpine plateaus
  col = mix(col, snowCap, hSnow);

  // Subtle drifting cloud shadow modulation
  col *= mix(1.0, 0.72, cloudShadow * 0.55);

  // Faint military topographic contour hairlines for tactical readability
  float cMajor = abs(fract(vElev * 11.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 11.0));
  float lineMajor = 1.0 - smoothstep(0.0, 1.35, cMajor);
  col = mix(col, vec3(0.28, 0.42, 0.52), lineMajor * 0.22);
}

// Fine tactical grid borders on slab rim + interactive hover reticle highlight
float edgeDist = max(abs(vWorldXZ.x), abs(vWorldXZ.y));
float borderTrim = smoothstep(0.87, 0.90, edgeDist);
col = mix(col, uPrimaryAccent * 0.65, borderTrim * 0.35 + vHoverW * 0.38);

diffuseColor.rgb = col;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float waterMask = step(vElev, -0.022);
roughnessFactor = mix(mix(0.88, 0.58, smoothstep(0.62, 0.90, vNormH)), 0.14, waterMask);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += uPrimaryAccent * vHoverW * 0.22;`
      );
  };

  return mat;
}

/**
 * MODE C: SAR / LiDAR Digital Twin — dark obsidian radar terrain with slope-weighted
 * Synthetic Aperture Radar backscatter edges, coordinate lattice, and sweeping radial pulse.
 */
export function createSarLidarMaterial(uniforms: TerrainUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.42,
  });
  mat.customProgramCacheKey = () => 'saab-sar-lidar-v1';

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uAmplitude;
uniform vec2 uHoverXZ;
uniform float uHoverStrength;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vSlope;
varying float vHoverW;
${GLSL_TAC_HEIGHT_FN}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float eps = 0.015;
float hL = tacHeightAt(position.x - eps, position.z);
float hR = tacHeightAt(position.x + eps, position.z);
float hD = tacHeightAt(position.x, position.z - eps);
float hU = tacHeightAt(position.x, position.z + eps);
objectNormal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float hC = tacHeightAt(position.x, position.z);
transformed.y = hC;
float hd = length(position.xz - uHoverXZ);
float hw = (1.0 - smoothstep(0.02, 0.25, hd)) * uHoverStrength;
vElev = hC;
vNormH = clamp(hC / max(0.04, uAmplitude * 0.92), -1.0, 1.0);
vWorldXZ = position.xz;
vSlope = 1.0 - clamp(objectNormal.y, 0.0, 1.0);
vHoverW = hw;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uPrimaryAccent;
uniform vec3 uSecondaryAccent;
uniform float uShowContours;
uniform float uShowPulse;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
varying float vSlope;
varying float vHoverW;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
// Crisp obsidian SAR base with radar backscatter slope highlights
vec3 voidSlate = vec3(0.005, 0.010, 0.019);
vec3 midReturn = vec3(0.014, 0.045, 0.072);
vec3 peakEdge  = vec3(0.055, 0.14, 0.20);

vec3 col = mix(voidSlate, midReturn, smoothstep(-0.6, 0.5, vNormH));
// Bright radar return on steep ridge facets
col = mix(col, peakEdge, smoothstep(0.12, 0.42, vSlope));

// Crisp dual-scale holographic coordinate lattice
vec2 majorCoord = vWorldXZ * 4.0;
vec2 minorCoord = vWorldXZ * 16.0;
vec2 gMaj = abs(fract(majorCoord - 0.5) - 0.5) / max(vec2(0.0001), fwidth(majorCoord));
vec2 gMin = abs(fract(minorCoord - 0.5) - 0.5) / max(vec2(0.0001), fwidth(minorCoord));
float lineMaj = (1.0 - min(smoothstep(0.0, 1.35, gMaj.x), smoothstep(0.0, 1.35, gMaj.y))) * uShowContours;
float lineMin = (1.0 - min(smoothstep(0.0, 1.15, gMin.x), smoothstep(0.0, 1.15, gMin.y))) * uShowContours;

col = mix(col, uPrimaryAccent * 0.40, lineMin * 0.20);
col = mix(col, uPrimaryAccent * 0.90, lineMaj * 0.42);

// Elevation step bands
float stepBand = (1.0 - smoothstep(0.0, 1.4, abs(fract(vElev * 16.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 16.0)))) * uShowContours;
vec3 bandTint = mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.32, 0.90, vNormH));
col = mix(col, bandTint, stepBand * 0.34);

// Animated sweeping radial SAR pulse ring
float rDist = length(vWorldXZ);
float pulseR = fract(uTime * 0.24) * 1.35;
float pulseRing = smoothstep(0.055, 0.0, abs(rDist - pulseR)) * uShowPulse;
float trailFade = smoothstep(0.28, 0.0, pulseR - rDist) * step(rDist, pulseR) * uShowPulse;
col += uPrimaryAccent * (pulseRing * 0.72 + trailFade * 0.14);

// Rim + hover highlight
float edgeDist = max(abs(vWorldXZ.x), abs(vWorldXZ.y));
float rim = smoothstep(0.86, 0.90, edgeDist);
col = mix(col, uPrimaryAccent, rim * 0.28 + vHoverW * 0.45);

diffuseColor.rgb = col;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float emDist = length(vWorldXZ);
float emPulseR = fract(uTime * 0.24) * 1.35;
float emPulseRing = smoothstep(0.055, 0.0, abs(emDist - emPulseR)) * uShowPulse;
float cEm = (1.0 - smoothstep(0.0, 1.4, abs(fract(vElev * 16.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 16.0)))) * uShowContours;
vec3 bandEm = mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.35, 0.92, vNormH));
totalEmissiveRadiance += bandEm * cEm * 0.32 + uPrimaryAccent * (emPulseRing * 0.72 + vHoverW * 0.34);`
      );
  };

  return mat;
}

/**
 * Modular transparent Contour & NATO Grid Overlay (stacks cleanly over Nordic Relief or SAR LiDAR).
 */
export function createContourOverlayMaterial(uniforms: TerrainUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: uniforms.uTime,
      uAmplitude: uniforms.uAmplitude,
      uPrimaryAccent: uniforms.uPrimaryAccent,
      uSecondaryAccent: uniforms.uSecondaryAccent,
    },
    vertexShader: /* glsl */ `
uniform float uTime;
uniform float uAmplitude;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
${GLSL_TAC_HEIGHT_FN}
void main() {
  float hC = tacHeightAt(position.x, position.z);
  float waterLevel = -0.022;
  vec3 displaced = position;
  displaced.y = max(hC, waterLevel) + 0.0032;
  vElev = hC;
  vNormH = clamp(hC / max(0.04, uAmplitude * 0.92), -1.0, 1.0);
  vWorldXZ = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uPrimaryAccent;
uniform vec3 uSecondaryAccent;
varying float vElev;
varying float vNormH;
varying vec2 vWorldXZ;
void main() {
  float cMajor = abs(fract(vElev * 10.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 10.0));
  float lineMajor = 1.0 - smoothstep(0.0, 1.5, cMajor);

  float cMinor = abs(fract(vElev * 30.0 - 0.5) - 0.5) / max(0.0001, fwidth(vElev * 30.0));
  float lineMinor = 1.0 - smoothstep(0.0, 1.15, cMinor);

  vec2 gridCoord = vWorldXZ * 5.0;
  vec2 gDist = abs(fract(gridCoord - 0.5) - 0.5) / max(vec2(0.0001), fwidth(gridCoord));
  float gridLine = 1.0 - min(smoothstep(0.0, 1.2, gDist.x), smoothstep(0.0, 1.2, gDist.y));

  float alpha = max(lineMajor * 0.72, max(lineMinor * 0.24, gridLine * 0.28));
  if (alpha < 0.04) discard;
  vec3 col = mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.28, 0.85, vNormH));
  if (gridLine > lineMajor && gridLine > lineMinor) col = uPrimaryAccent * 0.88;
  gl_FragColor = vec4(col, alpha);
}`,
  });
}

/**
 * Modular additive radial SAR radar sweep ring overlay (works on ANY base terrain!).
 */
export function createRadarPulseOverlayMaterial(uniforms: TerrainUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    uniforms: {
      uTime: uniforms.uTime,
      uAmplitude: uniforms.uAmplitude,
      uPrimaryAccent: uniforms.uPrimaryAccent,
      uSecondaryAccent: uniforms.uSecondaryAccent,
    },
    vertexShader: /* glsl */ `
uniform float uTime;
uniform float uAmplitude;
varying vec2 vWorldXZ;
${GLSL_TAC_HEIGHT_FN}
void main() {
  float hC = tacHeightAt(position.x, position.z);
  vec3 displaced = position;
  displaced.y = max(hC, -0.022) + 0.0052;
  vWorldXZ = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec3 uPrimaryAccent;
uniform vec3 uSecondaryAccent;
varying vec2 vWorldXZ;
void main() {
  float rDist = length(vWorldXZ);
  float pulseR = fract(uTime * 0.24) * 1.35;
  float ring = smoothstep(0.055, 0.0, abs(rDist - pulseR));
  float trail = smoothstep(0.28, 0.0, pulseR - rDist) * step(rDist, pulseR);
  float ping2R = fract(uTime * 0.24 + 0.5) * 1.35;
  float ring2 = smoothstep(0.032, 0.0, abs(rDist - ping2R)) * 0.55;
  float strength = ring * 0.82 + trail * 0.20 + ring2 * 0.45;
  if (strength < 0.02) discard;
  vec3 col = mix(uPrimaryAccent, uSecondaryAccent, smoothstep(0.85, 1.30, pulseR) * 0.35);
  gl_FragColor = vec4(col, strength);
}`,
  });
}

