import * as THREE from 'three';
import { CustomerState, RecipeId, RECIPES } from '../types';
import { createWorldProgressBar, WorldProgressBar } from './progressBar';

const HAIR_COLORS = ['#5c3d2e', '#2d2926', '#8d5524', '#c68642', '#703d57', '#4a5d6e'];
const SHIRT_COLORS = ['#f4978e', '#84c7ae', '#90b8f8', '#f6c86e', '#c69ce6', '#f7a582'];
const SKIN_COLORS = ['#ffdfc7', '#f6cfb0', '#e3b088', '#c68b59'];

export interface ChibiCustomerRig {
  root: THREE.Group;
  updateVisuals: (
    dt: number,
    elapsed: number,
    state: CustomerState,
    speedNorm: number,
    happy: boolean,
    recipeId: RecipeId,
    patience: number,
    maxPatience: number,
    cameraQuat: THREE.Quaternion
  ) => void;
  dispose: () => void;
}

export function createCustomerBadgeSprite(recipeId: RecipeId): {
  sprite: THREE.Sprite;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const recipe = RECIPES[recipeId];

  // Warm pill badge
  const x = 10;
  const y = 8;
  const w = canvas.width - 20;
  const h = canvas.height - 16;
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

  ctx.fillStyle = 'rgba(255, 250, 240, 0.96)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = recipe.accent;
  ctx.stroke();

  // Accent dot
  ctx.beginPath();
  ctx.arc(x + 24, y + h / 2, 8, 0, Math.PI * 2);
  ctx.fillStyle = recipe.accent;
  ctx.fill();

  ctx.font = '700 22px Fredoka, Nunito, system-ui, sans-serif';
  ctx.fillStyle = '#3f2b22';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(recipe.shortName, x + 40, y + h / 2 + 1);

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
  sprite.scale.set(1.25, 0.42, 1);
  sprite.renderOrder = 22;

  return {
    sprite,
    dispose: () => {
      mat.dispose();
      tex.dispose();
    },
  };
}

