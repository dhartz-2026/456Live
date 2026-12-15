import { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  Clock,
  Crown,
  Dices,
  Flame,
  Lock,
  Pause,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { getPlayerTotalWealth } from '../shared/ceeLoEngine';
import type {
  ActiveGiftEvent,
  GiftId,
  PlayerState,
  StakesMode,
  TableState,
} from '../shared/ceeLoEngine';
import { soundEngine } from '../utils/soundEngine';
import { CircularDicePitCanvas } from './CircularDicePitCanvas';
import { TableChatSidebar } from './TableChatSidebar';

interface GameTableProps {
  table: TableState;
  localClientId: string | null;
  canRollNow: boolean;
  isReroll: boolean;
  rerollCooldownActive: boolean;
  canPassBankNow: boolean;
  canNextRound: boolean;
  draftBankPot: number;
  onDraftBankPotChange: (amount: number) => void;
  onLockBankPot: (amount: number) => void;
  challengerBet: number;
  onChallengerBetChange: (amount: number) => void;
  onPlaceBet: (amount: number) => void;
  onSitOut: () => void;
  turnSecondsLeft: number | null;
  activeGifts: ActiveGiftEvent[];
  onRoll: () => void;
  onPassBank: () => void;
  onNextRound: () => void;
  onShareLink: () => void;
  onPhysicsSettled: (rollId: string) => void;
  onSendChat: (senderId: string, text: string) => void;
  onSendGift: (senderId: string, targetId: string, giftId: GiftId) => void;
}

function getResultBadge(
  player: PlayerState,
  isBanker: boolean,
  stakesMode: StakesMode
) {
  if (player.eliminated || player.roundResult === 'eliminated') {
    return {
      text: '💸 Out — Bystander',
      cls: 'bg-gray-100 text-gray-500 border-gray-200',
    };
  }
  if (player.roundResult === 'rolling') {
    return {
      text: 'Rolling…',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (player.roundResult === 'sitting_out') {
    return {
      text: '⏸️ Sitting Out',
      cls: 'bg-gray-100 text-[#6B7280] border-gray-200',
    };
  }
  if (player.roundResult === 'bank_tapped') {
    return {
      text: '⏸️ Bank Tapped — Waiting',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (player.roundResult === 'bet_placed') {
    return {
      text: `Bet $${player.currentBet}`,
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (player.roundResult === 'skipped') {
    return {
      text: '⏱️ Passed (15s)',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (player.roundResult === 'unmatched') {
    return {
      text: 'No Point · Re-roll',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (player.isNextBanker || player.roundResult === 'next_banker') {
    return {
      text: '👑 Next Banker!',
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  if (player.roundResult === 'won') {
    const amt = Math.abs(player.roundDelta || player.lastCashDelta);
    return {
      text: stakesMode === 'money' && amt > 0 ? `Won +$${amt}` : 'Won',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (player.roundResult === 'lost') {
    const amt = Math.abs(player.lastCashDelta || player.roundDelta);
    return {
      text: stakesMode === 'money' && amt > 0 ? `Lost -$${amt}` : 'Lost',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (player.roundResult === 'push') {
    return {
      text: 'Push',
      cls: 'bg-gray-100 text-[#6B7280] border-gray-200',
    };
  }
  if (player.roundResult === 'busted') {
    return {
      text: 'Busted',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (player.roundResult === 'bank_set' && isBanker) {
    return {
      text: player.outcome?.label ?? 'Point Set',
      cls: 'bg-emerald-600 text-white border-emerald-600',
    };
  }
  return {
    text: 'Waiting',
    cls: 'bg-gray-50 text-[#6B7280] border-gray-200',
  };
}

function getPhase1TimerPill(secs: number) {
  if (secs < 10) {
    return {
      cls: 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse',
      text: `Auto-passing Bank in ${secs}s...`,
    };
  }
  if (secs <= 15) {
    return {
      cls: 'bg-amber-50 border-amber-300 text-amber-800',
      text: `${secs}s left`,
    };
  }
  return {
    cls: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    text: `${secs}s`,
  };
}

function SeatCard({
  player,
  isBanker,
  isTurn,
  isRolling,
  isLocalUser,
  stakesMode,
  bankPot,
  activeGift,
}: {
  player: PlayerState;
  isBanker: boolean;
  isTurn: boolean;
  isRolling: boolean;
  isLocalUser: boolean;
  stakesMode: StakesMode;
  bankPot: number;
  activeGift: ActiveGiftEvent | null;
}) {
  const [shaking, setShaking] = useState(false);
  const lastShakenRollRef = useRef<string | null>(player.cashLossRollId);

  useEffect(() => {
    if (
      stakesMode === 'money' &&
      player.cashLossRollId &&
      player.cashLossRollId !== lastShakenRollRef.current
    ) {
      lastShakenRollRef.current = player.cashLossRollId;
      setShaking(true);
      const timer = setTimeout(() => setShaking(false), 620);
      return () => clearTimeout(timer);
    }
  }, [player.cashLossRollId, stakesMode]);

  const celebrated = Boolean(player.outcome?.isCelebration && !isRolling);
  const badge = getResultBadge(player, isBanker, stakesMode);

  return (
    <article
      className={`relative bento-card p-3 flex flex-col justify-between gap-2 transition-all bg-white/95 ${
        player.eliminated
          ? 'opacity-50 bg-gray-50/90 border-gray-200'
          : celebrated
          ? 'celebrate-card-glow border-emerald-400'
          : isTurn
          ? 'ring-2 ring-[#10B981] border-emerald-400 shadow-md'
          : isBanker
          ? 'border-amber-300/90 shadow-sm'
          : ''
      } ${shaking ? 'animate-life-loss-shake' : ''}`}
    >
      {/* 2.5-Second Flying Gift Animation Overlay */}
      {activeGift && (
        <div
          key={activeGift.id}
          aria-live="polite"
          className="pointer-events-none absolute -top-4 inset-x-0 z-30 flex flex-col items-center animate-gift-land"
        >
          <span className="text-3xl drop-shadow-md leading-none">
            {activeGift.emoji}
          </span>
          <span className="mt-1 rounded-full bg-white/95 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-[#111817] shadow-sm whitespace-nowrap">
            {activeGift.tagline}
          </span>
        </div>
      )}

      <div className="flex items-start justify-between gap-1.5 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                player.eliminated
                  ? 'bg-gray-400'
                  : player.online
                  ? 'bg-[#10B981]'
                  : 'bg-gray-300'
              }`}
              title={
                player.eliminated
                  ? 'Out — Bystander'
                  : player.online
                  ? 'Online'
                  : 'Offline'
              }
            />
            <span className="text-xs sm:text-sm font-extrabold text-[#111817] truncate">
              {player.name}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 flex-wrap">
            {isBanker && !player.eliminated && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-100 to-emerald-100 border border-amber-300/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#111817]">
                <Crown className="h-2.5 w-2.5 text-amber-600" aria-hidden="true" />
                <span>BANKER</span>
              </span>
            )}
            {isLocalUser && (
              <span className="text-[10px] font-bold text-emerald-700">You</span>
            )}
          </div>
        </div>

        {stakesMode === 'money' && (
          <div className="shrink-0 flex flex-col items-end gap-0.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold whitespace-nowrap ${
                player.eliminated
                  ? 'bg-gray-100 border-gray-200 text-gray-500'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>💰 ${player.cash}</span>
            </span>
            {isBanker && bankPot > 0 && !player.eliminated && (
              <span className="text-[9px] font-bold text-[#6B7280] leading-none">
                Reserve
              </span>
            )}
            {shaking && player.lastCashDelta < 0 && (
              <span className="text-[10px] font-extrabold text-rose-600 leading-none">
                -${Math.abs(player.lastCashDelta)}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-gray-100">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold truncate ${badge.cls}`}
        >
          {badge.text}
        </span>

        {player.dice && !isRolling ? (
          <span className="font-mono-tabular text-[11px] font-bold text-[#111817] whitespace-nowrap shrink-0">
            [{player.dice.join('-')}]
          </span>
        ) : isRolling ? (
          <span className="text-[10px] font-bold text-emerald-600 whitespace-nowrap shrink-0">
            •••
          </span>
        ) : (
          <span className="text-[10px] text-gray-400 whitespace-nowrap shrink-0">
            —
          </span>
        )}
      </div>
    </article>
  );
}

export function GameTable({
  table,
  localClientId,
  canRollNow,
  isReroll,
  rerollCooldownActive,
  canPassBankNow,
  canNextRound,
  draftBankPot,
  onDraftBankPotChange,
  onLockBankPot,
  challengerBet,
  onChallengerBetChange,
  onPlaceBet,
  onSitOut,
  turnSecondsLeft,
  activeGifts,
  onRoll,
  onPassBank,
  onNextRound,
  onShareLink,
  onPhysicsSettled,
  onSendChat,
  onSendGift,
}: GameTableProps) {
  const banker =
    table.players.find((p) => p.id === table.bankerId) ?? table.players[0];
  const activePlayer =
    table.players.find((p) => p.id === table.activeTurnPlayerId) ?? null;

  const displayRoller =
    table.activeRoll
      ? table.players.find((p) => p.id === table.activeRoll?.playerId) ?? activePlayer
      : table.lastUnmatchedNotice
      ? table.players.find((p) => p.id === table.lastUnmatchedNotice?.playerId) ?? activePlayer
      : activePlayer ?? banker;

  const isPitRolling = Boolean(table.activeRoll);
  const pitDice = isPitRolling
    ? table.activeRoll?.dice ?? null
    : table.lastUnmatchedNotice
    ? table.lastUnmatchedNotice.dice
    : table.phase === 'PHASE_3_ROLLING' || table.phase === 'round_summary'
    ? displayRoller?.dice ?? banker?.dice ?? null
    : null;
  const pitOutcome = isPitRolling
    ? null
    : table.lastUnmatchedNotice
    ? { label: 'No Point', isCelebration: false, isAutoLoss: false, kind: 'unmatched' as const }
    : table.phase === 'PHASE_3_ROLLING' || table.phase === 'round_summary'
    ? displayRoller?.outcome ?? banker?.outcome ?? null
    : null;

  const pitHighlight: 'none' | 'celebrate' | 'bust' | 'point' | 'unmatched' =
    pitOutcome?.kind === 'unmatched'
      ? 'unmatched'
      : pitOutcome?.isCelebration
      ? 'celebrate'
      : pitOutcome?.isAutoLoss
      ? 'bust'
      : table.bankerPoint !== null || table.bankerTrips !== null
      ? 'point'
      : 'none';

  const targetHandText =
    table.bankerTrips !== null
      ? `Target: All the Boys (${table.bankerTrips}-${table.bankerTrips}-${table.bankerTrips})`
      : table.bankerPoint !== null
      ? `Target Point: ${table.bankerPoint}`
      : null;

  const sortedLeaderboard = [...table.players].sort((a, b) => {
    if (table.stakesMode === 'money') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      const wealthA = getPlayerTotalWealth(a, table.bankerId, table.bankPot);
      const wealthB = getPlayerTotalWealth(b, table.bankerId, table.bankPot);
      if (wealthB !== wealthA) return wealthB - wealthA;
    }
    if (a.id === table.bankerId && b.id !== table.bankerId) return -1;
    if (b.id === table.bankerId && a.id !== table.bankerId) return 1;
    return 0;
  });

  const isYourTurnLive =
    table.mode === 'live' &&
    localClientId !== null &&
    table.activeTurnPlayerId === localClientId;

  const isLocalBankerControl =
    table.mode === 'local' ||
    (localClientId !== null && table.bankerId === localClientId);

  const isLocalActiveTurnControl =
    table.mode === 'local' ||
    (localClientId !== null && table.activeTurnPlayerId === localClientId);

  const isMoneyMode = table.stakesMode === 'money';
  const showPhase1BankSetup =
    isMoneyMode &&
    table.phase === 'PHASE_1_SET_BANK' &&
    table.players.length >= 2;

  const totalBankerWealth = banker ? banker.cash + table.bankPot : 0;
  const clampedDraftPot = Math.max(
    1,
    Math.min(Math.max(1, totalBankerWealth), Math.round(draftBankPot || 1))
  );

  const showPhase2Betting =
    isMoneyMode &&
    table.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
    activePlayer !== null &&
    table.players.length >= 2;

  const maxChallengerBet = activePlayer
    ? Math.max(1, Math.min(activePlayer.cash, table.uncoveredBankRemaining))
    : 1;
  const clampedChallengerBet = Math.max(
    1,
    Math.min(maxChallengerBet, Math.round(challengerBet || 1))
  );

  const seatCount = table.players.length;
  const arenaMinHeight =
    seatCount > 8
      ? 'md:min-h-[760px]'
      : seatCount > 5
      ? 'md:min-h-[700px]'
      : 'md:min-h-[650px]';

  const rollBtnDisabled = !canRollNow || isPitRolling || rerollCooldownActive;
  const phase1TimerPill =
    table.phase === 'PHASE_1_SET_BANK' && turnSecondsLeft !== null
      ? getPhase1TimerPill(turnSecondsLeft)
      : null;

  const displayedPot = showPhase1BankSetup ? clampedDraftPot : table.bankPot;
  const displayedUncovered = showPhase1BankSetup
    ? clampedDraftPot
    : table.uncoveredBankRemaining;

  const getLatestGiftForPlayer = (playerId: string): ActiveGiftEvent | null => {
    const matching = activeGifts.filter((g) => g.targetId === playerId);
    return matching.length > 0 ? matching[matching.length - 1] : null;
  };

  return (
    <div className="mt-5 space-y-5">
      {/* Celebration Callout Banner */}
      {table.lastCelebration && (
        <div
          role="status"
          className="rounded-2xl bg-gradient-to-r from-[#059669] via-[#10B981] to-amber-500 p-[1px] shadow-sm"
        >
          <div className="rounded-[15px] bg-white/95 px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#111817]">
              <Flame className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>{table.lastCelebration.message}</span>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-emerald-700 whitespace-nowrap shrink-0">
              [{table.lastCelebration.dice.join(' - ')}]
            </span>
          </div>
        </div>
      )}

      {/* Bank Is Tapped Banner */}
      {isMoneyMode &&
        table.bankTapped &&
        (table.phase === 'PHASE_3_ROLLING' || table.phase === 'round_summary') && (
          <div
            role="status"
            className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 px-4 py-2.5 flex items-center justify-between gap-3 shadow-2xs"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#111817]">
              <Lock className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                🔒 BANK IS TAPPED (${table.bankPot} Covered) — Remaining seats waiting for next round
              </span>
            </div>
          </div>
        )}

      {/* 15-Second Pace-of-Play Skip Notice */}
      {table.lastSkippedNotice &&
        (table.phase === 'PHASE_2_CLOCKWISE_BETTING' ||
          table.phase === 'PHASE_3_ROLLING') && (
          <div
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2 flex items-center justify-between gap-3 text-xs font-bold text-amber-900"
          >
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                {table.lastSkippedNotice.reason === 'bet_timeout'
                  ? `${table.lastSkippedNotice.playerName}'s 15s bet timer expired — marked Sitting Out for this round.`
                  : `${table.lastSkippedNotice.playerName} took over 15s — passed to keep the table moving!`}
              </span>
            </div>
          </div>
        )}

      {/* Waiting for Friends Banner in Live Mode */}
      {table.mode === 'live' && table.players.length < 2 && (
        <div className="bento-card p-4 border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#111817]">
              Waiting for friends to join Room {table.roomCode}
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Share the room link so at least 2 players are seated to start.
            </p>
          </div>
          <button
            type="button"
            onClick={onShareLink}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Share Invite Link</span>
          </button>
        </div>
      )}

      {/* Round Summary or Phase Status Banner */}
      {table.phase === 'round_summary' && table.roundSummaryText ? (
        <div className="bento-card p-4 border-emerald-300 bg-emerald-50/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-emerald-800">
              Round {table.roundNumber} Complete
            </div>
            <p className="text-sm font-bold text-[#111817] mt-0.5">
              {table.roundSummaryText}
            </p>
          </div>
          {canNextRound && (
            <button
              type="button"
              onClick={onNextRound}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#059669] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start Next Round</span>
            </button>
          )}
        </div>
      ) : (
        activePlayer &&
        table.players.length >= 2 &&
        table.phase !== 'match_over' && (
          <div className="rounded-2xl bg-white border border-gray-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#10B981] animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="text-sm font-extrabold text-[#111817]">
                {table.phase === 'PHASE_1_SET_BANK'
                  ? isLocalBankerControl
                    ? `${banker?.name ?? 'Banker'}: Set The Bank Pot (or Pass the Bank)`
                    : `Waiting for ${banker?.name ?? 'Banker'} to set The Bank Pot…`
                  : table.phase === 'PHASE_2_CLOCKWISE_BETTING'
                  ? table.mode === 'local'
                    ? `Clockwise Betting — ${activePlayer.name}'s Turn to Bet`
                    : isYourTurnLive
                    ? `Your Turn to Bet (${activePlayer.name}) — $${table.uncoveredBankRemaining} Uncovered`
                    : `Clockwise Betting — ${activePlayer.name} placing bet…`
                  : table.mode === 'local'
                  ? `Pass device to ${activePlayer.name} — ${activePlayer.name}'s Turn to Roll`
                  : isYourTurnLive
                  ? `Your Turn (${activePlayer.name}) — Tap ${
                      isReroll ? 'Roll Again' : 'Roll Dice'
                    }!`
                  : `${activePlayer.name}'s Turn to Roll`}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {phase1TimerPill && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-mono-tabular font-extrabold ${phase1TimerPill.cls}`}
                  title="Banker has 60 seconds to set the Bank Pot before auto-passing"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>{phase1TimerPill.text}</span>
                </span>
              )}

              {(table.phase === 'PHASE_2_CLOCKWISE_BETTING' ||
                (table.phase === 'PHASE_3_ROLLING' && table.bankerHasRolled)) &&
                turnSecondsLeft !== null &&
                !isPitRolling && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-mono-tabular font-extrabold ${
                      turnSecondsLeft <= 5
                        ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                    title="15-second turn shot clock"
                  >
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    <span>{turnSecondsLeft}s</span>
                  </span>
                )}

              <span className="text-xs font-semibold text-[#6B7280] tabular-nums">
                Round {table.roundNumber} ·{' '}
                {table.phase === 'PHASE_1_SET_BANK'
                  ? 'Phase 1: Set Bank'
                  : table.phase === 'PHASE_2_CLOCKWISE_BETTING'
                  ? 'Phase 2: Betting'
                  : targetHandText ?? 'Phase 3: Rolling'}
              </span>
            </div>
          </div>
        )
      )}

      {/* Main Content Split: Circular Dice Arena (8 cols) + Standings, Chat & 300x250 Ad (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Main: Circular Dice Arena */}
        <section aria-label="Circular Dice Arena" className="lg:col-span-8 space-y-5">
          <div
            className={`bento-card relative p-4 sm:p-6 bg-gradient-to-br from-white via-emerald-50/35 to-amber-50/30 overflow-hidden ${arenaMinHeight} flex flex-col items-center justify-center`}
          >
            {/* Subtle Circular Orbit Track (Desktop) */}
            <div
              aria-hidden="true"
              className="hidden md:block pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[78%] h-[78%] rounded-full border border-dashed border-emerald-300/60"
            />

            {/* Central Circular Rigid-Body Physics Dice Pit */}
            <div className="relative z-10 flex flex-col items-center justify-center text-center w-full max-w-[340px]">
              {/* Top Center Bank Pot + Uncovered Bank Left Pill */}
              <div className="mb-2 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-white/95 border border-gray-200 px-3.5 py-1 text-[11px] font-bold text-[#111817] shadow-2xs">
                <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                <span className="truncate max-w-[105px]">
                  Bank: {banker?.name ?? '—'}
                </span>
                {isMoneyMode && (
                  <>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular font-extrabold text-emerald-700">
                      Bank Pot: ${displayedPot}
                    </span>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`font-mono-tabular font-extrabold ${
                        displayedUncovered === 0 && table.bankTapped
                          ? 'text-amber-700'
                          : 'text-[#111817]'
                      }`}
                    >
                      Uncovered Left: ${displayedUncovered}
                    </span>
                  </>
                )}
                {targetHandText && (
                  <>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-700">{targetHandText}</span>
                  </>
                )}
              </div>

              <CircularDicePitCanvas
                activeRoll={table.activeRoll}
                restingDice={pitDice}
                highlightMode={pitHighlight}
                onWallTap={(speed) => soundEngine.playWallTap(speed)}
                onDieClack={(speed) => soundEngine.playDiceClack(speed)}
                onPhysicsSettled={onPhysicsSettled}
              />

              {/* Center Interactive Controls: Phase 1 Set Bank / Phase 2 Clockwise Betting / Phase 3 Roll */}
              <div className="mt-2.5 flex flex-col items-center gap-2 w-full min-h-[64px]">
                {showPhase1BankSetup ? (
                  isLocalBankerControl ? (
                    <div className="w-full rounded-2xl border border-emerald-200 bg-white/95 p-3 shadow-xs space-y-2.5 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#111817]">
                          💰 Set The Bank Pot
                        </span>
                        {phase1TimerPill ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono-tabular font-extrabold ${phase1TimerPill.cls}`}
                          >
                            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{phase1TimerPill.text}</span>
                          </span>
                        ) : (
                          <span className="font-mono-tabular text-[11px] font-bold text-emerald-700">
                            Reserve: ${totalBankerWealth - clampedDraftPot}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B7280] font-mono-tabular">
                        <span>Bank Pot: ${clampedDraftPot}</span>
                        <span>Uncovered Left: ${clampedDraftPot}</span>
                        <span>Reserve: ${totalBankerWealth - clampedDraftPot}</span>
                      </div>

                      <input
                        type="range"
                        min={1}
                        max={Math.max(1, totalBankerWealth)}
                        step={1}
                        value={clampedDraftPot}
                        onChange={(e) =>
                          onDraftBankPotChange(Number(e.target.value))
                        }
                        aria-label="Bank Pot amount"
                        className="w-full accent-[#059669] cursor-pointer"
                      />

                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {table.bankPot > 0 && table.bankPot <= totalBankerWealth && (
                          <button
                            type="button"
                            onClick={() => onDraftBankPotChange(table.bankPot)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold tabular-nums transition-colors cursor-pointer ${
                              clampedDraftPot === table.bankPot
                                ? 'bg-[#059669] text-white'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            Keep ${table.bankPot}
                          </button>
                        )}
                        {[5, 10, 25].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            disabled={amt > totalBankerWealth}
                            onClick={() => onDraftBankPotChange(amt)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              clampedDraftPot === amt
                                ? 'bg-[#059669] text-white'
                                : 'bg-gray-100 text-[#111817] hover:bg-gray-200'
                            }`}
                          >
                            ${amt}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            onDraftBankPotChange(
                              Math.max(1, Math.floor(totalBankerWealth / 2))
                            )
                          }
                          className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-[#111817] hover:bg-gray-200 cursor-pointer"
                        >
                          Half
                        </button>
                        <button
                          type="button"
                          onClick={() => onDraftBankPotChange(totalBankerWealth)}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                            clampedDraftPot === totalBankerWealth
                              ? 'bg-amber-500 text-white'
                              : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          All-In
                        </button>
                      </div>

                      <div className="flex items-center justify-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onLockBankPot(clampedDraftPot)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#047857] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Lock ${clampedDraftPot} Pot</span>
                        </button>
                        {canPassBankNow && (
                          <button
                            type="button"
                            onClick={onPassBank}
                            className="rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Pass the Bank
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white/95 border border-gray-200 px-4 py-2.5 text-xs font-bold text-[#6B7280] space-y-1">
                      <div>
                        Waiting for {banker?.name} to lock The Bank Pot…
                      </div>
                      {phase1TimerPill && (
                        <div className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono-tabular font-extrabold mx-auto mt-1 border-gray-200 text-[#111817]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span className={turnSecondsLeft !== null && turnSecondsLeft < 10 ? 'text-rose-600' : ''}>
                            {phase1TimerPill.text}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                ) : showPhase2Betting ? (
                  isLocalActiveTurnControl && activePlayer ? (
                    <div className="w-full rounded-2xl border border-emerald-200 bg-white/95 p-3 shadow-xs space-y-2.5 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#111817] truncate">
                          💵 {activePlayer.name}&apos;s Bet
                        </span>
                        <span className="font-mono-tabular text-[11px] font-bold text-emerald-700 whitespace-nowrap">
                          Max ${maxChallengerBet} · {turnSecondsLeft ?? 15}s
                        </span>
                      </div>

                      <input
                        type="range"
                        min={1}
                        max={maxChallengerBet}
                        step={1}
                        value={clampedChallengerBet}
                        onChange={(e) =>
                          onChallengerBetChange(Number(e.target.value))
                        }
                        aria-label="Challenger bet amount"
                        className="w-full accent-[#059669] cursor-pointer"
                      />

                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {[5, 10].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            disabled={amt > maxChallengerBet}
                            onClick={() => onChallengerBetChange(amt)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              clampedChallengerBet === amt
                                ? 'bg-[#059669] text-white'
                                : 'bg-gray-100 text-[#111817] hover:bg-gray-200'
                            }`}
                          >
                            ${amt}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => onChallengerBetChange(maxChallengerBet)}
                          className={`rounded-full px-3 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                            clampedChallengerBet === maxChallengerBet
                              ? 'bg-amber-500 text-white'
                              : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          Tap the Bank (${maxChallengerBet})
                        </button>
                      </div>

                      <div className="flex items-center justify-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onPlaceBet(clampedChallengerBet)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#047857] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Place Bet (${clampedChallengerBet})</span>
                        </button>
                        <button
                          type="button"
                          onClick={onSitOut}
                          className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pause className="h-3 w-3" aria-hidden="true" />
                          <span>Sit Out Round</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-full bg-white/95 border border-gray-200 px-3.5 py-1.5 text-xs font-bold text-[#6B7280]">
                      Waiting for {activePlayer?.name} to place bet (${table.uncoveredBankRemaining} uncovered)…
                    </div>
                  )
                ) : (
                  <>
                    {table.lastUnmatchedNotice && !isPitRolling ? (
                      <div
                        role="status"
                        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-300 px-3.5 py-1 text-xs font-extrabold text-amber-900 shadow-2xs"
                      >
                        <span>
                          No Point ([{table.lastUnmatchedNotice.dice.join('-')}]) — Roll Again!
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-[#111817]">
                        {isPitRolling
                          ? `${displayRoller?.name ?? 'Player'} rolling${
                              isMoneyMode && table.activeRoll?.betAmount
                                ? ` ($${table.activeRoll.betAmount})`
                                : ''
                            }…`
                          : pitOutcome
                          ? `${displayRoller?.name}: ${pitOutcome.label}`
                          : activePlayer
                          ? `${activePlayer.name} to roll`
                          : 'Round Complete'}
                      </div>
                    )}

                    {(canRollNow || canPassBankNow) && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {canRollNow && (
                          <button
                            type="button"
                            onClick={onRoll}
                            disabled={rollBtnDisabled}
                            className="rounded-full bg-[#059669] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#047857] disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {rerollCooldownActive
                              ? 'No Point — Wait…'
                              : isReroll
                              ? isMoneyMode &&
                                activePlayer &&
                                activePlayer.id !== table.bankerId &&
                                activePlayer.currentBet > 0
                                ? `🎲 Roll Again ($${activePlayer.currentBet})`
                                : '🎲 Roll Again'
                              : isMoneyMode &&
                                activePlayer &&
                                activePlayer.id !== table.bankerId &&
                                activePlayer.currentBet > 0
                              ? `🎲 Roll for $${activePlayer.currentBet}`
                              : '🎲 Roll Dice'}
                          </button>
                        )}
                        {canPassBankNow && (
                          <button
                            type="button"
                            onClick={onPassBank}
                            className="rounded-full bg-[#18181B] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Pass the Bank
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Desktop Radial Outer Seat Cards around the Circular Dice Pit */}
            <div className="hidden md:block">
              {table.players.map((player, idx) => {
                const angle =
                  -Math.PI / 2 + (idx / Math.max(1, seatCount)) * Math.PI * 2;
                const rx = seatCount > 8 ? 40.5 : 39;
                const ry = seatCount > 8 ? 41.5 : 40.5;
                const leftPct = 50 + rx * Math.cos(angle);
                const topPct = 50 + ry * Math.sin(angle);

                return (
                  <div
                    key={player.id}
                    style={{
                      left: `${leftPct.toFixed(2)}%`,
                      top: `${topPct.toFixed(2)}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-20 ${
                      seatCount > 8 ? 'w-[144px]' : 'w-[162px] lg:w-[172px]'
                    }`}
                  >
                    <SeatCard
                      player={player}
                      isBanker={player.id === table.bankerId}
                      isTurn={table.activeTurnPlayerId === player.id}
                      isRolling={table.activeRoll?.playerId === player.id}
                      isLocalUser={player.id === localClientId}
                      stakesMode={table.stakesMode}
                      bankPot={table.bankPot}
                      activeGift={getLatestGiftForPlayer(player.id)}
                    />
                  </div>
                );
              })}
            </div>

            {/* Mobile Outer Seat Ring Grid (Clean 2-column layout below pit) */}
            <div className="md:hidden w-full mt-4 grid grid-cols-2 gap-2.5">
              {table.players.map((player) => (
                <SeatCard
                  key={player.id}
                  player={player}
                  isBanker={player.id === table.bankerId}
                  isTurn={table.activeTurnPlayerId === player.id}
                  isRolling={table.activeRoll?.playerId === player.id}
                  isLocalUser={player.id === localClientId}
                  stakesMode={table.stakesMode}
                  bankPot={table.bankPot}
                  activeGift={getLatestGiftForPlayer(player.id)}
                />
              ))}
            </div>
          </div>

          {/* AdSense Horizontal Banner Zone (320x50 / 728x90) — spaced >= 24px (mt-7) from interactive controls */}
          <aside
            aria-label="Advertisement horizontal banner slot"
            className="mt-7 bento-card p-3 sm:p-4 bg-gray-50/70 flex items-center justify-center"
          >
            <div className="w-full max-w-[728px] min-h-[50px] sm:min-h-[90px] rounded-xl border border-dashed border-gray-300 bg-white/80 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 px-4 py-2 text-center">
              <span className="text-[11px] font-semibold text-[#6B7280]">
                Advertisement
              </span>
              <span className="hidden sm:inline text-gray-300" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] sm:text-xs font-mono-tabular text-gray-400">
                320×50 Mobile / 728×90 Desktop Ad Slot
              </span>
            </div>
          </aside>
        </section>

        {/* Right Column: Standings + Desktop Table Chat & Gifts + 300x250 Rectangular Ad Slot */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="bento-card p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                {isMoneyMode ? (
                  <Banknote
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                ) : (
                  <Dices
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                )}
                <h3 className="text-sm font-extrabold text-[#111817]">
                  {isMoneyMode ? 'Bankroll Standings' : 'Table Standings'}
                </h3>
              </div>
              <span className="text-xs text-[#6B7280] tabular-nums">
                Round {table.roundNumber}
              </span>
            </div>

            <div className="mt-3 divide-y divide-gray-100">
              {sortedLeaderboard.map((p, idx) => {
                const totalWealth = getPlayerTotalWealth(
                  p,
                  table.bankerId,
                  table.bankPot
                );
                const isCurrentBanker = p.id === banker?.id && !p.eliminated;

                return (
                  <div
                    key={p.id}
                    className={`py-2.5 flex items-center justify-between gap-3 ${
                      p.eliminated ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold text-[#6B7280] w-5 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#111817] truncate">
                          {p.name}
                          {isCurrentBanker ? ' 👑' : ''}
                        </div>
                        {isMoneyMode && isCurrentBanker && table.bankPot > 0 && (
                          <div className="text-[10px] text-[#6B7280] font-mono-tabular">
                            ${p.cash} reserve + ${table.bankPot} pot
                          </div>
                        )}
                      </div>
                    </div>

                    {isMoneyMode ? (
                      p.eliminated ? (
                        <span className="text-xs font-bold text-gray-500 whitespace-nowrap shrink-0">
                          💸 Out
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-sm font-extrabold text-emerald-700 whitespace-nowrap shrink-0">
                          💰 ${totalWealth}
                        </span>
                      )
                    ) : (
                      <span className="text-xs font-bold text-[#6B7280] whitespace-nowrap shrink-0">
                        {p.outcome ? p.outcome.shortLabel : isCurrentBanker ? 'Banker' : 'Playing'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop Table Chat & Gifts Sidebar */}
          <div className="hidden lg:block">
            <TableChatSidebar
              messages={table.chatMessages}
              players={table.players}
              bankerId={table.bankerId}
              activeTurnPlayerId={table.activeTurnPlayerId}
              localClientId={localClientId}
              isLiveMode={table.mode === 'live'}
              variant="desktop"
              onSendMessage={onSendChat}
              onSendGift={onSendGift}
            />
          </div>

          {/* AdSense Rectangular Placement Zone (300x250) — spaced >= 24px (gap-6) */}
          <div
            aria-label="Advertisement 300 by 250 slot"
            className="bento-card p-4 bg-gray-50/70 flex items-center justify-center min-h-[250px]"
          >
            <div className="w-full max-w-[300px] h-[250px] rounded-xl border border-dashed border-gray-300 bg-white/80 flex flex-col items-center justify-center text-center px-5">
              <span className="text-[11px] font-semibold text-[#6B7280]">
                Advertisement
              </span>
              <span className="mt-1 text-xs font-mono-tabular text-gray-400">
                300 × 250 Rectangular Ad Slot
              </span>
              <p className="mt-2 text-[11px] text-gray-400 leading-snug max-w-[22ch]">
                AdSense-safe layout zone spaced 24px+ from action buttons
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
