import * as THREE from 'three';
import {
  AnimalKind,
  ArmorId,
  CustomHeroConfig,
  DEFAULT_CUSTOM_HERO,
  HeroStyle,
  HookUpgradeId,
  NpcKind,
  PetId,
  ProjectileKind,
  RealmId,
  ResourceKind,
  SkinId,
  SpecialWeaponId,
  TEAM_META,
  TeamId,
  TrapKind,
  getArmorPreset,
  getHeroPreset,
  getPetPreset,
  getSkinPreset,
} from '../shared/types.ts';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayerPick(px: number, py: number, t: number, palette: string[]): string {
  const maxIdx = palette.length - 1;
  const scaled = Math.max(0, Math.min(maxIdx, t * maxIdx));
  const lo = Math.floor(scaled);
  const hi = Math.min(maxIdx, lo + 1);
  const frac = scaled - lo;
  const threshold = (BAYER_4X4[py & 3][px & 3] + 0.5) / 16;
  return frac > threshold ? palette[hi] : palette[lo];
}

function makePixelCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = 1,
  maxAnisotropy = 8,
  applyContrastPass = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  draw(ctx, size);

  // 64-bit HD contrast & micro-detail pass: deepens shadows & enriches color depth while keeping midtone brightness identical!
  if (applyContrastPass) {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    const contrast = 1.15;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      // Subtle 1px 64-bit micro-grain shimmer anchored around 0
      const pIdx = i >>> 2;
      const grain = (((pIdx * 1664525 + 1013904223) >>> 28) - 7.5) * 0.48;
      let r = (data[i] - 128) * contrast + 128 + grain;
      let g = (data[i + 1] - 128) * contrast + 128 + grain;
      let b = (data[i + 2] - 128) * contrast + 128 + grain;
      data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 64-bit HD crisp linear filtering + high anisotropy for silky-smooth close-ups & sharp depth
  tex.magFilter = THREE.LinearFilter;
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
  ctx.imageSmoothingEnabled = false;

  // Rich 32-bit true-color smooth atmospheric twilight sky + crisp fine pixel starfield
  const topCol = `#${topHex.toString(16).padStart(6, '0')}`;
  const horCol = `#${horizonHex.toString(16).padStart(6, '0')}`;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topCol);
  grad.addColorStop(0.46, horCol);
  grad.addColorStop(0.58, horCol);
  grad.addColorStop(1, topCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle 32-bit horizontal cloud wisps near the horizon
  for (let i = 0; i < 18; i++) {
    const cx = (i * 97 + 13) % 512;
    const cy = 196 + ((i * 29) % 52);
    const cw = 48 + (i % 4) * 24;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
    ctx.fillRect(cx, cy, cw, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(cx + 8, cy - 2, cw - 16, 2);
  }

  // Crisp 32-bit pixel stars (2px core + delicate 4-point star glints)
  for (let i = 0; i < 240; i++) {
    const sx = ((i * 137 + 19) % 256) * 2;
    const sy = ((i * 73 + 11) % 112) * 2;
    if (i % 11 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 2, 2);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.fillRect(sx - 2, sy, 2, 2);
      ctx.fillRect(sx + 2, sy, 2, 2);
      ctx.fillRect(sx, sy - 2, 2, 2);
      ctx.fillRect(sx, sy + 2, 2, 2);
    } else {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(186,230,253,0.58)';
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface VoxelTexturePack {
  realmFloors: Record<RealmId, THREE.CanvasTexture>;
  floorBump: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  snowBank: THREE.CanvasTexture;
  pineBark: THREE.CanvasTexture;
  pineFoliage: THREE.CanvasTexture;
  ironRock: THREE.CanvasTexture;
  sudoCrystal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  bloodSplatter: THREE.CanvasTexture;
  blueArmor: THREE.CanvasTexture;
  redArmor: THREE.CanvasTexture;
  heroCloth: THREE.CanvasTexture;
  heroMetal: THREE.CanvasTexture;
  heroSkin: THREE.CanvasTexture;
  heroDetailBump: THREE.CanvasTexture;
  heroNormal: THREE.CanvasTexture;
  heroRoughness: THREE.CanvasTexture;
  woodMallet: THREE.CanvasTexture;
  goalNetBlue: THREE.CanvasTexture;
  goalNetRed: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates a linear tangent-space normal map from a grayscale height canvas using Sobel gradients.
 */
function buildNormalMapFromHeightCanvas(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  repeat: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcData = srcCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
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

let sharedPreviewTexturePack: VoxelTexturePack | null = null;
const HERO_NORMAL_SCALE_SM = new THREE.Vector2(0.35, 0.35);
const HERO_NORMAL_SCALE_MD = new THREE.Vector2(0.55, 0.55);
const HERO_NORMAL_SCALE_LG = new THREE.Vector2(0.75, 0.75);

/**
 * Lightweight cached texture pack for Shop & Hero Preview modals.
 * Avoids regenerating 20+ procedural 512x512 canvases on every modal open or tab switch!
 */
export function getSharedPreviewTexturePack(): VoxelTexturePack {
  if (!sharedPreviewTexturePack) {
    sharedPreviewTexturePack = createVoxelTexturePack(1);
  }
  return sharedPreviewTexturePack;
}

export function createVoxelTexturePack(maxAnisotropy: number): VoxelTexturePack {
  // 1. 32-BIT HD PIXEL ART Frosted Glacier Ice Slabs (fine 2px micro-pixels, 10-tone 32-bit shading, luminous bevels & crystalline cracks!)
  const glacierFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#0c243b',
        '#102e4a',
        '#143959',
        '#18456a',
        '#1d527c',
        '#24618f',
        '#2c72a4',
        '#3886ba',
        '#4c9cd0',
        '#6bb5e3',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          const tileSeed = ((bx * 5 + by * 11) / 128) & 7;
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const diag = 1 - (lx + ly) / 256;
              const refraction =
                Math.sin((lx + tileSeed * 14) * 0.085) * 0.09 +
                Math.cos((ly - tileSeed * 9) * 0.075) * 0.07 +
                Math.sin((lx - ly) * 0.05) * 0.05;
              const t = Math.max(0.04, Math.min(0.96, diag * 0.58 + 0.22 + refraction));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Subsurface 32-bit translucent frost veins
          ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
          ctx.fillRect(bx + 14, by + 18, 42, 4);
          ctx.fillRect(bx + 18, by + 22, 26, 4);
          ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
          ctx.fillRect(bx + 62, by + 76, 36, 6);

          // Multi-stepped 32-bit beveled ice edges (white highlight -> bright cyan -> deep sapphire mortar)
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(bx + 2, by + 2, 122, 2);
          ctx.fillRect(bx + 2, by + 2, 2, 122);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.fillRect(bx + 4, by + 4, 118, 2);
          ctx.fillRect(bx + 4, by + 4, 2, 118);

          ctx.fillStyle = '#061524';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          ctx.fillStyle = '#0c233a';
          ctx.fillRect(bx + 2, by + 124, 124, 2);
          ctx.fillRect(bx + 124, by + 2, 2, 124);

          // Razor-crisp 32-bit pixel corner frost star
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx + 8, by + 8, 6, 2);
          ctx.fillRect(bx + 8, by + 10, 2, 4);
          ctx.fillStyle = 'rgba(255,255,255,0.68)';
          ctx.fillRect(bx + 10, by + 10, 2, 2);
        }
      }
      // Fine 2px 32-bit crystalline fractures with deep shadow + cyan refraction + bright white rim
      ctx.fillStyle = 'rgba(6, 22, 38, 0.72)';
      drawPixelLine(ctx, 24, 64, 162, 136, 2);
      drawPixelLine(ctx, 162, 136, 258, 100, 2);
      drawPixelLine(ctx, 324, 276, 476, 444, 2);
      drawPixelLine(ctx, 82, 364, 218, 424, 2);
      drawPixelLine(ctx, 288, 46, 396, 148, 2);
      drawPixelLine(ctx, 42, 242, 146, 290, 2);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.65)';
      drawPixelLine(ctx, 24, 62, 162, 134, 2);
      drawPixelLine(ctx, 324, 274, 476, 442, 2);
      drawPixelLine(ctx, 288, 44, 396, 146, 2);
      ctx.fillStyle = 'rgba(240, 249, 255, 0.9)';
      drawPixelLine(ctx, 24, 60, 162, 132, 2);
      drawPixelLine(ctx, 162, 132, 258, 96, 2);
      drawPixelLine(ctx, 324, 272, 476, 440, 2);
      drawPixelLine(ctx, 82, 360, 218, 420, 2);
      drawPixelLine(ctx, 42, 240, 146, 288, 2);
      // Fine 2px diamond frost glints
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 84; k++) {
        const sx = ((k * 31 + 7) % 256) * 2;
        const sy = ((k * 53 + 11) % 256) * 2;
        ctx.fillRect(sx, sy, 2, 2);
      }
    },
    14,
    maxAnisotropy
  );

  // 2. 32-BIT HD PIXEL ART Volcano Basalt & Glowing Multi-Layered Magma Fissures
  const volcanoFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#0f0c14',
        '#15111c',
        '#1c1724',
        '#241d2e',
        '#2c2438',
        '#362d42',
        '#41374f',
        '#4d425c',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const shade =
                0.7 - (lx + ly) / 340 + Math.sin(lx * 0.12) * 0.08 + Math.cos(ly * 0.1) * 0.06;
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, shade, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Chiseled 32-bit obsidian tile edges with warm ember reflection
          ctx.fillStyle = '#5c4c6b';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
          ctx.fillRect(bx + 2, by + 2, 122, 2);
          ctx.fillStyle = '#07050a';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
        }
      }
      // 5-band 32-bit luminous magma veins (scorched rim -> dark crimson -> scarlet -> bright orange -> molten gold core!)
      ctx.fillStyle = 'rgba(69, 10, 10, 0.9)';
      drawPixelLine(ctx, 36, 56, 212, 168, 10);
      drawPixelLine(ctx, 292, 268, 472, 432, 10);
      drawPixelLine(ctx, 68, 392, 244, 340, 10);
      drawPixelLine(ctx, 280, 64, 420, 148, 8);
      ctx.fillStyle = '#b91c1c';
      drawPixelLine(ctx, 36, 56, 212, 168, 6);
      drawPixelLine(ctx, 292, 268, 472, 432, 6);
      drawPixelLine(ctx, 68, 392, 244, 340, 6);
      drawPixelLine(ctx, 280, 64, 420, 148, 4);
      ctx.fillStyle = '#f97316';
      drawPixelLine(ctx, 38, 58, 210, 166, 4);
      drawPixelLine(ctx, 294, 270, 470, 430, 4);
      drawPixelLine(ctx, 70, 390, 242, 342, 4);
      drawPixelLine(ctx, 282, 66, 418, 146, 2);
      ctx.fillStyle = '#fde047';
      drawPixelLine(ctx, 78, 84, 158, 132, 2);
      drawPixelLine(ctx, 344, 310, 424, 380, 2);
      drawPixelLine(ctx, 128, 374, 192, 354, 2);
      ctx.fillStyle = '#fefce8';
      drawPixelLine(ctx, 104, 100, 134, 118, 2);
      drawPixelLine(ctx, 372, 336, 398, 358, 2);
    },
    14,
    maxAnisotropy
  );

  // 3. 32-BIT HD PIXEL ART Lush Natural Forest Meadow (fine 2px grass blades, clover, pebbles & detailed wildflowers!)
  const crystalForestFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#164220',
        '#1b5027',
        '#215e2e',
        '#276d36',
        '#2e7d3f',
        '#368e49',
        '#409f53',
        '#4eb160',
      ];
      const px = 2;
      for (let y = 0; y < s; y += px) {
        for (let x = 0; x < s; x += px) {
          const patch =
            0.5 +
            Math.sin(x * 0.042) * 0.22 +
            Math.cos(y * 0.042) * 0.2 +
            Math.sin((x + y) * 0.028) * 0.14;
          ctx.fillStyle = bayerPick(x / px, y / px, patch, ramp);
          ctx.fillRect(x, y, px, px);
        }
      }
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = 'rgba(134, 239, 172, 0.14)';
          ctx.fillRect(bx, by, 128, 2);
          ctx.fillStyle = 'rgba(12, 38, 18, 0.24)';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
        }
      }
      // Fine 2px 32-bit layered grass blade clusters
      for (let i = 0; i < 180; i++) {
        const gx = ((i * 29 + 5) % 250) * 2;
        const gy = ((i * 43 + 7) % 250) * 2;
        ctx.fillStyle = '#113419';
        ctx.fillRect(gx, gy + 6, 8, 2);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(gx, gy + 2, 2, 4);
        ctx.fillRect(gx + 2, gy, 2, 6);
        ctx.fillRect(gx + 6, gy + 2, 2, 4);
        ctx.fillStyle = '#bbf7d0';
        ctx.fillRect(gx + 2, gy, 2, 2);
      }
      // Detailed 32-bit mossy forest pebbles & soil pockets
      for (let k = 0; k < 44; k++) {
        const ex = ((k * 37 + 9) % 246) * 2;
        const ey = ((k * 59 + 13) % 246) * 2;
        ctx.fillStyle = '#3d2412';
        ctx.fillRect(ex, ey + 2, 12, 6);
        ctx.fillStyle = '#6e4527';
        ctx.fillRect(ex + 2, ey, 10, 6);
        ctx.fillStyle = '#9c6841';
        ctx.fillRect(ex + 2, ey, 6, 2);
      }
      // Crisp 32-bit 2px wildflowers with leaves, shading & golden pollen center
      const flowerCols = ['#fde047', '#ffffff', '#fb7185', '#fef08a', '#38bdf8', '#c084fc'];
      for (let k = 0; k < 68; k++) {
        const fx = ((k * 31 + 6) % 248) * 2;
        const fy = ((k * 47 + 10) % 248) * 2;
        ctx.fillStyle = '#14532d';
        ctx.fillRect(fx, fy + 6, 8, 2);
        ctx.fillStyle = flowerCols[k % flowerCols.length];
        ctx.fillRect(fx + 2, fy, 4, 8);
        ctx.fillRect(fx, fy + 2, 8, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(fx + 3, fy + 3, 2, 2);
      }
    },
    14,
    maxAnisotropy
  );

  // 4. 32-BIT HD PIXEL ART Ancient Snow Citadel Carved Flagstones & Royal Gold Medallions
  const citadelFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#182738',
        '#1f3247',
        '#263d56',
        '#2e4966',
        '#365576',
        '#3f6387',
        '#4b739a',
        '#5a84ac',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const t = Math.max(
                0.05,
                Math.min(0.95, 0.84 - (lx + ly) / 285 + Math.sin(lx * 0.1) * 0.04)
              );
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Chiseled 32-bit multi-bevel stonework
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#7ea6cc';
          ctx.fillRect(bx + 2, by + 2, 122, 2);
          ctx.fillRect(bx + 2, by + 2, 2, 122);
          ctx.fillStyle = '#09131f';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          ctx.fillStyle = '#122133';
          ctx.fillRect(bx + 2, by + 124, 124, 2);
          ctx.fillRect(bx + 124, by + 2, 2, 124);
          // Recessed inner royal filigree border
          ctx.fillStyle = '#122233';
          ctx.fillRect(bx + 10, by + 10, 108, 2);
          ctx.fillRect(bx + 10, by + 10, 2, 108);
          ctx.fillStyle = '#6c95bc';
          ctx.fillRect(bx + 10, by + 116, 108, 2);
          ctx.fillRect(bx + 116, by + 10, 2, 108);
          // Detailed 32-bit Royal Gold Emblem Inlay
          ctx.fillStyle = '#451a03';
          ctx.fillRect(bx + 48, by + 48, 32, 32);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(bx + 50, by + 50, 28, 28);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(bx + 54, by + 54, 20, 20);
          ctx.fillStyle = '#fcd34d';
          ctx.fillRect(bx + 56, by + 56, 14, 14);
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(bx + 56, by + 56, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx + 56, by + 56, 2, 2);
        }
      }
    },
    14,
    maxAnisotropy
  );

  // 5. 32-BIT HD PIXEL ART Candy Land Frosted Wafer, Chocolate Seams & Rainbow Sprinkles
  const candyLandFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#8a3b64',
        '#a84878',
        '#c25b8d',
        '#da71a3',
        '#ec8ab8',
        '#f7a6cc',
        '#fbc2de',
        '#fde0ee',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          const alt = ((bx + by) / 128) & 1;
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const swirl =
                Math.sin((lx + ly) * 0.07) * 0.1 +
                Math.cos((lx - ly) * 0.05) * 0.08 +
                (alt ? 0.08 : -0.04);
              const t = Math.max(0.08, Math.min(0.95, 0.72 - (lx + ly) / 380 + swirl));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Cream frosting bevels & milk-chocolate wafer grooves
          ctx.fillStyle = '#fff5fa';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#fbcfe8';
          ctx.fillRect(bx + 2, by + 2, 122, 2);
          ctx.fillRect(bx + 2, by + 2, 2, 122);
          ctx.fillStyle = '#5b233f';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          // Delicate wafer waffle cross-hatch
          ctx.fillStyle = 'rgba(255, 245, 250, 0.22)';
          for (let d = 24; d < 120; d += 32) {
            ctx.fillRect(bx + 8, by + d, 112, 2);
            ctx.fillRect(bx + d, by + 8, 2, 112);
          }
        }
      }
      // Crisp 32-bit colorful candy sprinkles scattered over frosting
      const sprinkles = ['#fde047', '#38bdf8', '#4ade80', '#fb7185', '#c084fc', '#ffffff'];
      for (let k = 0; k < 140; k++) {
        const sx = ((k * 37 + 11) % 248) * 2;
        const sy = ((k * 53 + 7) % 248) * 2;
        ctx.fillStyle = 'rgba(88, 28, 60, 0.35)';
        ctx.fillRect(sx + 2, sy + 2, k % 2 === 0 ? 8 : 4, k % 2 === 0 ? 4 : 8);
        ctx.fillStyle = sprinkles[k % sprinkles.length];
        ctx.fillRect(sx, sy, k % 2 === 0 ? 8 : 4, k % 2 === 0 ? 4 : 8);
      }
    },
    14,
    maxAnisotropy
  );

  // 6. 32-BIT HD PIXEL ART Haunted Graveyard Mossy Slate Flagstones & Cursed Soil
  const graveyardFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#10121c',
        '#161926',
        '#1d2131',
        '#252a3d',
        '#2e344a',
        '#384058',
        '#434d68',
        '#505c7a',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const grain =
                Math.sin(lx * 0.11 + by * 0.03) * 0.09 +
                Math.cos(ly * 0.09 - bx * 0.04) * 0.08;
              const t = Math.max(0.05, Math.min(0.92, 0.68 - (lx + ly) / 340 + grain));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Weathered moonlit stone bevel & deep soil mortar
          ctx.fillStyle = '#64748b';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#07080d';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          ctx.fillStyle = '#0d1018';
          ctx.fillRect(bx + 2, by + 124, 124, 2);
          ctx.fillRect(bx + 124, by + 2, 2, 124);
        }
      }
      // Eerie mossy emerald-teal cracks & dark graveyard dirt patches
      ctx.fillStyle = '#064e3b';
      for (let k = 0; k < 56; k++) {
        const mx = ((k * 43 + 9) % 244) * 2;
        const my = ((k * 61 + 5) % 244) * 2;
        ctx.fillRect(mx, my, 10, 6);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(mx + 2, my + 2, 4, 2);
        ctx.fillStyle = '#064e3b';
      }
      // Fractured stone lines with faint spectral purple mist sheen
      ctx.fillStyle = 'rgba(7, 8, 13, 0.85)';
      drawPixelLine(ctx, 28, 48, 178, 138, 2);
      drawPixelLine(ctx, 310, 250, 466, 412, 2);
      drawPixelLine(ctx, 74, 344, 220, 410, 2);
      ctx.fillStyle = 'rgba(168, 85, 247, 0.32)';
      drawPixelLine(ctx, 28, 46, 178, 136, 2);
      drawPixelLine(ctx, 310, 248, 466, 410, 2);
    },
    14,
    maxAnisotropy
  );

  // 7. 32-BIT HD PIXEL ART Ancient Desert Golden Sandstone & Wind-Carved Dunes
  const desertFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#854d0e',
        '#9a5b13',
        '#b46918',
        '#ca7a1e',
        '#d98b26',
        '#e5a035',
        '#f0b94f',
        '#f8d070',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const ripple =
                Math.sin((lx * 0.06 + ly * 0.14)) * 0.14 +
                Math.cos((lx - ly) * 0.04) * 0.07;
              const t = Math.max(0.08, Math.min(0.95, 0.62 - (lx + ly) / 420 + ripple));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Sun-bleached sandstone bevels & warm ochre seams
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#713f12';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          // Subtle turquoise ancient desert corner jewel inlay
          ctx.fillStyle = '#0f766e';
          ctx.fillRect(bx + 10, by + 10, 8, 8);
          ctx.fillStyle = '#2dd4bf';
          ctx.fillRect(bx + 12, by + 12, 4, 4);
        }
      }
      // Sparkling 2px sunlit quartz sand grains
      ctx.fillStyle = '#fffbeb';
      for (let k = 0; k < 96; k++) {
        const gx = ((k * 37 + 13) % 256) * 2;
        const gy = ((k * 59 + 17) % 256) * 2;
        ctx.fillRect(gx, gy, 2, 2);
      }
    },
    14,
    maxAnisotropy
  );

  // 8. 64-BIT HD Storm Temple Obsidian-Slate & Electric Tesla Conduit Floor (معبد آذرخش)
  const stormTempleFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#0c1626',
        '#122036',
        '#182b47',
        '#1f3758',
        '#27446b',
        '#30537f',
        '#3b6494',
        '#4a77aa',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          const seed = ((bx * 7 + by * 13) / 128) & 7;
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const distCenter = Math.hypot(lx - 64, ly - 64) / 90;
              const wave =
                Math.sin((lx + seed * 11) * 0.08) * 0.08 +
                Math.cos((ly - seed * 7) * 0.08) * 0.07;
              const t = Math.max(0.05, Math.min(0.95, 0.72 - distCenter * 0.44 + wave));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Chiseled temple stone mortar & glowing electric cyan conduit inlay
          ctx.fillStyle = '#060c18';
          ctx.fillRect(bx, by + 124, 128, 4);
          ctx.fillRect(bx + 124, by, 4, 128);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(bx + 2, by + 62, 120, 3);
          ctx.fillRect(bx + 62, by + 2, 3, 120);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(bx + 4, by + 63, 116, 1);
          ctx.fillRect(bx + 63, by + 4, 1, 116);
          // Bronze-gold temple keystone nodes at tile center & corners
          ctx.fillStyle = '#b45309';
          ctx.fillRect(bx + 54, by + 54, 18, 18);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(bx + 56, by + 56, 14, 14);
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(bx + 60, by + 60, 6, 6);
          // Top-left bevel catch-light
          ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
          ctx.fillRect(bx, by, 124, 2);
          ctx.fillRect(bx, by, 2, 124);
        }
      }
    },
    14,
    maxAnisotropy
  );

  // 9. 64-BIT HD World War Battlefield Muddy Trench, Cobblestone & Scorched Crater Floor (میدان جنگ جهانی)
  const worldWarFloor = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      const ramp = [
        '#292520',
        '#342f28',
        '#3f3930',
        '#4b4438',
        '#574f40',
        '#635b4a',
        '#6f6755',
        '#7d7462',
      ];
      const px = 2;
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          const seed = ((bx * 11 + by * 17) / 128) & 7;
          for (let ly = 0; ly < 128; ly += px) {
            for (let lx = 0; lx < 128; lx += px) {
              const mudRipple =
                Math.sin((lx + seed * 13) * 0.09) * 0.14 +
                Math.cos((ly - seed * 9) * 0.08) * 0.12 +
                Math.sin((lx + ly) * 0.05) * 0.08;
              const t = Math.max(0.06, Math.min(0.94, 0.52 + mudRipple));
              ctx.fillStyle = bayerPick((bx + lx) / px, (by + ly) / px, t, ramp);
              ctx.fillRect(bx + lx, by + ly, px, px);
            }
          }
          // Tank tread tracks & trench timber planks
          ctx.fillStyle = 'rgba(20, 18, 15, 0.45)';
          for (let k = 0; k < 128; k += 12) {
            ctx.fillRect(bx + 18, by + k, 12, 5);
            ctx.fillRect(bx + 96, by + k, 12, 5);
          }
          // Faint scorched shell crater & muddy gravel highlights
          if ((seed & 1) === 0) {
            ctx.fillStyle = 'rgba(18, 15, 12, 0.58)';
            ctx.beginPath();
            ctx.arc(bx + 64, by + 64, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(120, 113, 108, 0.32)';
            ctx.beginPath();
            ctx.arc(bx + 64, by + 64, 26, 0, Math.PI * 2);
            ctx.stroke();
          }
          // Subtle olive-drab trench duckboard planks along edges
          ctx.fillStyle = '#3f3529';
          ctx.fillRect(bx, by + 123, 128, 5);
          ctx.fillStyle = '#574a38';
          ctx.fillRect(bx, by + 123, 128, 2);
        }
      }
      // Scattered pebbles & shell casings
      for (let k = 0; k < 72; k++) {
        const gx = ((k * 43 + 19) % 256) * 2;
        const gy = ((k * 71 + 11) % 256) * 2;
        ctx.fillStyle = k % 5 === 0 ? '#ca8a04' : '#78716c';
        ctx.fillRect(gx, gy, k % 5 === 0 ? 4 : 2, 2);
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
    candy_land: candyLandFloor,
    graveyard: graveyardFloor,
    desert: desertFloor,
    storm_temple: stormTempleFloor,
    world_war: worldWarFloor,
  };

  // High-precision 32-bit 512x512 bump map aligned with the 128x128 beveled slabs + fine 2px micro-relief!
  const floorBump = makePixelCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#828282';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const h = (((x * 41 + y * 97) ^ (x * y * 7)) >>> 0) % 24;
          const v = 116 + h;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = '#383838';
      drawPixelLine(ctx, 24, 62, 162, 134, 2);
      drawPixelLine(ctx, 162, 134, 258, 98, 2);
      drawPixelLine(ctx, 324, 274, 476, 442, 2);
      for (let by = 0; by < s; by += 128) {
        for (let bx = 0; bx < s; bx += 128) {
          ctx.fillStyle = '#f0f0f0';
          ctx.fillRect(bx, by, 126, 2);
          ctx.fillRect(bx, by, 2, 126);
          ctx.fillStyle = '#c2c2c2';
          ctx.fillRect(bx + 2, by + 2, 122, 2);
          ctx.fillRect(bx + 2, by + 2, 2, 122);
          ctx.fillStyle = '#1c1c1c';
          ctx.fillRect(bx, by + 126, 128, 2);
          ctx.fillRect(bx + 126, by, 2, 128);
          ctx.fillStyle = '#4a4a4a';
          ctx.fillRect(bx + 2, by + 124, 124, 2);
          ctx.fillRect(bx + 124, by + 2, 2, 124);
        }
      }
    },
    14,
    maxAnisotropy
  );
  floorBump.colorSpace = THREE.NoColorSpace;

  // PBR Tangent-Space Normal Map & Micro-Roughness Map derived from the 512x512 slab heightfield!
  const floorNormal = buildNormalMapFromHeightCanvas(
    floorBump.image as HTMLCanvasElement,
    2.6,
    14,
    maxAnisotropy
  );
  const floorRoughCanvas = document.createElement('canvas');
  floorRoughCanvas.width = 256;
  floorRoughCanvas.height = 256;
  const frCtx = floorRoughCanvas.getContext('2d')!;
  frCtx.fillStyle = '#c8c8c8';
  frCtx.fillRect(0, 0, 256, 256);
  for (let by = 0; by < 256; by += 64) {
    for (let bx = 0; bx < 256; bx += 64) {
      // Polished interior slab face vs rougher beveled mortar grooves
      const tileGrad = frCtx.createLinearGradient(bx, by, bx + 64, by + 64);
      tileGrad.addColorStop(0, '#a8a8a8');
      tileGrad.addColorStop(0.5, '#c4c4c4');
      tileGrad.addColorStop(1, '#d8d8d8');
      frCtx.fillStyle = tileGrad;
      frCtx.fillRect(bx + 2, by + 2, 60, 60);
      frCtx.fillStyle = '#f2f2f2';
      frCtx.fillRect(bx, by + 62, 64, 2);
      frCtx.fillRect(bx + 62, by, 2, 64);
    }
  }
  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.colorSpace = THREE.NoColorSpace;
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(14, 14);
  floorRoughness.magFilter = THREE.LinearFilter;
  floorRoughness.minFilter = THREE.LinearMipmapLinearFilter;
  floorRoughness.anisotropy = maxAnisotropy;

  const snowBank = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#84b0d4', '#9ec4e3', '#b8d7f0', '#d0e8fa', '#e6f4ff', '#f5fbff', '#ffffff'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const drift = 0.54 + Math.sin(x * 0.08 + y * 0.04) * 0.24 + (1 - y / s) * 0.22;
          ctx.fillStyle = bayerPick(x / 2, y / 2, drift, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 0; y < s; y += 24) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(0, y, s, 2);
        ctx.fillStyle = 'rgba(78, 128, 178, 0.35)';
        ctx.fillRect(0, y + 22, s, 2);
      }
    },
    8,
    maxAnisotropy
  );

  const pineBark = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#241208', '#381e0f', '#4d2b16', '#63391f', '#784829', '#8f5a37', '#a66d46'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const ridge = 0.48 + Math.sin(x * 0.34 + Math.floor(y / 12) * 0.5) * 0.36;
          ctx.fillStyle = bayerPick(x / 2, y / 2, ridge, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let x = 6; x < s; x += 12) {
        ctx.fillStyle = 'rgba(22, 10, 4, 0.58)';
        ctx.fillRect(x, 0, 2, s);
        ctx.fillStyle = 'rgba(190, 134, 86, 0.32)';
        ctx.fillRect(x + 2, 0, 2, s);
      }
      ctx.fillStyle = '#14532d';
      ctx.fillRect(16, 84, 10, 14);
      ctx.fillRect(80, 64, 10, 18);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(16, 84, 6, 6);
      ctx.fillRect(80, 64, 6, 6);
    },
    1,
    maxAnisotropy
  );

  const pineFoliage = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#092b1e', '#0f3f2c', '#16563d', '#1e6e4f', '#288862', '#35a377', '#48bd8d'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const tuft = 0.5 + Math.sin(x * 0.22) * 0.22 + Math.cos(y * 0.26) * 0.2;
          ctx.fillStyle = bayerPick(x / 2, y / 2, tuft, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 10; y < s; y += 14) {
        for (let x = 2; x < s; x += 14) {
          ctx.fillStyle = 'rgba(5, 32, 22, 0.55)';
          ctx.fillRect(x + 2, y + 6, 8, 2);
          ctx.fillStyle = 'rgba(74, 222, 128, 0.36)';
          ctx.fillRect(x + 2, y, 8, 2);
        }
      }
      ctx.fillStyle = '#bae6fd';
      for (let x = 0; x < s; x += 12) {
        ctx.fillRect(x, 0, 10, 6);
        ctx.fillRect((x + 6) % s, 6, 6, 6);
      }
      ctx.fillStyle = '#ffffff';
      for (let x = 0; x < s; x += 12) {
        ctx.fillRect(x, 0, 6, 2);
      }
    },
    1,
    maxAnisotropy
  );

  const ironRock = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#1a2436', '#283549', '#37465c', '#475770', '#5a6b85', '#70829c'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const shade = 0.65 - (x + y) / 290 + Math.sin(x * 0.16) * 0.1;
          ctx.fillStyle = bayerPick(x / 2, y / 2, shade, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 44, 68, 2);
      ctx.fillRect(64, 46, 2, 38);
      ctx.fillRect(52, 84, 76, 2);
      const veins: Array<[number, number, number, number]> = [
        [16, 20, 24, 12],
        [76, 72, 28, 14],
        [28, 88, 24, 12],
        [84, 16, 24, 12],
      ];
      for (const [vx, vy, vw, vh] of veins) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(vx - 2, vy - 2, vw + 4, vh + 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(vx, vy, vw, vh);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(vx, vy, vw - 2, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(vx + 2, vy, 8, 2);
      }
      ctx.fillStyle = '#b45309';
      ctx.fillRect(56, 16, 12, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(60, 18, 4, 4);
    },
    1,
    maxAnisotropy
  );

  const sudoCrystal = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#6b2d0c', '#92400e', '#b45309', '#d97706', '#f59e0b', '#fbbf24', '#fde047', '#fef9c3'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const facet = Math.abs(((x % 32) / 16) - 1) * 0.52 + (1 - y / s) * 0.48;
          ctx.fillStyle = bayerPick(x / 2, y / 2, facet, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(107, 45, 12, 0.72)';
      ctx.fillRect(52, 0, 2, s);
      ctx.fillRect(112, 0, 2, s);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.fillRect(16, 12, 12, 88);
      ctx.fillRect(80, 28, 10, 60);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(20, 16, 4, 56);
      ctx.fillRect(82, 32, 4, 28);
    },
    1,
    maxAnisotropy
  );

  // Smooth 32-bit true-color soft ambient contact shadow
  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 128;
  contactCanvas.height = 128;
  const cctx = contactCanvas.getContext('2d')!;
  const grad = cctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 10, 18, 0.76)');
  grad.addColorStop(0.62, 'rgba(3, 10, 18, 0.30)');
  grad.addColorStop(1, 'rgba(3, 10, 18, 0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(contactCanvas);

  // 64-BIT HD Woven Hero Tunics / Armor (256x256 micro-weave, beveled plates, filigree & metallic crest!)
  const blueArmor = makePixelCanvasTexture(
    256,
    (ctx, s) => {
      const ramp = ['#0c3238', '#11444b', '#175760', '#1f6c77', '#27828f', '#3499a7'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const twill = ((x + y) % 8 === 0 ? 0.09 : 0) + (x % 12 === 0 ? 0.05 : 0);
          const weave = 0.68 - (y / s) * 0.38 + twill;
          ctx.fillStyle = bayerPick(x / 2, y / 2, weave, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Subtle quilted vertical armor stitching
      ctx.fillStyle = 'rgba(4, 22, 28, 0.35)';
      for (let x = 32; x < s; x += 32) ctx.fillRect(x, 0, 2, s);
      // Chest & waist silver-ice trim bands with bevel highlights
      ctx.fillStyle = '#071f24';
      ctx.fillRect(0, 32, s, 56);
      ctx.fillRect(0, 176, s, 40);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 36, s, 48);
      ctx.fillRect(0, 180, s, 32);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 36, s, 6);
      ctx.fillRect(0, 180, s, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 76, s, 8);
      ctx.fillRect(0, 206, s, 6);
      // Central jeweled sapphire crest emblem
      ctx.fillStyle = '#082f49';
      ctx.fillRect(86, 94, 84, 68);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(92, 100, 72, 56);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(98, 106, 60, 40);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(106, 110, 42, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(110, 112, 16, 8);
      // Corner rivets
      ctx.fillStyle = '#f8fafc';
      for (const [rx, ry] of [[24, 54], [224, 54], [24, 192], [224, 192]]) {
        ctx.fillRect(rx, ry, 6, 6);
      }
    },
    1,
    maxAnisotropy
  );

  const redArmor = makePixelCanvasTexture(
    256,
    (ctx, s) => {
      const ramp = ['#b8c5d4', '#cbd6e2', '#dfe7f0', '#eef3f8', '#f8fafc', '#ffffff'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const twill = ((x + y) % 8 === 0 ? 0.07 : 0) + (x % 12 === 0 ? 0.04 : 0);
          const weave = 0.72 - (y / s) * 0.34 + twill;
          ctx.fillStyle = bayerPick(x / 2, y / 2, weave, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(100, 116, 139, 0.25)';
      for (let x = 32; x < s; x += 32) ctx.fillRect(x, 0, 2, s);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(0, 32, s, 56);
      ctx.fillRect(0, 160, s, 56);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 36, s, 48);
      ctx.fillRect(0, 164, s, 48);
      ctx.fillStyle = '#f87171';
      ctx.fillRect(0, 36, s, 6);
      ctx.fillRect(0, 164, s, 6);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(0, 76, s, 8);
      ctx.fillRect(0, 204, s, 8);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(92, 94, 72, 58);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(98, 100, 60, 46);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(106, 106, 36, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(110, 108, 14, 8);
      ctx.fillStyle = '#fde68a';
      for (const [rx, ry] of [[24, 54], [224, 54], [24, 184], [224, 184]]) {
        ctx.fillRect(rx, ry, 6, 6);
      }
    },
    1,
    maxAnisotropy
  );

  // 64-BIT Universal Tintable Hero Cloth / Leather Weave (256x256 grayscale-neutral for rich color multiplication!)
  const heroCloth = makePixelCanvasTexture(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#e8edf2');
      grad.addColorStop(1, '#c4cdd8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Crisp diagonal herringbone fabric weave + stitched seams
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          const ridge = ((x + y) & 4) === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.11)';
          ctx.fillStyle = ridge;
          ctx.fillRect(x, y, 2, 2);
        }
      }
      // Tailored vertical seam lines & subtle fold shadows
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(0, 0, s, 4);
      ctx.fillRect(0, s - 6, s, 6);
      ctx.fillRect(36, 0, 2, s);
      ctx.fillRect(s - 38, 0, 2, s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.fillRect(38, 0, 2, s);
      ctx.fillRect(s - 36, 0, 2, s);
      // Dotted stitch details along hem
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      for (let x = 8; x < s; x += 12) {
        ctx.fillRect(x, 12, 6, 2);
        ctx.fillRect(x, s - 14, 6, 2);
      }
    },
    1,
    maxAnisotropy
  );

  // 64-BIT Universal Tintable Brushed Armor Metal (256x256 brushed grain + plate bevels + rivets!)
  const heroMetal = makePixelCanvasTexture(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#e2e8f0');
      grad.addColorStop(0.68, '#cbd5e1');
      grad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Fine horizontal brushed-steel micro-streaks
      for (let y = 0; y < s; y += 2) {
        const shade = ((y * 17) % 11) < 5 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
        ctx.fillStyle = shade;
        ctx.fillRect(0, y, s, 1);
      }
      // Sculpted plate border bevels
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(4, 4, s - 8, 4);
      ctx.fillRect(4, 4, 4, s - 8);
      ctx.fillStyle = 'rgba(15,23,42,0.34)';
      ctx.fillRect(4, s - 8, s - 8, 4);
      ctx.fillRect(s - 8, 4, 4, s - 8);
      // Embossed center filigree ridge + corner rivets
      ctx.fillStyle = 'rgba(255,255,255,0.36)';
      ctx.fillRect(124, 16, 8, s - 32);
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(132, 16, 4, s - 32);
      for (const [rx, ry] of [[20, 20], [s - 28, 20], [20, s - 28], [s - 28, s - 28]]) {
        ctx.fillStyle = 'rgba(15,23,42,0.42)';
        ctx.fillRect(rx + 2, ry + 2, 8, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx, ry, 8, 8);
      }
    },
    1,
    maxAnisotropy
  );

  // 64-BIT Soft Sculpted Skin Tone Texture (subtle studio shading + micro warmth)
  const heroSkin = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s * 0.5, s * 0.44, 8, s * 0.5, s * 0.5, s * 0.72);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.68, '#f5ece6');
      grad.addColorStop(1, '#dfd0c7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Subtle chin/edge ambient shading
      const vGrad = ctx.createLinearGradient(0, 0, 0, s);
      vGrad.addColorStop(0, 'rgba(255,255,255,0.08)');
      vGrad.addColorStop(0.8, 'rgba(0,0,0,0)');
      vGrad.addColorStop(1, 'rgba(90,45,30,0.16)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, s, s);
    },
    1,
    maxAnisotropy,
    false
  );

  // 64-BIT Linear Bump Map for Hero Cloth & Armor Micro-Relief
  const heroBumpCanvas = document.createElement('canvas');
  heroBumpCanvas.width = 128;
  heroBumpCanvas.height = 128;
  const hbCtx = heroBumpCanvas.getContext('2d')!;
  hbCtx.fillStyle = '#808080';
  hbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      hbCtx.fillStyle = ((x + y) & 4) === 0 ? '#9e9e9e' : '#646464';
      hbCtx.fillRect(x, y, 2, 2);
    }
  }
  hbCtx.fillStyle = '#d4d4d4';
  hbCtx.fillRect(2, 2, 124, 3);
  hbCtx.fillStyle = '#404040';
  hbCtx.fillRect(2, 123, 124, 3);
  hbCtx.fillRect(18, 0, 2, 128);
  hbCtx.fillRect(108, 0, 2, 128);
  const heroDetailBump = new THREE.CanvasTexture(heroBumpCanvas);
  heroDetailBump.colorSpace = THREE.NoColorSpace;
  heroDetailBump.magFilter = THREE.LinearFilter;
  heroDetailBump.minFilter = THREE.LinearMipmapLinearFilter;
  heroDetailBump.anisotropy = maxAnisotropy;

  const heroNormal = buildNormalMapFromHeightCanvas(heroBumpCanvas, 2.2, 1, maxAnisotropy);
  const heroRoughCanvas = document.createElement('canvas');
  heroRoughCanvas.width = 128;
  heroRoughCanvas.height = 128;
  const hrCtx = heroRoughCanvas.getContext('2d')!;
  hrCtx.fillStyle = '#bdbdbd';
  hrCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      hrCtx.fillStyle = ((x + y) & 4) === 0 ? '#a8a8a8' : '#d6d6d6';
      hrCtx.fillRect(x, y, 2, 2);
    }
  }
  hrCtx.fillStyle = '#e8e8e8';
  hrCtx.fillRect(18, 0, 2, 128);
  hrCtx.fillRect(108, 0, 2, 128);
  const heroRoughness = new THREE.CanvasTexture(heroRoughCanvas);
  heroRoughness.colorSpace = THREE.NoColorSpace;
  heroRoughness.magFilter = THREE.LinearFilter;
  heroRoughness.minFilter = THREE.LinearMipmapLinearFilter;
  heroRoughness.anisotropy = maxAnisotropy;

  const woodMallet = makePixelCanvasTexture(
    128,
    (ctx, s) => {
      const ramp = ['#4a270f', '#643717', '#7f4921', '#9a5d2d', '#b5743b', '#ce8c4e', '#e0a466'];
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          const grain = 0.52 + Math.sin(y * 0.28 + Math.floor(x / 10) * 0.45) * 0.34;
          ctx.fillStyle = bayerPick(x / 2, y / 2, grain, ramp);
          ctx.fillRect(x, y, 2, 2);
        }
      }
      for (let y = 10; y < s; y += 18) {
        ctx.fillStyle = 'rgba(48, 22, 6, 0.52)';
        ctx.fillRect(0, y, s, 2);
        ctx.fillStyle = 'rgba(240, 194, 134, 0.3)';
        ctx.fillRect(0, y + 2, s, 2);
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
            ctx.fillStyle = (x + y) % 16 === 0 ? '#ffffff' : '#0f172a';
            ctx.fillRect(x, y, 8, 2);
          }
        }
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, s, 12);
        ctx.fillRect(0, 0, 12, s);
        ctx.fillRect(s - 12, 0, 12, s);
        ctx.fillStyle = frameHex;
        ctx.fillRect(0, 0, s, 8);
        ctx.fillRect(0, 0, 8, s);
        ctx.fillRect(s - 8, 0, 8, s);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(4, 2, s - 8, 2);
      },
      1,
      maxAnisotropy
    );

  const goalNetBlue = makeGoalNet('#0ea5e9');
  const goalNetRed = makeGoalNet('#dc2626');

  // Rich 32-bit HD Pixel-Art Liquid Crimson Blood Splatter (256x256, fine 2px stepped organic shading + wet specular!)
  const bloodCanvas = document.createElement('canvas');
  bloodCanvas.width = 256;
  bloodCanvas.height = 256;
  const bctx = bloodCanvas.getContext('2d')!;
  bctx.imageSmoothingEnabled = false;
  bctx.clearRect(0, 0, 256, 256);

  const bloodLobes: Array<[number, number, number]> = [
    [128, 128, 56],
    [104, 116, 38],
    [152, 136, 36],
    [124, 152, 32],
    [136, 104, 30],
  ];
  const bloodRamp = ['#450408', '#68070d', '#8c0e14', '#b0151b', '#d11d24', '#e53238'];
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      let minRatio = 9;
      for (const [cx, cy, r] of bloodLobes) {
        const ratio = Math.hypot(x + 1 - cx, y + 1 - cy) / r;
        if (ratio < minRatio) minRatio = ratio;
      }
      if (minRatio < 1.0) {
        bctx.fillStyle = bayerPick(x / 2, y / 2, minRatio, bloodRamp);
        bctx.fillRect(x, y, 2, 2);
      }
    }
  }
  bctx.fillStyle = 'rgba(255, 204, 208, 0.42)';
  bctx.fillRect(104, 106, 16, 4);
  bctx.fillRect(108, 102, 10, 4);
  const pixelDrops: Array<[number, number, number]> = [
    [48, 96, 12],
    [192, 80, 12],
    [176, 184, 10],
    [64, 176, 10],
    [120, 40, 10],
    [208, 144, 6],
    [40, 144, 6],
    [88, 208, 6],
    [160, 48, 6],
    [76, 62, 6],
  ];
  for (const [dx, dy, sz] of pixelDrops) {
    bctx.fillStyle = '#7f0c12';
    bctx.fillRect(dx, dy, sz, sz);
    bctx.fillStyle = '#dc2626';
    bctx.fillRect(dx + 2, dy + 2, Math.max(2, sz - 4), Math.max(2, sz - 4));
    bctx.fillStyle = '#fca5a5';
    bctx.fillRect(dx + 2, dy + 2, 2, 2);
  }

  const bloodSplatter = new THREE.CanvasTexture(bloodCanvas);
  bloodSplatter.colorSpace = THREE.SRGBColorSpace;
  bloodSplatter.magFilter = THREE.NearestFilter;
  bloodSplatter.minFilter = THREE.LinearMipmapLinearFilter;
  bloodSplatter.anisotropy = maxAnisotropy;

  const all = [
    glacierFloor,
    volcanoFloor,
    crystalForestFloor,
    citadelFloor,
    candyLandFloor,
    graveyardFloor,
    desertFloor,
    stormTempleFloor,
    floorBump,
    floorNormal,
    floorRoughness,
    snowBank,
    pineBark,
    pineFoliage,
    ironRock,
    sudoCrystal,
    contactShadow,
    bloodSplatter,
    blueArmor,
    redArmor,
    heroCloth,
    heroMetal,
    heroSkin,
    heroDetailBump,
    heroNormal,
    heroRoughness,
    woodMallet,
    goalNetBlue,
    goalNetRed,
  ];

  return {
    realmFloors,
    floorBump,
    floorNormal,
    floorRoughness,
    snowBank,
    pineBark,
    pineFoliage,
    ironRock,
    sudoCrystal,
    contactShadow,
    bloodSplatter,
    blueArmor,
    redArmor,
    heroCloth,
    heroMetal,
    heroSkin,
    heroDetailBump,
    heroNormal,
    heroRoughness,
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
  headPivot: THREE.Group;
  scarfTail: THREE.Mesh;
  capeHem: THREE.Group;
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
  setWetness: (wetness: number) => void;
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
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.1, 0.84, 1);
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

    ctx.clearRect(0, 0, 512, 128);
    ctx.imageSmoothingEnabled = true;

    // Crisp 64-bit HD anti-aliased player name
    ctx.font = 'bold 34px Vazirmatn, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = team === 'npc' ? name : `${name} · س${level}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(4, 12, 24, 0.94)';
    ctx.strokeText(label, 256, 38, 468);
    ctx.fillStyle = isLocal
      ? '#7dd3fc'
      : team === 'blue'
        ? '#ccfbf1'
        : team === 'red'
          ? '#fecdd3'
          : '#fde68a';
    ctx.fillText(label, 256, 38, 468);

    // Sleek 64-bit beveled gradient HP bar
    const bx = 64;
    const by = 72;
    const bw = 384;
    const bh = 24;
    ctx.fillStyle = 'rgba(4, 12, 24, 0.94)';
    ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    ctx.fillStyle = '#0f1f33';
    ctx.fillRect(bx, by, bw, bh);

    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const fillW = Math.max(6, Math.round(bw * ratio));
    const barGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    if (ratio < 0.3) {
      barGrad.addColorStop(0, '#f87171');
      barGrad.addColorStop(1, '#b91c1c');
    } else if (team === 'blue') {
      barGrad.addColorStop(0, '#5eead4');
      barGrad.addColorStop(1, '#0d9488');
    } else if (team === 'red') {
      barGrad.addColorStop(0, '#fda4af');
      barGrad.addColorStop(1, '#e11d48');
    } else {
      barGrad.addColorStop(0, '#fde047');
      barGrad.addColorStop(1, '#d97706');
    }
    ctx.fillStyle = barGrad;
    ctx.fillRect(bx, by, fillW, bh);

    // Glossy top specular strip + subtle segment ticks
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(bx, by, fillW, 5);
    ctx.fillStyle = 'rgba(4, 12, 24, 0.25)';
    for (let s = 1; s < 4; s++) {
      ctx.fillRect(bx + (bw * s) / 4, by, 2, bh);
    }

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
  customHero?: CustomHeroConfig,
  armorId?: ArmorId | 'none'
): string {
  const customPart =
    style === 'custom' && customHero
      ? `${customHero.skinHex}|${customHero.primaryHex}|${customHero.accentHex}|${customHero.headgear}|${customHero.facialHair}|${customHero.capeHex}|${customHero.weapon}`
      : '';
  return `${team}|${style}|${skinId ?? 'none'}|${specialWeaponId ?? 'none'}|${armorId ?? 'none'}|${customPart}`;
}

