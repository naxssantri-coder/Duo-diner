import * as THREE from 'three';

interface FloatingPopup {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.CanvasTexture;
  life: number;
  maxLife: number;
  vy: number;
}

export class FloatingTextManager {
  private scene: THREE.Scene;
  private popups: FloatingPopup[] = [];
  private readonly maxActive = 12;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawn(
    origin: THREE.Vector3,
    text: string,
    color = '#2e8767',
    stroke = '#fffdf8'
  ): void {
    if (this.popups.length >= this.maxActive) {
      const oldest = this.popups.shift()!;
      this.disposePopup(oldest);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '800 38px Fredoka, Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(origin);
    sprite.scale.set(1.55, 0.48, 1);
    sprite.renderOrder = 30;
    this.scene.add(sprite);

    this.popups.push({
      sprite,
      mat,
      tex,
      life: 0,
      maxLife: 1.05,
      vy: 1.15,
    });
  }

  public update(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.popups.splice(i, 1);
        this.disposePopup(p);
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.position.y += p.vy * dt * (1 - t * 0.6);
      const pop = t < 0.16 ? 0.65 + (t / 0.16) * 0.48 : 1.13 - (t - 0.16) * 0.2;
      p.sprite.scale.set(1.55 * pop, 0.48 * pop, 1);
      p.mat.opacity = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;
    }
  }

  private disposePopup(p: FloatingPopup): void {
    this.scene.remove(p.sprite);
    p.mat.dispose();
    p.tex.dispose();
  }

  public dispose(): void {
    this.popups.forEach((p) => this.disposePopup(p));
    this.popups = [];
  }
}
