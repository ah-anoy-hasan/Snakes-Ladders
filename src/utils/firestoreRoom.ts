import {
  DocumentReference,
  Unsubscribe,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CharacterId,
  GameMode,
  GamePhase,
  LudoColor,
  OnlineGameSnapshot,
  OnlineRoomSettings,
  OnlineRoomState,
  Player,
  PlayerConfig,
} from '../types/game';

const ANIMAL_CHARACTER_IDS: readonly CharacterId[] = [
  'bunny',
  'fox',
  'frog',
  'duck',
  'cat',
  'bear',
  'owl',
  'panda',
];

const HUMAN_CHARACTER_IDS: readonly CharacterId[] = [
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

const DEFAULT_BASE_CONFIGS: PlayerConfig[] = [
  { id: 'p1', name: 'Player 1', characterId: 'bunny', monopolyCharacterId: 'tycoon', isBot: false },
  { id: 'p2', name: 'Player 2', characterId: 'fox', monopolyCharacterId: 'artist', isBot: false },
  { id: 'p3', name: 'Player 3', characterId: 'frog', monopolyCharacterId: 'baker', isBot: false },
  { id: 'p4', name: 'Player 4', characterId: 'duck', monopolyCharacterId: 'captain', isBot: false },
  { id: 'p5', name: 'Player 5', characterId: 'cat', monopolyCharacterId: 'inventor', isBot: false },
  { id: 'p6', name: 'Player 6', characterId: 'bear', monopolyCharacterId: 'gardener', isBot: false },
];

export function generateFirebaseRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return id;
}

function stripUndefined<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    });
    return out as T;
  }
  return val;
}

function getPoolForMode(mode: GameMode): readonly CharacterId[] {
  return mode === 'monopoly' ? HUMAN_CHARACTER_IDS : ANIMAL_CHARACTER_IDS;
}

function getCharacterFieldForMode(
  mode: GameMode
): 'monopolyCharacterId' | 'characterId' {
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
  return configs.slice(0, 6).map((cfg) => {
    let ch = cfg[field];
    if (used.has(ch)) {
      const free = pool.find((id) => !used.has(id));
      if (free) ch = free;
    }
    used.add(ch);
    return stripUndefined({ ...cfg, [field]: ch });
  });
}

function getTakenCharacters(
  phase: GamePhase,
  settings: OnlineRoomSettings,
  playerConfigs: PlayerConfig[],
  snapshot: OnlineGameSnapshot | null
): CharacterId[] {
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
  const taken = new Set<CharacterId>();
  for (let i = 0; i < activeCount; i++) {
    const cfg = playerConfigs[i];
    if (cfg && (cfg.ownerClientId || cfg.isBot)) {
      taken.add(cfg[field]);
    }
  }
  return Array.from(taken);
}

/**
 * In Online Multiplayer, only players who have actually joined (or enabled Bots)
 * spawn onto the board at game start — so a 4-seat room can start as soon as 2+
 * joined players are ready, and any invited late joiners spawn dynamically on join.
 */
function buildOnlineInitialSnapshot(
  settings: OnlineRoomSettings,
  playerConfigs: PlayerConfig[]
): OnlineGameSnapshot {
  const maxP = getMaxPlayersForMode(settings.gameMode);
  const invitedSlots = playerConfigs.slice(0, Math.max(2, Math.min(maxP, settings.playerCount)));
  const activeConfigs = invitedSlots.filter(
    (cfg) => Boolean(cfg.ownerClientId || cfg.isBot)
  );
  const effectiveConfigs = activeConfigs.length >= 1 ? activeConfigs : invitedSlots.slice(0, 1);
  const ludoColors = getLudoColorsForCount(effectiveConfigs.length);

  const activePlayers: Player[] = effectiveConfigs.map((cfg, idx) =>
    stripUndefined({
      ...cfg,
      characterId:
        settings.gameMode === 'monopoly' ? cfg.monopolyCharacterId : cfg.characterId,
      name: cfg.name.trim().slice(0, 18) || `Player ${idx + 1}`,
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
    })
  );

  return stripUndefined({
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
    turnStatusText: (
      settings.gameMode === 'monopoly'
        ? `${activePlayers[0].name}'s turn · Roll 2 dice`
        : `${activePlayers[0].name}'s turn to roll`
    ).slice(0, 160),
  });
}

interface FirestoreRoomDoc {
  roomId: string;
  hostUid: string;
  hostName: string;
  phase: GamePhase;
  seq: number;
  checkpointSeq: number;
  settings: OnlineRoomSettings;
  playerConfigs: PlayerConfig[];
  connectedUids: string[];
  snapshot: OnlineGameSnapshot | null;
  lastEvent: {
    seq: number;
    controllerUid: string;
    event: Record<string, any>;
  } | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

function docToRoomState(data: FirestoreRoomDoc): OnlineRoomState {
  const phase = data.phase;
  const settings = data.settings;
  const playerConfigs = data.playerConfigs || [];
  const snapshot = data.snapshot ?? null;
  return {
    roomId: data.roomId,
    hostClientId: data.hostUid,
    seq: Number(data.seq || 1),
    checkpointSeq: Number(data.checkpointSeq || 1),
    phase,
    settings,
    playerConfigs,
    connectedClientIds: data.connectedUids || [data.hostUid],
    takenCharacters: getTakenCharacters(phase, settings, playerConfigs, snapshot),
    snapshot,
  };
}

export class FirestoreRoomSession {
  private clientId: string;
  private roomId: string | null = null;
  private unsubscribe: Unsubscribe | null = null;
  private lastSeenEventSeq = 0;
  private onMessage: (msg: Record<string, any>) => void;
  private destroyed = false;

