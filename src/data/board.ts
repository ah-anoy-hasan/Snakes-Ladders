import * as THREE from 'three';
import { BoardConnection, GameMode } from '../types/game';

export const DEFAULT_TOTAL_SQUARES = 100;
export const MIN_TOTAL_SQUARES = 100;
export const MAX_TOTAL_SQUARES = 300;

export const BOARD_SIZE_PRESETS = [
  { value: 100, label: '100', sublabel: '10×10 (Default)' },
  { value: 144, label: '144', sublabel: '12×12' },
  { value: 196, label: '196', sublabel: '14×14' },
  { value: 256, label: '256', sublabel: '16×16' },
] as const;

export const LADDERS: BoardConnection[] = [
  { id: 'l-4-25', type: 'ladder', from: 4, to: 25, color: '#7D481F', secondaryColor: '#C47D3B' },
  { id: 'l-9-31', type: 'ladder', from: 9, to: 31, color: '#7D481F', secondaryColor: '#C47D3B' },
  { id: 'l-21-42', type: 'ladder', from: 21, to: 42, color: '#6E3E1A', secondaryColor: '#B87132' },
  { id: 'l-28-74', type: 'ladder', from: 28, to: 74, color: '#7D481F', secondaryColor: '#C47D3B' },
  { id: 'l-36-57', type: 'ladder', from: 36, to: 57, color: '#6E3E1A', secondaryColor: '#B87132' },
  { id: 'l-51-67', type: 'ladder', from: 51, to: 67, color: '#7D481F', secondaryColor: '#C47D3B' },
  { id: 'l-63-81', type: 'ladder', from: 63, to: 81, color: '#6E3E1A', secondaryColor: '#B87132' },
  { id: 'l-72-91', type: 'ladder', from: 72, to: 91, color: '#7D481F', secondaryColor: '#C47D3B' },
];

export const SNAKES: BoardConnection[] = [
  { id: 's-17-7', type: 'snake', from: 17, to: 7, color: '#217A55', secondaryColor: '#86D4AF' },
  { id: 's-44-23', type: 'snake', from: 44, to: 23, color: '#C94438', secondaryColor: '#F5A59B' },
  { id: 's-49-14', type: 'snake', from: 49, to: 14, color: '#2C609E', secondaryColor: '#8FBCEB' },
  { id: 's-59-40', type: 'snake', from: 59, to: 40, color: '#C47716', secondaryColor: '#F5C77E' },
  { id: 's-64-45', type: 'snake', from: 64, to: 45, color: '#674699', secondaryColor: '#BBA5E3' },
  { id: 's-84-46', type: 'snake', from: 84, to: 46, color: '#217A55', secondaryColor: '#86D4AF' },
  { id: 's-93-69', type: 'snake', from: 93, to: 69, color: '#2C609E', secondaryColor: '#8FBCEB' },
  { id: 's-98-79', type: 'snake', from: 98, to: 79, color: '#C94438', secondaryColor: '#F5A59B' },
];

export const SLIDES: BoardConnection[] = [
  { id: 'sl-17-7', type: 'slide', from: 17, to: 7, color: '#D64236', secondaryColor: '#FAD1CC' },
  { id: 'sl-44-23', type: 'slide', from: 44, to: 23, color: '#246EB5', secondaryColor: '#C2E2FC' },
  { id: 'sl-49-14', type: 'slide', from: 49, to: 14, color: '#DE8516', secondaryColor: '#FCE0AE' },
  { id: 'sl-59-40', type: 'slide', from: 59, to: 40, color: '#1B8C62', secondaryColor: '#B5EDD7' },
  { id: 'sl-64-45', type: 'slide', from: 64, to: 45, color: '#7249A8', secondaryColor: '#DECFF5' },
  { id: 'sl-84-46', type: 'slide', from: 84, to: 46, color: '#D64236', secondaryColor: '#FAD1CC' },
  { id: 'sl-93-69', type: 'slide', from: 93, to: 69, color: '#246EB5', secondaryColor: '#C2E2FC' },
  { id: 'sl-98-79', type: 'slide', from: 98, to: 79, color: '#DE8516', secondaryColor: '#FCE0AE' },
];

