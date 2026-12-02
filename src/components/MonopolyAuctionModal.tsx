import React, { useEffect } from 'react';
import { Gavel } from 'lucide-react';
import { CharacterAvatar } from './CharacterAvatar';
import {
  MONOPOLY_GROUP_COLORS,
  MONOPOLY_SPACES,
  getBotAuctionMaxBid,
} from '../data/monopoly';
import {
  MonopolyAuctionState,
  MonopolyOwnership,
  Player,
} from '../types/game';
import { sound } from '../utils/sound';

interface MonopolyAuctionModalProps {
  auction: MonopolyAuctionState;
  players: Player[];
  ownership: Record<number, MonopolyOwnership>;
  onBid: (playerId: string, amount: number) => void;
  onPass: (playerId: string) => void;
}

export const MonopolyAuctionModal: React.FC<MonopolyAuctionModalProps> = ({
  auction,
  players,
  ownership,
  onBid,
  onPass,
}) => {
  const space = MONOPOLY_SPACES[auction.spaceIndex];
  const turnBidder = players.find((p) => p.id === auction.turnBidderId);
  const highestBidder = auction.highestBidderId
    ? players.find((p) => p.id === auction.highestBidderId)
    : null;

  const minNextBid = auction.currentBid === 0 ? 10 : auction.currentBid + 10;

  // Smart automated Bot bidding turn inside Auction
  useEffect(() => {
    if (!turnBidder || !turnBidder.isBot) return;

    const timer = window.setTimeout(() => {
      if (auction.highestBidderId === turnBidder.id) {
        onPass(turnBidder.id);
        return;
      }
      const maxBid = getBotAuctionMaxBid(
        turnBidder,
        auction.spaceIndex,
        ownership
      );
      const step = maxBid - auction.currentBid >= 60 ? 25 : 10;
      const desiredBid = auction.currentBid === 0 ? 10 : auction.currentBid + step;
      if (desiredBid <= maxBid && desiredBid <= turnBidder.cash) {
        sound.playClick();
        onBid(turnBidder.id, desiredBid);
      } else {
        onPass(turnBidder.id);
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [
    turnBidder,
    auction.highestBidderId,
    auction.spaceIndex,
    auction.currentBid,
    ownership,
    onBid,
    onPass,
  ]);

  if (!space) return null;

  const bidIncrements = auction.currentBid === 0 ? [10, 25, 50] : [10, 25, 50];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141816]/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auction-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-2xl overflow-hidden">
        {/* Property Color Header */}
        <div
          className="h-3 w-full"
          style={{
            backgroundColor: space.colorGroup
              ? MONOPOLY_GROUP_COLORS[space.colorGroup]
              : '#2F6B4F',
          }}
        />

        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2F6B4F]">
                <Gavel className="w-4 h-4 shrink-0" />
                <span>Property Auction</span>
              </div>
              <h2
                id="auction-modal-title"
                className="font-display text-xl font-bold text-[#141816] mt-0.5"
              >
                {space.name}
              </h2>
              <p className="text-xs font-semibold text-[#3B423D] mt-0.5">
                List Price{' '}
                <span className="font-mono-num text-[#141816]">
                  ${space.price}
                </span>
                {space.rents ? (
                  <>
                    {' '}
                    · Base Rent{' '}
                    <span className="font-mono-num text-[#141816]">
                      ${space.rents[0]}
                    </span>
                  </>
                ) : null}
                {space.mortgageValue ? (
                  <>
                    {' '}
                    · Mortgage{' '}
                    <span className="font-mono-num text-[#141816]">
                      ${space.mortgageValue}
                    </span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="rounded-xl bg-[#FAF8F3] border border-[#D7CFC1] px-3 py-2 text-right shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#5A605C]">
                Current Bid
              </div>
              <div className="font-mono-num text-xl font-extrabold text-[#1F563D]">
                ${auction.currentBid}
              </div>
              <div className="text-[11px] font-semibold text-[#2C332F] truncate max-w-[110px]">
                {highestBidder ? highestBidder.name : 'Opening Bid'}
              </div>
            </div>
          </div>

          {/* Bidder Roster */}
          <div className="mt-4 space-y-1.5 max-h-44 overflow-y-auto">
            {auction.activeParticipantIds.map((pid) => {
              const p = players.find((pl) => pl.id === pid);
              if (!p) return null;
              const isPassed = auction.passedPlayerIds.includes(pid);
              const isLeader = auction.highestBidderId === pid;
              const isTurn = auction.turnBidderId === pid;
              return (
                <div
                  key={pid}
                  className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                    isTurn
                      ? 'bg-[#F0F7F3] border-[#2F6B4F]'
                      : isPassed
                        ? 'bg-[#F4F1EA] border-[#E2DBCD] opacity-65'
                        : 'bg-white border-[#DDD6C8]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CharacterAvatar
                      characterId={p.characterId}
                      size={28}
                      isActive={isTurn}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#141816] truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] font-mono-num font-bold text-[#3B423D]">
                        ${p.cash.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-md text-[11px] font-bold shrink-0 ${
                      isPassed
                        ? 'bg-[#E7E1D5] text-[#4C524E]'
                        : isLeader
                          ? 'bg-[#2F6B4F] text-white'
                          : isTurn
                            ? 'bg-[#FDF1E8] border border-[#D98245] text-[#7A3107]'
                            : 'bg-[#F4F1EA] text-[#2C332F]'
                    }`}
                  >
                    {isPassed
                      ? 'Passed'
                      : isLeader
                        ? 'Highest Bid'
                        : isTurn
                          ? p.isBot
                            ? 'Thinking...'
                            : 'Your Call'
                          : 'In Auction'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Active Human Bid Controls */}
          <div className="mt-4 pt-3 border-t border-[#E6DFD2]">
            {turnBidder && !turnBidder.isBot ? (
              <div>
                <div className="text-xs font-bold text-[#141816] mb-2">
                  {turnBidder.name}&apos;s turn to bid (Cash:{' '}
                  <span className="font-mono-num text-[#1F563D]">
                    ${turnBidder.cash.toLocaleString()}
                  </span>
                  )
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {bidIncrements.map((inc) => {
                    const targetBid =
                      auction.currentBid === 0 ? inc : auction.currentBid + inc;
                    const affordable = turnBidder.cash >= targetBid;
                    return (
                      <button
                        key={inc}
                        type="button"
                        disabled={!affordable}
                        onClick={() => {
                          sound.playClick();
                          onBid(turnBidder.id, targetBid);
                        }}
                        className="flex-1 min-w-[76px] min-h-[42px] px-3 py-2 rounded-xl bg-[#2F6B4F] text-white text-xs font-extrabold font-mono-num hover:bg-[#275A42] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        {auction.currentBid === 0
                          ? `Bid $${targetBid}`
                          : `+$${inc} ($${targetBid})`}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onPass(turnBidder.id);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EFECE3] border border-[#CFC5B4] text-xs font-bold text-[#141816] hover:bg-[#E2DBCD] cursor-pointer transition-colors"
                  >
                    Pass
                  </button>
                </div>
                {turnBidder.cash < minNextBid && (
                  <p className="mt-1.5 text-[11px] font-medium text-[#B3391E]">
                    Not enough cash to place the minimum ${minNextBid} bid — click Pass.
                  </p>
                )}
              </div>
            ) : (
              <div className="min-h-[42px] flex items-center justify-center text-xs font-bold text-[#3B423D]">
                {turnBidder
                  ? `${turnBidder.name} is considering a bid...`
                  : 'Resolving auction...'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