export function createHeroVoxelModel(
  team: TeamId,
  style: HeroStyle,
  textures: VoxelTexturePack,
  skinId?: SkinId | 'none',
  specialWeaponId?: SpecialWeaponId | 'none',
  customHero?: CustomHeroConfig,
  armorId?: ArmorId | 'none',
  lowPower = false
): HeroRig {
  const visualKey = getHeroVisualKey(team, style, skinId, specialWeaponId, customHero, armorId);
  const skin = getSkinPreset(skinId);
  const armor = getArmorPreset(armorId);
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
    baseRoughness: number;
    baseClearcoat: number;
  }> = [];
  const registerMat = <T extends THREE.MeshStandardMaterial>(mat: T): T => {
    flashMaterials.push({
      mat,
      baseEmissive: mat.emissive.getHex(),
      baseIntensity: mat.emissiveIntensity,
      baseRoughness: mat.roughness,
      baseClearcoat: mat instanceof THREE.MeshPhysicalMaterial ? mat.clearcoat : 0,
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
    new THREE.RingGeometry(0.78, 0.96, lowPower ? 18 : 28).rotateX(-Math.PI / 2),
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

  // 2. 64-Bit Detailed PBR Ice Skates (fast MeshStandardMaterial on mobile/lowPower, Physical clearcoat on desktop High!)
  const bootMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      map: textures.heroCloth,
      normalMap: lowPower ? null : textures.heroNormal,
      normalScale: HERO_NORMAL_SCALE_MD,
      roughnessMap: lowPower ? null : textures.heroRoughness,
      roughness: 0.76,
      metalness: 0.08,
    })
  );
  const bladeMat = lowPower
    ? new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        map: textures.heroMetal,
        roughness: 0.16,
        metalness: 0.88,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        map: textures.heroMetal,
        normalMap: textures.heroNormal,
        normalScale: HERO_NORMAL_SCALE_SM,
        roughness: 0.09,
        metalness: 0.96,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.45,
      });

  const shinCuffMat = lowPower
    ? new THREE.MeshStandardMaterial({
        color: team === 'blue' ? 0x38bdf8 : 0xfb7185,
        map: textures.heroMetal,
        roughness: 0.3,
        metalness: 0.62,
      })
    : new THREE.MeshPhysicalMaterial({
        color: team === 'blue' ? 0x38bdf8 : 0xfb7185,
        map: textures.heroMetal,
        roughness: 0.26,
        metalness: 0.65,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });

  const makeSkate = (xPos: number) => {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.48), bootMat);
    boot.position.set(xPos, 0.18, 0);
    boot.castShadow = !lowPower;
    const shinCuff = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), shinCuffMat);
    shinCuff.position.set(0, 0.13, -0.02);
    const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.1, 0.14), bladeMat);
    toeCap.position.set(0, -0.05, 0.19);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.58), bladeMat);
    blade.position.set(0, -0.14, 0.02);
    boot.add(shinCuff, toeCap, blade);
    return boot;
  };
  const leftFoot = makeSkate(-0.22);
  const rightFoot = makeSkate(0.22);
  bodyGroup.add(leftFoot, rightFoot);

  // 3. 64-Bit PBR Textured Character Body (Clearcoat on high desktop; crisp fast PBR on mobile/medium!)
  const teamBandCol = team === 'blue' ? 0x0ea5e9 : 0xe11d48;
  const goldMat = registerMat(
    lowPower
      ? new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          map: textures.heroMetal,
          roughness: 0.22,
          metalness: 0.88,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xfbbf24,
          map: textures.heroMetal,
          normalMap: textures.heroNormal,
          normalScale: HERO_NORMAL_SCALE_LG,
          roughnessMap: textures.heroRoughness,
          roughness: 0.18,
          metalness: 0.94,
          clearcoat: 0.9,
          clearcoatRoughness: 0.1,
          envMapIntensity: 1.4,
        })
  );
  const ironArmorMat = registerMat(
    lowPower
      ? new THREE.MeshStandardMaterial({
          color: 0x475569,
          map: textures.heroMetal,
          roughness: 0.3,
          metalness: 0.82,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x475569,
          map: textures.heroMetal,
          normalMap: textures.heroNormal,
          normalScale: HERO_NORMAL_SCALE_LG,
          roughnessMap: textures.heroRoughness,
          roughness: 0.26,
          metalness: 0.88,
          clearcoat: 0.72,
          clearcoatRoughness: 0.16,
          envMapIntensity: 1.32,
        })
  );
  const furMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      map: textures.heroCloth,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const darkLeatherMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2314,
      map: textures.heroCloth,
      normalMap: textures.heroNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.72,
      metalness: 0.12,
    })
  );
  const velvetMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      map: textures.heroCloth,
      bumpMap: textures.heroDetailBump,
      bumpScale: 0.035,
      roughness: 0.76,
      metalness: 0.1,
    })
  );
  const whiteTrimMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      map: textures.heroCloth,
      roughness: 0.68,
    })
  );
  const teamAccentMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: teamBandCol,
      map: textures.heroCloth,
      emissive: teamBandCol,
      emissiveIntensity: 0.18,
      roughness: 0.46,
      metalness: 0.24,
    })
  );

  const shortsMat = registerMat(
    new THREE.MeshStandardMaterial({
      color:
        style === 'viking' || style === 'rostam'
          ? 0x451a03
          : style === 'crown' || style === 'gholam'
            ? 0x292524
            : style === 'commander' || style === 'shahin'
              ? 0x1e2e1e
              : style === 'butcher'
                ? 0x1f2937
                : style === 'zoleikha'
                  ? 0x831843
                  : style === 'parisa' || style === 'zahhak'
                    ? 0x3b0764
                    : style === 'pir_jadoo' || style === 'arash'
                      ? 0x1e1b4b
                      : style === 'cyrus' || style === 'soghra'
                        ? 0x7f1d1d
                        : style === 'bahram' || style === 'simorgh'
                          ? 0x064e3b
                          : 0x1e293b,
      map: textures.heroCloth,
      bumpMap: textures.heroDetailBump,
      bumpScale: 0.035,
      roughness: 0.68,
    })
  );
  const torsoW =
    style === 'viking' || style === 'rostam' || style === 'zahhak' || style === 'cyrus'
      ? 1.06
      : style === 'butcher' || style === 'gholam'
        ? 1.08
        : style === 'crown' || style === 'zoleikha' || style === 'parisa' || style === 'soghra'
          ? 0.9
          : 0.96;
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.92, 0.28, 0.62), shortsMat);
  shorts.position.y = 0.13;
  shorts.castShadow = true;
  upperBody.add(shorts);

  let torsoMat: THREE.MeshStandardMaterial;
  let sleeveCol: THREE.Color | number = primaryCol;
  const make64TorsoMat = (
    color: THREE.Color | number,
    roughness: number,
    metalness: number,
    useMetal = false,
    emissive?: THREE.Color,
    emissiveIntensity = 0
  ) =>
    registerMat(
      useMetal && !lowPower
        ? new THREE.MeshPhysicalMaterial({
            color,
            map: textures.heroMetal,
            normalMap: textures.heroNormal,
            normalScale: HERO_NORMAL_SCALE_LG,
            roughnessMap: textures.heroRoughness,
            roughness,
            metalness,
            clearcoat: 0.78,
            clearcoatRoughness: 0.14,
            envMapIntensity: 1.3,
            ...(emissive ? { emissive, emissiveIntensity } : {}),
          })
        : new THREE.MeshStandardMaterial({
            color,
            map: useMetal ? textures.heroMetal : textures.heroCloth,
            normalMap: lowPower ? null : textures.heroNormal,
            normalScale: HERO_NORMAL_SCALE_MD,
            roughnessMap: lowPower ? null : textures.heroRoughness,
            roughness,
            metalness,
            ...(emissive ? { emissive, emissiveIntensity } : {}),
          })
    );

  if (skin) {
    torsoMat = make64TorsoMat(
      new THREE.Color(skin.primaryHex),
      0.38,
      0.52,
      true,
      new THREE.Color(skin.glowHex),
      0.16
    );
    sleeveCol = new THREE.Color(skin.secondaryHex);
  } else if (customCfg) {
    torsoMat = make64TorsoMat(new THREE.Color(customCfg.primaryHex), 0.48, 0.28, false);
    sleeveCol = new THREE.Color(customCfg.accentHex);
  } else if (style === 'viking') {
    torsoMat = make64TorsoMat(0x5c341d, 0.64, 0.2);
    sleeveCol = 0x475569;
  } else if (style === 'crown') {
    torsoMat = make64TorsoMat(0x2c1f18, 0.52, 0.24);
    sleeveCol = 0x3f2a1d;
  } else if (style === 'ushanka') {
    torsoMat = velvetMat;
    sleeveCol = 0xe2e8f0;
  } else if (style === 'commander') {
    torsoMat = make64TorsoMat(0x365314, 0.62, 0.18);
    sleeveCol = 0x3f6212;
  } else if (style === 'butcher') {
    torsoMat = make64TorsoMat(0x27272a, 0.74, 0.08);
    sleeveCol = 0x3f3f46;
  } else if (style === 'zoleikha') {
    torsoMat = make64TorsoMat(0x9d174d, 0.54, 0.2);
    sleeveCol = 0xbe185d;
  } else if (style === 'rostam') {
    torsoMat = make64TorsoMat(0x991b1b, 0.4, 0.54, true);
    sleeveCol = 0xb45309;
  } else if (style === 'shahin') {
    torsoMat = make64TorsoMat(0x1e3a2f, 0.64, 0.2);
    sleeveCol = 0x334155;
  } else if (style === 'gholam') {
    torsoMat = make64TorsoMat(0x292524, 0.68, 0.22);
    sleeveCol = 0x44403c;
  } else if (style === 'parisa') {
    torsoMat = make64TorsoMat(0x4c1d95, 0.48, 0.34, true);
    sleeveCol = 0x6d28d9;
  } else if (style === 'pir_jadoo') {
    torsoMat = make64TorsoMat(0x1e1b4b, 0.56, 0.24);
    sleeveCol = 0x312e81;
  } else if (style === 'cyrus') {
    torsoMat = make64TorsoMat(0x991b1b, 0.36, 0.58, true, new THREE.Color(0xd97706), 0.14);
    sleeveCol = 0x1d4ed8;
  } else if (style === 'bahram') {
    torsoMat = make64TorsoMat(0x0f766e, 0.46, 0.44, true);
    sleeveCol = 0x92400e;
  } else if (style === 'soghra') {
    torsoMat = make64TorsoMat(0xb45309, 0.48, 0.42, true);
    sleeveCol = 0x991b1b;
  } else if (style === 'simorgh') {
    torsoMat = make64TorsoMat(0x047857, 0.28, 0.68, true, new THREE.Color(0xfbbf24), 0.26);
    sleeveCol = 0xd97706;
  } else if (style === 'zahhak') {
    torsoMat = make64TorsoMat(0x18181b, 0.32, 0.72, true, new THREE.Color(0xe11d48), 0.26);
    sleeveCol = 0x3b0764;
  } else if (style === 'arash') {
    torsoMat = make64TorsoMat(0x1e3a8a, 0.3, 0.66, true, new THREE.Color(0x38bdf8), 0.24);
    sleeveCol = 0x0369a1;
  } else if (style === 'farhad_kuh') {
    torsoMat = make64TorsoMat(0x334155, 0.42, 0.52, true, new THREE.Color(0x34d399), 0.16);
    sleeveCol = 0x475569;
  } else if (style === 'kaveh_ahan') {
    torsoMat = make64TorsoMat(0x7c2d12, 0.38, 0.62, true, new THREE.Color(0xf97316), 0.22);
    sleeveCol = 0x9a3412;
  } else if (style === 'gordafarid') {
    torsoMat = make64TorsoMat(0x9f1239, 0.34, 0.64, true, new THREE.Color(0xf43f5e), 0.2);
    sleeveCol = 0xbe123c;
  } else if (style === 'esfandiar') {
    torsoMat = make64TorsoMat(0xb45309, 0.24, 0.85, true, new THREE.Color(0xfbbf24), 0.3);
    sleeveCol = 0xd97706;
  } else if (style === 'sohrab') {
    torsoMat = make64TorsoMat(0x1d4ed8, 0.26, 0.78, true, new THREE.Color(0x38bdf8), 0.28);
    sleeveCol = 0x0284c7;
  } else if (style === 'div_sefid') {
    torsoMat = make64TorsoMat(0xe2e8f0, 0.32, 0.58, true, new THREE.Color(0x67e8f9), 0.32);
    sleeveCol = 0x94a3b8;
  } else {
    torsoMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: armorTex,
        bumpMap: textures.heroDetailBump,
        bumpScale: 0.04,
        roughness: 0.52,
        metalness: 0.16,
      })
    );
    sleeveCol = primaryCol;
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.74, 0.66), torsoMat);
  torso.position.y = 0.56;
  torso.castShadow = true;
  torso.receiveShadow = true;
  upperBody.add(torso);

  // Waist belt / sash with gold buckle & side tactical leather pouches!
  const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.06, 0.14, 0.7), teamAccentMat);
  belt.position.y = 0.29;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.75), goldMat);
  buckle.position.y = 0.29;
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.2), darkLeatherMat);
  pouchL.position.set(-torsoW * 0.52, 0.27, 0.14);
  const pouchR = pouchL.clone();
  pouchR.position.x = torsoW * 0.52;
  upperBody.add(belt, buckle, pouchL, pouchR);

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
  } else if (style === 'rostam') {
    // رستم آتشین — Persian Bronze Tiger-Skin Cuirass & Fiery Lion Pauldrons!
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.48, 0.72), goldMat);
    chestPlate.position.y = 0.64;
    const tigerCollar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.2, 0.78), darkLeatherMat);
    tigerCollar.position.y = 0.94;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.46), goldMat);
    pL.position.set(-0.62, 0.88, 0);
    const pR = pL.clone();
    pR.position.x = 0.62;
    upperBody.add(chestPlate, tigerCollar, pL, pR);
  } else if (style === 'shahin') {
    // شاهین تک‌تیرانداز — Tactical Recon Harness + Sand Scarf Collar!
    const scarfMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xd6b078, roughness: 0.8 }));
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.74), scarfMat);
    collar.position.y = 0.92;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.72), darkLeatherMat);
    strap.position.y = 0.58;
    strap.rotation.z = 0.45;
    upperBody.add(collar, strap);
  } else if (style === 'gholam') {
    // غلام آهنگر — Forged Blacksmith Leather Apron + Spiked Iron Shoulder Guards!
    const apronMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.78 }));
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.72), apronMat);
    apron.position.set(0, 0.48, 0.02);
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.48), darkLeatherMat);
    pL.position.set(-0.62, 0.88, 0);
    const spikeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.12), ironArmorMat);
    spikeL.position.set(-0.64, 1.08, 0);
    const pR = pL.clone();
    pR.position.x = 0.62;
    const spikeR = spikeL.clone();
    spikeR.position.x = 0.64;
    upperBody.add(apron, pL, pR, spikeL, spikeR);
  } else if (style === 'parisa') {
    // پریسا شمشیرزن — Violet Shadow Tunic Trim + Golden Sash!
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.7), goldMat);
    trim.position.set(0, 0.6, 0.02);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.2, 0.74), velvetMat);
    collar.position.y = 0.92;
    upperBody.add(trim, collar);
  } else if (style === 'pir_jadoo') {
    // پیر جادوگر — Starry Wizard Robe Trim + Glowing Rune Medallion!
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const robeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.76, 0.7), goldMat);
    robeTrim.position.y = 0.56;
    const orb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.74), runeMat);
    orb.position.y = 0.66;
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.76), goldMat);
    mantle.position.y = 0.92;
    upperBody.add(robeTrim, orb, mantle);
  } else if (style === 'cyrus') {
    // کوروش هخامنشی — Golden Sun-Lion Breastplate + Ornate Pauldrons!
    const lionPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.72), goldMat);
    lionPlate.position.set(0, 0.6, 0.02);
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.5), goldMat);
    pL.position.set(-0.62, 0.9, 0);
    const pR = pL.clone();
    pR.position.x = 0.62;
    upperBody.add(lionPlate, pL, pR);
  } else if (style === 'bahram') {
    // بهرام گور — Fur Collar + Turquoise-Gold Hunter Pauldrons!
    const furMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 }));
    const tealGem = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0d9488, emissiveIntensity: 0.8 });
    const furCollar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.76), furMat);
    furCollar.position.y = 0.92;
    const gem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.72), tealGem);
    gem.position.y = 0.62;
    upperBody.add(furCollar, gem);
  } else if (style === 'soghra') {
    // صغرا آتشین — Copper Battle Apron + Studded Iron Pauldrons!
    const copperMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.36, metalness: 0.65 }));
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.72), copperMat);
    apron.position.y = 0.5;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.48), ironArmorMat);
    pL.position.set(-0.56, 0.88, 0);
    const pR = pL.clone();
    pR.position.x = 0.56;
    upperBody.add(apron, pL, pR);
  } else if (style === 'simorgh') {
    // ★ لجندری سیمرغ جاودان — Blazing Golden Phoenix Wings & Emerald-Gold Sun Crest!
    const wingGlow = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.22,
        metalness: 0.6,
      })
    );
    const chestPhoenix = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.74), wingGlow);
    chestPhoenix.position.y = 0.62;
    const wingBaseL = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.48, 0.14), wingGlow);
    wingBaseL.position.set(-0.82, 0.94, -0.44);
    wingBaseL.rotation.set(0.18, 0.38, 0.35);
    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.12), goldMat);
    wingTipL.position.set(-1.32, 1.32, -0.58);
    wingTipL.rotation.set(0.18, 0.38, 0.62);
    const wingBaseR = wingBaseL.clone();
    wingBaseR.position.x = 0.82;
    wingBaseR.rotation.set(0.18, -0.38, -0.35);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 1.32;
    wingTipR.rotation.set(0.18, -0.38, -0.62);
    upperBody.add(chestPhoenix, wingBaseL, wingTipL, wingBaseR, wingTipR);
  } else if (style === 'zahhak') {
    // ★ لجندری ضحاک ماردوش — Iconic Twin Glowing-Eyed Shadow Serpents Rising From Both Shoulders!
    const snakeBodyMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b0764,
        emissive: 0x9f1239,
        emissiveIntensity: 0.48,
        roughness: 0.35,
        metalness: 0.55,
      })
    );
    const snakeEyeMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const runeChest = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.36, 0.74),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.1 })
    );
    runeChest.position.y = 0.6;
    upperBody.add(runeChest);
    for (const side of [-1, 1]) {
      const neck1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.22), snakeBodyMat);
      neck1.position.set(side * 0.66, 1.14, -0.06);
      neck1.rotation.z = -side * 0.25;
      const neck2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.2), snakeBodyMat);
      neck2.position.set(side * 0.82, 1.54, 0.04);
      neck2.rotation.z = side * 0.18;
      const sHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.38), snakeBodyMat);
      sHead.position.set(side * 0.78, 1.74, 0.22);
      const sEye = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.08), snakeEyeMat);
      sEye.position.set(side * 0.78, 1.78, 0.32);
      upperBody.add(neck1, neck2, sHead, sEye);
    }
  } else if (style === 'arash') {
    // ★ لجندری آرش کمانگیر — Celestial Starlight Mantle + Glowing Solar Quiver on Back!
    const starGlow = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 1.05,
        roughness: 0.2,
      })
    );
    const chestStar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.74), starGlow);
    chestStar.position.y = 0.62;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.48), goldMat);
    pL.position.set(-0.58, 0.9, 0);
    const pR = pL.clone();
    pR.position.x = 0.58;
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.95, 6), goldMat);
    quiver.position.set(-0.24, 0.88, -0.45);
    quiver.rotation.z = -0.35;
    const arrowGlow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), starGlow);
    arrowGlow.position.set(-0.42, 1.38, -0.45);
    arrowGlow.rotation.z = -0.35;
    upperBody.add(chestStar, pL, pR, quiver, arrowGlow);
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
            : style === 'commander' || style === 'shahin'
              ? 0x166534
              : style === 'rostam' || style === 'cyrus'
                ? 0xb91c1c
                : style === 'bahram'
                  ? 0x0f766e
                  : style === 'soghra'
                    ? 0xe11d48
                    : style === 'simorgh'
                      ? 0xf59e0b
                      : style === 'zahhak'
                        ? 0x4c0519
                        : style === 'arash' || style === 'sohrab'
                          ? 0x1d4ed8
                          : style === 'farhad_kuh'
                            ? 0x047857
                            : style === 'kaveh_ahan'
                              ? 0xc2410c
                              : style === 'gordafarid'
                                ? 0xbe123c
                                : style === 'esfandiar'
                                  ? 0xd97706
                                  : style === 'div_sefid'
                                    ? 0x0e7490
                                    : style === 'parisa'
                                      ? 0x7e22ce
                                      : style === 'pir_jadoo'
                                        ? 0x312e81
                                        : team === 'blue'
                                          ? 0x38bdf8
                                          : 0xf43f5e,
      emissive: skin
        ? new THREE.Color(skin.glowHex)
        : style === 'simorgh' || style === 'esfandiar'
          ? new THREE.Color(0xfbbf24)
          : style === 'zahhak' || style === 'gordafarid'
            ? new THREE.Color(0xe11d48)
            : style === 'arash' || style === 'sohrab' || style === 'div_sefid'
              ? new THREE.Color(0x38bdf8)
              : style === 'kaveh_ahan'
                ? new THREE.Color(0xf97316)
                : style === 'farhad_kuh'
                  ? new THREE.Color(0x10b981)
                  : new THREE.Color(0x000000),
      emissiveIntensity: skin
        ? 0.12
        : style === 'simorgh' ||
            style === 'zahhak' ||
            style === 'arash' ||
            style === 'esfandiar' ||
            style === 'sohrab' ||
            style === 'div_sefid'
          ? 0.28
          : style === 'farhad_kuh' || style === 'kaveh_ahan' || style === 'gordafarid'
            ? 0.18
            : 0,
      roughness: 0.66,
    })
  );
  const hasFullCape =
    skin ||
    customCfg ||
    style === 'crown' ||
    style === 'ushanka' ||
    style === 'zoleikha' ||
    style === 'rostam' ||
    style === 'shahin' ||
    style === 'parisa' ||
    style === 'pir_jadoo' ||
    style === 'cyrus' ||
    style === 'bahram' ||
    style === 'simorgh' ||
    style === 'zahhak' ||
    style === 'arash' ||
    style === 'farhad_kuh' ||
    style === 'kaveh_ahan' ||
    style === 'gordafarid' ||
    style === 'esfandiar' ||
    style === 'sohrab' ||
    style === 'div_sefid';
  const capeW = hasFullCape ? 0.68 : 0.3;
  const capeL =
    skin ||
    customCfg ||
    style === 'zoleikha' ||
    style === 'rostam' ||
    style === 'pir_jadoo' ||
    style === 'cyrus' ||
    style === 'simorgh' ||
    style === 'zahhak' ||
    style === 'arash' ||
    style === 'gordafarid' ||
    style === 'esfandiar' ||
    style === 'sohrab' ||
    style === 'div_sefid'
      ? 0.98
      : style === 'crown' || style === 'farhad_kuh' || style === 'kaveh_ahan'
        ? 0.88
        : 0.68;
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(capeW, 0.1, capeL * 0.62), scarfMat);
  scarfTail.position.set(hasFullCape ? 0 : 0.16, 0.86, -0.42);
  scarfTail.castShadow = true;
  // Articulated lower cloth hem for multi-segment spring/wind fabric physics!
  const capeHem = new THREE.Group();
  capeHem.position.set(0, -0.02, -capeL * 0.31);
  const hemMesh = new THREE.Mesh(new THREE.BoxGeometry(capeW * 1.06, 0.085, capeL * 0.48), scarfMat);
  hemMesh.position.set(0, -0.03, -capeL * 0.24);
  hemMesh.castShadow = true;
  capeHem.add(hemMesh);
  scarfTail.add(capeHem);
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

  // If Armor / Shield equipped from Shop, add heavy plated chest trim & shoulder guard!
  if (armor) {
    const armorPlateMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(armor.primaryHex),
        emissive: new THREE.Color(armor.accentHex),
        emissiveIntensity: 0.24,
        roughness: 0.26,
        metalness: 0.78,
      })
    );
    const armorTrimMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(armor.accentHex),
        emissive: new THREE.Color(armor.accentHex),
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.85,
      })
    );
    const plate = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.08, 0.42, 0.74), armorPlateMat);
    plate.position.y = 0.62;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.78), armorTrimMat);
    crest.position.y = 0.64;
    const paulL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.48), armorPlateMat);
    paulL.position.set(-torsoW * 0.5 - 0.12, 0.92, 0);
    const paulR = paulL.clone();
    paulR.position.x = torsoW * 0.5 + 0.12;
    upperBody.add(plate, crest, paulL, paulR);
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
    new THREE.MeshStandardMaterial({
      color: skinCol,
      map: textures.heroSkin,
      roughness: 0.58,
    })
  );
  const headChildrenStart = upperBody.children.length;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.8), skinMat);
  head.position.y = 1.36;
  head.castShadow = true;
  // Sculpted ears + neck collar for rich 64-bit silhouette
  const earSideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.14), skinMat);
  earSideL.position.set(-0.46, 1.34, -0.02);
  const earSideR = earSideL.clone();
  earSideR.position.x = 0.46;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.34), skinMat);
  neck.position.set(0, 0.96, 0);
  upperBody.add(head, earSideL, earSideR, neck);

  // 64-Bit Multi-Layer Sculpted Eyes (sclera + colored iris + pupil + specular catchlight + upper lash!)
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24 });
  const irisHex =
    style === 'parisa' || style === 'pir_jadoo'
      ? 0x38bdf8
      : style === 'zoleikha' || style === 'rostam'
        ? 0xd97706
        : style === 'viking' || style === 'beanie'
          ? 0x0284c7
          : 0x334155;
  const irisMat = new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.18, metalness: 0.2 });
  const eyePupilMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.15 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.8 });

  const eyeWhiteL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.05), eyeWhiteMat);
  eyeWhiteL.position.set(-0.2, 1.38, 0.4);
  const eyeWhiteR = eyeWhiteL.clone();
  eyeWhiteR.position.x = 0.2;
  const irisL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.058), irisMat);
  irisL.position.set(-0.185, 1.38, 0.41);
  const irisR = irisL.clone();
  irisR.position.x = 0.185;
  const pupilL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.064), eyePupilMat);
  pupilL.position.set(-0.18, 1.375, 0.418);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.18;
  const glintL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.068), catchlightMat);
  glintL.position.set(-0.215, 1.41, 0.422);
  const glintR = glintL.clone();
  glintR.position.x = 0.145;
  const lashL = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.035, 0.065), eyePupilMat);
  lashL.position.set(-0.2, 1.46, 0.412);
  const lashR = lashL.clone();
  lashR.position.x = 0.2;

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.11), skinMat);
  nose.position.set(0, 1.27, 0.43);
  upperBody.add(
    eyeWhiteL,
    eyeWhiteR,
    irisL,
    irisR,
    pupilL,
    pupilR,
    glintL,
    glintR,
    lashL,
    lashR,
    nose
  );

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
  } else if (style === 'rostam') {
    // رستم آتشین — Persian Golden Spired Helmet + Flame Plume + Heroic Mustache!
    const hairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x291509, roughness: 0.85 }));
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.9), goldMat);
    helm.position.y = 1.74;
    helm.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 6), goldMat);
    spire.position.y = 2.16;
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.44), flameMat);
    plume.position.set(0, 2.08, -0.3);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.14), hairMat);
    stache.position.set(0, 1.17, 0.44);
    upperBody.add(helm, spire, plume, stache);
  } else if (style === 'shahin') {
    // شاهین تک‌تیرانداز — Desert Shemagh Hood + Glowing Emerald Sniper Visor!
    const hoodMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xc4a472, roughness: 0.82 }));
    const scopeMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.92), hoodMat);
    hood.position.y = 1.74;
    hood.castShadow = true;
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.28, 0.16), hoodMat);
    mask.position.set(0, 1.14, 0.39);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.2, 0.14), scopeMat);
    visor.position.set(0, 1.4, 0.44);
    upperBody.add(hood, mask, visor);
  } else if (style === 'gholam') {
    // غلام آهنگر — Signature Crimson Knotted Bandana + Huge Curled Black Mustache + Big Grin!
    const bandanaMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.68 }));
    const hairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }));
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.9), bandanaMat);
    topBand.position.y = 1.72;
    topBand.castShadow = true;
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), bandanaMat);
    knot.position.set(-0.56, 1.68, -0.1);
    knot.rotation.z = 0.35;
    const stacheC = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.16), hairMat);
    stacheC.position.set(0, 1.17, 0.44);
    const curlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.14), hairMat);
    curlL.position.set(-0.38, 1.22, 0.44);
    curlL.rotation.z = -0.4;
    const curlR = curlL.clone();
    curlR.position.x = 0.38;
    curlR.rotation.z = 0.4;
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.06), whiteTrimMat);
    grin.position.set(0, 1.07, 0.43);
    upperBody.add(topBand, knot, stacheC, curlL, curlR, grin);
  } else if (style === 'parisa') {
    // پریسا شمشیرزن — Violet Shadow Hood + Golden Crescent Crown!
    const hoodMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.56 }));
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.92), hoodMat);
    hood.position.y = 1.75;
    hood.castShadow = true;
    const circlet = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 0.94), goldMat);
    circlet.position.y = 1.62;
    const jewel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
    jewel.position.set(0, 1.62, 0.46);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.26, 0.16), velvetMat);
    mask.position.set(0, 1.14, 0.4);
    upperBody.add(hood, circlet, jewel, mask);
  } else if (style === 'pir_jadoo') {
    // پیر جادوگر — Tall Pointed Starry Wizard Hat + Flowing White Beard!
    const hatMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.62 }));
    const beardMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    const brim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.36), hatMat);
    brim.position.y = 1.68;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.15, 6), hatMat);
    cone.position.y = 2.26;
    cone.rotation.z = 0.14;
    cone.castShadow = true;
    const hatBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.92), goldMat);
    hatBand.position.y = 1.78;
    const beard1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.24), beardMat);
    beard1.position.set(0, 0.96, 0.38);
    const beard2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.22), beardMat);
    beard2.position.set(0, 0.56, 0.4);
    upperBody.add(brim, cone, hatBand, beard1, beard2);
  } else if (style === 'cyrus') {
    // کوروش هخامنشی — Winged Golden Achaemenid Helmet + Royal Beard!
    const beardMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.92), goldMat);
    helm.position.y = 1.76;
    helm.castShadow = true;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.34), goldMat);
    wingL.position.set(-0.56, 1.98, -0.02);
    wingL.rotation.z = 0.26;
    const wingR = wingL.clone();
    wingR.position.x = 0.56;
    wingR.rotation.z = -0.26;
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.22), beardMat);
    beard.position.set(0, 1.06, 0.38);
    upperBody.add(helm, wingL, wingR, beard);
  } else if (style === 'bahram') {
    // بهرام گور — Fur-Trimmed Hunter Cap + Golden Falcon Crest + Beard!
    const capMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58 }));
    const furMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 }));
    const beardMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 }));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 0.88), capMat);
    cap.position.y = 1.76;
    const furTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.96), furMat);
    furTrim.position.y = 1.58;
    const falcon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.14), goldMat);
    falcon.position.set(0, 1.76, 0.46);
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.32, 0.2), beardMat);
    beard.position.set(0, 1.08, 0.38);
    upperBody.add(cap, furTrim, falcon, beard);
  } else if (style === 'soghra') {
    // صغرا آتشین — Bold Crimson Battle Bandana + Fierce Grin + Braids!
    const bandMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.62 }));
    const hairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.9), bandMat);
    wrap.position.y = 1.74;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.24), bandMat);
    tail.position.set(-0.56, 1.66, -0.08);
    const braidL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.16), hairMat);
    braidL.position.set(-0.46, 1.24, 0.08);
    const braidR = braidL.clone();
    braidR.position.x = 0.46;
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.06), whiteTrimMat);
    grin.position.set(0, 1.12, 0.43);
    upperBody.add(wrap, tail, braidL, braidR, grin);
  } else if (style === 'simorgh') {
    // ★ لجندری سیمرغ جاودان — Radiant Feathered Sun Crown + Glowing Golden Eyes!
    const sunMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.18,
    });
    const gemMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const crownBand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.9), goldMat);
    crownBand.position.y = 1.74;
    const plumeC = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.18), sunMat);
    plumeC.position.set(0, 2.12, 0.16);
    const plumeL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.54, 0.16), sunMat);
    plumeL.position.set(-0.32, 2.02, 0.1);
    plumeL.rotation.z = 0.28;
    const plumeR = plumeL.clone();
    plumeR.position.x = 0.32;
    plumeR.rotation.z = -0.28;
    const gem = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.12), gemMat);
    gem.position.set(0, 1.78, 0.46);
    const glowEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), sunMat);
    glowEyeL.position.set(-0.2, 1.38, 0.43);
    const glowEyeR = glowEyeL.clone();
    glowEyeR.position.x = 0.2;
    upperBody.add(crownBand, plumeC, plumeL, plumeR, gem, glowEyeL, glowEyeR);
  } else if (style === 'zahhak') {
    // ★ لجندری ضحاک ماردوش — Jagged Obsidian-Gold Tyrant Crown + Glowing Red Eyes!
    const obsMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.78 }));
    const redGlow = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const baseCrown = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.92), goldMat);
    baseCrown.position.y = 1.74;
    const spikeC = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.2), obsMat);
    spikeC.position.set(0, 2.12, 0.28);
    const spikeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.18), obsMat);
    spikeL.position.set(-0.34, 2.02, 0.18);
    const spikeR = spikeL.clone();
    spikeR.position.x = 0.34;
    const eyeRedL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), redGlow);
    eyeRedL.position.set(-0.2, 1.38, 0.43);
    const eyeRedR = eyeRedL.clone();
    eyeRedR.position.x = 0.2;
    upperBody.add(baseCrown, spikeC, spikeL, spikeR, eyeRedL, eyeRedR);
  } else if (style === 'arash') {
    // ★ لجندری آرش کمانگیر — Turquoise-Gold Winged Celestial Circlet + Heroic Beard!
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.25,
      roughness: 0.15,
    });
    const hairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82 }));
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.38, 0.9), hairMat);
    hair.position.y = 1.74;
    const circlet = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.94), goldMat);
    circlet.position.y = 1.62;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.14), cyanGlow);
    crest.position.set(0, 1.68, 0.47);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.28), cyanGlow);
    wingL.position.set(-0.54, 1.84, 0);
    wingL.rotation.z = 0.32;
    const wingR = wingL.clone();
    wingR.position.x = 0.54;
    wingR.rotation.z = -0.32;
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.22), hairMat);
    beard.position.set(0, 1.07, 0.38);
    upperBody.add(hair, circlet, crest, wingL, wingR, beard);
  } else if (style === 'farhad_kuh') {
    // ✦ حماسی فرهاد کوه‌کن — Craggy Jade-Stone Crown Band + Heavy Beard!
    const jadeGlow = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 1.0,
      roughness: 0.22,
    });
    const hairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.34, 0.9), hairMat);
    hair.position.y = 1.74;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 0.94), jadeGlow);
    band.position.y = 1.62;
    const stoneCrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.16), ironArmorMat);
    stoneCrest.position.set(0, 1.82, 0.45);
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.42, 0.26), hairMat);
    beard.position.set(0, 1.04, 0.39);
    upperBody.add(hair, band, stoneCrest, beard);
  } else if (style === 'kaveh_ahan') {
    // ✦ حماسی کاوه آهنگر — Forged Iron Horned Smith Helm + Blazing Ember Eyes!
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xf97316,
      emissiveIntensity: 1.3,
      roughness: 0.18,
    });
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.46, 0.92), ironArmorMat);
    helm.position.y = 1.74;
    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.96), emberMat);
    visorBand.position.y = 1.56;
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), goldMat);
    hornL.position.set(-0.54, 1.94, 0.1);
    hornL.rotation.z = 0.28;
    const hornR = hornL.clone();
    hornR.position.x = 0.54;
    hornR.rotation.z = -0.28;
    const beard = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.38, 0.24),
      registerMat(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85 }))
    );
    beard.position.set(0, 1.06, 0.38);
    upperBody.add(helm, visorBand, hornL, hornR, beard);
  } else if (style === 'gordafarid') {
    // ✦ حماسی گردآفرید — Crimson-Gold Persian Plumed War Helm!
    const plumeMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.95,
      roughness: 0.28,
    });
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.42, 0.9), goldMat);
    helm.position.y = 1.74;
    const spire = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.18), goldMat);
    spire.position.set(0, 2.08, 0);
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.62), plumeMat);
    plume.position.set(0, 2.02, -0.24);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.94), plumeMat);
    brow.position.y = 1.56;
    upperBody.add(helm, spire, plume, brow);
  } else if (style === 'esfandiar') {
    // ★ لجندری اسفندیار رویین‌تن — Radiant Brass-Gold Solar Halo Crown + Blazing Eyes!
    const solarGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.14,
    });
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.92), goldMat);
    helm.position.y = 1.74;
    const crownC = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.2), solarGlow);
    crownC.position.set(0, 2.12, 0.22);
    const crownL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), goldMat);
    crownL.position.set(-0.36, 2.04, 0.14);
    crownL.rotation.z = 0.22;
    const crownR = crownL.clone();
    crownR.position.x = 0.36;
    crownR.rotation.z = -0.22;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), solarGlow);
    eyeL.position.set(-0.2, 1.38, 0.43);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2;
    upperBody.add(helm, crownC, crownL, crownR, eyeL, eyeR);
  } else if (style === 'sohrab') {
    // ★ لجندری سهراب پهلوان — Platinum-Sapphire Winged Paladin Helm + Storm Eyes!
    const stormGlow = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 1.45,
      roughness: 0.14,
    });
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.92), ironArmorMat);
    helm.position.y = 1.74;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.96), goldMat);
    trim.position.y = 1.58;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.36), stormGlow);
    wingL.position.set(-0.56, 1.94, -0.06);
    wingL.rotation.z = 0.36;
    const wingR = wingL.clone();
    wingR.position.x = 0.56;
    wingR.rotation.z = -0.36;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), stormGlow);
    eyeL.position.set(-0.2, 1.38, 0.43);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.2;
    upperBody.add(helm, trim, wingL, wingR, eyeL, eyeR);
  } else if (style === 'div_sefid') {
    // ★ لجندری دیو سپید مازندران — Giant Ivory Demon Horns + Frost-Blaze Eyes + Fangs!
    const frostGlow = new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.6,
      roughness: 0.12,
    });
    const mane = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.46, 0.98), whiteTrimMat);
    mane.position.y = 1.76;
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), whiteTrimMat);
    hornL.position.set(-0.56, 2.08, 0.12);
    hornL.rotation.z = 0.45;
    const hornR = hornL.clone();
    hornR.position.x = 0.56;
    hornR.rotation.z = -0.45;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.07), frostGlow);
    eyeL.position.set(-0.22, 1.38, 0.43);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.22;
    const fangL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.09), whiteTrimMat);
    fangL.position.set(-0.18, 1.12, 0.43);
    const fangR = fangL.clone();
    fangR.position.x = 0.18;
    upperBody.add(mane, hornL, hornR, eyeL, eyeR, fangL, fangR);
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

  // Articulated Neck-Pivot Head Rig (reparents head, face, eyes, helmets & beards cleanly for Head Look-At IK!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.96, 0);
  const headInner = new THREE.Group();
  headInner.position.set(0, -0.96, 0);
  const headParts = upperBody.children.slice(headChildrenStart);
  for (const part of headParts) {
    headInner.add(part);
  }
  headPivot.add(headInner);
  upperBody.add(headPivot);

  // 6. 64-Bit Detailed Character Arms (textured sleeves, shoulder caps, armored bracer cuffs, leather gloves!)
  const sleeveMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: sleeveCol,
      map: textures.heroCloth,
      bumpMap: textures.heroDetailBump,
      bumpScale: 0.036,
      roughness: 0.58,
    })
  );
  const gloveMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      map: textures.heroCloth,
      roughness: 0.64,
      metalness: 0.18,
    })
  );

  const armOffsetX = torsoW * 0.5 + 0.14;
  const leftArm = new THREE.Group();
  leftArm.position.set(-armOffsetX, 0.76, 0.04);
  const leftShoulderCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.34), teamAccentMat);
  leftShoulderCap.position.y = 0.05;
  const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.28), sleeveMat);
  leftSleeve.position.y = -0.18;
  leftSleeve.castShadow = true;
  const leftCuff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.32), goldMat);
  leftCuff.position.y = -0.35;
  const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), gloveMat);
  leftGlove.position.y = -0.46;
  leftArm.add(leftShoulderCap, leftSleeve, leftCuff, leftGlove);

  // Equipped 3D Voxel Shield mounted on Left Forearm!
  if (armor) {
    const shMainMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(armor.primaryHex),
        map: textures.heroMetal,
        bumpMap: textures.heroDetailBump,
        bumpScale: 0.055,
        roughness: 0.28,
        metalness: 0.76,
      })
    );
    const shRimMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(armor.accentHex),
        map: textures.heroMetal,
        emissive: new THREE.Color(armor.accentHex),
        emissiveIntensity: 0.52,
        roughness: 0.2,
        metalness: 0.86,
      })
    );
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.18, -0.34, 0.22);
    shieldGroup.rotation.y = -0.35;
    const shieldFace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.66), shMainMat);
    shieldFace.castShadow = true;
    const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.74), shRimMat);
    const shieldBoss = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.28), shRimMat);
    shieldBoss.position.x = -0.06;
    shieldGroup.add(shieldFace, shieldRim, shieldBoss);
    leftArm.add(shieldGroup);
  }

  upperBody.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(armOffsetX, 0.76, 0.04);
  const rightShoulderCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.34), teamAccentMat);
  rightShoulderCap.position.y = 0.05;
  const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.28), sleeveMat);
  rightSleeve.position.y = -0.18;
  rightSleeve.castShadow = true;
  const rightCuff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.32), goldMat);
  rightCuff.position.y = -0.35;
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), gloveMat);
  rightGlove.position.y = -0.46;
  rightArm.add(rightShoulderCap, rightSleeve, rightCuff, rightGlove);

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
  } else if (activeSpecialWeapon === 'hell_shotgun') {
    // 6. شاتگان دوزخی (Double-Barrel Molten Hellfire Shotgun!)
    const magmaGlow = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xea580c,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.65), woodMat);
    stock.position.set(0, -0.02, 0.25);
    const barrelL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 1.45), darkIronMat);
    barrelL.position.set(-0.1, 0.12, 1.12);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.1;
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.24), magmaGlow);
    muzzle.position.set(0, 0.12, 1.82);
    malletPivot.add(stock, barrelL, barrelR, muzzle);
  } else if (activeSpecialWeapon === 'laser_sniper') {
    // 7. تک‌تیرانداز لیزری (Long Neon-Emerald Railgun Sniper!)
    const laserMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 1.3,
      roughness: 0.15,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.9), darkIronMat);
    body.position.set(0, 0.06, 0.45);
    const longBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.95), steelMat);
    longBarrel.position.set(0, 0.12, 1.65);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 1.85), laserMat);
    rail.position.set(0, 0.12, 1.65);
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.62), laserMat);
    scope.position.set(0, 0.3, 0.62);
    malletPivot.add(body, longBarrel, rail, scope);
  } else if (activeSpecialWeapon === 'plasma_rpg') {
    // 8. راکت‌انداز پلاسما (Heavy Plasma Warhead Launcher!)
    const rpgCore = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.25, 8), darkIronMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.18, 0.95);
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 6), rpgCore);
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.18, 2.32);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.2), goldMat);
    band.position.set(0, 0.18, 1.5);
    malletPivot.add(tube, warhead, band);
  } else if (activeSpecialWeapon === 'inferno_blade') {
    // 9. شمشیر آتشفشان (Molten Jagged Greatsword!)
    const lavaEdge = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 1.35,
      roughness: 0.18,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.6), darkIronMat);
    hilt.position.set(0, 0, 0.25);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.18), goldMat);
    guard.position.set(0, 0, 0.58);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 2.25), darkIronMat);
    blade.position.set(0, 0, 1.78);
    const flameCore = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 2.15), lavaEdge);
    flameCore.position.set(0, 0, 1.82);
    malletPivot.add(hilt, guard, blade, flameCore);
  } else if (activeSpecialWeapon === 'frostbite_claymore') {
    // 10. شمشیر یخبندان (Giant Crystalline Glacier Claymore!)
    const iceBlade = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
      roughness: 0.12,
      metalness: 0.4,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.62), steelMat);
    hilt.position.set(0, 0, 0.26);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.2), iceBlade);
    guard.position.set(0, 0, 0.6);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 2.38), iceBlade);
    blade.position.set(0, 0, 1.86);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.54, 4), iceBlade);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0, 3.25);
    malletPivot.add(hilt, guard, blade, tip);
  } else if (activeSpecialWeapon === 'shadow_scimitar') {
    // 11. شمشیر سایه (Curved Violet Persian Shamshir!)
    const shadowEdge = new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0x9333ea,
      emissiveIntensity: 1.35,
      roughness: 0.16,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.54), goldMat);
    hilt.position.set(0, 0, 0.22);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.14), goldMat);
    guard.position.set(0, 0, 0.52);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.25), darkIronMat);
    seg1.position.set(0.06, 0, 1.15);
    seg1.rotation.y = 0.12;
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 1.22), shadowEdge);
    seg2.position.set(0.26, 0, 2.24);
    seg2.rotation.y = 0.34;
    malletPivot.add(hilt, guard, seg1, seg2);
  } else if (activeSpecialWeapon === 'solar_halberd') {
    // 12. تبرزین خورشیدی (Radiant Golden Sun-Crescent Halberd!)
    const sunEdge = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.14,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 6), goldMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, 1.15);
    const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.72), sunEdge);
    axeBlade.position.set(0.24, 0, 2.15);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 4), sunEdge);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.set(0, 0, 2.68);
    malletPivot.add(shaft, axeBlade, spearTip);
  } else if (activeSpecialWeapon === 'railgun_x') {
    // 13. ریل‌گان کوانتومی (Twin-Rail Cyan Electromagnetic Cannon!)
    const cyanCore = new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.12,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.95), darkIronMat);
    body.position.set(0, 0.08, 0.48);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 1.9), steelMat);
    railL.position.set(-0.14, 0.12, 1.65);
    const railR = railL.clone();
    railR.position.x = 0.14;
    const beamCore = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.85), cyanCore);
    beamCore.position.set(0, 0.12, 1.68);
    malletPivot.add(body, railL, railR, beamCore);
  } else if (activeSpecialWeapon === 'void_greatsword') {
    // 14. شمشیر کهکشانی (Cosmic Dark-Matter Greatsword!)
    const voidGlow = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: 0x7c3aed,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.62), darkIronMat);
    hilt.position.set(0, 0, 0.28);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.22, 0.22), voidGlow);
    guard.position.set(0, 0, 0.62);
    const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.3), darkIronMat);
    bladeL.position.set(-0.14, 0, 1.88);
    const bladeR = bladeL.clone();
    bladeR.position.x = 0.14;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 2.2), voidGlow);
    core.position.set(0, 0, 1.92);
    malletPivot.add(hilt, guard, bladeL, bladeR, core);
  } else if (activeSpecialWeapon === 'tesla_cannon') {
    // 15. توپ تسلای برقی (Lightning Coil Arc Cannon!)
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 1.5,
      roughness: 0.12,
    });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 1.05), darkIronMat);
    chassis.position.set(0, 0.1, 0.56);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.35, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.12, 1.52);
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 12), goldMat);
    coil1.position.set(0, 0.12, 1.35);
    const coil2 = coil1.clone();
    coil2.position.z = 1.75;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), arcMat);
    orb.position.set(0, 0.12, 2.28);
    malletPivot.add(chassis, barrel, coil1, coil2, orb);
  } else if (activeSpecialWeapon === 'cyber_chainsaw') {
    // 16. اره‌برقی سایبری (Plasma-Toothed Cyber Chainsaw!)
    const plasmaRed = new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xef4444,
      emissiveIntensity: 1.45,
      roughness: 0.16,
    });
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.78), darkIronMat);
    engine.position.set(0, 0.08, 0.48);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 1.78), steelMat);
    bar.position.set(0, 0.06, 1.65);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 1.72), plasmaRed);
    teeth.position.set(0, 0.06, 1.68);
    malletPivot.add(engine, bar, teeth);
  } else if (activeSpecialWeapon === 'storm_axe') {
    const stormGlow = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 1.45,
      roughness: 0.14,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.25), darkIronMat);
    shaft.position.set(0, 0, 1.05);
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.82), steelMat);
    headL.position.set(-0.34, 0, 1.78);
    const headR = headL.clone();
    headR.position.x = 0.34;
    const runeCore = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.18, 0.28), stormGlow);
    runeCore.position.set(0, 0, 1.78);
    malletPivot.add(shaft, headL, headR, runeCore);
  } else if (activeSpecialWeapon === 'venom_crossbow') {
    const venomGlow = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      emissive: 0x16a34a,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.48), darkIronMat);
    stock.position.set(0, 0.06, 0.85);
    const limbs = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.22), goldMat);
    limbs.position.set(0, 0.1, 1.42);
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), venomGlow);
    bolt.position.set(0, 0.2, 1.15);
    malletPivot.add(stock, limbs, bolt);
  } else if (activeSpecialWeapon === 'chrono_blade') {
    const chronoGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.12,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.56), goldMat);
    hilt.position.set(0, 0, 0.35);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.2, 0.18), goldMat);
    guard.position.set(0, 0, 0.64);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 2.25), chronoGlow);
    blade.position.set(0, 0, 1.82);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldMat);
    core.position.set(0, 0, 0.92);
    malletPivot.add(hilt, guard, blade, core);
  } else if (activeSpecialWeapon === 'phoenix_cannon') {
    const phoenixGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xea580c,
      emissiveIntensity: 1.6,
      roughness: 0.14,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.85, 8), goldMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.1, 1.15);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.55), phoenixGlow);
    wingL.position.set(-0.42, 0.14, 1.1);
    wingL.rotation.z = 0.25;
    const wingR = wingL.clone();
    wingR.position.x = 0.42;
    wingR.rotation.z = -0.25;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), phoenixGlow);
    orb.position.set(0, 0.1, 2.15);
    malletPivot.add(barrel, wingL, wingR, orb);
  } else if (activeSpecialWeapon === 'dragon_glaive') {
    const rubyGlow = new THREE.MeshStandardMaterial({
      color: 0xfda4af,
      emissive: 0xdc2626,
      emissiveIntensity: 1.55,
      roughness: 0.14,
    });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.55, 6), goldMat);
    pole.rotation.x = Math.PI / 2;
    pole.position.set(0, 0, 1.15);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 1.26), rubyGlow);
    blade.position.set(0.14, 0, 2.18);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 4), goldMat);
    fang.rotation.x = Math.PI / 2;
    fang.position.set(0, 0, 2.95);
    malletPivot.add(pole, blade, fang);
  } else if (activeSpecialWeapon === 'astral_katana') {
    const astralGlow = new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      emissive: 0x8b5cf6,
      emissiveIntensity: 1.65,
      roughness: 0.1,
    });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.58), darkIronMat);
    hilt.position.set(0, 0, 0.34);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 12), goldMat);
    guard.position.set(0, 0, 0.62);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 2.55), astralGlow);
    blade.position.set(0, 0, 1.92);
    malletPivot.add(hilt, guard, blade);
  } else if (effectiveWeapon === 'mace') {
    // میرقلی / غلام آهنگر — Heavy Spiked Iron Voxel Mace (گرز میخ‌دار / چوگان مذاب!)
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
  } else if (effectiveWeapon === 'rifle') {
    // شاهین — Long Scoped Marksman Rifle!
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.72), woodMat);
    stock.position.set(0, 0.02, 0.3);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.85), darkIronMat);
    barrel.position.set(0, 0.12, 1.45);
    barrel.castShadow = true;
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.58), goldMat);
    scope.position.set(0, 0.28, 0.72);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), malletGlowMat);
    tip.position.set(0, 0.12, 2.38);
    malletPivot.add(stock, barrel, scope, tip);
  } else if (effectiveWeapon === 'staff') {
    // پیر جادوگر — Arcane Crystal Wizard Staff!
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 2.35), woodMat);
    rod.position.set(0, 0, 1.05);
    rod.castShadow = true;
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.22), goldMat);
    cradle.position.set(0, 0, 2.24);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat);
    orb.position.set(0, 0, 2.55);
    malletPivot.add(rod, cradle, orb);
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

  let lastWetness = -1;

  return {
    style,
    team,
    visualKey,
    root,
    bodyGroup,
    upperBody,
    headPivot,
    scarfTail,
    capeHem,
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
    setWetness: (wetness: number) => {
      const clamped = Math.max(0, Math.min(1, wetness));
      if (Math.abs(clamped - lastWetness) < 0.04) return;
      lastWetness = clamped;
      for (const entry of flashMaterials) {
        entry.mat.roughness = THREE.MathUtils.lerp(
          entry.baseRoughness,
          Math.max(0.14, entry.baseRoughness * 0.42),
          clamped
        );
        if (entry.mat instanceof THREE.MeshPhysicalMaterial) {
          entry.mat.clearcoat = THREE.MathUtils.lerp(
            entry.baseClearcoat,
            Math.max(entry.baseClearcoat, 0.92),
            clamped
          );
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
  } else if (kind === 'skeleton') {
    // Wandering Cemetery Skeleton (اسکلت سرگردان) with voxel skull, ribcage, glowing spirit eyes & rusty blade!
    const boneMat = reg(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 }));
    const boneDarkMat = reg(new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.72 }));
    const socketMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const rustSwordMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.55,
      metalness: 0.65,
    });

    // Thin bony legs & feet
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.18), boneMat);
    legL.position.set(-0.22, 0.44, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.22;

    // Pelvis & spine column
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.36), boneDarkMat);
    pelvis.position.set(0, 0.94, 0);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.96, 0.22), boneDarkMat);
    spine.position.set(0, 1.48, -0.04);

    // Sculpted voxel ribcage bars
    const ribs = new THREE.Group();
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.76 - r * 0.06, 0.14, 0.44), boneMat);
      rib.position.set(0, 1.72 - r * 0.24, 0.02);
      rib.castShadow = true;
      ribs.add(rib);
    }

    // Skull with dark eye sockets, glowing emerald soul pupils & bony jaw
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.72), boneMat);
    skull.position.set(0, 2.34, 0.04);
    skull.castShadow = true;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.5), boneDarkMat);
    jaw.position.set(0, 1.94, 0.1);
    const sockL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.08), socketMat);
    sockL.position.set(-0.18, 2.38, 0.4);
    const sockR = sockL.clone();
    sockR.position.x = 0.18;
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), eyeGlow);
    eL.position.set(-0.18, 2.38, 0.42);
    const eR = eL.clone();
    eR.position.x = 0.18;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.08), socketMat);
    nose.position.set(0, 2.2, 0.4);

    // Bony arms + rusty graveyard blade in right hand
    leftArm.position.set(-0.54, 1.78, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.16), boneMat);
    armL.position.y = -0.36;
    armL.castShadow = true;
    leftArm.add(armL);

    rightArm.position.set(0.54, 1.78, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.16), boneMat);
    armR.position.y = -0.36;
    armR.castShadow = true;
    const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.25), rustSwordMat);
    swordBlade.position.set(0, -0.74, 0.56);
    const swordGuard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), boneDarkMat);
    swordGuard.position.set(0, -0.74, 0.04);
    rightArm.add(armR, swordBlade, swordGuard);

    bodyGroup.add(legL, legR, pelvis, spine, ribs, skull, jaw, sockL, sockR, eL, eR, nose, leftArm, rightArm);
  } else if (kind === 'gingerbread') {
    // Festive Candy Land Gingerbread Warrior (غول شیرینی) with icing trim, gumdrops & candy-cane club!
    const cookieMat = reg(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 }));
    const icingMat = reg(new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.42 }));
    const pinkCandy = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0x9f1239,
      emissiveIntensity: 0.25,
      roughness: 0.28,
    });
    const cyanCandy = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.25 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x291508 });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.44), cookieMat);
    legL.position.set(-0.32, 0.36, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.32;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.15, 0.62), cookieMat);
    torso.position.y = 1.28;
    torso.castShadow = true;

    const btn1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.14), pinkCandy);
    btn1.position.set(0, 1.5, 0.34);
    const btn2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.14), cyanCandy);
    btn2.position.set(0, 1.16, 0.34);
    const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.14), pinkCandy);
    bowtie.position.set(0, 1.82, 0.34);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.88, 0.68), cookieMat);
    head.position.set(0, 2.32, 0.04);
    head.castShadow = true;
    const frostCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.22, 0.74), icingMat);
    frostCap.position.set(0, 2.74, 0.04);
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), darkMat);
    eL.position.set(-0.22, 2.38, 0.4);
    const eR = eL.clone();
    eR.position.x = 0.22;
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.08), icingMat);
    smile.position.set(0, 2.1, 0.4);

    leftArm.position.set(-0.78, 1.68, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.88, 0.38), cookieMat);
    armL.position.y = -0.34;
    armL.castShadow = true;
    leftArm.add(armL);

    rightArm.position.set(0.78, 1.68, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.88, 0.38), cookieMat);
    armR.position.y = -0.34;
    armR.castShadow = true;
    // Candy-cane club
    const caneShaft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.32), icingMat);
    caneShaft.position.set(0, -0.72, 0.56);
    const caneStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.46), pinkCandy);
    caneStripe.position.set(0, -0.72, 0.82);
    const caneHook = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.24), pinkCandy);
    caneHook.position.set(0, -0.52, 1.18);
    rightArm.add(armR, caneShaft, caneStripe, caneHook);

    bodyGroup.add(legL, legR, torso, btn1, btn2, bowtie, head, frostCap, eL, eR, smile, leftArm, rightArm);
  } else if (kind === 'sand_golem') {
    // Ancient Desert Sandstone Guardian (نگهبان شن) with golden pharaoh crest & glowing turquoise runes!
    const sandMat = reg(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 }));
    const darkStone = reg(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 }));
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.25,
      metalness: 0.8,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.62), darkStone);
    legL.position.set(-0.44, 0.44, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.44;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.48, 1.16), sandMat);
    chest.position.y = 1.56;
    chest.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.26, 1.24), goldMat);
    collar.position.y = 2.24;
    const coreRune = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 1.22), runeMat);
    coreRune.position.y = 1.58;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.88, 0.92), sandMat);
    head.position.set(0, 2.74, 0.08);
    head.castShadow = true;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.3, 0.84), goldMat);
    crest.position.set(0, 3.16, 0.06);
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), runeMat);
    eL.position.set(-0.22, 2.78, 0.55);
    const eR = eL.clone();
    eR.position.x = 0.22;

    leftArm.position.set(-1.16, 1.98, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.58), sandMat);
    armL.position.y = -0.62;
    armL.castShadow = true;
    const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.64), goldMat);
    bandL.position.y = -1.16;
    leftArm.add(armL, bandL);

    rightArm.position.set(1.16, 1.98, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.48, 0.58), sandMat);
    armR.position.y = -0.62;
    armR.castShadow = true;
    const bandR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.64), goldMat);
    bandR.position.y = -1.16;
    rightArm.add(armR, bandR);

    bodyGroup.add(legL, legR, chest, collar, coreRune, head, crest, eL, eR, leftArm, rightArm);
  } else if (kind === 'storm_golem') {
    // Storm Temple Electric Colossus (گولم آذرخش): dark obsidian armor + bronze trim + glowing cyan arc core!
    const slateMat = reg(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 }));
    const darkArmor = reg(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.72 }));
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.24,
      metalness: 0.85,
    });
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.75,
      roughness: 0.14,
    });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.64), darkArmor);
    legL.position.set(-0.46, 0.45, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.46;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.52, 1.18), slateMat);
    chest.position.y = 1.58;
    chest.castShadow = true;
    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.72), bronzeMat);
    pauldronL.position.set(-1.02, 2.22, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 1.02;
    const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), arcMat);
    reactor.position.set(0, 1.62, 0.46);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.86, 0.9), darkArmor);
    head.position.set(0, 2.76, 0.06);
    head.castShadow = true;
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), bronzeMat);
    hornL.position.set(-0.44, 3.3, 0.04);
    hornL.rotation.z = 0.25;
    const hornR = hornL.clone();
    hornR.position.x = 0.44;
    hornR.rotation.z = -0.25;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.1), arcMat);
    visor.position.set(0, 2.8, 0.52);

    leftArm.position.set(-1.18, 2.0, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.48, 0.6), slateMat);
    armL.position.y = -0.62;
    armL.castShadow = true;
    const coilL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.68), arcMat);
    coilL.position.y = -1.16;
    leftArm.add(armL, coilL);

    rightArm.position.set(1.18, 2.0, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.48, 0.6), slateMat);
    armR.position.y = -0.62;
    armR.castShadow = true;
    const coilR = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.68), arcMat);
    coilR.position.y = -1.16;
    rightArm.add(armR, coilR);

    bodyGroup.add(legL, legR, chest, pauldronL, pauldronR, reactor, head, hornL, hornR, visor, leftArm, rightArm);
  } else if (kind === 'war_soldier') {
    // World War Frontline Armored Trooper (سرباز خط مقدم): steel helmet, olive camo vest, tactical rifle & pack!
    const oliveMat = reg(new THREE.MeshStandardMaterial({ color: 0x4d5d3b, roughness: 0.72, metalness: 0.16 }));
    const khakiMat = reg(new THREE.MeshStandardMaterial({ color: 0x787158, roughness: 0.78, metalness: 0.12 }));
    const helmetMat = reg(new THREE.MeshStandardMaterial({ color: 0x36412b, roughness: 0.36, metalness: 0.62 }));
    const bootMat = reg(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.65, metalness: 0.25 }));
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.3, metalness: 0.85 });
    const goggleGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.44), khakiMat);
    legL.position.set(-0.28, 0.39, 0);
    legL.castShadow = true;
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.52), bootMat);
    bootL.position.set(-0.28, 0.14, 0.04);
    const legR = legL.clone();
    legR.position.x = 0.28;
    const bootR = bootL.clone();
    bootR.position.x = 0.28;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.08, 0.72), oliveMat);
    chest.position.y = 1.32;
    chest.castShadow = true;
    const vest = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 0.8), bootMat);
    vest.position.y = 1.34;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.84, 0.42), khakiMat);
    pack.position.set(0, 1.36, -0.52);
    pack.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.76), khakiMat);
    head.position.set(0, 2.22, 0);
    head.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.94), helmetMat);
    helmet.position.set(0, 2.54, 0);
    helmet.castShadow = true;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 1.02), helmetMat);
    brim.position.set(0, 2.36, 0.04);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.12), goggleGlow);
    visor.position.set(0, 2.24, 0.41);

    leftArm.position.set(-0.78, 1.66, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.98, 0.38), oliveMat);
    armL.position.y = -0.38;
    armL.castShadow = true;
    leftArm.add(armL);

    rightArm.position.set(0.78, 1.66, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.98, 0.38), oliveMat);
    armR.position.y = -0.38;
    armR.castShadow = true;
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.38), gunMetal);
    rifle.position.set(0, -0.68, 0.52);
    rightArm.add(armR, rifle);

    bodyGroup.add(legL, bootL, legR, bootR, chest, vest, pack, head, helmet, brim, visor, leftArm, rightArm);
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
      : kind === 'sand_golem' || kind === 'storm_golem'
        ? 4.05
        : kind === 'demon'
          ? 3.7
          : kind === 'snowman' || kind === 'gingerbread'
            ? 3.55
            : kind === 'skeleton' || kind === 'war_soldier'
              ? 3.35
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
    if (realm === 'candy_land') {
      // Giant Swirled Candy-Cane Lollipop Tree!
      const stickMat = new THREE.MeshStandardMaterial({ color: 0xfff5fa, roughness: 0.4 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 });
      const candyMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0x831843,
        emissiveIntensity: 0.18,
        roughness: 0.25,
      });
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 });

      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.1, 0.48), stickMat);
      trunk.position.y = 1.05;
      trunk.castShadow = true;
      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.54), stripeMat);
      stripe1.position.y = 0.72;
      const stripe2 = stripe1.clone();
      stripe2.position.y = 1.42;

      const popBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.88), candyMat);
      popBody.position.y = 3.05;
      popBody.castShadow = true;
      const swirl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 0.96), creamMat);
      swirl.position.y = 3.05;
      const centerDot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 1.04), stripeMat);
      centerDot.position.y = 3.05;
      group.add(trunk, stripe1, stripe2, popBody, swirl, centerDot);
    } else if (realm === 'graveyard') {
      // Haunted Twisted Dead Cemetery Tree with eerie glowing mist moss!
      const deadBark = new THREE.MeshStandardMaterial({
        map: textures.pineBark,
        color: 0x334155,
        roughness: 0.92,
      });
      const ghostMoss = new THREE.MeshStandardMaterial({
        color: 0x7e22ce,
        emissive: 0x581c87,
        emissiveIntensity: 0.48,
        roughness: 0.6,
      });
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.6, 0.68), deadBark);
      trunk.position.y = 1.3;
      trunk.castShadow = true;
      const branchL = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.34, 0.34), deadBark);
      branchL.position.set(-0.85, 2.55, 0.12);
      branchL.rotation.z = 0.42;
      branchL.castShadow = true;
      const branchR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.32), deadBark);
      branchR.position.set(0.78, 2.85, -0.1);
      branchR.rotation.z = -0.38;
      branchR.castShadow = true;
      const moss1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), ghostMoss);
      moss1.position.set(-1.35, 2.75, 0.12);
      const moss2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.85), ghostMoss);
      moss2.position.set(1.25, 3.05, -0.1);
      group.add(trunk, branchL, branchR, moss1, moss2);
    } else if (realm === 'desert') {
      // Desert Saguaro Voxel Cactus with sunny blossom!
      const cactusMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
      const blossomMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      });
      const mainStem = new THREE.Mesh(new THREE.BoxGeometry(0.82, 3.4, 0.82), cactusMat);
      mainStem.position.y = 1.7;
      mainStem.castShadow = true;
      const armLBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.52), cactusMat);
      armLBase.position.set(-0.76, 1.75, 0);
      const armLUp = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.25, 0.52), cactusMat);
      armLUp.position.set(-1.05, 2.38, 0);
      armLUp.castShadow = true;
      const armRBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.5), cactusMat);
      armRBase.position.set(0.74, 2.05, 0);
      const armRUp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.5), cactusMat);
      armRUp.position.set(1.02, 2.6, 0);
      armRUp.castShadow = true;
      const flower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), blossomMat);
      flower.position.y = 3.56;
      group.add(mainStem, armLBase, armLUp, armRBase, armRUp, flower);
    } else if (realm === 'storm_temple') {
      // Storm Temple Conductive Crystal-Pillar Tree (درخت کریستال آذرخش)
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.55 });
      const goldBand = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.26, metalness: 0.85 });
      const stormCrystal = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.05,
        roughness: 0.16,
        metalness: 0.4,
      });
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.2, 0.72), pillarMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.92), goldBand);
      band1.position.y = 1.5;
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.78, 1.85), stormCrystal);
      c1.position.y = 2.4;
      c1.rotation.y = Math.PI / 4;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.72, 1.25), stormCrystal);
      c2.position.y = 3.16;
      c2.castShadow = true;
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), goldBand);
      tip.position.y = 3.92;
      group.add(trunk, band1, c1, c2, tip);
    } else if (realm === 'world_war') {
      // World War Frontline Sandbagged Timber Barricade & Charred Stump Cover
      const bagMat = new THREE.MeshStandardMaterial({ color: 0xa89f81, roughness: 0.88, metalness: 0.05 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.86 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.72 });
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 1.55), woodMat);
      crate.position.y = 0.68;
      crate.castShadow = true;
      crate.receiveShadow = true;
      const bag1 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.46, 0.68), bagMat);
      bag1.position.set(0, 0.23, 0.88);
      bag1.castShadow = true;
      const bag2 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.44, 0.62), bagMat);
      bag2.position.set(0, 0.66, 0.82);
      bag2.castShadow = true;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.55, 0.28), woodMat);
      post.position.set(-0.55, 1.28, -0.45);
      post.rotation.z = 0.14;
      post.castShadow = true;
      const wire = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 12), steelMat);
      wire.position.set(0.2, 1.65, 0.1);
      wire.rotation.set(0.4, 0.6, 0.2);
      group.add(crate, bag1, bag2, post, wire);
    } else {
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
    }
  } else if (kind === 'iron') {
    const rockColor =
      realm === 'volcano'
        ? 0x57534e
        : realm === 'candy_land'
          ? 0x5b233f
          : realm === 'graveyard'
            ? 0x334155
            : realm === 'desert'
              ? 0xd97706
              : realm === 'storm_temple'
                ? 0x1e293b
                : realm === 'citadel'
                  ? 0x94a3b8
                  : 0xffffff;
    const oreColor =
      realm === 'volcano'
        ? 0xfdba74
        : realm === 'candy_land'
          ? 0xf472b6
          : realm === 'graveyard'
            ? 0x34d399
            : realm === 'desert'
              ? 0xfde047
              : realm === 'storm_temple'
                ? 0x38bdf8
                : 0xe2e8f0;
    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.ironRock,
      color: rockColor,
      roughness: 0.72,
      metalness: 0.32,
    });
    const oreMat = new THREE.MeshStandardMaterial({
      color: oreColor,
      emissive:
        realm === 'volcano'
          ? 0xc2410c
          : realm === 'graveyard'
            ? 0x059669
            : realm === 'candy_land'
              ? 0xbe185d
              : realm === 'storm_temple'
                ? 0x0284c7
                : 0x000000,
      emissiveIntensity:
        realm === 'volcano' || realm === 'graveyard' || realm === 'candy_land' || realm === 'storm_temple'
          ? 0.45
          : 0,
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
      color:
        realm === 'volcano'
          ? 0x44403c
          : realm === 'crystal_forest'
            ? 0x6d28d9
            : realm === 'candy_land'
              ? 0xf472b6
              : realm === 'graveyard'
                ? 0x1e293b
                : realm === 'desert'
                  ? 0xb45309
                  : 0x38bdf8,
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
          : realm === 'candy_land'
            ? 0xf9a8d4
            : realm === 'graveyard'
              ? 0x334155
              : realm === 'desert'
                ? 0xd97706
                : realm === 'storm_temple'
                  ? 0x1e293b
                  : realm === 'world_war'
                    ? 0x4d5d3b
                    : 0x3b82c4;
  const glowCol =
    realm === 'volcano'
      ? 0xf97316
      : realm === 'crystal_forest'
        ? 0xfacc15
        : realm === 'citadel'
          ? 0xfbbf24
          : realm === 'candy_land'
            ? 0x38bdf8
            : realm === 'graveyard'
              ? 0x34d399
              : realm === 'desert'
                ? 0xfde047
                : realm === 'storm_temple'
                  ? 0x22d3ee
                  : realm === 'world_war'
                    ? 0xf97316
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
 * Realm Environmental Hazards & Traps (Volcano Mines, Flowing Lava River, Forest Swamp, Graveyard Cursed Graves, Candy Caramel, Desert Quicksand)
 */
export function createTrapVoxelModel(kind: TrapKind, radius = 2.35): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'grave') {
    // Cursed Grave-Shaped Trap (تله قبر نفرین‌شده): stone curb + dirt mound + carved headstone + skeletal hands!
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.96 });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 });

    // Rectangular grave stone border & freshly dug dark cemetery dirt mound
    const curb = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 3.15), stoneDarkMat);
    curb.position.y = 0.11;
    curb.receiveShadow = true;

    const dirt = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.34, 2.58), dirtMat);
    dirt.position.set(0, 0.18, 0.18);
    dirt.receiveShadow = true;

    // Carved stepped voxel headstone at the north end of the grave
    const headBase = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 0.52), stoneMat);
    headBase.position.set(0, 0.36, -1.24);
    headBase.castShadow = true;

    const headSlab = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.32, 0.34), stoneMat);
    headSlab.position.set(0, 1.12, -1.24);
    headSlab.castShadow = true;

    const headCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.34), stoneMat);
    headCap.position.set(0, 1.9, -1.24);
    headCap.castShadow = true;

    // Glowing cursed epitaph rune on headstone
    const runeCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.38), runeMat);
    runeCrossV.position.set(0, 1.18, -1.24);
    const runeCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.38), runeMat);
    runeCrossH.position.set(0, 1.32, -1.24);

    // Rising Skeletal Trap Hands emerging from the grave dirt (animated via trapCore!)
    const hands = new THREE.Group();
    hands.name = 'trapCore';
    hands.position.set(0, 0.34, 0.22);
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), boneMat);
    handL.position.set(-0.38, 0.32, 0.15);
    handL.rotation.z = 0.2;
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.76, 0.22), boneMat);
    handR.position.set(0.38, 0.34, -0.15);
    handR.rotation.z = -0.22;
    const soulOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), runeMat);
    soulOrb.position.set(0, 0.62, 0);
    hands.add(handL, handR, soulOrb);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.35, radius, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.04;
    ring.name = 'trapRing';

    group.add(curb, dirt, headBase, headSlab, headCap, runeCrossV, runeCrossH, hands, ring);
    return group;
  }

  if (kind === 'swamp') {
    // Natural Forest Murky Bubbling Swamp Pool (مرداب جنگل طبیعی)
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x3b2f1c, roughness: 0.95 });
    const marshMat = new THREE.MeshStandardMaterial({
      color: 0x1e4620,
      emissive: 0x14532d,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.15,
    });
    const lilyMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 });
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });

    const bank = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.04, radius * 1.08, 0.1, 18), mudMat);
    bank.position.y = 0.03;
    bank.receiveShadow = true;

    const water = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.93, radius * 0.95, 0.12, 18), marshMat);
    water.position.y = 0.05;

    // Floating pixel lily pads & flower
    const pad1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.95), lilyMat);
    pad1.position.set(radius * 0.38, 0.14, -radius * 0.28);
    pad1.rotation.y = 0.5;
    const lotus = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.32), flowerMat);
    lotus.position.set(radius * 0.38, 0.24, -radius * 0.28);

    const pad2 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.78), lilyMat);
    pad2.position.set(-radius * 0.44, 0.14, radius * 0.32);
    pad2.rotation.y = -0.35;

    // Marsh reeds along rim
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85 });
    const reed1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), reedMat);
    reed1.position.set(-radius * 0.82, 0.58, -radius * 0.25);
    const reed2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), reedMat);
    reed2.position.set(-radius * 0.72, 0.46, -radius * 0.42);

    // Rising toxic swamp bubbles animated via trapCore!
    const bubbles = new THREE.Group();
    bubbles.name = 'trapCore';
    const bCoords = [
      [0, 0.18, 0],
      [-0.9, 0.16, -0.7],
      [0.85, 0.17, 0.8],
      [-0.4, 0.16, 1.1],
    ];
    bCoords.forEach(([bx, by, bz], idx) => {
      const sz = idx === 0 ? 0.38 : 0.24;
      const b = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), bubbleMat);
      b.position.set(bx, by, bz);
      bubbles.add(b);
    });

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.92, radius * 1.02, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x84cc16,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.12;
    ring.name = 'trapRing';

    group.add(bank, water, pad1, lotus, pad2, reed1, reed2, bubbles, ring);
    return group;
  }

  if (kind === 'lava_river') {
    // Flowing Volcanic Molten Lava River Segment (رود آتشفشانی جهنم)
    const crustMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.88 });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.55,
      roughness: 0.22,
    });
    const hotCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    });

    const crust = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.06, radius * 1.1, 0.12, 16), crustMat);
    crust.position.y = 0.04;

    const magma = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.96, 0.14, 16), lavaMat);
    magma.position.y = 0.06;

    const core = new THREE.Group();
    core.name = 'trapCore';
    const hotStream = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.58, 0.16, 12), hotCoreMat);
    hotStream.position.y = 0.08;
    const ember1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.45), hotCoreMat);
    ember1.position.set(radius * 0.3, 0.16, -radius * 0.2);
    const ember2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.36), hotCoreMat);
    ember2.position.set(-radius * 0.32, 0.16, radius * 0.25);
    core.add(hotStream, ember1, ember2);

    // Jagged basalt river bank rocks
    const rock1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.65), crustMat);
    rock1.position.set(radius * 0.88, 0.22, 0.3);
    rock1.rotation.y = 0.4;
    const rock2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.6), crustMat);
    rock2.position.set(-radius * 0.86, 0.19, -0.35);
    rock2.rotation.y = -0.5;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.88, radius * 1.0, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.14;
    ring.name = 'trapRing';

    group.add(crust, magma, core, rock1, rock2, ring);
    return group;
  }

  if (kind === 'caramel') {
    // Sticky Golden Caramel Pool in Candy Land (تله کارامل چسبناک)
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.35 });
    const caramelMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.32,
      roughness: 0.14,
      metalness: 0.12,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.22 });

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 1.05, 0.08, 18), rimMat);
    rim.position.y = 0.03;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.96, 0.11, 18), caramelMat);
    pool.position.y = 0.05;

    const core = new THREE.Group();
    core.name = 'trapCore';
    const swirl1 = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.72, 0.08, 0.38), creamMat);
    swirl1.position.y = 0.12;
    const swirl2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, radius * 0.72), creamMat);
    swirl2.position.y = 0.12;
    core.add(swirl1, swirl2);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.88, radius * 0.98, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.12;
    ring.name = 'trapRing';

    group.add(rim, pool, core, ring);
    return group;
  }

  if (kind === 'quicksand') {
    // Swirling Ancient Desert Quicksand Pit (شن روان صحرا)
    const outerSand = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 });
    const midSand = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.95 });
    const deepSand = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.98 });

    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.04, 0.09, 18), outerSand);
    tier1.position.y = 0.03;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.68, radius * 0.72, 0.11, 16), midSand);
    tier2.position.y = 0.04;
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.36, 0.13, 14), deepSand);
    pit.position.y = 0.05;

    const core = new THREE.Group();
    core.name = 'trapCore';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.62, 0.08, 0.24), outerSand);
      bar.position.set(Math.cos(a) * radius * 0.44, 0.12, Math.sin(a) * radius * 0.44);
      bar.rotation.y = a + 0.55;
      core.add(bar);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.85, radius * 0.98, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.12;
    ring.name = 'trapRing';

    group.add(tier1, tier2, pit, core, ring);
    return group;
  }

  if (kind === 'lightning_coil') {
    // Crackling Storm Temple Tesla Lightning Coil Trap (ستون آذرخش تسلا)
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.68 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.88 });
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.75,
      roughness: 0.14,
    });

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.24, 8), baseMat);
    ped.position.y = 0.12;
    ped.castShadow = true;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.45, 8), baseMat);
    spire.position.y = 0.92;
    spire.castShadow = true;
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 6, 16).rotateX(Math.PI / 2), copperMat);
    coil1.position.y = 0.72;
    const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.07, 6, 16).rotateX(Math.PI / 2), copperMat);
    coil2.position.y = 1.15;

    const core = new THREE.Group();
    core.name = 'trapCore';
    core.position.y = 1.85;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), arcMat);
    const sparkRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 16), arcMat);
    core.add(orb, sparkRing);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.32, radius, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.05;
    ring.name = 'trapRing';

    group.add(ped, spire, coil1, coil2, core, ring);
    return group;
  }

  if (kind === 'mortar_mine') {
    // World War Frontline Artillery Sensor Mine (تله خمپاره خط مقدم)
    const oliveSteel = new THREE.MeshStandardMaterial({ color: 0x3f4f32, roughness: 0.42, metalness: 0.68 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.82 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.65,
      roughness: 0.18,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.24, 12), oliveSteel);
    base.position.y = 0.12;
    base.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.16, 10), darkMetal);
    cap.position.y = 0.28;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 6), darkMetal);
    antenna.position.set(0, 0.72, 0);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), beaconMat);
    core.position.y = 1.22;
    core.name = 'trapCore';
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.3, radius, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.position.y = 0.05;
    ring.name = 'trapRing';
    group.add(base, cap, antenna, core, ring);
    return group;
  }

  // Default: Explosive Volcano Magma Mine (تله انفجاری آتشفشانی)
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