export function createChibiCustomer(
  seed: number,
  recipeId: RecipeId,
  contactShadowMat: THREE.MeshBasicMaterial
): ChibiCustomerRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const skinColor = SKIN_COLORS[seed % SKIN_COLORS.length];
  const hairColor = HAIR_COLORS[(seed * 3 + 1) % HAIR_COLORS.length];
  const shirtColor = SHIRT_COLORS[(seed * 5 + 2) % SHIRT_COLORS.length];

  const skinMat = regMat(new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.62 }));
  const hairMat = regMat(new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.56 }));
  const shirtMat = regMat(new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 }));
  const pantsMat = regMat(new THREE.MeshStandardMaterial({ color: '#4c5b6e', roughness: 0.78 }));
  const eyeMat = regMat(new THREE.MeshStandardMaterial({ color: '#2b1e1a', roughness: 0.2 }));
  const blushMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#ff96a3', transparent: true, opacity: 0.68, roughness: 0.85 })
  );

  const root = new THREE.Group();
  root.name = `customer_${seed}`;

  const shadow = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(0.95, 0.95)), contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Cute stubby legs
  const legGeo = regGeo(new THREE.CapsuleGeometry(0.072, 0.09, 5, 8));
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.11, 0.19, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.11, 0.19, 0);
  bodyPivot.add(leftLeg, rightLeg);

  // Sweater torso
  const torso = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.21, 0.26, 0.44, 14)), shirtMat);
  torso.position.y = 0.45;
  bodyPivot.add(torso);

  // Arms
  const armGeo = regGeo(new THREE.CapsuleGeometry(0.058, 0.15, 5, 8));
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.26, 0.49, 0);
  leftArm.rotation.z = 0.2;
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.26, 0.49, 0);
  rightArm.rotation.z = -0.2;
  bodyPivot.add(leftArm, rightArm);

  // Oversized chibi head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.96;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.32, 16, 14)), skinMat);
  head.scale.set(1.05, 0.96, 1.0);
  headGroup.add(head);

  const hairCap = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat
  );
  hairCap.position.set(0, 0.03, -0.02);
  headGroup.add(hairCap);

  // Hair tuft/bun variation
  if (seed % 2 === 0) {
    const bun = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.13, 10, 8)), hairMat);
    bun.position.set(0, 0.31, -0.14);
    headGroup.add(bun);
  } else {
    const puff = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.11, 10, 8)), hairMat);
    puff.position.set(0.06, 0.31, 0.04);
    puff.scale.set(1.2, 0.78, 1);
    headGroup.add(puff);
  }

  // Eyes + blush
  const eyeGeo = regGeo(new THREE.SphereGeometry(0.045, 10, 8));
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.12, 0.01, 0.295);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.12, 0.01, 0.295);
  const cheekGeo = regGeo(new THREE.SphereGeometry(0.056, 8, 6));
  const lCheek = new THREE.Mesh(cheekGeo, blushMat);
  lCheek.position.set(-0.19, -0.065, 0.26);
  lCheek.scale.set(1.2, 0.7, 0.4);
  const rCheek = lCheek.clone();
  rCheek.position.x = 0.19;
  headGroup.add(lEye, rEye, lCheek, rCheek);

  // Floating order badge + patience bar
  const badge = createCustomerBadgeSprite(recipeId);
  badge.sprite.position.set(0, 1.88, 0);
  badge.sprite.visible = false;
  root.add(badge.sprite);

  const patienceBar: WorldProgressBar = createWorldProgressBar(0.95, 0.14);
  patienceBar.group.position.set(0, 1.56, 0);
  patienceBar.setVisible(false);
  root.add(patienceBar.group);

  bodyPivot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  shadow.castShadow = false;
  shadow.receiveShadow = false;

  let walkPhase = seed * 1.1;

  function updateVisuals(
    dt: number,
    elapsed: number,
    state: CustomerState,
    speedNorm: number,
    happy: boolean,
    _recipeId: RecipeId,
    patience: number,
    maxPatience: number,
    cameraQuat: THREE.Quaternion
  ): void {
    const seated = state === 'WAITING' || state === 'ORDERING' || state === 'EATING';
    if (speedNorm > 0.08 && !seated) {
      walkPhase += dt * 9.5;
    }

    const baseY = seated ? 0.18 : 0;
    let bob = 0;
    let tiltZ = 0;

    if (state === 'ARRIVING' || state === 'LEAVING') {
      bob = Math.abs(Math.sin(walkPhase)) * 0.075;
      tiltZ = Math.sin(walkPhase) * (happy ? 0.09 : 0.04);
      leftLeg.rotation.x = Math.sin(walkPhase) * 0.58;
      rightLeg.rotation.x = -Math.sin(walkPhase) * 0.58;
    } else if (state === 'EATING') {
      bob = Math.abs(Math.sin(elapsed * 7.5)) * 0.05;
      tiltZ = Math.sin(elapsed * 4.5) * 0.04;
      leftLeg.rotation.x = -Math.PI * 0.42;
      rightLeg.rotation.x = -Math.PI * 0.42;
    } else {
      bob = Math.sin(elapsed * 2.5 + seed) * 0.015;
      leftLeg.rotation.x = -Math.PI * 0.42;
      rightLeg.rotation.x = -Math.PI * 0.42;
    }

    bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, baseY + bob, 10, dt);
    bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, tiltZ, 10, dt);

    // Subtle arm gesture when ordering or leaving happy/sad
    if (state === 'ORDERING') {
      rightArm.rotation.x = Math.sin(elapsed * 5) * 0.25 - 0.6;
      leftArm.rotation.x = -0.25;
    } else if (state === 'EATING') {
      rightArm.rotation.x = Math.sin(elapsed * 8) * 0.35 - 0.9;
      leftArm.rotation.x = -0.7;
    } else {
      rightArm.rotation.x = 0;
      leftArm.rotation.x = 0;
    }

    // Angry blush tint when patience is low or leaving unhappy
    const ratio = maxPatience > 0 ? Math.max(0, Math.min(1, patience / maxPatience)) : 1;
    if (!happy && state === 'LEAVING') {
      blushMat.color.set('#e04840');
    } else if (state === 'ORDERING' && ratio < 0.3) {
      blushMat.color.set('#f26a52');
    } else {
      blushMat.color.set('#ff96a3');
    }

    const showOrder = state === 'ORDERING';
    badge.sprite.visible = showOrder;
    patienceBar.setVisible(showOrder);
    if (showOrder) {
      const barColor =
        ratio > 0.5 ? '#49ba96' : ratio > 0.25 ? '#f2a144' : '#e85349';
      patienceBar.setProgress(ratio, barColor);
      patienceBar.faceCamera(cameraQuat);
    }
  }

  return {
    root,
    updateVisuals,
    dispose: () => {
      badge.dispose();
      patienceBar.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