const LADDER_PALETTES = [
  { color: '#7D481F', secondaryColor: '#C47D3B' },
  { color: '#6E3E1A', secondaryColor: '#B87132' },
];

const SNAKE_PALETTES = [
  { color: '#217A55', secondaryColor: '#86D4AF' },
  { color: '#C94438', secondaryColor: '#F5A59B' },
  { color: '#2C609E', secondaryColor: '#8FBCEB' },
  { color: '#C47716', secondaryColor: '#F5C77E' },
  { color: '#674699', secondaryColor: '#BBA5E3' },
];

const SLIDE_PALETTES = [
  { color: '#D64236', secondaryColor: '#FAD1CC' },
  { color: '#246EB5', secondaryColor: '#C2E2FC' },
  { color: '#DE8516', secondaryColor: '#FCE0AE' },
  { color: '#1B8C62', secondaryColor: '#B5EDD7' },
  { color: '#7249A8', secondaryColor: '#DECFF5' },
];

export const BASE_TILE_SIZE = 1.15;
export const BOARD_SURFACE_Y = 0.04;

export function clampTotalSquares(total: number): number {
  if (!Number.isFinite(total)) return DEFAULT_TOTAL_SQUARES;
  return Math.max(MIN_TOTAL_SQUARES, Math.min(MAX_TOTAL_SQUARES, Math.round(total)));
}

export function getBoardDimensions(totalSquares: number = DEFAULT_TOTAL_SQUARES): {
  cols: number;
  rows: number;
  totalSlots: number;
} {
  const safeTotal = clampTotalSquares(totalSquares);
  const cols = Math.ceil(Math.sqrt(safeTotal));
  const rows = Math.ceil(safeTotal / cols);
  return { cols, rows, totalSlots: cols * rows };
}

export function getTileSize(totalSquares: number = DEFAULT_TOTAL_SQUARES): number {
  const { cols } = getBoardDimensions(totalSquares);
  const targetSpan = 11.5 + (cols - 10) * 0.35;
  return targetSpan / cols;
}

export function getTileScale(totalSquares: number = DEFAULT_TOTAL_SQUARES): number {
  return getTileSize(totalSquares) / BASE_TILE_SIZE;
}

