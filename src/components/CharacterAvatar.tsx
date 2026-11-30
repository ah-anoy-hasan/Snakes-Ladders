import React from 'react';
import { getCharacterById } from '../data/characters';
import { CharacterId } from '../types/game';

interface CharacterAvatarProps {
  characterId: CharacterId;
  size?: number;
  isActive?: boolean;
  showCrown?: boolean;
  className?: string;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  characterId,
  size = 44,
  isActive = false,
  showCrown = false,
  className = '',
}) => {
  const char = getCharacterById(characterId);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {showCrown && (
        <svg
          viewBox="0 0 32 20"
          className="absolute -top-[28%] left-1/2 -translate-x-1/2 w-[58%] h-auto drop-shadow-sm z-20"
          aria-hidden="true"
        >
          <path
            d="M3 17 L1 5 L9 10 L16 2 L23 10 L31 5 L29 17 Z"
            fill="#F3B73F"
            stroke="#8B5A0B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="2.5" r="2" fill="#FFF2B2" />
        </svg>
      )}
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full overflow-visible"
        aria-label={char.name}
      >
        {/* Tabletop medallion base */}
        <circle
          cx="50"
          cy="52"
          r="46"
          fill="rgba(31, 36, 33, 0.14)"
        />
        <circle
          cx="50"
          cy="50"
          r="45"
          fill={char.bgTint}
          stroke={isActive ? char.accentColor : '#FFFFFF'}
          strokeWidth={isActive ? '6' : '4.5'}
        />
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke={char.accentColor}
          strokeWidth="2.2"
          strokeOpacity={isActive ? 1 : 0.75}
        />

        {/* Character Illustrations */}
        {characterId === 'bunny' && (
          <g>
            {/* Long Bunny Ears */}
            <ellipse cx="37" cy="24" rx="8.5" ry="18" transform="rotate(-10 37 24)" fill="#FFFFFF" stroke="#5A464C" strokeWidth="2.6" />
            <ellipse cx="37" cy="25" rx="4.2" ry="11.5" transform="rotate(-10 37 25)" fill="#F7B2C1" />
            <ellipse cx="63" cy="24" rx="8.5" ry="18" transform="rotate(10 63 24)" fill="#FFFFFF" stroke="#5A464C" strokeWidth="2.6" />
            <ellipse cx="63" cy="25" rx="4.2" ry="11.5" transform="rotate(10 63 25)" fill="#F7B2C1" />
            {/* Face */}
            <ellipse cx="50" cy="58" rx="25" ry="22" fill="#FFFFFF" stroke="#5A464C" strokeWidth="2.6" />
            {/* Cheeks */}
            <ellipse cx="34" cy="61" rx="4.5" ry="3" fill="#F9A8B8" opacity="0.85" />
            <ellipse cx="66" cy="61" rx="4.5" ry="3" fill="#F9A8B8" opacity="0.85" />
            {/* Eyes */}
            <circle cx="40.5" cy="54" r="3.6" fill="#3B2D31" />
            <circle cx="39.3" cy="52.6" r="1.3" fill="#FFFFFF" />
            <circle cx="59.5" cy="54" r="3.6" fill="#3B2D31" />
            <circle cx="58.3" cy="52.6" r="1.3" fill="#FFFFFF" />
            {/* Nose & Mouth */}
            <ellipse cx="50" cy="59.5" rx="3" ry="2.2" fill="#F07B93" />
            <path d="M46.5 63.5 Q50 66.5 53.5 63.5" fill="none" stroke="#5A464C" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'fox' && (
          <g>
            {/* Pointed Ears */}
            <path d="M26 46 L24 20 L44 34 Z" fill="#E87A3D" stroke="#4D2C1B" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M29 41 L28 26 L40 35 Z" fill="#FFE8D6" />
            <path d="M74 46 L76 20 L56 34 Z" fill="#E87A3D" stroke="#4D2C1B" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M71 41 L72 26 L60 35 Z" fill="#FFE8D6" />
            {/* Head */}
            <ellipse cx="50" cy="57" rx="26" ry="22" fill="#E87A3D" stroke="#4D2C1B" strokeWidth="2.6" />
            {/* Cream Cheeks */}
            <path d="M25 58 Q36 53 50 67 Q64 53 75 58 Q72 77 50 79 Q28 77 25 58 Z" fill="#FFF5EB" />
            {/* Blush */}
            <ellipse cx="34" cy="62" rx="4.2" ry="2.6" fill="#F4A08A" opacity="0.85" />
            <ellipse cx="66" cy="62" rx="4.2" ry="2.6" fill="#F4A08A" opacity="0.85" />
            {/* Eyes */}
            <circle cx="40" cy="53" r="3.6" fill="#2D1B12" />
            <circle cx="38.8" cy="51.6" r="1.3" fill="#FFFFFF" />
            <circle cx="60" cy="53" r="3.6" fill="#2D1B12" />
            <circle cx="58.8" cy="51.6" r="1.3" fill="#FFFFFF" />
            {/* Nose & Smile */}
            <ellipse cx="50" cy="60" rx="3.4" ry="2.4" fill="#2D1B12" />
            <path d="M46.5 64.5 Q50 67.5 53.5 64.5" fill="none" stroke="#4D2C1B" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'frog' && (
          <g>
            {/* Eye Bumps */}
            <circle cx="36" cy="36" r="11" fill="#77C992" stroke="#244A31" strokeWidth="2.6" />
            <circle cx="64" cy="36" r="11" fill="#77C992" stroke="#244A31" strokeWidth="2.6" />
            {/* Face */}
            <ellipse cx="50" cy="57" rx="27" ry="21" fill="#77C992" stroke="#244A31" strokeWidth="2.6" />
            {/* Cream Belly Chin */}
            <ellipse cx="50" cy="66" rx="18" ry="10" fill="#DDF5E4" />
            {/* Eye Whites & Pupils */}
            <circle cx="36" cy="36" r="6.8" fill="#FFFFFF" />
            <circle cx="36" cy="36.5" r="3.8" fill="#1E3526" />
            <circle cx="34.8" cy="35" r="1.4" fill="#FFFFFF" />
            <circle cx="64" cy="36" r="6.8" fill="#FFFFFF" />
            <circle cx="64" cy="36.5" r="3.8" fill="#1E3526" />
            <circle cx="62.8" cy="35" r="1.4" fill="#FFFFFF" />
            {/* Rosy Cheeks */}
            <ellipse cx="32" cy="56" rx="4.8" ry="3" fill="#F299A7" opacity="0.85" />
            <ellipse cx="68" cy="56" rx="4.8" ry="3" fill="#F299A7" opacity="0.85" />
            {/* Cute Wide Smile */}
            <path d="M40 55 Q50 63 60 55" fill="none" stroke="#244A31" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'duck' && (
          <g>
            {/* Little Top Tuft */}
            <path d="M47 26 Q50 18 55 24 Q58 20 56 28" fill="#FFD65A" stroke="#6B4D09" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Round Head */}
            <circle cx="50" cy="53" r="25" fill="#FFD65A" stroke="#6B4D09" strokeWidth="2.6" />
            {/* Cheeks */}
            <ellipse cx="32" cy="58" rx="4.5" ry="2.8" fill="#F79C7E" opacity="0.85" />
            <ellipse cx="68" cy="58" rx="4.5" ry="2.8" fill="#F79C7E" opacity="0.85" />
            {/* Eyes */}
            <circle cx="39.5" cy="49" r="3.6" fill="#3B2A07" />
            <circle cx="38.3" cy="47.6" r="1.3" fill="#FFFFFF" />
            <circle cx="60.5" cy="49" r="3.6" fill="#3B2A07" />
            <circle cx="59.3" cy="47.6" r="1.3" fill="#FFFFFF" />
            {/* Orange Beak */}
            <ellipse cx="50" cy="58" rx="9" ry="5.5" fill="#F58C38" stroke="#6B4D09" strokeWidth="2.2" />
            <path d="M43 58 Q50 61.5 57 58" fill="none" stroke="#6B4D09" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'cat' && (
          <g>
            {/* Cat Ears */}
            <path d="M27 45 L26 22 L43 34 Z" fill="#F4EDE4" stroke="#364152" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M29.5 40 L29 27 L39.5 34.5 Z" fill="#F4A9B8" />
            <path d="M73 45 L74 22 L57 34 Z" fill="#D89B6A" stroke="#364152" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M70.5 40 L71 27 L60.5 34.5 Z" fill="#F4A9B8" />
            {/* Head */}
            <ellipse cx="50" cy="56" rx="25" ry="22" fill="#FBF7F2" stroke="#364152" strokeWidth="2.6" />
            {/* Calico Patch */}
            <path d="M55 35 Q70 36 74 52 Q64 54 58 46 Q53 40 55 35 Z" fill="#D89B6A" opacity="0.9" />
            {/* Whiskers */}
            <line x1="22" y1="56" x2="31" y2="57" stroke="#364152" strokeWidth="2" strokeLinecap="round" />
            <line x1="22" y1="62" x2="31" y2="61" stroke="#364152" strokeWidth="2" strokeLinecap="round" />
            <line x1="78" y1="56" x2="69" y2="57" stroke="#364152" strokeWidth="2" strokeLinecap="round" />
            <line x1="78" y1="62" x2="69" y2="61" stroke="#364152" strokeWidth="2" strokeLinecap="round" />
            {/* Cheeks */}
            <ellipse cx="35" cy="60" rx="4" ry="2.6" fill="#F4A9B8" opacity="0.85" />
            <ellipse cx="65" cy="60" rx="4" ry="2.6" fill="#F4A9B8" opacity="0.85" />
            {/* Eyes */}
            <circle cx="40.5" cy="53" r="3.5" fill="#232B38" />
            <circle cx="39.3" cy="51.6" r="1.2" fill="#FFFFFF" />
            <circle cx="59.5" cy="53" r="3.5" fill="#232B38" />
            <circle cx="58.3" cy="51.6" r="1.2" fill="#FFFFFF" />
            {/* Tiny Nose & w-mouth */}
            <polygon points="47.5,58 52.5,58 50,61" fill="#EE869A" />
            <path d="M45 63 Q47.5 66 50 63 Q52.5 66 55 63" fill="none" stroke="#364152" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'bear' && (
          <g>
            {/* Round Bear Ears */}
            <circle cx="30" cy="34" r="10" fill="#B57B52" stroke="#4A2E1B" strokeWidth="2.6" />
            <circle cx="30" cy="34" r="5.2" fill="#E9C6AB" />
            <circle cx="70" cy="34" r="10" fill="#B57B52" stroke="#4A2E1B" strokeWidth="2.6" />
            <circle cx="70" cy="34" r="5.2" fill="#E9C6AB" />
            {/* Head */}
            <ellipse cx="50" cy="56" rx="26" ry="23" fill="#B57B52" stroke="#4A2E1B" strokeWidth="2.6" />
            {/* Muzzle */}
            <ellipse cx="50" cy="61" rx="11.5" ry="9" fill="#F5E2D0" />
            {/* Cheeks */}
            <ellipse cx="33" cy="59" rx="4.2" ry="2.8" fill="#EB958E" opacity="0.75" />
            <ellipse cx="67" cy="59" rx="4.2" ry="2.8" fill="#EB958E" opacity="0.75" />
            {/* Eyes */}
            <circle cx="39.5" cy="51" r="3.5" fill="#2B1A0E" />
            <circle cx="38.3" cy="49.7" r="1.2" fill="#FFFFFF" />
            <circle cx="60.5" cy="51" r="3.5" fill="#2B1A0E" />
            <circle cx="59.3" cy="49.7" r="1.2" fill="#FFFFFF" />
            {/* Nose & Smile */}
            <ellipse cx="50" cy="58" rx="4" ry="2.8" fill="#4A2E1B" />
            <path d="M46 63 Q50 66.5 54 63" fill="none" stroke="#4A2E1B" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'owl' && (
          <g>
            {/* Ear Tufts */}
            <path d="M28 40 L24 25 L39 33 Z" fill="#8B72BE" stroke="#362854" strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M72 40 L76 25 L61 33 Z" fill="#8B72BE" stroke="#362854" strokeWidth="2.4" strokeLinejoin="round" />
            {/* Plump Owl Body/Head */}
            <ellipse cx="50" cy="55" rx="25" ry="24" fill="#8B72BE" stroke="#362854" strokeWidth="2.6" />
            {/* Belly Feather Patch */}
            <ellipse cx="50" cy="67" rx="15" ry="10" fill="#EAE2F8" />
            {/* Big Facial Discs */}
            <circle cx="39.5" cy="50" r="10.5" fill="#FAF7FF" stroke="#362854" strokeWidth="2" />
            <circle cx="60.5" cy="50" r="10.5" fill="#FAF7FF" stroke="#362854" strokeWidth="2" />
            {/* Eyes */}
            <circle cx="40.5" cy="50" r="4.5" fill="#291E40" />
            <circle cx="39" cy="48.4" r="1.6" fill="#FFFFFF" />
            <circle cx="59.5" cy="50" r="4.5" fill="#291E40" />
            <circle cx="58" cy="48.4" r="1.6" fill="#FFFFFF" />
            {/* Little Beak */}
            <polygon points="46.5,54 53.5,54 50,60.5" fill="#F2AE3B" stroke="#362854" strokeWidth="1.8" strokeLinejoin="round" />
          </g>
        )}

        {characterId === 'panda' && (
          <g>
            {/* Dark Ears */}
            <circle cx="30" cy="34" r="9.5" fill="#323D42" />
            <circle cx="70" cy="34" r="9.5" fill="#323D42" />
            {/* White Head */}
            <ellipse cx="50" cy="56" rx="26" ry="22.5" fill="#FFFFFF" stroke="#323D42" strokeWidth="2.6" />
            {/* Eye Patches */}
            <ellipse cx="38.5" cy="53" rx="8" ry="9.5" transform="rotate(-14 38.5 53)" fill="#323D42" />
            <ellipse cx="61.5" cy="53" rx="8" ry="9.5" transform="rotate(14 61.5 53)" fill="#323D42" />
            {/* Eyes */}
            <circle cx="39.5" cy="52" r="3.2" fill="#FFFFFF" />
            <circle cx="39.5" cy="52" r="1.6" fill="#1A2024" />
            <circle cx="60.5" cy="52" r="3.2" fill="#FFFFFF" />
            <circle cx="60.5" cy="52" r="1.6" fill="#1A2024" />
            {/* Cheeks */}
            <ellipse cx="31" cy="62" rx="4.2" ry="2.6" fill="#F4A2B0" opacity="0.85" />
            <ellipse cx="69" cy="62" rx="4.2" ry="2.6" fill="#F4A2B0" opacity="0.85" />
            {/* Nose & Smile */}
            <ellipse cx="50" cy="59.5" rx="3.8" ry="2.5" fill="#323D42" />
            <path d="M46 64 Q50 67.5 54 64" fill="none" stroke="#323D42" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
};
