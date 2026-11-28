import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ActiveEventBanner,
  BuildPieceType,
  GameHudState,
  IslandDistanceInfo,
  NetworkVesselState,
  PendingSinkingChoice,
  PlacedBuildPiece,
  RemotePlayerState,
  SinkingStyle,
  UnexpectedEventType,
  VESSEL_CATALOG,
  VesselId,
  VesselSpec,
} from '../types/game';
import { TropicalAudio } from './audio';
import {
  findNearestWaterSpawn,
  getGroundHeightAt,
  getNearestIsland,
  ISLANDS,
  SEA_LEVEL,
} from './islands';
import {
  createBuildPieceModel,
  createExplorerModel,
  createIcebergModel,
  createIslandLandmark,
  createNameplateSprite,
  createSeaMineModel,
  createTornadoModel,
  createTsunamiWaveModel,
  createUnderwaterRockModel,
  createVesselModel,
  ExplorerRig,
  TornadoRig,
  TsunamiRig,
  VesselVisualRig,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';

type HazardType = 'iceberg' | 'mine' | 'rock';

interface SeaHazard {
  id: string;
  type: HazardType;
  x: number;
  z: number;
  radius: number;
  baseY: number;
  phase: number;
  mesh: THREE.Group;
}

interface ExplosionFlash {
  mesh: THREE.Mesh;
  age: number;
}

interface SpawnedVessel {
  instanceId: string;
  spec: VesselSpec;
  ownerId: string;
  x: number;
  z: number;
  yaw: number;
  prevX: number;
  prevZ: number;
  prevYaw: number;
  speed: number;
  turnVel: number;
  hull: number;
  sinking: boolean;
  sinkTimer: number;
  sinkingStyle: SinkingStyle | null;
  awaitingSinkChoice: boolean;
  sinkCause: string;
  hitCooldownUntil: number;
  visual: VesselVisualRig;
  remoteTargetX?: number;
  remoteTargetZ?: number;
  remoteTargetYaw?: number;
  remoteLastSyncAt?: number;
  splitBowGroup?: THREE.Group;
  splitSternGroup?: THREE.Group;
  bowClipPlane?: THREE.Plane;
  sternClipPlane?: THREE.Plane;
  splitMaterials?: THREE.Material[];
  sinkingFunnelTargets?: Array<THREE.Object3D | null>;
  fallenFunnels?: boolean[];
}

interface RemotePlayerAvatar {
  info: RemotePlayerState;
  rig: ExplorerRig;
  sprite: THREE.Sprite;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  walkPhase: number;
}

export interface MultiplayerEngineBridge {
  onLocalPlayerState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    activeVesselInstanceId: string | null;
    isSailing: boolean;
  }) => void;
  onLocalVesselSpawn: (vessel: NetworkVesselState) => void;
  onLocalVesselUpdate: (vessel: {
    instanceId: string;
    x: number;
    z: number;
    yaw: number;
    speed: number;
    hull: number;
  }) => void;
  onLocalVesselSinkStart: (payload: {
    instanceId: string;
    awaitingSinkChoice: boolean;
    sinkingStyle: SinkingStyle | null;
    sinkCause: string;
  }) => void;
  onLocalVesselSinkStyle: (instanceId: string, style: SinkingStyle) => void;
  onLocalVesselRemove: (instanceId: string) => void;
  onLocalBuildPlace: (piece: PlacedBuildPiece) => void;
  onLocalBuildRemove: (pieceId: string) => void;
}

interface BuiltPieceEntry {
  data: PlacedBuildPiece;
  group: THREE.Group;
  hitBox: THREE.Mesh;
}

export interface InputSnapshot {
  moveX: number; // -1 left, +1 right
  moveY: number; // +1 forward, -1 backward
  cameraYawDelta: number;
  cameraPitchDelta: number;
}

const GRID_SIZE = 2.4;
const STORAGE_KEY = 'tropicality_built_v1';

