import { useEffect } from 'react';
import { Banknote, Clock, Crown, Flame, ShieldAlert, X } from 'lucide-react';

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
              Strict 3-Phase Clockwise Betting · Unmatched rolls let you throw again.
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
              <span>Phase 1 &amp; 2 — Bank Pot &amp; Clockwise Betting</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                <strong className="text-[#111817]">Phase 1 (60s Timer):</strong> In Play for Money, the Banker puts $1 up to their total cash into <strong className="text-[#111817]">The Bank Pot</strong> (or taps Pass the Bank). If 60s expires—or they disconnect for 8s—the Bank passes clockwise automatically.
              </li>
              <li>
                <strong className="text-[#111817]">Phase 2 (15s Clockwise Betting):</strong> Before any dice roll, each Challenger bets clockwise from $1 up to the <strong className="text-[#111817]">Uncovered Bank Left</strong> (or chooses Sit Out Round).
              </li>
              <li>
                <strong className="text-[#111817]">Bank Is Tapped Cutoff:</strong> Once Uncovered Bank Left hits $0, remaining Challengers wait this round and Phase 3 Rolling starts immediately!
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-[#111817]">
              <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Phase 3 — Rolling &amp; Banker Crown Rules</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                <strong className="text-[#111817]">Banker 4-5-6:</strong> Sweeps all active Challenger bets into the Bank Pot.
              </li>
              <li>
                <strong className="text-[#111817]">Banker 1-2-3 or Point 1:</strong> Pays every betting Challenger their bet out of the Bank Pot, while unbet money stays in the Bank! The Banker <strong className="text-[#111817]">keeps the crown</strong> as long as they still have money in the pot or personal reserve.
              </li>
              <li>
                <strong className="text-[#111817]">When the Crown Passes:</strong> The Banker only loses the crown automatically if a Challenger beats them with <strong className="text-[#111817]">4-5-6 or Trips</strong>, or if the Banker hits <strong className="text-[#111817]">$0 total money</strong>.
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-amber-700">
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Timers &amp; No Point Re-Rolls</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              Banker Setup uses a <strong className="text-[#111817]">60-second</strong> auto-pass safeguard; Challenger betting and rolling turns use a <strong className="text-[#111817]">15-second</strong> shot clock. Unmatched triplets (like 2-4-6) show <strong className="text-[#111817]">No Point — Roll Again!</strong>
            </p>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-emerald-700">
              <Banknote className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Play for Fun vs. Play for Money</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              <strong className="text-[#111817]">Play for Fun</strong> rolls straight through with zero scorekeeping. In <strong className="text-[#111817]">Play for Money</strong> (up to $100 buy-in), anyone who hits $0 becomes an <strong className="text-[#111817]">Out — Bystander</strong> until 1 player wins the table.
            </p>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-[#111817]">
              <ShieldAlert className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              <span>Table Chat &amp; Animated Gifts</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              Use quick banter chips or tap <strong className="text-[#111817]">🎁</strong> in Table Chat to send animated Clovers, Ice Cubes, Cash Showers, Tomatoes, or Mini Crowns straight onto any player&apos;s seat card.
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
