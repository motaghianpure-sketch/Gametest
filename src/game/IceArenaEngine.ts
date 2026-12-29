import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GameSimulation } from '../shared/simulation.ts';
import {
  ARENA_RADIUS,
  Difficulty,
  FighterInput,
  GameEvent,
  GameMode,
  HeroStyle,
  MatchSnapshot,
  REALM_PRESETS,
  RealmId,
  TEAM_META,
  TeamId,
  VoiceEmote,
  getHeroPreset,
} from '../shared/types.ts';
import { soundEngine } from './audio.ts';
import {
  HeroRig,
  NpcRig,
  VoxelTexturePack,
  createAnimalVoxelModel,
  createBrickModel,
  createBulletModel,
  createDaggerModel,
  createFireballModel,
  createFlyingCleaverModel,
  createHeroVoxelModel,
  createHookHeadModel,
  createNpcVoxelModel,
  createPigeonModel,
  createRealmLandmarkPillar,
  createResourceVoxelModel,
  createScissorWaveModel,
  createSkyDomeTexture,
  createTeamCampHearth,
  createVolcanoTrapModel,
  createVoxelTexturePack,
} from './voxelModels.ts';

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  big?: boolean;
}

export interface HudUpdatePayload {
  snapshot: MatchSnapshot;
  localPlayerId: string;
  heartPulse: number;
  toast: string | null;
  levelUpBanner: { level: number; id: number } | null;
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
  private localPlayerId = 'local_player';
  private offlineSim: GameSimulation | null = null;
  private currentSnapshot: MatchSnapshot | null = null;
  private onlineSendAccum = 0;
  private onSendOnlineInput: ((input: FighterInput) => void) | null = null;

  // Callbacks to React HUD
  private onHudUpdate: (payload: HudUpdatePayload) => void;
  private onCallout: (callout: FloatingCallout) => void;
  private hudThrottleAccum = 0;
  private nextCalloutId = 1;
  private processedEventIds = new Set<number>();

  // Camera follow & juice
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camZoomHeight = 22;
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Realm environment handles for live theme switching
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private skyTex: THREE.CanvasTexture | null = null;
  private auroraMeshes: THREE.Mesh[] = [];
  private seaMat!: THREE.MeshStandardMaterial;
  private iceTopMat!: THREE.MeshPhysicalMaterial;
  private cliffSideMat!: THREE.MeshStandardMaterial;
  private rimCliffMat!: THREE.MeshStandardMaterial;
  private spireMat!: THREE.MeshStandardMaterial;
  private causewayMat!: THREE.MeshStandardMaterial;
  private landmarkGroup = new THREE.Group();
  private scatterGroup = new THREE.Group();
  private landmarkLanterns: THREE.Object3D[] = [];
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private centerLight!: THREE.PointLight;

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
  private projectileMeshes = new Map<string, THREE.Group>();
  private hookVisuals = new Map<string, { head: THREE.Group; chain: THREE.Mesh }>();
  private aimArrow!: THREE.Group;
  private voxelClouds: THREE.Group[] = [];
  private centerRingMat!: THREE.MeshBasicMaterial;
  private hearthFlames: THREE.Object3D[] = [];

  // Pooled particles + shockwaves + pixelated skate trails + BLOOD SPLATTERS & TRAILS + snow/embers
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private readonly MAX_PARTICLES = 380;

  private shockwaves: Shockwave[] = [];

  private skateTrailMesh!: THREE.InstancedMesh;
  private skateTrails: Array<{ active: boolean; x: number; z: number; angle: number; life: number; maxLife: number }> = [];
  private readonly MAX_SKATE_TRAILS = 150;
  private skateTrailAccum = 0;

  private bloodDecalMesh!: THREE.InstancedMesh;
  private bloodDecals: Array<{ active: boolean; x: number; z: number; angle: number; size: number; life: number; maxLife: number }> = [];
  private readonly MAX_BLOOD_DECALS = 220;
  private bloodTrailAccum = 0;

  private snowMesh!: THREE.InstancedMesh;
  private snowMat!: THREE.MeshBasicMaterial;
  private snowflakes: AmbientMote[] = [];
  private readonly SNOW_COUNT = 220;

  // Input state
  private heldKeys = new Set<string>();
  private edgeSwing = false;
  private edgeSmash = false;
  private edgeDash = false;
  private edgeHook = false;
  private edgeRally = false;
  private edgeEmote: VoiceEmote | undefined;
  private pointerNdc = { x: 0, y: 0, active: false };
  private touchMove = { x: 0, z: 0 };
  private aimStick = { x: 0, z: 0, active: false, autoSwingAccum: 0 };

