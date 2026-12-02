import React from 'react';
import { X } from 'lucide-react';
import { getConnectionsByType } from '../data/board';
import { FinishRule, GameMode } from '../types/game';
import { sound } from '../utils/sound';

interface RulesModalProps {
  isOpen: boolean;
  gameMode: GameMode;
  totalSquares: number;
  finishRule: FinishRule;
  monopolyStartingCash?: number;
  monopolyFreeParkingPot?: boolean;
  ludoTokensPerPlayer?: number;
  onClose: () => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  snakes: 'Snakes & Ladders',
  slides: 'Slides & Ladders',
  monopoly: 'Monopoly',
  ludo: 'Ludo',
};

export const RulesModal: React.FC<RulesModalProps> = ({
  isOpen,
  gameMode,
  totalSquares,
  finishRule,
  monopolyStartingCash = 1500,
  monopolyFreeParkingPot = false,
  ludoTokensPerPlayer = 4,
  onClose,
}) => {
  if (!isOpen) return null;

  const isSlides = gameMode === 'slides';
  const { ladders, snakes, slides } = getConnectionsByType(totalSquares);
  const downCount = isSlides ? slides.length : snakes.length;

  const finishDescription =
    finishRule === 'exact_stay'
      ? `You must roll the exact number to land on Square ${totalSquares}. If you roll too high, you stay on your current square.`
      : finishRule === 'exact_bounce'
        ? `You must land exactly on Square ${totalSquares}. Extra steps bounce backward from ${totalSquares}.`
        : `Any roll that reaches or passes Square ${totalSquares} finishes immediately.`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1F2421]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#FAF8F3] border border-[#DDD6C8] shadow-xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[#E7E1D5]">
          <h2 id="rules-title" className="font-display text-lg sm:text-xl font-bold text-[#1F2421] truncate">
            How to Play · {MODE_LABELS[gameMode]}
          </h2>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Close rules"
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-[#5A605C] hover:bg-[#EFECE3] hover:text-[#1F2421] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        <div className="mt-3 sm:mt-4 space-y-3 sm:space-y-3.5 text-xs sm:text-sm leading-relaxed text-[#3B423D]">
          {gameMode === 'monopoly' ? (
            <>
              <p>
                Each player starts with <strong>${monopolyStartingCash.toLocaleString()}</strong> on <strong>GO</strong> and competes across 40 classic 3D spaces under official rules.
              </p>
              <ul className="space-y-2 list-disc pl-5">
                <li>
                  <strong>Roll 2 Dice:</strong> Roll doubles for an extra turn! Rolling three doubles in a row sends you straight to Jail.
                </li>
                <li>
                  <strong>Buy or Auction:</strong> Buy unowned streets, railroads, and utilities. Any property you skip (by rolling) or cannot afford goes straight to an open <strong>Auction</strong> for all players.
                </li>
                <li>
                  <strong>Houses &amp; Hotels (32 / 12 Supply):</strong> Own a full color set to double base rent and build evenly up to 4 Houses then 1 Hotel. Sell houses/hotels back anytime at 50% value.
                </li>
                <li>
                  <strong>Trading &amp; Mortgages:</strong> Trade cash, unbuilt properties, and Jail Free cards anytime on your turn. Unbuilt groups can be mortgaged for cash and redeemed for +10% interest.
                </li>
                <li>
                  <strong>Jail &amp; Free Parking:</strong> Escape Jail by rolling doubles, paying $50 bail, or using a Jail Free card.{' '}
                  {monopolyFreeParkingPot
                    ? 'Taxes and fines collect in the Free Parking pot for whoever lands there.'
                    : 'Free Parking is a safe resting space.'}
                </li>
                <li>
                  <strong>Bankruptcy &amp; Victory:</strong> If you cannot cover a debt after selling buildings and mortgaging deeds, you go bankrupt — the last solvent tycoon wins!
                </li>
              </ul>
            </>
          ) : gameMode === 'ludo' ? (
            <>
              <p>
                Each player commands <strong>{ludoTokensPerPlayer} cute 3D tokens</strong> in their colored corner yard and races them around the 52-tile cross track into the center Home triangle.
              </p>
              <ul className="space-y-2 list-disc pl-5">
                <li>
                  <strong>Enter the Board on 6:</strong> Roll a 6 to bring a token out of your yard onto your colored Start square.
                </li>
                <li>
                  <strong>Bonus Rolls:</strong> Rolling a 6, capturing an opponent, or reaching the center Home grants an extra turn (three 6s in a row forfeits the turn).
                </li>
                <li>
                  <strong>Captures &amp; Safe Stars:</strong> Landing on an opponent&apos;s token outside a safe Star or Start square sends it back to their yard!
                </li>
                <li>
                  <strong>Exact Finish &amp; Rankings:</strong> Tokens need an exact roll to enter the center triangle. First player to get all tokens home wins 1st Place, and the race continues to rank remaining players!
                </li>
              </ul>
            </>
          ) : (
            <>
              <p>
                All players start at <strong>Square 1</strong> and race along the numbered 3D path toward <strong>Square {totalSquares}</strong>.
              </p>
              <ul className="space-y-2 list-disc pl-5">
                <li>
                  <strong>Take turns rolling the 3D die:</strong> Your character hops forward tile by tile.
                </li>
                <li>
                  <strong>Climb Ladders ({ladders.length} on board):</strong> Land at the base of a wooden ladder to climb straight up to a higher square.
                </li>
                {isSlides ? (
                  <li>
                    <strong>Playground Slides ({downCount} on board):</strong> Land on the top platform of a slide and swoosh all the way down to the bottom square.
                  </li>
                ) : (
                  <li>
                    <strong>Watch for Snakes ({downCount} on board):</strong> Land on a snake&apos;s head and slide down to its tail.
                  </li>
                )}
                <li>
                  <strong>Bonus Roll on 6:</strong> Rolling a 6 awards an extra turn immediately after your move.
                </li>
                <li>
                  <strong>Winning &amp; Rankings:</strong> {finishDescription} With 3 or more players, the game continues after 1st place finishes to decide 2nd place and so on, until the last player remaining finishes as the loser.
                </li>
              </ul>
            </>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl bg-[#2F6B4F] text-white text-sm font-semibold hover:bg-[#275A42] transition-colors cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
