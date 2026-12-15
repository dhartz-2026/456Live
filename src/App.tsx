import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDock, FloatingEmojiItem } from './components/ActionDock';
import { GameTable } from './components/GameTable';
import { JoinRoomCard } from './components/JoinRoomCard';
import { MatchChampionModal } from './components/MatchChampionModal';
import { RulesModal } from './components/RulesModal';
import { SetupScreen } from './components/SetupScreen';
import { TableChatSidebar } from './components/TableChatSidebar';
import { TopBar } from './components/TopBar';
import {
  appendChatMessageToState,
  appendSystemChat,
  BANK_SET_TIMEOUT_MS,
  clampStartingCash,
  createGiftExchange,
  createInitialTableState,
  createPlayerChatMessage,
  getSurvivingPlayers,
  handleBankTimeoutAction,
  lockBankPotAction,
  markRollStarted,
  passBankAction,
  placeChallengerBetAction,
  prepareRollEvent,
  resetMatchForRematch,
  resolveActiveRoll,
  sitOutRoundAction,
  skipChallengerTurnAction,
  startNextRoundState,
} from './shared/ceeLoEngine';
import type {
  ActiveGiftEvent,
  GiftId,
  StakesMode,
  TableState,
} from './shared/ceeLoEngine';
import { fireConfettiBurst } from './utils/confetti';
import {
  createP2PRoomConnection,
  makeBroadcastId,
  makeIntentId,
} from './utils/p2pRoom';
import type {
  ClientIntent,
  ConnectionStatus,
  HostBroadcast,
  P2PRoomConnection,
} from './utils/p2pRoom';
import { soundEngine } from './utils/soundEngine';

interface ParsedRoomQuery {
  roomCode: string;
  stakesMode: StakesMode;
  startingCash: number;
  maxPlayers: number | null;
}

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'client-ssr';
  const key = '456live_client_id';
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const created = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  sessionStorage.setItem(key, created);
  return created;
}

function generateSixCharRoomCode(): string {
  const raw = Math.random().toString(36).substring(2, 8).toUpperCase();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = raw.replace(/[^A-Z0-9]/g, '');
  while (code.length < 6) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code.slice(0, 6);
}

function parseRoomFromUrl(): ParsedRoomQuery | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  let roomCode =
    params.get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '') ?? '';

  if (!roomCode) {
    const pathMatch = window.location.pathname.match(/^\/room\/([A-Za-z0-9]+)\/?$/i);
    if (pathMatch) {
      roomCode = pathMatch[1].toUpperCase();
    }
  }

  if (!roomCode) return null;

  const stakesMode: StakesMode =
    params.get('stakes') === 'fun' ? 'fun' : 'money';
  const startingCash = clampStartingCash(Number(params.get('cash')) || 50);
  const rawMax = params.get('max');
  const maxPlayers =
    !rawMax || rawMax === 'unlimited'
      ? null
      : Math.max(2, Math.min(12, Number(rawMax) || 6));

  return {
    roomCode,
    stakesMode,
    startingCash,
    maxPlayers,
  };
}

