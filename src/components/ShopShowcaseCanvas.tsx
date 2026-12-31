import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  ArmorId,
  HeroStyle,
  HookUpgradeId,
  PetId,
  SkinId,
  SpecialWeaponId,
} from '../shared/types.ts';
import {
  CompanionPetRig,
  VoxelTexturePack,
  createArmorPreviewModel,
  createCompanionPetModel,
  createHeroVoxelModel,
  createHookHeadModel,
  createSpecialWeaponModel,
  getSharedPreviewTexturePack,
} from '../game/voxelModels.ts';

export type ShowcaseItem =
  | { kind: 'hero'; id: HeroStyle; accentHex: string }
  | { kind: 'weapon'; id: SpecialWeaponId; accentHex: string }
  | { kind: 'hook'; id: HookUpgradeId; accentHex: string }
  | { kind: 'armor'; id: ArmorId; accentHex: string }
  | { kind: 'skin'; id: SkinId; accentHex: string }
  | { kind: 'pet'; id: PetId; accentHex: string };

interface ShopShowcaseCanvasProps {
  item: ShowcaseItem;
  titleFa: string;
  subtitleFa?: string;
  badgeTextFa?: string;
  accentHex?: string;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    return /SwiftShader|Software|llvmpipe|Mesa/i.test(renderer);
  } catch {
    return true;
  }
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}

