export type CharacterId =
  | 'bunny'
  | 'fox'
  | 'bear'
  | 'frog'
  | 'cat'
  | 'duck'
  | 'owl'
  | 'panda';

export type GameMode = 'snakes' | 'slides';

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
  isBot: boolean;
}

export interface Player extends PlayerConfig {
  position: number; // 1 to totalSquares
  turnsTaken: number;
  laddersClimbed: number;
  snakesSlid: number;
  sixesRolled: number;
  finishRank?: number; // 1 = 1st place, 2 = 2nd place, ..., N = last (loser)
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
  from: number;
  to: number;
  event?: 'ladder' | 'snake' | 'slide' | 'bounce' | 'blocked' | 'win' | 'bonus';
  eventDetail?: string;
}

export interface ActiveTraversal {
  playerId: string;
  connection: BoardConnection;
  progress: number; // 0 to 1
}
