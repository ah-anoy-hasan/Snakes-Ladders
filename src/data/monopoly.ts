import * as THREE from 'three';
import { BOARD_SURFACE_Y } from './board';
import {
  MonopolyCardBanner,
  MonopolyColorGroup,
  MonopolyOwnership,
  MonopolySpace,
  MonopolyTradeOffer,
  Player,
} from '../types/game';

export const MONOPOLY_BOARD_SPAN = 11.8;
export const MONOPOLY_CORNER_SIZE = 1.54;
export const MONOPOLY_EDGE_WIDTH =
  (MONOPOLY_BOARD_SPAN - MONOPOLY_CORNER_SIZE * 2) / 9;

export const MONOPOLY_GROUP_COLORS: Record<MonopolyColorGroup, string> = {
  brown: '#7A4B2A',
  lightblue: '#6BB8DB',
  pink: '#C94D8A',
  orange: '#E07A22',
  red: '#C93A2B',
  yellow: '#E2B422',
  green: '#267E4D',
  darkblue: '#244A8D',
};

export const MONOPOLY_GROUP_LABELS: Record<MonopolyColorGroup, string> = {
  brown: 'Brown',
  lightblue: 'Light Blue',
  pink: 'Pink',
  orange: 'Orange',
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  darkblue: 'Dark Blue',
};

