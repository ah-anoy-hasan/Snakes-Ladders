import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type GameMode = 'snakes' | 'slides' | 'monopoly' | 'ludo';
type GamePhase = 'SETUP' | 'PLAYING' | 'GAME_OVER';
type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

interface ServerPlayerConfig {
  id: string;
  name: string;
  characterId: string;
  monopolyCharacterId: string;
  isBot: boolean;
  ownerClientId?: string;
}

interface ServerPlayer extends ServerPlayerConfig {
  position: number;
  turnsTaken: number;
  laddersClimbed: number;
  snakesSlid: number;
  sixesRolled: number;
  finishRank?: number;
  cash: number;
  inJail: boolean;
  jailTurns: number;
  getOutOfJailCards: number;
  bankrupt: boolean;
  rentPaid: number;
  rentCollected: number;
  ludoColor?: LudoColor;
  ludoTokens: number[];
  ludoCaptures: number;
  ludoHomeCount: number;
}

interface ServerRoomSettings {
  gameMode: GameMode;
  totalSquares: number;
  playerCount: number;
  finishRule: 'exact_stay' | 'exact_bounce' | 'any_reach';
  monopolyStartingCash: number;
  monopolyFreeParkingPot: boolean;
  ludoTokensPerPlayer: number;
}

interface ServerSnapshot {
  players: ServerPlayer[];
  currentPlayerIndex: number;
  diceValue: number;
  secondDiceValue: number;
  winnerId: string | null;
  monopolyOwnership: Record<number, { ownerId: string; houses: number; mortgaged: boolean }>;
  freeParkingPot: number;
  monopolyPendingBuy: {
    playerId: string;
    spaceIndex: number;
    wasDoubles: boolean;
    doublesCount: number;
  } | null;
  monopolyAuction: {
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
  } | null;
  monopolyCardBanner: {
    deck: 'Chance' | 'Community Chest';
    title: string;
    description: string;
  } | null;
  ludoPendingRoll: number | null;
  ludoSelectableTokens: number[];
  consecutiveSixes: number;
  consecutiveDoubles: number;
  turnStatusText: string;
}

interface ServerRoom {
  roomId: string;
  hostClientId: string;
  seq: number;
  checkpointSeq: number;
  phase: GamePhase;
  settings: ServerRoomSettings;
  playerConfigs: ServerPlayerConfig[];
  snapshot: ServerSnapshot | null;
  sockets: Map<WebSocket, string>; // ws -> clientId
  lastActivityAt: number;
}

const ANIMAL_CHARACTER_IDS = ['bunny', 'fox', 'frog', 'duck', 'cat', 'bear', 'owl', 'panda'];
const HUMAN_CHARACTER_IDS = [
  'tycoon',
  'artist',
  'baker',
  'captain',
  'inventor',
  'gardener',
  'skater',
  'scholar',
];
const ALL_LUDO_COLORS: LudoColor[] = ['red', 'green', 'yellow', 'blue'];

const DEFAULT_BASE_CONFIGS: Omit<ServerPlayerConfig, 'ownerClientId'>[] = [
  { id: 'p1', name: 'Player 1', characterId: 'bunny', monopolyCharacterId: 'tycoon', isBot: false },
  { id: 'p2', name: 'Player 2', characterId: 'fox', monopolyCharacterId: 'artist', isBot: false },
  { id: 'p3', name: 'Player 3', characterId: 'frog', monopolyCharacterId: 'baker', isBot: false },
  { id: 'p4', name: 'Player 4', characterId: 'duck', monopolyCharacterId: 'captain', isBot: false },
  { id: 'p5', name: 'Player 5', characterId: 'cat', monopolyCharacterId: 'inventor', isBot: false },
  { id: 'p6', name: 'Player 6', characterId: 'bear', monopolyCharacterId: 'gardener', isBot: false },
];

const rooms = new Map<string, ServerRoom>();