export default function App() {
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const p2pRef = useRef<P2PRoomConnection | null>(null);
  const isHostRef = useRef<boolean>(false);
  const liveTableRef = useRef<TableState | null>(null);
  const peerToClientMapRef = useRef<Map<string, string>>(new Map());
  const hostRollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hostPhaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hostDisconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hostDisconnectPlayerIdRef = useRef<string | null>(null);
  const joinRetryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const confettiCleanupRef = useRef<(() => void) | null>(null);
  const lastCelebrationIdRef = useRef<string | null>(null);
  const lastChampionRoundRef = useRef<string | null>(null);
  const lastRollSoundIdRef = useRef<string | null>(null);
  const lastUnmatchedIdRef = useRef<string | null>(null);
  const rerollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevChatCountRef = useRef<number>(0);

  const [table, setTable] = useState<TableState | null>(null);
  const [pendingRoom, setPendingRoom] = useState<ParsedRoomQuery | null>(
    parseRoomFromUrl
  );
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus | null>(null);

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [rerollCooldownActive, setRerollCooldownActive] = useState(false);

  const [draftBankPot, setDraftBankPot] = useState<number>(10);
  const [challengerBet, setChallengerBet] = useState<number>(10);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const [activeGifts, setActiveGifts] = useState<ActiveGiftEvent[]>([]);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('456live_muted') === 'true';
  });
  const [shareCopied, setShareCopied] = useState(false);
  const [reactions, setReactions] = useState<FloatingEmojiItem[]>([]);

  useEffect(() => {
    liveTableRef.current = table;
    if (table?.mode === 'live' && table.roomCode && isHostRef.current) {
      try {
        sessionStorage.setItem(
          `456live_host_state_${table.roomCode}`,
          JSON.stringify(table)
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }, [table]);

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

  const triggerGiftOverlay = useCallback((gift: ActiveGiftEvent) => {
    soundEngine.playUiClick();
    setActiveGifts((prev) => [...prev.slice(-8), gift]);
    setTimeout(() => {
      setActiveGifts((prev) => prev.filter((g) => g.id !== gift.id));
    }, 2500);
  }, []);

  const clearHostTimers = useCallback(() => {
    if (hostRollTimerRef.current) {
      clearTimeout(hostRollTimerRef.current);
      hostRollTimerRef.current = null;
    }
    if (hostPhaseTimerRef.current) {
      clearTimeout(hostPhaseTimerRef.current);
      hostPhaseTimerRef.current = null;
    }
    if (hostDisconnectTimerRef.current) {
      clearTimeout(hostDisconnectTimerRef.current);
      hostDisconnectTimerRef.current = null;
    }
    hostDisconnectPlayerIdRef.current = null;
  }, []);

  const disconnectP2PRoom = useCallback(() => {
    if (joinRetryTimerRef.current) {
      clearInterval(joinRetryTimerRef.current);
      joinRetryTimerRef.current = null;
    }
    clearHostTimers();
    peerToClientMapRef.current.clear();
    p2pRef.current?.close();
    p2pRef.current = null;
    isHostRef.current = false;
    setConnectionStatus(null);
  }, [clearHostTimers]);

  // Host broadcasts authoritative state and schedules host-side phase timeouts
  const commitHostState = useCallback(
    (nextState: TableState) => {
      liveTableRef.current = nextState;
      setTable(nextState);

      p2pRef.current?.broadcastFromHost({
        msgId: makeBroadcastId(),
        type: 'STATE_SYNC',
        state: nextState,
      });

      if (hostPhaseTimerRef.current) {
        clearTimeout(hostPhaseTimerRef.current);
        hostPhaseTimerRef.current = null;
      }

      const {
        phase,
        stakesMode,
        turnExpiresAt,
        activeTurnPlayerId,
        activeRoll,
        bankerHasRolled,
        players,
      } = nextState;

      if (!turnExpiresAt || activeRoll || getSurvivingPlayers(players).length < 2) {
        return;
      }

      const isPhase1 = phase === 'PHASE_1_SET_BANK' && stakesMode === 'money';
      const isPhase2 =
        phase === 'PHASE_2_CLOCKWISE_BETTING' &&
        stakesMode === 'money' &&
        Boolean(activeTurnPlayerId);
      const isPhase3 =
        phase === 'PHASE_3_ROLLING' &&
        bankerHasRolled &&
        Boolean(activeTurnPlayerId);

      if (!isPhase1 && !isPhase2 && !isPhase3) return;

      const delayMs = Math.max(50, turnExpiresAt - Date.now());
      hostPhaseTimerRef.current = setTimeout(() => {
        hostPhaseTimerRef.current = null;
        const current = liveTableRef.current;
        if (!current || current.mode !== 'live' || current.activeRoll) return;

        if (current.phase === 'PHASE_1_SET_BANK' && current.stakesMode === 'money') {
          if (hostDisconnectTimerRef.current) {
            clearTimeout(hostDisconnectTimerRef.current);
            hostDisconnectTimerRef.current = null;
            hostDisconnectPlayerIdRef.current = null;
          }
          commitHostState(handleBankTimeoutAction(current, 'timeout'));
          return;
        }

        if (
          current.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
          current.stakesMode === 'money' &&
          current.activeTurnPlayerId
        ) {
          commitHostState(
            sitOutRoundAction(current, current.activeTurnPlayerId, true)
          );
          return;
        }

        if (current.phase === 'PHASE_3_ROLLING' && current.bankerHasRolled) {
          commitHostState(skipChallengerTurnAction(current));
        }
      }, delayMs);
    },
    []
  );

  // Host processes intents from self or connected peers
  const processHostIntent = useCallback(
    (intent: ClientIntent, fromPeerId?: string) => {
      const current = liveTableRef.current;
      if (!current || current.mode !== 'live') return;

      if (intent.type === 'JOIN_ROOM') {
        if (fromPeerId) {
          peerToClientMapRef.current.set(fromPeerId, intent.clientId);
        }

        const nickname =
          intent.nickname.trim().replace(/\s+/g, ' ').slice(0, 20) || 'Player';
        const existing = current.players.find((p) => p.id === intent.clientId);

        if (!existing) {
          if (
            current.maxPlayers !== null &&
            current.players.length >= current.maxPlayers
          ) {
            p2pRef.current?.broadcastFromHost({
              msgId: makeBroadcastId(),
              type: 'ERROR',
              targetClientId: intent.clientId,
              message: `This table is full (${current.maxPlayers} players max).`,
            });
            return;
          }

          const joinedEliminated = current.phase === 'match_over';
          const initialCash =
            joinedEliminated || current.stakesMode !== 'money'
              ? 0
              : current.startingCash;

          const nextPlayers = [
            ...current.players,
            {
              id: intent.clientId,
              name: nickname,
              cash: initialCash,
              eliminated: joinedEliminated,
              cashLossRollId: null,
              lastCashDelta: 0,
              currentBet: 0,
              online: true,
              isHost: current.players.length === 0,
              dice: null,
              outcome: null,
              roundResult: (joinedEliminated
                ? 'eliminated'
                : 'waiting') as TableState['players'][number]['roundResult'],
              roundDelta: 0,
              isNextBanker: false,
              unmatchedCount: 0,
            },
          ];

          const nextQueue = nextPlayers
            .filter((p) => p.id !== current.bankerId && !p.eliminated)
            .map((p) => p.id);

          const shouldStartPhase1Timer =
            current.stakesMode === 'money' &&
            current.phase === 'PHASE_1_SET_BANK' &&
            !current.turnExpiresAt &&
            nextPlayers.length >= 2;

          commitHostState({
            ...current,
            players: nextPlayers,
            bettingQueue:
              current.phase === 'PHASE_1_SET_BANK'
                ? nextQueue
                : current.bettingQueue,
            turnQueue:
              current.stakesMode === 'fun' &&
              current.phase === 'PHASE_3_ROLLING' &&
              !current.bankerHasRolled
                ? nextQueue
                : current.turnQueue,
            turnExpiresAt: shouldStartPhase1Timer
              ? Date.now() + BANK_SET_TIMEOUT_MS
              : current.turnExpiresAt,
            chatMessages: appendSystemChat(
              current.chatMessages,
              `👋 ${nickname} joined the table`
            ),
          });
        } else {
          if (hostDisconnectPlayerIdRef.current === intent.clientId) {
            if (hostDisconnectTimerRef.current) {
              clearTimeout(hostDisconnectTimerRef.current);
              hostDisconnectTimerRef.current = null;
            }
            hostDisconnectPlayerIdRef.current = null;
          }

          commitHostState({
            ...current,
            players: current.players.map((p) =>
              p.id === intent.clientId
                ? { ...p, online: true, name: nickname || p.name }
                : p
            ),
          });
        }
        return;
      }

      if (intent.type === 'LEAVE_ROOM') {
        if (intent.clientId === clientIdRef.current) return;
        const nextState: TableState = {
          ...current,
          players: current.players.map((p) =>
            p.id === intent.clientId ? { ...p, online: false } : p
          ),
        };
        commitHostState(nextState);
        return;
      }

      if (intent.type === 'LOCK_BANK_POT') {
        if (current.bankerId !== intent.clientId) return;
        if (hostDisconnectTimerRef.current) {
          clearTimeout(hostDisconnectTimerRef.current);
          hostDisconnectTimerRef.current = null;
          hostDisconnectPlayerIdRef.current = null;
        }
        commitHostState(lockBankPotAction(current, intent.amount));
        return;
      }

      if (intent.type === 'PLACE_BET') {
        if (current.activeTurnPlayerId !== intent.clientId) return;
        commitHostState(
          placeChallengerBetAction(current, intent.clientId, intent.amount)
        );
        return;
      }

      if (intent.type === 'SIT_OUT') {
        if (current.activeTurnPlayerId !== intent.clientId) return;
        commitHostState(sitOutRoundAction(current, intent.clientId, false));
        return;
      }

      if (intent.type === 'ROLL_DICE') {
        if (current.phase !== 'PHASE_3_ROLLING') return;
        if (current.activeTurnPlayerId !== intent.clientId) return;
        const rollEvent = prepareRollEvent(current, intent.clientId);
        if (!rollEvent) return;

        if (hostPhaseTimerRef.current) {
          clearTimeout(hostPhaseTimerRef.current);
          hostPhaseTimerRef.current = null;
        }

        const started = markRollStarted(current, rollEvent);
        liveTableRef.current = started;
        setTable(started);

        p2pRef.current?.broadcastFromHost({
          msgId: makeBroadcastId(),
          type: 'ROLL_STARTED',
          roll: rollEvent,
          state: started,
        });

        if (hostRollTimerRef.current) clearTimeout(hostRollTimerRef.current);
        hostRollTimerRef.current = setTimeout(() => {
          hostRollTimerRef.current = null;
          const latest = liveTableRef.current;
          if (!latest || !latest.activeRoll) return;
          commitHostState(resolveActiveRoll(latest));
        }, rollEvent.durationMs);
        return;
      }

      if (intent.type === 'PASS_BANK') {
        if (current.bankerId !== intent.clientId) return;
        if (hostDisconnectTimerRef.current) {
          clearTimeout(hostDisconnectTimerRef.current);
          hostDisconnectTimerRef.current = null;
          hostDisconnectPlayerIdRef.current = null;
        }
        commitHostState(passBankAction(current, 'manual'));
        return;
      }

      if (intent.type === 'NEXT_ROUND') {
        if (current.phase !== 'round_summary') return;
        commitHostState(startNextRoundState(current));
        return;
      }

      if (intent.type === 'REMATCH') {
        if (hostRollTimerRef.current) {
          clearTimeout(hostRollTimerRef.current);
          hostRollTimerRef.current = null;
        }
        commitHostState(resetMatchForRematch(current));
        return;
      }

      if (intent.type === 'SEND_CHAT') {
        const sender = current.players.find((p) => p.id === intent.clientId);
        if (!sender || !intent.text.trim()) return;
        const msg = createPlayerChatMessage({
          senderId: sender.id,
          senderName: sender.name,
          senderIsBanker: sender.id === current.bankerId && !sender.eliminated,
          text: intent.text,
        });
        commitHostState(appendChatMessageToState(current, msg));
        return;
      }

      if (intent.type === 'SEND_GIFT') {
        const sender = current.players.find((p) => p.id === intent.clientId);
        const target = current.players.find((p) => p.id === intent.targetId);
        if (!sender || !target) return;
        const exchange = createGiftExchange({
          senderId: sender.id,
          senderName: sender.name,
          senderIsBanker: sender.id === current.bankerId && !sender.eliminated,
          targetId: target.id,
          targetName: target.name,
          giftId: intent.giftId,
        });
        if (!exchange) return;

        triggerGiftOverlay(exchange.giftEvent);
        p2pRef.current?.broadcastFromHost({
          msgId: makeBroadcastId(),
          type: 'GIFT_SENT',
          gift: exchange.giftEvent,
        });
        commitHostState(appendChatMessageToState(current, exchange.chatMessage));
        return;
      }

      if (intent.type === 'REACTION') {
        const allowed = ['🔥', '💀', '👑', '😂'];
        if (!allowed.includes(intent.emoji)) return;
        const sender = current.players.find((p) => p.id === intent.clientId);
        const reaction = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          emoji: intent.emoji,
          playerId: intent.clientId,
          playerName: sender?.name ?? 'Player',
        };
        spawnFloatingReaction(reaction.emoji, reaction.playerName);
        p2pRef.current?.broadcastFromHost({
          msgId: makeBroadcastId(),
          type: 'REACTION',
          reaction,
        });
      }
    },
    [commitHostState, spawnFloatingReaction, triggerGiftOverlay]
  );

  // Connect serverless WebRTC P2P room (Trystero + BroadcastChannel)
  const openP2PRoom = useCallback(
    (roomCode: string, nickname: string, asHost: boolean) => {
      disconnectP2PRoom();
      isHostRef.current = asHost;

      const sendJoinAnnouncement = (conn: P2PRoomConnection) => {
        conn.sendIntent({
          intentId: makeIntentId(),
          type: 'JOIN_ROOM',
          clientId: clientIdRef.current,
          nickname,
        });
      };

      const conn = createP2PRoomConnection({
        roomCode,
        clientId: clientIdRef.current,
        isHost: asHost,
        onStatusChange: (status) => {
          setConnectionStatus(status);
        },
        onPeerConnected: (peerId) => {
          if (asHost) {
            if (liveTableRef.current) {
              conn.broadcastFromHost({
                msgId: makeBroadcastId(),
                type: 'STATE_SYNC',
                state: liveTableRef.current,
              });
            }
          } else {
            // Re-send JOIN_ROOM as soon as WebRTC data channel opens
            sendJoinAnnouncement(conn);
            void peerId;
          }
        },
        onPeerDisconnected: (peerId) => {
          if (!asHost) return;
          const disconnectedId = peerToClientMapRef.current.get(peerId);
          if (!disconnectedId || disconnectedId === clientIdRef.current) return;
          peerToClientMapRef.current.delete(peerId);

          const current = liveTableRef.current;
          if (!current) return;

          const updatedState: TableState = {
            ...current,
            players: current.players.map((p) =>
              p.id === disconnectedId ? { ...p, online: false } : p
            ),
          };
          commitHostState(updatedState);

          // 8-second Banker disconnect protection in PHASE_1_SET_BANK
          const hasConnectedReplacement = updatedState.players.some(
            (p) =>
              p.id !== disconnectedId &&
              p.online &&
              !p.eliminated &&
              p.cash > 0
          );

          if (
            updatedState.stakesMode === 'money' &&
            updatedState.phase === 'PHASE_1_SET_BANK' &&
            !updatedState.bankPotLocked &&
            updatedState.bankerId === disconnectedId &&
            hasConnectedReplacement
          ) {
            if (hostDisconnectTimerRef.current) {
              clearTimeout(hostDisconnectTimerRef.current);
            }
            hostDisconnectPlayerIdRef.current = disconnectedId;
            hostDisconnectTimerRef.current = setTimeout(() => {
              hostDisconnectTimerRef.current = null;
              hostDisconnectPlayerIdRef.current = null;
              const latest = liveTableRef.current;
              if (!latest) return;
              const stillOffline = latest.players.some(
                (p) => p.id === disconnectedId && !p.online
              );
              if (
                stillOffline &&
                latest.stakesMode === 'money' &&
                latest.phase === 'PHASE_1_SET_BANK' &&
                !latest.bankPotLocked &&
                latest.bankerId === disconnectedId
              ) {
                commitHostState(handleBankTimeoutAction(latest, 'disconnect'));
              }
            }, 8000);
          }
        },
        onIntentReceived: (intent, peerId) => {
          if (!asHost) return;
          processHostIntent(intent, peerId);
        },
        onBroadcastReceived: (payload: HostBroadcast) => {
          if (asHost) return;
          if (payload.type === 'STATE_SYNC' || payload.type === 'ROLL_STARTED') {
            if (joinRetryTimerRef.current) {
              clearInterval(joinRetryTimerRef.current);
              joinRetryTimerRef.current = null;
            }
            setIsJoiningRoom(false);
            setRoomError(null);
            setTable(payload.state);
            setPendingRoom(null);
          } else if (payload.type === 'GIFT_SENT') {
            triggerGiftOverlay(payload.gift);
          } else if (payload.type === 'REACTION') {
            spawnFloatingReaction(
              payload.reaction.emoji,
              payload.reaction.playerName || 'Player'
            );
          } else if (
            payload.type === 'ERROR' &&
            payload.targetClientId === clientIdRef.current
          ) {
            if (joinRetryTimerRef.current) {
              clearInterval(joinRetryTimerRef.current);
              joinRetryTimerRef.current = null;
            }
            setIsJoiningRoom(false);
            setRoomError(payload.message);
          }
        },
      });

      p2pRef.current = conn;

      if (!asHost) {
        sendJoinAnnouncement(conn);
        joinRetryTimerRef.current = setInterval(() => {
          if (liveTableRef.current) {
            if (joinRetryTimerRef.current) {
              clearInterval(joinRetryTimerRef.current);
              joinRetryTimerRef.current = null;
            }
            return;
          }
          sendJoinAnnouncement(conn);
        }, 1800);
      }
    },
    [
      commitHostState,
      disconnectP2PRoom,
      processHostIntent,
      spawnFloatingReaction,
      triggerGiftOverlay,
    ]
  );

  // Handle auto-rejoin / host-restore when loading ?room=CODE
  useEffect(() => {
    if (!pendingRoom || table) return;

    const code = pendingRoom.roomCode;
    const savedNick = sessionStorage.getItem(`456live_nick_${code}`);
    const savedIsHost = sessionStorage.getItem(`456live_host_${code}`) === '1';

    if (savedIsHost && savedNick) {
      const rawSavedState = sessionStorage.getItem(`456live_host_state_${code}`);
      if (rawSavedState) {
        try {
          const parsedState = JSON.parse(rawSavedState) as TableState;
          if (parsedState?.roomCode === code) {
            liveTableRef.current = parsedState;
            setTable(parsedState);
            setPendingRoom(null);
            openP2PRoom(code, savedNick, true);
            return;
          }
        } catch {
          // ignore corrupted saved state
        }
      }
    }

    if (savedNick && !savedIsHost) {
      setIsJoiningRoom(true);
      openP2PRoom(code, savedNick, false);
    }
  }, [pendingRoom, table, openP2PRoom]);

  // Track unread chat messages for mobile pill counter
  useEffect(() => {
    if (!table) {
      prevChatCountRef.current = 0;
      setUnreadChatCount(0);
      setMobileChatOpen(false);
      return;
    }

    const total = table.chatMessages.length;
    if (mobileChatOpen) {
      prevChatCountRef.current = total;
      setUnreadChatCount(0);
      return;
    }

    if (prevChatCountRef.current === 0 && total > 0) {
      prevChatCountRef.current = total;
      return;
    }

    if (total > prevChatCountRef.current) {
      const added = total - prevChatCountRef.current;
      prevChatCountRef.current = total;
      setUnreadChatCount((c) => c + added);
    }
  }, [table?.chatMessages.length, table, mobileChatOpen]);

  // Sync default Bank Pot draft when entering PHASE_1_SET_BANK
  useEffect(() => {
    if (!table || table.stakesMode !== 'money') return;
    if (table.phase !== 'PHASE_1_SET_BANK') return;
    const banker = table.players.find((p) => p.id === table.bankerId);
    if (!banker) return;
    const totalWealth = banker.cash + table.bankPot;
    if (table.bankPot > 0) {
      setDraftBankPot(table.bankPot);
    } else if (totalWealth > 0) {
      setDraftBankPot(
        Math.max(1, Math.min(totalWealth, Math.max(5, Math.floor(totalWealth / 2))))
      );
    }
  }, [table?.roundNumber, table?.phase, table?.bankerId, table?.stakesMode]);

  // Sync default Challenger Bet when turn moves to a new Challenger in PHASE_2_CLOCKWISE_BETTING
  useEffect(() => {
    if (!table || table.stakesMode !== 'money') return;
    if (table.phase !== 'PHASE_2_CLOCKWISE_BETTING' || !table.activeTurnPlayerId) return;
    const active = table.players.find((p) => p.id === table.activeTurnPlayerId);
    if (!active) return;
    const maxBet = Math.max(
      1,
      Math.min(active.cash, table.uncoveredBankRemaining)
    );
    setChallengerBet(Math.min(maxBet, 10));
  }, [
    table?.roundNumber,
    table?.phase,
    table?.activeTurnPlayerId,
    table?.uncoveredBankRemaining,
    table?.stakesMode,
  ]);

  // Unified Phase Countdown Timer UI (and local 1-Screen auto-execution)
  useEffect(() => {
    if (!table || !table.turnExpiresAt || table.activeRoll) {
      setTurnSecondsLeft(null);
      return;
    }

    const isPhase1 =
      table.phase === 'PHASE_1_SET_BANK' && table.stakesMode === 'money';
    const isPhase2 =
      table.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
      table.stakesMode === 'money' &&
      Boolean(table.activeTurnPlayerId);
    const isPhase3Challenger =
      table.phase === 'PHASE_3_ROLLING' &&
      table.bankerHasRolled &&
      Boolean(table.activeTurnPlayerId);

    if (!isPhase1 && !isPhase2 && !isPhase3Challenger) {
      setTurnSecondsLeft(null);
      return;
    }

    const expiresAt = table.turnExpiresAt;
    const updateCountdown = () => {
      const remainingMs = expiresAt - Date.now();
      const secs = Math.max(0, Math.ceil(remainingMs / 1000));
      setTurnSecondsLeft(secs);

      if (remainingMs <= 0 && table.mode === 'local') {
        soundEngine.playUiClick();
        setTable((prev) => {
          if (!prev || prev.mode !== 'local' || prev.activeRoll) return prev;
          if (prev.phase === 'PHASE_1_SET_BANK' && prev.stakesMode === 'money') {
            return handleBankTimeoutAction(prev, 'timeout');
          }
          if (
            prev.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
            prev.stakesMode === 'money' &&
            prev.activeTurnPlayerId
          ) {
            return sitOutRoundAction(prev, prev.activeTurnPlayerId, true);
          }
          if (prev.phase === 'PHASE_3_ROLLING' && prev.bankerHasRolled) {
            return skipChallengerTurnAction(prev);
          }
          return prev;
        });
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 250);
    return () => clearInterval(interval);
  }, [
    table?.mode,
    table?.stakesMode,
    table?.phase,
    table?.bankerId,
    table?.bankerHasRolled,
    table?.turnExpiresAt,
    table?.activeRoll,
    table?.activeTurnPlayerId,
  ]);

  // Brief 0.9s pause when an unmatched roll lands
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

  // Trigger confetti + fanfare on 4-5-6 or Trips
  useEffect(() => {
    const celId = table?.lastCelebration?.id ?? null;
    if (celId && celId !== lastCelebrationIdRef.current) {
      lastCelebrationIdRef.current = celId;
      soundEngine.playWinChime();
      confettiCleanupRef.current?.();
      confettiCleanupRef.current = fireConfettiBurst();
    }
  }, [table?.lastCelebration?.id]);

  // Trigger confetti + fanfare on Match Champion
  useEffect(() => {
    if (table?.phase === 'match_over' && table.matchWinnerId) {
      const champKey = `${table.roomCode ?? 'local'}-${table.roundNumber}-${table.matchWinnerId}`;
      if (champKey !== lastChampionRoundRef.current) {
        lastChampionRoundRef.current = champKey;
        soundEngine.playWinChime();
        confettiCleanupRef.current?.();
        confettiCleanupRef.current = fireConfettiBurst();
      }
    } else if (table?.roundNumber === 1 && !table?.matchWinnerId) {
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

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoomFromUrl();
      if (!parsed) {
        disconnectP2PRoom();
        setTable(null);
        setPendingRoom(null);
      } else {
        setPendingRoom(parsed);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [disconnectP2PRoom]);

  useEffect(() => {
    return () => {
      if (rerollTimerRef.current) clearTimeout(rerollTimerRef.current);
      confettiCleanupRef.current?.();
      disconnectP2PRoom();
    };
  }, [disconnectP2PRoom]);

  const sendLiveIntent = useCallback(
    (intent: ClientIntent) => {
      if (isHostRef.current) {
        processHostIntent(intent);
      } else {
        p2pRef.current?.sendIntent(intent);
      }
    },
    [processHostIntent]
  );

  const handleStartLocalGame = useCallback(
    (playerNames: string[], stakesMode: StakesMode, startingCash: number) => {
      soundEngine.playUiClick();
      disconnectP2PRoom();
      lastCelebrationIdRef.current = null;
      lastChampionRoundRef.current = null;
      lastRollSoundIdRef.current = null;
      lastUnmatchedIdRef.current = null;
      prevChatCountRef.current = 0;
      const initial = createInitialTableState({
        roomCode: null,
        mode: 'local',
        stakesMode,
        startingCash,
        maxPlayers: null,
        playerNames,
      });
      setTable(initial);
    },
    [disconnectP2PRoom]
  );

  // Instant zero-backend room creation using ?room=CODE&stakes=...&cash=...&max=...
  const handleCreateLiveRoom = useCallback(
    (
      hostName: string,
      maxPlayers: number | null,
      stakesMode: StakesMode,
      startingCash: number
    ) => {
      soundEngine.playUiClick();
      setIsCreatingRoom(true);
      setRoomError(null);

      try {
        const code = generateSixCharRoomCode();
        const clampedCash = clampStartingCash(startingCash);

        const params = new URLSearchParams();
        params.set('room', code);
        params.set('stakes', stakesMode);
        if (stakesMode === 'money') {
          params.set('cash', String(clampedCash));
        }
        params.set('max', maxPlayers === null ? 'unlimited' : String(maxPlayers));

        window.history.pushState({}, '', `?${params.toString()}`);

        const initial = createInitialTableState({
          roomCode: code,
          mode: 'live',
          stakesMode,
          startingCash: clampedCash,
          maxPlayers,
          playerNames: [hostName],
          playerIds: [clientIdRef.current],
        });

        sessionStorage.setItem(`456live_nick_${code}`, hostName);
        sessionStorage.setItem(`456live_host_${code}`, '1');
        sessionStorage.setItem(
          `456live_host_state_${code}`,
          JSON.stringify(initial)
        );

        lastCelebrationIdRef.current = null;
        lastChampionRoundRef.current = null;
        lastRollSoundIdRef.current = null;
        lastUnmatchedIdRef.current = null;
        prevChatCountRef.current = 0;

        liveTableRef.current = initial;

        // Connect serverless P2P WebRTC in the background without blocking UI
        openP2PRoom(code, hostName, true);

        setPendingRoom(null);
        setRoomError(null);
        setTable(initial);
      } catch (error: unknown) {
        liveTableRef.current = null;
        setTable(null);
        const message =
          error instanceof Error && error.message
            ? error.message
            : typeof error === 'string' && error
              ? error
              : 'Unknown error creating live room.';
        setRoomError(message);
      } finally {
        setIsCreatingRoom(false);
      }
    },
    [openP2PRoom]
  );

  const handleJoinRoomCode = useCallback((code: string) => {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return;
    const params = new URLSearchParams();
    params.set('room', clean);
    window.history.pushState({}, '', `?${params.toString()}`);
    setRoomError(null);
    setPendingRoom({
      roomCode: clean,
      stakesMode: 'money',
      startingCash: 50,
      maxPlayers: null,
    });
  }, []);

  const handleJoinFromCard = useCallback(
    (nickname: string) => {
      if (!pendingRoom) return;
      soundEngine.playUiClick();
      setIsJoiningRoom(true);
      setRoomError(null);
      sessionStorage.setItem(
        `456live_nick_${pendingRoom.roomCode}`,
        nickname
      );
      openP2PRoom(pendingRoom.roomCode, nickname, false);
    },
    [pendingRoom, openP2PRoom]
  );

  const handleNewGame = useCallback(() => {
    soundEngine.playUiClick();
    if (rerollTimerRef.current) {
      clearTimeout(rerollTimerRef.current);
      rerollTimerRef.current = null;
    }
    if (table?.mode === 'live' && !isHostRef.current) {
      p2pRef.current?.sendIntent({
        intentId: makeIntentId(),
        type: 'LEAVE_ROOM',
        clientId: clientIdRef.current,
      });
    }
    disconnectP2PRoom();
    if (window.location.search || window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    liveTableRef.current = null;
    setTable(null);
    setPendingRoom(null);
    setRoomError(null);
    setIsJoiningRoom(false);
    setRerollCooldownActive(false);
    setMobileChatOpen(false);
    setUnreadChatCount(0);
  }, [disconnectP2PRoom, table?.mode]);

  const handleShareLink = useCallback(() => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      setShareCopied(true);
      soundEngine.playUiClick();
      setTimeout(() => setShareCopied(false), 2000);
    });
  }, []);

  const handleLockBankPot = useCallback(
    (amount: number) => {
      if (!table) return;
      soundEngine.playUiClick();
      if (table.mode === 'live') {
        sendLiveIntent({
          intentId: makeIntentId(),
          type: 'LOCK_BANK_POT',
          clientId: clientIdRef.current,
          amount,
        });
        return;
      }
      setTable((prev) => (prev ? lockBankPotAction(prev, amount) : prev));
    },
    [table, sendLiveIntent]
  );

  const handlePlaceBet = useCallback(
    (amount: number) => {
      if (!table || table.phase !== 'PHASE_2_CLOCKWISE_BETTING') return;
      soundEngine.playUiClick();
      if (table.mode === 'live') {
        sendLiveIntent({
          intentId: makeIntentId(),
          type: 'PLACE_BET',
          clientId: clientIdRef.current,
          amount,
        });
        return;
      }
      const activeId = table.activeTurnPlayerId;
      if (!activeId) return;
      setTable((prev) =>
        prev ? placeChallengerBetAction(prev, activeId, amount) : prev
      );
    },
    [table, sendLiveIntent]
  );

  const handleSitOut = useCallback(() => {
    if (!table || table.phase !== 'PHASE_2_CLOCKWISE_BETTING') return;
    soundEngine.playUiClick();
    if (table.mode === 'live') {
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'SIT_OUT',
        clientId: clientIdRef.current,
      });
      return;
    }
    const activeId = table.activeTurnPlayerId;
    if (!activeId) return;
    setTable((prev) =>
      prev ? sitOutRoundAction(prev, activeId, false) : prev
    );
  }, [table, sendLiveIntent]);

  const handleRoll = useCallback(() => {
    if (
      !table ||
      table.activeRoll ||
      rerollCooldownActive ||
      table.phase !== 'PHASE_3_ROLLING'
    ) {
      return;
    }

    if (table.mode === 'live') {
      if (table.activeTurnPlayerId !== clientIdRef.current) return;
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'ROLL_DICE',
        clientId: clientIdRef.current,
      });
      return;
    }

    const activeId = table.activeTurnPlayerId;
    if (!activeId) return;
    const rollEvent = prepareRollEvent(table, activeId);
    if (!rollEvent) return;

    setTable(markRollStarted(table, rollEvent));
  }, [table, rerollCooldownActive, sendLiveIntent]);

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
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'PASS_BANK',
        clientId: clientIdRef.current,
      });
      return;
    }
    setTable((prev) => (prev ? passBankAction(prev, 'manual') : prev));
  }, [table, sendLiveIntent]);

  const handleNextRound = useCallback(() => {
    if (!table || table.phase !== 'round_summary') return;
    soundEngine.playUiClick();
    if (table.mode === 'live') {
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'NEXT_ROUND',
        clientId: clientIdRef.current,
      });
      return;
    }
    setTable((prev) => (prev ? startNextRoundState(prev) : prev));
  }, [table, sendLiveIntent]);

  const handlePlayAgainResetCash = useCallback(() => {
    if (!table) return;
    soundEngine.playUiClick();
    lastCelebrationIdRef.current = null;
    lastChampionRoundRef.current = null;
    lastRollSoundIdRef.current = null;
    lastUnmatchedIdRef.current = null;
    if (table.mode === 'live') {
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'REMATCH',
        clientId: clientIdRef.current,
      });
      return;
    }
    setTable((prev) => (prev ? resetMatchForRematch(prev) : prev));
  }, [table, sendLiveIntent]);

  const handleSendReaction = useCallback(
    (emoji: string) => {
      soundEngine.playUiClick();
      sendLiveIntent({
        intentId: makeIntentId(),
        type: 'REACTION',
        clientId: clientIdRef.current,
        emoji,
      });
    },
    [sendLiveIntent]
  );

  const handleSendChat = useCallback(
    (senderId: string, text: string) => {
      if (!table || !text.trim()) return;
      soundEngine.playUiClick();
      if (table.mode === 'live') {
        sendLiveIntent({
          intentId: makeIntentId(),
          type: 'SEND_CHAT',
          clientId: clientIdRef.current,
          text,
        });
        return;
      }
      const sender = table.players.find((p) => p.id === senderId);
      if (!sender) return;
      const msg = createPlayerChatMessage({
        senderId: sender.id,
        senderName: sender.name,
        senderIsBanker: sender.id === table.bankerId && !sender.eliminated,
        text,
      });
      setTable((prev) => (prev ? appendChatMessageToState(prev, msg) : prev));
    },
    [table, sendLiveIntent]
  );

  const handleSendGift = useCallback(
    (senderId: string, targetId: string, giftId: GiftId) => {
      if (!table) return;
      if (table.mode === 'live') {
        sendLiveIntent({
          intentId: makeIntentId(),
          type: 'SEND_GIFT',
          clientId: clientIdRef.current,
          targetId,
          giftId,
        });
        return;
      }
      const sender = table.players.find((p) => p.id === senderId);
      const target = table.players.find((p) => p.id === targetId);
      if (!sender || !target) return;
      const exchange = createGiftExchange({
        senderId: sender.id,
        senderName: sender.name,
        senderIsBanker: sender.id === table.bankerId && !sender.eliminated,
        targetId: target.id,
        targetName: target.name,
        giftId,
      });
      if (!exchange) return;
      triggerGiftOverlay(exchange.giftEvent);
      setTable((prev) =>
        prev ? appendChatMessageToState(prev, exchange.chatMessage) : prev
      );
    },
    [table, sendLiveIntent, triggerGiftOverlay]
  );

  const isLiveRoom = Boolean(table?.mode === 'live');
  const statusLabel = table
    ? table.mode === 'live'
      ? `Live Room: ${table.roomCode} • ${table.players.length} ${
          table.players.length === 1 ? 'Player' : 'Players'
        }`
      : '1-Screen Pass & Play'
    : pendingRoom
    ? `Joining Room: ${pendingRoom.roomCode}`
    : 'Choose Game Mode';

  const survivingCount = table ? getSurvivingPlayers(table.players).length : 0;
  const isRolling = Boolean(table?.activeRoll);
  const banker = table
    ? table.players.find((p) => p.id === table.bankerId) ?? null
    : null;
  const activePlayer = table
    ? table.players.find((p) => p.id === table.activeTurnPlayerId) ?? null
    : null;

  const totalBankerWealth = banker && table ? banker.cash + table.bankPot : 0;
  const clampedDraftBankPot = Math.max(
    1,
    Math.min(Math.max(1, totalBankerWealth), Math.round(draftBankPot || 1))
  );

  const maxChallengerBet =
    activePlayer && table
      ? Math.max(1, Math.min(activePlayer.cash, table.uncoveredBankRemaining))
      : 1;
  const clampedChallengerBet = Math.max(
    1,
    Math.min(maxChallengerBet, Math.round(challengerBet || 1))
  );

  const canLockBankPot = Boolean(
    table &&
      table.stakesMode === 'money' &&
      table.phase === 'PHASE_1_SET_BANK' &&
      survivingCount >= 2 &&
      (table.mode === 'local' || table.bankerId === clientIdRef.current)
  );

  const canPlaceBet = Boolean(
    table &&
      table.stakesMode === 'money' &&
      table.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
      activePlayer &&
      activePlayer.cash > 0 &&
      table.uncoveredBankRemaining > 0 &&
      (table.mode === 'local' || table.activeTurnPlayerId === clientIdRef.current)
  );

  const canSitOut = Boolean(
    table &&
      table.stakesMode === 'money' &&
      table.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
      (table.mode === 'local' || table.activeTurnPlayerId === clientIdRef.current)
  );

  const canRollNow = Boolean(
    table &&
      !table.activeRoll &&
      table.phase === 'PHASE_3_ROLLING' &&
      survivingCount >= 2 &&
      (table.stakesMode !== 'money' ||
        (table.activeTurnPlayerId === table.bankerId && !table.bankerHasRolled) ||
        (activePlayer && activePlayer.currentBet > 0)) &&
      (table.mode === 'local' || table.activeTurnPlayerId === clientIdRef.current)
  );

  const isReroll = Boolean(
    table?.lastUnmatchedNotice &&
      table.lastUnmatchedNotice.playerId === table.activeTurnPlayerId
  );

  const activeBetLabel =
    table && table.stakesMode === 'money' && table.phase === 'PHASE_3_ROLLING'
      ? table.activeTurnPlayerId === table.bankerId && !table.bankerHasRolled
        ? `$${table.bankPot} Pot`
        : activePlayer && activePlayer.currentBet > 0
        ? `$${activePlayer.currentBet}`
        : null
      : null;

  const canPassBankNow = Boolean(
    table &&
      !table.activeRoll &&
      survivingCount >= 2 &&
      ((table.stakesMode === 'money' && table.phase === 'PHASE_1_SET_BANK') ||
        (table.stakesMode === 'fun' &&
          table.phase === 'PHASE_3_ROLLING' &&
          !table.bankerHasRolled)) &&
      (table.mode === 'local' || table.bankerId === clientIdRef.current)
  );
  const canNextRound = Boolean(table && table.phase === 'round_summary');
  const activeTurnName = activePlayer?.name ?? null;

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
          stakesMode={
            table?.stakesMode ?? (pendingRoom ? pendingRoom.stakesMode : null)
          }
          startingCash={
            table?.startingCash ?? (pendingRoom ? pendingRoom.startingCash : 50)
          }
          isLiveRoom={isLiveRoom}
          connectionStatus={isLiveRoom ? connectionStatus : null}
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
            draftBankPot={clampedDraftBankPot}
            onDraftBankPotChange={setDraftBankPot}
            onLockBankPot={handleLockBankPot}
            challengerBet={clampedChallengerBet}
            onChallengerBetChange={setChallengerBet}
            onPlaceBet={handlePlaceBet}
            onSitOut={handleSitOut}
            turnSecondsLeft={turnSecondsLeft}
            activeGifts={activeGifts}
            onRoll={handleRoll}
            onPassBank={handlePassBank}
            onNextRound={handleNextRound}
            onShareLink={handleShareLink}
            onPhysicsSettled={handlePhysicsSettled}
            onSendChat={handleSendChat}
            onSendGift={handleSendGift}
          />
        ) : pendingRoom ? (
          <JoinRoomCard
            roomCode={pendingRoom.roomCode}
            playerCount={0}
            maxPlayers={pendingRoom.maxPlayers}
            stakesMode={pendingRoom.stakesMode}
            startingCash={pendingRoom.startingCash}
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
            setupError={roomError}
          />
        )}
      </main>

      {/* Mobile Frosted-Glass Slide-Up Chat & Gifts Sheet */}
      {table && mobileChatOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-gray-900/35 backdrop-blur-xs"
          onClick={() => setMobileChatOpen(false)}
        >
          <div
            className="glass-modal w-full rounded-t-3xl p-4 pb-6 max-h-[80vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <TableChatSidebar
              messages={table.chatMessages}
              players={table.players}
              bankerId={table.bankerId}
              activeTurnPlayerId={table.activeTurnPlayerId}
              localClientId={table.mode === 'live' ? clientIdRef.current : null}
              isLiveMode={table.mode === 'live'}
              variant="mobile"
              onCloseMobile={() => setMobileChatOpen(false)}
              onSendMessage={handleSendChat}
              onSendGift={handleSendGift}
            />
          </div>
        </div>
      )}

      {/* Floating Mobile-Friendly Action Dock when inside a table */}
      {table && table.phase !== 'match_over' && (
        <ActionDock
          phase={table.phase}
          isLiveMode={isLiveRoom}
          canRoll={canRollNow}
          isReroll={isReroll}
          rerollCooldownActive={rerollCooldownActive}
          canLockBankPot={canLockBankPot}
          draftBankPot={clampedDraftBankPot}
          canPlaceBet={canPlaceBet}
          challengerBet={clampedChallengerBet}
          canSitOut={canSitOut}
          activeBetLabel={activeBetLabel}
          canPassBank={canPassBankNow}
          canNextRound={canNextRound}
          isRolling={isRolling}
          activeTurnName={activeTurnName}
          turnSecondsLeft={turnSecondsLeft}
          unreadChatCount={unreadChatCount}
          onRoll={handleRoll}
          onLockBankPot={() => handleLockBankPot(clampedDraftBankPot)}
          onPlaceBet={() => handlePlaceBet(clampedChallengerBet)}
          onSitOut={handleSitOut}
          onPassBank={handlePassBank}
          onNextRound={handleNextRound}
          onSendReaction={handleSendReaction}
          onOpenMobileChat={() => {
            soundEngine.playUiClick();
            setMobileChatOpen(true);
            setUnreadChatCount(0);
          }}
        />
      )}

      <MatchChampionModal
        champion={matchChampion}
        roundsPlayed={table?.roundNumber ?? 1}
        startingCash={table?.startingCash ?? 50}
        onPlayAgainResetCash={handlePlayAgainResetCash}
        onNewGameSetup={handleNewGame}
      />

      <RulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
