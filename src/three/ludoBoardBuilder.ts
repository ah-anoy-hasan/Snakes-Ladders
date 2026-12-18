import * as THREE from 'three';
import { getCharacterById } from '../data/characters';
import {
  LUDO_BOARD_SPAN,
  LUDO_COLORS,
  LUDO_HOME_COLUMNS,
  LUDO_OUTER_TRACK,
  LUDO_STAR_GLOBAL_INDICES,
  LUDO_TILE_SIZE,
  LUDO_YARD_PADS,
  getLudoGlobalOuterIndex,
  ludoGridToWorld,
} from '../data/ludo';
import { LudoColor, Player } from '../types/game';

function createLudoTrackTileTexture(
  bgColor: string,
  opts: { star?: boolean; arrowColor?: string; arrowDirDeg?: number },
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(54, 62, 57, 0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  if (opts.star) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.fillStyle = '#E5A92D';
    ctx.strokeStyle = '#9C6608';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 52 : 24;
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
  }

  if (opts.arrowColor) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(((opts.arrowDirDeg ?? 0) * Math.PI) / 180);
    ctx.fillStyle = opts.arrowColor;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(42, 4);
    ctx.lineTo(16, 4);
    ctx.lineTo(16, 44);
    ctx.lineTo(-16, 44);
    ctx.lineTo(-16, 4);
    ctx.lineTo(-42, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface BuiltLudoBoard3D {
  root: THREE.Group;
  updateOccupiedSquares: (
    players: Player[],
    activePlayerId?: string,
    selectableTokens?: number[]
  ) => void;
  dispose: () => void;
}

export function buildLudoBoard3D(
  maxAnisotropy: number,
  slotAccentColors?: Partial<Record<LudoColor, string>>
): BuiltLudoBoard3D {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const getSlotColors = (color: LudoColor): { primary: string; light: string } => {
    const customPrimary = slotAccentColors?.[color];
    if (customPrimary) {
      const tint = new THREE.Color(customPrimary)
        .lerp(new THREE.Color('#FFFDF8'), 0.68)
        .getStyle();
      return { primary: customPrimary, light: tint };
    }
    return {
      primary: LUDO_COLORS[color].primary,
      light: LUDO_COLORS[color].light,
    };
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Matte Studio Tabletop Surface
  const tableGeo = trackGeo(new THREE.CircleGeometry(75, 64));
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#C7B8A1', roughness: 0.9, metalness: 0 })
  );
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = -0.38;
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // 2. Walnut Plinth & Outer Frame with Brass Corner Caps
  const frameThickness = 0.52;
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(LUDO_BOARD_SPAN + 0.18, 0.34, LUDO_BOARD_SPAN + 0.18)),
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
    new THREE.BoxGeometry(LUDO_BOARD_SPAN + frameThickness * 2, 0.44, frameThickness)
  );
  const sideRailGeo = trackGeo(
    new THREE.BoxGeometry(frameThickness, 0.44, LUDO_BOARD_SPAN)
  );
  const cornerCapGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.49, 16));

  const halfOuter = LUDO_BOARD_SPAN / 2 + frameThickness / 2;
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

  // 3. Shared Tile Geometry & Textures
  const tileGeo = trackGeo(
    new THREE.BoxGeometry(LUDO_TILE_SIZE * 0.94, 0.08, LUDO_TILE_SIZE * 0.94)
  );
  const sideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#D5CCB9', roughness: 0.72, metalness: 0.02 })
  );

  const plainTex = createLudoTrackTileTexture('#FAF6EC', {}, maxAnisotropy);
  const starTex = createLudoTrackTileTexture('#FDF3D7', { star: true }, maxAnisotropy);
  textures.push(plainTex, starTex);

  const plainTopMat = trackMat(new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.6 }));
  const starTopMat = trackMat(new THREE.MeshStandardMaterial({ map: starTex, roughness: 0.56 }));

  const startInfoByIndex = new Map<number, { color: LudoColor; angle: number }>([
    [0, { color: 'red', angle: 0 }],
    [13, { color: 'green', angle: 90 }],
    [26, { color: 'yellow', angle: 180 }],
    [39, { color: 'blue', angle: -90 }],
  ]);

  // 52 Outer Track Tiles
  LUDO_OUTER_TRACK.forEach(([row, col], globalIdx) => {
    const pos = ludoGridToWorld(row, col);
    const startInfo = startInfoByIndex.get(globalIdx);
    let topMat = plainTopMat;

    if (startInfo) {
      const cfg = getSlotColors(startInfo.color);
      const tex = createLudoTrackTileTexture(
        cfg.primary,
        { arrowColor: '#FFFDF8', arrowDirDeg: startInfo.angle },
        maxAnisotropy
      );
      textures.push(tex);
      topMat = trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    } else if (LUDO_STAR_GLOBAL_INDICES.has(globalIdx)) {
      topMat = starTopMat;
    }

    const tile = new THREE.Mesh(tileGeo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    tile.position.set(pos.x, 0, pos.z);
    tile.receiveShadow = true;
    root.add(tile);
  });

  // 4. 4 Colored Home Columns
  (Object.keys(LUDO_HOME_COLUMNS) as LudoColor[]).forEach((color) => {
    const cfg = getSlotColors(color);
    const angleMap: Record<LudoColor, number> = {
      red: 0,
      green: 90,
      yellow: 180,
      blue: -90,
    };
    const tex = createLudoTrackTileTexture(
      cfg.primary,
      { arrowColor: 'rgba(255,255,255,0.45)', arrowDirDeg: angleMap[color] },
      maxAnisotropy
    );
    textures.push(tex);
    const laneMat = trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 }));

    LUDO_HOME_COLUMNS[color].forEach(([r, c]) => {
      const pos = ludoGridToWorld(r, c);
      const tile = new THREE.Mesh(tileGeo, [
        sideMat,
        sideMat,
        laneMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      tile.position.set(pos.x, 0, pos.z);
      tile.receiveShadow = true;
      root.add(tile);
    });
  });

  // 5. 4 Corner Yards (6x6 each) + 4 Token Pads per Yard
  const yardSpan = LUDO_TILE_SIZE * 5.92;
  const yardOuterGeo = trackGeo(new THREE.BoxGeometry(yardSpan, 0.1, yardSpan));
  const yardInnerGeo = trackGeo(new THREE.BoxGeometry(yardSpan * 0.72, 0.04, yardSpan * 0.72));
  const padGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.37, 0.035, 24));
  const yardCenters: Record<LudoColor, [number, number]> = {
    red: [11.5, 2.5],
    green: [2.5, 2.5],
    yellow: [2.5, 11.5],
    blue: [11.5, 11.5],
  };

  const innerYardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#FFFDF8', roughness: 0.65 })
  );

  (Object.keys(yardCenters) as LudoColor[]).forEach((color) => {
    const cfg = getSlotColors(color);
    const [r, c] = yardCenters[color];
    const center = ludoGridToWorld(r, c);

    const colorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cfg.primary, roughness: 0.48 })
    );
    const padMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cfg.light, roughness: 0.55 })
    );

    const yardBox = new THREE.Mesh(yardOuterGeo, colorMat);
    yardBox.position.set(center.x, 0.01, center.z);
    yardBox.receiveShadow = true;
    root.add(yardBox);

    const innerBox = new THREE.Mesh(yardInnerGeo, innerYardMat);
    innerBox.position.set(center.x, 0.06, center.z);
    innerBox.receiveShadow = true;
    root.add(innerBox);

    LUDO_YARD_PADS[color].forEach(([pr, pc]) => {
      const pPos = ludoGridToWorld(pr, pc);
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(pPos.x, 0.075, pPos.z);
      pad.receiveShadow = true;
      root.add(pad);
    });
  });

  // 6. Center 3x3 Home Finish Pinwheel + Golden Medallion
  const halfCenter = LUDO_TILE_SIZE * 1.48;
  const centerBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfCenter * 2, 0.08, halfCenter * 2)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#FAF8F3', roughness: 0.6 }))
  );
  centerBase.position.y = 0;
  centerBase.receiveShadow = true;
  root.add(centerBase);

  const makeWedge = (p1: [number, number], p2: [number, number], colorHex: string) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(p1[0], p1[1]);
    shape.lineTo(p2[0], p2[1]);
    shape.closePath();

    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false })
    );
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      trackMat(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 }))
    );
    mesh.position.y = 0.065;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // Remember after rotateX(+PI/2), shape Y maps to +Z!
  makeWedge([-halfCenter, halfCenter], [halfCenter, halfCenter], getSlotColors('red').primary); // Bottom (+Z)
  makeWedge([-halfCenter, -halfCenter], [-halfCenter, halfCenter], getSlotColors('green').primary); // Left (-X)
  makeWedge([halfCenter, -halfCenter], [-halfCenter, -halfCenter], getSlotColors('yellow').primary); // Top (-Z)
  makeWedge([halfCenter, halfCenter], [halfCenter, -halfCenter], getSlotColors('blue').primary); // Right (+X)

  const hub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 24)),
    brassMat
  );
  hub.position.y = 0.08;
  hub.castShadow = true;
  root.add(hub);

  // 7. Character-Matching Square Highlight Pool for Occupied Track / Lane / Pad Squares (zero GC in tick)
  const occupiedGroup = new THREE.Group();
  root.add(occupiedGroup);

  const sqSize = LUDO_TILE_SIZE * 0.92;
  const sqFillGeo = trackGeo(new THREE.PlaneGeometry(sqSize, sqSize));
  sqFillGeo.rotateX(-Math.PI / 2);

  const outerH = sqSize / 2;
  const innerH = sqSize * 0.38;
  const bShape = new THREE.Shape();
  bShape.moveTo(-outerH, -outerH);
  bShape.lineTo(outerH, -outerH);
  bShape.lineTo(outerH, outerH);
  bShape.lineTo(-outerH, outerH);
  bShape.closePath();
  const bHole = new THREE.Path();
  bHole.moveTo(-innerH, -innerH);
  bHole.lineTo(-innerH, innerH);
  bHole.lineTo(innerH, innerH);
  bHole.lineTo(innerH, -innerH);
  bHole.closePath();
  bShape.holes.push(bHole);
  const sqBorderGeo = trackGeo(new THREE.ShapeGeometry(bShape));
  sqBorderGeo.rotateX(-Math.PI / 2);

  const padRingGeo = trackGeo(new THREE.RingGeometry(0.32, 0.44, 24));
  padRingGeo.rotateX(-Math.PI / 2);

  const MAX_LUDO_HIGHLIGHTS = 16;
  const highlightPool: Array<{
    sqGroup: THREE.Group;
    fillMat: THREE.MeshBasicMaterial;
    borderMat: THREE.MeshBasicMaterial;
    padRingMesh: THREE.Mesh;
    padRingMat: THREE.MeshBasicMaterial;
  }> = [];

  for (let i = 0; i < MAX_LUDO_HIGHLIGHTS; i++) {
    const fillMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#D95D76',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const borderMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#D95D76',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const padRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#D95D76',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const sqGroup = new THREE.Group();
    const fillMesh = new THREE.Mesh(sqFillGeo, fillMat);
    const borderMesh = new THREE.Mesh(sqBorderGeo, borderMat);
    borderMesh.position.y = 0.001;
    sqGroup.add(fillMesh, borderMesh);
    sqGroup.visible = false;

    const padRingMesh = new THREE.Mesh(padRingGeo, padRingMat);
    padRingMesh.visible = false;

    occupiedGroup.add(sqGroup, padRingMesh);
    highlightPool.push({ sqGroup, fillMat, borderMat, padRingMesh, padRingMat });
  }

  let lastHighlightSig = '';
  const updateOccupiedSquares = (
    players: Player[],
    activePlayerId?: string,
    selectableTokens: number[] = []
  ) => {
    const selSig = selectableTokens.join(',');
    const sig = `${activePlayerId ?? ''}|${selSig}|${players
      .map((p) => `${p.id}:${p.characterId}:${p.ludoColor ?? ''}:${p.ludoTokens.join(',')}`)
      .join('|')}`;
    if (sig === lastHighlightSig) return;
    lastHighlightSig = sig;

    const cellMap = new Map<
      string,
      { x: number; y: number; z: number; isPad: boolean; color: string; emphasized: boolean }
    >();

    players.forEach((p) => {
      const lColor = p.ludoColor ?? 'red';
      const charDef = getCharacterById(p.characterId);
      const isActivePlayer = p.id === activePlayerId;

      p.ludoTokens.forEach((step, tIdx) => {
        if (step === 56) return;
        const isSelectable = isActivePlayer && selectableTokens.includes(tIdx);
        const emphasized = isSelectable || isActivePlayer;

        if (step < 0) {
          if (!isSelectable) return;
          const [pr, pc] = LUDO_YARD_PADS[lColor][tIdx % 4];
          const pPos = ludoGridToWorld(pr, pc);
          const key = `pad:${lColor}:${tIdx}`;
          cellMap.set(key, {
            x: pPos.x,
            y: 0.096,
            z: pPos.z,
            isPad: true,
            color: charDef.accentColor,
            emphasized: true,
          });
          return;
        }

        let key = '';
        let pos: THREE.Vector3;
        if (step <= 50) {
          const gIdx = getLudoGlobalOuterIndex(lColor, step)!;
          const [r, c] = LUDO_OUTER_TRACK[gIdx];
          pos = ludoGridToWorld(r, c);
          key = `outer:${gIdx}`;
        } else {
          const laneIdx = step - 51;
          const [r, c] = LUDO_HOME_COLUMNS[lColor][laneIdx];
          pos = ludoGridToWorld(r, c);
          key = `lane:${lColor}:${laneIdx}`;
        }

        const prev = cellMap.get(key);
        if (!prev || emphasized) {
          cellMap.set(key, {
            x: pos.x,
            y: emphasized ? 0.046 : 0.044,
            z: pos.z,
            isPad: false,
            color: charDef.accentColor,
            emphasized,
          });
        }
      });
    });

    let sqSlot = 0;
    let padSlot = 0;
    highlightPool.forEach((slot) => {
      slot.sqGroup.visible = false;
      slot.padRingMesh.visible = false;
    });

    cellMap.forEach((entry) => {
      if (entry.isPad) {
        if (padSlot >= MAX_LUDO_HIGHLIGHTS) return;
        const slot = highlightPool[padSlot++];
        slot.padRingMesh.position.set(entry.x, entry.y, entry.z);
        slot.padRingMat.color.set(entry.color);
        slot.padRingMesh.visible = true;
      } else {
        if (sqSlot >= MAX_LUDO_HIGHLIGHTS) return;
        const slot = highlightPool[sqSlot++];
        slot.sqGroup.position.set(entry.x, entry.y, entry.z);
        slot.fillMat.color.set(entry.color);
        slot.fillMat.opacity = entry.emphasized ? 0.36 : 0.24;
        slot.borderMat.color.set(entry.color);
        slot.borderMat.opacity = entry.emphasized ? 0.96 : 0.82;
        slot.sqGroup.visible = true;
      }
    });
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { root, updateOccupiedSquares, dispose };
}
