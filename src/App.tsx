import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDock, FloatingEmojiItem } from './components/ActionDock';
import { GameTable } from './components/GameTable';
import { JoinRoomCard } from './components/JoinRoomCard';
import { MatchChampionModal } from './components/MatchChampionModal';
import { RulesModal } from './components/RulesModal';
import { SetupScreen } from './components/SetupScreen';
import { TopBar } from './components/TopBar';
import {
  createInitialTableState,
  getSurvivingPlayers,
  markRollStarted,
  passBankAction,
  prepareRollEvent,
  resetMatchForRematch,
  resolveActiveRoll,
  startNextRoundState,
} from './shared/ceeLoEngine';
import type { StakesMode, TableState } from './shared/ceeLoEngine';
import { fireConfettiBurst } from './utils/confetti';
import { soundEngine } from './utils/soundEngine';

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'client-ssr';
  const key = '456live_client_id';
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const created = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  sessionStorage.setItem(key, created);
  return created;
}

function parseRoomCodeFromPath(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/room\/([A-Za-z0-9]+)\/?$/i);
  return match ? match[1].toUpperCase() : null;
}

export default function App() {
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const wsRef = useRef<WebSocket | null>(null);
  const confettiCleanupRef = useRef<(() => void) | null>(null);
  const lastCelebrationIdRef = useRef<string | null>(null);
  const lastChampionRoundRef = useRef<string | null>(null);
  const lastRollSoundIdRef = useRef<string | null>(null);
  const lastUnmatchedIdRef = useRef<string | null>(null);
  const rerollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [table, setTable] = useState<TableState | null>(null);
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(
    parseRoomCodeFromPath
  );
  const [roomPreview, setRoomPreview] = useState<{
    playerCount: number;
    maxPlayers: number | null;
    stakesMode: StakesMode;
    startingLives: number;
  } | null>(null);

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [rerollCooldownActive, setRerollCooldownActive] = useState(false);

  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('456live_muted') === 'true';
  });
  const [shareCopied, setShareCopied] = useState(false);
  const [reactions, setReactions] = useState<FloatingEmojiItem[]>([]);

  useEffect(() => {
    soundEngine.setMuted(soundMuted);
    try {
      localStorage.setItem('456live_muted', String(soundMuted));
    } catch {
      // ignore
    }
  }, [soundMuted]);

  const spawnFloatingReaction = useCallback((emoji: string, playerName: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 180);
    setReactions((prev) => [...prev.slice(-12), { id, emoji, playerName, offsetX }]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== id));
    }, 1650);
  }, []);

  // Brief 0.9s pause when an unmatched roll lands so everyone sees the miss before "Roll Again" activates
  useEffect(() => {
    const unmatchedId = table?.lastUnmatchedNotice?.rollId ?? null;
    if (unmatchedId && unmatchedId !== lastUnmatchedIdRef.current) {
      lastUnmatchedIdRef.current = unmatchedId;
      setRerollCooldownActive(true);
      if (rerollTimerRef.current) clearTimeout(rerollTimerRef.current);
      rerollTimerRef.current = setTimeout(() => {
        setRerollCooldownActive(false);
      }, 900);
    } else if (!unmatchedId) {
      setRerollCooldownActive(false);
    }
  }, [table?.lastUnmatchedNotice?.rollId]);

  // Trigger synchronized confetti + fanfare when a new 4-5-6 or Trips celebration lands
  useEffect(() => {
    const celId = table?.lastCelebration?.id ?? null;
    if (celId && celId !== lastCelebrationIdRef.current) {
      lastCelebrationIdRef.current = celId;
      soundEngine.playWinChime();
      confettiCleanupRef.current?.();
      confettiCleanupRef.current = fireConfettiBurst();
    }
  }, [table?.lastCelebration?.id]);

  // Trigger synchronized confetti + fanfare when Match Champion wins in Lives mode
  useEffect(() => {
    if (table?.phase === 'match_over' && table.matchWinnerId) {
      const champKey = `${table.roomCode ?? 'local'}-${table.roundNumber}-${table.matchWinnerId}`;
      if (champKey !== lastChampionRoundRef.current) {
        lastChampionRoundRef.current = champKey;
        soundEngine.playWinChime();
        confettiCleanupRef.current?.();
        confettiCleanupRef.current = fireConfettiBurst();
      }
    } else if (table?.phase === 'banker_roll' && table.roundNumber === 1) {
      lastChampionRoundRef.current = null;
    }
  }, [table?.phase, table?.matchWinnerId, table?.roundNumber, table?.roomCode]);

  // Play launch sound on ROLL_STARTED across all connected screens
  useEffect(() => {
    const rollId = table?.activeRoll?.rollId ?? null;
    if (rollId && rollId !== lastRollSoundIdRef.current) {
      lastRollSoundIdRef.current = rollId;
      soundEngine.playDiceLaunch();
    }
  }, [table?.activeRoll?.rollId]);

  const connectWebSocket = useCallback(
    (roomCode: string, nickname: string) => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setRoomError(null);
        setIsJoiningRoom(false);
        ws.send(
          JSON.stringify({
            type: 'JOIN_ROOM',
            roomCode,
            clientId: clientIdRef.current,
            nickname,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (data.type === 'STATE_SYNC' || data.type === 'ROLL_STARTED') {
          const nextState = data.state as TableState;
          setTable(nextState);
          setPendingRoomCode(null);
        } else if (data.type === 'REACTION') {
          const r = data.reaction as { emoji: string; playerName: string };
          if (r?.emoji) {
            spawnFloatingReaction(r.emoji, r.playerName || 'Player');
          }
        } else if (data.type === 'ERROR') {
          setIsJoiningRoom(false);
          setRoomError(String(data.message || 'Unable to join room.'));
        }
      };

      ws.onclose = () => {
        const currentCode = parseRoomCodeFromPath();
        if (currentCode === roomCode && wsRef.current === ws) {
          reconnectTimerRef.current = setTimeout(() => {
            connectWebSocket(roomCode, nickname);
          }, 1500);
        }
      };
    },
    [spawnFloatingReaction]
  );

  useEffect(() => {
    if (!pendingRoomCode) return;
    let cancelled = false;

    const savedNick = sessionStorage.getItem(`456live_nick_${pendingRoomCode}`);
    fetch(`/api/rooms/${pendingRoomCode}`)
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Room not found or expired.');
        }
        return res.json();
      })
      .then((info) => {
        if (cancelled) return;
        setRoomPreview({
          playerCount: info.playerCount ?? 0,
          maxPlayers: info.maxPlayers ?? null,
          stakesMode: info.stakesMode === 'lives' ? 'lives' : 'points',
          startingLives: Number(info.startingLives) || 5,
        });
        setRoomError(null);
        if (savedNick) {
          setIsJoiningRoom(true);
          connectWebSocket(pendingRoomCode, savedNick);
        }
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setRoomError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingRoomCode, connectWebSocket]);

  useEffect(() => {
    const onPopState = () => {
      const code = parseRoomCodeFromPath();
      if (!code) {
        if (wsRef.current) {
          wsRef.current.close();
          wsRef.current = null;
        }
        setTable(null);
        setPendingRoomCode(null);
      } else {
        setPendingRoomCode(code);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    return () => {
      if (rerollTimerRef.current) clearTimeout(rerollTimerRef.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      confettiCleanupRef.current?.();
      wsRef.current?.close();
    };
  }, []);

  const handleStartLocalGame = useCallback(
    (playerNames: string[], stakesMode: StakesMode, startingLives: number) => {
      soundEngine.playUiClick();
      lastCelebrationIdRef.current = null;
      lastChampionRoundRef.current = null;
      lastRollSoundIdRef.current = null;
      lastUnmatchedIdRef.current = null;
      const initial = createInitialTableState({
        roomCode: null,
        mode: 'local',
        stakesMode,
        startingLives,
        maxPlayers: null,
        playerNames,
      });
      setTable(initial);
    },
    []
  );

  const handleCreateLiveRoom = useCallback(
    async (
      hostName: string,
      maxPlayers: number | null,
      stakesMode: StakesMode,
      startingLives: number
    ) => {
      setIsCreatingRoom(true);
      setSetupError(null);
      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostName,
            maxPlayers,
            stakesMode,
            startingLives,
            clientId: clientIdRef.current,
          }),
        });
        if (!res.ok) {
          throw new Error('Could not create live room. Please try again.');
        }
        const data = await res.json();
        const code = String(data.roomCode);
        sessionStorage.setItem(`456live_nick_${code}`, hostName);
        window.history.pushState({}, '', `/room/${code}`);
        lastCelebrationIdRef.current = null;
        lastChampionRoundRef.current = null;
        lastRollSoundIdRef.current = null;
        lastUnmatchedIdRef.current = null;
        setTable(data.state);
        connectWebSocket(code, hostName);
      } catch (err) {
        setSetupError(
          err instanceof Error ? err.message : 'Unable to create live room.'
        );
      } finally {
        setIsCreatingRoom(false);
      }
    },
    [connectWebSocket]
  );

  const handleJoinRoomCode = useCallback((code: string) => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return;
    window.history.pushState({}, '', `/room/${clean}`);
    setPendingRoomCode(clean);
  }, []);

  const handleJoinFromCard = useCallback(
    (nickname: string) => {
      if (!pendingRoomCode) return;
      setIsJoiningRoom(true);
      setRoomError(null);
      sessionStorage.setItem(`456live_nick_${pendingRoomCode}`, nickname);
      connectWebSocket(pendingRoomCode, nickname);
    },
    [pendingRoomCode, connectWebSocket]
  );

  const handleNewGame = useCallback(() => {
    soundEngine.playUiClick();
    if (rerollTimerRef.current) {
      clearTimeout(rerollTimerRef.current);
      rerollTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (window.location.pathname.startsWith('/room/')) {
      window.history.pushState({}, '', '/');
    }
    setTable(null);
    setPendingRoomCode(null);
    setRoomError(null);
    setSetupError(null);
    setRerollCooldownActive(false);
  }, []);

  const handleShareLink = useCallback(() => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      setShareCopied(true);
      soundEngine.playUiClick();
      setTimeout(() => setShareCopied(false), 2000);
    });
  }, []);

  const handleRoll = useCallback(() => {
    if (
      !table ||
      table.activeRoll ||
      rerollCooldownActive ||
      table.phase === 'round_summary' ||
      table.phase === 'match_over'
    ) {
      return;
    }

    if (table.mode === 'live') {
      if (table.activeTurnPlayerId !== clientIdRef.current) return;
      wsRef.current?.send(JSON.stringify({ type: 'ROLL_DICE' }));
      return;
    }

    const activeId = table.activeTurnPlayerId;
    if (!activeId) return;
    const rollEvent = prepareRollEvent(table, activeId);
    if (!rollEvent) return;

    setTable(markRollStarted(table, rollEvent));
  }, [table, rerollCooldownActive]);

  // Called by CircularDicePitCanvas the moment all 3 dice naturally decelerate to speed < 0.15
  const handlePhysicsSettled = useCallback((rollId: string) => {
    setTable((prev) => {
      if (!prev || prev.mode !== 'local') return prev;
      if (!prev.activeRoll || prev.activeRoll.rollId !== rollId) return prev;
      const outcome = prev.activeRoll.outcome;
      const resolved = resolveActiveRoll(prev);
      if (!outcome.isCelebration && outcome.isAutoLoss) {
        soundEngine.playBustTone();
      }
      return resolved;
    });
  }, []);

  const handlePassBank = useCallback(() => {
    if (!table) return;
    soundEngine.playUiClick();
    if (table.mode === 'live') {
      wsRef.current?.send(JSON.stringify({ type: 'PASS_BANK' }));
      return;
    }
    setTable((prev) => (prev ? passBankAction(prev) : prev));
  }, [table]);

  const handleNextRound = useCallback(() => {
    if (!table || table.phase !== 'round_summary') return;
    soundEngine.playUiClick();
    if (table.mode === 'live') {
      wsRef.current?.send(JSON.stringify({ type: 'NEXT_ROUND' }));
      return;
    }
    setTable((prev) => (prev ? startNextRoundState(prev) : prev));
  }, [table]);

  const handlePlayAgainResetLives = useCallback(() => {
    if (!table) return;
    soundEngine.playUiClick();
    lastCelebrationIdRef.current = null;
    lastChampionRoundRef.current = null;
    lastRollSoundIdRef.current = null;
    lastUnmatchedIdRef.current = null;
    if (table.mode === 'live') {
      wsRef.current?.send(JSON.stringify({ type: 'REMATCH' }));
      return;
    }
    setTable((prev) => (prev ? resetMatchForRematch(prev) : prev));
  }, [table]);

  const handleSendReaction = useCallback((emoji: string) => {
    soundEngine.playUiClick();
    wsRef.current?.send(JSON.stringify({ type: 'REACTION', emoji }));
  }, []);

  const isLiveRoom = Boolean(table?.mode === 'live');
  const statusLabel = table
    ? table.mode === 'live'
      ? `Live Room: ${table.roomCode} • ${table.players.length} ${
          table.players.length === 1 ? 'Player' : 'Players'
        }`
      : '1-Screen Pass & Play'
    : pendingRoomCode
    ? `Joining Room: ${pendingRoomCode}`
    : 'Choose Game Mode';

  const survivingCount = table ? getSurvivingPlayers(table.players).length : 0;
  const isRolling = Boolean(table?.activeRoll);
  const canRollNow = Boolean(
    table &&
      !table.activeRoll &&
      table.phase !== 'round_summary' &&
      table.phase !== 'match_over' &&
      survivingCount >= 2 &&
      (table.mode === 'local' || table.activeTurnPlayerId === clientIdRef.current)
  );
  const isReroll = Boolean(
    table?.lastUnmatchedNotice &&
      table.lastUnmatchedNotice.playerId === table.activeTurnPlayerId
  );
  const canPassBankNow = Boolean(
    table &&
      !table.activeRoll &&
      table.phase === 'banker_roll' &&
      !table.bankerHasRolled &&
      survivingCount >= 2 &&
      (table.mode === 'local' || table.bankerId === clientIdRef.current)
  );
  const canNextRound = Boolean(table && table.phase === 'round_summary');
  const activeTurnName =
    table?.players.find((p) => p.id === table.activeTurnPlayerId)?.name ?? null;

  const matchChampion =
    table?.phase === 'match_over' && table.matchWinnerId
      ? table.players.find((p) => p.id === table.matchWinnerId) ?? null
      : null;

  return (
    <div className="min-h-screen w-full px-3 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-28">
      {/* Floating Emoji Reactions Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center overflow-visible"
      >
        {reactions.map((item) => (
          <div
            key={item.id}
            style={{ marginLeft: item.offsetX }}
            className="animate-float-reaction absolute flex flex-col items-center"
          >
            <span className="text-3xl drop-shadow-sm">{item.emoji}</span>
            <span className="mt-0.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#111817] shadow-xs border border-gray-200">
              {item.playerName}
            </span>
          </div>
        ))}
      </div>

      {/* Frosted-Glass Main Workspace Container */}
      <main className="glass-workspace mx-auto max-w-[1260px] p-4 sm:p-6 lg:p-8">
        <TopBar
          statusLabel={statusLabel}
          stakesMode={table?.stakesMode ?? (pendingRoomCode ? roomPreview?.stakesMode ?? null : null)}
          startingLives={table?.startingLives ?? roomPreview?.startingLives ?? 5}
          isLiveRoom={isLiveRoom}
          inGame={Boolean(table)}
          soundMuted={soundMuted}
          shareCopied={shareCopied}
          onNewGame={handleNewGame}
          onShareLink={handleShareLink}
          onOpenRules={() => {
            soundEngine.playUiClick();
            setRulesOpen(true);
          }}
          onToggleSound={() => setSoundMuted((m) => !m)}
        />

        {table ? (
          <GameTable
            table={table}
            localClientId={table.mode === 'live' ? clientIdRef.current : null}
            canRollNow={canRollNow}
            isReroll={isReroll}
            rerollCooldownActive={rerollCooldownActive}
            canPassBankNow={canPassBankNow}
            canNextRound={canNextRound}
            onRoll={handleRoll}
            onPassBank={handlePassBank}
            onNextRound={handleNextRound}
            onShareLink={handleShareLink}
            onPhysicsSettled={handlePhysicsSettled}
          />
        ) : pendingRoomCode ? (
          <JoinRoomCard
            roomCode={pendingRoomCode}
            playerCount={roomPreview?.playerCount ?? 0}
            maxPlayers={roomPreview?.maxPlayers ?? null}
            stakesMode={roomPreview?.stakesMode ?? 'points'}
            startingLives={roomPreview?.startingLives ?? 5}
            roomError={roomError}
            isJoining={isJoiningRoom}
            onJoin={handleJoinFromCard}
            onBackHome={handleNewGame}
          />
        ) : (
          <SetupScreen
            onStartLocalGame={handleStartLocalGame}
            onCreateLiveRoom={handleCreateLiveRoom}
            onJoinRoomCode={handleJoinRoomCode}
            isCreatingRoom={isCreatingRoom}
            setupError={setupError}
          />
        )}
      </main>

      {/* Floating Mobile-Friendly Action Dock when inside a table */}
      {table && table.phase !== 'match_over' && (
        <ActionDock
          isLiveMode={isLiveRoom}
          canRoll={canRollNow}
          isReroll={isReroll}
          rerollCooldownActive={rerollCooldownActive}
          canPassBank={canPassBankNow}
          canNextRound={canNextRound}
          isRolling={isRolling}
          activeTurnName={activeTurnName}
          onRoll={handleRoll}
          onPassBank={handlePassBank}
          onNextRound={handleNextRound}
          onSendReaction={handleSendReaction}
        />
      )}

      <MatchChampionModal
        champion={matchChampion}
        roundsPlayed={table?.roundNumber ?? 1}
        startingLives={table?.startingLives ?? 5}
        onPlayAgainResetLives={handlePlayAgainResetLives}
        onNewGameSetup={handleNewGame}
      />

      <RulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
