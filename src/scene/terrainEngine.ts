import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createAcpWingmanModel,
  createBvrMissileModel,
  createGripenEModel,
  createThreatModel,
  type AircraftHandle,
} from './aircraftModels';
import {
  appendRouteWaypoint,
  assignDroneToPin,
  authorizePendingShot,
  buildTacticalHudSnapshot,
  clearAllPinOverrides,
  clearRoutes,
  createInitialTacticalState,
  DEFAULT_SAM_SITES,
  deployCountermeasures,
  dismissPendingShot,
  drainAudioEvents,
  forceDroneRtb,
  lockPriorityTarget,
  MAX_FLARES,
  MAX_ROUTE_WAYPOINTS,
  MAX_TRAIL_POINTS,
  notifyFormationChange,
  recallWingmanDrone,
  RECOVERY_POINT,
  sampleReplayFrame,
  spawnThreatWave,
  spawnWingmanDrone,
  stepTacticalSim,
  vectorDronesToPoint,
  type ReplayFrame,
  type RtbReason,
  type TacticalAudioEvent,
  type TacticalState,
} from './tacticalSim';
import {
  estimateTerrainElevation,
  sampleArcPoint,
  TERRAIN_SLAB_SIZE,
} from './terrainMath';
import {
  createContourOverlayMaterial,
  createNordicReliefMaterial,
  createRadarPulseOverlayMaterial,
  createSarLidarMaterial,
  createSkyDomeMaterial,
  createTacticalMeshMaterial,
  createTerrainUniforms,
  type TerrainUniforms,
} from './terrainShaders';
import type {
  EngineConfig,
  EngineTelemetry,
  MiniMapRoute,
  MiniMapTrack,
  ProjectedPin,
  ProjectedTrack,
  SceneState,
  SpatialPin,
} from '../engine/widgetTypes';

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PinRig {
  group: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  stem: THREE.Line;
  signMesh: THREE.Mesh;
  signCanvas: HTMLCanvasElement;
  signTex: THREE.CanvasTexture;
  lastSignKey: string;
}

const CAMERA_PRESETS: Record<number, { pos: [number, number, number]; target: [number, number, number] }> = {
  1: { pos: [1.88, 1.38, 2.08], target: [0, 0.24, 0] },
  2: { pos: [-1.72, 1.24, 2.02], target: [-0.08, 0.24, 0.1] },
  3: { pos: [1.85, 1.04, -1.85], target: [0.06, 0.22, -0.06] },
  4: { pos: [0.04, 2.85, 1.25], target: [0, 0.18, 0] },
};

const LIDAR_GRID_SIDE = 24;
const LIDAR_COLUMN_COUNT = LIDAR_GRID_SIDE * LIDAR_GRID_SIDE;
const NORDIC_TREE_COUNT = 165;
const CHEVRON_COUNT = 28;
const MAX_TETHER_PAIRS = 8;
const MAX_FLASH_MESHES = 10;
const CONTRAIL_LEN = 26;

export interface TerrainEngineCallbacks {
  onTelemetry: (telemetry: EngineTelemetry) => void;
  onPinSelect: (pinId: string) => void;
  onAudioEvents: (events: TacticalAudioEvent[]) => void;
  onContextLost: (lost: boolean) => void;
  onWebGLUnsupported: () => void;
}

export class TerrainSceneEngine {
  private container: HTMLElement;
  private callbacks: TerrainEngineCallbacks;
  private sceneState: SceneState;
  private engineConfig: EngineConfig;
  private isSoftwareGl: boolean;
  private miniMapRectGetter: () => DOMRect | null;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private orthoCam!: THREE.OrthographicCamera;
  private eoirCam!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private keyLight!: THREE.DirectionalLight;

  private tacticalMeshGroup!: THREE.Group;
  private terrainMesh!: THREE.Mesh;
  private popsGroup!: THREE.Group;
  private nordicMesh!: THREE.Mesh;
  private nordicPropsGroup!: THREE.Group;
  private nordicTreesLow!: THREE.InstancedMesh;
  private nordicTreesHigh!: THREE.InstancedMesh;
  private nordicTreeCoords: Array<{ x: number; z: number; scale: number; rotY: number; tint: number }> = [];
  private nordicRelayBeacon!: THREE.Mesh;
  private nordicRelayDish!: THREE.Object3D;
  private nordicRelayAnchor = { x: 0.56, z: -0.44 };
  private nordicBunkerGroup!: THREE.Group;
  private nordicBunkerAnchor = { x: -0.46, z: 0.44 };
  private cubesGroup!: THREE.Group;
  private sarMesh!: THREE.Mesh;
  private lidarOverlayGroup!: THREE.Group;
  private lidarColumns!: THREE.InstancedMesh;
  private lidarCoords: Array<{ x: number; z: number }> = [];
  private contourOverlayMesh!: THREE.Mesh;
  private pulseOverlayMesh!: THREE.Mesh;
  private _tempColor = new THREE.Color();
  private _tempMat = new THREE.Matrix4();
  private _tempQuat = new THREE.Quaternion();
  private _tempScale = new THREE.Vector3();
  private _tempPos = new THREE.Vector3();
  private uniforms!: TerrainUniforms;
  private borderLine!: THREE.LineLoop;
  private tickLines!: THREE.LineSegments;
  private hoverPlane!: THREE.Mesh;

  private pinRigs = new Map<string, PinRig>();
  private arcLine!: THREE.Line;
  private chevronMesh!: THREE.InstancedMesh;