export const ShopShowcaseCanvas: React.FC<ShopShowcaseCanvasProps> = ({
  item,
  titleFa,
  subtitleFa,
  badgeTextFa,
  accentHex,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<THREE.Group | null>(null);
  const petRigRef = useRef<CompanionPetRig | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const texturesRef = useRef<VoxelTexturePack | null>(null);
  const dragRef = useRef({ active: false, lastX: 0, yaw: 0.45 });
  const itemKindRef = useRef<ShowcaseItem['kind']>(item.kind);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // 1. Mount single persistent WebGL studio turntable
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const isSoftware = detectSoftwareGl();
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftware && !isCoarse,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5));

    const w = host.clientWidth || 320;
    const h = host.clientHeight || 200;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, w / Math.max(1, h), 0.1, 40);
    camera.position.set(0, 1.65, 4.9);
    camera.lookAt(0, 0.72, 0);
    cameraRef.current = camera;

    // Crisp 3-point showcase lighting with strong contrast
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfffbeb, 2.35);
    key.position.set(3.5, 6.2, 4.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rim.position.set(-4.2, 3.0, -3.5);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xfbbf24, 0.52);
    fill.position.set(-2.5, 1.5, 3.5);
    scene.add(fill);

    // Sculpted dark obsidian pedestal + glowing ring
    const pedGeo = new THREE.CylinderGeometry(1.38, 1.6, 0.24, 24);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.72,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.12;
    scene.add(ped);

    const ringGeo = new THREE.RingGeometry(1.16, 1.32, 32).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.015;
    scene.add(ring);
    ringMatRef.current = ringMat;

    const stage = new THREE.Group();
    scene.add(stage);
    stageRef.current = stage;

    const textures = getSharedPreviewTexturePack();
    texturesRef.current = textures;

    const onResize = () => {
      const nw = host.clientWidth || 320;
      const nh = Math.max(1, host.clientHeight || 200);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let disposed = false;
    let rafId = 0;
    let last = performance.now();
    let lastDraw = 0;
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 75);
        }
      };
      rafId = window.setTimeout(poll, 8);
    };

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        rafId = window.setTimeout(tick, 250);
        return;
      }
      const now = performance.now();
      // Pace idle showcase at ~30 FPS to keep shop scrolling silky smooth & conserve battery; full 60 FPS while dragging
      const minInterval = dragRef.current.active ? 0 : 32;
      if (!isSoftware && minInterval > 0 && now - lastDraw < minInterval) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;

      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      if (!dragRef.current.active) {
        dragRef.current.yaw += dt * 0.72;
      }

      if (stageRef.current) {
        stageRef.current.rotation.y = dragRef.current.yaw;
        const kind = itemKindRef.current;
        if (kind === 'weapon' || kind === 'hook' || kind === 'armor') {
          stageRef.current.position.y = 0.92 + Math.sin(elapsed * 2.4) * 0.08;
        } else if (kind === 'pet') {
          stageRef.current.position.y = 0.14 + Math.abs(Math.sin(elapsed * 3.8)) * 0.16;
        } else {
          stageRef.current.position.y = 0.02;
        }
      }

      const pr = petRigRef.current;
      if (pr) {
        const flap = Math.sin(elapsed * 11) * 0.65;
        if (pr.wingL) pr.wingL.rotation.z = flap;
        if (pr.wingR) pr.wingR.rotation.z = -flap;
        if (pr.tail) pr.tail.rotation.y = Math.sin(elapsed * 8) * 0.45;
      }

      renderer.render(scene, camera);
      if (isSoftware) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      clearTimeout(rafId);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (stageRef.current) {
        disposeObject3D(stageRef.current);
      }
      pedGeo.dispose();
      pedMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Swap previewed 3D model smoothly whenever the selected item changes
  useEffect(() => {
    const stage = stageRef.current;
    const textures = texturesRef.current;
    const camera = cameraRef.current;
    if (!stage || !textures || !camera) return;

    itemKindRef.current = item.kind;
    petRigRef.current = null;

    while (stage.children.length > 0) {
      const child = stage.children[0];
      stage.remove(child);
      disposeObject3D(child);
    }

    if (ringMatRef.current) {
      ringMatRef.current.color.set(item.accentHex || '#38bdf8');
    }

    if (item.kind === 'weapon') {
      const model = createSpecialWeaponModel(item.id);
      stage.add(model);
      camera.position.set(0, 1.55, 4.45);
      camera.lookAt(0, 0.85, 0);
    } else if (item.kind === 'hook') {
      const head = createHookHeadModel('blue', item.id);
      head.scale.setScalar(1.38);
      head.rotation.set(0.28, 0.35, 0);
      // Add decorative metallic hook chain links behind the hook head
      const linkMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(item.accentHex || '#38bdf8'),
        emissive: new THREE.Color(item.accentHex || '#38bdf8'),
        emissiveIntensity: 0.4,
        roughness: 0.25,
        metalness: 0.85,
      });
      for (let i = 0; i < 4; i++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), linkMat);
        link.position.set(0, 0, -0.58 - i * 0.24);
        link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
        head.add(link);
      }
      stage.add(head);
      camera.position.set(0, 1.45, 4.1);
      camera.lookAt(0, 0.88, 0);
    } else if (item.kind === 'armor') {
      const model = createArmorPreviewModel(item.id);
      stage.add(model);
      camera.position.set(0, 1.45, 4.1);
      camera.lookAt(0, 0.9, 0);
    } else if (item.kind === 'hero') {
      const rig = createHeroVoxelModel('blue', item.id, textures, 'none', 'none', undefined, 'none', true);
      rig.labelSprite.visible = false;
      rig.teamRing.visible = false;
      rig.root.scale.setScalar(0.86);
      stage.add(rig.root);
      camera.position.set(0, 1.9, 5.15);
      camera.lookAt(0, 1.05, 0);
    } else if (item.kind === 'skin') {
      const rig = createHeroVoxelModel('blue', 'viking', textures, item.id, 'none', undefined, 'none', true);
      rig.labelSprite.visible = false;
      rig.teamRing.visible = false;
      rig.root.scale.setScalar(0.84);
      stage.add(rig.root);
      camera.position.set(0, 1.9, 5.15);
      camera.lookAt(0, 1.05, 0);
    } else if (item.kind === 'pet') {
      const rig = createCompanionPetModel(item.id);
      rig.root.scale.setScalar(1.65);
      petRigRef.current = rig;
      stage.add(rig.root);
      camera.position.set(0, 1.5, 4.0);
      camera.lookAt(0, 0.72, 0);
    }
  }, [item.kind, item.id, item.accentHex]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = true;
    dragRef.current.lastX = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    dragRef.current.yaw += dx * 0.012;
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const accent = accentHex || item.accentHex || '#38bdf8';

  return (
    <div
      className="relative w-full h-44 sm:h-52 rounded-2xl overflow-hidden border border-slate-700/90 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 select-none cursor-grab active:cursor-grabbing"
      style={{ boxShadow: `inset 0 0 42px ${accent}24` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div ref={hostRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-2.5 right-3 flex flex-col items-end gap-0.5 text-right max-w-[65%]">
        <div className="flex items-center gap-1.5">
          {badgeTextFa && (
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-black border text-white"
              style={{ backgroundColor: `${accent}33`, borderColor: `${accent}88` }}
            >
              {badgeTextFa}
            </span>
          )}
          <span className="text-sm sm:text-base font-black text-white drop-shadow">{titleFa}</span>
        </div>
        {subtitleFa && (
          <p className="text-[11px] text-slate-300 font-bold leading-snug line-clamp-2 drop-shadow">
            {subtitleFa}
          </p>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-2 left-3 text-[10px] font-bold text-slate-400">
        پیش‌نمایش سه‌بعدی ۳۶۰° · بکشید تا بچرخد
      </div>
    </div>
  );
};
