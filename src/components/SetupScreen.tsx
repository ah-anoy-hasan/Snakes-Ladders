import React, { useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  Compass,
  Copy,
  Flag,
  Globe,
  Lock,
  LogOut,
  Minus,
  Play,
  Plus,
  Share2,
  Shuffle,
  Sparkles,
  User,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  BOARD_SIZE_PRESETS,
  clampTotalSquares,
  getBoardDimensions,
  MAX_TOTAL_SQUARES,
  MIN_TOTAL_SQUARES,
} from '../data/board';
import { getCharacterById, getCharacterPoolForMode } from '../data/characters';
import { LUDO_COLORS, getLudoColorsForPlayerCount } from '../data/ludo';
import {
  CharacterId,
  FinishRule,
  GameMode,
  OnlineRoomState,
  PlayerConfig,
} from '../types/game';
import { sound } from '../utils/sound';
import { CharacterAvatar } from './CharacterAvatar';
import { getInviteUrlForRoom } from './OnlineModals';

interface SetupScreenProps {
  gameMode: GameMode;
  totalSquares: number;
  playerCount: number;
  players: PlayerConfig[];
  finishRule: FinishRule;
  monopolyStartingCash: number;
  monopolyFreeParkingPot: boolean;
  ludoTokensPerPlayer: number;
  isOnlineMode: boolean;
  onlineRoom: OnlineRoomState | null;
  localClientId: string;
  roomError?: string | null;
  wasRemovedFromLobby?: boolean;
  onToggleOnlineMode: (online: boolean) => void;
  onJoinRoomCode: (roomId: string) => void;
  onOpenInvite: () => void;
  onClaimLobbySeat: (seatIndex?: number) => void;
  onRemovePlayer: (playerIndex: number) => void;
  onRemoveUnreadyAndStart: () => void;
  onLeaveOnlineRoom: () => void;
  onChangeGameMode: (mode: GameMode) => void;
  onChangeTotalSquares: (total: number) => void;
  onChangePlayerCount: (count: number) => void;
  onUpdatePlayerName: (index: number, name: string) => void;
  onSelectCharacter: (playerIndex: number, characterId: CharacterId) => void;
  onToggleBot: (playerIndex: number) => void;
  onToggleReady: (playerIndex: number) => void;
  onUseCharacterNames: () => void;
  onChangeFinishRule: (rule: FinishRule) => void;
  onChangeMonopolyStartingCash: (cash: number) => void;
  onChangeMonopolyFreeParkingPot: (pot: boolean) => void;
  onChangeLudoTokensPerPlayer: (count: number) => void;
  onStartGame: () => void;
}

