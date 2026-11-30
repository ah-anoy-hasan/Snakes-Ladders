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
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  isOpen,
  gameMode,
  totalSquares,
  finishRule,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2421]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#FAF8F3] border border-[#DDD6C8] shadow-xl p-5 sm:p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#E7E1D5]">
          <h2 id="rules-title" className="font-display text-xl font-bold text-[#1F2421]">
            How to Play · {isSlides ? 'Slides & Ladders' : 'Snakes & Ladders'}
          </h2>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Close rules"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#5A605C] hover:bg-[#EFECE3] hover:text-[#1F2421] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-[#3B423D]">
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