export function getBoardSpan(totalSquares: number = DEFAULT_TOTAL_SQUARES): {
  width: number;
  depth: number;
} {
  const { cols, rows } = getBoardDimensions(totalSquares);
  const tileSize = getTileSize(totalSquares);
  return {
    width: cols * tileSize,
    depth: rows * tileSize,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const connectionCache = new Map<
  number,
  { ladders: BoardConnection[]; snakes: BoardConnection[]; slides: BoardConnection[] }
>();

export function getConnectionsByType(totalSquares: number = DEFAULT_TOTAL_SQUARES): {
  ladders: BoardConnection[];
  snakes: BoardConnection[];
  slides: BoardConnection[];
} {
  const safeTotal = clampTotalSquares(totalSquares);
  if (safeTotal === 100) {
    return { ladders: LADDERS, snakes: SNAKES, slides: SLIDES };
  }

  const cached = connectionCache.get(safeTotal);
  if (cached) return cached;

  const { cols, rows } = getBoardDimensions(safeTotal);
  const pairCount = Math.min(16, Math.max(8, Math.round(8 + (safeTotal - 100) / 26)));
  const rng = mulberry32(safeTotal * 2654435761 + 1337);
  const used = new Set<number>([1, safeTotal]);

  const ladders: BoardConnection[] = [];
  const snakes: BoardConnection[] = [];
  const slides: BoardConnection[] = [];

  const gridDist = (a: number, b: number) => {
    const ga = getSquareGridCoords(a, safeTotal);
    const gb = getSquareGridCoords(b, safeTotal);
    return Math.hypot(gb.col - ga.col, gb.rowFromTop - ga.rowFromTop);
  };

  // Generate balanced Ladders distributed across the board
  for (let i = 0; i < pairCount; i++) {
    const bandStart = Math.max(3, Math.floor(3 + (i / pairCount) * (safeTotal - cols * 2.1)));
    const bandEnd = Math.min(safeTotal - cols - 3, Math.floor(bandStart + safeTotal / (pairCount * 1.4)));
    let chosenFrom = -1;
    let chosenTo = -1;

    for (let attempt = 0; attempt < 90; attempt++) {
      const from =
        bandStart + Math.floor(rng() * Math.max(1, bandEnd - bandStart + 1));
      if (used.has(from) || from <= 1 || from >= safeTotal - cols) continue;

      const rowSpan = 1.3 + rng() * (rows >= 14 ? 2.6 : 2.1);
      const rawTo = Math.round(from + cols * rowSpan + (rng() - 0.5) * 4);
      const to = Math.max(from + cols + 1, Math.min(safeTotal - 2, rawTo));
      if (used.has(to) || to >= safeTotal || to <= from) continue;

      const d = gridDist(from, to);
      if (d >= 1.5 && d <= Math.max(4.6, cols * 0.55)) {
        chosenFrom = from;
        chosenTo = to;
        break;
      }
    }

    if (chosenFrom !== -1 && chosenTo !== -1) {
      used.add(chosenFrom);
      used.add(chosenTo);
      const pal = LADDER_PALETTES[i % LADDER_PALETTES.length];
      ladders.push({
        id: `l-${chosenFrom}-${chosenTo}`,
        type: 'ladder',
        from: chosenFrom,
        to: chosenTo,
        color: pal.color,
        secondaryColor: pal.secondaryColor,
      });
    }
  }

  // Generate balanced Snakes / Slides (always keeping one thrilling trap near the finish!)
  for (let i = 0; i < pairCount; i++) {
    const isFinalTrap = i === pairCount - 1;
    const minFrom = Math.max(cols + 3, Math.floor(cols * 1.3 + (i / pairCount) * (safeTotal - cols * 1.8)));
    const maxFrom = isFinalTrap
      ? safeTotal - 2
      : Math.min(safeTotal - 5, Math.floor(minFrom + safeTotal / (pairCount * 1.3)));

    let chosenFrom = -1;
    let chosenTo = -1;

    for (let attempt = 0; attempt < 90; attempt++) {
      const from = isFinalTrap && attempt < 25
        ? safeTotal - 2 - (attempt % 4)
        : minFrom + Math.floor(rng() * Math.max(1, maxFrom - minFrom + 1));
      if (used.has(from) || from <= cols + 2 || from >= safeTotal) continue;

      const rowDrop = 1.3 + rng() * (rows >= 14 ? 2.5 : 2.0);
      const rawTo = Math.round(from - cols * rowDrop + (rng() - 0.5) * 4);
      const to = Math.max(3, Math.min(from - cols - 1, rawTo));
      if (used.has(to) || to <= 1 || to >= from) continue;

      const d = gridDist(from, to);
      if (d >= 1.5 && d <= Math.max(4.8, cols * 0.55)) {
        chosenFrom = from;
        chosenTo = to;
        break;
      }
    }

    if (chosenFrom !== -1 && chosenTo !== -1) {
      used.add(chosenFrom);
      used.add(chosenTo);
      const snakePal = SNAKE_PALETTES[i % SNAKE_PALETTES.length];
      const slidePal = SLIDE_PALETTES[i % SLIDE_PALETTES.length];
      snakes.push({
        id: `s-${chosenFrom}-${chosenTo}`,
        type: 'snake',
        from: chosenFrom,
        to: chosenTo,
        color: snakePal.color,
        secondaryColor: snakePal.secondaryColor,
      });
      slides.push({
        id: `sl-${chosenFrom}-${chosenTo}`,
        type: 'slide',
        from: chosenFrom,
        to: chosenTo,
        color: slidePal.color,
        secondaryColor: slidePal.secondaryColor,
      });
    }
  }

  const result = { ladders, snakes, slides };
  connectionCache.set(safeTotal, result);
  return result;
}

export function getConnectionsForMode(
  mode: GameMode,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): BoardConnection[] {
  const { ladders, snakes, slides } = getConnectionsByType(totalSquares);
  return mode === 'slides' ? [...ladders, ...slides] : [...ladders, ...snakes];
}

export function getConnectionMapForMode(
  mode: GameMode,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): Record<number, BoardConnection> {
  return Object.fromEntries(
    getConnectionsForMode(mode, totalSquares).map((c) => [c.from, c])
  );
}

export function getSlotGridCoords(
  slotOneBased: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): { rowFromTop: number; col: number } {
  const { cols, rows, totalSlots } = getBoardDimensions(totalSquares);
  const clamped = Math.max(1, Math.min(totalSlots, slotOneBased));
  const zeroIdx = clamped - 1;
  const rowFromBottom = Math.floor(zeroIdx / cols);
  const colInRow = zeroIdx % cols;
  const col = rowFromBottom % 2 === 0 ? colInRow : cols - 1 - colInRow;
  const rowFromTop = rows - 1 - rowFromBottom;
  return { rowFromTop, col };
}

export function getSquareGridCoords(
  square: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): { rowFromTop: number; col: number } {
  const safeTotal = clampTotalSquares(totalSquares);
  const clamped = Math.max(1, Math.min(safeTotal, square));
  return getSlotGridCoords(clamped, safeTotal);
}

export function getSlotWorldPos(
  slotOneBased: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): THREE.Vector3 {
  const { cols, rows } = getBoardDimensions(totalSquares);
  const tileSize = getTileSize(totalSquares);
  const { rowFromTop, col } = getSlotGridCoords(slotOneBased, totalSquares);
  return new THREE.Vector3(
    (col - (cols - 1) / 2) * tileSize,
    BOARD_SURFACE_Y,
    (rowFromTop - (rows - 1) / 2) * tileSize
  );
}

export function getSquareWorldPos(
  square: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): THREE.Vector3 {
  const safeTotal = clampTotalSquares(totalSquares);
  const clamped = Math.max(1, Math.min(safeTotal, square));
  return getSlotWorldPos(clamped, safeTotal);
}

export function getWorldClusterOffset(
  indexInCell: number,
  totalInCell: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): { dx: number; dz: number } {
  if (totalInCell <= 1) return { dx: 0, dz: 0 };
  const scale = getTileScale(totalSquares);
  let base = { dx: 0, dz: 0 };

  if (totalInCell === 2) {
    base = indexInCell === 0 ? { dx: -0.22, dz: -0.1 } : { dx: 0.22, dz: 0.12 };
  } else if (totalInCell === 3) {
    const pts = [
      { dx: 0, dz: -0.24 },
      { dx: -0.24, dz: 0.18 },
      { dx: 0.24, dz: 0.18 },
    ];
    base = pts[indexInCell] || base;
  } else if (totalInCell === 4) {
    const pts = [
      { dx: -0.23, dz: -0.22 },
      { dx: 0.23, dz: -0.22 },
      { dx: -0.23, dz: 0.22 },
      { dx: 0.23, dz: 0.22 },
    ];
    base = pts[indexInCell] || base;
  } else {
    const pts6 = [
      { dx: -0.28, dz: -0.23 },
      { dx: 0, dz: -0.25 },
      { dx: 0.28, dz: -0.23 },
      { dx: -0.28, dz: 0.22 },
      { dx: 0, dz: 0.24 },
      { dx: 0.28, dz: 0.22 },
    ];
    base = pts6[indexInCell] || base;
  }

  return { dx: base.dx * scale, dz: base.dz * scale };
}

/**
 * Smooth 3D S-curve for snakes.
 */
export function createSnakeCurve3D(
  fromSq: number,
  toSq: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): THREE.CatmullRomCurve3 {
  const scale = Math.max(0.74, getTileScale(totalSquares));
  const start = getSquareWorldPos(fromSq, totalSquares);
  const end = getSquareWorldPos(toSq, totalSquares);
  const dirVec = new THREE.Vector3().subVectors(end, start);
  const len = dirVec.length() || 1;
  const perp = new THREE.Vector3(-dirVec.z / len, 0, dirVec.x / len);
  const amp = Math.min(0.85 * scale, Math.max(0.36 * scale, len * 0.21));
  const sign = fromSq % 2 === 0 ? 1 : -1;

  const p0 = new THREE.Vector3(start.x, BOARD_SURFACE_Y + 0.14 * scale, start.z);
  const p1 = new THREE.Vector3()
    .lerpVectors(start, end, 0.25)
    .addScaledVector(perp, amp * sign);
  p1.y = BOARD_SURFACE_Y + 0.16 * scale;

  const p2 = new THREE.Vector3().lerpVectors(start, end, 0.5);
  p2.y = BOARD_SURFACE_Y + 0.13 * scale;

  const p3 = new THREE.Vector3()
    .lerpVectors(start, end, 0.75)
    .addScaledVector(perp, -amp * sign);
  p3.y = BOARD_SURFACE_Y + 0.16 * scale;

  const p4 = new THREE.Vector3(end.x, BOARD_SURFACE_Y + 0.08 * scale, end.z);

  return new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4], false, 'catmullrom', 0.5);
}

