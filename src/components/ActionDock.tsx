import { Banknote, Lock, MessageCircle, Pause, RefreshCw } from 'lucide-react';
import type { GamePhase } from '../shared/ceeLoEngine';

export interface FloatingEmojiItem {
  id: string;
  emoji: string;
  playerName: string;
  offsetX: number;
}

interface ActionDockProps {
  phase: GamePhase;
  isLiveMode: boolean;
  canRoll: boolean;
  isReroll: boolean;
  rerollCooldownActive: boolean;
  canLockBankPot: boolean;
  draftBankPot: number;
  canPlaceBet: boolean;
  challengerBet: number;
  canSitOut: boolean;
  activeBetLabel: string | null;
  canPassBank: boolean;
  canNextRound: boolean;
  isRolling: boolean;
  activeTurnName: string | null;
  turnSecondsLeft: number | null;
  unreadChatCount: number;
  onRoll: () => void;
  onLockBankPot: () => void;
  onPlaceBet: () => void;
  onSitOut: () => void;
  onPassBank: () => void;
  onNextRound: () => void;
  onSendReaction: (emoji: string) => void;
  onOpenMobileChat: () => void;
}

const REACTION_EMOJIS = ['🔥', '💀', '👑', '😂'];

function getTimerBadgeClass(phase: GamePhase, secs: number): string {
  if (phase === 'PHASE_1_SET_BANK') {
    if (secs < 10) return 'bg-rose-500 text-white animate-pulse';
    if (secs <= 15) return 'bg-amber-500 text-white';
    return 'bg-black/20 text-white';
  }
  return secs <= 5 ? 'bg-rose-500 text-white animate-pulse' : 'bg-black/20 text-white';
}

export function ActionDock({
  phase,
  isLiveMode,
  canRoll,
  isReroll,
  rerollCooldownActive,
  canLockBankPot,
  draftBankPot,
  canPlaceBet,
  challengerBet,
  canSitOut,
  activeBetLabel,
  canPassBank,
  canNextRound,
  isRolling,
  activeTurnName,
  turnSecondsLeft,
  unreadChatCount,
  onRoll,
  onLockBankPot,
  onPlaceBet,
  onSitOut,
  onPassBank,
  onNextRound,
  onSendReaction,
  onOpenMobileChat,
}: ActionDockProps) {
  const rollButtonDisabled = !canRoll || isRolling || rerollCooldownActive;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]">
      <div className="floating-dock rounded-full px-2.5 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {canNextRound ? (
          <button
            type="button"
            onClick={onNextRound}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Next Round</span>
          </button>
        ) : phase === 'PHASE_1_SET_BANK' ? (
          <button
            type="button"
            onClick={onLockBankPot}
            disabled={!canLockBankPot}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {canLockBankPot
                ? `Lock $${draftBankPot} Pot`
                : activeTurnName
                ? `${activeTurnName} Setting Bank`
                : 'Setting Bank…'}
            </span>
            {turnSecondsLeft !== null && (
              <span
                className={`ml-0.5 rounded-full px-2 py-0.5 text-[10px] font-mono-tabular font-extrabold ${getTimerBadgeClass(
                  phase,
                  turnSecondsLeft
                )}`}
              >
                {turnSecondsLeft}s
              </span>
            )}
          </button>
        ) : phase === 'PHASE_2_CLOCKWISE_BETTING' ? (
          <>
            <button
              type="button"
              onClick={onPlaceBet}
              disabled={!canPlaceBet}
              className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {canPlaceBet
                  ? `Bet $${challengerBet}`
                  : activeTurnName
                  ? `${activeTurnName} Betting…`
                  : 'Betting…'}
              </span>
              {turnSecondsLeft !== null && (
                <span
                  className={`ml-0.5 rounded-full px-2 py-0.5 text-[10px] font-mono-tabular font-extrabold ${getTimerBadgeClass(
                    phase,
                    turnSecondsLeft
                  )}`}
                >
                  {turnSecondsLeft}s
                </span>
              )}
            </button>
            {canSitOut && (
              <button
                type="button"
                onClick={onSitOut}
                className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>Sit Out</span>
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onRoll}
            disabled={rollButtonDisabled}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>🎲</span>
            <span>
              {isRolling
                ? 'Rolling…'
                : rerollCooldownActive
                ? 'No Point — Wait…'
                : canRoll
                ? isReroll
                  ? activeBetLabel
                    ? `Roll Again (${activeBetLabel})`
                    : 'Roll Again'
                  : activeBetLabel
                  ? `Roll (${activeBetLabel})`
                  : 'Roll Dice'
                : activeTurnName
                ? `${activeTurnName}'s Turn`
                : 'Waiting…'}
            </span>
            {turnSecondsLeft !== null && !isRolling && (
              <span
                className={`ml-0.5 rounded-full px-2 py-0.5 text-[10px] font-mono-tabular font-extrabold ${getTimerBadgeClass(
                  phase,
                  turnSecondsLeft
                )}`}
              >
                {turnSecondsLeft}s
              </span>
            )}
          </button>
        )}

        {canPassBank && (
          <button
            type="button"
            onClick={onPassBank}
            className="inline-flex items-center rounded-full bg-[#18181B] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-zinc-800 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pass Bank
          </button>
        )}

        {/* Mobile Chat Drawer Trigger with Unread Dot/Counter */}
        <button
          type="button"
          onClick={onOpenMobileChat}
          aria-label="Open Table Chat and Gifts"
          className="lg:hidden relative inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200 px-3.5 py-2.5 text-xs font-bold text-[#111817] hover:bg-gray-50 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          <span>Chat</span>
          {unreadChatCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono-tabular font-extrabold">
              {unreadChatCount > 9 ? '9+' : unreadChatCount}
            </span>
          )}
        </button>

        {isLiveMode && (
          <div className="flex items-center gap-1 pl-1 border-l border-gray-200">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onSendReaction(emoji)}
                aria-label={`Send ${emoji} reaction`}
                className="h-9 w-9 rounded-full hover:bg-gray-100 active:scale-90 flex items-center justify-center text-base transition-transform cursor-pointer shrink-0"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