export const MONOPOLY_SPACES: MonopolySpace[] = [
  { index: 0, name: 'GO', shortName: 'GO', kind: 'go' },
  {
    index: 1,
    name: 'Mediterranean Ave',
    shortName: 'Mediterran.',
    kind: 'property',
    colorGroup: 'brown',
    price: 60,
    rents: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgageValue: 30,
  },
  { index: 2, name: 'Community Chest', shortName: 'Chest', kind: 'chest' },
  {
    index: 3,
    name: 'Baltic Avenue',
    shortName: 'Baltic Ave',
    kind: 'property',
    colorGroup: 'brown',
    price: 60,
    rents: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgageValue: 30,
  },
  { index: 4, name: 'Income Tax', shortName: 'Income Tax', kind: 'tax', taxAmount: 200 },
  {
    index: 5,
    name: 'Reading Railroad',
    shortName: 'Reading RR',
    kind: 'railroad',
    price: 200,
    mortgageValue: 100,
  },
  {
    index: 6,
    name: 'Oriental Avenue',
    shortName: 'Oriental',
    kind: 'property',
    colorGroup: 'lightblue',
    price: 100,
    rents: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  { index: 7, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    index: 8,
    name: 'Vermont Avenue',
    shortName: 'Vermont',
    kind: 'property',
    colorGroup: 'lightblue',
    price: 100,
    rents: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgageValue: 50,
  },
  {
    index: 9,
    name: 'Connecticut Ave',
    shortName: 'Connectic.',
    kind: 'property',
    colorGroup: 'lightblue',
    price: 120,
    rents: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgageValue: 60,
  },
  { index: 10, name: 'Jail / Visiting', shortName: 'Jail', kind: 'jail' },
  {
    index: 11,
    name: 'St. Charles Place',
    shortName: 'St. Charles',
    kind: 'property',
    colorGroup: 'pink',
    price: 140,
    rents: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    index: 12,
    name: 'Electric Company',
    shortName: 'Electric',
    kind: 'utility',
    price: 150,
    mortgageValue: 75,
  },
  {
    index: 13,
    name: 'States Avenue',
    shortName: 'States Ave',
    kind: 'property',
    colorGroup: 'pink',
    price: 140,
    rents: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgageValue: 70,
  },
  {
    index: 14,
    name: 'Virginia Avenue',
    shortName: 'Virginia',
    kind: 'property',
    colorGroup: 'pink',
    price: 160,
    rents: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgageValue: 80,
  },
  {
    index: 15,
    name: 'Pennsylvania RR',
    shortName: 'Penn. RR',
    kind: 'railroad',
    price: 200,
    mortgageValue: 100,
  },
  {
    index: 16,
    name: 'St. James Place',
    shortName: 'St. James',
    kind: 'property',
    colorGroup: 'orange',
    price: 180,
    rents: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  { index: 17, name: 'Community Chest', shortName: 'Chest', kind: 'chest' },
  {
    index: 18,
    name: 'Tennessee Avenue',
    shortName: 'Tennessee',
    kind: 'property',
    colorGroup: 'orange',
    price: 180,
    rents: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgageValue: 90,
  },
  {
    index: 19,
    name: 'New York Avenue',
    shortName: 'New York',
    kind: 'property',
    colorGroup: 'orange',
    price: 200,
    rents: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgageValue: 100,
  },
  { index: 20, name: 'Free Parking', shortName: 'Free Park.', kind: 'free_parking' },
  {
    index: 21,
    name: 'Kentucky Avenue',
    shortName: 'Kentucky',
    kind: 'property',
    colorGroup: 'red',
    price: 220,
    rents: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  { index: 22, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    index: 23,
    name: 'Indiana Avenue',
    shortName: 'Indiana',
    kind: 'property',
    colorGroup: 'red',
    price: 220,
    rents: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgageValue: 110,
  },
  {
    index: 24,
    name: 'Illinois Avenue',
    shortName: 'Illinois',
    kind: 'property',
    colorGroup: 'red',
    price: 240,
    rents: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgageValue: 120,
  },
  {
    index: 25,
    name: 'B. & O. Railroad',
    shortName: 'B. & O. RR',
    kind: 'railroad',
    price: 200,
    mortgageValue: 100,
  },
  {
    index: 26,
    name: 'Atlantic Avenue',
    shortName: 'Atlantic',
    kind: 'property',
    colorGroup: 'yellow',
    price: 260,
    rents: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    index: 27,
    name: 'Ventnor Avenue',
    shortName: 'Ventnor',
    kind: 'property',
    colorGroup: 'yellow',
    price: 260,
    rents: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgageValue: 130,
  },
  {
    index: 28,
    name: 'Water Works',
    shortName: 'Water',
    kind: 'utility',
    price: 150,
    mortgageValue: 75,
  },
  {
    index: 29,
    name: 'Marvin Gardens',
    shortName: 'Marvin',
    kind: 'property',
    colorGroup: 'yellow',
    price: 280,
    rents: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgageValue: 140,
  },
  { index: 30, name: 'Go To Jail', shortName: 'Go Jail', kind: 'go_to_jail' },
  {
    index: 31,
    name: 'Pacific Avenue',
    shortName: 'Pacific',
    kind: 'property',
    colorGroup: 'green',
    price: 300,
    rents: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  {
    index: 32,
    name: 'North Carolina Ave',
    shortName: 'N. Carolina',
    kind: 'property',
    colorGroup: 'green',
    price: 300,
    rents: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgageValue: 150,
  },
  { index: 33, name: 'Community Chest', shortName: 'Chest', kind: 'chest' },
  {
    index: 34,
    name: 'Pennsylvania Ave',
    shortName: 'Penn. Ave',
    kind: 'property',
    colorGroup: 'green',
    price: 320,
    rents: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgageValue: 160,
  },
  {
    index: 35,
    name: 'Short Line RR',
    shortName: 'Short Line',
    kind: 'railroad',
    price: 200,
    mortgageValue: 100,
  },
  { index: 36, name: 'Chance', shortName: 'Chance', kind: 'chance' },
  {
    index: 37,
    name: 'Park Place',
    shortName: 'Park Place',
    kind: 'property',
    colorGroup: 'darkblue',
    price: 350,
    rents: [35, 175, 500, 1100, 1300, 1500],
    houseCost: 200,
    mortgageValue: 175,
  },
  { index: 38, name: 'Luxury Tax', shortName: 'Luxury Tax', kind: 'tax', taxAmount: 100 },
  {
    index: 39,
    name: 'Boardwalk',
    shortName: 'Boardwalk',
    kind: 'property',
    colorGroup: 'darkblue',
    price: 400,
    rents: [50, 200, 600, 1400, 1700, 2000],
    houseCost: 200,
    mortgageValue: 200,
  },
];

export interface MonopolyCardDef extends MonopolyCardBanner {
  id: string;
  effect:
    | { type: 'move'; target: number; collectGo?: boolean }
    | { type: 'move_rel'; steps: number }
    | { type: 'nearest_railroad' }
    | { type: 'cash'; amount: number }
    | { type: 'collect_from_all'; amount: number }
    | { type: 'pay_each'; amount: number }
    | { type: 'repairs'; perHouse: number; perHotel: number }
    | { type: 'go_to_jail' }
    | { type: 'jail_free' };
}

export const CHANCE_CARDS: MonopolyCardDef[] = [
  {
    id: 'ch-go',
    deck: 'Chance',
    title: 'Advance to GO',
    description: 'Advance directly to GO and collect $200.',
    effect: { type: 'move', target: 0, collectGo: true },
  },
  {
    id: 'ch-boardwalk',
    deck: 'Chance',
    title: 'Stroll on Boardwalk',
    description: 'Advance token to Boardwalk (Space 39).',
    effect: { type: 'move', target: 39, collectGo: true },
  },
  {
    id: 'ch-illinois',
    deck: 'Chance',
    title: 'Advance to Illinois Ave',
    description: 'If you pass GO, collect $200.',
    effect: { type: 'move', target: 24, collectGo: true },
  },
  {
    id: 'ch-stcharles',
    deck: 'Chance',
    title: 'Advance to St. Charles Place',
    description: 'If you pass GO, collect $200.',
    effect: { type: 'move', target: 11, collectGo: true },
  },
  {
    id: 'ch-rr',
    deck: 'Chance',
    title: 'Express Train',
    description: 'Advance to the nearest Railroad.',
    effect: { type: 'nearest_railroad' },
  },
  {
    id: 'ch-back3',
    deck: 'Chance',
    title: 'Detour Ahead',
    description: 'Move back 3 spaces.',
    effect: { type: 'move_rel', steps: -3 },
  },
  {
    id: 'ch-dividend',
    deck: 'Chance',
    title: 'Bank Pays Dividend',
    description: 'Bank pays you a dividend of $50.',
    effect: { type: 'cash', amount: 50 },
  },
  {
    id: 'ch-loan',
    deck: 'Chance',
    title: 'Building Loan Matures',
    description: 'Collect $150 from the bank.',
    effect: { type: 'cash', amount: 150 },
  },
  {
    id: 'ch-speeding',
    deck: 'Chance',
    title: 'Speeding Fine',
    description: 'Pay $15 fine into the Free Parking pot.',
    effect: { type: 'cash', amount: -15 },
  },
  {
    id: 'ch-repairs',
    deck: 'Chance',
    title: 'General Repairs',
    description: 'Pay $25 for each house and $100 for each hotel.',
    effect: { type: 'repairs', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch-chairman',
    deck: 'Chance',
    title: 'Board Chairman',
    description: 'Pay each active player $50.',
    effect: { type: 'pay_each', amount: 50 },
  },
  {
    id: 'ch-jail',
    deck: 'Chance',
    title: 'Go Directly to Jail',
    description: 'Do not pass GO, do not collect $200.',
    effect: { type: 'go_to_jail' },
  },
  {
    id: 'ch-jailfree',
    deck: 'Chance',
    title: 'Get Out of Jail Free',
    description: 'Keep this card until needed to leave Jail.',
    effect: { type: 'jail_free' },
  },
];

export const COMMUNITY_CHEST_CARDS: MonopolyCardDef[] = [
  {
    id: 'cc-go',
    deck: 'Community Chest',
    title: 'Advance to GO',
    description: 'Collect $200 as you pass GO.',
    effect: { type: 'move', target: 0, collectGo: true },
  },
  {
    id: 'cc-error',
    deck: 'Community Chest',
    title: 'Bank Error in Your Favor',
    description: 'Collect $200 from the bank.',
    effect: { type: 'cash', amount: 200 },
  },
  {
    id: 'cc-stock',
    deck: 'Community Chest',
    title: 'Sale of Stock',
    description: 'You get $50 from your stock sale.',
    effect: { type: 'cash', amount: 50 },
  },
  {
    id: 'cc-holiday',
    deck: 'Community Chest',
    title: 'Holiday Fund Matures',
    description: 'Receive $100.',
    effect: { type: 'cash', amount: 100 },
  },
  {
    id: 'cc-taxrefund',
    deck: 'Community Chest',
    title: 'Income Tax Refund',
    description: 'Collect $20.',
    effect: { type: 'cash', amount: 20 },
  },
  {
    id: 'cc-beauty',
    deck: 'Community Chest',
    title: 'Second Prize in Contest',
    description: 'Collect $10.',
    effect: { type: 'cash', amount: 10 },
  },
  {
    id: 'cc-inherit',
    deck: 'Community Chest',
    title: 'You Inherit $100',
    description: 'Collect $100.',
    effect: { type: 'cash', amount: 100 },
  },
  {
    id: 'cc-birthday',
    deck: 'Community Chest',
    title: 'It Is Your Birthday',
    description: 'Collect $25 from every active player.',
    effect: { type: 'collect_from_all', amount: 25 },
  },
  {
    id: 'cc-doctor',
    deck: 'Community Chest',
    title: 'Doctor’s Fees',
    description: 'Pay $50.',
    effect: { type: 'cash', amount: -50 },
  },
  {
    id: 'cc-hospital',
    deck: 'Community Chest',
    title: 'Hospital Fees',
    description: 'Pay $100.',
    effect: { type: 'cash', amount: -100 },
  },
  {
    id: 'cc-repairs',
    deck: 'Community Chest',
    title: 'Street Repairs',
    description: 'Pay $40 per house and $115 per hotel.',
    effect: { type: 'repairs', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'cc-jail',
    deck: 'Community Chest',
    title: 'Go to Jail',
    description: 'Go directly to Jail. Do not pass GO.',
    effect: { type: 'go_to_jail' },
  },
  {
    id: 'cc-jailfree',
    deck: 'Community Chest',
    title: 'Get Out of Jail Free',
    description: 'Keep this card to escape Jail for free.',
    effect: { type: 'jail_free' },
  },
];

export interface MonopolySpaceLayout {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotY: number; // Rotation so "top" (color band) faces board center
  isCorner: boolean;
}

export function getMonopolySpaceLayout(index: number): MonopolySpaceLayout {
  const half = MONOPOLY_BOARD_SPAN / 2;
  const c = MONOPOLY_CORNER_SIZE;
  const e = MONOPOLY_EDGE_WIDTH;
  const i = ((index % 40) + 40) % 40;

  if (i === 0) {
    return { x: half - c / 2, z: half - c / 2, width: c, depth: c, rotY: 0, isCorner: true };
  }
  if (i > 0 && i < 10) {
    const x = half - c - (i - 0.5) * e;
    return { x, z: half - c / 2, width: e, depth: c, rotY: 0, isCorner: false };
  }
  if (i === 10) {
    return { x: -half + c / 2, z: half - c / 2, width: c, depth: c, rotY: 0, isCorner: true };
  }
  if (i > 10 && i < 20) {
    const z = half - c - (i - 10 - 0.5) * e;
    return { x: -half + c / 2, z, width: e, depth: c, rotY: -Math.PI / 2, isCorner: false };
  }
  if (i === 20) {
    return { x: -half + c / 2, z: -half + c / 2, width: c, depth: c, rotY: 0, isCorner: true };
  }
  if (i > 20 && i < 30) {
    const x = -half + c + (i - 20 - 0.5) * e;
    return { x, z: -half + c / 2, width: e, depth: c, rotY: Math.PI, isCorner: false };
  }
  if (i === 30) {
    return { x: half - c / 2, z: -half + c / 2, width: c, depth: c, rotY: 0, isCorner: true };
  }
  // 31..39 (Right side moving down)
  const z = -half + c + (i - 30 - 0.5) * e;
  return { x: half - c / 2, z, width: e, depth: c, rotY: Math.PI / 2, isCorner: false };
}

export function getMonopolySpaceWorldPos(index: number): THREE.Vector3 {
  const layout = getMonopolySpaceLayout(index);
  // Push tokens slightly toward the outer readable half of edge properties so houses stay visible
  if (layout.isCorner) {
    return new THREE.Vector3(layout.x, BOARD_SURFACE_Y, layout.z);
  }
  const outward = new THREE.Vector3(0, 0, 0.14).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    layout.rotY
  );
  return new THREE.Vector3(
    layout.x + outward.x,
    BOARD_SURFACE_Y,
    layout.z + outward.z
  );
}

export function getMonopolyGroupSpaces(group: MonopolyColorGroup): MonopolySpace[] {
  return MONOPOLY_SPACES.filter((s) => s.colorGroup === group);
}

export function playerOwnsFullGroup(
  playerId: string,
  group: MonopolyColorGroup,
  ownership: Record<number, MonopolyOwnership>
): boolean {
  const spaces = getMonopolyGroupSpaces(group);
  return (
    spaces.length > 0 &&
    spaces.every((s) => ownership[s.index]?.ownerId === playerId)
  );
}

export function calculateMonopolyRent(
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>,
  diceSum: number
): number {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  if (!space || !own || own.mortgaged) return 0;

  if (space.kind === 'railroad') {
    const ownedCount = MONOPOLY_SPACES.filter(
      (s) => s.kind === 'railroad' && ownership[s.index]?.ownerId === own.ownerId && !ownership[s.index]?.mortgaged
    ).length;
    return 25 * Math.pow(2, Math.max(0, ownedCount - 1));
  }

  if (space.kind === 'utility') {
    const ownedCount = MONOPOLY_SPACES.filter(
      (s) => s.kind === 'utility' && ownership[s.index]?.ownerId === own.ownerId && !ownership[s.index]?.mortgaged
    ).length;
    return diceSum * (ownedCount >= 2 ? 10 : 4);
  }

  if (space.kind === 'property' && space.rents) {
    if (own.houses > 0) {
      return space.rents[Math.min(5, own.houses)];
    }
    const hasSet =
      space.colorGroup !== undefined &&
      playerOwnsFullGroup(own.ownerId, space.colorGroup, ownership);
    return hasSet ? space.rents[0] * 2 : space.rents[0];
  }

  return 0;
}

export const MAX_BANK_HOUSES = 32;
export const MAX_BANK_HOTELS = 12;

export interface BankBuildingSupply {
  housesUsed: number;
  hotelsUsed: number;
  housesLeft: number;
  hotelsLeft: number;
}

export function getBankBuildingSupply(
  ownership: Record<number, MonopolyOwnership>
): BankBuildingSupply {
  let housesUsed = 0;
  let hotelsUsed = 0;
  Object.values(ownership).forEach((own) => {
    if (own.houses >= 1 && own.houses <= 4) {
      housesUsed += own.houses;
    } else if (own.houses === 5) {
      hotelsUsed += 1;
    }
  });
  return {
    housesUsed,
    hotelsUsed,
    housesLeft: Math.max(0, MAX_BANK_HOUSES - housesUsed),
    hotelsLeft: Math.max(0, MAX_BANK_HOTELS - hotelsUsed),
  };
}

export function canBuildHouseOnSpace(
  playerId: string,
  playerCash: number,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>,
  checkSupply = true
): boolean {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  if (
    !space ||
    space.kind !== 'property' ||
    !space.colorGroup ||
    !space.houseCost ||
    !own ||
    own.ownerId !== playerId ||
    own.mortgaged ||
    own.houses >= 5 ||
    playerCash < space.houseCost
  ) {
    return false;
  }

  const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
  if (!groupSpaces.every((s) => ownership[s.index]?.ownerId === playerId && !ownership[s.index]?.mortgaged)) {
    return false;
  }

  // Even-building rule: cannot exceed min houses in group by more than 0
  const minHouses = Math.min(...groupSpaces.map((s) => ownership[s.index]?.houses ?? 0));
  if (own.houses !== minHouses) return false;

  if (checkSupply) {
    const supply = getBankBuildingSupply(ownership);
    if (own.houses < 4 && supply.housesLeft <= 0) return false;
    if (own.houses === 4 && supply.hotelsLeft <= 0) return false;
  }

  return true;
}

export function getHouseSellOutcome(
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>
): { nextHouses: number; refund: number; label: string } {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  const halfCost = Math.floor((space?.houseCost ?? 50) / 2);
  if (!own || own.houses <= 0) {
    return { nextHouses: 0, refund: 0, label: 'Sell' };
  }
  if (own.houses === 5) {
    const supply = getBankBuildingSupply(ownership);
    if (supply.housesLeft >= 4) {
      return { nextHouses: 4, refund: halfCost, label: `-Hotel +$${halfCost}` };
    }
    // Classic shortage rule: downgrade hotel to available houses and refund difference
    const nextHouses = supply.housesLeft;
    const levelsSold = 5 - nextHouses;
    return {
      nextHouses,
      refund: levelsSold * halfCost,
      label: `-Hotel +$${levelsSold * halfCost}`,
    };
  }
  return {
    nextHouses: own.houses - 1,
    refund: halfCost,
    label: `-House +$${halfCost}`,
  };
}

export function canSellHouseOnSpace(
  playerId: string,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>
): boolean {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  if (
    !space ||
    space.kind !== 'property' ||
    !space.colorGroup ||
    !space.houseCost ||
    !own ||
    own.ownerId !== playerId ||
    own.houses <= 0
  ) {
    return false;
  }
  const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
  const maxHouses = Math.max(...groupSpaces.map((s) => ownership[s.index]?.houses ?? 0));
  return own.houses === maxHouses;
}

export function canMortgageSpace(
  playerId: string,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>
): boolean {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  if (
    !space ||
    !space.mortgageValue ||
    !own ||
    own.ownerId !== playerId ||
    own.mortgaged ||
    own.houses > 0
  ) {
    return false;
  }
  // Classic rule: no property in a color group may have buildings before mortgaging any lot in that group
  if (space.colorGroup) {
    const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
    if (groupSpaces.some((s) => (ownership[s.index]?.houses ?? 0) > 0)) {
      return false;
    }
  }
  return true;
}

export function getUnmortgageCost(space: MonopolySpace): number {
  return Math.ceil((space.mortgageValue ?? 0) * 1.1);
}

export function getMortgageTransferFee(space: MonopolySpace): number {
  return Math.ceil((space.mortgageValue ?? 0) * 0.1);
}

export function canTradeSpace(
  playerId: string,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>
): boolean {
  const space = MONOPOLY_SPACES[spaceIndex];
  const own = ownership[spaceIndex];
  if (!space || !own || own.ownerId !== playerId || own.houses > 0) {
    return false;
  }
  if (space.colorGroup) {
    const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
    if (groupSpaces.some((s) => (ownership[s.index]?.houses ?? 0) > 0)) {
      return false;
    }
  }
  return true;
}

export function getBotAuctionMaxBid(
  bot: Player,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>
): number {
  const space = MONOPOLY_SPACES[spaceIndex];
  if (!space || !space.price) return 0;
  const reserve = Math.max(40, Math.min(120, Math.floor(bot.cash * 0.12)));
  const maxAffordable = Math.max(0, bot.cash - reserve);
  if (maxAffordable < 10) return 0;

  let multiplier = 0.92;
  if (space.colorGroup) {
    const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
    const botOwned = groupSpaces.filter(
      (s) => s.index !== spaceIndex && ownership[s.index]?.ownerId === bot.id
    ).length;
    if (botOwned === groupSpaces.length - 1) {
      multiplier = 1.48; // Completes a monopoly!
    } else if (botOwned > 0) {
      multiplier = 1.15;
    }
  } else if (space.kind === 'railroad') {
    const rrOwned = MONOPOLY_SPACES.filter(
      (s) => s.kind === 'railroad' && ownership[s.index]?.ownerId === bot.id
    ).length;
    multiplier = rrOwned >= 2 ? 1.3 : 1.05;
  }

  return Math.min(maxAffordable, Math.floor((space.price * multiplier) / 10) * 10);
}

function estimateSpaceTradeValueForPlayer(
  playerId: string,
  spaceIndex: number,
  ownership: Record<number, MonopolyOwnership>,
  acquiring: boolean
): number {
  const space = MONOPOLY_SPACES[spaceIndex];
  if (!space || !space.price) return 0;
  const own = ownership[spaceIndex];
  let value = own?.mortgaged ? (space.mortgageValue ?? space.price * 0.5) * 0.85 : space.price;

  if (space.colorGroup) {
    const groupSpaces = getMonopolyGroupSpaces(space.colorGroup);
    const playerCountInGroup = groupSpaces.filter(
      (s) => ownership[s.index]?.ownerId === playerId
    ).length;
    if (acquiring && playerCountInGroup === groupSpaces.length - 1) {
      value *= 1.65;
    } else if (!acquiring && playerCountInGroup === groupSpaces.length) {
      value *= 1.85; // Bot avoids breaking its own full set
    } else if (acquiring && playerCountInGroup > 0) {
      value *= 1.2;
    }
  } else if (space.kind === 'railroad') {
    const rrOwned = MONOPOLY_SPACES.filter(
      (s) => s.kind === 'railroad' && ownership[s.index]?.ownerId === playerId
    ).length;
    if (rrOwned >= 2) value *= 1.3;
  }

  return value;
}

export function evaluateBotTrade(
  bot: Player,
  offer: MonopolyTradeOffer,
  ownership: Record<number, MonopolyOwnership>
): boolean {
  // Bot is the recipient (toPlayerId === bot.id)
  if (offer.toPlayerId !== bot.id) return false;

  // Check bot can afford requested cash + 10% fee on any mortgaged incoming deeds
  const incomingMortgageFee = offer.offerSpaces.reduce((sum, idx) => {
    const sp = MONOPOLY_SPACES[idx];
    return sum + (ownership[idx]?.mortgaged && sp ? getMortgageTransferFee(sp) : 0);
  }, 0);
  if (bot.cash + offer.offerCash < offer.requestCash + incomingMortgageFee) {
    return false;
  }

  const receivedValue =
    offer.offerCash +
    offer.offerJailCards * 45 +
    offer.offerSpaces.reduce(
      (sum, idx) => sum + estimateSpaceTradeValueForPlayer(bot.id, idx, ownership, true),
      0
    ) -
    incomingMortgageFee;

  const givenValue =
    offer.requestCash +
    offer.requestJailCards * 45 +
    offer.requestSpaces.reduce(
      (sum, idx) => sum + estimateSpaceTradeValueForPlayer(bot.id, idx, ownership, false),
      0
    );

  // Must actually exchange something meaningful
  if (receivedValue <= 0 && givenValue <= 0) return false;

  return receivedValue >= givenValue * 1.04;
}

export function calculateNetWorth(
  playerId: string,
  cash: number,
  ownership: Record<number, MonopolyOwnership>
): number {
  let total = cash;
  for (const space of MONOPOLY_SPACES) {
    const own = ownership[space.index];
    if (own && own.ownerId === playerId) {
      if (own.mortgaged) {
        total += space.mortgageValue ?? 0;
      } else {
        total += space.price ?? 0;
      }
      total += (own.houses || 0) * (space.houseCost ?? 0);
    }
  }
  return total;
}
