import { Heart, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerState } from '../shared/ceeLoEngine';

interface MatchChampionModalProps {
  champion: PlayerState | null;
  roundsPlayed: number;
  startingLives: number;
  onPlayAgainResetLives: () => void;
  onNewGameSetup: () => void;
}

export function MatchChampionModal({
  champion,
  roundsPlayed,
  startingLives,
  onPlayAgainResetLives,
  onNewGameSetup,
}: MatchChampionModalProps) {
  if (!champion) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-champion-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs"
    >
      <div className="glass-modal relative w-full max-w-md rounded-3xl p-7 text-center">
        <div
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#059669] to-amber-500 text-white shadow-md"
          aria-hidden="true"
        >
          <Trophy className="h-8 w-8" />
        </div>

        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-emerald-700">
          Last Player Standing
        </p>

        <h2
          id="match-champion-title"
          className="mt-1.5 text-3xl font-extrabold tracking-tight text-[#111817] break-words"
          style={{ textWrap: 'balance' }}
        >
          {champion.name} Wins!
        </h2>

        <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-rose-50 border border-rose-200 px-4 py-1.5 text-xs font-bold text-rose-700 tabular-nums">
          <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" aria-hidden="true" />
          <span>
            {champion.lives} of {startingLives}{' '}
            {champion.lives === 1 ? 'life' : 'lives'} remaining
          </span>
          <span aria-hidden="true">·</span>
          <span>{roundsPlayed} {roundsPlayed === 1 ? 'round' : 'rounds'}</span>
        </div>

        <p className="mt-3 text-xs text-[#6B7280] leading-relaxed">
          All other challengers ran out of lives. Start a rematch with full hearts or return to table setup.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onPlayAgainResetLives}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#059669] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Play Again (Reset Lives)</span>
          </button>

          <button
            type="button"
            onClick={onNewGameSetup}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-[#18181B] px-5 py-3 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            Change Setup
          </button>
        </div>
      </div>
    </div>
  );
}
