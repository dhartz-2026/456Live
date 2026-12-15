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
              <span>Step 1 — Bank Pot &amp; Banker Roll</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                In <strong className="text-[#111817]">Play for Money</strong>, the Banker locks how much of their cash goes into <strong className="text-[#111817]">The Bank Pot</strong> before rolling—holding some cash in <strong className="text-[#111817]">Reserve</strong> keeps them in the game if the pot gets wiped out!
              </li>
              <li>
                Before rolling, the Banker can tap <strong className="text-[#111817]">Pass Bank</strong> (returning any pot to their cash) to hand the crown to the next player.
              </li>
              <li>
                <strong className="text-[#111817]">4-5-6 (Only Auto-Sweep):</strong> Immediately sweeps the table and keeps the Bank.
              </li>
              <li>
                <strong className="text-[#111817]">Trips / All the Boys (1-1-1 to 6-6-6):</strong> Locks in as the Banker&apos;s <strong className="text-[#111817]">Target Hand</strong>—Challengers still roll to tie or beat it with higher Trips or 4-5-6!
              </li>
              <li>
                <strong className="text-[#111817]">1-2-3 or Point 1:</strong> Instant bust—the entire Bank Pot pays out to the Challengers and the crown passes.
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-[#111817]">
              <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Step 2 — Challengers, Bets &amp; Takeovers</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#6B7280] leading-relaxed">
              <li>
                Each Challenger bets against the live money remaining in <strong className="text-[#111817]">The Bank Pot</strong>. If Challengers drain the pot to $0, the round ends and the Bank passes!
              </li>
              <li>
                <strong className="text-[#111817]">4-5-6 or Higher Trips:</strong> Beats the Banker and claims the Banker seat (first-to-roll lock rule applies). Matching Trips or matching Points is a <strong className="text-[#111817]">Push</strong>.
              </li>
            </ul>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-amber-700">
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>15-Second Shot Clock (Pace of Play)</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              Each Challenger has <strong className="text-[#111817]">15 seconds</strong> to throw once their turn starts. If they don&apos;t roll in time, the Banker automatically passes them and moves on to the next bet.
            </p>
          </div>

          <div className="bento-card p-4">
            <div className="flex items-center gap-2 font-bold text-emerald-700">
              <Banknote className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Play for Fun vs. Play for Money</span>
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] leading-relaxed">
              <strong className="text-[#111817]">Play for Fun</strong> has zero points or elimination—just pure bragging rights. In <strong className="text-[#111817]">Play for Money</strong> (up to $100 buy-in), anyone who drops to $0 becomes an <strong className="text-[#111817]">Out — Bystander</strong> until 1 player holds all the cash!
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