  // Atmospheric & Defensive Airspace Layers (Phase 3)
  private cloudMesh!: THREE.InstancedMesh;
  private cloudMeta: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number; rotY: number }> = [];
  private samGroup!: THREE.Group;
  private samScanRings: THREE.Mesh[] = [];
  private corridorGroup!: THREE.Group;
  private routeLines!: THREE.LineSegments;
  private routeWpInstanced!: THREE.InstancedMesh;
  private ewJamFields = new Map<string, THREE.Mesh>();
  private replayActive = false;
  private replayCursor = 1;
  private eoirTargetLabel = 'FWD SCAN';
  private eoirRangeNm = 0;
  private eoirCallsign = 'ACP-01';

  // Tactical MUM-T airframe, weapons, sensors & VFX
  private tactical: TacticalState;
  private tacticalGroup!: THREE.Group;
  private gripenHandle!: AircraftHandle;
  private aesaCone!: THREE.Group;
  private aesaMat!: THREE.ShaderMaterial;
  private shieldRing!: THREE.Mesh;
  private vectorBeaconGroup!: THREE.Group;
  private vectorLines!: THREE.LineSegments;
  private contrailL!: THREE.Line;
  private contrailR!: THREE.Line;
  private contrailPtsL: THREE.Vector3[] = [];
  private contrailPtsR: THREE.Vector3[] = [];
  private lastContrailTime = 0;

  private droneHandles = new Map<string, AircraftHandle>();
  private missileHandles = new Map<string, AircraftHandle>();
  private threatHandles = new Map<string, AircraftHandle>();
  private datalinkLines!: THREE.LineSegments;
  private interceptLines!: THREE.LineSegments;
  private bvrTrailLines!: THREE.LineSegments;
  private threatTrailLines!: THREE.LineSegments;
  private flareInstanced!: THREE.InstancedMesh;
  private flashCores: THREE.Mesh[] = [];
  private flashRings: THREE.Mesh[] = [];

  // Camera tracking
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private lastStep = 1;
  private lastFormation: SceneState['formation'];
  private lastViewMode: SceneState['viewMode'];
  private snapPilotCam = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Zero-GC math scratchpads
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _vecA = new THREE.Vector3();
  private readonly _vecB = new THREE.Vector3();
  private readonly _vecC = new THREE.Vector3();
  private readonly _vecD = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _quat = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _forward = new THREE.Vector3(0, 0, 1);

  private hoverXZ = new THREE.Vector2(0, 0);
  private hoverTargetStrength = 0;
  private hoverStrength = 0;

  private simTime = 0;
  private frameId = 0;
  private lastFrameMs = performance.now();
  private lastTelemetryMs = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private fps = 60;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialScene: SceneState,
    initialConfig: EngineConfig,
    miniMapRectGetter: () => DOMRect | null,
    callbacks: TerrainEngineCallbacks
  ) {
    this.container = container;
    this.sceneState = initialScene;
    this.engineConfig = initialConfig;
    this.miniMapRectGetter = miniMapRectGetter;
    this.callbacks = callbacks;
    this.lastStep = initialScene.activeStep;
    this.lastFormation = initialScene.formation;
    this.lastViewMode = initialScene.viewMode;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.tactical = createInitialTacticalState(4);

    if (!this.init()) {
      callbacks.onWebGLUnsupported();
      return;
    }

    this.attachEvents();
    this.tick();
  }

  private init(): boolean {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: true,
        preserveDrawingBuffer: false,
      });
    } catch {
      return false;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setClearColor(0x060a12, 1);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'ui-engine-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a12);
    this.scene.fog = new THREE.FogExp2(0x0a1524, 0.075);

    // Atmospheric Nordic dusk-obsidian sky dome
    const skyGeo = new THREE.SphereGeometry(18, 28, 16);
    const skyMesh = new THREE.Mesh(skyGeo, createSkyDomeMaterial());
    this.scene.add(skyMesh);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.03, 45);
    const preset = CAMERA_PRESETS[this.sceneState.activeStep] ?? CAMERA_PRESETS[1];
    this.camera.position.set(...preset.pos);

    this.orthoCam = new THREE.OrthographicCamera(-1.14, 1.14, 1.14, -1.14, 0.1, 15);
    this.orthoCam.position.set(0, 4.5, 0);
    this.orthoCam.up.set(0, 0, -1);
    this.orthoCam.lookAt(0, 0, 0);

    this.eoirCam = new THREE.PerspectiveCamera(28, 1, 0.04, 12);
    this.eoirCam.position.set(0, 0.52, 0.35);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.52;
    this.controls.maxDistance = 6.8;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(...preset.target);
    this.controls.addEventListener('start', () => {
      if (this.sceneState.viewMode === 'c2') {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    });
    this.controls.update();

    // Balanced 3-point aerospace studio rig
    this.keyLight = new THREE.DirectionalLight(0xf3f7ff, 2.5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    const sd = 1.65;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 10;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const hemi = new THREE.HemisphereLight(0x6391c2, 0x0a1019, 0.72);
    this.scene.add(hemi);

    const rim = new THREE.DirectionalLight(0x22d3ee, 0.95);
    rim.position.set(-2.6, 1.5, -2.4);
    this.scene.add(rim);

    this.updateKeyLight(this.sceneState.lightAzimuth);

    this.uniforms = createTerrainUniforms();
    this.buildTacticalHeightmap();
    this.buildNordicReliefMode();
    this.buildPerimeterFrame();
    this.buildSarLidarMode();
    this.buildArrowGuide();
    this.buildLayeredClouds();
    this.buildSamDomesAndCorridors();
    this.buildTacticalAirspace();
    this.syncPinRigs();
    this.applySceneModeVisibility();

    // Raycast plane for hover + direct click-to-vector command
    this.hoverPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hoverPlane.rotation.x = -Math.PI / 2;
    this.scene.add(this.hoverPlane);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    return true;
  }

  private buildTacticalHeightmap(): void {
    this.tacticalMeshGroup = new THREE.Group();
    const geo = new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE, 112, 112);
    geo.rotateX(-Math.PI / 2);

    const mat = createTacticalMeshMaterial(this.uniforms);
    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.castShadow = !this.isSoftwareGl;
    this.terrainMesh.receiveShadow = !this.isSoftwareGl;
    this.tacticalMeshGroup.add(this.terrainMesh);

    // Sleek dark obsidian plinth base seated cleanly below lowest terrain basin
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(TERRAIN_SLAB_SIZE + 0.04, 0.07, TERRAIN_SLAB_SIZE + 0.04),
      new THREE.MeshStandardMaterial({ color: 0x070c15, roughness: 0.78, metalness: 0.45 })
    );
    plinth.position.y = -0.22;
    this.tacticalMeshGroup.add(plinth);

    this.scene.add(this.tacticalMeshGroup);
  }

  private buildNordicReliefMode(): void {
    this.popsGroup = new THREE.Group();
    const geo = new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE, 112, 112);
    geo.rotateX(-Math.PI / 2);

    const mat = createNordicReliefMaterial(this.uniforms);
    this.nordicMesh = new THREE.Mesh(geo, mat);
    this.nordicMesh.castShadow = !this.isSoftwareGl;
    this.nordicMesh.receiveShadow = !this.isSoftwareGl;
    this.popsGroup.add(this.nordicMesh);

    // Gunmetal beveled map-table plinth + subtle coastal brass/cyan corner markers
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(TERRAIN_SLAB_SIZE + 0.05, 0.075, TERRAIN_SLAB_SIZE + 0.05),
      new THREE.MeshStandardMaterial({ color: 0x0b121c, roughness: 0.62, metalness: 0.58 })
    );
    plinth.position.y = -0.22;
    this.popsGroup.add(plinth);

    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.72 });
    const bracketGeo = new THREE.BoxGeometry(0.11, 0.012, 0.018);
    const halfP = TERRAIN_SLAB_SIZE * 0.5 + 0.025;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const b1 = new THREE.Mesh(bracketGeo, bracketMat);
        b1.position.set(sx * (halfP - 0.05), -0.178, sz * halfP);
        const b2 = new THREE.Mesh(bracketGeo, bracketMat);
        b2.rotation.y = Math.PI / 2;
        b2.position.set(sx * halfP, -0.178, sz * (halfP - 0.05));
        this.popsGroup.add(b1, b2);
      }
    }

    // Independent modular flora + infrastructure props group (can stack over ANY base!)
    this.nordicPropsGroup = new THREE.Group();
    this.scene.add(this.nordicPropsGroup);

    // Grounded 2-tier boreal pine spruce groves (instanced, dynamically snapped to terrain height)
    const rng = mulberry32(2026);
    this.nordicTreeCoords = [];
    let attempts = 0;
    while (this.nordicTreeCoords.length < NORDIC_TREE_COUNT && attempts < 2200) {
      attempts++;
      const x = (rng() - 0.5) * (TERRAIN_SLAB_SIZE - 0.16);
      const z = (rng() - 0.5) * (TERRAIN_SLAB_SIZE - 0.16);
      // Avoid crowding right on top of relay / SAM landmark pads
      if (Math.hypot(x - this.nordicRelayAnchor.x, z - this.nordicRelayAnchor.z) < 0.11) continue;
      if (Math.hypot(x - this.nordicBunkerAnchor.x, z - this.nordicBunkerAnchor.z) < 0.12) continue;
      const h = estimateTerrainElevation(x, z, this.sceneState.terrainAmplitude, 0);
      if (h > -0.010 && h < 0.088) {
        this.nordicTreeCoords.push({
          x,
          z,
          scale: 0.72 + rng() * 0.68,
          rotY: rng() * Math.PI * 2,
          tint: rng(),
        });
      }
    }

    const lowGeo = new THREE.ConeGeometry(0.017, 0.036, 6);
    lowGeo.translate(0, 0.018, 0);
    const highGeo = new THREE.ConeGeometry(0.0115, 0.030, 6);
    highGeo.translate(0, 0.038, 0);
    const treeMatLow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.04 });
    const treeMatHigh = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.06 });

    const treeCount = this.nordicTreeCoords.length;
    this.nordicTreesLow = new THREE.InstancedMesh(lowGeo, treeMatLow, treeCount);
    this.nordicTreesHigh = new THREE.InstancedMesh(highGeo, treeMatHigh, treeCount);
    this.nordicTreesLow.frustumCulled = false;
    this.nordicTreesHigh.frustumCulled = false;

    for (let i = 0; i < treeCount; i++) {
      const t = this.nordicTreeCoords[i];
      this._tempColor.setRGB(
        0.014 + t.tint * 0.012,
        0.038 + t.tint * 0.024,
        0.022 + t.tint * 0.010
      );
      this.nordicTreesLow.setColorAt(i, this._tempColor);
      this._tempColor.setRGB(
        0.020 + t.tint * 0.015,
        0.052 + t.tint * 0.030,
        0.028 + t.tint * 0.014
      );
      this.nordicTreesHigh.setColorAt(i, this._tempColor);
    }
    if (this.nordicTreesLow.instanceColor) this.nordicTreesLow.instanceColor.needsUpdate = true;
    if (this.nordicTreesHigh.instanceColor) this.nordicTreesHigh.instanceColor.needsUpdate = true;
    this.nordicPropsGroup.add(this.nordicTreesLow, this.nordicTreesHigh);

    // Coastal hardened SAM bunker pad landmark
    this.nordicBunkerGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.25 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.012, 8), concreteMat);
    pad.position.y = 0.004;
    const launcherBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.022), steelMat);
    launcherBase.position.y = 0.015;
    const railTube = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.010, 0.034), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.6 }));
    railTube.position.set(0, 0.026, 0.004);
    railTube.rotation.x = -0.52;
    this.nordicBunkerGroup.add(pad, launcherBase, railTube);
    this.nordicPropsGroup.add(this.nordicBunkerGroup);

    // Mountain ridge radar/communications relay mast landmark
    const relayGroup = new THREE.Group();
    relayGroup.name = 'Nordic_Relay_Mast';
    const rPad = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, 0.012, 6), concreteMat);
    rPad.position.y = 0.004;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0085, 0.092, 6), steelMat);
    mast.position.y = 0.052;
    const dishPivot = new THREE.Group();
    dishPivot.position.y = 0.082;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.010, 0.006), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 }));
    dishPivot.add(dish);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.0055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    beacon.position.y = 0.102;
    relayGroup.add(rPad, mast, dishPivot, beacon);
    this.nordicRelayDish = dishPivot;
    this.nordicRelayBeacon = beacon;
    this.nordicPropsGroup.add(relayGroup);

    this.scene.add(this.popsGroup);
  }

  private buildPerimeterFrame(): void {
    const half = TERRAIN_SLAB_SIZE * 0.5 + 0.03;
    const y = -0.18;
    const pts = [
      new THREE.Vector3(-half, y, -half),
      new THREE.Vector3(half, y, -half),
      new THREE.Vector3(half, y, half),
      new THREE.Vector3(-half, y, half),
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const borderMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.engineConfig.style.primaryAccent),
      transparent: true,
      opacity: 0.65,
    });
    this.borderLine = new THREE.LineLoop(borderGeo, borderMat);
    this.scene.add(this.borderLine);

    const tickVerts: number[] = [];
    const tickCount = 12;
    const tickLen = 0.04;
    for (let i = 0; i <= tickCount; i++) {
      const t = -half + (i / tickCount) * (half * 2);
      tickVerts.push(t, y, -half, t, y, -half - tickLen);
      tickVerts.push(t, y, half, t, y, half + tickLen);
      tickVerts.push(-half, y, t, -half - tickLen, y, t);
      tickVerts.push(half, y, t, half + tickLen, y, t);
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVerts, 3));
    const tickMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.engineConfig.style.secondaryAccent),
      transparent: true,
      opacity: 0.35,
    });
    this.tickLines = new THREE.LineSegments(tickGeo, tickMat);
    this.scene.add(this.tickLines);
  }

  private buildSarLidarMode(): void {
    this.cubesGroup = new THREE.Group();

    // Base continuous SAR radar backscatter terrain mesh (aligned 1:1 with Mode A/B)
    const geo = new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const mat = createSarLidarMaterial(this.uniforms);
    this.sarMesh = new THREE.Mesh(geo, mat);
    this.sarMesh.receiveShadow = !this.isSoftwareGl;
    this.cubesGroup.add(this.sarMesh);

    // Sleek dark anodized intelligence-table plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(TERRAIN_SLAB_SIZE + 0.04, 0.068, TERRAIN_SLAB_SIZE + 0.04),
      new THREE.MeshStandardMaterial({ color: 0x050911, roughness: 0.55, metalness: 0.65 })
    );
    plinth.position.y = -0.22;
    this.cubesGroup.add(plinth);

    // Precision 24x24 instanced LiDAR voxel elevation telemetry columns (zero floating cubes)
    const colGeo = new THREE.BoxGeometry(0.018, 1.0, 0.018);
    colGeo.translate(0, 0.5, 0); // pivot at bottom so scale.y sets exact column height
    const colMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.65,
      transparent: true,
      opacity: 0.56,
    });
    this.lidarColumns = new THREE.InstancedMesh(colGeo, colMat, LIDAR_COLUMN_COUNT);
    this.lidarColumns.frustumCulled = false;

    this.lidarCoords = [];
    const span = TERRAIN_SLAB_SIZE - 0.14;
    const step = span / (LIDAR_GRID_SIDE - 1);
    for (let r = 0; r < LIDAR_GRID_SIDE; r++) {
      for (let c = 0; c < LIDAR_GRID_SIDE; c++) {
        this.lidarCoords.push({
          x: -span * 0.5 + c * step,
          z: -span * 0.5 + r * step,
        });
      }
    }

    // Independent modular LiDAR telemetry columns group (stacks over ANY base!)
    this.lidarOverlayGroup = new THREE.Group();
    this.lidarOverlayGroup.add(this.lidarColumns);
    this.scene.add(this.lidarOverlayGroup);

    // Independent modular Contour + NATO grid overlay mesh (stacks over Nordic / SAR)
    const overlayGeo = new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE, 96, 96);
    overlayGeo.rotateX(-Math.PI / 2);
    this.contourOverlayMesh = new THREE.Mesh(overlayGeo, createContourOverlayMaterial(this.uniforms));
    this.contourOverlayMesh.renderOrder = 1;
    this.scene.add(this.contourOverlayMesh);

    // Independent modular radial SAR radar pulse overlay mesh (stacks over Tactical / Nordic)
    const pulseGeo = new THREE.PlaneGeometry(TERRAIN_SLAB_SIZE, TERRAIN_SLAB_SIZE, 72, 72);
    pulseGeo.rotateX(-Math.PI / 2);
    this.pulseOverlayMesh = new THREE.Mesh(pulseGeo, createRadarPulseOverlayMaterial(this.uniforms));
    this.pulseOverlayMesh.renderOrder = 2;
    this.scene.add(this.pulseOverlayMesh);

    this.scene.add(this.cubesGroup);
  }

  private buildArrowGuide(): void {
    const arcGeo = new THREE.BufferGeometry().setFromPoints(
      new Array(32).fill(null).map(() => new THREE.Vector3())
    );
    const arcMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.sceneState.connector.accentColor),
      transparent: true,
      opacity: 0.35,
    });
    this.arcLine = new THREE.Line(arcGeo, arcMat);
    this.scene.add(this.arcLine);

    const shape = new THREE.Shape();
    shape.moveTo(-0.026, -0.022);
    shape.lineTo(0.0, -0.022);
    shape.lineTo(0.026, 0.0);
    shape.lineTo(0.0, 0.022);
    shape.lineTo(-0.026, 0.022);
    shape.lineTo(0.002, 0.0);
    shape.closePath();

    const chevGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false });
    chevGeo.rotateY(Math.PI / 2);
    chevGeo.center();

    const chevMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.sceneState.connector.accentColor),
      transparent: true,
      opacity: 0.9,
    });
    this.chevronMesh = new THREE.InstancedMesh(chevGeo, chevMat, CHEVRON_COUNT);
    this.chevronMesh.frustumCulled = false;
    this.scene.add(this.chevronMesh);
  }

  private buildLayeredClouds(): void {
    const rng = mulberry32(4242);
    const count = 26;
    const cloudGeo = new THREE.SphereGeometry(0.18, 12, 8);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0x7da4cc,
      transparent: true,
      opacity: 0.036,
      depthWrite: false,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, count);
    this.cloudMesh.frustumCulled = false;
    this.cloudMeta = [];

    for (let i = 0; i < count; i++) {
      const upper = i >= 14;
      const x = (rng() - 0.5) * 3.6;
      const z = (rng() - 0.5) * 3.4;
      const pushedX = Math.abs(x) < 0.52 && Math.abs(z) < 0.52 ? x + Math.sign(x || 1) * 0.65 : x;
      const y = upper ? 1.24 + rng() * 0.18 : 0.96 + rng() * 0.16;
      const sx = 1.65 + rng() * 1.9;
      const sy = 0.09 + rng() * 0.08;
      const sz = 0.85 + rng() * 1.05;
      this.cloudMeta.push({
        x: pushedX,
        y,
        z,
        sx,
        sy,
        sz,
        speed: upper ? 0.018 + rng() * 0.012 : 0.010 + rng() * 0.010,
        rotY: rng() * Math.PI,
      });
    }
    this.scene.add(this.cloudMesh);
  }

  private buildSamDomesAndCorridors(): void {
    // 1. Tactical SAM Engagement Domes (Fresnel crimson hemisphere + ground exclusion rings)
    this.samGroup = new THREE.Group();
    this.samScanRings = [];
    const domeShader = /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        vLocalPos = position;
        gl_Position = projectionMatrix * mvPos;
      }
    `;
    const domeFrag = /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPos))), 2.2);
        float band = (1.0 - smoothstep(0.0, 0.035, abs(fract(vLocalPos.y * 12.0) - 0.5))) * 0.25;
        float rimFade = smoothstep(0.0, 0.14, vLocalPos.y + 0.02);
        float alpha = (0.045 + fresnel * 0.34 + band * 0.35) * rimFade;
        gl_FragColor = vec4(uColor, alpha);
      }
    `;

    for (const site of DEFAULT_SAM_SITES) {
      const siteGroup = new THREE.Group();
      const baseElev = estimateTerrainElevation(site.x, site.z, this.sceneState.terrainAmplitude, 0);
      siteGroup.position.set(site.x, baseElev - 0.01, site.z);

      const hemiGeo = new THREE.SphereGeometry(site.radius, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const hemiMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color('#ef4444') } },
        vertexShader: domeShader,
        fragmentShader: domeFrag,
      });
      const hemi = new THREE.Mesh(hemiGeo, hemiMat);
      siteGroup.add(hemi);

      // Ground exclusion rings raised slightly above steep ridge contours for clean readability
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(site.radius - 0.010, site.radius, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      outerRing.position.y = 0.055;
      siteGroup.add(outerRing);

      // Rotating radar sweep bar inside SAM ring
      const scanArm = new THREE.Mesh(
        new THREE.RingGeometry(0.02, site.radius * 0.98, 24, 1, 0, 0.42).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      scanArm.position.y = 0.059;
      siteGroup.add(scanArm);
      this.samScanRings.push(scanArm);

      // Crisp SAM launcher pedestal marker
      const emitter = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.018, 0),
        new THREE.MeshBasicMaterial({ color: 0xf87171 })
      );
      emitter.position.y = 0.064;
      siteGroup.add(emitter);

      this.samGroup.add(siteGroup);
    }
    this.scene.add(this.samGroup);

    // 2. Elevated Tactical Airspace Corridors (sleek low-profile deck rails, no vertical boxy ends)
    this.corridorGroup = new THREE.Group();
    const lanes: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      [new THREE.Vector3(RECOVERY_POINT.x, 0.36, RECOVERY_POINT.z), new THREE.Vector3(-0.34, 0.34, -0.26), 0x22d3ee],
      [new THREE.Vector3(-0.34, 0.34, -0.26), new THREE.Vector3(0.18, 0.36, -0.18), 0x22d3ee],
      [new THREE.Vector3(0.18, 0.36, -0.18), new THREE.Vector3(0.58, 0.38, 0.28), 0x38bdf8],
      [new THREE.Vector3(-0.34, 0.34, -0.26), new THREE.Vector3(-0.18, 0.32, 0.42), 0x38bdf8],
    ];
    for (const [a, b, color] of lanes) {
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.036);
      const pts = [
        a.clone().add(perp), b.clone().add(perp),
        a.clone().sub(perp), b.clone().sub(perp),
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      this.corridorGroup.add(new THREE.LineSegments(lineGeo, lineMat));
    }

    // Subtle Recovery RTB Pad Marker at RECOVERY_POINT
    const rtbBaseY = estimateTerrainElevation(RECOVERY_POINT.x, RECOVERY_POINT.z, this.sceneState.terrainAmplitude, 0);
    const rtbRing = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.068, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    rtbRing.position.set(RECOVERY_POINT.x, rtbBaseY + 0.025, RECOVERY_POINT.z);
    const rtbStem = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(RECOVERY_POINT.x, rtbBaseY + 0.02, RECOVERY_POINT.z),
        new THREE.Vector3(RECOVERY_POINT.x, RECOVERY_POINT.y, RECOVERY_POINT.z),
      ]),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    this.corridorGroup.add(rtbRing, rtbStem);
    this.scene.add(this.corridorGroup);

    // 3. Multi-Waypoint Patrol Route Lines & Diamond Markers
    const maxRouteVerts = 6 * MAX_ROUTE_WAYPOINTS * 4;
    const rtGeo = new THREE.BufferGeometry();
    rtGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(maxRouteVerts * 3), 3));
    this.routeLines = new THREE.LineSegments(
      rtGeo,
      new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78 })
    );
    this.routeLines.frustumCulled = false;
    this.scene.add(this.routeLines);

    this.routeWpInstanced = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.017, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      6 * MAX_ROUTE_WAYPOINTS
    );
    this.routeWpInstanced.frustumCulled = false;
    this.scene.add(this.routeWpInstanced);
  }

  private buildTacticalAirspace(): void {
    this.tacticalGroup = new THREE.Group();
    this.scene.add(this.tacticalGroup);

    // Sculpted Gripen E lead fighter
    this.gripenHandle = createGripenEModel();
    this.tacticalGroup.add(this.gripenHandle.group);

    // Sweeping ES-05 Raven AESA Radar Fan (forward-facing, soft distance-faded shader wedge)
    this.aesaCone = new THREE.Group();
    const fanLen = 0.52;
    const fanHalfAngle = 0.31; // ~35 deg beamwidth
    const fanShape = new THREE.Shape();
    fanShape.moveTo(0, 0);
    for (let i = 0; i <= 16; i++) {
      const a = -fanHalfAngle + (i / 16) * (fanHalfAngle * 2);
      fanShape.lineTo(Math.sin(a) * fanLen, Math.cos(a) * fanLen);
    }
    fanShape.closePath();
    const fanGeo = new THREE.ShapeGeometry(fanShape);
    // Lay flat on XZ pointing forward along +Z (x = side, z = forward)
    fanGeo.rotateX(Math.PI / 2);

    this.aesaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#22d3ee') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalXZ;
        void main() {
          vLocalXZ = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vLocalXZ;
        void main() {
          float dist = length(vLocalXZ) / ${fanLen.toFixed(2)};
          float fade = pow(max(0.0, 1.0 - dist), 1.65);
          float angle = abs(atan(vLocalXZ.x, max(0.001, vLocalXZ.y)));
          float edgeBoost = smoothstep(${(fanHalfAngle - 0.045).toFixed(3)}, ${fanHalfAngle.toFixed(3)}, angle) * 0.55;
          float rangeRing = (1.0 - smoothstep(0.0, 0.04, abs(fract(dist * 3.0) - 0.5))) * 0.14;
          float alpha = (0.14 + edgeBoost + rangeRing) * fade;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const fanHoriz = new THREE.Mesh(fanGeo, this.aesaMat);
    const fanVert = new THREE.Mesh(fanGeo, this.aesaMat);
    fanVert.rotation.z = Math.PI / 2;
    this.aesaCone.add(fanHoriz, fanVert);

    // Subtle crisp leading-edge radar boundary rays
    const rayPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-Math.sin(fanHalfAngle) * fanLen, 0, Math.cos(fanHalfAngle) * fanLen),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.sin(fanHalfAngle) * fanLen, 0, Math.cos(fanHalfAngle) * fanLen),
    ];
    const rayLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(rayPts),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.34, depthWrite: false })
    );
    this.aesaCone.add(rayLines);
    this.aesaCone.position.set(0, -0.004, 0.145);
    this.gripenHandle.group.add(this.aesaCone);

    // Subtle wingtip contrails (left & right)
    for (let i = 0; i < CONTRAIL_LEN; i++) {
      this.contrailPtsL.push(new THREE.Vector3(0, 0.5, 0.3));
      this.contrailPtsR.push(new THREE.Vector3(0, 0.5, 0.3));
    }
    const cMat = new THREE.LineBasicMaterial({
      color: 0xbce6ff,
      transparent: true,
      opacity: 0.38,
    });
    this.contrailL = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.contrailPtsL), cMat);
    this.contrailR = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.contrailPtsR), cMat);
    this.contrailL.frustumCulled = false;
    this.contrailR.frustumCulled = false;
    this.tacticalGroup.add(this.contrailL, this.contrailR);

    // Defensive escort shield ring orbiting Gripen E
    const shieldGeo = new THREE.RingGeometry(0.25, 0.262, 56);
    shieldGeo.rotateX(-Math.PI / 2);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.shieldRing = new THREE.Mesh(shieldGeo, shieldMat);
    this.tacticalGroup.add(this.shieldRing);

    // Direct Click-to-Vector Waypoint Beacon
    this.vectorBeaconGroup = new THREE.Group();
    const vbRing = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.072, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    const vbStem = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(0, 0.16, 0)]),
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65 })
    );
    const vbDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.025, 0),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    this.vectorBeaconGroup.add(vbRing, vbStem, vbDiamond);
    this.vectorBeaconGroup.visible = false;
    this.tacticalGroup.add(this.vectorBeaconGroup);

    // Vector guide lines from vectored drones -> waypoint beacon
    const vlGeo = new THREE.BufferGeometry();
    vlGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAX_TETHER_PAIRS * 6), 3));
    this.vectorLines = new THREE.LineSegments(
      vlGeo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 })
    );
    this.vectorLines.frustumCulled = false;
    this.tacticalGroup.add(this.vectorLines);

    // Cyan datalink tether lines (Gripen E -> ACP Wingmen)
    const dlGeo = new THREE.BufferGeometry();
    dlGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAX_TETHER_PAIRS * 6), 3));
    this.datalinkLines = new THREE.LineSegments(
      dlGeo,
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45 })
    );
    this.datalinkLines.frustumCulled = false;
    this.tacticalGroup.add(this.datalinkLines);

    // Crimson intercept lock lines (Engaged ACP -> Threat)
    const ilGeo = new THREE.BufferGeometry();
    ilGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAX_TETHER_PAIRS * 6), 3));
    this.interceptLines = new THREE.LineSegments(
      ilGeo,
      new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72 })
    );
    this.interceptLines.frustumCulled = false;
    this.tacticalGroup.add(this.interceptLines);

    // BVR Missile & Hostile Smoke Trails
    const maxSegs = 12 * MAX_TRAIL_POINTS * 6;
    const btGeo = new THREE.BufferGeometry();
    btGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(maxSegs), 3));
    this.bvrTrailLines = new THREE.LineSegments(
      btGeo,
      new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.75 })
    );
    this.bvrTrailLines.frustumCulled = false;
    this.tacticalGroup.add(this.bvrTrailLines);

    const ttGeo = new THREE.BufferGeometry();
    ttGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(maxSegs), 3));
    this.threatTrailLines = new THREE.LineSegments(
      ttGeo,
      new THREE.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.62 })
    );
    this.threatTrailLines.frustumCulled = false;
    this.tacticalGroup.add(this.threatTrailLines);

    // Instanced Chaff/Flare decoy sparks
    this.flareInstanced = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.011, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, blending: THREE.AdditiveBlending, depthWrite: false }),
      MAX_FLARES
    );
    this.flareInstanced.frustumCulled = false;
    this.tacticalGroup.add(this.flareInstanced);

    // Multi-stage explosion bursts (compact fiery core + expanding shockwave ring)
    const coreGeo = new THREE.SphereGeometry(0.036, 12, 10);
    const ringGeo = new THREE.RingGeometry(0.055, 0.068, 28).rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_FLASH_MESHES; i++) {
      const core = new THREE.Mesh(
        coreGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      core.visible = false;
      ring.visible = false;
      this.flashCores.push(core);
      this.flashRings.push(ring);
      this.tacticalGroup.add(core, ring);
    }
  }

  private drawPinSignTexture(rig: PinRig, pin: SpatialPin, active: boolean): void {
    const key = `${pin.indexLabel}|${pin.label}|${active}|${this.engineConfig.style.primaryAccent}`;
    if (rig.lastSignKey === key) return;
    rig.lastSignKey = key;

    const ctx = rig.signCanvas.getContext('2d');
    if (!ctx) return;
    const w = rig.signCanvas.width;
    const h = rig.signCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = active ? 'rgba(9, 14, 22, 0.94)' : 'rgba(8, 12, 18, 0.86)';
    ctx.fillRect(4, 14, w - 8, h - 28);
    ctx.strokeStyle = active ? this.engineConfig.style.primaryAccent : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 14, w - 8, h - 28);

    ctx.beginPath();
    ctx.arc(46, h / 2, 26, 0, Math.PI * 2);
    ctx.fillStyle = active ? this.engineConfig.style.primaryAccent : '#162030';
    ctx.fill();

    ctx.fillStyle = active ? '#060a12' : '#e6edf5';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pin.indexLabel, 46, h / 2 + 1);

    ctx.fillStyle = '#e6edf5';
    ctx.font = '500 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(pin.label.toUpperCase(), 88, h / 2 + 1);

    rig.signTex.needsUpdate = true;
  }

  private createPinRig(pin: SpatialPin): PinRig {
    const group = new THREE.Group();

    const outerGeo = new THREE.RingGeometry(0.056, 0.068, 32).rotateX(-Math.PI / 2);
    const ringOuter = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({
        color: this.engineConfig.style.primaryAccent,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const innerGeo = new THREE.RingGeometry(0.022, 0.032, 32).rotateX(-Math.PI / 2);
    const ringInner = new THREE.Mesh(
      innerGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const stem = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, pin.stemHeight, 0)]),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 })
    );

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 360;
    signCanvas.height = 104;
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.132),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    );

    group.add(ringOuter, ringInner, stem, signMesh);
    this.scene.add(group);
    return { group, ringOuter, ringInner, stem, signMesh, signCanvas, signTex, lastSignKey: '' };
  }

  private syncPinRigs(): void {
    const validIds = new Set(this.sceneState.pins.map((p) => p.id));
    for (const [id, rig] of this.pinRigs.entries()) {
      if (!validIds.has(id)) {
        this.scene.remove(rig.group);
        rig.signTex.dispose();
        rig.ringOuter.geometry.dispose();
        rig.ringInner.geometry.dispose();
        rig.stem.geometry.dispose();
        rig.signMesh.geometry.dispose();
        this.pinRigs.delete(id);
      }
    }
    for (const pin of this.sceneState.pins) {
      if (!this.pinRigs.has(pin.id)) {
        this.pinRigs.set(pin.id, this.createPinRig(pin));
      }
    }
  }

  private applySceneModeVisibility(): void {
    const layers = this.sceneState.terrainLayers;
    this.tacticalMeshGroup.visible = layers.base === 'tactical';
    this.popsGroup.visible = layers.base === 'nordic';
    this.cubesGroup.visible = layers.base === 'sar';

    this.uniforms.uShowContours.value = layers.contours ? 1.0 : 0.0;
    this.uniforms.uShowPulse.value = layers.pulse ? 1.0 : 0.0;
    this.uniforms.uStyleMix.value = 0.0;

    if (this.nordicPropsGroup) this.nordicPropsGroup.visible = layers.forests;
    if (this.lidarOverlayGroup) this.lidarOverlayGroup.visible = layers.lidar;
    if (this.contourOverlayMesh) {
      this.contourOverlayMesh.visible = layers.contours && layers.base === 'nordic';
    }
    if (this.pulseOverlayMesh) {
      this.pulseOverlayMesh.visible = layers.pulse && layers.base !== 'sar';
    }
    if (this.samGroup) this.samGroup.visible = layers.samDomes;
    if (this.corridorGroup) this.corridorGroup.visible = layers.corridors;
    if (this.cloudMesh) this.cloudMesh.visible = layers.clouds;
  }

  private updateKeyLight(azimuthNorm: number): void {
    const angle = azimuthNorm * Math.PI * 2;
    const r = 3.2;
    this.keyLight.position.set(Math.cos(angle) * r, 2.55, Math.sin(angle) * r);
  }

  // Public Tactical Commands invoked by React UI & Click-to-Vector
  public spawnDrone(): void {
    spawnWingmanDrone(this.tactical, this.sceneState.formation);
  }

  public recallDrone(): void {
    recallWingmanDrone(this.tactical);
  }

  public spawnThreat(count = 2): void {
    spawnThreatWave(this.tactical, count, this.tactical.simTime * 0.9);
  }

  public deployFlares(): void {
    deployCountermeasures(this.tactical, 6);
  }

  public vectorTo(x: number, z: number): void {
    const targetId = this.sceneState.selectedDroneId || 'ALL';
    const baseElev = estimateTerrainElevation(x, z, this.sceneState.terrainAmplitude, this.simTime);
    if (this.sceneState.routeDrawMode) {
      appendRouteWaypoint(this.tactical, targetId, x, z, Math.max(0.45, baseElev + 0.36));
    } else {
      vectorDronesToPoint(this.tactical, targetId, x, z, Math.max(0.42, baseElev + 0.34));
    }
  }

  public lockTarget(threatId: string): void {
    lockPriorityTarget(this.tactical, this.sceneState.selectedDroneId || 'ALL', threatId);
  }

  public authorizeShot(shotId: string | 'ALL'): void {
    authorizePendingShot(this.tactical, shotId);
  }

  public dismissShot(shotId: string): void {
    dismissPendingShot(this.tactical, shotId);
  }

  public clearPatrolRoutes(): void {
    clearRoutes(this.tactical, this.sceneState.selectedDroneId || 'ALL');
  }

  public forceRtb(droneId: string, reason: RtbReason = 'DAMAGE'): void {
    forceDroneRtb(this.tactical, droneId, reason);
  }

  public setReplayState(active: boolean, cursor: number): void {
    this.replayActive = active;
    this.replayCursor = Math.max(0, Math.min(1, cursor));
  }

  public assignDronePin(droneId: string, pinId: string | null): void {
    const pin = pinId ? this.sceneState.pins.find((p) => p.id === pinId) ?? null : null;
    assignDroneToPin(
      this.tactical,
      droneId,
      pin ? { id: pin.id, indexLabel: pin.indexLabel, label: pin.label, x: pin.x, z: pin.z } : null
    );
  }

  public clearPinOverrides(): void {
    clearAllPinOverrides(this.tactical);
  }

  public updateState(nextScene: SceneState, nextConfig: EngineConfig): void {
    const stepChanged = nextScene.activeStep !== this.lastStep;
    const formationChanged = nextScene.formation !== this.lastFormation;
    const viewChanged = nextScene.viewMode !== this.lastViewMode;

    this.sceneState = nextScene;
    this.engineConfig = nextConfig;
    this.lastStep = nextScene.activeStep;
    this.lastFormation = nextScene.formation;
    this.lastViewMode = nextScene.viewMode;

    if (formationChanged) {
      notifyFormationChange(this.tactical, nextScene.formation);
    }

    if (viewChanged) {
      if (nextScene.viewMode === 'c2') {
        const preset = CAMERA_PRESETS[nextScene.activeStep] ?? CAMERA_PRESETS[1];
        this.camGoalPos = new THREE.Vector3(...preset.pos);
        this.camGoalTarget = new THREE.Vector3(...preset.target);
        this.controls.enabled = true;
      } else {
        this.camGoalPos = null;
        this.camGoalTarget = null;
        this.controls.enabled = false;
        this.snapPilotCam = true;
      }
    } else if (stepChanged && nextScene.viewMode === 'c2') {
      const preset = CAMERA_PRESETS[nextScene.activeStep] ?? CAMERA_PRESETS[1];
      this.camGoalPos = new THREE.Vector3(...preset.pos);
      this.camGoalTarget = new THREE.Vector3(...preset.target);
    }

    if (this.uniforms) {
      this.uniforms.uAmplitude.value = nextScene.terrainAmplitude;
      this.uniforms.uPrimaryAccent.value.set(nextConfig.style.primaryAccent);
      this.uniforms.uSecondaryAccent.value.set(nextConfig.style.secondaryAccent);
      this.applySceneModeVisibility();
    }
    if (this.borderLine) {
      (this.borderLine.material as THREE.LineBasicMaterial).color.set(nextConfig.style.primaryAccent);
      (this.tickLines.material as THREE.LineBasicMaterial).color.set(nextConfig.style.secondaryAccent);
    }
    if (this.arcLine) {
      (this.arcLine.material as THREE.LineBasicMaterial).color.set(nextScene.connector.accentColor);
      (this.chevronMesh.material as THREE.MeshBasicMaterial).color.set(nextScene.connector.accentColor);
    }
    this.updateKeyLight(nextScene.lightAzimuth);
    this.syncPinRigs();
  }

  private getPinWorldAnchor(pin: SpatialPin, target: THREE.Vector3): THREE.Vector3 {
    const x = pin.x + pin.offsetX;
    const z = pin.z + pin.offsetZ;
    const terrainY = estimateTerrainElevation(x, z, this.sceneState.terrainAmplitude, this.simTime);
    target.set(x, terrainY + 0.02 + pin.offsetY, z);
    return target;
  }

  private writeTrailBuffer(
    lineObj: THREE.LineSegments,
    entities: Array<{ trail: Array<{ x: number; y: number; z: number }> }>
  ): void {
    const pos = lineObj.geometry.attributes.position as THREE.BufferAttribute;
    let idx = 0;
    const maxVerts = pos.count;
    for (const ent of entities) {
      const tr = ent.trail;
      for (let i = 0; i < tr.length - 1; i++) {
        if (idx + 2 > maxVerts) break;
        const a = tr[i];
        const b = tr[i + 1];
        pos.setXYZ(idx++, a.x, a.y, a.z);
        pos.setXYZ(idx++, b.x, b.y, b.z);
      }
    }
    for (let i = idx; i < maxVerts; i++) {
      pos.setXYZ(i, 0, -99, 0);
    }
    pos.needsUpdate = true;
  }

  private syncAndRenderTacticalMeshes(
    projectedTracks: ProjectedTrack[],
    miniTracks: MiniMapTrack[],
    miniRoutes: MiniMapRoute[],
    dt: number,
    replayFrame: ReplayFrame | null
  ): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const half = TERRAIN_SLAB_SIZE * 0.5;

    // 1. Sync Gripen E lead fighter + AESA sweep cone + wingtip contrails
    const g = replayFrame ? replayFrame.gripen : this.tactical.gripen;
    this.gripenHandle.group.position.set(g.position.x, g.position.y, g.position.z);
    this._euler.set(-g.pitchAngle, g.heading, g.bankAngle, 'YXZ');
    this.gripenHandle.group.rotation.copy(this._euler);
    if (this.gripenHandle.afterburner) {
      const flicker = 0.85 + Math.sin(this.simTime * 36) * 0.16;
      this.gripenHandle.afterburner.scale.set(1, 1, (0.7 + g.afterburner * 0.85) * flicker);
    }
    if (this.gripenHandle.canardL && this.gripenHandle.canardR) {
      const canardDeflect = THREE.MathUtils.clamp(-g.pitchAngle * 1.4, -0.28, 0.28)
        + Math.sin(this.simTime * 3.1) * 0.03;
      this.gripenHandle.canardL.rotation.x = canardDeflect;
      this.gripenHandle.canardR.rotation.x = canardDeflect;
    }
    if (this.gripenHandle.elevonL && this.gripenHandle.elevonR) {
      const pitchTerm = THREE.MathUtils.clamp(g.pitchAngle * 0.9, -0.22, 0.22);
      const rollTerm = THREE.MathUtils.clamp(g.bankAngle * 0.55, -0.28, 0.28);
      this.gripenHandle.elevonL.rotation.x = pitchTerm + rollTerm;
      this.gripenHandle.elevonR.rotation.x = pitchTerm - rollTerm;
    }
    if (this.gripenHandle.rudder) {
      this.gripenHandle.rudder.rotation.y = THREE.MathUtils.clamp(-g.bankAngle * 0.35, -0.28, 0.28);
    }
    if (this.gripenHandle.beacon) {
      this.gripenHandle.beacon.visible = Math.sin(this.simTime * 8.5) > 0.72;
    }
    if (this.aesaCone && this.aesaMat) {
      this.aesaCone.rotation.y = g.aesaAzimuth;
      this.aesaMat.uniforms.uColor.value.set(g.underThreat ? '#f59e0b' : '#22d3ee');
    }

    // Update wingtip contrails (aligned to IRIS-T wingtip rails)
    if (!replayFrame && this.simTime - this.lastContrailTime > 0.045) {
      this.lastContrailTime = this.simTime;
      this.gripenHandle.group.updateMatrixWorld();
      this._vecA.set(-0.138, 0.001, -0.088).applyMatrix4(this.gripenHandle.group.matrixWorld);
      this._vecB.set(0.138, 0.001, -0.088).applyMatrix4(this.gripenHandle.group.matrixWorld);
      this.contrailPtsL.pop();
      this.contrailPtsL.unshift(this._vecA.clone());
      this.contrailPtsR.pop();
      this.contrailPtsR.unshift(this._vecB.clone());
      this.contrailL.geometry.setFromPoints(this.contrailPtsL);
      this.contrailR.geometry.setFromPoints(this.contrailPtsR);
    }

    // Escort Shield Ring
    this.shieldRing.visible = this.sceneState.formation === 'escort_shield';
    if (this.shieldRing.visible) {
      this.shieldRing.position.set(g.position.x, g.position.y - 0.02, g.position.z);
      this.shieldRing.scale.setScalar(1.0 + Math.sin(this.simTime * 2.8) * 0.05);
      (this.shieldRing.material as THREE.MeshBasicMaterial).color.set(
        g.underThreat ? '#f59e0b' : '#22d3ee'
      );
    }

    // Vector Beacon
    if (!replayFrame && this.tactical.activeVectorBeacon) {
      const vb = this.tactical.activeVectorBeacon;
      this.vectorBeaconGroup.visible = true;
      this.vectorBeaconGroup.position.set(vb.x, vb.y, vb.z);
      this.vectorBeaconGroup.rotation.y = this.simTime * 1.4;
      const pulse = 1.0 + Math.sin(this.simTime * 4.2) * 0.14;
      this.vectorBeaconGroup.scale.setScalar(pulse);
    } else {
      this.vectorBeaconGroup.visible = false;
    }

    // Project Gripen E
    this._vecA.set(g.position.x, g.position.y, g.position.z).project(this.camera);
    projectedTracks.push({
      id: 'gripen-lead',
      label: 'GRIPEN-E',
      kind: 'gripen',
      screenX: (this._vecA.x * 0.5 + 0.5) * width,
      screenY: (-this._vecA.y * 0.5 + 0.5) * height,
      visible: this._vecA.z < 1 && this._vecA.z > -1,
      locked: g.underThreat,
    });
    miniTracks.push({
      id: 'gripen-lead',
      kind: 'gripen',
      u: (g.position.x + half) / TERRAIN_SLAB_SIZE,
      v: (g.position.z + half) / TERRAIN_SLAB_SIZE,
      heading: g.heading,
    });

    // 2. Sync ACP Wingmen + tethers + vector guide lines + EW jamming domes + patrol routes
    const activeDrones = replayFrame ? replayFrame.drones : this.tactical.drones;
    const activeThreats = replayFrame ? replayFrame.threats : this.tactical.threats;
    const activeMissiles = replayFrame ? replayFrame.bvrMissiles : this.tactical.bvrMissiles;
    const activeFlares = replayFrame ? replayFrame.flares : this.tactical.flares;
    const activeFlashes = replayFrame ? replayFrame.flashes : this.tactical.flashes;

    const activeDroneIds = new Set(activeDrones.map((d) => d.id));
    for (const [id, handle] of this.droneHandles.entries()) {
      if (!activeDroneIds.has(id)) {
        this.tacticalGroup.remove(handle.group);
        handle.dispose();
        this.droneHandles.delete(id);
        const jam = this.ewJamFields.get(id);
        if (jam) {
          this.tacticalGroup.remove(jam);
          jam.geometry.dispose();
          (jam.material as THREE.Material).dispose();
          this.ewJamFields.delete(id);
        }
      }
    }

    const dlPos = this.datalinkLines.geometry.attributes.position as THREE.BufferAttribute;
    const ilPos = this.interceptLines.geometry.attributes.position as THREE.BufferAttribute;
    const vlPos = this.vectorLines.geometry.attributes.position as THREE.BufferAttribute;
    let dlIdx = 0;
    let ilIdx = 0;
    let vlIdx = 0;

    for (const d of activeDrones) {
      let handle = this.droneHandles.get(d.id);
      if (!handle) {
        handle = createAcpWingmanModel();
        this.droneHandles.set(d.id, handle);
        this.tacticalGroup.add(handle.group);
      }
      handle.group.position.set(d.position.x, d.position.y, d.position.z);
      this._euler.set(0, d.heading, d.bankAngle, 'YXZ');
      handle.group.rotation.copy(this._euler);
      if (handle.afterburner) {
        const f = 0.8 + Math.sin(this.simTime * 28 + dlIdx) * 0.2;
        handle.afterburner.scale.set(1, 1, (d.status === 'INTERCEPTING' ? 1.45 : 0.88) * f);
      }
      if (handle.beacon) {
        handle.beacon.visible = Math.sin(this.simTime * 7.5 + dlIdx * 1.7) > 0.74;
      }
      if (handle.rudderL && handle.rudderR) {
        const rvDeflect = THREE.MathUtils.clamp(-d.bankAngle * 0.45, -0.32, 0.32);
        handle.rudderL.rotation.y = rvDeflect;
        handle.rudderR.rotation.y = rvDeflect;
      }
      if (handle.eoirTurret) {
        let turretYaw = Math.sin(this.simTime * 1.2 + dlIdx) * 0.45;
        if (d.linkedTargetId) {
          const thr = activeThreats.find((t) => t.id === d.linkedTargetId);
          if (thr) {
            const worldAz = Math.atan2(thr.position.x - d.position.x, thr.position.z - d.position.z);
            let rel = worldAz - d.heading;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            turretYaw = THREE.MathUtils.clamp(rel, -1.35, 1.35);
          }
        }
        handle.eoirTurret.rotation.y = turretYaw;
      }

      // Active EW Jamming Field Dome
      let jamMesh = this.ewJamFields.get(d.id);
      if (d.jammingActive) {
        if (!jamMesh) {
          jamMesh = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.18, 1),
            new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.16,
              wireframe: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          );
          this.ewJamFields.set(d.id, jamMesh);
          this.tacticalGroup.add(jamMesh);
        }
        jamMesh.visible = true;
        jamMesh.position.set(d.position.x, d.position.y, d.position.z);
        jamMesh.rotation.y = this.simTime * 1.1;
        jamMesh.scale.setScalar(1.0 + Math.sin(this.simTime * 5.2 + dlIdx) * 0.12);
      } else if (jamMesh) {
        jamMesh.visible = false;
      }

      if (dlIdx < MAX_TETHER_PAIRS) {
        dlPos.setXYZ(dlIdx * 2, g.position.x, g.position.y, g.position.z);
        dlPos.setXYZ(dlIdx * 2 + 1, d.position.x, d.position.y, d.position.z);
        dlIdx++;
      }
      if (d.linkedTargetId && ilIdx < MAX_TETHER_PAIRS) {
        const thr = activeThreats.find((t) => t.id === d.linkedTargetId);
        if (thr) {
          ilPos.setXYZ(ilIdx * 2, d.position.x, d.position.y, d.position.z);
          ilPos.setXYZ(ilIdx * 2 + 1, thr.position.x, thr.position.y, thr.position.z);
          ilIdx++;
        }
      }
      if (d.vectorWaypoint && vlIdx < MAX_TETHER_PAIRS) {
        vlPos.setXYZ(vlIdx * 2, d.position.x, d.position.y, d.position.z);
        vlPos.setXYZ(vlIdx * 2 + 1, d.vectorWaypoint.x, d.vectorWaypoint.y, d.vectorWaypoint.z);
        vlIdx++;
      }

      const fullDrone = !replayFrame ? this.tactical.drones.find((x) => x.id === d.id) : null;
      this._vecA.set(d.position.x, d.position.y, d.position.z).project(this.camera);
      projectedTracks.push({
        id: d.id,
        label: fullDrone ? fullDrone.callsign : d.id.toUpperCase(),
        kind: 'drone',
        screenX: (this._vecA.x * 0.5 + 0.5) * width,
        screenY: (-this._vecA.y * 0.5 + 0.5) * height,
        visible: this._vecA.z < 1 && this._vecA.z > -1,
        locked: d.status === 'INTERCEPTING',
        status: d.status,
      });
      miniTracks.push({
        id: d.id,
        kind: 'drone',
        u: (d.position.x + half) / TERRAIN_SLAB_SIZE,
        v: (d.position.z + half) / TERRAIN_SLAB_SIZE,
        heading: d.heading,
        locked: d.status === 'INTERCEPTING' || d.status === 'VECTORED',
      });
    }

    // Write patrol route splines & diamond markers
    const rtPos = this.routeLines.geometry.attributes.position as THREE.BufferAttribute;
    let rtIdx = 0;
    let wpIdx = 0;
    const maxWpInstances = 6 * MAX_ROUTE_WAYPOINTS;
    for (const d of this.tactical.drones) {
      if (d.assignedRoute.length === 0) continue;
      miniRoutes.push({
        droneId: d.id,
        points: d.assignedRoute.map((wp) => ({
          u: (wp.x + half) / TERRAIN_SLAB_SIZE,
          v: (wp.z + half) / TERRAIN_SLAB_SIZE,
        })),
      });
      for (let i = 0; i < d.assignedRoute.length; i++) {
        const a = d.assignedRoute[i];
        const b = d.assignedRoute[(i + 1) % d.assignedRoute.length];
        if (d.assignedRoute.length > 1 && rtIdx + 2 <= rtPos.count) {
          rtPos.setXYZ(rtIdx++, a.x, a.y, a.z);
          rtPos.setXYZ(rtIdx++, b.x, b.y, b.z);
        }
        if (wpIdx < maxWpInstances) {
          this._vecC.set(a.x, a.y, a.z);
          this._quat.identity();
          this._mat4.compose(this._vecC, this._quat, this._vecD.set(1, 1, 1));
          this.routeWpInstanced.setMatrixAt(wpIdx++, this._mat4);
        }
      }
    }
    for (let i = rtIdx; i < rtPos.count; i++) rtPos.setXYZ(i, 0, -99, 0);
    rtPos.needsUpdate = true;
    for (let i = wpIdx; i < maxWpInstances; i++) {
      this._mat4.makeScale(0, 0, 0);
      this.routeWpInstanced.setMatrixAt(i, this._mat4);
    }
    this.routeWpInstanced.instanceMatrix.needsUpdate = true;

    for (let i = dlIdx; i < MAX_TETHER_PAIRS; i++) {
      dlPos.setXYZ(i * 2, 0, -99, 0);
      dlPos.setXYZ(i * 2 + 1, 0, -99, 0);
    }
    dlPos.needsUpdate = true;
    for (let i = ilIdx; i < MAX_TETHER_PAIRS; i++) {
      ilPos.setXYZ(i * 2, 0, -99, 0);
      ilPos.setXYZ(i * 2 + 1, 0, -99, 0);
    }
    ilPos.needsUpdate = true;
    for (let i = vlIdx; i < MAX_TETHER_PAIRS; i++) {
      vlPos.setXYZ(i * 2, 0, -99, 0);
      vlPos.setXYZ(i * 2 + 1, 0, -99, 0);
    }
    vlPos.needsUpdate = true;

    // 3. Sync BVR Interceptor Missiles & Trails
    const activeMslIds = new Set(activeMissiles.map((m) => m.id));
    for (const [id, h] of this.missileHandles.entries()) {
      if (!activeMslIds.has(id)) {
        this.tacticalGroup.remove(h.group);
        h.dispose();
        this.missileHandles.delete(id);
      }
    }
    for (const m of activeMissiles) {
      let h = this.missileHandles.get(m.id);
      if (!h) {
        h = createBvrMissileModel();
        this.missileHandles.set(m.id, h);
        this.tacticalGroup.add(h.group);
      }
      h.group.position.set(m.position.x, m.position.y, m.position.z);
      this._euler.set(-m.pitch, m.heading, 0, 'YXZ');
      h.group.rotation.copy(this._euler);
    }
    this.writeTrailBuffer(this.bvrTrailLines, activeMissiles);

    // 4. Sync Hostile Threats & Trails
    const activeThreatIds = new Set(activeThreats.map((t) => t.id));
    for (const [id, handle] of this.threatHandles.entries()) {
      if (!activeThreatIds.has(id)) {
        this.tacticalGroup.remove(handle.group);
        handle.dispose();
        this.threatHandles.delete(id);
      }
    }
    for (const thr of activeThreats) {
      let handle = this.threatHandles.get(thr.id);
      if (!handle) {
        handle = createThreatModel(thr.kind);
        this.threatHandles.set(thr.id, handle);
        this.tacticalGroup.add(handle.group);
      }
      handle.group.position.set(thr.position.x, thr.position.y, thr.position.z);
      this._euler.set(0, thr.heading, 0, 'YXZ');
      handle.group.rotation.copy(this._euler);
      if (handle.afterburner) {
        handle.afterburner.scale.set(1, 1, 0.8 + Math.sin(this.simTime * 42) * 0.25);
      }

      const fullThr = !replayFrame ? this.tactical.threats.find((x) => x.id === thr.id) : null;
      this._vecA.set(thr.position.x, thr.position.y, thr.position.z).project(this.camera);
      projectedTracks.push({
        id: thr.id,
        label: thr.kind === 'missile' ? `MSL ${thr.id.toUpperCase()}` : `UAV ${thr.id.toUpperCase()}`,
        kind: thr.kind === 'missile' ? 'threat_missile' : 'threat_drone',
        screenX: (this._vecA.x * 0.5 + 0.5) * width,
        screenY: (-this._vecA.y * 0.5 + 0.5) * height,
        visible: this._vecA.z < 1 && this._vecA.z > -1,
        locked: Boolean(thr.lockedByDroneId) || this.tactical.priorityTargetId === thr.id,
        eta: thr.eta,
      });
      miniTracks.push({
        id: thr.id,
        kind: 'threat',
        u: (thr.position.x + half) / TERRAIN_SLAB_SIZE,
        v: (thr.position.z + half) / TERRAIN_SLAB_SIZE,
        heading: thr.heading,
        locked: Boolean(thr.lockedByDroneId),
        isPriority: this.tactical.priorityTargetId === thr.id,
        jammed: Boolean(fullThr?.jammed),
      });
    }
    this.writeTrailBuffer(this.threatTrailLines, activeThreats);

    // 5. Sync Chaff/Flare decoy particles
    for (let i = 0; i < MAX_FLARES; i++) {
      const fl = activeFlares[i];
      if (!fl) {
        this._mat4.makeScale(0, 0, 0);
        this.flareInstanced.setMatrixAt(i, this._mat4);
        continue;
      }
      const life = 1 - fl.age / fl.duration;
      const s = 0.5 + life * 1.1;
      this._vecC.set(fl.position.x, fl.position.y, fl.position.z);
      this._quat.identity();
      this._mat4.compose(this._vecC, this._quat, this._vecD.set(s, s, s));
      this.flareInstanced.setMatrixAt(i, this._mat4);
    }
    this.flareInstanced.instanceMatrix.needsUpdate = true;

    // 6. Sync multi-stage explosion flashes (core + shockwave ring)
    for (let i = 0; i < MAX_FLASH_MESHES; i++) {
      const core = this.flashCores[i];
      const ring = this.flashRings[i];
      const f = activeFlashes[i];
      if (!f) {
        core.visible = false;
        ring.visible = false;
        continue;
      }
      const p = f.age / f.duration;
      core.visible = true;
      core.position.set(f.position.x, f.position.y, f.position.z);
      core.scale.setScalar(0.5 + p * 2.4);
      const cMat = core.material as THREE.MeshBasicMaterial;
      cMat.color.set(f.color);
      cMat.opacity = Math.max(0, 1 - p * 1.15);

      ring.visible = true;
      ring.position.set(f.position.x, f.position.y, f.position.z);
      ring.scale.setScalar(0.8 + p * 4.2);
      const rMat = ring.material as THREE.MeshBasicMaterial;
      rMat.opacity = Math.max(0, (1 - p) * 0.9);
    }

    // 7. Update secondary EO/IR Targeting Camera turret (mounted on selected ACP)
    const camDrone =
      (this.sceneState.selectedDroneId !== 'ALL'
        ? activeDrones.find((d) => d.id === this.sceneState.selectedDroneId)
        : null) ?? activeDrones[0];
    if (camDrone) {
      const fullCamDrone = this.tactical.drones.find((x) => x.id === camDrone.id);
      this.eoirCallsign = fullCamDrone?.callsign ?? camDrone.id.toUpperCase();
      const sinD = Math.sin(camDrone.heading);
      const cosD = Math.cos(camDrone.heading);
      this.eoirCam.position.set(
        camDrone.position.x - sinD * 0.08,
        camDrone.position.y + 0.055,
        camDrone.position.z - cosD * 0.08
      );
      const targetThreat =
        (camDrone.linkedTargetId
          ? activeThreats.find((t) => t.id === camDrone.linkedTargetId)
          : null) ??
        (this.tactical.priorityTargetId
          ? activeThreats.find((t) => t.id === this.tactical.priorityTargetId)
          : null) ??
        activeThreats[0];

      if (targetThreat) {
        this.eoirCam.lookAt(targetThreat.position.x, targetThreat.position.y, targetThreat.position.z);
        this.eoirTargetLabel = `TRK ${targetThreat.id.toUpperCase()}`;
        this.eoirRangeNm = Number(
          (
            Math.hypot(
              targetThreat.position.x - camDrone.position.x,
              targetThreat.position.z - camDrone.position.z
            ) * 18.5
          ).toFixed(1)
        );
      } else if (camDrone.vectorWaypoint) {
        this.eoirCam.lookAt(camDrone.vectorWaypoint.x, camDrone.vectorWaypoint.y - 0.1, camDrone.vectorWaypoint.z);
        this.eoirTargetLabel = 'VEC WP';
        this.eoirRangeNm = Number(
          (
            Math.hypot(
              camDrone.vectorWaypoint.x - camDrone.position.x,
              camDrone.vectorWaypoint.z - camDrone.position.z
            ) * 18.5
          ).toFixed(1)
        );
      } else {
        this.eoirCam.lookAt(
          camDrone.position.x + sinD * 0.72,
          Math.max(0.05, camDrone.position.y - 0.22),
          camDrone.position.z + cosD * 0.72
        );
        this.eoirTargetLabel = 'GRIPEN ESCORT';
        this.eoirRangeNm = Number(
          (
            Math.hypot(g.position.x - camDrone.position.x, g.position.z - camDrone.position.z) * 18.5
          ).toFixed(1)
        );
      }
    }

    // 8. Pilot HUD chase camera (low, tight wingman-formation framing)
    if (this.sceneState.viewMode === 'pilot') {
      const sinH = Math.sin(g.heading);
      const cosH = Math.cos(g.heading);
      this._vecB.set(
        g.position.x - sinH * 0.62,
        g.position.y + 0.21,
        g.position.z - cosH * 0.62
      );
      this._camTarget.set(
        g.position.x + sinH * 0.9,
        Math.max(0.08, g.position.y + Math.sin(g.pitchAngle) * 0.2 - 0.04),
        g.position.z + cosH * 0.9
      );
      if (this.snapPilotCam) {
        this.camera.position.copy(this._vecB);
        this.snapPilotCam = false;
      } else {
        const k = 1 - Math.exp(-8.5 * dt);
        this.camera.position.lerp(this._vecB, k);
      }
      this.camera.lookAt(this._camTarget);
    }
  }

  private updateSpatialElements(projectedPins: ProjectedPin[], miniPins: EngineTelemetry['miniMapPins']): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const half = TERRAIN_SLAB_SIZE * 0.5;

    for (const pin of this.sceneState.pins) {
      const rig = this.pinRigs.get(pin.id);
      if (!rig) continue;
      const isActive = pin.id === this.sceneState.activePinId;

      this.getPinWorldAnchor(pin, this._vecA);
      rig.group.position.copy(this._vecA);

      rig.ringOuter.visible = pin.showGroundRing;
      rig.ringInner.visible = pin.showGroundRing;
      (rig.ringOuter.material as THREE.MeshBasicMaterial).color.set(
        isActive ? this.engineConfig.style.primaryAccent : '#ffffff'
      );
      (rig.ringOuter.material as THREE.MeshBasicMaterial).opacity = isActive ? 0.92 : 0.42;
      const pulseScale = isActive ? 1.0 + Math.sin(this.simTime * 3.5) * 0.12 : 1.0;
      rig.ringOuter.scale.setScalar(pulseScale * pin.scale);
      rig.ringInner.scale.setScalar(pin.scale);

      const stemAttr = rig.stem.geometry.attributes.position as THREE.BufferAttribute;
      stemAttr.setXYZ(1, 0, pin.stemHeight, 0);
      stemAttr.needsUpdate = true;

      if (pin.orientation === 'object_locked') {
        rig.signMesh.visible = true;
        rig.signMesh.position.set(0, pin.stemHeight + 0.075 * pin.scale, 0);
        rig.signMesh.rotation.set(0, 0, 0);
        rig.signMesh.scale.setScalar(pin.scale);
        this.drawPinSignTexture(rig, pin, isActive);
      } else {
        rig.signMesh.visible = false;
      }

      this._vecB.set(this._vecA.x, this._vecA.y + pin.stemHeight, this._vecA.z);
      const dist = this.camera.position.distanceTo(this._vecB);
      this._vecC.copy(this._vecA).project(this.camera);
      this._vecD.copy(this._vecB).project(this.camera);

      const inFront = this._vecD.z < 1 && this._vecD.z > -1;
      projectedPins.push({
        id: pin.id,
        indexLabel: pin.indexLabel,
        label: pin.label,
        orientation: pin.orientation,
        scale: pin.scale,
        screenX: (this._vecD.x * 0.5 + 0.5) * width,
        screenY: (-this._vecD.y * 0.5 + 0.5) * height,
        anchorX: (this._vecC.x * 0.5 + 0.5) * width,
        anchorY: (-this._vecC.y * 0.5 + 0.5) * height,
        visible: inFront,
        distance: dist,
      });

      miniPins.push({
        id: pin.id,
        label: pin.indexLabel,
        u: (this._vecA.x + half) / TERRAIN_SLAB_SIZE,
        v: (this._vecA.z + half) / TERRAIN_SLAB_SIZE,
        active: isActive,
      });
    }

    const conn = this.sceneState.connector;
    const pinA = this.sceneState.pins.find((p) => p.id === conn.targetA);
    const pinB = this.sceneState.pins.find((p) => p.id === conn.targetB);
    const showConn = Boolean(conn.visible && pinA && pinB && pinA.id !== pinB.id);
    this.arcLine.visible = showConn;
    this.chevronMesh.visible = showConn;

    if (showConn && pinA && pinB) {
      this.getPinWorldAnchor(pinA, this._vecA);
      this.getPinWorldAnchor(pinB, this._vecB);

      const arcPos = this.arcLine.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 32; i++) {
        const pt = sampleArcPoint(
          this._vecA.x,
          this._vecA.y + 0.08,
          this._vecA.z,
          this._vecB.x,
          this._vecB.y + 0.08,
          this._vecB.z,
          conn.arcHeight + 0.05,
          i / 31
        );
        arcPos.setXYZ(i, pt.x, pt.y, pt.z);
      }
      arcPos.needsUpdate = true;

      const spacing = Math.max(0.06, Math.min(0.28, conn.chevronSpacing));
      const activeCount = Math.min(CHEVRON_COUNT, Math.max(3, Math.floor(1 / spacing)));
      const offset = (this.simTime * conn.flowSpeed * 0.35) % 1;

      for (let i = 0; i < CHEVRON_COUNT; i++) {
        if (i >= activeCount) {
          this._mat4.makeScale(0, 0, 0);
          this.chevronMesh.setMatrixAt(i, this._mat4);
          continue;
        }
        const t = (i / activeCount + offset) % 1;
        const tNext = Math.min(1, t + 0.03);
        const p = sampleArcPoint(
          this._vecA.x, this._vecA.y + 0.08, this._vecA.z,
          this._vecB.x, this._vecB.y + 0.08, this._vecB.z,
          conn.arcHeight + 0.05, t
        );
        const pNext = sampleArcPoint(
          this._vecA.x, this._vecA.y + 0.08, this._vecA.z,
          this._vecB.x, this._vecB.y + 0.08, this._vecB.z,
          conn.arcHeight + 0.05, tNext
        );

        this._vecC.set(p.x, p.y, p.z);
        this._vecD.set(pNext.x - p.x, pNext.y - p.y, pNext.z - p.z).normalize();
        if (this._vecD.lengthSq() < 0.001) this._vecD.copy(this._forward);
        this._quat.setFromUnitVectors(this._forward, this._vecD);
        const s = 0.5 + 0.55 * Math.sin(t * Math.PI);
        this._mat4.compose(this._vecC, this._quat, this._vecD.set(s, s, s));
        this.chevronMesh.setMatrixAt(i, this._mat4);
      }
      this.chevronMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public renderFrame(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);

    if (this.engineConfig.outputMode === 'ui_only') {
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
      return;
    }

    this.renderer.setClearColor(0x060a12, 1);
    this.renderer.clear(true, true, true);
    this.renderer.render(this.scene, this.camera);

    // Live Dual-Mode WAD MFD PiP inset (Top-Down BVR Ortho Radar OR EO/IR Wingman Turret)
    if (this.engineConfig.outputMode === 'composite') {
      const rect = this.miniMapRectGetter();
      if (rect && rect.width > 24 && rect.height > 24) {
        const canvasRect = this.renderer.domElement.getBoundingClientRect();
        const x = Math.round(rect.left - canvasRect.left);
        const y = Math.round(canvasRect.bottom - rect.bottom);
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);

        if (w > 10 && h > 10) {
          const prevFog = this.scene.fog;
          const isEoir = this.sceneState.mfdMode === 'eoir';
          if (isEoir) {
            this.eoirCam.aspect = w / h;
            this.eoirCam.updateProjectionMatrix();
          } else {
            this.scene.fog = null;
          }
          this.renderer.setScissorTest(true);
          this.renderer.setScissor(x, y, w, h);
          this.renderer.setViewport(x, y, w, h);
          this.renderer.setClearColor(isEoir ? 0x05110e : 0x060b14, 1);
          this.renderer.clear(true, true, true);
          this.renderer.render(this.scene, isEoir ? this.eoirCam : this.orthoCam);
          this.renderer.setScissorTest(false);
          this.scene.fog = prevFog;
        }
      }
    }
  }

  public exportPngDataUrl(): string {
    this.renderFrame();
    return this.renderer.domElement.toDataURL('image/png');
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObject(this.hoverPlane, false);
    if (hits.length > 0) {
      this.hoverXZ.set(hits[0].point.x, hits[0].point.z);
      this.hoverTargetStrength = 1.0;
    } else {
      this.hoverTargetStrength = 0.0;
    }
  };

  private onPointerLeave = (): void => {
    this.hoverTargetStrength = 0;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button !== 0 || this.sceneState.viewMode !== 'c2') return;
    // Ignore orbit camera drags (> 6px movement)
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const hits = this._raycaster.intersectObject(this.hoverPlane, false);
    if (hits.length > 0) {
      const pt = hits[0].point;

      // 1. Prioritize clicking near an active threat to lock it
      let nearThreat: { id: string; d: number } | null = null;
      for (const thr of this.tactical.threats) {
        const d = Math.hypot(pt.x - thr.position.x, pt.z - thr.position.z);
        if (d < 0.22 && (!nearThreat || d < nearThreat.d)) {
          nearThreat = { id: thr.id, d };
        }
      }
      if (nearThreat && !this.sceneState.routeDrawMode) {
        this.lockTarget(nearThreat.id);
        return;
      }

      // 2. If drawing patrol route, append waypoint directly on terrain
      if (this.sceneState.routeDrawMode) {
        this.vectorTo(pt.x, pt.z);
        return;
      }

      // 3. Check spatial pin selection
      let nearestPin: { id: string; d: number } | null = null;
      for (const pin of this.sceneState.pins) {
        const d = Math.hypot(pt.x - (pin.x + pin.offsetX), pt.z - (pin.z + pin.offsetZ));
        if (d < 0.13 && (!nearestPin || d < nearestPin.d)) {
          nearestPin = { id: pin.id, d };
        }
      }
      if (nearestPin) {
        this.callbacks.onPinSelect(nearestPin.id);
      } else {
        // 4. Direct click-to-vector selected ACP wingman (or swarm)
        this.vectorTo(pt.x, pt.z);
      }
    }
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private attachEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('webglcontextlost', this.onContextLost);
    el.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('resize', this.onResize);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameMs) * 0.001));
    this.lastFrameMs = now;

    if (this.sceneState.autoPulse && !this.replayActive) {
      this.simTime += dt * this.sceneState.noiseSpeed;
    }

    const replayFrame = this.replayActive ? sampleReplayFrame(this.tactical, this.replayCursor) : null;

    if (!this.replayActive) {
      stepTacticalSim(
        this.tactical,
        {
          formation: this.sceneState.formation,
          roeMode: this.sceneState.roeMode,
          activeStep: this.sceneState.activeStep,
          autoPulse: this.sceneState.autoPulse,
          pins: this.sceneState.pins.map((p) => ({
            id: p.id,
            indexLabel: p.indexLabel,
            label: p.label,
            x: p.x + p.offsetX,
            z: p.z + p.offsetZ,
          })),
          activePinId: this.sceneState.activePinId,
        },
        dt
      );
      const audioEvents = drainAudioEvents(this.tactical);
      if (audioEvents.length > 0) {
        this.callbacks.onAudioEvents(audioEvents);
      }
    }

    // Animate layered clouds & SAM radar sweep rings
    if (this.cloudMesh && this.cloudMeta.length > 0) {
      for (let i = 0; i < this.cloudMeta.length; i++) {
        const cm = this.cloudMeta[i];
        const driftedX = ((cm.x + this.simTime * cm.speed + 1.8) % 3.6) - 1.8;
        this._vecC.set(driftedX, cm.y, cm.z);
        this._euler.set(0, cm.rotY, 0);
        this._quat.setFromEuler(this._euler);
        this._mat4.compose(this._vecC, this._quat, this._vecD.set(cm.sx, cm.sy, cm.sz));
        this.cloudMesh.setMatrixAt(i, this._mat4);
      }
      this.cloudMesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < this.samScanRings.length; i++) {
      this.samScanRings[i].rotation.y = this.simTime * (1.2 + i * 0.35);
    }
    if (this.samGroup) {
      this.samGroup.visible = this.sceneState.terrainLayers.samDomes;
    }
    if (this.corridorGroup) {
      this.corridorGroup.visible = this.sceneState.terrainLayers.corridors;
    }
    if (this.cloudMesh) {
      this.cloudMesh.visible = this.sceneState.terrainLayers.clouds;
    }

    this.fpsFrames += 1;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.45) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.sceneState.viewMode === 'c2') {
      if (this.camGoalPos && this.camGoalTarget) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, 4.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, 4.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, 4.5, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, 4.5, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, 4.5, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, 4.5, dt);
        if (this.camera.position.distanceTo(this.camGoalPos) < 0.015) {
          this.camGoalPos = null;
          this.camGoalTarget = null;
        }
      }
      this.controls.update();
    }

    this.hoverStrength = THREE.MathUtils.damp(this.hoverStrength, this.hoverTargetStrength, 6.0, dt);
    this.uniforms.uTime.value = this.simTime;
    this.uniforms.uHoverXZ.value.copy(this.hoverXZ);
    this.uniforms.uHoverStrength.value = this.hoverStrength;

    if (this.nordicPropsGroup?.visible && this.nordicTreesLow && this.nordicTreesHigh) {
      const amp = this.sceneState.terrainAmplitude;
      const t = this.simTime;
      for (let i = 0; i < this.nordicTreeCoords.length; i++) {
        const tc = this.nordicTreeCoords[i];
        const h = estimateTerrainElevation(tc.x, tc.z, amp, t);
        const visibleScale =
          this.sceneState.terrainLayers.base === 'nordic' && h <= -0.018 ? 0.0001 : tc.scale;
        this._tempPos.set(tc.x, h - 0.002, tc.z);
        this._tempQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tc.rotY);
        this._tempScale.setScalar(visibleScale);
        this._tempMat.compose(this._tempPos, this._tempQuat, this._tempScale);
        this.nordicTreesLow.setMatrixAt(i, this._tempMat);
        this.nordicTreesHigh.setMatrixAt(i, this._tempMat);
      }
      this.nordicTreesLow.instanceMatrix.needsUpdate = true;
      this.nordicTreesHigh.instanceMatrix.needsUpdate = true;

      if (this.nordicBunkerGroup) {
        const by = Math.max(-0.018, estimateTerrainElevation(this.nordicBunkerAnchor.x, this.nordicBunkerAnchor.z, amp, t));
        this.nordicBunkerGroup.position.set(this.nordicBunkerAnchor.x, by, this.nordicBunkerAnchor.z);
      }
      if (this.nordicRelayDish && this.nordicRelayDish.parent) {
        const ry = Math.max(-0.018, estimateTerrainElevation(this.nordicRelayAnchor.x, this.nordicRelayAnchor.z, amp, t));
        this.nordicRelayDish.parent.position.set(this.nordicRelayAnchor.x, ry, this.nordicRelayAnchor.z);
        this.nordicRelayDish.rotation.y = this.simTime * 1.4;
      }
      if (this.nordicRelayBeacon) {
        this.nordicRelayBeacon.visible = Math.sin(this.simTime * 5.6) > 0.25;
      }
    }

    if (this.lidarOverlayGroup?.visible && this.lidarColumns) {
      const amp = this.sceneState.terrainAmplitude;
      const t = this.simTime;
      const pulseEnabled = this.sceneState.terrainLayers.pulse;
      const pulseR = ((t * 0.24) % 1 + 1) % 1 * 1.35;
      const baseFloor = -0.185;
      for (let i = 0; i < this.lidarCoords.length; i++) {
        const lc = this.lidarCoords[i];
        const h = estimateTerrainElevation(lc.x, lc.z, amp, t);
        const colH = Math.max(0.012, h - baseFloor + 0.014);
        this._tempPos.set(lc.x, baseFloor, lc.z);
        this._tempQuat.identity();
        this._tempScale.set(1, colH, 1);
        this._tempMat.compose(this._tempPos, this._tempQuat, this._tempScale);
        this.lidarColumns.setMatrixAt(i, this._tempMat);

        const normH = THREE.MathUtils.clamp((h + 0.08) / Math.max(0.08, amp * 1.1), 0, 1);
        const dRing = Math.abs(Math.hypot(lc.x, lc.z) - pulseR);
        const pulse = pulseEnabled && dRing < 0.065 ? (1 - dRing / 0.065) * 0.55 : 0;
        if (normH > 0.72) {
          this._tempColor.setRGB(0.54 + pulse * 0.35, 0.24 + pulse * 0.28, 0.025 + pulse * 0.14);
        } else if (normH > 0.36) {
          this._tempColor.setRGB(0.02 + pulse * 0.25, 0.26 + pulse * 0.42, 0.42 + pulse * 0.38);
        } else {
          this._tempColor.setRGB(0.012 + pulse * 0.20, 0.075 + pulse * 0.32, 0.18 + pulse * 0.40);
        }
        this.lidarColumns.setColorAt(i, this._tempColor);
      }
      this.lidarColumns.instanceMatrix.needsUpdate = true;
      if (this.lidarColumns.instanceColor) this.lidarColumns.instanceColor.needsUpdate = true;
    }

    const projectedPins: ProjectedPin[] = [];
    const projectedTracks: ProjectedTrack[] = [];
    const miniPins: EngineTelemetry['miniMapPins'] = [];
    const miniTracks: MiniMapTrack[] = [];
    const miniRoutes: MiniMapRoute[] = [];
    this.updateSpatialElements(projectedPins, miniPins);
    this.syncAndRenderTacticalMeshes(projectedTracks, miniTracks, miniRoutes, dt, replayFrame);

    this.renderFrame();

    if (now - this.lastTelemetryMs > 70) {
      this.lastTelemetryMs = now;
      const activity = Math.min(
        1,
        Math.max(
          0.14,
          0.35 +
            Math.abs(Math.sin(this.simTime * 1.9)) * 0.28 +
            this.sceneState.terrainAmplitude * 0.55 +
            this.tactical.threats.length * 0.18 +
            this.tactical.bvrMissiles.length * 0.12
        )
      );
      this.callbacks.onTelemetry({
        fps: this.fps,
        pointCount:
          12769 +
          (this.sceneState.terrainLayers.forests ? this.nordicTreeCoords.length : 0) +
          (this.sceneState.terrainLayers.lidar ? LIDAR_COLUMN_COUNT : 0),
        activity,
        projectedPins,
        projectedTracks,
        miniMapPins: miniPins,
        miniMapTracks: miniTracks,
        miniMapRoutes: miniRoutes,
        eoirTargetLabel: this.eoirTargetLabel,
        eoirRangeNm: this.eoirRangeNm,
        eoirCallsign: this.eoirCallsign,
        tactical: buildTacticalHudSnapshot(this.tactical),
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const el = this.renderer?.domElement;
    if (el) {
      el.removeEventListener('pointermove', this.onPointerMove);
      el.removeEventListener('pointerleave', this.onPointerLeave);
      el.removeEventListener('pointerdown', this.onPointerDown);
      el.removeEventListener('pointerup', this.onPointerUp);
      el.removeEventListener('webglcontextlost', this.onContextLost);
      el.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
    window.removeEventListener('resize', this.onResize);

    for (const rig of this.pinRigs.values()) rig.signTex.dispose();
    this.gripenHandle?.dispose();
    for (const h of this.droneHandles.values()) h.dispose();
    for (const h of this.missileHandles.values()) h.dispose();
    for (const h of this.threatHandles.values()) h.dispose();
    for (const jam of this.ewJamFields.values()) {
      jam.geometry.dispose();
      (jam.material as THREE.Material).dispose();
    }
    this.ewJamFields.clear();
    this.cloudMesh?.geometry.dispose();
    this.routeLines?.geometry.dispose();
    this.routeWpInstanced?.geometry.dispose();
    this.terrainMesh?.geometry.dispose();
    this.nordicMesh?.geometry.dispose();
    this.nordicTreesLow?.geometry.dispose();
    this.nordicTreesHigh?.geometry.dispose();
    this.sarMesh?.geometry.dispose();
    this.lidarColumns?.geometry.dispose();
    this.contourOverlayMesh?.geometry.dispose();
    (this.contourOverlayMesh?.material as THREE.Material | undefined)?.dispose();
    this.pulseOverlayMesh?.geometry.dispose();
    (this.pulseOverlayMesh?.material as THREE.Material | undefined)?.dispose();
    this.borderLine?.geometry.dispose();
    this.tickLines?.geometry.dispose();
    this.arcLine?.geometry.dispose();
    this.chevronMesh?.geometry.dispose();
    this.hoverPlane?.geometry.dispose();
    this.controls?.dispose();
    this.scene?.environment?.dispose();
    this.renderer?.dispose();
    if (el && el.parentNode === this.container) {
      this.container.removeChild(el);
    }
  }
}
