import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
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
} from './src/shared/ceeLoEngine.ts';
import type { GiftId, StakesMode, TableState } from './src/shared/ceeLoEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RoomRecord {
  state: TableState;
  clients: Map<string, Set<WebSocket>>;
  rollTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  disconnectGraceTimer: ReturnType<typeof setTimeout> | null;
  disconnectGracePlayerId: string | null;
  updatedAt: number;
}

const rooms = new Map<string, RoomRecord>();

function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function broadcastToRoom(roomCode: string, payload: unknown) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const sockets of room.clients.values()) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
      }
    }
  }
}

function clearTurnTimer(room: RoomRecord) {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
}

function clearDisconnectGraceTimer(room: RoomRecord) {
  if (room.disconnectGraceTimer) {
    clearTimeout(room.disconnectGraceTimer);
    room.disconnectGraceTimer = null;
  }
  room.disconnectGracePlayerId = null;
}

function schedulePhaseTimer(roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;
  clearTurnTimer(room);

  const {
    phase,
    stakesMode,
    turnExpiresAt,
    activeTurnPlayerId,
    activeRoll,
    bankerHasRolled,
    players,
  } = room.state;

  if (!turnExpiresAt || activeRoll) return;
  if (getSurvivingPlayers(players).length < 2) return;

  const isPhase1Timer =
    phase === 'PHASE_1_SET_BANK' && stakesMode === 'money';
  const isPhase2Timer =
    phase === 'PHASE_2_CLOCKWISE_BETTING' &&
    stakesMode === 'money' &&
    Boolean(activeTurnPlayerId);
  const isPhase3Timer =
    phase === 'PHASE_3_ROLLING' &&
    bankerHasRolled &&
    Boolean(activeTurnPlayerId);

  if (!isPhase1Timer && !isPhase2Timer && !isPhase3Timer) return;

  const delayMs = Math.max(50, turnExpiresAt - Date.now());
  room.turnTimer = setTimeout(() => {
    const currentRoom = rooms.get(roomCode);
    if (!currentRoom) return;
    currentRoom.turnTimer = null;
    const s = currentRoom.state;
    if (s.activeRoll) return;

    if (s.phase === 'PHASE_1_SET_BANK' && s.stakesMode === 'money') {
      clearDisconnectGraceTimer(currentRoom);
      currentRoom.state = handleBankTimeoutAction(s, 'timeout');
      syncRoomState(roomCode);
      return;
    }

    if (
      s.phase === 'PHASE_2_CLOCKWISE_BETTING' &&
      s.stakesMode === 'money' &&
      s.activeTurnPlayerId
    ) {
      currentRoom.state = sitOutRoundAction(s, s.activeTurnPlayerId, true);
      syncRoomState(roomCode);
      return;
    }

    if (s.phase === 'PHASE_3_ROLLING' && s.bankerHasRolled) {
      currentRoom.state = skipChallengerTurnAction(s);
      syncRoomState(roomCode);
    }
  }, delayMs);
}

function syncRoomState(roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;
  room.updatedAt = Date.now();
  broadcastToRoom(roomCode, {
    type: 'STATE_SYNC',
    state: room.state,
  });
  schedulePhaseTimer(roomCode);
}

