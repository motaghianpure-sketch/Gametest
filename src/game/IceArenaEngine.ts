import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GameSimulation } from '../shared/simulation.ts';
import {
  ARENA_RADIUS,
  DEFAULT_GAME_SETTINGS,
  Difficulty,
  FighterInput,
  GameEvent,
  GameMode,
  GameSettings,
  HeroStyle,
  MatchSnapshot,
  OffscreenIndicator,
  PlayerLoadout,
  REALM_PRESETS,
  RealmId,
  TEAM_META,
  TeamId,
  VoiceEmote,
  getHeroPreset,
  getHookUpgradePreset,
  getPetPreset,
  getSpecialWeaponPreset,
} from '../shared/types.ts';
import { soundEngine } from './audio.ts';
import {
  CompanionPetRig,
  HeroRig,
  NpcRig,
  TurretRig,
  VoxelTexturePack,
  createAnimalVoxelModel,
  createBrickModel,
  createBulletModel,
  createCompanionPetModel,
  createDaggerModel,
  createFighterJetModel,
  createFireballModel,
  createFlyingCleaverModel,
  createHeroVoxelModel,
  createHookHeadModel,
  createNpcVoxelModel,
  createPetBoltModel,
  createPigeonModel,
  createRealmLandmarkPillar,
  createResourceVoxelModel,
  createScissorWaveModel,
  createSkyDomeTexture,
  createSpecialProjectileModel,
  createTeamCampHearth,
  createTrapVoxelModel,
  createTurretModel,
  createVoxelTexturePack,
  getHeroVisualKey,
} from './voxelModels.ts';

export interface TrackedSpeechCloud {
  id: number;
  text: string;
  color: string;
  anchorId?: string;
  wx: number;
  wy: number;
  wz: number;
  sx: number;
  sy: number;
  opacity: number;
  scale: number;
  visible: boolean;
}

interface ActiveSpeechCloud extends TrackedSpeechCloud {
  life: number;
  maxLife: number;
  halfW: number;
}

export interface SpeakerCloudMessage {
  id: number;
  speakerId: string;
  speakerName: string;
  portraitUrl: string;
  team: TeamId | 'weather';
  text: string;
  color: string;
  life: number;
}

export interface HudUpdatePayload {
  snapshot: MatchSnapshot;
  localPlayerId: string;
  heartPulse: number;
  indicators: OffscreenIndicator[];
  speakerFeed: SpeakerCloudMessage[];
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  gravity: number;
  homingTargetId?: string;
}

interface Shockwave {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface AmbientMote {
  x: number;
  y: number;
  z: number;
  speed: number;
  sway: number;
  phase: number;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _euler = new THREE.Euler();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _aimHit = new THREE.Vector3();
const _lightningTintColor = new THREE.Color(0xcffafe);

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class IceArenaEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: VoxelTexturePack;
  private isSoftwareGl: boolean;
  private isMobile: boolean;

  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private elapsed = 0;

  // Game mode & state
  private mode: GameMode = 'offline';
  private active = false;
  private paused = false;
  private currentRealm: RealmId = 'glacier';
  private previewStyle: HeroStyle = 'beanie';
  private previewLoadout: PlayerLoadout = {};
  private bloomEnabled = true;
  private localPlayerId = 'local_player';
  private offlineSim: GameSimulation | null = null;
  private currentSnapshot: MatchSnapshot | null = null;
  private onlineSendAccum = 0;
  private onSendOnlineInput: ((input: FighterInput) => void) | null = null;

  // Callbacks to React HUD & zero-re-render head-tracked pixel speech clouds
  private onHudUpdate: (payload: HudUpdatePayload) => void;
  private onCloudsChange: (clouds: TrackedSpeechCloud[]) => void;
  private onCloudsFrame: (clouds: TrackedSpeechCloud[]) => void;
  private hudThrottleAccum = 0;
  private nextCalloutId = 1;
  private activeClouds: ActiveSpeechCloud[] = [];
  private speakerFeed: SpeakerCloudMessage[] = [];
  private processedEventIds = new Set<number>();

  // Active dynamic camera follow, combat framing, 32m turret zoom & impact juice
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camZoomHeight = DEFAULT_GAME_SETTINGS.cameraZoom;
  private camCurrentDist = DEFAULT_GAME_SETTINGS.cameraZoom * Math.hypot(1, 0.72);
  private camAimLeadX = 0;
  private camAimLeadZ = 0;
  private camCurrentBank = 0;
  private camCurrentFov = 46;
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Realm environment handles for live theme switching
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private skyTex: THREE.CanvasTexture | null = null;
  private auroraMeshes: THREE.Mesh[] = [];
  private seaMat!: THREE.MeshStandardMaterial;
  private iceTopMat!: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  private cliffSideMat!: THREE.MeshStandardMaterial;
  private rimCliffMat!: THREE.MeshStandardMaterial;
  private spireMat!: THREE.MeshStandardMaterial;
  private mountainMat!: THREE.MeshStandardMaterial;
  private causewayMat!: THREE.MeshStandardMaterial;
  private landmarkGroup = new THREE.Group();
  private scatterGroup = new THREE.Group();
  private landmarkLanterns: THREE.Object3D[] = [];
  private campBanners: THREE.Mesh[] = [];
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private centerLight!: THREE.PointLight;

  // Shared GPU geometries & materials (prevents mobile lag & GC stutters!)
  private sharedCoinGeo!: THREE.BufferGeometry;
  private sharedCoinMat!: THREE.MeshStandardMaterial;
  private sharedHookChainGeo!: THREE.BufferGeometry;
  private sharedHookChainMats = new Map<string, THREE.MeshStandardMaterial>();

  // Scene dynamic visual rigs
  private heroRigs = new Map<string, HeroRig>();
  private heroVisualPos = new Map<
    string,
    { x: number; z: number; facing: number; lastComboSeen: number; slamBurstDone: boolean }
  >();
  private npcRigs = new Map<string, NpcRig>();
  private npcVisualPos = new Map<string, { x: number; z: number; facing: number }>();
  private resourceMeshes = new Map<string, THREE.Group>();
  private dropMeshes = new Map<string, THREE.Mesh>();
  private animalMeshes = new Map<string, THREE.Group>();
  private trapMeshes = new Map<string, THREE.Group>();
  private safeZoneMeshes = new Map<string, THREE.Group>();
  private petRigs = new Map<string, CompanionPetRig>();
  private projectileMeshes = new Map<string, THREE.Group>();
  private hookVisuals = new Map<string, { head: THREE.Group; chain: THREE.Mesh }>();
  private turretRig: TurretRig | null = null;
  private strikeVisuals = new Map<
    string,
    {
      group: THREE.Group;
      outerRing: THREE.Mesh;
      shrinkingRing: THREE.Mesh;
      fillDisc: THREE.Mesh;
      crosshair: THREE.Group;
    }
  >();
  private fighterJetMesh: THREE.Group | null = null;
  private nativeReadyNotified = false;

  // Advanced PBR Dynamic Wetness, Reflective Puddles, Rain Splashes & Scorched Blast Craters!
  private baseFloorRoughness = 0.28;
  private baseFloorClearcoat = 0.48;
  private surfaceWetness = 0;
  private puddleMesh!: THREE.InstancedMesh;
  private puddleMat!: THREE.MeshPhysicalMaterial;
  private puddles: Array<{ x: number; z: number; rx: number; rz: number; angle: number }> = [];
  private rainSplashMesh!: THREE.InstancedMesh;
  private rainSplashes: Array<{ active: boolean; x: number; z: number; life: number; maxLife: number; maxSize: number }> = [];
  private rainSplashAccum = 0;
  private craterMesh!: THREE.InstancedMesh;
  private craters: Array<{ active: boolean; x: number; z: number; angle: number; size: number; life: number; maxLife: number }> = [];

  private aimArrow!: THREE.Group;
  private voxelClouds: THREE.Group[] = [];
  private centerRingMat!: THREE.MeshBasicMaterial;
  private hearthFlames: THREE.Object3D[] = [];

  // Pooled particles + shockwaves + skate trails + fluid blood pools + snow/embers (mobile-scaled!)
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private maxParticles = 240;

  private shockwaves: Shockwave[] = [];

  private skateTrailMesh!: THREE.InstancedMesh;
  private skateTrails: Array<{ active: boolean; x: number; z: number; angle: number; life: number; maxLife: number }> = [];
  private maxSkateTrails = 100;
  private skateTrailAccum = 0;

  private bloodDecalMesh!: THREE.InstancedMesh;
  private bloodDecals: Array<{ active: boolean; x: number; z: number; angle: number; size: number; life: number; maxLife: number }> = [];
  private maxBloodDecals = 140;
  private bloodTrailAccum = 0;

  private snowMesh!: THREE.InstancedMesh;
  private snowMat!: THREE.MeshBasicMaterial;
  private snowflakes: AmbientMote[] = [];
  private snowCount = 120;

  // Dynamic temporary 3D weather system (rain, acid rain, ash rain, wind gusts, desert sandstorm)
  private weatherMesh!: THREE.InstancedMesh;
  private weatherMat!: THREE.MeshBasicMaterial;
  private weatherDrops: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
  private weatherCount = 260;
  private lastWeatherKind: string = 'clear';

  // Realistic Sunlight (sun disc, additive halo & golden volumetric shafts) + Rain/Storm 3D Lightning
  private sunGroup!: THREE.Group;
  private sunHaloTex: THREE.CanvasTexture | null = null;
  private sunCoreMat!: THREE.MeshBasicMaterial;
  private sunHaloMat!: THREE.SpriteMaterial;
  private sunBeamMats: THREE.MeshBasicMaterial[] = [];
  private sunBeams: THREE.Mesh[] = [];
  private sunVisibility = 1;
  private realmSunMaxOpacity = 0.22;
  private baseKeyColor = new THREE.Color(0xfff7e6);
  private baseHemiSkyColor = new THREE.Color(0xd8f3ff);
  private lightningBolt!: THREE.LineSegments;
  private lightningMat!: THREE.LineBasicMaterial;
  private lightningPositions!: Float32Array;
  private lightningCooldown = 2.6;
  private lightningFlash = 0;
  private lightningBoltLife = 0;
  private pendingThunderDelay = 0;
  private pendingThunderIntensity = 0.85;

  // Input state
  private heldKeys = new Set<string>();
  private edgeSwing = false;
  private edgeSmash = false;
  private edgeDash = false;
  private edgeHook = false;
  private edgeMystic = false;
  private edgeRally = false;
  private edgeEmote: VoiceEmote | undefined;
  private pointerNdc = { x: 0, y: 0, active: false };
  private touchMove = { x: 0, z: 0 };
  private aimStick = { x: 0, z: 0, active: false, autoSwingAccum: 0 };
  private autoAttackAccum = 0;

  private victorySoundPlayed = false;
  private suspended = false;
  private tabHidden = false;
  private lastMenuRenderTime = 0;
  private smoothedDt = 0.0166;
  private frameCounter = 0;

  constructor(
    container: HTMLElement,
    onHudUpdate: (payload: HudUpdatePayload) => void,
    onCloudsChange: (clouds: TrackedSpeechCloud[]) => void,
    onCloudsFrame: (clouds: TrackedSpeechCloud[]) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onCloudsChange = onCloudsChange;
    this.onCloudsFrame = onCloudsFrame;
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile =
      (typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches ||
          Math.min(window.innerWidth, window.innerHeight) < 768)) ||
      false;

    // Mobile resource & battery optimization: smart pool budgets to keep 60 FPS smooth with low heat/battery draw!
    if (this.isMobile) {
      this.maxParticles = 128;
      this.maxSkateTrails = 48;
      this.maxBloodDecals = 64;
      this.snowCount = 48;
      this.weatherCount = 105;
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.34;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.85 : 2.0)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.isMobile && !this.isSoftwareGl) {
      // Half-rate shadow map updates on mobile cut GPU fill/vertex work nearly in half with imperceptible visual diff!
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(initW, initH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c213c);
    this.scene.fog = new THREE.FogExp2(0x123359, 0.0026);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.68;
    pmrem.dispose();

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.5, 480);
    this.camera.position.set(0, 28, 26);
    this.camera.lookAt(0, 0, 0);

