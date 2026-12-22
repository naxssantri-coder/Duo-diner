import * as THREE from 'three';

export interface WorldProgressBar {
  group: THREE.Group;
  setProgress: (ratio: number, colorHex: string) => void;
  setVisible: (visible: boolean) => void;
  faceCamera: (cameraQuat: THREE.Quaternion) => void;
  dispose: () => void;
}

export function createWorldProgressBar(width = 0.92, height = 0.16): WorldProgressBar {
  const group = new THREE.Group();
  group.visible = false;

  const borderGeo = new THREE.PlaneGeometry(width + 0.08, height + 0.08);
  const borderMat = new THREE.MeshBasicMaterial({
    color: '#3f2b22',
    side: THREE.DoubleSide,
  });
  const border = new THREE.Mesh(borderGeo, borderMat);
  border.position.z = -0.002;

  const bgGeo = new THREE.PlaneGeometry(width, height);
  const bgMat = new THREE.MeshBasicMaterial({
    color: '#f2e4ce',
    side: THREE.DoubleSide,
  });
  const bg = new THREE.Mesh(bgGeo, bgMat);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  // Pivot left-edge at X=0 so scale.x smoothly fills left-to-right
  fillGeo.translate(width / 2, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({
    color: '#f29f4b',
    side: THREE.DoubleSide,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.set(-width / 2, 0, 0.004);

  group.add(border, bg, fill);

  return {
    group,
    setProgress: (ratio: number, colorHex: string) => {
      const clamped = Math.max(0.02, Math.min(1, ratio));
      fill.scale.x = clamped;
      fillMat.color.set(colorHex);
    },
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    faceCamera: (cameraQuat: THREE.Quaternion) => {
      group.quaternion.copy(cameraQuat);
    },
    dispose: () => {
      borderGeo.dispose();
      borderMat.dispose();
      bgGeo.dispose();
      bgMat.dispose();
      fillGeo.dispose();
      fillMat.dispose();
    },
  };
}
