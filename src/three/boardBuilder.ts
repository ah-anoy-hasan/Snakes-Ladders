import * as THREE from 'three';
import {
  BOARD_SURFACE_Y,
  clampTotalSquares,
  createSlideCurve3D,
  createSnakeCurve3D,
  DEFAULT_TOTAL_SQUARES,
  evalLadder3D,
  getBoardDimensions,
  getBoardSpan,
  getConnectionMapForMode,
  getConnectionsByType,
  getConnectionsForMode,
  getSlotGridCoords,
  getSlotWorldPos,
  getSquareGridCoords,
  getSquareWorldPos,
  getTileScale,
  getTileSize,
} from '../data/board';
import { getCharacterById } from '../data/characters';
import { BoardConnection, GameMode, Player } from '../types/game';

const TILE_COLORS = ['#F6ECD6', '#C6E3CC', '#F7D8B6', '#C6DDF0'];
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function createTileTexture(
  square: number,
  totalSquares: number,
  bgColor: string,
  connection: BoardConnection | undefined,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(92, 74, 52, 0.34)';
  ctx.lineWidth = 7;
  ctx.strokeRect(3.5, 3.5, size - 7, size - 7);

  if (square === 1) {
    ctx.fillStyle = '#2F6B4F';
    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('START', size - 20, size - 18);
  } else if (square === totalSquares) {
    ctx.save();
    ctx.translate(size / 2, size / 2 + 12);
    ctx.fillStyle = '#E5A92D';
    ctx.strokeStyle = '#9C6608';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 46 : 21;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#8C5B06';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('GOAL', size - 20, size - 16);
  }

  ctx.fillStyle =
    square === totalSquares ? '#6B4102' : square === 1 ? '#143D29' : '#171C18';
  ctx.font = '800 62px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(square), 18, 14);

  if (connection) {
    ctx.fillStyle = connection.type === 'ladder' ? '#2F6B4F' : '#C84B31';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(connection.type === 'ladder' ? '▲' : '▼', size - 18, 18);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function buildWoodMaterial(colorHex: string, roughness = 0.58): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness: 0.04,
  });
}

function build3DLadder(
  ladder: BoardConnection,
  totalSquares: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const s = Math.max(0.74, getTileScale(totalSquares));
  const start = evalLadder3D(ladder.from, ladder.to, 0, totalSquares);
  const end = evalLadder3D(ladder.from, ladder.to, 1, totalSquares);

  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
  const halfWidth = 0.21 * s;

  const railMat = new THREE.MeshStandardMaterial({
    color: ladder.color,
    roughness: 0.48,
    metalness: 0.05,
  });
  const rungMat = new THREE.MeshStandardMaterial({
    color: ladder.secondaryColor || '#C68B53',
    roughness: 0.42,
    metalness: 0.05,
  });
  disposables.materials.push(railMat, rungMat);

  const sampleCount = 16;
  [-1, 1].forEach((side) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= sampleCount; i++) {
      const t = i / sampleCount;
      const p = evalLadder3D(ladder.from, ladder.to, t, totalSquares);
      p.addScaledVector(perp, side * halfWidth);
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const railGeo = new THREE.TubeGeometry(curve, 24, 0.042 * s, 10, false);
    disposables.geometries.push(railGeo);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    group.add(railMesh);
  });

  const rungCount = Math.max(4, Math.floor(length / (0.42 * s)));
  const rungGeo = new THREE.CylinderGeometry(
    0.032 * s,
    0.032 * s,
    halfWidth * 2 + 0.04 * s,
    10
  );
  rungGeo.rotateZ(Math.PI / 2);
  disposables.geometries.push(rungGeo);

  const rungAxis = new THREE.Vector3(1, 0, 0);
  const rungQuat = new THREE.Quaternion().setFromUnitVectors(rungAxis, perp);

  for (let i = 1; i <= rungCount; i++) {
    const t = i / (rungCount + 1);
    const center = evalLadder3D(ladder.from, ladder.to, t, totalSquares);
    const rungMesh = new THREE.Mesh(rungGeo, rungMat);
    rungMesh.position.copy(center);
    rungMesh.quaternion.copy(rungQuat);
    rungMesh.castShadow = true;
    rungMesh.receiveShadow = true;
    group.add(rungMesh);
  }

  return { group, materials: [railMat, rungMat] };
}