function generateRoomId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    id = '';
    for (let i = 0; i < 6; i++) {
      id += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!rooms.has(id)) return id;
  }
  return `G${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function getPoolForMode(mode: GameMode): string[] {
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

function getTakenCharacters(room: ServerRoom): string[] {
  const field = getCharacterFieldForMode(room.settings.gameMode);
  if (room.phase !== 'SETUP' && room.snapshot) {
    return room.snapshot.players.map((p) =>
      room.settings.gameMode === 'monopoly' ? p.monopolyCharacterId : p.characterId
    );
  }
  const activeCount = Math.min(
    room.playerConfigs.length,
    getMaxPlayersForMode(room.settings.gameMode),
    room.settings.playerCount
  );
  const taken = new Set<string>();
  for (let i = 0; i < activeCount; i++) {
    const cfg = room.playerConfigs[i];
    if (cfg && (cfg.ownerClientId || cfg.isBot)) {
      taken.add(cfg[field]);
    }
  }
  return Array.from(taken);
}

function getConnectedClientIds(room: ServerRoom): string[] {
  return Array.from(new Set(room.sockets.values()));
}

function serializeRoom(room: ServerRoom) {
  return {
    roomId: room.roomId,
    hostClientId: room.hostClientId,
    seq: room.seq,
    phase: room.phase,
    settings: room.settings,
    playerConfigs: room.playerConfigs,
    connectedClientIds: getConnectedClientIds(room),
    takenCharacters: getTakenCharacters(room),
    snapshot: room.snapshot,
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, payload: unknown): void {
  const raw = JSON.stringify(payload);
  room.sockets.forEach((_cid, clientWs) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(raw);
    }
  });
}

function broadcastRoomState(room: ServerRoom): void {
  broadcastRoom(room, { type: 'ROOM_STATE', room: serializeRoom(room) });
}

function buildInitialSnapshot(room: ServerRoom): ServerSnapshot {
  const { settings, playerConfigs } = room;
  const maxP = getMaxPlayersForMode(settings.gameMode);
  const effectiveCount = Math.max(2, Math.min(maxP, settings.playerCount));
  const ludoColors = getLudoColorsForCount(effectiveCount);

  const activePlayers: ServerPlayer[] = playerConfigs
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

function ensureUniqueCharacterConfigs(
  configs: ServerPlayerConfig[],
  mode: GameMode
): ServerPlayerConfig[] {
  const pool = getPoolForMode(mode);
  const field = getCharacterFieldForMode(mode);
  const used = new Set<string>();
  return configs.map((cfg) => {
    let ch = cfg[field];
    if (used.has(ch)) {
      const free = pool.find((id) => !used.has(id));
      if (free) ch = free;
    }
    used.add(ch);
    return { ...cfg, [field]: ch };
  });
}

function createServerRoom(
  hostClientId: string,
  settings: ServerRoomSettings,
  playerConfigs: ServerPlayerConfig[],
  phase: GamePhase,
  snapshot: ServerSnapshot | null,
  requestedRoomId?: string
): ServerRoom {
  const cleanRequested =
    typeof requestedRoomId === 'string'
      ? requestedRoomId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      : '';
  const roomId =
    cleanRequested.length >= 4 && cleanRequested.length <= 10 && !rooms.has(cleanRequested)
      ? cleanRequested
      : generateRoomId();
  const normalizedConfigs = DEFAULT_BASE_CONFIGS.map((base, idx) => {
    const incoming = playerConfigs[idx];
    if (!incoming) {
      return { ...base };
    }
    return {
      ...base,
      ...incoming,
      ownerClientId:
        incoming.ownerClientId ??
        (idx === 0 && !incoming.isBot ? hostClientId : undefined),
    };
  });

  const normalizedSnapshot = snapshot
    ? {
        ...snapshot,
        players: snapshot.players.map((p, idx) => ({
          ...p,
          ownerClientId:
            p.ownerClientId ??
            (idx === 0 && !p.isBot ? hostClientId : undefined),
        })),
      }
    : null;

  const room: ServerRoom = {
    roomId,
    hostClientId,
    seq: 1,
    checkpointSeq: 1,
    phase,
    settings,
    playerConfigs: ensureUniqueCharacterConfigs(normalizedConfigs, settings.gameMode),
    snapshot: normalizedSnapshot,
    sockets: new Map(),
    lastActivityAt: Date.now(),
  };
  rooms.set(roomId, room);
  return room;
}

// Periodically prune inactive rooms (6h TTL)
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  rooms.forEach((room, id) => {
    if (room.sockets.size === 0 && room.lastActivityAt < cutoff) {
      rooms.delete(id);
    }
  });
}, 15 * 60 * 1000);

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const code = String(req.params.roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Room not found' });
      return;
    }
    res.json({
      exists: true,
      room: serializeRoom(room),
    });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  const detachSocket = (ws: WebSocket) => {
    rooms.forEach((room) => {
      if (!room.sockets.has(ws)) return;
      const leavingClientId = room.sockets.get(ws);
      room.sockets.delete(ws);
      room.lastActivityAt = Date.now();
      const remainingClients = getConnectedClientIds(room);
      if (
        leavingClientId &&
        leavingClientId === room.hostClientId &&
        remainingClients.length > 0 &&
        !remainingClients.includes(leavingClientId)
      ) {
        const seatedHuman = room.playerConfigs.find(
          (p) => p.ownerClientId && remainingClients.includes(p.ownerClientId)
        );
        room.hostClientId = seatedHuman?.ownerClientId ?? remainingClients[0];
      }
      if (room.sockets.size > 0) {
        broadcastRoomState(room);
      }
    });
  };

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'CREATE_ROOM') {
        const clientId = String(msg.clientId || '').trim();
        if (!clientId) return;
        detachSocket(ws);
        const settings = msg.settings as ServerRoomSettings;
        const playerConfigs = (msg.playerConfigs as ServerPlayerConfig[]) || [];
        const phase: GamePhase =
          msg.phase === 'PLAYING' || msg.phase === 'GAME_OVER' ? msg.phase : 'SETUP';
        const snapshot = (msg.snapshot as ServerSnapshot | null) ?? null;

        const room = createServerRoom(
          clientId,
          settings,
          playerConfigs,
          phase,
          snapshot,
          typeof msg.requestedRoomId === 'string' ? msg.requestedRoomId : undefined
        );
        room.sockets.set(ws, clientId);
        sendJson(ws, { type: 'ROOM_CREATED', room: serializeRoom(room) });
        return;
      }

      if (type === 'JOIN_ROOM') {
        const roomId = String(msg.roomId || '').trim().toUpperCase();
        const clientId = String(msg.clientId || '').trim();
        if (!roomId || !clientId) return;

        const room = rooms.get(roomId);
        if (!room) {
          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'NOT_FOUND',
            message: 'This game link has expired or does not exist.',
          });
          return;
        }

        detachSocket(ws);
        room.sockets.set(ws, clientId);
        room.lastActivityAt = Date.now();
        broadcastRoomState(room);
        return;
      }

      if (type === 'LEAVE_ROOM') {
        detachSocket(ws);
        return;
      }

      const roomId = String(msg.roomId || '').trim().toUpperCase();
      const clientId = String(msg.clientId || '').trim();
      const room = rooms.get(roomId);
      if (!room || !clientId) return;
      room.lastActivityAt = Date.now();

      if (type === 'CLAIM_SEAT') {
        const rawName = String(msg.name || '').trim().slice(0, 18);
        const characterId = String(msg.characterId || '').trim();
        const pool = getPoolForMode(room.settings.gameMode);
        if (!pool.includes(characterId)) {
          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'INVALID_CHAR',
            message: 'Please choose a valid character.',
          });
          return;
        }

        const field = getCharacterFieldForMode(room.settings.gameMode);
        const maxPlayers = getMaxPlayersForMode(room.settings.gameMode);

        if (room.phase === 'GAME_OVER') {
          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'GAME_OVER',
            message: 'This match has already finished.',
          });
          return;
        }

        // Check if client already owns a seat
        if (room.phase === 'PLAYING' && room.snapshot) {
          const existingPlayer = room.snapshot.players.find(
            (p) => p.ownerClientId === clientId
          );
          if (existingPlayer) {
            const clash = room.snapshot.players.some(
              (p) =>
                p.id !== existingPlayer.id &&
                (room.settings.gameMode === 'monopoly'
                  ? p.monopolyCharacterId
                  : p.characterId) === characterId
            );
            if (clash) {
              sendJson(ws, {
                type: 'ROOM_ERROR',
                code: 'CHAR_TAKEN',
                message: 'That character is already taken by another player.',
              });
              return;
            }
            existingPlayer.name = rawName || existingPlayer.name;
            existingPlayer.characterId = characterId;
            existingPlayer[field] = characterId;
            room.playerConfigs = room.playerConfigs.map((cfg) =>
              cfg.id === existingPlayer.id
                ? {
                    ...cfg,
                    name: existingPlayer.name,
                    characterId,
                    [field]: characterId,
                  }
                : cfg
            );
            room.seq += 1;
            broadcastRoomState(room);
            return;
          }

          // New friend joining a currently running match!
          const takenSet = new Set(getTakenCharacters(room));
          if (takenSet.has(characterId)) {
            sendJson(ws, {
              type: 'ROOM_ERROR',
              code: 'CHAR_TAKEN',
              message: 'That character was just taken by someone else. Pick another!',
            });
            return;
          }

          if (room.snapshot.players.length < maxPlayers) {
            const usedIds = new Set(room.snapshot.players.map((p) => p.id));
            let nextIdx = room.snapshot.players.length;
            let newId = `p${nextIdx + 1}`;
            while (usedIds.has(newId)) {
              nextIdx += 1;
              newId = `p${nextIdx + 1}`;
            }

            const usedLudoColors = new Set(
              room.snapshot.players.map((p) => p.ludoColor).filter(Boolean)
            );
            const assignedLudoColor =
              room.settings.gameMode === 'ludo'
                ? ALL_LUDO_COLORS.find((c) => !usedLudoColors.has(c)) ?? 'blue'
                : undefined;

            const playerName =
              rawName || `Player ${room.snapshot.players.length + 1}`;
            const newPlayer: ServerPlayer = {
              id: newId,
              name: playerName,
              characterId,
              monopolyCharacterId:
                room.settings.gameMode === 'monopoly' ? characterId : 'tycoon',
              isBot: false,
              ownerClientId: clientId,
              position: room.settings.gameMode === 'monopoly' ? 0 : 1,
              turnsTaken: 0,
              laddersClimbed: 0,
              snakesSlid: 0,
              sixesRolled: 0,
              cash: room.settings.monopolyStartingCash,
              inJail: false,
              jailTurns: 0,
              getOutOfJailCards: 0,
              bankrupt: false,
              rentPaid: 0,
              rentCollected: 0,
              ludoColor: assignedLudoColor,
              ludoTokens:
                room.settings.gameMode === 'ludo'
                  ? Array.from(
                      { length: room.settings.ludoTokensPerPlayer },
                      () => -1
                    )
                  : [],
              ludoCaptures: 0,
              ludoHomeCount: 0,
            };
            newPlayer[field] = characterId;

            room.snapshot.players = [...room.snapshot.players, newPlayer];
            room.settings.playerCount = room.snapshot.players.length;
            const cfgIdx = room.playerConfigs.findIndex((c) => c.id === newId);
            const updatedCfg: ServerPlayerConfig = {
              id: newId,
              name: playerName,
              characterId,
              monopolyCharacterId: newPlayer.monopolyCharacterId,
              isBot: false,
              ownerClientId: clientId,
            };
            if (cfgIdx !== -1) {
              room.playerConfigs[cfgIdx] = updatedCfg;
            } else if (room.playerConfigs.length < maxPlayers) {
              room.playerConfigs.push(updatedCfg);
            }
            room.snapshot.turnStatusText = `${playerName} joined the game!`;
            room.seq += 1;
            room.checkpointSeq = room.seq;
            broadcastRoomState(room);
            return;
          }

          // Room is at maxPlayers — see if an unclaimed Bot or unowned guest seat can be taken over
          let botIdx = room.snapshot.players.findIndex(
            (p) => p.isBot && !p.ownerClientId && !p.finishRank && !p.bankrupt
          );
          if (botIdx === -1) {
            botIdx = room.snapshot.players.findIndex(
              (p, idx) => idx > 0 && !p.ownerClientId && !p.finishRank && !p.bankrupt
            );
          }
          if (botIdx !== -1) {
            const target = room.snapshot.players[botIdx];
            const playerName = rawName || `Player ${botIdx + 1}`;
            room.snapshot.players[botIdx] = {
              ...target,
              name: playerName,
              characterId,
              [field]: characterId,
              isBot: false,
              ownerClientId: clientId,
            };
            room.playerConfigs = room.playerConfigs.map((cfg) =>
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
            room.snapshot.turnStatusText = `${playerName} took over ${target.name}'s seat!`;
            room.seq += 1;
            room.checkpointSeq = room.seq;
            broadcastRoomState(room);
            return;
          }

          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'ROOM_FULL',
            message: 'This game already has the maximum number of human players.',
          });
          return;
        }

        // SETUP lobby seat claim
        const existingIdx = room.playerConfigs.findIndex(
          (c, i) => i < room.settings.playerCount && c.ownerClientId === clientId
        );
        const takenInLobby = new Set<string>();
        room.playerConfigs.slice(0, room.settings.playerCount).forEach((c, idx) => {
          if (idx !== existingIdx && (c.ownerClientId || c.isBot)) {
            takenInLobby.add(c[field]);
          }
        });
        if (takenInLobby.has(characterId)) {
          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'CHAR_TAKEN',
            message: 'That character is already taken by another player.',
          });
          return;
        }

        if (existingIdx !== -1) {
          const cur = room.playerConfigs[existingIdx];
          room.playerConfigs[existingIdx] = {
            ...cur,
            name: rawName || cur.name,
            [field]: characterId,
            isBot: false,
            ownerClientId: clientId,
          };
          room.seq += 1;
          broadcastRoomState(room);
          return;
        }

        let targetSeatIdx = room.playerConfigs.findIndex(
          (c, i) => i < room.settings.playerCount && !c.ownerClientId && !c.isBot
        );
        if (targetSeatIdx === -1 && room.settings.playerCount < maxPlayers) {
          targetSeatIdx = room.settings.playerCount;
          room.settings.playerCount += 1;
        }
        if (targetSeatIdx === -1) {
          targetSeatIdx = room.playerConfigs.findIndex(
            (c, i) => i < room.settings.playerCount && c.isBot && !c.ownerClientId
          );
        }
        if (targetSeatIdx === -1) {
          sendJson(ws, {
            type: 'ROOM_ERROR',
            code: 'ROOM_FULL',
            message: 'This lobby is already full.',
          });
          return;
        }

        const seat = room.playerConfigs[targetSeatIdx];
        room.playerConfigs[targetSeatIdx] = {
          ...seat,
          name: rawName || `Player ${targetSeatIdx + 1}`,
          [field]: characterId,
          isBot: false,
          ownerClientId: clientId,
        };
        room.playerConfigs = ensureUniqueCharacterConfigs(
          room.playerConfigs,
          room.settings.gameMode
        );
        room.seq += 1;
        broadcastRoomState(room);
        return;
      }

      if (type === 'UPDATE_SETUP' && room.phase === 'SETUP') {
        if (msg.settings && clientId === room.hostClientId) {
          const nextSettings = {
            ...room.settings,
            ...(msg.settings as Partial<ServerRoomSettings>),
          };
          if (nextSettings.gameMode === 'ludo' && nextSettings.playerCount > 4) {
            nextSettings.playerCount = 4;
          }
          room.settings = nextSettings;
        }

        if (typeof msg.seatIndex === 'number') {
          const idx = msg.seatIndex;
          const cfg = room.playerConfigs[idx];
          if (cfg) {
            const isSeatOwner = cfg.ownerClientId === clientId;
            const isHost = clientId === room.hostClientId;
            if (isSeatOwner || (isHost && !cfg.ownerClientId)) {
              const field = getCharacterFieldForMode(room.settings.gameMode);
              if (typeof msg.name === 'string') {
                cfg.name = msg.name.slice(0, 18);
              }
              if (typeof msg.isBot === 'boolean' && idx > 0 && isHost && !cfg.ownerClientId) {
                cfg.isBot = msg.isBot;
              }
              if (typeof msg.characterId === 'string') {
                const requestedChar = msg.characterId;
                const takenByOther = room.playerConfigs
                  .slice(0, room.settings.playerCount)
                  .some(
                    (other, oIdx) =>
                      oIdx !== idx &&
                      (other.ownerClientId || other.isBot) &&
                      other[field] === requestedChar
                  );
                if (takenByOther) {
                  sendJson(ws, {
                    type: 'ROOM_ERROR',
                    code: 'CHAR_TAKEN',
                    message: 'That character is already taken by another player.',
                  });
                  return;
                }
                const oldChar = cfg[field];
                const swapIdx = room.playerConfigs.findIndex(
                  (other, oIdx) => oIdx !== idx && other[field] === requestedChar
                );
                cfg[field] = requestedChar;
                if (swapIdx !== -1) {
                  room.playerConfigs[swapIdx][field] = oldChar;
                }
              }
            }
          }
        }

        room.playerConfigs = ensureUniqueCharacterConfigs(
          room.playerConfigs,
          room.settings.gameMode
        );
        room.seq += 1;
        broadcastRoomState(room);
        return;
      }

      if (type === 'START_GAME') {
        if (clientId !== room.hostClientId) return;
        room.playerConfigs = ensureUniqueCharacterConfigs(
          room.playerConfigs,
          room.settings.gameMode
        );
        room.phase = 'PLAYING';
        room.snapshot = buildInitialSnapshot(room);
        room.seq += 1;
        room.checkpointSeq = room.seq;
        broadcastRoomState(room);
        return;
      }

      if (type === 'BACK_TO_SETUP') {
        if (clientId !== room.hostClientId) return;
        room.phase = 'SETUP';
        room.snapshot = null;
        room.seq += 1;
        room.checkpointSeq = room.seq;
        broadcastRoomState(room);
        return;
      }

      if (type === 'GAME_INTENT' && room.phase === 'PLAYING' && room.snapshot) {
        const snap = room.snapshot;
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
            ? clientId === room.hostClientId
            : !turnBidder.ownerClientId || turnBidder.ownerClientId === clientId;
          if (!allowed) return;
        } else {
          const allowed = activePlayer.isBot
            ? clientId === room.hostClientId
            : !activePlayer.ownerClientId || activePlayer.ownerClientId === clientId;
          if (!allowed) return;
        }

        room.seq += 1;
        let eventPayload: Record<string, any> | null = null;

        if (kind === 'ROLL_DICE') {
          const d1 = Math.floor(Math.random() * 6) + 1;
          const d2 = Math.floor(Math.random() * 6) + 1;
          const cardIndex = Math.floor(Math.random() * 10000);
          eventPayload = {
            kind: 'ROLL_DICE',
            playerId: activePlayer.id,
            d1,
            d2,
            cardIndex,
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
          broadcastRoom(room, {
            type: 'ROOM_EVENT',
            seq: room.seq,
            controllerClientId: clientId,
            event: eventPayload,
          });
        }
        return;
      }

      if (type === 'STATE_CHECKPOINT' && room.phase !== 'SETUP') {
        const seq = Number(msg.seq || 0);
        const snapshot = msg.snapshot as ServerSnapshot | undefined;
        if (!snapshot || seq < room.checkpointSeq) return;
        room.checkpointSeq = seq;
        room.snapshot = snapshot;
        if (snapshot.winnerId) {
          room.phase = 'GAME_OVER';
        }
        return;
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
