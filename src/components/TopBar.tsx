import { BookOpen, Check, RotateCcw, Share2, Volume2, VolumeX } from 'lucide-react';
import type { StakesMode } from '../shared/ceeLoEngine';
import type { ConnectionStatus } from '../utils/p2pRoom';

interface TopBarProps {
  statusLabel: string;
  stakesMode: StakesMode | null;
  startingCash: number;
  isLiveRoom: boolean;
  connectionStatus?: ConnectionStatus | null;
  inGame: boolean;
  soundMuted: boolean;
  shareCopied: boolean;
  onNewGame: () => void;
  onShareLink: () => void;
  onOpenRules: () => void;
  onToggleSound: () => void;
}

export function TopBar({
  statusLabel,
  stakesMode,
  startingCash,
  isLiveRoom,
  connectionStatus = null,
  inGame,
  soundMuted,
  shareCopied,
  onNewGame,
  onShareLink,
  onOpenRules,
  onToggleSound,
}: TopBarProps) {
  const stakesBadge =
    stakesMode === 'money'
      ? `💰 $${startingCash} Buy-In`
      : stakesMode === 'fun'
      ? '🎲 Play for Fun'
      : null;

  return (
    <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4 pb-4 border-b border-gray-200/80">
      {/* Left: 456 Live Wordmark + Emerald Pulse Dot + 3-Dice Badge */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#111817] text-white shadow-xs"
            aria-hidden="true"
          >
            <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
              <rect x="3" y="4" width="12" height="12" rx="3" fill="#FFFFFF" />
              <circle cx="6.5" cy="7.5" r="1.1" fill="#111817" />
              <circle cx="11.5" cy="7.5" r="1.1" fill="#111817" />
              <circle cx="6.5" cy="12.5" r="1.1" fill="#111817" />
              <circle cx="11.5" cy="12.5" r="1.1" fill="#111817" />

              <rect x="17" y="4" width="12" height="12" rx="3" fill="#10B981" />
              <circle cx="20.5" cy="7.5" r="1.1" fill="#FFFFFF" />
              <circle cx="23" cy="10" r="1.1" fill="#FFFFFF" />
              <circle cx="25.5" cy="12.5" r="1.1" fill="#FFFFFF" />
              <circle cx="25.5" cy="7.5" r="1.1" fill="#FFFFFF" />
              <circle cx="20.5" cy="12.5" r="1.1" fill="#FFFFFF" />

              <rect x="10" y="17" width="12" height="12" rx="3" fill="#FFFFFF" />
              <circle cx="13.5" cy="20" r="1" fill="#111817" />
              <circle cx="18.5" cy="20" r="1" fill="#111817" />
              <circle cx="13.5" cy="23" r="1" fill="#111817" />
              <circle cx="18.5" cy="23" r="1" fill="#111817" />
              <circle cx="13.5" cy="26" r="1" fill="#111817" />
              <circle cx="18.5" cy="26" r="1" fill="#111817" />
            </svg>
          </span>
          <span className="text-xl font-extrabold tracking-tight text-[#111817]">
            456 Live
          </span>
          <span
            className="inline-flex items-center justify-center h-2.5 w-2.5 rounded-full bg-[#10B981] animate-pulse"
            title="Live Engine Ready"
            aria-hidden="true"
          />
        </div>

        {/* Mobile compact status + connection dot */}
        <div className="md:hidden flex items-center gap-1.5 min-w-0">
          {isLiveRoom && connectionStatus && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-2 py-1 text-[10px] font-bold text-[#111817] whitespace-nowrap shrink-0"
              title={connectionStatus === 'connected' ? 'Peer-to-peer relay connected' : 'Connecting to peer-to-peer relay'}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-[#10B981]'
                    : 'bg-amber-400 animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span>{connectionStatus === 'connected' ? 'Connected' : 'Connecting...'}</span>
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-white border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-[#111817] truncate max-w-[140px]">
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Center: Desktop Status, Connection Dot & Stakes Pills */}
      <div className="hidden md:flex items-center justify-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-white border border-gray-200 px-4 py-1.5 text-xs font-semibold text-[#111817] shadow-2xs whitespace-nowrap">
          <span
            className={`h-2 w-2 rounded-full ${
              isLiveRoom ? 'bg-[#10B981]' : 'bg-[#18181B]'
            }`}
            aria-hidden="true"
          />
          <span>{statusLabel}</span>
        </span>

        {isLiveRoom && connectionStatus && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200 px-3 py-1.5 text-xs font-semibold text-[#111817] shadow-2xs whitespace-nowrap">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-[#10B981]'
                  : 'bg-amber-400 animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span>
              {connectionStatus === 'connected' ? 'Connected' : 'Connecting...'}
            </span>
          </span>
        )}

        {stakesBadge && (
          <span
            className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shadow-2xs ${
              stakesMode === 'money'
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
                : 'bg-white border-gray-200 text-[#111817]'
            }`}
          >
            {stakesBadge}
          </span>
        )}
      </div>

      {/* Right: Thumb-Friendly Pill Buttons */}
      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end shrink-0">
        {inGame && (
          <button
            type="button"
            onClick={onNewGame}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Game</span>
          </button>
        )}

        {isLiveRoom && (
          <button
            type="button"
            onClick={onShareLink}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              shareCopied
                ? 'bg-[#059669] text-white'
                : 'bg-[#10B981] text-white hover:bg-[#059669]'
            }`}
          >
            {shareCopied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{shareCopied ? 'Link Copied' : 'Share Link'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRules}
          className="inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200 px-3.5 py-2 text-xs font-semibold text-[#111817] hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
          <span>Rules</span>
        </button>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
          className="inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200 px-3.5 py-2 text-xs font-semibold text-[#111817] hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {soundMuted ? (
            <VolumeX className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          )}
          <span>Sound</span>
        </button>
      </div>
    </header>
  );
}