function build3DSnake(
  snake: BoardConnection,
  totalSquares: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const s = Math.max(0.74, getTileScale(totalSquares));
  const curve = createSnakeCurve3D(snake.from, snake.to, totalSquares);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: snake.color,
    roughness: 0.36,
    metalness: 0.06,
  });
  const spotMat = new THREE.MeshStandardMaterial({
    color: snake.secondaryColor || '#DDF5E4',
    roughness: 0.45,
    metalness: 0.02,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.2 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#1F2421', roughness: 0.15 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: '#F598A8', roughness: 0.6 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: '#E04862', roughness: 0.3 });

  disposables.materials.push(bodyMat, spotMat, eyeWhiteMat, pupilMat, cheekMat, tongueMat);

  const tubeGeo = new THREE.TubeGeometry(curve, 52, 0.095 * s, 14, false);
  disposables.geometries.push(tubeGeo);
  const bodyMesh = new THREE.Mesh(tubeGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  const spotGeo = new THREE.SphereGeometry(0.055 * s, 10, 10);
  disposables.geometries.push(spotGeo);
  for (let i = 1; i <= 7; i++) {
    const t = 0.12 + (i / 8) * 0.76;
    const pt = curve.getPointAt(t);
    const spot = new THREE.Mesh(spotGeo, spotMat);
    spot.position.set(pt.x, pt.y + 0.075 * s, pt.z);
    spot.scale.set(1, 0.45, 1);
    group.add(spot);
  }

  const tailPos = curve.getPointAt(1);
  const tailTangent = curve.getTangentAt(1);
  const tailGeo = new THREE.ConeGeometry(0.095 * s, 0.24 * s, 12);
  tailGeo.rotateX(Math.PI / 2);
  disposables.geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.position.copy(tailPos);
  tailMesh.lookAt(tailPos.clone().add(tailTangent));
  tailMesh.castShadow = true;
  group.add(tailMesh);

  const headPos = curve.getPointAt(0);
  const headTangent = curve.getTangentAt(0);
  const lookTarget = headPos.clone().sub(new THREE.Vector3(headTangent.x, 0, headTangent.z));

  const headGroup = new THREE.Group();
  headGroup.position.set(headPos.x, headPos.y + 0.05 * s, headPos.z);
  headGroup.lookAt(lookTarget.x, headPos.y + 0.05 * s, lookTarget.z);
  headGroup.scale.setScalar(s);

  const headGeo = new THREE.SphereGeometry(0.185, 18, 14);
  disposables.geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, bodyMat);
  headMesh.scale.set(1.05, 0.82, 1.18);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const eyeGeo = new THREE.SphereGeometry(0.055, 12, 12);
  const pupilGeo = new THREE.SphereGeometry(0.03, 10, 10);
  const cheekGeo = new THREE.SphereGeometry(0.038, 10, 10);
  disposables.geometries.push(eyeGeo, pupilGeo, cheekGeo);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    eye.position.set(side * 0.088, 0.08, 0.09);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * 0.09, 0.085, 0.135);
    headGroup.add(pupil);

    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.position.set(side * 0.14, -0.01, 0.08);
    cheek.scale.set(1, 0.7, 0.8);
    headGroup.add(cheek);
  });

  const tongueStemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6);
  tongueStemGeo.rotateX(Math.PI / 2);
  disposables.geometries.push(tongueStemGeo);
  const tongueStem = new THREE.Mesh(tongueStemGeo, tongueMat);
  tongueStem.position.set(0, -0.04, 0.24);
  headGroup.add(tongueStem);

  group.add(headGroup);

  return { group, materials: [bodyMat, spotMat] };
}

/**
 * Builds a colorful, twist-free 3D playground slide trough with elevated entry deck,
 * support legs, and curved side rails.
 */
