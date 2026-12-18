import * as THREE from 'three';
import { CityTheme, PedestrianLabelType } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createSkyGradientTexture(topHex: string, horizonHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.62, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltTexture(city: CityTheme, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = city.asphaltColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt mineral grain
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = v;
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(canvas, anisotropy, 24, 24);
}

export function createSidewalkTexture(city: CityTheme, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = city.sidewalkColor;
  ctx.fillRect(0, 0, 256, 256);

  // Paving stone grid
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.lineWidth = 3;
  const step = 64;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Subtle stone speckle
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  return finalizeTexture(canvas, anisotropy, 6, 6);
}

export function createGrassTexture(city: CityTheme, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = city.parkGrassColor;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
  }
  return finalizeTexture(canvas, anisotropy, 6, 6);
}

export function createFacadeTexture(
  wallColor: string,
  glassColor: string,
  accentColor: string,
  windowStyle: CityTheme['windowStyle'],
  isNightOrDusk: boolean,
  anisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle horizontal floor bands
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  for (let y = 0; y < 512; y += 32) {
    ctx.fillRect(0, y, 256, 3);
  }

  const cols = 4;
  const rows = 12;
  const padX = 14;
  const padY = 10;
  const cellW = 256 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      const litChance = isNightOrDusk ? 0.58 : 0.15;
      const isLit = Math.random() < litChance;
      ctx.fillStyle = isLit
        ? windowStyle === 'neon' && Math.random() < 0.35
          ? accentColor
          : '#fde68a'
        : glassColor;

      if (windowStyle === 'arched') {
        ctx.beginPath();
        ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
        ctx.lineTo(wx + ww, wy + wh);
        ctx.lineTo(wx, wy + wh);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, ww, wh);
      }

      // Window sill / frame
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);

      // Curtain wall glass reflection streak
      if (windowStyle === 'curtain' && !isLit) {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(wx + 3, wy + 2, 5, wh - 4);
      }
    }
  }

  // Ground-floor commercial storefront band
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  ctx.fillRect(0, 474, 256, 38);
  ctx.fillStyle = accentColor;
  ctx.fillRect(10, 478, 236, 5);

  return finalizeTexture(canvas, anisotropy, 1, 1);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPedestrianLabelTexture(
  type: PedestrianLabelType,
  variant: 'green' | 'yellow' = 'green'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 144);
  ctx.clearRect(0, 0, 512, 144);

  const isSlap = type === 'SLAP_ME';
  const bg = isSlap
    ? variant === 'yellow'
      ? '#facc15'
      : '#22c55e'
    : '#dc2626';
  const border = isSlap ? '#052e16' : '#450a0a';
  const textCol = isSlap && variant === 'yellow' ? '#111827' : '#ffffff';

  // Pill-shaped crisp signboard
  const r = 26;
  const x = 14;
  const y = 14;
  const w = 484;
  const h = 104;

  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x + 4, y + 6, w, h, r);
  ctx.fill();

  // Main fill
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();

  // Crisp dark border
  ctx.lineWidth = 7;
  ctx.strokeStyle = border;
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();

  // Inner highlight line
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, r - 4);
  ctx.stroke();

  // Pointer triangle
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(238, y + h - 2);
  ctx.lineTo(274, y + h - 2);
  ctx.lineTo(256, y + h + 22);
  ctx.closePath();
  ctx.fill();

  // Text
  ctx.fillStyle = textCol;
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isSlap ? 'SLAP ME' : 'DO NOT SLAP ME', 256, y + h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createOutcomeLabelTexture(text: string, colorHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(384, 112);
  ctx.clearRect(0, 0, 384, 112);
  ctx.fillStyle = colorHex;
  roundRect(ctx, 16, 12, 352, 84, 20);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0f172a';
  roundRect(ctx, 16, 12, 352, 84, 20);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 192, 54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
