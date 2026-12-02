import * as THREE from 'three';
import { BOARD_SURFACE_Y } from './board';
import { LudoColor } from '../types/game';

export const LUDO_GRID_SIZE = 15;
export const LUDO_BOARD_SPAN = 11.7;
export const LUDO_TILE_SIZE = LUDO_BOARD_SPAN / LUDO_GRID_SIZE; // 0.78

export interface LudoColorConfig {
  id: LudoColor;
  label: string;
  primary: string;
  light: string;
  dark: string;
  startTrackIndex: number;
}

export const LUDO_COLORS: Record<LudoColor, LudoColorConfig> = {
  red: {
    id: 'red',
    label: 'Red',
    primary: '#D44235',
    light: '#FADBD8',
    dark: '#92261C',
    startTrackIndex: 0,
  },
  green: {
    id: 'green',
    label: 'Green',
    primary: '#2E8B57',
    light: '#D7F0E2',
    dark: '#1C5B38',
    startTrackIndex: 13,
  },
  yellow: {
    id: 'yellow',
    label: 'Yellow',
    primary: '#E0A11B',
    light: '#FDF1CC',
    dark: '#9A6B09',
    startTrackIndex: 26,
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    primary: '#2B6CB0',
    light: '#D6E8FA',
    dark: '#1B497A',
    startTrackIndex: 39,
  },
};

export function getLudoColorsForPlayerCount(count: number): LudoColor[] {
  if (count <= 2) return ['red', 'yellow']; // Opposite corners for balanced 2P duel
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

// 52-tile outer track clockwise starting at Red's Start square (row 13, col 6)
export const LUDO_OUTER_TRACK: Array<[number, number]> = [
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
];

// 8 Safe squares (4 colored starts + 4 star tiles)
export const LUDO_SAFE_GLOBAL_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_STAR_GLOBAL_INDICES = new Set<number>([8, 21, 34, 47]);

// 5-tile Home Columns (steps 51..55)
export const LUDO_HOME_COLUMNS: Record<LudoColor, Array<[number, number]>> = {
  red: [
    [13, 7],
    [12, 7],
    [11, 7],
    [10, 7],
    [9, 7],
  ],
  green: [
    [7, 1],
    [7, 2],
    [7, 3],
    [7, 4],
    [7, 5],
  ],
  yellow: [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
  ],
  blue: [
    [7, 13],
    [7, 12],
    [7, 11],
    [7, 10],
    [7, 9],
  ],
};

// 4 token spots inside each 6x6 corner yard (fractional grid coords)
export const LUDO_YARD_PADS: Record<LudoColor, Array<[number, number]>> = {
  red: [
    [10.65, 1.65],
    [10.65, 3.35],
    [12.35, 1.65],
    [12.35, 3.35],
  ],
  green: [
    [1.65, 1.65],
    [1.65, 3.35],
    [3.35, 1.65],
    [3.35, 3.35],
  ],
  yellow: [
    [1.65, 10.65],
    [1.65, 12.35],
    [3.35, 10.65],
    [3.35, 12.35],
  ],
  blue: [
    [10.65, 10.65],
    [10.65, 12.35],
    [12.35, 10.65],
    [12.35, 12.35],
  ],
};

// Center home finish slots inside the 3x3 center pinwheel (step 56)
export const LUDO_CENTER_HOME_SLOTS: Record<LudoColor, Array<[number, number]>> = {
  red: [
    [7.85, 6.72],
    [7.85, 7.28],
    [7.58, 6.86],
    [7.58, 7.14],
  ],
  green: [
    [6.72, 6.15],
    [7.28, 6.15],
    [6.86, 6.42],
    [7.14, 6.42],
  ],
  yellow: [
    [6.15, 6.72],
    [6.15, 7.28],
    [6.42, 6.86],
    [6.42, 7.14],
  ],
  blue: [
    [6.72, 7.85],
    [7.28, 7.85],
    [6.86, 7.58],
    [7.14, 7.58],
  ],
};

export function ludoGridToWorld(row: number, col: number): THREE.Vector3 {
  const half = (LUDO_GRID_SIZE - 1) / 2; // 7
  return new THREE.Vector3(
    (col - half) * LUDO_TILE_SIZE,
    BOARD_SURFACE_Y,
    (row - half) * LUDO_TILE_SIZE
  );
}

/**
 * Converts a player's relative Ludo token step (-1 = yard, 0..50 = outer track, 51..55 = home lane, 56 = finished)
 * to global outer track index (0..51), or null if not on outer track.
 */
export function getLudoGlobalOuterIndex(
  color: LudoColor,
  step: number
): number | null {
  if (step < 0 || step > 50) return null;
  const startIdx = LUDO_COLORS[color].startTrackIndex;
  return (startIdx + step) % 52;
}

export function getLudoTokenWorldPos(
  color: LudoColor,
  step: number,
  tokenIndex: number
): THREE.Vector3 {
  if (step < 0) {
    const [r, c] = LUDO_YARD_PADS[color][tokenIndex % 4];
    const pos = ludoGridToWorld(r, c);
    pos.y = 0.092;
    return pos;
  }
  if (step <= 50) {
    const globalIdx = getLudoGlobalOuterIndex(color, step)!;
    const [r, c] = LUDO_OUTER_TRACK[globalIdx];
    return ludoGridToWorld(r, c);
  }
  if (step <= 55) {
    const laneIdx = step - 51;
    const [r, c] = LUDO_HOME_COLUMNS[color][laneIdx];
    return ludoGridToWorld(r, c);
  }
  const [r, c] = LUDO_CENTER_HOME_SLOTS[color][tokenIndex % 4];
  const pos = ludoGridToWorld(r, c);
  pos.y = 0.072;
  return pos;
}

export function getLegalLudoTokenMoves(
  tokens: number[],
  roll: number
): number[] {
  const legal: number[] = [];
  tokens.forEach((step, idx) => {
    if (step === 56) return; // already home
    if (step === -1) {
      if (roll === 6) legal.push(idx);
    } else if (step + roll <= 56) {
      legal.push(idx);
    }
  });
  return legal;
}
