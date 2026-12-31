import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArmorId,
  CustomHeroConfig,
  SpecialWeaponId,
  getHookUpgradePreset,
  getMysticPowerPreset,
} from '../shared/types.ts';
import {
  HeroRig,
  VoxelTexturePack,
  createHeroVoxelModel,
  createHookHeadModel,
  createVoxelTexturePack,
} from '../game/voxelModels.ts';

interface HeroPreviewCanvasProps {
  customHero: CustomHeroConfig;
  equippedWeapon?: SpecialWeaponId | 'none';
  equippedArmor?: ArmorId | 'none';
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m) m.dispose();
      }
    }
  });
}

export function HeroPreviewCanvas({
  customHero,
  equippedWeapon = 'none',
  equippedArmor = 'none',
}: HeroPreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    scene: THREE.Scene;
    textures: VoxelTexturePack;
    heroGroup: THREE.Group;
    heroRig: HeroRig | null;
    hookMesh: THREE.Group | null;
    pedestalRingMat: THREE.MeshBasicMaterial;
    userYaw: number;
    dragging: boolean;
    lastX: number;
  } | null>(null);

  const mysticPreset = getMysticPowerPreset(customHero.mysticPower);
  const hookPreset = getHookUpgradePreset(customHero.hookUpgrade);

  // Initialize Three.js turntable scene once on mount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isCoarse,
      alpha: true,
      powerPreference: 'default',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl && !isCoarse;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = Math.max(180, container.clientWidth || 260);
    const height = Math.max(180, container.clientHeight || 240);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 40);
    camera.position.set(0, 2.25, 5.15);
    camera.lookAt(0, 1.05, 0);

    // 3-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xdbf2ff, 0x172b47, 0.98);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e0, 1.65);
    key.position.set(4.5, 7.5, 5.5);
    key.castShadow = !isSoftwareGl && !isCoarse;
    key.shadow.mapSize.set(512, 512);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rim.position.set(-4.5, 4.0, -4.5);
    scene.add(rim);

    const warmBack = new THREE.DirectionalLight(0xfbbf24, 0.42);
    warmBack.position.set(3.2, 2.2, -3.5);
    scene.add(warmBack);

    // Frosted Hexagonal Ice Pedestal
    const pedestalGroup = new THREE.Group();
    const baseGeo = new THREE.CylinderGeometry(1.38, 1.56, 0.34, 8);
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e3a5f,
      roughness: 0.28,
      metalness: 0.24,
      clearcoat: 0.55,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.17;
    baseMesh.receiveShadow = true;
    pedestalGroup.add(baseMesh);

    const topCapGeo = new THREE.CylinderGeometry(1.24, 1.32, 0.08, 8);
    const topCapMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.65,
    });
    const topCap = new THREE.Mesh(topCapGeo, topCapMat);
    topCap.position.y = 0.02;
    topCap.receiveShadow = true;
    pedestalGroup.add(topCap);

    const pedestalRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ringGeo = new THREE.RingGeometry(1.26, 1.4, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, pedestalRingMat);
    ringMesh.position.y = 0.07;
    pedestalGroup.add(ringMesh);
    scene.add(pedestalGroup);

    const heroGroup = new THREE.Group();
    heroGroup.position.y = 0.06;
    scene.add(heroGroup);

    const textures = createVoxelTexturePack(renderer.capabilities.getMaxAnisotropy());

    const state = {
      scene,
      textures,
      heroGroup,
      heroRig: null as HeroRig | null,
      hookMesh: null as THREE.Group | null,
      pedestalRingMat,
      userYaw: 0.35,
      dragging: false,
      lastX: 0,
    };
    sceneRef.current = state;

    const onPointerDown = (e: PointerEvent) => {
      state.dragging = true;
      state.lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!state.dragging) return;
      const dx = e.clientX - state.lastX;
      state.lastX = e.clientX;
      state.userYaw += dx * 0.012;
    };
    const onPointerUp = (e: PointerEvent) => {
      state.dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(160, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let lastRender = 0;
    let elapsed = 0;
    let disposed = false;

    const animate = () => {
      if (disposed) return;
      if (document.hidden) {
        rafId = window.setTimeout(animate, 250);
        return;
      }
      const now = performance.now();
      if (!state.dragging && !isSoftwareGl && now - lastRender < 32) {
        rafId = requestAnimationFrame(animate);
        return;
      }
      lastRender = now;
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (!state.dragging) {
        state.userYaw += dt * 0.65;
      }
      heroGroup.rotation.y = state.userYaw;

      if (state.heroRig) {
        state.heroRig.upperBody.position.y = 0.32 + Math.sin(elapsed * 3.1) * 0.025;
        state.heroRig.rightArm.rotation.x = -0.22 + Math.sin(elapsed * 2.4) * 0.12;
        state.heroRig.leftArm.rotation.x = 0.18 - Math.sin(elapsed * 2.4) * 0.08;
        state.heroRig.malletPivot.rotation.y = Math.sin(elapsed * 2.1) * 0.18;
        if (state.heroRig.wingsGroup.visible) {
          const flap = Math.sin(elapsed * 7.5) * 0.35;
          state.heroRig.leftWing.rotation.y = 0.25 + flap;
          state.heroRig.rightWing.rotation.y = -0.25 - flap;
        }
        if (state.heroRig.mysticAuraRing.visible) {
          state.heroRig.mysticAuraRing.rotation.y = elapsed * 1.4;
          const pulse = 1 + Math.sin(elapsed * 4.5) * 0.06;
          state.heroRig.mysticAuraRing.scale.set(pulse, 1, pulse);
        }
      }

      if (state.hookMesh) {
        const orbitAngle = elapsed * 1.5;
        state.hookMesh.position.set(
          Math.cos(orbitAngle) * 1.15,
          1.15 + Math.sin(elapsed * 3.2) * 0.12,
          Math.sin(orbitAngle) * 0.85
        );
        state.hookMesh.rotation.y = -orbitAngle + Math.PI * 0.5;
        const spinPart = state.hookMesh.userData.spinPart as THREE.Object3D | undefined;
        if (spinPart) {
          spinPart.rotation.y += dt * 8.5;
        }
      }

      pedestalGroup.rotation.y = -elapsed * 0.22;
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        rafId = window.setTimeout(animate, 100);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };

    animate();

    return () => {
      disposed = true;
      window.clearTimeout(rafId);
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      if (state.heroRig) disposeObject3D(state.heroRig.root);
      if (state.hookMesh) disposeObject3D(state.hookMesh);
      disposeObject3D(pedestalGroup);
      state.textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Rebuild hero & hook mesh live whenever customHero config changes!
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;

    if (state.heroRig) {
      state.heroGroup.remove(state.heroRig.root);
      disposeObject3D(state.heroRig.root);
      state.heroRig = null;
    }
    if (state.hookMesh) {
      state.scene.remove(state.hookMesh);
      disposeObject3D(state.hookMesh);
      state.hookMesh = null;
    }

    const rig = createHeroVoxelModel(
      'blue',
      'custom',
      state.textures,
      'none',
      equippedWeapon,
      customHero,
      equippedArmor
    );
    rig.root.scale.setScalar(1.22);
    rig.labelSprite.visible = false;
    rig.teamRing.visible = false;
    // Show angel wings live if selected!
    if (customHero.mysticPower === 'angel_wings') {
      rig.wingsGroup.visible = true;
    }
    // Show mystic power aura ring live in its signature color!
    const mystic = getMysticPowerPreset(customHero.mysticPower);
    const auraColor = new THREE.Color(mystic.badgeColor);
    rig.mysticAuraRing.visible = true;
    const auraMat = rig.mysticAuraRing.material as THREE.MeshBasicMaterial;
    auraMat.color.copy(auraColor);
    auraMat.opacity = 0.68;
    state.pedestalRingMat.color.copy(auraColor);

    state.heroGroup.add(rig.root);
    state.heroRig = rig;

    // Add orbiting 3D Hook preview beside the hero!
    const hookModel = createHookHeadModel('blue', customHero.hookUpgrade ?? 'standard');
    hookModel.scale.setScalar(0.85);
    state.scene.add(hookModel);
    state.hookMesh = hookModel;
  }, [customHero, equippedWeapon, equippedArmor]);

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-sky-300/30 bg-[radial-gradient(ellipse_at_center,rgba(30,64,115,0.68)_0%,rgba(9,19,35,0.92)_100%)] shadow-[inset_0_1px_0_rgba(186,230,253,0.22)]">
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1 text-[11px]">
        <span className="font-black text-amber-300 truncate max-w-[140px]">
          {customHero.name || 'قهرمان شخصی'}
        </span>
        <span className="rounded-md bg-sky-500/20 border border-sky-300/25 px-2 py-0.5 text-[10px] font-bold text-sky-200">
          بکش و بچرخان 360°
        </span>
      </div>

      <div
        ref={containerRef}
        className="h-[225px] sm:h-[250px] w-full cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
      />

      <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 pb-2.5 pt-1 text-[10px] font-bold">
        <span
          className="rounded-md border px-2 py-0.5 text-white"
          style={{
            borderColor: mysticPreset.badgeColor,
            backgroundColor: `${mysticPreset.badgeColor}26`,
          }}
        >
          اسرار: {mysticPreset.shortNameFa}
        </span>
        <span
          className="rounded-md border px-2 py-0.5 text-white"
          style={{
            borderColor: hookPreset?.badgeColor ?? '#38bdf8',
            backgroundColor: `${hookPreset?.badgeColor ?? '#38bdf8'}26`,
          }}
        >
          قلاب: {hookPreset ? hookPreset.shortNameFa : 'عادی'}
        </span>
      </div>
    </div>
  );
}
