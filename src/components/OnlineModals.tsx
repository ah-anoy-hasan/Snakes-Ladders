import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Lock,
  Share2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { getCharacterPoolForMode } from '../data/characters';
import { CharacterId, GameMode, OnlineRoomState } from '../types/game';
import { sound } from '../utils/sound';
import { CharacterAvatar } from './CharacterAvatar';

const MODE_LABELS: Record<GameMode, string> = {
  snakes: 'Snakes & Ladders',
  slides: 'Slides & Ladders',
  monopoly: 'Monopoly',
  ludo: 'Ludo',
};

export function getInviteUrlForRoom(roomId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomId);
  return url.toString();
}

interface OnlineJoinModalProps {
  room: OnlineRoomState | null;
  roomError: string | null;
  joiningRoomId: string | null;
  localClientId: string;
  needsAuth?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  onSignIn?: () => void;
  onClaimSeat: (name: string, characterId: CharacterId) => void;
  onLeaveRoom: () => void;
}

export const OnlineJoinModal: React.FC<OnlineJoinModalProps> = ({
  room,
  roomError,
  joiningRoomId,
  localClientId,
  needsAuth = false,
  authBusy = false,
  authError = null,
  onSignIn,
  onClaimSeat,
  onLeaveRoom,
}) => {
  const pool = useMemo(
    () => getCharacterPoolForMode(room?.settings.gameMode ?? 'snakes'),
    [room?.settings.gameMode]
  );

  const takenSet = useMemo(
    () => new Set<string>(room?.takenCharacters ?? []),
    [room?.takenCharacters]
  );

  const takenByNameMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!room) return map;
    const isMono = room.settings.gameMode === 'monopoly';
    if (room.phase !== 'SETUP' && room.snapshot) {
      room.snapshot.players.forEach((p) => {
        const cid = isMono ? p.monopolyCharacterId : p.characterId;
        map.set(cid, p.name);
      });
    } else {
      room.playerConfigs
        .slice(0, room.settings.playerCount)
        .forEach((cfg) => {
          if (cfg.ownerClientId || cfg.isBot) {
            const cid = isMono ? cfg.monopolyCharacterId : cfg.characterId;
            map.set(cid, cfg.isBot ? `${cfg.name} (Bot)` : cfg.name);
          }
        });
    }
    return map;
  }, [room]);

  const availableChars = useMemo(
    () => pool.filter((c) => !takenSet.has(c.id)),
    [pool, takenSet]
  );

  const [name, setName] = useState<string>('');
  const [selectedCharId, setSelectedCharId] = useState<CharacterId | null>(null);

  useEffect(() => {
    if (!room) return;
    if (selectedCharId && !takenSet.has(selectedCharId) && pool.some((c) => c.id === selectedCharId)) {
      return;
    }
    setSelectedCharId(availableChars[0]?.id ?? null);
  }, [room, pool, takenSet, availableChars, selectedCharId]);

  const activeRoster = useMemo(() => {
    if (!room) return [];
    if (room.phase !== 'SETUP' && room.snapshot) {
      return room.snapshot.players.map((p) => ({
        id: p.id,
        name: p.name,
        characterId:
          room.settings.gameMode === 'monopoly' ? p.monopolyCharacterId : p.characterId,
        isBot: p.isBot,
        isMine: p.ownerClientId === localClientId,
        isOccupied: Boolean(p.ownerClientId || p.isBot),
      }));
    }
    return room.playerConfigs.slice(0, room.settings.playerCount).map((p) => ({
      id: p.id,
      name: p.name,
      characterId:
        room.settings.gameMode === 'monopoly' ? p.monopolyCharacterId : p.characterId,
      isBot: p.isBot,
      isMine: p.ownerClientId === localClientId,
      isOccupied: Boolean(p.ownerClientId || p.isBot),
    }));
  }, [room, localClientId]);

  if (!room && !roomError && !joiningRoomId && !needsAuth) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#141816]/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-room-title"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-2xl p-4 sm:p-6">
        {!room ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#2F6B4F] font-bold text-xs uppercase tracking-wider">
                <Link2 className="w-4 h-4" />
                <span>Online Match {joiningRoomId ? `· ${joiningRoomId}` : ''}</span>
              </div>
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h2
              id="join-room-title"
              className="mt-2 font-display text-lg sm:text-xl font-bold text-[#141816]"
            >
              {needsAuth
                ? 'Sign In to Join Live Match'
                : roomError
                  ? 'Unable to Join Game'
                  : 'Connecting to Game Room...'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#4C524E]">
              {needsAuth
                ? 'Sign in with Google so your character and turns sync across your device in real time.'
                : roomError || 'Fetching live game state and available characters...'}
            </p>
            {authError && (
              <div className="mt-3 rounded-xl border border-[#D98245] bg-[#FDF1E8] px-3 py-2 text-xs font-semibold text-[#7A3107]">
                {authError}
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onLeaveRoom();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EFECE3] border border-[#D7CFC1] text-xs sm:text-sm font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Back to Home
              </button>
              {needsAuth && onSignIn && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    sound.playClick();
                    onSignIn();
                  }}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-bold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] disabled:opacity-50 cursor-pointer"
                >
                  {authBusy ? 'Signing in...' : 'Continue with Google'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2F6B4F]">
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    Join {MODE_LABELS[room.settings.gameMode]} · Room {room.roomId}
                  </span>
                </div>
                <h2
                  id="join-room-title"
                  className="mt-0.5 font-display text-lg sm:text-xl font-bold text-[#141816]"
                >
                  Pick Your Available Character
                </h2>
                <p className="mt-0.5 text-xs text-[#5A605C]">
                  {room.phase === 'PLAYING'
                    ? 'This match is currently running — choose an available character to join right in.'
                    : 'Choose an available character that has not been taken by another player.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onLeaveRoom();
                }}
                aria-label="Leave room"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {roomError && (
              <div className="mt-3 rounded-xl border border-[#D98245] bg-[#FDF1E8] px-3 py-2 text-xs font-semibold text-[#7A3107]">
                {roomError}
              </div>
            )}

            {/* Current Players in Room */}
            <div className="mt-3 rounded-xl bg-[#F4F0E7] border border-[#E2DBCD] p-2.5">
              <div className="text-[11px] font-bold text-[#4C524E] mb-1.5">
                Current Players ({activeRoster.filter((r) => r.isOccupied).length} seated)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeRoster
                  .filter((r) => r.isOccupied)
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center gap-1.5 rounded-lg bg-white border border-[#DCD4C6] px-2 py-1 text-[11px] font-semibold text-[#141816]"
                    >
                      <CharacterAvatar characterId={r.characterId} className="w-5 h-5" />
                      <span className="truncate max-w-[95px]">{r.name}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Player Name */}
            <div className="mt-3.5">
              <label
                htmlFor="online-join-name"
                className="block text-xs font-bold text-[#2C332F] mb-1"
              >
                Your Name
              </label>
              <input
                id="online-join-name"
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#CFC5B4] text-sm font-semibold text-[#141816] placeholder:text-[#9CA09B] focus:outline-none focus:border-[#2F6B4F] focus:ring-2 focus:ring-[#2F6B4F]/15"
              />
            </div>

            {/* Character Selection Grid */}
            <div className="mt-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#2C332F]">
                  Available Characters
                </span>
                <span className="text-[11px] font-semibold text-[#5A605C]">
                  {availableChars.length} open · {takenSet.size} taken
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {pool.map((option, charIdx) => {
                  const takenBy = takenByNameMap.get(option.id);
                  const isTaken = takenSet.has(option.id);
                  const isSelected = !isTaken && selectedCharId === option.id;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={isTaken}
                      onClick={() => {
                        sound.playCharacterPick(charIdx);
                        setSelectedCharId(option.id);
                      }}
                      title={
                        isTaken
                          ? `Taken by ${takenBy ?? 'another player'}`
                          : `${option.name} (${option.species})`
                      }
                      className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-all ${
                        isTaken
                          ? 'bg-[#EFECE3]/65 border-[#E2DBCD] opacity-45 cursor-not-allowed'
                          : isSelected
                            ? 'bg-white border-[#2F6B4F] ring-2 ring-[#2F6B4F]/25 shadow-sm cursor-pointer'
                            : 'bg-[#F4F0E7] border-transparent hover:bg-white hover:border-[#CFC5B4] cursor-pointer'
                      }`}
                    >
                      <CharacterAvatar
                        characterId={option.id}
                        className="w-8 h-8 sm:w-9 sm:h-9"
                      />
                      <span className="mt-1 text-[10px] sm:text-[11px] font-semibold text-[#1F2421] truncate max-w-full">
                        {option.name}
                      </span>
                      {isTaken && (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-[#7A3107]">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Taken</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submit Actions */}
            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onLeaveRoom();
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#EFECE3] border border-[#D7CFC1] text-xs sm:text-sm font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedCharId || availableChars.length === 0}
                onClick={() => {
                  if (!selectedCharId) return;
                  sound.playClick();
                  onClaimSeat(name.trim(), selectedCharId);
                }}
                className="flex-1 sm:flex-initial min-h-[42px] px-5 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-bold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-1.5"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {room.phase === 'PLAYING' ? 'Join Live Match' : 'Join Lobby'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface OnlineInviteModalProps {
  isOpen: boolean;
  room: OnlineRoomState | null;
  localClientId: string;
  needsAuth?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  onSignIn?: () => void;
  onClose: () => void;
}

export const OnlineInviteModal: React.FC<OnlineInviteModalProps> = ({
  isOpen,
  room,
  localClientId,
  needsAuth = false,
  authBusy = false,
  authError = null,
  onSignIn,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) setCopied(false);
  }, [isOpen]);

  if (!isOpen) return null;

  if (!room) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#141816]/60"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-modal-title"
      >
        <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2F6B4F]">
                <Share2 className="w-3.5 h-3.5" />
                <span>Online Multiplayer</span>
              </div>
              <h2
                id="invite-modal-title"
                className="mt-0.5 font-display text-lg sm:text-xl font-bold text-[#141816]"
              >
                {needsAuth ? 'Sign In to Create Invite Link' : 'Generating Live Invite Link...'}
              </h2>
              <p className="mt-1 text-xs text-[#5A605C]">
                {needsAuth
                  ? 'Sign in with Google so friends can join this live match from any device.'
                  : 'Setting up your live room so friends can join with a shareable link.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              aria-label="Close invite modal"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {authError && (
            <div className="mt-3 rounded-xl border border-[#D98245] bg-[#FDF1E8] px-3 py-2 text-xs font-semibold text-[#7A3107]">
              {authError}
            </div>
          )}
          {needsAuth && onSignIn && (
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EFECE3] border border-[#D7CFC1] text-xs font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => {
                  sound.playClick();
                  onSignIn();
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#2F6B4F] text-white text-xs font-bold shadow-[0_3px_0_#1D4734] hover:bg-[#275A42] disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const inviteUrl = getInviteUrlForRoom(room.roomId);
  const isMono = room.settings.gameMode === 'monopoly';

  const roster =
    room.phase !== 'SETUP' && room.snapshot
      ? room.snapshot.players.map((p) => ({
          id: p.id,
          name: p.name,
          charId: isMono ? p.monopolyCharacterId : p.characterId,
          isBot: p.isBot,
          ownerClientId: p.ownerClientId,
          connected: p.ownerClientId
            ? room.connectedClientIds.includes(p.ownerClientId)
            : false,
        }))
      : room.playerConfigs.slice(0, room.settings.playerCount).map((p) => ({
          id: p.id,
          name: p.name,
          charId: isMono ? p.monopolyCharacterId : p.characterId,
          isBot: p.isBot,
          ownerClientId: p.ownerClientId,
          connected: p.ownerClientId
            ? room.connectedClientIds.includes(p.ownerClientId)
            : false,
        }));

  const handleCopy = async () => {
    sound.playClick();
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      const input = document.getElementById(
        'online-invite-url-input'
      ) as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      }
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `Join my ${MODE_LABELS[room.settings.gameMode]} game`,
        text: `Pick a character and play ${MODE_LABELS[room.settings.gameMode]} with me! Room: ${room.roomId}`,
        url: inviteUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#141816]/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2F6B4F]">
              <Share2 className="w-3.5 h-3.5" />
              <span>Online Room · {room.roomId}</span>
            </div>
            <h2
              id="invite-modal-title"
              className="mt-0.5 font-display text-lg sm:text-xl font-bold text-[#141816]"
            >
              Invite Friends to This Match
            </h2>
            <p className="mt-0.5 text-xs text-[#5A605C]">
              Anyone with this link can join this live {MODE_LABELS[room.settings.gameMode]} game and choose any available character.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Close invite modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#3B423D] hover:bg-[#EFECE3] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shareable URL Box */}
        <div className="mt-3.5 rounded-xl bg-[#F4F0E7] border border-[#DFD7C8] p-3">
          <div className="text-[11px] font-bold text-[#4C524E] mb-1.5">
            Live Game Link
          </div>
          <div className="flex items-center gap-1.5">
            <input
              id="online-invite-url-input"
              type="text"
              readOnly
              value={inviteUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-[#CFC5B4] font-mono-num text-xs text-[#141816] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#2F6B4F] text-white text-xs font-bold hover:bg-[#275A42] flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="mt-2 w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#FAF8F3] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#2F6B4F]" />
              <span>Share Link</span>
            </button>
          )}
        </div>

        {/* Connected Players List */}
        <div className="mt-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-[#2C332F] mb-1.5">
            <span>Players in Room</span>
            <span className="font-mono-num text-[#5A605C]">
              {room.connectedClientIds.length} online
            </span>
          </div>
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {roster.map((p) => {
              const isMe = p.ownerClientId === localClientId;
              const isHost = p.ownerClientId === room.hostClientId;
              return (
                <div
                  key={p.id}
                  className="rounded-xl bg-white border border-[#E2DBCD] px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CharacterAvatar characterId={p.charId} className="w-7 h-7" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#141816] truncate">
                        {p.name}
                        {isMe ? ' (You)' : ''}
                      </div>
                      <div className="text-[10px] font-medium text-[#5A605C]">
                        {p.isBot
                          ? 'Computer Bot'
                          : p.ownerClientId
                            ? isHost
                              ? 'Host'
                              : 'Friend'
                            : 'Open seat'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      p.connected
                        ? 'bg-[#E8F3EC] text-[#1F563D]'
                        : p.isBot
                          ? 'bg-[#EFECE3] text-[#4C524E]'
                          : 'bg-[#FAF8F3] text-[#7A7E78]'
                    }`}
                  >
                    {p.connected ? 'Online' : p.isBot ? 'Bot' : 'Waiting'}
                  </span>
                </div>
              );
            })}
            {room.phase === 'PLAYING' &&
              roster.length < room.settings.playerCount && (
                <div className="rounded-xl border border-dashed border-[#CFC5B4] bg-[#FAF8F3] px-3 py-2 text-[11px] font-semibold text-[#4C524E]">
                  {room.settings.playerCount - roster.length} invited spot
                  {room.settings.playerCount - roster.length > 1 ? 's' : ''} open — friends joining with this link will appear right on the board!
                </div>
              )}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#2F6B4F] text-white text-xs sm:text-sm font-bold hover:bg-[#275A42] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
