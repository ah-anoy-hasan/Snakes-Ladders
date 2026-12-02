import * as THREE from 'three';

const FACE_PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [
    [0.28, 0.28],
    [0.72, 0.72],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.28, 0.24],
    [0.72, 0.24],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.76],
    [0.72, 0.76],
  ],
};

function createDiceFaceTexture(value: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory die body
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, size, size);

  // Soft beveled edge shading
  ctx.strokeStyle = '#DDD4C3';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  const pips = FACE_PIP_COORDS[value] || FACE_PIP_COORDS[1];
  ctx.fillStyle = value === 1 ? '#C84B31' : '#232925';
  const radius = value === 1 ? 28 : 21;

  pips.forEach(([nx, ny]) => {
    ctx.beginPath();
    ctx.arc(nx * size, ny * size, radius, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * BoxGeometry material indices:
 * 0: +X (right)  -> 3
 * 1: -X (left)   -> 4
 * 2: +Y (top)    -> 1
 * 3: -Y (bottom) -> 6
 * 4: +Z (front)  -> 2
 * 5: -Z (back)   -> 5
 */
export function getTargetEulerForDiceFace(value: number): THREE.Euler {
  switch (value) {
    case 1:
      return new THREE.Euler(0, 0, 0);
    case 6:
      return new THREE.Euler(Math.PI, 0, 0);
    case 2:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 5:
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 3:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 4:
      return new THREE.Euler(0, 0, -Math.PI / 2);
    default:
      return new THREE.Euler(0, 0, 0);
  }
}

export interface BuiltDice3D {
  root: THREE.Group;
  mesh: THREE.Mesh;
  meshes: THREE.Mesh[];
  dispose: () => void;
}

export function buildDice3D(
  maxAnisotropy: number,
  diceCount: 1 | 2 = 1
): BuiltDice3D {
  const root = new THREE.Group();
  const isDual = diceCount === 2;
  // Dice rests on a decorative corner tray pad near front-right of board
  const trayRadius = isDual ? 1.24 : 0.95;
  const trayGeo = new THREE.CylinderGeometry(trayRadius, trayRadius + 0.08, 0.14, 32);
  const trayMat = new THREE.MeshStandardMaterial({
    color: '#6B4626',
    roughness: 0.55,
    metalness: 0.08,
  });
  const trayFeltGeo = new THREE.CylinderGeometry(
    trayRadius - 0.11,
    trayRadius - 0.11,
    0.02,
    32
  );
  const trayFeltMat = new THREE.MeshStandardMaterial({
    color: '#2F6B4F',
    roughness: 0.9,
    metalness: 0.0,
  });

  const tray = new THREE.Mesh(trayGeo, trayMat);
  tray.position.y = -0.31;
  tray.castShadow = true;
  tray.receiveShadow = true;

  const felt = new THREE.Mesh(trayFeltGeo, trayFeltMat);
  felt.position.y = -0.23;
  felt.receiveShadow = true;

  root.add(tray, felt);

  const faceOrder = [3, 4, 1, 6, 2, 5];
  const textures = faceOrder.map((val) => createDiceFaceTexture(val, maxAnisotropy));
  const faceMaterials = textures.map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.04,
      })
  );

  const dieSize = isDual ? 0.72 : 0.82;
  const dieGeo = new THREE.BoxGeometry(dieSize, dieSize, dieSize);
  const meshes: THREE.Mesh[] = [];

  if (isDual) {
    [-0.46, 0.46].forEach((offsetX, idx) => {
      const m = new THREE.Mesh(dieGeo, faceMaterials);
      m.position.set(offsetX, 0.16, idx === 0 ? -0.14 : 0.14);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      meshes.push(m);
    });
  } else {
    const m = new THREE.Mesh(dieGeo, faceMaterials);
    m.position.set(0, 0.19, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    meshes.push(m);
  }

  const dispose = () => {
    trayGeo.dispose();
    trayMat.dispose();
    trayFeltGeo.dispose();
    trayFeltMat.dispose();
    dieGeo.dispose();
    faceMaterials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { root, mesh: meshes[0], meshes, dispose };
}
