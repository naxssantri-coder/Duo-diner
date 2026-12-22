import * as THREE from 'three';

export interface NameTagSprite {
  sprite: THREE.Sprite;
  update: (text: string, accentHex: string, disconnected?: boolean) => void;
  dispose: () => void;
}

export function createNameTagSprite(): NameTagSprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.55, 0.41, 1);
  sprite.renderOrder = 20;

  let lastKey = '';

  function update(text: string, accentHex: string, disconnected = false): void {
    const label = disconnected ? `${text} (off)` : text;
    const key = `${label}|${accentHex}|${disconnected}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rounded pill card
    const x = 14;
    const y = 10;
    const w = canvas.width - 28;
    const h = canvas.height - 20;
    const r = h / 2;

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

    ctx.fillStyle = disconnected ? 'rgba(84, 70, 62, 0.85)' : 'rgba(255, 250, 240, 0.94)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = disconnected ? '#9b8779' : accentHex;
    ctx.stroke();

    // Accent dot
    ctx.beginPath();
    ctx.arc(x + 24, y + h / 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = disconnected ? '#c2aea0' : accentHex;
    ctx.fill();

    // Safe canvas fillText (no HTML)
    ctx.font = '700 24px Fredoka, Nunito, system-ui, sans-serif';
    ctx.fillStyle = disconnected ? '#f7efe6' : '#3f2b22';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const trimmed = label.length > 14 ? `${label.slice(0, 13)}…` : label;
    ctx.fillText(trimmed, x + 42, y + h / 2 + 1);

    texture.needsUpdate = true;
  }

  return {
    sprite,
    update,
    dispose: () => {
      material.dispose();
      texture.dispose();
    },
  };
}
