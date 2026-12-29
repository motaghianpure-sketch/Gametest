import * as THREE from 'three';
import {
  AnimalKind,
  CustomHeroConfig,
  DEFAULT_CUSTOM_HERO,
  HeroStyle,
  HookUpgradeId,
  NpcKind,
  ProjectileKind,
  RealmId,
  ResourceKind,
  SkinId,
  SpecialWeaponId,
  TEAM_META,
  TeamId,
  getHeroPreset,
  getSkinPreset,
} from '../shared/types.ts';

function makePixelCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = 1,
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = maxAnisotropy;
  if (repeat > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  step = 2
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) / step;
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const px = Math.round((x0 + dx * t) / step) * step;
    const py = Math.round((y0 + dy * t) / step) * step;
    ctx.fillRect(px, py, step, step);
  }
}

export function createSkyDomeTexture(topHex: number, horizonHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const topCol = `#${topHex.toString(16).padStart(6, '0')}`;
  const horCol = `#${horizonHex.toString(16).padStart(6, '0')}`;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.55, horCol);
  grad.addColorStop(1, topCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 220; i++) {
    const sx = (i * 137 + 19) % 512;
    const sy = (i * 73 + 11) % 236;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(186,230,253,0.52)';
    const sz = i % 7 === 0 ? 3 : i % 3 === 0 ? 2 : 1;
    ctx.fillRect(sx, sy, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface VoxelTexturePack {
  realmFloors: Record<RealmId, THREE.CanvasTexture>;
  floorBump: THREE.CanvasTexture;
  snowBank: THREE.CanvasTexture;
  pineBark: THREE.CanvasTexture;
  pineFoliage: THREE.CanvasTexture;
  ironRock: THREE.CanvasTexture;
  sudoCrystal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  bloodSplatter: THREE.CanvasTexture;
  blueArmor: THREE.CanvasTexture;
  redArmor: THREE.CanvasTexture;
  woodMallet: THREE.CanvasTexture;
  goalNetBlue: THREE.CanvasTexture;
  goalNetRed: THREE.CanvasTexture;
  dispose: () => void;
}

export function createVoxelTexturePack(maxAnisotropy: number): VoxelTexturePack {
  // 1. ULTRA-HD 512x512 Frosted Glacier Ice Blocks (2x again: fine 2px micro-grain, 128x128 beveled slabs & crystalline fracture detail!)
  const glacierFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const palette = ['#123045', '#173b56', '#0f283b', '#1c4666', '#15364e', '#205175', '#19405d'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = ((x * 73 + y * 131) ^ (x * y + 17)) >>> 0;
          ctx.fillStyle = palette[h % palette.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Layered subsurface glacial depth strata & refractions
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(125, 211, 252, 0.11)' : 'rgba(186, 230, 253, 0.08)';
        ctx.fillRect((i * 59) % s, (i * 83) % s, 28 + (i % 4) * 14, 10 + (i % 3) * 8);
      }
      // Crisp 128x128 beveled ice blocks with double highlights & mortar grooves
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = 'rgba(224, 242, 254, 0.24)';
          ctx.fillRect(bx, by, 128, 3);
          ctx.fillRect(bx, by, 3, 128);
          ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
          ctx.fillRect(bx + 3, by + 3, 122, 2);
          ctx.fillRect(bx + 3, by + 3, 2, 122);
          ctx.fillStyle = 'rgba(4, 14, 26, 0.42)';
          ctx.fillRect(bx, by + 125, 128, 3);
          ctx.fillRect(bx + 125, by, 3, 128);
          // Fine corner frost detail
          ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
          ctx.fillRect(bx + 8, by + 8, 6, 6);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.fillRect(bx + 10, by + 10, 2, 2);
        }
      }
      // Razor-sharp 2px stepped ice fracture network
      ctx.fillStyle = 'rgba(224, 247, 255, 0.68)';
      drawPixelLine(ctx, 24, 62, 162, 134, 2);
      drawPixelLine(ctx, 162, 134, 256, 98, 2);
      drawPixelLine(ctx, 324, 274, 476, 444, 2);
      drawPixelLine(ctx, 82, 362, 218, 424, 2);
      drawPixelLine(ctx, 288, 44, 396, 148, 2);
      drawPixelLine(ctx, 36, 240, 148, 288, 2);
      ctx.fillStyle = 'rgba(12, 36, 56, 0.55)';
      drawPixelLine(ctx, 24, 64, 162, 136, 2);
      drawPixelLine(ctx, 324, 276, 476, 446, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let k = 0; k < 72; k++) {
        ctx.fillRect((k * 53 + 11) % s, (k * 97 + 7) % s, 2, 2);
      }
    },
    14,
    maxAnisotropy
  );

  // 2. ULTRA-HD 512x512 Volcano Basalt & Deep Magma Fissures
  const volcanoFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const palette = ['#17131a', '#211b25', '#120e14', '#2a222f', '#1c1720', '#251e29'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = ((x * 59 + y * 97) ^ (x + y * 3)) >>> 0;
          ctx.fillStyle = palette[h % palette.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Layered volcanic ash & scorched obsidian tiles (128x128)
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = 'rgba(251, 146, 60, 0.09)';
          ctx.fillRect(bx, by, 128, 3);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
          ctx.fillRect(bx, by + 125, 128, 3);
          ctx.fillRect(bx + 125, by, 3, 128);
        }
      }
      // Detailed multi-layered molten fissures (dark crust -> crimson -> glowing orange -> bright core)
      ctx.fillStyle = 'rgba(153, 27, 27, 0.7)';
      drawPixelLine(ctx, 36, 56, 214, 170, 8);
      drawPixelLine(ctx, 292, 266, 474, 434, 8);
      drawPixelLine(ctx, 68, 392, 246, 338, 8);
      drawPixelLine(ctx, 280, 62, 420, 148, 6);
      ctx.fillStyle = 'rgba(234, 88, 12, 0.88)';
      drawPixelLine(ctx, 38, 58, 212, 168, 4);
      drawPixelLine(ctx, 294, 268, 472, 432, 4);
      drawPixelLine(ctx, 70, 390, 244, 340, 4);
      drawPixelLine(ctx, 282, 64, 418, 146, 3);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
      drawPixelLine(ctx, 84, 86, 154, 130, 2);
      drawPixelLine(ctx, 346, 308, 420, 378, 2);
      drawPixelLine(ctx, 132, 372, 188, 356, 2);
    },
    14,
    maxAnisotropy
  );

  // 3. ULTRA-HD 512x512 Lush Natural Forest Meadow (Fine Grass Blades, Clover, Moss & Wildflowers!)
  const crystalForestFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const palette = ['#266130', '#2e7039', '#215429', '#368042', '#2a6834', '#3d8b4a'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = ((x * 83 + y * 47) ^ (x * y)) >>> 0;
          ctx.fillStyle = palette[h % palette.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Fine individual grass blade highlights & shadows
      for (let i = 0; i < 240; i++) {
        const gx = (i * 47 + 9) % s;
        const gy = (i * 71 + 13) % s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(134, 239, 172, 0.24)' : 'rgba(14, 44, 20, 0.28)';
        ctx.fillRect(gx, gy, 2, 6);
      }
      // Subtle 128x128 earthy meadow turf seams
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = 'rgba(134, 239, 172, 0.12)';
          ctx.fillRect(bx, by, 128, 2);
          ctx.fillStyle = 'rgba(15, 42, 20, 0.22)';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
        }
      }
      // Forest soil patches & mossy pebbles
      for (let k = 0; k < 56; k++) {
        const px = (k * 61 + 14) % s;
        const py = (k * 89 + 20) % s;
        ctx.fillStyle = 'rgba(92, 61, 30, 0.45)';
        ctx.fillRect(px, py, 14, 8);
        ctx.fillStyle = 'rgba(120, 84, 46, 0.35)';
        ctx.fillRect(px + 2, py + 2, 8, 4);
      }
      // Crisp tiny pixel wildflowers with stems & petals
      const flowerCols = ['#fde047', '#f8fafc', '#fb7185', '#fef08a', '#38bdf8'];
      for (let k = 0; k < 76; k++) {
        const fx = (k * 53 + 12) % s;
        const fy = (k * 79 + 18) % s;
        ctx.fillStyle = '#14532d';
        ctx.fillRect(fx - 2, fy + 2, 8, 4);
        ctx.fillStyle = flowerCols[k % flowerCols.length];
        ctx.fillRect(fx, fy, 4, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(fx + 1, fy + 1, 2, 2);
      }
    },
    14,
    maxAnisotropy
  );

  // 4. ULTRA-HD 512x512 Ancient Snow Citadel Carved Stone Bricks + Gold Medallions
  const citadelFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const palette = ['#25394d', '#2d455e', '#1e3041', '#344f6b', '#283f56', '#314b66'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = ((x * 41 + y * 89) ^ (x + y)) >>> 0;
          ctx.fillStyle = palette[h % palette.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let i = 0; i < s; i += 128) {
        // Beveled carved stone borders
        ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
        ctx.fillRect(i, 0, 4, s);
        ctx.fillRect(0, i, s, 4);
        ctx.fillStyle = 'rgba(10, 20, 32, 0.48)';
        ctx.fillRect(i + 124, 0, 4, s);
        ctx.fillRect(0, i + 124, s, 4);
        // Inner stone frame trim
        ctx.fillStyle = 'rgba(148, 197, 235, 0.14)';
        ctx.fillRect(i + 10, i + 10, 108, 2);
        ctx.fillRect(i + 10, i + 10, 2, 108);
        // Ornate gold medallion inlay
        ctx.fillStyle = 'rgba(180, 120, 20, 0.65)';
        ctx.fillRect(i + 54, i + 54, 20, 20);
        ctx.fillStyle = 'rgba(245, 185, 36, 0.72)';
        ctx.fillRect(i + 58, i + 58, 12, 12);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.fillRect(i + 61, i + 61, 6, 6);
      }
    },
    14,
    maxAnisotropy
  );

  const realmFloors: Record<RealmId, THREE.CanvasTexture> = {
    glacier: glacierFloor,
    volcano: volcanoFloor,
    crystal_forest: crystalForestFloor,
    citadel: citadelFloor,
  };

  // ULTRA-HD 512x512 bump map matching 128x128 beveled tiles + 2px fine micro-relief!
  const floorBump = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = (((x * 41 + y * 97) ^ (x * y * 7)) >>> 0) % 34;
          const v = 110 + h;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = '#4a4a4a';
      for (let i = 0; i < 64; i++) {
        const cx = (i * 67 + 14) % s;
        const cy = (i * 91 + 22) % s;
        ctx.fillRect(cx, cy, 14, 2);
        ctx.fillRect((cx + 10) % s, (cy + 2) % s, 10, 2);
      }
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = '#e2e2e2';
          ctx.fillRect(bx + 2, by + 2, 124, 3);
          ctx.fillRect(bx + 2, by + 2, 3, 124);
          ctx.fillStyle = '#b4b4b4';
          ctx.fillRect(bx + 6, by + 6, 116, 2);
          ctx.fillStyle = '#282828';
          ctx.fillRect(bx, by + 125, 128, 3);
          ctx.fillRect(bx + 125, by, 3, 128);
          ctx.fillStyle = '#4e4e4e';
          ctx.fillRect(bx + 3, by + 122, 122, 2);
        }
      }
    },
    14,
    maxAnisotropy
  );
  floorBump.colorSpace = THREE.NoColorSpace;

  const snowBank = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#cfe3f5', '#b9d8ef', '#dceefa', '#a6cbe6', '#e6f4ff', '#95bedc'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const idx = (((x * 37 + y * 59) ^ (x * 13)) >>> 0) % tones.length;
          ctx.fillStyle = tones[idx];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 0; y < s; y += 24) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.fillRect(0, y, s, 2);
        ctx.fillStyle = 'rgba(56, 112, 168, 0.22)';
        ctx.fillRect(0, y + 22, s, 2);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < 64; i++) {
        ctx.fillRect((i * 23 + 5) % s, (i * 37 + 3) % s, 2, 2);
      }
    },
    8,
    maxAnisotropy
  );

  const pineBark = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#5c3a21', '#4a2e1a', '#6d472b', '#3b2212', '#7a5233', '#2e1a0d'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const ridge = (x * 7 + Math.floor(y / 8) * 3) ^ (x * 11);
          ctx.fillStyle = tones[(ridge >>> 0) % tones.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let x = 6; x < s; x += 12) {
        ctx.fillStyle = 'rgba(24, 12, 5, 0.5)';
        ctx.fillRect(x, 0, 3, s);
        ctx.fillStyle = 'rgba(180, 125, 76, 0.24)';
        ctx.fillRect(x + 3, 0, 2, s);
      }
      ctx.fillStyle = 'rgba(74, 150, 74, 0.42)';
      ctx.fillRect(18, 84, 8, 12);
      ctx.fillRect(82, 68, 8, 16);
      ctx.fillRect(50, 96, 6, 10);
    },
    1,
    maxAnisotropy
  );

  const pineFoliage = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#14533c', '#1b6b4c', '#0e3c2b', '#227c5a', '#2b8f68', '#104734'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = ((x * 13 + y * 19) ^ (x * 5 + y * 3)) >>> 0;
          ctx.fillStyle = tones[h % tones.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 8; y < s; y += 14) {
        for (let x = 4; x < s; x += 16) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
          ctx.fillRect(x, y, 8, 3);
          ctx.fillStyle = 'rgba(6, 40, 28, 0.45)';
          ctx.fillRect(x + 3, y + 5, 8, 3);
        }
      }
      ctx.fillStyle = '#dbeeff';
      for (let x = 0; x < s; x += 12) {
        ctx.fillRect(x, 0, 10, 6);
        ctx.fillRect((x + 6) % s, 6, 6, 6);
      }
      ctx.fillStyle = '#f8fafc';
      for (let x = 4; x < s; x += 18) {
        ctx.fillRect(x, 0, 6, 3);
      }
    },
    1,
    maxAnisotropy
  );

  const ironRock = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#475569', '#334155', '#526074', '#3b485b', '#273244', '#64748b'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          ctx.fillStyle = tones[(((x * 11 + y * 17) ^ (x * 3)) >>> 0) % tones.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.fillRect(0, 44, 68, 3);
      ctx.fillRect(64, 47, 3, 36);
      ctx.fillRect(52, 84, 76, 3);
      ctx.fillRect(24, 14, 3, 28);
      const veins: Array<[number, number, number, number]> = [
        [16, 22, 24, 12],
        [78, 74, 28, 14],
        [28, 88, 22, 12],
        [86, 18, 22, 12],
      ];
      for (const [vx, vy, vw, vh] of veins) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(vx - 3, vy - 3, vw + 6, vh + 6);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(vx, vy, vw, vh);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(vx + 3, vy + 2, vw - 10, 3);
      }
      ctx.fillStyle = '#d97706';
      ctx.fillRect(58, 16, 12, 8);
      ctx.fillRect(56, 60, 8, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(62, 18, 4, 4);
    },
    1,
    maxAnisotropy
  );

  const sudoCrystal = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#d97706', '#f59e0b', '#fbbf24', '#b45309', '#92400e', '#fcd34d'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          ctx.fillStyle = tones[(((x * 7 + y * 13) ^ (y * 5)) >>> 0) % tones.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(255, 251, 235, 0.56)';
      ctx.fillRect(16, 12, 14, 88);
      ctx.fillRect(80, 28, 12, 60);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(20, 20, 6, 56);
      ctx.fillRect(84, 36, 4, 28);
      ctx.fillStyle = 'rgba(120, 53, 15, 0.48)';
      ctx.fillRect(52, 0, 6, s);
      ctx.fillRect(112, 0, 6, s);
    },
    1,
    maxAnisotropy
  );

  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 128;
  contactCanvas.height = 128;
  const cctx = contactCanvas.getContext('2d')!;
  const grad = cctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 10, 18, 0.78)');
  grad.addColorStop(0.62, 'rgba(3, 10, 18, 0.32)');
  grad.addColorStop(1, 'rgba(3, 10, 18, 0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(contactCanvas);

  // ULTRA-HD 128x128 Woven Fabric Striped Team Jerseys!
  const blueArmor = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#1b5e63';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? '#154b4f' : '#206c72';
        ctx.fillRect(0, y, s, 2);
      }
      for (let x = 0; x < s; x += 6) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, 0, 2, s);
      }
      ctx.fillStyle = '#0f383b';
      ctx.fillRect(0, 16, s, 28);
      ctx.fillRect(0, 88, s, 20);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 20, s, 20);
      ctx.fillRect(0, 92, s, 12);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(44, 48, 40, 32);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(48, 52, 32, 24);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(56, 56, 16, 8);
    },
    1,
    maxAnisotropy
  );

  const redArmor = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? '#cbd5e1' : '#f1f5f9';
        ctx.fillRect(0, y, s, 2);
      }
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(0, 16, s, 28);
      ctx.fillRect(0, 80, s, 28);
      ctx.fillStyle = '#c83333';
      ctx.fillRect(0, 20, s, 20);
      ctx.fillRect(0, 84, s, 20);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(48, 50, 32, 24);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(56, 56, 16, 12);
    },
    1,
    maxAnisotropy
  );

  const woodMallet = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const tones = ['#a46e3c', '#8c582b', '#b8824c', '#724621', '#c6925a', '#613818'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const grain = (y * 5 + Math.floor(x / 6) * 3) ^ y;
          ctx.fillStyle = tones[(grain >>> 0) % tones.length];
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 10; y < s; y += 18) {
        ctx.fillStyle = 'rgba(54, 28, 10, 0.38)';
        ctx.fillRect(0, y, s, 3);
        ctx.fillStyle = 'rgba(235, 190, 130, 0.18)';
        ctx.fillRect(0, y + 3, s, 2);
      }
    },
    1,
    maxAnisotropy
  );

  const makeGoalNet = (frameHex: string) =>
    makePixelCanvasTexture(
      128,
      (ctx, s) => {
        for (let y = 0; y < s; y += 8) {
          for (let x = 0; x < s; x += 8) {
            ctx.fillStyle = (x + y) % 16 === 0 ? '#e2e8f0' : '#1e293b';
            ctx.fillRect(x, y, 8, 8);
            ctx.fillStyle = 'rgba(255,255,255,0.14)';
            ctx.fillRect(x, y, 8, 2);
          }
        }
        ctx.fillStyle = frameHex;
        ctx.fillRect(0, 0, s, 10);
        ctx.fillRect(0, 0, 10, s);
        ctx.fillRect(s - 10, 0, 10, s);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(4, 4, s - 8, 2);
      },
      1,
      maxAnisotropy
    );

  const goalNetBlue = makeGoalNet('#0ea5e9');
  const goalNetRed = makeGoalNet('#dc2626');

  // Realistic Organic Liquid Crimson Blood Splatter Texture (smooth fluid pools + coagulated center + fine splatter!)
  const bloodCanvas = document.createElement('canvas');
  bloodCanvas.width = 256;
  bloodCanvas.height = 256;
  const bctx = bloodCanvas.getContext('2d')!;
  bctx.clearRect(0, 0, 256, 256);

  // Main organic irregular fluid pool using overlapping soft radial gradients
  const lobes: Array<[number, number, number, string, string]> = [
    [128, 128, 66, 'rgba(105, 8, 12, 0.94)', 'rgba(153, 18, 22, 0.0)'],
    [108, 118, 46, 'rgba(128, 12, 16, 0.88)', 'rgba(165, 22, 26, 0.0)'],
    [152, 134, 42, 'rgba(115, 10, 14, 0.86)', 'rgba(160, 20, 24, 0.0)'],
    [126, 152, 38, 'rgba(138, 16, 20, 0.82)', 'rgba(168, 24, 28, 0.0)'],
    [136, 104, 34, 'rgba(122, 11, 16, 0.82)', 'rgba(155, 18, 22, 0.0)'],
  ];
  for (const [cx, cy, r, c0, c1] of lobes) {
    const grad = bctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.68, 'rgba(148, 16, 20, 0.72)');
    grad.addColorStop(1, c1);
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Natural radial fluid streaks & realistic crimson droplets
  const drops: Array<[number, number, number, number]> = [
    [54, 102, 15, 11],
    [198, 86, 16, 12],
    [182, 190, 14, 10],
    [66, 182, 12, 9],
    [128, 42, 11, 15],
    [214, 144, 9, 7],
    [40, 148, 8, 7],
    [90, 212, 9, 6],
    [164, 52, 7, 8],
    [76, 60, 8, 6],
    [206, 178, 6, 5],
    [48, 74, 5, 5],
    [146, 218, 6, 5],
    [104, 40, 5, 4],
  ];
  for (const [dx, dy, rx, ry] of drops) {
    const dg = bctx.createRadialGradient(dx - rx * 0.2, dy - ry * 0.2, 1, dx, dy, Math.max(rx, ry));
    dg.addColorStop(0, 'rgba(165, 18, 22, 0.92)');
    dg.addColorStop(0.75, 'rgba(110, 10, 14, 0.8)');
    dg.addColorStop(1, 'rgba(110, 10, 14, 0)');
    bctx.fillStyle = dg;
    bctx.beginPath();
    bctx.ellipse(dx, dy, rx, ry, Math.atan2(dy - 128, dx - 128), 0, Math.PI * 2);
    bctx.fill();
  }

  // Deep coagulated core + subtle realistic wet specular highlight
  const coreGrad = bctx.createRadialGradient(128, 128, 4, 128, 128, 42);
  coreGrad.addColorStop(0, 'rgba(68, 4, 8, 0.85)');
  coreGrad.addColorStop(1, 'rgba(110, 10, 14, 0)');
  bctx.fillStyle = coreGrad;
  bctx.beginPath();
  bctx.arc(128, 128, 42, 0, Math.PI * 2);
  bctx.fill();

  bctx.fillStyle = 'rgba(255, 190, 195, 0.24)';
  bctx.beginPath();
  bctx.ellipse(115, 114, 14, 6, -0.5, 0, Math.PI * 2);
  bctx.fill();

  const bloodSplatter = new THREE.CanvasTexture(bloodCanvas);
  bloodSplatter.colorSpace = THREE.SRGBColorSpace;
  bloodSplatter.magFilter = THREE.LinearFilter;
  bloodSplatter.minFilter = THREE.LinearMipmapLinearFilter;
  bloodSplatter.anisotropy = maxAnisotropy;

  const all = [
    glacierFloor,
    volcanoFloor,
    crystalForestFloor,
    citadelFloor,
    floorBump,
    snowBank,
    pineBark,
    pineFoliage,
    ironRock,
    sudoCrystal,
    contactShadow,
    bloodSplatter,
    blueArmor,
    redArmor,
    woodMallet,
    goalNetBlue,
    goalNetRed,
  ];

  return {
    realmFloors,
    floorBump,
    snowBank,
    pineBark,
    pineFoliage,
    ironRock,
    sudoCrystal,
    contactShadow,
    bloodSplatter,
    blueArmor,
    redArmor,
    woodMallet,
    goalNetBlue,
    goalNetRed,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

export interface HeroRig {
  style: HeroStyle;
  team: TeamId;
  visualKey: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  upperBody: THREE.Group;
  scarfTail: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  malletPivot: THREE.Group;
  malletGlowMat: THREE.MeshStandardMaterial;
  swooshArc: THREE.Mesh;
  slamArc: THREE.Mesh;
  windVortex: THREE.Group;
  dizzyStars: THREE.Group;
  wingsGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  mysticAuraRing: THREE.Mesh;
  teamRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  updateLabel: (
    name: string,
    level: number,
    hp: number,
    maxHp: number,
    team: TeamId,
    isLocal: boolean
  ) => void;
  setHitFlash: (active: boolean) => void;
  setGhostOpacity: (opacity: number) => void;
}

function createOverheadLabel(): {
  sprite: THREE.Sprite;
  update: (
    name: string,
    level: number,
    hp: number,
    maxHp: number,
    team: TeamId | 'npc',
    isLocal: boolean
  ) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.0, 0.98, 1);
  sprite.renderOrder = 12;

  let lastKey = '';

  const update = (
    name: string,
    level: number,
    hp: number,
    maxHp: number,
    team: TeamId | 'npc',
    isLocal: boolean
  ) => {
    const roundedHp = Math.max(0, Math.ceil(hp));
    const key = `${name}|${level}|${roundedHp}|${maxHp}|${team}|${isLocal}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, 256, 84);

    ctx.fillStyle = isLocal ? 'rgba(14, 165, 233, 0.85)' : 'rgba(9, 20, 34, 0.78)';
    ctx.beginPath();
    ctx.roundRect(18, 6, 220, 32, 7);
    ctx.fill();

    ctx.font = 'bold 19px Yekan, Vazirmatn, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    const label = team === 'npc' ? name : `${name} · س${level}`;
    ctx.fillText(label, 128, 22, 206);

    ctx.fillStyle = 'rgba(7, 16, 28, 0.88)';
    ctx.beginPath();
    ctx.roundRect(30, 44, 196, 15, 4);
    ctx.fill();

    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const barColor =
      team === 'blue' ? '#2dd4bf' : team === 'red' ? '#f87171' : '#f59e0b';
    ctx.fillStyle = ratio < 0.3 ? '#ef4444' : barColor;
    ctx.beginPath();
    ctx.roundRect(33, 47, Math.max(4, Math.round(190 * ratio)), 9, 2);
    ctx.fill();

    tex.needsUpdate = true;
  };

  return { sprite, update };
}

/**
 * Adorable Chibi Pixel-Art / Fine-Voxel Chogan-Hockey Hero matching the reference screenshot!
 */
export function getHeroVisualKey(
  team: TeamId,
  style: HeroStyle,
  skinId?: SkinId | 'none',
  specialWeaponId?: SpecialWeaponId | 'none',
  customHero?: CustomHeroConfig
): string {
  const customPart =
    style === 'custom' && customHero
      ? `${customHero.skinHex}|${customHero.primaryHex}|${customHero.accentHex}|${customHero.headgear}|${customHero.facialHair}|${customHero.capeHex}|${customHero.weapon}`
      : '';
  return `${team}|${style}|${skinId ?? 'none'}|${specialWeaponId ?? 'none'}|${customPart}`;
}

export function createHeroVoxelModel(
  team: TeamId,
  style: HeroStyle,
  textures: VoxelTexturePack,
  skinId?: SkinId | 'none',
  specialWeaponId?: SpecialWeaponId | 'none',
  customHero?: CustomHeroConfig
): HeroRig {
  const visualKey = getHeroVisualKey(team, style, skinId, specialWeaponId, customHero);
  const skin = getSkinPreset(skinId);
  const customCfg = style === 'custom' ? (customHero ?? DEFAULT_CUSTOM_HERO) : null;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const upperBody = new THREE.Group();
  upperBody.position.y = 0.32;
  bodyGroup.add(upperBody);

  const flashMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: number;
    baseIntensity: number;
  }> = [];
  const registerMat = (mat: THREE.MeshStandardMaterial) => {
    flashMaterials.push({
      mat,
      baseEmissive: mat.emissive.getHex(),
      baseIntensity: mat.emissiveIntensity,
    });
    return mat;
  };

  // Reference-matched team colors, overridden cleanly by equipped Shop Skin or Custom Hero!
  const primaryCol = new THREE.Color(
    skin ? skin.primaryHex : customCfg ? customCfg.primaryHex : team === 'blue' ? '#1c6e73' : '#cf3333'
  );
  const brightRingCol = new THREE.Color(team === 'blue' ? '#38bdf8' : '#f87171');
  const armorTex = team === 'blue' ? textures.blueArmor : textures.redArmor;

  // 1. Contact shadow + Subtle Glossy Ice Reflection Silhouette + Crisp Team Ring
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadow.position.y = 0.02;
  root.add(shadow);

  // Subtle mirrored reflection spot right below skates on dark glossy ice!
  const iceRefl = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.35).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: team === 'blue' ? 0x5eead4 : 0xfca5a5,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
  );
  iceRefl.position.set(0, 0.026, 0.2);
  root.add(iceRefl);

  const teamRing = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.96, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: brightRingCol,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  teamRing.position.y = 0.036;
  root.add(teamRing);

  // 2. Crisp Pixel Ice Skates (dark boot + gleaming steel blade!)
  const bootMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.18 })
  );
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.95,
  });

  const makeSkate = (xPos: number) => {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.48), bootMat);
    boot.position.set(xPos, 0.18, 0);
    boot.castShadow = true;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.56), bladeMat);
    blade.position.set(0, -0.14, 0.02);
    boot.add(blade);
    return boot;
  };
  const leftFoot = makeSkate(-0.22);
  const rightFoot = makeSkate(0.22);
  bodyGroup.add(leftFoot, rightFoot);

  // 3. Unique Character Body & Outfit Silhouette per Hero (Mir-Gholi, Oghab-Ali, Peter, Vosough-Ali!)
  const teamBandCol = team === 'blue' ? 0x0ea5e9 : 0xe11d48;
  const goldMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.92 })
  );
  const ironArmorMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.78 })
  );
  const furMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.92, metalness: 0.02 })
  );
  const darkLeatherMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.72, metalness: 0.1 })
  );
  const velvetMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.8, metalness: 0.08 })
  );
  const whiteTrimMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.76 })
  );
  const teamAccentMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: teamBandCol,
      emissive: teamBandCol,
      emissiveIntensity: 0.16,
      roughness: 0.5,
      metalness: 0.2,
    })
  );

  const shortsMat = registerMat(
    new THREE.MeshStandardMaterial({
      color:
        style === 'viking'
          ? 0x451a03
          : style === 'crown'
            ? 0x292524
            : style === 'commander'
              ? 0x1e2e1e
              : style === 'butcher'
                ? 0x1f2937
                : style === 'zoleikha'
                  ? 0x831843
                  : 0x1e293b,
      roughness: 0.72,
    })
  );
  const torsoW =
    style === 'viking'
      ? 1.06
      : style === 'butcher'
        ? 1.08
        : style === 'crown' || style === 'zoleikha'
          ? 0.88
          : 0.94;
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.92, 0.28, 0.62), shortsMat);
  shorts.position.y = 0.13;
  shorts.castShadow = true;
  upperBody.add(shorts);

  let torsoMat: THREE.MeshStandardMaterial;
  let sleeveCol: THREE.Color | number = primaryCol;
  if (skin) {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(skin.primaryHex),
        emissive: new THREE.Color(skin.glowHex),
        emissiveIntensity: 0.14,
        roughness: 0.42,
        metalness: 0.45,
      })
    );
    sleeveCol = new THREE.Color(skin.secondaryHex);
  } else if (customCfg) {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(customCfg.primaryHex),
        roughness: 0.52,
        metalness: 0.24,
      })
    );
    sleeveCol = new THREE.Color(customCfg.accentHex);
  } else if (style === 'viking') {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.68, metalness: 0.18 })
    );
    sleeveCol = 0x475569;
  } else if (style === 'crown') {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x2c1f18, roughness: 0.56, metalness: 0.22 })
    );
    sleeveCol = 0x3f2a1d;
  } else if (style === 'ushanka') {
    torsoMat = velvetMat;
    sleeveCol = 0xe2e8f0;
  } else if (style === 'commander') {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.65, metalness: 0.16 })
    );
    sleeveCol = 0x3f6212;
  } else if (style === 'butcher') {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.78, metalness: 0.06 })
    );
    sleeveCol = 0x3f3f46;
  } else if (style === 'zoleikha') {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x9d174d, roughness: 0.58, metalness: 0.18 })
    );
    sleeveCol = 0xbe185d;
  } else {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({ map: armorTex, roughness: 0.56, metalness: 0.12 })
    );
    sleeveCol = primaryCol;
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.74, 0.66), torsoMat);
  torso.position.y = 0.56;
  torso.castShadow = true;
  torso.receiveShadow = true;
  upperBody.add(torso);

  // Waist belt / sash with team color & gold buckle so teams stay instantly readable!
  const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.06, 0.14, 0.7), teamAccentMat);
  belt.position.y = 0.29;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.74), goldMat);
  buckle.position.y = 0.29;
  upperBody.add(belt, buckle);

  // Hero-specific chest & shoulder armor/outfit details
  if (style === 'viking') {
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.72), ironArmorMat);
    chestPlate.position.y = 0.64;
    const furCollar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.2, 0.78), furMat);
    furCollar.position.y = 0.94;
    furCollar.castShadow = true;
    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.42), ironArmorMat);
    pauldronL.position.set(-0.62, 0.88, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.62;
    upperBody.add(chestPlate, furCollar, pauldronL, pauldronR);
  } else if (style === 'crown') {
    // Golden Eagle Chest Emblem + Winged Shoulder Epaulettes!
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.7), goldMat);
    emblem.position.set(0, 0.66, 0.02);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 0.74), furMat);
    collar.position.y = 0.92;
    const epL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.36), goldMat);
    epL.position.set(-0.52, 0.94, 0);
    const epR = epL.clone();
    epR.position.x = 0.52;
    upperBody.add(emblem, collar, epL, epR);
  } else if (style === 'ushanka') {
    // Crisp White Shirt V-Collar + Gold Vest Buttons + Team Shoulder Mantle!
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.7), whiteTrimMat);
    shirtFront.position.y = 0.66;
    const goldPin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.72), goldMat);
    goldPin.position.set(0.26, 0.72, 0);
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.74), teamAccentMat);
    mantle.position.y = 0.92;
    upperBody.add(shirtFront, goldPin, mantle);
  } else if (style === 'commander') {
    // فرمانده سفیر — Tactical Kevlar Plate + Ammo Pouches + Gold Rank Epaulettes!
    const kevlarMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.24 })
    );
    const vestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.54, 0.72), kevlarMat);
    vestPlate.position.y = 0.62;
    const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.14), darkLeatherMat);
    pouchL.position.set(-0.22, 0.5, 0.36);
    const pouchR = pouchL.clone();
    pouchR.position.x = 0.22;
    const epL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.38), goldMat);
    epL.position.set(-0.52, 0.94, 0);
    const epR = epL.clone();
    epR.position.x = 0.52;
    upperBody.add(vestPlate, pouchL, pouchR, epL, epR);
  } else if (style === 'butcher') {
    // قصاب — Crisp White Butcher Apron with Playful Crimson Splashes & Straps!
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 0.72), whiteTrimMat);
    apron.position.set(0, 0.48, 0.02);
    const stainMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const stain1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.04), stainMat);
    stain1.position.set(-0.14, 0.56, 0.38);
    const stain2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), stainMat);
    stain2.position.set(0.2, 0.42, 0.38);
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.74), whiteTrimMat);
    strapL.position.set(-0.26, 0.86, 0);
    const strapR = strapL.clone();
    strapR.position.x = 0.26;
    upperBody.add(apron, stain1, stain2, strapL, strapR);
  } else if (style === 'zoleikha') {
    // زلیخا — Ornate Golden Embroidered Royal Bodice Trim + Shoulder Shawl!
    const goldTrimV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.7), goldMat);
    goldTrimV.position.set(0, 0.62, 0.01);
    const shawlMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.55, metalness: 0.14 })
    );
    const shawl = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.76), shawlMat);
    shawl.position.y = 0.9;
    const goldCollar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.78), goldMat);
    goldCollar.position.y = 0.82;
    upperBody.add(goldTrimV, shawl, goldCollar);
  } else {
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.72), whiteTrimMat);
    yoke.position.y = 0.92;
    yoke.castShadow = true;
    upperBody.add(yoke);
  }

  // Flowing Hero Cape / Scarf Tail
  const scarfMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: skin
        ? new THREE.Color(skin.capeHex)
        : customCfg
          ? new THREE.Color(customCfg.capeHex)
          : style === 'zoleikha'
            ? 0xbe185d
            : style === 'commander'
              ? 0x166534
              : team === 'blue'
                ? 0x38bdf8
                : 0xf43f5e,
      emissive: skin ? new THREE.Color(skin.glowHex) : new THREE.Color(0x000000),
      emissiveIntensity: skin ? 0.12 : 0,
      roughness: 0.66,
    })
  );
  const capeW =
    skin || customCfg || style === 'crown' || style === 'ushanka' || style === 'zoleikha'
      ? 0.68
      : 0.3;
  const capeL = skin || customCfg || style === 'zoleikha' ? 0.94 : style === 'crown' ? 0.88 : 0.68;
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(capeW, 0.1, capeL), scarfMat);
  scarfTail.position.set(
    skin || customCfg || style === 'crown' || style === 'ushanka' || style === 'zoleikha'
      ? 0
      : 0.16,
    0.86,
    -0.52
  );
  scarfTail.castShadow = true;
  upperBody.add(scarfTail);

  // If Shop Skin equipped, add sleek glowing shoulder pauldrons & chest trim!
  if (skin) {
    const skinTrimMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(skin.accentHex),
        emissive: new THREE.Color(skin.glowHex),
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.44), skinTrimMat);
    pL.position.set(-0.58, 0.9, 0);
    const pR = pL.clone();
    pR.position.x = 0.58;
    const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.72), skinTrimMat);
    chestCore.position.y = 0.62;
    upperBody.add(pL, pR, chestCore);
  }

  // 4. Expressive Sculpted Character Head & Facial Features
  const skinCol: THREE.Color | number = customCfg
    ? new THREE.Color(customCfg.skinHex)
    : style === 'viking'
      ? 0xf2be94
      : style === 'crown'
        ? 0xeab58b
        : style === 'commander'
          ? 0xe8b288
          : style === 'butcher'
            ? 0xf0b88f
            : style === 'zoleikha'
              ? 0xf5c59f
              : style === 'ushanka'
                ? 0xefc098
                : 0xf9cfa9;
  const skinMat = registerMat(
    new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.62 })
  );
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.8), skinMat);
  head.position.y = 1.36;
  head.castShadow = true;
  upperBody.add(head);

  // Crisp 2-layer eyes (sclera + pupil) + expressive nose!
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const eyePupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.8 });

  const eyeWhiteL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), eyeWhiteMat);
  eyeWhiteL.position.set(-0.2, 1.38, 0.4);
  const eyeWhiteR = eyeWhiteL.clone();
  eyeWhiteR.position.x = 0.2;
  const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), eyePupilMat);
  pupilL.position.set(-0.18, 1.38, 0.415);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.18;

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.1), skinMat);
  nose.position.set(0, 1.27, 0.43);
  upperBody.add(eyeWhiteL, eyeWhiteR, pupilL, pupilR, nose);

  // 5. Signature Hero Headgear, Beards, Mustaches & Silhouettes!
  const helmetBaseMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: team === 'blue' ? 0x0f766e : 0xb91c1c,
      roughness: 0.34,
      metalness: 0.28,
    })
  );
  const stripeMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: team === 'blue' ? 0xf8fafc : 0xfef08a,
      roughness: 0.36,
      metalness: 0.2,
    })
  );

  if (style === 'viking') {
    // میرقلی — Fierce Horned Iron Viking Helmet + Thick Braided Chestnut Beard + Bushy Brows!
    const beardMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.88 })
    );
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.9), ironArmorMat);
    dome.position.y = 1.72;
    dome.castShadow = true;
    const helmRim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.94), goldMat);
    helmRim.position.y = 1.54;
    const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.1), goldMat);
    noseGuard.position.set(0, 1.42, 0.44);
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.38 });
    const hL1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.16), hornMat);
    hL1.position.set(-0.58, 1.78, 0.04);
    hL1.rotation.z = 0.35;
    const hL2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.14), hornMat);
    hL2.position.set(-0.74, 1.98, 0.04);
    hL2.rotation.z = -0.18;
    const hR1 = hL1.clone();
    hR1.position.x = 0.58;
    hR1.rotation.z = -0.35;
    const hR2 = hL2.clone();
    hR2.position.x = 0.74;
    hR2.rotation.z = 0.18;
    // Thick Viking Beard & Mustache!
    const beardMain = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.24), beardMat);
    beardMain.position.set(0, 1.0, 0.36);
    const beardTip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.22), beardMat);
    beardTip.position.set(0, 0.72, 0.38);
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), beardMat);
    browL.position.set(-0.2, 1.5, 0.43);
    browL.rotation.z = -0.22;
    const browR = browL.clone();
    browR.position.x = 0.2;
    browR.rotation.z = 0.22;
    upperBody.add(dome, helmRim, noseGuard, hL1, hL2, hR1, hR2, beardMain, beardTip, browL, browR);
  } else if (style === 'crown') {
    // عقاب‌علی — Golden Eagle-Winged Aviator Helmet + Glowing Cyan Goggles + Confident Goatee!
    const hairMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 })
    );
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.38, 0.88), darkLeatherMat);
    dome.position.y = 1.72;
    dome.castShadow = true;
    const eagleCrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.36), goldMat);
    eagleCrest.position.set(0, 2.02, 0.16);
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.24), goldMat);
    beak.position.set(0, 1.98, 0.4);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.16), goldMat);
    wingL.position.set(-0.46, 2.04, 0.08);
    wingL.rotation.z = 0.32;
    const wingR = wingL.clone();
    wingR.position.x = 0.46;
    wingR.rotation.z = -0.32;
    const goggleMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.1,
      metalness: 0.9,
    });
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.12), goldMat);
    gFrame.position.set(0, 1.59, 0.42);
    const gL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), goggleMat);
    gL.position.set(-0.2, 1.59, 0.45);
    const gR = gL.clone();
    gR.position.x = 0.2;
    const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), hairMat);
    goatee.position.set(0, 1.04, 0.42);
    const smirk = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.06), whiteTrimMat);
    smirk.position.set(0.04, 1.15, 0.42);
    upperBody.add(dome, eagleCrest, beak, wingL, wingR, gFrame, gL, gR, goatee, smirk);
  } else if (style === 'ushanka') {
    // وثوق‌علی — Iconic Persian Luti Velvet Hat/Ushanka + Thick Black Handlebar Mustache!
    const stacheMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
    );
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.46, 0.88), velvetMat);
    dome.position.y = 1.74;
    dome.castShadow = true;
    const furRim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.22, 0.96), furMat);
    furRim.position.y = 1.56;
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.36), furMat);
    earL.position.set(-0.5, 1.34, 0);
    const earR = earL.clone();
    earR.position.x = 0.5;
    const starBadge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.1), goldMat);
    starBadge.position.set(0, 1.62, 0.48);
    // Legendary Thick Handlebar Mustache (سبیل کلفت وثوق‌علی!)
    const stacheCenter = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.14), stacheMat);
    stacheCenter.position.set(0, 1.16, 0.43);
    const stacheCurlL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.12), stacheMat);
    stacheCurlL.position.set(-0.32, 1.19, 0.42);
    stacheCurlL.rotation.z = -0.35;
    const stacheCurlR = stacheCurlL.clone();
    stacheCurlR.position.x = 0.32;
    stacheCurlR.rotation.z = 0.35;
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.08), stacheMat);
    browL.position.set(-0.2, 1.49, 0.42);
    const browR = browL.clone();
    browR.position.x = 0.2;
    upperBody.add(dome, furRim, earL, earR, starBadge, stacheCenter, stacheCurlL, stacheCurlR, browL, browR);
  } else if (style === 'commander') {
    // فرمانده سفیر — Tilted Dark Navy/Commando Military Beret + Gold Star Badge + Tactical Shades!
    const beretMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x0f2537, roughness: 0.68, metalness: 0.12 })
    );
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.12,
      metalness: 0.88,
    });
    const beretBand = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.14, 0.88), beretMat);
    beretBand.position.y = 1.66;
    const beretCrown = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.32, 0.94), beretMat);
    beretCrown.position.set(-0.08, 1.86, 0.02);
    beretCrown.rotation.z = 0.18;
    beretCrown.castShadow = true;
    const starEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), goldMat);
    starEmblem.position.set(0.18, 1.82, 0.48);
    const shadeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.12), shadesMat);
    shadeFrame.position.set(0, 1.4, 0.42);
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.06), whiteTrimMat);
    grin.position.set(0, 1.13, 0.42);
    upperBody.add(beretBand, beretCrown, starEmblem, shadeFrame, grin);
  } else if (style === 'butcher') {
    // قصاب — Bright Red Knotted Butcher Bandana + Huge Thick Dark Mustache + Fierce Brows!
    const bandanaMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 })
    );
    const hairMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.86 })
    );
    const bandanaTop = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.36, 0.88), bandanaMat);
    bandanaTop.position.y = 1.72;
    bandanaTop.castShadow = true;
    const knotTail1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.14), bandanaMat);
    knotTail1.position.set(-0.56, 1.68, -0.14);
    knotTail1.rotation.z = 0.42;
    const knotTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.12), bandanaMat);
    knotTail2.position.set(-0.54, 1.54, -0.14);
    knotTail2.rotation.z = -0.35;
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.16), hairMat);
    stache.position.set(0, 1.17, 0.44);
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.06), whiteTrimMat);
    smile.position.set(0, 1.08, 0.42);
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.08), hairMat);
    browL.position.set(-0.2, 1.5, 0.43);
    browL.rotation.z = -0.18;
    const browR = browL.clone();
    browR.position.x = 0.2;
    browR.rotation.z = 0.18;
    upperBody.add(bandanaTop, knotTail1, knotTail2, stache, smile, browL, browR);
  } else if (style === 'zoleikha') {
    // زلیخا — Royal Magenta & Gold Embroidered Headscarf + Golden Forehead Crescent Gem + Braid!
    const scarfHeadMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x9d174d, roughness: 0.62, metalness: 0.12 })
    );
    const hairMat = registerMat(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.78 })
    );
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 0.94), scarfHeadMat);
    hoodTop.position.y = 1.76;
    hoodTop.castShadow = true;
    const hoodSideL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.92), scarfHeadMat);
    hoodSideL.position.set(-0.48, 1.38, -0.04);
    const hoodSideR = hoodSideL.clone();
    hoodSideR.position.x = 0.48;
    const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.92, 0.2), scarfHeadMat);
    hoodBack.position.set(0, 1.32, -0.44);
    const goldFiligree = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.96), goldMat);
    goldFiligree.position.y = 1.66;
    const crescentGem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), goldMat);
    crescentGem.position.set(0, 1.56, 0.44);
    const hairBang = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.1), hairMat);
    hairBang.position.set(0, 1.58, 0.39);
    const braid = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), hairMat);
    braid.position.set(-0.36, 0.96, 0.24);
    const lips = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), cheekMat);
    lips.position.set(0, 1.14, 0.42);
    upperBody.add(
      hoodTop,
      hoodSideL,
      hoodSideR,
      hoodBack,
      goldFiligree,
      crescentGem,
      hairBang,
      braid,
      lips
    );
  } else if (style === 'custom' && customCfg) {
    // Fully Customizable Player Headgear & Facial Accessories!
    const customMainMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(skin ? skin.primaryHex : customCfg.primaryHex),
        roughness: 0.36,
        metalness: 0.4,
      })
    );
    const customAccMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(skin ? skin.accentHex : customCfg.accentHex),
        emissive: new THREE.Color(skin ? skin.glowHex : customCfg.accentHex),
        emissiveIntensity: 0.38,
        roughness: 0.24,
        metalness: 0.72,
      })
    );
    const hg = customCfg.headgear;
    if (hg === 'viking_horns') {
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.9), customMainMat);
      dome.position.y = 1.72;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.94), customAccMat);
      rim.position.y = 1.54;
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
      const hL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.16), hornMat);
      hL.position.set(-0.62, 1.82, 0.04);
      hL.rotation.z = 0.4;
      const hR = hL.clone();
      hR.position.x = 0.62;
      hR.rotation.z = -0.4;
      upperBody.add(dome, rim, hL, hR);
    } else if (hg === 'golden_crown') {
      const baseCrown = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.88), customAccMat);
      baseCrown.position.y = 1.78;
      for (const sx of [-0.34, 0, 0.34]) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), customAccMat);
        sp.position.set(sx, 1.98, 0.34);
        upperBody.add(sp);
      }
      upperBody.add(baseCrown);
    } else if (hg === 'cyber_visor') {
      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.4, 0.88), customMainMat);
      helm.position.y = 1.74;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.16), customAccMat);
      visor.position.set(0, 1.4, 0.42);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.72), customAccMat);
      fin.position.set(0, 2.02, -0.02);
      upperBody.add(helm, visor, fin);
    } else if (hg === 'samurai_helm') {
      const kabuto = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.38, 0.94), customMainMat);
      kabuto.position.y = 1.72;
      const crestL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), customAccMat);
      crestL.position.set(-0.22, 1.98, 0.44);
      crestL.rotation.z = 0.48;
      const crestR = crestL.clone();
      crestR.position.x = 0.22;
      crestR.rotation.z = -0.48;
      upperBody.add(kabuto, crestL, crestR);
    } else if (hg === 'ushanka_hat') {
      const hat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.44, 0.92), customMainMat);
      hat.position.y = 1.74;
      const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.34), customAccMat);
      flapL.position.set(-0.52, 1.46, 0);
      const flapR = flapL.clone();
      flapR.position.x = 0.52;
      upperBody.add(hat, flapL, flapR);
    } else if (hg === 'beret_cap') {
      const beret = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.94), customMainMat);
      beret.position.set(0.08, 1.8, 0);
      beret.rotation.z = -0.14;
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.08), customAccMat);
      badge.position.set(-0.2, 1.82, 0.47);
      upperBody.add(beret, badge);
    } else {
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.86), customMainMat);
      dome.position.y = 1.72;
      const pom = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), customAccMat);
      pom.position.y = 2.02;
      upperBody.add(dome, pom);
    }

    const darkHair = registerMat(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.82 }));
    if (customCfg.facialHair === 'mustache') {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.14), darkHair);
      st.position.set(0, 1.18, 0.43);
      upperBody.add(st);
    } else if (customCfg.facialHair === 'full_beard') {
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.22), darkHair);
      bd.position.set(0, 1.02, 0.36);
      upperBody.add(bd);
    } else if (customCfg.facialHair === 'mask') {
      const msk = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.36, 0.16), customMainMat);
      msk.position.set(0, 1.14, 0.38);
      upperBody.add(msk);
    } else if (customCfg.facialHair === 'sunglasses') {
      const sg = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.12), darkHair);
      sg.position.set(0, 1.38, 0.43);
      upperBody.add(sg);
    }
  } else {
    // پیتر — Cheerful Bright Knitted Pom-Pom Beanie + Rosy Cheeks & Big Smile!
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.86), helmetBaseMat);
    dome.position.y = 1.72;
    dome.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 0.92), stripeMat);
    band.position.y = 1.56;
    const pom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), whiteTrimMat);
    pom.position.y = 2.04;
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), cheekMat);
    cheekL.position.set(-0.28, 1.24, 0.4);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.28;
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.06), whiteTrimMat);
    smile.position.set(0, 1.14, 0.41);
    upperBody.add(dome, band, pom, cheekL, cheekR, smile);
  }

  // 6. Chunky Character Arms + Distinct 3D Voxel Weapons!
  const sleeveMat = registerMat(
    new THREE.MeshStandardMaterial({ color: sleeveCol, roughness: 0.62 })
  );
  const gloveMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 })
  );

  const armOffsetX = torsoW * 0.5 + 0.14;
  const leftArm = new THREE.Group();
  leftArm.position.set(-armOffsetX, 0.76, 0.04);
  const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.28), sleeveMat);
  leftSleeve.position.y = -0.18;
  leftSleeve.castShadow = true;
  const leftCuff = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), whiteTrimMat);
  leftCuff.position.y = -0.36;
  const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), gloveMat);
  leftGlove.position.y = -0.46;
  leftArm.add(leftSleeve, leftCuff, leftGlove);
  upperBody.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(armOffsetX, 0.76, 0.04);
  const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.28), sleeveMat);
  rightSleeve.position.y = -0.18;
  rightSleeve.castShadow = true;
  const rightCuff = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), whiteTrimMat);
  rightCuff.position.y = -0.36;
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), gloveMat);
  rightGlove.position.y = -0.46;
  rightArm.add(rightSleeve, rightCuff, rightGlove);

  // 6.5 Distinct 3D Voxel Weapon per Hero: Mace (Mir-Gholi), Pistol (Oghab-Ali), Chogan (Peter), Sword (Vosough-Ali)!
  const malletPivot = new THREE.Group();
  malletPivot.position.set(0, -0.46, 0.14);
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMallet,
    roughness: 0.58,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.82,
  });
  const malletGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: team === 'blue' ? 0x38bdf8 : 0xf87171,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.75,
  });

  const effectiveWeapon = getHeroPreset(style, customCfg ?? undefined).weapon;
  const activeSpecialWeapon =
    specialWeaponId && specialWeaponId !== 'none' ? specialWeaponId : null;

  if (activeSpecialWeapon === 'thunder_hammer') {
    // 1. پتک رعد و برق (Thor-style Electric War Hammer!)
    const thunderGlow = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.6,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 2.0), darkIronMat);
    shaft.position.set(0, 0, 0.95);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 1.06), steelMat);
    head.position.set(0, 0, 2.08);
    head.castShadow = true;
    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.42), thunderGlow);
    runeBand.position.set(0, 0, 2.08);
    const capF = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.14), goldMat);
    capF.position.set(0, 0, 2.64);
    malletPivot.add(shaft, head, runeBand, capF);
  } else if (activeSpecialWeapon === 'plasma_katana') {
    // 2. کاتانای پلاسما (Glowing Neon Magenta-Cyan Energy Katana!)
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0xf5d0fe,
      emissive: 0xd946ef,
      emissiveIntensity: 1.15,
      roughness: 0.12,
      metalness: 0.5,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.58), darkIronMat);
    hilt.position.set(0, 0, 0.24);
    const tsuba = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.1), goldMat);
    tsuba.position.set(0, 0, 0.56);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 2.28), darkIronMat);
    spine.position.set(-0.04, 0, 1.72);
    const plasmaEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 2.34), plasmaMat);
    plasmaEdge.position.set(0.06, 0, 1.74);
    malletPivot.add(hilt, tsuba, spine, plasmaEdge);
  } else if (activeSpecialWeapon === 'dragon_flamethrower') {
    // 3. آتش‌افکن اژدها (Dragon-Head Brass & Flame Heavy Cannon!)
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xf97316,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 1.25), darkIronMat);
    body.position.set(0, 0.08, 0.65);
    const fuelTank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.58), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.5 }));
    fuelTank.position.set(0, -0.22, 0.62);
    const dragonNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.52), goldMat);
    dragonNozzle.position.set(0, 0.1, 1.48);
    const pilotFlame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.34), flameMat);
    pilotFlame.position.set(0, 0.1, 1.84);
    malletPivot.add(body, fuelTank, dragonNozzle, pilotFlame);
  } else if (activeSpecialWeapon === 'vampire_scythe') {
    // 4. داس خون‌آشام (Long Curved Crimson Lifesteal War Scythe!)
    const bloodGlow = new THREE.MeshStandardMaterial({
      color: 0xfda4af,
      emissive: 0xe11d48,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 2.55), darkIronMat);
    pole.position.set(0, 0, 1.15);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), goldMat);
    collar.position.set(0, 0, 2.38);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.36), steelMat);
    blade1.position.set(-0.56, 0, 2.48);
    blade1.rotation.y = 0.22;
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.28), bloodGlow);
    blade2.position.set(-1.12, 0, 2.18);
    blade2.rotation.y = 0.85;
    malletPivot.add(pole, collar, blade1, blade2);
  } else if (activeSpecialWeapon === 'frost_minigun') {
    // 5. مینی‌گان یخ‌شکن (Triple-Barrel Cryo Gatling Gun!)
    const cryoGlow = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.72), darkIronMat);
    receiver.position.set(0, 0.04, 0.44);
    const drum = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), cryoGlow);
    drum.position.set(0, -0.26, 0.48);
    const offsets: Array<[number, number]> = [
      [0, 0.13],
      [-0.12, -0.06],
      [0.12, -0.06],
    ];
    for (const [ox, oy] of offsets) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.38), steelMat);
      b.position.set(ox, 0.06 + oy, 1.32);
      malletPivot.add(b);
    }
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.14), cryoGlow);
    clamp.position.set(0, 0.06, 1.72);
    malletPivot.add(receiver, drum, clamp);
  } else if (effectiveWeapon === 'mace') {
    // میرقلی — Heavy Spiked Iron Voxel Mace (گرز میخ‌دار!)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.95), woodMat);
    handle.position.set(0, 0, 0.92);
    handle.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.22), goldMat);
    collar.position.set(0, 0, 1.55);
    const maceHead = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.76), darkIronMat);
    maceHead.position.set(0, 0, 2.02);
    maceHead.castShadow = true;
    const glowCore = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 0.2), malletGlowMat);
    glowCore.position.set(0, 0, 2.02);
    malletPivot.add(handle, collar, maceHead, glowCore);
    const spikeGeo = new THREE.BoxGeometry(0.14, 0.14, 0.16);
    const spikePos: Array<[number, number, number]> = [
      [0.32, 0, 1.85],
      [-0.32, 0, 1.85],
      [0, 0.32, 1.85],
      [0, -0.32, 1.85],
      [0.32, 0, 2.18],
      [-0.32, 0, 2.18],
      [0, 0.32, 2.18],
      [0, -0.32, 2.18],
      [0, 0, 2.46],
    ];
    for (const [sx, sy, sz] of spikePos) {
      const sp = new THREE.Mesh(spikeGeo, steelMat);
      sp.position.set(sx, sy, sz);
      malletPivot.add(sp);
    }
  } else if (effectiveWeapon === 'pistol') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.22), woodMat);
    grip.position.set(0, -0.1, 0.14);
    grip.rotation.x = 0.28;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.56), woodMat);
    frame.position.set(0, 0.08, 0.42);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.15), darkIronMat);
    barrel.position.set(0, 0.16, 0.85);
    barrel.castShadow = true;
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.16), goldMat);
    goldBand.position.set(0, 0.16, 0.56);
    const muzzleTip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.16), malletGlowMat);
    muzzleTip.position.set(0, 0.16, 1.42);
    malletPivot.add(grip, frame, barrel, goldBand, muzzleTip);
  } else if (effectiveWeapon === 'sword') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.52), woodMat);
    grip.position.set(0, 0, 0.22);
    const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.2), goldMat);
    pommel.position.set(0, 0, -0.06);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.16), goldMat);
    guard.position.set(0, 0, 0.5);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.95), steelMat);
    blade.position.set(0, 0, 1.52);
    blade.castShadow = true;
    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 1.85), malletGlowMat);
    edgeGlow.position.set(0, 0, 1.54);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.26), steelMat);
    tip.position.set(0, 0, 2.58);
    malletPivot.add(grip, pommel, guard, blade, edgeGlow, tip);
  } else if (effectiveWeapon === 'knife') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.48), darkIronMat);
    grip.position.set(0, 0, 0.22);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.12), darkIronMat);
    guard.position.set(0, 0, 0.48);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.38), darkIronMat);
    blade.position.set(0, 0, 1.22);
    blade.castShadow = true;
    const sharpEdge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 1.34), steelMat);
    sharpEdge.position.set(0.11, 0, 1.24);
    const glowStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 1.1), malletGlowMat);
    glowStripe.position.set(-0.04, 0, 1.2);
    const tantoTip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.34), steelMat);
    tantoTip.position.set(0.04, 0, 2.02);
    malletPivot.add(grip, guard, blade, sharpEdge, glowStripe, tantoTip);
  } else if (effectiveWeapon === 'cleaver') {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.72), woodMat);
    handle.position.set(0, 0, 0.34);
    handle.castShadow = true;
    const rivets = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.42), goldMat);
    rivets.position.set(0, 0, 0.34);
    const cleaverBlade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 1.65), steelMat);
    cleaverBlade.position.set(0, 0.22, 1.48);
    cleaverBlade.castShadow = true;
    const bloodyEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.62), malletGlowMat);
    bloodyEdge.position.set(0, -0.18, 1.48);
    const hole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.16), darkIronMat);
    hole.position.set(0, 0.46, 2.08);
    malletPivot.add(handle, rivets, cleaverBlade, bloodyEdge, hole);
  } else if (effectiveWeapon === 'scissors') {
    const ringL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.36), goldMat);
    ringL.position.set(-0.22, 0, 0.16);
    const ringR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.36), goldMat);
    ringR.position.set(0.22, 0, 0.16);
    const pivotBolt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), goldMat);
    pivotBolt.position.set(0, 0, 0.62);
    const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 1.75), steelMat);
    bladeL.position.set(-0.22, 0.03, 1.38);
    bladeL.rotation.y = -0.16;
    bladeL.castShadow = true;
    const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 1.75), steelMat);
    bladeR.position.set(0.22, -0.03, 1.38);
    bladeR.rotation.y = 0.16;
    bladeR.castShadow = true;
    const sheenL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 1.6), malletGlowMat);
    sheenL.position.set(-0.18, 0.03, 1.4);
    sheenL.rotation.y = -0.16;
    malletPivot.add(ringL, ringR, pivotBolt, bladeL, bladeR, sheenL);
  } else {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 2.45), woodMat);
    shaft.position.set(0, 0, 1.12);
    shaft.castShadow = true;
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), whiteTrimMat);
    tape.position.set(0, 0, 2.02);
    const malletHead = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.34), woodMat);
    malletHead.position.set(0, 0, 2.34);
    malletHead.castShadow = true;
    const capL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.38), malletGlowMat);
    capL.position.set(-0.46, 0, 2.34);
    const capR = capL.clone();
    capR.position.x = 0.46;
    malletPivot.add(shaft, tape, malletHead, capL, capR);
  }

  rightArm.add(malletPivot);
  upperBody.add(rightArm);

  // 7. Dual Swoosh Trails: Horizontal Crescent Sweep + Vertical Overhead Slam Arc!
  const swooshGeo = new THREE.RingGeometry(1.3, 3.55, 26, 1, -Math.PI * 0.72, Math.PI * 1.44);
  swooshGeo.rotateX(-Math.PI / 2);
  const swooshMat = new THREE.MeshBasicMaterial({
    color: team === 'blue' ? 0x7dd3fc : 0xfca5a5,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const swooshArc = new THREE.Mesh(swooshGeo, swooshMat);
  swooshArc.position.y = 0.95;
  root.add(swooshArc);

  const slamGeo = new THREE.RingGeometry(1.05, 3.35, 22, 1, -Math.PI * 0.15, Math.PI * 0.85);
  slamGeo.rotateY(Math.PI / 2);
  const slamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slamArc = new THREE.Mesh(slamGeo, slamMat);
  slamArc.position.set(0, 1.3, 0.3);
  root.add(slamArc);

  // 7.5 Swirling Whirlwind Tornado Vortex (for Peter's "برو کنار بزار باد بیاد!" gale special!)
  const windVortex = new THREE.Group();
  windVortex.visible = false;
  for (let i = 0; i < 4; i++) {
    const r = 1.25 + i * 0.62;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.11, 6, 20, Math.PI * 1.45).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x7dd3fc,
        transparent: true,
        opacity: 0.75 - i * 0.12,
        depthWrite: false,
      })
    );
    band.position.y = 0.35 + i * 0.65;
    band.rotation.y = i * 1.5;
    windVortex.add(band);
  }
  root.add(windVortex);

  // 8. Comedic Dizzy Spinning Stars
  const dizzyStars = new THREE.Group();
  dizzyStars.position.y = 2.55;
  dizzyStars.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.14, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
    dizzyStars.add(star);
  }
  root.add(dizzyStars);

  // 3D Luminous Angel Wings (unfolds & flaps during Angel Wings Flight mystic power!)
  const wingsGroup = new THREE.Group();
  wingsGroup.position.set(0, 0.72, -0.34);
  wingsGroup.visible = false;
  const wingFeatherMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.2,
  });
  const wingTipMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.4,
  });
  const buildWingSide = (dir: 1 | -1) => {
    const wg = new THREE.Group();
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.12), wingFeatherMat);
    f1.position.set(dir * 0.55, 0.26, -0.05);
    f1.rotation.z = dir * 0.25;
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.2, 0.1), wingTipMat);
    f2.position.set(dir * 0.78, 0.08, -0.08);
    f2.rotation.z = dir * 0.08;
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.09), wingFeatherMat);
    f3.position.set(dir * 0.65, -0.1, -0.08);
    f3.rotation.z = -dir * 0.12;
    const f4 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.08), wingFeatherMat);
    f4.position.set(dir * 0.45, -0.26, -0.06);
    f4.rotation.z = -dir * 0.28;
    wg.add(f1, f2, f3, f4);
    return wg;
  };
  const leftWing = buildWingSide(-1);
  const rightWing = buildWingSide(1);
  wingsGroup.add(leftWing, rightWing);
  upperBody.add(wingsGroup);

  // Mystic Aura Ring around hero's base (Haste, Berserk, Cripple, Flight, Heal)
  const mysticAuraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.98, 1.32, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  mysticAuraRing.position.y = 0.055;
  root.add(mysticAuraRing);

  const { sprite: labelSprite, update } = createOverheadLabel();
  labelSprite.position.y = 3.15;
  root.add(labelSprite);

  return {
    style,
    team,
    visualKey,
    root,
    bodyGroup,
    upperBody,
    scarfTail,
    leftFoot,
    rightFoot,
    leftArm,
    rightArm,
    malletPivot,
    malletGlowMat,
    swooshArc,
    slamArc,
    windVortex,
    dizzyStars,
    wingsGroup,
    leftWing,
    rightWing,
    mysticAuraRing,
    teamRing,
    labelSprite,
    updateLabel: (name, level, hp, maxHp, t, isLocal) =>
      update(name, level, hp, maxHp, t, isLocal),
    setHitFlash: (active: boolean) => {
      for (const entry of flashMaterials) {
        if (active) {
          entry.mat.emissive.setHex(0xffffff);
          entry.mat.emissiveIntensity = 0.55;
        } else {
          entry.mat.emissive.setHex(entry.baseEmissive);
          entry.mat.emissiveIntensity = entry.baseIntensity;
        }
      }
    },
    setGhostOpacity: (opacity: number) => {
      const isGhost = opacity < 0.99;
      for (const entry of flashMaterials) {
        entry.mat.transparent = isGhost;
        entry.mat.opacity = opacity;
      }
    },
  };
}

export interface NpcRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  telegraphRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  updateLabel: (name: string, hp: number, maxHp: number) => void;
  setHitFlash: (active: boolean) => void;
}

export function createNpcVoxelModel(kind: NpcKind, textures: VoxelTexturePack): NpcRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const flashMats: THREE.MeshStandardMaterial[] = [];
  const reg = (m: THREE.MeshStandardMaterial) => {
    flashMats.push(m);
    return m;
  };

  const scale = kind === 'yeti' ? 1.55 : kind === 'snowman' ? 1.15 : 0.95;

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3 * scale, 2.3 * scale).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  sh.position.y = 0.025;
  root.add(sh);

  const telegraphRadius = kind === 'yeti' ? 4.7 : 2.6;
  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(telegraphRadius * 0.72, telegraphRadius, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  telegraphRing.position.y = 0.06;
  root.add(telegraphRing);

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();

  if (kind === 'penguin') {
    const darkMat = reg(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }));
    const bellyMat = reg(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 }));
    const orangeMat = reg(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));

    const footL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.45), orangeMat);
    footL.position.set(-0.24, 0.07, 0.1);
    const footR = footL.clone();
    footR.position.x = 0.24;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.15, 0.78), darkMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.14), bellyMat);
    belly.position.set(0, 0.68, 0.36);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.68, 0.74), darkMat);
    head.position.y = 1.54;
    head.castShadow = true;

    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.32), orangeMat);
    beak.position.set(0, 1.46, 0.46);

    const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const pupil = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), eyeW);
    eL.position.set(-0.18, 1.62, 0.37);
    const eR = eL.clone();
    eR.position.x = 0.18;
    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.09), pupil);
    browL.position.set(-0.18, 1.72, 0.39);
    browL.rotation.z = -0.35;
    const browR = browL.clone();
    browR.position.x = 0.18;
    browR.rotation.z = 0.35;

    leftArm.position.set(-0.56, 1.05, 0);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.38), darkMat);
    wingL.position.y = -0.26;
    leftArm.add(wingL);

    rightArm.position.set(0.56, 1.05, 0);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.38), darkMat);
    wingR.position.y = -0.26;
    const club = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.95),
      new THREE.MeshStandardMaterial({ map: textures.woodMallet, roughness: 0.7 })
    );
    club.position.set(0.05, -0.45, 0.45);
    rightArm.add(wingR, club);

    bodyGroup.add(footL, footR, torso, belly, head, beak, eL, eR, browL, browR, leftArm, rightArm);
  } else if (kind === 'snowman') {
    const snowMat = reg(
      new THREE.MeshStandardMaterial({ map: textures.snowBank, roughness: 0.85, metalness: 0.02 })
    );
    const scarfMat = reg(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.8 }));
    const bucketMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.28, metalness: 0.86 })
    );
    const carrotMat = reg(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

    const baseCube = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.96, 1.36), snowMat);
    baseCube.position.y = 0.48;
    baseCube.castShadow = true;
    const midCube = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.82, 1.06), snowMat);
    midCube.position.y = 1.34;
    midCube.castShadow = true;
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.22, 1.14), scarfMat);
    scarf.position.y = 1.76;
    const headCube = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.84), snowMat);
    headCube.position.y = 2.22;
    headCube.castShadow = true;

    const carrot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.46), carrotMat);
    carrot.position.set(0, 2.2, 0.56);
    const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.76), bucketMat);
    bucket.position.set(0.05, 2.78, 0);
    bucket.rotation.z = -0.14;
    bucket.castShadow = true;

    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.08), coalMat);
    eL.position.set(-0.2, 2.34, 0.43);
    const eR = eL.clone();
    eR.position.x = 0.2;

    const stickMat = new THREE.MeshStandardMaterial({ map: textures.pineBark, roughness: 0.9 });
    leftArm.position.set(-0.56, 1.48, 0);
    const stickL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.14), stickMat);
    stickL.position.x = -0.4;
    leftArm.add(stickL);

    rightArm.position.set(0.56, 1.48, 0);
    const stickR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.14), stickMat);
    stickR.position.x = 0.4;
    rightArm.add(stickR);

    bodyGroup.add(baseCube, midCube, scarf, headCube, carrot, bucket, eL, eR, leftArm, rightArm);
  } else if (kind === 'demon') {
    // Fiery Horned Voxel Volcano Demon that shoots fireballs!
    const skinMat = reg(
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.45,
        roughness: 0.45,
      })
    );
    const darkMat = reg(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 }));
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.72, 0.42), darkMat);
    legL.position.set(-0.32, 0.36, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.32;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.2, 0.76), skinMat);
    torso.position.y = 1.28;
    torso.castShadow = true;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.8), fireMat);
    core.position.y = 1.32;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.8, 0.82), skinMat);
    head.position.set(0, 2.25, 0.06);
    head.castShadow = true;

    const eyeGlow = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), eyeGlow);
    eL.position.set(-0.2, 2.32, 0.48);
    const eR = eL.clone();
    eR.position.x = 0.2;

    // Curved Obsidian Horns
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.18), darkMat);
    hornL.position.set(-0.46, 2.75, -0.02);
    hornL.rotation.z = 0.42;
    const hornR = hornL.clone();
    hornR.position.x = 0.46;
    hornR.rotation.z = -0.42;

    // Jagged Voxel Demon Wings
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.12), darkMat);
    wingL.position.set(-0.95, 1.65, -0.46);
    wingL.rotation.y = 0.35;
    wingL.rotation.z = 0.25;
    const wingR = wingL.clone();
    wingR.position.x = 0.95;
    wingR.rotation.y = -0.35;
    wingR.rotation.z = -0.25;

    leftArm.position.set(-0.78, 1.68, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.38), skinMat);
    armL.position.y = -0.38;
    const fistL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), fireMat);
    fistL.position.y = -0.84;
    leftArm.add(armL, fistL);

    rightArm.position.set(0.78, 1.68, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.38), skinMat);
    armR.position.y = -0.38;
    const fistR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), fireMat);
    fistR.position.y = -0.84;
    rightArm.add(armR, fistR);

    bodyGroup.add(legL, legR, torso, core, head, eL, eR, hornL, hornR, wingL, wingR, leftArm, rightArm);
  } else if (kind === 'polar_bear' || kind === 'grizzly') {
    // Chunky Minecraft-Style Bear (Polar Bear in Winter, Massive Grizzly in Natural Forest!)
    const isPolar = kind === 'polar_bear';
    const furMat = reg(
      new THREE.MeshStandardMaterial({
        color: isPolar ? 0xf1f5f9 : 0x6b3e26,
        roughness: 0.82,
      })
    );
    const snoutMat = reg(
      new THREE.MeshStandardMaterial({
        color: isPolar ? 0xe2e8f0 : 0xa67c52,
        roughness: 0.78,
      })
    );
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const s = isPolar ? 1.05 : 1.2;

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38 * s, 1.05 * s, 1.95 * s), furMat);
    body.position.set(0, 1.05 * s, -0.1);
    body.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.92 * s, 0.82 * s, 0.86 * s), furMat);
    head.position.set(0, 1.32 * s, 1.1 * s);
    head.castShadow = true;

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.38 * s, 0.42 * s), snoutMat);
    snout.position.set(0, 1.15 * s, 1.56 * s);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.2 * s, 0.14 * s, 0.12 * s), darkMat);
    nose.position.set(0, 1.24 * s, 1.76 * s);

    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.22 * s, 0.22 * s, 0.16 * s), furMat);
    earL.position.set(-0.34 * s, 1.78 * s, 1.0 * s);
    const earR = earL.clone();
    earR.position.x = 0.34 * s;

    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.12 * s, 0.08 * s), darkMat);
    eL.position.set(-0.24 * s, 1.44 * s, 1.54 * s);
    const eR = eL.clone();
    eR.position.x = 0.24 * s;

    const backLegL = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.65 * s, 0.44 * s), furMat);
    backLegL.position.set(-0.44 * s, 0.32 * s, -0.78 * s);
    backLegL.castShadow = true;
    const backLegR = backLegL.clone();
    backLegR.position.x = 0.44 * s;

    leftArm.position.set(-0.46 * s, 0.68 * s, 0.56 * s);
    const frontLegL = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.68 * s, 0.44 * s), furMat);
    frontLegL.position.y = -0.34 * s;
    frontLegL.castShadow = true;
    leftArm.add(frontLegL);

    rightArm.position.set(0.46 * s, 0.68 * s, 0.56 * s);
    const frontLegR = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.68 * s, 0.44 * s), furMat);
    frontLegR.position.y = -0.34 * s;
    frontLegR.castShadow = true;
    rightArm.add(frontLegR);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26 * s, 0.24 * s, 0.24 * s), furMat);
    tail.position.set(0, 1.15 * s, -1.12 * s);

    bodyGroup.add(body, head, snout, nose, earL, earR, eL, eR, backLegL, backLegR, leftArm, rightArm, tail);
  } else if (kind === 'lion') {
    // Fierce Chunky Minecraft-Style Golden Lion with Fluffy Blocky Mane!
    const coatMat = reg(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 }));
    const maneMat = reg(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.4 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 1.75), coatMat);
    body.position.set(0, 0.96, -0.1);
    body.castShadow = true;

    // Thick voxel mane collar!
    const mane = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.32, 0.78), maneMat);
    mane.position.set(0, 1.28, 0.78);
    mane.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.76), coatMat);
    head.position.set(0, 1.24, 1.14);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.32), coatMat);
    snout.position.set(0, 1.1, 1.56);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.1), darkMat);
    nose.position.set(0, 1.18, 1.72);
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), eyeMat);
    eL.position.set(-0.22, 1.36, 1.52);
    const eR = eL.clone();
    eR.position.x = 0.22;

    const bL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 0.34), coatMat);
    bL.position.set(-0.36, 0.32, -0.72);
    bL.castShadow = true;
    const bR = bL.clone();
    bR.position.x = 0.36;

    leftArm.position.set(-0.36, 0.66, 0.56);
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.34), coatMat);
    fL.position.y = -0.33;
    leftArm.add(fL);

    rightArm.position.set(0.36, 0.66, 0.56);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.66, 0.34), coatMat);
    fR.position.y = -0.33;
    rightArm.add(fR);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.92), coatMat);
    tail.position.set(0, 1.05, -1.25);
    tail.rotation.x = 0.3;
    const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.28), maneMat);
    tuft.position.set(0, 1.18, -1.7);

    bodyGroup.add(body, mane, head, snout, nose, eL, eR, bL, bR, leftArm, rightArm, tail, tuft);
  } else {
    const furMat = reg(
      new THREE.MeshStandardMaterial({ color: 0xe2f3ff, roughness: 0.85, metalness: 0.05 })
    );
    const skinMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, metalness: 0.18 })
    );
    const hornMat = reg(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.24, metalness: 0.5 })
    );

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.95, 0.72), furMat);
    legL.position.set(-0.52, 0.48, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.52;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.65, 1.45), furMat);
    chest.position.y = 1.72;
    chest.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.05), skinMat);
    head.position.set(0, 2.72, 0.24);
    head.castShadow = true;

    const eyeGlow = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), eyeGlow);
    eL.position.set(-0.26, 2.8, 0.77);
    const eR = eL.clone();
    eR.position.x = 0.26;

    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), hornMat);
    hornL.position.set(-0.68, 3.24, 0.12);
    hornL.rotation.z = 0.35;
    const hornR = hornL.clone();
    hornR.position.x = 0.68;
    hornR.rotation.z = -0.35;

    leftArm.position.set(-1.32, 2.15, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.65, 0.68), furMat);
    armL.position.y = -0.68;
    armL.castShadow = true;
    leftArm.add(armL);

    rightArm.position.set(1.32, 2.15, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.65, 0.68), furMat);
    armR.position.y = -0.68;
    armR.castShadow = true;
    rightArm.add(armR);

    bodyGroup.add(legL, legR, chest, head, eL, eR, hornL, hornR, leftArm, rightArm);
  }

  const { sprite: labelSprite, update } = createOverheadLabel();
  labelSprite.position.y =
    kind === 'yeti'
      ? 4.3
      : kind === 'demon'
        ? 3.7
        : kind === 'snowman'
          ? 3.5
          : kind === 'grizzly' || kind === 'polar_bear' || kind === 'lion'
            ? 2.85
            : 2.65;
  root.add(labelSprite);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    telegraphRing,
    labelSprite,
    updateLabel: (name, hp, maxHp) => update(name, 1, hp, maxHp, 'npc', false),
    setHitFlash: (active: boolean) => {
      for (const m of flashMats) {
        m.emissive.setHex(active ? 0xffffff : 0x000000);
        m.emissiveIntensity = active ? 0.65 : 0;
      }
    },
  };
}

export function createResourceVoxelModel(
  kind: ResourceKind,
  textures: VoxelTexturePack,
  realm: RealmId = 'glacier'
): THREE.Group {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.9, 2.9).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    })
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  if (kind === 'tree') {
    const trunkMat = new THREE.MeshStandardMaterial({
      map: textures.pineBark,
      color: realm === 'volcano' ? 0x57534e : 0xffffff,
      roughness: 0.88,
    });
    const leafColor =
      realm === 'crystal_forest'
        ? 0x22c55e
        : realm === 'volcano'
          ? 0x9a3412
          : realm === 'citadel'
            ? 0x0f766e
            : 0xffffff;
    const leafMat = new THREE.MeshStandardMaterial({
      map: textures.pineFoliage,
      color: leafColor,
      emissive: realm === 'volcano' ? 0x431407 : 0x000000,
      emissiveIntensity: realm === 'volcano' ? 0.25 : 0,
      roughness: 0.78,
    });
    const capColor =
      realm === 'volcano' ? 0xf97316 : realm === 'crystal_forest' ? 0x4ade80 : 0xffffff;
    const snowMat = new THREE.MeshStandardMaterial({
      map: realm === 'crystal_forest' ? textures.pineFoliage : textures.snowBank,
      color: capColor,
      emissive: realm === 'volcano' ? 0xea580c : 0x000000,
      emissiveIntensity: realm === 'volcano' ? 0.4 : 0,
      roughness: 0.72,
    });

    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.38, 0.64), trunkMat);
    trunk.position.y = 0.69;
    trunk.castShadow = true;
    trunk.receiveShadow = true;

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.96, 2.25), leafMat);
    tier1.position.y = 1.66;
    tier1.castShadow = true;
    const snow1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 2.3), snowMat);
    snow1.position.y = 2.16;

    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.9, 1.66), leafMat);
    tier2.position.y = 2.64;
    tier2.castShadow = true;
    const snow2 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 1.72), snowMat);
    snow2.position.y = 3.12;

    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.86, 1.02), leafMat);
    tier3.position.y = 3.56;
    tier3.castShadow = true;
    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.68), snowMat);
    snowTop.position.y = 4.12;

    group.add(trunk, tier1, snow1, tier2, snow2, tier3, snowTop);
  } else if (kind === 'iron') {
    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.ironRock,
      color: realm === 'volcano' ? 0x57534e : realm === 'citadel' ? 0x94a3b8 : 0xffffff,
      roughness: 0.72,
      metalness: 0.32,
    });
    const oreMat = new THREE.MeshStandardMaterial({
      color: realm === 'volcano' ? 0xfdba74 : 0xe2e8f0,
      emissive: realm === 'volcano' ? 0xc2410c : 0x000000,
      emissiveIntensity: realm === 'volcano' ? 0.35 : 0,
      roughness: 0.18,
      metalness: 0.94,
    });

    const mainRock = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.48, 1.78), rockMat);
    mainRock.position.set(0, 0.74, 0);
    mainRock.rotation.y = 0.25;
    mainRock.castShadow = true;
    mainRock.receiveShadow = true;

    const sideRock = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.96, 1.18), rockMat);
    sideRock.position.set(0.74, 0.48, 0.45);
    sideRock.rotation.set(0.1, -0.4, -0.1);
    sideRock.castShadow = true;

    const capRock = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.7, 1.06), rockMat);
    capRock.position.set(-0.22, 1.54, -0.12);
    capRock.castShadow = true;

    const nugget1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), oreMat);
    nugget1.position.set(0.75, 1.14, -0.38);
    nugget1.rotation.set(0.4, 0.5, 0.2);

    const nugget2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), oreMat);
    nugget2.position.set(-0.68, 0.96, 0.65);
    nugget2.rotation.set(-0.3, 0.6, 0.4);

    const nugget3 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), oreMat);
    nugget3.position.set(0.1, 1.9, 0.15);

    group.add(mainRock, sideRock, capRock, nugget1, nugget2, nugget3);
  } else {
    const baseIceMat = new THREE.MeshStandardMaterial({
      color: realm === 'volcano' ? 0x44403c : realm === 'crystal_forest' ? 0x6d28d9 : 0x38bdf8,
      roughness: 0.24,
      metalness: 0.22,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      map: textures.sudoCrystal,
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.16,
      metalness: 0.38,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });

    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.44, 1.95), baseIceMat);
    ped.position.y = 0.22;
    ped.receiveShadow = true;

    const spireMain = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), crystalMat);
    spireMain.position.set(0, 1.4, 0);
    spireMain.rotation.y = Math.PI / 4;
    spireMain.castShadow = true;

    const spireL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.6, 0.56), crystalMat);
    spireL.position.set(-0.56, 0.98, 0.28);
    spireL.rotation.set(0.18, 0.3, 0.26);
    spireL.castShadow = true;

    const spireR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, 0.52), crystalMat);
    spireR.position.set(0.58, 0.9, -0.22);
    spireR.rotation.set(-0.15, -0.4, -0.28);
    spireR.castShadow = true;

    const spireBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.46), crystalMat);
    spireBack.position.set(0.12, 0.8, -0.58);
    spireBack.rotation.x = -0.25;

    group.add(ped, spireMain, spireL, spireR, spireBack);
  }

  return group;
}

export function createRealmLandmarkPillar(
  realm: RealmId,
  textures: VoxelTexturePack
): THREE.Group {
  const group = new THREE.Group();

  const stoneCol =
    realm === 'volcano'
      ? 0x292524
      : realm === 'crystal_forest'
        ? 0x5c4033
        : realm === 'citadel'
          ? 0xd6d3d1
          : 0x3b82c4;
  const glowCol =
    realm === 'volcano'
      ? 0xf97316
      : realm === 'crystal_forest'
        ? 0xfacc15
        : realm === 'citadel'
          ? 0xfbbf24
          : 0x7dd3fc;

  const baseMat = new THREE.MeshStandardMaterial({
    map: textures.ironRock,
    color: stoneCol,
    roughness: 0.65,
    metalness: 0.25,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: glowCol,
    emissive: glowCol,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 2.2), baseMat);
  plinth.position.y = 0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 1.3), baseMat);
  shaft.position.y = 2.9;
  shaft.castShadow = true;

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 1.9), baseMat);
  cap.position.y = 5.35;
  cap.castShadow = true;

  const crystalLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), lanternMat);
  crystalLantern.position.y = 6.55;
  crystalLantern.name = 'realmLantern';

  group.add(plinth, shaft, cap, crystalLantern);
  return group;
}

/**
 * Team Camp Base featuring the reference-inspired checkered pixel-art Hockey/Chogan Goal + Warm Healing Hearth!
 */
export function createTeamCampHearth(team: TeamId, textures: VoxelTexturePack): THREE.Group {
  const group = new THREE.Group();
  const meta = TEAM_META[team];
  const teamCol = new THREE.Color(meta.primaryHex);
  const frameMat = new THREE.MeshStandardMaterial({
    color: team === 'blue' ? 0x0ea5e9 : 0xdc2626,
    roughness: 0.35,
    metalness: 0.3,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: team === 'blue' ? textures.goalNetBlue : textures.goalNetRed,
    roughness: 0.8,
  });

  // Healing Zone Ring on dark ice
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 5.35, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: teamCol,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.position.y = 0.035;
  group.add(ring);

  // Reference-inspired Checkered Pixel-Art Chogan Goal Gate!
  const goalGroup = new THREE.Group();
  const dir = team === 'blue' ? -1 : 1; // back of goal faces arena edge
  goalGroup.position.set(dir * 2.1, 0, 0);
  if (team === 'red') goalGroup.rotation.y = Math.PI;

  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.35, 0.24), frameMat);
  postL.position.set(0.7, 1.18, -1.7);
  postL.castShadow = true;
  const postR = postL.clone();
  postR.position.z = 1.7;
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 3.64), frameMat);
  crossbar.position.set(0.7, 2.35, 0);
  crossbar.castShadow = true;

  // Checkered pixel net walls
  const backNet = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 3.4), netMat);
  backNet.position.set(-0.75, 1.1, 0);
  backNet.castShadow = true;
  const sideNetL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.2, 0.16), netMat);
  sideNetL.position.set(0, 1.1, -1.68);
  const sideNetR = sideNetL.clone();
  sideNetR.position.z = 1.68;
  const topNet = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 3.4), netMat);
  topNet.position.set(0, 2.28, 0);

  goalGroup.add(postL, postR, crossbar, backNet, sideNetL, sideNetR, topNet);
  group.add(goalGroup);

  // Compact glowing hearth crystal inside camp ring for warmth & healing cue
  const flameOuter = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    new THREE.MeshStandardMaterial({
      color: team === 'blue' ? 0x38bdf8 : 0xf97316,
      emissive: team === 'blue' ? 0x0ea5e9 : 0xea580c,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    })
  );
  flameOuter.position.set(dir * 2.1, 3.15, 0);
  flameOuter.name = 'hearthFlame';
  group.add(flameOuter);

  return group;
}

/**
 * Adorable Minecraft-style Ambient Biome Wildlife Animals!
 */
export function createAnimalVoxelModel(kind: AnimalKind, textures: VoxelTexturePack): THREE.Group {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  shadow.position.y = 0.02;
  root.add(shadow);

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

  if (kind === 'fox') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.92), whiteMat);
    body.position.set(0, 0.46, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.48), whiteMat);
    head.position.set(0, 0.58, 0.62);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), whiteMat);
    snout.position.set(0, 0.5, 0.92);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.1), whiteMat);
    earL.position.set(-0.16, 0.86, 0.58);
    const earR = earL.clone();
    earR.position.x = 0.16;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.65), whiteMat);
    tail.position.set(0, 0.52, -0.72);
    tail.rotation.x = 0.28;
    const legGeo = new THREE.BoxGeometry(0.14, 0.28, 0.14);
    const legs = [
      [-0.18, 0.14, 0.3],
      [0.18, 0.14, 0.3],
      [-0.18, 0.14, -0.3],
      [0.18, 0.14, -0.3],
    ].map(([x, y, z]) => {
      const m = new THREE.Mesh(legGeo, darkMat);
      m.position.set(x, y, z);
      return m;
    });
    root.add(body, head, snout, earL, earR, tail, ...legs);
  } else if (kind === 'rabbit') {
    const fur = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 });
    const pink = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.52), fur);
    body.position.set(0, 0.24, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.34), fur);
    head.position.set(0, 0.44, 0.28);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.08), fur);
    earL.position.set(-0.1, 0.7, 0.24);
    const earR = earL.clone();
    earR.position.x = 0.1;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), pink);
    nose.position.set(0, 0.42, 0.46);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), fur);
    tail.position.set(0, 0.26, -0.3);
    root.add(body, head, earL, earR, nose, tail);
  } else if (kind === 'deer') {
    const coat = new THREE.MeshStandardMaterial({ color: 0x9a6b43, roughness: 0.8 });
    const antler = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.75 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 1.28), coat);
    body.position.set(0, 0.96, 0);
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.34), coat);
    neck.position.set(0, 1.38, 0.56);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.62), coat);
    head.position.set(0, 1.66, 0.72);
    const antL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), antler);
    antL.position.set(-0.22, 2.02, 0.6);
    antL.rotation.z = 0.32;
    const antR = antL.clone();
    antR.position.x = 0.22;
    antR.rotation.z = -0.32;
    const legGeo = new THREE.BoxGeometry(0.16, 0.7, 0.16);
    const legs = [
      [-0.22, 0.35, 0.46],
      [0.22, 0.35, 0.46],
      [-0.22, 0.35, -0.46],
      [0.22, 0.35, -0.46],
    ].map(([x, y, z]) => {
      const m = new THREE.Mesh(legGeo, coat);
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    });
    root.add(body, neck, head, antL, antR, ...legs);
  } else if (kind === 'lava_imp') {
    const skin = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.6,
      roughness: 0.45,
    });
    const eye = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.46), skin);
    body.position.y = 0.42;
    body.castShadow = true;
    const hL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), darkMat);
    hL.position.set(-0.2, 0.78, 0);
    const hR = hL.clone();
    hR.position.x = 0.2;
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), eye);
    eL.position.set(-0.12, 0.5, 0.24);
    const eR = eL.clone();
    eR.position.x = 0.12;
    root.add(body, hL, hR, eL, eR);
  } else if (kind === 'lion') {
    // Roaming Young Forest Lion
    const coat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.74 });
    const mane = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 1.24), coat);
    body.position.y = 0.68;
    body.castShadow = true;
    const maneBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.92, 0.56), mane);
    maneBox.position.set(0, 0.9, 0.56);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.52), coat);
    head.position.set(0, 0.88, 0.82);
    const legGeo = new THREE.BoxGeometry(0.22, 0.46, 0.22);
    const legs = [
      [-0.25, 0.23, 0.44],
      [0.25, 0.23, 0.44],
      [-0.25, 0.23, -0.44],
      [0.25, 0.23, -0.44],
    ].map(([x, y, z]) => {
      const m = new THREE.Mesh(legGeo, coat);
      m.position.set(x, y, z);
      return m;
    });
    root.add(body, maneBox, head, ...legs);
  } else {
    // Roaming Polar Bear Cub (Winter) or Grizzly Cub (Forest)
    const isPolar = kind === 'polar_bear';
    const fur = new THREE.MeshStandardMaterial({
      color: isPolar ? 0xf1f5f9 : 0x6b3e26,
      roughness: 0.82,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 1.32), fur);
    body.position.y = 0.72;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.56, 0.6), fur);
    head.position.set(0, 0.92, 0.76);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), darkMat);
    nose.position.set(0, 0.84, 1.1);
    const legGeo = new THREE.BoxGeometry(0.28, 0.44, 0.28);
    const legs = [
      [-0.3, 0.22, 0.44],
      [0.3, 0.22, 0.44],
      [-0.3, 0.22, -0.44],
      [0.3, 0.22, -0.44],
    ].map(([x, y, z]) => {
      const m = new THREE.Mesh(legGeo, fur);
      m.position.set(x, y, z);
      return m;
    });
    root.add(body, head, nose, ...legs);
  }

  return root;
}

/**
 * Explosive Volcano Magma Trap (تله انفجاری آتشفشانی)
 */
export function createVolcanoTrapModel(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.72, metalness: 0.35 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xdc2626,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 2.1), baseMat);
  plate.position.y = 0.09;
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 1.1), coreMat);
  core.position.y = 0.16;
  core.name = 'trapCore';

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.65, 2.15, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.position.y = 0.04;
  ring.name = 'trapRing';

  group.add(plate, core, ring);
  return group;
}

/**
 * Blazing Voxel Demon Fireball
 */
export function createFireballModel(): THREE.Group {
  const g = new THREE.Group();
  const inner = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.62, 0.62),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  const outer = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.92, 0.92),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.78,
    })
  );
  g.add(inner, outer);
  return g;
}

/**
 * Elemental & Forged Grappling Hook 3D Models (each upgrade has its own silhouette & animated parts!)
 */
export function createHookHeadModel(
  team: TeamId,
  hookKind: HookUpgradeId = 'standard'
): THREE.Group {
  const g = new THREE.Group();

  if (hookKind === 'electric') {
    // قلاب برقی — Dual Tesla Coils + Crackling Cyan Plasma Core!
    const steel = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.25,
      metalness: 0.85,
    });
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.9), steel);
    const prongL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.78), arcMat);
    prongL.position.set(-0.36, 0, 0.25);
    prongL.rotation.y = 0.26;
    const prongR = prongL.clone();
    prongR.position.x = 0.36;
    prongR.rotation.y = -0.26;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), arcMat);
    core.position.set(0, 0, 0.42);
    const coilRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 6, 12), arcMat);
    coilRing.position.set(0, 0, -0.15);
    g.add(shaft, prongL, prongR, core, coilRing);
    g.userData.spinPart = core;
    return g;
  }

  if (hookKind === 'fire') {
    // قلاب آتشین — Molten Dragon Claw with Blazing Flame Fins!
    const obsidian = new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.5,
      metalness: 0.6,
    });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 1.5,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.95), obsidian);
    const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.72), lavaMat);
    jawL.position.set(-0.36, 0, 0.16);
    jawL.rotation.y = 0.52;
    const jawR = jawL.clone();
    jawR.position.x = 0.36;
    jawR.rotation.y = -0.52;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), coreMat);
    core.position.set(0, 0.05, 0.42);
    core.rotation.set(0.7, 0.7, 0);
    g.add(body, jawL, jawR, core);
    g.userData.spinPart = core;
    return g;
  }

  if (hookKind === 'magic') {
    // قلاب جادویی — Floating Arcane Crystal inside Spinning Golden-Violet Runic Rings!
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0x9333ea,
      emissiveIntensity: 1.3,
      roughness: 0.12,
      metalness: 0.35,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xc084fc,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.7,
    });
    const spinner = new THREE.Group();
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
    crystal.scale.set(0.85, 0.85, 1.45);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 16), ringMat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 16), ringMat);
    ring2.rotation.x = Math.PI / 2;
    spinner.add(crystal, ring1, ring2);
    g.add(spinner);
    g.userData.spinPart = spinner;
    return g;
  }

  if (hookKind === 'bladed') {
    // قلاب تیغ‌دار — Spinning Crimson Triple-Saw Blade Hook!
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0xbe123c,
      emissiveIntensity: 0.7,
      roughness: 0.18,
      metalness: 0.92,
    });
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0x881337,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    const sawGroup = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 8), hubMat);
    sawGroup.add(hub);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.62), bladeMat);
      blade.position.set(Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36);
      blade.rotation.y = a + 0.55;
      sawGroup.add(blade);
    }
    const baseSpike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 6), bladeMat);
    baseSpike.rotation.x = Math.PI / 2;
    baseSpike.position.z = 0.5;
    g.add(sawGroup, baseSpike);
    g.userData.spinPart = sawGroup;
    return g;
  }

  if (hookKind === 'stone') {
    // قلاب سنگی — Heavy Faceted Granite Boulder with Iron Bands & Rock Spikes!
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.92,
      metalness: 0.08,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x44403c,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.75,
    });
    const boulder = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), stoneMat);
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.16), bandMat);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.98, 0.16), bandMat);
    const spikeF = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 5), bandMat);
    spikeF.rotation.x = Math.PI / 2;
    spikeF.position.z = 0.52;
    boulder.add(rock, band1, band2, spikeF);
    g.add(boulder);
    g.userData.spinPart = boulder;
    return g;
  }

  // Standard Forged Iron Hook
  const iron = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: team === 'blue' ? 0x0ea5e9 : 0xf43f5e,
    emissiveIntensity: 0.68,
    roughness: 0.24,
    metalness: 0.8,
  });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.95), iron);
  const prongL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.65), iron);
  prongL.position.set(-0.34, 0, -0.1);
  prongL.rotation.y = 0.68;
  const prongR = prongL.clone();
  prongR.position.x = 0.34;
  prongR.rotation.y = -0.68;
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), iron);
  tip.position.z = 0.45;
  g.add(shaft, prongL, prongR, tip);
  return g;
}

/**
 * Mir-Gholi's Thrown Explosive Voxel Red Brick (آجر انفجاری میرقلی!)
 */
export function createBrickModel(): THREE.Group {
  const g = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.72,
    metalness: 0.08,
  });
  const mortarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 });
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.46, 1.12), brickMat);
  block.castShadow = true;
  const groove = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 1.14), mortarMat);
  const spark = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), sparkMat);
  spark.position.set(0, 0.34, -0.35);
  g.add(block, groove, spark);
  return g;
}

/**
 * Oghab-Ali's Fast Golden Pistol Bullet Tracer (گلوله تپانچه عقاب‌علی!)
 */
export function createBulletModel(team?: TeamId): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.72),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  const trail = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, 1.15),
    new THREE.MeshBasicMaterial({
      color: team === 'red' ? 0xf97316 : 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    })
  );
  trail.position.z = -0.45;
  g.add(core, trail);
  return g;
}

/**
 * Vosough-Ali's Flapping Voxel Magic Pigeon (کبوتر جادویی وثوق‌علی!)
 */
export function createPigeonModel(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const greyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.92), whiteMat);
  body.castShadow = true;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.38), greyMat);
  neck.position.set(0, 0.28, 0.36);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.4), whiteMat);
  head.position.set(0, 0.48, 0.46);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.24), beakMat);
  beak.position.set(0, 0.44, 0.74);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), eyeMat);
  eyeL.position.set(-0.18, 0.54, 0.54);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.18;

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.52), whiteMat);
  wingL.position.set(-0.62, 0.12, 0.04);
  wingL.name = 'pigeonWingL';
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.52), whiteMat);
  wingR.position.set(0.62, 0.12, 0.04);
  wingR.name = 'pigeonWingR';

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.44), greyMat);
  tail.position.set(0, 0.08, -0.62);
  tail.rotation.x = 0.25;

  g.add(body, neck, head, beak, eyeL, eyeR, wingL, wingR, tail);
  return g;
}

/**
 * Commander Safir's Thrown Tactical Combat Knife (چاقوی پرتابی فرمانده سفیر!)
 */
export function createDaggerModel(): THREE.Group {
  const g = new THREE.Group();
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.86,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.42), darkSteel);
  handle.position.z = -0.35;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), darkSteel);
  guard.position.z = -0.1;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.98), darkSteel);
  blade.position.z = 0.42;
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.92), edgeMat);
  glow.position.set(0.08, 0, 0.44);
  g.add(handle, guard, blade, glow);
  return g;
}

/**
 * Butcher's Giant Spinning Flying Meat Cleaver (ساطور چرخشی قصاب!)
 */
export function createFlyingCleaverModel(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
  const bloodEdge = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.65), wood);
  handle.position.z = -0.58;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 1.38), steel);
  blade.position.set(0.14, 0, 0.42);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.36), bloodEdge);
  edge.position.set(-0.24, 0, 0.42);
  g.add(handle, blade, edge);
  return g;
}

/**
 * Zoleikha's Giant Spinning Golden-Handled Battle Scissors (قیچیِ رعدآسای زلیخا!)
 */
export function createScissorWaveModel(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.14,
    metalness: 0.92,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.9,
  });
  const pinkGlow = new THREE.MeshBasicMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.72,
  });
  const ringL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.34), gold);
  ringL.position.set(-0.24, 0, -0.46);
  const ringR = ringL.clone();
  ringR.position.x = 0.24;
  const bL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 1.48), steel);
  bL.position.set(-0.22, 0.03, 0.44);
  bL.rotation.y = -0.22;
  const bR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 1.48), steel);
  bR.position.set(0.22, -0.03, 0.44);
  bR.rotation.y = 0.22;
  const arc = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.22), pinkGlow);
  arc.position.z = 0.85;
  g.add(ringL, ringR, bL, bR, arc);
  return g;
}

export interface TurretRig {
  root: THREE.Group;
  gunHead: THREE.Group;
  barrels: THREE.Group;
  beaconRing: THREE.Mesh;
}

/**
 * Stationary Mounted Heavy Machine Gun Turret (تفنگ تیربار ثابت ۶ ثانیه‌ای!)
 */
export function createTurretModel(): TurretRig {
  const root = new THREE.Group();

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.34,
    metalness: 0.78,
  });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.28,
    metalness: 0.84,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.85,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.68,
  });

  // Glowing Amber Mount Zone Ring on the ground so players spot it fast!
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.35, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beaconRing.position.y = 0.06;
  root.add(beaconRing);

  // Heavy 3-leg armored tripod base
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.35, 8), darkSteel);
  hub.position.y = 0.22;
  root.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.5), darkSteel);
    leg.position.set(Math.sin(a) * 0.72, 0.38, Math.cos(a) * 0.72);
    leg.rotation.y = a;
    leg.rotation.x = 0.45;
    leg.castShadow = true;
    root.add(leg);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.25, 8), gunmetal);
  post.position.y = 0.88;
  post.castShadow = true;
  root.add(post);

  // Rotating Machine Gun Head Assembly
  const gunHead = new THREE.Group();
  gunHead.position.y = 1.5;
  root.add(gunHead);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 1.32), darkSteel);
  receiver.castShadow = true;
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.54), brass);
  ammoBox.position.set(0.56, -0.06, -0.05);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.88, 0.14), shieldMat);
  shield.position.set(0, 0.16, 0.56);
  shield.castShadow = true;
  const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.12), brass);
  gripL.position.set(-0.24, -0.08, -0.78);
  const gripR = gripL.clone();
  gripR.position.x = 0.24;
  gunHead.add(receiver, ammoBox, shield, gripL, gripR);

  // Spinning Quad-Barrel Gatling Cluster!
  const barrels = new THREE.Group();
  barrels.position.set(0, 0.04, 1.38);
  const barrelOffsets: Array<[number, number]> = [
    [0.14, 0.14],
    [-0.14, 0.14],
    [0.14, -0.14],
    [-0.14, -0.14],
  ];
  for (const [bx, by] of barrelOffsets) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.85, 6), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, by, 0);
    barrel.castShadow = true;
    barrels.add(barrel);
  }
  const muzzleClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10), brass);
  muzzleClamp.rotation.x = Math.PI / 2;
  muzzleClamp.position.z = 0.62;
  barrels.add(muzzleClamp);
  gunHead.add(barrels);

  return { root, gunHead, barrels, beaconRing };
}

/**
 * Models for Special Weapon & Machine Gun Turret Projectiles
 */
export function createSpecialProjectileModel(kind: ProjectileKind, team?: TeamId): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'turret_bullet') {
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 1.35),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 1.9),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 })
    );
    tail.position.z = -0.6;
    g.add(core, tail);
    return g;
  }
  if (kind === 'flame_bolt') {
    const core = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.46, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    const shell = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.68, 0),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.65 })
    );
    g.add(core, shell);
    return g;
  }
  if (kind === 'frost_bullet') {
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    shard.scale.set(0.65, 0.65, 2.2);
    g.add(shard);
    return g;
  }
  if (kind === 'plasma_wave') {
    const arc = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.18, 0.45),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 })
    );
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.24, 0.26),
      new THREE.MeshBasicMaterial({ color: 0xf5d0fe })
    );
    g.add(arc, inner);
    return g;
  }
  return createBulletModel(team);
}
