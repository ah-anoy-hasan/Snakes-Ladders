import Peer, { DataConnection } from 'peerjs';
import {
  GameMode,
  GamePhase,
  LudoColor,
  OnlineGameSnapshot,
  OnlineRoomSettings,
  OnlineRoomState,
  Player,
  PlayerConfig,
} from '../types/game';

const ANIMAL_CHARACTER_IDS = ['bunny', 'fox', 'frog', 'duck', 'cat', 'bear', 'owl', 'panda'] as const;
const HUMAN_CHARACTER_IDS = [
  'tycoon',
  'artist',
  'baker',
  'captain',
  'inventor',
  'gardener',
  'skater',
  'scholar',
] as const;
const ALL_LUDO_COLORS: LudoColor[] = ['red', 'green', 'yellow', 'blue'];

const DEFAULT_BASE_CONFIGS: PlayerConfig[] = [
  { id: 'p1', name: 'Player 1', characterId: 'bunny', monopolyCharacterId: 'tycoon', isBot: false },
  { id: 'p2', name: 'Player 2', characterId: 'fox', monopolyCharacterId: 'artist', isBot: false },
  { id: 'p3', name: 'Player 3', characterId: 'frog', monopolyCharacterId: 'baker', isBot: false },
  { id: 'p4', name: 'Player 4', characterId: 'duck', monopolyCharacterId: 'captain', isBot: false },
  { id: 'p5', name: 'Player 5', characterId: 'cat', monopolyCharacterId: 'inventor', isBot: false },
  { id: 'p6', name: 'Player 6', characterId: 'bear', monopolyCharacterId: 'gardener', isBot: false },
];

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function peerIdForRoom(roomId: string): string {
  return `tbg3d-room-${roomId.toUpperCase()}`;
}

export function generateClientRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return id;
}

export function isStaticHostingEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.vercel.app')
  );
}

function getPoolForMode(mode: GameMode): readonly string[] {
  return mode === 'monopoly' ? HUMAN_CHARACTER_IDS : ANIMAL_CHARACTER_IDS;
}

function getCharacterFieldForMode(mode: GameMode): 'monopolyCharacterId' | 'characterId' {
  return mode === 'monopoly' ? 'monopolyCharacterId' : 'characterId';
}

function getMaxPlayersForMode(mode: GameMode): number {
  return mode === 'ludo' ? 4 : 6;
}