export function createVolcanoTrapModel(): THREE.Group {
  return createTrapVoxelModel('volcano_mine', 2.35);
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

  if (hookKind === 'frost_hook') {
    // قلاب یخی — Crystalline Frost Trident Spear!
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.25,
      roughness: 0.12,
      metalness: 0.45,
    });
    const center = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 5), iceMat);
    center.rotation.x = Math.PI / 2;
    center.position.z = 0.25;
    const barbL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.72), iceMat);
    barbL.position.set(-0.32, 0, -0.05);
    barbL.rotation.y = 0.48;
    const barbR = barbL.clone();
    barbR.position.x = 0.32;
    barbR.rotation.y = -0.48;
    g.add(center, barbL, barbR);
    g.userData.spinPart = center;
    return g;
  }

  if (hookKind === 'venom_hook') {
    // قلاب سمی — Glowing Acid-Green Scorpion Stinger Claw!
    const venomMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x4d7c0f,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const darkChitin = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.85), darkChitin);
    const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 5), venomMat);
    fangL.rotation.x = Math.PI / 2;
    fangL.position.set(-0.28, 0, 0.48);
    const fangR = fangL.clone();
    fangR.position.x = 0.28;
    const sac = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), venomMat);
    sac.position.set(0, 0.18, 0.05);
    g.add(body, fangL, fangR, sac);
    g.userData.spinPart = sac;
    return g;
  }

  if (hookKind === 'vortex_hook') {
    // قلاب گردابی — Gravity Black-Hole Singularity Orb!
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      emissive: 0x6366f1,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x8b5cf6,
      emissiveIntensity: 1.35,
    });
    const spinner = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), coreMat);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 6, 16), ringMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 16), ringMat);
    r2.rotation.y = Math.PI / 2;
    spinner.add(orb, r1, r2);
    g.add(spinner);
    g.userData.spinPart = spinner;
    return g;
  }

  if (hookKind === 'gravity_hook') {
    // قلاب جاذبه — Dense Black-Hole Singularity Core + Triple Orbital Gravity Prongs!
    const holeMat = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      emissive: 0x4f46e5,
      emissiveIntensity: 1.55,
      roughness: 0.08,
    });
    const prongMat = new THREE.MeshStandardMaterial({
      color: 0xa5b4fc,
      emissive: 0x6366f1,
      emissiveIntensity: 1.25,
      metalness: 0.85,
      roughness: 0.18,
    });
    const spinner = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), holeMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 6, 18), prongMat);
    spinner.add(core, ring);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), prongMat);
      p.position.set(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.3);
      p.rotation.x = Math.PI / 2;
      spinner.add(p);
    }
    g.add(spinner);
    g.userData.spinPart = spinner;
    return g;
  }

  if (hookKind === 'solar_hook') {
    // قلاب خورشیدی — Blazing Radiant Sun Trident + Spinning Solar Halo!
    const sunMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.55,
      roughness: 0.12,
    });
    const goldBody = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.16 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.95, 6), goldBody);
    shaft.rotation.x = Math.PI / 2;
    const spear = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 5), sunMat);
    spear.rotation.x = Math.PI / 2;
    spear.position.z = 0.62;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 6, 16), sunMat);
    halo.position.z = 0.18;
    g.add(shaft, spear, halo);
    g.userData.spinPart = halo;
    return g;
  }

  if (hookKind === 'phantom_hook') {
    // قلاب شبح — Spectral Teal Crescent Ghost Claw!
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x99f6e4,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.45,
      roughness: 0.14,
      transparent: true,
      opacity: 0.92,
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.3 });
    const hub = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), darkMetal);
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.1, 6, 14, Math.PI * 1.35), ghostMat);
    crescent.rotation.x = Math.PI / 2;
    crescent.rotation.z = -Math.PI * 0.18;
    crescent.position.z = 0.28;
    g.add(hub, crescent);
    g.userData.spinPart = crescent;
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
  if (kind === 'sniper_beam') {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 2.45),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 2.65),
      new THREE.MeshBasicMaterial({ color: 0xecfdf5 })
    );
    g.add(beam, core);
    return g;
  }
  if (kind === 'shotgun_pellet') {
    const pellet = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.56),
      new THREE.MeshBasicMaterial({ color: 0xfb923c })
    );
    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    tip.position.z = 0.25;
    g.add(pellet, tip);
    return g;
  }
  if (kind === 'rpg_rocket') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 })
    );
    body.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.52, 6),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.92;
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.48),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    glow.position.z = -0.82;
    g.add(body, tip, glow);
    return g;
  }
  if (kind === 'magma_ball') {
    const core = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.58, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    const crust = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.76, 0),
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xf97316,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.8,
      })
    );
    g.add(core, crust);
    return g;
  }
  if (kind === 'arcane_bolt') {
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.08, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    g.add(orb, ring);
    return g;
  }
  return createBulletModel(team);
}

