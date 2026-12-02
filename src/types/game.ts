export type CharacterId =
  | 'bunny'
  | 'fox'
  | 'bear'
  | 'frog'
  | 'cat'
  | 'duck'
  | 'owl'
  | 'panda'
  | 'tycoon'
  | 'artist'
  | 'baker'
  | 'captain'
  | 'inventor'
  | 'gardener'
  | 'skater'
  | 'scholar';

export type GameMode = 'snakes' | 'slides' | 'monopoly' | 'ludo';

export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  species: string;
  suggestedPlayerName: string;
  accentColor: string;
  bgTint: string;
  ringColor: string;
  textColor: string;
}

export interface PlayerConfig {
  id: string;
  name: string;
  characterId: CharacterId;
  monopolyCharacterId: CharacterId;
  isBot: boolean;
}

export interface Player extends PlayerConfig {
  // Snakes & Slides position (1..totalSquares); Monopoly space (0..39)
  position: number;
  turnsTaken: number;
  laddersClimbed: number;
  snakesSlid: number;
  sixesRolled: number;
  finishRank?: number; // 1 = 1st place, 2 = 2nd place, ..., N = last (loser)

  // Monopoly state
  cash: number;
  inJail: boolean;
  jailTurns: number;
  getOutOfJailCards: number;
  bankrupt: boolean;
  rentPaid: number;
  rentCollected: number;

  // Ludo state (-1 = in yard, 0..55 = track/home column steps, 56 = reached center home)
  ludoColor?: LudoColor;
  ludoTokens: number[];
  ludoCaptures: number;
  ludoHomeCount: number;
}

export interface BoardConnection {
  id: string;
  type: 'ladder' | 'snake' | 'slide';
  from: number;
  to: number;
  color: string;
  secondaryColor?: string;
}

export type GamePhase = 'SETUP' | 'PLAYING' | 'GAME_OVER';

export type FinishRule = 'exact_stay' | 'exact_bounce' | 'any_reach';

export interface MoveLogEntry {
  id: string;
  playerId: string;
  playerName: string;
  characterId: CharacterId;
  accentColor: string;
  roll: number;
  secondRoll?: number;
  from: number;
  to: number;
  event?:
    | 'ladder'
    | 'snake'
    | 'slide'
    | 'bounce'
    | 'blocked'
    | 'win'
    | 'bonus'
    | 'buy'
    | 'rent'
    | 'card'
    | 'jail'
    | 'tax'
    | 'bankrupt'
    | 'auction'
    | 'trade'
    | 'capture'
    | 'home';
  eventDetail?: string;
}

export interface ActiveTraversal {
  playerId: string;
  connection: BoardConnection;
  progress: number; // 0 to 1
}

// Monopoly domain types
export type MonopolyColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export type MonopolySpaceKind =
  | 'go'
  | 'property'
  | 'railroad'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'chest'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail';

export interface MonopolySpace {
  index: number;
  name: string;
  shortName: string;
  kind: MonopolySpaceKind;
  colorGroup?: MonopolyColorGroup;
  price?: number;
  rents?: number[]; // [base, 1h, 2h, 3h, 4h, hotel]
  houseCost?: number;
  mortgageValue?: number;
  taxAmount?: number;
}

export interface MonopolyOwnership {
  ownerId: string;
  houses: number; // 0..4 houses, 5 = hotel
  mortgaged: boolean;
}

export interface MonopolyPendingBuy {
  playerId: string;
  spaceIndex: number;
  wasDoubles: boolean;
  doublesCount: number;
}

export interface MonopolyCardBanner {
  deck: 'Chance' | 'Community Chest';
  title: string;
  description: string;
}

export type MonopolyNpcRole = 'police' | 'tax' | 'banker';

export interface MonopolyNpcTask {
  id: string;
  role: MonopolyNpcRole;
  spaceIndex: number;
  effectKind: 'jail' | 'tax' | 'cash' | 'buy' | 'mortgage' | 'unmortgage';
  amountText?: string;
  playerId?: string;
}

export interface MonopolyTileAnimEvent {
  id: string;
  spaceIndex: number;
  kind: 'build_house' | 'build_hotel' | 'buy' | 'mortgage' | 'unmortgage';
}

export type MonopolyPropKind =
  | 'cash'
  | 'chance_card'
  | 'chest_card'
  | 'deed_card'
  | 'jail_free';

export type MonopolyPropPlace =
  | 'player'
  | 'tile'
  | 'bank'
  | 'tax'
  | 'chance_deck'
  | 'chest_deck'
  | 'free_parking';

export interface MonopolyPropEvent {
  id: string;
  kind: MonopolyPropKind;
  fromType: MonopolyPropPlace;
  fromPlayerId?: string;
  fromSpaceIndex?: number;
  toType: MonopolyPropPlace;
  toPlayerId?: string;
  toSpaceIndex?: number;
  accentColor?: string;
  labelText?: string;
}

export interface MonopolyAuctionState {
  spaceIndex: number;
  currentBid: number;
  highestBidderId: string | null;
  turnBidderId: string;
  passedPlayerIds: string[];
  activeParticipantIds: string[];
  wasDoubles: boolean;
  doublesCount: number;
  actingPlayerIndex: number;
  fromSkippedPendingBuy: boolean;
}

export interface MonopolyTradeOffer {
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  requestCash: number;
  offerSpaces: number[];
  requestSpaces: number[];
  offerJailCards: number;
  requestJailCards: number;
}