/**
 * Smooth elevated 3D playground slide curve swooping down from `fromSq` to `toSq`.
 */
export function createSlideCurve3D(
  fromSq: number,
  toSq: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): THREE.CatmullRomCurve3 {
  const scale = Math.max(0.74, getTileScale(totalSquares));
  const start = getSquareWorldPos(fromSq, totalSquares);
  const end = getSquareWorldPos(toSq, totalSquares);
  const dirVec = new THREE.Vector3().subVectors(end, start);
  const len = dirVec.length() || 1;
  const perp = new THREE.Vector3(-dirVec.z / len, 0, dirVec.x / len);
  const curveSweep = Math.min(0.75 * scale, Math.max(0.28 * scale, len * 0.17));
  const sign = fromSq % 2 === 0 ? 1 : -1;

  const p0 = new THREE.Vector3(start.x, BOARD_SURFACE_Y + 0.44 * scale, start.z);
  const p1 = new THREE.Vector3()
    .lerpVectors(start, end, 0.28)
    .addScaledVector(perp, curveSweep * sign);
  p1.y = BOARD_SURFACE_Y + 0.34 * scale;

  const p2 = new THREE.Vector3()
    .lerpVectors(start, end, 0.62)
    .addScaledVector(perp, -curveSweep * 0.55 * sign);
  p2.y = BOARD_SURFACE_Y + 0.18 * scale;

  const p3 = new THREE.Vector3(end.x, BOARD_SURFACE_Y + 0.06 * scale, end.z);

  return new THREE.CatmullRomCurve3([p0, p1, p2, p3], false, 'catmullrom', 0.5);
}

export function evalLadder3D(
  fromSq: number,
  toSq: number,
  t: number,
  totalSquares: number = DEFAULT_TOTAL_SQUARES
): THREE.Vector3 {
  const scale = Math.max(0.74, getTileScale(totalSquares));
  const start = getSquareWorldPos(fromSq, totalSquares);
  const end = getSquareWorldPos(toSq, totalSquares);
  const pos = new THREE.Vector3().lerpVectors(start, end, t);
  pos.y = BOARD_SURFACE_Y + (0.12 + Math.sin(t * Math.PI) * 0.14) * scale;
  return pos;
}
