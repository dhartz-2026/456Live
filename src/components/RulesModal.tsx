import { useEffect } from 'react';
import { Crown, Flame, Heart, ShieldAlert, X } from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function RulesModal({ isOpen, onClose }: RulesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/35 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="glass-modal w-full max-w-xl rounded-3xl p-6 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-gray-200">
          <div>
            <h2
              id="rules-modal-title"
              className="text-xl font-extrabold text-[#111817] tracking-tight"
            >
              4-5-6 Rules (Cee-Lo Banker Edition)
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Three dice · Unmatched rolls show No Point and let you throw again.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules modal"
            className="rounded-full p-2 text-[#6B7280] hover:bg-gray-100 hover:text-[#111817] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 overflow-y-auto pr-1 text-sm text-[#111817]">
          {/* Hand Hierarchy */}
          <div className="bento-card p-4 border-emerald-200 bg-emerald-50/40">
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              Hand Hierarchy (Highest to Lowest)
            </div>
            <p className="mt-1.5 text-xs font-bold text-[#111817] leading-relaxed">
              4-5-6 (Trumps All / Auto-Sweep) &gt; Trips / All the Boys (6-6-6 down to 1-1-1, playable hand) &gt; Points (6 &gt; 5 &gt; 4 &gt; 3 &gt; 2) &gt; 1-2-3 or Point 1 (Instant Bust)
            </p>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-emerald-700">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>Step 1 — Banker Rolls First</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                Before rolling, the Banker can tap <strong className="text-[#111817]">Pass Bank</strong> to hand the crown to the next surviving player.
              </li>
              <li>
                <strong className="text-[#111817]">4-5-6 (Only Auto-Sweep):</strong> Immediately sweeps and wins the round against all Challengers and keeps the Bank.
              </li>
              <li>
                <strong className="text-[#111817]">Trips / All the Boys (1-1-1 to 6-6-6):</strong> Triggers confetti and locks in as the Banker&apos;s <strong className="text-[#111817]">Target Hand</strong>—Challengers still roll for a chance to tie (matching Trips) or beat it (higher Trips or 4-5-6)!
              </li>
              <li>
                <strong className="text-[#111817]">Points 2–6 (Pair + Odd Die):</strong> Locks in the Target Point for Challengers to beat.
              </li>
              <li>
                <strong className="text-[#111817]">1-2-3 or Point 1 (Pair + 1):</strong> Instant bust—Banker loses to all Challengers and passes the crown.
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-[#111817]">
              <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Step 2 — Challengers &amp; First-to-Roll Lock</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                <strong className="text-[#111817]">4-5-6:</strong> Beats any Banker hand (including 6-6-6 or Point 6) and claims the Banker seat.
              </li>
              <li>
                <strong className="text-[#111817]">Trips vs. Banker&apos;s Trips:</strong> Higher Trips beats the Banker and claims the crown; exact matching Trips is a <strong className="text-[#111817]">Push (Tie)</strong> with no payout or takeover; lower Trips loses.
              </li>
              <li>
                <strong className="text-[#111817]">Trips vs. Banker&apos;s Point (2–6):</strong> Any Trips beats a regular Point and claims the Banker seat.
              </li>
              <li>
                <strong className="text-[#111817]">First-to-Roll Lock:</strong> The first Challenger in turn order to beat the Bank with 4-5-6 or Trips locks the <strong className="text-[#111817]">Next Banker</strong> crown for next round.
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-rose-700">
              <Heart className="h-4 w-4 fill-rose-500 text-rose-500" aria-hidden="true" />
              <span>Play for Fun vs. Play for Lives</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              In <strong className="text-[#111817]">Points Mode</strong>, winners earn +1 pt per defeated opponent. In <strong className="text-[#111817]">Lives Mode</strong>, losing a hand deducts 1 ❤️—reaching 0 ❤️ eliminates a player (and passes the Bank if the Banker is eliminated) until 1 Match Champion remains.
            </p>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-[#111817]">
              <ShieldAlert className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              <span>No Point Re-Rolls</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              Unmatched triplets (like 2-4-6) show <strong className="text-[#111817]">No Point — Roll Again!</strong> so you throw again until a valid hand lands.
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-gray-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#18181B] px-5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