export interface CompanionPetRig {
  root: THREE.Group;
  petId: PetId;
  flying: boolean;
  body: THREE.Group;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  tail?: THREE.Object3D;
  glowMat: THREE.MeshStandardMaterial;
}

export function createCompanionPetModel(petId: PetId): CompanionPetRig {
  const preset = getPetPreset(petId);
  const primaryCol = new THREE.Color(preset?.primaryHex ?? '#94a3b8');
  const secondaryCol = new THREE.Color(preset?.secondaryHex ?? '#f8fafc');
  const accentCol = new THREE.Color(preset?.accentHex ?? '#38bdf8');
  const species = preset?.species ?? 'dog';
  const flying = preset?.flying ?? false;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const mainMat = new THREE.MeshStandardMaterial({
    color: primaryCol,
    roughness: 0.55,
    metalness: 0.12,
  });
  const subMat = new THREE.MeshStandardMaterial({
    color: secondaryCol,
    roughness: 0.62,
    metalness: 0.08,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.2,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const glowEyeMat = new THREE.MeshBasicMaterial({ color: accentCol });

  let wingL: THREE.Object3D | undefined;
  let wingR: THREE.Object3D | undefined;
  let tail: THREE.Object3D | undefined;

  if (species === 'dog' || species === 'cat') {
    const isCat = species === 'cat';
    const isHell = petId === 'hell_hound';
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(isCat ? 0.42 : 0.48, 0.36, isCat ? 0.66 : 0.72),
      mainMat
    );
    torso.position.set(0, 0.38, 0);
    torso.castShadow = true;

    const belly = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.52),
      subMat
    );
    belly.position.set(0, 0.26, 0.02);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.4, 0.42),
      mainMat
    );
    head.position.set(0, 0.66, 0.34);
    head.castShadow = true;

    const snout = new THREE.Mesh(
      new THREE.BoxGeometry(isCat ? 0.22 : 0.26, 0.18, isCat ? 0.14 : 0.24),
      subMat
    );
    snout.position.set(0, 0.58, isCat ? 0.56 : 0.62);

    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.08, 0.08),
      isHell ? glowMat : eyeMat
    );
    nose.position.set(0, 0.63, isCat ? 0.64 : 0.74);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), isCat || isHell ? glowEyeMat : eyeMat);
    eyeL.position.set(-0.12, 0.72, 0.56);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), isCat || isHell ? glowEyeMat : eyeMat);
    eyeR.position.set(0.12, 0.72, 0.56);

    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.12, isCat ? 0.2 : 0.18, 0.12), isHell ? glowMat : subMat);
    earL.position.set(-0.16, 0.92, 0.32);
    const earR = new THREE.Mesh(new THREE.BoxGeometry(0.12, isCat ? 0.2 : 0.18, 0.12), isHell ? glowMat : subMat);
    earR.position.set(0.16, 0.92, 0.32);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.14), glowMat);
    collar.position.set(0, 0.52, 0.24);

    // 4 tiny paws
    const pawCoords: Array<[number, number]> = [
      [-0.16, 0.22],
      [0.16, 0.22],
      [-0.16, -0.22],
      [0.16, -0.22],
    ];
    for (const [px, pz] of pawCoords) {
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.13), isHell ? glowMat : subMat);
      paw.position.set(px, 0.12, pz);
      body.add(paw);
    }

    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.46, -0.36);
    const tailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, isCat ? 0.42 : 0.28, 0.12),
      isCat || isHell ? glowMat : subMat
    );
    tailMesh.position.set(0, isCat ? 0.18 : 0.1, -0.06);
    tailMesh.rotation.x = -0.45;
    tailGroup.add(tailMesh);
    tail = tailGroup;

    body.add(torso, belly, head, snout, nose, eyeL, eyeR, earL, earR, collar, tailGroup);
  } else if (species === 'bird') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.5), mainMat);
    torso.position.set(0, 0.3, 0);
    torso.castShadow = true;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.16), subMat);
    chest.position.set(0, 0.28, 0.24);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.36), mainMat);
    head.position.set(0, 0.62, 0.12);
    head.castShadow = true;

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), glowMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.58, 0.38);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), glowEyeMat);
    eyeL.position.set(-0.12, 0.66, 0.3);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), glowEyeMat);
    eyeR.position.set(0.12, 0.66, 0.3);

    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.22), glowMat);
    crest.position.set(0, 0.84, 0.06);

    const wLGroup = new THREE.Group();
    wLGroup.position.set(-0.22, 0.4, 0);
    const wLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.34), subMat);
    wLMesh.position.set(-0.28, 0, 0);
    const wLTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.28), glowMat);
    wLTip.position.set(-0.56, 0, -0.02);
    wLGroup.add(wLMesh, wLTip);
    wingL = wLGroup;

    const wRGroup = new THREE.Group();
    wRGroup.position.set(0.22, 0.4, 0);
    const wRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.34), subMat);
    wRMesh.position.set(0.28, 0, 0);
    const wRTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.28), glowMat);
    wRTip.position.set(0.56, 0, -0.02);
    wRGroup.add(wRMesh, wRTip);
    wingR = wRGroup;

    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.26, -0.26);
    const tailFeather = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.34), glowMat);
    tailFeather.position.set(0, 0, -0.16);
    tailGroup.add(tailFeather);
    tail = tailGroup;

    body.add(torso, chest, head, beak, eyeL, eyeR, crest, wLGroup, wRGroup, tailGroup);
  } else {
    // Mini Baby Dragon (ice_dragon / fire_dragon)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.68), mainMat);
    torso.position.set(0, 0.35, 0);
    torso.castShadow = true;

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.56), subMat);
    belly.position.set(0, 0.2, 0.02);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), mainMat);
    neck.position.set(0, 0.56, 0.28);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.44), mainMat);
    head.position.set(0, 0.74, 0.42);
    head.castShadow = true;

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.22), subMat);
    snout.position.set(0, 0.68, 0.7);

    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), glowMat);
    hornL.position.set(-0.14, 0.96, 0.34);
    hornL.rotation.x = -0.35;
    const hornR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), glowMat);
    hornR.position.set(0.14, 0.96, 0.34);
    hornR.rotation.x = -0.35;

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), glowEyeMat);
    eyeL.position.set(-0.14, 0.78, 0.64);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), glowEyeMat);
    eyeR.position.set(0.14, 0.78, 0.64);

    const wLGroup = new THREE.Group();
    wLGroup.position.set(-0.24, 0.48, 0.04);
    const wLMembrane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.44), glowMat);
    wLMembrane.position.set(-0.34, 0, -0.06);
    wLGroup.add(wLMembrane);
    wingL = wLGroup;

    const wRGroup = new THREE.Group();
    wRGroup.position.set(0.24, 0.48, 0.04);
    const wRMembrane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.44), glowMat);
    wRMembrane.position.set(0.34, 0, -0.06);
    wRGroup.add(wRMembrane);
    wingR = wRGroup;

    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.32, -0.34);
    const tailSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.42), mainMat);
    tailSeg1.position.set(0, 0, -0.2);
    const tailTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
    tailTip.position.set(0, 0.04, -0.45);
    tailGroup.add(tailSeg1, tailTip);
    tail = tailGroup;

    body.add(torso, belly, neck, head, snout, hornL, hornR, eyeL, eyeR, wLGroup, wRGroup, tailGroup);
  }

  // Keep companion adorably small beside the hero!
  root.scale.setScalar(0.88);
  return { root, petId, flying, body, wingL, wingR, tail, glowMat };
}

