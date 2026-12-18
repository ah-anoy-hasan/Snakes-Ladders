import * as THREE from 'three';
import {
  MONOPOLY_BOARD_SPAN,
  MONOPOLY_CORNER_SIZE,
  MONOPOLY_EDGE_WIDTH,
  MONOPOLY_GROUP_COLORS,
  MONOPOLY_SPACES,
  getMonopolySpaceLayout,
} from '../data/monopoly';
import { getCharacterById } from '../data/characters';
import { MonopolyOwnership, MonopolySpace, Player } from '../types/game';

function createMonopolyTileTexture(
  space: MonopolySpace,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const isCorner =
    space.kind === 'go' ||
    space.kind === 'jail' ||
    space.kind === 'free_parking' ||
    space.kind === 'go_to_jail';

  const w = 384;
  const h = isCorner ? 384 : 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Crisp bright parchment tile for maximum text legibility
  ctx.fillStyle = '#FCF9F0';
  ctx.fillRect(0, 0, w, h);

  // Outer dark hairline
  ctx.strokeStyle = '#1D221F';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (space.kind === 'go') {
    ctx.fillStyle = '#E3F2E7';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#184A32';
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLLECT $200', w / 2, 72);

    ctx.fillStyle = '#C22E20';
    ctx.font = '900 118px "Fraunces", Georgia, serif';
    ctx.fillText('GO', w / 2, 224);

    ctx.fillStyle = '#C22E20';
    ctx.beginPath();
    ctx.moveTo(74, 304);
    ctx.lineTo(156, 266);
    ctx.lineTo(156, 290);
    ctx.lineTo(310, 290);
    ctx.lineTo(310, 318);
    ctx.lineTo(156, 318);
    ctx.lineTo(156, 342);
    ctx.closePath();
    ctx.fill();
  } else if (space.kind === 'jail') {
    ctx.fillStyle = '#F7F1E3';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#E07A22';
    ctx.fillRect(130, 18, 236, 236);
    ctx.strokeStyle = '#1A1F1C';
    ctx.lineWidth = 7;
    ctx.strokeRect(130, 18, 236, 236);

    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(168, 48, 160, 146);
    ctx.strokeStyle = '#1A1F1C';
    ctx.lineWidth = 9;
    for (let bx = 194; bx <= 306; bx += 36) {
      ctx.beginPath();
      ctx.moveTo(bx, 48);
      ctx.lineTo(bx, 194);
      ctx.stroke();
    }
    ctx.strokeRect(168, 48, 160, 146);

    ctx.fillStyle = '#111512';
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IN JAIL', 248, 234);

    ctx.fillStyle = '#202623';
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('JUST VISITING', w / 2, 338);
  } else if (space.kind === 'free_parking') {
    ctx.fillStyle = '#FAF0E6';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#C22E20';
    ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FREE', w / 2, 92);
    ctx.fillText('PARKING', w / 2, 340);

    ctx.fillStyle = '#D95D24';
    ctx.beginPath();
    ctx.roundRect(102, 174, 180, 62, 16);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(136, 134, 112, 50, 14);
    ctx.fill();
    ctx.fillStyle = '#1A1F1C';
    ctx.beginPath();
    ctx.arc(142, 242, 21, 0, Math.PI * 2);
    ctx.arc(242, 242, 21, 0, Math.PI * 2);
    ctx.fill();
  } else if (space.kind === 'go_to_jail') {
    ctx.fillStyle = '#EFE9DC';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#1C3F7A';
    ctx.font = '800 46px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO TO', w / 2, 92);

    ctx.fillStyle = '#1C3F7A';
    ctx.beginPath();
    ctx.arc(w / 2, 194, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F2B830';
    ctx.font = '800 68px "Fraunces", serif';
    ctx.fillText('!', w / 2, 218);

    ctx.fillStyle = '#C22E20';
    ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('JAIL', w / 2, 330);
  } else if (space.kind === 'property' && space.colorGroup) {
    const barColor = MONOPOLY_GROUP_COLORS[space.colorGroup];
    ctx.fillStyle = barColor;
    ctx.fillRect(8, 8, w - 16, 132);
    ctx.strokeStyle = '#1D221F';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(8, 140);
    ctx.lineTo(w - 8, 140);
    ctx.stroke();

    // Large bold high-contrast Property Name
    ctx.fillStyle = '#111512';
    ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const words = space.shortName.split(' ');
    if (words.length >= 2) {
      ctx.fillText(words[0], w / 2, 224);
      ctx.fillText(words.slice(1).join(' '), w / 2, 282);
    } else {
      ctx.fillText(space.shortName, w / 2, 250);
    }

    // Crisp large price badge at bottom
    ctx.fillStyle = '#184F35';
    ctx.font = '800 56px "JetBrains Mono", monospace';
    ctx.fillText(`$${space.price}`, w / 2, h - 54);
  } else if (space.kind === 'railroad') {
    ctx.fillStyle = '#111512';
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(space.shortName, w / 2, 82);

    ctx.fillStyle = '#1C221E';
    ctx.fillRect(96, 234, 192, 92);
    ctx.fillRect(208, 184, 72, 54);
    ctx.fillRect(118, 186, 34, 48);
    ctx.beginPath();
    ctx.arc(138, 342, 27, 0, Math.PI * 2);
    ctx.arc(246, 342, 27, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#184F35';
    ctx.font = '800 56px "JetBrains Mono", monospace';
    ctx.fillText(`$${space.price}`, w / 2, h - 54);
  } else if (space.kind === 'utility') {
    const isElectric = space.index === 12;
    ctx.fillStyle = '#111512';
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(space.shortName, w / 2, 82);

    if (isElectric) {
      ctx.fillStyle = '#F2B830';
      ctx.beginPath();
      ctx.arc(w / 2, 248, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4A524D';
      ctx.fillRect(w / 2 - 26, 304, 52, 34);
    } else {
      ctx.fillStyle = '#2B74AC';
      ctx.fillRect(w / 2 - 66, 228, 132, 36);
      ctx.fillRect(w / 2 - 22, 186, 44, 52);
      ctx.beginPath();
      ctx.arc(w / 2 + 52, 298, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#184F35';
    ctx.font = '800 56px "JetBrains Mono", monospace';
    ctx.fillText(`$${space.price}`, w / 2, h - 54);
  } else if (space.kind === 'chance') {
    ctx.fillStyle = '#FFF2E8';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#BA430E';
    ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHANCE', w / 2, 86);

    ctx.fillStyle = '#D95D24';
    ctx.font = '900 240px "Fraunces", Georgia, serif';
    ctx.fillText('?', w / 2, 366);
  } else if (space.kind === 'chest') {
    ctx.fillStyle = '#EBF3FC';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = '#1C4E85';
    ctx.font = '800 46px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHEST', w / 2, 86);

    ctx.fillStyle = '#A86920';
    ctx.fillRect(88, 220, 208, 128);
    ctx.fillStyle = '#E2A43B';
    ctx.fillRect(88, 200, 208, 34);
    ctx.fillStyle = '#F6D76B';
    ctx.fillRect(172, 224, 40, 42);
  } else if (space.kind === 'tax') {
    ctx.fillStyle = '#111512';
    ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(space.shortName.toUpperCase(), w / 2, 92);

    ctx.fillStyle = '#383F3B';
    ctx.beginPath();
    ctx.moveTo(w / 2, 178);
    ctx.lineTo(w / 2 + 68, 258);
    ctx.lineTo(w / 2, 338);
    ctx.lineTo(w / 2 - 68, 258);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#B8291C';
    ctx.font = '800 50px "JetBrains Mono", monospace';
    ctx.fillText(`PAY $${space.taxAmount}`, w / 2, h - 58);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCenterLogoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#CFE1D3';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(34, 82, 60, 0.36)';
  ctx.lineWidth = 10;
  ctx.strokeRect(28, 28, size - 56, size - 56);

  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 4);

  ctx.fillStyle = '#FAF8F3';
  ctx.strokeStyle = '#161A18';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(-340, -82, 680, 164, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#C93A2B';
  ctx.beginPath();
  ctx.roundRect(-322, -64, 644, 128, 12);
  ctx.fill();

  ctx.fillStyle = '#FFFDF9';
  ctx.font = '800 84px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MONOPOLY', 0, 4);
  ctx.restore();

  const drawCardOutline = (cx: number, cy: number, angle: number, label: string, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(-125, -80, 250, 160);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };

  drawCardOutline(260, 260, -Math.PI / 4, 'COMMUNITY CHEST', '#1B528C');
  drawCardOutline(764, 764, -Math.PI / 4, 'CHANCE', '#B8440E');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMortgageStampTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#737975';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFDF9';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#FFFDF9';
  ctx.font = '900 66px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', 64, 67);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface ActiveTileAnim {
  spaceGroup: THREE.Group;
  targetHouse?: THREE.Object3D;
  scaffoldGroup?: THREE.Group;
  ringMesh?: THREE.Mesh;
  kind: 'buy' | 'build' | 'mortgage' | 'unmortgage';
  t: number;
  duration: number;
}

export interface BuiltMonopolyBoard3D {
  root: THREE.Group;
  updateOwnership: (
    ownership: Record<number, MonopolyOwnership>,
    players: Player[]
  ) => void;
  updateOccupiedSquares: (players: Player[], activePlayerId?: string) => void;
  updateAnimations: (dt: number) => void;
  dispose: () => void;
}

export function buildMonopolyBoard3D(maxAnisotropy: number): BuiltMonopolyBoard3D {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Studio tabletop circle plane
  const tableGeo = trackGeo(new THREE.CircleGeometry(75, 64));
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#C7B8A1', roughness: 0.9, metalness: 0 })
  );
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = -0.38;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // 2. Walnut plinth & outer rails + brass corners
  const frameThickness = 0.52;
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(MONOPOLY_BOARD_SPAN + 0.18, 0.34, MONOPOLY_BOARD_SPAN + 0.18)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#4F3017', roughness: 0.52, metalness: 0.04 }))
  );
  plinth.position.y = -0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  const railMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#6B3F1D', roughness: 0.38, metalness: 0.04 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#D5A74B', roughness: 0.28, metalness: 0.78 })
  );

  const longRailGeo = trackGeo(
    new THREE.BoxGeometry(MONOPOLY_BOARD_SPAN + frameThickness * 2, 0.44, frameThickness)
  );
  const sideRailGeo = trackGeo(
    new THREE.BoxGeometry(frameThickness, 0.44, MONOPOLY_BOARD_SPAN)
  );
  const cornerCapGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.49, 16));

  const halfOuter = MONOPOLY_BOARD_SPAN / 2 + frameThickness / 2;
  [
    { geo: longRailGeo, x: 0, z: -halfOuter },
    { geo: longRailGeo, x: 0, z: halfOuter },
    { geo: sideRailGeo, x: -halfOuter, z: 0 },
    { geo: sideRailGeo, x: halfOuter, z: 0 },
  ].forEach(({ geo, x, z }) => {
    const m = new THREE.Mesh(geo, railMat);
    m.position.set(x, -0.14, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  });

  [
    [-halfOuter, -halfOuter],
    [halfOuter, -halfOuter],
    [-halfOuter, halfOuter],
    [halfOuter, halfOuter],
  ].forEach(([cx, cz]) => {
    const cap = new THREE.Mesh(cornerCapGeo, brassMat);
    cap.position.set(cx, -0.13, cz);
    cap.castShadow = true;
    root.add(cap);
  });

  // 3. Center Courtyard Plane + 3D Card Decks
  const centerSpan = MONOPOLY_BOARD_SPAN - MONOPOLY_CORNER_SIZE * 2;
  const centerTex = createCenterLogoTexture(maxAnisotropy);
  textures.push(centerTex);
  const centerGeo = trackGeo(new THREE.BoxGeometry(centerSpan - 0.04, 0.05, centerSpan - 0.04));
  const centerMesh = new THREE.Mesh(
    centerGeo,
    trackMat(new THREE.MeshStandardMaterial({ map: centerTex, roughness: 0.75 }))
  );
  centerMesh.position.y = -0.015;
  centerMesh.receiveShadow = true;
  root.add(centerMesh);

  const buildCardDeck = (x: number, z: number, color: string) => {
    const deckGroup = new THREE.Group();
    deckGroup.position.set(x, 0.06, z);
    deckGroup.rotation.y = Math.PI / 4;
    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.72, 0.12, 1.12)),
      trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.45 }))
    );
    base.castShadow = true;
    base.receiveShadow = true;
    const topCard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.66, 0.02, 1.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#FAF8F3', roughness: 0.65 }))
    );
    topCard.position.y = 0.065;
    deckGroup.add(base, topCard);
    root.add(deckGroup);
  };
  buildCardDeck(-2.05, -2.05, '#2B6CB0');
  buildCardDeck(2.05, 2.05, '#D95D24');

  // 4. 40 Perimeter Spaces
  const tileSideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#D5CCB9', roughness: 0.7, metalness: 0.02 })
  );
  const cornerTileGeo = trackGeo(
    new THREE.BoxGeometry(MONOPOLY_CORNER_SIZE * 0.96, 0.08, MONOPOLY_CORNER_SIZE * 0.96)
  );
  const edgeTileGeo = trackGeo(
    new THREE.BoxGeometry(MONOPOLY_EDGE_WIDTH * 0.95, 0.08, MONOPOLY_CORNER_SIZE * 0.96)
  );

  MONOPOLY_SPACES.forEach((space) => {
    const layout = getMonopolySpaceLayout(space.index);
    const tex = createMonopolyTileTexture(space, maxAnisotropy);
    textures.push(tex);
    const topMat = trackMat(
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.02 })
    );
    const mats = [tileSideMat, tileSideMat, topMat, tileSideMat, tileSideMat, tileSideMat];
    const mesh = new THREE.Mesh(layout.isCorner ? cornerTileGeo : edgeTileGeo, mats);
    mesh.position.set(layout.x, 0, layout.z);
    mesh.rotation.y = layout.rotY;
    mesh.receiveShadow = true;
    root.add(mesh);
  });

  // 5. Dynamic Ownership Markers + 3D Houses & Hotels + Construction/Buy/Mortgage Animations
  const dynamicGroup = new THREE.Group();
  root.add(dynamicGroup);

  const dynGeos: THREE.BufferGeometry[] = [];
  const dynMats: THREE.Material[] = [];

  const houseBaseGeo = new THREE.BoxGeometry(0.16, 0.13, 0.16);
  const houseRoofGeo = new THREE.ConeGeometry(0.135, 0.1, 4);
  houseRoofGeo.rotateY(Math.PI / 4);
  const hotelBaseGeo = new THREE.BoxGeometry(0.32, 0.18, 0.2);
  const hotelRoofGeo = new THREE.ConeGeometry(0.22, 0.12, 4);
  hotelRoofGeo.rotateY(Math.PI / 4);
  const markerGeo = new THREE.BoxGeometry(MONOPOLY_EDGE_WIDTH * 0.74, 0.04, 0.13);
  const scaffoldPoleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6);
  const ringPulseGeo = new THREE.RingGeometry(0.28, 0.42, 24);
  ringPulseGeo.rotateX(-Math.PI / 2);
  const mortgageStampGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 20);
  const mortgageTex = createMortgageStampTexture();
  textures.push(mortgageTex);
  dynGeos.push(
    houseBaseGeo,
    houseRoofGeo,
    hotelBaseGeo,
    hotelRoofGeo,
    markerGeo,
    scaffoldPoleGeo,
    ringPulseGeo,
    mortgageStampGeo
  );

  const houseBodyMat = new THREE.MeshStandardMaterial({ color: '#2F8F56', roughness: 0.42 });
  const houseRoofMat = new THREE.MeshStandardMaterial({ color: '#1F633B', roughness: 0.5 });
  const hotelBodyMat = new THREE.MeshStandardMaterial({ color: '#D13B2E', roughness: 0.38 });
  const hotelRoofMat = new THREE.MeshStandardMaterial({ color: '#FAF8F3', roughness: 0.45 });
  const scaffoldMat = new THREE.MeshStandardMaterial({ color: '#D8A24E', roughness: 0.5 });
  const buyRingMat = new THREE.MeshStandardMaterial({
    color: '#F2B830',
    emissive: '#F2B830',
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
  });
  const mortRingMat = new THREE.MeshStandardMaterial({
    color: '#6B7470',
    emissive: '#8E9793',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const mortgageStampMat = new THREE.MeshStandardMaterial({
    map: mortgageTex,
    roughness: 0.45,
  });
  dynMats.push(
    houseBodyMat,
    houseRoofMat,
    hotelBodyMat,
    hotelRoofMat,
    scaffoldMat,
    buyRingMat,
    mortRingMat,
    mortgageStampMat
  );

  const ownerMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getOwnerMat = (color: string, mortgaged: boolean) => {
    const key = `${color}:${mortgaged ? 'm' : 'a'}`;
    let m = ownerMatCache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: mortgaged ? '#7B827E' : color,
        roughness: 0.35,
        metalness: 0.15,
      });
      ownerMatCache.set(key, m);
      dynMats.push(m);
    }
    return m;
  };

  let lastSignature = '';
  let prevOwnershipMap: Record<number, MonopolyOwnership> = {};
  const activeAnims: ActiveTileAnim[] = [];

  const updateOwnership = (
    ownership: Record<number, MonopolyOwnership>,
    players: Player[]
  ) => {
    const sig = Object.entries(ownership)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([idx, o]) => `${idx}:${o.ownerId}:${o.houses}:${o.mortgaged ? 1 : 0}`)
      .join('|');
    if (sig === lastSignature) return;
    lastSignature = sig;

    // Preserve diff against previous ownership state to animate buy/build/mortgage
    const prevSnapshot = prevOwnershipMap;
    const nextSnapshot: Record<number, MonopolyOwnership> = {};
    Object.entries(ownership).forEach(([k, v]) => {
      nextSnapshot[Number(k)] = { ...v };
    });
    prevOwnershipMap = nextSnapshot;

    activeAnims.length = 0;
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }

    const playerCharMap = new Map(players.map((p) => [p.id, p.characterId]));

    Object.entries(ownership).forEach(([idxStr, own]) => {
      const idx = Number(idxStr);
      const prev = prevSnapshot[idx];
      const charId = playerCharMap.get(own.ownerId);
      if (!charId) return;
      const charDef = getCharacterById(charId);
      const layout = getMonopolySpaceLayout(idx);
      if (layout.isCorner) return;

      const spaceGroup = new THREE.Group();
      spaceGroup.position.set(layout.x, 0.04, layout.z);
      spaceGroup.rotation.y = layout.rotY;

      const newlyBought = !prev;
      const newlyBuilt = Boolean(prev && own.houses > prev.houses);
      const newlyMortgaged = Boolean(prev && !prev.mortgaged && own.mortgaged);
      const newlyUnmortgaged = Boolean(prev && prev.mortgaged && !own.mortgaged);

      // Colored ownership bar on inner edge of the tile
      const marker = new THREE.Mesh(
        markerGeo,
        getOwnerMat(charDef.accentColor, own.mortgaged)
      );
      marker.position.set(0, 0.02, -layout.depth * 0.47);
      marker.castShadow = true;
      spaceGroup.add(marker);

      if (own.mortgaged) {
        const stamp = new THREE.Mesh(mortgageStampGeo, mortgageStampMat);
        stamp.position.set(0, 0.025, -layout.depth * 0.25);
        stamp.castShadow = true;
        spaceGroup.add(stamp);
      }

      let newestBuiltObj: THREE.Object3D | undefined;

      // Houses (1..4) or Hotel (5) seated on the color header strip
      if (own.houses === 5) {
        const hotel = new THREE.Group();
        hotel.position.set(0, 0.09, -layout.depth * 0.31);
        const body = new THREE.Mesh(hotelBaseGeo, hotelBodyMat);
        body.castShadow = true;
        const roof = new THREE.Mesh(hotelRoofGeo, hotelRoofMat);
        roof.position.y = 0.14;
        roof.castShadow = true;
        hotel.add(body, roof);
        spaceGroup.add(hotel);
        if (newlyBuilt) newestBuiltObj = hotel;
      } else if (own.houses > 0) {
        const count = Math.min(4, own.houses);
        const spacing = 0.2;
        const startX = -((count - 1) * spacing) / 2;
        for (let h = 0; h < count; h++) {
          const house = new THREE.Group();
          house.position.set(startX + h * spacing, 0.065, -layout.depth * 0.31);
          const body = new THREE.Mesh(houseBaseGeo, houseBodyMat);
          body.castShadow = true;
          const roof = new THREE.Mesh(houseRoofGeo, houseRoofMat);
          roof.position.y = 0.11;
          roof.castShadow = true;
          house.add(body, roof);
          spaceGroup.add(house);
          if (newlyBuilt && h === count - 1) newestBuiltObj = house;
        }
      }

      // Attach 3D construction scaffolding / buy pulse / mortgage pulse animation
      if (newlyBuilt && newestBuiltObj) {
        const scaffoldGroup = new THREE.Group();
        scaffoldGroup.position.copy(newestBuiltObj.position);
        [
          [-0.14, -0.11],
          [0.14, -0.11],
          [-0.14, 0.11],
          [0.14, 0.11],
        ].forEach(([sx, sz]) => {
          const pole = new THREE.Mesh(scaffoldPoleGeo, scaffoldMat);
          pole.position.set(sx, 0.1, sz);
          scaffoldGroup.add(pole);
        });
        const ring = new THREE.Mesh(ringPulseGeo, buyRingMat);
        ring.position.set(0, 0.03, -layout.depth * 0.31);
        spaceGroup.add(scaffoldGroup, ring);

        newestBuiltObj.scale.setScalar(0.01);
        newestBuiltObj.position.y += 0.45;
        activeAnims.push({
          spaceGroup,
          targetHouse: newestBuiltObj,
          scaffoldGroup,
          ringMesh: ring,
          kind: 'build',
          t: 0,
          duration: 0.9,
        });
      } else if (newlyBought || newlyMortgaged || newlyUnmortgaged) {
        const ring = new THREE.Mesh(
          ringPulseGeo,
          newlyMortgaged ? mortRingMat : buyRingMat
        );
        ring.position.set(0, 0.03, -layout.depth * 0.18);
        spaceGroup.add(ring);
        marker.position.y += 0.32;
        activeAnims.push({
          spaceGroup,
          targetHouse: marker,
          ringMesh: ring,
          kind: newlyMortgaged ? 'mortgage' : newlyUnmortgaged ? 'unmortgage' : 'buy',
          t: 0,
          duration: 0.78,
        });
      }

      dynamicGroup.add(spaceGroup);
    });
  };

  const updateAnimations = (dt: number) => {
    for (let i = activeAnims.length - 1; i >= 0; i--) {
      const a = activeAnims[i];
      a.t = Math.min(1, a.t + dt / a.duration);
      const p = a.t;

      if (a.kind === 'build' && a.targetHouse) {
        // House drops in with spring bounce while scaffolding rises and vanishes at end
        const dropEase = p < 0.7 ? p / 0.7 : 1;
        const bounce = Math.sin(p * Math.PI * 2.5) * (1 - p) * 0.08;
        const baseTargetY = a.targetHouse.children.length > 0 && a.targetHouse.position.y > 0.08 ? 0.09 : 0.065;
        // Compute original resting Y cleanly based on scale/children
        const targetY =
          a.targetHouse.position.z < -0.1 &&
          (a.targetHouse as THREE.Group).children[0] &&
          ((a.targetHouse as THREE.Group).children[0] as THREE.Mesh).geometry === hotelBaseGeo
            ? 0.09
            : 0.065;
        void baseTargetY;
        a.targetHouse.position.y = THREE.MathUtils.lerp(targetY + 0.45, targetY, dropEase) + Math.max(0, bounce);
        const s = Math.min(1, p * 1.4);
        a.targetHouse.scale.set(s, s * (1 + Math.sin(p * Math.PI) * 0.16), s);

        if (a.scaffoldGroup) {
          a.scaffoldGroup.scale.y = p < 0.78 ? 1 : Math.max(0.01, (1 - p) / 0.22);
          if (p >= 0.99) a.scaffoldGroup.visible = false;
        }
      } else if (a.targetHouse) {
        // Buy / Mortgage plaque drop
        a.targetHouse.position.y = THREE.MathUtils.lerp(0.34, 0.02, Math.min(1, p * 1.5));
      }

      if (a.ringMesh) {
        const ringScale = 0.6 + p * 1.55;
        a.ringMesh.scale.set(ringScale, ringScale, 1);
        const mat = a.ringMesh.material as THREE.MeshStandardMaterial;
        mat.opacity = Math.max(0, 1 - p);
        if (p >= 1) a.ringMesh.visible = false;
      }

      if (p >= 1) {
        activeAnims.splice(i, 1);
      }
    }
  };

  // 6. Character-Matching Highlight Overlay for Occupied Squares (zero GC in tick)
  const occupiedGroup = new THREE.Group();
  root.add(occupiedGroup);

  const buildTileHighlightGeos = (w: number, d: number) => {
    const fillGeo = trackGeo(new THREE.PlaneGeometry(w, d));
    fillGeo.rotateX(-Math.PI / 2);

    const hw = w / 2;
    const hd = d / 2;
    const inset = Math.min(w, d) * 0.095;
    const ihw = hw - inset;
    const ihd = hd - inset;

    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-ihw, -ihd);
    hole.lineTo(-ihw, ihd);
    hole.lineTo(ihw, ihd);
    hole.lineTo(ihw, -ihd);
    hole.closePath();
    shape.holes.push(hole);

    const borderGeo = trackGeo(new THREE.ShapeGeometry(shape));
    borderGeo.rotateX(-Math.PI / 2);
    return { fillGeo, borderGeo };
  };

  const cornerHiGeos = buildTileHighlightGeos(
    MONOPOLY_CORNER_SIZE * 0.94,
    MONOPOLY_CORNER_SIZE * 0.94
  );
  const edgeHiGeos = buildTileHighlightGeos(
    MONOPOLY_EDGE_WIDTH * 0.93,
    MONOPOLY_CORNER_SIZE * 0.94
  );

  const MAX_OCCUPIED_SLOTS = 6;
  const occupiedSlots: Array<{
    group: THREE.Group;
    fillMesh: THREE.Mesh;
    borderMesh: THREE.Mesh;
    fillMat: THREE.MeshBasicMaterial;
    borderMat: THREE.MeshBasicMaterial;
  }> = [];

  for (let i = 0; i < MAX_OCCUPIED_SLOTS; i++) {
    const fillMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#2E7D5B',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const borderMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#2E7D5B',
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const group = new THREE.Group();
    const fillMesh = new THREE.Mesh(edgeHiGeos.fillGeo, fillMat);
    const borderMesh = new THREE.Mesh(edgeHiGeos.borderGeo, borderMat);
    borderMesh.position.y = 0.001;
    group.add(fillMesh, borderMesh);
    group.visible = false;
    occupiedGroup.add(group);
    occupiedSlots.push({ group, fillMesh, borderMesh, fillMat, borderMat });
  }

  let lastOccupiedSig = '';
  const updateOccupiedSquares = (players: Player[], activePlayerId?: string) => {
    const sig = `${activePlayerId ?? ''}|${players
      .map((p) => `${p.id}:${p.position}:${p.characterId}:${p.bankrupt ? 1 : 0}`)
      .join('|')}`;
    if (sig === lastOccupiedSig) return;
    lastOccupiedSig = sig;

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
    sqMap.forEach(({ color, isActive }, spaceIdx) => {
      if (slotIdx >= MAX_OCCUPIED_SLOTS) return;
      const slot = occupiedSlots[slotIdx++];
      const layout = getMonopolySpaceLayout(spaceIdx);
      const targetGeos = layout.isCorner ? cornerHiGeos : edgeHiGeos;
      slot.fillMesh.geometry = targetGeos.fillGeo;
      slot.borderMesh.geometry = targetGeos.borderGeo;
      slot.group.position.set(
        layout.x,
        0.044 + (isActive ? 0.002 : 0),
        layout.z
      );
      slot.group.rotation.y = layout.rotY;
      slot.fillMat.color.set(color);
      slot.fillMat.opacity = isActive ? 0.3 : 0.2;
      slot.borderMat.color.set(color);
      slot.borderMat.opacity = isActive ? 0.96 : 0.8;
      slot.group.visible = true;
    });

    for (let i = slotIdx; i < MAX_OCCUPIED_SLOTS; i++) {
      occupiedSlots[i].group.visible = false;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    dynGeos.forEach((g) => g.dispose());
    dynMats.forEach((m) => m.dispose());
  };

  return { root, updateOwnership, updateOccupiedSquares, updateAnimations, dispose };
}
