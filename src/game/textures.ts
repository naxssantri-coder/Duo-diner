import * as THREE from 'three';

export interface DinerTextureSet {
  floorTiles: THREE.CanvasTexture;
  butcherBlock: THREE.CanvasTexture;
  backsplash: THREE.CanvasTexture;
  wainscoting: THREE.CanvasTexture;
  gingham: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  chalkboard: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  sidewalkTile: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createDinerTextures(maxAnisotropy: number): DinerTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Warm pastel checkerboard diner floor tiles
  const [floorCanvas, fCtx] = makeCanvas(512, 512);
  const tiles = 2;
  const ts = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const isWarm = (x + y) % 2 === 0;
      fCtx.fillStyle = isWarm ? '#e8d4b7' : '#caa683';
      fCtx.fillRect(x * ts, y * ts, ts, ts);
      // Subtle ceramic speckle
      for (let i = 0; i < 90; i++) {
        const sx = x * ts + ((i * 53) % ts);
        const sy = y * ts + ((i * 97 + x * 17) % ts);
        fCtx.fillStyle = isWarm
          ? i % 2 === 0
            ? 'rgba(190, 158, 122, 0.25)'
            : 'rgba(255, 246, 230, 0.35)'
          : i % 2 === 0
            ? 'rgba(154, 114, 78, 0.25)'
            : 'rgba(235, 204, 170, 0.28)';
        fCtx.fillRect(sx, sy, 4, 4);
      }
      // Grout inset border
      fCtx.strokeStyle = 'rgba(136, 102, 74, 0.5)';
      fCtx.lineWidth = 7;
      fCtx.strokeRect(x * ts + 3.5, y * ts + 3.5, ts - 7, ts - 7);
    }
  }
  const floorTiles = track(configureTexture(floorCanvas, aniso, 5.5, 4.5));

  // 2. Honey oak butcher block wood grain
  const [woodCanvas, wCtx] = makeCanvas(512, 512);
  const planks = 8;
  const ph = 512 / planks;
  const plankColors = ['#d9a26d', '#e2ad79', '#cf955e', '#dba672'];
  for (let i = 0; i < planks; i++) {
    wCtx.fillStyle = plankColors[i % plankColors.length];
    wCtx.fillRect(0, i * ph, 512, ph);
    wCtx.fillStyle = 'rgba(116, 70, 36, 0.16)';
    wCtx.fillRect(0, i * ph, 512, 2);
    for (let g = 0; g < 16; g++) {
      const gy = i * ph + 4 + g * ((ph - 8) / 16);
      wCtx.strokeStyle = g % 3 === 0 ? 'rgba(128, 78, 42, 0.16)' : 'rgba(255, 232, 200, 0.12)';
      wCtx.lineWidth = g % 4 === 0 ? 2 : 1;
      wCtx.beginPath();
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + Math.sin(i + g) * 3, 340, gy - Math.cos(i + g) * 3, 512, gy);
      wCtx.stroke();
    }
    // Staggered finger joint seam
    const seamX = ((i * 173 + 90) % 420) + 40;
    wCtx.fillStyle = 'rgba(116, 70, 36, 0.2)';
    wCtx.fillRect(seamX, i * ph, 2, ph);
  }
  const butcherBlock = track(configureTexture(woodCanvas, aniso, 1.2, 1));

  // 3. Soft cream subway tile backsplash
  const [bsCanvas, bsCtx] = makeCanvas(512, 256);
  bsCtx.fillStyle = '#dfd0be';
  bsCtx.fillRect(0, 0, 512, 256);
  const rows = 4;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const tx = c * cw + offset + 3;
      const ty = r * rh + 3;
      const tint = (r * 3 + c + 10) % 3;
      bsCtx.fillStyle = tint === 0 ? '#fffaf1' : tint === 1 ? '#f8f0e2' : '#fcf5ea';
      bsCtx.beginPath();
      bsCtx.roundRect(tx, ty, cw - 6, rh - 6, 6);
      bsCtx.fill();
      bsCtx.fillStyle = 'rgba(255,255,255,0.65)';
      bsCtx.fillRect(tx + 6, ty + 5, cw - 18, 4);
    }
  }
  const backsplash = track(configureTexture(bsCanvas, aniso, 4.5, 1.2));

  // 4. Pastel sage vertical beadboard wainscoting
  const [wnCanvas, wnCtx] = makeCanvas(256, 256);
  wnCtx.fillStyle = '#b9d6c6';
  wnCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    wnCtx.fillStyle = '#a3c3b2';
    wnCtx.fillRect(x, 0, 3, 256);
    wnCtx.fillStyle = '#cce4d6';
    wnCtx.fillRect(x + 3, 0, 3, 256);
  }
  const wainscoting = track(configureTexture(wnCanvas, aniso, 5, 1));

  // 5. Cozy coral-cream gingham tablecloth
  const [gCanvas, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#fff9f0';
  gCtx.fillRect(0, 0, 256, 256);
  gCtx.fillStyle = 'rgba(241, 134, 114, 0.36)';
  for (let i = 0; i < 256; i += 64) {
    gCtx.fillRect(i, 0, 32, 256);
    gCtx.fillRect(0, i, 256, 32);
  }
  const gingham = track(configureTexture(gCanvas, aniso, 2.2, 2.2));

  // 6. Café awning coral & cream stripes
  const [awCanvas, awCtx] = makeCanvas(256, 128);
  for (let x = 0; x < 256; x += 64) {
    awCtx.fillStyle = (x / 64) % 2 === 0 ? '#f07b63' : '#fff5e4';
    awCtx.fillRect(x, 0, 64, 128);
  }
  const awningStripe = track(configureTexture(awCanvas, aniso, 3, 1));

  // 7. Hand-lettered chalkboard menu
  const [cbCanvas, cbCtx] = makeCanvas(512, 320);
  cbCtx.fillStyle = '#2f4038';
  cbCtx.fillRect(0, 0, 512, 320);
  // Subtle chalk dust smudge
  const grad = cbCtx.createRadialGradient(256, 140, 20, 256, 160, 260);
  grad.addColorStop(0, 'rgba(255,250,240,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  cbCtx.fillStyle = grad;
  cbCtx.fillRect(0, 0, 512, 320);
  cbCtx.strokeStyle = 'rgba(255,244,218,0.5)';
  cbCtx.lineWidth = 3;
  cbCtx.strokeRect(18, 18, 476, 284);
  cbCtx.fillStyle = '#ffdf9a';
  cbCtx.font = 'bold 40px Fredoka, sans-serif';
  cbCtx.textAlign = 'center';
  cbCtx.fillText("TODAY'S MENU", 256, 76);
  cbCtx.strokeStyle = 'rgba(255, 223, 154, 0.5)';
  cbCtx.lineWidth = 2;
  cbCtx.beginPath();
  cbCtx.moveTo(96, 94);
  cbCtx.lineTo(416, 94);
  cbCtx.stroke();
  cbCtx.textAlign = 'left';
  cbCtx.fillStyle = '#fff9ee';
  cbCtx.font = 'bold 28px Nunito, sans-serif';
  const menuItems = [
    { name: 'Classic Burger', price: '12c', color: '#ffae7d' },
    { name: 'Brick-Oven Pizza', price: '15c', color: '#ffd978' },
    { name: 'Strawberry Pancake', price: '14c', color: '#ff9cb1' },
  ];
  menuItems.forEach((item, idx) => {
    const y = 152 + idx * 58;
    cbCtx.fillStyle = item.color;
    cbCtx.beginPath();
    cbCtx.arc(62, y - 9, 8, 0, Math.PI * 2);
    cbCtx.fill();
    cbCtx.fillStyle = '#fff9ee';
    cbCtx.fillText(item.name, 88, y);
    cbCtx.textAlign = 'right';
    cbCtx.fillStyle = '#b9e5cb';
    cbCtx.fillText(item.price, 452, y);
    cbCtx.textAlign = 'left';
  });
  const chalkboard = track(configureTexture(cbCanvas, aniso, 1, 1));

  // 8. Crate wood slats
  const [crCanvas, crCtx] = makeCanvas(256, 256);
  crCtx.fillStyle = '#c99361';
  crCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    const sy = i * 64;
    crCtx.fillStyle = i % 2 === 0 ? '#d7a16d' : '#ca915d';
    crCtx.fillRect(0, sy + 2, 256, 56);
    crCtx.fillStyle = '#8b5d38';
    crCtx.fillRect(0, sy + 58, 256, 6);
    // Cute corner nail dots
    crCtx.fillStyle = '#6f4b30';
    crCtx.beginPath();
    crCtx.arc(16, sy + 30, 4, 0, Math.PI * 2);
    crCtx.arc(240, sy + 30, 4, 0, Math.PI * 2);
    crCtx.fill();
  }
  const crateWood = track(configureTexture(crCanvas, aniso, 1, 1));

  // 9. Soft radial contact shadow
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(65, 42, 28, 0.5)');
  shGrad.addColorStop(0.55, 'rgba(65, 42, 28, 0.22)');
  shGrad.addColorStop(1, 'rgba(65, 42, 28, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureTexture(shCanvas, 1, 1, 1));

  // 10. Cute retro diner clock face
  const [clCanvas, clCtx] = makeCanvas(256, 256);
  clCtx.fillStyle = '#fff9ee';
  clCtx.beginPath();
  clCtx.arc(128, 128, 120, 0, Math.PI * 2);
  clCtx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 3 === 0;
    const rOuter = 104;
    const rInner = isMajor ? 82 : 90;
    clCtx.strokeStyle = isMajor ? '#e96f55' : '#6c5243';
    clCtx.lineWidth = isMajor ? 8 : 4;
    clCtx.lineCap = 'round';
    clCtx.beginPath();
    clCtx.moveTo(128 + Math.cos(a) * rInner, 128 + Math.sin(a) * rInner);
    clCtx.lineTo(128 + Math.cos(a) * rOuter, 128 + Math.sin(a) * rOuter);
    clCtx.stroke();
  }
  const clockFace = track(configureTexture(clCanvas, aniso, 1, 1));

  // 11. Exterior patio / sidewalk stone tile
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#d7ccb8';
  swCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      swCtx.fillStyle = (x + y) % 2 === 0 ? '#ebe3d3' : '#e2d8c5';
      swCtx.fillRect(x * 128 + 4, y * 128 + 4, 120, 120);
    }
  }
  const sidewalkTile = track(configureTexture(swCanvas, aniso, 9, 9));

  return {
    floorTiles,
    butcherBlock,
    backsplash,
    wainscoting,
    gingham,
    awningStripe,
    chalkboard,
    crateWood,
    contactShadow,
    clockFace,
    sidewalkTile,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