// Pre-allocated scratch math objects (Zero GC in tick)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _vec3D = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class TropicalEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private audio = new TropicalAudio();

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Lights & Environment Mood
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sceneFog: THREE.FogExp2;
  private skyUniforms = {
    topColor: { value: new THREE.Color(0x2894d8) },
    midColor: { value: new THREE.Color(0x7fd2f2) },
    horizonColor: { value: new THREE.Color(0xc8eef9) },
  };
  private weatherMix = 0;

  // Water shader uniform
  private waterUniforms = {
    uTime: { value: 0 },
    uWaveScale: { value: 1.0 },
  };

  // Player state (smaller explorer scale)
  private readonly playerEyeHeight = 1.04;
  private explorer: ExplorerRig;
  private playerX = -4;
  private playerZ = 14;
  private playerY = 0;
  private playerVelY = 0;
  private isGrounded = true;
  private playerYaw = Math.PI; // Facing toward bay/ocean

  // First-person camera look angles (0 = -Z North)
  private cameraYaw = Math.PI * 0.78;
  private cameraPitch = -0.06;
  private camPos = new THREE.Vector3(-4, 5, 14);
  private camLook = new THREE.Vector3(0, 4, 24);
  private isPreviewMode = true;

  // Vessels & Sea Hazards
  private vessels: SpawnedVessel[] = [];
  private activeVesselInstanceId: string | null = null;
  private boardedDeckVesselId: string | null = null;
  private shipCounter = 0;
  private hazards: SeaHazard[] = [];
  private explosions: ExplosionFlash[] = [];
  private pendingSinkingChoice: PendingSinkingChoice | null = null;
  private lastCollisionCrunchAt = 0;

  // Multiplayer & Remote Players
  private multiplayerBridge: MultiplayerEngineBridge | null = null;
  private localPlayerId = 'local';
  private remotePlayers = new Map<string, RemotePlayerAvatar>();
  private lastPlayerNetSyncAt = 0;
  private lastVesselNetSyncAt = 0;

  // Unexpected Events (Tsunami, Storm, Tornado)
  private rainLines!: THREE.LineSegments;
  private rainData = new Float32Array(340 * 4);
  private nextEventAt = 24;
  private eventCycleIndex = 0;
  private readonly eventOrder: UnexpectedEventType[] = ['storm', 'tsunami', 'tornado'];
  private activeWeatherEvent: {
    type: UnexpectedEventType;
    startedAt: number;
    endsAt: number;
    tsunamiRig?: TsunamiRig;
    tsunamiX: number;
    tsunamiZ: number;
    tsunamiDirX: number;
    tsunamiDirZ: number;
    tsunamiYaw: number;
    hitVesselIds: Set<string>;
    hitPlayer: boolean;
    tornadoRig?: TornadoRig;
    tornadoX: number;
    tornadoZ: number;
    tornadoDirX: number;
    tornadoDirZ: number;
    nextLightningAt: number;
    lightningFlash: number;
  } | null = null;

  // Building state
  private isBuildMode = false;
  private selectedBuildPiece: BuildPieceType = 'planks';
  private buildRotationStep = 0;
  private ghostGroup: THREE.Group | null = null;
  private ghostPos = new THREE.Vector3();
  private ghostValid = false;
  private builtEntries: BuiltPieceEntry[] = [];
  private targetRemoveEntry: BuiltPieceEntry | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(0, 0);
  private hasPointerHover = false;

  // World progression & HUD
  private discoveredIds = new Set<string>(['braneyio']);
  private currentIslandId: string | null = 'braneyio';
  private toastMessage: string | null = null;
  private toastUntil = 0;
  private discoveryBanner: { name: string; subtitle: string } | null = null;
  private discoveryUntil = 0;
  private lastHudEmit = 0;
  private onHudUpdate: (state: GameHudState) => void;

  // Input ref
  private input: InputSnapshot = {
    moveX: 0,
    moveY: 0,
    cameraYawDelta: 0,
    cameraPitchDelta: 0,
  };

  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];

  constructor(container: HTMLElement, onHudUpdate: (state: GameHudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // 2. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Studio RoomEnvironment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xbce8f7);
    this.sceneFog = new THREE.FogExp2(0xbce8f7, 0.0014);
    this.scene.fog = this.sceneFog;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 4. First-Person Perspective Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.2, 2800);

    // 5. Textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 6. Lighting rig (3-point warm/cool outdoor daylight)
    this.hemiLight = new THREE.HemisphereLight(0x9be2ff, 0xdfc18a, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 2.05);
    this.sunLight.position.set(45, 75, 38);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 220;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0xb2e8ff, 0.52);
    rimLight.position.set(-55, 28, -50);
    this.scene.add(rimLight);

    // 7. Build World & Ocean Hazards
    this.buildSkyAndClouds();
    this.buildOcean();
    this.buildIslandsAndFoliage();
    this.buildOceanHazards();
    this.buildRainCurtain();

    // 8. Smaller Explorer model (visible in title preview, hidden in first-person)
    this.explorer = createExplorerModel(this.textures);
    this.explorer.group.scale.setScalar(0.62);
    this.playerY = getGroundHeightAt(this.playerX, this.playerZ);
    this.explorer.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.explorer.group);

    // 9. Spawn starter Lagoon Runner sailboat off Island Braneyio cove
    this.spawnInitialStarterBoat();

    // 10. Restore saved houses from localStorage
    this.loadSavedBuildings();

    // 11. Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 12. Resize & Context loss safety
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.emitHudState(true);
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private buildSkyAndClouds(): void {
    const skyGeo = new THREE.SphereGeometry(1500, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);
    this.disposableGeometries.push(skyGeo);
    this.disposableMaterials.push(skyMat);

    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
    });
    const puffCount = 66;
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, puffCount);
    let idx = 0;
    for (let c = 0; c < 22; c++) {
      const ang = (c / 22) * Math.PI * 2 + 0.3;
      const dist = 240 + (c % 3) * 75;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const cy = 68 + (c % 4) * 12;
      for (let p = 0; p < 3; p++) {
        _dummy.position.set(cx + (p - 1) * 9.5, cy + (p === 1 ? 2.5 : 0), cz + ((p % 2) - 0.5) * 4);
        _dummy.scale.set(11 - Math.abs(p - 1) * 2.5, 5.2 - Math.abs(p - 1) * 1.1, 7.5);
        _dummy.rotation.set(0, ang, 0);
        _dummy.updateMatrix();
        clouds.setMatrixAt(idx++, _dummy.matrix);
      }
    }
    clouds.instanceMatrix.needsUpdate = true;
    clouds.computeBoundingSphere();
    this.scene.add(clouds);
    this.disposableGeometries.push(cloudGeo);
    this.disposableMaterials.push(cloudMat);
  }

  private buildOcean(): void {
    const oceanGeo = new THREE.PlaneGeometry(3000, 3000, 160, 160);
    oceanGeo.rotateX(-Math.PI / 2);

    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5b7,
      roughness: 0.18,
      metalness: 0.14,
      transparent: true,
      opacity: 0.93,
    });

    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.uniforms.uWaveScale = this.waterUniforms.uWaveScale;
      shader.vertexShader =
        `
        uniform float uTime;
        uniform float uWaveScale;
        varying vec3 vOceanWorld;
        ` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec4 worldPosTmp = modelMatrix * vec4(transformed, 1.0);
          float w1 = sin(worldPosTmp.x * 0.08 + uTime * 1.35) * 0.18;
          float w2 = cos(worldPosTmp.z * 0.075 - uTime * 1.1) * 0.16;
          float w3 = sin((worldPosTmp.x + worldPosTmp.z) * 0.16 + uTime * 1.9) * 0.07;
          transformed.y += (w1 + w2 + w3) * uWaveScale;
          vOceanWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
          `
        );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform float uWaveScale;
        varying vec3 vOceanWorld;
        ` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float ripple = sin(vOceanWorld.x * 0.25 + uTime * 1.6) * cos(vOceanWorld.z * 0.25 - uTime * 1.4);
          vec3 deepCol = mix(vec3(0.02, 0.36, 0.52), vec3(0.03, 0.18, 0.28), clamp((uWaveScale - 1.0) * 0.45, 0.0, 1.0));
          vec3 shallowCol = mix(vec3(0.08, 0.72, 0.78), vec3(0.14, 0.36, 0.46), clamp((uWaveScale - 1.0) * 0.45, 0.0, 1.0));
          float swellMix = clamp(0.5 + ripple * 0.32, 0.0, 1.0);
          diffuseColor.rgb = mix(deepCol, shallowCol, swellMix);
          float sparkle = smoothstep(0.86, 0.99, ripple);
          diffuseColor.rgb += vec3(0.28, 0.34, 0.36) * sparkle;
          `
        );
    };

    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = SEA_LEVEL;
    ocean.receiveShadow = true;
    this.scene.add(ocean);
    this.disposableGeometries.push(oceanGeo);
    this.disposableMaterials.push(oceanMat);
  }

  private buildIslandsAndFoliage(): void {
    const trunkPositions: Array<{ x: number; y: number; z: number; scale: number; leanX: number; leanZ: number; rotY: number }> = [];
    const rockPositions: Array<{ x: number; y: number; z: number; scale: number; rotY: number; dark: boolean }> = [];
    const bushPositions: Array<{ x: number; y: number; z: number; scale: number; hueShift: number }> = [];

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.disposableMaterials.push(terrainMat);

    for (const island of ISLANDS) {
      const span = island.radius * 2.55;
      const segs = 82;
      const geo = new THREE.PlaneGeometry(span, span, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);

      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const wx = island.centerX + lx;
        const wz = island.centerZ + lz;
        const h = getGroundHeightAt(wx, wz);
        pos.setY(i, h);

        if (h < -0.3) {
          _color.setHex(0x88d4c8);
        } else if (h < 1.35) {
          _color.setHex(island.biome === 'atoll' ? 0xf6eed8 : 0xebd39c);
        } else if (h < 9.5) {
          if (island.biome === 'volcanic') _color.setHex(0x3a8c4f);
          else if (island.biome === 'park') _color.setHex(0x4ca657);
          else _color.setHex(0x52a34b);
        } else {
          _color.setHex(island.biome === 'volcanic' ? 0x575d63 : 0x6f7a73);
        }

        const tint = ((Math.sin(wx * 0.37 + wz * 0.53) + 1) * 0.5 - 0.5) * 0.06;
        colors[i * 3] = Math.min(1, Math.max(0, _color.r + tint));
        colors[i * 3 + 1] = Math.min(1, Math.max(0, _color.g + tint));
        colors[i * 3 + 2] = Math.min(1, Math.max(0, _color.b + tint));
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.position.set(island.centerX, 0, island.centerZ);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.disposableGeometries.push(geo);

      const landmark = createIslandLandmark(island, this.textures, getGroundHeightAt);
      this.scene.add(landmark);

      const treeTarget = island.biome === 'atoll' ? 24 : 38;
      for (let t = 0; t < treeTarget; t++) {
        const ang = (t * 2.39996 + island.seed * 7.1) % (Math.PI * 2);
        const rFrac = 0.25 + ((t * 17) % 60) / 100;
        const wx = island.centerX + Math.cos(ang) * island.radius * rFrac;
        const wz = island.centerZ + Math.sin(ang) * island.radius * rFrac;
        if (island.id === 'braneyio' && Math.hypot(wx + 5, wz + 2) < 12) continue;

        const gy = getGroundHeightAt(wx, wz);
        if (gy > 0.65 && gy < 12.5) {
          trunkPositions.push({
            x: wx,
            y: gy - 0.15,
            z: wz,
            scale: 0.85 + ((t * 31) % 30) / 100,
            leanX: Math.sin(t * 1.7 + island.seed) * 0.18,
            leanZ: Math.cos(t * 2.3 + island.seed) * 0.18,
            rotY: (t * 1.9 + island.seed) % (Math.PI * 2),
          });
        }
      }

      for (let b = 0; b < 32; b++) {
        const ang = (b * 1.73 + island.seed * 3.9) % (Math.PI * 2);
        const rFrac = 0.18 + ((b * 23) % 68) / 100;
        const wx = island.centerX + Math.cos(ang) * island.radius * rFrac;
        const wz = island.centerZ + Math.sin(ang) * island.radius * rFrac;
        const gy = getGroundHeightAt(wx, wz);
        if (gy > 1.3 && gy < 11.5) {
          bushPositions.push({
            x: wx,
            y: gy - 0.08,
            z: wz,
            scale: 0.8 + ((b * 13) % 35) / 100,
            hueShift: (b % 5) * 0.03,
          });
        }
      }

      for (let r = 0; r < 22; r++) {
        const ang = (r * 2.11 + island.seed * 5.2) % (Math.PI * 2);
        const rFrac = 0.52 + ((r * 19) % 45) / 100;
        const wx = island.centerX + Math.cos(ang) * island.radius * rFrac;
        const wz = island.centerZ + Math.sin(ang) * island.radius * rFrac;
        const gy = getGroundHeightAt(wx, wz);
        if (gy > -0.4 && gy < 14) {
          rockPositions.push({
            x: wx,
            y: gy - 0.25,
            z: wz,
            scale: 0.75 + ((r * 29) % 65) / 100,
            rotY: r * 1.1,
            dark: island.biome === 'volcanic',
          });
        }
      }
    }

    if (trunkPositions.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 5.4, 7);
      trunkGeo.translate(0, 2.7, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        map: this.textures.woodDark,
        color: 0x8b6242,
        roughness: 0.9,
      });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkPositions.length);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;

      const frondGeo = new THREE.ConeGeometry(0.62, 3.1, 4);
      frondGeo.scale(1.0, 1.0, 0.24);
      frondGeo.rotateX(Math.PI * 0.38);
      frondGeo.translate(0, 0.0, 1.35);

      const frondMat = new THREE.MeshStandardMaterial({
        color: 0x3b9b42,
        roughness: 0.75,
        metalness: 0.02,
      });
      const frondsPerTree = 6;
      const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, trunkPositions.length * frondsPerTree);
      frondInst.castShadow = true;

      const cocoGeo = new THREE.SphereGeometry(0.22, 8, 6);
      const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5d3b21, roughness: 0.85 });
      const cocoInst = new THREE.InstancedMesh(cocoGeo, cocoMat, trunkPositions.length * 2);

      let fIdx = 0;
      let cIdx = 0;

      trunkPositions.forEach((tp, i) => {
        _dummy.position.set(tp.x, tp.y, tp.z);
        _dummy.rotation.set(tp.leanX, tp.rotY, tp.leanZ);
        _dummy.scale.setScalar(tp.scale);
        _dummy.updateMatrix();
        trunkInst.setMatrixAt(i, _dummy.matrix);

        _vec3A.set(0, 5.2 * tp.scale, 0).applyEuler(_dummy.rotation).add(_dummy.position);

        for (let f = 0; f < frondsPerTree; f++) {
          const fAng = tp.rotY + (f / frondsPerTree) * Math.PI * 2;
          _dummy.position.copy(_vec3A);
          _dummy.rotation.set(0.18 + (f % 2) * 0.14, fAng, 0);
          _dummy.scale.setScalar(tp.scale * (0.9 + (f % 2) * 0.15));
          _dummy.updateMatrix();
          frondInst.setMatrixAt(fIdx, _dummy.matrix);
          _color.setHSL(0.31 + ((i + f) % 4) * 0.015, 0.56, 0.36 + (f % 2) * 0.06);
          frondInst.setColorAt(fIdx, _color);
          fIdx++;
        }

        for (let c = 0; c < 2; c++) {
          const cAng = tp.rotY + c * 2.2;
          _dummy.position.set(
            _vec3A.x + Math.cos(cAng) * 0.25,
            _vec3A.y - 0.2,
            _vec3A.z + Math.sin(cAng) * 0.25
          );
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(tp.scale);
          _dummy.updateMatrix();
          cocoInst.setMatrixAt(cIdx++, _dummy.matrix);
        }
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      frondInst.instanceMatrix.needsUpdate = true;
      if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
      frondInst.computeBoundingSphere();
      cocoInst.instanceMatrix.needsUpdate = true;
      cocoInst.computeBoundingSphere();

      this.scene.add(trunkInst, frondInst, cocoInst);
      this.disposableGeometries.push(trunkGeo, frondGeo, cocoGeo);
      this.disposableMaterials.push(trunkMat, frondMat, cocoMat);
    }

    if (bushPositions.length > 0) {
      const bushGeo = new THREE.DodecahedronGeometry(0.85, 1);
      bushGeo.translate(0, 0.55, 0);
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x45a34e, roughness: 0.85 });
      const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
      bushInst.castShadow = true;
      bushInst.receiveShadow = true;

      bushPositions.forEach((bp, i) => {
        _dummy.position.set(bp.x, bp.y, bp.z);
        _dummy.rotation.set(0, i * 0.7, 0);
        _dummy.scale.set(bp.scale * 1.15, bp.scale * 0.85, bp.scale);
        _dummy.updateMatrix();
        bushInst.setMatrixAt(i, _dummy.matrix);
        _color.setHSL(0.32 + bp.hueShift, 0.54, 0.37);
        bushInst.setColorAt(i, _color);
      });
      bushInst.instanceMatrix.needsUpdate = true;
      if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
      bushInst.computeBoundingSphere();
      this.scene.add(bushInst);
      this.disposableGeometries.push(bushGeo);
      this.disposableMaterials.push(bushMat);
    }

    if (rockPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        color: 0x8d9499,
        roughness: 0.92,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;

      rockPositions.forEach((rp, i) => {
        _dummy.position.set(rp.x, rp.y, rp.z);
        _dummy.rotation.set(0.2, rp.rotY, 0.1);
        _dummy.scale.set(rp.scale * 1.2, rp.scale * 0.78, rp.scale);
        _dummy.updateMatrix();
        rockInst.setMatrixAt(i, _dummy.matrix);
        _color.setHex(rp.dark ? 0x5c6268 : 0x9aa1a6);
        rockInst.setColorAt(i, _color);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      this.scene.add(rockInst);
      this.disposableGeometries.push(rockGeo);
      this.disposableMaterials.push(rockMat);
    }
  }

  private buildOceanHazards(): void {
    const isSafeFromIslands = (x: number, z: number): boolean => {
      if (getGroundHeightAt(x, z) > -2.5) return false;
      for (const isl of ISLANDS) {
        if (Math.hypot(x - isl.centerX, z - isl.centerZ) < isl.radius + 16) {
          return false;
        }
      }
      return true;
    };

    // 1. Icebergs in outer and mid-channel waters
    let bergCount = 0;
    for (let i = 0; i < 65 && bergCount < 16; i++) {
      const ang = i * 2.39996 + 0.4;
      const dist = 84 + ((i * 37) % 190);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (!isSafeFromIslands(x, z)) continue;

      const scale = 0.85 + ((i * 19) % 80) / 100;
      const mesh = createIcebergModel(scale);
      mesh.position.set(x, SEA_LEVEL, z);
      mesh.rotation.y = (i * 1.1) % (Math.PI * 2);
      this.scene.add(mesh);
      this.hazards.push({
        id: `iceberg_${bergCount}`,
        type: 'iceberg',
        x,
        z,
        radius: 3.6 * scale,
        baseY: SEA_LEVEL,
        phase: i * 0.7,
        mesh,
      });
      bergCount++;
    }

    // 2. Sea Mines along sea routes between islands
    let mineCount = 0;
    for (let i = 0; i < 90 && mineCount < 22; i++) {
      const ang = i * 1.91 + 1.2;
      const dist = 70 + ((i * 43) % 175);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (!isSafeFromIslands(x, z)) continue;

      const mesh = createSeaMineModel();
      mesh.position.set(x, SEA_LEVEL, z);
      this.scene.add(mesh);
      this.hazards.push({
        id: `mine_${mineCount}`,
        type: 'mine',
        x,
        z,
        radius: 1.55,
        baseY: SEA_LEVEL,
        phase: i * 1.3,
        mesh,
      });
      mineCount++;
    }

    // 3. Underwater Sea Rocks (submerged reef shoals)
    let rockCount = 0;
    for (let i = 0; i < 85 && rockCount < 20; i++) {
      const ang = i * 2.71 + 0.85;
      const dist = 68 + ((i * 53) % 165);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (!isSafeFromIslands(x, z)) continue;

      const scale = 0.9 + ((i * 23) % 70) / 100;
      const mesh = createUnderwaterRockModel(this.textures, scale);
      mesh.position.set(x, SEA_LEVEL, z);
      mesh.rotation.y = (i * 1.6) % (Math.PI * 2);
      this.scene.add(mesh);
      this.hazards.push({
        id: `searock_${rockCount}`,
        type: 'rock',
        x,
        z,
        radius: 2.5 * scale,
        baseY: SEA_LEVEL,
        phase: i * 0.5,
        mesh,
      });
      rockCount++;
    }
  }

  private buildRainCurtain(): void {
    const streakCount = 340;
    const positions = new Float32Array(streakCount * 6);
    for (let i = 0; i < streakCount; i++) {
      const rx = (Math.random() - 0.5) * 80;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 80;
      this.rainData[i * 4] = rx;
      this.rainData[i * 4 + 1] = ry;
      this.rainData[i * 4 + 2] = rz;
      this.rainData[i * 4 + 3] = 28 + Math.random() * 14;

      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.55;
      positions[i * 6 + 4] = ry - 2.4;
      positions[i * 6 + 5] = rz - 0.35;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
    this.disposableGeometries.push(rainGeo);
    this.disposableMaterials.push(rainMat);
  }

  private spawnInitialStarterBoat(): void {
    const boatAngle = ISLANDS[0].harborAngle;
    const bx = Math.cos(boatAngle) * 46;
    const bz = Math.sin(boatAngle) * 46;
    const starterSpec = VESSEL_CATALOG[1]; // Lagoon Runner (12m)
    this.createVesselAt(starterSpec, bx, bz, boatAngle + Math.PI * 0.5, false);
  }

  public setPreviewMode(preview: boolean): void {
    this.isPreviewMode = preview;
    this.explorer.group.visible = preview;
    if (!preview) {
      this.audio.unlock();
      // Align first-person camera immediately to smaller player's eye height
      this.camPos.set(this.playerX, this.playerY + this.playerEyeHeight, this.playerZ);
      this.nextEventAt = this.elapsed + 20;
    }
  }

  public jump(): void {
    if (this.isPreviewMode || this.activeVesselInstanceId) return;
    this.audio.unlock();
    const support = this.getSupportInfoAt(this.playerX, this.playerZ, this.playerY);
    const inWater = support.y < SEA_LEVEL - 0.35 && support.vesselId === null;
    if (this.isGrounded || inWater || Math.abs(this.playerY - support.y) < 0.3) {
      this.playerVelY = inWater ? 7.6 : 9.2;
      this.isGrounded = false;
      this.audio.playJumpSound();
    }
  }

  private getSupportInfoAt(x: number, z: number, currentY: number): { y: number; vesselId: string | null } {
    let support = getGroundHeightAt(x, z);
    const waterFloor = SEA_LEVEL - 0.45;
    if (support < waterFloor) support = waterFloor;
    let vesselId: string | null = null;

    for (const entry of this.builtEntries) {
      const dx = Math.abs(x - entry.data.x);
      const dz = Math.abs(z - entry.data.z);
      if (dx <= GRID_SIZE * 0.52 && dz <= GRID_SIZE * 0.52) {
        let topY = entry.data.y;
        if (entry.data.type === 'planks') topY += 0.22;
        else if (entry.data.type === 'roof') topY += 1.28;
        else continue;

        if (topY <= currentY + 0.65 && topY > support) {
          support = topY;
          vesselId = null;
        }
      }
    }

    // Check walkable decks, gangplanks & interior stairs on all floating vessels
    for (const v of this.vessels) {
      if (v.sinking) continue;
      const dx = x - v.x;
      const dz = z - v.z;
      const maxReach = v.spec.worldLength * 0.62 + 12;
      if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) continue;

      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      for (const surf of v.visual.walkSurfaces) {
        if (lx < surf.minX - 0.22 || lx > surf.maxX + 0.22 || lz < surf.minZ - 0.22 || lz > surf.maxZ + 0.22) {
          continue;
        }
        let localY = surf.yStart;
        if (surf.yStart !== surf.yEnd) {
          if (surf.slopeAxis === 'x') {
            const span = Math.max(0.01, surf.maxX - surf.minX);
            const t = THREE.MathUtils.clamp((lx - surf.minX) / span, 0, 1);
            localY = surf.yStart + (surf.yEnd - surf.yStart) * t;
          } else {
            const span = Math.max(0.01, surf.maxZ - surf.minZ);
            const t = THREE.MathUtils.clamp((lz - surf.minZ) / span, 0, 1);
            localY = surf.yStart + (surf.yEnd - surf.yStart) * t;
          }
        }
        const worldY = SEA_LEVEL + localY;
        if (worldY <= currentY + 0.95 && worldY > support) {
          support = worldY;
          vesselId = v.instanceId;
        }
      }
    }

    return { y: support, vesselId };
  }

  private resolvePlayerShipWallCollisions(): void {
    const playerRadius = 0.42;
    const pBottom = this.playerY + 0.22;
    const pTop = this.playerY + 1.02;

    for (const v of this.vessels) {
      if (v.sinking) continue;
      const dx = this.playerX - v.x;
      const dz = this.playerZ - v.z;
      const maxReach = v.spec.worldLength * 0.65 + 14;
      if (Math.hypot(dx, dz) > maxReach) continue;

      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      let lx = dx * cosY - dz * sinY;
      let lz = dx * sinY + dz * cosY;
      let modified = false;

      for (const col of v.visual.wallColliders) {
        const wyMin = SEA_LEVEL + col.minY;
        const wyMax = SEA_LEVEL + col.maxY;
        if (pTop <= wyMin || pBottom >= wyMax) continue;

        const cx = THREE.MathUtils.clamp(lx, col.minX, col.maxX);
        const cz = THREE.MathUtils.clamp(lz, col.minZ, col.maxZ);
        const ox = lx - cx;
        const oz = lz - cz;
        const distSq = ox * ox + oz * oz;

        if (distSq < playerRadius * playerRadius) {
          modified = true;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = playerRadius - dist;
            lx += (ox / dist) * push;
            lz += (oz / dist) * push;
          } else {
            const penLeft = Math.abs(lx - col.minX);
            const penRight = Math.abs(col.maxX - lx);
            const penBack = Math.abs(lz - col.minZ);
            const penFront = Math.abs(col.maxZ - lz);
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) lx = col.minX - playerRadius;
            else if (minPen === penRight) lx = col.maxX + playerRadius;
            else if (minPen === penBack) lz = col.minZ - playerRadius;
            else lz = col.maxZ + playerRadius;
          }
        }
      }

      if (modified) {
        this.playerX = v.x + lx * cosY + lz * sinY;
        this.playerZ = v.z - lx * sinY + lz * cosY;
      }
    }
  }

  private resolveVesselCollisions(): void {
    const offsets = [-0.36, -0.18, 0, 0.18, 0.36];
    for (let i = 0; i < this.vessels.length; i++) {
      const a = this.vessels[i];
      if (a.sinking) continue;
      for (let j = i + 1; j < this.vessels.length; j++) {
        const b = this.vessels[j];
        if (b.sinking) continue;

        const maxDist = (a.spec.worldLength + b.spec.worldLength) * 0.56;
        if (Math.hypot(a.x - b.x, a.z - b.z) > maxDist) continue;

        const rA = a.spec.worldBeam * 0.44;
        const rB = b.spec.worldBeam * 0.44;
        const sumR = rA + rB;
        const sinA = Math.sin(a.yaw);
        const cosA = Math.cos(a.yaw);
        const sinB = Math.sin(b.yaw);
        const cosB = Math.cos(b.yaw);

        let bestOverlap = 0;
        let bestNx = 0;
        let bestNz = 0;

        for (let oa = 0; oa < offsets.length; oa++) {
          const ax = a.x + sinA * (a.spec.worldLength * offsets[oa]);
          const az = a.z + cosA * (a.spec.worldLength * offsets[oa]);
          for (let ob = 0; ob < offsets.length; ob++) {
            const bx = b.x + sinB * (b.spec.worldLength * offsets[ob]);
            const bz = b.z + cosB * (b.spec.worldLength * offsets[ob]);
            const dx = bx - ax;
            const dz = bz - az;
            const d = Math.hypot(dx, dz);
            if (d < sumR) {
              const overlap = sumR - d;
              if (overlap > bestOverlap) {
                bestOverlap = overlap;
                if (d > 0.001) {
                  bestNx = dx / d;
                  bestNz = dz / d;
                } else {
                  bestNx = 1;
                  bestNz = 0;
                }
              }
            }
          }
        }

        if (bestOverlap > 0) {
          const massA = a.spec.worldLength * a.spec.worldBeam;
          const massB = b.spec.worldLength * b.spec.worldBeam;
          const totalM = massA + massB;
          const shareA = massB / totalM;
          const shareB = massA / totalM;

          a.x -= bestNx * bestOverlap * shareA;
          a.z -= bestNz * bestOverlap * shareA;
          b.x += bestNx * bestOverlap * shareB;
          b.z += bestNz * bestOverlap * shareB;

          const relSpeed = Math.abs(a.speed) + Math.abs(b.speed);
          a.speed *= 0.65;
          b.speed *= 0.65;

          if (relSpeed > 6 && this.elapsed - this.lastCollisionCrunchAt > 0.7) {
            this.lastCollisionCrunchAt = this.elapsed;
            this.audio.playHullCrunchSound();
          }
        }
      }
    }
  }

  public setInput(partial: Partial<InputSnapshot>): void {
    if (partial.moveX !== undefined) this.input.moveX = partial.moveX;
    if (partial.moveY !== undefined) this.input.moveY = partial.moveY;
    if (partial.cameraYawDelta) {
      this.cameraYaw -= partial.cameraYawDelta;
    }
    if (partial.cameraPitchDelta) {
      // Dragging up/down tilts first-person view smoothly
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - partial.cameraPitchDelta, -1.15, 1.15);
    }
  }

  public spawnShip(vesselId: VesselId = 'boatania'): void {
    this.audio.unlock();
    const spec = VESSEL_CATALOG.find((v) => v.id === vesselId) ?? VESSEL_CATALOG[0];
    const spawnSpot = findNearestWaterSpawn(
      this.playerX,
      this.playerZ,
      this.cameraYaw + Math.PI, // Look forward (-sin, -cos) converted to (+sin, +cos)
      spec.spawnMinRadius
    );
    const created = this.createVesselAt(spec, spawnSpot.x, spawnSpot.z, spawnSpot.yaw, true);
    if (created && this.multiplayerBridge) {
      this.multiplayerBridge.onLocalVesselSpawn({
        instanceId: created.instanceId,
        specId: created.spec.id,
        ownerId: created.ownerId,
        x: created.x,
        z: created.z,
        yaw: created.yaw,
        speed: created.speed,
        hull: created.hull,
        sinking: created.sinking,
        sinkingStyle: created.sinkingStyle,
        awaitingSinkChoice: created.awaitingSinkChoice,
        sinkCause: created.sinkCause,
      });
    }

    // Gently turn first-person view toward the newly spawned ship so player sees it right away
    if (!this.activeVesselInstanceId) {
      const dx = spawnSpot.x - this.playerX;
      const dz = spawnSpot.z - this.playerZ;
      this.cameraYaw = Math.atan2(-dx, -dz);
      this.cameraPitch = spec.worldLength > 90 ? 0.08 : spec.worldLength > 25 ? 0.05 : -0.06;
    }
  }

  private createVesselAt(
    spec: VesselSpec,
    x: number,
    z: number,
    yaw: number,
    announce: boolean,
    opts?: { instanceId?: string; ownerId?: string; hull?: number; sinking?: boolean }
  ): SpawnedVessel | null {
    const maxAllowed = this.multiplayerBridge ? 14 : 6;
    if (this.vessels.length >= maxAllowed) {
      const oldest = this.vessels.find(
        (v) => v.instanceId !== this.activeVesselInstanceId && v.instanceId !== this.boardedDeckVesselId
      );
      if (oldest) {
        this.cleanupVesselSceneObjects(oldest);
        this.vessels = this.vessels.filter((v) => v.instanceId !== oldest.instanceId);
        if (!opts?.instanceId && this.multiplayerBridge) {
          this.multiplayerBridge.onLocalVesselRemove(oldest.instanceId);
        }
      }
    }

    this.shipCounter += 1;
    const id = opts?.instanceId ?? `vessel_${this.localPlayerId}_${this.shipCounter}_${Date.now()}`;
    if (this.vessels.some((v) => v.instanceId === id)) {
      return null;
    }

    const visual = createVesselModel(spec, this.textures);
    visual.group.position.set(x, SEA_LEVEL, z);
    visual.group.rotation.order = 'YXZ';
    visual.group.rotation.y = yaw;
    this.scene.add(visual.group);

    const spawned: SpawnedVessel = {
      instanceId: id,
      spec,
      ownerId: opts?.ownerId ?? this.localPlayerId,
      x,
      z,
      yaw,
      prevX: x,
      prevZ: z,
      prevYaw: yaw,
      speed: 0,
      turnVel: 0,
      hull: opts?.hull ?? spec.maxHull,
      sinking: Boolean(opts?.sinking),
      sinkTimer: 0,
      sinkingStyle: null,
      awaitingSinkChoice: false,
      sinkCause: '',
      hitCooldownUntil: 0,
      visual,
    };
    this.vessels.push(spawned);

    if (announce) {
      this.audio.playSpawnShipSound();
      const nearest = getNearestIsland(x, z);
      this.showToast(`Spawned ${spec.name} (${spec.lengthLabel}) off ${nearest.island.name}`);
      this.emitHudState(true);
    }
    return spawned;
  }

  public toggleBoardVessel(): void {
    this.audio.unlock();
    if (this.activeVesselInstanceId) {
      const vessel = this.vessels.find((v) => v.instanceId === this.activeVesselInstanceId);
      this.activeVesselInstanceId = null;
      if (vessel) {
        vessel.speed = 0;
        if (vessel.awaitingSinkChoice) {
          this.pendingSinkingChoice = null;
          this.applySinkingStyle(vessel, 'port');
          this.multiplayerBridge?.onLocalVesselSinkStyle(vessel.instanceId, 'port');
        }
        if (!vessel.sinking && vessel.spec.worldLength >= 10) {
          // Disembark onto the ship's walkable promenade deck so player can walk inside/explore!
          const deckLocalZ = vessel.spec.helmZ * 0.25;
          const sinY = Math.sin(vessel.yaw);
          const cosY = Math.cos(vessel.yaw);
          this.playerX = vessel.x + sinY * deckLocalZ;
          this.playerZ = vessel.z + cosY * deckLocalZ;
          const deckSupport = this.getSupportInfoAt(this.playerX, this.playerZ, SEA_LEVEL + vessel.spec.helmHeight);
          this.playerY = deckSupport.y;
          this.boardedDeckVesselId = vessel.instanceId;
          this.showToast(`Walked onto ${vessel.spec.name}'s decks — explore inside or take the gangplank ashore!`);
        } else {
          const sideOffset = Math.max(4.5, vessel.spec.worldBeam * 0.85);
          let bestX = vessel.x + Math.cos(vessel.yaw) * sideOffset;
          let bestZ = vessel.z - Math.sin(vessel.yaw) * sideOffset;
          let bestH = getGroundHeightAt(bestX, bestZ);
          for (let a = 0; a < 16; a++) {
            const ang = (a / 16) * Math.PI * 2;
            const r = sideOffset + 2;
            const tx = vessel.x + Math.cos(ang) * r;
            const tz = vessel.z + Math.sin(ang) * r;
            const th = getGroundHeightAt(tx, tz);
            if (th > bestH) {
              bestH = th;
              bestX = tx;
              bestZ = tz;
            }
          }
          this.playerX = bestX;
          this.playerZ = bestZ;
          this.playerY = Math.max(SEA_LEVEL - 0.55, bestH);
          this.boardedDeckVesselId = null;
          this.showToast(`Disembarked ${vessel.spec.name} (${vessel.spec.lengthLabel})`);
        }
      }
      this.emitHudState(true);
      return;
    }

    const nearby = this.findNearestBoardableVessel();
    if (!nearby) {
      this.showToast('Walk onto a ship deck or move closer to board (E)');
      return;
    }

    if (this.isBuildMode) {
      this.setBuildMode(false);
    }

    nearby.ownerId = this.localPlayerId;
    this.activeVesselInstanceId = nearby.instanceId;
    this.boardedDeckVesselId = null;
    // Align first-person bridge view forward over the bow (vessel forward is +sin(yaw), +cos(yaw); camera fwd is -sin(camYaw), -cos(camYaw))
    this.cameraYaw = nearby.yaw + Math.PI;
    this.cameraPitch = -0.06;
    this.showToast(`At the helm of ${nearby.spec.name} (${nearby.spec.lengthLabel})`);
    this.emitHudState(true);
  }

  private findNearestBoardableVessel(): SpawnedVessel | null {
    if (this.boardedDeckVesselId) {
      const onDeck = this.vessels.find((v) => v.instanceId === this.boardedDeckVesselId && !v.sinking);
      if (onDeck) return onDeck;
    }
    let closest: SpawnedVessel | null = null;
    let minD = Infinity;
    for (const v of this.vessels) {
      if (v.sinking) continue;
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      const reach = Math.max(v.spec.boardDistance, v.spec.worldLength * 0.56);
      if (d < reach && d < minD) {
        minD = d;
        closest = v;
      }
    }
    return closest;
  }

  public toggleBuildMode(): void {
    this.setBuildMode(!this.isBuildMode);
  }

  public setBuildMode(enabled: boolean): void {
    this.audio.unlock();
    if (enabled && this.activeVesselInstanceId) {
      this.showToast('Leave your vessel first to build on an island');
      return;
    }
    this.isBuildMode = enabled;
    if (enabled) {
      this.rebuildGhostMesh();
      this.showToast('Build Mode active — place Planks, Walls, Doors, or Roofs');
    } else if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      this.ghostGroup = null;
      this.targetRemoveEntry = null;
    }
    this.emitHudState(true);
  }

  public setSelectedBuildPiece(piece: BuildPieceType): void {
    this.selectedBuildPiece = piece;
    if (!this.isBuildMode && !this.activeVesselInstanceId) {
      this.isBuildMode = true;
    }
    if (this.isBuildMode) {
      this.rebuildGhostMesh();
    }
    this.emitHudState(true);
  }

  public rotateBuildPiece(): void {
    this.buildRotationStep = (this.buildRotationStep + 1) % 4;
    if (this.ghostGroup) {
      this.ghostGroup.rotation.y = this.buildRotationStep * (Math.PI / 2);
    }
    this.emitHudState(true);
  }

  public updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.hasPointerHover = true;
  }

  private rebuildGhostMesh(): void {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
    }
    this.ghostGroup = createBuildPieceModel(this.selectedBuildPiece, this.textures, true);
    this.ghostGroup.rotation.y = this.buildRotationStep * (Math.PI / 2);
    this.scene.add(this.ghostGroup);
  }

  public placeBuildPiece(): void {
    if (!this.isBuildMode || !this.ghostValid) return;
    this.audio.unlock();

    const data: PlacedBuildPiece = {
      id: `piece_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: this.selectedBuildPiece,
      x: this.ghostPos.x,
      y: this.ghostPos.y,
      z: this.ghostPos.z,
      rotationY: this.buildRotationStep * (Math.PI / 2),
      level: 0,
    };

    this.instantiatePlacedPiece(data);
    this.saveBuildings();
    this.multiplayerBridge?.onLocalBuildPlace(data);
    this.audio.playBuildSound();
    this.emitHudState(true);
  }

  public removeTargetBuildPiece(): void {
    if (!this.isBuildMode || !this.targetRemoveEntry) return;
    this.audio.unlock();
    const target = this.targetRemoveEntry;
    this.scene.remove(target.group);
    this.scene.remove(target.hitBox);
    this.builtEntries = this.builtEntries.filter((e) => e !== target);
    this.targetRemoveEntry = null;
    this.saveBuildings();
    this.multiplayerBridge?.onLocalBuildRemove(target.data.id);
    this.audio.playRemoveSound();
    this.emitHudState(true);
  }

  private instantiatePlacedPiece(data: PlacedBuildPiece): void {
    if (this.builtEntries.some((e) => e.data.id === data.id)) return;
    const group = createBuildPieceModel(data.type, this.textures, false);
    group.position.set(data.x, data.y, data.z);
    group.rotation.y = data.rotationY;
    this.scene.add(group);

    const boxH = data.type === 'planks' ? 0.35 : data.type === 'roof' ? 1.3 : 2.4;
    const hitGeo = new THREE.BoxGeometry(GRID_SIZE, boxH, GRID_SIZE);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitBox = new THREE.Mesh(hitGeo, hitMat);
    hitBox.position.set(data.x, data.y + boxH * 0.5, data.z);
    hitBox.userData.pieceId = data.id;
    this.scene.add(hitBox);

    this.builtEntries.push({ data, group, hitBox });
  }

  private saveBuildings(): void {
    try {
      const payload = this.builtEntries.map((e) => e.data);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }

  private loadSavedBuildings(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const items = JSON.parse(raw) as PlacedBuildPiece[];
      if (Array.isArray(items)) {
        for (const item of items) {
          if (item && typeof item.x === 'number' && typeof item.z === 'number') {
            this.instantiatePlacedPiece(item);
          }
        }
      }
    } catch {
      // Ignore corrupted local storage
    }
  }

  public toggleSound(): void {
    this.audio.setEnabled(!this.audio.isEnabled());
    this.emitHudState(true);
  }

  public focusIslandHeading(islandId: string): void {
    const island = ISLANDS.find((i) => i.id === islandId);
    if (!island) return;
    const dx = island.centerX - this.playerX;
    const dz = island.centerZ - this.playerZ;
    // Camera forward is (-sin(cameraYaw), -cos(cameraYaw)), so to look at (dx, dz):
    this.cameraYaw = Math.atan2(-dx, -dz);
    this.cameraPitch = 0;
    this.showToast(`Looking toward ${island.name}`);
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastUntil = this.elapsed + 3.4;
  }

  private updateGhostPlacement(): void {
    if (!this.isBuildMode || !this.ghostGroup) return;

    // First-person aim projection along camera look direction (6m ahead)
    const fwdX = -Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    let aimX = this.playerX + fwdX * 6.0;
    let aimZ = this.playerZ + fwdZ * 6.0;

    this.targetRemoveEntry = null;
    if (this.builtEntries.length > 0) {
      // Raycast from center crosshair or cursor
      const ndc = this.hasPointerHover ? this.pointerNdc : _vec3A.set(0, 0, 0);
      this.raycaster.setFromCamera(ndc as unknown as THREE.Vector2, this.camera);
      const hitBoxes = this.builtEntries.map((e) => e.hitBox);
      const hits = this.raycaster.intersectObjects(hitBoxes, false);
      if (hits.length > 0 && hits[0].distance < 22) {
        const pieceId = hits[0].object.userData.pieceId as string;
        const found = this.builtEntries.find((e) => e.data.id === pieceId) ?? null;
        if (found) {
          this.targetRemoveEntry = found;
          aimX = found.data.x;
          aimZ = found.data.z;
        }
      }
    }

    if (!this.targetRemoveEntry && this.builtEntries.length > 0) {
      let bestDist = 4.2;
      for (const entry of this.builtEntries) {
        const d = Math.hypot(entry.data.x - aimX, entry.data.z - aimZ);
        if (d < bestDist) {
          bestDist = d;
          this.targetRemoveEntry = entry;
        }
      }
    }

    const snapX = Math.round(aimX / GRID_SIZE) * GRID_SIZE;
    const snapZ = Math.round(aimZ / GRID_SIZE) * GRID_SIZE;
    const terrainY = getGroundHeightAt(snapX, snapZ);

    const sameCell = this.builtEntries.filter(
      (e) => Math.abs(e.data.x - snapX) < 0.25 && Math.abs(e.data.z - snapZ) < 0.25
    );

    let snapY = Math.max(SEA_LEVEL - 0.8, terrainY);
    const hasPillar = sameCell.find((e) => e.data.type === 'pillar');
    const hasPlanks = sameCell.find((e) => e.data.type === 'planks');
    const hasWall = sameCell.find((e) => e.data.type === 'wall' || e.data.type === 'window' || e.data.type === 'door');

    if (this.selectedBuildPiece === 'planks') {
      if (hasPillar) snapY = hasPillar.data.y + 2.4;
      else if (hasWall) snapY = hasWall.data.y + 2.4;
    } else if (
      this.selectedBuildPiece === 'wall' ||
      this.selectedBuildPiece === 'window' ||
      this.selectedBuildPiece === 'door'
    ) {
      if (hasPlanks) snapY = hasPlanks.data.y + 0.22;
      else if (hasWall) snapY = hasWall.data.y + 2.4;
    } else if (this.selectedBuildPiece === 'roof') {
      if (hasWall) snapY = hasWall.data.y + 2.4;
      else if (hasPlanks) snapY = hasPlanks.data.y + 2.62;
    }

    this.ghostPos.set(snapX, snapY, snapZ);
    this.ghostGroup.position.copy(this.ghostPos);

    const distFromPlayer = Math.hypot(snapX - this.playerX, snapZ - this.playerZ);
    const allowWater = this.selectedBuildPiece === 'pillar' || this.selectedBuildPiece === 'planks';
    this.ghostValid = distFromPlayer < 24 && (terrainY > -0.6 || (allowWater && terrainY > -2.2));

    this.ghostGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        mat.emissive.setHex(this.ghostValid ? 0x0ea5e9 : 0xef4444);
        mat.emissiveIntensity = 0.35;
      }
    });
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(0.05, this.clock.getDelta());
    this.elapsed += delta;
    this.waterUniforms.uTime.value = this.elapsed;

    if (this.isPreviewMode) {
      const angle = this.elapsed * 0.14;
      this.camera.position.set(Math.cos(angle) * 58, 22, Math.sin(angle) * 58);
      this.camera.lookAt(0, 4, 0);
    } else {
      this.updateSimulation(delta);
    }

    this.sunLight.position.set(this.playerX + 42, 72, this.playerZ + 34);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);
    this.sunLight.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);

    if (this.elapsed - this.lastHudEmit > 0.12) {
      this.emitHudState(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public selectSinkingStyle(vesselInstanceId: string, style: SinkingStyle): void {
    this.audio.unlock();
    if (this.pendingSinkingChoice?.vesselInstanceId === vesselInstanceId) {
      this.pendingSinkingChoice = null;
    }
    const v = this.vessels.find((item) => item.instanceId === vesselInstanceId);
    if (!v) {
      this.emitHudState(true);
      return;
    }
    this.applySinkingStyle(v, style);
    this.multiplayerBridge?.onLocalVesselSinkStyle(vesselInstanceId, style);
    this.emitHudState(true);
  }

  private createClippedHalfGroup(
    sourceGroup: THREE.Group,
    clipPlane: THREE.Plane,
    wakeRing: THREE.Mesh,
    splitMaterials: THREE.Material[]
  ): THREE.Group {
    const clone = sourceGroup.clone(true);
    clone.rotation.order = 'YXZ';
    clone.visible = true;
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry === wakeRing.geometry) {
        mesh.visible = false;
        return;
      }
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => {
          const cloned = m.clone();
          cloned.clippingPlanes = [clipPlane];
          cloned.clipShadows = true;
          splitMaterials.push(cloned);
          return cloned;
        });
      } else if (mesh.material) {
        const cloned = mesh.material.clone();
        cloned.clippingPlanes = [clipPlane];
        cloned.clipShadows = true;
        splitMaterials.push(cloned);
        mesh.material = cloned;
      }
    });
    return clone;
  }

  private applySinkingStyle(v: SpawnedVessel, style: SinkingStyle): void {
    v.awaitingSinkChoice = false;
    v.sinkingStyle = style;
    v.sinkTimer = 0;

    if (style === 'split') {
      const bowClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const sternClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
      const splitMaterials: THREE.Material[] = [];

      const splitBowGroup = this.createClippedHalfGroup(
        v.visual.group,
        bowClipPlane,
        v.visual.wakeRing,
        splitMaterials
      );
      const splitSternGroup = this.createClippedHalfGroup(
        v.visual.group,
        sternClipPlane,
        v.visual.wakeRing,
        splitMaterials
      );

      splitBowGroup.position.set(v.x, SEA_LEVEL, v.z);
      splitSternGroup.position.set(v.x, SEA_LEVEL, v.z);
      splitBowGroup.rotation.set(0, v.yaw, 0, 'YXZ');
      splitSternGroup.rotation.set(0, v.yaw, 0, 'YXZ');

      v.visual.group.visible = false;
      this.scene.add(splitBowGroup, splitSternGroup);

      v.bowClipPlane = bowClipPlane;
      v.sternClipPlane = sternClipPlane;
      v.splitBowGroup = splitBowGroup;
      v.splitSternGroup = splitSternGroup;
      v.splitMaterials = splitMaterials;
      v.sinkingFunnelTargets = v.visual.funnels.map((funnel) => {
        const isBow = funnel.zPos >= 0;
        const activeObj = (isBow ? splitBowGroup : splitSternGroup).getObjectByName(funnel.name) ?? null;
        const hiddenObj = (isBow ? splitSternGroup : splitBowGroup).getObjectByName(funnel.name);
        if (hiddenObj) hiddenObj.visible = false;
        return activeObj;
      });
      v.fallenFunnels = v.visual.funnels.map(() => false);
      this.audio.playExplosionSound();
      this.showToast(
        `${v.spec.name} splits in half! Sinking over ${Math.round(v.spec.sinkDurationSec)}s — Press E to abandon ship`
      );
    } else {
      v.sinkingFunnelTargets = v.visual.funnels.map((funnel) => funnel.pivot);
      v.fallenFunnels = v.visual.funnels.map(() => false);
      this.audio.playHullCrunchSound();
      const labelMap: Record<Exclude<SinkingStyle, 'split'>, string> = {
        port: 'capsizes to Port (Left)',
        starboard: 'capsizes to Starboard (Right)',
        bow: 'plunges by the Bow (Front)',
        stern: 'settles by the Stern (Back)',
      };
      const actionLabel = labelMap[style] ?? 'capsizes';
      this.showToast(
        `${v.spec.name} ${actionLabel}! Sinking over ${Math.round(v.spec.sinkDurationSec)}s — Press E to abandon ship`
      );
    }
  }

  private cleanupVesselSceneObjects(v: SpawnedVessel): void {
    this.scene.remove(v.visual.group);
    if (v.splitBowGroup) this.scene.remove(v.splitBowGroup);
    if (v.splitSternGroup) this.scene.remove(v.splitSternGroup);
    if (v.splitMaterials) {
      for (const m of v.splitMaterials) m.dispose();
    }
  }

  private spawnExplosion(x: number, y: number, z: number, scale = 1): void {
    const geo = new THREE.SphereGeometry(1.4 * scale, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff7b29,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.6, z);
    this.scene.add(mesh);
    this.explosions.push({ mesh, age: 0 });
  }

  private damageVessel(v: SpawnedVessel, damage: number, causeLabel: string, hitX: number, hitZ: number): void {
    if (v.sinking || this.elapsed < v.hitCooldownUntil) return;
    v.hitCooldownUntil = this.elapsed + 1.1;
    v.hull = Math.max(0, v.hull - damage);

    if (causeLabel === 'Sea Mine') {
      this.audio.playExplosionSound();
      this.spawnExplosion(hitX, SEA_LEVEL, hitZ, v.spec.worldLength > 20 ? 2.4 : 1.4);
    } else {
      this.audio.playHullCrunchSound();
      v.speed *= -0.25;
    }

    if (v.hull <= 0) {
      v.sinking = true;
      v.sinkTimer = 0;
      v.speed = 0;
      v.sinkCause = causeLabel;

      const isPlayerAboard = this.activeVesselInstanceId === v.instanceId;

      if (isPlayerAboard) {
        v.awaitingSinkChoice = true;
        this.pendingSinkingChoice = {
          vesselInstanceId: v.instanceId,
          vesselName: v.spec.name,
          vesselLength: v.spec.lengthLabel,
          causeLabel,
        };
        this.multiplayerBridge?.onLocalVesselSinkStart({
          instanceId: v.instanceId,
          awaitingSinkChoice: true,
          sinkingStyle: null,
          sinkCause: causeLabel,
        });
        this.showToast(`${v.spec.name} struck ${causeLabel}! Choose how the ship sinks.`);
      } else {
        const unmannedStyles: SinkingStyle[] =
          v.spec.worldLength >= 25
            ? ['split', 'bow', 'stern', 'port', 'starboard']
            : ['bow', 'stern', 'port', 'starboard'];
        const autoStyle = unmannedStyles[Math.floor(Math.random() * unmannedStyles.length)];
        this.applySinkingStyle(v, autoStyle);
        this.multiplayerBridge?.onLocalVesselSinkStart({
          instanceId: v.instanceId,
          awaitingSinkChoice: false,
          sinkingStyle: autoStyle,
          sinkCause: causeLabel,
        });
      }
    } else {
      const hullPct = Math.max(0, Math.round((v.hull / v.spec.maxHull) * 100));
      this.showToast(`${v.spec.name} struck ${causeLabel} — Hull ${hullPct}% (${Math.round(v.hull)}/${v.spec.maxHull} HP)`);
    }
    this.emitHudState(true);
  }

  private updateSimulation(dt: number): void {
    for (const v of this.vessels) {
      v.prevX = v.x;
      v.prevZ = v.z;
      v.prevYaw = v.yaw;
    }

    const activeVessel = this.activeVesselInstanceId
      ? this.vessels.find((v) => v.instanceId === this.activeVesselInstanceId) ?? null
      : null;

    if (activeVessel) {
      if (!activeVessel.sinking) {
        const targetSpeed = this.input.moveY * activeVessel.spec.maxSpeed;
        activeVessel.speed = THREE.MathUtils.damp(activeVessel.speed, targetSpeed, 2.0, dt);

        const steerStrength = Math.abs(activeVessel.speed) > 0.6 ? Math.sign(activeVessel.speed) : 1;
        const targetTurn = -this.input.moveX * activeVessel.spec.turnRate * steerStrength;
        activeVessel.turnVel = THREE.MathUtils.damp(activeVessel.turnVel, targetTurn, 6.0, dt);

        const yawDelta = activeVessel.turnVel * dt;
        activeVessel.yaw += yawDelta;
        this.cameraYaw += yawDelta;

        const nextX = activeVessel.x + Math.sin(activeVessel.yaw) * activeVessel.speed * dt;
        const nextZ = activeVessel.z + Math.cos(activeVessel.yaw) * activeVessel.speed * dt;
        const hullDraft = activeVessel.spec.worldLength > 20 ? -0.9 : -0.25;

        const bowX = nextX + Math.sin(activeVessel.yaw) * (activeVessel.spec.worldLength * 0.4);
        const bowZ = nextZ + Math.cos(activeVessel.yaw) * (activeVessel.spec.worldLength * 0.4);

        if (getGroundHeightAt(nextX, nextZ) < hullDraft && getGroundHeightAt(bowX, bowZ) < hullDraft) {
          activeVessel.x = nextX;
          activeVessel.z = nextZ;
        } else {
          if (getGroundHeightAt(nextX, activeVessel.z) < hullDraft) {
            activeVessel.x = nextX;
          } else if (getGroundHeightAt(activeVessel.x, nextZ) < hullDraft) {
            activeVessel.z = nextZ;
          } else {
            activeVessel.speed *= 0.2;
          }
        }

        activeVessel.x = THREE.MathUtils.clamp(activeVessel.x, -760, 760);
        activeVessel.z = THREE.MathUtils.clamp(activeVessel.z, -760, 760);
      } else {
        activeVessel.speed = 0;
        activeVessel.turnVel = 0;
      }

      this.playerX = activeVessel.x;
      this.playerZ = activeVessel.z;
      this.playerY = SEA_LEVEL + activeVessel.spec.helmHeight;
      this.playerYaw = activeVessel.yaw;
      this.playerVelY = 0;
    }

    // Interpolate remote-controlled vessels smoothly
    for (const v of this.vessels) {
      if (
        v.instanceId !== this.activeVesselInstanceId &&
        !v.sinking &&
        v.remoteTargetX !== undefined &&
        v.remoteTargetZ !== undefined &&
        v.remoteTargetYaw !== undefined
      ) {
        const lerpAlpha = 1 - Math.exp(-10 * dt);
        v.x = THREE.MathUtils.lerp(v.x, v.remoteTargetX, lerpAlpha);
        v.z = THREE.MathUtils.lerp(v.z, v.remoteTargetZ, lerpAlpha);
        const dYaw = Math.atan2(Math.sin(v.remoteTargetYaw - v.yaw), Math.cos(v.remoteTargetYaw - v.yaw));
        v.yaw += dYaw * lerpAlpha;
      }
    }

    // Collidable Ships: resolve ship-to-ship hull overlaps cleanly
    this.resolveVesselCollisions();

    if (activeVessel) {
      this.playerX = activeVessel.x;
      this.playerZ = activeVessel.z;
    } else {
      // Carry player smoothly if standing on a moving vessel's walkable deck
      if (this.boardedDeckVesselId) {
        const deckVessel = this.vessels.find((v) => v.instanceId === this.boardedDeckVesselId);
        if (deckVessel && !deckVessel.sinking) {
          const dvx = deckVessel.x - deckVessel.prevX;
          const dvz = deckVessel.z - deckVessel.prevZ;
          const dvyaw = deckVessel.yaw - deckVessel.prevYaw;
          if (Math.abs(dvyaw) > 0.00001) {
            const rx = this.playerX - deckVessel.prevX;
            const rz = this.playerZ - deckVessel.prevZ;
            const cosD = Math.cos(dvyaw);
            const sinD = Math.sin(dvyaw);
            this.playerX = deckVessel.x + (rx * cosD + rz * sinD);
            this.playerZ = deckVessel.z + (-rx * sinD + rz * cosD);
            this.cameraYaw += dvyaw;
          } else {
            this.playerX += dvx;
            this.playerZ += dvz;
          }
        } else {
          this.boardedDeckVesselId = null;
        }
      }

      // On-foot first-person smaller explorer movement + jump physics + ship wall collision
      const fwdX = -Math.sin(this.cameraYaw);
      const fwdZ = -Math.cos(this.cameraYaw);
      const rightX = Math.cos(this.cameraYaw);
      const rightZ = -Math.sin(this.cameraYaw);

      let moveDirX = fwdX * this.input.moveY + rightX * this.input.moveX;
      let moveDirZ = fwdZ * this.input.moveY + rightZ * this.input.moveX;
      const mag = Math.hypot(moveDirX, moveDirZ);

      if (mag > 0.05) {
        moveDirX /= mag;
        moveDirZ /= mag;

        const currentH = getGroundHeightAt(this.playerX, this.playerZ);
        const speed = !this.boardedDeckVesselId && currentH < -0.25 ? 4.8 : 8.4;
        const step = Math.min(1, mag) * speed * dt;

        this.playerX = THREE.MathUtils.clamp(this.playerX + moveDirX * step, -740, 740);
        this.playerZ = THREE.MathUtils.clamp(this.playerZ + moveDirZ * step, -740, 740);
        this.playerYaw = Math.atan2(moveDirX, moveDirZ);
      }

      // Solid ship hull & enterable cabin wall collision
      this.resolvePlayerShipWallCollisions();

      const support = this.getSupportInfoAt(this.playerX, this.playerZ, this.playerY);
      this.playerVelY -= 24.0 * dt;
      this.playerY += this.playerVelY * dt;

      if (this.playerY <= support.y) {
        this.playerY = support.y;
        this.playerVelY = 0;
        this.isGrounded = true;
        this.boardedDeckVesselId = support.vesselId;
      } else {
        this.isGrounded = false;
        if (this.playerVelY > 1.5 && support.vesselId === null) {
          this.boardedDeckVesselId = null;
        }
      }
    }

    // Animate ocean hazards (icebergs, sea mines, underwater sea rocks)
    for (const h of this.hazards) {
      if (h.type === 'iceberg') {
        h.mesh.position.y = SEA_LEVEL + Math.sin(this.elapsed * 0.9 + h.phase) * 0.14;
        h.mesh.rotation.z = Math.sin(this.elapsed * 0.6 + h.phase) * 0.025;
      } else if (h.type === 'mine') {
        h.mesh.position.y = SEA_LEVEL + Math.sin(this.elapsed * 1.8 + h.phase) * 0.22;
        h.mesh.rotation.y += dt * 0.35;
      } else {
        h.mesh.position.y = SEA_LEVEL;
      }
    }

    // Update explosion flashes
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      const t = ex.age / 0.55;
      if (t >= 1) {
        this.scene.remove(ex.mesh);
        ex.mesh.geometry.dispose();
        (ex.mesh.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
      } else {
        ex.mesh.scale.setScalar(1 + t * 4.5);
        (ex.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
      }
    }

    // Vessel collision vs Icebergs, Sea Mines, and Underwater Sea Rocks + slow sinking animation
    const detonatedMineIds = new Set<string>();
    for (let i = this.vessels.length - 1; i >= 0; i--) {
      const v = this.vessels[i];

      if (v.sinking) {
        if (v.awaitingSinkChoice) {
          const listRoll = 0.09 + Math.sin(this.elapsed * 4.2) * 0.02;
          v.visual.group.position.set(v.x, SEA_LEVEL - 0.35, v.z);
          v.visual.group.rotation.set(0.05, v.yaw, listRoll);
          continue;
        }

        v.sinkTimer += dt;
        const duration = Math.max(2.5, v.spec.sinkDurationSec);
        const sinkFrac = Math.min(1, v.sinkTimer / duration);
        const ease = sinkFrac * sinkFrac * (1.5 - 0.5 * sinkFrac);
        const maxSubmerge = Math.max(6.5, v.spec.worldLength * 0.48 + v.spec.helmHeight);

        if (
          v.sinkingStyle === 'split' &&
          v.splitBowGroup &&
          v.splitSternGroup &&
          v.bowClipPlane &&
          v.sternClipPlane
        ) {
          const sinY = Math.sin(v.yaw);
          const cosY = Math.cos(v.yaw);
          const sep = sinkFrac * Math.max(2.2, v.spec.worldLength * 0.13);

          // Bow half floods nose-down (+X rot) and drifts forward
          const bowPitch = 0.86 * ease;
          const bowRoll = -0.22 * sinkFrac;
          v.splitBowGroup.position.set(
            v.x + sinY * sep,
            SEA_LEVEL - ease * maxSubmerge * 1.05,
            v.z + cosY * sep
          );
          v.splitBowGroup.rotation.set(bowPitch, v.yaw, bowRoll);

          // Stern half rears up (-X rot) early before plunging under
          const sternPeak = Math.sin(Math.min(1, sinkFrac * 1.3) * Math.PI * 0.68);
          const sternPitch = -0.92 * sternPeak;
          const sternRoll = 0.2 * sinkFrac;
          v.splitSternGroup.position.set(
            v.x - sinY * sep,
            SEA_LEVEL - ease * maxSubmerge * 0.92,
            v.z - cosY * sep
          );
          v.splitSternGroup.rotation.set(sternPitch, v.yaw, sternRoll);

          _vec3D.set(0, 0, 1).applyQuaternion(v.splitBowGroup.quaternion).normalize();
          v.bowClipPlane.setFromNormalAndCoplanarPoint(_vec3D, v.splitBowGroup.position);

          _vec3D.set(0, 0, -1).applyQuaternion(v.splitSternGroup.quaternion).normalize();
          v.sternClipPlane.setFromNormalAndCoplanarPoint(_vec3D, v.splitSternGroup.position);
        } else if (v.sinkingStyle === 'bow' || v.sinkingStyle === 'stern') {
          // Bow (+X pitch, nose down) or Stern (-X pitch, stern down) sinking
          const pitchSign = v.sinkingStyle === 'bow' ? 1 : -1;
          const sinkPitch = pitchSign * ease * 1.24;
          const slightList = -pitchSign * ease * 0.14;
          v.visual.group.position.set(v.x, SEA_LEVEL - ease * maxSubmerge, v.z);
          v.visual.group.rotation.set(sinkPitch, v.yaw, slightList);
        } else {
          // Port (-Z roll) or Starboard (+Z roll) capsize sinking
          const rollSign = v.sinkingStyle === 'port' ? -1 : 1;
          const capsizeRoll = rollSign * ease * 1.44;
          const trimPitch = ease * 0.28;
          v.visual.group.position.set(v.x, SEA_LEVEL - ease * maxSubmerge, v.z);
          v.visual.group.rotation.set(trimPitch, v.yaw, capsizeRoll);
        }

        // Collapse smokestack funnels sequentially under gravity as the ship goes down
        for (let fi = 0; fi < v.visual.funnels.length; fi++) {
          const fSpec = v.visual.funnels[fi];
          const fTarget = v.sinkingFunnelTargets?.[fi];
          if (!fTarget) continue;

          const fallT = THREE.MathUtils.clamp((sinkFrac - fSpec.triggerFrac) / 0.14, 0, 1);
          if (fallT > 0) {
            if (v.fallenFunnels && !v.fallenFunnels[fi]) {
              v.fallenFunnels[fi] = true;
              this.audio.playHullCrunchSound();
            }
            const fallEase = fallT * fallT;
            if (v.sinkingStyle === 'split') {
              const dir = fSpec.zPos >= 0 ? 1 : -1;
              fTarget.rotation.x = dir * fallEase * (dir > 0 ? 1.48 : 1.38);
              fTarget.rotation.z = fSpec.fallSide * fallEase * 0.4;
              fTarget.position.y = fSpec.baseY - fallEase * fSpec.height * 0.22;
            } else if (v.sinkingStyle === 'bow' || v.sinkingStyle === 'stern') {
              const dir = v.sinkingStyle === 'bow' ? 1 : -1;
              fTarget.rotation.x = dir * fallEase * (dir > 0 ? 1.48 : 1.38);
              fTarget.rotation.z = fSpec.fallSide * fallEase * 0.25;
              fTarget.position.y = fSpec.baseY - fallEase * fSpec.height * 0.22;
            } else {
              const rollSign = v.sinkingStyle === 'port' ? -1 : 1;
              fTarget.rotation.z = rollSign * fallEase * 1.15;
              fTarget.rotation.x = fallEase * 0.22;
              fTarget.position.y = fSpec.baseY - fallEase * fSpec.height * 0.28;
            }
          }
        }

        if (sinkFrac >= 1) {
          if (this.pendingSinkingChoice?.vesselInstanceId === v.instanceId) {
            this.pendingSinkingChoice = null;
          }
          if (this.activeVesselInstanceId === v.instanceId) {
            this.activeVesselInstanceId = null;
            this.playerY = SEA_LEVEL + 0.35;
            this.playerVelY = 3.5;
            this.isGrounded = false;
            this.showToast(`${v.spec.name} sank beneath the waves!`);
          }
          this.cleanupVesselSceneObjects(v);
          this.vessels.splice(i, 1);
          this.multiplayerBridge?.onLocalVesselRemove(v.instanceId);
        }
        continue;
      }

      // Check hazard collisions along bow, center, and stern of vessel
      const halfL = v.spec.worldLength * 0.42;
      const beamR = v.spec.worldBeam * 0.46;
      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);
      const probeOffsets = [0, halfL, -halfL * 0.75];

      for (const h of this.hazards) {
        if (detonatedMineIds.has(h.id)) continue;
        let hit = false;
        let hitPx = v.x;
        let hitPz = v.z;

        for (const pOff of probeOffsets) {
          const px = v.x + sinY * pOff;
          const pz = v.z + cosY * pOff;
          if (Math.hypot(px - h.x, pz - h.z) < beamR + h.radius) {
            hit = true;
            hitPx = h.x;
            hitPz = h.z;
            break;
          }
        }

        if (hit) {
          const isSmall = v.spec.worldLength <= 12;
          const isLarge = v.spec.worldLength >= 27;
          if (h.type === 'mine') {
            detonatedMineIds.add(h.id);
            this.damageVessel(v, isLarge ? 50 : 100, 'Sea Mine', hitPx, hitPz);
          } else if (h.type === 'iceberg') {
            this.damageVessel(v, isSmall ? 100 : isLarge ? 40 : 65, 'an Iceberg', hitPx, hitPz);
          } else {
            // Underwater sea rock
            this.damageVessel(v, isSmall ? 100 : isLarge ? 35 : 55, 'Underwater Sea Rocks', hitPx, hitPz);
          }
          break;
        }
      }

      if (v.sinking) continue;

      // Active self-healing hull regeneration (e.g. Goodness Ship & THE FREEDOM SHIP)
      if (v.spec.hullRegenPerSec && v.hull < v.spec.maxHull) {
        v.hull = Math.min(v.spec.maxHull, v.hull + v.spec.hullRegenPerSec * dt);
      }

      const stormSwellMult =
        this.activeWeatherEvent?.type === 'storm'
          ? 2.8
          : this.activeWeatherEvent?.type === 'tsunami'
            ? 1.9
            : 1.0;

      let tsunamiSurgeY = 0;
      let tsunamiPitchBoost = 0;
      if (this.activeWeatherEvent?.type === 'tsunami') {
        const ev = this.activeWeatherEvent;
        const dx = v.x - ev.tsunamiX;
        const dz = v.z - ev.tsunamiZ;
        const along = dx * ev.tsunamiDirX + dz * ev.tsunamiDirZ;
        const perp = Math.abs(-dx * ev.tsunamiDirZ + dz * ev.tsunamiDirX);
        if (Math.abs(along) < 18 && perp < 130) {
          const proximity = 1 - Math.abs(along) / 18;
          tsunamiSurgeY = proximity * 6.5;
          tsunamiPitchBoost = proximity * 0.24;
          if (!ev.hitVesselIds.has(v.instanceId)) {
            ev.hitVesselIds.add(v.instanceId);
            const isSmall = v.spec.worldLength <= 12;
            const isLarge = v.spec.worldLength >= 27;
            this.damageVessel(v, isSmall ? 85 : isLarge ? 35 : 55, 'a Tsunami Wave', v.x, v.z);
            if (v.sinking) continue;
          }
        }
      }

      if (this.activeWeatherEvent?.type === 'tornado') {
        const ev = this.activeWeatherEvent;
        const dx = ev.tornadoX - v.x;
        const dz = ev.tornadoZ - v.z;
        const dist = Math.hypot(dx, dz);
        const outerR = 32 + v.spec.worldBeam * 0.35;
        if (dist < outerR) {
          const pullStrength = 1 - dist / outerR;
          const spinRate = (v.spec.worldLength <= 12 ? 2.2 : v.spec.worldLength >= 27 ? 0.45 : 1.15) * pullStrength;
          v.yaw += spinRate * dt;
          if (v.instanceId === this.activeVesselInstanceId) {
            this.cameraYaw += spinRate * dt;
          }
          if (dist > 1.5) {
            const pullSpeed = (v.spec.worldLength >= 27 ? 3.5 : 9.0) * pullStrength;
            v.x += (dx / dist) * pullSpeed * dt;
            v.z += (dz / dist) * pullSpeed * dt;
          }
          if (dist < 19 + v.spec.worldBeam * 0.3) {
            const isSmall = v.spec.worldLength <= 12;
            const isLarge = v.spec.worldLength >= 27;
            this.damageVessel(v, isSmall ? 100 : isLarge ? 30 : 50, 'a Tornado', ev.tornadoX, ev.tornadoZ);
            if (v.sinking) continue;
          }
        }
      }

      const waveAmp = (v.spec.worldLength > 90 ? 0.04 : v.spec.worldLength > 25 ? 0.06 : 0.14) * stormSwellMult;
      const waveY =
        Math.sin(v.x * 0.08 + this.elapsed * 1.35) * waveAmp +
        Math.cos(v.z * 0.075 - this.elapsed * 1.1) * waveAmp +
        tsunamiSurgeY;
      const pitch =
        Math.sin(this.elapsed * 1.5 + v.x * 0.1) * 0.025 * stormSwellMult -
        (v.speed / 35) * 0.03 +
        tsunamiPitchBoost;
      const roll =
        Math.cos(this.elapsed * 1.2 + v.z * 0.1) * 0.025 * stormSwellMult - v.turnVel * 0.05;

      v.visual.group.position.set(v.x, SEA_LEVEL + waveY, v.z);
      v.visual.group.rotation.set(pitch, v.yaw, roll);

      if (v.visual.rudder) {
        v.visual.rudder.rotation.y = THREE.MathUtils.clamp(-v.turnVel * 0.25, -0.45, 0.45);
      }

      const wakeMat = v.visual.wakeRing.material as THREE.MeshBasicMaterial;
      const speedNorm = Math.min(1, Math.abs(v.speed) / 16);
      wakeMat.opacity = 0.08 + speedNorm * 0.34;
      const pulse = 1 + Math.sin(this.elapsed * 4) * 0.03 + speedNorm * 0.16;
      const aspect = v.spec.worldLength / Math.max(1, v.spec.worldBeam);
      v.visual.wakeRing.scale.set(pulse, aspect * pulse, 1);
    }

    this.updateUnexpectedEvents(dt);

    if (detonatedMineIds.size > 0) {
      this.hazards = this.hazards.filter((h) => {
        if (detonatedMineIds.has(h.id)) {
          this.scene.remove(h.mesh);
          return false;
        }
        return true;
      });
    }

    if (this.isBuildMode) {
      this.updateGhostPlacement();
    }

    // Check island discovery
    const nearest = getNearestIsland(this.playerX, this.playerZ);
    const groundHere = getGroundHeightAt(this.playerX, this.playerZ);
    const onThisIsland = groundHere > -0.25 && nearest.edgeDist < 10;

    if (onThisIsland) {
      if (this.currentIslandId !== nearest.island.id) {
        this.currentIslandId = nearest.island.id;
        if (!this.discoveredIds.has(nearest.island.id)) {
          this.discoveredIds.add(nearest.island.id);
          this.audio.playDiscoveryChime();
          this.discoveryBanner = {
            name: `Discovered ${nearest.island.name}`,
            subtitle: nearest.island.subtitle,
          };
          this.discoveryUntil = this.elapsed + 4.2;
        } else {
          this.discoveryBanner = {
            name: nearest.island.name,
            subtitle: nearest.island.subtitle,
          };
          this.discoveryUntil = this.elapsed + 2.8;
        }
      }
    } else if (nearest.edgeDist > 16) {
      this.currentIslandId = null;
    }

    // First-Person Camera Position & Look Target (smaller player eye height)
    if (activeVessel) {
      if (activeVessel.sinking) {
        const refGroup =
          activeVessel.sinkingStyle === 'split'
            ? (activeVessel.spec.helmZ >= 0 ? activeVessel.splitBowGroup : activeVessel.splitSternGroup) ??
              activeVessel.visual.group
            : activeVessel.visual.group;
        _vec3B
          .set(0, activeVessel.spec.helmHeight, activeVessel.spec.helmZ)
          .applyEuler(refGroup.rotation)
          .add(refGroup.position);

        if (!activeVessel.awaitingSinkChoice && _vec3B.y < SEA_LEVEL - 0.25) {
          this.activeVesselInstanceId = null;
          this.playerX = _vec3B.x;
          this.playerZ = _vec3B.z;
          this.playerY = SEA_LEVEL + 0.35;
          this.playerVelY = 3.8;
          this.isGrounded = false;
          this.showToast(`Abandoned ${activeVessel.spec.name} as it slipped beneath the waves!`);
          this.emitHudState(true);
        }
        this.camPos.lerp(_vec3B, 1 - Math.exp(-22 * dt));
      } else {
        const waveY =
          Math.sin(activeVessel.x * 0.08 + this.elapsed * 1.35) *
          (activeVessel.spec.worldLength > 90 ? 0.04 : activeVessel.spec.worldLength > 25 ? 0.06 : 0.14);
        const helmLocalZ = activeVessel.spec.helmZ;
        const eyeX = activeVessel.x + Math.sin(activeVessel.yaw) * helmLocalZ;
        const eyeZ = activeVessel.z + Math.cos(activeVessel.yaw) * helmLocalZ;
        const eyeY = SEA_LEVEL + waveY + activeVessel.spec.helmHeight;
        _vec3B.set(eyeX, eyeY, eyeZ);
        this.camPos.lerp(_vec3B, 1 - Math.exp(-22 * dt));
      }
    } else {
      const walkBob =
        this.isGrounded && Math.hypot(this.input.moveX, this.input.moveY) > 0.1
          ? Math.sin(this.elapsed * 12) * 0.032
          : 0;
      _vec3B.set(this.playerX, this.playerY + this.playerEyeHeight + walkBob, this.playerZ);
      this.camPos.lerp(_vec3B, 1 - Math.exp(-28 * dt));
    }

    const lookDirX = -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch);
    const lookDirY = Math.sin(this.cameraPitch);
    const lookDirZ = -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch);

    _vec3C.set(
      this.camPos.x + lookDirX * 25,
      this.camPos.y + lookDirY * 25,
      this.camPos.z + lookDirZ * 25
    );
    this.camLook.copy(_vec3C);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Update remote multiplayer players & broadcast local position/vessel state
    this.updateRemotePlayers(dt);
    this.broadcastMultiplayerState(activeVessel);
  }

  private updateRemotePlayers(dt: number): void {
    const lerpAlpha = 1 - Math.exp(-12 * dt);
    for (const rp of this.remotePlayers.values()) {
      const prevX = rp.currentX;
      const prevZ = rp.currentZ;
      rp.currentX = THREE.MathUtils.lerp(rp.currentX, rp.targetX, lerpAlpha);
      rp.currentY = THREE.MathUtils.lerp(rp.currentY, rp.targetY, lerpAlpha);
      rp.currentZ = THREE.MathUtils.lerp(rp.currentZ, rp.targetZ, lerpAlpha);
      const dYaw = Math.atan2(Math.sin(rp.targetYaw - rp.currentYaw), Math.cos(rp.targetYaw - rp.currentYaw));
      rp.currentYaw += dYaw * lerpAlpha;

      rp.rig.group.position.set(rp.currentX, rp.currentY, rp.currentZ);
      rp.rig.group.rotation.y = rp.currentYaw;
      rp.sprite.position.set(rp.currentX, rp.currentY + 1.45, rp.currentZ);

      const moveDist = Math.hypot(rp.currentX - prevX, rp.currentZ - prevZ) / Math.max(0.001, dt);
      if (moveDist > 0.35 && !rp.info.isSailing) {
        rp.walkPhase += dt * 11;
        const swing = Math.sin(rp.walkPhase) * 0.55;
        rp.rig.leftLeg.rotation.x = swing;
        rp.rig.rightLeg.rotation.x = -swing;
        rp.rig.leftArm.rotation.x = -swing * 0.7;
        rp.rig.rightArm.rotation.x = swing * 0.7;
      } else {
        rp.rig.leftLeg.rotation.x *= 0.85;
        rp.rig.rightLeg.rotation.x *= 0.85;
        rp.rig.leftArm.rotation.x *= 0.85;
        rp.rig.rightArm.rotation.x *= 0.85;
      }
    }
  }

  private broadcastMultiplayerState(activeVessel: SpawnedVessel | null): void {
    if (!this.multiplayerBridge) return;
    if (this.elapsed - this.lastPlayerNetSyncAt >= 0.06) {
      this.lastPlayerNetSyncAt = this.elapsed;
      this.multiplayerBridge.onLocalPlayerState({
        x: this.playerX,
        y: this.playerY,
        z: this.playerZ,
        yaw: this.playerYaw,
        activeVesselInstanceId: activeVessel?.instanceId ?? null,
        isSailing: Boolean(activeVessel),
      });
    }
    if (activeVessel && !activeVessel.sinking && this.elapsed - this.lastVesselNetSyncAt >= 0.07) {
      this.lastVesselNetSyncAt = this.elapsed;
      this.multiplayerBridge.onLocalVesselUpdate({
        instanceId: activeVessel.instanceId,
        x: activeVessel.x,
        z: activeVessel.z,
        yaw: activeVessel.yaw,
        speed: activeVessel.speed,
        hull: activeVessel.hull,
      });
    }
  }

  public setMultiplayerBridge(bridge: MultiplayerEngineBridge | null, localPlayerId?: string): void {
    this.multiplayerBridge = bridge;
    if (localPlayerId) {
      this.localPlayerId = localPlayerId;
    }
  }

  public getRoomSnapshot(): {
    x: number;
    y: number;
    z: number;
    yaw: number;
    vessels: NetworkVesselState[];
    builtPieces: PlacedBuildPiece[];
  } {
    return {
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      yaw: this.playerYaw,
      vessels: this.vessels.map((v) => ({
        instanceId: v.instanceId,
        specId: v.spec.id,
        ownerId: v.ownerId,
        x: v.x,
        z: v.z,
        yaw: v.yaw,
        speed: v.speed,
        hull: v.hull,
        sinking: v.sinking,
        sinkingStyle: v.sinkingStyle,
        awaitingSinkChoice: v.awaitingSinkChoice,
        sinkCause: v.sinkCause,
      })),
      builtPieces: this.builtEntries.map((e) => e.data),
    };
  }

  public applyServerJoinSnapshot(payload: {
    playerId: string;
    players: RemotePlayerState[];
    vessels: NetworkVesselState[];
    builtPieces: PlacedBuildPiece[];
  }): void {
    this.localPlayerId = payload.playerId;

    // Clear old remote players
    this.clearMultiplayerRemotePlayers();
    for (const p of payload.players) {
      if (p.id !== this.localPlayerId) {
        this.upsertRemotePlayer(p);
      }
    }

    // Sync room vessels cleanly if joining another player's existing room
    if (payload.vessels.length > 0) {
      const incomingIds = new Set(payload.vessels.map((v) => v.instanceId));
      const hadLocalMatch = this.vessels.some((v) => incomingIds.has(v.instanceId));
      if (!hadLocalMatch) {
        this.activeVesselInstanceId = null;
        this.boardedDeckVesselId = null;
        for (const old of this.vessels) {
          this.cleanupVesselSceneObjects(old);
        }
        this.vessels = [];
      }
      for (const nv of payload.vessels) {
        this.applyRemoteVesselSpawn(nv);
      }
    }

    // Sync room buildings idempotently
    for (const piece of payload.builtPieces) {
      this.applyRemoteBuildPlace(piece);
    }

    this.emitHudState(true);
  }

  public clearMultiplayerRemotePlayers(): void {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.group);
      this.scene.remove(rp.sprite);
      rp.sprite.material.map?.dispose();
      rp.sprite.material.dispose();
    }
    this.remotePlayers.clear();
  }

  public upsertRemotePlayer(player: RemotePlayerState): void {
    if (player.id === this.localPlayerId) return;
    const existing = this.remotePlayers.get(player.id);
    if (existing) {
      existing.info = player;
      existing.targetX = player.x;
      existing.targetY = player.y;
      existing.targetZ = player.z;
      existing.targetYaw = player.yaw;
      return;
    }

    const rig = createExplorerModel(this.textures);
    rig.group.scale.setScalar(0.62);
    rig.group.position.set(player.x, player.y, player.z);
    rig.group.rotation.y = player.yaw;
    this.scene.add(rig.group);

    const sprite = createNameplateSprite(player.name, player.color);
    sprite.position.set(player.x, player.y + 1.45, player.z);
    this.scene.add(sprite);

    this.remotePlayers.set(player.id, {
      info: player,
      rig,
      sprite,
      currentX: player.x,
      currentY: player.y,
      currentZ: player.z,
      currentYaw: player.yaw,
      targetX: player.x,
      targetY: player.y,
      targetZ: player.z,
      targetYaw: player.yaw,
      walkPhase: 0,
    });
  }

  public removeRemotePlayer(playerId: string): void {
    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    this.scene.remove(rp.rig.group);
    this.scene.remove(rp.sprite);
    rp.sprite.material.map?.dispose();
    rp.sprite.material.dispose();
    this.remotePlayers.delete(playerId);
  }

  public applyRemoteVesselSpawn(nv: NetworkVesselState): void {
    const existing = this.vessels.find((v) => v.instanceId === nv.instanceId);
    if (existing) return;
    const spec = VESSEL_CATALOG.find((s) => s.id === nv.specId) ?? VESSEL_CATALOG[0];
    const spawned = this.createVesselAt(spec, nv.x, nv.z, nv.yaw, false, {
      instanceId: nv.instanceId,
      ownerId: nv.ownerId,
      hull: nv.hull,
      sinking: nv.sinking,
    });
    if (spawned && nv.sinking && nv.sinkingStyle) {
      this.applySinkingStyle(spawned, nv.sinkingStyle);
    }
    this.emitHudState(true);
  }

  public applyRemoteVesselUpdate(nv: NetworkVesselState): void {
    const v = this.vessels.find((item) => item.instanceId === nv.instanceId);
    if (!v) {
      this.applyRemoteVesselSpawn(nv);
      return;
    }
    if (v.instanceId === this.activeVesselInstanceId) return;
    v.ownerId = nv.ownerId;
    v.remoteTargetX = nv.x;
    v.remoteTargetZ = nv.z;
    v.remoteTargetYaw = nv.yaw;
    v.speed = nv.speed;
    v.hull = nv.hull;
  }

  public applyRemoteVesselSinkStart(payload: {
    instanceId: string;
    awaitingSinkChoice: boolean;
    sinkingStyle: SinkingStyle | null;
    sinkCause: string;
  }): void {
    const v = this.vessels.find((item) => item.instanceId === payload.instanceId);
    if (!v || v.sinking) return;
    v.sinking = true;
    v.sinkTimer = 0;
    v.speed = 0;
    v.sinkCause = payload.sinkCause;
    v.awaitingSinkChoice = payload.awaitingSinkChoice;
    if (payload.sinkingStyle && !payload.awaitingSinkChoice) {
      this.applySinkingStyle(v, payload.sinkingStyle);
    }
    this.emitHudState(true);
  }

  public applyRemoteVesselSinkStyle(instanceId: string, style: SinkingStyle): void {
    const v = this.vessels.find((item) => item.instanceId === instanceId);
    if (!v) return;
    v.sinking = true;
    this.applySinkingStyle(v, style);
    this.emitHudState(true);
  }

  public applyRemoteVesselRemove(instanceId: string): void {
    const idx = this.vessels.findIndex((item) => item.instanceId === instanceId);
    if (idx === -1) return;
    const v = this.vessels[idx];
    if (this.activeVesselInstanceId === instanceId) this.activeVesselInstanceId = null;
    if (this.boardedDeckVesselId === instanceId) this.boardedDeckVesselId = null;
    this.cleanupVesselSceneObjects(v);
    this.vessels.splice(idx, 1);
    this.emitHudState(true);
  }

  public applyRemoteBuildPlace(piece: PlacedBuildPiece): void {
    if (this.builtEntries.some((e) => e.data.id === piece.id)) return;
    this.instantiatePlacedPiece(piece);
    this.emitHudState(true);
  }

  public applyRemoteBuildRemove(pieceId: string): void {
    const entry = this.builtEntries.find((e) => e.data.id === pieceId);
    if (!entry) return;
    this.scene.remove(entry.group);
    this.scene.remove(entry.hitBox);
    this.builtEntries = this.builtEntries.filter((e) => e !== entry);
    if (this.targetRemoveEntry === entry) this.targetRemoveEntry = null;
    this.emitHudState(true);
  }

  private emitHudState(force: boolean): void {
    if (!force && this.disposed) return;
    this.lastHudEmit = this.elapsed;

    const nearest = getNearestIsland(this.playerX, this.playerZ);
    const activeVessel = this.activeVesselInstanceId
      ? this.vessels.find((v) => v.instanceId === this.activeVesselInstanceId) ?? null
      : null;
    const nearbyVessel = activeVessel ? null : this.findNearestBoardableVessel();

    const locationName = this.currentIslandId
      ? nearest.island.name
      : `Open Sea · Near ${nearest.island.name}`;

    const islandDistances: IslandDistanceInfo[] = ISLANDS.map((isl) => {
      const dx = isl.centerX - this.playerX;
      const dz = isl.centerZ - this.playerZ;
      const dist = Math.max(0, Math.round(Math.hypot(dx, dz) - isl.radius * 0.7));
      const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      return {
        island: isl,
        distance: dist,
        bearingDeg: Math.round(bearing),
        discovered: this.discoveredIds.has(isl.id),
      };
    });

    const headingDeg = Math.round(
      (((Math.atan2(-Math.sin(this.cameraYaw), -Math.cos(this.cameraYaw)) * 180) / Math.PI) + 360) % 360
    );

    this.onHudUpdate({
      currentLocationName: locationName,
      currentIslandId: this.currentIslandId,
      discoveredIslandIds: Array.from(this.discoveredIds),
      isSailing: Boolean(activeVessel),
      activeVesselId: activeVessel?.spec.id ?? null,
      activeVesselName: activeVessel?.spec.name ?? null,
      activeVesselLength: activeVessel?.spec.lengthLabel ?? null,
      nearbyVesselName: nearbyVessel?.spec.name ?? null,
      nearbyVesselLength: nearbyVessel?.spec.lengthLabel ?? null,
      isBuildMode: this.isBuildMode,
      selectedBuildPiece: this.selectedBuildPiece,
      buildRotationDeg: this.buildRotationStep * 90,
      canRemoveTarget: Boolean(this.targetRemoveEntry),
      builtCount: this.builtEntries.length,
      shipCount: this.vessels.length,
      headingDeg,
      speedKnots: activeVessel ? Math.round(Math.abs(activeVessel.speed) * 1.1) : 0,
      hullPercent: activeVessel
        ? Math.max(0, Math.min(100, Math.round((activeVessel.hull / activeVessel.spec.maxHull) * 100)))
        : 100,
      playerX: Math.round(this.playerX),
      playerZ: Math.round(this.playerZ),
      soundEnabled: this.audio.isEnabled(),
      islandDistances,
      toastMessage: this.elapsed < this.toastUntil ? this.toastMessage : null,
      discoveryBanner: this.elapsed < this.discoveryUntil ? this.discoveryBanner : null,
      pendingSinkingChoice: this.pendingSinkingChoice,
      activeEvent: this.getActiveEventBanner(),
    });
  }

  private getActiveEventBanner(): ActiveEventBanner | null {
    if (!this.activeWeatherEvent) return null;
    const ev = this.activeWeatherEvent;
    const secondsLeft = Math.max(1, Math.ceil(ev.endsAt - this.elapsed));
    if (ev.type === 'tsunami') {
      return {
        type: 'tsunami',
        title: 'Tsunami Wave Approaching',
        subtitle: 'A 19m tidal wave is sweeping across the sea!',
        secondsLeft,
      };
    }
    if (ev.type === 'storm') {
      return {
        type: 'storm',
        title: 'Tropical Storm',
        subtitle: 'Heavy swells, downpour, and lightning strikes!',
        secondsLeft,
      };
    }
    return {
      type: 'tornado',
      title: 'Waterspout Tornado',
      subtitle: 'Steer clear of the spinning vortex!',
      secondsLeft,
    };
  }

  private startNextUnexpectedEvent(): void {
    const type = this.eventOrder[this.eventCycleIndex % this.eventOrder.length];
    this.eventCycleIndex += 1;
    if (this.eventCycleIndex % this.eventOrder.length === 0) {
      // Shuffle order for unpredictability
      for (let i = this.eventOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = this.eventOrder[i];
        this.eventOrder[i] = this.eventOrder[j];
        this.eventOrder[j] = tmp;
      }
    }

    const angle = Math.random() * Math.PI * 2;

    if (type === 'tsunami') {
      const startDist = 215;
      const sx = this.playerX + Math.cos(angle) * startDist;
      const sz = this.playerZ + Math.sin(angle) * startDist;
      const dirX = -Math.cos(angle);
      const dirZ = -Math.sin(angle);
      const yaw = Math.atan2(dirX, dirZ);

      const tsunamiRig = createTsunamiWaveModel();
      tsunamiRig.group.position.set(sx, SEA_LEVEL, sz);
      tsunamiRig.group.rotation.y = yaw;
      this.scene.add(tsunamiRig.group);

      this.activeWeatherEvent = {
        type: 'tsunami',
        startedAt: this.elapsed,
        endsAt: this.elapsed + 19,
        tsunamiRig,
        tsunamiX: sx,
        tsunamiZ: sz,
        tsunamiDirX: dirX,
        tsunamiDirZ: dirZ,
        tsunamiYaw: yaw,
        hitVesselIds: new Set<string>(),
        hitPlayer: false,
        tornadoX: 0,
        tornadoZ: 0,
        tornadoDirX: 0,
        tornadoDirZ: 0,
        nextLightningAt: 0,
        lightningFlash: 0,
      };
      this.audio.playTsunamiSound();
      this.showToast('Unexpected Event: Tsunami wave spotted on the horizon!');
    } else if (type === 'tornado') {
      const spawnAng = this.cameraYaw + Math.PI + (Math.random() - 0.5) * 0.9;
      const sx = this.playerX + Math.sin(spawnAng) * 105;
      const sz = this.playerZ + Math.cos(spawnAng) * 105;
      const aimAng = Math.atan2(this.playerX - sx, this.playerZ - sz) + (Math.random() - 0.5) * 0.45;
      const tornadoRig = createTornadoModel();
      tornadoRig.group.position.set(sx, SEA_LEVEL, sz);
      this.scene.add(tornadoRig.group);

      this.activeWeatherEvent = {
        type: 'tornado',
        startedAt: this.elapsed,
        endsAt: this.elapsed + 24,
        tsunamiX: 0,
        tsunamiZ: 0,
        tsunamiDirX: 0,
        tsunamiDirZ: 0,
        tsunamiYaw: 0,
        hitVesselIds: new Set<string>(),
        hitPlayer: false,
        tornadoRig,
        tornadoX: sx,
        tornadoZ: sz,
        tornadoDirX: Math.sin(aimAng),
        tornadoDirZ: Math.cos(aimAng),
        nextLightningAt: 0,
        lightningFlash: 0,
      };
      this.audio.playTornadoSound();
      this.showToast('Unexpected Event: Waterspout Tornado forming nearby!');
    } else {
      this.activeWeatherEvent = {
        type: 'storm',
        startedAt: this.elapsed,
        endsAt: this.elapsed + 22,
        tsunamiX: 0,
        tsunamiZ: 0,
        tsunamiDirX: 0,
        tsunamiDirZ: 0,
        tsunamiYaw: 0,
        hitVesselIds: new Set<string>(),
        hitPlayer: false,
        tornadoX: 0,
        tornadoZ: 0,
        tornadoDirX: 0,
        tornadoDirZ: 0,
        nextLightningAt: this.elapsed + 2.2,
        lightningFlash: 1.0,
      };
      this.audio.playThunderSound();
      this.showToast('Unexpected Event: Sudden Tropical Storm rolling in!');
    }
    this.emitHudState(true);
  }

  private endUnexpectedEvent(): void {
    const ev = this.activeWeatherEvent;
    if (!ev) return;
    if (ev.tsunamiRig) {
      this.scene.remove(ev.tsunamiRig.group);
    }
    if (ev.tornadoRig) {
      this.scene.remove(ev.tornadoRig.group);
    }
    this.rainLines.visible = false;
    this.activeWeatherEvent = null;
    this.nextEventAt = this.elapsed + 36 + Math.random() * 24;
    this.showToast('The skies clear back to sunny island weather');
    this.emitHudState(true);
  }

  private updateUnexpectedEvents(dt: number): void {
    if (!this.activeWeatherEvent && this.elapsed >= this.nextEventAt) {
      this.startNextUnexpectedEvent();
    }

    const ev = this.activeWeatherEvent;
    let targetWeather = 0;
    let targetWaveScale = 1.0;
    let lightningBoost = 0;

    if (ev) {
      if (this.elapsed >= ev.endsAt) {
        this.endUnexpectedEvent();
      } else if (ev.type === 'storm') {
        targetWeather = 1.0;
        targetWaveScale = 3.35;

        if (this.elapsed >= ev.nextLightningAt) {
          ev.lightningFlash = 1.0;
          ev.nextLightningAt = this.elapsed + 3.6 + Math.random() * 3.0;
          this.audio.playThunderSound();
        }
        ev.lightningFlash = Math.max(0, ev.lightningFlash - dt * 3.2);
        lightningBoost = ev.lightningFlash * 2.2;

        // Animate rain streaks around camera without allocations
        this.rainLines.visible = true;
        const rainOriginY = Math.max(SEA_LEVEL - 2, this.camPos.y - 12);
        this.rainLines.position.set(this.camPos.x, rainOriginY, this.camPos.z);
        const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const count = 340;
        for (let i = 0; i < count; i++) {
          let ry = this.rainData[i * 4 + 1] - this.rainData[i * 4 + 3] * dt;
          if (ry < 0) ry += 34;
          this.rainData[i * 4 + 1] = ry;
          const rx = this.rainData[i * 4];
          const rz = this.rainData[i * 4 + 2];
          arr[i * 6] = rx;
          arr[i * 6 + 1] = ry;
          arr[i * 6 + 2] = rz;
          arr[i * 6 + 3] = rx - 0.55;
          arr[i * 6 + 4] = ry - 2.4;
          arr[i * 6 + 5] = rz - 0.35;
        }
        posAttr.needsUpdate = true;
      } else if (ev.type === 'tsunami' && ev.tsunamiRig) {
        targetWeather = 0.42;
        targetWaveScale = 2.25;
        const waveSpeed = 24.0;
        ev.tsunamiX += ev.tsunamiDirX * waveSpeed * dt;
        ev.tsunamiZ += ev.tsunamiDirZ * waveSpeed * dt;
        ev.tsunamiRig.group.position.set(ev.tsunamiX, SEA_LEVEL, ev.tsunamiZ);
        ev.tsunamiRig.foamApron.scale.z = 1 + Math.sin(this.elapsed * 8) * 0.12;

        // Wash on-foot player if caught near sea level
        if (!this.activeVesselInstanceId && !ev.hitPlayer) {
          const dx = this.playerX - ev.tsunamiX;
          const dz = this.playerZ - ev.tsunamiZ;
          const along = dx * ev.tsunamiDirX + dz * ev.tsunamiDirZ;
          const perp = Math.abs(-dx * ev.tsunamiDirZ + dz * ev.tsunamiDirX);
          if (Math.abs(along) < 14 && perp < 130 && this.playerY < SEA_LEVEL + 8.5) {
            ev.hitPlayer = true;
            this.playerVelY = 12.2;
            this.isGrounded = false;
            this.playerX = THREE.MathUtils.clamp(this.playerX + ev.tsunamiDirX * 10, -520, 520);
            this.playerZ = THREE.MathUtils.clamp(this.playerZ + ev.tsunamiDirZ * 10, -520, 520);
            this.audio.playTsunamiSound();
            this.showToast('Swept up by the Tsunami wave!');
          }
        }
      } else if (ev.type === 'tornado' && ev.tornadoRig) {
        targetWeather = 0.52;
        targetWaveScale = 2.1;
        const moveSpeed = 11.5;
        const sway = Math.sin(this.elapsed * 0.9) * 0.35;
        const dirX = ev.tornadoDirX * Math.cos(sway) - ev.tornadoDirZ * Math.sin(sway);
        const dirZ = ev.tornadoDirX * Math.sin(sway) + ev.tornadoDirZ * Math.cos(sway);
        ev.tornadoX += dirX * moveSpeed * dt;
        ev.tornadoZ += dirZ * moveSpeed * dt;

        const baseFloor = Math.max(SEA_LEVEL, getGroundHeightAt(ev.tornadoX, ev.tornadoZ));
        ev.tornadoRig.group.position.set(ev.tornadoX, baseFloor, ev.tornadoZ);
        ev.tornadoRig.debrisGroup.rotation.y += dt * 4.5;
        ev.tornadoRig.sprayRing.scale.setScalar(1 + Math.sin(this.elapsed * 6) * 0.14);
        ev.tornadoRig.vortexRings.forEach((ring, idx) => {
          ring.rotation.z += dt * (4.8 - idx * 0.25);
          ring.position.x = Math.sin(this.elapsed * 3.2 + idx * 0.7) * (0.4 + idx * 0.18);
          ring.position.z = Math.cos(this.elapsed * 2.9 + idx * 0.7) * (0.4 + idx * 0.18);
        });

        // Swirl & lift on-foot player if caught near vortex
        if (!this.activeVesselInstanceId) {
          const dx = ev.tornadoX - this.playerX;
          const dz = ev.tornadoZ - this.playerZ;
          const dist = Math.hypot(dx, dz);
          if (dist < 25) {
            const strength = 1 - dist / 25;
            this.playerVelY = Math.max(this.playerVelY, 8.5 + strength * 6.5);
            this.isGrounded = false;
            if (dist > 1) {
              const tangX = -dz / dist;
              const tangZ = dx / dist;
              this.playerX = THREE.MathUtils.clamp(
                this.playerX + ((dx / dist) * 5 + tangX * 14) * strength * dt,
                -520,
                520
              );
              this.playerZ = THREE.MathUtils.clamp(
                this.playerZ + ((dz / dist) * 5 + tangZ * 14) * strength * dt,
                -520,
                520
              );
            }
          }
        }
      }
    }

    if (!this.activeWeatherEvent || this.activeWeatherEvent.type !== 'storm') {
      this.rainLines.visible = false;
    }

    // Smoothly transition sky, fog, sun intensity, and ocean wave amplitude
    this.weatherMix = THREE.MathUtils.damp(this.weatherMix, targetWeather, 1.8, dt);
    this.waterUniforms.uWaveScale.value = THREE.MathUtils.damp(
      this.waterUniforms.uWaveScale.value,
      targetWaveScale,
      1.8,
      dt
    );

    this.skyUniforms.topColor.value.setHex(0x2894d8).lerp(_color.setHex(0x1f2d3d), this.weatherMix);
    this.skyUniforms.midColor.value.setHex(0x7fd2f2).lerp(_color.setHex(0x475c6e), this.weatherMix);
    this.skyUniforms.horizonColor.value.setHex(0xc8eef9).lerp(_color.setHex(0x647887), this.weatherMix);

    this.sceneFog.color.copy(this.skyUniforms.horizonColor.value);
    this.sceneFog.density = 0.0014 + this.weatherMix * 0.0022;
    (this.scene.background as THREE.Color).copy(this.skyUniforms.horizonColor.value);

    this.hemiLight.intensity = 0.95 - this.weatherMix * 0.42 + lightningBoost * 0.45;
    this.sunLight.intensity = 2.05 - this.weatherMix * 1.25 + lightningBoost;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.clearMultiplayerRemotePlayers();
    this.textures.dispose();
    this.audio.dispose();

    for (const g of this.disposableGeometries) g.dispose();
    for (const m of this.disposableMaterials) m.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