  // HUD notifications
  private activeToast: string | null = null;
  private toastTimer = 0;
  private levelBanner: { level: number; id: number } | null = null;
  private levelBannerTimer = 0;
  private victorySoundPlayed = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (payload: HudUpdatePayload) => void,
    onCallout: (callout: FloatingCallout) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onCallout = onCallout;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(initW, initH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c213c);
    this.scene.fog = new THREE.FogExp2(0x123359, 0.0068);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.5, 360);
    this.camera.position.set(0, 26, 24);
    this.camera.lookAt(0, 0, 0);

    // Restored dreamy ambient bloom & soft blur glow (vibrant without washing out!)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.34, 0.56, 0.78);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createVoxelTexturePack(maxAniso);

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
    this.hemiLight = new THREE.HemisphereLight(0xbbe4ff, 0x1e3a5f, 1.15);
    this.scene.add(this.hemiLight);

    const key = new THREE.DirectionalLight(0xfff1d6, 1.92);
    key.position.set(34, 52, 26);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 150;
    const d = 38;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2.5;
    this.scene.add(key);
    this.scene.add(key.target);
    this.keyLight = key;

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rim.position.set(-30, 24, -32);
    this.scene.add(rim);

    // Rich ambient accent point lights
    this.centerLight = new THREE.PointLight(0xfbbf24, 2.15, 28, 1.7);
    this.centerLight.position.set(0, 5.2, 0);
    this.scene.add(this.centerLight);

    const blueHearthLight = new THREE.PointLight(0x38bdf8, 1.65, 20, 1.85);
    blueHearthLight.position.set(TEAM_META.blue.baseX, 3.4, TEAM_META.blue.baseZ);
    this.scene.add(blueHearthLight);

    const redHearthLight = new THREE.PointLight(0xf97316, 1.65, 20, 1.85);
    redHearthLight.position.set(TEAM_META.red.baseX, 3.4, TEAM_META.red.baseZ);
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

    // 3. Main Playable Glacier / Realm Plateau (Minecraft-Medium Bump-Mapped Voxel Relief!)
    const plateauGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 3.4, 2.3, 64);
    this.iceTopMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.realmFloors.glacier,
      bumpMap: this.textures.floorBump,
      bumpScale: 0.14,
      color: 0xe6f7ff,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
    });
    this.cliffSideMat = new THREE.MeshStandardMaterial({
      color: 0x3b82c4,
      roughness: 0.55,
      metalness: 0.14,
    });
    const plateau = new THREE.Mesh(plateauGeo, [
      this.cliffSideMat,
      this.iceTopMat,
      this.cliffSideMat,
    ]);
    plateau.position.y = -1.15;
    plateau.receiveShadow = true;
    this.scene.add(plateau);

    // 3.5 Minecraft-Medium Stepped Causeway Lanes & Center Arena Compass!
    this.causewayMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowBank,
      color: 0x93c5fd,
      roughness: 0.55,
      metalness: 0.18,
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

    // 5. Team Base Camp Hearths
    (['blue', 'red'] as TeamId[]).forEach((team) => {
      const hearth = createTeamCampHearth(team, this.textures);
      hearth.position.set(TEAM_META[team].baseX, 0, TEAM_META[team].baseZ);
      this.scene.add(hearth);
      const flame = hearth.getObjectByName('hearthFlame');
      if (flame) this.hearthFlames.push(flame);
    });

    // 6. Perimeter Cliffs & Distant Spires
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
  }

  public applyRealm(realm: RealmId): void {
    this.currentRealm = realm;
    const cfg = REALM_PRESETS.find((r) => r.id === realm) ?? REALM_PRESETS[0];

    // Sky Dome Gradient + Stars
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyDomeTexture(cfg.skyTopHex, cfg.skyHorizonHex);
    this.skyDomeMat.map = this.skyTex;
    this.skyDomeMat.needsUpdate = true;

    // Fog & Background
    this.scene.background = new THREE.Color(cfg.fogHex);
    this.scene.fog = new THREE.FogExp2(cfg.fogHex, 0.0072);

    // Aurora Ribbons
    this.auroraMeshes.forEach((m, i) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(i % 2 === 0 ? cfg.auroraHex1 : cfg.auroraHex2);
    });

    // Lighting mood
    this.keyLight.color.setHex(cfg.keyLightHex);
    this.hemiLight.color.setHex(cfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);

    // Floor & Surrounding Basin (Minecraft-Medium material feel per biome!)
    this.iceTopMat.map = this.textures.realmFloors[realm];
    this.iceTopMat.color.setHex(
      realm === 'volcano'
        ? 0xd6d3d1
        : realm === 'crystal_forest'
          ? 0xecfccb
          : realm === 'citadel'
            ? 0xe2e8f0
            : 0xffffff
    );
    this.iceTopMat.roughness =
      realm === 'glacier' ? 0.22 : realm === 'crystal_forest' ? 0.8 : realm === 'volcano' ? 0.62 : 0.34;
    this.iceTopMat.clearcoat =
      realm === 'glacier' ? 0.78 : realm === 'crystal_forest' ? 0.06 : realm === 'citadel' ? 0.42 : 0.14;
    this.iceTopMat.needsUpdate = true;

    this.cliffSideMat.color.setHex(cfg.cliffHex);
    this.rimCliffMat.color.setHex(
      realm === 'volcano' ? 0x57534e : realm === 'crystal_forest' ? 0x4d7c0f : 0xe2f2ff
    );
    this.spireMat.color.setHex(cfg.cliffHex);
    if (this.causewayMat) {
      this.causewayMat.color.setHex(
        realm === 'volcano'
          ? 0x44403c
          : realm === 'crystal_forest'
            ? 0xa16207
            : realm === 'citadel'
              ? 0xcbd5e1
              : 0x7dd3fc
      );
    }

    this.seaMat.color.setHex(cfg.seaHex);
    this.seaMat.emissive.setHex(realm === 'volcano' ? 0xea580c : 0x000000);
    this.seaMat.emissiveIntensity = realm === 'volcano' ? 0.85 : 0;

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

    // Rebuild 3D Biome Ground Scatter Details (ice shards, volcanic basalt/magma pebbles, forest wildflowers & grass, citadel flagstones!)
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
      this.syncVisualEntities(this.currentSnapshot, 0.016);
    }
  }

  private buildBiomeGroundScatter(realm: RealmId): void {
    const count = 92;
    const geo =
      realm === 'glacier'
        ? new THREE.OctahedronGeometry(0.45, 0)
        : realm === 'crystal_forest'
          ? new THREE.BoxGeometry(0.32, 0.52, 0.32)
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
        : realm === 'glacier'
          ? new THREE.MeshPhysicalMaterial({
              color: 0xffffff,
              roughness: 0.16,
              metalness: 0.1,
              clearcoat: 0.9,
              emissive: 0x0c4a6e,
              emissiveIntensity: 0.25,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xffffff,
              roughness: 0.72,
              metalness: 0.08,
            });

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.receiveShadow = true;
    const palette =
      realm === 'glacier'
        ? [0xbae6fd, 0x7dd3fc, 0xe0f2fe, 0x38bdf8]
        : realm === 'volcano'
          ? [0x292524, 0x44403c, 0xea580c, 0xf97316]
          : realm === 'crystal_forest'
            ? [0x22c55e, 0x4ade80, 0xfacc15, 0xf472b6, 0x16a34a]
            : [0x94a3b8, 0xcbd5e1, 0xfbbf24, 0x64748b];
    const tmpCol = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Deterministic organic distribution avoiding center crown & camps
      const goldenAngle = i * 2.39996323;
      const dist = 12.5 + ((i * 37.3) % (ARENA_RADIUS - 17.5));
      const x = Math.cos(goldenAngle) * dist;
      const z = Math.sin(goldenAngle) * dist;
      // Keep highway slightly clearer
      const sx = 0.55 + ((i * 19) % 10) * 0.11;
      const sy = realm === 'crystal_forest' ? 0.5 + ((i * 13) % 7) * 0.14 : 0.4 + ((i * 11) % 8) * 0.12;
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

  public previewHero(style: HeroStyle): void {
    this.previewStyle = style;
    if (!this.active) {
      this.rebuildPreviewWorld(this.currentRealm, style);
    }
  }

  public switchLocalHero(style: HeroStyle, name?: string): void {
    this.previewStyle = style;
    if (!this.active) {
      this.rebuildPreviewWorld(this.currentRealm, style);
      return;
    }
    if (this.mode === 'offline' && this.offlineSim) {
      const changed = this.offlineSim.switchFighterStyle(this.localPlayerId, style, name);
      if (changed) {
        this.currentSnapshot = this.offlineSim.getSnapshot(false);
        this.syncVisualEntities(this.currentSnapshot, 0.016);
        const me = this.currentSnapshot.fighters.find((f) => f.id === this.localPlayerId);
        if (me) {
          this.spawnBurst(me.x, 1.4, me.z, 18, 0xfde047, 8, 1.0, 8);
          this.spawnShockwave(me.x, me.z, 0x38bdf8, 3.6, 0.36);
        }
        this.onHudUpdate({
          snapshot: this.currentSnapshot,
          localPlayerId: this.localPlayerId,
          heartPulse: 0,
          toast: `کاراکتر تغییر کرد: ${getHeroPreset(style).titleFa}`,
          levelUpBanner: this.levelBanner,
        });
      }
    }
  }

  private rebuildPreviewWorld(realm: RealmId, style: HeroStyle): void {
    this.clearDynamicEntities();
    const previewSim = new GameSimulation('normal');
    previewSim.initOffline(getHeroPreset(style).titleFa, style, 'normal', realm);
    const snap = previewSim.getSnapshot(true);
    // Spotlight the player's selected hero right up front so tapping any character visibly changes them!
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
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.MAX_PARTICLES; i++) {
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

    // 2. Pooled Ground Impact Shockwave Rings (for Overhead Slam, Spin Smash, Yeti Slam!)
    const swGeo = new THREE.RingGeometry(0.62, 1.0, 28).rotateX(-Math.PI / 2);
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

    // 2.5 Pooled Pixelated Skate-Scratch Ice Trails (crisp white pixel marks carved behind moving players!)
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
    this.skateTrailMesh = new THREE.InstancedMesh(trGeo, trMat, this.MAX_SKATE_TRAILS);
    this.skateTrailMesh.frustumCulled = false;
    this.skateTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.MAX_SKATE_TRAILS; i++) {
      this.skateTrails.push({ active: false, x: 0, z: 0, angle: 0, life: 0, maxLife: 1.6 });
      _mat4.makeScale(0, 0, 0);
      this.skateTrailMesh.setMatrixAt(i, _mat4);
    }
    this.skateTrailMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skateTrailMesh);

    // 2.6 Pooled Pixelated Crimson Blood Splatters & Trails on Ice/Grass/Basalt!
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
    this.bloodDecalMesh = new THREE.InstancedMesh(bdGeo, bdMat, this.MAX_BLOOD_DECALS);
    this.bloodDecalMesh.frustumCulled = false;
    this.bloodDecalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.MAX_BLOOD_DECALS; i++) {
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
    this.snowMesh = new THREE.InstancedMesh(sGeo, this.snowMat, this.SNOW_COUNT);
    this.snowMesh.frustumCulled = false;
    for (let i = 0; i < this.SNOW_COUNT; i++) {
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
    const count = heavy ? 22 : 12;
    this.spawnBurst(x, 1.15, z, count, 0xdc2626, heavy ? 11.5 : 8.5, heavy ? 1.15 : 0.85, heavy ? 8.5 : 6.2);
    this.spawnBurst(x, 1.0, z, Math.floor(count * 0.6), 0x991b1b, heavy ? 8.5 : 6.0, heavy ? 0.95 : 0.72, 5.2);
    const stains = heavy ? 4 : 2;
    for (let i = 0; i < stains; i++) {
      this.spawnBloodStain(
        x + (Math.random() - 0.5) * (heavy ? 2.4 : 1.1),
        z + (Math.random() - 0.5) * (heavy ? 2.4 : 1.1),
        heavy ? 1.65 : 1.05,
        14
      );
    }
  }

  private setupAmbientPreviewWorld(realm: RealmId): void {
    this.applyRealm(realm);
    this.rebuildPreviewWorld(realm, this.previewStyle);
  }

  public startOfflineMatch(
    playerName: string,
    style: HeroStyle,
    difficulty: Difficulty,
    realm: RealmId
  ): void {
    this.clearDynamicEntities();
    this.mode = 'offline';
    this.paused = false;
    this.active = true;
    this.victorySoundPlayed = false;
    this.processedEventIds.clear();
    this.onSendOnlineInput = null;

    this.offlineSim = new GameSimulation(difficulty);
    this.localPlayerId = this.offlineSim.initOffline(playerName, style, difficulty, realm);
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

  public stopToMenu(realm?: RealmId): void {
    this.active = false;
    this.paused = false;
    this.offlineSim = null;
    this.onSendOnlineInput = null;
    this.heldKeys.clear();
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

  public triggerAction(action: 'swing' | 'smash' | 'dash' | 'hook' | 'rally'): void {
    soundEngine.unlock();
    if (action === 'swing') this.edgeSwing = true;
    else if (action === 'smash') this.edgeSmash = true;
    else if (action === 'dash') this.edgeDash = true;
    else if (action === 'hook') this.edgeHook = true;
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

    for (const mesh of this.projectileMeshes.values()) this.scene.remove(mesh);
    this.projectileMeshes.clear();

    for (const hv of this.hookVisuals.values()) {
      this.scene.remove(hv.head);
      this.scene.remove(hv.chain);
    }
    this.hookVisuals.clear();

    // Clear blood splatters between matches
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

  private projectCallout(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    color: string,
    big = false
  ): void {
    _vec3.set(wx, wy, wz);
    _vec3.project(this.camera);
    if (_vec3.z > 1) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const sx = (_vec3.x * 0.5 + 0.5) * width;
    const sy = (-_vec3.y * 0.5 + 0.5) * height;
    this.onCallout({ id: this.nextCalloutId++, x: sx, y: sy, text, color, big });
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
          this.spawnBurst(ev.x, 1.1, ev.z, 10, 0xfef08a, 9.5, 0.85, 6.5);
          this.spawnBurst(ev.x, 1.1, ev.z, 6, 0x94a3b8, 6.5, 1.0, 5);
        } else if (ev.resourceKind === 'tree') {
          this.spawnBurst(ev.x, 1.8, ev.z, 9, 0x16a34a, 6.5, 1.0, 5);
          this.spawnBurst(ev.x, 2.2, ev.z, 7, 0xf0f9ff, 5, 1.1, 4.5);
        } else if (ev.resourceKind === 'crystal') {
          this.spawnBurst(ev.x, 1.3, ev.z, 14, 0xfbbf24, 9.5, 1.0, 7.5);
        } else {
          // Juicy combat hit: sparks + rich pixelated BLOOD SPLATTER + pain groan!
          this.spawnBurst(ev.x, 1.3, ev.z, 8, 0xfef08a, 9, 0.85, 6.5);
          this.spawnBloodSplash(ev.x, ev.z, (ev.damage ?? 0) >= 32);
          this.spawnShockwave(ev.x, ev.z, 0xfde047, 2.4, 0.25);
        }

        if (involvesLocal) {
          soundEngine.playHit(ev.resourceKind);
          this.shakeIntensity = Math.min(
            1.15,
            this.shakeIntensity + (ev.targetId === this.localPlayerId ? 0.55 : 0.3)
          );
          if (ev.comicWord) {
            this.projectCallout(
              ev.x,
              2.6,
              ev.z,
              ev.comicWord,
              ev.targetId === this.localPlayerId ? '#fb7185' : '#fde047',
              ev.comicWord.length > 5
            );
          } else if (ev.amount && ev.actorId === this.localPlayerId) {
            this.projectCallout(ev.x, 2.4, ev.z, `+${ev.amount} سودو`, '#fbbf24');
          }
        }
      } else if (ev.type === 'hook_cast') {
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playHookCast();
        }
      } else if (ev.type === 'hook_hit') {
        this.spawnBloodSplash(ev.x, ev.z, false);
        this.spawnBurst(ev.x, 1.3, ev.z, 12, 0xe2e8f0, 9.5, 0.85, 6.5);
        this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 3.0, 0.3);
        if (involvesLocal) {
          soundEngine.playHookLatch();
          this.shakeIntensity = Math.min(1.2, this.shakeIntensity + 0.5);
          if (ev.actorId === this.localPlayerId) {
            const cheer = soundEngine.playPersianCheer();
            this.projectCallout(ev.x, 3.0, ev.z, `${cheer} گرفتمت!`, '#38bdf8', true);
          } else {
            this.projectCallout(ev.x, 3.0, ev.z, 'قلاب شدی!', '#fb7185', true);
          }
        }
      } else if (ev.type === 'pistol_shot') {
        this.spawnBurst(ev.x, 1.35, ev.z, 7, 0xfef08a, 8.5, 0.65, 3.5);
        this.spawnBurst(ev.x, 1.35, ev.z, 4, 0xf97316, 6.0, 0.55, 2.5);
        if (involvesLocal) {
          soundEngine.playPistolShot();
        }
      } else if (ev.type === 'hero_special') {
        const style = ev.heroStyle;
        if (style === 'viking') {
          // میرقلی — پرتاب آجر انفجاری + جونِ مِنی!
          this.spawnBurst(ev.x, 1.4, ev.z, 16, 0xdc2626, 9, 1.0, 6);
          this.spawnShockwave(ev.x, ev.z, 0xf97316, 3.6, 0.35);
          soundEngine.playMirGholiSpecial();
          this.projectCallout(ev.x, 3.25, ev.z, ev.phraseFa || 'جونِ مِنی! 🧱', '#fb923c', true);
        } else if (style === 'crown') {
          // عقاب‌علی — تیربار چرخشی ۳۶۰° + صدای عقاب!
          this.spawnBurst(ev.x, 1.4, ev.z, 22, 0xfde047, 13, 0.9, 5);
          this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 5.2, 0.42);
          soundEngine.playOghabAliSpecial();
          this.projectCallout(ev.x, 3.25, ev.z, 'عقاب‌علی! 🦅', '#fde047', true);
        } else if (style === 'beanie') {
          // پیتر — چرخ‌چوگان تندباد + برو کنار بزار باد بیاد!
          this.spawnBurst(ev.x, 1.1, ev.z, 26, 0xbae6fd, 14, 1.15, 7);
          this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.6, 0.48);
          this.spawnShockwave(ev.x, ev.z, 0xe0f2fe, 4.0, 0.38);
          soundEngine.playPeterSpecial();
          this.projectCallout(ev.x, 3.3, ev.z, ev.phraseFa || 'برو کنار بزار باد بیاد! 🌪️', '#7dd3fc', true);
        } else if (style === 'ushanka') {
          // وثوق‌علی — پرتاب کبوتر + داش ما خودمون اینکاره‌ایم + صدای مرغ ۱ ثانیه!
          this.spawnBurst(ev.x, 1.5, ev.z, 18, 0xf8fafc, 8.5, 0.95, 6.5);
          this.spawnShockwave(ev.x, ev.z, 0x34d399, 3.8, 0.36);
          soundEngine.playVosoughAliSpecial();
          this.projectCallout(ev.x, 3.3, ev.z, ev.phraseFa || 'داش ما خودمون اینکاره‌ایم! 🕊️', '#6ee7b7', true);
        } else if (style === 'commander') {
          // فرمانده سفیر — باران ۳ چاقوی تاکتیکال کوماندویی!
          this.spawnBurst(ev.x, 1.4, ev.z, 18, 0x4ade80, 10, 0.9, 6);
          this.spawnBurst(ev.x, 1.4, ev.z, 10, 0xe2e8f0, 9, 0.8, 5);
          this.spawnShockwave(ev.x, ev.z, 0x4ade80, 4.0, 0.36);
          soundEngine.playSafirSpecial();
          this.projectCallout(ev.x, 3.3, ev.z, ev.phraseFa || 'حمله تاکتیکال! 🔪', '#4ade80', true);
        } else if (style === 'butcher') {
          // قصاب — پرتاب ساطور چرخشی پرقدرت!
          this.spawnBurst(ev.x, 1.4, ev.z, 20, 0xdc2626, 10.5, 1.05, 6.5);
          this.spawnBurst(ev.x, 1.4, ev.z, 12, 0xfef08a, 9, 0.85, 5.5);
          this.spawnShockwave(ev.x, ev.z, 0xef4444, 4.4, 0.38);
          soundEngine.playButcherSpecial();
          this.projectCallout(ev.x, 3.3, ev.z, ev.phraseFa || 'گوشتت با منه! 🥩', '#f87171', true);
        } else if (style === 'zoleikha') {
          // زلیخا — موج قیچیِ رعدآسا!
          this.spawnBurst(ev.x, 1.45, ev.z, 20, 0xf472b6, 11, 0.95, 6.5);
          this.spawnBurst(ev.x, 1.45, ev.z, 14, 0xfde047, 9.5, 0.85, 5.5);
          this.spawnShockwave(ev.x, ev.z, 0xf472b6, 4.2, 0.38);
          soundEngine.playZoleikhaSpecial();
          this.projectCallout(ev.x, 3.3, ev.z, ev.phraseFa || 'بُریدمت رفت! ✂️', '#f472b6', true);
        }
        if (ev.actorId === this.localPlayerId) {
          this.hitstopTimer = 0.04;
          this.shakeIntensity = Math.min(1.3, this.shakeIntensity + 0.55);
        }
      } else if (ev.type === 'brick_explode') {
        this.spawnBurst(ev.x, 1.1, ev.z, 34, 0xf97316, 15, 1.3, 10.5);
        this.spawnBurst(ev.x, 1.1, ev.z, 22, 0xb91c1c, 13, 1.2, 9);
        this.spawnBurst(ev.x, 1.2, ev.z, 18, 0xfef08a, 12, 1.1, 8);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xf97316, 6.0, 0.48);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 4.2, 0.36);
        soundEngine.playExplosion();
        if (involvesLocal) {
          this.shakeIntensity = Math.min(1.5, this.shakeIntensity + 0.9);
          this.projectCallout(ev.x, 3.2, ev.z, ev.comicWord || 'بووووم! آجر! 💥', '#fb923c', true);
        }
      } else if (ev.type === 'pigeon_hit') {
        if (ev.heroStyle === 'butcher') {
          // Heavy crimson cleave burst from Butcher's spinning cleaver!
          this.spawnBurst(ev.x, 1.4, ev.z, 26, 0xdc2626, 12, 1.1, 8.5);
          this.spawnBurst(ev.x, 1.4, ev.z, 14, 0xe2e8f0, 10, 0.95, 7);
          this.spawnBloodSplash(ev.x, ev.z, true);
          this.spawnShockwave(ev.x, ev.z, 0xef4444, 5.0, 0.42);
        } else if (ev.heroStyle === 'zoleikha') {
          // Sparkling magenta & golden snip burst from Zoleikha's scissor wave!
          this.spawnBurst(ev.x, 1.45, ev.z, 24, 0xf472b6, 11.5, 1.0, 8.0);
          this.spawnBurst(ev.x, 1.45, ev.z, 14, 0xfde047, 9.5, 0.9, 6.8);
          this.spawnBloodSplash(ev.x, ev.z, false);
          this.spawnShockwave(ev.x, ev.z, 0xf472b6, 4.5, 0.38);
        } else {
          // Comedic explosion of crisp white/silver pigeon feathers!
          this.spawnBurst(ev.x, 1.5, ev.z, 26, 0xf8fafc, 10.5, 1.05, 8.5);
          this.spawnBurst(ev.x, 1.4, ev.z, 12, 0x94a3b8, 8.0, 0.9, 6.5);
          this.spawnBloodSplash(ev.x, ev.z, false);
          this.spawnShockwave(ev.x, ev.z, 0xe2e8f0, 4.2, 0.38);
        }
        if (involvesLocal) {
          soundEngine.playHit();
          this.shakeIntensity = Math.min(1.25, this.shakeIntensity + 0.6);
          const color =
            ev.heroStyle === 'butcher'
              ? '#f87171'
              : ev.heroStyle === 'zoleikha'
                ? '#f472b6'
                : '#f8fafc';
          this.projectCallout(ev.x, 3.1, ev.z, ev.comicWord || 'پَرپَر شدی! 🕊️', color, true);
        }
      } else if (ev.type === 'fireball_cast') {
        this.spawnBurst(ev.x, 1.5, ev.z, 10, 0xf97316, 7.5, 0.9, 5);
        soundEngine.playFireball();
      } else if (ev.type === 'fireball_hit') {
        this.spawnBurst(ev.x, 1.3, ev.z, 20, 0xf97316, 11, 1.1, 7.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xf97316, 3.5, 0.35);
        if (involvesLocal) {
          soundEngine.playExplosion();
          this.shakeIntensity = Math.min(1.3, this.shakeIntensity + 0.65);
          this.projectCallout(ev.x, 2.9, ev.z, ev.comicWord || 'آخ سوختم!', '#fb923c', true);
        }
      } else if (ev.type === 'trap_explode') {
        this.spawnBurst(ev.x, 0.8, ev.z, 34, 0xf97316, 15, 1.35, 11);
        this.spawnBurst(ev.x, 1.0, ev.z, 20, 0xfef08a, 12, 1.15, 9);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xef4444, 6.2, 0.5);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 4.2, 0.38);
        soundEngine.playTrapExplosion();
        if (involvesLocal) {
          this.shakeIntensity = Math.min(1.5, this.shakeIntensity + 0.95);
          this.projectCallout(ev.x, 3.3, ev.z, 'بووووم! تله انفجاری! 💥', '#f97316', true);
        }
      } else if (ev.type === 'smash') {
        const col = ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e;
        this.spawnBurst(ev.x, 0.85, ev.z, 24, col, 13, 1.15, 5.5);
        this.spawnShockwave(ev.x, ev.z, col, 5.0, 0.44);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 3.6, 0.34);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playSmash();
          this.hitstopTimer = 0.048;
          this.shakeIntensity = Math.min(1.3, this.shakeIntensity + 0.7);
        }
      } else if (ev.type === 'dash') {
        this.spawnBurst(ev.x, 0.3, ev.z, 12, 0xe0f2fe, 6, 0.95, 3.8);
        if (ev.actorId === this.localPlayerId) soundEngine.playDash();
      } else if (ev.type === 'npc_killed') {
        this.spawnBurst(ev.x, 1.3, ev.z, 24, 0xfbbf24, 10.5, 1.2, 8.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xfbbf24, 3.8, 0.38);

        if (ev.actorId) this.spawnBurst(ev.x, 1.4, ev.z, 6, 0xfde047, 5, 1.15, 9, ev.actorId);
        if (ev.teammateId) this.spawnBurst(ev.x, 1.4, ev.z, 6, 0x38bdf8, 5, 1.15, 9, ev.teammateId);

        if (involvesLocal) {
          soundEngine.playDeathScream(false);
          soundEngine.playSudoPickup(true);
          const myShare = ev.actorId === this.localPlayerId ? ev.amount : ev.teammateAmount;
          this.projectCallout(
            ev.x,
            3.1,
            ev.z,
            `+${ev.amount ?? 0} خودت · +${ev.teammateAmount ?? 0} هم‌تیمی!`,
            '#fcd34d',
            true
          );
          this.showToast(
            ev.actorId === this.localPlayerId
              ? `غارت مشترک! +${myShare} سودو برای تو و +${ev.teammateAmount} برای هم‌تیمی`
              : `هم‌تیمی‌ات ان‌پی‌سی زد! +${myShare} سودو سهم تو رسید`
          );
        }
      } else if (ev.type === 'resource_broken') {
        const col =
          ev.resourceKind === 'crystal'
            ? 0xfbbf24
            : ev.resourceKind === 'iron'
              ? 0xcbd5e1
              : 0x22c55e;
        this.spawnBurst(ev.x, 1.4, ev.z, 20, col, 9.5, 1.15, 7.5);
        this.spawnShockwave(ev.x, ev.z, col, 3.1, 0.32);
        if (ev.teammateId) this.spawnBurst(ev.x, 1.4, ev.z, 4, 0xfde047, 4, 1.0, 8, ev.teammateId);
        if (involvesLocal) {
          soundEngine.playSudoPickup(true);
          this.projectCallout(
            ev.x,
            2.7,
            ev.z,
            `+${(ev.amount ?? 0) + (ev.teammateAmount ?? 0)} سودو!`,
            '#fbbf24',
            true
          );
        }
      } else if (ev.type === 'player_killed') {
        this.spawnBurst(ev.x, 1.5, ev.z, 26, 0xfbbf24, 11.5, 1.25, 9.5);
        this.spawnBloodSplash(ev.x, ev.z, true);
        this.spawnShockwave(ev.x, ev.z, 0xdc2626, 4.8, 0.45);
        soundEngine.playDeathScream(true);
        if (involvesLocal) {
          soundEngine.playKnockout();
          this.shakeIntensity = Math.min(1.4, this.shakeIntensity + 0.85);
          if (ev.actorId === this.localPlayerId) {
            const cheer = soundEngine.playPersianCheer();
            this.projectCallout(ev.x, 3.2, ev.z, `${cheer} حریف ناک‌اوت شد!`, '#38bdf8', true);
            this.showToast('منابع حریف را به دست آوردی! سکه‌های سودو را جمع کن!');
          } else if (ev.targetId === this.localPlayerId) {
            this.projectCallout(ev.x, 3.2, ev.z, 'آآآآآخ! ناک‌اوت شدی! 💀', '#fb7185', true);
            this.showToast('ناک‌اوت شدی! تا چند ثانیه دیگر در کمپ تیم برمی‌گردی...');
          }
        }
      } else if (ev.type === 'sudo_pickup') {
        this.spawnBurst(ev.x, 0.8, ev.z, 8, 0xfde047, 6, 0.9, 5);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playSudoPickup(false);
          this.projectCallout(ev.x, 2.3, ev.z, `+${ev.amount ?? 0} سودو`, '#fde047');
        }
      } else if (ev.type === 'level_up') {
        this.spawnBurst(ev.x, 0.6, ev.z, 30, 0xfbbf24, 5.5, 1.25, 14.5);
        this.spawnBurst(ev.x, 1.0, ev.z, 16, 0x38bdf8, 8, 1.0, 10.5);
        this.spawnShockwave(ev.x, ev.z, 0xfde047, 5.2, 0.55);
        if (ev.actorId === this.localPlayerId) {
          soundEngine.playLevelUp();
          const cheer = soundEngine.playPersianCheer();
          this.levelBanner = { level: ev.level ?? 2, id: ev.id };
          this.levelBannerTimer = 2.6;
          this.projectCallout(ev.x, 3.5, ev.z, `${cheer} سطح ${ev.level}!`, '#fde047', true);
        }
      } else if (ev.type === 'yeti_slam') {
        this.spawnBurst(ev.x, 0.5, ev.z, 26, 0x7dd3fc, 13.5, 1.35, 7.5);
        this.spawnShockwave(ev.x, ev.z, 0x38bdf8, 5.6, 0.48);
        soundEngine.playYetiSlam();
        this.shakeIntensity = Math.min(1.15, this.shakeIntensity + 0.55);
      } else if (ev.type === 'rally') {
        this.spawnBurst(
          ev.x,
          0.8,
          ev.z,
          16,
          ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e,
          7,
          1.0,
          9
        );
        this.spawnShockwave(ev.x, ev.z, ev.team === 'blue' ? 0x38bdf8 : 0xf43f5e, 4.5, 0.5);
        if (involvesLocal) {
          soundEngine.playHelpMe();
          this.projectCallout(ev.x, 3.1, ev.z, 'کمکم کن!', '#fca5a5', true);
          this.showToast('کمکم کن! هم‌تیمی به سمتت می‌آید');
        }
      } else if (ev.type === 'emote' && ev.emote) {
        if (ev.emote === 'laugh') {
          soundEngine.playLaugh();
          this.projectCallout(ev.x, 3.1, ev.z, 'ها ها ها! 😂', '#fde047', true);
        } else if (ev.emote === 'oh_yes') {
          const cheer = soundEngine.playPersianCheer();
          this.projectCallout(ev.x, 3.1, ev.z, `${cheer} 🔥`, '#38bdf8', true);
        } else if (ev.emote === 'help') {
          soundEngine.playHelpMe();
          this.projectCallout(ev.x, 3.1, ev.z, 'کمکم کن! 🆘', '#fb7185', true);
        }
      }
    }
  }

  private showToast(msg: string): void {
    this.activeToast = msg;
    this.toastTimer = 2.9;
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

    // Right Attack Joystick takes top priority for directional aiming & rhythmic attacks!
    const aimLen = Math.hypot(this.aimStick.x, this.aimStick.z);
    if (this.aimStick.active && aimLen > 0.16) {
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
    }

    const input: FighterInput = {
      moveX,
      moveZ,
      aimAngle,
      swing: this.edgeSwing,
      smash: this.edgeSmash,
      dash: this.edgeDash,
      hook: this.edgeHook,
      rally: this.edgeRally,
      emote: this.edgeEmote,
    };

    if (this.edgeSwing && me?.alive) {
      const weapon = getHeroPreset(me.style).weapon;
      if (weapon !== 'pistol') {
        soundEngine.playSwing(me.swingCombo, weapon);
      }
    }

    this.edgeSwing = false;
    this.edgeSmash = false;
    this.edgeDash = false;
    this.edgeHook = false;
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
      if (rig && (rig.style !== f.style || rig.team !== f.team)) {
        this.scene.remove(rig.root);
        this.heroRigs.delete(f.id);
        rig = undefined;
      }
      if (!rig) {
        rig = createHeroVoxelModel(f.team, f.style, this.textures);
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
      const stride = Math.sin(this.elapsed * 13 + vp.x * 0.5) * Math.min(1, speed / 9);
      rig.leftFoot.position.z = stride * 0.26;
      rig.rightFoot.position.z = -stride * 0.26;

      // Carve crisp pixelated skate-scratch marks onto the dark ice while moving!
      if (speed > 2.4 && this.skateTrailAccum >= 0.055 && this.currentRealm !== 'crystal_forest') {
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

      // Dynamic fluttering scarf behind the hero
      rig.scarfTail.rotation.x = 0.15 + Math.min(0.6, speed * 0.05) + Math.sin(this.elapsed * 14) * 0.14;
      rig.scarfTail.rotation.y = Math.cos(this.elapsed * 10 + vp.z) * 0.22;

      const swooshMat = rig.swooshArc.material as THREE.MeshBasicMaterial;
      const slamMat = rig.slamArc.material as THREE.MeshBasicMaterial;
      const scaleLevel = 1 + Math.min(0.28, (f.level - 1) * 0.045);

      let extraHopY = Math.abs(stride) * 0.11;
      let leanX = Math.min(0.18, speed * 0.014);
      let lungeZ = 0;

      // --- UPGRADED HERO-SPECIFIC WEAPON & MAGIC SPECIAL ANIMATIONS ---
      const heroWeapon = getHeroPreset(f.style).weapon;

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

      if (f.smashTimer > 0) {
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
          rig.malletGlowMat.emissiveIntensity = 2.2;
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
          // Mir-Gholi (Explosive Brick Throw) & Vosough-Ali (Magic Pigeon Throw) overhead heave!
          rig.bodyGroup.rotation.y = vp.facing;
          const heave = Math.sin(p * Math.PI);
          rig.upperBody.rotation.set(-0.25 + heave * 0.65, 0, 0);
          rig.rightArm.rotation.set(-2.3 + heave * 2.8, 0.2, -0.35);
          rig.leftArm.rotation.set(-1.6 + heave * 2.0, -0.2, 0.45);
          rig.malletPivot.rotation.set(0.2, 0, 0);
          rig.malletGlowMat.emissiveIntensity = 2.0;
          extraHopY = heave * 0.38;
          swooshMat.opacity = 0;
          slamMat.opacity = 0;
        }
      } else if (f.swingTimer > 0) {
        const p = Math.max(0, Math.min(1, 1 - f.swingTimer / 0.32));
        rig.bodyGroup.rotation.y = vp.facing;
        rig.malletGlowMat.emissiveIntensity = 1.45;

        if (heroWeapon === 'pistol') {
          // Oghab-Ali crisp flintlock pistol aim & kickback recoil!
          const kick = Math.sin(p * Math.PI);
          rig.upperBody.rotation.set(-0.12 * kick, -0.18, 0);
          rig.rightArm.rotation.set(-1.45 - kick * 0.48, 0.05, -0.05);
          rig.leftArm.rotation.set(-0.45, 0.25, 0.35);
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
        if (heroWeapon === 'pistol') {
          rig.rightArm.rotation.set(-1.15 + stride * 0.14, 0, -0.08);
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

      rig.bodyGroup.position.set(
        Math.sin(vp.facing) * lungeZ,
        extraHopY,
        Math.cos(vp.facing) * lungeZ
      );
      rig.bodyGroup.rotation.x = leanX;

      rig.dizzyStars.visible = f.stunTimer > 0;
      if (f.stunTimer > 0) rig.dizzyStars.rotation.y = this.elapsed * 8;

      const isLocal = f.id === this.localPlayerId;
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

    // Sync Sudo Coin Drops
    const aliveDropIds = new Set<string>();
    for (const drop of snap.drops) {
      aliveDropIds.add(drop.id);
      let mesh = this.dropMeshes.get(drop.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.48, 0.48, 0.16, 8).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xd97706,
            emissiveIntensity: 0.65,
            roughness: 0.18,
            metalness: 0.88,
          })
        );
        mesh.castShadow = true;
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
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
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

    // Sync Explosive Volcano Traps
    for (const trap of snap.traps ?? []) {
      let mesh = this.trapMeshes.get(trap.id);
      if (!mesh) {
        mesh = createVolcanoTrapModel();
        mesh.position.set(trap.x, 0, trap.z);
        this.scene.add(mesh);
        this.trapMeshes.set(trap.id, mesh);
      }
      const core = mesh.getObjectByName('trapCore');
      const ring = mesh.getObjectByName('trapRing') as THREE.Mesh | undefined;
      if (core) {
        core.visible = trap.armed;
        const p = 0.9 + Math.sin(this.elapsed * 9 + trap.x) * 0.15;
        core.scale.set(p, p, p);
      }
      if (ring) {
        ring.visible = trap.armed;
        (ring.material as THREE.MeshBasicMaterial).opacity =
          0.35 + Math.sin(this.elapsed * 8 + trap.z) * 0.25;
      }
    }

    // Sync All Projectiles: Bricks, Bullets, Pigeons, Tactical Daggers, Flying Cleavers, Scissor Waves & Demon Fireballs!
    const aliveProjIds = new Set<string>();
    for (const proj of snap.projectiles ?? []) {
      aliveProjIds.add(proj.id);
      let mesh = this.projectileMeshes.get(proj.id);
      if (!mesh) {
        if (proj.kind === 'brick') {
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
        } else {
          mesh = createFireballModel();
        }
        this.scene.add(mesh);
        this.projectileMeshes.set(proj.id, mesh);
      }

      if (proj.kind === 'brick') {
        mesh.position.set(proj.x, 1.45 + Math.sin(this.elapsed * 12) * 0.18, proj.z);
        mesh.rotation.x = this.elapsed * 14;
        mesh.rotation.y = this.elapsed * 10;
        if (Math.random() < 0.55) {
          this.spawnBurst(proj.x, 1.4, proj.z, 1, 0xf97316, 2.5, 0.65, 2.0);
        }
      } else if (proj.kind === 'bullet') {
        mesh.position.set(proj.x, 1.32, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), 0);
      } else if (proj.kind === 'dagger') {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.set(0, proj.facing ?? Math.atan2(proj.vx, proj.vz), this.elapsed * 22);
        if (Math.random() < 0.45) {
          this.spawnBurst(proj.x, 1.36, proj.z, 1, 0x4ade80, 2.2, 0.45, 1.4);
        }
      } else if (proj.kind === 'cleaver_proj') {
        mesh.position.set(proj.x, 1.38, proj.z);
        mesh.rotation.set(0, this.elapsed * 22, 0);
        if (Math.random() < 0.55) {
          this.spawnBurst(proj.x, 1.36, proj.z, 1, 0xdc2626, 2.6, 0.58, 1.8);
        }
      } else if (proj.kind === 'scissor_wave') {
        mesh.position.set(proj.x, 1.4, proj.z);
        mesh.rotation.set(0, this.elapsed * 24, 0);
        if (Math.random() < 0.55) {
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
        if (Math.random() < 0.45) {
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

    // Sync Active Grappling Hooks & Metallic Chains!
    const aliveHookIds = new Set<string>();
    for (const hook of snap.hooks ?? []) {
      aliveHookIds.add(hook.id);
      let hv = this.hookVisuals.get(hook.id);
      if (!hv) {
        const head = createHookHeadModel(hook.team);
        const chain = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.16, 1),
          new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            emissive: hook.team === 'blue' ? 0x38bdf8 : 0xf43f5e,
            emissiveIntensity: 0.5,
            roughness: 0.25,
            metalness: 0.9,
          })
        );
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

    // 3. Realm-themed ambient snowfall / rising volcano embers / crystal fireflies
    const realmCfg = REALM_PRESETS.find((r) => r.id === this.currentRealm);
    const rising = Boolean(realmCfg?.isEmberRising);
    for (let i = 0; i < this.snowflakes.length; i++) {
      const sf = this.snowflakes[i];
      if (rising) {
        sf.y += sf.speed * 0.85 * dt;
        sf.x += Math.sin(this.elapsed * sf.sway * 1.5 + sf.phase) * dt * 1.5;
        if (sf.y > 26) {
          sf.y = 0.2;
          sf.x = this.camTarget.x + (Math.random() - 0.5) * 85;
          sf.z = this.camTarget.z + (Math.random() - 0.5) * 85;
        }
      } else {
        sf.y -= sf.speed * dt;
        sf.x += Math.sin(this.elapsed * sf.sway + sf.phase) * dt * 1.0;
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

    const me = this.heroVisualPos.get(this.localPlayerId);
    const meState = this.currentSnapshot?.fighters.find((f) => f.id === this.localPlayerId);
    if (me && meState) {
      const leadX = meState.vx * 0.16;
      const leadZ = meState.vz * 0.16;
      this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, me.x + leadX, 6.5, dt);
      this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, me.z + leadZ, 6.5, dt);
    }

    const desiredY = this.camZoomHeight;
    const desiredZ = this.camTarget.z + this.camZoomHeight * 0.72;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTarget.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 7.5, dt);

    if (this.shakeIntensity > 0.01) {
      const s = this.shakeIntensity * 0.55;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.6;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.8);
    }

    this.camera.lookAt(this.camTarget.x, 0.4, this.camTarget.z);

    this.keyLight.position.set(this.camTarget.x + 24, 46, this.camTarget.z + 20);
    this.keyLight.target.position.set(this.camTarget.x, 0, this.camTarget.z);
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

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.activeToast = null;
    }
    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer -= dt;
      if (this.levelBannerTimer <= 0) this.levelBanner = null;
    }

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
            localInput.rally ||
            Boolean(localInput.emote);
          if (hasEdge || this.onlineSendAccum >= 0.045) {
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

        this.hudThrottleAccum += dt;
        if (this.hudThrottleAccum >= 0.042 || this.currentSnapshot.winner) {
          this.hudThrottleAccum = 0;
          this.onHudUpdate({
            snapshot: this.currentSnapshot,
            localPlayerId: this.localPlayerId,
            heartPulse,
            toast: this.activeToast,
            levelUpBanner: this.levelBanner,
          });
        }
      }
    }

    this.updateParticlesAndEnvironment(dt);
    this.updateCamera(dt);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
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

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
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
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    if (this.skyTex) this.skyTex.dispose();
    if (this.composer) this.composer.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
