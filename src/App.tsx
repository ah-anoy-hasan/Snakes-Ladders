import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Building2,
  Check,
  Home,
  KeyRound,
  Share2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Board3DScene, CameraPreset } from './components/Board3DScene';
import { CharacterAvatar } from './components/CharacterAvatar';
import { Dice3D } from './components/Dice3D';
import { MonopolyAuctionModal } from './components/MonopolyAuctionModal';
import { MonopolyTradeModal } from './components/MonopolyTradeModal';
import { OnlineInviteModal, OnlineJoinModal } from './components/OnlineModals';
import { RulesModal } from './components/RulesModal';
import { SetupScreen } from './components/SetupScreen';
import { VictoryModal } from './components/VictoryModal';
import { DEFAULT_TOTAL_SQUARES, getConnectionMapForMode } from './data/board';
import { CHARACTERS, HUMAN_CHARACTERS, getCharacterById } from './data/characters';
import {
  LUDO_COLORS,
  LUDO_SAFE_GLOBAL_INDICES,
  getLegalLudoTokenMoves,
  getLudoColorsForPlayerCount,
  getLudoGlobalOuterIndex,
} from './data/ludo';
import {
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  MONOPOLY_GROUP_COLORS,
  MONOPOLY_SPACES,
  MonopolyCardDef,
  calculateMonopolyRent,
  canBuildHouseOnSpace,
  canMortgageSpace,
  canSellHouseOnSpace,
  getBankBuildingSupply,
  getHouseSellOutcome,
  getMortgageTransferFee,
  getUnmortgageCost,
} from './data/monopoly';
import {
  ActiveTraversal,
  BoardConnection,
  CharacterId,
  FinishRule,
  GameMode,
  GamePhase,
  MonopolyAuctionState,
  MonopolyCardBanner,
  MonopolyNpcTask,
  MonopolyOwnership,
  MonopolyPendingBuy,
  MonopolyPropEvent,
  MonopolyTradeOffer,
  MoveLogEntry,
  OnlineGameSnapshot,
  OnlineRoomSettings,
  OnlineRoomState,
  Player,
  PlayerConfig,
  RoomGameEvent,
} from './types/game';
import {
  FirestoreRoomSession,
  generateFirebaseRoomCode,
} from './utils/firestoreRoom';
import { sound } from './utils/sound';

const INITIAL_PLAYER_CONFIGS: PlayerConfig[] = [
  { id: 'p1', name: 'Player 1', characterId: 'bunny', monopolyCharacterId: 'tycoon', isBot: false },
  { id: 'p2', name: 'Player 2', characterId: 'fox', monopolyCharacterId: 'artist', isBot: false },
  { id: 'p3', name: 'Player 3', characterId: 'frog', monopolyCharacterId: 'baker', isBot: false },
  { id: 'p4', name: 'Player 4', characterId: 'duck', monopolyCharacterId: 'captain', isBot: false },
  { id: 'p5', name: 'Player 5', characterId: 'cat', monopolyCharacterId: 'inventor', isBot: false },
  { id: 'p6', name: 'Player 6', characterId: 'bear', monopolyCharacterId: 'gardener', isBot: false },
];

