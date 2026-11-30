import React from 'react';
import { Dices } from 'lucide-react';

interface Dice3DProps {
  value: number;
  isRolling: boolean;
  disabled: boolean;
  accentColor: string;
  onRoll: () => void;
  buttonLabel: string;
  compact?: boolean;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

export const Dice3D: React.FC<Dice3DProps> = ({
  value,
  isRolling,
  disabled,
  accentColor,
  onRoll,
  buttonLabel,
  compact = false,
}) => {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];

  return (
    <div className={`flex items-center ${compact ? 'gap-2.5' : 'gap-4'}`}>
      <button
        type="button"
        onClick={onRoll}
        disabled={disabled}
        aria-label={`Dice showing ${value}. ${buttonLabel}`}
        className={`relative shrink-0 ${
          compact ? 'w-12 h-12 rounded-xl' : 'w-16 h-16 rounded-2xl'
        } bg-[#FFFDF9] border-2 border-[#D7CFC1] shadow-[0_3px_0_#C9BFAD] flex items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F6B4F] ${
          isRolling ? 'animate-dice-tumble' : ''
        } ${
          disabled
            ? 'opacity-70 cursor-not-allowed'
            : 'hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer'
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          className={compact ? 'w-9 h-9' : 'w-12 h-12'}
          aria-hidden="true"
        >
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={value === 1 ? 12 : 9}
              fill={value === 1 ? '#C84B31' : '#232925'}
            />
          ))}
        </svg>
      </button>

      <div className="flex-1 min-w-0">
        <button
          type="button"
          onClick={onRoll}
          disabled={disabled}
          style={!disabled ? { backgroundColor: accentColor } : undefined}
          className={`w-full ${
            compact ? 'min-h-[44px] px-3 py-2 text-xs' : 'min-h-[48px] px-5 py-3 text-sm'
          } rounded-xl font-semibold text-white flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F6B4F] ${
            disabled
              ? 'bg-[#A5A9A4] cursor-not-allowed'
              : 'shadow-[0_3px_0_rgba(0,0,0,0.22)] hover:brightness-105 active:translate-y-0.5 cursor-pointer'
          }`}
        >
          <Dices className="w-4 h-4 shrink-0" />
          <span className="truncate">{buttonLabel}</span>
        </button>
        <p className="mt-1 text-[11px] text-[#5A605C]">
          <span className="sm:hidden">Tap dice or button to roll</span>
          <span className="hidden sm:inline">
            Press <kbd className="font-mono-num font-semibold text-[#1F2421]">Space</kbd> or click to roll
          </span>
        </p>
      </div>
    </div>
  );
};