export function createPetBoltModel(petId?: PetId): THREE.Group {
  const preset = getPetPreset(petId);
  const col = new THREE.Color(preset?.accentHex ?? '#fbbf24');
  const sec = new THREE.Color(preset?.primaryHex ?? '#f97316');
  const g = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color: col })
  );
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.36, 0.56),
    new THREE.MeshStandardMaterial({
      color: sec,
      emissive: col,
      emissiveIntensity: 1.25,
      transparent: true,
      opacity: 0.78,
    })
  );
  g.add(core, shell);
  return g;
}

/**
 * Standalone 3D Special Weapon Preview Model for Shop Showcase Menu
 */
export function createSpecialWeaponModel(weaponId: SpecialWeaponId): THREE.Group {
  const root = new THREE.Group();
  const pivot = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.84 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.62, metalness: 0.1 });

  if (weaponId === 'thunder_hammer') {
    const thunderGlow = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.25, roughness: 0.16, metalness: 0.6 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.05), darkIronMat);
    shaft.position.set(0, 0, -0.2);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 1.12), steelMat);
    head.position.set(0, 0, 0.95);
    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 0.44), thunderGlow);
    runeBand.position.set(0, 0, 0.95);
    const capF = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.6, 0.14), goldMat);
    capF.position.set(0, 0, 1.54);
    const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.24), goldMat);
    pommel.position.set(0, 0, -1.25);
    pivot.add(shaft, head, runeBand, capF, pommel);
  } else if (weaponId === 'plasma_katana') {
    const plasmaMat = new THREE.MeshStandardMaterial({ color: 0xf5d0fe, emissive: 0xd946ef, emissiveIntensity: 1.3, roughness: 0.12, metalness: 0.5 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.62), darkIronMat);
    hilt.position.set(0, 0, -1.15);
    const tsuba = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.12), goldMat);
    tsuba.position.set(0, 0, -0.82);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 2.34), darkIronMat);
    spine.position.set(-0.04, 0, 0.36);
    const plasmaEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 2.4), plasmaMat);
    plasmaEdge.position.set(0.06, 0, 0.38);
    pivot.add(hilt, tsuba, spine, plasmaEdge);
  } else if (weaponId === 'dragon_flamethrower') {
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, emissive: 0xf97316, emissiveIntensity: 1.3, roughness: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 1.3), darkIronMat);
    body.position.set(0, 0.08, -0.15);
    const fuelTank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.62), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.55 }));
    fuelTank.position.set(0, -0.24, -0.18);
    const dragonNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.56), goldMat);
    dragonNozzle.position.set(0, 0.1, 0.72);
    const pilotFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), flameMat);
    pilotFlame.position.set(0, 0.1, 1.15);
    pivot.add(body, fuelTank, dragonNozzle, pilotFlame);
  } else if (weaponId === 'vampire_scythe') {
    const bloodGlow = new THREE.MeshStandardMaterial({ color: 0xfda4af, emissive: 0xe11d48, emissiveIntensity: 1.2, roughness: 0.18 });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.55), darkIronMat);
    pole.position.set(0.2, 0, -0.1);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), goldMat);
    collar.position.set(0.2, 0, 1.12);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.13, 0.38), steelMat);
    blade1.position.set(-0.36, 0, 1.22);
    blade1.rotation.y = 0.22;
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.11, 0.3), bloodGlow);
    blade2.position.set(-0.92, 0, 0.92);
    blade2.rotation.y = 0.85;
    pivot.add(pole, collar, blade1, blade2);
  } else if (weaponId === 'frost_minigun') {
    const cryoGlow = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x06b6d4, emissiveIntensity: 1.15, roughness: 0.16 });
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.76), darkIronMat);
    receiver.position.set(0, 0.04, -0.45);
    const drum = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.38), cryoGlow);
    drum.position.set(0, -0.28, -0.4);
    const offsets: Array<[number, number]> = [[0, 0.14], [-0.13, -0.07], [0.13, -0.07]];
    for (const [ox, oy] of offsets) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.45), steelMat);
      b.position.set(ox, 0.06 + oy, 0.48);
      pivot.add(b);
    }
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.16), cryoGlow);
    clamp.position.set(0, 0.06, 0.88);
    pivot.add(receiver, drum, clamp);
  } else if (weaponId === 'hell_shotgun') {
    const magmaGlow = new THREE.MeshStandardMaterial({ color: 0xfdba74, emissive: 0xea580c, emissiveIntensity: 1.35, roughness: 0.18 });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.68), woodMat);
    stock.position.set(0, -0.04, -0.68);
    const barrelL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.52), darkIronMat);
    barrelL.position.set(-0.11, 0.12, 0.24);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.11;
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), magmaGlow);
    muzzle.position.set(0, 0.12, 0.98);
    pivot.add(stock, barrelL, barrelR, muzzle);
  } else if (weaponId === 'laser_sniper') {
    const laserMat = new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 1.4, roughness: 0.14 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.94), darkIronMat);
    body.position.set(0, 0.04, -0.68);
    const longBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 2.02), steelMat);
    longBarrel.position.set(0, 0.12, 0.56);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 1.9), laserMat);
    rail.position.set(0, 0.12, 0.56);
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.66), laserMat);
    scope.position.set(0, 0.32, -0.46);
    pivot.add(body, longBarrel, rail, scope);
  } else if (weaponId === 'plasma_rpg') {
    const rpgCore = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.35, roughness: 0.18 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.25, 10), darkIronMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.06, -0.15);
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.68, 8), rpgCore);
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.06, 1.24);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.22), goldMat);
    band.position.set(0, 0.06, 0.42);
    pivot.add(tube, warhead, band);
  } else if (weaponId === 'inferno_blade') {
    const lavaEdge = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf97316, emissiveIntensity: 1.45, roughness: 0.16 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.62), darkIronMat);
    hilt.position.set(0, 0, -1.15);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.2), goldMat);
    guard.position.set(0, 0, -0.8);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 2.28), darkIronMat);
    blade.position.set(0, 0, 0.4);
    const flameCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 2.18), lavaEdge);
    flameCore.position.set(0, 0, 0.44);
    pivot.add(hilt, guard, blade, flameCore);
  } else if (weaponId === 'frostbite_claymore') {
    const iceBlade = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 1.25, roughness: 0.12, metalness: 0.45 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.64), steelMat);
    hilt.position.set(0, 0, -1.32);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.22), iceBlade);
    guard.position.set(0, 0, -0.96);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 2.28), iceBlade);
    blade.position.set(0, 0, 0.24);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.56, 4), iceBlade);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0, 1.56);
    pivot.add(hilt, guard, blade, tip);
  } else if (weaponId === 'shadow_scimitar') {
    // shadow_scimitar
    const shadowEdge = new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0x9333ea, emissiveIntensity: 1.45, roughness: 0.15 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.56), goldMat);
    hilt.position.set(0, 0, -1.12);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.16), goldMat);
    guard.position.set(0, 0, -0.82);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 1.26), darkIronMat);
    seg1.position.set(0.06, 0, -0.18);
    seg1.rotation.y = 0.12;
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 1.24), shadowEdge);
    seg2.position.set(0.26, 0, 0.92);
    seg2.rotation.y = 0.34;
    pivot.add(hilt, guard, seg1, seg2);
  } else if (weaponId === 'solar_halberd') {
    const sunEdge = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.45, roughness: 0.14 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.55, 6), goldMat);
    shaft.rotation.x = Math.PI / 2;
    const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.78), sunEdge);
    axeBlade.position.set(0.26, 0, 0.88);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.72, 4), sunEdge);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.set(0, 0, 1.48);
    pivot.add(shaft, axeBlade, spearTip);
  } else if (weaponId === 'railgun_x') {
    const cyanCore = new THREE.MeshStandardMaterial({ color: 0xa5f3fc, emissive: 0x06b6d4, emissiveIntensity: 1.5, roughness: 0.12 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 1.0), darkIronMat);
    body.position.set(0, 0.04, -0.82);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 2.0), steelMat);
    railL.position.set(-0.15, 0.08, 0.42);
    const railR = railL.clone();
    railR.position.x = 0.15;
    const beamCore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.94), cyanCore);
    beamCore.position.set(0, 0.08, 0.44);
    pivot.add(body, railL, railR, beamCore);
  } else if (weaponId === 'void_greatsword') {
    const voidGlow = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x7c3aed, emissiveIntensity: 1.5, roughness: 0.15 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.64), darkIronMat);
    hilt.position.set(0, 0, -1.24);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, 0.24), voidGlow);
    guard.position.set(0, 0, -0.88);
    const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 2.35), darkIronMat);
    bladeL.position.set(-0.15, 0, 0.42);
    const bladeR = bladeL.clone();
    bladeR.position.x = 0.15;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 2.24), voidGlow);
    core.position.set(0, 0, 0.46);
    pivot.add(hilt, guard, bladeL, bladeR, core);
  } else if (weaponId === 'tesla_cannon') {
    const arcMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 1.55, roughness: 0.12 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 1.08), darkIronMat);
    chassis.position.set(0, 0.04, -0.78);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.42, 8), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 0.24);
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 6, 12), goldMat);
    coil1.position.set(0, 0.08, 0.06);
    const coil2 = coil1.clone();
    coil2.position.z = 0.48;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), arcMat);
    orb.position.set(0, 0.08, 1.04);
    pivot.add(chassis, barrel, coil1, coil2, orb);
  } else if (weaponId === 'cyber_chainsaw') {
    const plasmaRed = new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xef4444, emissiveIntensity: 1.5, roughness: 0.15 });
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.84), darkIronMat);
    engine.position.set(0, 0.06, -0.86);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 1.88), steelMat);
    bar.position.set(0, 0.04, 0.4);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 1.82), plasmaRed);
    teeth.position.set(0, 0.04, 0.44);
    pivot.add(engine, bar, teeth);
  } else if (weaponId === 'storm_axe') {
    const stormGlow = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 1.45, roughness: 0.14 });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 2.35), darkIronMat);
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.88), steelMat);
    headL.position.set(-0.36, 0, 0.72);
    const headR = headL.clone();
    headR.position.x = 0.36;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.2, 0.3), stormGlow);
    rune.position.set(0, 0, 0.72);
    pivot.add(shaft, headL, headR, rune);
  } else if (weaponId === 'venom_crossbow') {
    const venomGlow = new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x16a34a, emissiveIntensity: 1.45, roughness: 0.15 });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.65), darkIronMat);
    stock.position.set(0, 0, -0.15);
    const limbs = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 0.24), goldMat);
    limbs.position.set(0, 0.06, 0.56);
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.68), venomGlow);
    bolt.position.set(0, 0.18, 0.28);
    pivot.add(stock, limbs, bolt);
  } else if (weaponId === 'chrono_blade') {
    const chronoGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x06b6d4, emissiveIntensity: 1.5, roughness: 0.12 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.62), goldMat);
    hilt.position.set(0, 0, -1.2);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.22, 0.2), goldMat);
    guard.position.set(0, 0, -0.86);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 2.35), chronoGlow);
    blade.position.set(0, 0, 0.38);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
    core.position.set(0, 0, -0.46);
    pivot.add(hilt, guard, blade, core);
  } else if (weaponId === 'phoenix_cannon') {
    const phoenixGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xea580c, emissiveIntensity: 1.6, roughness: 0.14 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.05, 8), goldMat);
    barrel.rotation.x = Math.PI / 2;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.64), phoenixGlow);
    wingL.position.set(-0.46, 0.08, 0.04);
    wingL.rotation.z = 0.26;
    const wingR = wingL.clone();
    wingR.position.x = 0.46;
    wingR.rotation.z = -0.26;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), phoenixGlow);
    orb.position.set(0, 0, 1.15);
    pivot.add(barrel, wingL, wingR, orb);
  } else if (weaponId === 'dragon_glaive') {
    const rubyGlow = new THREE.MeshStandardMaterial({ color: 0xfda4af, emissive: 0xdc2626, emissiveIntensity: 1.55, roughness: 0.14 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.65, 6), goldMat);
    pole.rotation.x = Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.13, 1.38), rubyGlow);
    blade.position.set(0.18, 0, 0.92);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 4), goldMat);
    fang.rotation.x = Math.PI / 2;
    fang.position.set(0, 0, 1.68);
    pivot.add(pole, blade, fang);
  } else {
    // astral_katana
    const astralGlow = new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0x8b5cf6, emissiveIntensity: 1.65, roughness: 0.1 });
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.62), darkIronMat);
    hilt.position.set(0, 0, -1.22);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 12), goldMat);
    guard.position.set(0, 0, -0.88);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 2.68), astralGlow);
    blade.position.set(0, 0, 0.48);
    pivot.add(hilt, guard, blade);
  }

  // Angle slightly diagonally like a hero weapon showcase rack
  pivot.rotation.set(-0.28, 0.45, 0.35);
  pivot.scale.setScalar(0.95);
  root.add(pivot);
  return root;
}

