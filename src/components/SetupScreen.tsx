import React, { useEffect, useState } from 'react';
import { Bot, Minus, Play, Plus, Shuffle, User } from 'lucide-react';
import {
  BOARD_SIZE_PRESETS,
  clampTotalSquares,
  getBoardDimensions,
  MAX_TOTAL_SQUARES,
  MIN_TOTAL_SQUARES,
} from '../data/board';
import { CHARACTERS, getCharacterById } from '../data/characters';
import { CharacterId, FinishRule, GameMode, PlayerConfig } from '../types/game';
import { sound } from '../utils/sound';
import { CharacterAvatar } from './CharacterAvatar';

interface SetupScreenProps {
  gameMode: GameMode;
  totalSquares: number;
  playerCount: number;
  players: PlayerConfig[];
  finishRule: FinishRule;
  onChangeGameMode: (mode: GameMode) => void;
  onChangeTotalSquares: (total: number) => void;
  onChangePlayerCount: (count: number) => void;
  onUpdatePlayerName: (index: number, name: string) => void;
  onSelectCharacter: (playerIndex: number, characterId: CharacterId) => void;
  onToggleBot: (playerIndex: number) => void;
  onUseCharacterNames: () => void;
  onChangeFinishRule: (rule: FinishRule) => void;
  onStartGame: () => void;
}