const GAME_MODE_TITLES: Record<GameMode, string> = {
  snakes: 'Snakes & Ladders',
  slides: 'Slides & Ladders',
  monopoly: 'Monopoly',
  ludo: 'Ludo',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

interface MonopolyTransaction {
  id: string;
  text: string;
  amountText: string;
  positive: boolean;
}

function getNextUnfinishedIndex(list: Player[], fromIdx: number): number {
  for (let offset = 1; offset <= list.length; offset++) {
    const idx = (fromIdx + offset) % list.length;
    if (!list[idx].finishRank && !list[idx].bankrupt) return idx;
  }
  return fromIdx;
}

function getOrCreateClientId(): string {
  try {
    const existing = window.sessionStorage.getItem('tabletop_client_id');
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    window.sessionStorage.setItem('tabletop_client_id', generated);
    return generated;
  } catch {
    return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

function setUrlRoomParam(roomId: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (roomId) {
      url.searchParams.set('room', roomId);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API restrictions
  }
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('SETUP');
  const [gameMode, setGameMode] = useState<GameMode>('snakes');
  const [totalSquares, setTotalSquares] = useState<number>(DEFAULT_TOTAL_SQUARES);
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [playerConfigs, setPlayerConfigs] = useState<PlayerConfig[]>(INITIAL_PLAYER_CONFIGS);
  const [finishRule, setFinishRule] = useState<FinishRule>('exact_stay');

  // Monopoly setup & state
  const [monopolyStartingCash, setMonopolyStartingCash] = useState<number>(1500);
  const [monopolyFreeParkingPot, setMonopolyFreeParkingPot] = useState<boolean>(false);
  const [monopolyOwnership, setMonopolyOwnership] = useState<
    Record<number, MonopolyOwnership>
  >({});
  const [freeParkingPot, setFreeParkingPot] = useState<number>(0);
  const [monopolyPendingBuy, setMonopolyPendingBuy] =
    useState<MonopolyPendingBuy | null>(null);
  const [monopolyAuction, setMonopolyAuction] =
    useState<MonopolyAuctionState | null>(null);
  const [monopolyTradeOpen, setMonopolyTradeOpen] = useState<boolean>(false);
  const [monopolyCardBanner, setMonopolyCardBanner] =
    useState<MonopolyCardBanner | null>(null);
  const [monopolyManageOpen, setMonopolyManageOpen] = useState<boolean>(false);
  const [suggestionsDismissed, setSuggestionsDismissed] = useState<boolean>(false);

  // Ludo setup & state
  const [ludoTokensPerPlayer, setLudoTokensPerPlayer] = useState<number>(4);
  const [ludoPendingRoll, setLudoPendingRoll] = useState<number | null>(null);
  const [ludoSelectableTokens, setLudoSelectableTokens] = useState<number[]>([]);

  // Core match state
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(0);
  const [diceValue, setDiceValue] = useState<number>(6);
  const [secondDiceValue, setSecondDiceValue] = useState<number>(1);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [isAnimatingTurn, setIsAnimatingTurn] = useState<boolean>(false);
  const [activeTraversal, setActiveTraversal] = useState<ActiveTraversal | null>(null);
  const [highlightedConnectionId, setHighlightedConnectionId] = useState<string | null>(null);
  const [turnStatusText, setTurnStatusText] = useState<string>('Roll the die to begin');
  const [moveLog, setMoveLog] = useState<MoveLogEntry[]>([]);
  const [winner, setWinner] = useState<Player | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraRecenterTick, setCameraRecenterTick] = useState<number>(0);
  const [monopolyNpcTask, setMonopolyNpcTask] = useState<MonopolyNpcTask | null>(null);
  const [monopolyPropEvents, setMonopolyPropEvents] = useState<MonopolyPropEvent[]>([]);
  const [activeMonopolyTx, setActiveMonopolyTx] = useState<MonopolyTransaction | null>(null);

  // Online Multiplayer State (Firestore zero-login rooms keyed by persistent device clientId)
  const [sessionClientId] = useState<string>(() => getOrCreateClientId());
  const localClientId = sessionClientId;
  const [isOnlineMode, setIsOnlineMode] = useState<boolean>(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState | null>(null);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState<boolean>(false);
  const [wasRemovedFromLobby, setWasRemovedFromLobby] = useState<boolean>(false);

  const firestoreSessionRef = useRef<FirestoreRoomSession | null>(null);
  const autoJoinedRoomRef = useRef<string | null>(null);
  const wasSeatedInRoomRef = useRef<string | null>(null);
  const pendingSetupSettingsRef = useRef<Partial<OnlineRoomSettings> | null>(null);
  const nameDebounceRef = useRef<number | null>(null);
  const editingNameSeatRef = useRef<number | null>(null);
  const onlineRoomRef = useRef<OnlineRoomState | null>(null);
  onlineRoomRef.current = onlineRoom;
  const lastProcessedEventSeqRef = useRef<number>(0);
  const lastAppliedCheckpointSeqRef = useRef<number>(0);
  const pendingCheckpointSeqRef = useRef<number | null>(null);
  const hydratedPlayingRoomRef = useRef<string | null>(null);
  const intentInFlightRef = useRef<boolean>(false);
  const intentTimerRef = useRef<number | null>(null);
  const isAnimatingRef = useRef<boolean>(false);
  isAnimatingRef.current = isAnimatingTurn || isRolling;
  const eventQueueRef = useRef<
    Array<{ seq: number; controllerClientId: string; event: RoomGameEvent }>
  >([]);
  const processEventQueueRef = useRef<() => void>(() => {});
  const applyRoomStateRef = useRef<(room: OnlineRoomState, fromCreate?: boolean) => void>(
    () => {}
  );

  const clearIntentPending = useCallback(() => {
    intentInFlightRef.current = false;
    if (intentTimerRef.current !== null) {
      window.clearTimeout(intentTimerRef.current);
      intentTimerRef.current = null;
    }
  }, []);

  const gameSessionRef = useRef<number>(0);
  const consecutiveSixesRef = useRef<number>(0);
  const consecutiveDoublesRef = useRef<number>(0);
  const txTimerRef = useRef<number | null>(null);

  const clearMonopolyTx = useCallback(() => {
    if (txTimerRef.current !== null) {
      window.clearTimeout(txTimerRef.current);
      txTimerRef.current = null;
    }
    setActiveMonopolyTx(null);
  }, []);

  const pushMonopolyTx = useCallback(
    (text: string, amountText: string, positive: boolean) => {
      if (txTimerRef.current !== null) {
        window.clearTimeout(txTimerRef.current);
      }
      setActiveMonopolyTx({
        id: `${Date.now()}-${Math.random()}`,
        text,
        amountText,
        positive,
      });
      txTimerRef.current = window.setTimeout(() => {
        setActiveMonopolyTx(null);
        txTimerRef.current = null;
      }, 3800);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (txTimerRef.current !== null) {
        window.clearTimeout(txTimerRef.current);
      }
    };
  }, []);

  const triggerMonopolyNpc = useCallback(
    (
      role: MonopolyNpcTask['role'],
      spaceIndex: number,
      effectKind: MonopolyNpcTask['effectKind'] = 'cash',
      amountText?: string,
      playerId?: string
    ) => {
      setMonopolyNpcTask({
        id: `${Date.now()}-${Math.random()}`,
        role,
        spaceIndex,
        effectKind,
        amountText,
        playerId,
      });
    },
    []
  );

  const triggerMonopolyProp = useCallback(
    (cfg: Omit<MonopolyPropEvent, 'id'>) => {
      const ev: MonopolyPropEvent = {
        ...cfg,
        id: `${Date.now()}-${Math.random()}`,
      };
      setMonopolyPropEvents((prev) => [...prev.slice(-7), ev]);
    },
    []
  );

  const handleTransportMessage = useCallback(
    (msg: Record<string, any>) => {
      if (msg.type === 'ROOM_CREATED' && msg.room) {
        applyRoomStateRef.current(msg.room as OnlineRoomState, true);
      } else if (msg.type === 'ROOM_STATE' && msg.room) {
        applyRoomStateRef.current(msg.room as OnlineRoomState, false);
      } else if (msg.type === 'ROOM_EVENT' && msg.event) {
        const seq = Number(msg.seq || 0);
        if (seq <= lastProcessedEventSeqRef.current) return;
        lastProcessedEventSeqRef.current = seq;
        clearIntentPending();
        setRoomError(null);
        eventQueueRef.current.push({
          seq,
          controllerClientId: String(msg.controllerClientId || ''),
          event: msg.event as RoomGameEvent,
        });
        processEventQueueRef.current();
      } else if (msg.type === 'ROOM_ERROR') {
        clearIntentPending();
        setRoomError(String(msg.message || 'Connection error'));
      }
    },
    [clearIntentPending]
  );

  const sendWsPayload = useCallback(
    (rawPayload: unknown) => {
      const payload = rawPayload as Record<string, any>;
      const msgType = String(payload.type || '');

      if (msgType === 'CREATE_ROOM') {
        firestoreSessionRef.current?.destroy();
        const session = new FirestoreRoomSession(localClientId, handleTransportMessage);
        firestoreSessionRef.current = session;
        void session.createHostRoom({ ...payload, clientId: localClientId });
        return;
      }

      if (msgType === 'JOIN_ROOM') {
        const roomId = String(payload.roomId || '').trim().toUpperCase();
        if (!roomId) return;
        firestoreSessionRef.current?.destroy();
        const session = new FirestoreRoomSession(localClientId, handleTransportMessage);
        firestoreSessionRef.current = session;
        void session.joinRemoteRoom(roomId);
        return;
      }

      if (msgType === 'LEAVE_ROOM') {
        const session = firestoreSessionRef.current;
        firestoreSessionRef.current = null;
        if (session) {
          void session
            .send({ ...payload, clientId: localClientId })
            .finally(() => session.destroy());
        }
        return;
      }

      if (firestoreSessionRef.current) {
        void firestoreSessionRef.current.send({ ...payload, clientId: localClientId });
      }
    },
    [handleTransportMessage, localClientId]
  );

  useEffect(() => {
    return () => {
      if (nameDebounceRef.current !== null) {
        window.clearTimeout(nameDebounceRef.current);
      }
      if (intentTimerRef.current !== null) {
        window.clearTimeout(intentTimerRef.current);
      }
      if (firestoreSessionRef.current) {
        firestoreSessionRef.current.destroy();
        firestoreSessionRef.current = null;
      }
    };
  }, []);

  const currentSettingsObj = useMemo<OnlineRoomSettings>(
    () => ({
      gameMode,
      totalSquares,
      playerCount,
      finishRule,
      monopolyStartingCash,
      monopolyFreeParkingPot,
      ludoTokensPerPlayer,
    }),
    [
      gameMode,
      totalSquares,
      playerCount,
      finishRule,
      monopolyStartingCash,
      monopolyFreeParkingPot,
      ludoTokensPerPlayer,
    ]
  );

  const buildCurrentSnapshot = useCallback(
    (): OnlineGameSnapshot => ({
      players,
      currentPlayerIndex,
      diceValue,
      secondDiceValue,
      winnerId: winner?.id ?? null,
      monopolyOwnership,
      freeParkingPot,
      monopolyPendingBuy,
      monopolyAuction,
      monopolyCardBanner,
      ludoPendingRoll,
      ludoSelectableTokens,
      consecutiveSixes: consecutiveSixesRef.current,
      consecutiveDoubles: consecutiveDoublesRef.current,
      turnStatusText,
    }),
    [
      players,
      currentPlayerIndex,
      diceValue,
      secondDiceValue,
      winner,
      monopolyOwnership,
      freeParkingPot,
      monopolyPendingBuy,
      monopolyAuction,
      monopolyCardBanner,
      ludoPendingRoll,
      ludoSelectableTokens,
      turnStatusText,
    ]
  );

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      sound.setEnabled(next);
      if (next) sound.playClick();
      return next;
    });
  };

  const syncSetupSettingsOnline = useCallback(
    (patch: Partial<OnlineRoomSettings>) => {
      const room = onlineRoomRef.current;
      if (!room) {
        if (isOnlineMode) {
          pendingSetupSettingsRef.current = {
            ...(pendingSetupSettingsRef.current ?? {}),
            ...patch,
          };
        }
        return;
      }
      if (room.hostClientId !== localClientId) return;
      sendWsPayload({
        type: 'UPDATE_SETUP',
        roomId: room.roomId,
        clientId: localClientId,
        settings: patch,
      });
    },
    [isOnlineMode, localClientId, sendWsPayload]
  );

  const handleChangeGameMode = (mode: GameMode) => {
    setGameMode(mode);
    const nextCount = mode === 'ludo' && playerCount > 4 ? 4 : playerCount;
    if (nextCount !== playerCount) {
      setPlayerCount(nextCount);
    }
    syncSetupSettingsOnline({ gameMode: mode, playerCount: nextCount });
  };

  const handleChangeTotalSquares = (total: number) => {
    setTotalSquares(total);
    syncSetupSettingsOnline({ totalSquares: total });
  };

  const handleChangePlayerCount = (count: number) => {
    setPlayerCount(count);
    syncSetupSettingsOnline({ playerCount: count });
  };

  const handleChangeFinishRule = (rule: FinishRule) => {
    setFinishRule(rule);
    syncSetupSettingsOnline({ finishRule: rule });
  };

  const handleChangeMonopolyStartingCash = (cash: number) => {
    setMonopolyStartingCash(cash);
    syncSetupSettingsOnline({ monopolyStartingCash: cash });
  };

  const handleChangeMonopolyFreeParkingPot = (pot: boolean) => {
    setMonopolyFreeParkingPot(pot);
    syncSetupSettingsOnline({ monopolyFreeParkingPot: pot });
  };

  const handleChangeLudoTokensPerPlayer = (count: number) => {
    setLudoTokensPerPlayer(count);
    syncSetupSettingsOnline({ ludoTokensPerPlayer: count });
  };

  const handleUpdatePlayerName = (index: number, name: string) => {
    setPlayerConfigs((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, name } : p))
    );
    const room = onlineRoomRef.current;
    if (room) {
      editingNameSeatRef.current = index;
      if (nameDebounceRef.current !== null) {
        window.clearTimeout(nameDebounceRef.current);
      }
      nameDebounceRef.current = window.setTimeout(() => {
        nameDebounceRef.current = null;
        const activeRoom = onlineRoomRef.current;
        if (!activeRoom) {
          editingNameSeatRef.current = null;
          return;
        }
        sendWsPayload({
          type: 'UPDATE_SETUP',
          roomId: activeRoom.roomId,
          clientId: localClientId,
          seatIndex: index,
          name,
        });
        window.setTimeout(() => {
          if (editingNameSeatRef.current === index && nameDebounceRef.current === null) {
            editingNameSeatRef.current = null;
          }
        }, 350);
      }, 240);
    }
  };

  const handleToggleReady = (playerIndex: number) => {
    const current = playerConfigs[playerIndex];
    if (!current || current.ownerClientId !== localClientId) return;
    const nextReady = !current.isReady;
    setPlayerConfigs((prev) =>
      prev.map((p, idx) => (idx === playerIndex ? { ...p, isReady: nextReady } : p))
    );
    const room = onlineRoomRef.current;
    if (room) {
      sendWsPayload({
        type: 'UPDATE_SETUP',
        roomId: room.roomId,
        clientId: localClientId,
        seatIndex: playerIndex,
        isReady: nextReady,
      });
    }
  };

  const handleSelectCharacter = (playerIndex: number, characterId: CharacterId) => {
    setPlayerConfigs((prev) => {
      const isMonopolyMode = gameMode === 'monopoly';
      const field = isMonopolyMode ? 'monopolyCharacterId' : 'characterId';
      const currentCharId = prev[playerIndex][field];
      if (currentCharId === characterId) return prev;
      const maxCount = gameMode === 'ludo' ? Math.min(4, playerCount) : playerCount;
      const otherIdx = prev.findIndex(
        (p, idx) => idx < maxCount && idx !== playerIndex && p[field] === characterId
      );
      return prev.map((p, idx) => {
        if (idx === playerIndex) return { ...p, [field]: characterId };
        if (otherIdx !== -1 && idx === otherIdx) return { ...p, [field]: currentCharId };
        return p;
      });
    });
    const room = onlineRoomRef.current;
    if (room) {
      sendWsPayload({
        type: 'UPDATE_SETUP',
        roomId: room.roomId,
        clientId: localClientId,
        seatIndex: playerIndex,
        characterId,
      });
    }
  };

  const handleToggleBot = (playerIndex: number) => {
    const nextBot = !playerConfigs[playerIndex]?.isBot;
    setPlayerConfigs((prev) =>
      prev.map((p, idx) =>
        idx === playerIndex ? { ...p, isBot: nextBot, isReady: nextBot } : p
      )
    );
    const room = onlineRoomRef.current;
    if (room) {
      sendWsPayload({
        type: 'UPDATE_SETUP',
        roomId: room.roomId,
        clientId: localClientId,
        seatIndex: playerIndex,
        isBot: nextBot,
      });
    }
  };

  const handleUseCharacterNames = () => {
    const pool = gameMode === 'monopoly' ? HUMAN_CHARACTERS : CHARACTERS;
    const isMonopolyMode = gameMode === 'monopoly';
    setPlayerConfigs((prev) =>
      prev.map((p) => {
        const activeId = isMonopolyMode ? p.monopolyCharacterId : p.characterId;
        const char = pool.find((c) => c.id === activeId);
        return {
          ...p,
          name: char ? char.suggestedPlayerName : p.name,
        };
      })
    );
  };

  const startNewGame = useCallback(
    (configsToUse: PlayerConfig[] = playerConfigs, count: number = playerCount) => {
      gameSessionRef.current += 1;
      consecutiveSixesRef.current = 0;
      consecutiveDoublesRef.current = 0;

      const effectiveCount = gameMode === 'ludo' ? Math.min(4, count) : count;
      const ludoColors = getLudoColorsForPlayerCount(effectiveCount);

      const activePlayers: Player[] = configsToUse
        .slice(0, effectiveCount)
        .map((cfg, idx) => ({
          ...cfg,
          characterId: gameMode === 'monopoly' ? cfg.monopolyCharacterId : cfg.characterId,
          name: cfg.name.trim() || `Player ${idx + 1}`,
          position: gameMode === 'monopoly' ? 0 : 1,
          turnsTaken: 0,
          laddersClimbed: 0,
          snakesSlid: 0,
          sixesRolled: 0,
          cash: monopolyStartingCash,
          inJail: false,
          jailTurns: 0,
          getOutOfJailCards: 0,
          bankrupt: false,
          rentPaid: 0,
          rentCollected: 0,
          ludoColor: gameMode === 'ludo' ? ludoColors[idx] : undefined,
          ludoTokens:
            gameMode === 'ludo'
              ? Array.from({ length: ludoTokensPerPlayer }, () => -1)
              : [],
          ludoCaptures: 0,
          ludoHomeCount: 0,
        }));

      setPlayers(activePlayers);
      setMonopolyOwnership({});
      setFreeParkingPot(0);
      setMonopolyPendingBuy(null);
      setMonopolyAuction(null);
      setMonopolyTradeOpen(false);
      setMonopolyCardBanner(null);
      setMonopolyManageOpen(false);
      setSuggestionsDismissed(false);
      setLudoPendingRoll(null);
      setLudoSelectableTokens([]);

      setCurrentPlayerIndex(0);
      setDiceValue(6);
      setSecondDiceValue(1);
      setIsRolling(false);
      setIsAnimatingTurn(false);
      setActiveTraversal(null);
      setHighlightedConnectionId(null);
      setMoveLog([]);
      setWinner(null);
      setMonopolyNpcTask(null);
      setMonopolyPropEvents([]);
      clearMonopolyTx();
      setLeaveConfirmOpen(false);
      setCameraPreset('overview');
      setCameraRecenterTick((t) => t + 1);
      setTurnStatusText(
        gameMode === 'monopoly'
          ? `${activePlayers[0].name}'s turn · Roll 2 dice`
          : `${activePlayers[0].name}'s turn to roll`
      );
      setPhase('PLAYING');
      sound.playGameStart();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [
      playerConfigs,
      playerCount,
      gameMode,
      monopolyStartingCash,
      ludoTokensPerPlayer,
      clearMonopolyTx,
    ]
  );

  const resetLocalMatchUi = useCallback(() => {
    gameSessionRef.current += 1;
    setIsRolling(false);
    setIsAnimatingTurn(false);
    setActiveTraversal(null);
    setHighlightedConnectionId(null);
    setMonopolyPendingBuy(null);
    setMonopolyAuction(null);
    setMonopolyTradeOpen(false);
    setMonopolyCardBanner(null);
    setMonopolyNpcTask(null);
    setMonopolyPropEvents([]);
    clearMonopolyTx();
    setLeaveConfirmOpen(false);
    setSuggestionsDismissed(false);
    setLudoPendingRoll(null);
    setLudoSelectableTokens([]);
    setWinner(null);
    setPhase('SETUP');
  }, [clearMonopolyTx]);

  const leaveOnlineRoom = useCallback(() => {
    const active = onlineRoomRef.current;
    autoJoinedRoomRef.current = null;
    editingNameSeatRef.current = null;
    if (nameDebounceRef.current !== null) {
      window.clearTimeout(nameDebounceRef.current);
      nameDebounceRef.current = null;
    }
    if (active) {
      sendWsPayload({ type: 'LEAVE_ROOM', roomId: active.roomId });
    } else if (firestoreSessionRef.current) {
      firestoreSessionRef.current.destroy();
      firestoreSessionRef.current = null;
    }
    setOnlineRoom(null);
    setIsOnlineMode(false);
    setJoiningRoomId(null);
    setRoomError(null);
    setInviteModalOpen(false);
    setWasRemovedFromLobby(false);
    wasSeatedInRoomRef.current = null;
    pendingSetupSettingsRef.current = null;
    hydratedPlayingRoomRef.current = null;
    lastProcessedEventSeqRef.current = 0;
    lastAppliedCheckpointSeqRef.current = 0;
    pendingCheckpointSeqRef.current = null;
    clearIntentPending();
    eventQueueRef.current = [];
    setUrlRoomParam(null);
    setPlayerConfigs((prev) =>
      prev.map((cfg) => ({ ...cfg, ownerClientId: undefined, isReady: false }))
    );
    resetLocalMatchUi();
  }, [clearIntentPending, resetLocalMatchUi, sendWsPayload]);

  const handleBackToSetup = () => {
    sound.playClick();
    const room = onlineRoomRef.current;
    if (room) {
      if (room.hostClientId === localClientId) {
        hydratedPlayingRoomRef.current = null;
        sendWsPayload({
          type: 'BACK_TO_SETUP',
          roomId: room.roomId,
          clientId: localClientId,
        });
      } else {
        leaveOnlineRoom();
      }
      return;
    }
    resetLocalMatchUi();
  };

  // =========================================================================
  // SNAKES & LADDERS / SLIDES & LADDERS TURN ENGINE
  // =========================================================================
  const animateTraversal = async (
    sessionId: number,
    playerId: string,
    connection: BoardConnection
  ) => {
    const duration = connection.type === 'ladder' ? 760 : 880;
    const startTime = performance.now();

    return new Promise<void>((resolve) => {
      const step = (now: number) => {
        if (gameSessionRef.current !== sessionId) {
          resolve();
          return;
        }
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / duration);
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        setActiveTraversal({
          playerId,
          connection,
          progress: eased,
        });
        if (rawT < 1) {
          requestAnimationFrame(step);
        } else {
          setActiveTraversal(null);
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  };

  const executeSnakesTurn = useCallback(async (forcedRoll?: number) => {
    if (phase !== 'PLAYING' || isRolling || isAnimatingTurn || winner) return;
    const activePlayer = players[currentPlayerIndex];
    if (!activePlayer) return;

    const sessionId = gameSessionRef.current;
    const connMap = getConnectionMapForMode(gameMode, totalSquares);

    setIsAnimatingTurn(true);
    setIsRolling(true);
    setTurnStatusText(`${activePlayer.name} is rolling...`);
    sound.playDiceRoll();

    for (let i = 0; i < 6; i++) {
      if (gameSessionRef.current !== sessionId) return;
      setDiceValue(Math.floor(Math.random() * 6) + 1);
      await sleep(75);
    }

    if (gameSessionRef.current !== sessionId) return;
    const roll = forcedRoll ?? Math.floor(Math.random() * 6) + 1;
    setDiceValue(roll);
    setIsRolling(false);
    sound.playDiceLand(roll);

    await sleep(300);
    if (gameSessionRef.current !== sessionId) return;

    const startPos = activePlayer.position;
    let targetPos = startPos + roll;
    let bounced = false;
    let blocked = false;

    if (targetPos > totalSquares) {
      if (finishRule === 'exact_stay') {
        targetPos = startPos;
        blocked = true;
      } else if (finishRule === 'exact_bounce') {
        const overflow = targetPos - totalSquares;
        targetPos = totalSquares - overflow;
        bounced = true;
      } else {
        targetPos = totalSquares;
      }
    }

    setPlayers((prev) =>
      prev.map((p, idx) =>
        idx === currentPlayerIndex
          ? {
              ...p,
              turnsTaken: p.turnsTaken + 1,
              sixesRolled: p.sixesRolled + (roll === 6 ? 1 : 0),
            }
          : p
      )
    );

    if (blocked) {
      sound.playBounce();
      setTurnStatusText(
        `Rolled ${roll} · needs ${totalSquares - startPos} to win`
      );
      await sleep(420);
    } else if (bounced) {
      setTurnStatusText(`Rolled ${roll} · bouncing off ${totalSquares}!`);
      for (let sq = startPos + 1; sq <= totalSquares; sq++) {
        if (gameSessionRef.current !== sessionId) return;
        sound.playHop(sq - startPos - 1);
        setPlayers((prev) =>
          prev.map((p) => (p.id === activePlayer.id ? { ...p, position: sq } : p))
        );
        await sleep(175);
      }
      sound.playBounce();
      for (let sq = totalSquares - 1; sq >= targetPos; sq--) {
        if (gameSessionRef.current !== sessionId) return;
        sound.playHop(totalSquares - sq);
        setPlayers((prev) =>
          prev.map((p) => (p.id === activePlayer.id ? { ...p, position: sq } : p))
        );
        await sleep(175);
      }
    } else {
      setTurnStatusText(`Rolled ${roll} · moving to Sq. ${targetPos}`);
      for (let sq = startPos + 1; sq <= targetPos; sq++) {
        if (gameSessionRef.current !== sessionId) return;
        sound.playHop(sq - startPos - 1);
        setPlayers((prev) =>
          prev.map((p) => (p.id === activePlayer.id ? { ...p, position: sq } : p))
        );
        await sleep(175);
      }
    }

    if (gameSessionRef.current !== sessionId) return;

    let finalPos = targetPos;
    let event: MoveLogEntry['event'];
    let eventDetail: string | undefined;
    const connection = !blocked ? connMap[targetPos] : undefined;

    if (connection) {
      setHighlightedConnectionId(connection.id);
      if (connection.type === 'ladder') {
        setTurnStatusText(`Ladder! Climbing ${connection.from} → ${connection.to}`);
        sound.playLadder();
        event = 'ladder';
        eventDetail = `Ladder ${connection.from} → ${connection.to}`;
      } else if (connection.type === 'slide') {
        setTurnStatusText(`Slide! Swooshing ${connection.from} → ${connection.to}`);
        sound.playSlide();
        event = 'slide';
        eventDetail = `Slide ${connection.from} → ${connection.to}`;
      } else {
        setTurnStatusText(`Snake! Sliding ${connection.from} → ${connection.to}`);
        sound.playSnake();
        event = 'snake';
        eventDetail = `Snake ${connection.from} → ${connection.to}`;
      }

      await sleep(200);
      if (gameSessionRef.current !== sessionId) return;
      await animateTraversal(sessionId, activePlayer.id, connection);
      if (gameSessionRef.current !== sessionId) return;

      finalPos = connection.to;
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === activePlayer.id
            ? {
                ...p,
                position: finalPos,
                laddersClimbed:
                  p.laddersClimbed + (connection.type === 'ladder' ? 1 : 0),
                snakesSlid:
                  p.snakesSlid + (connection.type !== 'ladder' ? 1 : 0),
              }
            : p
        )
      );
      setHighlightedConnectionId(null);
      await sleep(200);
    } else if (blocked) {
      event = 'blocked';
      eventDetail = `Needed ${totalSquares - startPos}`;
    } else if (bounced) {
      event = 'bounce';
      eventDetail = `Bounced to Sq. ${finalPos}`;
    }

    if (gameSessionRef.current !== sessionId) return;

    const char = getCharacterById(activePlayer.characterId);
    const didReachGoal = finalPos === totalSquares;
    const bonusTurn = !didReachGoal && roll === 6;

    const alreadyFinishedCount = players.filter((p) => p.finishRank !== undefined).length;
    const assignedRank = didReachGoal ? alreadyFinishedCount + 1 : undefined;
    const remainingUnfinished = didReachGoal
      ? players.filter((p) => p.id !== activePlayer.id && p.finishRank === undefined)
      : [];
    const matchEndsNow = didReachGoal && remainingUnfinished.length <= 1;

    if (didReachGoal && assignedRank) {
      event = 'win';
      eventDetail = `Finished ${formatOrdinal(assignedRank)}!`;
    } else if (bonusTurn && !event) {
      event = 'bonus';
      eventDetail = 'Rolled 6 · Bonus turn';
    }

    setMoveLog((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        playerId: activePlayer.id,
        playerName: activePlayer.name,
        characterId: activePlayer.characterId,
        accentColor: char.accentColor,
        roll,
        from: startPos,
        to: finalPos,
        event,
        eventDetail,
      },
      ...prev.slice(0, 8),
    ]);

    if (didReachGoal && assignedRank) {
      const updatedSnapshot: Player[] = players.map((p) => {
        if (p.id === activePlayer.id) {
          return {
            ...p,
            position: totalSquares,
            finishRank: assignedRank,
            turnsTaken: p.turnsTaken + 1,
            sixesRolled: p.sixesRolled + (roll === 6 ? 1 : 0),
            laddersClimbed:
              p.laddersClimbed + (connection?.type === 'ladder' ? 1 : 0),
            snakesSlid:
              p.snakesSlid + (connection && connection.type !== 'ladder' ? 1 : 0),
          };
        }
        if (matchEndsNow && p.finishRank === undefined) {
          return { ...p, finishRank: players.length };
        }
        return p;
      });

      setPlayers(updatedSnapshot);

      if (matchEndsNow) {
        sound.playVictory();
        const champion =
          updatedSnapshot.find((p) => p.finishRank === 1) ?? updatedSnapshot[0];
        const loser = updatedSnapshot.find((p) => p.finishRank === players.length);
        setWinner(champion);
        setPhase('GAME_OVER');
        setTurnStatusText(
          loser
            ? `${champion.name} won 1st · ${loser.name} finished last`
            : `${champion.name} won 1st Place!`
        );
        setIsAnimatingTurn(false);
        return;
      }

      sound.playFinishRank();
      const nextIdx = getNextUnfinishedIndex(updatedSnapshot, currentPlayerIndex);
      setCurrentPlayerIndex(nextIdx);
      setTurnStatusText(
        `${activePlayer.name} finished ${formatOrdinal(assignedRank)}! ${updatedSnapshot[nextIdx].name}'s turn`
      );
      setIsAnimatingTurn(false);
      return;
    }

    if (bonusTurn) {
      sound.playBonusSix();
      setTurnStatusText(`${activePlayer.name} rolled 6 — roll again!`);
      setIsAnimatingTurn(false);
      return;
    }

    const nextIdx = getNextUnfinishedIndex(players, currentPlayerIndex);
    setCurrentPlayerIndex(nextIdx);
    setTurnStatusText(`${players[nextIdx].name}'s turn to roll`);
    setIsAnimatingTurn(false);
  }, [
    phase,
    isRolling,
    isAnimatingTurn,
    winner,
    players,
    currentPlayerIndex,
    finishRule,
    gameMode,
    totalSquares,
  ]);

  // =========================================================================
  // MONOPOLY ENGINE
  // =========================================================================
  const finishMonopolyTurn = useCallback(
    (
      nextPlayers: Player[],
      nextOwnership: Record<number, MonopolyOwnership>,
      wasDoubles: boolean,
      doublesCount: number,
      sentToJail: boolean,
      actingPlayerIndex: number = currentPlayerIndex
    ) => {
      const activeStandings = nextPlayers.filter((p) => !p.bankrupt);
      if (activeStandings.length <= 1) {
        const champ = activeStandings[0] ?? nextPlayers[0];
        const finalized = nextPlayers.map((p) =>
          p.id === champ.id ? { ...p, finishRank: 1 } : p
        );
        setPlayers(finalized);
        setOwnershipSafe(nextOwnership);
        sound.playVictory();
        setWinner({ ...champ, finishRank: 1 });
        setPhase('GAME_OVER');
        setTurnStatusText(`${champ.name} wins Monopoly!`);
        setIsAnimatingTurn(false);
        return;
      }

      const currentP = nextPlayers[actingPlayerIndex];
      setSuggestionsDismissed(false);
      setMonopolyManageOpen(false);
      if (wasDoubles && !sentToJail && currentP && !currentP.bankrupt && doublesCount < 3) {
        sound.playBonusSix();
        setTurnStatusText(`${currentP.name} rolled doubles — roll again!`);
        setIsAnimatingTurn(false);
        return;
      }

      consecutiveDoublesRef.current = 0;
      const nextIdx = getNextUnfinishedIndex(nextPlayers, actingPlayerIndex);
      setCurrentPlayerIndex(nextIdx);
      setTurnStatusText(`${nextPlayers[nextIdx].name}'s turn · Roll 2 dice`);
      setIsAnimatingTurn(false);
    },
    [currentPlayerIndex]
  );

  const setOwnershipSafe = (map: Record<number, MonopolyOwnership>) => {
    setMonopolyOwnership(map);
  };

  const applyMonopolyDebt = (
    playerList: Player[],
    ownershipMap: Record<number, MonopolyOwnership>,
    debtorId: string,
    amount: number,
    creditorId: string | null
  ): {
    players: Player[];
    ownership: Record<number, MonopolyOwnership>;
    wentBankrupt: boolean;
    paidAmount: number;
  } => {
    let updatedPlayers = playerList.map((p) => ({ ...p }));
    const updatedOwnership: Record<number, MonopolyOwnership> = { ...ownershipMap };
    const debtor = updatedPlayers.find((p) => p.id === debtorId);
    if (!debtor) {
      return {
        players: updatedPlayers,
        ownership: updatedOwnership,
        wentBankrupt: false,
        paidAmount: 0,
      };
    }

    // Auto-sell houses evenly & mortgage properties if cash is short
    if (debtor.cash < amount) {
      const ownedIndices = Object.keys(updatedOwnership)
        .map(Number)
        .filter((idx) => updatedOwnership[idx].ownerId === debtorId);

      // Sell highest houses first (even-selling across groups)
      let soldAny = true;
      while (soldAny && debtor.cash < amount) {
        soldAny = false;
        let bestIdx = -1;
        let maxH = 0;
        for (const idx of ownedIndices) {
          if (updatedOwnership[idx].houses > maxH) {
            maxH = updatedOwnership[idx].houses;
            bestIdx = idx;
          }
        }
        if (bestIdx !== -1 && maxH > 0) {
          const outcome = getHouseSellOutcome(bestIdx, updatedOwnership);
          updatedOwnership[bestIdx] = {
            ...updatedOwnership[bestIdx],
            houses: outcome.nextHouses,
          };
          debtor.cash += outcome.refund;
          soldAny = true;
        }
      }

      // Mortgage unmortgaged properties (now all buildings in any mortgaged group are cleared if needed)
      for (const idx of ownedIndices) {
        if (debtor.cash >= amount) break;
        if (
          !updatedOwnership[idx].mortgaged &&
          canMortgageSpace(debtorId, idx, updatedOwnership)
        ) {
          const sp = MONOPOLY_SPACES[idx];
          const mVal = sp.mortgageValue ?? 0;
          updatedOwnership[idx] = { ...updatedOwnership[idx], mortgaged: true };
          debtor.cash += mVal;
        }
      }
    }

    if (debtor.cash >= amount) {
      debtor.cash -= amount;
      debtor.rentPaid += amount;
      if (creditorId) {
        const cred = updatedPlayers.find((p) => p.id === creditorId);
        if (cred) {
          cred.cash += amount;
          cred.rentCollected += amount;
        }
      }
      return {
        players: updatedPlayers,
        ownership: updatedOwnership,
        wentBankrupt: false,
        paidAmount: amount,
      };
    }

    // Bankruptcy!
    const paid = Math.max(0, debtor.cash);
    if (creditorId && paid > 0) {
      const cred = updatedPlayers.find((p) => p.id === creditorId);
      if (cred) {
        cred.cash += paid;
        cred.rentCollected += paid;
      }
    }
    const remainingSolventCount = updatedPlayers.filter(
      (p) => p.id !== debtorId && !p.bankrupt
    ).length;
    debtor.cash = 0;
    debtor.bankrupt = true;
    debtor.finishRank = remainingSolventCount + 1;

    // Transfer deeds to creditor (charging classic 10% fee on mortgaged deeds if affordable) or release to bank
    const cred = creditorId ? updatedPlayers.find((p) => p.id === creditorId) : undefined;
    Object.keys(updatedOwnership).forEach((idxStr) => {
      const idx = Number(idxStr);
      if (updatedOwnership[idx].ownerId === debtorId) {
        if (creditorId && cred) {
          const sp = MONOPOLY_SPACES[idx];
          if (updatedOwnership[idx].mortgaged && sp) {
            const fee = getMortgageTransferFee(sp);
            if (cred.cash >= fee) {
              cred.cash -= fee;
            }
          }
          updatedOwnership[idx] = {
            ...updatedOwnership[idx],
            ownerId: creditorId,
            houses: 0,
          };
        } else {
          delete updatedOwnership[idx];
        }
      }
    });

    return {
      players: updatedPlayers,
      ownership: updatedOwnership,
      wentBankrupt: true,
      paidAmount: paid,
    };
  };

  const startMonopolyAuction = useCallback(
    (
      spaceIndex: number,
      playerList: Player[],
      ownershipMap: Record<number, MonopolyOwnership>,
      actingIdx: number,
      wasDoubles: boolean,
      doublesCount: number,
      fromSkippedPendingBuy: boolean
    ) => {
      const orderedIds: string[] = [];
      for (let offset = 1; offset <= playerList.length; offset++) {
        const p = playerList[(actingIdx + offset) % playerList.length];
        if (p && !p.bankrupt) orderedIds.push(p.id);
      }
      if (orderedIds.length < 2) {
        finishMonopolyTurn(
          playerList,
          ownershipMap,
          wasDoubles,
          doublesCount,
          false,
          actingIdx
        );
        return;
      }
      const sp = MONOPOLY_SPACES[spaceIndex];
      setTurnStatusText(`Auctioning ${sp?.name ?? 'Property'}!`);
      setIsAnimatingTurn(false);
      setMonopolyAuction({
        spaceIndex,
        currentBid: 0,
        highestBidderId: null,
        turnBidderId: orderedIds[0],
        passedPlayerIds: [],
        activeParticipantIds: orderedIds,
        wasDoubles,
        doublesCount,
        actingPlayerIndex: actingIdx,
        fromSkippedPendingBuy,
      });
    },
    [finishMonopolyTurn]
  );

  const concludeMonopolyAuction = useCallback(
    async (
      finalState: MonopolyAuctionState,
      currentPlayers: Player[],
      currentOwnership: Record<number, MonopolyOwnership>
    ) => {
      const sessionId = gameSessionRef.current;
      const sp = MONOPOLY_SPACES[finalState.spaceIndex];
      let nextPlayers = currentPlayers;
      let nextOwnership = currentOwnership;

      setMonopolyAuction(null);

      if (finalState.highestBidderId && finalState.currentBid > 0 && sp) {
        const winnerBuyer = currentPlayers.find(
          (p) => p.id === finalState.highestBidderId
        );
        if (winnerBuyer) {
          const wChar = getCharacterById(winnerBuyer.characterId);
          setIsAnimatingTurn(true);
          sound.playCash();

          // Banker walks directly to the highest bidder to collect cash & hand over the deed
          triggerMonopolyNpc(
            'banker',
            winnerBuyer.position,
            'buy',
            `$${finalState.currentBid}`,
            winnerBuyer.id
          );
          triggerMonopolyProp({
            kind: 'cash',
            fromType: 'player',
            fromPlayerId: winnerBuyer.id,
            toType: 'bank',
            labelText: `$${finalState.currentBid}`,
          });

          nextPlayers = currentPlayers.map((p) =>
            p.id === winnerBuyer.id
              ? { ...p, cash: p.cash - finalState.currentBid }
              : p
          );
          nextOwnership = {
            ...currentOwnership,
            [finalState.spaceIndex]: {
              ownerId: winnerBuyer.id,
              houses: 0,
              mortgaged: false,
            },
          };
          setPlayers(nextPlayers);
          setOwnershipSafe(nextOwnership);
          pushMonopolyTx(
            `${winnerBuyer.name} won ${sp.shortName} auction`,
            `-$${finalState.currentBid}`,
            false
          );
          setTurnStatusText(
            `Banker collecting $${finalState.currentBid} & handing ${sp.name} deed to ${winnerBuyer.name}...`
          );
          setMoveLog((prev) => [
            {
              id: `${Date.now()}-${Math.random()}`,
              playerId: winnerBuyer.id,
              playerName: winnerBuyer.name,
              characterId: winnerBuyer.characterId,
              accentColor: wChar.accentColor,
              roll: diceValue + secondDiceValue,
              from: winnerBuyer.position,
              to: finalState.spaceIndex,
              event: 'auction',
              eventDetail: `Auctioned ${sp.shortName} ($${finalState.currentBid})`,
            },
            ...prev.slice(0, 8),
          ]);

          await sleep(360);
          if (gameSessionRef.current !== sessionId) return;

          triggerMonopolyProp({
            kind: 'deed_card',
            fromType: 'bank',
            toType: 'player',
            toPlayerId: winnerBuyer.id,
            accentColor: sp.colorGroup
              ? MONOPOLY_GROUP_COLORS[sp.colorGroup]
              : '#2F6B4F',
            labelText: sp.shortName,
          });

          await sleep(950);
          if (gameSessionRef.current !== sessionId) return;
        }
      } else if (sp) {
        pushMonopolyTx(`No bids for ${sp.shortName}`, 'Unsold', false);
        setTurnStatusText(`No bids placed for ${sp.name} — returned to Bank`);
      }

      finishMonopolyTurn(
        nextPlayers,
        nextOwnership,
        finalState.wasDoubles,
        finalState.doublesCount,
        false,
        finalState.actingPlayerIndex
      );
    },
    [
      diceValue,
      secondDiceValue,
      finishMonopolyTurn,
      pushMonopolyTx,
      triggerMonopolyNpc,
      triggerMonopolyProp,
    ]
  );

  const handleMonopolyAuctionBid = useCallback(
    (playerId: string, amount: number) => {
      if (!monopolyAuction) return;
      const bidder = players.find((p) => p.id === playerId);
      if (!bidder || bidder.cash < amount) return;
      if (amount <= monopolyAuction.currentBid) return;

      const remaining = monopolyAuction.activeParticipantIds.filter(
        (id) => !monopolyAuction.passedPlayerIds.includes(id)
      );
      if (remaining.length <= 1) {
        concludeMonopolyAuction(
          {
            ...monopolyAuction,
            currentBid: amount,
            highestBidderId: playerId,
          },
          players,
          monopolyOwnership
        );
        return;
      }

      const currPos = remaining.indexOf(playerId);
      const nextBidderId = remaining[(currPos + 1) % remaining.length];
      setMonopolyAuction({
        ...monopolyAuction,
        currentBid: amount,
        highestBidderId: playerId,
        turnBidderId: nextBidderId,
      });
    },
    [monopolyAuction, players, monopolyOwnership, concludeMonopolyAuction]
  );

  const handleMonopolyAuctionPass = useCallback(
    (playerId: string) => {
      if (!monopolyAuction) return;
      const nextPassed = monopolyAuction.passedPlayerIds.includes(playerId)
        ? monopolyAuction.passedPlayerIds
        : [...monopolyAuction.passedPlayerIds, playerId];
      const remaining = monopolyAuction.activeParticipantIds.filter(
        (id) => !nextPassed.includes(id)
      );

      if (
        remaining.length === 0 ||
        (remaining.length === 1 &&
          monopolyAuction.highestBidderId === remaining[0])
      ) {
        concludeMonopolyAuction(
          {
            ...monopolyAuction,
            passedPlayerIds: nextPassed,
          },
          players,
          monopolyOwnership
        );
        return;
      }

      const allIds = monopolyAuction.activeParticipantIds;
      const currIdx = allIds.indexOf(playerId);
      let nextBidderId = remaining[0];
      for (let offset = 1; offset <= allIds.length; offset++) {
        const candidate = allIds[(currIdx + offset) % allIds.length];
        if (!nextPassed.includes(candidate)) {
          nextBidderId = candidate;
          break;
        }
      }

      setMonopolyAuction({
        ...monopolyAuction,
        passedPlayerIds: nextPassed,
        turnBidderId: nextBidderId,
      });
    },
    [monopolyAuction, players, monopolyOwnership, concludeMonopolyAuction]
  );

  const resolveMonopolySpace = async (
    sessionId: number,
    playerList: Player[],
    ownershipMap: Record<number, MonopolyOwnership>,
    potAmount: number,
    activeId: string,
    spaceIndex: number,
    diceSum: number,
    wasDoubles: boolean,
    doublesCount: number,
    forcedCardIndex?: number
  ) => {
    let currPlayers = playerList;
    let currOwnership = ownershipMap;
    let currPot = potAmount;
    const actingIdx = Math.max(0, currPlayers.findIndex((p) => p.id === activeId));
    const active = currPlayers[actingIdx];
    const char = getCharacterById(active.characterId);
    const space = MONOPOLY_SPACES[spaceIndex];

    let event: MoveLogEntry['event'];
    let eventDetail: string | undefined;
    let sentToJail = false;

    const pushLog = (
      ev: MoveLogEntry['event'],
      detail: string | undefined,
      toIdx: number
    ) => {
      setMoveLog((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          playerId: active.id,
          playerName: active.name,
          characterId: active.characterId,
          accentColor: char.accentColor,
          roll: diceSum,
          from: active.position,
          to: toIdx,
          event: ev,
          eventDetail: detail,
        },
        ...prev.slice(0, 8),
      ]);
    };

    if (space.kind === 'go_to_jail') {
      sound.playJail();
      sentToJail = true;
      setTurnStatusText(`Police Officer arresting ${active.name} — walking to Jail!`);
      triggerMonopolyNpc('police', spaceIndex, 'jail', undefined, activeId);
      await sleep(2050);
      if (gameSessionRef.current !== sessionId) return;
      currPlayers = currPlayers.map((p) =>
        p.id === activeId ? { ...p, position: 10, inJail: true, jailTurns: 0 } : p
      );
      setPlayers(currPlayers);
      pushMonopolyTx(`${active.name} sent to Jail`, 'Jail', false);
      setTurnStatusText(`${active.name} sent to Jail!`);
      pushLog('jail', 'Go To Jail', 10);
      await sleep(360);
      if (gameSessionRef.current !== sessionId) return;
      finishMonopolyTurn(currPlayers, currOwnership, false, 0, true, actingIdx);
      return;
    }

    if (space.kind === 'free_parking') {
      if (monopolyFreeParkingPot && currPot > 0) {
        const bonus = currPot;
        currPot = 0;
        currPlayers = currPlayers.map((p) =>
          p.id === activeId ? { ...p, cash: p.cash + bonus } : p
        );
        setFreeParkingPot(0);
        setPlayers(currPlayers);
        sound.playCash();
        triggerMonopolyProp({
          kind: 'cash',
          fromType: 'free_parking',
          toType: 'player',
          toPlayerId: activeId,
          labelText: `+$${bonus}`,
        });
        pushMonopolyTx(`${active.name} · Free Parking`, `+$${bonus}`, true);
        setTurnStatusText(`${active.name} collected $${bonus} Free Parking pot!`);
        pushLog('card', `Free Parking +$${bonus}`, spaceIndex);
        await sleep(500);
      } else {
        setTurnStatusText(`${active.name} rests at Free Parking`);
        pushLog(undefined, 'Free Parking', spaceIndex);
      }
      if (gameSessionRef.current !== sessionId) return;
      finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
      return;
    }

    if (space.kind === 'tax') {
      const tax = space.taxAmount ?? 100;
      sound.playRent();
      triggerMonopolyNpc('tax', spaceIndex, 'tax', `-$${tax}`);
      setTurnStatusText(`Tax Collector collecting $${tax} from ${active.name}...`);
      await sleep(580);
      if (gameSessionRef.current !== sessionId) return;
      const res = applyMonopolyDebt(currPlayers, currOwnership, activeId, tax, null);
      currPlayers = res.players;
      currOwnership = res.ownership;
      if (monopolyFreeParkingPot) {
        currPot += res.paidAmount;
        setFreeParkingPot(currPot);
        if (res.paidAmount > 0) {
          triggerMonopolyProp({
            kind: 'cash',
            fromType: 'player',
            fromPlayerId: activeId,
            toType: 'free_parking',
            labelText: `$${res.paidAmount}`,
          });
        }
      }
      setPlayers(currPlayers);
      setOwnershipSafe(currOwnership);
      pushMonopolyTx(`${active.name} · ${space.name}`, `-$${res.paidAmount}`, false);
      event = res.wentBankrupt ? 'bankrupt' : 'tax';
      eventDetail = res.wentBankrupt
        ? `Bankrupt on ${space.name}!`
        : `Paid $${tax} ${space.name}`;
      setTurnStatusText(`${active.name} · ${eventDetail}`);
      pushLog(event, eventDetail, spaceIndex);
      await sleep(480);
      if (gameSessionRef.current !== sessionId) return;
      finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
      return;
    }

    if (space.kind === 'chance' || space.kind === 'chest') {
      const deck: MonopolyCardDef[] =
        space.kind === 'chance' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
      const card =
        forcedCardIndex !== undefined
          ? deck[forcedCardIndex % deck.length]
          : deck[Math.floor(Math.random() * deck.length)];
      sound.playCardFlip();
      triggerMonopolyProp({
        kind: space.kind === 'chance' ? 'chance_card' : 'chest_card',
        fromType: space.kind === 'chance' ? 'chance_deck' : 'chest_deck',
        toType: 'player',
        toPlayerId: activeId,
        labelText: card.title,
      });
      setMonopolyCardBanner({
        deck: card.deck,
        title: card.title,
        description: card.description,
      });
      setTurnStatusText(`${card.deck}: ${card.title}`);
      await sleep(1350);
      if (gameSessionRef.current !== sessionId) return;

      const eff = card.effect;
      if (eff.type === 'cash') {
        if (eff.amount >= 0) {
          sound.playCash();
          triggerMonopolyNpc('banker', spaceIndex, 'cash', `+$${eff.amount}`);
          pushMonopolyTx(`${active.name} · ${card.title}`, `+$${eff.amount}`, true);
          currPlayers = currPlayers.map((p) =>
            p.id === activeId ? { ...p, cash: p.cash + eff.amount } : p
          );
        } else {
          sound.playRent();
          triggerMonopolyNpc('tax', spaceIndex, 'tax', `-$${Math.abs(eff.amount)}`);
          const res = applyMonopolyDebt(
            currPlayers,
            currOwnership,
            activeId,
            Math.abs(eff.amount),
            null
          );
          currPlayers = res.players;
          currOwnership = res.ownership;
          if (monopolyFreeParkingPot) {
            currPot += res.paidAmount;
            setFreeParkingPot(currPot);
          }
          pushMonopolyTx(`${active.name} · ${card.title}`, `-$${res.paidAmount}`, false);
        }
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
        pushLog('card', `${card.deck}: ${card.title}`, spaceIndex);
        setMonopolyCardBanner(null);
        await sleep(520);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
        return;
      }

      if (eff.type === 'jail_free') {
        sound.playCash();
        triggerMonopolyProp({
          kind: 'jail_free',
          fromType: space.kind === 'chance' ? 'chance_deck' : 'chest_deck',
          toType: 'player',
          toPlayerId: activeId,
          labelText: 'JAIL FREE',
        });
        currPlayers = currPlayers.map((p) =>
          p.id === activeId
            ? { ...p, getOutOfJailCards: p.getOutOfJailCards + 1 }
            : p
        );
        setPlayers(currPlayers);
        pushMonopolyTx(`${active.name} got Jail Free Card`, 'Card', true);
        pushLog('card', 'Got Jail Free Card', spaceIndex);
        setMonopolyCardBanner(null);
        finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
        return;
      }

      if (eff.type === 'go_to_jail') {
        sound.playJail();
        setTurnStatusText(`Police Officer arresting ${active.name} — walking to Jail!`);
        triggerMonopolyNpc('police', spaceIndex, 'jail', undefined, activeId);
        setMonopolyCardBanner(null);
        await sleep(2050);
        if (gameSessionRef.current !== sessionId) return;
        currPlayers = currPlayers.map((p) =>
          p.id === activeId ? { ...p, position: 10, inJail: true, jailTurns: 0 } : p
        );
        setPlayers(currPlayers);
        pushMonopolyTx(`${active.name} sent to Jail`, 'Jail', false);
        pushLog('jail', `${card.deck}: Sent to Jail`, 10);
        await sleep(360);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, false, 0, true, actingIdx);
        return;
      }

      if (eff.type === 'collect_from_all') {
        sound.playCash();
        let gained = 0;
        const others = currPlayers.filter((p) => p.id !== activeId && !p.bankrupt);
        for (const o of others) {
          const res = applyMonopolyDebt(
            currPlayers,
            currOwnership,
            o.id,
            eff.amount,
            activeId
          );
          currPlayers = res.players;
          currOwnership = res.ownership;
          gained += res.paidAmount;
          if (res.paidAmount > 0) {
            triggerMonopolyProp({
              kind: 'cash',
              fromType: 'player',
              fromPlayerId: o.id,
              toType: 'player',
              toPlayerId: activeId,
              labelText: `$${res.paidAmount}`,
            });
          }
        }
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
        pushMonopolyTx(`${active.name} · ${card.title}`, `+$${gained}`, true);
        pushLog('card', `${card.title} (+$${gained})`, spaceIndex);
        setMonopolyCardBanner(null);
        await sleep(450);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
        return;
      }

      if (eff.type === 'pay_each') {
        sound.playRent();
        const others = currPlayers.filter((p) => p.id !== activeId && !p.bankrupt);
        let paidTotal = 0;
        for (const o of others) {
          const res = applyMonopolyDebt(
            currPlayers,
            currOwnership,
            activeId,
            eff.amount,
            o.id
          );
          currPlayers = res.players;
          currOwnership = res.ownership;
          paidTotal += res.paidAmount;
          if (res.paidAmount > 0) {
            triggerMonopolyProp({
              kind: 'cash',
              fromType: 'player',
              fromPlayerId: activeId,
              toType: 'player',
              toPlayerId: o.id,
              labelText: `$${res.paidAmount}`,
            });
          }
        }
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
        pushMonopolyTx(`${active.name} · ${card.title}`, `-$${paidTotal}`, false);
        pushLog('card', card.title, spaceIndex);
        setMonopolyCardBanner(null);
        await sleep(450);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
        return;
      }

      if (eff.type === 'repairs') {
        let totalFee = 0;
        Object.values(currOwnership).forEach((own) => {
          if (own.ownerId === activeId && own.houses > 0) {
            totalFee += own.houses === 5 ? eff.perHotel : own.houses * eff.perHouse;
          }
        });
        if (totalFee > 0) {
          sound.playRent();
          triggerMonopolyNpc('tax', spaceIndex, 'tax', `-$${totalFee}`);
          const res = applyMonopolyDebt(currPlayers, currOwnership, activeId, totalFee, null);
          currPlayers = res.players;
          currOwnership = res.ownership;
          if (monopolyFreeParkingPot) {
            currPot += res.paidAmount;
            setFreeParkingPot(currPot);
          }
          pushMonopolyTx(`${active.name} · Property Repairs`, `-$${res.paidAmount}`, false);
        }
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
        pushLog('card', `${card.title} (-$${totalFee})`, spaceIndex);
        setMonopolyCardBanner(null);
        if (totalFee > 0) await sleep(580);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
        return;
      }

      // Movement cards
      let dest = spaceIndex;
      let passedGo = false;
      if (eff.type === 'move') {
        dest = eff.target;
        passedGo = Boolean(eff.collectGo) && dest <= spaceIndex && dest !== spaceIndex;
        if (dest === 0) passedGo = true;
      } else if (eff.type === 'move_rel') {
        dest = (spaceIndex + eff.steps + 40) % 40;
      } else if (eff.type === 'nearest_railroad') {
        const rrs = [5, 15, 25, 35];
        dest = rrs.find((r) => r > spaceIndex) ?? rrs[0];
        passedGo = dest < spaceIndex;
      }

      if (passedGo) {
        sound.playCash();
        triggerMonopolyProp({
          kind: 'cash',
          fromType: 'bank',
          toType: 'player',
          toPlayerId: activeId,
          labelText: '+$200',
        });
        pushMonopolyTx(`${active.name} passed GO`, '+$200', true);
        currPlayers = currPlayers.map((p) =>
          p.id === activeId ? { ...p, cash: p.cash + 200 } : p
        );
      }
      currPlayers = currPlayers.map((p) =>
        p.id === activeId ? { ...p, position: dest } : p
      );
      setPlayers(currPlayers);
      setMonopolyCardBanner(null);
      await sleep(360);
      if (gameSessionRef.current !== sessionId) return;
      await resolveMonopolySpace(
        sessionId,
        currPlayers,
        currOwnership,
        currPot,
        activeId,
        dest,
        diceSum,
        wasDoubles,
        doublesCount,
        forcedCardIndex
      );
      return;
    }

    if (
      space.kind === 'property' ||
      space.kind === 'railroad' ||
      space.kind === 'utility'
    ) {
      const own = currOwnership[spaceIndex];
      if (!own) {
        const price = space.price ?? 0;
        const freshPlayer = currPlayers.find((p) => p.id === activeId)!;
        if (freshPlayer.cash >= price) {
          if (freshPlayer.isBot) {
            // Smart Bot purchase heuristic
            const completesSet =
              space.colorGroup !== undefined &&
              MONOPOLY_SPACES.filter(
                (s) => s.colorGroup === space.colorGroup && s.index !== spaceIndex
              ).every((s) => currOwnership[s.index]?.ownerId === activeId);
            if (completesSet || freshPlayer.cash >= price + 90) {
              sound.playCash();
              triggerMonopolyNpc('banker', spaceIndex, 'buy');
              triggerMonopolyProp({
                kind: 'deed_card',
                fromType: 'player',
                fromPlayerId: activeId,
                toType: 'tile',
                toSpaceIndex: spaceIndex,
                accentColor: space.colorGroup
                  ? MONOPOLY_GROUP_COLORS[space.colorGroup]
                  : '#2F6B4F',
                labelText: space.shortName,
              });
              currPlayers = currPlayers.map((p) =>
                p.id === activeId ? { ...p, cash: p.cash - price } : p
              );
              currOwnership = {
                ...currOwnership,
                [spaceIndex]: { ownerId: activeId, houses: 0, mortgaged: false },
              };
              setPlayers(currPlayers);
              setOwnershipSafe(currOwnership);
              pushMonopolyTx(`${active.name} bought ${space.shortName}`, `-$${price}`, false);
              setTurnStatusText(`${active.name} bought ${space.name} ($${price})`);
              pushLog('buy', `Bought ${space.shortName} ($${price})`, spaceIndex);
              await sleep(600);
              if (gameSessionRef.current !== sessionId) return;
              finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
              return;
            } else {
              setTurnStatusText(`${active.name} passed ${space.name} — starting Auction!`);
              pushLog(undefined, `Passed ${space.shortName} → Auction`, spaceIndex);
              await sleep(360);
              if (gameSessionRef.current !== sessionId) return;
              startMonopolyAuction(
                spaceIndex,
                currPlayers,
                currOwnership,
                actingIdx,
                wasDoubles,
                doublesCount,
                false
              );
              return;
            }
          }

          // Human player: offer Buy option while keeping dice ready (rolling auto-skips to Auction)
          setTurnStatusText(`Landed on ${space.name} ($${price}) — Buy or roll to auction`);
          setMonopolyPendingBuy({
            playerId: activeId,
            spaceIndex,
            wasDoubles,
            doublesCount,
          });
          setIsAnimatingTurn(false);
          return;
        } else {
          setTurnStatusText(`${active.name} can't afford ${space.name} — starting Auction!`);
          pushLog(undefined, `Auctioning ${space.shortName}`, spaceIndex);
          await sleep(420);
          if (gameSessionRef.current !== sessionId) return;
          startMonopolyAuction(
            spaceIndex,
            currPlayers,
            currOwnership,
            actingIdx,
            wasDoubles,
            doublesCount,
            false
          );
          return;
        }
      }

      if (own.ownerId !== activeId && !own.mortgaged) {
        const owner = currPlayers.find((p) => p.id === own.ownerId);
        if (owner && !owner.bankrupt) {
          const rent = calculateMonopolyRent(spaceIndex, currOwnership, diceSum);
          sound.playRent();
          const res = applyMonopolyDebt(
            currPlayers,
            currOwnership,
            activeId,
            rent,
            owner.id
          );
          currPlayers = res.players;
          currOwnership = res.ownership;
          setPlayers(currPlayers);
          setOwnershipSafe(currOwnership);
          if (res.paidAmount > 0) {
            triggerMonopolyProp({
              kind: 'cash',
              fromType: 'player',
              fromPlayerId: activeId,
              toType: 'player',
              toPlayerId: owner.id,
              labelText: `$${res.paidAmount}`,
            });
          }
          pushMonopolyTx(
            `${active.name} paid rent → ${owner.name}`,
            `-$${res.paidAmount}`,
            false
          );
          event = res.wentBankrupt ? 'bankrupt' : 'rent';
          eventDetail = res.wentBankrupt
            ? `Bankrupt paying ${owner.name}!`
            : `Paid $${rent} rent to ${owner.name}`;
          setTurnStatusText(`${active.name} · ${eventDetail}`);
          pushLog(event, eventDetail, spaceIndex);
          await sleep(580);
          if (gameSessionRef.current !== sessionId) return;
          finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
          return;
        }
      }
    }

    setTurnStatusText(`${active.name} landed on ${space.name}`);
    pushLog(undefined, space.name, spaceIndex);
    if (gameSessionRef.current !== sessionId) return;
    finishMonopolyTurn(currPlayers, currOwnership, wasDoubles, doublesCount, false, actingIdx);
  };

  const executeMonopolyRoll = useCallback(async (
    forcedD1?: number,
    forcedD2?: number,
    forcedCardIndex?: number
  ) => {
    if (
      phase !== 'PLAYING' ||
      isRolling ||
      isAnimatingTurn ||
      winner ||
      monopolyAuction ||
      monopolyTradeOpen
    ) {
      return;
    }

    if (monopolyPendingBuy) {
      const pendingBuyer = players.find((p) => p.id === monopolyPendingBuy.playerId);
      const pendingSpace = MONOPOLY_SPACES[monopolyPendingBuy.spaceIndex];
      if (pendingBuyer && pendingSpace) {
        const bChar = getCharacterById(pendingBuyer.characterId);
        setMoveLog((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            playerId: pendingBuyer.id,
            playerName: pendingBuyer.name,
            characterId: pendingBuyer.characterId,
            accentColor: bChar.accentColor,
            roll: diceValue + secondDiceValue,
            from: pendingBuyer.position,
            to: monopolyPendingBuy.spaceIndex,
            eventDetail: `Declined ${pendingSpace.shortName} → Auction`,
          },
          ...prev.slice(0, 8),
        ]);
      }
      const pendingSnap = monopolyPendingBuy;
      setMonopolyPendingBuy(null);
      startMonopolyAuction(
        pendingSnap.spaceIndex,
        players,
        monopolyOwnership,
        currentPlayerIndex,
        pendingSnap.wasDoubles,
        pendingSnap.doublesCount,
        true
      );
      return;
    }

    const targetIdx = currentPlayerIndex;
    const activePlayer = players[targetIdx];
    if (!activePlayer || activePlayer.bankrupt) return;

    const sessionId = gameSessionRef.current;
    let currPlayers = [...players];
    let currOwnership = { ...monopolyOwnership };

    // Bot pre-turn: automatically upgrade owned monopoly sets if wealthy!
    if (activePlayer.isBot) {
      let botCash = activePlayer.cash;
      for (const sp of MONOPOLY_SPACES) {
        if (
          sp.kind === 'property' &&
          sp.houseCost &&
          botCash >= sp.houseCost + 220 &&
          canBuildHouseOnSpace(activePlayer.id, botCash, sp.index, currOwnership)
        ) {
          botCash -= sp.houseCost;
          currOwnership = {
            ...currOwnership,
            [sp.index]: {
              ...currOwnership[sp.index],
              houses: currOwnership[sp.index].houses + 1,
            },
          };
          sound.playBuildHouse();
        }
      }
      if (botCash !== activePlayer.cash) {
        currPlayers = currPlayers.map((p) =>
          p.id === activePlayer.id ? { ...p, cash: botCash } : p
        );
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
      }

      // Bot Jail logic
      if (activePlayer.inJail) {
        if (activePlayer.getOutOfJailCards > 0) {
          currPlayers = currPlayers.map((p) =>
            p.id === activePlayer.id
              ? { ...p, inJail: false, jailTurns: 0, getOutOfJailCards: p.getOutOfJailCards - 1 }
              : p
          );
          setPlayers(currPlayers);
        } else if (activePlayer.cash >= 280 && activePlayer.jailTurns >= 1) {
          currPlayers = currPlayers.map((p) =>
            p.id === activePlayer.id
              ? { ...p, inJail: false, jailTurns: 0, cash: p.cash - 50 }
              : p
          );
          setPlayers(currPlayers);
        }
      }
    }

    const activeSnapshot = currPlayers[targetIdx];
    setIsAnimatingTurn(true);
    setIsRolling(true);
    setMonopolyCardBanner(null);
    setTurnStatusText(`${activeSnapshot.name} is rolling 2 dice...`);
    sound.playDiceRoll();

    for (let i = 0; i < 6; i++) {
      if (gameSessionRef.current !== sessionId) return;
      setDiceValue(Math.floor(Math.random() * 6) + 1);
      setSecondDiceValue(Math.floor(Math.random() * 6) + 1);
      await sleep(75);
    }

    if (gameSessionRef.current !== sessionId) return;
    const d1 = forcedD1 ?? Math.floor(Math.random() * 6) + 1;
    const d2 = forcedD2 ?? Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const isDoubles = d1 === d2;
    setDiceValue(d1);
    setSecondDiceValue(d2);
    setIsRolling(false);
    sound.playDiceLand(Math.min(6, Math.max(1, Math.ceil(total / 2))));

    await sleep(300);
    if (gameSessionRef.current !== sessionId) return;

    currPlayers = currPlayers.map((p) =>
      p.id === activeSnapshot.id ? { ...p, turnsTaken: p.turnsTaken + 1 } : p
    );
    setPlayers(currPlayers);

    // Jail resolution
    if (activeSnapshot.inJail) {
      if (isDoubles) {
        sound.playCash();
        setTurnStatusText(`${activeSnapshot.name} rolled doubles (${d1}+${d2}) & escaped Jail!`);
        currPlayers = currPlayers.map((p) =>
          p.id === activeSnapshot.id ? { ...p, inJail: false, jailTurns: 0 } : p
        );
        setPlayers(currPlayers);
        await sleep(320);
      } else if (activeSnapshot.jailTurns >= 2) {
        sound.playRent();
        const res = applyMonopolyDebt(
          currPlayers,
          currOwnership,
          activeSnapshot.id,
          50,
          null
        );
        currPlayers = res.players.map((p) =>
          p.id === activeSnapshot.id ? { ...p, inJail: false, jailTurns: 0 } : p
        );
        currOwnership = res.ownership;
        setPlayers(currPlayers);
        setOwnershipSafe(currOwnership);
        if (res.wentBankrupt) {
          finishMonopolyTurn(currPlayers, currOwnership, false, 0, false, targetIdx);
          return;
        }
        setTurnStatusText(`${activeSnapshot.name} paid $50 bail after 3 turns`);
        await sleep(320);
      } else {
        currPlayers = currPlayers.map((p) =>
          p.id === activeSnapshot.id ? { ...p, jailTurns: p.jailTurns + 1 } : p
        );
        setPlayers(currPlayers);
        setTurnStatusText(
          `${activeSnapshot.name} rolled ${d1}+${d2} · stays in Jail (${activeSnapshot.jailTurns + 1}/3)`
        );
        await sleep(420);
        if (gameSessionRef.current !== sessionId) return;
        finishMonopolyTurn(currPlayers, currOwnership, false, 0, false, targetIdx);
        return;
      }
    }

    const nextDoublesCount =
      !activeSnapshot.inJail && isDoubles ? consecutiveDoublesRef.current + 1 : 0;
    consecutiveDoublesRef.current = nextDoublesCount;

    if (nextDoublesCount >= 3) {
      sound.playJail();
      triggerMonopolyNpc('police', activeSnapshot.position, 'jail', undefined, activeSnapshot.id);
      setTurnStatusText(`${activeSnapshot.name} rolled 3 doubles — Police walking them to Jail!`);
      await sleep(2050);
      if (gameSessionRef.current !== sessionId) return;
      currPlayers = currPlayers.map((p) =>
        p.id === activeSnapshot.id
          ? { ...p, position: 10, inJail: true, jailTurns: 0 }
          : p
      );
      setPlayers(currPlayers);
      pushMonopolyTx(`${activeSnapshot.name} 3 doubles · Jail`, 'Jail', false);
      setTurnStatusText(`${activeSnapshot.name} sent to Jail!`);
      await sleep(360);
      if (gameSessionRef.current !== sessionId) return;
      finishMonopolyTurn(currPlayers, currOwnership, false, 0, true, targetIdx);
      return;
    }

    // Step-by-step hop around the perimeter
    let pos = activeSnapshot.position;
    setTurnStatusText(
      `Rolled ${d1} + ${d2} = ${total}${isDoubles ? ' (Doubles!)' : ''}`
    );

    for (let step = 1; step <= total; step++) {
      if (gameSessionRef.current !== sessionId) return;
      pos = (pos + 1) % 40;
      sound.playHop(step - 1);
      if (pos === 0) {
        sound.playCash();
        triggerMonopolyNpc('banker', 0, 'cash', '+$200');
        pushMonopolyTx(`${activeSnapshot.name} passed GO`, '+$200', true);
        currPlayers = currPlayers.map((p) =>
          p.id === activeSnapshot.id ? { ...p, position: pos, cash: p.cash + 200 } : p
        );
      } else {
        currPlayers = currPlayers.map((p) =>
          p.id === activeSnapshot.id ? { ...p, position: pos } : p
        );
      }
      setPlayers(currPlayers);
      await sleep(115);
    }

    if (gameSessionRef.current !== sessionId) return;

    await resolveMonopolySpace(
      sessionId,
      currPlayers,
      currOwnership,
      freeParkingPot,
      activeSnapshot.id,
      pos,
      total,
      !activeSnapshot.inJail && isDoubles,
      nextDoublesCount,
      forcedCardIndex
    );
  }, [
    phase,
    isRolling,
    isAnimatingTurn,
    winner,
    monopolyAuction,
    monopolyTradeOpen,
    monopolyPendingBuy,
    players,
    currentPlayerIndex,
    monopolyOwnership,
    freeParkingPot,
    diceValue,
    secondDiceValue,
    finishMonopolyTurn,
    startMonopolyAuction,
    triggerMonopolyNpc,
    pushMonopolyTx,
  ]);

  const handleMonopolyBuy = () => {
    if (!monopolyPendingBuy) return;
    const { playerId, spaceIndex, wasDoubles, doublesCount } = monopolyPendingBuy;
    const space = MONOPOLY_SPACES[spaceIndex];
    const buyer = players.find((p) => p.id === playerId);
    if (!buyer || !space || space.price === undefined || buyer.cash < space.price) return;

    setMonopolyPendingBuy(null);
    const char = getCharacterById(buyer.characterId);
    sound.playCash();
    triggerMonopolyNpc('banker', spaceIndex, 'buy');
    triggerMonopolyProp({
      kind: 'deed_card',
      fromType: 'player',
      fromPlayerId: playerId,
      toType: 'tile',
      toSpaceIndex: spaceIndex,
      accentColor: space.colorGroup
        ? MONOPOLY_GROUP_COLORS[space.colorGroup]
        : '#2F6B4F',
      labelText: space.shortName,
    });
    pushMonopolyTx(`${buyer.name} bought ${space.shortName}`, `-$${space.price}`, false);

    const nextPlayers = players.map((p) =>
      p.id === playerId ? { ...p, cash: p.cash - space.price! } : p
    );
    const nextOwnership = {
      ...monopolyOwnership,
      [spaceIndex]: { ownerId: playerId, houses: 0, mortgaged: false },
    };
    setPlayers(nextPlayers);
    setOwnershipSafe(nextOwnership);
    setMoveLog((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        playerId: buyer.id,
        playerName: buyer.name,
        characterId: buyer.characterId,
        accentColor: char.accentColor,
        roll: diceValue + secondDiceValue,
        from: buyer.position,
        to: spaceIndex,
        event: 'buy',
        eventDetail: `Bought ${space.shortName} ($${space.price})`,
      },
      ...prev.slice(0, 8),
    ]);
    setTurnStatusText(`${buyer.name} bought ${space.name}!`);

    finishMonopolyTurn(nextPlayers, nextOwnership, wasDoubles, doublesCount, false);
  };

  const handleMonopolyPayBail = () => {
    const active = players[currentPlayerIndex];
    if (!active || !active.inJail || active.cash < 50 || isAnimatingTurn) return;
    sound.playCash();
    triggerMonopolyProp({
      kind: 'cash',
      fromType: 'player',
      fromPlayerId: active.id,
      toType: 'bank',
      labelText: '$50',
    });
    pushMonopolyTx(`${active.name} paid Jail bail`, '-$50', false);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === active.id
          ? { ...p, cash: p.cash - 50, inJail: false, jailTurns: 0 }
          : p
      )
    );
    setTurnStatusText(`${active.name} paid $50 bail — roll to move!`);
  };

  const handleMonopolyUseJailCard = () => {
    const active = players[currentPlayerIndex];
    if (!active || !active.inJail || active.getOutOfJailCards <= 0 || isAnimatingTurn) {
      return;
    }
    sound.playCash();
    triggerMonopolyProp({
      kind: 'jail_free',
      fromType: 'player',
      fromPlayerId: active.id,
      toType: 'chance_deck',
      labelText: 'JAIL FREE',
    });
    pushMonopolyTx(`${active.name} used Jail Free card`, 'Free', true);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === active.id
          ? {
              ...p,
              inJail: false,
              jailTurns: 0,
              getOutOfJailCards: p.getOutOfJailCards - 1,
            }
          : p
      )
    );
    setTurnStatusText(`${active.name} used Get Out of Jail Free — roll to move!`);
  };

  const handleMonopolyBuildHouse = (spaceIndex: number) => {
    const active = players[currentPlayerIndex];
    if (!active || isAnimatingTurn) return;
    const sp = MONOPOLY_SPACES[spaceIndex];
    if (
      !sp.houseCost ||
      !canBuildHouseOnSpace(active.id, active.cash, spaceIndex, monopolyOwnership)
    ) {
      return;
    }
    sound.playBuildHouse();
    triggerMonopolyNpc('banker', spaceIndex, 'buy');
    pushMonopolyTx(`${active.name} built on ${sp.shortName}`, `-$${sp.houseCost}`, false);
    setPlayers((prev) =>
      prev.map((p) => (p.id === active.id ? { ...p, cash: p.cash - sp.houseCost! } : p))
    );
    setMonopolyOwnership((prev) => ({
      ...prev,
      [spaceIndex]: {
        ...prev[spaceIndex],
        houses: prev[spaceIndex].houses + 1,
      },
    }));
  };

  const handleMonopolySellHouse = (spaceIndex: number) => {
    const active = players[currentPlayerIndex];
    if (!active || isAnimatingTurn) return;
    const sp = MONOPOLY_SPACES[spaceIndex];
    if (!canSellHouseOnSpace(active.id, spaceIndex, monopolyOwnership)) {
      return;
    }
    const outcome = getHouseSellOutcome(spaceIndex, monopolyOwnership);
    sound.playCash();
    triggerMonopolyNpc('banker', spaceIndex, 'cash', `+$${outcome.refund}`);
    triggerMonopolyProp({
      kind: 'cash',
      fromType: 'bank',
      toType: 'player',
      toPlayerId: active.id,
      labelText: `+$${outcome.refund}`,
    });
    pushMonopolyTx(
      `${active.name} sold building on ${sp.shortName}`,
      `+$${outcome.refund}`,
      true
    );
    setPlayers((prev) =>
      prev.map((p) => (p.id === active.id ? { ...p, cash: p.cash + outcome.refund } : p))
    );
    setMonopolyOwnership((prev) => ({
      ...prev,
      [spaceIndex]: {
        ...prev[spaceIndex],
        houses: outcome.nextHouses,
      },
    }));
  };

  const handleMonopolyToggleMortgage = (spaceIndex: number) => {
    const active = players[currentPlayerIndex];
    if (!active || isAnimatingTurn) return;
    const own = monopolyOwnership[spaceIndex];
    const sp = MONOPOLY_SPACES[spaceIndex];
    if (!own || own.ownerId !== active.id || own.houses > 0 || !sp.mortgageValue) {
      return;
    }
    if (!own.mortgaged) {
      if (!canMortgageSpace(active.id, spaceIndex, monopolyOwnership)) return;
      sound.playCash();
      triggerMonopolyNpc('banker', spaceIndex, 'mortgage');
      triggerMonopolyProp({
        kind: 'cash',
        fromType: 'bank',
        toType: 'player',
        toPlayerId: active.id,
        labelText: `+$${sp.mortgageValue}`,
      });
      pushMonopolyTx(`${active.name} mortgaged ${sp.shortName}`, `+$${sp.mortgageValue}`, true);
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === active.id ? { ...p, cash: p.cash + sp.mortgageValue! } : p
        )
      );
      setOwnershipSafe({
        ...monopolyOwnership,
        [spaceIndex]: { ...own, mortgaged: true },
      });
    } else {
      const redeemCost = getUnmortgageCost(sp);
      if (active.cash < redeemCost) return;
      sound.playRent();
      triggerMonopolyNpc('banker', spaceIndex, 'unmortgage');
      triggerMonopolyProp({
        kind: 'cash',
        fromType: 'player',
        fromPlayerId: active.id,
        toType: 'bank',
        labelText: `$${redeemCost}`,
      });
      pushMonopolyTx(`${active.name} unmortgaged ${sp.shortName}`, `-$${redeemCost}`, false);
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === active.id ? { ...p, cash: p.cash - redeemCost } : p
        )
      );
      setOwnershipSafe({
        ...monopolyOwnership,
        [spaceIndex]: { ...own, mortgaged: false },
      });
    }
  };

  const handleMonopolyAcceptTrade = (offer: MonopolyTradeOffer) => {
    const initiator = players.find((p) => p.id === offer.fromPlayerId);
    const partner = players.find((p) => p.id === offer.toPlayerId);
    if (!initiator || !partner) return;

    const initiatorMortgageFee = offer.requestSpaces.reduce((sum, idx) => {
      const sp = MONOPOLY_SPACES[idx];
      return (
        sum +
        (monopolyOwnership[idx]?.mortgaged && sp ? getMortgageTransferFee(sp) : 0)
      );
    }, 0);
    const partnerMortgageFee = offer.offerSpaces.reduce((sum, idx) => {
      const sp = MONOPOLY_SPACES[idx];
      return (
        sum +
        (monopolyOwnership[idx]?.mortgaged && sp ? getMortgageTransferFee(sp) : 0)
      );
    }, 0);

    const nextPlayers = players.map((p) => {
      if (p.id === initiator.id) {
        return {
          ...p,
          cash: p.cash - offer.offerCash + offer.requestCash - initiatorMortgageFee,
          getOutOfJailCards:
            p.getOutOfJailCards - offer.offerJailCards + offer.requestJailCards,
        };
      }
      if (p.id === partner.id) {
        return {
          ...p,
          cash: p.cash + offer.offerCash - offer.requestCash - partnerMortgageFee,
          getOutOfJailCards:
            p.getOutOfJailCards + offer.offerJailCards - offer.requestJailCards,
        };
      }
      return p;
    });

    const nextOwnership = { ...monopolyOwnership };
    offer.offerSpaces.forEach((idx) => {
      if (nextOwnership[idx]) {
        nextOwnership[idx] = { ...nextOwnership[idx], ownerId: partner.id };
      }
      const sp = MONOPOLY_SPACES[idx];
      triggerMonopolyProp({
        kind: 'deed_card',
        fromType: 'player',
        fromPlayerId: initiator.id,
        toType: 'player',
        toPlayerId: partner.id,
        accentColor: sp?.colorGroup
          ? MONOPOLY_GROUP_COLORS[sp.colorGroup]
          : '#2F6B4F',
        labelText: sp?.shortName ?? 'Deed',
      });
    });
    offer.requestSpaces.forEach((idx) => {
      if (nextOwnership[idx]) {
        nextOwnership[idx] = { ...nextOwnership[idx], ownerId: initiator.id };
      }
      const sp = MONOPOLY_SPACES[idx];
      triggerMonopolyProp({
        kind: 'deed_card',
        fromType: 'player',
        fromPlayerId: partner.id,
        toType: 'player',
        toPlayerId: initiator.id,
        accentColor: sp?.colorGroup
          ? MONOPOLY_GROUP_COLORS[sp.colorGroup]
          : '#2F6B4F',
        labelText: sp?.shortName ?? 'Deed',
      });
    });

    if (offer.offerCash > 0) {
      triggerMonopolyProp({
        kind: 'cash',
        fromType: 'player',
        fromPlayerId: initiator.id,
        toType: 'player',
        toPlayerId: partner.id,
        labelText: `$${offer.offerCash}`,
      });
    }
    if (offer.requestCash > 0) {
      triggerMonopolyProp({
        kind: 'cash',
        fromType: 'player',
        fromPlayerId: partner.id,
        toType: 'player',
        toPlayerId: initiator.id,
        labelText: `$${offer.requestCash}`,
      });
    }

    setPlayers(nextPlayers);
    setOwnershipSafe(nextOwnership);
    setMonopolyTradeOpen(false);
    pushMonopolyTx(
      `Trade complete · ${initiator.name} ↔ ${partner.name}`,
      'Deal',
      true
    );
    setTurnStatusText(`${initiator.name} traded with ${partner.name}!`);
    const iChar = getCharacterById(initiator.characterId);
    setMoveLog((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        playerId: initiator.id,
        playerName: initiator.name,
        characterId: initiator.characterId,
        accentColor: iChar.accentColor,
        roll: diceValue + secondDiceValue,
        from: initiator.position,
        to: initiator.position,
        event: 'trade',
        eventDetail: `Traded with ${partner.name}`,
      },
      ...prev.slice(0, 8),
    ]);
  };

  // =========================================================================
  // LUDO ENGINE
  // =========================================================================
  const executeLudoTokenMove = useCallback(
    async (
      tokenIndex: number,
      rollOverride?: number,
      playersOverride?: Player[]
    ) => {
      const roll = rollOverride ?? ludoPendingRoll;
      const list = playersOverride ?? players;
      const activePlayer = list[currentPlayerIndex];
      if (!activePlayer || roll === null) return;

      const sessionId = gameSessionRef.current;
      setLudoPendingRoll(null);
      setLudoSelectableTokens([]);
      setIsAnimatingTurn(true);

      const startStep = activePlayer.ludoTokens[tokenIndex];
      const targetStep = startStep === -1 ? 0 : startStep + roll;
      let currPlayers = list.map((p) => ({
        ...p,
        ludoTokens: [...p.ludoTokens],
      }));

      if (startStep === -1) {
        sound.playHop(0);
        currPlayers = currPlayers.map((p) => {
          if (p.id !== activePlayer.id) return p;
          const nextToks = [...p.ludoTokens];
          nextToks[tokenIndex] = 0;
          return { ...p, ludoTokens: nextToks };
        });
        setPlayers(currPlayers);
        setTurnStatusText(`${activePlayer.name} deployed Token #${tokenIndex + 1}!`);
        await sleep(220);
      } else {
        setTurnStatusText(
          `${activePlayer.name} moving Token #${tokenIndex + 1} (+${roll})`
        );
        for (let st = startStep + 1; st <= targetStep; st++) {
          if (gameSessionRef.current !== sessionId) return;
          sound.playHop(st - startStep - 1);
          currPlayers = currPlayers.map((p) => {
            if (p.id !== activePlayer.id) return p;
            const nextToks = [...p.ludoTokens];
            nextToks[tokenIndex] = st;
            return { ...p, ludoTokens: nextToks };
          });
          setPlayers(currPlayers);
          await sleep(135);
        }
      }

      if (gameSessionRef.current !== sessionId) return;

      // Capture Check on outer track (0..50)
      let capturedVictimName: string | null = null;
      const activeColor = activePlayer.ludoColor ?? 'red';
      const landedGlobal = getLudoGlobalOuterIndex(activeColor, targetStep);

      if (
        landedGlobal !== null &&
        !LUDO_SAFE_GLOBAL_INDICES.has(landedGlobal)
      ) {
        currPlayers = currPlayers.map((p) => {
          if (p.id === activePlayer.id || p.finishRank) return p;
          const pColor = p.ludoColor ?? 'red';
          const nextToks = p.ludoTokens.map((tStep) => {
            const gIdx = getLudoGlobalOuterIndex(pColor, tStep);
            if (gIdx === landedGlobal) {
              capturedVictimName = p.name;
              return -1;
            }
            return tStep;
          });
          return { ...p, ludoTokens: nextToks };
        });
      }

      if (capturedVictimName) {
        sound.playCapture();
        currPlayers = currPlayers.map((p) =>
          p.id === activePlayer.id
            ? { ...p, ludoCaptures: p.ludoCaptures + 1 }
            : p
        );
        setPlayers(currPlayers);
        await sleep(240);
      }

      const reachedHome = targetStep === 56;
      if (reachedHome) {
        sound.playTokenHome();
        currPlayers = currPlayers.map((p) =>
          p.id === activePlayer.id
            ? { ...p, ludoHomeCount: p.ludoHomeCount + 1 }
            : p
        );
        setPlayers(currPlayers);
      }

      const updatedActive = currPlayers.find((p) => p.id === activePlayer.id)!;
      const allHome = updatedActive.ludoHomeCount >= updatedActive.ludoTokens.length;
      const char = getCharacterById(activePlayer.characterId);

      const alreadyFinishedCount = currPlayers.filter(
        (p) => p.finishRank !== undefined
      ).length;
      const assignedRank = allHome ? alreadyFinishedCount + 1 : undefined;
      const remainingUnfinished = allHome
        ? currPlayers.filter((p) => p.id !== activePlayer.id && !p.finishRank)
        : [];
      const matchEndsNow = allHome && remainingUnfinished.length <= 1;

      const event: MoveLogEntry['event'] = allHome
        ? 'win'
        : capturedVictimName
          ? 'capture'
          : reachedHome
            ? 'home'
            : roll === 6
              ? 'bonus'
              : undefined;

      const eventDetail = allHome
        ? `Finished ${formatOrdinal(assignedRank!)}!`
        : capturedVictimName
          ? `Captured ${capturedVictimName}! (+Bonus Roll)`
          : reachedHome
            ? 'Token reached Home! (+Bonus Roll)'
            : roll === 6
              ? 'Rolled 6 · Bonus turn'
              : undefined;

      setMoveLog((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          playerId: activePlayer.id,
          playerName: activePlayer.name,
          characterId: activePlayer.characterId,
          accentColor: char.accentColor,
          roll,
          from: startStep,
          to: targetStep,
          event,
          eventDetail,
        },
        ...prev.slice(0, 8),
      ]);

      if (allHome && assignedRank) {
        const finalized = currPlayers.map((p) => {
          if (p.id === activePlayer.id) return { ...p, finishRank: assignedRank };
          if (matchEndsNow && !p.finishRank) {
            return { ...p, finishRank: currPlayers.length };
          }
          return p;
        });
        setPlayers(finalized);

        if (matchEndsNow) {
          sound.playVictory();
          const champion =
            finalized.find((p) => p.finishRank === 1) ?? finalized[0];
          setWinner(champion);
          setPhase('GAME_OVER');
          setTurnStatusText(`${champion.name} wins 1st Place!`);
          setIsAnimatingTurn(false);
          return;
        }

        sound.playFinishRank();
        consecutiveSixesRef.current = 0;
        const nextIdx = getNextUnfinishedIndex(finalized, currentPlayerIndex);
        setCurrentPlayerIndex(nextIdx);
        setTurnStatusText(
          `${activePlayer.name} finished ${formatOrdinal(assignedRank)}! ${finalized[nextIdx].name}'s turn`
        );
        setIsAnimatingTurn(false);
        return;
      }

      const getsBonus = roll === 6 || Boolean(capturedVictimName) || reachedHome;
      if (getsBonus) {
        sound.playBonusSix();
        setTurnStatusText(
          capturedVictimName
            ? `${activePlayer.name} captured ${capturedVictimName} — roll again!`
            : reachedHome
              ? `${activePlayer.name} scored Home — roll again!`
              : `${activePlayer.name} rolled 6 — roll again!`
        );
        setIsAnimatingTurn(false);
        return;
      }

      consecutiveSixesRef.current = 0;
      const nextIdx = getNextUnfinishedIndex(currPlayers, currentPlayerIndex);
      setCurrentPlayerIndex(nextIdx);
      setTurnStatusText(`${currPlayers[nextIdx].name}'s turn to roll`);
      setIsAnimatingTurn(false);
    },
    [ludoPendingRoll, players, currentPlayerIndex]
  );

  const pickSmartLudoTokenForBot = (
    bot: Player,
    allPlayers: Player[],
    roll: number,
    legal: number[]
  ): number => {
    const botColor = bot.ludoColor ?? 'red';
    let bestToken = legal[0];
    let bestScore = -999;

    for (const tIdx of legal) {
      const step = bot.ludoTokens[tIdx];
      const nextStep = step === -1 ? 0 : step + roll;
      let score = 0;
      if (nextStep === 56) score += 200; // Home!
      if (step === -1 && roll === 6) score += 120; // Deploy from yard
      if (nextStep >= 51 && nextStep <= 55) score += 80; // Entering safe home lane

      const globalLand = getLudoGlobalOuterIndex(botColor, nextStep);
      if (globalLand !== null) {
        if (LUDO_SAFE_GLOBAL_INDICES.has(globalLand)) score += 45;
        else {
          const canCapture = allPlayers.some(
            (op) =>
              op.id !== bot.id &&
              !op.finishRank &&
              op.ludoTokens.some(
                (oStep) =>
                  getLudoGlobalOuterIndex(op.ludoColor ?? 'red', oStep) === globalLand
              )
          );
          if (canCapture) score += 160;
        }
      }
      score += nextStep * 0.4;
      if (score > bestScore) {
        bestScore = score;
        bestToken = tIdx;
      }
    }
    return bestToken;
  };

  const executeLudoRoll = useCallback(async (forcedRoll?: number) => {
    if (
      phase !== 'PLAYING' ||
      isRolling ||
      isAnimatingTurn ||
      winner ||
      ludoPendingRoll !== null
    ) {
      return;
    }
    const activePlayer = players[currentPlayerIndex];
    if (!activePlayer || activePlayer.finishRank) return;

    const sessionId = gameSessionRef.current;
    setIsAnimatingTurn(true);
    setIsRolling(true);
    setTurnStatusText(`${activePlayer.name} is rolling...`);
    sound.playDiceRoll();

    for (let i = 0; i < 6; i++) {
      if (gameSessionRef.current !== sessionId) return;
      setDiceValue(Math.floor(Math.random() * 6) + 1);
      await sleep(75);
    }

    if (gameSessionRef.current !== sessionId) return;
    const roll = forcedRoll ?? Math.floor(Math.random() * 6) + 1;
    setDiceValue(roll);
    setIsRolling(false);
    sound.playDiceLand(roll);

    await sleep(280);
    if (gameSessionRef.current !== sessionId) return;

    const nextSixStreak = roll === 6 ? consecutiveSixesRef.current + 1 : 0;
    consecutiveSixesRef.current = nextSixStreak;

    const updatedPlayers = players.map((p, idx) =>
      idx === currentPlayerIndex
        ? {
            ...p,
            turnsTaken: p.turnsTaken + 1,
            sixesRolled: p.sixesRolled + (roll === 6 ? 1 : 0),
          }
        : p
    );
    setPlayers(updatedPlayers);

    if (nextSixStreak >= 3) {
      sound.playBounce();
      consecutiveSixesRef.current = 0;
      const nextIdx = getNextUnfinishedIndex(updatedPlayers, currentPlayerIndex);
      setCurrentPlayerIndex(nextIdx);
      setTurnStatusText(
        `${activePlayer.name} rolled three 6s — turn skipped! ${updatedPlayers[nextIdx].name}'s turn`
      );
      setIsAnimatingTurn(false);
      return;
    }

    const updatedActive = updatedPlayers[currentPlayerIndex];
    const legal = getLegalLudoTokenMoves(updatedActive.ludoTokens, roll);

    if (legal.length === 0) {
      sound.playBounce();
      consecutiveSixesRef.current = 0;
      const nextIdx = getNextUnfinishedIndex(updatedPlayers, currentPlayerIndex);
      setTurnStatusText(`${activePlayer.name} rolled ${roll} · No legal moves`);
      await sleep(520);
      if (gameSessionRef.current !== sessionId) return;
      setCurrentPlayerIndex(nextIdx);
      setTurnStatusText(`${updatedPlayers[nextIdx].name}'s turn to roll`);
      setIsAnimatingTurn(false);
      return;
    }

    // Auto-move if only 1 legal move OR if all movable tokens are equivalent in the Yard (-1)
    const allInYard = legal.every((idx) => updatedActive.ludoTokens[idx] === -1);
    if (legal.length === 1 || allInYard) {
      await executeLudoTokenMove(legal[0], roll, updatedPlayers);
      return;
    }

    if (updatedActive.isBot) {
      const botPick = pickSmartLudoTokenForBot(
        updatedActive,
        updatedPlayers,
        roll,
        legal
      );
      await executeLudoTokenMove(botPick, roll, updatedPlayers);
      return;
    }

    // Human has 2+ distinct movable tokens -> tap directly on glowing 3D token
    setLudoPendingRoll(roll);
    setLudoSelectableTokens(legal);
    setTurnStatusText(`Rolled ${roll} — tap a glowing token on the board`);
    setIsAnimatingTurn(false);
  }, [
    phase,
    isRolling,
    isAnimatingTurn,
    winner,
    ludoPendingRoll,
    players,
    currentPlayerIndex,
    executeLudoTokenMove,
  ]);

  const sendGameIntent = useCallback(
    (intent: Record<string, unknown>) => {
      const room = onlineRoomRef.current;
      if (!room || intentInFlightRef.current) return;
      intentInFlightRef.current = true;
      if (intentTimerRef.current !== null) {
        window.clearTimeout(intentTimerRef.current);
      }
      intentTimerRef.current = window.setTimeout(() => {
        intentInFlightRef.current = false;
        intentTimerRef.current = null;
      }, 4000);
      sendWsPayload({
        type: 'GAME_INTENT',
        roomId: room.roomId,
        clientId: localClientId,
        intent,
      });
    },
    [localClientId, sendWsPayload]
  );

  // Unified Roll Dispatcher (Online routes through Firestore transactions; Local runs directly)
  const executeRoll = useCallback(() => {
    if (onlineRoomRef.current) {
      if (isRolling || isAnimatingTurn || winner || monopolyAuction || monopolyTradeOpen) {
        return;
      }
      if (gameMode === 'ludo' && ludoPendingRoll !== null) return;
      const active = players[currentPlayerIndex];
      const allowed = Boolean(
        active &&
          (active.isBot
            ? onlineRoomRef.current.hostClientId === localClientId
            : active.ownerClientId === localClientId)
      );
      if (!allowed) return;
      sendGameIntent({ kind: 'ROLL_DICE' });
      return;
    }
    if (gameMode === 'monopoly') {
      executeMonopolyRoll();
    } else if (gameMode === 'ludo') {
      executeLudoRoll();
    } else {
      executeSnakesTurn();
    }
  }, [
    gameMode,
    isRolling,
    isAnimatingTurn,
    winner,
    monopolyAuction,
    monopolyTradeOpen,
    ludoPendingRoll,
    players,
    currentPlayerIndex,
    localClientId,
    sendGameIntent,
    executeMonopolyRoll,
    executeLudoRoll,
    executeSnakesTurn,
  ]);

  const dispatchLudoTokenPick = useCallback(
    (tokenIndex: number) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'LUDO_PICK_TOKEN', tokenIndex });
        return;
      }
      executeLudoTokenMove(tokenIndex);
    },
    [sendGameIntent, executeLudoTokenMove]
  );

  const dispatchMonopolyBuy = useCallback(() => {
    if (onlineRoomRef.current) {
      sendGameIntent({ kind: 'MONOPOLY_BUY' });
      return;
    }
    handleMonopolyBuy();
  }, [sendGameIntent, handleMonopolyBuy]);

  const dispatchMonopolyPayBail = useCallback(() => {
    if (onlineRoomRef.current) {
      sendGameIntent({ kind: 'MONOPOLY_PAY_BAIL' });
      return;
    }
    handleMonopolyPayBail();
  }, [sendGameIntent, handleMonopolyPayBail]);

  const dispatchMonopolyUseJailCard = useCallback(() => {
    if (onlineRoomRef.current) {
      sendGameIntent({ kind: 'MONOPOLY_USE_JAIL_CARD' });
      return;
    }
    handleMonopolyUseJailCard();
  }, [sendGameIntent, handleMonopolyUseJailCard]);

  const dispatchMonopolyBuildHouse = useCallback(
    (spaceIndex: number) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'MONOPOLY_BUILD', spaceIndex });
        return;
      }
      handleMonopolyBuildHouse(spaceIndex);
    },
    [sendGameIntent, handleMonopolyBuildHouse]
  );

  const dispatchMonopolySellHouse = useCallback(
    (spaceIndex: number) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'MONOPOLY_SELL', spaceIndex });
        return;
      }
      handleMonopolySellHouse(spaceIndex);
    },
    [sendGameIntent, handleMonopolySellHouse]
  );

  const dispatchMonopolyToggleMortgage = useCallback(
    (spaceIndex: number) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'MONOPOLY_TOGGLE_MORTGAGE', spaceIndex });
        return;
      }
      handleMonopolyToggleMortgage(spaceIndex);
    },
    [sendGameIntent, handleMonopolyToggleMortgage]
  );

  const dispatchMonopolyAcceptTrade = useCallback(
    (offer: MonopolyTradeOffer) => {
      if (onlineRoomRef.current) {
        setMonopolyTradeOpen(false);
        sendGameIntent({ kind: 'MONOPOLY_TRADE', offer });
        return;
      }
      handleMonopolyAcceptTrade(offer);
    },
    [sendGameIntent, handleMonopolyAcceptTrade]
  );

  const dispatchMonopolyAuctionBid = useCallback(
    (playerId: string, amount: number) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'AUCTION_BID', playerId, amount });
        return;
      }
      handleMonopolyAuctionBid(playerId, amount);
    },
    [sendGameIntent, handleMonopolyAuctionBid]
  );

  const dispatchMonopolyAuctionPass = useCallback(
    (playerId: string) => {
      if (onlineRoomRef.current) {
        sendGameIntent({ kind: 'AUCTION_PASS', playerId });
        return;
      }
      handleMonopolyAuctionPass(playerId);
    },
    [sendGameIntent, handleMonopolyAuctionPass]
  );

  // Process incoming online ROOM_EVENTs deterministically in seq order
  const runQueuedRoomEvent = useCallback(() => {
    if (isAnimatingRef.current) return;
    const nextItem = eventQueueRef.current.shift();
    if (!nextItem) return;

    const { seq, controllerClientId, event } = nextItem;
    if (controllerClientId === localClientId) {
      pendingCheckpointSeqRef.current = seq;
    }

    if (event.kind === 'ROLL_DICE') {
      if (gameMode === 'monopoly') {
        void executeMonopolyRoll(event.d1, event.d2, event.cardIndex);
      } else if (gameMode === 'ludo') {
        void executeLudoRoll(event.d1);
      } else {
        void executeSnakesTurn(event.d1);
      }
      return;
    }
    if (event.kind === 'LUDO_PICK_TOKEN') {
      void executeLudoTokenMove(event.tokenIndex);
    } else if (event.kind === 'MONOPOLY_BUY') {
      handleMonopolyBuy();
    } else if (event.kind === 'MONOPOLY_PAY_BAIL') {
      handleMonopolyPayBail();
    } else if (event.kind === 'MONOPOLY_USE_JAIL_CARD') {
      handleMonopolyUseJailCard();
    } else if (event.kind === 'MONOPOLY_BUILD') {
      handleMonopolyBuildHouse(event.spaceIndex);
    } else if (event.kind === 'MONOPOLY_SELL') {
      handleMonopolySellHouse(event.spaceIndex);
    } else if (event.kind === 'MONOPOLY_TOGGLE_MORTGAGE') {
      handleMonopolyToggleMortgage(event.spaceIndex);
    } else if (event.kind === 'MONOPOLY_TRADE') {
      handleMonopolyAcceptTrade(event.offer);
    } else if (event.kind === 'AUCTION_BID') {
      handleMonopolyAuctionBid(event.playerId, event.amount);
    } else if (event.kind === 'AUCTION_PASS') {
      handleMonopolyAuctionPass(event.playerId);
    }
  }, [
    localClientId,
    gameMode,
    executeMonopolyRoll,
    executeLudoRoll,
    executeSnakesTurn,
    executeLudoTokenMove,
    handleMonopolyBuy,
    handleMonopolyPayBail,
    handleMonopolyUseJailCard,
    handleMonopolyBuildHouse,
    handleMonopolySellHouse,
    handleMonopolyToggleMortgage,
    handleMonopolyAcceptTrade,
    handleMonopolyAuctionBid,
    handleMonopolyAuctionPass,
  ]);

  processEventQueueRef.current = runQueuedRoomEvent;

  // Upload STATE_CHECKPOINT once animations settle, and drain any next queued event
  useEffect(() => {
    if (isAnimatingTurn || isRolling) return;
    if (pendingCheckpointSeqRef.current !== null && onlineRoom) {
      const seqToReport = pendingCheckpointSeqRef.current;
      pendingCheckpointSeqRef.current = null;
      lastAppliedCheckpointSeqRef.current = Math.max(
        lastAppliedCheckpointSeqRef.current,
        seqToReport
      );
      sendWsPayload({
        type: 'STATE_CHECKPOINT',
        roomId: onlineRoom.roomId,
        clientId: localClientId,
        seq: seqToReport,
        snapshot: buildCurrentSnapshot(),
      });
    }
    if (eventQueueRef.current.length > 0) {
      runQueuedRoomEvent();
    }
  }, [
    isAnimatingTurn,
    isRolling,
    onlineRoom,
    localClientId,
    phase,
    players,
    currentPlayerIndex,
    monopolyOwnership,
    freeParkingPot,
    monopolyPendingBuy,
    monopolyAuction,
    ludoPendingRoll,
    ludoSelectableTokens,
    winner,
    buildCurrentSnapshot,
    sendWsPayload,
    runQueuedRoomEvent,
  ]);

  // Apply ROOM_STATE updates from server (lobby sync, mid-game joiners, reconnect)
  const applyIncomingRoomState = useCallback(
    (room: OnlineRoomState, fromCreate: boolean = false) => {
      setOnlineRoom(room);
      setIsOnlineMode(true);
      setJoiningRoomId(null);
      setRoomError(null);
      setUrlRoomParam(room.roomId);

      const pendingSettings = fromCreate ? pendingSetupSettingsRef.current : null;
      if (pendingSettings) {
        pendingSetupSettingsRef.current = null;
        const mergedSettings = { ...room.settings, ...pendingSettings };
        setGameMode(mergedSettings.gameMode);
        setTotalSquares(mergedSettings.totalSquares);
        setPlayerCount(mergedSettings.playerCount);
        setFinishRule(mergedSettings.finishRule);
        setMonopolyStartingCash(mergedSettings.monopolyStartingCash);
        setMonopolyFreeParkingPot(mergedSettings.monopolyFreeParkingPot);
        setLudoTokensPerPlayer(mergedSettings.ludoTokensPerPlayer);
        if (room.hostClientId === localClientId) {
          sendWsPayload({
            type: 'UPDATE_SETUP',
            roomId: room.roomId,
            clientId: localClientId,
            settings: mergedSettings,
          });
        }
      } else {
        setGameMode(room.settings.gameMode);
        setTotalSquares(room.settings.totalSquares);
        setPlayerCount(room.settings.playerCount);
        setFinishRule(room.settings.finishRule);
        setMonopolyStartingCash(room.settings.monopolyStartingCash);
        setMonopolyFreeParkingPot(room.settings.monopolyFreeParkingPot);
        setLudoTokensPerPlayer(room.settings.ludoTokensPerPlayer);
      }

      setPlayerConfigs((prev) => {
        const editingIdx = editingNameSeatRef.current;
        if (editingIdx === null) return room.playerConfigs;
        return room.playerConfigs.map((cfg, idx) =>
          idx === editingIdx && prev[idx]
            ? { ...cfg, name: prev[idx].name }
            : cfg
        );
      });

      const incomingCheckpoint = room.checkpointSeq ?? room.seq;

      if (fromCreate && phase !== 'SETUP') {
        // Host just promoted an already-running match to online: keep live board state intact!
        lastAppliedCheckpointSeqRef.current = incomingCheckpoint;
        lastProcessedEventSeqRef.current = room.seq;
        hydratedPlayingRoomRef.current = room.roomId;
        clearIntentPending();
        return;
      }

      if (room.phase === 'SETUP') {
        const activeCount = Math.min(
          room.playerConfigs.length,
          room.settings.gameMode === 'ludo'
            ? Math.min(4, room.settings.playerCount)
            : room.settings.playerCount
        );
        const seatedNow = room.playerConfigs
          .slice(0, activeCount)
          .some((cfg) => cfg.ownerClientId === localClientId);
        if (seatedNow) {
          wasSeatedInRoomRef.current = room.roomId;
          setWasRemovedFromLobby(false);
        } else if (wasSeatedInRoomRef.current === room.roomId) {
          setWasRemovedFromLobby(true);
        } else {
          setWasRemovedFromLobby(false);
        }

        lastProcessedEventSeqRef.current = room.seq;
        lastAppliedCheckpointSeqRef.current = incomingCheckpoint;
        pendingCheckpointSeqRef.current = null;
        eventQueueRef.current = [];
        clearIntentPending();
        if (phase !== 'SETUP') {
          hydratedPlayingRoomRef.current = null;
          resetLocalMatchUi();
        }
        return;
      }

      if (room.snapshot) {
        const snap = room.snapshot;
        const isFirstHydration = hydratedPlayingRoomRef.current !== room.roomId;
        const isRestartFromGameOver = phase === 'GAME_OVER' && room.phase === 'PLAYING';
        const rosterChanged = snap.players.length !== players.length;

        if (
          isFirstHydration ||
          (!isAnimatingRef.current &&
            eventQueueRef.current.length === 0 &&
            incomingCheckpoint > lastAppliedCheckpointSeqRef.current)
        ) {
          lastAppliedCheckpointSeqRef.current = incomingCheckpoint;
          if (isFirstHydration || isRestartFromGameOver) {
            lastProcessedEventSeqRef.current = Math.max(
              lastProcessedEventSeqRef.current,
              incomingCheckpoint
            );
            pendingCheckpointSeqRef.current = null;
            eventQueueRef.current = [];
            clearIntentPending();
          }
          hydratedPlayingRoomRef.current = room.roomId;
          consecutiveSixesRef.current = snap.consecutiveSixes;
          consecutiveDoublesRef.current = snap.consecutiveDoubles;
          setPlayers(snap.players);
          setCurrentPlayerIndex(snap.currentPlayerIndex);
          setDiceValue(snap.diceValue);
          setSecondDiceValue(snap.secondDiceValue);
          setMonopolyOwnership(snap.monopolyOwnership);
          setFreeParkingPot(snap.freeParkingPot);
          setMonopolyPendingBuy(snap.monopolyPendingBuy);
          setMonopolyAuction(snap.monopolyAuction);
          setMonopolyCardBanner(snap.monopolyCardBanner);
          setLudoPendingRoll(snap.ludoPendingRoll);
          setLudoSelectableTokens(snap.ludoSelectableTokens);
          setTurnStatusText(snap.turnStatusText);
          setIsRolling(false);
          setIsAnimatingTurn(false);
          setActiveTraversal(null);
          setHighlightedConnectionId(null);

          if (snap.winnerId) {
            const champ = snap.players.find((p) => p.id === snap.winnerId) ?? snap.players[0];
            setWinner(champ);
            setPhase('GAME_OVER');
          } else {
            setWinner(null);
            setPhase('PLAYING');
          }

          if (isFirstHydration || isRestartFromGameOver) {
            setCameraPreset('overview');
            setCameraRecenterTick((t) => t + 1);
            sound.playGameStart();
          }
        } else if (rosterChanged) {
          setPlayers(snap.players);
          setTurnStatusText(snap.turnStatusText);
          setPlayerCount(room.settings.playerCount);
        } else {
          // Always sync player ownership / names / characters if someone joined mid-animation
          setPlayers((prev) =>
            prev.map((localP) => {
              const remoteP = snap.players.find((rp) => rp.id === localP.id);
              if (!remoteP) return localP;
              return {
                ...localP,
                name: remoteP.name,
                characterId: remoteP.characterId,
                monopolyCharacterId: remoteP.monopolyCharacterId,
                isBot: remoteP.isBot,
                ownerClientId: remoteP.ownerClientId,
              };
            })
          );
        }
      }
    },
    [clearIntentPending, localClientId, phase, players.length, resetLocalMatchUi, sendWsPayload]
  );

  applyRoomStateRef.current = applyIncomingRoomState;

  // Auto-join ?room=XXXXXX immediately without requiring any sign-in
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim().toUpperCase();
    if (!code || autoJoinedRoomRef.current === code) return;
    autoJoinedRoomRef.current = code;
    setJoiningRoomId(code);
    sendWsPayload({
      type: 'JOIN_ROOM',
      roomId: code,
      clientId: localClientId,
    });
  }, [localClientId, sendWsPayload]);

  const handleToggleOnlineMode = useCallback(
    (enableOnline: boolean) => {
      if (!enableOnline) {
        leaveOnlineRoom();
        return;
      }
      setIsOnlineMode(true);
      if (onlineRoomRef.current) return;
      const seededConfigs = playerConfigs.map((cfg, idx) =>
        idx === 0 && !cfg.isBot
          ? { ...cfg, ownerClientId: localClientId, isReady: false }
          : { ...cfg, isReady: cfg.isBot }
      );
      setPlayerConfigs(seededConfigs);
      sendWsPayload({
        type: 'CREATE_ROOM',
        requestedRoomId: generateFirebaseRoomCode(),
        clientId: localClientId,
        phase: 'SETUP',
        settings: currentSettingsObj,
        playerConfigs: seededConfigs,
        snapshot: null,
      });
    },
    [
      leaveOnlineRoom,
      playerConfigs,
      localClientId,
      sendWsPayload,
      currentSettingsObj,
    ]
  );

  const handleJoinRoomCode = useCallback(
    (roomId: string) => {
      const code = roomId.trim().toUpperCase();
      if (!code) return;
      setRoomError(null);
      setJoiningRoomId(code);
      hydratedPlayingRoomRef.current = null;
      lastProcessedEventSeqRef.current = 0;
      lastAppliedCheckpointSeqRef.current = 0;
      pendingCheckpointSeqRef.current = null;
      clearIntentPending();
      eventQueueRef.current = [];
      sendWsPayload({
        type: 'JOIN_ROOM',
        roomId: code,
        clientId: localClientId,
      });
    },
    [clearIntentPending, localClientId, sendWsPayload]
  );

  const handleClaimOnlineSeat = useCallback(
    (name: string, characterId: CharacterId) => {
      const room = onlineRoomRef.current;
      if (!room) return;
      sendWsPayload({
        type: 'CLAIM_SEAT',
        roomId: room.roomId,
        clientId: localClientId,
        name,
        characterId,
      });
    },
    [localClientId, sendWsPayload]
  );

  const handleClaimLobbySeat = useCallback(
    (seatIndex?: number) => {
      const room = onlineRoomRef.current;
      if (!room) return;
      setRoomError(null);
      sendWsPayload({
        type: 'CLAIM_SEAT',
        roomId: room.roomId,
        clientId: localClientId,
        seatIndex,
      });
    },
    [localClientId, sendWsPayload]
  );

  const handleRemoveLobbyPlayer = useCallback(
    (seatIndex: number) => {
      const room = onlineRoomRef.current;
      if (!room || room.hostClientId !== localClientId) return;
      setRoomError(null);
      sendWsPayload({
        type: 'REMOVE_SEAT_PLAYER',
        roomId: room.roomId,
        clientId: localClientId,
        seatIndex,
      });
    },
    [localClientId, sendWsPayload]
  );

  const handleRemoveUnreadyAndStart = useCallback(() => {
    const room = onlineRoomRef.current;
    if (!room || room.hostClientId !== localClientId) return;
    setRoomError(null);
    hydratedPlayingRoomRef.current = null;
    sendWsPayload({
      type: 'REMOVE_UNREADY_AND_START',
      roomId: room.roomId,
      clientId: localClientId,
    });
  }, [localClientId, sendWsPayload]);

  const handleOpenOrPromoteInvite = useCallback(() => {
    sound.playClick();
    if (onlineRoomRef.current) {
      setInviteModalOpen(true);
      return;
    }
    const seededConfigs = playerConfigs.map((cfg, idx) =>
      idx === 0 && !cfg.isBot
        ? { ...cfg, ownerClientId: localClientId, isReady: true }
        : { ...cfg, isReady: cfg.isBot }
    );
    const snap = buildCurrentSnapshot();
    const promotedSnap: OnlineGameSnapshot = {
      ...snap,
      players: snap.players.map((p, idx) => ({
        ...p,
        ownerClientId: p.ownerClientId ?? (idx === 0 && !p.isBot ? localClientId : undefined),
      })),
    };
    setPlayerConfigs(seededConfigs);
    setPlayers(promotedSnap.players);
    setIsOnlineMode(true);
    setInviteModalOpen(true);
    sendWsPayload({
      type: 'CREATE_ROOM',
      requestedRoomId: generateFirebaseRoomCode(),
      clientId: localClientId,
      phase,
      settings: currentSettingsObj,
      playerConfigs: seededConfigs,
      snapshot: promotedSnap,
    });
  }, [
    playerConfigs,
    localClientId,
    buildCurrentSnapshot,
    phase,
    currentSettingsObj,
    sendWsPayload,
  ]);

  const handleStartOrOnlineStart = useCallback(() => {
    const room = onlineRoomRef.current;
    if (room) {
      if (room.hostClientId !== localClientId) return;
      hydratedPlayingRoomRef.current = null;
      sendWsPayload({
        type: 'START_GAME',
        roomId: room.roomId,
        clientId: localClientId,
      });
      return;
    }
    startNewGame();
  }, [localClientId, sendWsPayload, startNewGame]);

  const isOnlineHost = !onlineRoom || onlineRoom.hostClientId === localClientId;

  // Bot automatic turn trigger across all games (only Host runs bots in Online mode)
  useEffect(() => {
    if (
      phase !== 'PLAYING' ||
      isAnimatingTurn ||
      isRolling ||
      winner ||
      monopolyPendingBuy ||
      monopolyAuction ||
      monopolyTradeOpen ||
      ludoPendingRoll !== null
    ) {
      return;
    }
    if (onlineRoom && !isOnlineHost) return;
    const active = players[currentPlayerIndex];
    if (active?.isBot && !active.finishRank && !active.bankrupt) {
      const timer = setTimeout(() => {
        executeRoll();
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [
    phase,
    isAnimatingTurn,
    isRolling,
    winner,
    monopolyPendingBuy,
    monopolyAuction,
    monopolyTradeOpen,
    ludoPendingRoll,
    onlineRoom,
    isOnlineHost,
    players,
    currentPlayerIndex,
    executeRoll,
  ]);

  // Reliable Spacebar capture handler: rolls the dice, or triggers Pass during an Auction
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        phase !== 'PLAYING' ||
        rulesOpen ||
        leaveConfirmOpen ||
        monopolyTradeOpen ||
        inviteModalOpen
      ) {
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || winner) return;

        if (monopolyAuction) {
          const turnBidder = players.find(
            (p) => p.id === monopolyAuction.turnBidderId
          );
          const canControlBidder = Boolean(
            turnBidder &&
              !turnBidder.isBot &&
              (!onlineRoom || turnBidder.ownerClientId === localClientId)
          );
          if (canControlBidder && turnBidder) {
            sound.playClick();
            dispatchMonopolyAuctionPass(turnBidder.id);
          }
          return;
        }

        if (ludoPendingRoll !== null) {
          return;
        }
        const active = players[currentPlayerIndex];
        const canControlActive = Boolean(
          active &&
            !active.isBot &&
            (!onlineRoom || active.ownerClientId === localClientId)
        );
        if (canControlActive && !isAnimatingTurn && !isRolling) {
          executeRoll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    phase,
    rulesOpen,
    leaveConfirmOpen,
    monopolyAuction,
    monopolyTradeOpen,
    inviteModalOpen,
    winner,
    ludoPendingRoll,
    onlineRoom,
    localClientId,
    players,
    currentPlayerIndex,
    isAnimatingTurn,
    isRolling,
    executeRoll,
    dispatchMonopolyAuctionPass,
  ]);

  const activePlayer = players[currentPlayerIndex];
  const activeChar = activePlayer ? getCharacterById(activePlayer.characterId) : CHARACTERS[0];
  const canControlActivePlayer = Boolean(
    activePlayer &&
      !activePlayer.isBot &&
      (!onlineRoom || activePlayer.ownerClientId === localClientId)
  );

  const needsSeatClaim = Boolean(
    onlineRoom &&
      (onlineRoom.phase === 'SETUP'
        ? !onlineRoom.playerConfigs
            .slice(0, onlineRoom.settings.playerCount)
            .some((p) => p.ownerClientId === localClientId)
        : !onlineRoom.snapshot?.players.some((p) => p.ownerClientId === localClientId))
  );
  void moveLog;
  void turnStatusText;

  const pendingBuySpace = monopolyPendingBuy
    ? MONOPOLY_SPACES[monopolyPendingBuy.spaceIndex]
    : null;

  const activePlayerOwnedSpaces = activePlayer
    ? MONOPOLY_SPACES.filter(
        (s) => monopolyOwnership[s.index]?.ownerId === activePlayer.id
      )
    : [];

  const bankBuildingSupply = getBankBuildingSupply(monopolyOwnership);
  const canOpenMonopolyTrade =
    gameMode === 'monopoly' &&
    Boolean(activePlayer) &&
    canControlActivePlayer &&
    !isAnimatingTurn &&
    !monopolyPendingBuy &&
    !monopolyAuction &&
    !winner &&
    players.filter((p) => !p.bankrupt && p.id !== activePlayer?.id).length > 0;

  // Build actionable Monopoly suggestions (build, sell, unmortgage, mortgage)
  const monopolyActionSuggestions =
    gameMode === 'monopoly' &&
    activePlayer &&
    canControlActivePlayer &&
    !isAnimatingTurn &&
    !monopolyPendingBuy &&
    !monopolyAuction &&
    !activePlayer.inJail
      ? activePlayerOwnedSpaces.flatMap((sp) => {
          const own = monopolyOwnership[sp.index];
          const items: Array<{
            key: string;
            spaceIndex: number;
            spaceName: string;
            colorGroup?: string;
            kind: 'build' | 'sell' | 'unmortgage' | 'mortgage';
            label: string;
            onRun: () => void;
          }> = [];
          if (
            sp.houseCost &&
            canBuildHouseOnSpace(
              activePlayer.id,
              activePlayer.cash,
              sp.index,
              monopolyOwnership
            )
          ) {
            items.push({
              key: `build-${sp.index}`,
              spaceIndex: sp.index,
              spaceName: sp.shortName,
              colorGroup: sp.colorGroup,
              kind: 'build',
              label: `${own.houses === 4 ? '+Hotel' : '+House'} $${sp.houseCost}`,
              onRun: () => dispatchMonopolyBuildHouse(sp.index),
            });
          }
          if (canSellHouseOnSpace(activePlayer.id, sp.index, monopolyOwnership)) {
            const sellInfo = getHouseSellOutcome(sp.index, monopolyOwnership);
            items.push({
              key: `sell-${sp.index}`,
              spaceIndex: sp.index,
              spaceName: sp.shortName,
              colorGroup: sp.colorGroup,
              kind: 'sell',
              label: sellInfo.label,
              onRun: () => dispatchMonopolySellHouse(sp.index),
            });
          }
          if (own.houses === 0 && sp.mortgageValue) {
            if (own.mortgaged) {
              const redeemCost = getUnmortgageCost(sp);
              if (activePlayer.cash >= redeemCost) {
                items.push({
                  key: `unmort-${sp.index}`,
                  spaceIndex: sp.index,
                  spaceName: sp.shortName,
                  colorGroup: sp.colorGroup,
                  kind: 'unmortgage',
                  label: `Unmort. -$${redeemCost}`,
                  onRun: () => dispatchMonopolyToggleMortgage(sp.index),
                });
              }
            } else if (canMortgageSpace(activePlayer.id, sp.index, monopolyOwnership)) {
              items.push({
                key: `mort-${sp.index}`,
                spaceIndex: sp.index,
                spaceName: sp.shortName,
                colorGroup: sp.colorGroup,
                kind: 'mortgage',
                label: `Mortgage +$${sp.mortgageValue}`,
                onRun: () => dispatchMonopolyToggleMortgage(sp.index),
              });
            }
          }
          return items;
        })
      : [];

  const showMonopolySuggestionsPanel =
    gameMode === 'monopoly' &&
    activePlayer &&
    canControlActivePlayer &&
    !isAnimatingTurn &&
    !monopolyPendingBuy &&
    !monopolyAuction &&
    !activePlayer.inJail &&
    ((monopolyActionSuggestions.length >= 2 && !suggestionsDismissed) || monopolyManageOpen);

  const renderMonopolyManageWidget = (isMobileDock: boolean) => {
    if (gameMode !== 'monopoly' || !activePlayer) return null;
    if (
      !canControlActivePlayer ||
      isAnimatingTurn ||
      monopolyPendingBuy ||
      monopolyAuction ||
      activePlayer.inJail
    ) {
      return null;
    }

    if (showMonopolySuggestionsPanel) {
      return (
        <div
          className={`${
            isMobileDock ? 'w-full max-w-[196px] p-2' : 'w-[252px] p-2.5'
          } rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-lg pointer-events-auto`}
        >
          <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-[#E6DFD2]">
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-extrabold text-[#141816] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#2F6B4F] shrink-0" />
                <span className="truncate">
                  Suggestions ({activePlayerOwnedSpaces.length})
                </span>
              </div>
              <div className="text-[9px] sm:text-[10px] font-mono-num font-semibold text-[#5A605C]">
                Bank: {bankBuildingSupply.housesLeft}H · {bankBuildingSupply.hotelsLeft}HTL
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canOpenMonopolyTrade && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setMonopolyTradeOpen(true);
                  }}
                  className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md bg-[#EFECE3] border border-[#CFC5B4] text-[10px] font-bold text-[#141816] hover:bg-[#E2DBCD] flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[#2F6B4F]" />
                  <span>Trade</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMonopolyManageOpen(false);
                  setSuggestionsDismissed(true);
                }}
                aria-label="Close suggestions"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#2C332F] hover:bg-[#EFECE3] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div
            className={`mt-1.5 sm:mt-2 space-y-1.5 ${
              isMobileDock ? 'max-h-28' : 'max-h-44'
            } overflow-y-auto pr-0.5`}
          >
            {monopolyActionSuggestions.length === 0 ? (
              <div className="py-2 text-center text-[11px] font-medium text-[#3B423D]">
                No build, sell, or mortgage actions right now.
              </div>
            ) : (
              monopolyActionSuggestions.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl bg-white border border-[#D7CFC1] px-2 py-1.5 flex items-center justify-between gap-1.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-4 rounded-xs shrink-0"
                      style={{
                        backgroundColor: item.colorGroup
                          ? MONOPOLY_GROUP_COLORS[
                              item.colorGroup as keyof typeof MONOPOLY_GROUP_COLORS
                            ]
                          : '#4C524E',
                      }}
                    />
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#141816] truncate">
                      {item.spaceName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={item.onRun}
                    className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] font-bold font-mono-num shrink-0 cursor-pointer ${
                      item.kind === 'build'
                        ? 'bg-[#2F6B4F] text-white hover:bg-[#275A42]'
                        : item.kind === 'sell'
                          ? 'bg-[#FDF1E8] border border-[#D98245] text-[#7A3107] hover:bg-[#FCE8D8]'
                          : 'bg-[#EFECE3] border border-[#D7CFC1] text-[#141816] hover:bg-[#E2DBCD]'
                    }`}
                  >
                    {item.label}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
        {activePlayerOwnedSpaces.length > 0 && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setSuggestionsDismissed(false);
              setMonopolyManageOpen(true);
            }}
            className={`${
              isMobileDock
                ? 'min-h-[34px] px-2.5 py-1 text-[11px]'
                : 'min-h-[40px] px-3 py-1.5 text-xs'
            } rounded-xl bg-[#FFFDF9] border border-[#CFC5B4] font-bold text-[#141816] shadow-sm hover:bg-white flex items-center gap-1.5 cursor-pointer`}
          >
            <Building2 className="w-3.5 h-3.5 text-[#2F6B4F]" />
            <span>Deeds ({activePlayerOwnedSpaces.length})</span>
          </button>
        )}
        {canOpenMonopolyTrade && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setMonopolyTradeOpen(true);
            }}
            className={`${
              isMobileDock
                ? 'min-h-[34px] px-2.5 py-1 text-[11px]'
                : 'min-h-[40px] px-3 py-1.5 text-xs'
            } rounded-xl bg-[#FFFDF9] border border-[#CFC5B4] font-bold text-[#141816] shadow-sm hover:bg-white flex items-center gap-1.5 cursor-pointer`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#2F6B4F]" />
            <span>Trade</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      className={
        phase === 'SETUP'
          ? 'min-h-screen flex flex-col bg-[#F4F1EA] text-[#1F2421]'
          : 'fixed inset-0 w-full h-full overflow-hidden flex flex-col bg-[#DDD3C1] text-[#1F2421]'
      }
    >
      {/* Setup Top Bar (shown only on Home/Setup screen) */}
      {phase === 'SETUP' && (
        <header className="bg-[#FAF8F3] border-b border-[#E2DBCD] relative z-30 shrink-0">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="font-display text-base sm:text-xl font-bold text-[#1F2421] tracking-tight truncate min-w-0">
              Classic Board Games
            </div>

            <nav className="flex items-center gap-1 sm:gap-3 text-sm font-medium text-[#4C524E] shrink-0">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setRulesOpen(true);
                }}
                aria-label="Game Rules"
                className="min-h-[40px] px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-[#EFECE3] hover:text-[#1F2421] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Rules</span>
              </button>

              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className="min-h-[40px] px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-[#EFECE3] hover:text-[#1F2421] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {soundEnabled ? 'Sound On' : 'Muted'}
                </span>
              </button>
            </nav>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className={phase === 'SETUP' ? 'flex-1 flex flex-col' : 'flex-1 min-h-0 flex flex-col'}>
        {phase === 'SETUP' ? (
          <SetupScreen
            gameMode={gameMode}
            totalSquares={totalSquares}
            playerCount={playerCount}
            players={playerConfigs}
            finishRule={finishRule}
            monopolyStartingCash={monopolyStartingCash}
            monopolyFreeParkingPot={monopolyFreeParkingPot}
            ludoTokensPerPlayer={ludoTokensPerPlayer}
            isOnlineMode={isOnlineMode}
            onlineRoom={onlineRoom}
            localClientId={localClientId}
            roomError={roomError}
            wasRemovedFromLobby={wasRemovedFromLobby}
            onToggleOnlineMode={handleToggleOnlineMode}
            onJoinRoomCode={handleJoinRoomCode}
            onOpenInvite={() => setInviteModalOpen(true)}
            onClaimLobbySeat={handleClaimLobbySeat}
            onRemovePlayer={handleRemoveLobbyPlayer}
            onRemoveUnreadyAndStart={handleRemoveUnreadyAndStart}
            onLeaveOnlineRoom={leaveOnlineRoom}
            onChangeGameMode={handleChangeGameMode}
            onChangeTotalSquares={handleChangeTotalSquares}
            onChangePlayerCount={handleChangePlayerCount}
            onUpdatePlayerName={handleUpdatePlayerName}
            onSelectCharacter={handleSelectCharacter}
            onToggleBot={handleToggleBot}
            onToggleReady={handleToggleReady}
            onUseCharacterNames={handleUseCharacterNames}
            onChangeFinishRule={handleChangeFinishRule}
            onChangeMonopolyStartingCash={handleChangeMonopolyStartingCash}
            onChangeMonopolyFreeParkingPot={handleChangeMonopolyFreeParkingPot}
            onChangeLudoTokensPerPlayer={handleChangeLudoTokensPerPlayer}
            onStartGame={handleStartOrOnlineStart}
          />
        ) : (
          <div className="relative flex-1 w-full h-full overflow-hidden">
            {/* Full-Bleed 3D Tabletop Viewport */}
            <Board3DScene
              gameMode={gameMode}
              totalSquares={totalSquares}
              players={players}
              currentPlayerIndex={currentPlayerIndex}
              activeTraversal={activeTraversal}
              highlightedConnectionId={highlightedConnectionId}
              winnerId={winner?.id ?? null}
              cameraPreset={cameraPreset}
              cameraRecenterTick={cameraRecenterTick}
              monopolyOwnership={monopolyOwnership}
              monopolyNpcTask={monopolyNpcTask}
              monopolyPropEvents={monopolyPropEvents}
              ludoSelectableTokens={ludoSelectableTokens}
              onClickLudoToken={(tIdx) => {
                if (
                  canControlActivePlayer &&
                  gameMode === 'ludo' &&
                  ludoPendingRoll !== null &&
                  ludoSelectableTokens.includes(tIdx)
                ) {
                  dispatchLudoTokenPick(tIdx);
                }
              }}
              onTapPlayerOrSquare={() => {
                if (
                  canControlActivePlayer &&
                  !isAnimatingTurn &&
                  !isRolling &&
                  !winner &&
                  !monopolyPendingBuy &&
                  !monopolyAuction &&
                  !monopolyTradeOpen &&
                  ludoPendingRoll === null
                ) {
                  executeRoll();
                }
              }}
            />

            {/* Top-Left Cluster: Home/Sound/Rules/Invite + Player Card (+ Transaction line below) + Monopoly Suggestions beside it */}
            <div className="absolute top-2 left-2 right-[76px] sm:top-3 sm:left-3 sm:right-[104px] z-30 flex flex-wrap items-start gap-1.5 sm:gap-2 pointer-events-none">
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setLeaveConfirmOpen(true);
                  }}
                  aria-label="Return to Home"
                  className="min-h-[32px] sm:min-h-[40px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-[#FFFDF9] border-2 border-[#CFC5B4] text-xs font-bold text-[#141816] shadow-md hover:bg-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2F6B4F]" />
                  <span className="hidden sm:inline">Home</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  aria-pressed={soundEnabled}
                  aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#FFFDF9] border border-[#CFC5B4] text-[#141816] shadow-sm hover:bg-white transition-colors flex items-center justify-center cursor-pointer"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setRulesOpen(true);
                  }}
                  aria-label="Game Rules"
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-[#FFFDF9] border border-[#CFC5B4] text-[#141816] shadow-sm hover:bg-white transition-colors flex items-center justify-center cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenOrPromoteInvite}
                  aria-label="Invite friends online"
                  title="Share live game link"
                  className={`min-h-[32px] sm:min-h-[40px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer ${
                    onlineRoom
                      ? 'bg-[#E8F3EC] border-[#2F6B4F] text-[#1F563D] hover:bg-[#DCEEE3]'
                      : 'bg-[#FFFDF9] border-[#CFC5B4] text-[#141816] hover:bg-white'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2F6B4F]" />
                  <span className="hidden sm:inline">
                    {onlineRoom ? `Invite (${onlineRoom.connectedClientIds.length})` : 'Invite'}
                  </span>
                </button>
              </div>

              {/* Player Card (beside Rules/Invite icon) + Auto-disappearing single-line transaction underneath */}
              {activePlayer && (
                <div
                  className="flex flex-col items-start gap-1 sm:gap-1.5 min-w-0 max-w-full"
                  aria-live="polite"
                >
                  <div
                    style={{
                      borderColor: activeChar.accentColor,
                    }}
                    className="flex items-center gap-1.5 sm:gap-2.5 rounded-xl sm:rounded-2xl bg-[#FFFDF9] border-2 px-2 py-1 sm:px-3 sm:py-1.5 shadow-md"
                  >
                    <CharacterAvatar
                      characterId={activePlayer.characterId}
                      className="w-6 h-6 sm:w-8 sm:h-8"
                      isActive={!winner}
                      showCrown={activePlayer.finishRank === 1}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-sm font-extrabold text-[#141816] leading-tight truncate max-w-[115px] sm:max-w-[210px]">
                        {activePlayer.name}
                        {onlineRoom && activePlayer.ownerClientId === localClientId
                          ? ' (You)'
                          : ''}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#2C332F] whitespace-nowrap">
                        <span
                          className="font-bold"
                          style={{
                            color: activeChar.textColor,
                          }}
                        >
                          {winner
                            ? 'Finished'
                            : onlineRoom && !canControlActivePlayer && !activePlayer.isBot
                              ? 'Waiting...'
                              : gameMode === 'ludo' && ludoPendingRoll !== null
                                ? `Rolled ${ludoPendingRoll} · Tap token`
                                : activePlayer.isBot
                                  ? 'Bot Turn'
                                  : onlineRoom && activePlayer.ownerClientId === localClientId
                                    ? 'Your Turn'
                                    : 'Current Turn'}
                        </span>
                        <span aria-hidden="true">·</span>
                        {gameMode === 'monopoly' ? (
                          <>
                            <span className="font-mono-num font-bold text-[#1F563D]">
                              ${activePlayer.cash.toLocaleString()}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[68px] sm:max-w-[115px] text-[#141816]">
                              {activePlayer.inJail
                                ? 'In Jail'
                                : MONOPOLY_SPACES[activePlayer.position]?.shortName}
                            </span>
                          </>
                        ) : gameMode === 'ludo' ? (
                          <span className="text-[#141816]">
                            {activePlayer.ludoHomeCount}/{activePlayer.ludoTokens.length} Home
                          </span>
                        ) : (
                          <>
                            <span className="text-[#2C332F] hidden sm:inline">
                              {activeChar.name}
                            </span>
                            <span className="hidden sm:inline" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono-num font-bold text-[#141816]">
                              Sq. {activePlayer.position}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {gameMode === 'monopoly' && activeMonopolyTx && (
                    <div className="rounded-lg sm:rounded-xl bg-[#FFFDF9] border border-[#CFC5B4] px-2 py-0.5 sm:px-2.5 sm:py-1 shadow-sm flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-bold max-w-[225px] sm:max-w-[340px]">
                      <span className="text-[#141816] truncate">
                        {activeMonopolyTx.text}
                      </span>
                      <span
                        className={`font-mono-num shrink-0 ${
                          activeMonopolyTx.positive ? 'text-[#1F563D]' : 'text-[#B3391E]'
                        }`}
                      >
                        {activeMonopolyTx.amountText}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Monopoly Buying Card (relocated beside Player Card, matched height) */}
              {gameMode === 'monopoly' &&
                activePlayer &&
                monopolyPendingBuy &&
                pendingBuySpace && (
                  <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2.5 rounded-xl sm:rounded-2xl bg-[#FFFDF9] border-2 border-[#2F6B4F] px-2 py-1 sm:px-3 sm:py-1.5 shadow-md max-w-full">
                    {pendingBuySpace.colorGroup && (
                      <span
                        className="w-1.5 sm:w-2 h-6 sm:h-8 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            MONOPOLY_GROUP_COLORS[pendingBuySpace.colorGroup],
                        }}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-sm font-extrabold text-[#141816] leading-tight truncate max-w-[105px] sm:max-w-[220px]">
                        {pendingBuySpace.name}
                      </div>
                      <div className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-[#2C332F] whitespace-nowrap">
                        Price ${pendingBuySpace.price}
                        {pendingBuySpace.rents
                          ? ` · Rent $${pendingBuySpace.rents[0]}`
                          : ''}
                        <span className="hidden sm:inline"> · Roll skips</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        !canControlActivePlayer ||
                        (pendingBuySpace.price !== undefined &&
                          activePlayer.cash < pendingBuySpace.price)
                      }
                      onClick={dispatchMonopolyBuy}
                      className="shrink-0 h-7 sm:h-8 px-2 sm:px-3 rounded-lg sm:rounded-xl bg-[#2F6B4F] text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 sm:gap-1.5 hover:bg-[#275A42] disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      <span>Buy ${pendingBuySpace.price}</span>
                    </button>
                  </div>
                )}

              {/* Monopoly Jail Options Card (beside Player Card, matched height) */}
              {gameMode === 'monopoly' &&
                activePlayer &&
                activePlayer.inJail &&
                canControlActivePlayer &&
                !isAnimatingTurn &&
                !monopolyPendingBuy && (
                  <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-2xl bg-[#FFFDF9] border-2 border-[#D98245] px-2 py-1 sm:px-3 sm:py-1.5 shadow-md max-w-full">
                    <KeyRound className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7A3107] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-sm font-extrabold text-[#7A3107] leading-tight whitespace-nowrap">
                        In Jail ({activePlayer.jailTurns}/3)
                      </div>
                      <div className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-[#2C332F] whitespace-nowrap">
                        Pay or roll doubles
                      </div>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      {activePlayer.cash >= 50 && (
                        <button
                          type="button"
                          onClick={dispatchMonopolyPayBail}
                          className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg sm:rounded-xl bg-[#FDF1E8] border border-[#D98245] text-[11px] sm:text-xs font-bold text-[#7A3107] hover:bg-[#FCE8D8] whitespace-nowrap cursor-pointer"
                        >
                          Pay $50
                        </button>
                      )}
                      {activePlayer.getOutOfJailCards > 0 && (
                        <button
                          type="button"
                          onClick={dispatchMonopolyUseJailCard}
                          className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg sm:rounded-xl bg-[#2F6B4F] text-white text-[11px] sm:text-xs font-bold hover:bg-[#275A42] whitespace-nowrap cursor-pointer"
                        >
                          Free Card
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {/* Desktop / Tablet: Monopoly Suggestions, Deeds & Trade beside Player Card */}
              <div className="hidden sm:block pointer-events-auto">
                {renderMonopolyManageWidget(false)}
              </div>
            </div>

            {/* Upper-Right Corner: Vertically Stacked View Options */}
            <div
              className="absolute top-2 right-2 sm:top-3 sm:right-3 z-30 flex flex-col gap-1 sm:gap-1.5"
              role="group"
              aria-label="Camera angle"
            >
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'follow', label: 'Follow' },
                  { id: 'top', label: 'Top' },
                ] as const
              ).map((cam) => {
                const selected = cameraPreset === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setCameraPreset(cam.id);
                      setCameraRecenterTick((t) => t + 1);
                    }}
                    aria-pressed={selected}
                    title={`Switch to ${cam.label} and recenter`}
                    className={`min-h-[28px] sm:min-h-[34px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border text-[10px] sm:text-xs font-bold transition-colors whitespace-nowrap shadow-sm cursor-pointer ${
                      selected
                        ? 'bg-[#2F6B4F] border-[#2F6B4F] text-white'
                        : 'bg-[#FFFDF9] border-[#CFC5B4] text-[#141816] hover:bg-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>

            {/* Monopoly Drawn Card Overlay Toast */}
            {gameMode === 'monopoly' && monopolyCardBanner && (
              <div className="absolute bottom-36 sm:bottom-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none w-[calc(100%-24px)] max-w-[280px] sm:max-w-md">
                <div
                  className={`rounded-xl sm:rounded-2xl border-2 px-3 py-2 sm:px-4 sm:py-3 shadow-lg text-center bg-[#FFFDF9] ${
                    monopolyCardBanner.deck === 'Chance'
                      ? 'border-[#D95D24]'
                      : 'border-[#2B6CB0]'
                  }`}
                >
                  <div
                    className={`text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide ${
                      monopolyCardBanner.deck === 'Chance'
                        ? 'text-[#B54312]'
                        : 'text-[#1D4E89]'
                    }`}
                  >
                    {monopolyCardBanner.deck}
                  </div>
                  <div className="font-display text-xs sm:text-base font-bold text-[#141816] mt-0.5">
                    {monopolyCardBanner.title}
                  </div>
                  <div className="text-[11px] sm:text-xs font-medium text-[#2C332F] mt-0.5">
                    {monopolyCardBanner.description}
                  </div>
                </div>
              </div>
            )}

            {/* Mobile: Monopoly Suggestions / Deeds & Trade relocated to bottom right next to the Dice */}
            {gameMode === 'monopoly' && activePlayer && (
              <div className="sm:hidden absolute bottom-2 left-2 right-[176px] z-30 flex items-end pointer-events-none">
                {renderMonopolyManageWidget(true)}
              </div>
            )}

            {/* Static Screen-Pinned 3D Board Dice at Bottom-Right Corner (All Games) */}
            {activePlayer && (!onlineRoom || canControlActivePlayer) && (
              <div className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 z-40">
                <Dice3D
                  floating
                  value={diceValue}
                  secondValue={gameMode === 'monopoly' ? secondDiceValue : undefined}
                  isRolling={isRolling}
                  disabled={
                    !canControlActivePlayer ||
                    isAnimatingTurn ||
                    activePlayer.isBot ||
                    Boolean(winner) ||
                    Boolean(monopolyAuction) ||
                    monopolyTradeOpen ||
                    ludoPendingRoll !== null
                  }
                  accentColor={activeChar.accentColor}
                  onRoll={executeRoll}
                  buttonLabel={
                    activePlayer.isBot
                      ? 'Bot...'
                      : !canControlActivePlayer
                        ? 'Waiting...'
                        : isAnimatingTurn
                          ? 'Moving...'
                          : ludoPendingRoll !== null
                            ? 'Tap Token'
                            : 'Roll'
                  }
                />
              </div>
            )}
            {/* Online error alert banner during gameplay if a move fails to sync */}
            {onlineRoom && roomError && !needsSeatClaim && (
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-sm">
                <div className="rounded-xl bg-[#FDF1E8] border-2 border-[#D98245] px-3 py-2 shadow-lg flex items-center justify-between gap-2 text-xs font-bold text-[#7A3107]">
                  <span className="truncate">{roomError}</span>
                  <button
                    type="button"
                    onClick={() => setRoomError(null)}
                    aria-label="Dismiss error"
                    className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-[#F7DFCC] shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Leave Game Confirmation Modal */}
      {leaveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#141816]/55"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-confirm-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-xl p-4 sm:p-5">
            <h2
              id="leave-confirm-title"
              className="font-display text-base sm:text-lg font-bold text-[#141816]"
            >
              {onlineRoom && !isOnlineHost ? 'Leave Online Match?' : 'Return to Home?'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#2C332F]">
              {onlineRoom && !isOnlineHost
                ? `You will disconnect from this ${GAME_MODE_TITLES[gameMode]} room.`
                : `Your current ${GAME_MODE_TITLES[gameMode]} match progress will be lost if you leave now.`}
            </p>
            <div className="mt-4 sm:mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setLeaveConfirmOpen(false);
                }}
                className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#EFECE3] border border-[#D7CFC1] text-xs sm:text-sm font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={handleBackToSetup}
                className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#C84B31] text-white text-xs sm:text-sm font-bold hover:bg-[#B23D25] cursor-pointer"
              >
                Leave Game
              </button>
            </div>
          </div>
        </div>
      )}

      <RulesModal
        isOpen={rulesOpen}
        gameMode={gameMode}
        totalSquares={totalSquares}
        finishRule={finishRule}
        monopolyStartingCash={monopolyStartingCash}
        monopolyFreeParkingPot={monopolyFreeParkingPot}
        ludoTokensPerPlayer={ludoTokensPerPlayer}
        onClose={() => setRulesOpen(false)}
      />

      {gameMode === 'monopoly' && monopolyAuction && phase === 'PLAYING' && (
        <MonopolyAuctionModal
          auction={monopolyAuction}
          players={players}
          ownership={monopolyOwnership}
          isOnline={Boolean(onlineRoom)}
          isOnlineHost={isOnlineHost}
          localClientId={localClientId}
          onBid={dispatchMonopolyAuctionBid}
          onPass={dispatchMonopolyAuctionPass}
        />
      )}

      {gameMode === 'monopoly' &&
        monopolyTradeOpen &&
        activePlayer &&
        canControlActivePlayer &&
        phase === 'PLAYING' && (
          <MonopolyTradeModal
            activePlayer={activePlayer}
            players={players}
            ownership={monopolyOwnership}
            onAcceptTrade={dispatchMonopolyAcceptTrade}
            onClose={() => setMonopolyTradeOpen(false)}
          />
        )}

      {phase === 'GAME_OVER' && winner && (
        <VictoryModal
          gameMode={gameMode}
          totalSquares={totalSquares}
          winner={winner}
          players={players}
          monopolyOwnership={monopolyOwnership}
          onPlayAgain={handleStartOrOnlineStart}
          onChangePlayers={handleBackToSetup}
        />
      )}

      {(joiningRoomId || (!onlineRoom && roomError) || (onlineRoom?.phase === 'PLAYING' && needsSeatClaim)) && (
        <OnlineJoinModal
          room={onlineRoom}
          roomError={roomError}
          joiningRoomId={joiningRoomId}
          localClientId={localClientId}
          onClaimSeat={handleClaimOnlineSeat}
          onLeaveRoom={leaveOnlineRoom}
        />
      )}

      <OnlineInviteModal
        isOpen={inviteModalOpen}
        room={onlineRoom}
        localClientId={localClientId}
        onRemovePlayer={handleRemoveLobbyPlayer}
        onClose={() => setInviteModalOpen(false)}
      />
    </div>
  );
}
