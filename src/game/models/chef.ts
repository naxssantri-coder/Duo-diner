import * as THREE from 'three';

export type ChefExpression = 'neutral' | 'happy' | 'focused' | 'oops';

export interface ChibiChefRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  carryAnchor: THREE.Group;
  toqueGroup: THREE.Group;
  updateAnimation: (
    dt: number,
    elapsed: number,
    speedNorm: number,
    isHolding: boolean,
    isWaving: boolean,
    isCooking?: boolean
  ) => void;
  triggerHop: () => void;
  triggerChop: () => void;
  triggerServe: () => void;
  setExpression: (expr: ChefExpression, durationSec?: number) => void;
  dispose: () => void;
}

export interface ChibiChefPalette {
  skin?: string;
  hair?: string;
  scarf?: string;
  apron?: string;
  shoes?: string;
  pants?: string;
}

export function createChibiChef(
  contactShadowMat: THREE.MeshBasicMaterial,
  palette: ChibiChefPalette = {}
): ChibiChefRig {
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

  const skinMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.skin ?? '#ffdfc7', roughness: 0.62 })
  );
  const hairMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.hair ?? '#5a3a29', roughness: 0.54 })
  );
  const coatMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#fffcf7', roughness: 0.78 })
  );
  const toqueMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#fffdf9', roughness: 0.85 })
  );
  const scarfMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.scarf ?? '#f16c52', roughness: 0.68 })
  );
  const apronMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.apron ?? '#f7a582', roughness: 0.76 })
  );
  const pantsMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.pants ?? '#4c5f72', roughness: 0.78 })
  );
  const shoeMat = regMat(
    new THREE.MeshStandardMaterial({ color: palette.shoes ?? '#6b422e', roughness: 0.42 })
  );
  const eyeMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#2b1e1a', roughness: 0.18 })
  );
  const eyeShineMat = regMat(
    new THREE.MeshBasicMaterial({ color: '#ffffff' })
  );
  const blushMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#ff9ca3',
      roughness: 0.85,
      transparent: true,
      opacity: 0.72,
    })
  );
  const buttonMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#d8b48a', roughness: 0.35, metalness: 0.25 })
  );

  const root = new THREE.Group();
  root.name = 'chef_mochi';

  // Soft grounded contact shadow
  const shadowPlane = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.15, 1.15)), contactShadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs + cute rounded shoes
  const legGeo = regGeo(new THREE.CapsuleGeometry(0.085, 0.1, 6, 10));
  const shoeGeo = regGeo(new THREE.SphereGeometry(0.108, 12, 10));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.26, 0);
  const lLegMesh = new THREE.Mesh(legGeo, pantsMat);
  lLegMesh.position.y = -0.07;
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.scale.set(0.95, 0.65, 1.28);
  lShoe.position.set(0, -0.19, 0.055);
  leftLeg.add(lLegMesh, lShoe);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.26, 0);
  const rLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rLegMesh.position.y = -0.07;
  const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rShoe.scale.set(0.95, 0.65, 1.28);
  rShoe.position.set(0, -0.19, 0.055);
  rightLeg.add(rLegMesh, rShoe);

  bodyPivot.add(leftLeg, rightLeg);

  // Chubby chef coat torso
  const torso = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.24, 0.3, 0.48, 16)),
    coatMat
  );
  torso.position.y = 0.49;
  bodyPivot.add(torso);

  // Coat rounded bottom hem
  const hem = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.285, 0.04, 8, 18)), coatMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.27;
  bodyPivot.add(hem);

  // Double-breasted buttons
  const btnGeo = regGeo(new THREE.SphereGeometry(0.025, 8, 8));
  [-0.07, 0.07].forEach((bx) => {
    [0.54, 0.63].forEach((by) => {
      const btn = new THREE.Mesh(btnGeo, buttonMat);
      btn.position.set(bx, by, 0.255);
      btn.scale.z = 0.55;
      bodyPivot.add(btn);
    });
  });

  // Cute pastel apron panel + waist bow
  const apronSkirt = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.275, 0.315, 0.25, 14, 1, false, -0.95, 1.9)),
    apronMat
  );
  apronSkirt.position.set(0, 0.38, 0.025);
  bodyPivot.add(apronSkirt);

  const apronBelt = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.278, 0.036, 8, 20)),
    apronMat
  );
  apronBelt.rotation.x = Math.PI / 2;
  apronBelt.position.y = 0.49;
  bodyPivot.add(apronBelt);

  const bowKnot = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.055, 10, 8)), apronMat);
  bowKnot.position.set(0, 0.49, -0.3);
  const bowL = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.068, 10, 8)), apronMat);
  bowL.position.set(-0.08, 0.5, -0.32);
  bowL.scale.set(1.2, 0.72, 0.55);
  bowL.rotation.z = 0.25;
  const bowR = bowL.clone();
  bowR.position.x = 0.08;
  bowR.rotation.z = -0.25;
  bodyPivot.add(bowKnot, bowL, bowR);

  // Neckerchief collar
  const scarfRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.215, 0.048, 10, 20)),
    scarfMat
  );
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 0.725;
  const scarfTail = new THREE.Mesh(
    regGeo(new THREE.ConeGeometry(0.068, 0.16, 6)),
    scarfMat
  );
  scarfTail.position.set(0.08, 0.65, 0.23);
  scarfTail.rotation.set(0.3, 0, Math.PI - 0.35);
  bodyPivot.add(scarfRing, scarfTail);

  // Articulated arms with cute rounded hands
  const armGeo = regGeo(new THREE.CapsuleGeometry(0.072, 0.18, 6, 10));
  const handGeo = regGeo(new THREE.SphereGeometry(0.082, 10, 10));

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 0.64, 0.02);
  const lArmMesh = new THREE.Mesh(armGeo, coatMat);
  lArmMesh.position.y = -0.11;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.y = -0.25;
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.3, 0.64, 0.02);
  const rArmMesh = new THREE.Mesh(armGeo, coatMat);
  rArmMesh.position.y = -0.11;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.25;
  rightArm.add(rArmMesh, rHand);

  bodyPivot.add(leftArm, rightArm);

  // Carry anchor floating snugly in front of chef's hands
  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 0.72, 0.56);
  bodyPivot.add(carryAnchor);

  // Oversized chibi head!
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.07;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.37, 22, 18)), skinMat);
  head.scale.set(1.06, 0.96, 1.0);
  headGroup.add(head);

  // Cute round ears
  const earGeo = regGeo(new THREE.SphereGeometry(0.075, 10, 8));
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.385, -0.02, -0.02);
  const earR = earL.clone();
  earR.position.x = 0.385;
  headGroup.add(earL, earR);

  // Stylized warm chestnut hair cap + fluffy bangs
  const hairCap = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.388, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6)),
    hairMat
  );
  hairCap.scale.set(1.06, 0.98, 1.03);
  hairCap.position.set(0, 0.03, -0.03);
  headGroup.add(hairCap);

  // Soft side hair puffs
  const puffGeo = regGeo(new THREE.SphereGeometry(0.135, 10, 8));
  const puffL = new THREE.Mesh(puffGeo, hairMat);
  puffL.position.set(-0.31, -0.02, 0.14);
  puffL.scale.set(0.85, 1.15, 0.9);
  const puffR = puffL.clone();
  puffR.position.x = 0.31;
  headGroup.add(puffL, puffR);

  // Cute forehead bangs
  for (let i = -1; i <= 1; i++) {
    const bang = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.115, 10, 8)), hairMat);
    bang.position.set(i * 0.125, 0.185 - Math.abs(i) * 0.02, 0.315);
    bang.scale.set(1.05, 0.85, 0.62);
    bang.rotation.x = 0.35;
    headGroup.add(bang);
  }

  // Expressive glossy eyes with catchlights
  const eyeGeo = regGeo(new THREE.SphereGeometry(0.056, 12, 10));
  const shineGeo = regGeo(new THREE.SphereGeometry(0.02, 8, 6));

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.14, 0.015, 0.335);
  leftEye.scale.set(0.92, 1.16, 0.62);
  const lShine = new THREE.Mesh(shineGeo, eyeShineMat);
  lShine.position.set(-0.016, 0.022, 0.045);
  leftEye.add(lShine);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.14, 0.015, 0.335);
  rightEye.scale.set(0.92, 1.16, 0.62);
  const rShine = new THREE.Mesh(shineGeo, eyeShineMat);
  rShine.position.set(-0.016, 0.022, 0.045);
  rightEye.add(rShine);

  headGroup.add(leftEye, rightEye);

  // Rosy blush cheeks
  const cheekGeo = regGeo(new THREE.SphereGeometry(0.068, 10, 8));
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.position.set(-0.225, -0.075, 0.295);
  cheekL.scale.set(1.25, 0.72, 0.42);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.225;
  headGroup.add(cheekL, cheekR);

  // Tiny cheerful smile curve
  const smileGeo = regGeo(new THREE.TorusGeometry(0.055, 0.012, 8, 14, Math.PI));
  const smile = new THREE.Mesh(smileGeo, eyeMat);
  smile.position.set(0, -0.065, 0.345);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Iconic puffy chef toque hat!
  const toqueGroup = new THREE.Group();
  toqueGroup.position.set(0, 0.29, -0.02);
  toqueGroup.rotation.x = -0.1;
  headGroup.add(toqueGroup);

  const band = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.28, 0.265, 0.19, 20)),
    toqueMat
  );
  band.position.y = 0.09;
  toqueGroup.add(band);

  // Pastel ribbon accent on chef hat band
  const hatRibbon = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.272, 0.018, 8, 22)),
    scarfMat
  );
  hatRibbon.rotation.x = Math.PI / 2;
  hatRibbon.position.y = 0.035;
  toqueGroup.add(hatRibbon);

  // Fluffy cloud crown made of 6 rounded lobes + center dome
  const crownCenter = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.23, 14, 12)), toqueMat);
  crownCenter.position.y = 0.31;
  crownCenter.scale.set(1.05, 0.85, 1.05);
  toqueGroup.add(crownCenter);

  const lobeGeo = regGeo(new THREE.SphereGeometry(0.155, 12, 10));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lobe = new THREE.Mesh(lobeGeo, toqueMat);
    lobe.position.set(Math.cos(a) * 0.175, 0.275, Math.sin(a) * 0.175);
    toqueGroup.add(lobe);
  }

  // Enable shadow casting & receiving across character
  bodyPivot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  shadowPlane.castShadow = false;
  shadowPlane.receiveShadow = false;

  // Animation state
  let walkPhase = 0;
  let hopTimer = 0;
  let chopTimer = 0;
  let serveTimer = 0;
  let expression: ChefExpression = 'neutral';
  let exprTimer = 0;
  let blinkTimer = 2.6;
  let blinkProgress = 0;

  function triggerHop(): void {
    hopTimer = 0.28;
  }

  function triggerChop(): void {
    chopTimer = 0.36;
    expression = 'focused';
    exprTimer = 0.55;
  }

  function triggerServe(): void {
    hopTimer = 0.36;
    serveTimer = 0.65;
    expression = 'happy';
    exprTimer = 1.25;
  }

  function setExpression(expr: ChefExpression, durationSec = 1.1): void {
    expression = expr;
    exprTimer = durationSec;
  }

  function updateAnimation(
    dt: number,
    elapsed: number,
    speedNorm: number,
    isHolding: boolean,
    isWaving: boolean,
    isCooking = false
  ): void {
    const moving = speedNorm > 0.05;
    if (moving) {
      walkPhase += dt * (7.5 + speedNorm * 6.5);
    }
    if (exprTimer > 0) {
      exprTimer = Math.max(0, exprTimer - dt);
      if (exprTimer <= 0) expression = 'neutral';
    }

    // Smooth bounce + squash/stretch on pickup/drop
    let hopY = 0;
    let squashY = 1;
    let squashXZ = 1;
    if (hopTimer > 0) {
      hopTimer = Math.max(0, hopTimer - dt);
      const t = 1 - hopTimer / 0.28;
      hopY = Math.sin(t * Math.PI) * 0.26;
      squashY = 1 + Math.sin(t * Math.PI * 2) * 0.12;
      squashXZ = 1 - Math.sin(t * Math.PI * 2) * 0.06;
    }

    const walkBob = moving ? Math.abs(Math.sin(walkPhase)) * 0.095 * speedNorm : 0;
    const idleBreath = Math.sin(elapsed * 2.6) * 0.018;

    bodyPivot.position.y = walkBob + hopY + idleBreath;
    bodyPivot.scale.set(
      THREE.MathUtils.damp(bodyPivot.scale.x, squashXZ, 18, dt),
      THREE.MathUtils.damp(bodyPivot.scale.y, squashY, 18, dt),
      THREE.MathUtils.damp(bodyPivot.scale.z, squashXZ, 18, dt)
    );

    // Cute side-to-side waddle
    const targetTiltZ = moving ? Math.sin(walkPhase) * 0.09 * speedNorm : Math.sin(elapsed * 1.4) * 0.015;
    const targetLeanX = moving ? 0.12 * speedNorm : 0;
    bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetTiltZ, 14, dt);
    bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetLeanX, 12, dt);

    // Legs swing
    const legSwing = moving ? Math.sin(walkPhase) * 0.72 * speedNorm : 0;
    leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, legSwing, 16, dt);
    rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -legSwing, 16, dt);

    // Arms pose (holding item vs waving vs walking vs chopping)
    let targetLArmX = 0;
    let targetRArmX = 0;
    let targetLArmZ = 0.22;
    let targetRArmZ = -0.22;

    if (serveTimer > 0) {
      serveTimer = Math.max(0, serveTimer - dt);
      const cheer = Math.sin(elapsed * 16) * 0.22;
      targetLArmX = -2.5 + cheer;
      targetRArmX = -2.5 - cheer;
      targetLArmZ = 0.55;
      targetRArmZ = -0.55;
    } else if (chopTimer > 0) {
      chopTimer = Math.max(0, chopTimer - dt);
      const wave = Math.sin((1 - chopTimer / 0.36) * Math.PI * 4);
      targetRArmX = -1.2 + wave * 0.55;
      targetLArmX = -0.75;
      targetLArmZ = 0.35;
      targetRArmZ = -0.18;
    } else if (isHolding) {
      targetLArmX = -1.32;
      targetRArmX = -1.32;
      targetLArmZ = 0.24;
      targetRArmZ = -0.24;
    } else if (isCooking && !moving) {
      targetRArmX = -1.15 + Math.sin(elapsed * 9) * 0.22;
      targetRArmZ = -0.18 + Math.cos(elapsed * 9) * 0.14;
      targetLArmX = -0.75;
      targetLArmZ = 0.3;
    } else if (isWaving) {
      targetRArmX = -2.4;
      targetRArmZ = -0.45 + Math.sin(elapsed * 6.5) * 0.28;
      targetLArmZ = 0.28;
      targetLArmX = Math.sin(elapsed * 2.2) * 0.06;
    } else if (moving) {
      targetLArmX = -legSwing * 0.82;
      targetRArmX = legSwing * 0.82;
    }

    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLArmX, 16, dt);
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRArmX, 16, dt);
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLArmZ, 16, dt);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRArmZ, 16, dt);

    // Subtle secondary motion on head & toque hat
    const headBob = moving ? Math.sin(walkPhase * 2) * 0.03 : Math.sin(elapsed * 2.2) * 0.025;
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, headBob, 10, dt);
    toqueGroup.rotation.z = THREE.MathUtils.damp(
      toqueGroup.rotation.z,
      -targetTiltZ * 0.85,
      10,
      dt
    );

    // Natural eye blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0 && blinkProgress <= 0) {
      blinkProgress = 0.14;
      blinkTimer = 2.4 + Math.random() * 2.8;
    }
    let eyeScaleY = 1.16;
    if (expression === 'happy') {
      eyeScaleY = 0.42;
      smile.scale.set(1.38, 1.35, 1);
      blushMat.opacity = 0.92;
      blushMat.color.set('#ff8295');
    } else if (expression === 'oops') {
      eyeScaleY = 0.88;
      smile.scale.set(0.65, -0.75, 1);
      blushMat.opacity = 0.85;
      blushMat.color.set('#f26a52');
    } else if (expression === 'focused') {
      eyeScaleY = 0.94;
      smile.scale.set(0.85, 0.85, 1);
      blushMat.opacity = 0.7;
      blushMat.color.set('#ff9ca3');
    } else {
      smile.scale.set(1, 1, 1);
      blushMat.opacity = 0.72;
      blushMat.color.set('#ff9ca3');
    }
    if (blinkProgress > 0) {
      blinkProgress = Math.max(0, blinkProgress - dt);
      const bt = 1 - Math.abs((blinkProgress / 0.14) * 2 - 1);
      eyeScaleY = THREE.MathUtils.lerp(eyeScaleY, 0.12, bt);
    }
    leftEye.scale.y = eyeScaleY;
    rightEye.scale.y = eyeScaleY;
  }

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    carryAnchor,
    toqueGroup,
    updateAnimation,
    triggerHop,
    triggerChop,
    triggerServe,
    setExpression,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