  constructor(clientId: string, onMessage: (msg: Record<string, any>) => void) {
    this.clientId = clientId;
    this.onMessage = onMessage;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.roomId = null;
  }

  private roomDocRef(roomId: string): DocumentReference {
    return doc(db, 'rooms', roomId);
  }

  private subscribeToRoom(roomId: string, emitFirstAsCreate: boolean): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.roomId = roomId;
    const path = `rooms/${roomId}`;
    let firstSnap = true;

    this.unsubscribe = onSnapshot(
      this.roomDocRef(roomId),
      (snap) => {
        if (this.destroyed) return;
        if (!snap.exists()) {
          this.onMessage({
            type: 'ROOM_ERROR',
            code: 'NOT_FOUND',
            message: 'This game room was not found or has ended.',
          });
          return;
        }
        const data = snap.data() as FirestoreRoomDoc;
        const roomState = docToRoomState(data);
        const wasFirstSnap = firstSnap;
        firstSnap = false;

        if (wasFirstSnap && this.lastSeenEventSeq === 0) {
          // On initial join/reload, ignore events already folded into checkpointSeq
          this.lastSeenEventSeq = Number(data.checkpointSeq || 0);
        }

        if (wasFirstSnap && emitFirstAsCreate) {
          this.onMessage({ type: 'ROOM_CREATED', room: roomState });
        } else {
          this.onMessage({ type: 'ROOM_STATE', room: roomState });
        }

        if (
          data.lastEvent &&
          typeof data.lastEvent.seq === 'number' &&
          data.lastEvent.seq > this.lastSeenEventSeq
        ) {
          this.lastSeenEventSeq = data.lastEvent.seq;
          this.onMessage({
            type: 'ROOM_EVENT',
            seq: data.lastEvent.seq,
            controllerClientId: data.lastEvent.controllerUid,
            event: data.lastEvent.event,
          });
        }
      },
      (error) => {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'SYNC_FAILED',
          message: 'Lost connection to the game room. Please try again.',
        });
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  }

