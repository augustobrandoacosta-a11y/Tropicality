import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodPlanks: THREE.CanvasTexture;
  woodDark: THREE.CanvasTexture;
  thatch: THREE.CanvasTexture;
  sailCloth: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(canvas: HTMLCanvasElement, maxAnisotropy: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Warm teak wood planks
  const [woodCanvas, wCtx] = createCanvas(256, 256);
  wCtx.fillStyle = '#b97e48';
  wCtx.fillRect(0, 0, 256, 256);
  const plankRows = 6;
  const plankH = 256 / plankRows;
  for (let r = 0; r < plankRows; r++) {
    const y = r * plankH;
    const toneShift = ((r * 37) % 24) - 12;
    wCtx.fillStyle = `rgb(${182 + toneShift}, ${124 + Math.floor(toneShift * 0.7)}, ${72 + Math.floor(toneShift * 0.4)})`;
    wCtx.fillRect(0, y + 1, 256, plankH - 2);

    // Subtle grain streaks
    wCtx.strokeStyle = 'rgba(85, 48, 22, 0.22)';
    wCtx.lineWidth = 1;
    for (let g = 0; g < 10; g++) {
      const gy = y + 4 + ((g * 19 + r * 7) % (plankH - 8));
      wCtx.beginPath();
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(85, gy + (g % 2 === 0 ? 2 : -2), 170, gy - (g % 2 === 0 ? 1 : -2), 256, gy);
      wCtx.stroke();
    }

    // Plank seam
    wCtx.fillStyle = '#5c3718';
    wCtx.fillRect(0, y, 256, 2);

    // Cross-plank joint & nail dots
    const jointX = ((r * 97 + 44) % 200) + 28;
    wCtx.fillRect(jointX, y, 2, plankH);
    wCtx.fillStyle = '#3b2412';
    wCtx.beginPath();
    wCtx.arc(jointX - 6, y + 8, 1.8, 0, Math.PI * 2);
    wCtx.arc(jointX - 6, y + plankH - 8, 1.8, 0, Math.PI * 2);
    wCtx.arc(jointX + 8, y + 8, 1.8, 0, Math.PI * 2);
    wCtx.arc(jointX + 8, y + plankH - 8, 1.8, 0, Math.PI * 2);
    wCtx.fill();
  }
  const woodPlanks = configureColorTexture(woodCanvas, maxAnisotropy, 1, 1);

  // 2. Darker weathered hull timber
  const [darkCanvas, dCtx] = createCanvas(256, 256);
  dCtx.fillStyle = '#6f4729';
  dCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const shift = ((r * 29) % 16) - 8;
    dCtx.fillStyle = `rgb(${108 + shift}, ${68 + shift}, ${40 + shift})`;
    dCtx.fillRect(0, y + 1, 256, 30);
    dCtx.fillStyle = '#3d2412';
    dCtx.fillRect(0, y, 256, 2);
    dCtx.strokeStyle = 'rgba(40, 20, 10, 0.25)';
    for (let g = 0; g < 6; g++) {
      const gy = y + 5 + g * 4;
      dCtx.beginPath();
      dCtx.moveTo(0, gy);
      dCtx.lineTo(256, gy + (g % 2 === 0 ? 1 : -1));
      dCtx.stroke();
    }
  }
  const woodDark = configureColorTexture(darkCanvas, maxAnisotropy, 1, 1);

  // 3. Palm thatch roof weave
  const [thatchCanvas, tCtx] = createCanvas(256, 256);
  tCtx.fillStyle = '#c8a25a';
  tCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const len = 14 + (i % 14);
    tCtx.strokeStyle = i % 3 === 0 ? '#a67f3c' : i % 3 === 1 ? '#dec07c' : '#8e682a';
    tCtx.lineWidth = 2;
    tCtx.beginPath();
    tCtx.moveTo(x, y);
    tCtx.lineTo(x + ((i % 5) - 2) * 1.5, y + len);
    tCtx.stroke();
  }
  const thatch = configureColorTexture(thatchCanvas, maxAnisotropy, 2, 2);

  // 4. Woven cream canvas sail cloth
  const [sailCanvas, sCtx] = createCanvas(256, 256);
  sCtx.fillStyle = '#f8f2e4';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.strokeStyle = 'rgba(180, 160, 130, 0.25)';
  sCtx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    sCtx.beginPath();
    sCtx.moveTo(i, 0);
    sCtx.lineTo(i, 256);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(0, i);
    sCtx.lineTo(256, i);
    sCtx.stroke();
  }
  // Warm coastal stripe band on sail
  sCtx.fillStyle = '#e06d44';
  sCtx.fillRect(0, 108, 256, 28);
  const sailCloth = configureColorTexture(sailCanvas, maxAnisotropy, 1, 1);

  // 5. Coastal basalt / limestone texture
  const [stoneCanvas, stCtx] = createCanvas(256, 256);
  stCtx.fillStyle = '#7e868c';
  stCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const r = 4 + (i % 12);
    stCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,25,30,0.12)';
    stCtx.beginPath();
    stCtx.arc(x, y, r, 0, Math.PI * 2);
    stCtx.fill();
  }
  const stone = configureColorTexture(stoneCanvas, maxAnisotropy, 2, 2);

  // 6. Soft radial contact shadow
  const [shadowCanvas, shCtx] = createCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 24, 34, 0.55)');
  grad.addColorStop(0.55, 'rgba(12, 24, 34, 0.22)');
  grad.addColorStop(1, 'rgba(12, 24, 34, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    woodPlanks,
    woodDark,
    thatch,
    sailCloth,
    stone,
    contactShadow,
    dispose: () => {
      woodPlanks.dispose();
      woodDark.dispose();
      thatch.dispose();
      sailCloth.dispose();
      stone.dispose();
      contactShadow.dispose();
    },
  };
}