const PLAYER_COUNTS = [2, 3, 4, 5, 6];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  gameMode,
  totalSquares,
  playerCount,
  players,
  finishRule,
  onChangeGameMode,
  onChangeTotalSquares,
  onChangePlayerCount,
  onUpdatePlayerName,
  onSelectCharacter,
  onToggleBot,
  onUseCharacterNames,
  onChangeFinishRule,
  onStartGame,
}) => {
  const activePlayers = players.slice(0, playerCount);
  const { cols, rows } = getBoardDimensions(totalSquares);
  const [customDraft, setCustomDraft] = useState<string>(String(totalSquares));

  useEffect(() => {
    setCustomDraft(String(totalSquares));
  }, [totalSquares]);

  const commitCustomBlocks = () => {
    const parsed = parseInt(customDraft, 10);
    const clamped = clampTotalSquares(Number.isNaN(parsed) ? totalSquares : parsed);
    setCustomDraft(String(clamped));
    if (clamped !== totalSquares) {
      sound.playClick();
      onChangeTotalSquares(clamped);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Intro Banner */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E2DBCD]">
        <div>
          <p className="text-xs font-medium text-[#2F6B4F]">
            3D Tabletop Board Game · 2 to 6 Players
          </p>
          <h1
            className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[#1F2421] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Choose Game Mode, Players &amp; Characters
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#5A605C] max-w-2xl">
            Pick between classic Snakes &amp; Ladders or playground Slides &amp; Ladders, customize the board size, choose 2 to 6 players, and select cute 3D characters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onUseCharacterNames();
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D7CFC1] bg-[#FAF8F3] text-sm font-medium text-[#3B423D] hover:bg-[#EFECE3] transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-4 h-4 shrink-0" />
            <span>Fill Cute Names</span>
          </button>
          <button
            type="button"
            onClick={onStartGame}
            className="flex-1 sm:flex-initial min-h-[44px] px-6 py-2.5 rounded-xl bg-[#2F6B4F] text-white text-sm font-semibold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Start Game</span>
          </button>
        </div>
      </div>

      {/* Controls Bar: 2x2 Grid for Game Mode, Player Count, Board Blocks & Finish Rule */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Game Mode Selector */}
        <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-4 sm:p-5">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2421]">
                Game Type
              </h2>
              <p className="text-xs text-[#616762] mt-0.5">
                {gameMode === 'snakes'
                  ? 'Coiled 3D snakes send you down'
                  : 'Curved 3D playground slides swoosh you down'}
              </p>
            </div>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#ECE7DB]"
              role="group"
              aria-label="Game type"
            >
              {(
                [
                  { id: 'snakes', label: 'Snakes & Ladders' },
                  { id: 'slides', label: 'Slides & Ladders' },
                ] as const
              ).map((modeOpt) => {
                const selected = gameMode === modeOpt.id;
                return (
                  <button
                    key={modeOpt.id}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onChangeGameMode(modeOpt.id);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-[#2F6B4F] text-white shadow-sm'
                        : 'text-[#4C524E] hover:text-[#1F2421] hover:bg-[#E2DBCD]/60'
                    }`}
                  >
                    {modeOpt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Player Count Selector */}
        <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-4 sm:p-5">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2421]">
                Number of Players
              </h2>
              <p className="text-xs text-[#616762] mt-0.5">
                Choose from 2 up to 6 players
              </p>
            </div>
            <div
              className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#ECE7DB]"
              role="group"
              aria-label="Number of players"
            >
              {PLAYER_COUNTS.map((count) => {
                const selected = playerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onChangePlayerCount(count);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[40px] px-2 rounded-lg font-mono-num text-sm font-semibold transition-all cursor-pointer ${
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

        {/* Total Blocks Selector */}
        <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-4 sm:p-5">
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
                    const next = clampTotalSquares(totalSquares - 10);
                    if (next !== totalSquares) {
                      sound.playClick();
                      onChangeTotalSquares(next);
                    }
                  }}
                  disabled={totalSquares <= MIN_TOTAL_SQUARES}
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
                  min={MIN_TOTAL_SQUARES}
                  max={MAX_TOTAL_SQUARES}
                  value={customDraft}
                  onChange={(e) => {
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
                  className="w-14 h-10 sm:h-9 px-1.5 rounded-lg border border-[#D7CFC1] bg-white text-center font-mono-num text-xs font-semibold text-[#1F2421] focus:outline-none focus:border-[#2F6B4F]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = clampTotalSquares(totalSquares + 10);
                    if (next !== totalSquares) {
                      sound.playClick();
                      onChangeTotalSquares(next);
                    }
                  }}
                  disabled={totalSquares >= MAX_TOTAL_SQUARES}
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
                    onClick={() => {
                      sound.playClick();
                      onChangeTotalSquares(preset.value);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[40px] px-1.5 sm:px-2 rounded-lg font-mono-num text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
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

        {/* Final Square Rule */}
        <div className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-4 sm:p-5">
          <div className="flex flex-col gap-3">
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
                    onClick={() => {
                      sound.playClick();
                      onChangeFinishRule(opt.id);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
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

      {/* Player Roster Grid */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {activePlayers.map((player, index) => {
          const char = getCharacterById(player.characterId);
          return (
            <div
              key={player.id}
              className="rounded-2xl bg-[#FAF8F3] border border-[#E2DBCD] p-4 sm:p-5 flex flex-col justify-between transition-shadow hover:shadow-sm"
            >
              <div>
                {/* Card Header: Avatar + Name Input */}
                <div className="flex items-start gap-3.5">
                  <CharacterAvatar
                    characterId={player.characterId}
                    size={60}
                    isActive
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#616762]">
                        Player {index + 1} · {char.name} ({char.species})
                      </span>
                      {index > 0 && (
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
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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

                    <label htmlFor={`player-name-${index}`} className="sr-only">
                      Player {index + 1} Name
                    </label>
                    <input
                      id={`player-name-${index}`}
                      type="text"
                      maxLength={18}
                      value={player.name}
                      onChange={(e) => onUpdatePlayerName(index, e.target.value)}
                      placeholder={`Player ${index + 1}`}
                      className="mt-1.5 w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#D7CFC1] text-sm font-semibold text-[#1F2421] placeholder:text-[#9CA09B] focus:outline-none focus:border-[#2F6B4F] focus:ring-2 focus:ring-[#2F6B4F]/15"
                    />
                  </div>
                </div>

                {/* Character Picker */}
                <div className="mt-4 pt-3.5 border-t border-[#ECE6DA]">
                  <p className="text-xs font-medium text-[#616762] mb-2">
                    Choose 3D Character
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {CHARACTERS.map((option, charIdx) => {
                      const isPickedByThis = player.characterId === option.id;
                      const takenByIdx = activePlayers.findIndex(
                        (p, idx) => idx !== index && p.characterId === option.id
                      );
                      const isTakenByOther = takenByIdx !== -1;

                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            sound.playCharacterPick(charIdx);
                            onSelectCharacter(index, option.id);
                          }}
                          title={
                            isTakenByOther
                              ? `${option.name} (${option.species}) — click to swap with Player ${takenByIdx + 1}`
                              : `${option.name} (${option.species})`
                          }
                          aria-label={`Select ${option.name} for Player ${index + 1}`}
                          aria-pressed={isPickedByThis}
                          className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                            isPickedByThis
                              ? 'bg-white border-[#2F6B4F] ring-2 ring-[#2F6B4F]/20 shadow-xs'
                              : isTakenByOther
                                ? 'bg-[#F1EDE4]/70 border-transparent opacity-55 hover:opacity-90 hover:border-[#D7CFC1]'
                                : 'bg-[#F4F0E7] border-transparent hover:bg-white hover:border-[#D7CFC1]'
                          }`}
                        >
                          <CharacterAvatar characterId={option.id} size={34} />
                          <span className="mt-1 text-[11px] font-medium text-[#3B423D] truncate max-w-full">
                            {option.name}
                          </span>
                          {isTakenByOther && (
                            <span className="absolute top-1 right-1 text-[9px] font-mono-num font-bold text-[#616762]">
                              P{takenByIdx + 1}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Start CTA */}
      <div className="mt-7 flex justify-center">
        <button
          type="button"
          onClick={onStartGame}
          className="w-full sm:w-auto min-h-[48px] px-6 sm:px-8 py-3 rounded-xl bg-[#2F6B4F] text-white text-sm sm:text-base font-semibold shadow-[0_4px_0_#1D4734] hover:bg-[#275A42] active:translate-y-0.5 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span className="truncate">
            Start {playerCount}-Player{' '}
            {gameMode === 'slides' ? 'Slides & Ladders' : 'Snakes & Ladders'} · {totalSquares} Blocks
          </span>
        </button>
      </div>
    </div>
  );
};
