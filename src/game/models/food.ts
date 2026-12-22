import * as THREE from 'three';
import { BurgerPlateState, FoodItemId } from '../types';

export interface FoodModelFactory {
  createFood: (type: FoodItemId, scale?: number, plate?: BurgerPlateState) => THREE.Group;
  dispose: () => void;
}

export function createFoodFactory(): FoodModelFactory {
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  // Shared materials with tactile roughness/specular variation
  const matBunTop = regMat(new THREE.MeshStandardMaterial({ color: '#e49b4e', roughness: 0.58 }));
  const matBunBottom = regMat(new THREE.MeshStandardMaterial({ color: '#f0b872', roughness: 0.72 }));
  const matBunCrumb = regMat(new THREE.MeshStandardMaterial({ color: '#fbe0b3', roughness: 0.85 }));
  const matSesame = regMat(new THREE.MeshStandardMaterial({ color: '#fff3d4', roughness: 0.45 }));

  const matPatty = regMat(new THREE.MeshStandardMaterial({ color: '#c46464', roughness: 0.64 }));
  const matPattyFat = regMat(new THREE.MeshStandardMaterial({ color: '#e39d98', roughness: 0.55 }));
  const matPattyCooked = regMat(new THREE.MeshStandardMaterial({ color: '#753f28', roughness: 0.52 }));
  const matGrillMark = regMat(new THREE.MeshStandardMaterial({ color: '#3b1f14', roughness: 0.78 }));
  const matPattyBurnt = regMat(new THREE.MeshStandardMaterial({ color: '#2b2423', roughness: 0.94 }));
  const matParchment = regMat(new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.9 }));

  const matTomato = regMat(new THREE.MeshStandardMaterial({ color: '#e6473d', roughness: 0.22 }));
  const matTomatoInside = regMat(new THREE.MeshStandardMaterial({ color: '#f27868', roughness: 0.34 }));
  const matTomatoSeed = regMat(new THREE.MeshStandardMaterial({ color: '#ffe59c', roughness: 0.42 }));
  const matStem = regMat(new THREE.MeshStandardMaterial({ color: '#4d9646', roughness: 0.62 }));

  const matLettuceOuter = regMat(new THREE.MeshStandardMaterial({ color: '#61b85b', roughness: 0.56 }));
  const matLettuceInner = regMat(new THREE.MeshStandardMaterial({ color: '#8fd77d', roughness: 0.52 }));

  const matDough = regMat(new THREE.MeshStandardMaterial({ color: '#f4dfb6', roughness: 0.88 }));
  const matFlour = regMat(new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.95 }));

  const matBerry = regMat(new THREE.MeshStandardMaterial({ color: '#e33b60', roughness: 0.28 }));
  const matBerrySeed = regMat(new THREE.MeshStandardMaterial({ color: '#ffd984', roughness: 0.45 }));

  const matPlate = regMat(new THREE.MeshStandardMaterial({ color: '#fffdf9', roughness: 0.16, metalness: 0.04 }));
  const matPlateRim = regMat(new THREE.MeshStandardMaterial({ color: '#e5dac8', roughness: 0.25 }));

  const matSauce = regMat(new THREE.MeshStandardMaterial({ color: '#d84534', roughness: 0.34 }));
  const matCheese = regMat(new THREE.MeshStandardMaterial({ color: '#ffdd7a', roughness: 0.42 }));
  const matCrust = regMat(new THREE.MeshStandardMaterial({ color: '#d9934c', roughness: 0.68 }));
  const matPancake = regMat(new THREE.MeshStandardMaterial({ color: '#e8a961', roughness: 0.72 }));
  const matBatter = regMat(new THREE.MeshStandardMaterial({ color: '#f7e5c3', roughness: 0.85 }));
  const matSyrup = regMat(new THREE.MeshStandardMaterial({ color: '#e04166', roughness: 0.18 }));
  const matButter = regMat(new THREE.MeshStandardMaterial({ color: '#ffe88e', roughness: 0.35 }));

  // Shared geometries
  const bunDomeGeo = regGeo(new THREE.SphereGeometry(0.19, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const bunBaseGeo = regGeo(new THREE.CylinderGeometry(0.185, 0.17, 0.075, 16));
  const bunRingGeo = regGeo(new THREE.CylinderGeometry(0.182, 0.182, 0.025, 16));
  const sesameGeo = regGeo(new THREE.CapsuleGeometry(0.011, 0.022, 3, 5));

  const pattyGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.185, 0.085, 16));
  const pattySpeckGeo = regGeo(new THREE.SphereGeometry(0.018, 6, 6));
  const grillBarGeo = regGeo(new THREE.BoxGeometry(0.24, 0.014, 0.024));
  const parchmentGeo = regGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.012, 16));

  const tomatoGeo = regGeo(new THREE.SphereGeometry(0.155, 16, 12));
  const tomatoSliceGeo = regGeo(new THREE.CylinderGeometry(0.15, 0.15, 0.036, 16));
  const tomatoInnerGeo = regGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.039, 14));
  const tomatoLeafGeo = regGeo(new THREE.ConeGeometry(0.028, 0.09, 5));
  const stemGeo = regGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.055, 6));

  const lettuceCoreGeo = regGeo(new THREE.SphereGeometry(0.125, 12, 10));
  const lettucePetalGeo = regGeo(new THREE.SphereGeometry(0.095, 10, 8));
  const lettuceRibbonGeo = regGeo(new THREE.BoxGeometry(0.16, 0.03, 0.055));

  const doughMainGeo = regGeo(new THREE.SphereGeometry(0.185, 16, 12));
  const doughFlourGeo = regGeo(new THREE.CircleGeometry(0.14, 14));

  const plateBaseGeo = regGeo(new THREE.CylinderGeometry(0.29, 0.23, 0.042, 22));
  const plateRimGeo = regGeo(new THREE.TorusGeometry(0.275, 0.018, 8, 24));

  const berryPoints = [
    new THREE.Vector2(0.002, 0),
    new THREE.Vector2(0.07, 0.03),
    new THREE.Vector2(0.115, 0.095),
    new THREE.Vector2(0.135, 0.17),
    new THREE.Vector2(0.115, 0.23),
    new THREE.Vector2(0.06, 0.26),
    new THREE.Vector2(0.002, 0.27),
  ];
  const berryGeo = regGeo(new THREE.LatheGeometry(berryPoints, 14));
  const berrySeedGeo = regGeo(new THREE.SphereGeometry(0.012, 6, 5));
  const berryLeafGeo = regGeo(new THREE.ConeGeometry(0.032, 0.085, 5));

  function enableShadows(group: THREE.Group): void {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  function addPlateBase(g: THREE.Group): void {
    const base = new THREE.Mesh(plateBaseGeo, matPlate);
    base.position.y = 0.021;
    const rim = new THREE.Mesh(plateRimGeo, matPlateRim);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.044;
    g.add(base, rim);
  }

  function addSesameCrown(g: THREE.Group, yOffset: number): void {
    const dome = new THREE.Mesh(bunDomeGeo, matBunTop);
    dome.position.y = yOffset;
    dome.scale.set(1.06, 0.85, 1.06);
    g.add(dome);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const ring = i % 2 === 0 ? 0.085 : 0.132;
      const s = new THREE.Mesh(sesameGeo, matSesame);
      s.position.set(
        Math.cos(a) * ring,
        yOffset + (i % 2 === 0 ? 0.138 : 0.106),
        Math.sin(a) * ring
      );
      s.rotation.set(Math.PI * 0.42, a, 0.2);
      g.add(s);
    }
  }

  function addGrillMarks(g: THREE.Group, yOffset: number): void {
    [-0.065, 0, 0.065].forEach((oz) => {
      const bar = new THREE.Mesh(grillBarGeo, matGrillMark);
      bar.position.set(0, yOffset, oz);
      bar.scale.x = oz === 0 ? 1.05 : 0.8;
      bar.rotation.y = 0.22;
      g.add(bar);
    });
  }

  function createTomatoSliceMesh(): THREE.Group {
    const sg = new THREE.Group();
    const outer = new THREE.Mesh(tomatoSliceGeo, matTomato);
    const inner = new THREE.Mesh(tomatoInnerGeo, matTomatoInside);
    sg.add(outer, inner);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const seed = new THREE.Mesh(berrySeedGeo, matTomatoSeed);
      seed.position.set(Math.cos(a) * 0.065, 0.02, Math.sin(a) * 0.065);
      sg.add(seed);
    }
    return sg;
  }

  function createLettucePile(yBase: number): THREE.Group {
    const lg = new THREE.Group();
    lg.position.y = yBase;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(lettuceRibbonGeo, i % 2 === 0 ? matLettuceOuter : matLettuceInner);
      rib.position.set(Math.cos(a) * 0.075, 0.018 + (i % 2) * 0.016, Math.sin(a) * 0.075);
      rib.rotation.set(0.18 * (i % 2 === 0 ? 1 : -1), a + 0.5, 0.14);
      lg.add(rib);
    }
    return lg;
  }

  function createFood(
    type: FoodItemId,
    scale = 1,
    plate?: BurgerPlateState
  ): THREE.Group {
    const g = new THREE.Group();
    g.name = `food_${type}`;

    switch (type) {
      case 'bun': {
        const bottom = new THREE.Mesh(bunBaseGeo, matBunBottom);
        bottom.position.y = 0.038;
        const crumb = new THREE.Mesh(bunRingGeo, matBunCrumb);
        crumb.position.y = 0.082;
        g.add(bottom, crumb);
        addSesameCrown(g, 0.085);
        break;
      }

      case 'patty': {
        const paper = new THREE.Mesh(parchmentGeo, matParchment);
        paper.position.y = 0.006;
        const meat = new THREE.Mesh(pattyGeo, matPatty);
        meat.position.y = 0.055;
        g.add(paper, meat);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const r = 0.05 + (i % 3) * 0.042;
          const speck = new THREE.Mesh(pattySpeckGeo, matPattyFat);
          speck.position.set(Math.cos(a) * r, 0.095, Math.sin(a) * r);
          speck.scale.set(1.2, 0.4, 0.9);
          g.add(speck);
        }
        break;
      }

      case 'cooked_patty': {
        const meat = new THREE.Mesh(pattyGeo, matPattyCooked);
        meat.position.y = 0.046;
        meat.scale.set(0.98, 0.88, 0.98);
        g.add(meat);
        addGrillMarks(g, 0.086);
        break;
      }

      case 'burnt_patty': {
        const meat = new THREE.Mesh(pattyGeo, matPattyBurnt);
        meat.position.y = 0.042;
        meat.scale.set(0.94, 0.78, 0.94);
        g.add(meat);
        break;
      }

      case 'tomato': {
        const body = new THREE.Mesh(tomatoGeo, matTomato);
        body.position.y = 0.128;
        body.scale.set(1.06, 0.82, 1.06);
        g.add(body);
        const stem = new THREE.Mesh(stemGeo, matStem);
        stem.position.y = 0.268;
        g.add(stem);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const leafPivot = new THREE.Group();
          leafPivot.position.y = 0.25;
          leafPivot.rotation.y = -a;
          const leaf = new THREE.Mesh(tomatoLeafGeo, matStem);
          leaf.position.set(0.038, 0.0, 0);
          leaf.rotation.z = -Math.PI * 0.46;
          leafPivot.add(leaf);
          g.add(leafPivot);
        }
        break;
      }

      case 'sliced_tomato': {
        const s1 = createTomatoSliceMesh();
        s1.position.set(-0.06, 0.02, 0.02);
        const s2 = createTomatoSliceMesh();
        s2.position.set(0.055, 0.054, -0.025);
        s2.rotation.z = -0.14;
        const s3 = createTomatoSliceMesh();
        s3.position.set(0.0, 0.088, 0.03);
        s3.rotation.x = 0.12;
        g.add(s1, s2, s3);
        break;
      }

      case 'lettuce': {
        const core = new THREE.Mesh(lettuceCoreGeo, matLettuceInner);
        core.position.y = 0.125;
        core.scale.set(1, 0.88, 1);
        g.add(core);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const petal = new THREE.Mesh(
            lettucePetalGeo,
            i % 2 === 0 ? matLettuceOuter : matLettuceInner
          );
          petal.position.set(Math.cos(a) * 0.095, 0.115 + (i % 2) * 0.025, Math.sin(a) * 0.095);
          petal.scale.set(1.08, 0.92, 0.72);
          petal.rotation.y = -a + Math.PI * 0.5;
          petal.rotation.x = 0.35;
          g.add(petal);
        }
        break;
      }

      case 'chopped_lettuce': {
        g.add(createLettucePile(0.015));
        const top = createLettucePile(0.05);
        top.rotation.y = 0.55;
        top.scale.setScalar(0.84);
        g.add(top);
        break;
      }

      case 'dough': {
        const blob = new THREE.Mesh(doughMainGeo, matDough);
        blob.position.y = 0.11;
        blob.scale.set(1.12, 0.62, 1.04);
        const flour = new THREE.Mesh(doughFlourGeo, matFlour);
        flour.position.y = 0.223;
        flour.rotation.x = -Math.PI / 2;
        g.add(blob, flour);
        break;
      }

      case 'strawberry': {
        const body = new THREE.Mesh(berryGeo, matBerry);
        body.position.y = 0.0;
        g.add(body);
        const stem = new THREE.Mesh(stemGeo, matStem);
        stem.position.y = 0.285;
        g.add(stem);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const leafPivot = new THREE.Group();
          leafPivot.position.y = 0.262;
          leafPivot.rotation.y = -a;
          const leaf = new THREE.Mesh(berryLeafGeo, matStem);
          leaf.position.set(0.042, 0.0, 0);
          leaf.rotation.z = -Math.PI * 0.42;
          leafPivot.add(leaf);
          g.add(leafPivot);
        }
        for (let r = 0; r < 2; r++) {
          const count = r === 0 ? 6 : 7;
          const radius = r === 0 ? 0.105 : 0.125;
          const y = r === 0 ? 0.095 : 0.175;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + r * 0.45;
            const seed = new THREE.Mesh(berrySeedGeo, matBerrySeed);
            seed.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
            g.add(seed);
          }
        }
        break;
      }

      case 'burger_plate': {
        addPlateBase(g);
        let y = 0.048;
        if (plate?.hasBun) {
          const bottom = new THREE.Mesh(bunBaseGeo, matBunBottom);
          bottom.position.y = y + 0.036;
          bottom.scale.set(1.06, 0.96, 1.06);
          g.add(bottom);
          y += 0.072;
        }
        if (plate?.hasLettuce) {
          const letPile = createLettucePile(y);
          letPile.scale.set(1.16, 1, 1.16);
          g.add(letPile);
          y += 0.048;
        }
        if (plate?.hasPatty) {
          const meat = new THREE.Mesh(pattyGeo, matPattyCooked);
          meat.position.y = y + 0.042;
          meat.scale.set(1.02, 0.9, 1.02);
          g.add(meat);
          addGrillMarks(g, y + 0.082);
          y += 0.084;
        }
        if (plate?.hasTomato) {
          const s1 = createTomatoSliceMesh();
          s1.position.set(-0.045, y + 0.018, 0.02);
          const s2 = createTomatoSliceMesh();
          s2.position.set(0.048, y + 0.028, -0.025);
          g.add(s1, s2);
          y += 0.045;
        }
        break;
      }

      case 'classic_burger': {
        addPlateBase(g);
        let y = 0.048;
        const bottom = new THREE.Mesh(bunBaseGeo, matBunBottom);
        bottom.position.y = y + 0.038;
        bottom.scale.set(1.08, 1, 1.08);
        g.add(bottom);
        y += 0.072;

        const letPile = createLettucePile(y);
        letPile.scale.set(1.22, 1.1, 1.22);
        g.add(letPile);
        y += 0.046;

        const meat = new THREE.Mesh(pattyGeo, matPattyCooked);
        meat.position.y = y + 0.046;
        meat.scale.set(1.05, 0.95, 1.05);
        g.add(meat);
        addGrillMarks(g, y + 0.088);
        y += 0.088;

        const s1 = createTomatoSliceMesh();
        s1.position.set(-0.045, y + 0.018, 0.025);
        const s2 = createTomatoSliceMesh();
        s2.position.set(0.045, y + 0.022, -0.022);
        g.add(s1, s2);
        y += 0.046;

        addSesameCrown(g, y);
        break;
      }

      case 'raw_pizza': {
        const base = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.24, 0.25, 0.036, 20)), matDough);
        base.position.y = 0.02;
        const sauce = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.205, 0.205, 0.015, 18)), matSauce);
        sauce.position.y = 0.042;
        g.add(base, sauce);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.3;
          const sl = createTomatoSliceMesh();
          sl.scale.setScalar(0.55);
          sl.position.set(Math.cos(a) * 0.1, 0.056, Math.sin(a) * 0.1);
          g.add(sl);
        }
        break;
      }

      case 'pizza': {
        addPlateBase(g);
        const crust = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.215, 0.034, 8, 22)), matCrust);
        crust.rotation.x = Math.PI / 2;
        crust.position.y = 0.068;
        const pie = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.215, 0.22, 0.032, 20)), matCheese);
        pie.position.y = 0.062;
        g.add(crust, pie);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const r = i === 0 ? 0.0 : 0.115;
          const pep = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 12)), matSauce);
          pep.position.set(Math.cos(a) * r, 0.082, Math.sin(a) * r);
          g.add(pep);
        }
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.6;
          const leaf = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.045, 0.01, 0.025)), matStem);
          leaf.position.set(Math.cos(a) * 0.075, 0.086, Math.sin(a) * 0.075);
          leaf.rotation.y = a;
          g.add(leaf);
        }
        break;
      }

      case 'raw_pancake': {
        const batter = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.2, 0.22, 0.052, 18)), matBatter);
        batter.position.y = 0.026;
        const berry = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.075, 10, 8)), matBerry);
        berry.position.set(0, 0.075, 0);
        g.add(batter, berry);
        break;
      }

      case 'strawberry_pancake': {
        addPlateBase(g);
        const cakeGeo = regGeo(new THREE.CylinderGeometry(0.21, 0.215, 0.052, 20));
        for (let i = 0; i < 3; i++) {
          const cake = new THREE.Mesh(cakeGeo, matPancake);
          cake.position.y = 0.07 + i * 0.05;
          cake.scale.setScalar(1 - i * 0.04);
          g.add(cake);
        }
        const syrupTop = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.145, 0.16, 0.018, 18)), matSyrup);
        syrupTop.position.y = 0.205;
        const butter = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.075, 0.036, 0.075)), matButter);
        butter.position.set(-0.055, 0.228, 0.025);
        butter.rotation.y = 0.35;
        const topBerry = new THREE.Mesh(berryGeo, matBerry);
        topBerry.scale.setScalar(0.68);
        topBerry.position.set(0.048, 0.205, -0.02);
        const topLeaf = new THREE.Mesh(berryLeafGeo, matStem);
        topLeaf.position.set(0.048, 0.39, -0.02);
        g.add(syrupTop, butter, topBerry, topLeaf);
        break;
      }

      case 'burnt_food': {
        addPlateBase(g);
        const lump = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.075, 14)), matPattyBurnt);
        lump.position.y = 0.075;
        g.add(lump);
        break;
      }
    }

    g.scale.setScalar(scale);
    enableShadows(g);
    return g;
  }

  return {
    createFood,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