  public async createHostRoom(msg: Record<string, any>): Promise<void> {
    const clientId = String(msg.clientId || this.clientId).trim();
    if (!clientId) return;
    this.clientId = clientId;

    const roomId =
      typeof msg.requestedRoomId === 'string' && msg.requestedRoomId.trim().length >= 4
        ? msg.requestedRoomId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        : generateFirebaseRoomCode();

    const settings = msg.settings as OnlineRoomSettings;
    const incomingConfigs = (msg.playerConfigs as PlayerConfig[]) || [];
    const phase: GamePhase =
      msg.phase === 'PLAYING' || msg.phase === 'GAME_OVER' ? msg.phase : 'SETUP';
    const snapshot = (msg.snapshot as OnlineGameSnapshot | null) ?? null;

    const normalizedConfigs: PlayerConfig[] = DEFAULT_BASE_CONFIGS.map((base, idx) => {
      const inc = incomingConfigs[idx];
      if (!inc) return { ...base, isReady: false };
      const ownerClientId =
        idx === 0 && !inc.isBot
          ? clientId
          : inc.ownerClientId && inc.ownerClientId === clientId
            ? clientId
            : undefined;
      return stripUndefined({
        ...base,
        ...inc,
        name: (inc.name || base.name).slice(0, 18) || base.name,
        ownerClientId,
        isReady: inc.isBot ? true : Boolean(inc.isReady),
      });
    });

    const normalizedSnapshot: OnlineGameSnapshot | null = snapshot
      ? stripUndefined({
          ...snapshot,
          turnStatusText: (snapshot.turnStatusText || 'Match online').slice(0, 160),
          players: snapshot.players.map((p, idx) =>
            stripUndefined({
              ...p,
              ownerClientId:
                idx === 0 && !p.isBot
                  ? clientId
                  : p.ownerClientId === clientId
                    ? clientId
                    : undefined,
            })
          ),
        })
      : null;

    const hostDisplayName =
      (normalizedConfigs[0]?.name || 'Host').trim().slice(0, 32) || 'Host';

    const roomDoc: FirestoreRoomDoc = {
      roomId,
      hostUid: clientId,
      hostName: hostDisplayName,
      phase,
      seq: 1,
      checkpointSeq: 1,
      settings: stripUndefined(settings),
      playerConfigs: ensureUniqueCharacterConfigs(
        normalizedConfigs,
        settings.gameMode
      ),
      connectedUids: [clientId],
      snapshot: normalizedSnapshot,
      lastEvent: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const path = `rooms/${roomId}`;
    try {
      this.lastSeenEventSeq = 1;
      await setDoc(this.roomDocRef(roomId), roomDoc);
      this.subscribeToRoom(roomId, true);
    } catch (error) {
      this.onMessage({
        type: 'ROOM_ERROR',
        code: 'CREATE_FAILED',
        message: 'Could not create online room. Please check your connection and try again.',
      });
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  private cleanConnectedList(
    rawConnected: unknown,
    hostUid: string,
    configs: PlayerConfig[],
    snapshot: OnlineGameSnapshot | null,
    extraClientId?: string
  ): string[] {
    const activeOwners = new Set<string>([hostUid]);
    configs.forEach((c) => {
      if (c?.ownerClientId) activeOwners.add(c.ownerClientId);
    });
    if (snapshot?.players) {
      snapshot.players.forEach((p) => {
        if (p?.ownerClientId) activeOwners.add(p.ownerClientId);
      });
    }
    if (extraClientId) activeOwners.add(extraClientId);

    const list = Array.isArray(rawConnected) ? rawConnected.filter((u): u is string => typeof u === 'string' && u.length >= 4) : [];
    const deduped: string[] = [hostUid];
    list.forEach((uid) => {
      if (uid !== hostUid && activeOwners.has(uid) && !deduped.includes(uid)) {
        deduped.push(uid);
      }
    });
    if (extraClientId && !deduped.includes(extraClientId)) {
      deduped.push(extraClientId);
    }
    return deduped.slice(0, 6);
  }

  private normalizeConfigsArray(raw: PlayerConfig[] | undefined): PlayerConfig[] {
    return DEFAULT_BASE_CONFIGS.map((base, idx) => {
      const existing = raw?.[idx];
      return existing ? { ...base, ...existing } : { ...base, isReady: false };
    });
  }

  public async joinRemoteRoom(roomId: string): Promise<void> {
    const cleanCode = roomId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const clientId = this.clientId;
    if (!cleanCode || !clientId) return;

    const path = `rooms/${cleanCode}`;
    try {
      const joined = await runTransaction(db, async (tx) => {
        const ref = this.roomDocRef(cleanCode);
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          return {
            ok: false as const,
            code: 'NOT_FOUND',
            message: 'Room not found. Check the invite link or room code.',
          };
        }
        const r = snap.data() as FirestoreRoomDoc;
        const configs = this.normalizeConfigsArray(r.playerConfigs);
        const connected = this.cleanConnectedList(
          r.connectedUids,
          r.hostUid,
          configs,
          r.snapshot
        );
        if (!connected.includes(clientId)) {
          if (connected.length >= 6) {
            return {
              ok: false as const,
              code: 'ROOM_FULL',
              message: 'This room is already at maximum capacity (6 players).',
            };
          }
          connected.push(clientId);
        }

        // In SETUP phase, automatically seat the visitor onto the common homepage lobby
        // with an open untaken character so they can immediately customize name, character & tap Ready!
        if (r.phase === 'SETUP') {
          const maxPlayers = getMaxPlayersForMode(r.settings.gameMode);
          const field = getCharacterFieldForMode(r.settings.gameMode);
          const pool = getPoolForMode(r.settings.gameMode);
          let nextSettings = {
            ...r.settings,
            playerCount: Math.max(2, Math.min(maxPlayers, r.settings.playerCount)),
          };

          const alreadySeatedIdx = configs.findIndex(
            (c, i) => i < maxPlayers && c.ownerClientId === clientId
          );

          if (alreadySeatedIdx !== -1) {
            if (alreadySeatedIdx >= nextSettings.playerCount) {
              nextSettings = {
                ...nextSettings,
                playerCount: Math.min(maxPlayers, alreadySeatedIdx + 1),
              };
            }
            tx.update(ref, {
              settings: stripUndefined(nextSettings),
              playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
              connectedUids: connected,
              seq: r.seq + 1,
              updatedAt: serverTimestamp(),
            });
            return { ok: true as const };
          }

          let targetSeatIdx = configs.findIndex(
            (c, i) => i < nextSettings.playerCount && !c.ownerClientId && !c.isBot
          );
          if (targetSeatIdx === -1 && nextSettings.playerCount < maxPlayers) {
            targetSeatIdx = nextSettings.playerCount;
            nextSettings = {
              ...nextSettings,
              playerCount: nextSettings.playerCount + 1,
            };
          }
          if (targetSeatIdx === -1) {
            targetSeatIdx = configs.findIndex(
              (c, i) => i < nextSettings.playerCount && c.isBot && !c.ownerClientId
            );
          }

          if (targetSeatIdx !== -1 && configs[targetSeatIdx]) {
            const takenSet = new Set<CharacterId>();
            configs.slice(0, nextSettings.playerCount).forEach((c, idx) => {
              if (idx !== targetSeatIdx && (c.ownerClientId || c.isBot)) {
                takenSet.add(c[field]);
              }
            });
            const preferredChar = configs[targetSeatIdx][field];
            const pickedChar =
              !takenSet.has(preferredChar)
                ? preferredChar
                : pool.find((id) => !takenSet.has(id)) ?? preferredChar;

            configs[targetSeatIdx] = stripUndefined({
              ...configs[targetSeatIdx],
              name: configs[targetSeatIdx].name || `Player ${targetSeatIdx + 1}`,
              [field]: pickedChar,
              isBot: false,
              ownerClientId: clientId,
              isReady: false,
            });

            tx.update(ref, {
              settings: stripUndefined(nextSettings),
              playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
              connectedUids: connected,
              seq: r.seq + 1,
              updatedAt: serverTimestamp(),
            });
            return { ok: true as const };
          }
        }

        // In PLAYING / GAME_OVER (or full SETUP), register presence so late joiners can pick a seat or spectate
        tx.update(ref, {
          connectedUids: connected,
          updatedAt: serverTimestamp(),
        });
        return { ok: true as const };
      });

      if (!joined.ok) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: joined.code,
          message: joined.message,
        });
        return;
      }

      this.subscribeToRoom(cleanCode, false);
    } catch (error) {
      this.onMessage({
        type: 'ROOM_ERROR',
        code: 'JOIN_FAILED',
        message: 'Unable to join room right now. Please try again.',
      });
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  public async send(msg: Record<string, any>): Promise<void> {
    const clientId = String(msg.clientId || this.clientId).trim();
    const targetRoomId = String(msg.roomId || this.roomId || '').trim().toUpperCase();
    if (!clientId || !targetRoomId) return;

    const type = String(msg.type || '');
    const path = `rooms/${targetRoomId}`;
    const ref = this.roomDocRef(targetRoomId);

    if (type === 'LEAVE_ROOM') {
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const r = snap.data() as FirestoreRoomDoc;
          const nextConnected = (r.connectedUids || []).filter((u) => u !== clientId);

          if (r.phase === 'SETUP') {
            const nextConfigs = (r.playerConfigs || []).map((cfg, idx) =>
              cfg.ownerClientId === clientId && clientId !== r.hostUid
                ? stripUndefined({
                    ...cfg,
                    name: `Player ${idx + 1}`,
                    ownerClientId: undefined,
                    isReady: false,
                  })
                : cfg
            );
            tx.update(ref, {
              playerConfigs: nextConfigs,
              connectedUids: nextConnected,
              seq: r.seq + 1,
              updatedAt: serverTimestamp(),
            });
            return;
          }

          tx.update(ref, {
            connectedUids: nextConnected,
            updatedAt: serverTimestamp(),
          });
        });
      } catch {
        // Best-effort presence cleanup on leave
      }
      return;
    }

    if (type === 'CLAIM_SEAT') {
      const rawName = String(msg.name || '').trim().slice(0, 18);
      const requestedCharacterId = String(msg.characterId || '').trim() as CharacterId;
      const requestedSeatIdx =
        typeof msg.seatIndex === 'number' ? msg.seatIndex : undefined;

      try {
        const outcome = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) {
            return { ok: false as const, code: 'NOT_FOUND', message: 'Room not found.' };
          }
          const r = snap.data() as FirestoreRoomDoc;
          const pool = getPoolForMode(r.settings.gameMode);
          if (r.phase === 'GAME_OVER') {
            return { ok: false as const, code: 'GAME_OVER', message: 'This match has already finished.' };
          }

          const field = getCharacterFieldForMode(r.settings.gameMode);
          const maxPlayers = getMaxPlayersForMode(r.settings.gameMode);
          const configs = this.normalizeConfigsArray(r.playerConfigs);
          const connected = this.cleanConnectedList(
            r.connectedUids,
            r.hostUid,
            configs,
            r.snapshot,
            clientId
          );

          const hasValidRequestedChar = pool.includes(requestedCharacterId);
          if (r.phase === 'PLAYING' && !hasValidRequestedChar) {
            return { ok: false as const, code: 'INVALID_CHAR', message: 'Please choose a valid character.' };
          }
          const characterId = hasValidRequestedChar ? requestedCharacterId : pool[0];

          if (r.phase === 'PLAYING' && r.snapshot) {
            const nextSnap: OnlineGameSnapshot = {
              ...r.snapshot,
              players: r.snapshot.players.map((p) => ({ ...p })),
            };

            const existingPlayer = nextSnap.players.find(
              (p) => p.ownerClientId === clientId
            );
            if (existingPlayer) {
              const clash = nextSnap.players.some(
                (p) =>
                  p.id !== existingPlayer.id &&
                  (r.settings.gameMode === 'monopoly'
                    ? p.monopolyCharacterId
                    : p.characterId) === characterId
              );
              if (clash) {
                return {
                  ok: false as const,
                  code: 'CHAR_TAKEN',
                  message: 'That character is already taken by another player.',
                };
              }
              existingPlayer.name = rawName || existingPlayer.name;
              existingPlayer.characterId = characterId;
              existingPlayer[field] = characterId;
              const nextConfigs = configs.map((cfg) =>
                cfg.id === existingPlayer.id
                  ? stripUndefined({
                      ...cfg,
                      name: existingPlayer.name,
                      characterId,
                      [field]: characterId,
                    })
                  : cfg
              );
              tx.update(ref, {
                playerConfigs: nextConfigs,
                snapshot: stripUndefined(nextSnap),
                connectedUids: connected,
                seq: r.seq + 1,
                checkpointSeq: r.seq + 1,
                updatedAt: serverTimestamp(),
              });
              return { ok: true as const };
            }

            const takenSet = new Set<string>(
              getTakenCharacters(r.phase, r.settings, configs, nextSnap)
            );
            if (takenSet.has(characterId)) {
              return {
                ok: false as const,
                code: 'CHAR_TAKEN',
                message: 'That character was just taken by someone else. Pick another!',
              };
            }

            if (nextSnap.players.length < maxPlayers) {
              const usedIds = new Set(nextSnap.players.map((p) => p.id));
              let nextIdx = nextSnap.players.length;
              let newId = `p${nextIdx + 1}`;
              while (usedIds.has(newId)) {
                nextIdx += 1;
                newId = `p${nextIdx + 1}`;
              }

              const usedLudoColors = new Set(
                nextSnap.players.map((p) => p.ludoColor).filter(Boolean)
              );
              const assignedLudoColor =
                r.settings.gameMode === 'ludo'
                  ? ALL_LUDO_COLORS.find((c) => !usedLudoColors.has(c)) ?? 'blue'
                  : undefined;

              const playerName =
                rawName || `Player ${nextSnap.players.length + 1}`;

              const newPlayer: Player = stripUndefined({
                id: newId,
                name: playerName,
                characterId,
                monopolyCharacterId:
                  r.settings.gameMode === 'monopoly' ? characterId : 'tycoon',
                isBot: false,
                ownerClientId: clientId,
                isReady: true,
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
              });
              newPlayer[field] = characterId;

              nextSnap.players.push(newPlayer);
              const nextSettings = {
                ...r.settings,
                playerCount: Math.max(r.settings.playerCount, nextSnap.players.length),
              };
              const cfgIdx = configs.findIndex((c) => c.id === newId);
              const updatedCfg: PlayerConfig = stripUndefined({
                id: newId,
                name: playerName,
                characterId,
                monopolyCharacterId: newPlayer.monopolyCharacterId,
                isBot: false,
                ownerClientId: clientId,
                isReady: true,
              });
              if (cfgIdx !== -1) {
                configs[cfgIdx] = updatedCfg;
              } else if (configs.length < 6) {
                configs.push(updatedCfg);
              }
              nextSnap.turnStatusText = `${playerName} joined the game!`.slice(0, 160);
              tx.update(ref, {
                settings: stripUndefined(nextSettings),
                playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
                snapshot: stripUndefined(nextSnap),
                connectedUids: connected,
                seq: r.seq + 1,
                checkpointSeq: r.seq + 1,
                updatedAt: serverTimestamp(),
              });
              return { ok: true as const };
            }

            let botIdx = nextSnap.players.findIndex(
              (p) => p.isBot && !p.ownerClientId && !p.finishRank && !p.bankrupt
            );
            if (botIdx === -1) {
              botIdx = nextSnap.players.findIndex(
                (p, idx) => idx > 0 && !p.ownerClientId && !p.finishRank && !p.bankrupt
              );
            }
            if (botIdx !== -1) {
              const target = nextSnap.players[botIdx];
              const playerName = rawName || `Player ${botIdx + 1}`;
              nextSnap.players[botIdx] = stripUndefined({
                ...target,
                name: playerName,
                characterId,
                [field]: characterId,
                isBot: false,
                ownerClientId: clientId,
                isReady: true,
              });
              const nextConfigs = configs.map((cfg) =>
                cfg.id === target.id
                  ? stripUndefined({
                      ...cfg,
                      name: playerName,
                      characterId,
                      [field]: characterId,
                      isBot: false,
                      ownerClientId: clientId,
                      isReady: true,
                    })
                  : cfg
              );
              nextSnap.turnStatusText =
                `${playerName} took over ${target.name}'s seat!`.slice(0, 160);
              tx.update(ref, {
                playerConfigs: nextConfigs,
                snapshot: stripUndefined(nextSnap),
                connectedUids: connected,
                seq: r.seq + 1,
                checkpointSeq: r.seq + 1,
                updatedAt: serverTimestamp(),
              });
              return { ok: true as const };
            }

            return {
              ok: false as const,
              code: 'ROOM_FULL',
              message: 'This game already has the maximum number of human players.',
            };
          }

          // SETUP lobby claim
          const effectiveCount = Math.max(2, Math.min(maxPlayers, r.settings.playerCount));
          const existingIdx = configs.findIndex(
            (c, i) => i < maxPlayers && c.ownerClientId === clientId
          );
          const takenInLobby = new Set<string>();
          configs.slice(0, effectiveCount).forEach((c, idx) => {
            if (idx !== existingIdx && (c.ownerClientId || c.isBot)) {
              takenInLobby.add(c[field]);
            }
          });
          if (hasValidRequestedChar && takenInLobby.has(requestedCharacterId)) {
            return {
              ok: false as const,
              code: 'CHAR_TAKEN',
              message: 'That character is already taken by another player.',
            };
          }

          if (existingIdx !== -1) {
            const cur = configs[existingIdx];
            const pickedChar = hasValidRequestedChar
              ? requestedCharacterId
              : cur[field];
            let nextSettings = { ...r.settings };
            if (existingIdx >= nextSettings.playerCount) {
              nextSettings = { ...nextSettings, playerCount: Math.min(maxPlayers, existingIdx + 1) };
            }
            configs[existingIdx] = stripUndefined({
              ...cur,
              name: rawName || cur.name,
              [field]: pickedChar,
              isBot: false,
              ownerClientId: clientId,
            });
            tx.update(ref, {
              settings: stripUndefined(nextSettings),
              playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
              connectedUids: connected,
              seq: r.seq + 1,
              updatedAt: serverTimestamp(),
            });
            return { ok: true as const };
          }

          let targetSeatIdx = -1;
          let nextSettings = { ...r.settings, playerCount: effectiveCount };
          if (
            typeof requestedSeatIdx === 'number' &&
            requestedSeatIdx >= 0 &&
            requestedSeatIdx < effectiveCount &&
            configs[requestedSeatIdx] &&
            !configs[requestedSeatIdx].ownerClientId &&
            !configs[requestedSeatIdx].isBot
          ) {
            targetSeatIdx = requestedSeatIdx;
          }
          if (targetSeatIdx === -1) {
            targetSeatIdx = configs.findIndex(
              (c, i) => i < effectiveCount && !c.ownerClientId && !c.isBot
            );
          }
          if (targetSeatIdx === -1 && effectiveCount < maxPlayers) {
            targetSeatIdx = effectiveCount;
            nextSettings = { ...nextSettings, playerCount: effectiveCount + 1 };
          }
          if (targetSeatIdx === -1) {
            targetSeatIdx = configs.findIndex(
              (c, i) => i < nextSettings.playerCount && c.isBot && !c.ownerClientId
            );
          }
          if (targetSeatIdx === -1) {
            return {
              ok: false as const,
              code: 'ROOM_FULL',
              message: 'All seats are currently taken. Ask the host to remove an unready player or add a seat.',
            };
          }

          const seat = configs[targetSeatIdx];
          const preferredChar = hasValidRequestedChar
            ? requestedCharacterId
            : seat[field];
          const pickedChar = !takenInLobby.has(preferredChar)
            ? preferredChar
            : pool.find((id) => !takenInLobby.has(id)) ?? preferredChar;

          configs[targetSeatIdx] = stripUndefined({
            ...seat,
            name: rawName || `Player ${targetSeatIdx + 1}`,
            [field]: pickedChar,
            isBot: false,
            ownerClientId: clientId,
            isReady: false,
          });
          tx.update(ref, {
            settings: stripUndefined(nextSettings),
            playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
            connectedUids: connected,
            seq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
          return { ok: true as const };
        });

        if (!outcome.ok) {
          this.onMessage({
            type: 'ROOM_ERROR',
            code: outcome.code,
            message: outcome.message,
          });
        }
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'CLAIM_FAILED',
          message: 'Could not claim seat. Please try again.',
        });
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'REMOVE_SEAT_PLAYER') {
      const seatIndex = Number(msg.seatIndex);
      if (Number.isNaN(seatIndex) || seatIndex <= 0) return;

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const r = snap.data() as FirestoreRoomDoc;
          if (r.phase !== 'SETUP' || clientId !== r.hostUid) return;

          const configs = this.normalizeConfigsArray(r.playerConfigs);
          const target = configs[seatIndex];
          if (!target || !target.ownerClientId || target.ownerClientId === r.hostUid) {
            return;
          }
          // Host can remove anyone who is not ready yet
          if (target.isReady) return;

          configs[seatIndex] = stripUndefined({
            ...target,
            name: `Player ${seatIndex + 1}`,
            isBot: false,
            ownerClientId: undefined,
            isReady: false,
          });

          const nextConnected = this.cleanConnectedList(
            r.connectedUids,
            r.hostUid,
            configs,
            null
          );

          tx.update(ref, {
            playerConfigs: ensureUniqueCharacterConfigs(configs, r.settings.gameMode),
            connectedUids: nextConnected,
            seq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'REMOVE_FAILED',
          message: 'Could not remove that player. Please try again.',
        });
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'REMOVE_UNREADY_AND_START') {
      try {
        const outcome = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return { ok: true as const };
          const r = snap.data() as FirestoreRoomDoc;
          if (r.phase !== 'SETUP' || clientId !== r.hostUid) {
            return { ok: true as const };
          }

          const maxP = getMaxPlayersForMode(r.settings.gameMode);
          const limit = Math.max(2, Math.min(maxP, r.settings.playerCount));
          const configs = this.normalizeConfigsArray(r.playerConfigs).map((cfg, idx) => {
            if (idx > 0 && cfg.ownerClientId && cfg.ownerClientId !== r.hostUid && !cfg.isReady) {
              return stripUndefined({
                ...cfg,
                name: `Player ${idx + 1}`,
                isBot: false,
                ownerClientId: undefined,
                isReady: false,
              });
            }
            if (cfg.ownerClientId === r.hostUid) {
              return stripUndefined({ ...cfg, isReady: true });
            }
            return cfg;
          });

          const activeSlots = configs.slice(0, limit);
          const occupied = activeSlots.filter((c) => Boolean(c.ownerClientId || c.isBot));
          const joinedHumans = activeSlots.filter((c) => Boolean(c.ownerClientId));
          const canStart =
            occupied.length >= 2 && joinedHumans.every((c) => Boolean(c.isReady));

          if (!canStart) {
            return {
              ok: false as const,
              code: 'NEED_PLAYERS',
              message: 'At least 2 ready players (or a Bot) are needed to start without them.',
            };
          }

          const uniqueConfigs = ensureUniqueCharacterConfigs(configs, r.settings.gameMode);
          const initialSnapshot = buildOnlineInitialSnapshot(r.settings, uniqueConfigs);
          const nextConnected = this.cleanConnectedList(
            r.connectedUids,
            r.hostUid,
            uniqueConfigs,
            initialSnapshot
          );

          tx.update(ref, {
            phase: 'PLAYING',
            playerConfigs: uniqueConfigs,
            connectedUids: nextConnected,
            snapshot: initialSnapshot,
            lastEvent: null,
            seq: r.seq + 1,
            checkpointSeq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
          return { ok: true as const };
        });

        if (!outcome.ok) {
          this.onMessage({
            type: 'ROOM_ERROR',
            code: outcome.code,
            message: outcome.message,
          });
        }
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'START_FAILED',
          message: 'Could not start the match. Please try again.',
        });
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'UPDATE_SETUP') {
      try {
        const outcome = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return { ok: true as const };
          const r = snap.data() as FirestoreRoomDoc;
          if (r.phase !== 'SETUP') return { ok: true as const };

          let nextSettings = { ...r.settings };
          if (msg.settings && clientId === r.hostUid) {
            nextSettings = {
              ...nextSettings,
              ...(msg.settings as Partial<OnlineRoomSettings>),
            };
            const maxForMode = getMaxPlayersForMode(nextSettings.gameMode);
            if (nextSettings.playerCount > maxForMode) {
              nextSettings.playerCount = maxForMode;
            }
            if (nextSettings.playerCount < 2) {
              nextSettings.playerCount = 2;
            }
          }

          let configs = this.normalizeConfigsArray(r.playerConfigs);
          // If host reduced playerCount below occupied seats, clear seats outside active range
          if (msg.settings && clientId === r.hostUid) {
            configs = configs.map((c, i) =>
              i >= nextSettings.playerCount && c.ownerClientId && c.ownerClientId !== r.hostUid
                ? stripUndefined({
                    ...c,
                    name: `Player ${i + 1}`,
                    isBot: false,
                    ownerClientId: undefined,
                    isReady: false,
                  })
                : c
            );
          }

          if (typeof msg.seatIndex === 'number') {
            const idx = msg.seatIndex;
            const cfg = configs[idx];
            if (cfg) {
              const isSeatOwner = cfg.ownerClientId === clientId;
              const isHost = clientId === r.hostUid;
              if (isSeatOwner || (isHost && !cfg.ownerClientId)) {
                const field = getCharacterFieldForMode(nextSettings.gameMode);
                if (typeof msg.name === 'string') {
                  cfg.name = msg.name.slice(0, 18);
                }
                if (typeof msg.isReady === 'boolean' && isSeatOwner) {
                  cfg.isReady = msg.isReady;
                }
                if (typeof msg.isBot === 'boolean' && idx > 0 && isHost && !cfg.ownerClientId) {
                  cfg.isBot = msg.isBot;
                  cfg.isReady = msg.isBot;
                }
                if (typeof msg.characterId === 'string') {
                  const requestedChar = msg.characterId as CharacterId;
                  const takenByOther = configs
                    .slice(0, nextSettings.playerCount)
                    .some(
                      (other, oIdx) =>
                        oIdx !== idx &&
                        (other.ownerClientId || other.isBot) &&
                        other[field] === requestedChar
                    );
                  if (takenByOther) {
                    return {
                      ok: false as const,
                      code: 'CHAR_TAKEN',
                      message: 'That character is already taken by another player.',
                    };
                  }
                  const oldChar = cfg[field];
                  const swapIdx = configs.findIndex(
                    (other, oIdx) => oIdx !== idx && other[field] === requestedChar
                  );
                  cfg[field] = requestedChar;
                  if (swapIdx !== -1) {
                    configs[swapIdx][field] = oldChar;
                  }
                }
              }
            }
          }

          const nextConnected = this.cleanConnectedList(
            r.connectedUids,
            r.hostUid,
            configs,
            null
          );

          tx.update(ref, {
            settings: stripUndefined(nextSettings),
            playerConfigs: ensureUniqueCharacterConfigs(configs, nextSettings.gameMode),
            connectedUids: nextConnected,
            seq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
          return { ok: true as const };
        });

        if (!outcome.ok) {
          this.onMessage({
            type: 'ROOM_ERROR',
            code: outcome.code,
            message: outcome.message,
          });
        }
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'UPDATE_FAILED',
          message: 'Could not save lobby update. Please try again.',
        });
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'START_GAME') {
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const r = snap.data() as FirestoreRoomDoc;
          if (clientId !== r.hostUid) return;

          const configs = this.normalizeConfigsArray(r.playerConfigs);
          const activeSlots = configs.slice(
            0,
            Math.max(2, Math.min(getMaxPlayersForMode(r.settings.gameMode), r.settings.playerCount))
          );
          const occupied = activeSlots.filter((c) => Boolean(c.ownerClientId || c.isBot));
          const joinedHumans = activeSlots.filter((c) => Boolean(c.ownerClientId));
          const allReady =
            occupied.length >= 2 && joinedHumans.every((c) => Boolean(c.isReady));
          if (!allReady) return;

          const uniqueConfigs = ensureUniqueCharacterConfigs(
            configs,
            r.settings.gameMode
          );
          const initialSnapshot = buildOnlineInitialSnapshot(
            r.settings,
            uniqueConfigs
          );
          tx.update(ref, {
            phase: 'PLAYING',
            playerConfigs: uniqueConfigs,
            snapshot: initialSnapshot,
            lastEvent: null,
            seq: r.seq + 1,
            checkpointSeq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'START_FAILED',
          message: 'Could not start the match. Please try again.',
        });
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'BACK_TO_SETUP') {
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const r = snap.data() as FirestoreRoomDoc;
          if (clientId !== r.hostUid) return;
          const resetConfigs = (r.playerConfigs || []).map((cfg) =>
            stripUndefined({
              ...cfg,
              isReady: cfg.isBot ? true : false,
            })
          );
          tx.update(ref, {
            phase: 'SETUP',
            playerConfigs: resetConfigs,
            snapshot: null,
            lastEvent: null,
            seq: r.seq + 1,
            checkpointSeq: r.seq + 1,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
      return;
    }

    if (type === 'GAME_INTENT') {
      try {
        const txResult = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) {
            return { ok: false as const, code: 'NOT_FOUND', message: 'Game room was not found.' };
          }
          const r = snap.data() as FirestoreRoomDoc;
          if (r.phase !== 'PLAYING' || !r.snapshot) {
            return { ok: false as const, code: 'NOT_PLAYING', message: 'Match is not currently active.' };
          }

          const activePlayer = r.snapshot.players[r.snapshot.currentPlayerIndex];
          if (!activePlayer) {
            return { ok: false as const, code: 'NO_PLAYER', message: 'No active player found.' };
          }

          const intent = (msg.intent || {}) as Record<string, any>;
          const kind = String(intent.kind || '');
          const isAuctionAction = kind === 'AUCTION_BID' || kind === 'AUCTION_PASS';

          if (isAuctionAction) {
            if (!r.snapshot.monopolyAuction) return { ok: true as const };
            const turnBidder = r.snapshot.players.find(
              (p) => p.id === r.snapshot?.monopolyAuction?.turnBidderId
            );
            if (!turnBidder) return { ok: true as const };
            const allowed = turnBidder.isBot
              ? clientId === r.hostUid
              : turnBidder.ownerClientId === clientId;
            if (!allowed) {
              return { ok: false as const, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
            }
          } else {
            const allowed = activePlayer.isBot
              ? clientId === r.hostUid
              : activePlayer.ownerClientId === clientId;
            if (!allowed) {
              return { ok: false as const, code: 'NOT_YOUR_TURN', message: 'Wait for your turn.' };
            }
          }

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
              offer: stripUndefined(intent.offer),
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

          if (!eventPayload) return { ok: true as const };

          const nextSeq = r.seq + 1;
          tx.update(ref, {
            seq: nextSeq,
            lastEvent: {
              seq: nextSeq,
              controllerUid: clientId,
              event: stripUndefined(eventPayload),
            },
            updatedAt: serverTimestamp(),
          });
          return { ok: true as const };
        });

        if (!txResult.ok) {
          this.onMessage({
            type: 'ROOM_ERROR',
            code: txResult.code,
            message: txResult.message,
          });
        }
      } catch (error) {
        this.onMessage({
          type: 'ROOM_ERROR',
          code: 'INTENT_FAILED',
          message: 'Could not sync your move. Please try again.',
        });
        console.error(`Firestore GAME_INTENT error on ${path}:`, error);
      }
      return;
    }

    if (type === 'STATE_CHECKPOINT') {
      const incomingSeq = Number(msg.seq || 0);
      const snapshot = msg.snapshot as OnlineGameSnapshot | undefined;
      if (!snapshot) return;

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const r = snap.data() as FirestoreRoomDoc;
          if (r.phase !== 'PLAYING') return;
          if (incomingSeq < r.checkpointSeq) return;
          const cleanSnap = stripUndefined({
            ...snapshot,
            turnStatusText: (snapshot.turnStatusText || 'Online match').slice(0, 160),
          });
          tx.update(ref, {
            phase: cleanSnap.winnerId ? 'GAME_OVER' : 'PLAYING',
            snapshot: cleanSnap,
            checkpointSeq: incomingSeq,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }
}