const GAME_CARDS: Array<{
  id: GameMode;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'snakes',
    title: 'Snakes & Ladders',
    subtitle: 'Classic 3D coiled snakes & ladders',
    icon: Sparkles,
  },
  {
    id: 'slides',
    title: 'Slides & Ladders',
    subtitle: '3D playground chutes & ladders',
    icon: Compass,
  },
  {
    id: 'monopoly',
    title: 'Monopoly',
    subtitle: 'Properties, rent, houses & Chance',
    icon: Building2,
  },
  {
    id: 'ludo',
    title: 'Ludo',
    subtitle: 'Cross-track race, captures & home',
    icon: Flag,
  },
];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  gameMode,
  totalSquares,
  playerCount,
  players,
  finishRule,
  monopolyStartingCash,
  monopolyFreeParkingPot,
  ludoTokensPerPlayer,
  isOnlineMode,
  onlineRoom,
  localClientId,
  roomError,
  wasRemovedFromLobby,
  onToggleOnlineMode,
  onJoinRoomCode,
  onOpenInvite,
  onClaimLobbySeat,
  onRemovePlayer,
  onRemoveUnreadyAndStart,
  onLeaveOnlineRoom,
  onChangeGameMode,
  onChangeTotalSquares,
  onChangePlayerCount,
  onUpdatePlayerName,
  onSelectCharacter,
  onToggleBot,
  onToggleReady,
  onUseCharacterNames,
  onChangeFinishRule,
  onChangeMonopolyStartingCash,
  onChangeMonopolyFreeParkingPot,
  onChangeLudoTokensPerPlayer,
  onStartGame,
}) => {
  const isLudo = gameMode === 'ludo';
  const isMonopoly = gameMode === 'monopoly';
  const isSnakesOrSlides = gameMode === 'snakes' || gameMode === 'slides';

  const effectivePlayerCount = isLudo ? Math.min(4, playerCount) : playerCount;
  const availableCounts = isLudo ? [2, 3, 4] : [2, 3, 4, 5, 6];
  const activePlayers = players.slice(0, effectivePlayerCount);
  const occupiedCount = activePlayers.filter(
    (p) => Boolean(p.ownerClientId || p.isBot)
  ).length;
  const joinedHumans = activePlayers.filter((p) => Boolean(p.ownerClientId));
  const readyHumansCount = joinedHumans.filter((p) => Boolean(p.isReady)).length;
  const allJoinedReady =
    occupiedCount >= 2 && joinedHumans.every((p) => Boolean(p.isReady));
  const canStartOnlineMatch =
    !isOnlineMode || (Boolean(onlineRoom) && allJoinedReady);
  const ludoColors = getLudoColorsForPlayerCount(effectivePlayerCount);
  const characterPool = getCharacterPoolForMode(gameMode);

  const isHost = !isOnlineMode || !onlineRoom || onlineRoom.hostClientId === localClientId;
  const hasMySeat = !isOnlineMode || !onlineRoom || activePlayers.some((p) => p.ownerClientId === localClientId);
  const hasClaimableOpenSeat = activePlayers.some((p) => !p.ownerClientId && !p.isBot) || activePlayers.some((p) => p.isBot && !p.ownerClientId);
  const unreadyGuests = isOnlineMode && onlineRoom
    ? activePlayers.filter(
        (p, idx) =>
          idx > 0 &&
          Boolean(p.ownerClientId) &&
          p.ownerClientId !== onlineRoom.hostClientId &&
          !p.isReady
      )
    : [];
  const readyIfHostStartsCount = isOnlineMode && onlineRoom
    ? activePlayers.filter(
        (p) =>
          p.isBot ||
          (Boolean(p.ownerClientId) &&
            (p.ownerClientId === onlineRoom.hostClientId || Boolean(p.isReady)))
      ).length
    : 0;
  const canRemoveUnreadyAndStart =
    isOnlineMode &&
    isHost &&
    Boolean(onlineRoom) &&
    unreadyGuests.length > 0 &&
    readyIfHostStartsCount >= 2;
  const [joinCodeDraft, setJoinCodeDraft] = useState<string>('');
  const [copiedQuick, setCopiedQuick] = useState<boolean>(false);

  const { cols, rows } = getBoardDimensions(totalSquares);
  const [customDraft, setCustomDraft] = useState<string>(String(totalSquares));

  useEffect(() => {
    setCustomDraft(String(totalSquares));
  }, [totalSquares]);

  const commitCustomBlocks = () => {
    if (!isHost) return;
    const parsed = parseInt(customDraft, 10);
    const clamped = clampTotalSquares(Number.isNaN(parsed) ? totalSquares : parsed);
    setCustomDraft(String(clamped));
    if (clamped !== totalSquares) {
      sound.playClick();
      onChangeTotalSquares(clamped);
    }
  };

  const activeGameLabel =
    GAME_CARDS.find((g) => g.id === gameMode)?.title ?? 'Snakes & Ladders';

  const handleQuickCopyLink = async () => {
    if (!onlineRoom) return;
    sound.playClick();
    const url = getInviteUrlForRoom(onlineRoom.roomId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedQuick(true);
      window.setTimeout(() => setCopiedQuick(false), 2200);
    } catch {
      onOpenInvite();
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      {/* Intro Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-[#E2DBCD]">
        <div>
          <p className="text-[11px] sm:text-xs font-medium text-[#2F6B4F]">
            Classic Board Games · 3D Tabletop Collection
          </p>
          <h1
            className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#1F2421] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Choose a Game, Players &amp; 3D Characters
          </h1>
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-base text-[#5A605C] max-w-2xl">
            Play locally or invite friends online with a shareable match link across Snakes &amp; Ladders, Slides &amp; Ladders, Monopoly, and Ludo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto shrink-0">
          {!isOnlineMode && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onUseCharacterNames();
              }}
              className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 py-2 rounded-xl border border-[#D7CFC1] bg-[#FAF8F3] text-xs sm:text-sm font-medium text-[#3B423D] hover:bg-[#EFECE3] transition-colors flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Fill Cute Names</span>
            </button>
          )}
          <button
            type="button"
            disabled={!isHost || !canStartOnlineMatch}
            onClick={onStartGame}
            className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-[44px] px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-semibold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current shrink-0" />
            <span>
              {!isHost
                ? 'Waiting for Host...'
                : isOnlineMode && occupiedCount < 2
                  ? 'Need 2+ Players'
                  : isOnlineMode && !allJoinedReady
                    ? `Ready (${readyHumansCount}/${joinedHumans.length})`
                    : 'Start Game'}
            </span>
          </button>
        </div>
      </div>

      {/* Play Mode Bar: Local vs Online Multiplayer + Invite / Join */}
      <div className="mt-4 rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECE7DB]"
              role="group"
              aria-label="Play mode"
            >
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onToggleOnlineMode(false);
                }}
                aria-pressed={!isOnlineMode}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  !isOnlineMode
                    ? 'bg-white text-[#1F2421] shadow-sm'
                    : 'text-[#5A605C] hover:text-[#1F2421]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Local / Pass &amp; Play</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onToggleOnlineMode(true);
                }}
                aria-pressed={isOnlineMode}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  isOnlineMode
                    ? 'bg-[#2F6B4F] text-white shadow-sm'
                    : 'text-[#5A605C] hover:text-[#1F2421]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Online Multiplayer</span>
              </button>
            </div>

            {isOnlineMode && (
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1.5 rounded-lg bg-[#E8F3EC] border border-[#BFD9C9] font-mono-num text-xs font-bold text-[#1F563D]">
                  {onlineRoom
                    ? `Room ${onlineRoom.roomId} · ${readyHumansCount}/${joinedHumans.length} Ready`
                    : 'Creating room...'}
                </span>
                {onlineRoom && !isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onLeaveOnlineRoom();
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#CFC5B4] text-xs font-bold text-[#7A3107] hover:bg-[#FDF1E8] flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Leave</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Join an existing Room by Code */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleaned = joinCodeDraft.trim().toUpperCase();
              if (cleaned.length >= 4) {
                sound.playClick();
                onJoinRoomCode(cleaned);
              }
            }}
            className="flex items-center gap-1.5 w-full sm:w-auto"
          >
            <input
              type="text"
              maxLength={10}
              value={joinCodeDraft}
              onChange={(e) => setJoinCodeDraft(e.target.value.toUpperCase())}
              placeholder="Room code..."
              aria-label="Join room code"
              className="flex-1 sm:w-32 min-h-[36px] px-2.5 py-1 rounded-xl bg-white border border-[#CFC5B4] font-mono-num text-xs font-bold text-[#141816] placeholder:font-sans placeholder:font-normal placeholder:text-[#9CA09B] focus:outline-none focus:border-[#2F6B4F]"
            />
            <button
              type="submit"
              disabled={joinCodeDraft.trim().length < 4}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#EFECE3] border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#E2DBCD] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Join Room
            </button>
          </form>
        </div>

        {/* Always-visible Shareable Invite Link Bar when Online Multiplayer is active */}
        {isOnlineMode && (
          <div className="pt-2.5 border-t border-[#E6DFD2] flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-bold text-[#2C332F] shrink-0">
              Shareable Invite Link:
            </span>
            {onlineRoom ? (
              <div className="flex flex-1 flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
                <input
                  type="text"
                  readOnly
                  value={getInviteUrlForRoom(onlineRoom.roomId)}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Shareable online game link"
                  className="flex-1 min-w-[160px] min-h-[36px] px-2.5 py-1 rounded-xl bg-white border border-[#CFC5B4] font-mono-num text-xs text-[#141816] focus:outline-none focus:border-[#2F6B4F]"
                />
                <button
                  type="button"
                  onClick={handleQuickCopyLink}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-white border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#EFECE3] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedQuick ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#2F6B4F]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#2F6B4F]" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onOpenInvite();
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#2F6B4F] text-white text-xs font-bold hover:bg-[#275A42] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Invite</span>
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-[#5A605C]">
                Generating live multiplayer room link...
              </span>
            )}
          </div>
        )}
      </div>

      {/* 4-Game Selector Grid */}
      <div className="mt-4 sm:mt-6">
        <h2 className="text-xs font-semibold text-[#616762] mb-2">
          Select Board Game
        </h2>
        <div
          className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3"
          role="radiogroup"
          aria-label="Select board game"
        >
          {GAME_CARDS.map((card) => {
            const Icon = card.icon;
            const selected = gameMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!isHost}
                onClick={() => {
                  if (!isHost) return;
                  sound.playClick();
                  onChangeGameMode(card.id);
                }}
                className={`text-left rounded-xl sm:rounded-2xl border p-2.5 sm:p-4 transition-all flex flex-col sm:flex-row items-start gap-2 sm:gap-3 ${
                  !isHost ? 'opacity-75 cursor-not-allowed ' : 'cursor-pointer '
                }${
                  selected
                    ? 'bg-white border-[#2F6B4F] ring-2 ring-[#2F6B4F]/20 shadow-sm'
                    : 'bg-[#FAF8F3] border-[#E2DBCD] hover:bg-white hover:border-[#CFC5B3]'
                }`}
              >
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    selected
                      ? 'bg-[#2F6B4F] text-white'
                      : 'bg-[#ECE7DB] text-[#4C524E]'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#1F2421] leading-snug">
                    {card.title}
                  </div>
                  <div className="mt-0.5 text-[11px] sm:text-xs text-[#616762] leading-snug">
                    {card.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode-Specific Controls Grid */}
      <div className="mt-4 sm:mt-5 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        {/* Player Count Selector */}
        <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3.5 sm:p-5">
          <div className="flex flex-col gap-2.5 sm:gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2421]">
                {isOnlineMode ? 'Max Invited Players' : 'Number of Players'}
              </h2>
              <p className="text-xs text-[#616762] mt-0.5">
                {isOnlineMode
                  ? `Share the link — each joined player edits their name, picks a character & taps Ready (${readyHumansCount}/${joinedHumans.length} ready)`
                  : isLudo
                    ? 'Choose from 2 up to 4 players for Ludo'
                    : 'Choose from 2 up to 6 players'}
              </p>
            </div>
            <div
              className={`grid ${isLudo ? 'grid-cols-3' : 'grid-cols-5'} gap-1 p-1 rounded-xl bg-[#ECE7DB]`}
              role="group"
              aria-label="Number of players"
            >
              {availableCounts.map((count) => {
                const selected = effectivePlayerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      if (!isHost) return;
                      sound.playClick();
                      onChangePlayerCount(count);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[38px] sm:min-h-[40px] px-2 rounded-lg font-mono-num text-sm font-semibold transition-all disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                      selected
                        ? 'bg-[#2F6B4F] text-white shadow-sm'
                        : 'text-[#4C524E] hover:text-[#1F2421] hover:bg-[#E2DBCD]/60'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Game-Specific Rules Card */}
        {isSnakesOrSlides && (
          <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3.5 sm:p-5">
            <div className="flex flex-col gap-2.5 sm:gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#1F2421]">
                  Square {totalSquares} Rule
                </h2>
                <p className="text-xs text-[#616762] mt-0.5">
                  {finishRule === 'exact_stay'
                    ? `Must roll exact number to land on ${totalSquares}`
                    : finishRule === 'exact_bounce'
                      ? `Extra steps bounce back from ${totalSquares}`
                      : `Any roll reaching ${totalSquares} finishes immediately`}
                </p>
              </div>
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#ECE7DB]"
                role="group"
                aria-label="Finish rule"
              >
                {[
                  { id: 'exact_stay' as const, label: 'Exact' },
                  { id: 'exact_bounce' as const, label: 'Bounce' },
                  { id: 'any_reach' as const, label: 'Easy' },
                ].map((opt) => {
                  const selected = finishRule === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        if (!isHost) return;
                        sound.playClick();
                        onChangeFinishRule(opt.id);
                      }}
                      aria-pressed={selected}
                      className={`min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                        selected
                          ? 'bg-white text-[#1F2421] shadow-sm'
                          : 'text-[#5A605C] hover:text-[#1F2421]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {isMonopoly && (
          <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3.5 sm:p-5">
            <div className="flex flex-col gap-2.5 sm:gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#1F2421]">
                    Starting Cash &amp; Rules
                  </h2>
                  <p className="text-xs text-[#616762] mt-0.5">
                    ${monopolyStartingCash.toLocaleString()} bankroll ·{' '}
                    {monopolyFreeParkingPot ? 'Free Parking Pot On' : 'Classic Free Parking'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECE7DB]"
                  role="group"
                  aria-label="Starting cash"
                >
                  {[
                    { val: 1500, label: '$1,500' },
                    { val: 1000, label: '$1,000' },
                  ].map((opt) => {
                    const selected = monopolyStartingCash === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          if (!isHost) return;
                          sound.playClick();
                          onChangeMonopolyStartingCash(opt.val);
                        }}
                        aria-pressed={selected}
                        className={`min-h-[40px] px-2 rounded-lg font-mono-num text-xs font-semibold transition-all disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                          selected
                            ? 'bg-[#2F6B4F] text-white shadow-sm'
                            : 'text-[#4C524E] hover:text-[#1F2421]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECE7DB]"
                  role="group"
                  aria-label="Free Parking mode"
                >
                  {[
                    { val: false, label: 'Standard' },
                    { val: true, label: 'Cash Pot' },
                  ].map((opt) => {
                    const selected = monopolyFreeParkingPot === opt.val;
                    return (
                      <button
                        key={String(opt.val)}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          if (!isHost) return;
                          sound.playClick();
                          onChangeMonopolyFreeParkingPot(opt.val);
                        }}
                        aria-pressed={selected}
                        className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                          selected
                            ? 'bg-white text-[#1F2421] shadow-sm'
                            : 'text-[#5A605C] hover:text-[#1F2421]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {isLudo && (
          <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3.5 sm:p-5">
            <div className="flex flex-col gap-2.5 sm:gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#1F2421]">
                  Tokens per Player
                </h2>
                <p className="text-xs text-[#616762] mt-0.5">
                  {ludoTokensPerPlayer === 4
                    ? '4 tokens per player (Classic Ludo)'
                    : '2 tokens per player (Quick Race)'}
                </p>
              </div>
              <div
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#ECE7DB]"
                role="group"
                aria-label="Tokens per player"
              >
                {[
                  { count: 4, label: '4 Tokens (Classic)' },
                  { count: 2, label: '2 Tokens (Quick)' },
                ].map((opt) => {
                  const selected = ludoTokensPerPlayer === opt.count;
                  return (
                    <button
                      key={opt.count}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        if (!isHost) return;
                        sound.playClick();
                        onChangeLudoTokensPerPlayer(opt.count);
                      }}
                      aria-pressed={selected}
                      className={`min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                        selected
                          ? 'bg-[#2F6B4F] text-white shadow-sm'
                          : 'text-[#4C524E] hover:text-[#1F2421]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Total Blocks Selector (Snakes & Ladders / Slides & Ladders only) */}
        {isSnakesOrSlides && (
          <div className="md:col-span-2 rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-3.5 sm:p-5">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-[#1F2421]">
                    Total Blocks
                  </h2>
                  <p className="text-xs text-[#616762] mt-0.5">
                    {totalSquares === 100
                      ? '100 blocks · 10×10 grid (Default)'
                      : `${totalSquares} blocks · ${cols}×${rows} grid`}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isHost) return;
                      const next = clampTotalSquares(totalSquares - 10);
                      if (next !== totalSquares) {
                        sound.playClick();
                        onChangeTotalSquares(next);
                      }
                    }}
                    disabled={!isHost || totalSquares <= MIN_TOTAL_SQUARES}
                    aria-label="Decrease blocks by 10"
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg border border-[#D7CFC1] bg-white flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <label htmlFor="custom-total-blocks" className="sr-only">
                    Custom total blocks
                  </label>
                  <input
                    id="custom-total-blocks"
                    type="number"
                    inputMode="numeric"
                    disabled={!isHost}
                    min={MIN_TOTAL_SQUARES}
                    max={MAX_TOTAL_SQUARES}
                    value={customDraft}
                    onChange={(e) => {
                      if (!isHost) return;
                      const val = e.target.value;
                      setCustomDraft(val);
                      const parsed = parseInt(val, 10);
                      if (
                        !Number.isNaN(parsed) &&
                        parsed >= MIN_TOTAL_SQUARES &&
                        parsed <= MAX_TOTAL_SQUARES
                      ) {
                        onChangeTotalSquares(parsed);
                      }
                    }}
                    onBlur={commitCustomBlocks}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitCustomBlocks();
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-14 h-10 sm:h-9 px-1.5 rounded-lg border border-[#D7CFC1] bg-white text-center font-mono-num text-xs font-semibold text-[#1F2421] disabled:opacity-65 focus:outline-none focus:border-[#2F6B4F]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!isHost) return;
                      const next = clampTotalSquares(totalSquares + 10);
                      if (next !== totalSquares) {
                        sound.playClick();
                        onChangeTotalSquares(next);
                      }
                    }}
                    disabled={!isHost || totalSquares >= MAX_TOTAL_SQUARES}
                    aria-label="Increase blocks by 10"
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg border border-[#D7CFC1] bg-white flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#ECE7DB]"
                role="group"
                aria-label="Board total blocks presets"
              >
                {BOARD_SIZE_PRESETS.map((preset) => {
                  const selected = totalSquares === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        if (!isHost) return;
                        sound.playClick();
                        onChangeTotalSquares(preset.value);
                      }}
                      aria-pressed={selected}
                      className={`min-h-[40px] px-1.5 sm:px-2 rounded-lg font-mono-num text-xs font-semibold transition-all whitespace-nowrap disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer ${
                        selected
                          ? 'bg-[#2F6B4F] text-white shadow-sm'
                          : 'text-[#4C524E] hover:text-[#1F2421] hover:bg-[#E2DBCD]/60'
                      }`}
                    >
                      {preset.value === 100 ? (
                        <>
                          <span className="sm:hidden">100</span>
                          <span className="hidden sm:inline">100 (Default)</span>
                        </>
                      ) : (
                        preset.label
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Online Lobby Status / Unseated / Error Banners */}
      {isOnlineMode && roomError && (
        <div className="mt-4 rounded-xl bg-[#FDF1E8] border border-[#D98245] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#7A3107]">
          {roomError}
        </div>
      )}

      {isOnlineMode && onlineRoom && !hasMySeat && (
        <div className="mt-4 rounded-2xl bg-[#FFF7EC] border-2 border-[#D98245] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs sm:text-sm font-bold text-[#7A3107]">
              {wasRemovedFromLobby
                ? 'You were removed from your seat by the host.'
                : 'You are currently not seated in this lobby.'}
            </div>
            <p className="mt-0.5 text-xs text-[#5A605C]">
              {hasClaimableOpenSeat
                ? 'Tap Take Open Seat below to claim a seat, change your name, pick a character, and tap Ready.'
                : `All ${effectivePlayerCount} player seats are currently filled. Ask the host to remove an unready player or add another seat.`}
            </p>
          </div>
          {hasClaimableOpenSeat && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClaimLobbySeat();
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-bold hover:bg-[#275A42] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>Take Open Seat</span>
            </button>
          )}
        </div>
      )}

      {/* Player Roster Grid */}
      <div className="mt-4 sm:mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {activePlayers.map((player, index) => {
          const activeCharId = isMonopoly
            ? player.monopolyCharacterId
            : player.characterId;
          const char = getCharacterById(activeCharId);
          const ludoColorId = isLudo ? ludoColors[index] : null;
          const ludoColorCfg = ludoColorId ? LUDO_COLORS[ludoColorId] : null;

          const isMySeat = player.ownerClientId === localClientId;
          const canEditSeat =
            !isOnlineMode || isMySeat || (isHost && !player.ownerClientId);
          const seatStatusLabel = isOnlineMode
            ? isMySeat
              ? 'You'
              : player.isBot
                ? 'Bot'
                : player.ownerClientId
                  ? player.ownerClientId === onlineRoom?.hostClientId
                    ? 'Host'
                    : 'Friend'
                  : 'Open Seat'
            : null;

          return (
            <div
              key={player.id}
              className={`rounded-2xl bg-[#FAF8F3] border p-3.5 sm:p-5 flex flex-col justify-between transition-shadow hover:shadow-sm ${
                isMySeat ? 'border-[#2F6B4F] ring-1 ring-[#2F6B4F]/25' : 'border-[#E2DBCD]'
              }`}
            >
              <div>
                <div className="flex items-start gap-2.5 sm:gap-3.5">
                  <CharacterAvatar
                    characterId={activeCharId}
                    className="w-11 h-11 sm:w-[60px] sm:h-[60px]"
                    isActive
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] sm:text-xs font-semibold text-[#616762] truncate">
                        Player {index + 1} · {char.name}
                        {ludoColorCfg ? ` · ${ludoColorCfg.label} Yard` : ` (${char.species})`}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {seatStatusLabel && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                              isMySeat
                                ? 'bg-[#E8F3EC] text-[#1F563D]'
                                : player.ownerClientId
                                  ? 'bg-[#EAE5D9] text-[#2C332F]'
                                  : 'bg-[#F4F0E7] text-[#616762]'
                            }`}
                          >
                            {seatStatusLabel}
                          </span>
                        )}
                        {isOnlineMode && player.ownerClientId && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                              player.isReady
                                ? 'bg-[#2F6B4F] text-white'
                                : 'bg-[#FDF1E8] text-[#9A420C]'
                            }`}
                          >
                            {player.isReady ? 'Ready' : 'Not Ready'}
                          </span>
                        )}
                        {isOnlineMode &&
                          isHost &&
                          index > 0 &&
                          player.ownerClientId &&
                          player.ownerClientId !== onlineRoom?.hostClientId &&
                          !player.isReady && (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                onRemovePlayer(index);
                              }}
                              title={`Remove ${player.name} from the lobby`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FDECEA] border border-[#E5A9A2] text-[10px] font-bold text-[#A52A1A] hover:bg-[#FADAD6] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          )}
                        {index > 0 && (!isOnlineMode || (!player.ownerClientId && isHost)) && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              onToggleBot(index);
                            }}
                            title={
                              player.isBot
                                ? 'Switch to Human player'
                                : 'Switch to Computer Bot'
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              player.isBot
                                ? 'bg-[#EAE5D9] text-[#2F6B4F]'
                                : 'text-[#616762] hover:bg-[#ECE7DB] hover:text-[#1F2421]'
                            }`}
                          >
                            {player.isBot ? (
                              <>
                                <Bot className="w-3.5 h-3.5" />
                                <span>Bot</span>
                              </>
                            ) : (
                              <>
                                <User className="w-3.5 h-3.5" />
                                <span>Human</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <label htmlFor={`player-name-${index}`} className="sr-only">
                      Player {index + 1} Name
                    </label>
                    <input
                      id={`player-name-${index}`}
                      type="text"
                      maxLength={18}
                      disabled={!canEditSeat}
                      value={player.name}
                      onChange={(e) => onUpdatePlayerName(index, e.target.value)}
                      placeholder={
                        isOnlineMode && !player.ownerClientId && !player.isBot
                          ? 'Waiting for friend via link...'
                          : `Player ${index + 1}`
                      }
                      className="mt-1.5 w-full min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-white border border-[#D7CFC1] text-sm font-semibold text-[#1F2421] placeholder:text-[#9CA09B] disabled:bg-[#F3EFE7] disabled:text-[#5A605C] focus:outline-none focus:border-[#2F6B4F] focus:ring-2 focus:ring-[#2F6B4F]/15"
                    />
                  </div>
                </div>

                {/* Character Picker */}
                <div className="mt-3 sm:mt-4 pt-3 border-t border-[#ECE6DA]">
                  <p className="text-[11px] sm:text-xs font-medium text-[#616762] mb-2">
                    {isMonopoly ? 'Choose 3D Human Character' : 'Choose 3D Character'}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                    {characterPool.map((option, charIdx) => {
                      const isPickedByThis = activeCharId === option.id;
                      const takenByIdx = activePlayers.findIndex((p, idx) => {
                        const otherCharId = isMonopoly
                          ? p.monopolyCharacterId
                          : p.characterId;
                        return idx !== index && otherCharId === option.id;
                      });
                      const takenPlayer =
                        takenByIdx !== -1 ? activePlayers[takenByIdx] : null;
                      const isLockedOnline = Boolean(
                        isOnlineMode &&
                          takenPlayer &&
                          (takenPlayer.ownerClientId || takenPlayer.isBot)
                      );
                      const isTakenByOther = takenByIdx !== -1;

                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={!canEditSeat || isLockedOnline}
                          onClick={() => {
                            if (!canEditSeat || isLockedOnline) return;
                            sound.playCharacterPick(charIdx);
                            onSelectCharacter(index, option.id);
                          }}
                          title={
                            isLockedOnline
                              ? `${option.name} is already taken by ${takenPlayer?.name}`
                              : isTakenByOther
                                ? `${option.name} (${option.species}) — click to swap with Player ${takenByIdx + 1}`
                                : `${option.name} (${option.species})`
                          }
                          aria-label={`Select ${option.name} for Player ${index + 1}`}
                          aria-pressed={isPickedByThis}
                          className={`relative flex flex-col items-center justify-center py-1.5 px-0.5 sm:py-2 sm:px-1 rounded-xl border transition-all ${
                            !canEditSeat || isLockedOnline
                              ? 'cursor-not-allowed '
                              : 'cursor-pointer '
                          }${
                            isPickedByThis
                              ? 'bg-white border-[#2F6B4F] ring-2 ring-[#2F6B4F]/20 shadow-xs'
                              : isLockedOnline
                                ? 'bg-[#EFECE3]/65 border-transparent opacity-45'
                                : isTakenByOther
                                  ? 'bg-[#F1EDE4]/70 border-transparent opacity-60 hover:opacity-90 hover:border-[#D7CFC1]'
                                  : 'bg-[#F4F0E7] border-transparent hover:bg-white hover:border-[#D7CFC1]'
                          }`}
                        >
                          <CharacterAvatar
                            characterId={option.id}
                            className="w-7 h-7 sm:w-[34px] sm:h-[34px]"
                          />
                          <span className="mt-1 text-[10px] sm:text-[11px] font-medium text-[#3B423D] truncate max-w-full">
                            {option.name}
                          </span>
                          {isLockedOnline ? (
                            <span className="absolute top-0.5 right-1 inline-flex items-center gap-0.5 text-[8px] font-bold text-[#7A3107]">
                              <Lock className="w-2.5 h-2.5" />
                            </span>
                          ) : (
                            isTakenByOther && (
                              <span className="absolute top-0.5 right-1 text-[9px] font-mono-num font-bold text-[#616762]">
                                P{takenByIdx + 1}
                              </span>
                            )
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ready Toggle Button on your own seat in Online Multiplayer */}
                {isOnlineMode && isMySeat && (
                  <div className="mt-3 pt-2.5 border-t border-[#ECE6DA]">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onToggleReady(index);
                      }}
                      aria-pressed={Boolean(player.isReady)}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        player.isReady
                          ? 'bg-[#E8F3EC] border-2 border-[#2F6B4F] text-[#1F563D] hover:bg-[#DCEEE3]'
                          : 'bg-[#2F6B4F] text-white shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5'
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{player.isReady ? 'Ready (Tap to Unready)' : 'Tap to Ready'}</span>
                    </button>
                  </div>
                )}

                {/* Join Open Seat Button if a connected player has no seat yet */}
                {isOnlineMode && !hasMySeat && !player.ownerClientId && !player.isBot && (
                  <div className="mt-3 pt-2.5 border-t border-[#ECE6DA]">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onClaimLobbySeat(index);
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-bold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span>Join This Seat</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Start CTA */}
      <div className="mt-5 sm:mt-7 flex flex-col items-center gap-2.5">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
          <button
            type="button"
            disabled={!isHost || !canStartOnlineMatch}
            onClick={onStartGame}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[48px] px-4 sm:px-8 py-2.5 sm:py-3 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-base font-semibold shadow-[0_4px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span className="truncate">
              {!isHost
                ? `Waiting for Host to start ${activeGameLabel}...`
                : isOnlineMode && occupiedCount < 2
                  ? 'Wait for 2nd Player (or toggle Bot) to Start'
                  : isOnlineMode && !allJoinedReady
                    ? `Waiting for All Joined Players to Ready (${readyHumansCount}/${joinedHumans.length})`
                    : isOnlineMode
                      ? `Start ${activeGameLabel} (${occupiedCount} Joined · ${effectivePlayerCount} Max)`
                      : `Start ${effectivePlayerCount}-Player ${activeGameLabel}${
                          isSnakesOrSlides ? ` · ${totalSquares} Blocks` : ''
                        }`}
            </span>
          </button>

          {canRemoveUnreadyAndStart && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onRemoveUnreadyAndStart();
              }}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[48px] px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#C84B31] text-white text-xs sm:text-sm font-bold shadow-[0_4px_0_#94321E] hover:bg-[#B23D25] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserX className="w-4 h-4 shrink-0" />
              <span>
                Remove Unready ({unreadyGuests.length}) &amp; Start Without Them
              </span>
            </button>
          )}
        </div>
        {isOnlineMode && isHost && onlineRoom && (
          <p className="text-[11px] sm:text-xs text-[#5A605C] text-center">
            {unreadyGuests.length > 0
              ? 'You can remove any Not Ready player from their card to free their seat, or start without them.'
              : 'Only joined players (and Bots) spawn at start — remaining invited friends appear on the board as soon as they join via your link.'}
          </p>
        )}
      </div>
    </div>
  );
};