/**
 * Standalone 3D Shield / Armor Preview Model for Shop Showcase Menu
 */
export function createArmorPreviewModel(armorId: ArmorId): THREE.Group {
  const armor = getArmorPreset(armorId);
  const root = new THREE.Group();
  const mainColor = new THREE.Color(armor?.primaryHex ?? '#64748b');
  const accentColor = new THREE.Color(armor?.accentHex ?? '#38bdf8');
  const isShield = armor?.kind === 'shield';

  const mainMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    roughness: 0.28,
    metalness: 0.78,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.62,
    roughness: 0.2,
    metalness: 0.86,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.45,
  });

  if (isShield) {
    // Detailed 3D Voxel Hero Shield with layered rim, emblem boss & back grip!
    const face = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.48, 0.18), mainMat);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 0.12), rimMat);
    const lowerTip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.17), mainMat);
    lowerTip.position.y = -0.84;
    const lowerRim = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.4, 0.12), rimMat);
    lowerRim.position.y = -0.86;
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), rimMat);
    boss.position.set(0, 0.06, 0.16);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.22), rimMat);
    crossH.position.y = 0.06;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.22), rimMat);
    crossV.position.y = 0.02;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.22), darkMat);
    strap.position.set(0, 0, -0.16);
    root.add(face, rim, lowerTip, lowerRim, boss, crossH, crossV, strap);
  } else {
    // Full 3D Voxel Cuirass Breastplate + Layered Pauldrons + Glowing Core Crest!
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.46, 0.42, 8), darkMat);
    stand.position.y = -0.82;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.16, 0.68), mainMat);
    torso.position.y = 0.02;
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.64, 0.78), mainMat);
    chestPlate.position.set(0, 0.2, 0.02);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.22, 0.76), rimMat);
    belt.position.y = -0.44;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.74), rimMat);
    collar.position.y = 0.68;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), rimMat);
    core.position.set(0, 0.22, 0.46);
    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.76), rimMat);
    pauldronL.position.set(-0.78, 0.46, 0);
    pauldronL.rotation.z = 0.22;
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.78;
    pauldronR.rotation.z = -0.22;
    root.add(stand, torso, chestPlate, belt, collar, core, pauldronL, pauldronR);
  }

  root.scale.setScalar(0.95);
  return root;
}