function getLudoColorsForCount(count: number): LudoColor[] {
  if (count <= 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

function ensureUniqueCharacterConfigs(
  configs: PlayerConfig[],
  mode: GameMode
): PlayerConfig[] {
  const pool = getPoolForMode(mode);
  const field = getCharacterFieldForMode(mode);
  const used = new Set<string>();
  return configs.map((cfg) => {
    let ch = cfg[field];
    if (used.has(ch)) {
      const free = pool.find((id) => !used.has(id));
      if (free) ch = free as PlayerConfig[typeof field];
    }
    used.add(ch);
    return { ...cfg, [field]: ch };
  });
}

function getTakenCharacters(
  phase: GamePhase,
  settings: OnlineRoomSettings,
  playerConfigs: PlayerConfig[],
  snapshot: OnlineGameSnapshot | null
) {
  const field = getCharacterFieldForMode(settings.gameMode);
  if (phase !== 'SETUP' && snapshot) {
    return snapshot.players.map((p) =>
      settings.gameMode === 'monopoly' ? p.monopolyCharacterId : p.characterId
    );
  }
  const activeCount = Math.min(
    playerConfigs.length,
    getMaxPlayersForMode(settings.gameMode),
    settings.playerCount
  );
  const taken = new Set<OnlineRoomState['takenCharacters'][number]>();
  for (let i = 0; i < activeCount; i++) {
    const cfg = playerConfigs[i];
    if (cfg && (cfg.ownerClientId || cfg.isBot)) {
      taken.add(cfg[field]);
    }
  }
  return Array.from(taken);
}

function buildInitialSnapshot(
  settings: OnlineRoomSettings,
  playerConfigs: PlayerConfig[]
): OnlineGameSnapshot {
  const maxP = getMaxPlayersForMode(settings.gameMode);
  const effectiveCount = Math.max(2, Math.min(maxP, settings.playerCount));
  const ludoColors = getLudoColorsForCount(effectiveCount);

  const activePlayers: Player[] = playerConfigs
    .slice(0, effectiveCount)
    .map((cfg, idx) => ({
      ...cfg,
      characterId:
        settings.gameMode === 'monopoly' ? cfg.monopolyCharacterId : cfg.characterId,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      position: settings.gameMode === 'monopoly' ? 0 : 1,
      turnsTaken: 0,
      laddersClimbed: 0,
      snakesSlid: 0,
      sixesRolled: 0,
      cash: settings.monopolyStartingCash,
      inJail: false,
      jailTurns: 0,
      getOutOfJailCards: 0,
      bankrupt: false,
      rentPaid: 0,
      rentCollected: 0,
      ludoColor: settings.gameMode === 'ludo' ? ludoColors[idx] : undefined,
      ludoTokens:
        settings.gameMode === 'ludo'
          ? Array.from({ length: settings.ludoTokensPerPlayer }, () => -1)
          : [],
      ludoCaptures: 0,
      ludoHomeCount: 0,
    }));

  return {
    players: activePlayers,
    currentPlayerIndex: 0,
    diceValue: 6,
    secondDiceValue: 1,
    winnerId: null,
    monopolyOwnership: {},
    freeParkingPot: 0,
    monopolyPendingBuy: null,
    monopolyAuction: null,
    monopolyCardBanner: null,
    ludoPendingRoll: null,
    ludoSelectableTokens: [],
    consecutiveSixes: 0,
    consecutiveDoubles: 0,
    turnStatusText:
      settings.gameMode === 'monopoly'
        ? `${activePlayers[0].name}'s turn · Roll 2 dice`
        : `${activePlayers[0].name}'s turn to roll`,
  };
}

export class P2PPeerRoomSession {
  private peer: Peer | null = null;
  private isHost = false;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<DataConnection, string>(); // conn -> clientId
  private room: {
    roomId: string;
    hostClientId: string;
    seq: number;
    checkpointSeq: number;
    phase: GamePhase;
    settings: OnlineRoomSettings;
    playerConfigs: PlayerConfig[];
    snapshot: OnlineGameSnapshot | null;
  } | null = null;
  private onMessage: (msg: Record<string, any>) => void;
  private destroyed = false;

  constructor(onMessage: (msg: Record<string, any>) => void) {
    this.onMessage = onMessage;
  }

  public destroy(): void {
    this.destroyed = true;
    this.guestConns.forEach((_cid, conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    this.guestConns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.room = null;
  }

  private getConnectedClientIds(): string[] {
    if (!this.room) return [];
    const set = new Set<string>([this.room.hostClientId]);
    this.guestConns.forEach((cid) => set.add(cid));
    return Array.from(set);
  }

  private serializeRoom(): OnlineRoomState {
    const r = this.room!;
    return {
      roomId: r.roomId,
      hostClientId: r.hostClientId,
      seq: r.seq,
      phase: r.phase,
      settings: r.settings,
      playerConfigs: r.playerConfigs,
      connectedClientIds: this.getConnectedClientIds(),
      takenCharacters: getTakenCharacters(
        r.phase,
        r.settings,
        r.playerConfigs,
        r.snapshot
      ),
      snapshot: r.snapshot,
    };
  }

  private broadcast(payload: Record<string, any>): void {
    if (!this.destroyed) {
      this.onMessage(payload);
    }
    this.guestConns.forEach((_cid, conn) => {
      if (conn.open) {
        try {
          conn.send(payload);
        } catch {
          // ignore send errors on closing conn
        }
      }
    });
  }

  private broadcastRoomState(): void {
    if (!this.room) return;
    this.broadcast({ type: 'ROOM_STATE', room: this.serializeRoom() });
  }

  public createHostRoom(msg: Record<string, any>): void {
    const clientId = String(msg.clientId || '').trim();
    if (!clientId) return;

    const settings = msg.settings as OnlineRoomSettings;
    const incomingConfigs = (msg.playerConfigs as PlayerConfig[]) || [];
    const phase: GamePhase =
      msg.phase === 'PLAYING' || msg.phase === 'GAME_OVER' ? msg.phase : 'SETUP';
    const snapshot = (msg.snapshot as OnlineGameSnapshot | null) ?? null;

    const normalizedConfigs: PlayerConfig[] = DEFAULT_BASE_CONFIGS.map((base, idx) => {
      const inc = incomingConfigs[idx];
      if (!inc) return { ...base };
      return {
        ...base,
        ...inc,
        ownerClientId:
          inc.ownerClientId ?? (idx === 0 && !inc.isBot ? clientId : undefined),
      };
    });

    const normalizedSnapshot = snapshot
      ? {
          ...snapshot,
          players: snapshot.players.map((p, idx) => ({
            ...p,
            ownerClientId:
              p.ownerClientId ?? (idx === 0 && !p.isBot ? clientId : undefined),
          })),
        }
      : null;

    const roomId =
      typeof msg.requestedRoomId === 'string' && msg.requestedRoomId.trim().length >= 4
        ? msg.requestedRoomId.trim().toUpperCase()
        : generateClientRoomCode();

    this.isHost = true;
    this.room = {
      roomId,
      hostClientId: clientId,
      seq: 1,
      checkpointSeq: 1,
      phase,
      settings,
      playerConfigs: ensureUniqueCharacterConfigs(normalizedConfigs, settings.gameMode),
      snapshot: normalizedSnapshot,
    };

    // Emit ROOM_CREATED immediately so the shareable invite link displays without waiting
    this.onMessage({ type: 'ROOM_CREATED', room: this.serializeRoom() });
    this.bootHostPeer(roomId);
  }

  private bootHostPeer(roomId: string, attempt: number = 0): void {
    if (this.destroyed || !this.room) return;
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }

    const peer = new Peer(peerIdForRoom(roomId), { config: ICE_CONFIG });
    this.peer = peer;

    peer.on('connection', (conn) => {
      conn.on('data', (raw) => {
        if (!raw || typeof raw !== 'object') return;
        this.handleHostIncoming(raw as Record<string, any>, conn);
      });
      conn.on('close', () => {
        if (this.guestConns.delete(conn)) {
          this.broadcastRoomState();
        }
      });
      conn.on('error', () => {
        if (this.guestConns.delete(conn)) {
          this.broadcastRoomState();
        }
      });
    });

    peer.on('error', (err: any) => {
      if (this.destroyed || !this.room) return;
      if (err?.type === 'unavailable-id' && attempt < 4) {
        const nextCode = generateClientRoomCode();
        this.room.roomId = nextCode;
        this.broadcastRoomState();
        this.bootHostPeer(nextCode, attempt + 1);
      }
    });
  }

  public joinRemoteRoom(roomId: string, clientId: string): void {
    const cleanCode = roomId.trim().toUpperCase();
    if (!cleanCode || !clientId) return;

    this.isHost = false;
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }

    const peer = new Peer({ config: ICE_CONFIG });
    this.peer = peer;

    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled && !this.destroyed) {
        settled = true;
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'NOT_FOUND',
          message:
            'Could not connect to this room. Make sure the host still has the game open.',
        });
      }
    }, 9500);

    peer.on('open', () => {
      if (this.destroyed) return;
      const conn = peer.connect(peerIdForRoom(cleanCode), { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        if (this.destroyed) return;
        conn.send({ type: 'JOIN_ROOM', roomId: cleanCode, clientId });
      });

      conn.on('data', (raw) => {
        if (!raw || typeof raw !== 'object') return;
        const msg = raw as Record<string, any>;
        if (msg.type === 'ROOM_STATE') {
          settled = true;
          window.clearTimeout(timeout);
        }
        this.onMessage(msg);
      });

      conn.on('close', () => {
        if (!settled && !this.destroyed) {
          settled = true;
          window.clearTimeout(timeout);
          this.onMessage({
            type: 'ROOM_ERROR',
            code: 'CLOSED',
            message: 'Connection to the host closed.',
          });
        }
      });

      conn.on('error', () => {
        if (!settled && !this.destroyed) {
          settled = true;
          window.clearTimeout(timeout);
          this.onMessage({
            type: 'ROOM_ERROR',
            code: 'CONN_ERROR',
            message: 'Unable to reach the host browser.',
          });
        }
      });
    });

    peer.on('error', (err: any) => {
      if (!settled && !this.destroyed) {
        settled = true;
        window.clearTimeout(timeout);
        this.onMessage({
          type: 'ROOM_ERROR',
          code: String(err?.type || 'PEER_ERROR'),
          message:
            err?.type === 'peer-unavailable'
              ? 'This game link has expired or the host is offline.'
              : 'Unable to connect to peer-to-peer multiplayer.',
        });
      }
    });
  }

  public send(msg: Record<string, any>): void {
    if (this.isHost && this.room) {
      this.handleHostIncoming(msg, null);
      return;
    }
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  private replyDirect(conn: DataConnection | null, payload: Record<string, any>): void {
    if (conn) {
      if (conn.open) conn.send(payload);
    } else {
      this.onMessage(payload);
    }
  }

  private handleHostIncoming(
    msg: Record<string, any>,
    senderConn: DataConnection | null
  ): void {
    if (!this.room) return;
    const r = this.room;
    const type = String(msg.type || '');
    const clientId = String(msg.clientId || '').trim();

    if (type === 'JOIN_ROOM') {
      if (senderConn && clientId) {
        this.guestConns.set(senderConn, clientId);
      }
      this.broadcastRoomState();
      return;
    }

    if (type === 'LEAVE_ROOM') {
      if (senderConn && this.guestConns.delete(senderConn)) {
        this.broadcastRoomState();
      }
      return;
    }

    if (!clientId) return;

    if (type === 'CLAIM_SEAT') {
      const rawName = String(msg.name || '').trim().slice(0, 18);
      const characterId = String(msg.characterId || '').trim() as PlayerConfig['characterId'];
      const pool = getPoolForMode(r.settings.gameMode);
      if (!pool.includes(characterId)) {
        this.replyDirect(senderConn, {
          type: 'ROOM_ERROR',
          code: 'INVALID_CHAR',
          message: 'Please choose a valid character.',
        });
        return;
      }

      const field = getCharacterFieldForMode(r.settings.gameMode);
      const maxPlayers = getMaxPlayersForMode(r.settings.gameMode);

      if (r.phase === 'GAME_OVER') {
        this.replyDirect(senderConn, {
          type: 'ROOM_ERROR',
          code: 'GAME_OVER',
          message: 'This match has already finished.',
        });
        return;
      }

      if (r.phase === 'PLAYING' && r.snapshot) {
        const existingPlayer = r.snapshot.players.find(
          (p) => p.ownerClientId === clientId
        );
        if (existingPlayer) {
          const clash = r.snapshot.players.some(
            (p) =>
              p.id !== existingPlayer.id &&
              (r.settings.gameMode === 'monopoly'
                ? p.monopolyCharacterId
                : p.characterId) === characterId
          );
          if (clash) {
            this.replyDirect(senderConn, {
              type: 'ROOM_ERROR',
              code: 'CHAR_TAKEN',
              message: 'That character is already taken by another player.',
            });
            return;
          }
          existingPlayer.name = rawName || existingPlayer.name;
          existingPlayer.characterId = characterId;
          existingPlayer[field] = characterId;
          r.playerConfigs = r.playerConfigs.map((cfg) =>
            cfg.id === existingPlayer.id
              ? { ...cfg, name: existingPlayer.name, characterId, [field]: characterId }
              : cfg
          );
          r.seq += 1;
          this.broadcastRoomState();
          return;
        }

        const takenSet = new Set<string>(
          getTakenCharacters(r.phase, r.settings, r.playerConfigs, r.snapshot)
        );
        if (takenSet.has(characterId)) {
          this.replyDirect(senderConn, {
            type: 'ROOM_ERROR',
            code: 'CHAR_TAKEN',
            message: 'That character was just taken by someone else. Pick another!',
          });
          return;
        }

        if (r.snapshot.players.length < maxPlayers) {
          const usedIds = new Set(r.snapshot.players.map((p) => p.id));
          let nextIdx = r.snapshot.players.length;
          let newId = `p${nextIdx + 1}`;
          while (usedIds.has(newId)) {
            nextIdx += 1;
            newId = `p${nextIdx + 1}`;
          }

          const usedLudoColors = new Set(
            r.snapshot.players.map((p) => p.ludoColor).filter(Boolean)
          );
          const assignedLudoColor =
            r.settings.gameMode === 'ludo'
              ? ALL_LUDO_COLORS.find((c) => !usedLudoColors.has(c)) ?? 'blue'
              : undefined;

          const playerName = rawName || `Player ${r.snapshot.players.length + 1}`;
          const newPlayer: Player = {
            id: newId,
            name: playerName,
            characterId,
            monopolyCharacterId:
              r.settings.gameMode === 'monopoly' ? characterId : 'tycoon',
            isBot: false,
            ownerClientId: clientId,
            position: r.settings.gameMode === 'monopoly' ? 0 : 1,
            turnsTaken: 0,
            laddersClimbed: 0,
            snakesSlid: 0,
            sixesRolled: 0,
            cash: r.settings.monopolyStartingCash,
            inJail: false,
            jailTurns: 0,
            getOutOfJailCards: 0,
            bankrupt: false,
            rentPaid: 0,
            rentCollected: 0,
            ludoColor: assignedLudoColor,
            ludoTokens:
              r.settings.gameMode === 'ludo'
                ? Array.from({ length: r.settings.ludoTokensPerPlayer }, () => -1)
                : [],
            ludoCaptures: 0,
            ludoHomeCount: 0,
          };
          newPlayer[field] = characterId;

          r.snapshot.players = [...r.snapshot.players, newPlayer];
          r.settings.playerCount = r.snapshot.players.length;
          const cfgIdx = r.playerConfigs.findIndex((c) => c.id === newId);
          const updatedCfg: PlayerConfig = {
            id: newId,
            name: playerName,
            characterId,
            monopolyCharacterId: newPlayer.monopolyCharacterId,
            isBot: false,
            ownerClientId: clientId,
          };
          if (cfgIdx !== -1) {
            r.playerConfigs[cfgIdx] = updatedCfg;
          } else if (r.playerConfigs.length < maxPlayers) {
            r.playerConfigs.push(updatedCfg);
          }
          r.snapshot.turnStatusText = `${playerName} joined the game!`;
          r.seq += 1;
          r.checkpointSeq = r.seq;
          this.broadcastRoomState();
          return;
        }

        let botIdx = r.snapshot.players.findIndex(
          (p) => p.isBot && !p.ownerClientId && !p.finishRank && !p.bankrupt
        );
        if (botIdx === -1) {
          botIdx = r.snapshot.players.findIndex(
            (p, idx) => idx > 0 && !p.ownerClientId && !p.finishRank && !p.bankrupt
          );
        }
        if (botIdx !== -1) {
          const target = r.snapshot.players[botIdx];
          const playerName = rawName || `Player ${botIdx + 1}`;
          r.snapshot.players[botIdx] = {
            ...target,
            name: playerName,
            characterId,
            [field]: characterId,
            isBot: false,
            ownerClientId: clientId,
          };
          r.playerConfigs = r.playerConfigs.map((cfg) =>
            cfg.id === target.id
              ? {
                  ...cfg,
                  name: playerName,
                  characterId,
                  [field]: characterId,
                  isBot: false,
                  ownerClientId: clientId,
                }
              : cfg
          );
          r.snapshot.turnStatusText = `${playerName} took over ${target.name}'s seat!`;
          r.seq += 1;
          r.checkpointSeq = r.seq;
          this.broadcastRoomState();
          return;
        }

        this.replyDirect(senderConn, {
          type: 'ROOM_ERROR',
          code: 'ROOM_FULL',
          message: 'This game already has the maximum number of human players.',
        });
        return;
      }

      // SETUP lobby claim
      const existingIdx = r.playerConfigs.findIndex(
        (c, i) => i < r.settings.playerCount && c.ownerClientId === clientId
      );
      const takenInLobby = new Set<string>();
      r.playerConfigs.slice(0, r.settings.playerCount).forEach((c, idx) => {
        if (idx !== existingIdx && (c.ownerClientId || c.isBot)) {
          takenInLobby.add(c[field]);
        }
      });
      if (takenInLobby.has(characterId)) {
        this.replyDirect(senderConn, {
          type: 'ROOM_ERROR',
          code: 'CHAR_TAKEN',
          message: 'That character is already taken by another player.',
        });
        return;
      }

      if (existingIdx !== -1) {
        const cur = r.playerConfigs[existingIdx];
        r.playerConfigs[existingIdx] = {
          ...cur,
          name: rawName || cur.name,
          [field]: characterId,
          isBot: false,
          ownerClientId: clientId,
        };
        r.seq += 1;
        this.broadcastRoomState();
        return;
      }

      let targetSeatIdx = r.playerConfigs.findIndex(
        (c, i) => i < r.settings.playerCount && !c.ownerClientId && !c.isBot
      );
      if (targetSeatIdx === -1 && r.settings.playerCount < maxPlayers) {
        targetSeatIdx = r.settings.playerCount;
        r.settings.playerCount += 1;
      }
      if (targetSeatIdx === -1) {
        targetSeatIdx = r.playerConfigs.findIndex(
          (c, i) => i < r.settings.playerCount && c.isBot && !c.ownerClientId
        );
      }
      if (targetSeatIdx === -1) {
        this.replyDirect(senderConn, {
          type: 'ROOM_ERROR',
          code: 'ROOM_FULL',
          message: 'This lobby is already full.',
        });
        return;
      }

      const seat = r.playerConfigs[targetSeatIdx];
      r.playerConfigs[targetSeatIdx] = {
        ...seat,
        name: rawName || `Player ${targetSeatIdx + 1}`,
        [field]: characterId,
        isBot: false,
        ownerClientId: clientId,
      };
      r.playerConfigs = ensureUniqueCharacterConfigs(
        r.playerConfigs,
        r.settings.gameMode
      );
      r.seq += 1;
      this.broadcastRoomState();
      return;
    }

    if (type === 'UPDATE_SETUP' && r.phase === 'SETUP') {
      if (msg.settings && clientId === r.hostClientId) {
        const nextSettings = {
          ...r.settings,
          ...(msg.settings as Partial<OnlineRoomSettings>),
        };
        if (nextSettings.gameMode === 'ludo' && nextSettings.playerCount > 4) {
          nextSettings.playerCount = 4;
        }
        r.settings = nextSettings;
      }

      if (typeof msg.seatIndex === 'number') {
        const idx = msg.seatIndex;
        const cfg = r.playerConfigs[idx];
        if (cfg) {
          const isSeatOwner = cfg.ownerClientId === clientId;
          const isHost = clientId === r.hostClientId;
          if (isSeatOwner || (isHost && !cfg.ownerClientId)) {
            const field = getCharacterFieldForMode(r.settings.gameMode);
            if (typeof msg.name === 'string') {
              cfg.name = msg.name.slice(0, 18);
            }
            if (typeof msg.isBot === 'boolean' && idx > 0 && isHost && !cfg.ownerClientId) {
              cfg.isBot = msg.isBot;
            }
            if (typeof msg.characterId === 'string') {
              const requestedChar = msg.characterId as PlayerConfig['characterId'];
              const takenByOther = r.playerConfigs
                .slice(0, r.settings.playerCount)
                .some(
                  (other, oIdx) =>
                    oIdx !== idx &&
                    (other.ownerClientId || other.isBot) &&
                    other[field] === requestedChar
                );
              if (takenByOther) {
                this.replyDirect(senderConn, {
                  type: 'ROOM_ERROR',
                  code: 'CHAR_TAKEN',
                  message: 'That character is already taken by another player.',
                });
                return;
              }
              const oldChar = cfg[field];
              const swapIdx = r.playerConfigs.findIndex(
                (other, oIdx) => oIdx !== idx && other[field] === requestedChar
              );
              cfg[field] = requestedChar;
              if (swapIdx !== -1) {
                r.playerConfigs[swapIdx][field] = oldChar;
              }
            }
          }
        }
      }

      r.playerConfigs = ensureUniqueCharacterConfigs(
        r.playerConfigs,
        r.settings.gameMode
      );
      r.seq += 1;
      this.broadcastRoomState();
      return;
    }

    if (type === 'START_GAME') {
      if (clientId !== r.hostClientId) return;
      r.playerConfigs = ensureUniqueCharacterConfigs(
        r.playerConfigs,
        r.settings.gameMode
      );
      r.phase = 'PLAYING';
      r.snapshot = buildInitialSnapshot(r.settings, r.playerConfigs);
      r.seq += 1;
      r.checkpointSeq = r.seq;
      this.broadcastRoomState();
      return;
    }

    if (type === 'BACK_TO_SETUP') {
      if (clientId !== r.hostClientId) return;
      r.phase = 'SETUP';
      r.snapshot = null;
      r.seq += 1;
      r.checkpointSeq = r.seq;
      this.broadcastRoomState();
      return;
    }

    if (type === 'GAME_INTENT' && r.phase === 'PLAYING' && r.snapshot) {
      const snap = r.snapshot;
      const intent = (msg.intent || {}) as Record<string, any>;
      const kind = String(intent.kind || '');
      const activePlayer = snap.players[snap.currentPlayerIndex];
      if (!activePlayer) return;

      const isAuctionAction = kind === 'AUCTION_BID' || kind === 'AUCTION_PASS';
      if (isAuctionAction) {
        if (!snap.monopolyAuction) return;
        const turnBidder = snap.players.find(
          (p) => p.id === snap.monopolyAuction?.turnBidderId
        );
        if (!turnBidder) return;
        const allowed = turnBidder.isBot
          ? clientId === r.hostClientId
          : !turnBidder.ownerClientId || turnBidder.ownerClientId === clientId;
        if (!allowed) return;
      } else {
        const allowed = activePlayer.isBot
          ? clientId === r.hostClientId
          : !activePlayer.ownerClientId || activePlayer.ownerClientId === clientId;
        if (!allowed) return;
      }

      r.seq += 1;
      let eventPayload: Record<string, any> | null = null;

      if (kind === 'ROLL_DICE') {
        eventPayload = {
          kind: 'ROLL_DICE',
          playerId: activePlayer.id,
          d1: Math.floor(Math.random() * 6) + 1,
          d2: Math.floor(Math.random() * 6) + 1,
          cardIndex: Math.floor(Math.random() * 10000),
        };
      } else if (kind === 'LUDO_PICK_TOKEN') {
        eventPayload = {
          kind: 'LUDO_PICK_TOKEN',
          playerId: activePlayer.id,
          tokenIndex: Number(intent.tokenIndex),
        };
      } else if (
        kind === 'MONOPOLY_BUY' ||
        kind === 'MONOPOLY_PAY_BAIL' ||
        kind === 'MONOPOLY_USE_JAIL_CARD'
      ) {
        eventPayload = { kind, playerId: activePlayer.id };
      } else if (
        kind === 'MONOPOLY_BUILD' ||
        kind === 'MONOPOLY_SELL' ||
        kind === 'MONOPOLY_TOGGLE_MORTGAGE'
      ) {
        eventPayload = {
          kind,
          playerId: activePlayer.id,
          spaceIndex: Number(intent.spaceIndex),
        };
      } else if (kind === 'MONOPOLY_TRADE') {
        eventPayload = {
          kind: 'MONOPOLY_TRADE',
          offer: intent.offer,
        };
      } else if (kind === 'AUCTION_BID') {
        eventPayload = {
          kind: 'AUCTION_BID',
          playerId: String(intent.playerId),
          amount: Number(intent.amount),
        };
      } else if (kind === 'AUCTION_PASS') {
        eventPayload = {
          kind: 'AUCTION_PASS',
          playerId: String(intent.playerId),
        };
      }

      if (eventPayload) {
        this.broadcast({
          type: 'ROOM_EVENT',
          seq: r.seq,
          controllerClientId: clientId,
          event: eventPayload,
        });
      }
      return;
    }

    if (type === 'STATE_CHECKPOINT' && r.phase !== 'SETUP') {
      const seq = Number(msg.seq || 0);
      const snapshot = msg.snapshot as OnlineGameSnapshot | undefined;
      if (!snapshot || seq < r.checkpointSeq) return;
      r.checkpointSeq = seq;
      r.snapshot = snapshot;
      if (snapshot.winnerId) {
        r.phase = 'GAME_OVER';
      }
    }
  }
}
