import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, KeyRound, X } from 'lucide-react';
import { CharacterAvatar } from './CharacterAvatar';
import {
  MONOPOLY_GROUP_COLORS,
  MONOPOLY_SPACES,
  canTradeSpace,
  evaluateBotTrade,
  getMortgageTransferFee,
} from '../data/monopoly';
import {
  MonopolyOwnership,
  MonopolyTradeOffer,
  Player,
} from '../types/game';
import { sound } from '../utils/sound';

interface MonopolyTradeModalProps {
  activePlayer: Player;
  players: Player[];
  ownership: Record<number, MonopolyOwnership>;
  onAcceptTrade: (offer: MonopolyTradeOffer) => void;
  onClose: () => void;
}

export const MonopolyTradeModal: React.FC<MonopolyTradeModalProps> = ({
  activePlayer,
  players,
  ownership,
  onAcceptTrade,
  onClose,
}) => {
  const partners = useMemo(
    () => players.filter((p) => !p.bankrupt && p.id !== activePlayer.id),
    [players, activePlayer.id]
  );

  const [partnerId, setPartnerId] = useState<string>(partners[0]?.id ?? '');
  const [offerCash, setOfferCash] = useState<number>(0);
  const [requestCash, setRequestCash] = useState<number>(0);
  const [offerSpaces, setOfferSpaces] = useState<number[]>([]);
  const [requestSpaces, setRequestSpaces] = useState<number[]>([]);
  const [offerJailCards, setOfferJailCards] = useState<number>(0);
  const [requestJailCards, setRequestJailCards] = useState<number>(0);
  const [humanReviewing, setHumanReviewing] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const partner = partners.find((p) => p.id === partnerId) ?? partners[0];

  const myTradableSpaces = useMemo(
    () =>
      MONOPOLY_SPACES.filter((sp) =>
        canTradeSpace(activePlayer.id, sp.index, ownership)
      ),
    [activePlayer.id, ownership]
  );

  const partnerTradableSpaces = useMemo(
    () =>
      partner
        ? MONOPOLY_SPACES.filter((sp) =>
            canTradeSpace(partner.id, sp.index, ownership)
          )
        : [],
    [partner, ownership]
  );

  if (!partner) return null;

  const handleSelectPartner = (nextId: string) => {
    sound.playClick();
    setPartnerId(nextId);
    setRequestCash(0);
    setRequestSpaces([]);
    setRequestJailCards(0);
    setHumanReviewing(false);
    setFeedback(null);
  };

  const toggleOfferSpace = (idx: number) => {
    sound.playClick();
    setFeedback(null);
    setOfferSpaces((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const toggleRequestSpace = (idx: number) => {
    sound.playClick();
    setFeedback(null);
    setRequestSpaces((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  // Classic 10% mortgage transfer fee paid to bank by recipient of any mortgaged deed
  const buyerMortgageFee = requestSpaces.reduce((sum, idx) => {
    const sp = MONOPOLY_SPACES[idx];
    return sum + (ownership[idx]?.mortgaged && sp ? getMortgageTransferFee(sp) : 0);
  }, 0);

  const partnerMortgageFee = offerSpaces.reduce((sum, idx) => {
    const sp = MONOPOLY_SPACES[idx];
    return sum + (ownership[idx]?.mortgaged && sp ? getMortgageTransferFee(sp) : 0);
  }, 0);

  const hasAnyItem =
    offerCash > 0 ||
    requestCash > 0 ||
    offerSpaces.length > 0 ||
    requestSpaces.length > 0 ||
    offerJailCards > 0 ||
    requestJailCards > 0;

  const initiatorAffordable =
    activePlayer.cash + requestCash >= offerCash + buyerMortgageFee;
  const partnerAffordable =
    partner.cash + offerCash >= requestCash + partnerMortgageFee;

  const currentOffer: MonopolyTradeOffer = {
    fromPlayerId: activePlayer.id,
    toPlayerId: partner.id,
    offerCash,
    requestCash,
    offerSpaces,
    requestSpaces,
    offerJailCards,
    requestJailCards,
  };

  const handlePropose = () => {
    if (!hasAnyItem || !initiatorAffordable || !partnerAffordable) return;
    if (partner.isBot) {
      const accepted = evaluateBotTrade(partner, currentOffer, ownership);
      if (accepted) {
        sound.playCash();
        onAcceptTrade(currentOffer);
      } else {
        sound.playBounce();
        setFeedback(
          `${partner.name} declined this trade — try sweetening your offer.`
        );
      }
      return;
    }
    sound.playClick();
    setHumanReviewing(true);
    setFeedback(null);
  };

  const renderSpaceToggleList = (
    spaces: typeof MONOPOLY_SPACES,
    selected: number[],
    onToggle: (idx: number) => void,
    emptyText: string
  ) => {
    if (spaces.length === 0) {
      return (
        <div className="rounded-xl bg-[#F4F1EA] border border-[#E2DBCD] px-3 py-3 text-center text-[11px] font-medium text-[#5A605C]">
          {emptyText}
        </div>
      );
    }
    return (
      <div className="space-y-1.5 max-h-28 sm:max-h-40 overflow-y-auto pr-0.5">
        {spaces.map((sp) => {
          const isPicked = selected.includes(sp.index);
          const own = ownership[sp.index];
          return (
            <button
              key={sp.index}
              type="button"
              onClick={() => onToggle(sp.index)}
              className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                isPicked
                  ? 'bg-[#F0F7F3] border-[#2F6B4F]'
                  : 'bg-white border-[#DDD6C8] hover:bg-[#FAF8F3]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-5 rounded-xs shrink-0"
                  style={{
                    backgroundColor: sp.colorGroup
                      ? MONOPOLY_GROUP_COLORS[sp.colorGroup]
                      : '#4C524E',
                  }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#141816] truncate">
                    {sp.name}
                  </div>
                  <div className="text-[10px] font-mono-num font-semibold text-[#5A605C]">
                    ${sp.price}
                    {own?.mortgaged ? ' · Mortgaged' : ''}
                  </div>
                </div>
              </div>
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                  isPicked
                    ? 'bg-[#2F6B4F] border-[#2F6B4F] text-white'
                    : 'bg-white border-[#CFC5B4]'
                }`}
              >
                {isPicked && <Check className="w-3.5 h-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#141816]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-2xl p-3.5 sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-[#E6DFD2]">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#2F6B4F] shrink-0" />
            <h2
              id="trade-modal-title"
              className="font-display text-base sm:text-xl font-bold text-[#141816] truncate"
            >
              {humanReviewing
                ? `Review Trade · ${partner.name}`
                : 'Propose Property Trade'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Close trade"
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-[#5A605C] hover:bg-[#EFECE3] hover:text-[#141816] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {humanReviewing ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-[#2C332F]">
              Pass control to <strong>{partner.name}</strong> to accept or decline this deal with{' '}
              <strong>{activePlayer.name}</strong>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#FAF8F3] border border-[#DDD6C8] p-3">
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#2F6B4F] mb-2">
                  {partner.name} Receives
                </div>
                <ul className="space-y-1 text-xs font-semibold text-[#141816]">
                  {offerCash > 0 && (
                    <li className="font-mono-num">+${offerCash.toLocaleString()} Cash</li>
                  )}
                  {offerSpaces.map((idx) => (
                    <li key={idx}>
                      {MONOPOLY_SPACES[idx]?.name}
                      {ownership[idx]?.mortgaged ? ' (Mortgaged)' : ''}
                    </li>
                  ))}
                  {offerJailCards > 0 && (
                    <li>{offerJailCards}x Get Out of Jail Free Card</li>
                  )}
                  {offerCash === 0 && offerSpaces.length === 0 && offerJailCards === 0 && (
                    <li className="text-[#5A605C]">Nothing</li>
                  )}
                </ul>
                {partnerMortgageFee > 0 && (
                  <p className="mt-2 text-[11px] font-bold text-[#B3391E] font-mono-num">
                    Includes ${partnerMortgageFee} (10% mortgaged deed bank fee)
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-[#DDD6C8] p-3">
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#7A3107] mb-2">
                  {activePlayer.name} Receives
                </div>
                <ul className="space-y-1 text-xs font-semibold text-[#141816]">
                  {requestCash > 0 && (
                    <li className="font-mono-num">+${requestCash.toLocaleString()} Cash</li>
                  )}
                  {requestSpaces.map((idx) => (
                    <li key={idx}>
                      {MONOPOLY_SPACES[idx]?.name}
                      {ownership[idx]?.mortgaged ? ' (Mortgaged)' : ''}
                    </li>
                  ))}
                  {requestJailCards > 0 && (
                    <li>{requestJailCards}x Get Out of Jail Free Card</li>
                  )}
                  {requestCash === 0 &&
                    requestSpaces.length === 0 &&
                    requestJailCards === 0 && (
                      <li className="text-[#5A605C]">Nothing</li>
                    )}
                </ul>
                {buyerMortgageFee > 0 && (
                  <p className="mt-2 text-[11px] font-bold text-[#B3391E] font-mono-num">
                    Includes ${buyerMortgageFee} (10% mortgaged deed bank fee)
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setHumanReviewing(false);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EFECE3] border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Edit Offer
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playBounce();
                  setHumanReviewing(false);
                  setFeedback(`${partner.name} declined the trade.`);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#C84B31] text-white text-xs font-bold hover:bg-[#B23D25] cursor-pointer"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playCash();
                  onAcceptTrade(currentOffer);
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs font-bold hover:bg-[#275A42] cursor-pointer"
              >
                Accept Trade
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Partner Selector */}
            <div className="mt-3">
              <div className="text-[11px] sm:text-xs font-bold text-[#3B423D] mb-1.5">
                Trade Partner
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {partners.map((p) => {
                  const selected = p.id === partner.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPartner(p.id)}
                      className={`min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F0F7F3] border-[#2F6B4F] text-[#141816]'
                          : 'bg-white border-[#DDD6C8] text-[#3B423D] hover:bg-[#FAF8F3]'
                      }`}
                    >
                      <CharacterAvatar characterId={p.characterId} size={20} />
                      <span>{p.name}</span>
                      <span className="font-mono-num text-[#1F563D]">
                        ${p.cash.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Two-Column Offer Builder */}
            <div className="mt-3 sm:mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              {/* Left: You Offer */}
              <div className="rounded-xl bg-[#FAF8F3] border border-[#DDD6C8] p-2.5 sm:p-3 space-y-2 sm:space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141816]">
                    You Offer ({activePlayer.name})
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-[#1F563D]">
                    ${activePlayer.cash.toLocaleString()}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#3B423D] mb-1">
                    <span>Cash Offered</span>
                    <span className="font-mono-num text-sm text-[#141816]">
                      ${offerCash}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 50, 100].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={offerCash + amt > activePlayer.cash}
                        onClick={() => {
                          sound.playClick();
                          setFeedback(null);
                          setOfferCash((c) => Math.min(activePlayer.cash, c + amt));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CFC5B4] text-[11px] font-mono-num font-bold text-[#141816] hover:bg-[#EFECE3] disabled:opacity-40 cursor-pointer"
                      >
                        +${amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={offerCash === 0}
                      onClick={() => {
                        sound.playClick();
                        setOfferCash(0);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EFECE3] border border-[#CFC5B4] text-[11px] font-bold text-[#3B423D] disabled:opacity-40 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {activePlayer.getOutOfJailCards > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setOfferJailCards((n) => (n > 0 ? 0 : 1));
                    }}
                    className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between text-xs font-bold cursor-pointer ${
                      offerJailCards > 0
                        ? 'bg-[#F0F7F3] border-[#2F6B4F] text-[#141816]'
                        : 'bg-white border-[#DDD6C8] text-[#3B423D]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#7A3107]" />
                      Get Out of Jail Free
                    </span>
                    <span>{offerJailCards > 0 ? 'Included' : 'Add'}</span>
                  </button>
                )}

                <div>
                  <div className="text-[11px] font-bold text-[#3B423D] mb-1">
                    Your Properties (0 buildings in group)
                  </div>
                  {renderSpaceToggleList(
                    myTradableSpaces,
                    offerSpaces,
                    toggleOfferSpace,
                    'No unbuilt properties to trade'
                  )}
                </div>
              </div>

              {/* Right: You Request */}
              <div className="rounded-xl bg-[#FAF8F3] border border-[#DDD6C8] p-2.5 sm:p-3 space-y-2 sm:space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#141816]">
                    You Request ({partner.name})
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-[#1F563D]">
                    ${partner.cash.toLocaleString()}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#3B423D] mb-1">
                    <span>Cash Requested</span>
                    <span className="font-mono-num text-sm text-[#141816]">
                      ${requestCash}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 50, 100].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={requestCash + amt > partner.cash}
                        onClick={() => {
                          sound.playClick();
                          setFeedback(null);
                          setRequestCash((c) => Math.min(partner.cash, c + amt));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CFC5B4] text-[11px] font-mono-num font-bold text-[#141816] hover:bg-[#EFECE3] disabled:opacity-40 cursor-pointer"
                      >
                        +${amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={requestCash === 0}
                      onClick={() => {
                        sound.playClick();
                        setRequestCash(0);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EFECE3] border border-[#CFC5B4] text-[11px] font-bold text-[#3B423D] disabled:opacity-40 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {partner.getOutOfJailCards > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      setRequestJailCards((n) => (n > 0 ? 0 : 1));
                    }}
                    className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between text-xs font-bold cursor-pointer ${
                      requestJailCards > 0
                        ? 'bg-[#F0F7F3] border-[#2F6B4F] text-[#141816]'
                        : 'bg-white border-[#DDD6C8] text-[#3B423D]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#7A3107]" />
                      Get Out of Jail Free
                    </span>
                    <span>{requestJailCards > 0 ? 'Requested' : 'Add'}</span>
                  </button>
                )}

                <div>
                  <div className="text-[11px] font-bold text-[#3B423D] mb-1">
                    {partner.name}&apos;s Properties
                  </div>
                  {renderSpaceToggleList(
                    partnerTradableSpaces,
                    requestSpaces,
                    toggleRequestSpace,
                    'Partner has no unbuilt properties'
                  )}
                </div>
              </div>
            </div>

            {(buyerMortgageFee > 0 || partnerMortgageFee > 0) && (
              <p className="mt-2.5 text-[11px] font-semibold text-[#7A3107]">
                Classic mortgage rule: receiving a mortgaged deed immediately charges a 10% bank fee (
                {buyerMortgageFee > 0 ? `You: $${buyerMortgageFee}` : ''}
                {buyerMortgageFee > 0 && partnerMortgageFee > 0 ? ' · ' : ''}
                {partnerMortgageFee > 0 ? `${partner.name}: $${partnerMortgageFee}` : ''}
                ).
              </p>
            )}

            {feedback && (
              <div className="mt-2.5 rounded-xl bg-[#FDF1E8] border border-[#D98245] px-3 py-2 text-xs font-bold text-[#7A3107]">
                {feedback}
              </div>
            )}

            {(!initiatorAffordable || !partnerAffordable) && (
              <div className="mt-2.5 rounded-xl bg-[#FCECE8] border border-[#C84B31] px-3 py-2 text-xs font-bold text-[#B3391E]">
                Insufficient cash to cover trade amounts and mortgaged deed fees.
              </div>
            )}

            <div className="mt-3 sm:mt-4 pt-3 border-t border-[#E6DFD2] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                }}
                className="min-h-[38px] sm:min-h-[42px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#EFECE3] border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!hasAnyItem || !initiatorAffordable || !partnerAffordable}
                onClick={handlePropose}
                className="min-h-[38px] sm:min-h-[42px] px-4 sm:px-5 py-1.5 sm:py-2 rounded-xl bg-[#2F6B4F] text-white text-xs font-bold hover:bg-[#275A42] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {partner.isBot ? `Propose to ${partner.name}` : `Send Offer to ${partner.name}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
