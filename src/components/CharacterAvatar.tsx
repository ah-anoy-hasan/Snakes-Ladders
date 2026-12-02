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
  const hasCustomWidth = /\bw-/.test(className);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={hasCustomWidth ? undefined : { width: size, height: size }}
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

        {/* Cute Chibi Human Characters for Monopoly */}
        {characterId === 'tycoon' && (
          <g>
            {/* Coat shoulders + bowtie */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#2E7D5B" stroke="#1E3526" strokeWidth="2.2" />
            <polygon points="43,75 50,78 43,81" fill="#C93A2B" />
            <polygon points="57,75 50,78 57,81" fill="#C93A2B" />
            {/* Head */}
            <circle cx="50" cy="55" r="20" fill="#F7D0B6" stroke="#4D2F20" strokeWidth="2.4" />
            <path d="M31 52 Q36 37 50 37 Q64 37 69 52 Q62 45 50 46 Q38 45 31 52 Z" fill="#6B4226" />
            {/* Top Hat */}
            <rect x="36" y="14" width="28" height="20" rx="4" fill="#282E2B" stroke="#181C1A" strokeWidth="2.2" />
            <rect x="36" y="29" width="28" height="4.5" fill="#E5B23A" />
            <rect x="27" y="33" width="46" height="5.5" rx="2.5" fill="#282E2B" stroke="#181C1A" strokeWidth="2.2" />
            {/* Eyes, Monocle, Blush & Smile */}
            <circle cx="41.5" cy="55" r="3.2" fill="#2B1E18" />
            <circle cx="40.5" cy="53.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58.5" cy="55" r="3.2" fill="#2B1E18" />
            <circle cx="57.5" cy="53.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58.5" cy="55" r="6.8" fill="none" stroke="#D9A326" strokeWidth="2" />
            <ellipse cx="36.5" cy="60" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <ellipse cx="63.5" cy="60" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <path d="M46 63 Q50 66.5 54 63" fill="none" stroke="#4D2F20" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'artist' && (
          <g>
            {/* Sweater + Scarf */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#D96B27" stroke="#5A2A0E" strokeWidth="2.2" />
            <path d="M36 72 Q50 78 64 72" fill="none" stroke="#2D6B73" strokeWidth="5.5" strokeLinecap="round" />
            {/* Head */}
            <circle cx="50" cy="56" r="20" fill="#E6B18A" stroke="#4A2C18" strokeWidth="2.4" />
            <path d="M31 52 Q38 38 50 38 Q62 38 69 52 Q61 44 50 47 Q39 44 31 52 Z" fill="#4A2E1B" />
            {/* Red French Beret */}
            <ellipse cx="47" cy="34" rx="22" ry="9.5" transform="rotate(-12 47 34)" fill="#B9382C" stroke="#5C1812" strokeWidth="2.2" />
            <line x1="45" y1="24" x2="43" y2="20" stroke="#5C1812" strokeWidth="2.5" strokeLinecap="round" />
            {/* Eyes & Smile */}
            <circle cx="41.5" cy="56" r="3.2" fill="#2B1B12" />
            <circle cx="40.5" cy="54.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58.5" cy="56" r="3.2" fill="#2B1B12" />
            <circle cx="57.5" cy="54.8" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <ellipse cx="64" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <path d="M46 64 Q50 67.5 54 64" fill="none" stroke="#4A2C18" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'baker' && (
          <g>
            {/* Berry Apron */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#D95D76" stroke="#612130" strokeWidth="2.2" />
            <rect x="40" y="74" width="20" height="10" rx="2" fill="#FFFFFF" />
            {/* Head */}
            <circle cx="50" cy="57" r="19.5" fill="#FBE0CE" stroke="#4A2A24" strokeWidth="2.4" />
            <path d="M31 54 Q37 40 50 40 Q63 40 69 54 Q60 46 50 48 Q40 46 31 54 Z" fill="#3A2319" />
            {/* Chef Hat */}
            <ellipse cx="50" cy="24" rx="18" ry="12" fill="#FFFFFF" stroke="#4A3C38" strokeWidth="2.2" />
            <rect x="35" y="29" width="30" height="10" rx="3" fill="#FFFFFF" stroke="#4A3C38" strokeWidth="2.2" />
            <line x1="35" y1="36" x2="65" y2="36" stroke="#F09CB0" strokeWidth="3" />
            {/* Eyes & Smile */}
            <circle cx="42" cy="57" r="3.2" fill="#2A1914" />
            <circle cx="41" cy="55.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58" cy="57" r="3.2" fill="#2A1914" />
            <circle cx="57" cy="55.8" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="61.5" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.85" />
            <ellipse cx="64" cy="61.5" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.85" />
            <path d="M46.5 64.5 Q50 68 53.5 64.5" fill="none" stroke="#4A2A24" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'captain' && (
          <g>
            {/* Navy Pea Coat */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#244A8D" stroke="#142A52" strokeWidth="2.2" />
            <polygon points="44,72 50,82 56,72" fill="#FFFFFF" />
            {/* Head */}
            <circle cx="50" cy="57" r="19.5" fill="#F3C7A6" stroke="#4A2F1C" strokeWidth="2.4" />
            <path d="M31 53 Q37 40 50 40 Q63 40 69 53 Q60 45 50 47 Q40 45 31 53 Z" fill="#D49E42" />
            {/* Sailor / Captain Cap */}
            <path d="M31 36 L34 23 L66 23 L69 36 Z" fill="#FFFFFF" stroke="#1B2B4A" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="50" cy="29.5" r="3.5" fill="#E2B422" />
            <path d="M33 36 Q50 41 67 36" fill="#1B2B4A" stroke="#1B2B4A" strokeWidth="3" strokeLinecap="round" />
            {/* Eyes & Smile */}
            <circle cx="42" cy="56.5" r="3.2" fill="#1D2638" />
            <circle cx="41" cy="55.3" r="1.1" fill="#FFFFFF" />
            <circle cx="58" cy="56.5" r="3.2" fill="#1D2638" />
            <circle cx="57" cy="55.3" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <ellipse cx="64" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <path d="M46 64 Q50 67.5 54 64" fill="none" stroke="#4A2F1C" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'inventor' && (
          <g>
            {/* Mustard Vest */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#D99E26" stroke="#5E4008" strokeWidth="2.2" />
            <polygon points="44,72 50,83 56,72" fill="#FFF6E3" />
            {/* Spiky Hair + Head */}
            <path d="M29 44 L36 25 L46 34 L53 22 L61 34 L71 27 L71 45 Z" fill="#963D22" stroke="#4F1E10" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="50" cy="57" r="19.5" fill="#C88964" stroke="#4A2B18" strokeWidth="2.4" />
            {/* Brass Goggles on forehead */}
            <line x1="30" y1="42" x2="70" y2="42" stroke="#7A481D" strokeWidth="3.5" />
            <circle cx="41" cy="41.5" r="7" fill="#7CD1E8" stroke="#9C6024" strokeWidth="2.8" />
            <circle cx="59" cy="41.5" r="7" fill="#7CD1E8" stroke="#9C6024" strokeWidth="2.8" />
            {/* Eyes & Smile */}
            <circle cx="42" cy="57.5" r="3.2" fill="#24150D" />
            <circle cx="41" cy="56.3" r="1.1" fill="#FFFFFF" />
            <circle cx="58" cy="57.5" r="3.2" fill="#24150D" />
            <circle cx="57" cy="56.3" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="62" rx="3.4" ry="2.2" fill="#E37C7C" opacity="0.75" />
            <ellipse cx="64" cy="62" rx="3.4" ry="2.2" fill="#E37C7C" opacity="0.75" />
            <path d="M46 65 Q50 68.5 54 65" fill="none" stroke="#4A2B18" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'gardener' && (
          <g>
            {/* Plum Overalls */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#6D549E" stroke="#362854" strokeWidth="2.2" />
            {/* Pigtails + Head */}
            <ellipse cx="29" cy="65" rx="5.5" ry="9" fill="#422B23" />
            <ellipse cx="71" cy="65" rx="5.5" ry="9" fill="#422B23" />
            <circle cx="50" cy="57" r="19.5" fill="#F4CCB0" stroke="#4A2D1E" strokeWidth="2.4" />
            <path d="M31 53 Q37 40 50 40 Q63 40 69 53 Q60 45 50 47 Q40 45 31 53 Z" fill="#422B23" />
            {/* Straw Sun Hat */}
            <path d="M35 37 L38 23 Q50 20 62 23 L65 37 Z" fill="#E8C57B" stroke="#7A5A20" strokeWidth="2.2" />
            <ellipse cx="50" cy="37" rx="27" ry="5.5" fill="#E8C57B" stroke="#7A5A20" strokeWidth="2.2" />
            <circle cx="64" cy="34" r="4.5" fill="#489E6E" />
            {/* Eyes & Smile */}
            <circle cx="42" cy="56.5" r="3.2" fill="#2A1A14" />
            <circle cx="41" cy="55.3" r="1.1" fill="#FFFFFF" />
            <circle cx="58" cy="56.5" r="3.2" fill="#2A1A14" />
            <circle cx="57" cy="55.3" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <ellipse cx="64" cy="61" rx="3.5" ry="2.2" fill="#F294A4" opacity="0.8" />
            <path d="M46 64.5 Q50 68 54 64.5" fill="none" stroke="#4A2D1E" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'skater' && (
          <g>
            {/* Slate Hoodie */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#3D6270" stroke="#1F343D" strokeWidth="2.2" />
            {/* Head */}
            <circle cx="50" cy="56" r="19.5" fill="#E4AE89" stroke="#42291A" strokeWidth="2.4" />
            <path d="M31 53 Q37 39 50 39 Q63 39 69 53 Q61 45 50 48 Q39 45 31 53 Z" fill="#242B30" />
            {/* Baseball Cap */}
            <path d="M31 41 A19 18 0 0 1 69 41 Z" fill="#2E7D5B" stroke="#184732" strokeWidth="2.2" />
            <rect x="44" y="34" width="12" height="5" rx="2.5" fill="#FFFFFF" />
            {/* Eyes & Smile */}
            <circle cx="42" cy="56" r="3.2" fill="#1F2428" />
            <circle cx="41" cy="54.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58" cy="56" r="3.2" fill="#1F2428" />
            <circle cx="57" cy="54.8" r="1.1" fill="#FFFFFF" />
            <ellipse cx="36" cy="60.5" rx="3.4" ry="2.2" fill="#F294A4" opacity="0.75" />
            <ellipse cx="64" cy="60.5" rx="3.4" ry="2.2" fill="#F294A4" opacity="0.75" />
            <path d="M46 64 Q50 67.5 54 64" fill="none" stroke="#42291A" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        )}

        {characterId === 'scholar' && (
          <g>
            {/* Cocoa Blazer + Emerald Bowtie */}
            <path d="M27 84 Q34 71 50 71 Q66 71 73 84 Z" fill="#8C5A3C" stroke="#472A18" strokeWidth="2.2" />
            <polygon points="43,75 50,78 43,81" fill="#2E7D5B" />
            <polygon points="57,75 50,78 57,81" fill="#2E7D5B" />
            {/* Head */}
            <circle cx="50" cy="55" r="20" fill="#8D583B" stroke="#3B2112" strokeWidth="2.4" />
            <path d="M31 50 Q37 33 50 33 Q63 33 69 50 Q61 42 50 43 Q39 42 31 50 Z" fill="#D9DCE0" stroke="#7A8187" strokeWidth="1.8" />
            {/* Round Gold Spectacles + Eyes */}
            <circle cx="41.5" cy="55" r="3.2" fill="#1A120D" />
            <circle cx="40.5" cy="53.8" r="1.1" fill="#FFFFFF" />
            <circle cx="58.5" cy="55" r="3.2" fill="#1A120D" />
            <circle cx="57.5" cy="53.8" r="1.1" fill="#FFFFFF" />
            <circle cx="41.5" cy="55" r="6.8" fill="none" stroke="#E5B23A" strokeWidth="2" />
            <circle cx="58.5" cy="55" r="6.8" fill="none" stroke="#E5B23A" strokeWidth="2" />
            <line x1="48.3" y1="55" x2="51.7" y2="55" stroke="#E5B23A" strokeWidth="2" />
            <path d="M46 63.5 Q50 67 54 63.5" fill="none" stroke="#FAF6ED" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
};