// Cleanup inactive rooms older than 6 hours
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.updatedAt < cutoff) {
      if (room.rollTimer) clearTimeout(room.rollTimer);
      clearTurnTimer(room);
      clearDisconnectGraceTimer(room);
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  // Create a new live multiplayer room
  app.post('/api/rooms', (req, res) => {
    const hostName = sanitizeNickname(req.body?.hostName);
    const clientId =
      typeof req.body?.clientId === 'string' && req.body.clientId.trim()
        ? req.body.clientId.trim().slice(0, 48)
        : `player-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const rawMax = req.body?.maxPlayers;
    const maxPlayers =
      rawMax === null || rawMax === undefined || rawMax === 'unlimited'
        ? null
        : Math.max(2, Math.min(12, Number(rawMax) || 12));

    const stakesMode: StakesMode =
      req.body?.stakesMode === 'money' ? 'money' : 'fun';
    const startingCash = clampStartingCash(Number(req.body?.startingCash) || 50);

    const code = generateRoomCode();
    const initialState = createInitialTableState({
      roomCode: code,
      mode: 'live',
      stakesMode,
      startingCash,
      maxPlayers,
      playerNames: [hostName],
      playerIds: [clientId],
    });

    rooms.set(code, {
      state: initialState,
      clients: new Map(),
      rollTimer: null,
      turnTimer: null,
      disconnectGraceTimer: null,
      disconnectGracePlayerId: null,
      updatedAt: Date.now(),
    });

    res.json({ roomCode: code, clientId, state: initialState });
  });

  // Fetch room preview info before joining
  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found or expired.' });
      return;
    }
    res.json({
      roomCode: code,
      playerCount: room.state.players.length,
      maxPlayers: room.state.maxPlayers,
      roundNumber: room.state.roundNumber,
      stakesMode: room.state.stakesMode,
      startingCash: room.state.startingCash,
      players: room.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        online: p.online,
      })),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let boundRoomCode: string | null = null;
    let boundClientId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'JOIN_ROOM') {
        const code = String(msg.roomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const clientId = String(msg.clientId || '').trim().slice(0, 48);
        const nickname = sanitizeNickname(msg.nickname);

        const room = rooms.get(code);
        if (!room || !clientId) {
          ws.send(
            JSON.stringify({
              type: 'ERROR',
              message: 'Room not found. Check the invite link or create a new table.',
            })
          );
          return;
        }

        const existingPlayer = room.state.players.find((p) => p.id === clientId);
        if (!existingPlayer) {
          if (
            room.state.maxPlayers !== null &&
            room.state.players.length >= room.state.maxPlayers
          ) {
            ws.send(
              JSON.stringify({
                type: 'ERROR',
                message: `This table is full (${room.state.maxPlayers} players max).`,
              })
            );
            return;
          }

          const joinedEliminated = room.state.phase === 'match_over';
          const initialCash =
            joinedEliminated || room.state.stakesMode !== 'money'
              ? 0
              : room.state.startingCash;

          const nextPlayers = [
            ...room.state.players,
            {
              id: clientId,
              name: nickname,
              cash: initialCash,
              eliminated: joinedEliminated,
              cashLossRollId: null,
              lastCashDelta: 0,
              currentBet: 0,
              online: true,
              isHost: room.state.players.length === 0,
              dice: null,
              outcome: null,
              roundResult: (joinedEliminated ? 'eliminated' : 'waiting') as TableState['players'][number]['roundResult'],
              roundDelta: 0,
              isNextBanker: false,
              unmatchedCount: 0,
            },
          ];

          const nextQueue = nextPlayers
            .filter((p) => p.id !== room.state.bankerId && !p.eliminated && p.cash >= 0)
            .map((p) => p.id);

          const shouldStartPhase1Timer =
            room.state.stakesMode === 'money' &&
            room.state.phase === 'PHASE_1_SET_BANK' &&
            !room.state.turnExpiresAt &&
            nextPlayers.length >= 2;

          room.state = {
            ...room.state,
            players: nextPlayers,
            bettingQueue:
              room.state.phase === 'PHASE_1_SET_BANK'
                ? nextQueue
                : room.state.bettingQueue,
            turnQueue:
              room.state.stakesMode === 'fun' &&
              room.state.phase === 'PHASE_3_ROLLING' &&
              !room.state.bankerHasRolled
                ? nextQueue
                : room.state.turnQueue,
            turnExpiresAt: shouldStartPhase1Timer
              ? Date.now() + BANK_SET_TIMEOUT_MS
              : room.state.turnExpiresAt,
            chatMessages: appendSystemChat(
              room.state.chatMessages,
              `👋 ${nickname} joined the table`
            ),
          };
        } else {
          if (room.disconnectGracePlayerId === clientId) {
            clearDisconnectGraceTimer(room);
          }
          room.state = {
            ...room.state,
            players: room.state.players.map((p) =>
              p.id === clientId
                ? { ...p, online: true, name: msg.nickname ? nickname : p.name }
                : p
            ),
          };
        }

        boundRoomCode = code;
        boundClientId = clientId;

        if (!room.clients.has(clientId)) {
          room.clients.set(clientId, new Set());
        }
        room.clients.get(clientId)!.add(ws);

        syncRoomState(code);
        return;
      }

      if (!boundRoomCode || !boundClientId) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;

      if (type === 'LOCK_BANK_POT' || type === 'SET_BANK_POT') {
        if (room.state.bankerId !== boundClientId) return;
        const amount = Number(msg.amount);
        if (!Number.isFinite(amount)) return;
        clearDisconnectGraceTimer(room);
        clearTurnTimer(room);
        room.state = lockBankPotAction(room.state, amount);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'PLACE_BET') {
        if (room.state.activeTurnPlayerId !== boundClientId) return;
        const amount = Number(msg.amount);
        if (!Number.isFinite(amount)) return;
        clearTurnTimer(room);
        room.state = placeChallengerBetAction(room.state, boundClientId, amount);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'SIT_OUT') {
        if (room.state.activeTurnPlayerId !== boundClientId) return;
        clearTurnTimer(room);
        room.state = sitOutRoundAction(room.state, boundClientId, false);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'ROLL_DICE') {
        if (room.state.phase !== 'PHASE_3_ROLLING') return;
        if (room.state.activeTurnPlayerId !== boundClientId) return;
        const rollEvent = prepareRollEvent(room.state, boundClientId);
        if (!rollEvent) return;

        clearTurnTimer(room);
        room.state = markRollStarted(room.state, rollEvent);
        room.updatedAt = Date.now();

        broadcastToRoom(boundRoomCode, {
          type: 'ROLL_STARTED',
          roll: rollEvent,
          state: room.state,
        });

        if (room.rollTimer) clearTimeout(room.rollTimer);
        const roomCodeCopy = boundRoomCode;
        room.rollTimer = setTimeout(() => {
          const currentRoom = rooms.get(roomCodeCopy);
          if (!currentRoom) return;
          currentRoom.state = resolveActiveRoll(currentRoom.state);
          currentRoom.rollTimer = null;
          syncRoomState(roomCodeCopy);
        }, rollEvent.durationMs);
        return;
      }

      if (type === 'PASS_BANK') {
        if (room.state.bankerId !== boundClientId) return;
        clearDisconnectGraceTimer(room);
        clearTurnTimer(room);
        room.state = passBankAction(room.state, 'manual');
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'NEXT_ROUND') {
        if (room.state.phase !== 'round_summary') return;
        clearDisconnectGraceTimer(room);
        clearTurnTimer(room);
        room.state = startNextRoundState(room.state);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'REMATCH') {
        if (room.rollTimer) {
          clearTimeout(room.rollTimer);
          room.rollTimer = null;
        }
        clearDisconnectGraceTimer(room);
        clearTurnTimer(room);
        room.state = resetMatchForRematch(room.state);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'SEND_CHAT') {
        const sender = room.state.players.find((p) => p.id === boundClientId);
        if (!sender) return;
        const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
        if (!rawText) return;
        const chatMsg = createPlayerChatMessage({
          senderId: sender.id,
          senderName: sender.name,
          senderIsBanker: sender.id === room.state.bankerId && !sender.eliminated,
          text: rawText,
        });
        room.state = appendChatMessageToState(room.state, chatMsg);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'SEND_GIFT') {
        const sender = room.state.players.find((p) => p.id === boundClientId);
        const targetId = String(msg.targetId || '');
        const target = room.state.players.find((p) => p.id === targetId);
        if (!sender || !target) return;
        const giftId = String(msg.giftId || '') as GiftId;
        const exchange = createGiftExchange({
          senderId: sender.id,
          senderName: sender.name,
          senderIsBanker: sender.id === room.state.bankerId && !sender.eliminated,
          targetId: target.id,
          targetName: target.name,
          giftId,
        });
        if (!exchange) return;

        room.state = appendChatMessageToState(room.state, exchange.chatMessage);
        broadcastToRoom(boundRoomCode, {
          type: 'GIFT_SENT',
          gift: exchange.giftEvent,
        });
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'REACTION') {
        const allowed = ['🔥', '💀', '👑', '😂'];
        const emoji = String(msg.emoji || '');
        if (!allowed.includes(emoji)) return;
        const sender = room.state.players.find((p) => p.id === boundClientId);
        broadcastToRoom(boundRoomCode, {
          type: 'REACTION',
          reaction: {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            emoji,
            playerId: boundClientId,
            playerName: sender?.name ?? 'Player',
          },
        });
      }
    });

    ws.on('close', () => {
      if (!boundRoomCode || !boundClientId) return;
      const roomCode = boundRoomCode;
      const disconnectedId = boundClientId;
      const room = rooms.get(roomCode);
      if (!room) return;

      const set = room.clients.get(disconnectedId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          room.clients.delete(disconnectedId);
          room.state = {
            ...room.state,
            players: room.state.players.map((p) =>
              p.id === disconnectedId ? { ...p, online: false } : p
            ),
          };

          // Disconnect Protection: if current Banker disconnects during PHASE_1_SET_BANK,
          // auto-pass Bank to next connected player with cash after an 8-second grace period.
          const hasConnectedReplacement = room.state.players.some(
            (p) =>
              p.id !== disconnectedId &&
              p.online &&
              !p.eliminated &&
              p.cash > 0
          );

          if (
            room.state.stakesMode === 'money' &&
            room.state.phase === 'PHASE_1_SET_BANK' &&
            !room.state.bankPotLocked &&
            room.state.bankerId === disconnectedId &&
            hasConnectedReplacement
          ) {
            clearDisconnectGraceTimer(room);
            room.disconnectGracePlayerId = disconnectedId;
            room.disconnectGraceTimer = setTimeout(() => {
              const currentRoom = rooms.get(roomCode);
              if (!currentRoom) return;
              currentRoom.disconnectGraceTimer = null;
              currentRoom.disconnectGracePlayerId = null;

              const bankerStillOffline = currentRoom.state.players.some(
                (p) => p.id === disconnectedId && !p.online
              );
              if (
                bankerStillOffline &&
                currentRoom.state.stakesMode === 'money' &&
                currentRoom.state.phase === 'PHASE_1_SET_BANK' &&
                !currentRoom.state.bankPotLocked &&
                currentRoom.state.bankerId === disconnectedId
              ) {
                currentRoom.state = handleBankTimeoutAction(
                  currentRoom.state,
                  'disconnect'
                );
                syncRoomState(roomCode);
              }
            }, 8000);
          }

          syncRoomState(roomCode);
        }
      }
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`456 Live server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start 456 Live server:', err);
  process.exit(1);
});
