import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  clampStartingCash,
  createInitialTableState,
  markRollStarted,
  passBankAction,
  prepareRollEvent,
  resetMatchForRematch,
  resolveActiveRoll,
  setBankPotAction,
  skipChallengerTurnAction,
  startNextRoundState,
  unlockBankPotAction,
} from './src/shared/ceeLoEngine.ts';
import type { StakesMode, TableState } from './src/shared/ceeLoEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RoomRecord {
  state: TableState;
  clients: Map<string, Set<WebSocket>>;
  rollTimer: ReturnType<typeof setTimeout> | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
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

function scheduleChallengerTurnTimer(roomCode: string) {
  const room = rooms.get(roomCode);
  if (!room) return;
  clearTurnTimer(room);

  const { phase, turnExpiresAt, activeTurnPlayerId, activeRoll } = room.state;
  if (
    phase !== 'challengers_roll' ||
    !activeTurnPlayerId ||
    !turnExpiresAt ||
    activeRoll
  ) {
    return;
  }

  const delayMs = Math.max(50, turnExpiresAt - Date.now());
  room.turnTimer = setTimeout(() => {
    const currentRoom = rooms.get(roomCode);
    if (!currentRoom) return;
    currentRoom.turnTimer = null;
    if (
      currentRoom.state.phase !== 'challengers_roll' ||
      currentRoom.state.activeRoll
    ) {
      return;
    }

    currentRoom.state = skipChallengerTurnAction(currentRoom.state);
    syncRoomState(roomCode);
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
  scheduleChallengerTurnTimer(roomCode);
}

// Cleanup inactive rooms older than 6 hours
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.updatedAt < cutoff) {
      if (room.rollTimer) clearTimeout(room.rollTimer);
      clearTurnTimer(room);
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

          room.state = {
            ...room.state,
            players: [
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
                roundResult: joinedEliminated ? 'eliminated' : 'waiting',
                roundDelta: 0,
                isNextBanker: false,
                unmatchedCount: 0,
              },
            ],
          };

          if (room.state.phase === 'banker_roll' && !room.state.bankerHasRolled) {
            room.state = {
              ...room.state,
              turnQueue: room.state.players
                .filter((p) => p.id !== room.state.bankerId && !p.eliminated)
                .map((p) => p.id),
            };
          }
        } else {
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

      if (type === 'SET_BANK_POT') {
        if (room.state.bankerId !== boundClientId) return;
        const amount = Number(msg.amount);
        if (!Number.isFinite(amount)) return;
        room.state = setBankPotAction(room.state, amount);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'UNLOCK_BANK_POT') {
        if (room.state.bankerId !== boundClientId) return;
        room.state = unlockBankPotAction(room.state);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'ROLL_DICE') {
        if (room.state.activeTurnPlayerId !== boundClientId) return;
        const betAmount =
          typeof msg.betAmount === 'number' ? msg.betAmount : undefined;
        const rollEvent = prepareRollEvent(room.state, boundClientId, betAmount);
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
        room.state = passBankAction(room.state);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'PASS_CHALLENGER') {
        if (room.state.bankerId !== boundClientId) return;
        if (room.state.phase !== 'challengers_roll' || room.state.activeRoll) return;
        const expiresAt = room.state.turnExpiresAt;
        if (!expiresAt || Date.now() < expiresAt - 250) return;
        clearTurnTimer(room);
        room.state = skipChallengerTurnAction(room.state);
        syncRoomState(boundRoomCode);
        return;
      }

      if (type === 'NEXT_ROUND') {
        if (room.state.phase !== 'round_summary') return;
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
        clearTurnTimer(room);
        room.state = resetMatchForRematch(room.state);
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
      const room = rooms.get(boundRoomCode);
      if (!room) return;

      const set = room.clients.get(boundClientId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          room.clients.delete(boundClientId);
          room.state = {
            ...room.state,
            players: room.state.players.map((p) =>
              p.id === boundClientId ? { ...p, online: false } : p
            ),
          };
          syncRoomState(boundRoomCode);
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