function build3DSlide(
  slide: BoardConnection,
  totalSquares: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): { group: THREE.Group; materials: THREE.MeshStandardMaterial[] } {
  const group = new THREE.Group();
  const s = Math.max(0.74, getTileScale(totalSquares));
  const curve = createSlideCurve3D(slide.from, slide.to, totalSquares);

  const chuteMat = new THREE.MeshStandardMaterial({
    color: slide.color,
    roughness: 0.24,
    metalness: 0.08,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: slide.secondaryColor || '#FFFFFF',
    roughness: 0.35,
    metalness: 0.18,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: '#D8CFC0',
    roughness: 0.42,
    metalness: 0.35,
  });
  disposables.materials.push(chuteMat, railMat, postMat);

  const segments = 40;
  const wIn = 0.145 * s;
  const wOut = 0.19 * s;
  const hWall = 0.11 * s;
  const hFloor = -0.04 * s;

  const profile: Array<[number, number]> = [
    [-wOut, hWall],
    [-wOut, hFloor],
    [wOut, hFloor],
    [wOut, hWall],
    [wIn, hWall],
    [wIn, 0],
    [-wIn, 0],
    [-wIn, hWall],
  ];
  const ringLen = profile.length;

  const positions: number[] = [];
  const indices: number[] = [];

  const rightVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const vert = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();

    rightVec.crossVectors(tan, WORLD_UP);
    if (rightVec.lengthSq() < 1e-5) {
      rightVec.set(1, 0, 0);
    } else {
      rightVec.normalize();
    }
    upVec.crossVectors(rightVec, tan).normalize();

    for (let j = 0; j < ringLen; j++) {
      const [rx, uy] = profile[j];
      vert
        .copy(pt)
        .addScaledVector(rightVec, rx)
        .addScaledVector(upVec, uy);
      positions.push(vert.x, vert.y, vert.z);
    }
  }

  for (let i = 0; i < segments; i++) {
    const rowA = i * ringLen;
    const rowB = (i + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const nextJ = (j + 1) % ringLen;
      const a0 = rowA + j;
      const a1 = rowA + nextJ;
      const b0 = rowB + j;
      const b1 = rowB + nextJ;
      indices.push(a0, b0, a1);
      indices.push(a1, b0, b1);
    }
  }

  const startCenterIdx = positions.length / 3;
  const pStart = curve.getPointAt(0);
  positions.push(pStart.x, pStart.y + 0.02 * s, pStart.z);
  const endCenterIdx = positions.length / 3;
  const pEnd = curve.getPointAt(1);
  positions.push(pEnd.x, pEnd.y + 0.02 * s, pEnd.z);

  for (let j = 0; j < ringLen; j++) {
    const nextJ = (j + 1) % ringLen;
    indices.push(startCenterIdx, nextJ, j);
    const endRingStart = segments * ringLen;
    indices.push(endCenterIdx, endRingStart + j, endRingStart + nextJ);
  }

  const chuteGeo = new THREE.BufferGeometry();
  chuteGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  chuteGeo.setIndex(indices);
  chuteGeo.computeVertexNormals();
  disposables.geometries.push(chuteGeo);

  const chuteMesh = new THREE.Mesh(chuteGeo, chuteMat);
  chuteMesh.castShadow = true;
  chuteMesh.receiveShadow = true;
  group.add(chuteMesh);

  [-1, 1].forEach((side) => {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      rightVec.crossVectors(tan, WORLD_UP).normalize();
      upVec.crossVectors(rightVec, tan).normalize();
      railPts.push(
        pt
          .clone()
          .addScaledVector(rightVec, side * ((wIn + wOut) / 2))
          .addScaledVector(upVec, hWall + 0.01 * s)
      );
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railGeo = new THREE.TubeGeometry(railCurve, 28, 0.026 * s, 8, false);
    disposables.geometries.push(railGeo);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.castShadow = true;
    group.add(railMesh);
  });

  const topPt = curve.getPointAt(0);
  const topTan = curve.getTangentAt(0).normalize();
  const topRight = new THREE.Vector3().crossVectors(topTan, WORLD_UP).normalize();

  const deckGeo = new THREE.BoxGeometry(0.46 * s, 0.06 * s, 0.34 * s);
  disposables.geometries.push(deckGeo);
  const deck = new THREE.Mesh(deckGeo, railMat);
  deck.position.set(topPt.x, topPt.y - 0.03 * s, topPt.z);
  deck.lookAt(topPt.x + topTan.x, topPt.y - 0.03 * s, topPt.z + topTan.z);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const supportSamples = [
    { pt: topPt.clone().addScaledVector(topRight, 0.16 * s), r: 0.028 * s },
    { pt: topPt.clone().addScaledVector(topRight, -0.16 * s), r: 0.028 * s },
    { pt: curve.getPointAt(0.38), r: 0.03 * s },
  ];

  supportSamples.forEach(({ pt, r }) => {
    const height = Math.max(0.05 * s, pt.y - BOARD_SURFACE_Y);
    const legGeo = new THREE.CylinderGeometry(r, r * 1.15, height, 10);
    disposables.geometries.push(legGeo);
    const leg = new THREE.Mesh(legGeo, postMat);
    leg.position.set(pt.x, BOARD_SURFACE_Y + height / 2, pt.z);
    leg.castShadow = true;
    group.add(leg);
  });

  const hoopGeo = new THREE.TorusGeometry(0.08 * s, 0.02 * s, 8, 16, Math.PI);
  disposables.geometries.push(hoopGeo);
  [-1, 1].forEach((side) => {
    const hoop = new THREE.Mesh(hoopGeo, chuteMat);
    const p = topPt.clone().addScaledVector(topRight, side * 0.175 * s);
    hoop.position.set(p.x, p.y + 0.11 * s, p.z);
    hoop.lookAt(p.x + topRight.x, p.y + 0.11 * s, p.z + topRight.z);
    hoop.castShadow = true;
    group.add(hoop);
  });

  return { group, materials: [chuteMat, railMat] };
}