/**
 * Detailed 3D Multi-Part Fighter Jet Model for World War Air Raid Bombardment Waves!
 * Features swept delta wings, twin tail stabilizers, glass cockpit canopy, under-wing bombs & twin afterburners.
 */
export function createFighterJetModel(): THREE.Group {
  const jet = new THREE.Group();

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x475569,
    roughness: 0.32,
    metalness: 0.78,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });
  const camoTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3f4f32,
    roughness: 0.55,
    metalness: 0.42,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
  });
  const burnerMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf97316,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const wingMarkMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });

  // Main sleek fuselage (points toward +Z so rotation.y = jetAngle aligns directly!)
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 8.2), hullMat);
  fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.78, 2.8, 6), darkMetal);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.04, 5.4);
  nose.castShadow = true;

  // Glass cockpit canopy
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 2.4), glassMat);
  cockpit.position.set(0, 0.68, 1.85);

  // Swept Delta Main Wings
  const wingCenter = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.24, 2.8), camoTrimMat);
  wingCenter.position.set(0, -0.1, -0.5);
  wingCenter.castShadow = true;
  const wingFront = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 1.9), hullMat);
  wingFront.position.set(0, -0.08, 1.15);
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.27, 0.9), wingMarkMat);
  stripeL.position.set(-4.0, -0.09, -0.5);
  const stripeR = stripeL.clone();
  stripeR.position.x = 4.0;

  // Horizontal Tailplanes + Twin Angled Vertical Tail Stabilizers
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 1.5), hullMat);
  tailWing.position.set(0, 0.05, -3.55);
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.85, 1.75), camoTrimMat);
  finL.position.set(-1.15, 0.95, -3.2);
  finL.rotation.z = 0.24;
  const finR = finL.clone();
  finR.position.x = 1.15;
  finR.rotation.z = -0.24;

  // Twin Afterburner Nozzles & Glowing Exhaust Cones
  const nozzleL = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.85, 8).rotateX(Math.PI / 2), darkMetal);
  nozzleL.position.set(-0.46, -0.05, -4.35);
  const nozzleR = nozzleL.clone();
  nozzleR.position.x = 0.46;

  const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.2, 8).rotateX(-Math.PI / 2), burnerMat);
  flameL.position.set(-0.46, -0.05, -5.65);
  flameL.name = 'afterburnerL';
  const flameR = flameL.clone();
  flameR.position.x = 0.46;
  flameR.name = 'afterburnerR';

  // Under-wing ordnance bombs
  const bombL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.45, 8).rotateX(Math.PI / 2), darkMetal);
  bombL.position.set(-2.4, -0.46, 0.1);
  const bombR = bombL.clone();
  bombR.position.x = 2.4;

  jet.add(
    fuselage,
    nose,
    cockpit,
    wingCenter,
    wingFront,
    stripeL,
    stripeR,
    tailWing,
    finL,
    finR,
    nozzleL,
    nozzleR,
    flameL,
    flameR,
    bombL,
    bombR
  );
  jet.scale.setScalar(1.35);
  return jet;
}



