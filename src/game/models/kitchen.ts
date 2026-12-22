import * as THREE from 'three';
import { DinerMaterials } from '../materials';
import { FoodModelFactory } from './food';
import {
  HeldItem,
  INGREDIENT_META,
  IngredientType,
  RectCollider,
  StationKind,
} from '../types';

export interface StationRuntime {
  id: string;
  kind: StationKind;
  label: string;
  ingredient?: IngredientType;
  worldX: number;
  worldZ: number;
  interactX: number;
  interactZ: number;
  radius: number;
  slotAnchor: THREE.Group;
  placedItem: HeldItem | null;
  placedMesh: THREE.Group | null;
  cookTime: number;
  burnTime: number;
  chopSteps: number;
  highlightX: number;
  highlightZ: number;
  markerHeight: number;
  stationGroup: THREE.Group;
  hasBoard?: boolean;
  hasBell?: boolean;
}

export interface KitchenBuildResult {
  root: THREE.Group;
  stations: StationRuntime[];
  colliders: RectCollider[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  bellDome: THREE.Mesh;
  trashLidPivot: THREE.Group;
  waterStream: THREE.Mesh;
  stoveGlowMats: THREE.MeshStandardMaterial[];
  clockHourHand: THREE.Mesh;
  clockMinuteHand: THREE.Mesh;
  steamAnchor: THREE.Vector3;
  sinkAnchor: THREE.Vector3;
  bellAnchor: THREE.Vector3;
  trashAnchor: THREE.Vector3;
  applyDecor: (furnitureLv: number, lightingLv: number) => void;
  dispose: () => void;
}

export function buildKitchen(
  mats: DinerMaterials,
  foods: FoodModelFactory
): KitchenBuildResult {
  const geos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    extraMats.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = 'duo_diner_kitchen';

  const stations: StationRuntime[] = [];
  const colliders: RectCollider[] = [];

  // Playable kitchen interior floor dimensions
  const halfW = 5.6;
  const minZ = -3.8;
  const maxZ = 3.8;

  // --- FLOOR & EXTERIOR GROUNDING ---
  // Extended exterior lawn + sunny patio so nothing ever floats in a void
  const lawn = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(60, 60)), mats.grass);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.06, 0);
  lawn.receiveShadow = true;
  root.add(lawn);

  const patio = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(18, 16)), mats.sidewalk);
  patio.rotation.x = -Math.PI / 2;
  patio.position.set(0, -0.03, 1.5);
  patio.receiveShadow = true;
  root.add(patio);

  // Main kitchen + dining floor
  const kitchenFloor = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(12.2, 12.6)), mats.floor);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(0, 0, 1.8);
  kitchenFloor.receiveShadow = true;
  root.add(kitchenFloor);

  // Subtle decorative terracotta rug runner between prep island & crates
  const runnerMat = regMat(new THREE.MeshStandardMaterial({ color: '#f2b8a2', roughness: 0.92 }));
  const runnerBorderMat = regMat(new THREE.MeshStandardMaterial({ color: '#e28870', roughness: 0.9 }));
  const runnerOuter = new THREE.Mesh(regGeo(new THREE.BoxGeometry(7.2, 0.014, 1.25)), runnerBorderMat);
  runnerOuter.position.set(-0.6, 0.007, -1.65);
  runnerOuter.receiveShadow = true;
  const runnerInner = new THREE.Mesh(regGeo(new THREE.BoxGeometry(6.9, 0.018, 1.0)), runnerMat);
  runnerInner.position.set(-0.6, 0.009, -1.65);
  runnerInner.receiveShadow = true;
  root.add(runnerOuter, runnerInner);

  // --- WALLS (back & left open-diorama cutaway for clear 3/4 view) ---
  const wallH = 3.55;
  const wallThick = 0.28;

  // Back Wall (Z = -4.05)
  const backWall = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(12.2, wallH, wallThick)),
    mats.wallCream
  );
  backWall.position.set(0, wallH / 2, -4.05);
  backWall.receiveShadow = true;
  backWall.castShadow = true;
  root.add(backWall);

  // Subway tile backsplash across back kitchen line
  const backsplash = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(11.6, 1.15, 0.06)),
    mats.backsplash
  );
  backsplash.position.set(0, 1.42, -3.89);
  backsplash.receiveShadow = true;
  root.add(backsplash);

  // Lower wainscoting strip on back wall
  const backWain = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(11.9, 0.88, 0.05)),
    mats.wainscoting
  );
  backWain.position.set(0, 0.44, -3.89);
  backWain.receiveShadow = true;
  root.add(backWain);

  // Wood crown & trim rail on back wall
  const backCap = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(12.4, 0.14, 0.4)),
    mats.woodTrim
  );
  backCap.position.set(0, wallH + 0.05, -4.05);
  backCap.castShadow = true;
  root.add(backCap);

  const backTrim = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(11.8, 0.09, 0.1)),
    mats.woodTrim
  );
  backTrim.position.set(0, 2.02, -3.87);
  root.add(backTrim);

  // Left Wall (X = -5.85)
  const leftWall = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(wallThick, wallH, 12.2)),
    mats.wallCream
  );
  leftWall.position.set(-5.85, wallH / 2, 1.9);
  leftWall.receiveShadow = true;
  leftWall.castShadow = true;
  root.add(leftWall);

  const leftWain = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.05, 1.05, 11.9)),
    mats.wainscoting
  );
  leftWain.position.set(-5.69, 0.525, 1.9);
  leftWain.receiveShadow = true;
  root.add(leftWain);

  const leftChairRail = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.09, 0.08, 12.0)),
    mats.woodTrim
  );
  leftChairRail.position.set(-5.68, 1.08, 1.9);
  root.add(leftChairRail);

  const leftCap = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.4, 0.14, 12.4)),
    mats.woodTrim
  );
  leftCap.position.set(-5.85, wallH + 0.05, 1.9);
  leftCap.castShadow = true;
  root.add(leftCap);

  // Right low half-wall curb (so right-side camera view stays completely open)
  const rightCurb = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.24, 1.05, 8.2)),
    mats.wainscoting
  );
  rightCurb.position.set(5.85, 0.525, 0.0);
  rightCurb.receiveShadow = true;
  rightCurb.castShadow = true;
  const rightCurbCap = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.32, 0.08, 8.3)),
    mats.woodTrim
  );
  rightCurbCap.position.set(5.85, 1.08, 0.0);
  root.add(rightCurb, rightCurbCap);

  // --- ARCHED SUNLIT CAFÉ WINDOWS ON BACK WALL ---
  const skyMat = regMat(new THREE.MeshBasicMaterial({ color: '#b8e4f7' }));
  const windowPositions = [-3.3, 1.25];
  windowPositions.forEach((wx) => {
    const winGroup = new THREE.Group();
    winGroup.position.set(wx, 2.55, -3.87);

    const frameOuter = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.95, 1.18, 0.1)), mats.woodTrim);
    const skyPane = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.72, 0.96)), skyMat);
    skyPane.position.z = 0.055;
    const glassPane = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.72, 0.96)), mats.glass);
    glassPane.position.z = 0.068;

    // Cross muntin bars
    const barV = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.06, 0.98, 0.08)), mats.ceramicWhite);
    barV.position.z = 0.065;
    const barH = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.74, 0.06, 0.08)), mats.ceramicWhite);
    barH.position.set(0, 0.06, 0.065);

    // Mini window sill
    const sill = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.12, 0.09, 0.24)), mats.ceramicWhite);
    sill.position.set(0, -0.6, 0.08);
    sill.castShadow = true;

    // Striped mini café awning tucked at top of window
    const aw = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.08, 0.06, 0.42)), mats.awning);
    aw.position.set(0, 0.62, 0.2);
    aw.rotation.x = 0.45;
    aw.castShadow = true;

    // Tiny potted herb on sill
    const pot = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.085, 0.062, 0.13, 10)), mats.terracottaPot);
    pot.position.set(0.65, -0.49, 0.1);
    const bush = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.095, 8, 8)), mats.plantLeafLight);
    bush.position.set(0.65, -0.37, 0.1);
    winGroup.add(frameOuter, skyPane, glassPane, barV, barH, sill, aw, pot, bush);
    root.add(winGroup);
  });

  // --- CHALKBOARD MENU BETWEEN WINDOWS ---
  const boardGroup = new THREE.Group();
  boardGroup.position.set(-1.02, 2.58, -3.86);
  const boardFrame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.08, 1.32, 0.09)), mats.woodTrim);
  boardFrame.castShadow = true;
  const boardFace = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.9, 1.16)), mats.chalkboard);
  boardFace.position.z = 0.05;
  boardGroup.add(boardFrame, boardFace);
  root.add(boardGroup);

  // --- WALL SHELF & SPICE JARS ON LEFT WALL ---
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-5.64, 2.15, -1.0);
  const shelfPlank = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.32, 0.06, 2.3)), mats.butcherBlock);
  shelfPlank.castShadow = true;
  shelfGroup.add(shelfPlank);
  [-0.85, 0.85].forEach((sz) => {
    const bracket = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.24, 0.16, 0.05)), mats.woodTrim);
    bracket.position.set(-0.04, -0.1, sz);
    shelfGroup.add(bracket);
  });
  const jarColors = ['#ef866c', '#f4c762', '#89c4a6', '#e3637a'];
  jarColors.forEach((col, i) => {
    const jMat = regMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }));
    const jar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10)), jMat);
    jar.position.set(0.02, 0.14, -0.78 + i * 0.42);
    const lid = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10)), mats.woodTrim);
    lid.position.set(0.02, 0.265, -0.78 + i * 0.42);
    shelfGroup.add(jar, lid);
  });
  root.add(shelfGroup);

  // --- RETRO WALL CLOCK ON LEFT WALL ---
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-5.65, 2.65, 1.35);
  clockGroup.rotation.y = Math.PI / 2;
  const clockRim = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.36, 0.042, 10, 24)), mats.cabinetCoral);
  const clockFaceMesh = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.35, 24)), mats.clockFace);
  clockFaceMesh.position.z = 0.015;
  const clockPin = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 10)), mats.brass);
  clockPin.rotation.x = Math.PI / 2;
  clockPin.position.z = 0.03;

  const clockHourHand = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.028, 0.17, 0.015)),
    regMat(new THREE.MeshStandardMaterial({ color: '#423026', roughness: 0.4 }))
  );
  clockHourHand.geometry.translate(0, 0.07, 0);
  clockHourHand.position.z = 0.032;

  const clockMinuteHand = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.018, 0.25, 0.015)),
    regMat(new THREE.MeshStandardMaterial({ color: '#e96f55', roughness: 0.4 }))
  );
  clockMinuteHand.geometry.translate(0, 0.11, 0);
  clockMinuteHand.position.z = 0.038;

  clockGroup.add(clockRim, clockFaceMesh, clockHourHand, clockMinuteHand, clockPin);
  root.add(clockGroup);

  // --- HANGING WARM PENDANT LAMPS ---
  function addPendantLamp(x: number, y: number, z: number): void {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    const cord = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.014, 0.014, 1.8, 6)), mats.woodTrim);
    cord.position.y = 0.9;
    const shade = new THREE.Mesh(
      regGeo(new THREE.ConeGeometry(0.34, 0.24, 16, 1, true)),
      mats.lampShade
    );
    shade.position.y = 0.0;
    const cap = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.09, 10, 8)), mats.brass);
    cap.position.y = 0.12;
    const bulb = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.085, 10, 8)), mats.lampBulb);
    bulb.position.y = -0.07;
    p.add(cord, shade, cap, bulb);
    root.add(p);
  }
  addPendantLamp(-2.05, 3.92, -0.3);
  addPendantLamp(2.05, 3.92, -0.3);
  addPendantLamp(0.0, 3.96, 3.15);

  // Soft grounded contact shadow skirt under stations so objects pop crisply against the floor
  function addContactShadow(cx: number, cz: number, w: number, d: number): void {
    const sh = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(w, d)), mats.contactShadow);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(cx, 0.014, cz);
    root.add(sh);
  }

  // Helper to register rectangular collider
  function addCollider(id: string, cx: number, cz: number, w: number, d: number): void {
    colliders.push({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  }

  // Helper for reusable base counter block
  function buildCounterBase(
    w: number,
    d: number,
    bodyMat: THREE.Material,
    topMat: THREE.Material,
    withDoor = true
  ): THREE.Group {
    const g = new THREE.Group();
    const plinthMat = regMat(new THREE.MeshStandardMaterial({ color: '#5c3c26', roughness: 0.72 }));
    const plinth = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w - 0.06, 0.13, d - 0.06)), plinthMat);
    plinth.position.y = 0.065;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const body = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.78, d)), bodyMat);
    body.position.y = 0.51;
    body.castShadow = true;
    body.receiveShadow = true;
    const top = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w + 0.08, 0.11, d + 0.08)), topMat);
    top.position.y = 0.955;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(plinth, body, top);

    if (withDoor) {
      const door = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(w * 0.72, 0.56, 0.04)),
        mats.cabinetCream
      );
      door.position.set(0, 0.52, d / 2 + 0.012);
      const knob = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.036, 8, 8)), mats.brass);
      knob.position.set(w * 0.24, 0.56, d / 2 + 0.055);
      g.add(door, knob);
    }
    return g;
  }

  // --- 1. INGREDIENT CRATES (Back Kitchen Line) ---
  const crateSpecs: { type: IngredientType; x: number; z: number }[] = [
    { type: 'bun', x: -4.45, z: -3.2 },
    { type: 'patty', x: -3.15, z: -3.2 },
    { type: 'tomato', x: -1.85, z: -3.2 },
    { type: 'lettuce', x: -0.55, z: -3.2 },
    { type: 'dough', x: 0.75, z: -3.2 },
    { type: 'strawberry', x: 2.05, z: -3.2 },
  ];

  crateSpecs.forEach((spec) => {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    const meta = INGREDIENT_META[spec.type];

    // Wooden stand base
    const base = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.06, 0.68, 0.96)), mats.crateWood);
    base.position.y = 0.34;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Colored pastel label plaque on front
    const plaqueMat = regMat(new THREE.MeshStandardMaterial({ color: meta.accent, roughness: 0.52 }));
    const plaque = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.68, 0.22, 0.05)), plaqueMat);
    plaque.position.set(0, 0.42, 0.49);
    g.add(plaque);

    // Rim walls forming recessed crate top
    const rimF = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.12, 0.16, 0.1)), mats.woodTrim);
    rimF.position.set(0, 0.76, 0.46);
    const rimB = rimF.clone();
    rimB.position.z = -0.46;
    const rimL = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.1, 0.16, 0.92)), mats.woodTrim);
    rimL.position.set(-0.51, 0.76, 0);
    const rimR = rimL.clone();
    rimR.position.x = 0.51;
    g.add(rimF, rimB, rimL, rimR);

    // Cute ingredient pile visible inside crate
    const pileOffsets: [number, number, number][] = [
      [-0.22, 0.68, -0.14],
      [0.22, 0.68, -0.12],
      [0, 0.68, 0.16],
      [-0.08, 0.86, -0.02],
    ];
    pileOffsets.forEach(([ox, oy, oz], idx) => {
      const m = foods.createFood(spec.type, idx === 3 ? 0.98 : 0.88);
      m.position.set(ox, oy, oz);
      m.rotation.y = idx * 1.1;
      g.add(m);
    });

    const slotAnchor = new THREE.Group();
    slotAnchor.position.set(0, 1.18, 0);
    g.add(slotAnchor);

    root.add(g);
    addContactShadow(spec.x, spec.z, 1.58, 1.48);
    addCollider(`crate_${spec.type}`, spec.x, spec.z, 1.12, 1.02);

    stations.push({
      id: `crate_${spec.type}`,
      kind: 'crate',
      label: `${meta.label} Crate`,
      ingredient: spec.type,
      worldX: spec.x,
      worldZ: spec.z,
      interactX: spec.x,
      interactZ: spec.z + 0.62,
      highlightX: spec.x,
      highlightZ: spec.z + 0.88,
      markerHeight: 1.56,
      stationGroup: g,
      radius: 1.42,
      slotAnchor,
      placedItem: null,
      placedMesh: null,
      cookTime: 0,
      burnTime: 0,
      chopSteps: 0,
    });
  });

  // --- 2. RETRO STOVE & RANGE HOOD (Back-Right) ---
  const stoveX = 4.15;
  const stoveZ = -3.05;
  const stoveGroup = new THREE.Group();
  stoveGroup.position.set(stoveX, 0, stoveZ);

  const stoveBase = buildCounterBase(1.65, 1.12, mats.stoveEnamel, mats.chrome, false);
  stoveGroup.add(stoveBase);

  // Retro oven door window
  const ovenFrame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.18, 0.48, 0.06)), mats.burnerDark);
  ovenFrame.position.set(0, 0.44, 0.56);
  const ovenGlass = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.96, 0.3, 0.07)), mats.glass);
  ovenGlass.position.set(0, 0.44, 0.565);
  const ovenHandle = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 10)), mats.brass);
  ovenHandle.rotation.z = Math.PI / 2;
  ovenHandle.position.set(0, 0.66, 0.64);
  stoveGroup.add(ovenFrame, ovenGlass, ovenHandle);

  // Brass stove knobs
  for (let i = 0; i < 4; i++) {
    const knob = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.06, 12)), mats.brass);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-0.52 + i * 0.35, 0.82, 0.6);
    stoveGroup.add(knob);
  }

  // Dual burners + glowing heating coil rings
  const stoveGlowMats: THREE.MeshStandardMaterial[] = [];
  [-0.38, 0.38].forEach((bx) => {
    const ring = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.28, 0.3, 0.03, 18)), mats.burnerDark);
    ring.position.set(bx, 1.02, 0.02);
    const glowMat = mats.burnerGlow.clone();
    extraMats.push(glowMat);
    stoveGlowMats.push(glowMat);
    const coil = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.18, 0.028, 8, 20)), glowMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(bx, 1.045, 0.02);
    stoveGroup.add(ring, coil);
  });

  // Cute copper skillet resting on left burner
  const panMat = regMat(new THREE.MeshStandardMaterial({ color: '#c8734b', roughness: 0.28, metalness: 0.78 }));
  const pan = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.29, 0.24, 0.09, 18)), panMat);
  pan.position.set(-0.38, 1.09, 0.02);
  pan.castShadow = true;
  const panHandle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.06, 0.035, 0.36)), mats.woodTrim);
  panHandle.position.set(-0.38, 1.13, 0.42);
  panHandle.rotation.x = -0.15;
  stoveGroup.add(pan, panHandle);

  // Overhead brushed chrome range hood
  const hood = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.32, 0.92, 0.56, 4)), mats.chrome);
  hood.rotation.y = Math.PI / 4;
  hood.scale.set(1.38, 1, 0.92);
  hood.position.set(0, 2.55, -0.05);
  hood.castShadow = true;
  const duct = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.55, 0.95, 0.42)), mats.chrome);
  duct.position.set(0, 3.25, -0.16);
  stoveGroup.add(hood, duct);

  const stoveSlot = new THREE.Group();
  stoveSlot.position.set(-0.38, 1.12, 0.02);
  stoveGroup.add(stoveSlot);

  root.add(stoveGroup);
  addContactShadow(stoveX, stoveZ, 2.28, 1.72);
  addCollider('stove', stoveX, stoveZ, 1.72, 1.18);

  stations.push({
    id: 'stove_main',
    kind: 'stove',
    label: 'Gas Stove',
    worldX: stoveX,
    worldZ: stoveZ,
    interactX: stoveX,
    interactZ: stoveZ + 0.72,
    highlightX: stoveX,
    highlightZ: stoveZ + 0.95,
    markerHeight: 1.88,
    stationGroup: stoveGroup,
    radius: 1.55,
    slotAnchor: stoveSlot,
    placedItem: null,
    placedMesh: null,
    cookTime: 0,
    burnTime: 0,
    chopSteps: 0,
  });

  // --- 3. FARMHOUSE SINK (Right Wall) ---
  const sinkX = 4.95;
  const sinkZ = -0.55;
  const sinkGroup = new THREE.Group();
  sinkGroup.position.set(sinkX, 0, sinkZ);
  sinkGroup.rotation.y = -Math.PI / 2;

  const sinkBase = buildCounterBase(1.45, 1.0, mats.cabinetSage, mats.ceramicWhite, true);
  sinkGroup.add(sinkBase);

  // Recessed dark water basin surface
  const basin = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.95, 0.04, 0.6)),
    regMat(new THREE.MeshStandardMaterial({ color: '#c8dfe6', roughness: 0.22 }))
  );
  basin.position.set(0, 1.0, 0.02);
  sinkGroup.add(basin);

  // Curved gooseneck chrome faucet
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.0, -0.34),
    new THREE.Vector3(0, 1.44, -0.34),
    new THREE.Vector3(0, 1.52, -0.14),
    new THREE.Vector3(0, 1.36, -0.02),
  ]);
  const faucet = new THREE.Mesh(regGeo(new THREE.TubeGeometry(faucetCurve, 16, 0.036, 10, false)), mats.chrome);
  faucet.castShadow = true;
  sinkGroup.add(faucet);

  // Animated water stream (initially hidden)
  const waterStream = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.022, 0.042, 0.36, 8)),
    mats.water
  );
  waterStream.position.set(0, 1.18, -0.02);
  waterStream.visible = false;
  sinkGroup.add(waterStream);

  // Soap bottle & sunny yellow sponge
  const soapBottle = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.06, 0.068, 0.2, 10)),
    regMat(new THREE.MeshStandardMaterial({ color: '#f9b4c4', roughness: 0.25 }))
  );
  soapBottle.position.set(0.55, 1.11, -0.25);
  const sponge = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.16, 0.055, 0.1)),
    regMat(new THREE.MeshStandardMaterial({ color: '#f7d259', roughness: 0.92 }))
  );
  sponge.position.set(-0.52, 1.04, 0.24);
  sponge.rotation.y = 0.25;
  sinkGroup.add(soapBottle, sponge);

  const sinkSlot = new THREE.Group();
  sinkSlot.position.set(0, 1.03, 0.05);
  sinkGroup.add(sinkSlot);

  root.add(sinkGroup);
  addContactShadow(sinkX, sinkZ, 1.68, 2.08);
  addCollider('sink', sinkX, sinkZ, 1.08, 1.5);

  stations.push({
    id: 'sink_main',
    kind: 'sink',
    label: 'Wash Sink',
    worldX: sinkX,
    worldZ: sinkZ,
    interactX: sinkX - 0.65,
    interactZ: sinkZ,
    highlightX: sinkX - 0.92,
    highlightZ: sinkZ,
    markerHeight: 1.85,
    stationGroup: sinkGroup,
    radius: 1.5,
    slotAnchor: sinkSlot,
    placedItem: null,
    placedMesh: null,
    cookTime: 0,
    burnTime: 0,
    chopSteps: 0,
  });

  // --- 4. PASTEL PEDAL TRASH BIN (Right Wall, lower) ---
  const trashX = 4.95;
  const trashZ = 1.45;
  const trashGroup = new THREE.Group();
  trashGroup.position.set(trashX, 0, trashZ);

  const binBody = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.38, 0.34, 0.82, 18)),
    mats.trashPastel
  );
  binBody.position.y = 0.41;
  binBody.castShadow = true;
  binBody.receiveShadow = true;

  const binRim = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(0.38, 0.036, 8, 22)),
    mats.chrome
  );
  binRim.rotation.x = Math.PI / 2;
  binRim.position.y = 0.82;

  const trashDarkInside = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(0.35, 18)),
    regMat(new THREE.MeshBasicMaterial({ color: '#2b2421' }))
  );
  trashDarkInside.rotation.x = -Math.PI / 2;
  trashDarkInside.position.y = 0.815;

  const trashLidPivot = new THREE.Group();
  trashLidPivot.position.set(0.34, 0.835, 0);
  const binLid = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.37, 0.4, 0.09, 18)),
    mats.chrome
  );
  binLid.position.set(-0.34, 0.04, 0);
  binLid.castShadow = true;
  const lidHandle = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.16, 0.05, 0.04)),
    mats.burnerDark
  );
  lidHandle.position.set(-0.34, 0.11, 0);
  trashLidPivot.add(binLid, lidHandle);

  const pedal = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.24, 0.06, 0.14)), mats.chrome);
  pedal.position.set(-0.38, 0.06, 0);

  const trashSlot = new THREE.Group();
  trashSlot.position.set(0, 0.9, 0);
  trashGroup.add(binBody, binRim, trashDarkInside, trashLidPivot, pedal, trashSlot);
  root.add(trashGroup);
  addContactShadow(trashX, trashZ, 1.48, 1.48);
  addCollider('trash', trashX, trashZ, 0.92, 0.92);

  stations.push({
    id: 'trash_main',
    kind: 'trash',
    label: 'Trash Bin',
    worldX: trashX,
    worldZ: trashZ,
    interactX: trashX - 0.5,
    interactZ: trashZ,
    highlightX: trashX - 0.82,
    highlightZ: trashZ,
    markerHeight: 1.45,
    stationGroup: trashGroup,
    radius: 1.45,
    slotAnchor: trashSlot,
    placedItem: null,
    placedMesh: null,
    cookTime: 0,
    burnTime: 0,
    chopSteps: 0,
  });

  // --- 5. CENTER PREP ISLAND (3 Stations) ---
  const islandSpecs = [
    { id: 'prep_left', label: 'Chopping Board', x: -1.55, z: 0.2, hasBoard: true },
    { id: 'prep_mid', label: 'Prep Counter', x: 0.0, z: 0.2, hasBoard: false },
    { id: 'prep_right', label: 'Plating Station', x: 1.55, z: 0.2, hasBoard: false },
  ];

  islandSpecs.forEach((spec, idx) => {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    const body = buildCounterBase(1.5, 1.15, mats.cabinetSage, mats.butcherBlock, true);
    g.add(body);

    if (spec.hasBoard) {
      const board = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.86, 0.05, 0.62)),
        regMat(new THREE.MeshStandardMaterial({ color: '#eed7b5', roughness: 0.72 }))
      );
      board.position.set(0, 1.035, 0.02);
      board.receiveShadow = true;
      board.castShadow = true;
      // Cute resting chef knife on edge of cutting board
      const blade = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.32, 0.015, 0.085)), mats.chrome);
      blade.position.set(0.24, 1.07, -0.22);
      blade.rotation.y = 0.2;
      const kHandle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.16, 0.03, 0.05)), mats.woodTrim);
      kHandle.position.set(0.47, 1.07, -0.26);
      kHandle.rotation.y = 0.2;
      g.add(board, blade, kHandle);
    }

    if (idx === 2) {
      // Cute ceramic plate stack tucked on corner
      for (let p = 0; p < 3; p++) {
        const plate = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.26, 0.2, 0.036, 18)),
          mats.ceramicWhite
        );
        plate.position.set(0.42, 1.03 + p * 0.04, -0.26);
        plate.castShadow = true;
        plate.receiveShadow = true;
        g.add(plate);
      }
    }

    const slotAnchor = new THREE.Group();
    slotAnchor.position.set(0, spec.hasBoard ? 1.06 : 1.01, 0.04);
    g.add(slotAnchor);

    root.add(g);
    addContactShadow(spec.x, spec.z, 2.08, 1.72);
    addCollider(spec.id, spec.x, spec.z, 1.54, 1.2);

    stations.push({
      id: spec.id,
      kind: 'prep',
      label: spec.label,
      worldX: spec.x,
      worldZ: spec.z,
      interactX: spec.x,
      interactZ: spec.z + 0.72,
      highlightX: spec.x,
      highlightZ: spec.z + 0.96,
      markerHeight: 1.62,
      stationGroup: g,
      radius: 1.5,
      slotAnchor,
      placedItem: null,
      placedMesh: null,
      cookTime: 0,
      burnTime: 0,
      chopSteps: 0,
      hasBoard: spec.hasBoard,
    });
  });

  // --- 6. FRONT SERVING / PASS COUNTER (Separates Kitchen & Dining Room) ---
  const passZ = 3.12;
  const passSpecs = [
    { id: 'serve_left', label: 'Serving Counter', x: -1.5, hasBell: false },
    { id: 'serve_bell', label: 'Order Bell', x: 0.0, hasBell: true },
    { id: 'serve_right', label: 'Serving Counter', x: 1.5, hasBell: false },
  ];

  // Visual decorative bell dome reference
  let bellDome!: THREE.Mesh;

  passSpecs.forEach((spec) => {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, passZ);
    const base = buildCounterBase(1.48, 1.05, mats.cabinetCoral, mats.ceramicWhite, false);
    g.add(base);

    // Brass foot rail on dining side
    const rail = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.48, 8)), mats.brass);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 0.22, 0.62);
    g.add(rail);

    if (spec.hasBell) {
      const bellBase = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.045, 16)),
        mats.burnerDark
      );
      bellBase.position.set(0, 1.03, 0.05);
      bellDome = new THREE.Mesh(
        regGeo(new THREE.SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
        mats.brass
      );
      bellDome.position.set(0, 1.045, 0.05);
      bellDome.castShadow = true;
      const bellBtn = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.045, 10)),
        mats.chrome
      );
      bellBtn.position.set(0, 1.21, 0.05);
      g.add(bellBase, bellDome, bellBtn);
    } else {
      // Cozy pastel woven placemat
      const matMesh = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.76, 0.018, 0.54)),
        mats.butcherBlock
      );
      matMesh.position.set(0, 1.02, 0);
      matMesh.receiveShadow = true;
      g.add(matMesh);
    }

    const slotAnchor = new THREE.Group();
    slotAnchor.position.set(0, 1.03, 0);
    g.add(slotAnchor);

    root.add(g);
    addContactShadow(spec.x, passZ, 2.05, 1.65);
    addCollider(spec.id, spec.x, passZ, 1.5, 1.1);

    stations.push({
      id: spec.id,
      kind: 'serve',
      label: spec.label,
      worldX: spec.x,
      worldZ: passZ,
      interactX: spec.x,
      interactZ: passZ - 0.68,
      highlightX: spec.x,
      highlightZ: passZ - 0.92,
      markerHeight: 1.62,
      stationGroup: g,
      radius: 1.48,
      slotAnchor,
      placedItem: null,
      placedMesh: null,
      cookTime: 0,
      burnTime: 0,
      chopSteps: 0,
      hasBell: spec.hasBell,
    });
  });

  // --- 7. COZY DINING AREA BEYOND PASS COUNTER (Visual Storytelling) ---
  function addCafeTable(x: number, z: number): void {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const foot = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.05, 14)), mats.burnerDark);
    foot.position.y = 0.025;
    const pole = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.78, 10)), mats.burnerDark);
    pole.position.y = 0.42;
    const tableTop = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.72, 0.7, 0.07, 20)), mats.gingham);
    tableTop.position.y = 0.84;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;

    // Tiny ceramic flower vase centerpiece
    const vase = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.16, 10)), mats.ceramicWhite);
    vase.position.set(0, 0.955, 0);
    const bloom = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.075, 8, 8)),
      regMat(new THREE.MeshStandardMaterial({ color: '#ff96a8', roughness: 0.7 }))
    );
    bloom.position.set(0, 1.07, 0);
    t.add(foot, pole, tableTop, vase, bloom);

    // Two pastel dining chairs
    [-0.88, 0.88].forEach((cx, ci) => {
      const chair = new THREE.Group();
      chair.position.set(cx, 0, 0);
      chair.rotation.y = ci === 0 ? Math.PI / 2 : -Math.PI / 2;
      const seat = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.46, 0.07, 0.44)), mats.cabinetSage);
      seat.position.y = 0.48;
      seat.castShadow = true;
      const back = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.46, 0.46, 0.06)), mats.cabinetSage);
      back.position.set(0, 0.72, -0.2);
      back.castShadow = true;
      const legGeo = regGeo(new THREE.CylinderGeometry(0.028, 0.024, 0.46, 6));
      [
        [-0.17, -0.17],
        [0.17, -0.17],
        [-0.17, 0.17],
        [0.17, 0.17],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, mats.woodTrim);
        leg.position.set(lx, 0.23, lz);
        chair.add(leg);
      });
      chair.add(seat, back);
      t.add(chair);
    });

    root.add(t);
  }
  addCafeTable(-2.9, 5.9);
  addCafeTable(2.7, 5.9);

  // --- 8. POTTED PLANTS & EXTERIOR BUSHES ---
  function addPottedPlant(x: number, z: number, scale = 1): void {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    const pot = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.32, 0.24, 0.42, 12)), mats.terracottaPot);
    pot.position.y = 0.21;
    pot.castShadow = true;
    pot.receiveShadow = true;
    const soil = new THREE.Mesh(regGeo(new THREE.CircleGeometry(0.28, 12)), mats.soil);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.42;
    const stem = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 8)), mats.woodTrim);
    stem.position.y = 0.62;
    const puff1 = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.28, 10, 8)), mats.plantLeaf);
    puff1.position.set(0, 0.92, 0);
    puff1.castShadow = true;
    const puff2 = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.2, 10, 8)), mats.plantLeafLight);
    puff2.position.set(0.18, 0.78, 0.12);
    const puff3 = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.19, 10, 8)), mats.plantLeafLight);
    puff3.position.set(-0.16, 0.8, -0.1);
    p.add(pot, soil, stem, puff1, puff2, puff3);
    p.scale.setScalar(scale);
    root.add(p);
  }
  addPottedPlant(-4.95, 2.9, 1.05);
  addContactShadow(-4.95, 2.9, 1.15, 1.15);
  addPottedPlant(-5.05, 6.2, 1.15);
  addPottedPlant(5.05, 6.2, 1.0);
  // Collide player gently with indoor corner plant
  addCollider('plant_corner', -4.95, 2.9, 0.75, 0.75);

  // Cute stylized pastel outdoor bushes flanking the diner exterior
  const bushOffsets: [number, number, number][] = [
    [-7.6, -2.5, 1.1],
    [-8.1, 1.4, 0.95],
    [-7.3, 4.6, 1.2],
    [7.8, -2.2, 1.05],
    [8.2, 2.4, 1.15],
    [-3.8, -6.2, 1.3],
    [0.5, -6.5, 1.25],
    [4.4, -6.1, 1.15],
  ];
  const bushGeo = regGeo(new THREE.SphereGeometry(0.75, 12, 10));
  bushOffsets.forEach(([bx, bz, bs], idx) => {
    const bush = new THREE.Mesh(bushGeo, idx % 2 === 0 ? mats.plantLeaf : mats.plantLeafLight);
    bush.position.set(bx, 0.45 * bs, bz);
    bush.scale.set(bs * 1.15, bs * 0.82, bs);
    bush.receiveShadow = true;
    root.add(bush);
  });

  // --- 9. UPGRADEABLE DECORATION PROPS ---
  const decorFurnitureLv1 = new THREE.Group();
  decorFurnitureLv1.visible = false;
  const rug = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(8.2, 0.014, 1.35)),
    regMat(new THREE.MeshStandardMaterial({ color: '#f3b7a9', roughness: 0.92 }))
  );
  rug.position.set(-0.1, 0.01, 5.9);
  rug.receiveShadow = true;
  decorFurnitureLv1.add(rug);
  [-2.9, 2.7].forEach((tx) => {
    const petal = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.14, 0.032, 6, 12)),
      regMat(new THREE.MeshStandardMaterial({ color: '#ff8ea6', roughness: 0.65 }))
    );
    petal.rotation.x = Math.PI / 2;
    petal.position.set(tx, 0.92, 5.9);
    decorFurnitureLv1.add(petal);
  });
  root.add(decorFurnitureLv1);

  const decorFurnitureLv2 = new THREE.Group();
  decorFurnitureLv2.visible = false;
  [-5.2, 5.2].forEach((lx) => {
    const stand = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 10)), mats.terracottaPot);
    stand.position.set(lx, 0.17, 3.6);
    const bushTop = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.32, 10, 8)), mats.plantLeafLight);
    bushTop.position.set(lx, 0.56, 3.6);
    const blossom = new THREE.Mesh(
      regGeo(new THREE.SphereGeometry(0.11, 8, 8)),
      regMat(new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.55 }))
    );
    blossom.position.set(lx, 0.85, 3.6);
    decorFurnitureLv2.add(stand, bushTop, blossom);
  });
  root.add(decorFurnitureLv2);

  const decorLightingLv1 = new THREE.Group();
  decorLightingLv1.visible = false;
  const bulbGeo = regGeo(new THREE.SphereGeometry(0.085, 8, 8));
  const bulbMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#fff4c2',
      emissive: new THREE.Color('#ffbe55'),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    })
  );
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const bx = -4.2 + t * 8.4;
    const sag = Math.sin(t * Math.PI) * 0.42;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(bx, 3.35 - sag, 3.12);
    decorLightingLv1.add(bulb);
  }
  root.add(decorLightingLv1);

  const decorLightingLv2 = new THREE.Group();
  decorLightingLv2.visible = false;
  const galaLight = new THREE.PointLight('#ffd084', 1.4, 16, 1.5);
  galaLight.position.set(0, 3.6, 5.4);
  decorLightingLv2.add(galaLight);
  for (let i = 0; i < 5; i++) {
    const lantern = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10)), bulbMat);
    lantern.position.set(-3.6 + i * 1.8, 3.25, 5.9);
    decorLightingLv2.add(lantern);
  }
  root.add(decorLightingLv2);

  function applyDecor(furnitureLv: number, lightingLv: number): void {
    decorFurnitureLv1.visible = furnitureLv >= 1;
    decorFurnitureLv2.visible = furnitureLv >= 2;
    decorLightingLv1.visible = lightingLv >= 1;
    decorLightingLv2.visible = lightingLv >= 2;
  }

  return {
    root,
    stations,
    colliders,
    bounds: {
      minX: -halfW + 0.45,
      maxX: halfW - 0.45,
      minZ: minZ + 0.45,
      maxZ: maxZ - 0.45,
    },
    bellDome,
    trashLidPivot,
    waterStream,
    stoveGlowMats,
    clockHourHand,
    clockMinuteHand,
    steamAnchor: new THREE.Vector3(stoveX - 0.38, 1.25, stoveZ + 0.02),
    sinkAnchor: new THREE.Vector3(sinkX, 1.15, sinkZ),
    bellAnchor: new THREE.Vector3(0.0, 1.32, passZ + 0.05),
    trashAnchor: new THREE.Vector3(trashX, 0.96, trashZ),
    applyDecor,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
    },
  };
}
