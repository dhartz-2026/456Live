import { Lock, RefreshCw } from 'lucide-react';

export interface FloatingEmojiItem {
  id: string;
  emoji: string;
  playerName: string;
  offsetX: number;
}

interface ActionDockProps {
  isLiveMode: boolean;
  canRoll: boolean;
  isReroll: boolean;
  rerollCooldownActive: boolean;
  needsBankPotLock: boolean;
  draftBankPot: number;
  canLockBankPot: boolean;
  activeBetLabel: string | null;
  canPassBank: boolean;
  canNextRound: boolean;
  isRolling: boolean;
  activeTurnName: string | null;
  turnSecondsLeft: number | null;
  onRoll: () => void;
  onLockBankPot: () => void;
  onPassBank: () => void;
  onNextRound: () => void;
  onSendReaction: (emoji: string) => void;
}

const REACTION_EMOJIS = ['🔥', '💀', '👑', '😂'];

export function ActionDock({
  isLiveMode,
  canRoll,
  isReroll,
  rerollCooldownActive,
  needsBankPotLock,
  draftBankPot,
  canLockBankPot,
  activeBetLabel,
  canPassBank,
  canNextRound,
  isRolling,
  activeTurnName,
  turnSecondsLeft,
  onRoll,
  onLockBankPot,
  onPassBank,
  onNextRound,
  onSendReaction,
}: ActionDockProps) {
  const rollButtonDisabled = !canRoll || isRolling || rerollCooldownActive;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]">
      <div className="floating-dock rounded-full px-2.5 py-2 flex items-center gap-2 overflow-x-auto">
        {canNextRound ? (
          <button
            type="button"
            onClick={onNextRound}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Next Round</span>
          </button>
        ) : needsBankPotLock ? (
          <button
            type="button"
            onClick={onLockBankPot}
            disabled={!canLockBankPot}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-95 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {canLockBankPot
                ? `Lock $${draftBankPot} Pot`
                : activeTurnName
                ? `${activeTurnName} Setting Pot…`
                : 'Setting Pot…'}
            </span>
          </button>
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
                className={`ml-0.5 rounded-full px-2 py-0.5 text-[10px] font-mono-tabular font-extrabold ${
                  turnSecondsLeft <= 5
                    ? 'bg-rose-500 text-white'
                    : 'bg-black/20 text-white'
                }`}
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
