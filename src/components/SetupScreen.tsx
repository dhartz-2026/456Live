import { useState } from 'react';
import { ArrowRight, Heart, Link2, Smartphone, Trophy, Users } from 'lucide-react';
import type { StakesMode } from '../shared/ceeLoEngine';

interface SetupScreenProps {
  onStartLocalGame: (
    playerNames: string[],
    stakesMode: StakesMode,
    startingLives: number
  ) => void;
  onCreateLiveRoom: (
    hostName: string,
    maxPlayers: number | null,
    stakesMode: StakesMode,
    startingLives: number
  ) => Promise<void>;
  onJoinRoomCode: (code: string) => void;
  isCreatingRoom: boolean;
  setupError: string | null;
}

const PRESET_COUNTS = [2, 3, 4, 5, 6];
const LIVES_PRESETS = [3, 5, 10];

export function SetupScreen({
  onStartLocalGame,
  onCreateLiveRoom,
  onJoinRoomCode,
  isCreatingRoom,
  setupError,
}: SetupScreenProps) {
  const [selectedMode, setSelectedMode] = useState<'local' | 'live'>('local');
  const [stakesMode, setStakesMode] = useState<StakesMode>('points');
  const [startingLives, setStartingLives] = useState<number>(5);

  // 1-Screen Pass & Play state
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [isCustomCount, setIsCustomCount] = useState<boolean>(false);
  const [nicknames, setNicknames] = useState<string[]>(() =>
    Array.from({ length: 12 }, (_, i) => `Player ${i + 1}`)
  );

  // Multi-Screen Live state
  const [hostName, setHostName] = useState<string>('Host');
  const [maxPlayers, setMaxPlayers] = useState<number | null>(6);
  const [isCustomLiveMax, setIsCustomLiveMax] = useState<boolean>(false);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');

  const handleSelectCount = (count: number) => {
    const clamped = Math.max(2, Math.min(12, count));
    setPlayerCount(clamped);
    setIsCustomCount(!PRESET_COUNTS.includes(clamped));
  };

  const handleSetLives = (lives: number) => {
    setStartingLives(Math.max(1, Math.min(10, lives)));
  };

  const handleStartLocal = (e: React.FormEvent) => {
    e.preventDefault();
    const activeNames = nicknames
      .slice(0, playerCount)
      .map((name, idx) => name.trim() || `Player ${idx + 1}`);
    onStartLocalGame(activeNames, stakesMode, startingLives);
  };

  const handleCreateLive = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateLiveRoom(
      hostName.trim() || 'Host',
      maxPlayers,
      stakesMode,
      startingLives
    );
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCodeInput.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length >= 4) {
      onJoinRoomCode(clean);
    }
  };

  return (
    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Dual-Mode Selector Card */}
      <section className="bento-card lg:col-span-8 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111817] tracking-tight">
              Set Up Your 4-5-6 Table
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Cee-Lo Banker Edition · Play on one device or invite friends over live link.
            </p>
          </div>
        </div>

        {/* Clean Segmented Toggle: 1-Screen vs Multi-Screen */}
        <div
          role="tablist"
          aria-label="Connection Mode"
          className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-gray-100 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedMode === 'local'}
            onClick={() => setSelectedMode('local')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              selectedMode === 'local'
                ? 'bg-white text-[#111817] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111817]'
            }`}
          >
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>1-Screen (Pass &amp; Play)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedMode === 'live'}
            onClick={() => setSelectedMode('live')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              selectedMode === 'live'
                ? 'bg-white text-[#111817] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111817]'
            }`}
          >
            <Link2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Multi-Screen (Live Link)</span>
          </button>
        </div>

        {/* Stakes & Lives Selector (shared across 1-Screen & Multi-Screen) */}
        <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#111817]">
              Game Stakes
            </span>
            <span className="text-xs text-[#6B7280]">
              {stakesMode === 'lives'
                ? 'Last player standing wins'
                : 'Cumulative points across rounds'}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Game Stakes"
            className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-gray-200/70 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={stakesMode === 'points'}
              onClick={() => setStakesMode('points')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                stakesMode === 'points'
                  ? 'bg-white text-[#111817] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111817]'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>🏆 Play for Fun (Points Mode)</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={stakesMode === 'lives'}
              onClick={() => setStakesMode('lives')}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                stakesMode === 'lives'
                  ? 'bg-white text-rose-700 shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111817]'
              }`}
            >
              <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500 shrink-0" aria-hidden="true" />
              <span>❤️ Play for Lives (Elimination Mode)</span>
            </button>
          </div>

          {stakesMode === 'lives' && (
            <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#111817]">
                  Starting Lives (1–10)
                </div>
                <div className="text-[11px] text-[#6B7280]">
                  Lose 1 ❤️ per hand lost · 0 ❤️ eliminates a player
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {LIVES_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSetLives(preset)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold tabular-nums transition-all cursor-pointer ${
                      startingLives === preset
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white border border-gray-200 text-[#111817] hover:bg-rose-50'
                    }`}
                  >
                    ❤️ {preset}
                  </button>
                ))}

                <div className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1">
                  <button
                    type="button"
                    onClick={() => handleSetLives(startingLives - 1)}
                    disabled={startingLives <= 1}
                    className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease starting lives"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-xs font-mono-tabular font-bold text-[#111817]">
                    {startingLives}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSetLives(startingLives + 1)}
                    disabled={startingLives >= 10}
                    className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 disabled:opacity-40 cursor-pointer"
                    aria-label="Increase starting lives"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {setupError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700"
          >
            {setupError}
          </div>
        )}

        {selectedMode === 'local' ? (
          <form onSubmit={handleStartLocal} className="mt-6 space-y-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#111817]">
                  Number of Players
                </label>
                <span className="text-xs text-[#6B7280] tabular-nums">
                  {playerCount} seated · Player 1 starts as Banker
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {PRESET_COUNTS.map((count) => {
                  const active = !isCustomCount && playerCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setIsCustomCount(false);
                        setPlayerCount(count);
                      }}
                      className={`rounded-full px-4 py-2 text-xs font-bold tabular-nums transition-all cursor-pointer ${
                        active
                          ? 'bg-[#059669] text-white shadow-xs'
                          : 'bg-gray-100 text-[#111817] hover:bg-gray-200/70'
                      }`}
                    >
                      {count} Players
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setIsCustomCount(true);
                    if (playerCount <= 6) setPlayerCount(7);
                  }}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                    isCustomCount
                      ? 'bg-[#059669] text-white shadow-xs'
                      : 'bg-gray-100 text-[#111817] hover:bg-gray-200/70'
                  }`}
                >
                  Custom (up to 12)
                </button>

                {isCustomCount && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1">
                    <button
                      type="button"
                      onClick={() => handleSelectCount(playerCount - 1)}
                      className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 cursor-pointer"
                      aria-label="Decrease players"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">
                      {playerCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectCount(playerCount + 1)}
                      className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 cursor-pointer"
                      aria-label="Increase players"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#111817]">
                Customize Nicknames (Optional)
              </label>
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {Array.from({ length: playerCount }).map((_, idx) => (
                  <div key={idx} className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular font-semibold text-[#6B7280]">
                      {idx === 0 ? '👑' : `#${idx + 1}`}
                    </span>
                    <input
                      type="text"
                      maxLength={20}
                      value={nicknames[idx]}
                      onChange={(e) => {
                        const next = [...nicknames];
                        next[idx] = e.target.value;
                        setNicknames(next);
                      }}
                      placeholder={`Player ${idx + 1}`}
                      aria-label={`Player ${idx + 1} nickname`}
                      className="w-full rounded-xl border border-gray-200 bg-gray-50/70 pl-9 pr-3 py-2.5 text-sm font-medium text-[#111817] placeholder:text-gray-400 focus:bg-white focus:border-emerald-500 focus:outline-none focus:ring-3 focus:ring-emerald-500/15"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#6B7280]">
                {stakesMode === 'lives'
                  ? `Everyone starts with ${startingLives} ❤️ · Last player standing wins.`
                  : 'Runs locally in your browser with instant turn handoffs.'}
              </p>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#059669] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#047857] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Start 1-Screen Game</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCreateLive} className="mt-6 space-y-6">
            <div>
              <label
                htmlFor="host-nickname"
                className="block text-xs font-bold text-[#111817]"
              >
                Your Nickname (Host &amp; Starting Banker)
              </label>
              <input
                id="host-nickname"
                type="text"
                maxLength={20}
                required
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Enter your nickname"
                className="mt-2 w-full sm:max-w-sm rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-2.5 text-sm font-semibold text-[#111817] focus:bg-white focus:border-emerald-500 focus:outline-none focus:ring-3 focus:ring-emerald-500/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#111817]">
                  Number of Players (Max Seats)
                </label>
                <span className="text-xs text-[#6B7280] tabular-nums">
                  {maxPlayers === null ? 'Unlimited seats' : `${maxPlayers} seats max`}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {PRESET_COUNTS.map((count) => {
                  const active = !isCustomLiveMax && maxPlayers === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setIsCustomLiveMax(false);
                        setMaxPlayers(count);
                      }}
                      className={`rounded-full px-4 py-2 text-xs font-bold tabular-nums transition-all cursor-pointer ${
                        active
                          ? 'bg-[#059669] text-white shadow-xs'
                          : 'bg-gray-100 text-[#111817] hover:bg-gray-200/70'
                      }`}
                    >
                      {count} Players
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setIsCustomLiveMax(true);
                    if (maxPlayers === null || maxPlayers <= 6) {
                      setMaxPlayers(7);
                    }
                  }}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                    isCustomLiveMax && maxPlayers !== null
                      ? 'bg-[#059669] text-white shadow-xs'
                      : 'bg-gray-100 text-[#111817] hover:bg-gray-200/70'
                  }`}
                >
                  Custom (up to 12)
                </button>

                {isCustomLiveMax && maxPlayers !== null && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1">
                    <button
                      type="button"
                      onClick={() =>
                        setMaxPlayers(Math.max(2, Math.min(12, maxPlayers - 1)))
                      }
                      className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 cursor-pointer"
                      aria-label="Decrease max players"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">
                      {maxPlayers}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setMaxPlayers(Math.max(2, Math.min(12, maxPlayers + 1)))
                      }
                      className="h-6 w-6 rounded-full bg-gray-100 text-xs font-bold text-[#111817] hover:bg-gray-200 cursor-pointer"
                      aria-label="Increase max players"
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsCustomLiveMax(false);
                    setMaxPlayers(null);
                  }}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                    maxPlayers === null
                      ? 'bg-[#059669] text-white shadow-xs'
                      : 'bg-gray-100 text-[#111817] hover:bg-gray-200/70'
                  }`}
                >
                  Unlimited
                </button>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#6B7280]">
                Generates a live <span className="font-mono-tabular">/room/[code]</span> link · Zero login required.
              </p>
              <button
                type="submit"
                disabled={isCreatingRoom}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#059669] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#047857] disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                <span>{isCreatingRoom ? 'Creating Table…' : 'Create Live Table'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Right Column: Join Room by Code + Quick Highlight */}
      <aside className="lg:col-span-4 flex flex-col gap-5">
        <div className="bento-card p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#111817]">
            <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Have a Room Code?</span>
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">
            Paste a 6-character code from a friend to jump straight into their table.
          </p>
          <form onSubmit={handleJoinCode} className="mt-3.5 flex items-center gap-2">
            <input
              type="text"
              maxLength={8}
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. K7M4P2"
              aria-label="Room code"
              className="flex-1 min-w-0 rounded-full border border-gray-200 bg-gray-50/80 px-4 py-2 text-xs font-mono-tabular font-bold uppercase tracking-wider text-[#111817] placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-gray-400 focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={joinCodeInput.trim().length < 4}
              className="rounded-full bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Join
            </button>
          </form>
        </div>

        <div className="rounded-[18px] p-5 bg-gradient-to-br from-[#059669] to-[#10B981] text-white shadow-sm">
          <div className="text-xs font-semibold text-emerald-50">
            Two Ways to Play
          </div>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight">
            Points or Elimination Lives
          </h2>
          <p className="mt-1.5 text-xs text-emerald-50/90 leading-relaxed">
            Play casual rounds for points, or switch to Lives Mode where every lost hand costs a heart ❤️ until only one survivor claims the Match Champion crown!
          </p>
        </div>
      </aside>
    </div>
  );
}
