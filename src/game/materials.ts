import * as THREE from 'three';
import { DinerTextureSet } from './textures';

export interface DinerMaterials {
  floor: THREE.MeshStandardMaterial;
  wallCream: THREE.MeshStandardMaterial;
  wainscoting: THREE.MeshStandardMaterial;
  backsplash: THREE.MeshStandardMaterial;
  woodTrim: THREE.MeshStandardMaterial;
  cabinetSage: THREE.MeshStandardMaterial;
  cabinetCream: THREE.MeshStandardMaterial;
  cabinetCoral: THREE.MeshStandardMaterial;
  butcherBlock: THREE.MeshStandardMaterial;
  crateWood: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  stoveEnamel: THREE.MeshStandardMaterial;
  burnerDark: THREE.MeshStandardMaterial;
  burnerGlow: THREE.MeshStandardMaterial;
  gingham: THREE.MeshStandardMaterial;
  awning: THREE.MeshStandardMaterial;
  chalkboard: THREE.MeshStandardMaterial;
  clockFace: THREE.MeshStandardMaterial;
  plantLeaf: THREE.MeshStandardMaterial;
  plantLeafLight: THREE.MeshStandardMaterial;
  terracottaPot: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  lampShade: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshStandardMaterial;
  trashPastel: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createDinerMaterials(
  tex: DinerTextureSet,
  isSoftwareGl: boolean
): DinerMaterials {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  return {
    floor: reg(
      new THREE.MeshStandardMaterial({
        map: tex.floorTiles,
        roughness: 0.48,
        metalness: 0.02,
      })
    ),
    wallCream: reg(
      new THREE.MeshStandardMaterial({
        color: '#fff5e6',
        roughness: 0.88,
        metalness: 0.0,
      })
    ),
    wainscoting: reg(
      new THREE.MeshStandardMaterial({
        map: tex.wainscoting,
        roughness: 0.72,
        metalness: 0.0,
      })
    ),
    backsplash: reg(
      new THREE.MeshStandardMaterial({
        map: tex.backsplash,
        roughness: 0.25,
        metalness: 0.04,
      })
    ),
    woodTrim: reg(
      new THREE.MeshStandardMaterial({
        color: '#7a4f30',
        roughness: 0.62,
        metalness: 0.0,
      })
    ),
    cabinetSage: reg(
      new THREE.MeshStandardMaterial({
        color: '#7fb39b',
        roughness: 0.6,
        metalness: 0.02,
      })
    ),
    cabinetCream: reg(
      new THREE.MeshStandardMaterial({
        color: '#fff4e4',
        roughness: 0.54,
        metalness: 0.02,
      })
    ),
    cabinetCoral: reg(
      new THREE.MeshStandardMaterial({
        color: '#ea785d',
        roughness: 0.55,
        metalness: 0.02,
      })
    ),
    butcherBlock: reg(
      new THREE.MeshStandardMaterial({
        map: tex.butcherBlock,
        roughness: 0.5,
        metalness: 0.0,
      })
    ),
    crateWood: reg(
      new THREE.MeshStandardMaterial({
        map: tex.crateWood,
        roughness: 0.78,
        metalness: 0.0,
      })
    ),
    chrome: reg(
      new THREE.MeshStandardMaterial({
        color: '#dce4ea',
        roughness: 0.18,
        metalness: 0.92,
      })
    ),
    brass: reg(
      new THREE.MeshStandardMaterial({
        color: '#e6b85a',
        roughness: 0.22,
        metalness: 0.88,
      })
    ),
    ceramicWhite: reg(
      new THREE.MeshStandardMaterial({
        color: '#fffdf8',
        roughness: 0.18,
        metalness: 0.04,
      })
    ),
    stoveEnamel: reg(
      new THREE.MeshStandardMaterial({
        color: '#fbf0df',
        roughness: 0.26,
        metalness: 0.12,
      })
    ),
    burnerDark: reg(
      new THREE.MeshStandardMaterial({
        color: '#34363a',
        roughness: 0.52,
        metalness: 0.72,
      })
    ),
    burnerGlow: reg(
      new THREE.MeshStandardMaterial({
        color: '#463834',
        emissive: new THREE.Color('#ff6b2b'),
        emissiveIntensity: 0.15,
        roughness: 0.45,
        metalness: 0.55,
      })
    ),
    gingham: reg(
      new THREE.MeshStandardMaterial({
        map: tex.gingham,
        roughness: 0.85,
        metalness: 0.0,
      })
    ),
    awning: reg(
      new THREE.MeshStandardMaterial({
        map: tex.awningStripe,
        roughness: 0.82,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    ),
    chalkboard: reg(
      new THREE.MeshStandardMaterial({
        map: tex.chalkboard,
        roughness: 0.9,
        metalness: 0.0,
      })
    ),
    clockFace: reg(
      new THREE.MeshStandardMaterial({
        map: tex.clockFace,
        roughness: 0.42,
        metalness: 0.02,
      })
    ),
    plantLeaf: reg(
      new THREE.MeshStandardMaterial({
        color: '#5fa165',
        roughness: 0.62,
        metalness: 0.0,
      })
    ),
    plantLeafLight: reg(
      new THREE.MeshStandardMaterial({
        color: '#7cc076',
        roughness: 0.58,
        metalness: 0.0,
      })
    ),
    terracottaPot: reg(
      new THREE.MeshStandardMaterial({
        color: '#d47c5d',
        roughness: 0.78,
        metalness: 0.0,
      })
    ),
    soil: reg(
      new THREE.MeshStandardMaterial({
        color: '#573c2a',
        roughness: 0.95,
        metalness: 0.0,
      })
    ),
    sidewalk: reg(
      new THREE.MeshStandardMaterial({
        map: tex.sidewalkTile,
        roughness: 0.88,
        metalness: 0.0,
      })
    ),
    grass: reg(
      new THREE.MeshStandardMaterial({
        color: '#a8cf8f',
        roughness: 0.92,
        metalness: 0.0,
      })
    ),
    lampBulb: reg(
      new THREE.MeshStandardMaterial({
        color: '#fff6d8',
        emissive: new THREE.Color('#ffda8e'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    ),
    lampShade: reg(
      new THREE.MeshStandardMaterial({
        color: '#f7a582',
        roughness: 0.35,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    ),
    glass: reg(
      new THREE.MeshPhysicalMaterial({
        color: '#d8f1f8',
        roughness: 0.08,
        metalness: 0.0,
        transparent: true,
        opacity: isSoftwareGl ? 0.32 : 0.42,
        depthWrite: false,
      })
    ),
    water: reg(
      new THREE.MeshStandardMaterial({
        color: '#88d8f5',
        roughness: 0.14,
        metalness: 0.08,
        transparent: true,
        opacity: 0.78,
      })
    ),
    trashPastel: reg(
      new THREE.MeshStandardMaterial({
        color: '#7eb7a6',
        roughness: 0.36,
        metalness: 0.18,
      })
    ),
    contactShadow: reg(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    ),
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
