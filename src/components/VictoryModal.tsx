import React from 'react';
import { RotateCcw, Users } from 'lucide-react';
import { getCharacterById } from '../data/characters';
import { calculateNetWorth } from '../data/monopoly';
import { GameMode, MonopolyOwnership, Player } from '../types/game';
import { CharacterAvatar } from './CharacterAvatar';

interface VictoryModalProps {
  gameMode: GameMode;
  totalSquares: number;
  winner: Player;
  players: Player[];
  monopolyOwnership?: Record<number, MonopolyOwnership>;
  onPlayAgain: () => void;
  onChangePlayers: () => void;
}

function formatOrdinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

const MODE_LABELS: Record<GameMode, string> = {
  snakes: 'Snakes & Ladders',
  slides: 'Slides & Ladders',
  monopoly: 'Monopoly',
  ludo: 'Ludo',
};

export const VictoryModal: React.FC<VictoryModalProps> = ({
  gameMode,
  totalSquares,
  winner,
  players,
  monopolyOwnership = {},
  onPlayAgain,
  onChangePlayers,
}) => {
  const winnerChar = getCharacterById(winner.characterId);
  const standings = [...players].sort((a, b) => {
    const rankA = a.finishRank ?? players.length;
    const rankB = b.finishRank ?? players.length;
    if (rankA !== rankB) return rankA - rankB;
    if (gameMode === 'monopoly') {
      return (
        calculateNetWorth(b.id, b.cash, monopolyOwnership) -
        calculateNetWorth(a.id, a.cash, monopolyOwnership)
      );
    }
    if (gameMode === 'ludo') {
      return b.ludoHomeCount - a.ludoHomeCount;
    }
    return b.position - a.position;
  });

  const winnerNetWorth = calculateNetWorth(
    winner.id,
    winner.cash,
    monopolyOwnership
  );
  const winnerPropsCount = Object.values(monopolyOwnership).filter(
    (o) => o.ownerId === winner.id
  ).length;
  const winnerHousesCount = Object.values(monopolyOwnership)
    .filter((o) => o.ownerId === winner.id)
    .reduce((acc, o) => acc + o.houses, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1F2421]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#FAF8F3] border border-[#DDD6C8] shadow-2xl p-4 sm:p-6 text-center">
        <div className="flex justify-center mt-1 sm:mt-2">
          <CharacterAvatar
            characterId={winner.characterId}
            className="w-16 h-16 sm:w-[88px] sm:h-[88px]"
            isActive
            showCrown
          />
        </div>

        <p className="mt-3 sm:mt-4 text-[11px] sm:text-xs font-medium text-[#616762]">
          1st Place Champion · {MODE_LABELS[gameMode]}
        </p>
        <h2
          id="victory-title"
          className="mt-1 font-display text-xl sm:text-3xl font-bold text-[#1F2421]"
          style={{ textWrap: 'balance' }}
        >
          {winner.name} Wins 1st Place!
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-[#5A605C]">
          {gameMode === 'monopoly' ? (
            <>
              {winnerChar.name} the {winnerChar.species} finished as the richest tycoon with{' '}
              <span className="font-mono-num font-semibold text-[#1F2421]">
                ${winnerNetWorth.toLocaleString()}
              </span>
            </>
          ) : gameMode === 'ludo' ? (
            <>
              {winnerChar.name} the {winnerChar.species} brought all tokens home in{' '}
              <span className="font-mono-num font-semibold text-[#1F2421]">
                {winner.turnsTaken}
              </span>{' '}
              {winner.turnsTaken === 1 ? 'turn' : 'turns'}
            </>
          ) : (
            <>
              {winnerChar.name} the {winnerChar.species} reached Square {totalSquares} in{' '}
              <span className="font-mono-num font-semibold text-[#1F2421]">
                {winner.turnsTaken}
              </span>{' '}
              {winner.turnsTaken === 1 ? 'turn' : 'turns'}
            </>
          )}
        </p>

        <div className="mt-4 sm:mt-5 grid grid-cols-3 gap-1.5 sm:gap-2 rounded-xl bg-[#F0ECE2] p-2.5 sm:p-3 text-center">
          {gameMode === 'monopoly' ? (
            <>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#2F6B4F]">
                  ${winnerNetWorth.toLocaleString()}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Net Worth</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#1F2421]">
                  {winnerPropsCount}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Deeds</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#D95D24]">
                  {winnerHousesCount}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Buildings</div>
              </div>
            </>
          ) : gameMode === 'ludo' ? (
            <>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#1F2421]">
                  {winner.turnsTaken}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Turns</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#2F6B4F]">
                  {winner.ludoHomeCount}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Home</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#C84B31]">
                  {winner.ludoCaptures}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Captures</div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#1F2421]">
                  {winner.turnsTaken}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Turns</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#2F6B4F]">
                  {winner.laddersClimbed}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">Ladders</div>
              </div>
              <div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#C84B31]">
                  {winner.snakesSlid}
                </div>
                <div className="text-[11px] sm:text-xs text-[#616762]">
                  {gameMode === 'slides' ? 'Slides' : 'Snakes'}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-4 sm:mt-5 text-left">
          <h3 className="text-xs font-semibold text-[#616762] mb-2">
            Final Standings
          </h3>
          <div className="divide-y divide-[#E7E1D5] rounded-xl border border-[#E7E1D5] bg-[#FFFDF9]">
            {standings.map((p, idx) => {
              const rank = p.finishRank ?? idx + 1;
              const isFirst = rank === 1;
              const isLoser = rank === players.length;
              const statLabel =
                gameMode === 'monopoly'
                  ? p.bankrupt
                    ? 'Bankrupt'
                    : `$${p.cash.toLocaleString()}`
                  : gameMode === 'ludo'
                    ? `${p.ludoHomeCount}/${p.ludoTokens.length} Home`
                    : `Sq. ${p.position}`;

              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-2.5 sm:px-3 py-2 text-xs sm:text-sm gap-2"
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <span
                      className={`font-mono-num text-xs font-bold w-6 sm:w-8 shrink-0 ${
                        isFirst
                          ? 'text-[#9C6608]'
                          : isLoser
                            ? 'text-[#C84B31]'
                            : 'text-[#2F6B4F]'
                      }`}
                    >
                      {formatOrdinal(rank)}
                    </span>
                    <CharacterAvatar
                      characterId={p.characterId}
                      className="w-6 h-6 sm:w-7 sm:h-7"
                      showCrown={isFirst}
                    />
                    <span className="font-medium text-[#1F2421] truncate">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 text-[11px] sm:text-xs">
                    <span
                      className={`font-semibold ${
                        isFirst
                          ? 'text-[#9C6608]'
                          : isLoser
                            ? 'text-[#C84B31]'
                            : 'text-[#2F6B4F]'
                      }`}
                    >
                      {isFirst ? 'Winner' : isLoser ? 'Loser' : 'Finished'}
                    </span>
                    <span className="text-[#9CA09B]" aria-hidden="true">·</span>
                    <span className="font-mono-num font-semibold text-[#5A605C]">
                      {statLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 min-h-[42px] sm:min-h-[44px] px-4 py-2 sm:py-2.5 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#275A42] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onChangePlayers}
            className="flex-1 min-h-[42px] sm:min-h-[44px] px-4 py-2 sm:py-2.5 rounded-xl bg-[#EFECE3] text-[#1F2421] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#E4DFD2] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Change Players</span>
          </button>
        </div>
      </div>
    </div>
  );
};