    // Desktop selective bloom + subtle cinematic contrast/vignette post-pass (skipped on mobile & software GL for 60 FPS!)
    if (!this.isSoftwareGl && !this.isMobile) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.28, 0.36, 0.90);
      composer.addPass(bloom);
      const cinematicPass = new ShaderPass({
        uniforms: {
          tDiffuse: { value: null },
          uVignette: { value: 0.26 },
          uContrast: { value: 1.05 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uVignette;
          uniform float uContrast;
          varying vec2 vUv;
          void main() {
            vec4 tex = texture2D(tDiffuse, vUv);
            vec3 col = (tex.rgb - 0.5) * uContrast + 0.5;
            vec2 d = vUv - 0.5;
            float vig = smoothstep(0.92, 0.28, dot(d, d) * 1.45);
            col *= mix(1.0 - uVignette, 1.0, vig);
            gl_FragColor = vec4(max(col, 0.0), tex.a);
          }
        `,
      });
      composer.addPass(cinematicPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    const maxAniso = this.isMobile
      ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      : this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createVoxelTexturePack(maxAniso);

    // Shared geometries/materials for drops & hook chains (zero per-entity GPU allocation!)
    this.sharedCoinGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.16, 8).rotateX(Math.PI / 2);
    this.sharedCoinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.88,
    });
    this.sharedHookChainGeo = new THREE.BoxGeometry(0.18, 0.18, 1);

    this.setupLighting();
    this.buildEnvironment();
    this.setupParticleAndShockwavePools();
    this.applyRealm('glacier');
    this.setupAmbientPreviewWorld('glacier');
    this.attachEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastFrameTime = performance.now();
    this.tick();
  }

  private setupLighting(): void {
    // Sculpted 64-bit contrast: tighter ambient fill + stronger key & rim so overall brightness stays identical while shadows & details pop!
    this.hemiLight = new THREE.HemisphereLight(0xd8f3ff, 0x264366, 0.92);
    this.scene.add(this.hemiLight);

    // High-contrast golden key sun with tight dynamic shadow frustum tracking the action!
    const key = new THREE.DirectionalLight(0xfff7e6, 2.55);
    key.position.set(30, 50, 24);
    key.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isMobile ? 1024 : 2048;
    key.shadow.mapSize.width = shadowRes;
    key.shadow.mapSize.height = shadowRes;
    key.shadow.camera.near = 12;
    key.shadow.camera.far = 130;
    const d = this.isMobile ? 24 : 28;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.028;
    key.shadow.radius = this.isMobile ? 1.6 : 2.4;
    this.scene.add(key);
    this.scene.add(key.target);
    this.keyLight = key;

    // Cinematic 3-point separation: crisp cool rim + controlled warm fill for sharp silhouette contrast!
    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.18);
    rim.position.set(-32, 26, -34);
    this.scene.add(rim);

    const warmFill = new THREE.DirectionalLight(0xfef08a, 0.36);
    warmFill.position.set(-22, 18, 28);
    this.scene.add(warmFill);

    // Vibrant ambient accent point lights
    this.centerLight = new THREE.PointLight(0xfbbf24, 1.55, 28, 1.75);
    this.centerLight.position.set(0, 5.4, 0);
    this.scene.add(this.centerLight);

    const blueHearthLight = new THREE.PointLight(0x38bdf8, 1.32, 22, 1.85);
    blueHearthLight.position.set(TEAM_META.blue.baseX, 3.6, TEAM_META.blue.baseZ);
    this.scene.add(blueHearthLight);

    const redHearthLight = new THREE.PointLight(0xf97316, 1.32, 22, 1.85);
    redHearthLight.position.set(TEAM_META.red.baseX, 3.6, TEAM_META.red.baseZ);
    this.scene.add(redHearthLight);
  }

  private buildEnvironment(): void {
    // 1. Sky Dome + Shimmering Northern Lights / Aurora Ribbons
    const skyGeo = new THREE.SphereGeometry(260, 24, 16);
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyDomeMat);
    this.scene.add(skyDome);

    for (let i = 0; i < 3; i++) {
      const aGeo = new THREE.CylinderGeometry(
        130 + i * 16,
        145 + i * 16,
        28,
        36,
        1,
        true,
        i * 1.9,
        Math.PI * 0.9
      );
      const aMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x2dd4bf : 0x38bdf8,
        transparent: true,
        opacity: 0.22 - i * 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const ribbon = new THREE.Mesh(aGeo, aMat);
      ribbon.position.y = 42 + i * 12;
      this.scene.add(ribbon);
      this.auroraMeshes.push(ribbon);
    }

    // 2. Vast surrounding sea / magma basin
    const seaGeo = new THREE.CircleGeometry(240, 48);
    seaGeo.rotateX(-Math.PI / 2);
    this.seaMat = new THREE.MeshStandardMaterial({
      color: 0x0b2545,
      roughness: 0.24,
      metalness: 0.28,
    });
    const sea = new THREE.Mesh(seaGeo, this.seaMat);
    sea.position.y = -1.65;
    this.scene.add(sea);

    // 3. Main Playable Glacier / Realm Plateau (PBR MeshPhysicalMaterial with Dynamic Rain Wetness & Clearcoat!)
    const plateauGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 3.4, 2.3, 64);
    this.iceTopMat = this.isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          map: this.textures.realmFloors.glacier,
          bumpMap: this.textures.floorBump,
          bumpScale: 0.36,
          color: 0xf0f8ff,
          roughness: 0.28,
          metalness: 0.14,
        })
      : new THREE.MeshPhysicalMaterial({
          map: this.textures.realmFloors.glacier,
          bumpMap: this.textures.floorBump,
          bumpScale: 0.42,
          color: 0xf0f8ff,
          roughness: 0.28,
          metalness: 0.12,
          clearcoat: 0.52,
          clearcoatRoughness: 0.16,
          envMapIntensity: 0.95,
        });
    this.cliffSideMat = new THREE.MeshStandardMaterial({
      color: 0x3b82c4,
      roughness: 0.58,
      metalness: 0.12,
    });
    const plateau = new THREE.Mesh(plateauGeo, [
      this.cliffSideMat,
      this.iceTopMat,
      this.cliffSideMat,
    ]);
    plateau.position.y = -1.15;
    plateau.receiveShadow = true;
    this.scene.add(plateau);

    // 3.5 Stepped Causeway Lanes & Center Arena Compass (crisp stone/ice blue without blinding white glare!)
    this.causewayMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowBank,
      color: 0x5c85a8,
      roughness: 0.78,
      metalness: 0.08,
    });
    const slabGeo = new THREE.BoxGeometry(2.6, 0.14, 3.4);
    const slabs: Array<{ x: number; z: number; rot: number; sx: number; sz: number }> = [];
    // East-West battle highway connecting Blue Camp (-48,0) <-> Center Crown <-> Red Camp (+48,0)
    for (let x = -44; x <= 44; x += 3.2) {
      if (Math.abs(x) < 9.5) continue;
      slabs.push({ x, z: 0, rot: 0, sx: 1.0, sz: 1.35 });
    }
    // North-South stepping stone trail across the arena
    for (let z = -54; z <= 54; z += 3.6) {
      if (Math.abs(z) < 9.5) continue;
      slabs.push({ x: 0, z, rot: Math.PI / 2, sx: 0.9, sz: 1.05 });
    }
    // Decorative 8-point octagonal ring blocks around Center Crown
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      slabs.push({
        x: Math.cos(a) * 10.6,
        z: Math.sin(a) * 10.6,
        rot: -a,
        sx: 0.72,
        sz: 0.95,
      });
    }
    const causewayMesh = new THREE.InstancedMesh(slabGeo, this.causewayMat, slabs.length);
    causewayMesh.receiveShadow = true;
    slabs.forEach((s, idx) => {
      _vec3.set(s.x, 0.015, s.z);
      _euler.set(0, s.rot, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(s.sx, 1, s.sz);
      _mat4.compose(_vec3, _quat, _scaleVec);
      causewayMesh.setMatrixAt(idx, _mat4);
    });
    causewayMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(causewayMesh);

    // 4. Center Carved Persian Chogan Control Ring + Ornate Inner Star Ring
    const centerDisc = new THREE.Mesh(
      new THREE.RingGeometry(7.9, 8.85, 44).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    centerDisc.position.y = 0.038;
    this.centerRingMat = centerDisc.material as THREE.MeshBasicMaterial;
    this.scene.add(centerDisc);

    const innerStarRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.65, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerStarRing.position.y = 0.032;
    this.scene.add(innerStarRing);

    // Subtle geometric pitch markings
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const midLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, ARENA_RADIUS * 1.85).rotateX(-Math.PI / 2),
      lineMat
    );
    midLine.position.y = 0.026;
    this.scene.add(midLine);

    const outerTrack = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS - 1.4, ARENA_RADIUS - 0.75, 64).rotateX(-Math.PI / 2),
      lineMat
    );
    outerTrack.position.y = 0.03;
    this.scene.add(outerTrack);

    // 5. Team Base Camp Hearths + Animated Fluttering Team Banners
    (['blue', 'red'] as TeamId[]).forEach((team) => {
      const hearth = createTeamCampHearth(team, this.textures);
      hearth.position.set(TEAM_META[team].baseX, 0, TEAM_META[team].baseZ);
      this.scene.add(hearth);
      const flame = hearth.getObjectByName('hearthFlame');
      if (flame) this.hearthFlames.push(flame);

      // Tall carved team war-banners flanking each camp
      const bannerColor = team === 'blue' ? 0x0ea5e9 : 0xe11d48;
      const trimColor = team === 'blue' ? 0x7dd3fc : 0xfda4af;
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 6.2, 0.24),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.4 })
        );
        pole.position.set(
          TEAM_META[team].baseX + (team === 'blue' ? -4.2 : 4.2),
          3.1,
          TEAM_META[team].baseZ + side * 4.8
        );
        this.scene.add(pole);

        const cloth = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 2.6, 1.45),
          new THREE.MeshStandardMaterial({
            color: bannerColor,
            emissive: trimColor,
            emissiveIntensity: 0.28,
            roughness: 0.65,
          })
        );
        cloth.position.set(
          pole.position.x + (team === 'blue' ? 0.55 : -0.55),
          4.75,
          pole.position.z
        );
        this.scene.add(cloth);
        this.campBanners.push(cloth);
      }
    });

    // 6. Perimeter Cliffs, Distant Spires & Dramatic Outer Horizon Mountain Peaks (single InstancedMesh each!)
    this.rimCliffMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowBank,
      color: 0xdbeeff,
      roughness: 0.62,
      metalness: 0.1,
    });
    const cliffCount = 48;
    const cliffMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.rimCliffMat,
      cliffCount
    );
    cliffMesh.receiveShadow = true;
    const tmpColor = new THREE.Color();
    for (let i = 0; i < cliffCount; i++) {
      const a = (i / cliffCount) * Math.PI * 2 + (i % 2) * 0.05;
      const dist = ARENA_RADIUS + 4.8 + (i % 3) * 5.2;
      const w = 5.5 + ((i * 17) % 6);
      const h = 4.4 + ((i * 29) % 12);
      const d = 5.2 + ((i * 13) % 5);
      _vec3.set(Math.cos(a) * dist, h * 0.35 - 1.4, Math.sin(a) * dist);
      _euler.set(0, a + 0.4, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(w, h, d);
      _mat4.compose(_vec3, _quat, _scaleVec);
      cliffMesh.setMatrixAt(i, _mat4);
      tmpColor.setHex(i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xdbeafe : 0x94a3b8);
      cliffMesh.setColorAt(i, tmpColor);
    }
    cliffMesh.instanceMatrix.needsUpdate = true;
    if (cliffMesh.instanceColor) cliffMesh.instanceColor.needsUpdate = true;
    cliffMesh.computeBoundingSphere();
    this.scene.add(cliffMesh);

    const spireCount = 26;
    this.spireMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.42,
      metalness: 0.22,
    });
    const spires = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      this.spireMat,
      spireCount
    );
    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2 + 0.18;
      const dist = 78 + (i % 4) * 18;
      const h = 15 + ((i * 19) % 24);
      _vec3.set(Math.cos(a) * dist, h * 0.4 - 2, Math.sin(a) * dist);
      _euler.set(0, a, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(8 + (i % 5) * 2.5, h, 8 + ((i + 2) % 4) * 2.5);
      _mat4.compose(_vec3, _quat, _scaleVec);
      spires.setMatrixAt(i, _mat4);
    }
    spires.instanceMatrix.needsUpdate = true;
    spires.computeBoundingSphere();
    this.scene.add(spires);

    // Outer Horizon Faceted Mountain Range (1 draw call for sweeping alpine/volcanic depth!)
    const mountainCount = 28;
    this.mountainMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.72,
      metalness: 0.14,
      flatShading: true,
    });
    const mountains = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1, 1, 5),
      this.mountainMat,
      mountainCount
    );
    for (let i = 0; i < mountainCount; i++) {
      const a = (i / mountainCount) * Math.PI * 2 + (i % 2) * 0.08;
      const dist = 128 + (i % 3) * 22;
      const h = 32 + ((i * 23) % 34);
      const r = 18 + ((i * 11) % 14);
      _vec3.set(Math.cos(a) * dist, h * 0.42 - 3, Math.sin(a) * dist);
      _euler.set(0, a * 1.7, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(r, h, r);
      _mat4.compose(_vec3, _quat, _scaleVec);
      mountains.setMatrixAt(i, _mat4);
      tmpColor.setHex(i % 2 === 0 ? 0xe0f2fe : 0x93c5fd);
      mountains.setColorAt(i, tmpColor);
    }
    mountains.instanceMatrix.needsUpdate = true;
    if (mountains.instanceColor) mountains.instanceColor.needsUpdate = true;
    mountains.computeBoundingSphere();
    this.scene.add(mountains);

    // 7. Realm Landmark Lantern Pillars & 3D Biome Ground Scatter Details
    this.scene.add(this.landmarkGroup);
    this.scene.add(this.scatterGroup);

    // 8. Minecraft-Medium Drifting Blocky Sky Clouds!
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 14; i++) {
      const cGroup = new THREE.Group();
      const mainW = 9 + (i % 4) * 4;
      const mainD = 6 + ((i + 2) % 3) * 3;
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(mainW, 1.8, mainD), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(mainW * 0.65, 1.4, mainD * 0.7), cloudMat);
      b2.position.set(mainW * 0.2, 0.9, 0.8);
      cGroup.add(b1, b2);
      cGroup.position.set(
        ((i * 37) % 160) - 80,
        36 + (i % 3) * 6,
        ((i * 53) % 160) - 80
      );
      this.scene.add(cGroup);
      this.voxelClouds.push(cGroup);
    }

    // 9. Crisp 3D Directional Aim Arrow Indicator (lights up around hero when aiming right joystick!)
    this.aimArrow = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 2.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    shaft.position.set(0, 0.09, 2.2);
    const tipGeo = new THREE.ConeGeometry(0.55, 0.95, 4);
    tipGeo.rotateX(Math.PI / 2);
    const tip = new THREE.Mesh(
      tipGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    tip.position.set(0, 0.12, 3.6);
    this.aimArrow.add(shaft, tip);
    this.aimArrow.visible = false;
    this.scene.add(this.aimArrow);

    // 10. Realistic Sun Disc, Additive Radial Halo & Shimmering Golden Volumetric Sunbeams
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d')!;
    const grad = hctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 253, 232, 1)');
    grad.addColorStop(0.24, 'rgba(254, 240, 138, 0.82)');
    grad.addColorStop(0.55, 'rgba(251, 191, 36, 0.28)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    hctx.fillStyle = grad;
    hctx.fillRect(0, 0, 128, 128);
    this.sunHaloTex = new THREE.CanvasTexture(haloCanvas);
    this.sunHaloTex.colorSpace = THREE.SRGBColorSpace;

    this.sunGroup = new THREE.Group();
    this.sunGroup.position.set(82, 92, 68);
    this.sunCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 1,
      fog: false,
      depthWrite: false,
    });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(6.8, 16, 12), this.sunCoreMat);
    this.sunGroup.add(sunDisc);

    this.sunHaloMat = new THREE.SpriteMaterial({
      map: this.sunHaloTex,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sunHalo = new THREE.Sprite(this.sunHaloMat);
    sunHalo.scale.set(58, 58, 1);
    this.sunGroup.add(sunHalo);
    this.scene.add(this.sunGroup);

    // Three subtle volumetric golden sunbeam shafts slanting from the sun direction across the arena!
    const beamOffsets: Array<[number, number, number, number]> = [
      [-14, 24, -10, 1.0],
      [18, 26, 6, 0.82],
      [-2, 25, 22, 0.72],
    ];
    for (let i = 0; i < beamOffsets.length; i++) {
      const [bx, by, bz, scale] = beamOffsets[i];
      const beamGeo = new THREE.CylinderGeometry(3.2 * scale, 10.5 * scale, 56, 10, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.085,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(bx, by, bz);
      beam.rotation.set(-0.34, 0.2, 0.42);
      this.scene.add(beam);
      this.sunBeams.push(beam);
      this.sunBeamMats.push(beamMat);
    }

    // 11. Pre-allocated 3D Forked Lightning Bolt for Rain / Thunderstorm / Acid Rain (zero per-frame alloc!)
    const lightningSegmentCount = 16; // 10 main trunk + 6 forked branch segments
    this.lightningPositions = new Float32Array(lightningSegmentCount * 2 * 3);
    const lightningGeo = new THREE.BufferGeometry();
    lightningGeo.setAttribute('position', new THREE.BufferAttribute(this.lightningPositions, 3));
    this.lightningMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.lightningBolt = new THREE.LineSegments(lightningGeo, this.lightningMat);
    this.lightningBolt.frustumCulled = false;
    this.lightningBolt.visible = false;
    this.scene.add(this.lightningBolt);
  }

  public applyRealm(realm: RealmId): void {
    this.currentRealm = realm;
    const cfg = REALM_PRESETS.find((r) => r.id === realm) ?? REALM_PRESETS[0];

    // Sky Dome Gradient + Stars
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyDomeTexture(cfg.skyTopHex, cfg.skyHorizonHex);
    this.skyDomeMat.map = this.skyTex;
    this.skyDomeMat.needsUpdate = true;

    // Fog & Background (light haze so map landmarks & 32-bit details stay crystal clear!)
    this.scene.background = new THREE.Color(cfg.fogHex);
    this.scene.fog = new THREE.FogExp2(cfg.fogHex, 0.0026);

    // Aurora Ribbons
    this.auroraMeshes.forEach((m, i) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 2 === 0 ? cfg.auroraHex1 : cfg.auroraHex2);
    });

    // Lighting mood & realm sunlight color palette
    this.baseKeyColor.setHex(cfg.keyLightHex);
    this.baseHemiSkyColor.setHex(cfg.hemiSkyHex);
    this.keyLight.color.copy(this.baseKeyColor);
    this.hemiLight.color.copy(this.baseHemiSkyColor);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);

    if (this.sunCoreMat && this.sunHaloMat) {
      const sunCoreHex =
        realm === 'volcano' || realm === 'world_war'
          ? 0xfdba74
          : realm === 'graveyard'
            ? 0xe9d5ff
            : realm === 'storm_temple'
              ? 0xbae6fd
              : realm === 'candy_land'
                ? 0xffedd5
                : realm === 'desert'
                  ? 0xfffbeb
                  : 0xfffbeb;
      const sunHaloHex =
        realm === 'volcano' || realm === 'world_war'
          ? 0xf97316
          : realm === 'graveyard'
            ? 0xc084fc
            : realm === 'storm_temple'
              ? 0x38bdf8
              : realm === 'candy_land'
                ? 0xfbcfe8
                : realm === 'desert'
                  ? 0xfbbf24
                  : 0xfde68a;
      this.sunCoreMat.color.setHex(sunCoreHex);
      this.sunHaloMat.color.setHex(sunHaloHex);
      this.realmSunMaxOpacity =
        realm === 'graveyard'
          ? 0.045
          : realm === 'storm_temple' || realm === 'world_war'
            ? 0.058
            : realm === 'desert'
              ? 0.115
              : realm === 'volcano'
                ? 0.075
                : 0.088;
      for (const bm of this.sunBeamMats) {
        bm.color.setHex(sunHaloHex);
      }
    }
    if (this.isMobile && !this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Floor & Surrounding Basin (high-contrast 64-bit HD PBR floor textures across all 9 realms!)
    this.iceTopMat.map = this.textures.realmFloors[realm];
    this.iceTopMat.color.setHex(
      realm === 'volcano'
        ? 0xf0eae6
        : realm === 'crystal_forest'
          ? 0xf0ffd6
          : realm === 'citadel'
            ? 0xedf4fc
            : realm === 'candy_land'
              ? 0xfff0f7
              : realm === 'graveyard'
                ? 0xe2e8f8
                : realm === 'desert'
                  ? 0xfff7dc
                  : realm === 'storm_temple'
                    ? 0xe0f2fe
                    : realm === 'world_war'
                      ? 0xebe4d6
                      : 0xf0f8ff
    );
    this.baseFloorRoughness =
      realm === 'glacier'
        ? 0.28
        : realm === 'crystal_forest' || realm === 'desert'
          ? 0.78
          : realm === 'graveyard' || realm === 'world_war'
            ? 0.72
            : realm === 'candy_land' || realm === 'storm_temple'
              ? 0.34
              : realm === 'volcano'
                ? 0.62
                : 0.38;
    this.iceTopMat.roughness = this.baseFloorRoughness;
    this.baseFloorClearcoat =
      realm === 'glacier'
        ? 0.48
        : realm === 'candy_land' || realm === 'storm_temple'
          ? 0.44
          : realm === 'citadel'
            ? 0.32
            : realm === 'crystal_forest' || realm === 'desert'
              ? 0.06
              : realm === 'world_war'
                ? 0.16
                : 0.14;
    if (this.iceTopMat instanceof THREE.MeshPhysicalMaterial) {
      this.iceTopMat.clearcoat = this.baseFloorClearcoat;
    }
    this.iceTopMat.needsUpdate = true;

    this.cliffSideMat.color.setHex(cfg.cliffHex);
    this.rimCliffMat.color.setHex(
      realm === 'volcano'
        ? 0x57534e
        : realm === 'crystal_forest'
          ? 0x4d7c0f
          : realm === 'candy_land'
            ? 0xfbcfe8
            : realm === 'graveyard'
              ? 0x334155
              : realm === 'desert'
                ? 0xf59e0b
                : realm === 'storm_temple'
                  ? 0x1e293b
                  : realm === 'world_war'
                    ? 0x57534e
                    : 0xbfdcf0
    );
    this.spireMat.color.setHex(cfg.cliffHex);
    if (this.mountainMat) {
      this.mountainMat.color.setHex(
        realm === 'volcano'
          ? 0x451a03
          : realm === 'crystal_forest'
            ? 0x14532d
            : realm === 'citadel'
              ? 0x334155
              : realm === 'candy_land'
                ? 0x9d174d
                : realm === 'graveyard'
                  ? 0x1e1b4b
                  : realm === 'desert'
                    ? 0x92400e
                    : realm === 'storm_temple'
                      ? 0x0f172a
                      : realm === 'world_war'
                        ? 0x2c2b26
                        : 0x1e3a5f
      );
    }
    if (this.causewayMat) {
      this.causewayMat.color.setHex(
        realm === 'volcano'
          ? 0x44403c
          : realm === 'crystal_forest'
            ? 0x854d0e
            : realm === 'citadel'
              ? 0x94a3b8
              : realm === 'candy_land'
                ? 0xf472b6
                : realm === 'graveyard'
                  ? 0x334155
                  : realm === 'desert'
                    ? 0xd97706
                    : realm === 'storm_temple'
                      ? 0x1e3a5f
                      : realm === 'world_war'
                        ? 0x524b3d
                        : 0x5c85a8
      );
    }

    this.seaMat.color.setHex(cfg.seaHex);
    this.seaMat.emissive.setHex(
      realm === 'volcano'
        ? 0xea580c
        : realm === 'graveyard'
          ? 0x3b0764
          : realm === 'storm_temple'
            ? 0x0369a1
            : realm === 'world_war'
              ? 0x451a03
              : 0x000000
    );
    this.seaMat.emissiveIntensity =
      realm === 'volcano'
        ? 0.85
        : realm === 'storm_temple'
          ? 0.42
          : realm === 'graveyard'
            ? 0.35
            : realm === 'world_war'
              ? 0.25
              : 0;

    if (this.snowMat) {
      this.snowMat.color.setHex(cfg.ambientParticleHex);
    }

    // Rebuild 12 ornate landmark pillars around the larger 72-radius arena rim
    while (this.landmarkGroup.children.length > 0) {
      this.landmarkGroup.remove(this.landmarkGroup.children[0]);
    }
    this.landmarkLanterns = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      const pillar = createRealmLandmarkPillar(realm, this.textures);
      pillar.position.set(Math.cos(a) * (ARENA_RADIUS - 2.2), 0, Math.sin(a) * (ARENA_RADIUS - 2.2));
      pillar.rotation.y = -a;
      this.landmarkGroup.add(pillar);
      const lantern = pillar.getObjectByName('realmLantern');
      if (lantern) this.landmarkLanterns.push(lantern);
    }

    // Rebuild 3D Biome Ground Scatter Details
    while (this.scatterGroup.children.length > 0) {
      const child = this.scatterGroup.children[0];
      this.scatterGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    this.buildBiomeGroundScatter(realm);

    // Rebuild preview biome entities when switching realm on Title/Lobby!
    if (!this.active) {
      this.rebuildPreviewWorld(realm, this.previewStyle);
    } else if (this.currentSnapshot) {
      for (const mesh of this.resourceMeshes.values()) this.scene.remove(mesh);
      this.resourceMeshes.clear();
      for (const mesh of this.trapMeshes.values()) this.scene.remove(mesh);
      this.trapMeshes.clear();
      for (const mesh of this.safeZoneMeshes.values()) this.scene.remove(mesh);
      this.safeZoneMeshes.clear();
      this.syncVisualEntities(this.currentSnapshot, 0.016);
    }
  }

  private buildBiomeGroundScatter(realm: RealmId): void {
    const count = this.isMobile ? 112 : 184;
    const geo =
      realm === 'glacier' || realm === 'candy_land' || realm === 'storm_temple'
        ? new THREE.OctahedronGeometry(0.45, 0)
        : realm === 'crystal_forest'
          ? new THREE.BoxGeometry(0.32, 0.52, 0.32)
          : realm === 'graveyard'
            ? new THREE.BoxGeometry(0.38, 0.58, 0.24)
            : new THREE.BoxGeometry(0.55, 0.32, 0.55);

    const mat =
      realm === 'volcano'
        ? new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.45,
            metalness: 0.25,
            emissive: 0x7c2d12,
            emissiveIntensity: 0.5,
          })
        : realm === 'storm_temple'
          ? new THREE.MeshStandardMaterial({
              color: 0xffffff,
              roughness: 0.22,
              metalness: 0.55,
              emissive: 0x0284c7,
              emissiveIntensity: 0.55,
            })
          : realm === 'glacier'
            ? new THREE.MeshStandardMaterial({
                color: 0xffffff,
                roughness: 0.2,
                metalness: 0.15,
                emissive: 0x0c4a6e,
                emissiveIntensity: 0.22,
              })
            : realm === 'candy_land'
              ? new THREE.MeshStandardMaterial({
                  color: 0xffffff,
                  roughness: 0.26,
                  metalness: 0.08,
                })
              : new THREE.MeshStandardMaterial({
                  color: 0xffffff,
                  roughness: 0.72,
                  metalness: 0.08,
                });

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.receiveShadow = !this.isMobile;
    const palette =
      realm === 'glacier'
        ? [0xbae6fd, 0x7dd3fc, 0xe0f2fe, 0x38bdf8]
        : realm === 'volcano'
          ? [0x292524, 0x44403c, 0xea580c, 0xf97316]
          : realm === 'crystal_forest'
            ? [0x22c55e, 0x4ade80, 0xfacc15, 0xf472b6, 0x16a34a]
            : realm === 'candy_land'
              ? [0xf472b6, 0xfde047, 0x38bdf8, 0x4ade80, 0xc084fc]
              : realm === 'graveyard'
                ? [0x475569, 0x334155, 0xa8a29e, 0x7e22ce]
                : realm === 'desert'
                  ? [0xd97706, 0xf59e0b, 0xb45309, 0xfde68a]
                  : realm === 'storm_temple'
                    ? [0x38bdf8, 0x06b6d4, 0xfacc15, 0x1e293b]
                    : realm === 'world_war'
                      ? [0x57534e, 0x4d5d3b, 0x78716c, 0x3f372d]
                      : [0x94a3b8, 0xcbd5e1, 0xfbbf24, 0x64748b];
    const tmpCol = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Deterministic organic distribution avoiding center crown & camps
      const goldenAngle = i * 2.39996323;
      const dist = 12.5 + ((i * 37.3) % (ARENA_RADIUS - 17.5));
      const x = Math.cos(goldenAngle) * dist;
      const z = Math.sin(goldenAngle) * dist;
      const sx = 0.55 + ((i * 19) % 10) * 0.11;
      const sy =
        realm === 'crystal_forest' || realm === 'graveyard'
          ? 0.5 + ((i * 13) % 7) * 0.14
          : 0.4 + ((i * 11) % 8) * 0.12;
      const sz = 0.55 + ((i * 23) % 10) * 0.11;
      _vec3.set(x, sy * 0.22, z);
      _euler.set((i % 3) * 0.12, goldenAngle, ((i + 1) % 3) * 0.1);
      _quat.setFromEuler(_euler);
      _scaleVec.set(sx, sy, sz);
      _mat4.compose(_vec3, _quat, _scaleVec);
      mesh.setMatrixAt(i, _mat4);
      tmpCol.setHex(palette[i % palette.length]);
      mesh.setColorAt(i, tmpCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scatterGroup.add(mesh);
  }

  public applySettings(settings: GameSettings): void {
    this.camZoomHeight = THREE.MathUtils.clamp(settings.cameraZoom, 20, 34);
    this.bloomEnabled = settings.bloom && !this.isMobile;
    if (this.bloomPass) {
      this.bloomPass.strength = this.bloomEnabled ? 0.28 : 0;
    }
    if (!this.isSoftwareGl) {
      const dprCap = this.isMobile
        ? settings.quality === 'high'
          ? 1.85
          : settings.quality === 'medium'
            ? 1.35
            : 1.0
        : settings.quality === 'high'
          ? 2.0
          : settings.quality === 'medium'
            ? 1.55
            : 1.15;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      const useShadows = settings.quality !== 'fast';
      this.renderer.shadowMap.enabled = useShadows;
      this.keyLight.castShadow = useShadows;
      if (useShadows && this.isMobile) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.renderer.setSize(w, h);
      if (this.composer) this.composer.setSize(w, h);
    }
    soundEngine.setMusicVolume(settings.musicVolume);
    soundEngine.setSfxVolume(settings.sfxVolume);
    soundEngine.setVibrationEnabled(settings.vibration);
  }

  public previewHero(style: HeroStyle, loadout?: PlayerLoadout): void {
    this.previewStyle = style;
    if (loadout) this.previewLoadout = loadout;
    if (!this.active) {
      this.rebuildPreviewWorld(this.currentRealm, style, this.previewLoadout);
    }
  }

  public switchLocalHero(style: HeroStyle, name?: string, loadout?: PlayerLoadout): void {
    this.previewStyle = style;
    if (loadout) this.previewLoadout = loadout;
    if (!this.active) {
      this.rebuildPreviewWorld(this.currentRealm, style, this.previewLoadout);
      return;
    }
    if (this.mode === 'offline' && this.offlineSim) {
      const changed = loadout
        ? this.offlineSim.applyFighterLoadout(this.localPlayerId, style, name, loadout, false)
        : this.offlineSim.switchFighterStyle(this.localPlayerId, style, name);
      if (changed || loadout) {
        this.currentSnapshot = this.offlineSim.getSnapshot(false);
        this.syncVisualEntities(this.currentSnapshot, 0.016);
        const me = this.currentSnapshot.fighters.find((f) => f.id === this.localPlayerId);
        if (me) {
          this.spawnBurst(me.x, 1.4, me.z, 18, 0xfde047, 8, 1.0, 8);
          this.spawnShockwave(me.x, me.z, 0x38bdf8, 3.6, 0.36);
          const presetTitle = getHeroPreset(style, this.previewLoadout.customHero).titleFa;
          this.spawnSpeechCloud(`${presetTitle} آماده!`, '#38bdf8', 2.2, me.id, me.x, 3.35, me.z);
        }
        this.onHudUpdate({
          snapshot: this.currentSnapshot,
          localPlayerId: this.localPlayerId,
          heartPulse: 0,
          indicators: this.computeOffscreenIndicators(this.currentSnapshot),
          speakerFeed: this.speakerFeed.map((s) => ({ ...s })),
        });
      }
    }
  }

  private rebuildPreviewWorld(realm: RealmId, style: HeroStyle, loadout?: PlayerLoadout): void {
    this.clearDynamicEntities();
    const activeLoadout = loadout ?? this.previewLoadout;
    const previewSim = new GameSimulation('normal');
    previewSim.initOffline(
      getHeroPreset(style, activeLoadout.customHero).titleFa,
      style,
      'normal',
      realm,
      activeLoadout
    );
    const snap = previewSim.getSnapshot(true);
    // Spotlight the player's selected hero right up front so skins, weapons & custom hero show live!
    const showcaseCoords: Array<[number, number, number]> = [
      [0, 2.2, 0.0],
      [-5.6, -2.2, 0.55],
      [5.6, -2.2, -0.55],
      [0, -6.2, Math.PI],
    ];
    snap.fighters.forEach((f, idx) => {
      const pos = showcaseCoords[idx];
      if (pos) {
        f.x = pos[0];
        f.z = pos[1];
        f.facing = pos[2];
      }
    });
    if (snap.pets && snap.pets.length > 0 && snap.fighters[0]) {
      const owner = snap.fighters[0];
      for (const pet of snap.pets) {
        if (pet.ownerId === owner.id) {
          pet.x = owner.x + 1.65;
          pet.z = owner.z + 0.35;
          pet.facing = owner.facing;
        }
      }
    }
    this.currentSnapshot = snap;
    this.syncVisualEntities(snap, 0.016);
  }

  private setupParticleAndShockwavePools(): void {
    // 1. Pooled combat/resource voxel cube particles
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.25,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(0xffffff),
        gravity: 22,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // 2. Pooled Ground Impact Shockwave Rings
    const swGeo = new THREE.RingGeometry(0.62, 1.0, 24).rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(swGeo, mat);
      mesh.position.y = 0.08;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, active: false, life: 0, maxLife: 0.45, maxScale: 4 });
    }

    // 2.5 Pooled Pixelated Skate-Scratch Ice Trails
    const trGeo = new THREE.PlaneGeometry(0.16, 1.05).rotateX(-Math.PI / 2);
    const trMat = new THREE.MeshBasicMaterial({
      color: 0xd8f3ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.skateTrailMesh = new THREE.InstancedMesh(trGeo, trMat, this.maxSkateTrails);
    this.skateTrailMesh.frustumCulled = false;
    this.skateTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.maxSkateTrails; i++) {
      this.skateTrails.push({ active: false, x: 0, z: 0, angle: 0, life: 0, maxLife: 1.6 });
      _mat4.makeScale(0, 0, 0);
      this.skateTrailMesh.setMatrixAt(i, _mat4);
    }
    this.skateTrailMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skateTrailMesh);

    // 2.6 Pooled Pixelated Crimson Blood Splatters & Trails
    const bdGeo = new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2);
    const bdMat = new THREE.MeshBasicMaterial({
      map: this.textures.bloodSplatter,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.bloodDecalMesh = new THREE.InstancedMesh(bdGeo, bdMat, this.maxBloodDecals);
    this.bloodDecalMesh.frustumCulled = false;
    this.bloodDecalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.maxBloodDecals; i++) {
      this.bloodDecals.push({ active: false, x: 0, z: 0, angle: 0, size: 1, life: 0, maxLife: 10 });
      _mat4.makeScale(0, 0, 0);
      this.bloodDecalMesh.setMatrixAt(i, _mat4);
    }
    this.bloodDecalMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.bloodDecalMesh);

    // 3. Ambient snowfall / embers / forest pollen fireflies
    const sGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.82,
    });
    this.snowMesh = new THREE.InstancedMesh(sGeo, this.snowMat, this.snowCount);
    this.snowMesh.frustumCulled = false;
    for (let i = 0; i < this.snowCount; i++) {
      this.snowflakes.push({
        x: (Math.random() - 0.5) * 140,
        y: Math.random() * 30,
        z: (Math.random() - 0.5) * 140,
        speed: 2.2 + Math.random() * 2.4,
        sway: 0.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.snowMesh);

    // 4. Dynamic 3D Weather Streaks (Rain, Acid Rain, Ash Rain, Wind Gusts, Desert Sandstorm)
    const wGeo = new THREE.BoxGeometry(0.11, 1.45, 0.11);
    this.weatherMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.weatherMesh = new THREE.InstancedMesh(wGeo, this.weatherMat, this.weatherCount);
    this.weatherMesh.frustumCulled = false;
    this.weatherMesh.visible = false;
    for (let i = 0; i < this.weatherCount; i++) {
      this.weatherDrops.push({
        x: (Math.random() - 0.5) * 95,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 95,
        speed: 18 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.weatherMesh);

    // 5. GPU-Instanced Reflective Rain Puddles (smoothly grow during rain & reflect environment!)
    const puddleCount = this.isMobile ? 16 : 28;
    const pudGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    this.puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.04,
      metalness: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.puddleMesh = new THREE.InstancedMesh(pudGeo, this.puddleMat, puddleCount);
    this.puddleMesh.frustumCulled = false;
    this.puddleMesh.visible = false;
    for (let i = 0; i < puddleCount; i++) {
      const ang = i * 2.39996323 + 0.4;
      const dist = 10 + ((i * 23.7) % (ARENA_RADIUS - 16));
      this.puddles.push({
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        rx: 2.2 + (i % 4) * 0.95,
        rz: 1.8 + ((i + 2) % 4) * 0.85,
        angle: (i * 1.17) % Math.PI,
      });
      _mat4.makeScale(0, 0, 0);
      this.puddleMesh.setMatrixAt(i, _mat4);
    }
    this.puddleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.puddleMesh);

    // 6. GPU-Instanced Rain Splash Ripple Rings on Ground & Puddles
    const splashCount = this.isMobile ? 24 : 48;
    const splashGeo = new THREE.RingGeometry(0.55, 0.88, 12).rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.rainSplashMesh = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    this.rainSplashMesh.frustumCulled = false;
    this.rainSplashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < splashCount; i++) {
      this.rainSplashes.push({ active: false, x: 0, z: 0, life: 0, maxLife: 0.35, maxSize: 0.85 });
      _mat4.makeScale(0, 0, 0);
      this.rainSplashMesh.setMatrixAt(i, _mat4);
    }
    this.rainSplashMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rainSplashMesh);

    // 7. GPU-Instanced Scorched Bomb/Mortar Craters for World War Battlefield
    const craterCount = this.isMobile ? 20 : 36;
    const craterGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    const craterMat = new THREE.MeshStandardMaterial({
      color: 0x161412,
      roughness: 0.95,
      metalness: 0.05,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.craterMesh = new THREE.InstancedMesh(craterGeo, craterMat, craterCount);
    this.craterMesh.frustumCulled = false;
    this.craterMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < craterCount; i++) {
      this.craters.push({ active: false, x: 0, z: 0, angle: 0, size: 2.6, life: 0, maxLife: 32 });
      _mat4.makeScale(0, 0, 0);
      this.craterMesh.setMatrixAt(i, _mat4);
    }
    this.craterMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.craterMesh);
  }

  private spawnBlastCrater(x: number, z: number, radius: number): void {
    let slot = this.craters.find((c) => !c.active);
    if (!slot) {
      slot = this.craters.reduce((oldest, cur) => (cur.life < oldest.life ? cur : oldest), this.craters[0]);
    }
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.angle = Math.random() * Math.PI * 2;
    slot.size = Math.max(2.1, radius * 0.68);
    slot.maxLife = 36;
    slot.life = 36;
  }

  private spawnShockwave(x: number, z: number, colorHex: number, maxScale = 4.6, duration = 0.42): void {
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    sw.active = true;
    sw.life = duration;
    sw.maxLife = duration;
    sw.maxScale = maxScale;
    sw.mesh.position.set(x, 0.08, z);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;
    const mat = sw.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.85;
  }

  private spawnSkateScratch(x: number, z: number, angle: number): void {
    const slot = this.skateTrails.find((t) => !t.active) ?? this.skateTrails[0];
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.angle = angle;
    slot.maxLife = 1.6;
    slot.life = 1.6;
  }

  private spawnBloodStain(x: number, z: number, size = 1.1, duration = 12): void {
    // Reuse inactive slot or oldest active slot
    let slot = this.bloodDecals.find((b) => !b.active);
    if (!slot) {
      slot = this.bloodDecals.reduce((oldest, cur) => (cur.life < oldest.life ? cur : oldest), this.bloodDecals[0]);
    }
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.5;
    slot.z = z + (Math.random() - 0.5) * 0.5;
    slot.angle = Math.random() * Math.PI * 2;
    slot.size = size * (0.8 + Math.random() * 0.45);
    slot.maxLife = duration;
    slot.life = duration;
  }

  private spawnBloodSplash(x: number, z: number, heavy = false): void {
    // Natural fluid crimson spray droplets + organic liquid ground pool stains (no blocky 8-bit squares!)
    const count = heavy ? 18 : 10;
    this.spawnBurst(x, 1.15, z, count, 0x881337, heavy ? 9.5 : 7.2, heavy ? 0.72 : 0.52, heavy ? 7.2 : 5.2);
    this.spawnBurst(x, 1.0, z, Math.floor(count * 0.7), 0x991b1b, heavy ? 7.2 : 5.2, heavy ? 0.58 : 0.42, 4.4);
    const stains = heavy ? 3 : 2;
    for (let i = 0; i < stains; i++) {
      this.spawnBloodStain(
        x + (Math.random() - 0.5) * (heavy ? 2.1 : 0.95),
        z + (Math.random() - 0.5) * (heavy ? 2.1 : 0.95),
        heavy ? 1.55 : 0.95,
        14
      );
    }
  }

  private setupAmbientPreviewWorld(realm: RealmId): void {
    this.applyRealm(realm);
    this.rebuildPreviewWorld(realm, this.previewStyle, this.previewLoadout);
  }

  public startOfflineMatch(
    playerName: string,
    style: HeroStyle,
    difficulty: Difficulty,
    realm: RealmId,
    loadout?: PlayerLoadout,
    teamSize = 4
  ): void {
    this.clearDynamicEntities();
    this.mode = 'offline';
    this.paused = false;
    this.active = true;
    this.victorySoundPlayed = false;
    this.processedEventIds.clear();
    this.clearSpeechClouds();
    this.onSendOnlineInput = null;
    if (loadout) this.previewLoadout = loadout;

    this.offlineSim = new GameSimulation(difficulty);
    this.localPlayerId = this.offlineSim.initOffline(
      playerName,
      style,
      difficulty,
      realm,
      loadout ?? this.previewLoadout,
      teamSize
    );
    this.currentSnapshot = this.offlineSim.getSnapshot(true);
    this.applyRealm(realm);
    this.syncVisualEntities(this.currentSnapshot, 0.016);
    this.snapCameraToLocalPlayer();

    soundEngine.unlock();
    soundEngine.startMusic();
  }

  public startOnlineMatch(
    playerId: string,
    initialSnapshot: MatchSnapshot,
    sendInput: (input: FighterInput) => void
  ): void {
    this.clearDynamicEntities();
    this.mode = 'online';
    this.paused = false;
    this.active = true;
    this.victorySoundPlayed = false;
    this.offlineSim = null;
    this.processedEventIds.clear();
    this.clearSpeechClouds();
    this.localPlayerId = playerId;
    this.onSendOnlineInput = sendInput;
    this.currentSnapshot = initialSnapshot;
    this.applyRealm(initialSnapshot.realm || 'glacier');
    this.syncVisualEntities(initialSnapshot, 0.016);
    this.snapCameraToLocalPlayer();

    soundEngine.unlock();
    soundEngine.startMusic();
  }

  public receiveOnlineSnapshot(snapshot: MatchSnapshot): void {
    if (this.mode !== 'online') return;
    if (snapshot.realm && snapshot.realm !== this.currentRealm) {
      this.applyRealm(snapshot.realm);
    }
    this.currentSnapshot = snapshot;
    this.processEvents(snapshot.events);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) this.heldKeys.clear();
  }

  /** Pause WebGL rendering while another modal/menu covers the screen so mobile GPU & battery stay cool */
  public setSuspended(s: boolean): void {
    if (this.suspended === s) return;
    this.suspended = s;
    if (s) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    } else if (!this.disposed && !this.tabHidden) {
      this.lastFrameTime = performance.now();
      this.tick();
    }
  }

  public stopToMenu(realm?: RealmId): void {
    this.active = false;
    this.paused = false;
    this.offlineSim = null;
    this.onSendOnlineInput = null;
    this.heldKeys.clear();
    this.clearSpeechClouds();
    soundEngine.updateLowHpHeartbeat(1, false, 1);
    this.setupAmbientPreviewWorld(realm ?? this.currentRealm);
  }

  public setTouchMove(x: number, z: number): void {
    this.touchMove.x = x;
    this.touchMove.z = z;
  }

  public setAimStick(x: number, z: number, active: boolean, tapSwing = false): void {
    soundEngine.unlock();
    this.aimStick.x = x;
    this.aimStick.z = z;
    this.aimStick.active = active;
    if (tapSwing) {
      this.edgeSwing = true;
    }
  }

  public triggerAction(action: 'swing' | 'smash' | 'dash' | 'hook' | 'mystic' | 'rally'): void {
    soundEngine.unlock();
    if (action === 'swing') this.edgeSwing = true;
    else if (action === 'smash') this.edgeSmash = true;
    else if (action === 'dash') this.edgeDash = true;
    else if (action === 'hook') this.edgeHook = true;
    else if (action === 'mystic') this.edgeMystic = true;
    else if (action === 'rally') this.edgeRally = true;
  }

  public triggerEmote(emote: VoiceEmote): void {
    soundEngine.unlock();
    this.edgeEmote = emote;
  }

  private snapCameraToLocalPlayer(): void {
    const me = this.currentSnapshot?.fighters.find((f) => f.id === this.localPlayerId);
    if (me) {
      this.camTarget.set(me.x, 0, me.z);
      this.camera.position.set(me.x, this.camZoomHeight, me.z + this.camZoomHeight * 0.72);
      this.camera.lookAt(this.camTarget);
    }
  }

  private clearDynamicEntities(): void {
    for (const rig of this.heroRigs.values()) this.scene.remove(rig.root);
    this.heroRigs.clear();
    this.heroVisualPos.clear();

    for (const rig of this.npcRigs.values()) this.scene.remove(rig.root);
    this.npcRigs.clear();
    this.npcVisualPos.clear();

    for (const mesh of this.resourceMeshes.values()) this.scene.remove(mesh);
    this.resourceMeshes.clear();

    for (const mesh of this.dropMeshes.values()) this.scene.remove(mesh);
    this.dropMeshes.clear();

    for (const mesh of this.animalMeshes.values()) this.scene.remove(mesh);
    this.animalMeshes.clear();

    for (const mesh of this.trapMeshes.values()) this.scene.remove(mesh);
    this.trapMeshes.clear();

    for (const mesh of this.safeZoneMeshes.values()) this.scene.remove(mesh);
    this.safeZoneMeshes.clear();

    for (const rig of this.petRigs.values()) this.scene.remove(rig.root);
    this.petRigs.clear();

    for (const mesh of this.projectileMeshes.values()) this.scene.remove(mesh);
    this.projectileMeshes.clear();

    for (const hv of this.hookVisuals.values()) {
      this.scene.remove(hv.head);
      this.scene.remove(hv.chain);
    }
    this.hookVisuals.clear();

    if (this.turretRig) {
      this.scene.remove(this.turretRig.root);
      this.turretRig = null;
    }

    for (const sv of this.strikeVisuals.values()) {
      this.scene.remove(sv.group);
    }
    this.strikeVisuals.clear();

    if (this.fighterJetMesh) {
      this.fighterJetMesh.visible = false;
    }

    // Clear blast craters & blood splatters between matches
    for (let i = 0; i < this.craters.length; i++) {
      this.craters[i].active = false;
      _mat4.makeScale(0, 0, 0);
      this.craterMesh.setMatrixAt(i, _mat4);
    }
    this.craterMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.bloodDecals.length; i++) {
      this.bloodDecals[i].active = false;
      _mat4.makeScale(0, 0, 0);
      this.bloodDecalMesh.setMatrixAt(i, _mat4);
    }
    this.bloodDecalMesh.instanceMatrix.needsUpdate = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 7.5,
    size = 1,
    upward = 6,
    homingTargetId?: string
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.4;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.7) * speed;
      p.vx = Math.cos(a) * sp;
      p.vy = upward * (0.6 + Math.random() * 0.7);
      p.vz = Math.sin(a) * sp;
      p.maxLife = homingTargetId ? 0.78 : 0.45 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.size = size * (0.75 + Math.random() * 0.5);
      p.color.setHex(colorHex);
      p.gravity = homingTargetId ? 6 : 22;
      p.homingTargetId = homingTargetId;
      spawned++;
    }
  }

  private clearSpeechClouds(): void {
    if (this.activeClouds.length > 0) {
      this.activeClouds = [];
      this.onCloudsChange([]);
    }
    this.speakerFeed = [];
  }

  private pushSpeakerFeed(actorId: string | undefined, text: string, color: string, life = 3.4): void {
    const clean = text.trim();
    if (!clean) return;
    const f = actorId ? this.currentSnapshot?.fighters.find((item) => item.id === actorId) : undefined;
    if (!f) return;
    const preset = getHeroPreset(f.style, f.customHero);
    // Replace existing line from same speaker so the corner stays super clean & readable!
    this.speakerFeed = this.speakerFeed.filter((item) => item.speakerId !== f.id);
    this.speakerFeed.push({
      id: this.nextCalloutId++,
      speakerId: f.id,
      speakerName: f.name,
      portraitUrl: preset.portraitUrl,
      team: f.team,
      text: clean,
      color,
      life,
    });
    if (this.speakerFeed.length > 2) {
      this.speakerFeed.shift();
    }
  }

  private spawnSpeechCloud(
    text: string,
    color: string,
    duration = 2.6,
    anchorId?: string,
    wx = 0,
    wy = 3.35,
    wz = 0
  ): void {
    const clean = text.trim();
    if (!clean) return;

    // Replace existing cloud for the same player so no player ever stacks clouds on themselves!
    if (anchorId) {
      this.activeClouds = this.activeClouds.filter((c) => c.anchorId !== anchorId);
    }
    if (this.activeClouds.length >= 8) {
      const dropIdx = this.activeClouds.findIndex((c) => c.anchorId !== this.localPlayerId);
      this.activeClouds.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }

    const vp = anchorId ? this.heroVisualPos.get(anchorId) : undefined;
    const fx = vp ? vp.x : wx;
    const fz = vp ? vp.z : wz;
    const halfW = Math.max(46, Math.min(138, clean.length * 4.5 + 24));

    const cloud: ActiveSpeechCloud = {
      id: this.nextCalloutId++,
      text: clean,
      color,
      anchorId,
      wx: fx,
      wy,
      wz: fz,
      sx: -9999,
      sy: -9999,
      opacity: 0,
      scale: 0.72,
      visible: false,
      life: duration,
      maxLife: duration,
      halfW,
    };
    this.activeClouds.push(cloud);
    this.onCloudsChange(this.activeClouds.map((c) => ({ ...c })));
  }

  private updateSpeechClouds(dt: number): void {
    if (this.activeClouds.length === 0) return;

    let removedAny = false;
    if (!this.paused) {
      for (let i = this.activeClouds.length - 1; i >= 0; i--) {
        const c = this.activeClouds[i];
        c.life -= dt;
        if (c.life <= 0) {
          this.activeClouds.splice(i, 1);
          removedAny = true;
        }
      }
    }
    if (removedAny) {
      this.onCloudsChange(this.activeClouds.map((c) => ({ ...c })));
      if (this.activeClouds.length === 0) return;
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const visibleClouds: ActiveSpeechCloud[] = [];

    for (const c of this.activeClouds) {
      // Live head tracking: each player's cloud follows directly above their own head!
      if (c.anchorId) {
        const vp = this.heroVisualPos.get(c.anchorId);
        const fState = this.currentSnapshot?.fighters.find((f) => f.id === c.anchorId);
        if (vp && fState?.alive) {
          c.wx = vp.x;
          c.wz = vp.z;
          const isFlying = (fState.flyTimer ?? 0) > 0;
          c.wy = 3.35 + (isFlying ? 2.45 : 0);
        }
      }

      _vec3.set(c.wx, c.wy, c.wz);
      _vec3.project(this.camera);
      if (_vec3.z > 1) {
        c.visible = false;
        continue;
      }
      const rawX = (_vec3.x * 0.5 + 0.5) * width;
      const rawY = (-_vec3.y * 0.5 + 0.5) * height - 10;
      if (rawX < -120 || rawX > width + 120 || rawY < -80 || rawY > height + 80) {
        c.visible = false;
        continue;
      }

      c.sx = THREE.MathUtils.clamp(rawX, c.halfW + 8, Math.max(c.halfW + 8, width - c.halfW - 8));
      c.sy = THREE.MathUtils.clamp(rawY, 56, Math.max(56, height - 92));
      c.visible = true;

      const age = c.maxLife - c.life;
      if (age < 0.14) {
        const t = age / 0.14;
        c.opacity = t;
        c.scale = 0.72 + t * 0.28;
      } else if (c.life < 0.32) {
        const t = Math.max(0, c.life / 0.32);
        c.opacity = t;
        c.scale = 0.92 + t * 0.08;
      } else {
        c.opacity = 1;
        c.scale = 1;
      }
      visibleClouds.push(c);
    }

    // Non-overlapping 2D collision resolution so clouds NEVER overlap each other!
    if (visibleClouds.length > 1) {
      visibleClouds.sort((a, b) => b.sy - a.sy);
      const boxH = 44;
      const padX = 10;
      const padY = 8;
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < visibleClouds.length; i++) {
          const a = visibleClouds[i];
          for (let j = i + 1; j < visibleClouds.length; j++) {
            const b = visibleClouds[j];
            const minX = a.halfW + b.halfW + padX;
            const minY = boxH + padY;
            const dx = b.sx - a.sx;
            const dy = a.sy - b.sy;
            if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
              const targetY = a.sy - minY;
              if (targetY >= 52) {
                b.sy = targetY;
              } else {
                // Near top edge: spread cleanly horizontally
                const dir = dx >= 0 ? 1 : -1;
                b.sx = THREE.MathUtils.clamp(
                  a.sx + dir * minX,
                  b.halfW + 8,
                  Math.max(b.halfW + 8, width - b.halfW - 8)
                );
              }
            }
          }
        }
      }
    }

    this.onCloudsFrame(this.activeClouds);
  }

  private processEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (this.processedEventIds.has(ev.id)) continue;
      this.processedEventIds.add(ev.id);
      if (this.processedEventIds.size > 400) {
        const first = this.processedEventIds.values().next().value;
        if (first !== undefined) this.processedEventIds.delete(first);
      }

      const involvesLocal =
        ev.actorId === this.localPlayerId ||
        ev.targetId === this.localPlayerId ||
        ev.teammateId === this.localPlayerId;

      if (ev.type === 'hit') {
        if (ev.resourceKind === 'iron') {
          this.spawnBurst(ev.x, 1.1, ev.z, 8, 0xfef08a, 9.5, 0.85, 6.5);
          this.spawnBurst(ev.x, 1.1, ev.z, 5, 0x94a3b8, 6.5, 1.0, 5);
        } else if (ev.resourceKind === 'tree') {
          this.spawnBurst(ev.x, 1.8, ev.z, 7, 0x16a34a, 6.5, 1.0, 5);
          this.spawnBurst(ev.x, 2.2, ev.z, 6, 0xf0f9ff, 5, 1.1, 4.5);
        } else if (ev.resourceKind === 'crystal') {
          this.spawnBurst(ev.x, 1.3, ev.z, 12, 0xfbbf24, 9.5, 1.0, 7.5);
        } else {
          this.spawnBurst(ev.x, 1.3, ev.z, 8, 0xfef08a, 9, 0.85, 6.5);
          this.spawnBloodSplash(ev.x, ev.z, (ev.damage ?? 0) >= 80);
          this.spawnShockwave(ev.x, ev.z, 0xfde047, 2.4, 0.25);
        }

        if (involvesLocal) {
          soundEngine.playHit(ev.resourceKind);
          const dmg = ev.damage ?? 0;
          const isHeavyCombatHit = !ev.resourceKind && dmg >= 80;
          const hitShake = ev.resourceKind
            ? 0.2
            : isHeavyCombatHit
              ? Math.min(1.5, 0.95 + (dmg - 80) * 0.0028)
              : ev.targetId === this.localPlayerId
                ? 0.65
                : 0.45;
          this.shakeIntensity = Math.min(1.85, Math.max(this.shakeIntensity, hitShake));
          if (isHeavyCombatHit && ev.actorId === this.localPlayerId) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
          }
          if (ev.comicWord && isHeavyCombatHit) {
            this.spawnSpeechCloud(
              ev.comicWord,
              ev.targetId === this.localPlayerId ? '#fb7185' : '#fde047',
              1.65,
              ev.targetId ?? ev.actorId,
              ev.x,
              3.2,
              ev.z
            );
          }
        }
      } else if (ev.type === 'hook_cast') {
        const hkCol = getHookUpgradePreset(ev.hookKind)?.hexColor ?? 0x38bdf8;
        if (ev.hookKind && ev.hookKind !== 'standard') {
          this.spawnBurst(ev.x, 1.2, ev.z, 7, hkCol, 7, 0.7, 4);
        }
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playHookCast();
        }
      } else if (ev.type === 'hook_hit') {
        const hk = ev.hookKind ?? 'standard';
        const hkCol = getHookUpgradePreset(hk)?.hexColor ?? 0x38bdf8;
        this.spawnBloodSplash(ev.x, ev.z, hk === 'bladed');
        this.spawnBurst(ev.x, 1.3, ev.z, hk === 'fire' || hk === 'electric' ? 16 : 10, hkCol, 10.5, 0.9, 6.5);
        this.spawnShockwave(ev.x, ev.z, hkCol, hk === 'fire' || hk === 'stone' ? 4.4 : 3.1, 0.34);
        if (hk === 'electric') {
          soundEngine.playThunderStrike();
        } else if (hk === 'fire') {
          soundEngine.playExplosion();
        }
        if (involvesLocal) {
          soundEngine.playHookLatch();
          this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, hk === 'stone' ? 1.15 : 0.85));
          if (ev.actorId === this.localPlayerId) {
            const cheer = soundEngine.playPersianCheer();
            this.spawnSpeechCloud(
              `${cheer} ${ev.comicWord || 'گرفتمت!'}`,
              getHookUpgradePreset(hk)?.badgeColor ?? '#38bdf8',
              2.2,
              ev.actorId,
              ev.x,
              3.35,
              ev.z
            );
          } else {
            this.spawnSpeechCloud(
              ev.comicWord || 'قلاب شدم!',
              '#fb7185',
              2.0,
              ev.targetId,
              ev.x,
              3.35,
              ev.z
            );
          }
        }
      } else if (ev.type === 'pistol_shot') {
        this.spawnBurst(ev.x, 1.35, ev.z, 5, 0xfef08a, 8.5, 0.65, 3.5);
        this.spawnBurst(ev.x, 1.35, ev.z, 3, 0xf97316, 6.0, 0.55, 2.5);
        if (involvesLocal) {
          soundEngine.playPistolShot();
        }
      } else if (ev.type === 'hero_special') {
        const style = ev.heroStyle;
        if (style === 'viking') {
          this.spawnBurst(ev.x, 1.4, ev.z, 14, 0xdc2626, 9, 1.0, 6);
          this.spawnShockwave(ev.x, ev.z, 0xf97316, 3.6, 0.35);
          soundEngine.playMirGholiSpecial();
          this.spawnSpeechCloud(ev.phraseFa || 'جونِ مِنی! 🧱', '#fb923c', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'crown') {
          this.spawnBurst(ev.x, 1.4, ev.z, 18, 0xfde047, 13, 0.9, 5);
          this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 5.2, 0.42);
          soundEngine.playOghabAliSpecial();
          this.spawnSpeechCloud('عقاب‌علی! 🦅', '#fde047', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'beanie') {
          this.spawnBurst(ev.x, 1.1, ev.z, 20, 0xbae6fd, 14, 1.15, 7);
          this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.6, 0.48);
          this.spawnShockwave(ev.x, ev.z, 0xe0f2fe, 4.0, 0.38);
          soundEngine.playPeterSpecial();
          this.spawnSpeechCloud(ev.phraseFa || 'برو کنار بزار باد بیاد! 🌪️', '#7dd3fc', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'ushanka') {
          this.spawnBurst(ev.x, 1.5, ev.z, 16, 0xf8fafc, 8.5, 0.95, 6.5);
          this.spawnShockwave(ev.x, ev.z, 0x34d399, 3.8, 0.36);
          soundEngine.playVosoughAliSpecial();
          this.spawnSpeechCloud(ev.phraseFa || 'داش ما خودمون اینکاره‌ایم! 🕊️', '#6ee7b7', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'commander') {
          this.spawnBurst(ev.x, 1.4, ev.z, 16, 0x4ade80, 10, 0.9, 6);
          this.spawnShockwave(ev.x, ev.z, 0x4ade80, 4.0, 0.36);
          soundEngine.playSafirSpecial();
          this.spawnSpeechCloud(ev.phraseFa || 'حمله تاکتیکال! 🔪', '#4ade80', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'butcher') {
          this.spawnBurst(ev.x, 1.4, ev.z, 18, 0xdc2626, 10.5, 1.05, 6.5);
          this.spawnShockwave(ev.x, ev.z, 0xef4444, 4.4, 0.38);
          soundEngine.playButcherSpecial();
          this.spawnSpeechCloud(ev.phraseFa || 'گوشتت با منه! 🥩', '#f87171', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        } else if (style === 'zoleikha') {
          this.spawnBurst(ev.x, 1.45, ev.z, 18, 0xf472b6, 11, 0.95, 6.5);
          this.spawnShockwave(ev.x, ev.z, 0xf472b6, 4.2, 0.38);
          soundEngine.playZoleikhaSpecial();
          const phrase = ev.phraseFa || 'بُریدمت رفت! ✂️';
          this.spawnSpeechCloud(phrase, '#f472b6', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#f472b6');
        } else if (style === 'rostam') {
          this.spawnBurst(ev.x, 1.5, ev.z, 22, 0xf97316, 13, 1.15, 7);
          this.spawnShockwave(ev.x, ev.z, 0xf97316, 5.4, 0.44);
          soundEngine.playExplosion();
          const phrase = ev.phraseFa || 'رستم آتشین آمد! 🔥';
          this.spawnSpeechCloud(phrase, '#fb923c', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fb923c');
        } else if (style === 'shahin') {
          this.spawnBurst(ev.x, 1.5, ev.z, 16, 0x34d399, 12, 0.9, 5);
          this.spawnShockwave(ev.x, ev.z, 0x10b981, 3.8, 0.34);
          soundEngine.playPistolShot();
          const phrase = ev.phraseFa || 'هدف قفل شد! 🎯';
          this.spawnSpeechCloud(phrase, '#34d399', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#34d399');
        } else if (style === 'gholam') {
          this.spawnBurst(ev.x, 1.5, ev.z, 20, 0xf59e0b, 12, 1.1, 7.5);
          this.spawnShockwave(ev.x, ev.z, 0xf59e0b, 4.8, 0.4);
          soundEngine.playExplosion();
          const phrase = ev.phraseFa || 'چوگانِ جهنمی بخور! 🔨';
          this.spawnSpeechCloud(phrase, '#fbbf24', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fbbf24');
        } else if (style === 'parisa') {
          this.spawnBurst(ev.x, 1.4, ev.z, 18, 0xc084fc, 12.5, 0.95, 6);
          this.spawnShockwave(ev.x, ev.z, 0xa855f7, 4.6, 0.38);
          soundEngine.playZoleikhaSpecial();
          const phrase = ev.phraseFa || 'تیغِ سایه! ⚔️';
          this.spawnSpeechCloud(phrase, '#c084fc', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#c084fc');
        } else if (style === 'pir_jadoo') {
          this.spawnBurst(ev.x, 1.55, ev.z, 22, 0x38bdf8, 12, 1.0, 7);
          this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.0, 0.42);
          soundEngine.playThunderStrike();
          const phrase = ev.phraseFa || 'جادوی کهن! ✨';
          this.spawnSpeechCloud(phrase, '#38bdf8', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#38bdf8');
        } else if (style === 'cyrus') {
          this.spawnBurst(ev.x, 1.5, ev.z, 24, 0xfbbf24, 13, 1.1, 7.5);
          this.spawnShockwave(ev.x, ev.z, 0xf59e0b, 5.6, 0.44);
          soundEngine.playExplosion();
          const phrase = ev.phraseFa || 'به نام ایران! 👑';
          this.spawnSpeechCloud(phrase, '#fbbf24', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fbbf24');
        } else if (style === 'bahram') {
          this.spawnBurst(ev.x, 1.45, ev.z, 18, 0x14b8a6, 12, 0.95, 6);
          this.spawnShockwave(ev.x, ev.z, 0x2dd4bf, 4.4, 0.36);
          soundEngine.playPistolShot();
          const phrase = ev.phraseFa || 'فرار نداره! 🎯';
          this.spawnSpeechCloud(phrase, '#2dd4bf', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#2dd4bf');
        } else if (style === 'soghra') {
          this.spawnBurst(ev.x, 1.4, ev.z, 22, 0xfb7185, 13, 1.1, 7);
          this.spawnShockwave(ev.x, ev.z, 0xf43f5e, 5.2, 0.42);
          soundEngine.playButcherSpecial();
          const phrase = ev.phraseFa || 'حسابتو می‌رسم! 🔥';
          this.spawnSpeechCloud(phrase, '#fb7185', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fb7185');
        } else if (style === 'simorgh') {
          this.spawnBurst(ev.x, 1.65, ev.z, 30, 0xfde047, 15, 1.25, 8.5);
          this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 6.6, 0.5);
          this.spawnShockwave(ev.x, ev.z, 0xf97316, 4.8, 0.4);
          soundEngine.playThunderStrike();
          const phrase = ev.phraseFa || 'پَرِ جاودانگی! 🔥✨';
          this.spawnSpeechCloud(phrase, '#fde047', 2.8, ev.actorId, ev.x, 3.45, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fde047');
        } else if (style === 'zahhak') {
          this.spawnBurst(ev.x, 1.55, ev.z, 28, 0xe11d48, 14, 1.25, 8);
          this.spawnBurst(ev.x, 1.55, ev.z, 14, 0x9333ea, 12, 1.1, 7);
          this.spawnShockwave(ev.x, ev.z, 0xf43f5e, 6.2, 0.48);
          soundEngine.playExplosion();
          const phrase = ev.phraseFa || 'مارها گرسنه‌اند! 🐍';
          this.spawnSpeechCloud(phrase, '#fb7185', 2.8, ev.actorId, ev.x, 3.45, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#fb7185');
        } else if (style === 'arash') {
          this.spawnBurst(ev.x, 1.55, ev.z, 26, 0x38bdf8, 15, 1.15, 7.5);
          this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 6.0, 0.46);
          this.spawnShockwave(ev.x, ev.z, 0xfde047, 4.2, 0.36);
          soundEngine.playThunderStrike();
          const phrase = ev.phraseFa || 'تا مرز آسمان! 🏹✨';
          this.spawnSpeechCloud(phrase, '#7dd3fc', 2.8, ev.actorId, ev.x, 3.45, ev.z);
          this.pushSpeakerFeed(ev.actorId, phrase, '#7dd3fc');
        }
        // Push classic hero special phrases to top-left speaker cloud too!
        if (
          style === 'viking' ||
          style === 'crown' ||
          style === 'beanie' ||
          style === 'ushanka' ||
          style === 'commander' ||
          style === 'butcher'
        ) {
          const fallback =
            style === 'crown'
              ? 'عقاب‌علی! 🦅'
              : style === 'beanie'
                ? 'برو کنار بزار باد بیاد! 🌪️'
                : style === 'ushanka'
                  ? 'داش ما خودمون اینکاره‌ایم! 🕊️'
                  : style === 'commander'
                    ? 'حمله تاکتیکال! 🔪'
                    : style === 'butcher'
                      ? 'گوشتت با منه! 🥩'
                      : 'جونِ مِنی! 🧱';
          this.pushSpeakerFeed(ev.actorId, ev.phraseFa || fallback, '#fde047');
        }
        if (ev.actorId === this.localPlayerId) {
          this.hitstopTimer = 0.04;
          this.shakeIntensity = Math.min(1.65, Math.max(this.shakeIntensity, 1.05));
        }
      } else if (ev.type === 'brick_explode') {
        this.spawnBurst(ev.x, 1.1, ev.z, 26, 0xf97316, 15, 1.3, 10.5);
        this.spawnBurst(ev.x, 1.1, ev.z, 16, 0xb91c1c, 13, 1.2, 9);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xf97316, 6.0, 0.48);
        soundEngine.playExplosion();
        if (involvesLocal) {
          this.shakeIntensity = Math.min(1.8, Math.max(this.shakeIntensity, 1.45));
          this.spawnSpeechCloud(ev.comicWord || 'بووووم! 💥', '#fb923c', 1.8, ev.targetId, ev.x, 3.2, ev.z);
        }
      } else if (ev.type === 'pigeon_hit') {
        const pCol =
          ev.heroStyle === 'butcher'
            ? 0xdc2626
            : ev.heroStyle === 'zoleikha'
              ? 0xf472b6
              : 0xf8fafc;
        this.spawnBurst(ev.x, 1.45, ev.z, 20, pCol, 11, 1.0, 8.0);
        this.spawnBloodSplash(ev.x, ev.z, ev.heroStyle === 'butcher');
        this.spawnShockwave(ev.x, ev.z, pCol, 4.6, 0.4);
        if (involvesLocal) {
          soundEngine.playHit();
          this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, 1.05));
          const color =
            ev.heroStyle === 'butcher'
              ? '#f87171'
              : ev.heroStyle === 'zoleikha'
                ? '#f472b6'
                : '#f8fafc';
          this.spawnSpeechCloud(ev.comicWord || 'پَرپَر شدی! 🕊️', color, 1.9, ev.targetId, ev.x, 3.2, ev.z);
        }
      } else if (ev.type === 'fireball_cast') {
        this.spawnBurst(ev.x, 1.5, ev.z, 8, 0xf97316, 7.5, 0.9, 5);
        soundEngine.playFireball();
      } else if (ev.type === 'fireball_hit') {
        this.spawnBurst(ev.x, 1.3, ev.z, 16, 0xf97316, 11, 1.1, 7.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xf97316, 3.5, 0.35);
        if (involvesLocal) {
          soundEngine.playExplosion();
          this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, 1.1));
          this.spawnSpeechCloud(ev.comicWord || 'آخ سوختم!', '#fb923c', 1.8, ev.targetId, ev.x, 3.2, ev.z);
        }
      } else if (ev.type === 'trap_explode') {
        const tk = ev.trapKind ?? 'volcano_mine';
        if (tk === 'grave') {
          this.spawnBurst(ev.x, 0.9, ev.z, 22, 0xa855f7, 12, 1.15, 9);
          this.spawnBurst(ev.x, 0.7, ev.z, 12, 0x34d399, 9, 0.95, 7);
          this.spawnShockwave(ev.x, ev.z, 0xa855f7, 4.9, 0.48);
          soundEngine.playTrapExplosion();
          if (involvesLocal) {
            this.shakeIntensity = Math.min(1.65, Math.max(this.shakeIntensity, 1.2));
            this.spawnSpeechCloud(ev.comicWord || 'قبر نفرین‌شده! 🪦', '#c084fc', 1.9, ev.targetId, ev.x, 3.2, ev.z);
          }
        } else if (tk === 'swamp') {
          this.spawnBurst(ev.x, 0.45, ev.z, 10, 0x84cc16, 6.5, 0.85, 5.5);
          this.spawnShockwave(ev.x, ev.z, 0x4d7c0f, 2.8, 0.34);
          if (involvesLocal) {
            this.shakeIntensity = Math.min(1.0, Math.max(this.shakeIntensity, 0.45));
            this.spawnSpeechCloud(ev.comicWord || 'مرداب! 🫧', '#84cc16', 1.4, ev.targetId, ev.x, 3.1, ev.z);
          }
        } else if (tk === 'lava_river') {
          this.spawnBurst(ev.x, 0.65, ev.z, 14, 0xf97316, 9.5, 1.0, 7.5);
          this.spawnBurst(ev.x, 0.65, ev.z, 6, 0xfde047, 8, 0.85, 6);
          this.spawnShockwave(ev.x, ev.z, 0xf97316, 3.2, 0.36);
          if (involvesLocal) {
            soundEngine.playFireball();
            this.shakeIntensity = Math.min(1.25, Math.max(this.shakeIntensity, 0.72));
            this.spawnSpeechCloud(ev.comicWord || 'رود گدازه! 🔥', '#fb923c', 1.4, ev.targetId, ev.x, 3.1, ev.z);
          }
        } else if (tk === 'caramel') {
          this.spawnBurst(ev.x, 0.45, ev.z, 10, 0xf59e0b, 6.0, 0.8, 5);
          this.spawnShockwave(ev.x, ev.z, 0xfde047, 2.5, 0.32);
          if (involvesLocal) {
            this.spawnSpeechCloud(ev.comicWord || 'کارامل چسبناک! 🍯', '#fbbf24', 1.4, ev.targetId, ev.x, 3.1, ev.z);
          }
        } else if (tk === 'quicksand') {
          this.spawnBurst(ev.x, 0.45, ev.z, 11, 0xd97706, 6.5, 0.85, 5.5);
          this.spawnShockwave(ev.x, ev.z, 0xf59e0b, 2.8, 0.34);
          if (involvesLocal) {
            this.spawnSpeechCloud(ev.comicWord || 'شن روان! 🏜️', '#eab308', 1.4, ev.targetId, ev.x, 3.1, ev.z);
          }
        } else if (tk === 'lightning_coil') {
          this.spawnBurst(ev.x, 1.4, ev.z, 20, 0x22d3ee, 13.5, 1.15, 9.5);
          this.spawnBurst(ev.x, 1.1, ev.z, 10, 0xfacc15, 10, 0.9, 7.5);
          this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.2, 0.44);
          soundEngine.playTrapExplosion();
          if (involvesLocal) {
            this.shakeIntensity = Math.min(1.65, Math.max(this.shakeIntensity, 1.25));
            this.spawnSpeechCloud(ev.comicWord || 'برق گرفت! ⚡', '#38bdf8', 1.85, ev.targetId, ev.x, 3.2, ev.z);
          }
        } else {
          this.spawnBurst(ev.x, 0.8, ev.z, 26, 0xf97316, 15, 1.35, 11);
          this.spawnBloodSplash(ev.x, ev.z, true);
          this.spawnShockwave(ev.x, ev.z, 0xef4444, 6.2, 0.5);
          soundEngine.playTrapExplosion();
          if (involvesLocal) {
            this.shakeIntensity = Math.min(1.85, Math.max(this.shakeIntensity, 1.55));
            this.spawnSpeechCloud('بووووم! تله! 💥', '#f97316', 1.9, ev.targetId, ev.x, 3.2, ev.z);
          }
        }
      } else if (ev.type === 'air_raid_wave') {
        soundEngine.playAirRaidSiren();
        soundEngine.playJetFlyover();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);
        this.pushSpeakerFeed(
          undefined,
          ev.comicWord ||
            (ev.waveNumber === 2
              ? '✈️ هشدار موج دوم بمباران! از دایره‌های قرمز فاصله بگیرید!'
              : '✈️ هشدار موج اول بمباران! از دایره‌های قرمز فاصله بگیرید!'),
          '#f97316',
          4.2
        );
      } else if (ev.type === 'bomb_impact') {
        const isAirstrike = ev.bombKind === 'airstrike';
        const rad = ev.radius ?? (isAirstrike ? 5.0 : 4.1);
        // Fiery mortar/bomb explosion + dark smoke plume + shockwave + persistent crater + subtle ground tremor!
        this.spawnBurst(ev.x, 1.0, ev.z, isAirstrike ? 26 : 18, 0xf97316, isAirstrike ? 16 : 13, 1.4, 11);
        this.spawnBurst(ev.x, 1.4, ev.z, isAirstrike ? 14 : 10, 0xfde047, 11, 1.1, 8);
        this.spawnBurst(ev.x, 1.8, ev.z, isAirstrike ? 12 : 8, 0x292524, 6.5, 1.55, 2.8);
        this.spawnShockwave(ev.x, ev.z, isAirstrike ? 0xf97316 : 0xef4444, rad * 1.35, 0.46);
        this.spawnBlastCrater(ev.x, ev.z, rad);
        soundEngine.playMortarExplosion(isAirstrike);
        // Subtle realistic ground tremor on every mortar/airstrike impact!
        this.shakeIntensity = Math.min(1.5, Math.max(this.shakeIntensity, isAirstrike ? 0.62 : 0.42));
      } else if (ev.type === 'smash') {
        const col = ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e;
        this.spawnBurst(ev.x, 0.85, ev.z, 20, col, 13, 1.15, 5.5);
        this.spawnShockwave(ev.x, ev.z, col, 5.0, 0.44);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playSmash();
          this.hitstopTimer = 0.048;
          this.shakeIntensity = Math.min(1.75, Math.max(this.shakeIntensity, 1.25));
        }
      } else if (ev.type === 'dash') {
        this.spawnBurst(ev.x, 0.3, ev.z, 9, 0xe0f2fe, 6, 0.95, 3.8);
        if (ev.actorId === this.localPlayerId) soundEngine.playDash();
      } else if (ev.type === 'dash_super_attack') {
        this.spawnBurst(ev.x, 1.1, ev.z, 26, 0xfde047, 15.5, 1.35, 7.5);
        this.spawnBurst(ev.x, 1.25, ev.z, 16, 0x38bdf8, 12.5, 1.15, 6.2);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 6.6, 0.52);
        this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 4.6, 0.38);
        if (involvesLocal) {
          soundEngine.playThunderStrike();
          soundEngine.playSmash();
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
          this.shakeIntensity = Math.min(1.85, Math.max(this.shakeIntensity, 1.5));
          this.spawnSpeechCloud(
            ev.comicWord || 'سوپر اتک! ⚡',
            '#fde047',
            2.1,
            ev.actorId,
            ev.x,
            3.6,
            ev.z
          );
        }
      } else if (ev.type === 'npc_killed') {
        this.spawnBurst(ev.x, 1.3, ev.z, 18, 0xfbbf24, 10.5, 1.2, 8.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 3.8, 0.38);

        if (ev.actorId) this.spawnBurst(ev.x, 1.4, ev.z, 5, 0xfde047, 5, 1.15, 9, ev.actorId);
        if (ev.teammateId) this.spawnBurst(ev.x, 1.4, ev.z, 5, 0x38bdf8, 5, 1.15, 9, ev.teammateId);

        if (involvesLocal) {
          soundEngine.playDeathScream(false);
          soundEngine.playSudoPickup(true);
          if (ev.actorId === this.localPlayerId) {
            this.shakeIntensity = Math.min(1.75, Math.max(this.shakeIntensity, 1.35));
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.038);
            this.spawnSpeechCloud(`+${ev.amount ?? 0} سودو!`, '#fcd34d', 1.9, ev.actorId, ev.x, 3.3, ev.z);
          }
        }
      } else if (ev.type === 'resource_broken') {
        const col =
          ev.resourceKind === 'crystal'
            ? 0xfbbf24
            : ev.resourceKind === 'iron'
              ? 0xcbd5e1
              : 0x22c55e;
        this.spawnBurst(ev.x, 1.4, ev.z, 14, col, 9.5, 1.15, 7.5);
        this.spawnShockwave(ev.x, ev.z, col, 3.1, 0.32);
        if (ev.teammateId) this.spawnBurst(ev.x, 1.4, ev.z, 4, 0xfde047, 4, 1.0, 8, ev.teammateId);
        if (involvesLocal) {
          soundEngine.playSudoPickup(true);
        }
      } else if (ev.type === 'player_killed') {
        this.spawnBurst(ev.x, 1.5, ev.z, 22, 0xfbbf24, 11.5, 1.25, 9.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xdc2626, 4.8, 0.45);
        soundEngine.playDeathScream(true);
        if (involvesLocal) {
          soundEngine.playKnockout();
          this.shakeIntensity = Math.min(
            1.85,
            Math.max(this.shakeIntensity, ev.actorId === this.localPlayerId ? 1.8 : 1.45)
          );
          if (ev.actorId === this.localPlayerId) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
            const cheer = soundEngine.playPersianCheer();
            this.spawnSpeechCloud(`${cheer} زدَمش!`, '#38bdf8', 2.4, ev.actorId, ev.x, 3.35, ev.z);
          } else if (ev.targetId === this.localPlayerId) {
            this.spawnSpeechCloud('آآآآخ! 💀', '#fb7185', 2.2, undefined, ev.x, 3.1, ev.z);
          }
        }
      } else if (ev.type === 'sudo_pickup') {
        this.spawnBurst(ev.x, 0.8, ev.z, 6, 0xfde047, 6, 0.9, 5);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playSudoPickup(false);
        }
      } else if (ev.type === 'level_up') {
        this.spawnBurst(ev.x, 0.6, ev.z, 22, 0xfbbf24, 5.5, 1.25, 14.5);
        this.spawnBurst(ev.x, 1.0, ev.z, 12, 0x38bdf8, 8, 1.0, 10.5);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 5.2, 0.55);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playLevelUp();
          const cheer = soundEngine.playPersianCheer();
          this.spawnSpeechCloud(
            `${cheer} سطح ${ev.level ?? 2}!`,
            '#fde047',
            2.6,
            ev.actorId,
            ev.x,
            3.45,
            ev.z
          );
        }
      } else if (ev.type === 'yeti_slam') {
        this.spawnBurst(ev.x, 0.5, ev.z, 20, 0x7dd3fc, 13.5, 1.35, 7.5);
        this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.6, 0.48);
        soundEngine.playYetiSlam();
        this.shakeIntensity = Math.min(1.5, Math.max(this.shakeIntensity, 0.95));
      } else if (ev.type === 'rally') {
        this.spawnBurst(
          ev.x,
          0.8,
          ev.z,
          14,
          ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e,
          7,
          1.0,
          9
        );
        this.spawnShockwave(ev.x, ev.z, ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e, 4.5, 0.5);
        if (involvesLocal) {
          soundEngine.playHelpMe();
          this.spawnSpeechCloud('کمکم کن! 🆘', '#fca5a5', 2.6, ev.actorId, ev.x, 3.35, ev.z);
        }
        this.pushSpeakerFeed(ev.actorId, 'بچه‌ها کمکم کنین! 🆘', '#fca5a5');
      } else if (ev.type === 'emote' && ev.emote) {
        if (ev.emote === 'laugh') {
          soundEngine.playLaugh();
          this.spawnSpeechCloud('ها ها ها! 😂', '#fde047', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, 'ها ها ها! 😂', '#fde047');
        } else if (ev.emote === 'oh_yes') {
          const cheer = soundEngine.playPersianCheer();
          this.spawnSpeechCloud(`${cheer} 🔥`, '#38bdf8', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, `${cheer} 🔥`, '#38bdf8');
        } else if (ev.emote === 'help') {
          soundEngine.playHelpMe();
          this.spawnSpeechCloud('کمکم کن! 🆘', '#fb7185', 2.6, ev.actorId, ev.x, 3.35, ev.z);
          this.pushSpeakerFeed(ev.actorId, 'کمکم کن! 🆘', '#fb7185');
        }
      } else if (ev.type === 'turret_mount') {
        this.spawnBurst(ev.x, 1.4, ev.z, 14, 0xfbbf24, 8, 0.9, 6);
        this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 4.0, 0.36);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playSudoPickup(true);
          this.spawnSpeechCloud('تیربار فعال! 🔥', '#fbbf24', 2.2, ev.actorId, ev.x, 3.35, ev.z);
        }
        this.pushSpeakerFeed(ev.actorId, 'تیربار دستمه، کاور بدین! 🔥', '#fbbf24');
      } else if (ev.type === 'turret_dismount') {
        this.spawnBurst(ev.x, 1.2, ev.z, 8, 0x94a3b8, 6, 0.75, 4);
      } else if (ev.type === 'turret_shot') {
        this.spawnBurst(ev.x, 1.5, ev.z, 3, 0xfef08a, 7.5, 0.45, 2.5);
        if (involvesLocal) {
          soundEngine.playMachineGunShot();
          this.shakeIntensity = Math.min(0.75, this.shakeIntensity + 0.16);
        }
      } else if (ev.type === 'thunder_strike') {
        this.spawnBurst(ev.x, 1.6, ev.z, 20, 0x38bdf8, 13, 1.0, 9);
        this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.4, 0.44);
        soundEngine.playThunderStrike();
        if (involvesLocal) {
          this.shakeIntensity = Math.min(1.75, Math.max(this.shakeIntensity, 1.25));
          this.spawnSpeechCloud(ev.comicWord || 'صاعقه رعد! ⚡', '#38bdf8', 2.0, ev.actorId, ev.x, 3.35, ev.z);
        }
      } else if (ev.type === 'lifesteal') {
        this.spawnBurst(ev.x, 1.4, ev.z, 8, 0xf43f5e, 5.5, 0.72, 6, ev.actorId);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playLifesteal();
        }
      } else if (ev.type === 'mystic_cast') {
        const colMap: Record<string, number> = {
          invisibility: 0xa78bfa,
          team_heal: 0x34d399,
          fiery_slap: 0xf97316,
          cripple_enemies: 0xe879f9,
          hyper_speed: 0x38bdf8,
          angel_wings: 0xfbbf24,
          blood_berserk: 0xf43f5e,
        };
        const col = colMap[ev.mysticPower ?? ''] ?? 0x38bdf8;
        this.spawnBurst(ev.x, 1.6, ev.z, 18, col, 11, 1.0, 7);
        this.spawnShockwave(ev.x, ev.z, col, 4.8, 0.42);
        if (involvesLocal) {
          soundEngine.playLevelUp();
        }
        const mText = ev.phraseFa || ev.comicWord || 'قدرت اسرار!';
        this.spawnSpeechCloud(mText, '#fde047', 2.6, ev.actorId, ev.x, 3.45, ev.z);
        this.pushSpeakerFeed(ev.actorId, mText, '#fde047');
      } else if (ev.type === 'team_heal') {
        this.spawnBurst(ev.x, 1.5, ev.z, 14, 0x34d399, 7, 0.9, 5, ev.targetId);
        this.spawnShockwave(ev.x, ev.z, 0x10b981, 3.8, 0.4);
        if (involvesLocal || ev.targetId === this.localPlayerId) {
          soundEngine.playLifesteal();
          this.spawnSpeechCloud(`+${ev.amount ?? 0} شفا 💚`, '#34d399', 2.0, ev.targetId, ev.x, 3.35, ev.z);
        }
      } else if (ev.type === 'fiery_slap') {
        this.spawnBurst(ev.x, 1.5, ev.z, 24, 0xf97316, 15, 1.15, 8);
        this.spawnShockwave(ev.x, ev.z, 0xf97316, 7.2, 0.45);
        soundEngine.playExplosion();
        if (involvesLocal) {
          this.shakeIntensity = Math.min(1.85, Math.max(this.shakeIntensity, 1.5));
        }
      } else if (ev.type === 'cripple_pulse') {
        this.spawnBurst(ev.x, 1.4, ev.z, 20, 0xe879f9, 13, 1.0, 6);
        this.spawnShockwave(ev.x, ev.z, 0xc084fc, 13.5, 0.55);
        soundEngine.playThunderStrike();
      } else if (ev.type === 'bleed_tick') {
        this.spawnBloodSplash(ev.x, ev.z, false);
      } else if (ev.type === 'burn_tick') {
        this.spawnBurst(ev.x, 1.3, ev.z, 5, 0xf97316, 5.5, 0.7, 5);
      } else if (ev.type === 'weather_damage') {
        const wCol = this.currentSnapshot?.weather?.kind === 'acid_rain' ? 0x84cc16 : 0xf97316;
        this.spawnBurst(ev.x, 1.3, ev.z, 6, wCol, 5.5, 0.65, 4.5);
        if (ev.targetId === this.localPlayerId && Math.random() < 0.35) {
          this.spawnSpeechCloud(
            this.currentSnapshot?.weather?.kind === 'acid_rain'
              ? 'باران اسیدی! برگرد زمین خودی!'
              : 'باران خاکستر! برگرد زمین خودی!',
            wCol === 0x84cc16 ? '#a3e635' : '#fb923c',
            1.6,
            ev.targetId,
            ev.x,
            3.35,
            ev.z
          );
        }
      } else if (ev.type === 'weather_heal') {
        this.spawnBurst(ev.x, 1.4, ev.z, 6, 0x34d399, 5.0, 0.65, 5.0, ev.targetId);
      } else if (ev.type === 'weather_change' && ev.phraseFa) {
        const localF = this.currentSnapshot?.fighters.find((f) => f.id === this.localPlayerId);
        if (localF) {
          this.spawnSpeechCloud(ev.phraseFa, '#7dd3fc', 2.6, localF.id, localF.x, 3.6, localF.z);
        }
      }
    }
  }

  private collectLocalInput(dt: number): FighterInput {
    let moveX = this.touchMove.x;
    let moveZ = this.touchMove.z;

    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveZ -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveZ += 1;

    let aimAngle: number | undefined;
    const me = this.currentSnapshot?.fighters.find((f) => f.id === this.localPlayerId);

    // Right Attack Joystick takes top priority for manual directional aiming & rhythmic attacks
    const aimLen = Math.hypot(this.aimStick.x, this.aimStick.z);
    const manualAiming = this.aimStick.active && aimLen > 0.16;
    if (manualAiming) {
      aimAngle = Math.atan2(this.aimStick.x, this.aimStick.z);
      this.aimStick.autoSwingAccum += dt;
      if (aimLen > 0.45 && this.aimStick.autoSwingAccum >= 0.34) {
        this.aimStick.autoSwingAccum = 0;
        this.edgeSwing = true;
      }
    } else {
      this.aimStick.autoSwingAccum = 0.28;
      if (me && this.pointerNdc.active && Math.hypot(this.touchMove.x, this.touchMove.z) < 0.05) {
        _ndc.set(this.pointerNdc.x, this.pointerNdc.y);
        _raycaster.setFromCamera(_ndc, this.camera);
        if (_raycaster.ray.intersectPlane(_groundPlane, _aimHit)) {
          aimAngle = Math.atan2(_aimHit.x - me.x, _aimHit.z - me.z);
        }
      }

      // Fair Auto-Attack: Automatically attacks when a valid target enters TRUE effective weapon range
      // (strictly honors real melee/ranged reach, cooldowns, invisibility, flight, and symmetric bot rules!)
      if (
        me &&
        me.alive &&
        me.stunTimer <= 0 &&
        this.currentSnapshot &&
        !this.edgeSwing
      ) {
        this.autoAttackAccum += dt;
        const heroPreset = getHeroPreset(me.style, me.customHero);
        const sw = getSpecialWeaponPreset(me.specialWeaponId);
        const isRanged =
          Boolean(me.mountedTurretId) ||
          heroPreset.weapon === 'pistol' ||
          heroPreset.weapon === 'rifle' ||
          heroPreset.weapon === 'staff' ||
          sw?.id === 'dragon_flamethrower' ||
          sw?.id === 'frost_minigun' ||
          sw?.id === 'hell_shotgun' ||
          sw?.id === 'laser_sniper' ||
          sw?.id === 'plasma_rpg' ||
          sw?.id === 'railgun_x' ||
          sw?.id === 'tesla_cannon';
        const effectiveRange = me.mountedTurretId
          ? 98
          : sw?.id === 'laser_sniper' || sw?.id === 'railgun_x' || heroPreset.weapon === 'rifle'
            ? 15.8
            : sw?.id === 'hell_shotgun'
              ? 8.8
              : isRanged
                ? 11.6
                : 3.15 + (sw?.rangeBonus ?? 0);

        let bestX = 0;
        let bestZ = 0;
        let bestPriority = -1e9;
        let found = false;

        // 1. Enemy Fighters in true effective range (skipping invisible or flying enemies)
        for (const f of this.currentSnapshot.fighters) {
          if (
            !f.alive ||
            f.team === me.team ||
            f.invulnTimer > 0 ||
            f.invisTimer > 0 ||
            f.flyTimer > 0
          ) {
            continue;
          }
          const d = Math.hypot(f.x - me.x, f.z - me.z);
          if (d <= effectiveRange + 0.55) {
            const p = 200 - d * 5;
            if (p > bestPriority) {
              bestPriority = p;
              bestX = f.x;
              bestZ = f.z;
              found = true;
            }
          }
        }

        // 2. Hostile NPCs in true effective range
        if (!found) {
          for (const npc of this.currentSnapshot.npcs) {
            if (!npc.alive) continue;
            const d = Math.hypot(npc.x - me.x, npc.z - me.z);
            if (d <= effectiveRange + npc.radius * 0.75) {
              const p = 120 - d * 4;
              if (p > bestPriority) {
                bestPriority = p;
                bestX = npc.x;
                bestZ = npc.z;
                found = true;
              }
            }
          }
        }

        // 3. Resources right next to player (within close harvest reach)
        if (!found && !me.mountedTurretId) {
          const harvestRange = isRanged ? 6.5 : effectiveRange;
          for (const res of this.currentSnapshot.resources) {
            if (!res.alive) continue;
            const d = Math.hypot(res.x - me.x, res.z - me.z);
            if (d <= harvestRange + res.radius * 0.65) {
              const p = 60 - d * 4;
              if (p > bestPriority) {
                bestPriority = p;
                bestX = res.x;
                bestZ = res.z;
                found = true;
              }
            }
          }
        }

        if (found) {
          aimAngle = Math.atan2(bestX - me.x, bestZ - me.z);
          const minInterval = me.mountedTurretId ? 0.12 : 0.16;
          if (me.swingCooldown <= 0 && this.autoAttackAccum >= minInterval) {
            this.autoAttackAccum = 0;
            this.edgeSwing = true;
          }
        }
      }
    }

    const input: FighterInput = {
      moveX,
      moveZ,
      aimAngle,
      swing: this.edgeSwing,
      smash: this.edgeSmash,
      dash: this.edgeDash,
      hook: this.edgeHook,
      mystic: this.edgeMystic,
      rally: this.edgeRally,
      emote: this.edgeEmote,
    };

    if (this.edgeSwing && me?.alive) {
      const weapon = getHeroPreset(me.style, me.customHero).weapon;
      if (weapon !== 'pistol' && !me.mountedTurretId) {
        soundEngine.playSwing(me.swingCombo, weapon);
      }
    }

    this.edgeSwing = false;
    this.edgeSmash = false;
    this.edgeDash = false;
    this.edgeHook = false;
    this.edgeMystic = false;
    this.edgeRally = false;
    this.edgeEmote = undefined;
    return input;
  }

  private syncVisualEntities(snap: MatchSnapshot, dt: number): void {
    if (snap.centerControlTeam === 'blue') {
      this.centerRingMat.color.setHex(0x38bdf8);
      this.centerRingMat.opacity = 0.8;
      this.centerLight.color.setHex(0x38bdf8);
    } else if (snap.centerControlTeam === 'red') {
      this.centerRingMat.color.setHex(0xf43f5e);
      this.centerRingMat.opacity = 0.8;
      this.centerLight.color.setHex(0xf43f5e);
    } else {
      this.centerRingMat.color.setHex(0xfbbf24);
      this.centerRingMat.opacity = 0.48 + Math.sin(this.elapsed * 3) * 0.12;
      this.centerLight.color.setHex(0xfbbf24);
    }

    const dampSpeed = this.mode === 'online' ? 16 : 28;
    for (const f of snap.fighters) {
      let rig = this.heroRigs.get(f.id);
      const desiredVisualKey = getHeroVisualKey(
        f.team,
        f.style,
        f.skinId,
        f.specialWeaponId,
        f.customHero,
        f.armorId
      );
      if (rig && rig.visualKey !== desiredVisualKey) {
        this.scene.remove(rig.root);
        this.heroRigs.delete(f.id);
        rig = undefined;
      }
      if (!rig) {
        rig = createHeroVoxelModel(
          f.team,
          f.style,
          this.textures,
          f.skinId,
          f.specialWeaponId,
          f.customHero,
          f.armorId
        );
        this.scene.add(rig.root);
        this.heroRigs.set(f.id, rig);
        this.heroVisualPos.set(f.id, {
          x: f.x,
          z: f.z,
          facing: f.facing,
          lastComboSeen: -1,
          slamBurstDone: false,
        });
      }

      rig.root.visible = f.alive;
      if (!f.alive) continue;

      const vp = this.heroVisualPos.get(f.id)!;
      vp.x = THREE.MathUtils.damp(vp.x, f.x, dampSpeed, dt);
      vp.z = THREE.MathUtils.damp(vp.z, f.z, dampSpeed, dt);
      let df = f.facing - vp.facing;
      while (df > Math.PI) df -= Math.PI * 2;
      while (df < -Math.PI) df += Math.PI * 2;
      vp.facing += df * Math.min(1, dt * 18);

      rig.root.position.set(vp.x, 0, vp.z);

      const speed = Math.hypot(f.vx, f.vz);
      const stridePhase = this.elapsed * 13 + vp.x * 0.5;
      const strideNorm = Math.min(1, speed / 9);
      const stride = Math.sin(stridePhase) * strideNorm;
      // IK-style grounded foot cycle: lift forward-swinging foot cleanly off ground, plant rear foot
      rig.leftFoot.position.z = stride * 0.28;
      rig.leftFoot.position.y = 0.1 + Math.max(0, Math.cos(stridePhase)) * 0.12 * strideNorm;
      rig.rightFoot.position.z = -stride * 0.28;
      rig.rightFoot.position.y = 0.1 + Math.max(0, -Math.cos(stridePhase)) * 0.12 * strideNorm;

      // Carve crisp pixelated skate-scratch marks onto the dark ice while moving!
      if (
        speed > 2.4 &&
        this.skateTrailAccum >= 0.055 &&
        (this.currentRealm === 'glacier' || this.currentRealm === 'citadel')
      ) {
        const moveAng = Math.atan2(f.vx, f.vz);
        const perpX = Math.cos(moveAng) * 0.22;
        const perpZ = -Math.sin(moveAng) * 0.22;
        this.spawnSkateScratch(vp.x + perpX, vp.z + perpZ, moveAng);
        this.spawnSkateScratch(vp.x - perpX, vp.z - perpZ, moveAng);
      }

      // Leave pixelated crimson BLOOD TRAIL drops behind wounded or knocked-back fighters!
      if ((f.hp < f.maxHp * 0.55 || f.hitFlashTimer > 0) && speed > 1.8 && this.bloodTrailAccum >= 0.14) {
        this.spawnBloodStain(vp.x, vp.z, f.hp < f.maxHp * 0.3 ? 0.95 : 0.65, 11);
      }

      // Multi-Segment Dynamic Cloth & Fabric Physics (upper cape + trailing lower hem reacting to velocity & weather wind!)
      const wState = snap.weather;
      const windPush =
        wState && wState.kind !== 'clear'
          ? (wState.kind === 'wind' || wState.kind === 'sandstorm' ? 0.42 : 0.2) * wState.intensity
          : 0.05;
      const targetClothLift = 0.18 + Math.min(0.65, speed * 0.052) + windPush + Math.sin(this.elapsed * 13 + vp.x) * (0.1 + speed * 0.01);
      const targetClothSway = Math.cos(this.elapsed * 9.5 + vp.z) * (0.18 + windPush * 0.7) - df * 0.45;
      rig.scarfTail.rotation.x = THREE.MathUtils.damp(rig.scarfTail.rotation.x, targetClothLift, 11, dt);
      rig.scarfTail.rotation.y = THREE.MathUtils.damp(rig.scarfTail.rotation.y, targetClothSway, 10, dt);
      if (rig.capeHem) {
        const hemWaveX = Math.sin(this.elapsed * 15 - 1.1 + vp.x) * (0.16 + speed * 0.014) + windPush * 0.55;
        const hemWaveY = Math.cos(this.elapsed * 11 - 0.9 + vp.z) * (0.22 + windPush * 0.8);
        rig.capeHem.rotation.x = THREE.MathUtils.damp(rig.capeHem.rotation.x, hemWaveX, 9, dt);
        rig.capeHem.rotation.y = THREE.MathUtils.damp(rig.capeHem.rotation.y, hemWaveY, 9, dt);
      }

      const swooshMat = rig.swooshArc.material as THREE.MeshBasicMaterial;
      const slamMat = rig.slamArc.material as THREE.MeshBasicMaterial;
      const scaleLevel = 1 + Math.min(0.28, (f.level - 1) * 0.045);

      let extraHopY = Math.abs(stride) * 0.11;
      let leanX = Math.min(0.2, speed * 0.015);
      let lungeZ = 0;

      // --- UPGRADED HERO-SPECIFIC WEAPON & MAGIC SPECIAL ANIMATIONS ---
      const heroWeapon = getHeroPreset(f.style, f.customHero).weapon;
      const isRangedWeapon =
        heroWeapon === 'pistol' ||
        heroWeapon === 'rifle' ||
        heroWeapon === 'staff' ||
        f.specialWeaponId === 'dragon_flamethrower' ||
        f.specialWeaponId === 'frost_minigun' ||
        f.specialWeaponId === 'hell_shotgun' ||
        f.specialWeaponId === 'laser_sniper' ||
        f.specialWeaponId === 'plasma_rpg' ||
        f.specialWeaponId === 'railgun_x' ||
        f.specialWeaponId === 'tesla_cannon' ||
        Boolean(f.mountedTurretId);

      // Peter's Swirling Whirlwind Gale Vortex visibility & spin!
      if (f.smashTimer > 0 && f.style === 'beanie') {
        const pWind = 1 - f.smashTimer / 0.55;
        rig.windVortex.visible = true;
        rig.windVortex.rotation.y = this.elapsed * 22;
        const wScale = 0.85 + Math.sin(pWind * Math.PI) * 0.65;
        rig.windVortex.scale.set(wScale, 0.9 + Math.sin(pWind * Math.PI) * 0.45, wScale);
      } else {
        rig.windVortex.visible = false;
      }

      if ((f.dashStrikeTimer ?? 0) > 0) {
        // DASH-STRIKE SUPER ATTACK! Airborne 360° corkscrew leap + glowing golden-cyan power slam!
        const p = Math.max(0, Math.min(1, 1 - (f.dashStrikeTimer ?? 0) / 0.58));
        const arcSine = Math.sin(p * Math.PI);
        extraHopY = arcSine * 2.15;
        const corkscrew = p * Math.PI * 2;
        rig.bodyGroup.rotation.y = vp.facing + corkscrew;
        leanX = 0.48 * arcSine;
        rig.upperBody.rotation.set(-0.35 + arcSine * 0.95, 0, 0);
        rig.rightArm.rotation.set(-2.5 + p * 3.7, 0.35, -0.95);
        rig.leftArm.rotation.set(-1.1 + p * 1.8, -0.35, 0.95);
        rig.malletPivot.rotation.set(0.35, 0.85, 0);
        rig.malletGlowMat.emissiveIntensity = 2.4;

        rig.swooshArc.rotation.y = vp.facing + corkscrew + this.elapsed * 24;
        rig.swooshArc.scale.set(1.65, 1.1, 1.65);
        swooshMat.opacity = arcSine * 0.95;

        rig.slamArc.rotation.y = vp.facing;
        rig.slamArc.scale.set(1.55, 1.55, 1.55);
        slamMat.opacity = p > 0.32 ? Math.sin(((p - 0.32) / 0.68) * Math.PI) * 0.9 : 0;

        // Blazing golden & electric cyan lightning sparks orbiting the airborne spin
        if (Math.random() < 0.8) {
          const trailAngle = vp.facing + corkscrew;
          this.spawnBurst(
            vp.x + Math.sin(trailAngle) * 2.2,
            1.2 + extraHopY * 0.8,
            vp.z + Math.cos(trailAngle) * 2.2,
            2,
            Math.random() < 0.55 ? 0xfde047 : 0x38bdf8,
            6.5,
            0.9,
            4.0
          );
        }
      } else if (f.smashTimer > 0) {
        const p = Math.max(0, Math.min(1, 1 - f.smashTimer / 0.55));
        if (f.style === 'beanie' || f.style === 'crown') {
          // Peter's Tornado Chogan Gale / Oghab-Ali's 360° Spinning Pistol Barrage!
          const spinEase = p < 0.12 ? -0.35 * (p / 0.12) : ((p - 0.12) / 0.88) * Math.PI * 4;
          rig.bodyGroup.rotation.y = vp.facing + spinEase;
          rig.upperBody.rotation.set(0.15, 0, 0);
          if (f.style === 'crown') {
            rig.rightArm.rotation.set(-1.45, 0, -0.15);
            rig.leftArm.rotation.set(-0.6, 0, 0.55);
            rig.malletPivot.rotation.set(0, 0, 0);
          } else {
            rig.rightArm.rotation.set(-0.25, 0.35, -1.45);
            rig.leftArm.rotation.set(-0.25, -0.35, 1.35);
            rig.malletPivot.rotation.set(0.15, 0.95, 0);
          }
          rig.malletGlowMat.emissiveIntensity = 1.6;
          extraHopY = Math.sin(p * Math.PI) * 0.45;
          rig.swooshArc.rotation.y = vp.facing + this.elapsed * 26;
          rig.swooshArc.scale.set(1.38, 1, 1.38);
          swooshMat.opacity = Math.sin(p * Math.PI) * (f.style === 'crown' ? 0.55 : 0.88);
          slamMat.opacity = 0;

          if (Math.random() < 0.6) {
            const tipAngle = vp.facing + spinEase;
            this.spawnBurst(
              vp.x + Math.sin(tipAngle) * 2.4,
              1.05,
              vp.z + Math.cos(tipAngle) * 2.4,
              1,
              f.style === 'crown' ? 0xfde047 : 0xbae6fd,
              4.2,
              0.78,
              3.2
            );
          }
        } else {
          // Mir-Gholi / Vosough-Ali / Commander / Butcher / Zoleikha / Custom special cast!
          rig.bodyGroup.rotation.y = vp.facing;
          const heave = Math.sin(p * Math.PI);
          rig.upperBody.rotation.set(-0.25 + heave * 0.65, 0, 0);
          rig.rightArm.rotation.set(-2.3 + heave * 2.8, 0.2, -0.35);
          rig.leftArm.rotation.set(-1.6 + heave * 2.0, -0.2, 0.45);
          rig.malletPivot.rotation.set(0.2, 0, 0);
          rig.malletGlowMat.emissiveIntensity = 1.5;
          extraHopY = heave * 0.38;
          swooshMat.opacity = 0;
          slamMat.opacity = 0;
        }
      } else if (f.swingTimer > 0) {
        const p = Math.max(0, Math.min(1, 1 - f.swingTimer / 0.32));
        rig.bodyGroup.rotation.y = vp.facing;
        rig.malletGlowMat.emissiveIntensity = 1.15;

        if (isRangedWeapon) {
          // Ranged weapon aim & recoil (Pistol, Flamethrower, Frost Minigun, or Mounted Turret!)
          const kick = Math.sin(p * Math.PI);
          rig.upperBody.rotation.set(-0.12 * kick, -0.18, 0);
          rig.rightArm.rotation.set(-1.45 - kick * 0.48, 0.05, -0.05);
          rig.leftArm.rotation.set(-0.65, 0.25, 0.35);
          rig.malletPivot.rotation.set(-kick * 0.35, 0, 0);
          lungeZ = -kick * 0.14;
          leanX = -0.1 * kick;
          swooshMat.opacity = 0;
          slamMat.opacity = 0;
        } else if (f.swingCombo === 2) {
          // STAGE 2: OVERHEAD SLAM! (Hop up, raise high, smash straight down!)
          if (p < 0.42) {
            const up = p / 0.42;
            extraHopY = Math.sin(up * Math.PI * 0.5) * 0.82;
            leanX = -0.34 * up;
            rig.upperBody.rotation.set(-0.28 * up, 0, 0);
            rig.rightArm.rotation.set(-2.65 * up, 0, -0.25);
            rig.leftArm.rotation.set(-2.1 * up, 0, 0.35);
            rig.malletPivot.rotation.set(-0.55 * up, 0, 0);
            swooshMat.opacity = 0;
            slamMat.opacity = 0;
            vp.slamBurstDone = false;
          } else {
            const down = (p - 0.42) / 0.58;
            const snap = Math.min(1, down * 2.4);
            extraHopY = Math.max(0, (1 - snap) * 0.82);
            leanX = -0.34 + snap * 0.72;
            lungeZ = snap * 0.42;
            rig.upperBody.rotation.set(-0.28 + snap * 0.65, 0, 0);
            rig.rightArm.rotation.set(-2.65 + snap * 3.15, 0, -0.15);
            rig.leftArm.rotation.set(-2.1 + snap * 2.6, 0, 0.2);
            rig.malletPivot.rotation.set(-0.55 + snap * 0.85, 0, 0);

            rig.slamArc.rotation.y = vp.facing;
            rig.slamArc.scale.set(1, 1, 1);
            slamMat.opacity = Math.sin(Math.min(1, down * 1.4) * Math.PI) * 0.9;
            swooshMat.opacity = 0;

            if (!vp.slamBurstDone && down > 0.25) {
              vp.slamBurstDone = true;
              const hitX = vp.x + Math.sin(vp.facing) * 2.15;
              const hitZ = vp.z + Math.cos(vp.facing) * 2.15;
              this.spawnShockwave(hitX, hitZ, 0xfde047, 3.2, 0.3);
              this.spawnBurst(hitX, 0.3, hitZ, 8, 0xe0f2fe, 7, 0.85, 5);
            }
          }
        } else {
          // STAGE 0 (Forehand Sweep) & STAGE 1 (Backhand Whack)
          const dir = f.swingCombo === 1 ? -1 : 1;
          const whip = p < 0.2 ? -0.35 * (p / 0.2) : -0.35 + Math.pow((p - 0.2) / 0.8, 0.6) * 1.35;
          const torsoTwist = dir * (whip * 1.15 - 0.45);
          rig.upperBody.rotation.set(0.24 * Math.sin(p * Math.PI), torsoTwist, dir * -0.14 * Math.sin(p * Math.PI));
          rig.rightArm.rotation.set(-0.45 - Math.sin(p * Math.PI) * 0.65, dir * (whip * 2.65 - 1.15), -0.65);
          rig.leftArm.rotation.set(0.4 * Math.sin(p * Math.PI), -torsoTwist * 0.6, 0.45);
          rig.malletPivot.rotation.set(0.08, dir * (whip * 1.3 - 0.5), 0);
          lungeZ = Math.sin(p * Math.PI) * 0.36;
          leanX = 0.22 * Math.sin(p * Math.PI);

          rig.swooshArc.rotation.y = vp.facing + dir * (whip * 1.35 - 0.65);
          rig.swooshArc.scale.set(1.16, 1, 1.16);
          swooshMat.opacity = Math.sin(p * Math.PI) * 0.78;
          slamMat.opacity = 0;
        }
      } else {
        // Energetic ice-skating idle / movement stance
        rig.bodyGroup.rotation.y = vp.facing;
        rig.upperBody.rotation.set(0, Math.sin(this.elapsed * 6 + vp.x) * 0.06, 0);
        rig.leftArm.rotation.set(-stride * 0.55, 0, 0.14);
        if (isRangedWeapon) {
          rig.rightArm.rotation.set(-1.2 + stride * 0.12, 0, -0.08);
          rig.leftArm.rotation.set(-1.05, 0.25, 0.22);
          rig.malletPivot.rotation.set(0, 0, 0);
        } else {
          rig.rightArm.rotation.set(-0.28 + stride * 0.28, -0.15, -0.16);
          rig.malletPivot.rotation.set(0.18, -0.32, 0);
        }
        rig.malletGlowMat.emissiveIntensity = 0.28;
        swooshMat.opacity = 0;
        slamMat.opacity = 0;
        vp.slamBurstDone = false;
      }

      // Dramatic hit recoil tilt + squash-and-stretch!
      if (f.hitFlashTimer > 0) {
        leanX = -0.32;
        rig.bodyGroup.scale.set(scaleLevel * 1.2, scaleLevel * 0.8, scaleLevel * 1.2);
      } else if (f.dashTimer > 0) {
        leanX = 0.32;
        rig.bodyGroup.scale.set(scaleLevel * 0.86, scaleLevel * 0.9, scaleLevel * 1.28);
      } else {
        rig.bodyGroup.scale.set(scaleLevel, scaleLevel, scaleLevel);
      }

      // Angel Wings Flight Lift + Wing Flap + Mystic Aura & Ghost Invisibility!
      const isFlying = (f.flyTimer ?? 0) > 0;
      const flyLift = isFlying ? 2.45 + Math.sin(this.elapsed * 9) * 0.28 : 0;
      rig.wingsGroup.visible = isFlying;
      if (isFlying) {
        const flap = Math.sin(this.elapsed * 18) * 0.58;
        rig.leftWing.rotation.y = 0.35 + flap;
        rig.rightWing.rotation.y = -0.35 - flap;
        if (Math.random() < 0.35) {
          this.spawnBurst(vp.x, flyLift + 0.6, vp.z, 1, 0xfde047, 3.2, 0.55, 2.5);
        }
      }

      const auraMat = rig.mysticAuraRing.material as THREE.MeshBasicMaterial;
      if ((f.berserkTimer ?? 0) > 0) {
        auraMat.color.setHex(0xf43f5e);
        auraMat.opacity = 0.58 + Math.sin(this.elapsed * 14) * 0.16;
      } else if ((f.hasteTimer ?? 0) > 0) {
        auraMat.color.setHex(0x38bdf8);
        auraMat.opacity = 0.55 + Math.sin(this.elapsed * 16) * 0.16;
        if (Math.random() < 0.3) {
          this.spawnBurst(vp.x, 0.9, vp.z, 1, 0x38bdf8, 4.2, 0.55, 2.5);
        }
      } else if ((f.crippledTimer ?? 0) > 0) {
        auraMat.color.setHex(0xc084fc);
        auraMat.opacity = 0.52 + Math.sin(this.elapsed * 10) * 0.14;
      } else if (isFlying) {
        auraMat.color.setHex(0xfbbf24);
        auraMat.opacity = 0.45;
      } else if ((f.burnTimer ?? 0) > 0) {
        auraMat.color.setHex(0xf97316);
        auraMat.opacity = 0.5;
        if (Math.random() < 0.25) {
          this.spawnBurst(vp.x, 1.1, vp.z, 1, 0xf97316, 4.0, 0.6, 3.0);
        }
      } else if ((f.bleedTimer ?? 0) > 0) {
        auraMat.color.setHex(0xe11d48);
        auraMat.opacity = 0.45;
      } else {
        auraMat.opacity = 0;
      }

      rig.bodyGroup.position.set(
        Math.sin(vp.facing) * lungeZ,
        extraHopY + flyLift,
        Math.cos(vp.facing) * lungeZ
      );
      rig.bodyGroup.rotation.x = isFlying ? 0.24 : leanX;

      rig.dizzyStars.visible = f.stunTimer > 0;
      if (f.stunTimer > 0) rig.dizzyStars.rotation.y = this.elapsed * 8;

      const isLocal = f.id === this.localPlayerId;
      const localFighter = snap.fighters.find((item) => item.id === this.localPlayerId);
      const isInvis = (f.invisTimer ?? 0) > 0;
      if (isInvis) {
        const sameTeam = localFighter ? localFighter.team === f.team : isLocal;
        rig.setGhostOpacity(sameTeam ? 0.28 : 0.05);
        rig.labelSprite.visible = sameTeam;
        rig.teamRing.visible = sameTeam;
      } else {
        rig.setGhostOpacity(1.0);
        rig.labelSprite.visible = true;
        rig.teamRing.visible = true;
      }

      rig.teamRing.scale.setScalar(isLocal ? 1.16 : 0.96);
      rig.setHitFlash(f.hitFlashTimer > 0);
      rig.updateLabel(f.name, f.level, f.hp, f.maxHp, f.team, isLocal);
    }

    // Sync NPCs
    for (const npc of snap.npcs) {
      let rig = this.npcRigs.get(npc.id);
      if (!rig) {
        rig = createNpcVoxelModel(npc.kind, this.textures);
        this.scene.add(rig.root);
        this.npcRigs.set(npc.id, rig);
        this.npcVisualPos.set(npc.id, { x: npc.x, z: npc.z, facing: npc.facing });
      }
      rig.root.visible = npc.alive;
      if (!npc.alive) continue;

      const vp = this.npcVisualPos.get(npc.id)!;
      vp.x = THREE.MathUtils.damp(vp.x, npc.x, 16, dt);
      vp.z = THREE.MathUtils.damp(vp.z, npc.z, 16, dt);
      let df = npc.facing - vp.facing;
      while (df > Math.PI) df -= Math.PI * 2;
      while (df < -Math.PI) df += Math.PI * 2;
      vp.facing += df * Math.min(1, dt * 12);

      rig.root.position.set(vp.x, 0, vp.z);
      rig.bodyGroup.rotation.y = vp.facing;
      rig.bodyGroup.rotation.x = npc.hitFlashTimer > 0 ? -0.28 : 0;

      const speed = Math.hypot(npc.vx, npc.vz);
      const waddle = Math.sin(this.elapsed * 10 + vp.x) * Math.min(1, speed / 4);
      rig.bodyGroup.rotation.z = waddle * 0.14;

      const teleMat = rig.telegraphRing.material as THREE.MeshBasicMaterial;
      if (npc.windupTimer > 0) {
        rig.leftArm.rotation.x = -2.2;
        rig.rightArm.rotation.x = -2.2;
        teleMat.opacity = 0.55 + Math.sin(this.elapsed * 24) * 0.2;
        rig.telegraphRing.scale.setScalar(0.85 + Math.sin(this.elapsed * 18) * 0.12);
      } else {
        rig.leftArm.rotation.x = waddle * 0.4;
        rig.rightArm.rotation.x = -waddle * 0.4;
        teleMat.opacity = 0;
      }

      rig.setHitFlash(npc.hitFlashTimer > 0);
      rig.updateLabel(npc.nameFa, npc.hp, npc.maxHp);
    }

    // Sync Trees, Iron Ore Rocks, Sudo Crystals
    for (const res of snap.resources) {
      let mesh = this.resourceMeshes.get(res.id);
      if (!mesh) {
        mesh = createResourceVoxelModel(res.kind, this.textures, this.currentRealm);
        mesh.position.set(res.x, 0, res.z);
        mesh.rotation.y = res.rotation;
        this.scene.add(mesh);
        this.resourceMeshes.set(res.id, mesh);
      }
      mesh.visible = res.alive;
      if (!res.alive) continue;

      const wob = res.hitWobble > 0 ? Math.sin(this.elapsed * 42) * res.hitWobble * 0.18 : 0;
      mesh.rotation.z = wob;
      const crystalPulse =
        res.kind === 'crystal' ? 1 + Math.sin(this.elapsed * 3.2 + res.x) * 0.045 : 1;
      mesh.scale.setScalar(res.scale * crystalPulse);
    }

    // Sync Sudo Coin Drops (reuses shared geometry & material for zero mobile GC!)
    const aliveDropIds = new Set<string>();
    for (const drop of snap.drops) {
      aliveDropIds.add(drop.id);
      let mesh = this.dropMeshes.get(drop.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.sharedCoinGeo, this.sharedCoinMat);
        mesh.castShadow = false;
        this.scene.add(mesh);
        this.dropMeshes.set(drop.id, mesh);
      }
      mesh.position.set(
        drop.x,
        0.65 + Math.abs(Math.sin(this.elapsed * 5 + drop.x)) * 0.35,
        drop.z
      );
      mesh.rotation.y = this.elapsed * 4.5;
    }
    for (const [id, mesh] of this.dropMeshes.entries()) {
      if (!aliveDropIds.has(id)) {
        this.scene.remove(mesh);
        this.dropMeshes.delete(id);
      }
    }

    // Sync Ambient Biome Wildlife Animals
    for (const a of snap.animals ?? []) {
      let mesh = this.animalMeshes.get(a.id);
      if (!mesh) {
        mesh = createAnimalVoxelModel(a.kind, this.textures);
        this.scene.add(mesh);
        this.animalMeshes.set(a.id, mesh);
      }
      const spd = Math.hypot(a.vx, a.vz);
      const hopFreq = a.kind === 'rabbit' || a.kind === 'lava_imp' ? 14 : 9;
      const hopHeight =
        a.kind === 'rabbit' ? 0.45 : a.kind === 'lava_imp' ? 0.32 : 0.16;
      const hop = spd > 0.4 ? Math.abs(Math.sin(this.elapsed * hopFreq + a.x)) * hopHeight : 0;
      mesh.position.set(a.x, hop, a.z);
      mesh.rotation.y = a.facing;
    }

    // Sync All Realm Environmental Hazards & Traps (Volcano Mines, Lava River, Swamp, Grave Traps, Caramel, Quicksand)
    const aliveTrapKeys = new Set<string>();
    for (const trap of snap.traps ?? []) {
      const trapKey = `${trap.id}:${trap.kind}`;
      aliveTrapKeys.add(trapKey);
      let mesh = this.trapMeshes.get(trapKey);
      if (!mesh) {
        mesh = createTrapVoxelModel(trap.kind, trap.radius);
        mesh.position.set(trap.x, 0, trap.z);
        this.scene.add(mesh);
        this.trapMeshes.set(trapKey, mesh);
      }
      const core = mesh.getObjectByName('trapCore');
      const ring = mesh.getObjectByName('trapRing') as THREE.Mesh | undefined;
      if (core) {
        core.visible = trap.armed;
        if (trap.kind === 'grave') {
          core.position.y = 0.28 + Math.sin(this.elapsed * 5.2 + trap.x) * 0.14;
          core.rotation.y = Math.sin(this.elapsed * 2.4 + trap.z) * 0.16;
        } else if (trap.kind === 'swamp') {
          const b = 0.85 + Math.sin(this.elapsed * 4.5 + trap.x * 0.7) * 0.24;
          core.scale.set(b, 0.85 + Math.cos(this.elapsed * 6 + trap.z) * 0.35, b);
          core.position.y = Math.abs(Math.sin(this.elapsed * 3.8 + trap.x)) * 0.18;
        } else if (trap.kind === 'lava_river') {
          const p = 0.94 + Math.sin(this.elapsed * 7.5 + trap.z * 0.4) * 0.09;
          core.scale.set(p, 1, p);
          core.rotation.y = this.elapsed * 0.35;
        } else if (trap.kind === 'quicksand') {
          core.rotation.y = this.elapsed * 2.4;
          const p = 0.92 + Math.sin(this.elapsed * 4.5 + trap.x) * 0.08;
          core.scale.set(p, 1, p);
        } else if (trap.kind === 'caramel') {
          core.rotation.y = Math.sin(this.elapsed * 1.6 + trap.x) * 0.3;
          const p = 0.96 + Math.sin(this.elapsed * 3.6 + trap.z) * 0.07;
          core.scale.set(p, 1, p);
        } else {
          const p = 0.9 + Math.sin(this.elapsed * 9 + trap.x) * 0.15;
          core.scale.set(p, p, p);
        }
      }
      if (ring) {
        ring.visible = trap.armed;
        (ring.material as THREE.MeshBasicMaterial).opacity =
          trap.kind === 'grave'
            ? 0.36 + Math.sin(this.elapsed * 6 + trap.z) * 0.22
            : trap.kind === 'lava_river'
              ? 0.42 + Math.sin(this.elapsed * 8 + trap.z) * 0.2
              : 0.3 + Math.sin(this.elapsed * 5 + trap.z) * 0.16;
      }
    }
    for (const [key, mesh] of this.trapMeshes.entries()) {
      if (!aliveTrapKeys.has(key)) {
        this.scene.remove(mesh);
        this.trapMeshes.delete(key);
      }
    }

    // Sync Neutral Safe Grounds (Sanctuaries that neutralize damaging acid & ash rains!)
    const isDangerRain =
      snap.weather?.kind === 'acid_rain' || snap.weather?.kind === 'ash_rain';
    const aliveSafeIds = new Set<string>();
    for (const sz of snap.safeZones ?? []) {
      aliveSafeIds.add(sz.id);
      let mesh = this.safeZoneMeshes.get(sz.id);
      if (!mesh) {
        mesh = new THREE.Group();
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(sz.radius, sz.radius + 0.35, 0.14, 24),
          new THREE.MeshStandardMaterial({
            color: 0xdbeafe,
            roughness: 0.72,
            metalness: 0.08,
            transparent: true,
            opacity: 0.42,
          })
        );
        pad.position.y = 0.07;
        pad.receiveShadow = true;
        mesh.add(pad);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(sz.radius - 0.55, sz.radius + 0.12, 32),
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
          })
        );
        ring.name = 'safeRing';
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.16;
        mesh.add(ring);

        // 4 neutral stone boundary lantern pillars around the sanctuary rim
        const pillarMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.6,
          metalness: 0.15,
        });
        const orbMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const px = Math.cos(ang) * (sz.radius - 0.35);
          const pz = Math.sin(ang) * (sz.radius - 0.35);
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 0.65), pillarMat);
          pillar.position.set(px, 0.9, pz);
          mesh.add(pillar);
          const orb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), orbMat);
          orb.position.set(px, 2.02, pz);
          mesh.add(orb);
        }

        // Translucent protective energy dome that activates visibly during acid/ash rain!
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(sz.radius, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        dome.name = 'safeDome';
        dome.position.y = 0.1;
        dome.visible = false;
        mesh.add(dome);

        mesh.position.set(sz.x, 0, sz.z);
        this.scene.add(mesh);
        this.safeZoneMeshes.set(sz.id, mesh);
      }

      const ringObj = mesh.getObjectByName('safeRing') as THREE.Mesh | undefined;
      const domeObj = mesh.getObjectByName('safeDome') as THREE.Mesh | undefined;
      if (ringObj) {
        const rm = ringObj.material as THREE.MeshBasicMaterial;
        rm.opacity = isDangerRain
          ? 0.72 + Math.sin(this.elapsed * 5 + sz.x) * 0.2
          : 0.32 + Math.sin(this.elapsed * 2 + sz.z) * 0.08;
      }
      if (domeObj) {
        domeObj.visible = isDangerRain;
        if (isDangerRain) {
          const dm = domeObj.material as THREE.MeshBasicMaterial;
          dm.opacity = 0.14 + Math.sin(this.elapsed * 4 + sz.z) * 0.05;
        }
      }
    }
    for (const [id, mesh] of this.safeZoneMeshes.entries()) {
      if (!aliveSafeIds.has(id)) {
        this.scene.remove(mesh);
        this.safeZoneMeshes.delete(id);
      }
    }

    // Sync Miniature Companion Pets floating/trotting right beside their owners!
    const alivePetIds = new Set<string>();
    for (const pet of snap.pets ?? []) {
      const owner = snap.fighters.find((f) => f.id === pet.ownerId);
      if (!owner || !owner.alive) continue;
      alivePetIds.add(pet.id);
      let rig = this.petRigs.get(pet.id);
      if (rig && rig.petId !== pet.petId) {
        this.scene.remove(rig.root);
        this.petRigs.delete(pet.id);
        rig = undefined;
      }
      if (!rig) {
        rig = createCompanionPetModel(pet.petId);
        this.scene.add(rig.root);
        this.petRigs.set(pet.id, rig);
      }

      const hoverY = rig.flying
        ? 1.65 + Math.sin(this.elapsed * 5.2 + pet.x) * 0.22
        : Math.abs(Math.sin(this.elapsed * 11 + pet.x)) * 0.14;
      const lunge = pet.attackTimer > 0 ? Math.sin((pet.attackTimer / 0.42) * Math.PI) * 0.45 : 0;
      rig.root.position.set(
        pet.x + Math.sin(pet.facing) * lunge,
        hoverY,
        pet.z + Math.cos(pet.facing) * lunge
      );
      rig.root.rotation.y = pet.facing;

      if (rig.wingL && rig.wingR) {
        const flap = Math.sin(this.elapsed * (pet.attackTimer > 0 ? 32 : 18)) * 0.65;
        rig.wingL.rotation.z = flap;
        rig.wingR.rotation.z = -flap;
      }
      if (rig.tail) {
        rig.tail.rotation.y = Math.sin(this.elapsed * 14) * 0.45;
      }
      rig.glowMat.emissiveIntensity = pet.attackTimer > 0 ? 2.1 : 0.85;
    }
    for (const [id, rig] of this.petRigs.entries()) {
      if (!alivePetIds.has(id)) {
        this.scene.remove(rig.root);
        this.petRigs.delete(id);
      }
    }

    // Sync All Projectiles (Classic + Turret + Special Super-Weapons + Companion Pets!)
    const aliveProjIds = new Set<string>();
    for (const proj of snap.projectiles ?? []) {
      aliveProjIds.add(proj.id);
      let mesh = this.projectileMeshes.get(proj.id);
      if (!mesh) {
        if (proj.kind === 'pet_bolt') {
          mesh = createPetBoltModel(proj.petId);
        } else if (proj.kind === 'brick') {
          mesh = createBrickModel();
        } else if (proj.kind === 'bullet') {
          mesh = createBulletModel(proj.team);
        } else if (proj.kind === 'pigeon') {
          mesh = createPigeonModel();
        } else if (proj.kind === 'dagger') {
          mesh = createDaggerModel();
        } else if (proj.kind === 'cleaver_proj') {
          mesh = createFlyingCleaverModel();
        } else if (proj.kind === 'scissor_wave') {
          mesh = createScissorWaveModel();
        } else if (
          proj.kind === 'turret_bullet' ||
          proj.kind === 'flame_bolt' ||
          proj.kind === 'frost_bullet' ||
          proj.kind === 'plasma_wave' ||
          proj.kind === 'sniper_beam' ||
          proj.kind === 'shotgun_pellet' ||
          proj.kind === 'rpg_rocket' ||
          proj.kind === 'magma_ball' ||
          proj.kind === 'arcane_bolt'
        ) {
          mesh = createSpecialProjectileModel(proj.kind, proj.team);
        } else {
          mesh = createFireballModel();
        }
        this.scene.add(mesh);
        this.projectileMeshes.set(proj.id, mesh);
      }

      if (proj.kind === 'pet_bolt') {
        mesh.position.set(proj.x, 1.35 + Math.sin(this.elapsed * 16) * 0.12, proj.z);
        mesh.rotation.set(this.elapsed * 9, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
        if (Math.random() < 0.45) {
          const pp = getPetPreset(proj.petId);
          const trailCol = new THREE.Color(pp?.accentHex ?? '#fbbf24').getHex();
          this.spawnBurst(proj.x, 1.35, proj.z, 1, trailCol, 2.0, 0.42, 1.5);
        }
      } else if (proj.kind === 'brick') {
        mesh.position.set(proj.x, 1.45 + Math.sin(this.elapsed * 12) * 0.18, proj.z);
        mesh.rotation.x = this.elapsed * 14;
        mesh.rotation.y = this.elapsed * 10;
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.4, proj.z, 1, 0xf97316, 2.5, 0.6, 2.0);
        }
      } else if (
        proj.kind === 'bullet' ||
        proj.kind === 'turret_bullet' ||
        proj.kind === 'frost_bullet' ||
        proj.kind === 'sniper_beam' ||
        proj.kind === 'shotgun_pellet'
      ) {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
      } else if (proj.kind === 'rpg_rocket') {
        mesh.position.set(proj.x, 1.42, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
        if (Math.random() < 0.6) {
          this.spawnBurst(proj.x, 1.4, proj.z, 1, 0xf97316, 2.8, 0.6, 1.8);
        }
      } else if (proj.kind === 'magma_ball') {
        mesh.position.set(proj.x, 1.45, proj.z);
        mesh.rotation.x = this.elapsed * 11;
        mesh.rotation.y = this.elapsed * 9;
        if (Math.random() < 0.55) {
          this.spawnBurst(proj.x, 1.45, proj.z, 1, 0xf59e0b, 2.6, 0.65, 2.2);
        }
      } else if (proj.kind === 'arcane_bolt') {
        mesh.position.set(proj.x, 1.42, proj.z);
        mesh.rotation.y = this.elapsed * 14;
        mesh.rotation.z = this.elapsed * 10;
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.42, proj.z, 1, 0x38bdf8, 2.4, 0.5, 1.6);
        }
      } else if (proj.kind === 'plasma_wave') {
        mesh.position.set(proj.x, 1.35, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.35, proj.z, 1, 0xe879f9, 2.2, 0.48, 1.5);
        }
      } else if (proj.kind === 'flame_bolt') {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.x = this.elapsed * 12;
        mesh.rotation.y = this.elapsed * 10;
        if (Math.random() < 0.5) {
          this.spawnBurst(proj.x, 1.38, proj.z, 1, 0xf97316, 2.4, 0.55, 1.8);
        }
      } else if (proj.kind === 'dagger') {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), this.elapsed * 22);
        if (Math.random() < 0.4) {
          this.spawnBurst(proj.x, 1.36, proj.z, 1, 0x4ade80, 2.2, 0.45, 1.4);
        }
      } else if (proj.kind === 'cleaver_proj') {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.set(0, this.elapsed * 22, 0);
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.36, proj.z, 1, 0xdc2626, 2.6, 0.58, 1.8);
        }
      } else if (proj.kind === 'scissor_wave') {
        mesh.position.set(proj.x, 1.4, proj.z);
        mesh.rotation.set(0, this.elapsed * 24, 0);
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.4, proj.z, 1, 0xf472b6, 2.5, 0.55, 1.7);
        }
      } else if (proj.kind === 'pigeon') {
        mesh.position.set(proj.x, 1.65 + Math.sin(this.elapsed * 20) * 0.24, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
        const wingL = mesh.getObjectByName('pigeonWingL');
        const wingR = mesh.getObjectByName('pigeonWingR');
        const flap = Math.sin(this.elapsed * 32) * 0.85;
        if (wingL) wingL.rotation.z = flap;
        if (wingR) wingR.rotation.z = -flap;
        if (Math.random() < 0.35) {
          this.spawnBurst(proj.x, 1.6, proj.z, 1, 0xf8fafc, 2.0, 0.55, 1.8);
        }
      } else {
        mesh.position.set(proj.x, 1.35, proj.z);
        mesh.rotation.x = this.elapsed * 9;
        mesh.rotation.y = this.elapsed * 11;
        if (Math.random() < 0.4) {
          this.spawnBurst(proj.x, 1.35, proj.z, 1, 0xf97316, 2.5, 0.6, 1.8);
        }
      }
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!aliveProjIds.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }

    // Sync Stationary Random Mounted Machine Gun Turret (6s limit!)
    const turret = snap.turret;
    if (turret && turret.active) {
      if (!this.turretRig) {
        this.turretRig = createTurretModel();
        this.scene.add(this.turretRig.root);
      }
      this.turretRig.root.visible = true;
      this.turretRig.root.position.set(turret.x, 0, turret.z);
      this.turretRig.gunHead.rotation.y = turret.facing;
      if (turret.mountedById) {
        this.turretRig.barrels.rotation.z += dt * 28;
        (this.turretRig.beaconRing.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
        (this.turretRig.beaconRing.material as THREE.MeshBasicMaterial).opacity =
          0.55 + Math.sin(this.elapsed * 14) * 0.25;
      } else {
        this.turretRig.barrels.rotation.z += dt * 1.4;
        (this.turretRig.beaconRing.material as THREE.MeshBasicMaterial).color.setHex(0xfbbf24);
        const pulse = 1 + Math.sin(this.elapsed * 5) * 0.1;
        this.turretRig.beaconRing.scale.setScalar(pulse);
        (this.turretRig.beaconRing.material as THREE.MeshBasicMaterial).opacity =
          0.45 + Math.sin(this.elapsed * 6) * 0.25;
      }
    } else if (this.turretRig) {
      this.turretRig.root.visible = false;
    }

    // Sync World War 2-Second Shrinking Flashing Danger Circles (Mortar & Fighter Jet Bombing Targets!)
    const aliveStrikeIds = new Set<string>();
    for (const strike of snap.strikes ?? []) {
      aliveStrikeIds.add(strike.id);
      let sv = this.strikeVisuals.get(strike.id);
      if (!sv) {
        const group = new THREE.Group();
        const isAir = strike.kind === 'airstrike';
        const ringColor = isAir ? 0xf97316 : 0xef4444;
        const outerRing = new THREE.Mesh(
          new THREE.RingGeometry(strike.radius - 0.34, strike.radius, 36).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        outerRing.position.y = 0.08;

        const shrinkingRing = new THREE.Mesh(
          new THREE.RingGeometry(strike.radius - 0.28, strike.radius, 36).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        shrinkingRing.position.y = 0.11;

        const fillDisc = new THREE.Mesh(
          new THREE.CircleGeometry(strike.radius, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        fillDisc.position.y = 0.06;

        const crosshair = new THREE.Group();
        const crossMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        const barA = new THREE.Mesh(new THREE.PlaneGeometry(strike.radius * 0.65, 0.24).rotateX(-Math.PI / 2), crossMat);
        const barB = new THREE.Mesh(new THREE.PlaneGeometry(0.24, strike.radius * 0.65).rotateX(-Math.PI / 2), crossMat);
        crosshair.position.y = 0.12;
        crosshair.add(barA, barB);

        group.add(fillDisc, outerRing, shrinkingRing, crosshair);
        this.scene.add(group);
        sv = { group, outerRing, shrinkingRing, fillDisc, crosshair };
        this.strikeVisuals.set(strike.id, sv);
      }

      sv.group.position.set(strike.x, 0, strike.z);
      const frac = Math.max(0.05, Math.min(1, strike.delay / Math.max(0.1, strike.maxDelay)));
      // Shrinking ring collapses smoothly from 1.0 -> 0.05 over the 2.0-second warning!
      sv.shrinkingRing.scale.setScalar(frac);
      sv.fillDisc.scale.setScalar(0.3 + (1 - frac) * 0.7);
      // Flashing danger pulse accelerates dramatically as impact approaches!
      const blinkFreq = frac < 0.35 ? 28 : 14;
      const flash = 0.52 + 0.48 * Math.sin(this.elapsed * blinkFreq);
      (sv.outerRing.material as THREE.MeshBasicMaterial).opacity = 0.42 + flash * 0.56;
      (sv.shrinkingRing.material as THREE.MeshBasicMaterial).opacity = 0.6 + flash * 0.4;
      (sv.fillDisc.material as THREE.MeshBasicMaterial).opacity = 0.14 + (1 - frac) * 0.22 + flash * 0.12;
      sv.crosshair.rotation.y = this.elapsed * (frac < 0.35 ? 5.5 : 2.2);
    }
    for (const [id, sv] of this.strikeVisuals.entries()) {
      if (!aliveStrikeIds.has(id)) {
        this.scene.remove(sv.group);
        this.strikeVisuals.delete(id);
      }
    }

    // Sync World War Low-Flying 3D Fighter Jet during Waves 1 & 2!
    const raid = snap.airRaidWave;
    if (raid && raid.active) {
      if (!this.fighterJetMesh) {
        this.fighterJetMesh = createFighterJetModel();
        this.scene.add(this.fighterJetMesh);
      }
      this.fighterJetMesh.visible = true;
      this.fighterJetMesh.position.set(raid.jetX, raid.jetY, raid.jetZ);
      this.fighterJetMesh.rotation.set(0.06, raid.jetAngle, Math.sin(this.elapsed * 3.5) * 0.14);
      const abL = this.fighterJetMesh.getObjectByName('afterburnerL');
      const abR = this.fighterJetMesh.getObjectByName('afterburnerR');
      const flicker = 0.85 + Math.sin(this.elapsed * 42) * 0.3;
      if (abL) abL.scale.set(1, 1, flicker);
      if (abR) abR.scale.set(1, 1, flicker);
      // Jet contrail exhaust smoke
      if (Math.random() < 0.75) {
        const backX = raid.jetX - Math.sin(raid.jetAngle) * 7.2;
        const backZ = raid.jetZ - Math.cos(raid.jetAngle) * 7.2;
        this.spawnBurst(backX, raid.jetY - 0.1, backZ, 1, 0xe2e8f0, 2.4, 1.35, 0.2);
      }
    } else if (this.fighterJetMesh) {
      this.fighterJetMesh.visible = false;
    }

    // Sync Active Grappling Hooks with Per-Upgrade Unique 3D Models, Chains & Flight Animations!
    const aliveHookIds = new Set<string>();
    for (const hook of snap.hooks ?? []) {
      aliveHookIds.add(hook.id);
      const hk = hook.hookKind ?? 'standard';
      let hv = this.hookVisuals.get(hook.id);
      if (!hv) {
        const head = createHookHeadModel(hook.team, hk);
        const chainColorMap: Record<string, { color: number; emissive: number }> = {
          electric: { color: 0xbae6fd, emissive: 0x0ea5e9 },
          fire: { color: 0xfdba74, emissive: 0xea580c },
          magic: { color: 0xf5d0fe, emissive: 0xa855f7 },
          bladed: { color: 0xfecdd3, emissive: 0xe11d48 },
          stone: { color: 0xa8a29e, emissive: 0x78716c },
          frost_hook: { color: 0xe0f2fe, emissive: 0x06b6d4 },
          venom_hook: { color: 0xd9f99d, emissive: 0x65a30d },
          vortex_hook: { color: 0xddd6fe, emissive: 0x6366f1 },
          gravity_hook: { color: 0xc7d2fe, emissive: 0x4f46e5 },
          solar_hook: { color: 0xfef08a, emissive: 0xf59e0b },
          phantom_hook: { color: 0x99f6e4, emissive: 0x14b8a6 },
        };
        const cc = chainColorMap[hk] ?? {
          color: 0xe2e8f0,
          emissive: hook.team === 'blue' ? 0x38bdf8 : 0xf43f5e,
        };
        const matKey = `${hk}_${hook.team}`;
        let chainMat = this.sharedHookChainMats.get(matKey);
        if (!chainMat) {
          chainMat = new THREE.MeshStandardMaterial({
            color: cc.color,
            emissive: cc.emissive,
            emissiveIntensity: hk === 'stone' ? 0.28 : 0.72,
            roughness: hk === 'stone' ? 0.8 : 0.22,
            metalness: hk === 'stone' ? 0.3 : 0.85,
          });
          this.sharedHookChainMats.set(matKey, chainMat);
        }
        const chain = new THREE.Mesh(this.sharedHookChainGeo, chainMat);
        this.scene.add(head, chain);
        hv = { head, chain };
        this.hookVisuals.set(hook.id, hv);
      }
      const ownerPos = this.heroVisualPos.get(hook.ownerId);
      const ox = ownerPos?.x ?? hook.x;
      const oz = ownerPos?.z ?? hook.z;
      const dx = hook.x - ox;
      const dz = hook.z - oz;
      const dist = Math.max(0.2, Math.hypot(dx, dz));
      const ang = Math.atan2(dx, dz);

      hv.head.position.set(hook.x, 1.15, hook.z);
      hv.head.rotation.y = ang;

      // Per-Hook Custom Flight Animation & Elemental Trail!
      const spinPart = hv.head.userData.spinPart as THREE.Object3D | undefined;
      if (hk === 'bladed' && spinPart) {
        spinPart.rotation.y += dt * 28; // Buzzsaw rapid spin!
        if (Math.random() < 0.45) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0xf43f5e, 3.8, 0.5, 2.2);
      } else if (hk === 'magic' && spinPart) {
        spinPart.rotation.y += dt * 11;
        spinPart.rotation.z += dt * 9;
        if (Math.random() < 0.55) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0xc084fc, 4.2, 0.55, 2.6);
      } else if (hk === 'electric' && spinPart) {
        spinPart.rotation.x += dt * 22;
        spinPart.scale.setScalar(0.9 + Math.sin(this.elapsed * 45) * 0.25);
        if (Math.random() < 0.6) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x38bdf8, 5.2, 0.5, 2.4);
      } else if (hk === 'fire' && spinPart) {
        spinPart.rotation.z += dt * 16;
        spinPart.scale.setScalar(0.95 + Math.sin(this.elapsed * 32) * 0.22);
        if (Math.random() < 0.65) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0xf97316, 4.8, 0.65, 2.8);
      } else if (hk === 'stone' && spinPart) {
        spinPart.rotation.x += dt * 14;
        if (Math.random() < 0.4) this.spawnBurst(hook.x, 1.05, hook.z, 1, 0xa8a29e, 3.6, 0.55, 2.5);
      } else if (hk === 'frost_hook' && spinPart) {
        spinPart.rotation.z += dt * 18;
        if (Math.random() < 0.55) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x67e8f9, 4.4, 0.55, 2.4);
      } else if (hk === 'venom_hook' && spinPart) {
        spinPart.rotation.y += dt * 14;
        if (Math.random() < 0.55) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x84cc16, 4.4, 0.55, 2.4);
      } else if (hk === 'vortex_hook' && spinPart) {
        spinPart.rotation.y += dt * 16;
        spinPart.rotation.x += dt * 12;
        if (Math.random() < 0.6) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x818cf8, 4.6, 0.6, 2.6);
      } else if (hk === 'gravity_hook' && spinPart) {
        spinPart.rotation.y += dt * 20;
        spinPart.rotation.z += dt * 14;
        if (Math.random() < 0.6) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x6366f1, 4.8, 0.62, 2.8);
      } else if (hk === 'solar_hook' && spinPart) {
        spinPart.rotation.z += dt * 18;
        spinPart.scale.setScalar(0.95 + Math.sin(this.elapsed * 30) * 0.22);
        if (Math.random() < 0.65) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0xfacc15, 5.0, 0.62, 2.8);
      } else if (hk === 'phantom_hook' && spinPart) {
        spinPart.rotation.y += dt * 15;
        if (Math.random() < 0.6) this.spawnBurst(hook.x, 1.15, hook.z, 1, 0x2dd4bf, 4.6, 0.55, 2.6);
      }

      hv.chain.position.set((ox + hook.x) * 0.5, 1.12, (oz + hook.z) * 0.5);
      hv.chain.rotation.y = ang;
      hv.chain.scale.set(1, 1, dist);
    }
    for (const [id, hv] of this.hookVisuals.entries()) {
      if (!aliveHookIds.has(id)) {
        this.scene.remove(hv.head);
        this.scene.remove(hv.chain);
        this.hookVisuals.delete(id);
      }
    }

    // Sync 3D Directional Aim Arrow Indicator around local hero when right-stick aiming!
    const localVp = this.heroVisualPos.get(this.localPlayerId);
    const localState = snap.fighters.find((f) => f.id === this.localPlayerId);
    if (localVp && localState?.alive && this.aimStick.active && Math.hypot(this.aimStick.x, this.aimStick.z) > 0.16) {
      this.aimArrow.visible = true;
      this.aimArrow.position.set(localVp.x, 0.04, localVp.z);
      this.aimArrow.rotation.y = Math.atan2(this.aimStick.x, this.aimStick.z);
    } else {
      this.aimArrow.visible = false;
    }
  }

  private computeOffscreenIndicators(snap: MatchSnapshot): OffscreenIndicator[] {
    const me = snap.fighters.find((f) => f.id === this.localPlayerId);
    if (!me) return [];
    const results: OffscreenIndicator[] = [];

    const projectTarget = (
      id: string,
      label: string,
      kind: 'enemy' | 'teammate' | 'turret',
      wx: number,
      wz: number,
      hpRatio?: number
    ) => {
      const dist = Math.hypot(wx - me.x, wz - me.z);
      _vec3.set(wx, 1.8, wz);
      _vec3.project(this.camera);
      let nx = _vec3.x;
      let ny = _vec3.y;
      const behind = _vec3.z > 1;
      if (behind) {
        nx = -nx;
        ny = -ny;
      }

      const onScreen = !behind && Math.abs(nx) <= 0.88 && Math.abs(ny) <= 0.82;
      if (onScreen && dist < 13 && kind !== 'turret') {
        return; // Already right next to player on screen
      }

      const sxRaw = nx * 0.5 + 0.5;
      const syRaw = -ny * 0.5 + 0.5;

      let xPct: number;
      let yPct: number;
      let angleRad = 0;

      if (onScreen) {
        xPct = THREE.MathUtils.clamp(sxRaw * 100, 10, 90);
        yPct = THREE.MathUtils.clamp(syRaw * 100 - 5, 16, 78);
        angleRad = Math.PI / 2; // Pointing down at visible target
      } else {
        const dx = sxRaw - 0.5;
        const dy = syRaw - 0.5;
        angleRad = Math.atan2(dy, dx);
        const padX = 0.42;
        const padY = 0.34;
        const scale = Math.max(
          Math.abs(dx) / Math.max(0.001, padX),
          Math.abs(dy) / Math.max(0.001, padY),
          1
        );
        xPct = THREE.MathUtils.clamp((0.5 + dx / scale) * 100, 8, 92);
        yPct = THREE.MathUtils.clamp((0.5 + dy / scale) * 100, 18, 78);
      }

      results.push({
        id,
        label,
        kind,
        xPct,
        yPct,
        angleRad,
        distance: Math.round(dist),
        onScreen,
        hpRatio,
      });
    };

    for (const f of snap.fighters) {
      if (f.id === this.localPlayerId || !f.alive) continue;
      const kind = f.team === me.team ? 'teammate' : 'enemy';
      projectTarget(f.id, f.name, kind, f.x, f.z, f.hp / Math.max(1, f.maxHp));
    }

    if (snap.turret && snap.turret.active && !snap.turret.mountedById) {
      projectTarget('arena_turret', 'تیربار ۶ ثانیه!', 'turret', snap.turret.x, snap.turret.z);
    }

    return results;
  }

  private updateParticlesAndEnvironment(dt: number): void {
    // 1. Pooled combat/homing voxel particles
    let dirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (p.homingTargetId) {
        const target = this.heroVisualPos.get(p.homingTargetId);
        if (target) {
          p.vx += (target.x - p.x) * dt * 16;
          p.vy += (1.4 - p.y) * dt * 16;
          p.vz += (target.z - p.z) * dt * 16;
          p.vx *= Math.exp(-3.5 * dt);
          p.vy *= Math.exp(-3.5 * dt);
          p.vz *= Math.exp(-3.5 * dt);
        }
      } else {
        p.vy -= p.gravity * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.14) {
        p.y = 0.14;
        p.vy *= -0.35;
      }

      const s = p.size * Math.min(1, (p.life / p.maxLife) * 1.6);
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.life * 6, p.life * 4, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 2. Ground Shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.35 + prog * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
    }

    // 2.5 Fade & update carved ice-skate trails
    this.skateTrailAccum += dt;
    if (this.skateTrailAccum >= 0.06) this.skateTrailAccum = 0;
    let trailDirty = false;
    for (let i = 0; i < this.skateTrails.length; i++) {
      const tr = this.skateTrails[i];
      if (!tr.active) continue;
      trailDirty = true;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        _mat4.makeScale(0, 0, 0);
        this.skateTrailMesh.setMatrixAt(i, _mat4);
        continue;
      }
      const ratio = tr.life / tr.maxLife;
      _vec3.set(tr.x, 0.032, tr.z);
      _euler.set(0, tr.angle, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(ratio, 1, 0.7 + ratio * 0.6);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.skateTrailMesh.setMatrixAt(i, _mat4);
    }
    if (trailDirty) {
      this.skateTrailMesh.instanceMatrix.needsUpdate = true;
    }

    // 2.6 Fade & update pixelated crimson blood splatters & blood trails
    this.bloodTrailAccum += dt;
    if (this.bloodTrailAccum >= 0.15) this.bloodTrailAccum = 0;
    let bloodDirty = false;
    for (let i = 0; i < this.bloodDecals.length; i++) {
      const b = this.bloodDecals[i];
      if (!b.active) continue;
      bloodDirty = true;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        _mat4.makeScale(0, 0, 0);
        this.bloodDecalMesh.setMatrixAt(i, _mat4);
        continue;
      }
      const fade = Math.min(1, b.life / 2.5);
      _vec3.set(b.x, 0.036, b.z);
      _euler.set(0, b.angle, 0);
      _quat.setFromEuler(_euler);
      _scaleVec.set(b.size * fade, 1, b.size * fade);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.bloodDecalMesh.setMatrixAt(i, _mat4);
    }
    if (bloodDirty) {
      this.bloodDecalMesh.instanceMatrix.needsUpdate = true;
    }

    // Drift Minecraft-style blocky sky clouds smoothly overhead!
    for (let i = 0; i < this.voxelClouds.length; i++) {
      const c = this.voxelClouds[i];
      c.position.x += (1.1 + (i % 3) * 0.45) * dt;
      if (c.position.x > 110) c.position.x = -110;
    }

    // 3. Realm-themed ambient snowfall / rising volcano embers / storm sparks (throttled to every 2nd frame on mobile!)
    const updateSnowThisFrame = !this.isMobile || (this.frameCounter & 1) === 0;
    if (updateSnowThisFrame) {
      const snowDt = this.isMobile ? dt * 2 : dt;
      const realmCfg = REALM_PRESETS.find((r) => r.id === this.currentRealm);
      const rising = Boolean(realmCfg?.isEmberRising);
      for (let i = 0; i < this.snowflakes.length; i++) {
        const sf = this.snowflakes[i];
        if (rising) {
          sf.y += sf.speed * 0.85 * snowDt;
          sf.x += Math.sin(this.elapsed * sf.sway * 1.5 + sf.phase) * snowDt * 1.5;
          if (sf.y > 26) {
            sf.y = 0.2;
            sf.x = this.camTarget.x + (Math.random() - 0.5) * 85;
            sf.z = this.camTarget.z + (Math.random() - 0.5) * 85;
          }
        } else {
          sf.y -= sf.speed * snowDt;
          sf.x += Math.sin(this.elapsed * sf.sway + sf.phase) * snowDt * 1.0;
          if (sf.y < 0) {
            sf.y = 26 + Math.random() * 6;
            sf.x = this.camTarget.x + (Math.random() - 0.5) * 85;
            sf.z = this.camTarget.z + (Math.random() - 0.5) * 85;
          }
        }
        _vec3.set(sf.x, sf.y, sf.z);
        _quat.identity();
        _scaleVec.setScalar(rising ? 1.2 : 1.0);
        _mat4.compose(_vec3, _quat, _scaleVec);
        this.snowMesh.setMatrixAt(i, _mat4);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }

    // 3.5 Dynamic Temporary 3D Weather Streaks (Rain, Acid Rain, Ash Rain, Wind Gusts, Sandstorm, Thunderstorm)
    const w = this.currentSnapshot?.weather;
    const wKind = w?.kind ?? 'clear';
    if (wKind !== this.lastWeatherKind) {
      this.lastWeatherKind = wKind;
      const fogObj = this.scene.fog as THREE.FogExp2 | null;
      const cfg = REALM_PRESETS.find((r) => r.id === this.currentRealm) ?? REALM_PRESETS[0];
      if (fogObj) {
        if (wKind === 'sandstorm') {
          fogObj.color.setHex(0xb47a2c);
          fogObj.density = 0.0054;
        } else if (wKind === 'acid_rain') {
          fogObj.color.setHex(0x274022);
          fogObj.density = 0.0044;
        } else if (wKind === 'ash_rain') {
          fogObj.color.setHex(0x452216);
          fogObj.density = 0.0046;
        } else if (wKind === 'thunderstorm') {
          fogObj.color.setHex(0x0b2540);
          fogObj.density = 0.0044;
        } else if (wKind === 'rain') {
          fogObj.color.setHex(0x1f4b5e);
          fogObj.density = 0.0036;
        } else if (wKind === 'wind') {
          fogObj.color.setHex(cfg.fogHex);
          fogObj.density = 0.0032;
        } else {
          fogObj.color.setHex(cfg.fogHex);
          fogObj.density = 0.0026;
        }
      }
      if (wKind === 'acid_rain') {
        this.weatherMat.color.setHex(0x84cc16);
        this.weatherMat.opacity = 0.72;
      } else if (wKind === 'ash_rain') {
        this.weatherMat.color.setHex(0xf97316);
        this.weatherMat.opacity = 0.78;
      } else if (wKind === 'thunderstorm') {
        this.weatherMat.color.setHex(0x38bdf8);
        this.weatherMat.opacity = 0.82;
      } else if (wKind === 'rain') {
        this.weatherMat.color.setHex(0x7dd3fc);
        this.weatherMat.opacity = 0.62;
      } else if (wKind === 'sandstorm') {
        this.weatherMat.color.setHex(0xfbbf24);
        this.weatherMat.opacity = 0.66;
      } else {
        this.weatherMat.color.setHex(0xe0f2fe);
        this.weatherMat.opacity = 0.52;
      }
    }

    if (wKind === 'clear') {
      this.weatherMesh.visible = false;
    } else {
      this.weatherMesh.visible = true;
      const wx = w?.windDirX ?? 0.8;
      const wz = w?.windDirZ ?? 0.4;
      const isHorizontal = wKind === 'wind' || wKind === 'sandstorm';
      const isAsh = wKind === 'ash_rain';
      const windYaw = Math.atan2(wx, wz);

      for (let i = 0; i < this.weatherDrops.length; i++) {
        const d = this.weatherDrops[i];
        if (isHorizontal) {
          const gustSpd = wKind === 'sandstorm' ? 30 : 38;
          d.x += wx * gustSpd * dt;
          d.z += wz * gustSpd * dt;
          d.y += Math.sin(this.elapsed * 4 + d.phase) * dt * 2.5;
          if (
            Math.abs(d.x - this.camTarget.x) > 52 ||
            Math.abs(d.z - this.camTarget.z) > 52
          ) {
            d.x = this.camTarget.x - wx * 45 + (Math.random() - 0.5) * 75;
            d.z = this.camTarget.z - wz * 45 + (Math.random() - 0.5) * 75;
            d.y = 0.8 + Math.random() * 16;
          }
          _vec3.set(d.x, d.y, d.z);
          _euler.set(Math.PI * 0.48, windYaw, 0);
          _quat.setFromEuler(_euler);
          _scaleVec.set(wKind === 'sandstorm' ? 1.5 : 1.1, wKind === 'sandstorm' ? 2.4 : 3.2, 1.0);
        } else {
          const fallSpd = isAsh ? d.speed * 0.42 : d.speed * 1.45;
          d.y -= fallSpd * dt;
          d.x += (wx * (isAsh ? 5.5 : 3.2) + Math.sin(this.elapsed * 3 + d.phase) * (isAsh ? 2.2 : 0.4)) * dt;
          d.z += wz * (isAsh ? 4.5 : 2.6) * dt;
          if (d.y < 0.1) {
            d.y = 24 + Math.random() * 10;
            d.x = this.camTarget.x + (Math.random() - 0.5) * 85;
            d.z = this.camTarget.z + (Math.random() - 0.5) * 85;
          }
          _vec3.set(d.x, d.y, d.z);
          _euler.set(isAsh ? this.elapsed * 2 + d.phase : 0.16, windYaw, isAsh ? d.phase : 0.12);
          _quat.setFromEuler(_euler);
          if (isAsh) {
            _scaleVec.set(2.4, 0.28, 2.4);
          } else {
            _scaleVec.set(0.95, 1.65, 0.95);
          }
        }
        _mat4.compose(_vec3, _quat, _scaleVec);
        this.weatherMesh.setMatrixAt(i, _mat4);
      }
      this.weatherMesh.instanceMatrix.needsUpdate = true;
    }

    // 3.6 Realistic Sunlight Shafts + Rain/Storm 3D Forked Lightning Bolts & Echoing Thunder
    const isStormyRain =
      wKind === 'rain' || wKind === 'thunderstorm' || wKind === 'acid_rain';
    const targetSunVis =
      wKind === 'clear'
        ? 1.0
        : wKind === 'wind'
          ? 0.72
          : wKind === 'rain'
            ? 0.24
            : 0.14;
    this.sunVisibility = THREE.MathUtils.damp(this.sunVisibility, targetSunVis, 2.2, dt);

    if (this.sunGroup) {
      this.sunGroup.position.set(
        this.camTarget.x + 82,
        92,
        this.camTarget.z + 68
      );
      this.sunHaloMat.opacity = (0.18 + this.sunVisibility * 0.74) * (0.94 + Math.sin(this.elapsed * 1.4) * 0.06);
      this.sunCoreMat.opacity = 0.25 + this.sunVisibility * 0.75;
      this.sunGroup.visible = this.sunVisibility > 0.18;
      for (let i = 0; i < this.sunBeams.length; i++) {
        const bm = this.sunBeamMats[i];
        const shimmer = 0.8 + Math.sin(this.elapsed * (0.75 + i * 0.25) + i * 2.1) * 0.2;
        bm.opacity = this.realmSunMaxOpacity * this.sunVisibility * shimmer;
        this.sunBeams[i].visible = bm.opacity > 0.01;
      }
    }

    if (isStormyRain && this.active && !this.paused) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        const isThunder = wKind === 'thunderstorm';
        this.lightningCooldown = isThunder
          ? 2.4 + Math.random() * 2.8
          : 4.8 + Math.random() * 4.4;
        this.triggerLightningStrike(isThunder ? 1.0 : 0.68, wKind === 'acid_rain');
      }
    }

    if (this.pendingThunderDelay > 0) {
      this.pendingThunderDelay -= dt;
      if (this.pendingThunderDelay <= 0) {
        this.pendingThunderDelay = 0;
        soundEngine.playThunderRoll(this.pendingThunderIntensity);
      }
    }

    if (this.lightningBoltLife > 0) {
      this.lightningBoltLife = Math.max(0, this.lightningBoltLife - dt);
      const flicker = Math.sin(this.elapsed * 95) > -0.35 ? 1 : 0.35;
      this.lightningMat.opacity = Math.min(1, (this.lightningBoltLife / 0.22) * flicker);
      this.lightningBolt.visible = this.lightningBoltLife > 0;
    } else if (this.lightningBolt && this.lightningBolt.visible) {
      this.lightningBolt.visible = false;
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    }

    // Blend sun warmth + storm overcast + lightning flash onto key & hemisphere lights
    const flashPulse =
      this.lightningFlash > 0
        ? this.lightningFlash * (0.7 + 0.3 * Math.abs(Math.sin(this.elapsed * 55)))
        : 0;
    const overcastKeyMult = 0.72 + this.sunVisibility * 0.28;
    const overcastHemiMult = 0.78 + this.sunVisibility * 0.22;
    this.keyLight.intensity = 2.55 * overcastKeyMult + flashPulse * 3.1;
    this.hemiLight.intensity = 0.92 * overcastHemiMult + flashPulse * 1.15;
    if (flashPulse > 0.02) {
      this.keyLight.color.copy(this.baseKeyColor).lerp(_lightningTintColor, Math.min(1, flashPulse * 0.85));
      this.hemiLight.color.copy(this.baseHemiSkyColor).lerp(_lightningTintColor, Math.min(1, flashPulse * 0.75));
    } else {
      this.keyLight.color.copy(this.baseKeyColor);
      this.hemiLight.color.copy(this.baseHemiSkyColor);
    }

    // 3.7 Dynamic Wet Surfaces, Reflective Puddle Growth, Rain Splashes & Blast Crater Aging!
    const rainWetTarget = isStormyRain ? Math.min(1, 0.35 + (w?.intensity ?? 0.65) * 0.65) : 0;
    this.surfaceWetness = THREE.MathUtils.damp(
      this.surfaceWetness,
      rainWetTarget,
      rainWetTarget > this.surfaceWetness ? 0.55 : 0.18,
      dt
    );
    if (this.iceTopMat instanceof THREE.MeshPhysicalMaterial) {
      this.iceTopMat.roughness = THREE.MathUtils.lerp(
        this.baseFloorRoughness,
        Math.min(this.baseFloorRoughness, 0.11),
        this.surfaceWetness
      );
      this.iceTopMat.clearcoat = THREE.MathUtils.lerp(this.baseFloorClearcoat, 0.96, this.surfaceWetness);
      this.iceTopMat.clearcoatRoughness = THREE.MathUtils.lerp(0.18, 0.04, this.surfaceWetness);
      this.iceTopMat.envMapIntensity = THREE.MathUtils.lerp(0.95, 1.85, this.surfaceWetness);
    }

    // Reflective Puddles smoothly expand & shimmer during rain, then evaporate!
    if (this.puddleMesh) {
      if (this.surfaceWetness > 0.03) {
        this.puddleMesh.visible = true;
        this.puddleMat.opacity = Math.min(0.56, this.surfaceWetness * 0.62);
        this.puddleMat.color.setHex(wKind === 'acid_rain' ? 0x84cc16 : 0x7dd3fc);
        for (let i = 0; i < this.puddles.length; i++) {
          const p = this.puddles[i];
          const grow = 0.25 + this.surfaceWetness * 0.75;
          _vec3.set(p.x, 0.022, p.z);
          _euler.set(0, p.angle, 0);
          _quat.setFromEuler(_euler);
          _scaleVec.set(p.rx * grow, 1, p.rz * grow);
          _mat4.compose(_vec3, _quat, _scaleVec);
          this.puddleMesh.setMatrixAt(i, _mat4);
        }
        this.puddleMesh.instanceMatrix.needsUpdate = true;
      } else if (this.puddleMesh.visible) {
        this.puddleMesh.visible = false;
      }
    }

    // Rain-Splash Ripple Rings on surfaces & puddles!
    if (isStormyRain && this.rainSplashMesh) {
      this.rainSplashAccum += dt;
      const spawnRate = this.isMobile ? 0.045 : 0.022;
      while (this.rainSplashAccum >= spawnRate) {
        this.rainSplashAccum -= spawnRate;
        const slot = this.rainSplashes.find((s) => !s.active);
        if (slot) {
          slot.active = true;
          slot.x = this.camTarget.x + (Math.random() - 0.5) * 46;
          slot.z = this.camTarget.z + (Math.random() - 0.5) * 46;
          slot.maxLife = 0.28 + Math.random() * 0.16;
          slot.life = slot.maxLife;
          slot.maxSize = 0.55 + Math.random() * 0.55;
        }
      }
    }
    if (this.rainSplashMesh) {
      let splashDirty = false;
      for (let i = 0; i < this.rainSplashes.length; i++) {
        const rs = this.rainSplashes[i];
        if (!rs.active) continue;
        splashDirty = true;
        rs.life -= dt;
        if (rs.life <= 0) {
          rs.active = false;
          _mat4.makeScale(0, 0, 0);
          this.rainSplashMesh.setMatrixAt(i, _mat4);
          continue;
        }
        const p = 1 - rs.life / rs.maxLife;
        const sz = (0.18 + p * rs.maxSize) * (1 - p * 0.25);
        _vec3.set(rs.x, 0.045, rs.z);
        _quat.identity();
        _scaleVec.set(sz, 1, sz);
        _mat4.compose(_vec3, _quat, _scaleVec);
        this.rainSplashMesh.setMatrixAt(i, _mat4);
      }
      if (splashDirty) {
        this.rainSplashMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Scorched Bomb/Mortar Craters slow fade-out
    if (this.craterMesh) {
      let craterDirty = false;
      for (let i = 0; i < this.craters.length; i++) {
        const cr = this.craters[i];
        if (!cr.active) continue;
        craterDirty = true;
        cr.life -= dt;
        if (cr.life <= 0) {
          cr.active = false;
          _mat4.makeScale(0, 0, 0);
          this.craterMesh.setMatrixAt(i, _mat4);
          continue;
        }
        const fade = Math.min(1, cr.life / 4.0);
        _vec3.set(cr.x, 0.028, cr.z);
        _euler.set(0, cr.angle, 0);
        _quat.setFromEuler(_euler);
        _scaleVec.set(cr.size * fade, 1, cr.size * fade);
        _mat4.compose(_vec3, _quat, _scaleVec);
        this.craterMesh.setMatrixAt(i, _mat4);
      }
      if (craterDirty) {
        this.craterMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 4. Shimmering Aurora ribbons, Hearth flames, & Landmark Lanterns
    for (let i = 0; i < this.auroraMeshes.length; i++) {
      this.auroraMeshes[i].rotation.y = this.elapsed * (0.04 + i * 0.015) * (i % 2 === 0 ? 1 : -1);
      this.auroraMeshes[i].position.y = 42 + i * 12 + Math.sin(this.elapsed * 0.8 + i) * 3.5;
    }

    for (let i = 0; i < this.hearthFlames.length; i++) {
      const f = this.hearthFlames[i];
      const sc = 0.92 + Math.sin(this.elapsed * 12 + i * 2) * 0.14;
      f.scale.set(sc, 0.88 + Math.cos(this.elapsed * 15 + i) * 0.2, sc);
      f.rotation.y = this.elapsed * 1.8;
    }

    for (let i = 0; i < this.landmarkLanterns.length; i++) {
      const l = this.landmarkLanterns[i];
      l.rotation.y = this.elapsed * 1.6 + i;
      l.position.y = 6.55 + Math.sin(this.elapsed * 2.4 + i) * 0.28;
    }

    // Dynamic Wind-Driven Cloth Billow on Camp Banners!
    const bannerWind = wKind === 'wind' || wKind === 'sandstorm' ? 2.4 : isStormyRain ? 1.6 : 1.0;
    for (let i = 0; i < this.campBanners.length; i++) {
      const b = this.campBanners[i];
      b.rotation.y = Math.sin(this.elapsed * (4.2 * bannerWind) + i * 1.5) * (0.22 * bannerWind);
      b.rotation.z = Math.cos(this.elapsed * (3.4 * bannerWind) + i) * (0.09 * bannerWind);
    }
  }

  private updateCamera(dt: number): void {
    if (!this.active) {
      const angle = this.elapsed * 0.18;
      const radius = 21;
      this.camera.position.set(
        Math.cos(angle) * radius,
        14.5 + Math.sin(this.elapsed * 0.35) * 1.8,
        Math.sin(angle) * radius
      );
      this.camera.lookAt(0, 1.5, 0);
      return;
    }

    const ANGLE_RATIO_Z = 0.72;
    const DIST_NORM = Math.hypot(1, ANGLE_RATIO_Z); // ~1.232234
    const TURRET_FULL_MAP_DIST = 148; // Full-map panoramic tactical overview when mounted on turret!

    const me = this.heroVisualPos.get(this.localPlayerId);
    const meState = this.currentSnapshot?.fighters.find((f) => f.id === this.localPlayerId);
    const onTurret = Boolean(meState?.mountedTurretId);

    let targetDist = this.camZoomHeight * DIST_NORM;
    let targetFov = 46;
    let targetBank = 0;

    if (me && meState) {
      const speed = Math.hypot(meState.vx, meState.vz);
      const isAiming =
        this.aimStick.active ||
        onTurret ||
        meState.swingTimer > 0 ||
        meState.smashTimer > 0;

      // 1. Active directional look-ahead (velocity + aim/facing vector)
      let desiredLeadX = 0;
      let desiredLeadZ = 0;

      if (onTurret) {
        // Zoom ALL THE WAY OUT to see the entire circular realm & spot every enemy across the map!
        targetDist = TURRET_FULL_MAP_DIST;
        targetFov = 54;
        // Center smoothly over the whole arena with subtle aim pan
        const aimBiasX = Math.sin(me.facing) * 8;
        const aimBiasZ = Math.cos(me.facing) * 8;
        this.camAimLeadX = THREE.MathUtils.damp(this.camAimLeadX, 0, 5.2, dt);
        this.camAimLeadZ = THREE.MathUtils.damp(this.camAimLeadZ, 0, 5.2, dt);
        this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, me.x * 0.22 + aimBiasX, 4.5, dt);
        this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, me.z * 0.22 + aimBiasZ, 4.5, dt);
      } else {
        const aimWeight = isAiming ? 1.3 : 0.68;
        desiredLeadX = meState.vx * 0.12 + Math.sin(me.facing) * aimWeight;
        desiredLeadZ = meState.vz * 0.12 + Math.cos(me.facing) * aimWeight;

        // 2. Dynamic duel/combat opponent framing bias (50% softened for steady readability)
        if (this.currentSnapshot) {
          let nearestEnemy: { x: number; z: number } | null = null;
          let nearestD2 = 13.5 * 13.5;
          for (const other of this.currentSnapshot.fighters) {
            if (
              !other.alive ||
              other.id === meState.id ||
              other.team === meState.team ||
              other.invisTimer > 0
            ) {
              continue;
            }
            const dx = other.x - me.x;
            const dz = other.z - me.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < nearestD2) {
              nearestD2 = d2;
              nearestEnemy = other;
            }
          }
          if (nearestEnemy) {
            const bx = (nearestEnemy.x - me.x) * 0.08;
            const bz = (nearestEnemy.z - me.z) * 0.08;
            const bLen = Math.hypot(bx, bz);
            const clampScale = bLen > 1.2 ? 1.2 / bLen : 1;
            desiredLeadX += bx * clampScale;
            desiredLeadZ += bz * clampScale;
          }
        }

        // 3. Action-responsive zoom & FOV breathing (50% softer dynamic range)
        if (meState.flyTimer > 0) {
          targetDist += 1.8;
          targetFov = 48.0;
        } else if (meState.dashTimer > 0) {
          targetDist += 1.15;
          targetFov = 47.75;
        } else if (meState.smashTimer > 0 || meState.swingTimer > 0) {
          targetDist -= 0.58;
          targetFov = 45.25;
        } else if (speed > 7.5) {
          targetDist += Math.min(1.0, (speed - 7.5) * 0.11);
          targetFov = 46.9;
        }

        // 4. Subtle kinetic banking tilt on sharp turns (50% reduced)
        targetBank = THREE.MathUtils.clamp(-meState.vx * 0.0007, -0.011, 0.011);

        this.camAimLeadX = THREE.MathUtils.damp(this.camAimLeadX, desiredLeadX, 6.2, dt);
        this.camAimLeadZ = THREE.MathUtils.damp(this.camAimLeadZ, desiredLeadZ, 6.2, dt);
        this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, me.x + this.camAimLeadX, 8.2, dt);
        this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, me.z + this.camAimLeadZ, 8.2, dt);
      }
    }

    const zoomLambda = onTurret ? 4.2 : 5.6;
    this.camCurrentDist = THREE.MathUtils.damp(this.camCurrentDist, targetDist, zoomLambda, dt);
    this.camCurrentBank = THREE.MathUtils.damp(this.camCurrentBank, targetBank, 6.0, dt);
    this.camCurrentFov = THREE.MathUtils.damp(this.camCurrentFov, targetFov, 5.0, dt);
    if (Math.abs(this.camera.fov - this.camCurrentFov) > 0.04) {
      this.camera.fov = this.camCurrentFov;
      this.camera.updateProjectionMatrix();
    }

    // Derive Y and Z offset (slightly steeper top-down angle on turret so whole circular arena is crisp!)
    const activeZRatio = onTurret ? 0.58 : ANGLE_RATIO_Z;
    const activeDistNorm = Math.hypot(1, activeZRatio);
    const desiredY = this.camCurrentDist / activeDistNorm;
    const desiredZ = this.camTarget.z + desiredY * activeZRatio;
    const posLambda = onTurret ? 4.6 : 8.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTarget.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, posLambda, dt);

    let shakeLookX = 0;
    let shakeLookZ = 0;
    let shakeRoll = 0;
    if (this.shakeIntensity > 0.01) {
      // Enhanced bounded trauma curve (capped at 1.85) for thrilling heavy-hit & kill impact!
      const clamped = Math.min(1.85, this.shakeIntensity);
      const power = clamped * clamped * 0.68;
      const t = this.elapsed * 64;
      const ox = Math.sin(t) * power;
      const oy = Math.cos(t * 1.37) * power * 0.62;
      const oz = Math.sin(t * 0.83 + 1.4) * power * 0.5;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
      this.camera.position.z += oz;
      shakeLookX = ox * 0.78;
      shakeLookZ = oz * 0.78;
      shakeRoll = Math.sin(t * 1.18) * clamped * 0.018;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.9);
    }

    this.camera.lookAt(this.camTarget.x + shakeLookX, 0.45, this.camTarget.z + shakeLookZ);
    const totalRoll = this.camCurrentBank + shakeRoll;
    if (Math.abs(totalRoll) > 0.0005) {
      this.camera.rotation.z += totalRoll;
    }

    // Texel-snapped directional shadow follow eliminates shadow edge shimmer & boosts frame smoothness!
    const snapX = Math.round(this.camTarget.x * 2) * 0.5;
    const snapZ = Math.round(this.camTarget.z * 2) * 0.5;
    this.keyLight.position.set(snapX + 24, 46, snapZ + 20);
    this.keyLight.target.position.set(snapX, 0, snapZ);
    this.keyLight.target.updateMatrixWorld();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private triggerLightningStrike(intensity: number, acidTint = false): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 16 + Math.random() * 28;
    const targetX = THREE.MathUtils.clamp(
      this.camTarget.x + Math.cos(angle) * radius,
      -(ARENA_RADIUS - 4),
      ARENA_RADIUS - 4
    );
    const targetZ = THREE.MathUtils.clamp(
      this.camTarget.z + Math.sin(angle) * radius,
      -(ARENA_RADIUS - 4),
      ARENA_RADIUS - 4
    );

    // Build jagged 10-segment main bolt from sky (y=68) to ground (y=0.2) + 6-segment fork branch
    const pos = this.lightningPositions;
    let cx = targetX + (Math.random() - 0.5) * 14;
    let cy = 68;
    let cz = targetZ + (Math.random() - 0.5) * 14;
    let forkX = cx;
    let forkY = cy;
    let forkZ = cz;
    const mainSteps = 10;
    let ptr = 0;

    for (let i = 0; i < mainSteps; i++) {
      const t = (i + 1) / mainSteps;
      const jitter = (1 - t) * 4.4;
      const nx = THREE.MathUtils.lerp(cx, targetX, 0.35 + t * 0.65) + (Math.random() - 0.5) * jitter;
      const ny = 68 * (1 - t) + 0.2;
      const nz = THREE.MathUtils.lerp(cz, targetZ, 0.35 + t * 0.65) + (Math.random() - 0.5) * jitter;
      pos[ptr++] = cx;
      pos[ptr++] = cy;
      pos[ptr++] = cz;
      pos[ptr++] = nx;
      pos[ptr++] = ny;
      pos[ptr++] = nz;
      cx = nx;
      cy = ny;
      cz = nz;
      if (i === 3) {
        forkX = cx;
        forkY = cy;
        forkZ = cz;
      }
    }

    // Forked secondary branch splitting off mid-air
    const branchDirX = (Math.random() - 0.5) * 2.6;
    const branchDirZ = (Math.random() - 0.5) * 2.6;
    let bx = forkX;
    let by = forkY;
    let bz = forkZ;
    for (let j = 0; j < 6; j++) {
      const nbx = bx + branchDirX * 1.4 + (Math.random() - 0.5) * 2.2;
      const nby = Math.max(4, by - (4.5 + Math.random() * 2.5));
      const nbz = bz + branchDirZ * 1.4 + (Math.random() - 0.5) * 2.2;
      pos[ptr++] = bx;
      pos[ptr++] = by;
      pos[ptr++] = bz;
      pos[ptr++] = nbx;
      pos[ptr++] = nby;
      pos[ptr++] = nbz;
      bx = nbx;
      by = nby;
      bz = nbz;
    }

    const posAttr = this.lightningBolt.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.lightningMat.color.setHex(acidTint ? 0xd9f99d : 0xe0f2fe);
    this.lightningMat.opacity = 1;
    this.lightningBolt.visible = true;
    this.lightningBoltLife = 0.28;
    this.lightningFlash = intensity;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity * 0.42);
    this.pendingThunderDelay = 0.14 + Math.random() * 0.34;
    this.pendingThunderIntensity = intensity;

    // Ground flash ring & electric sparks where lightning touches down
    if (Math.hypot(targetX, targetZ) < ARENA_RADIUS - 2) {
      this.spawnShockwave(targetX, targetZ, acidTint ? 0x84cc16 : 0x7dd3fc, 5.2, 0.34);
      this.spawnBurst(targetX, 0.6, targetZ, this.isMobile ? 6 : 12, acidTint ? 0xa3e635 : 0xbae6fd, 10, 0.9, 14);
    }
  }

  private tick = (): void => {
    if (this.disposed || this.suspended || this.tabHidden) return;

    const now = performance.now();

    // Battery & Menu Lag Optimization: when sitting on Title/Lobby/Pause menus, pace background 3D to ~20 FPS!
    // This eliminates menu scroll/tap stutter and cuts idle mobile GPU power by ~65%.
    if (!this.active || this.paused) {
      if (now - this.lastMenuRenderTime < 50) {
        if (!this.isSoftwareGl) {
          this.frameId = requestAnimationFrame(this.tick);
        }
        return;
      }
      this.lastMenuRenderTime = now;
    }

    const rawDt = Math.max(0.001, Math.min((now - this.lastFrameTime) / 1000, 0.065));
    this.lastFrameTime = now;
    // Exponential dt smoothing eliminates micro-stutter spikes on mobile 60/90/120Hz displays!
    this.smoothedDt = this.smoothedDt * 0.72 + rawDt * 0.28;
    const dt = Math.min(this.smoothedDt, 0.055);
    this.elapsed += dt;
    this.frameCounter++;

    let heartPulse = 0;

    if (this.active && !this.paused) {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        const localInput = this.collectLocalInput(dt);
        if (this.mode === 'offline' && this.offlineSim) {
          this.offlineSim.setInput(this.localPlayerId, localInput);
          this.currentSnapshot = this.offlineSim.step(dt);
          this.processEvents(this.currentSnapshot.events);
        } else if (this.mode === 'online' && this.onSendOnlineInput) {
          this.onlineSendAccum += dt;
          const hasEdge =
            localInput.swing ||
            localInput.smash ||
            localInput.dash ||
            localInput.hook ||
            localInput.mystic ||
            localInput.rally ||
            Boolean(localInput.emote);
          if (hasEdge || this.onlineSendAccum >= 0.048) {
            this.onlineSendAccum = 0;
            this.onSendOnlineInput(localInput);
          }
        }
      }

      if (this.currentSnapshot) {
        this.syncVisualEntities(this.currentSnapshot, dt);

        const me = this.currentSnapshot.fighters.find((f) => f.id === this.localPlayerId);
        if (me) {
          heartPulse = soundEngine.updateLowHpHeartbeat(
            me.hp / Math.max(1, me.maxHp),
            me.alive && !this.currentSnapshot.winner,
            dt
          );
        }

        if (this.currentSnapshot.winner && !this.victorySoundPlayed) {
          this.victorySoundPlayed = true;
          const won = me ? this.currentSnapshot.winner === me.team : false;
          soundEngine.playVictory(won);
        }

        // Decay speaker feed items cleanly
        for (let i = this.speakerFeed.length - 1; i >= 0; i--) {
          this.speakerFeed[i].life -= dt;
          if (this.speakerFeed[i].life <= 0) {
            this.speakerFeed.splice(i, 1);
          }
        }

        this.hudThrottleAccum += dt;
        const hudInterval = this.isMobile ? 0.095 : 0.06;
        if (this.hudThrottleAccum >= hudInterval || this.currentSnapshot.winner) {
          this.hudThrottleAccum = 0;
          this.onHudUpdate({
            snapshot: this.currentSnapshot,
            localPlayerId: this.localPlayerId,
            heartPulse,
            indicators: this.computeOffscreenIndicators(this.currentSnapshot),
            speakerFeed: this.speakerFeed.map((s) => ({ ...s })),
          });
        }
      }
    }

    this.updateParticlesAndEnvironment(dt);
    this.updateCamera(dt);
    this.updateSpeechClouds(dt);

    // Mobile half-rate shadow map refresh (every 2nd rendered frame) for cooler battery life!
    if (this.isMobile && !this.isSoftwareGl && this.renderer.shadowMap.enabled && (this.frameCounter & 1) === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.composer && this.bloomEnabled && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Dismiss native Android splash screen cleanly once the first 3D WebGL frame is painted!
    if (!this.nativeReadyNotified) {
      this.nativeReadyNotified = true;
      const nativeApp = (
        window as unknown as { NativeApp?: { onGameReady?: () => void } }
      ).NativeApp;
      if (nativeApp && typeof nativeApp.onGameReady === 'function') {
        try {
          nativeApp.onGameReady();
        } catch {
          // ignore
        }
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || this.paused) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    this.heldKeys.add(e.code);
    if (e.repeat) return;

    soundEngine.unlock();
    if (e.code === 'Space') {
      e.preventDefault();
      this.edgeSwing = true;
    } else if (e.code === 'KeyQ') {
      this.edgeHook = true;
    } else if (e.code === 'KeyE') {
      this.edgeSmash = true;
    } else if (e.code === 'KeyR') {
      this.edgeMystic = true;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.edgeDash = true;
    } else if (e.code === 'KeyF') {
      this.edgeRally = true;
    } else if (e.code === 'Digit1') {
      this.edgeEmote = 'laugh';
    } else if (e.code === 'Digit2') {
      this.edgeEmote = 'oh_yes';
    } else if (e.code === 'Digit3') {
      this.edgeEmote = 'help';
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNdc.active = true;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.active || this.paused) return;
    if (e.target !== this.renderer.domElement) return;
    soundEngine.unlock();
    if (e.button === 0) this.edgeSwing = true;
    else if (e.button === 2) this.edgeSmash = true;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.active && !this.paused && e.target === this.renderer.domElement) {
      e.preventDefault();
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.active || this.paused) return;
    this.camZoomHeight = THREE.MathUtils.clamp(this.camZoomHeight + e.deltaY * 0.014, 15, 31);
  };

  private handleVisibilityChange = (): void => {
    const hidden = typeof document !== 'undefined' && document.hidden;
    this.tabHidden = hidden;
    soundEngine.setBackgroundPaused(hidden);
    if (hidden) {
      this.heldKeys.clear();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    } else if (!this.disposed && !this.suspended) {
      this.lastFrameTime = performance.now();
      this.tick();
    }
  };

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.stopMusic();
    soundEngine.updateLowHpHeartbeat(1, false, 1);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    if (this.skyTex) this.skyTex.dispose();
    if (this.sunHaloTex) this.sunHaloTex.dispose();
    this.sunCoreMat?.dispose();
    this.sunHaloMat?.dispose();
    for (const bm of this.sunBeamMats) bm.dispose();
    for (const b of this.sunBeams) b.geometry.dispose();
    this.lightningBolt?.geometry.dispose();
    this.lightningMat?.dispose();
    if (this.composer) this.composer.dispose();
    this.sharedCoinGeo?.dispose();
    this.sharedCoinMat?.dispose();
    this.sharedHookChainGeo?.dispose();
    for (const mat of this.sharedHookChainMats.values()) mat.dispose();
    this.sharedHookChainMats.clear();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