export interface BuiltBoard3D {
  root: THREE.Group;
  setHighlightedConnection: (connId: string | null) => void;
  updateOccupiedSquares: (players: Player[], activePlayerId?: string) => void;
  dispose: () => void;
}

export function buildBoard3D(
  maxAnisotropy: number,
  gameMode: GameMode = 'snakes',
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): BuiltBoard3D {
  const safeTotal = clampTotalSquares(totalSquares);
  const { totalSlots } = getBoardDimensions(safeTotal);
  const tileSize = getTileSize(safeTotal);
  const { width: boardSpanX, depth: boardSpanZ } = getBoardSpan(safeTotal);

  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Rich matte tabletop studio floor plane
  const tableGeo = new THREE.CircleGeometry(75, 64);
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = new THREE.MeshStandardMaterial({
    color: '#C7B8A1',
    roughness: 0.9,
    metalness: 0.0,
  });
  geometries.push(tableGeo);
  materials.push(tableMat);
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = -0.38;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // 2. Rich Walnut Board Plinth & Outer Frame
  const frameThickness = 0.52;
  const plinthGeo = new THREE.BoxGeometry(boardSpanX + 0.18, 0.34, boardSpanZ + 0.18);
  const plinthMat = buildWoodMaterial('#4F3017', 0.52);
  geometries.push(plinthGeo);
  materials.push(plinthMat);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const railMat = buildWoodMaterial('#6B3F1D', 0.38);
  const cornerBrassMat = new THREE.MeshStandardMaterial({
    color: '#D5A74B',
    roughness: 0.28,
    metalness: 0.78,
  });
  materials.push(railMat, cornerBrassMat);

  const longRailGeo = new THREE.BoxGeometry(boardSpanX + frameThickness * 2, 0.44, frameThickness);
  const sideRailGeo = new THREE.BoxGeometry(frameThickness, 0.44, boardSpanZ);
  const cornerCapGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.49, 16);
  geometries.push(longRailGeo, sideRailGeo, cornerCapGeo);

  const halfOuterX = boardSpanX / 2 + frameThickness / 2;
  const halfOuterZ = boardSpanZ / 2 + frameThickness / 2;

  const northRail = new THREE.Mesh(longRailGeo, railMat);
  northRail.position.set(0, -0.14, -halfOuterZ);
  northRail.castShadow = true;
  northRail.receiveShadow = true;

  const southRail = new THREE.Mesh(longRailGeo, railMat);
  southRail.position.set(0, -0.14, halfOuterZ);
  southRail.castShadow = true;
  southRail.receiveShadow = true;

  const westRail = new THREE.Mesh(sideRailGeo, railMat);
  westRail.position.set(-halfOuterX, -0.14, 0);
  westRail.castShadow = true;
  westRail.receiveShadow = true;

  const eastRail = new THREE.Mesh(sideRailGeo, railMat);
  eastRail.position.set(halfOuterX, -0.14, 0);
  eastRail.castShadow = true;
  eastRail.receiveShadow = true;

  root.add(northRail, southRail, westRail, eastRail);

  [
    [-halfOuterX, -halfOuterZ],
    [halfOuterX, -halfOuterZ],
    [-halfOuterX, halfOuterZ],
    [halfOuterX, halfOuterZ],
  ].forEach(([cx, cz]) => {
    const cap = new THREE.Mesh(cornerCapGeo, cornerBrassMat);
    cap.position.set(cx, -0.13, cz);
    cap.castShadow = true;
    root.add(cap);
  });

  // 3. Individual Raised 3D Tiles (numbered 1..totalSquares + decorative wood inlay spacers if non-square)
  const tileGeo = new THREE.BoxGeometry(tileSize * 0.945, 0.08, tileSize * 0.945);
  const tileSideMat = new THREE.MeshStandardMaterial({
    color: '#D5CCB9',
    roughness: 0.72,
    metalness: 0.02,
  });
  const inlayTileMat = new THREE.MeshStandardMaterial({
    color: '#A98A63',
    roughness: 0.65,
    metalness: 0.04,
  });
  geometries.push(tileGeo);
  materials.push(tileSideMat, inlayTileMat);

  const connMap = getConnectionMapForMode(gameMode, safeTotal);

  for (let sq = 1; sq <= safeTotal; sq++) {
    const pos = getSquareWorldPos(sq, safeTotal);
    const { rowFromTop, col } = getSquareGridCoords(sq, safeTotal);
    const bgColor =
      sq === safeTotal
        ? '#F4CB68'
        : sq === 1
          ? '#A9DCB6'
          : TILE_COLORS[(rowFromTop * 3 + col) % TILE_COLORS.length];

    const tex = createTileTexture(sq, safeTotal, bgColor, connMap[sq], maxAnisotropy);
    textures.push(tex);
    const topMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.62,
      metalness: 0.02,
    });
    materials.push(topMat);

    const tileMats = [
      tileSideMat,
      tileSideMat,
      topMat,
      tileSideMat,
      tileSideMat,
      tileSideMat,
    ];
    const tileMesh = new THREE.Mesh(tileGeo, tileMats);
    tileMesh.position.set(pos.x, 0, pos.z);
    tileMesh.receiveShadow = true;
    root.add(tileMesh);
  }

  for (let slot = safeTotal + 1; slot <= totalSlots; slot++) {
    const pos = getSlotWorldPos(slot, safeTotal);
    const { rowFromTop, col } = getSlotGridCoords(slot, safeTotal);
    void rowFromTop;
    void col;
    const spacer = new THREE.Mesh(tileGeo, inlayTileMat);
    spacer.position.set(pos.x, -0.008, pos.z);
    spacer.receiveShadow = true;
    root.add(spacer);
  }

  // 4. 3D Ladders + (Snakes OR Playground Slides)
  const connectionMaterialMap = new Map<string, THREE.MeshStandardMaterial[]>();
  const disposables = { geometries, materials };
  const { ladders, snakes, slides } = getConnectionsByType(safeTotal);
  const activeConnections = getConnectionsForMode(gameMode, safeTotal);

  ladders.forEach((ladder) => {
    const built = build3DLadder(ladder, safeTotal, disposables);
    root.add(built.group);
    connectionMaterialMap.set(ladder.id, built.materials);
  });

  if (gameMode === 'slides') {
    slides.forEach((slide) => {
      const built = build3DSlide(slide, safeTotal, disposables);
      root.add(built.group);
      connectionMaterialMap.set(slide.id, built.materials);
    });
  } else {
    snakes.forEach((snake) => {
      const built = build3DSnake(snake, safeTotal, disposables);
      root.add(built.group);
      connectionMaterialMap.set(snake.id, built.materials);
    });
  }

  const setHighlightedConnection = (connId: string | null) => {
    activeConnections.forEach((conn) => {
      const mats = connectionMaterialMap.get(conn.id);
      if (!mats) return;
      const isLit = conn.id === connId;
      mats.forEach((m) => {
        if (isLit) {
          m.emissive.set(conn.type === 'ladder' ? '#3B8A60' : '#D95D48');
          m.emissiveIntensity = 0.45;
        } else {
          m.emissive.set('#000000');
          m.emissiveIntensity = 0;
        }
      });
    });
  };

  // 5. Character-Matching Square Highlight Pool (zero GC in tick)
  const occupiedGroup = new THREE.Group();
  root.add(occupiedGroup);

  const sqFillSize = tileSize * 0.935;
  const sqFillGeo = new THREE.PlaneGeometry(sqFillSize, sqFillSize);
  sqFillGeo.rotateX(-Math.PI / 2);

  const outerHalf = sqFillSize / 2;
  const innerHalf = sqFillSize * 0.39;
  const borderShape = new THREE.Shape();
  borderShape.moveTo(-outerHalf, -outerHalf);
  borderShape.lineTo(outerHalf, -outerHalf);
  borderShape.lineTo(outerHalf, outerHalf);
  borderShape.lineTo(-outerHalf, outerHalf);
  borderShape.closePath();
  const holePath = new THREE.Path();
  holePath.moveTo(-innerHalf, -innerHalf);
  holePath.lineTo(-innerHalf, innerHalf);
  holePath.lineTo(innerHalf, innerHalf);
  holePath.lineTo(innerHalf, -innerHalf);
  holePath.closePath();
  borderShape.holes.push(holePath);
  const sqBorderGeo = new THREE.ShapeGeometry(borderShape);
  sqBorderGeo.rotateX(-Math.PI / 2);
  geometries.push(sqFillGeo, sqBorderGeo);

  const MAX_HIGHLIGHT_SLOTS = 6;
  const occupiedSlots: Array<{
    group: THREE.Group;
    fillMat: THREE.MeshBasicMaterial;
    borderMat: THREE.MeshBasicMaterial;
  }> = [];

  for (let i = 0; i < MAX_HIGHLIGHT_SLOTS; i++) {
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#D95D76',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const borderMat = new THREE.MeshBasicMaterial({
      color: '#D95D76',
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    materials.push(fillMat, borderMat);

    const g = new THREE.Group();
    const fillMesh = new THREE.Mesh(sqFillGeo, fillMat);
    const borderMesh = new THREE.Mesh(sqBorderGeo, borderMat);
    borderMesh.position.y = 0.001;
    g.add(fillMesh, borderMesh);
    g.visible = false;
    occupiedGroup.add(g);
    occupiedSlots.push({ group: g, fillMat, borderMat });
  }

  let lastOccupiedSig = '';
  const updateOccupiedSquares = (players: Player[], activePlayerId?: string) => {
    const sig = `${activePlayerId ?? ''}|${players
      .map((p) => `${p.id}:${p.position}:${p.characterId}:${p.bankrupt ? 1 : 0}`)
      .join('|')}`;
    if (sig === lastOccupiedSig) return;
    lastOccupiedSig = sig;

    // One winner per occupied square (active player takes priority on shared tiles)
    const sqMap = new Map<number, { color: string; isActive: boolean }>();
    players.forEach((p) => {
      if (p.bankrupt) return;
      const charDef = getCharacterById(p.characterId);
      const isAct = p.id === activePlayerId;
      const prev = sqMap.get(p.position);
      if (!prev || isAct) {
        sqMap.set(p.position, { color: charDef.accentColor, isActive: isAct });
      }
    });

    let slotIdx = 0;
    sqMap.forEach(({ color, isActive }, sq) => {
      if (slotIdx >= MAX_HIGHLIGHT_SLOTS) return;
      const slot = occupiedSlots[slotIdx++];
      const pos = getSquareWorldPos(sq, safeTotal);
      slot.group.position.set(pos.x, BOARD_SURFACE_Y + (isActive ? 0.005 : 0.003), pos.z);
      slot.fillMat.color.set(color);
      slot.fillMat.opacity = isActive ? 0.34 : 0.22;
      slot.borderMat.color.set(color);
      slot.borderMat.opacity = isActive ? 0.96 : 0.78;
      slot.group.visible = true;
    });

    for (let i = slotIdx; i < MAX_HIGHLIGHT_SLOTS; i++) {
      occupiedSlots[i].group.visible = false;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    setHighlightedConnection,
    updateOccupiedSquares,
    dispose,
  };
}
