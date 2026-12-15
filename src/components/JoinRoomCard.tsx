import { useState } from 'react';
import { ArrowRight, Check, Share2, Users } from 'lucide-react';
import type { StakesMode } from '../shared/ceeLoEngine';

interface JoinRoomCardProps {
  roomCode: string;
  playerCount: number;
  maxPlayers: number | null;
  stakesMode: StakesMode;
  startingCash: number;
  roomError: string | null;
  isJoining: boolean;
  onJoin: (nickname: string) => void;
  onBackHome: () => void;
}

export function JoinRoomCard({
  roomCode,
  playerCount,
  maxPlayers,
  stakesMode,
  startingCash,
  roomError,
  isJoining,
  onJoin,
  onBackHome,
}: JoinRoomCardProps) {
  const [nickname, setNickname] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoin(nickname.trim() || 'Player');
  };

  const handleCopyInvite = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="mt-8 mx-auto max-w-md bento-card p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Live Table · {playerCount}
            {maxPlayers ? `/${maxPlayers}` : ''} seated ·{' '}
            {stakesMode === 'money' ? `💰 $${startingCash} Buy-In` : '🎲 Play for Fun'}
          </span>
        </span>
        <button
          type="button"
          onClick={handleCopyInvite}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B7280] hover:text-[#111817] cursor-pointer"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy Link'}</span>
        </button>
      </div>

      <h1 className="mt-3 text-2xl font-extrabold text-[#111817] tracking-tight">
        Join Room <span className="font-mono-tabular text-emerald-700">{roomCode}</span>
      </h1>
      <p className="mt-1 text-xs text-[#6B7280]">
        Enter a nickname to take a seat immediately — no login required.
      </p>

      {roomError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700"
        >
          {roomError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="join-nickname"
            className="block text-xs font-bold text-[#111817]"
          >
            Your Nickname
          </label>
          <input
            id="join-nickname"
            type="text"
            maxLength={20}
            required
            autoFocus
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="e.g. Jordan"
            className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-2.5 text-sm font-semibold text-[#111817] focus:bg-white focus:border-emerald-500 focus:outline-none focus:ring-3 focus:ring-emerald-500/15"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onBackHome}
            className="rounded-full bg-gray-100 px-4 py-2.5 text-xs font-semibold text-[#111817] hover:bg-gray-200 transition-colors cursor-pointer"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={isJoining}
            className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-50 transition-all cursor-pointer"
          >
            <span>{isJoining ? 'Joining…' : 'Join Live Table'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
