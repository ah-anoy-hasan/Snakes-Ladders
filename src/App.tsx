import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Eye,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Board3DScene, CameraPreset } from './components/Board3DScene';
import { CharacterAvatar } from './components/CharacterAvatar';
import { Dice3D } from './components/Dice3D';
import { RulesModal } from './components/RulesModal';
import { SetupScreen } from './components/SetupScreen';
import { VictoryModal } from './components/VictoryModal';
import { DEFAULT_TOTAL_SQUARES, getConnectionMapForMode } from './data/board';
import { CHARACTERS, getCharacterById } from './data/characters';
import {
  ActiveTraversal,
  BoardConnection,
  CharacterId,
  FinishRule,
  GameMode,
  GamePhase,
  MoveLogEntry,
  Player,
  PlayerConfig,
} from './types/game';
import { sound } from './utils/sound';

const INITIAL_PLAYER_CONFIGS: PlayerConfig[] = [
  { id: 'p1', name: 'Player 1', characterId: 'bunny', isBot: false },
  { id: 'p2', name: 'Player 2', characterId: 'fox', isBot: false },
  { id: 'p3', name: 'Player 3', characterId: 'frog', isBot: false },
  { id: 'p4', name: 'Player 4', characterId: 'duck', isBot: false },
  { id: 'p5', name: 'Player 5', characterId: 'cat', isBot: false },
  { id: 'p6', name: 'Player 6', characterId: 'bear', isBot: false },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function getNextUnfinishedIndex(list: Player[], fromIdx: number): number {
  for (let offset = 1; offset <= list.length; offset++) {
    const idx = (fromIdx + offset) % list.length;
    if (!list[idx].finishRank) return idx;
  }
  return fromIdx;
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('SETUP');
  const [gameMode, setGameMode] = useState<GameMode>('snakes');
  const [totalSquares, setTotalSquares] = useState<number>(DEFAULT_TOTAL_SQUARES);
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [playerConfigs, setPlayerConfigs] = useState<PlayerConfig[]>(INITIAL_PLAYER_CONFIGS);
  const [finishRule, setFinishRule] = useState<FinishRule>('exact_stay');

  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number>(0);
  const [diceValue, setDiceValue] = useState<number>(6);
  const [isRolling, setIsRolling] = useState<boolean>(false);
  const [isAnimatingTurn, setIsAnimatingTurn] = useState<boolean>(false);
  const [activeTraversal, setActiveTraversal] = useState<ActiveTraversal | null>(null);
  const [highlightedConnectionId, setHighlightedConnectionId] = useState<string | null>(null);
  const [turnStatusText, setTurnStatusText] = useState<string>('Roll the die to begin');
  const [moveLog, setMoveLog] = useState<MoveLogEntry[]>([]);
  const [winner, setWinner] = useState<Player | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);

  const gameSessionRef = useRef<number>(0);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      sound.setEnabled(next);
      if (next) sound.playClick();
      return next;
    });
  };

  const handleUpdatePlayerName = (index: number, name: string) => {
    setPlayerConfigs((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, name } : p))
    );
  };

  const handleSelectCharacter = (playerIndex: number, characterId: CharacterId) => {
    setPlayerConfigs((prev) => {
      const currentCharId = prev[playerIndex].characterId;
      if (currentCharId === characterId) return prev;
      const otherIdx = prev.findIndex(
        (p, idx) => idx < playerCount && idx !== playerIndex && p.characterId === characterId
      );
      return prev.map((p, idx) => {
        if (idx === playerIndex) return { ...p, characterId };
        if (otherIdx !== -1 && idx === otherIdx) return { ...p, characterId: currentCharId };
        return p;
      });
    });
  };

  const handleToggleBot = (playerIndex: number) => {
    setPlayerConfigs((prev) =>
      prev.map((p, idx) => (idx === playerIndex ? { ...p, isBot: !p.isBot } : p))
    );
  };

  const handleUseCharacterNames = () => {
    setPlayerConfigs((prev) =>
      prev.map((p) => {
        const char = CHARACTERS.find((c) => c.id === p.characterId);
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
      const activePlayers: Player[] = configsToUse.slice(0, count).map((cfg, idx) => ({
        ...cfg,
        name: cfg.name.trim() || `Player ${idx + 1}`,
        position: 1,
        turnsTaken: 0,
        laddersClimbed: 0,
        snakesSlid: 0,
        sixesRolled: 0,
      }));

      setPlayers(activePlayers);
      setCurrentPlayerIndex(0);
      setDiceValue(6);
      setIsRolling(false);
      setIsAnimatingTurn(false);
      setActiveTraversal(null);
      setHighlightedConnectionId(null);
      setMoveLog([]);
      setWinner(null);
      setCameraPreset('overview');
      setPanelCollapsed(false);
      setTurnStatusText(`${activePlayers[0].name}'s turn to roll`);
      setPhase('PLAYING');
      sound.playGameStart();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [playerConfigs, playerCount]
  );

  const handleBackToSetup = () => {
    sound.playClick();
    gameSessionRef.current += 1;
    setIsRolling(false);
    setIsAnimatingTurn(false);
    setActiveTraversal(null);
    setHighlightedConnectionId(null);
    setWinner(null);
    setPhase('SETUP');
  };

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

  const executeTurn = useCallback(async () => {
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
    const roll = Math.floor(Math.random() * 6) + 1;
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
        setTurnStatusText(
          `Ladder! Climbing ${connection.from} → ${connection.to}`
        );
        sound.playLadder();
        event = 'ladder';
        eventDetail = `Ladder ${connection.from} → ${connection.to}`;
      } else if (connection.type === 'slide') {
        setTurnStatusText(
          `Slide! Swooshing ${connection.from} → ${connection.to}`
        );
        sound.playSlide();
        event = 'slide';
        eventDetail = `Slide ${connection.from} → ${connection.to}`;
      } else {
        setTurnStatusText(
          `Snake! Sliding ${connection.from} → ${connection.to}`
        );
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
          return {
            ...p,
            finishRank: players.length,
          };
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

  // Bot automatic turn trigger
  useEffect(() => {
    if (phase !== 'PLAYING' || isAnimatingTurn || isRolling || winner) return;
    const active = players[currentPlayerIndex];
    if (active?.isBot) {
      const timer = setTimeout(() => {
        executeTurn();
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [phase, isAnimatingTurn, isRolling, winner, players, currentPlayerIndex, executeTurn]);

  // Reliable Spacebar capture handler so Space ALWAYS rolls the dice (even if a button has focus!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'PLAYING' || rulesOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'KeyH' && !e.repeat) {
        sound.playClick();
        setPanelCollapsed((prev) => !prev);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || winner) return;
        const active = players[currentPlayerIndex];
        if (active && !active.isBot && !isAnimatingTurn && !isRolling) {
          executeTurn();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [
    phase,
    rulesOpen,
    winner,
    players,
    currentPlayerIndex,
    isAnimatingTurn,
    isRolling,
    executeTurn,
  ]);

  const activePlayer = players[currentPlayerIndex];
  const activeChar = activePlayer ? getCharacterById(activePlayer.characterId) : CHARACTERS[0];
  const latestMove = moveLog[0];
  const modeTitle = gameMode === 'slides' ? 'Slides & Ladders' : 'Snakes & Ladders';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F1EA] text-[#1F2421]">
      {/* Top Bar: Clean 3-zone Tabletop Header */}
      <header className="bg-[#FAF8F3] border-b border-[#E2DBCD] relative z-30 shrink-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="font-display text-base sm:text-xl font-bold text-[#1F2421] tracking-tight truncate min-w-0">
            {modeTitle}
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {phase !== 'SETUP' && (
              <>
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  aria-label="Restart game"
                  className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[#D7CFC1] bg-white text-xs sm:text-sm font-semibold text-[#3B423D] hover:bg-[#EFECE3] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Restart</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackToSetup}
                  aria-label="Change players"
                  className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-semibold hover:bg-[#275A42] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Players</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {phase === 'SETUP' ? (
          <SetupScreen
            gameMode={gameMode}
            totalSquares={totalSquares}
            playerCount={playerCount}
            players={playerConfigs}
            finishRule={finishRule}
            onChangeGameMode={setGameMode}
            onChangeTotalSquares={setTotalSquares}
            onChangePlayerCount={setPlayerCount}
            onUpdatePlayerName={handleUpdatePlayerName}
            onSelectCharacter={handleSelectCharacter}
            onToggleBot={handleToggleBot}
            onUseCharacterNames={handleUseCharacterNames}
            onChangeFinishRule={setFinishRule}
            onStartGame={() => startNewGame()}
          />
        ) : (
          <div className="flex-1 flex flex-col lg:flex-row h-[calc(100dvh-3.5rem)] min-h-0 overflow-hidden">
            {/* Left/Center: Unobstructed 3D Tabletop Viewport */}
            <div className="relative flex-1 min-w-0 min-h-[45dvh] lg:min-h-0 h-full overflow-hidden">
              <Board3DScene
                gameMode={gameMode}
                totalSquares={totalSquares}
                players={players}
                currentPlayerIndex={currentPlayerIndex}
                diceValue={diceValue}
                isRolling={isRolling}
                activeTraversal={activeTraversal}
                highlightedConnectionId={highlightedConnectionId}
                winnerId={winner?.id ?? null}
                cameraPreset={cameraPreset}
                onClickDice={() => {
                  if (!isAnimatingTurn && activePlayer && !activePlayer.isBot && !winner) {
                    executeTurn();
                  }
                }}
              />

              {/* Floating Top-Center Active Turn Name Tag */}
              {activePlayer && (
                <div
                  className="absolute top-2.5 sm:top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[calc(100%-1.5rem)]"
                  aria-live="polite"
                >
                  <div
                    style={{ borderColor: activeChar.accentColor }}
                    className="flex items-center gap-2.5 sm:gap-3 rounded-2xl bg-[#FAF8F3]/95 border-2 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-md"
                  >
                    <CharacterAvatar
                      characterId={activePlayer.characterId}
                      size={36}
                      isActive={!winner}
                      showCrown={activePlayer.finishRank === 1}
                    />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#1F2421] leading-tight truncate max-w-[165px] sm:max-w-[260px]">
                        {activePlayer.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] sm:text-xs text-[#5A605C] whitespace-nowrap">
                        <span
                          className="font-semibold"
                          style={{ color: activeChar.textColor }}
                        >
                          {winner
                            ? 'Finished'
                            : activePlayer.isBot
                              ? 'Bot Turn'
                              : 'Current Turn'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeChar.name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num font-semibold text-[#3B423D]">
                          Sq. {activePlayer.position}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Subtle Bottom-Left Orbit Hint */}
              <div className="hidden sm:block absolute bottom-3 left-3 z-10 pointer-events-none">
                <div className="rounded-xl bg-[#FAF8F3]/90 border border-[#D7CFC1] px-2.5 py-1 text-[11px] text-[#5A605C] shadow-xs">
                  Drag to orbit · Scroll to zoom · Space to roll
                </div>
              </div>

              {/* Expand Panel Button when Collapsed (thumb-zone on mobile, top-right on laptop) */}
              {panelCollapsed && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setPanelCollapsed(false);
                  }}
                  className="absolute bottom-3 right-3 lg:top-3 lg:bottom-auto z-20 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF8F3]/95 border border-[#D7CFC1] text-xs font-semibold text-[#1F2421] shadow-md flex items-center gap-1.5 cursor-pointer hover:bg-white"
                >
                  <PanelRightOpen className="w-4 h-4" />
                  <span>Show Controls</span>
                </button>
              )}
            </div>

            {/* Right Side (Laptop) / Bottom Tray (Mobile): Compact Game Control Sidebar */}
            {!panelCollapsed && activePlayer && (
              <aside
                aria-label="Game controls"
                className="w-full max-h-[46dvh] lg:max-h-none lg:w-[296px] shrink-0 bg-[#FAF8F3] border-t lg:border-t-0 lg:border-l border-[#E2DBCD] p-3 sm:p-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-2.5 sm:gap-3 overflow-y-auto z-20"
              >
                {/* Current Turn Header + Collapse Toggle */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAE4D7]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CharacterAvatar
                      characterId={activePlayer.characterId}
                      size={36}
                      isActive
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1F2421] truncate">
                        {activePlayer.name}
                      </div>
                      <div className="text-[11px] text-[#5A605C] truncate">
                        {turnStatusText}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setPanelCollapsed(true);
                    }}
                    title="Hide controls (H)"
                    aria-label="Hide controls"
                    className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center text-[#5A605C] hover:bg-[#ECE7DB] hover:text-[#1F2421] shrink-0 cursor-pointer"
                  >
                    <PanelRightClose className="w-4 h-4" />
                  </button>
                </div>

                {/* Compact Dice & Roll Action */}
                <Dice3D
                  compact
                  value={diceValue}
                  isRolling={isRolling}
                  disabled={
                    isAnimatingTurn || activePlayer.isBot || Boolean(winner)
                  }
                  accentColor={activeChar.accentColor}
                  onRoll={executeTurn}
                  buttonLabel={
                    activePlayer.isBot
                      ? 'Bot rolling...'
                      : isAnimatingTurn
                        ? 'Moving...'
                        : `Roll (${activePlayer.name})`
                  }
                />

                {/* Compact Camera Angle Switcher */}
                <div className="pt-2 border-t border-[#EAE4D7] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#616762] flex items-center gap-1 shrink-0">
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </span>
                  <div
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#ECE7DB]"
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
                          }}
                          aria-pressed={selected}
                          className={`min-h-[36px] lg:min-h-[30px] px-2.5 lg:px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            selected
                              ? 'bg-white text-[#1F2421] shadow-xs'
                              : 'text-[#5A605C] hover:text-[#1F2421]'
                          }`}
                        >
                          {cam.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact 2–6 Players Standings (2 columns on mobile, 1 column on laptop) */}
                <div className="pt-2 border-t border-[#EAE4D7]">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#616762] mb-1.5">
                    <span>Players ({players.length})</span>
                    <span>Goal: {totalSquares}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-1">
                    {players.map((p, idx) => {
                      const isFinished = p.finishRank !== undefined;
                      const isCurrent =
                        idx === currentPlayerIndex && !winner && !isFinished;
                      const char = getCharacterById(p.characterId);
                      return (
                        <div
                          key={p.id}
                          style={
                            isCurrent
                              ? { borderColor: char.accentColor }
                              : undefined
                          }
                          className={`flex items-center justify-between gap-1.5 sm:gap-2 px-2 py-1.5 rounded-lg border transition-colors ${
                            isCurrent
                              ? 'bg-white shadow-xs'
                              : isFinished
                                ? 'bg-[#EAE4D7]/60 border-transparent opacity-80'
                                : 'bg-[#F3EFE5]/70 border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <CharacterAvatar
                              characterId={p.characterId}
                              size={24}
                              isActive={isCurrent}
                              showCrown={p.finishRank === 1}
                            />
                            <span className="text-xs font-semibold text-[#1F2421] truncate">
                              {p.name}
                            </span>
                            {isCurrent && (
                              <span
                                className="hidden lg:inline text-[10px] font-bold shrink-0"
                                style={{ color: char.textColor }}
                              >
                                Turn
                              </span>
                            )}
                          </div>
                          {isFinished && p.finishRank ? (
                            <span
                              className={`font-mono-num text-xs font-bold shrink-0 ${
                                p.finishRank === 1
                                  ? 'text-[#9C6608]'
                                  : p.finishRank === players.length
                                    ? 'text-[#C84B31]'
                                    : 'text-[#2F6B4F]'
                              }`}
                            >
                              {formatOrdinal(p.finishRank)}
                            </span>
                          ) : (
                            <span className="font-mono-num text-xs font-bold text-[#3B423D] shrink-0">
                              Sq.{p.position}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Latest Move Log */}
                {latestMove && (
                  <div className="mt-auto pt-2.5 border-t border-[#EAE4D7] text-[11px] text-[#5A605C]">
                    <span className="font-semibold text-[#1F2421]">Last:</span>{' '}
                    {latestMove.playerName} rolled{' '}
                    <span className="font-mono-num font-semibold text-[#1F2421]">
                      {latestMove.roll}
                    </span>{' '}
                    <span className="font-mono-num">
                      ({latestMove.from}→{latestMove.to})
                    </span>
                    {latestMove.eventDetail && (
                      <div className="text-[11px] font-medium text-[#2F6B4F] mt-0.5">
                        {latestMove.eventDetail}
                      </div>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
      </main>

      <RulesModal
        isOpen={rulesOpen}
        gameMode={gameMode}
        totalSquares={totalSquares}
        finishRule={finishRule}
        onClose={() => setRulesOpen(false)}
      />

      {phase === 'GAME_OVER' && winner && (
        <VictoryModal
          gameMode={gameMode}
          totalSquares={totalSquares}
          winner={winner}
          players={players}
          onPlayAgain={() => startNewGame()}
          onChangePlayers={handleBackToSetup}
        />
      )}
    </div>
  );
}
