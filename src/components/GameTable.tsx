import { useEffect, useRef, useState } from 'react';
import { Crown, Flame, Heart, RefreshCw, Share2, Skull, Trophy } from 'lucide-react';
import type { PlayerState, StakesMode, TableState } from '../shared/ceeLoEngine';
import { soundEngine } from '../utils/soundEngine';
import { CircularDicePitCanvas } from './CircularDicePitCanvas';

interface GameTableProps {
  table: TableState;
  localClientId: string | null;
  canRollNow: boolean;
  isReroll: boolean;
  rerollCooldownActive: boolean;
  canPassBankNow: boolean;
  canNextRound: boolean;
  onRoll: () => void;
  onPassBank: () => void;
  onNextRound: () => void;
  onShareLink: () => void;
  onPhysicsSettled: (rollId: string) => void;
}

function getResultBadge(player: PlayerState, isBanker: boolean) {
  if (player.eliminated || player.roundResult === 'eliminated') {
    return {
      text: '💀 Eliminated',
      cls: 'bg-gray-100 text-gray-500 border-gray-200',
    };
  }
  if (player.roundResult === 'rolling') {
    return {
      text: 'Rolling…',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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
    return {
      text: `Won +${player.roundDelta || 1}`,
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (player.roundResult === 'lost') {
    return {
      text: 'Lost',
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

function LivesIndicator({ lives, eliminated }: { lives: number; eliminated: boolean }) {
  if (eliminated || lives <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500">
        <Skull className="h-3 w-3" aria-hidden="true" />
        <span>0 left</span>
      </span>
    );
  }

  if (lives <= 5) {
    return (
      <span
        className="inline-flex items-center gap-0.5"
        aria-label={`${lives} ${lives === 1 ? 'life' : 'lives'} remaining`}
      >
        {Array.from({ length: lives }).map((_, idx) => (
          <Heart
            key={idx}
            className="h-3.5 w-3.5 fill-rose-500 text-rose-500"
            aria-hidden="true"
          />
        ))}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-mono-tabular font-extrabold text-rose-700"
      aria-label={`${lives} lives remaining`}
    >
      <Heart className="h-3 w-3 fill-rose-500 text-rose-500" aria-hidden="true" />
      <span>{lives}</span>
    </span>
  );
}

function SeatCard({
  player,
  isBanker,
  isTurn,
  isRolling,
  isLocalUser,
  stakesMode,
}: {
  player: PlayerState;
  isBanker: boolean;
  isTurn: boolean;
  isRolling: boolean;
  isLocalUser: boolean;
  stakesMode: StakesMode;
}) {
  const [shaking, setShaking] = useState(false);
  const lastShakenRollRef = useRef<string | null>(player.lostLifeRollId);

  useEffect(() => {
    if (
      stakesMode === 'lives' &&
      player.lostLifeRollId &&
      player.lostLifeRollId !== lastShakenRollRef.current
    ) {
      lastShakenRollRef.current = player.lostLifeRollId;
      setShaking(true);
      const timer = setTimeout(() => setShaking(false), 620);
      return () => clearTimeout(timer);
    }
  }, [player.lostLifeRollId, stakesMode]);

  const celebrated = Boolean(player.outcome?.isCelebration && !isRolling);
  const badge = getResultBadge(player, isBanker);

  return (
    <article
      className={`bento-card p-3 flex flex-col justify-between gap-2 transition-all bg-white/95 ${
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
                  ? 'Eliminated'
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
            {isBanker && (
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

        {stakesMode === 'lives' ? (
          <div className="shrink-0 flex flex-col items-end gap-0.5">
            <LivesIndicator lives={player.lives} eliminated={player.eliminated} />
            {shaking && (
              <span className="text-[10px] font-extrabold text-rose-600 leading-none">
                -1 ❤️
              </span>
            )}
          </div>
        ) : (
          <span className="font-mono-tabular text-xs font-extrabold text-[#111817] whitespace-nowrap shrink-0">
            {player.score} pts
          </span>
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
  onRoll,
  onPassBank,
  onNextRound,
  onShareLink,
  onPhysicsSettled,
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
    : displayRoller?.dice ?? banker?.dice ?? null;
  const pitOutcome = isPitRolling
    ? null
    : table.lastUnmatchedNotice
    ? { label: 'No Point', isCelebration: false, isAutoLoss: false, kind: 'unmatched' as const }
    : displayRoller?.outcome ?? banker?.outcome ?? null;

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
      ? `Target Hand: All the Boys (${table.bankerTrips}-${table.bankerTrips}-${table.bankerTrips})`
      : table.bankerPoint !== null
      ? `Target Point: ${table.bankerPoint}`
      : null;

  const sortedLeaderboard = [...table.players].sort((a, b) => {
    if (table.stakesMode === 'lives') {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (b.lives !== a.lives) return b.lives - a.lives;
    }
    return b.score - a.score;
  });

  const isYourTurnLive =
    table.mode === 'live' &&
    localClientId !== null &&
    table.activeTurnPlayerId === localClientId;

  const seatCount = table.players.length;
  const arenaMinHeight =
    seatCount > 8
      ? 'md:min-h-[690px]'
      : seatCount > 5
      ? 'md:min-h-[640px]'
      : 'md:min-h-[590px]';

  const rollBtnDisabled = !canRollNow || isPitRolling || rerollCooldownActive;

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

      {/* Waiting for Friends Banner in Live Mode */}
      {table.mode === 'live' && table.players.length < 2 && (
        <div className="bento-card p-4 border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#111817]">
              Waiting for friends to join Room {table.roomCode}
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Share the room link so at least 2 players are seated to start rolling.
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

      {/* Round Summary or Turn Status Banner */}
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
                {table.mode === 'local'
                  ? `Pass device to ${activePlayer.name} — ${activePlayer.name}'s Turn`
                  : isYourTurnLive
                  ? `Your Turn (${activePlayer.name}) — Tap ${
                      isReroll ? 'Roll Again' : 'Roll Dice'
                    }!`
                  : `${activePlayer.name}'s Turn`}
              </span>
            </div>
            <span className="text-xs font-semibold text-[#6B7280] tabular-nums">
              Round {table.roundNumber} ·{' '}
              {table.phase === 'banker_roll'
                ? 'Banker Sets the Hand'
                : targetHandText ?? 'Target: —'}
            </span>
          </div>
        )
      )}

      {/* Main Content Split: Circular Dice Arena + Leaderboard & 300x250 Ad */}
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
            <div className="relative z-10 flex flex-col items-center justify-center text-center">
              <div className="mb-2 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-white/95 border border-gray-200 px-3.5 py-1 text-[11px] font-bold text-[#111817] shadow-2xs">
                <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                <span className="truncate max-w-[140px]">
                  Bank: {banker?.name ?? '—'}
                </span>
                {targetHandText && (
                  <>
                    <span className="text-gray-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-700">
                      {targetHandText}
                    </span>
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

              {/* Center Status Badge + Interactive Roll / Roll Again Controls */}
              <div className="mt-2.5 flex flex-col items-center gap-2 min-h-[54px]">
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
                      ? `${displayRoller?.name ?? 'Player'} rolling…`
                      : pitOutcome
                      ? `${displayRoller?.name}: ${pitOutcome.label}`
                      : activePlayer
                      ? `${activePlayer.name} to roll`
                      : 'Round Complete'}
                  </div>
                )}

                {(canRollNow || canPassBankNow) && (
                  <div className="flex items-center justify-center gap-2">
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
                          ? '🎲 Roll Again'
                          : '🎲 Roll Dice'}
                      </button>
                    )}
                    {canPassBankNow && (
                      <button
                        type="button"
                        onClick={onPassBank}
                        className="rounded-full bg-[#18181B] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Pass Bank
                      </button>
                    )}
                  </div>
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
                      seatCount > 8 ? 'w-[144px]' : 'w-[158px] lg:w-[168px]'
                    }`}
                  >
                    <SeatCard
                      player={player}
                      isBanker={player.id === table.bankerId}
                      isTurn={table.activeTurnPlayerId === player.id}
                      isRolling={table.activeRoll?.playerId === player.id}
                      isLocalUser={player.id === localClientId}
                      stakesMode={table.stakesMode}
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

        {/* Right Column: Leaderboard + 300x250 Rectangular Ad Slot */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <div className="bento-card p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                {table.stakesMode === 'lives' ? (
                  <Heart
                    className="h-4 w-4 text-rose-500 fill-rose-500"
                    aria-hidden="true"
                  />
                ) : (
                  <Trophy className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                )}
                <h3 className="text-sm font-extrabold text-[#111817]">
                  {table.stakesMode === 'lives' ? 'Lives Standings' : 'Leaderboard'}
                </h3>
              </div>
              <span className="text-xs text-[#6B7280] tabular-nums">
                Round {table.roundNumber}
              </span>
            </div>

            <div className="mt-3 divide-y divide-gray-100">
              {sortedLeaderboard.map((p, idx) => (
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
                    <span className="text-sm font-semibold text-[#111817] truncate">
                      {p.name}
                      {p.id === banker?.id && !p.eliminated ? ' 👑' : ''}
                    </span>
                  </div>

                  {table.stakesMode === 'lives' ? (
                    p.eliminated ? (
                      <span className="text-xs font-bold text-gray-500 whitespace-nowrap shrink-0">
                        💀 Eliminated
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-extrabold text-rose-600 whitespace-nowrap shrink-0">
                        <Heart
                          className="h-3.5 w-3.5 fill-rose-500 text-rose-500"
                          aria-hidden="true"
                        />
                        <span>{p.lives}</span>
                      </span>
                    )
                  ) : (
                    <span className="font-mono-tabular text-sm font-extrabold text-emerald-700 shrink-0">
                      {p.score}
                    </span>
                  )}
                </div>
              ))}
            </div>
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
