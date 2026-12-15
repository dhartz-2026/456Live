export type DiceTriplet = [number, number, number];

export type OutcomeKind = '456' | 'trips' | '123' | 'point' | 'unmatched';

export type StakesMode = 'fun' | 'money';

export interface DiceOutcome {
  kind: OutcomeKind;
  point: number | null;
  tripValue: number | null;
  label: string;
  shortLabel: string;
  isCelebration: boolean;
  isAutoWin: boolean;
  isAutoLoss: boolean;
}

export type RoundResultStatus =
  | 'waiting'
  | 'bet_placed'
  | 'sitting_out'
  | 'bank_tapped'
  | 'rolling'
  | 'unmatched'
  | 'bank_set'
  | 'won'
  | 'lost'
  | 'push'
  | 'busted'
  | 'next_banker'
  | 'skipped'
  | 'eliminated';

export type GiftId = 'clover' | 'ice' | 'cash' | 'tomato' | 'crown';

export interface GiftCatalogItem {
  id: GiftId;
  emoji: string;
  name: string;
  tagline: string;
}

export const GIFT_CATALOG: GiftCatalogItem[] = [
  { id: 'clover', emoji: '🍀', name: 'Four-Leaf Clover', tagline: 'Good luck!' },
  { id: 'ice', emoji: '🧊', name: 'Ice Cube', tagline: 'Freezing your dice!' },
  { id: 'cash', emoji: '💸', name: 'Cash Shower', tagline: 'Make it rain!' },
  { id: 'tomato', emoji: '🍅', name: 'Tomato Splatter', tagline: 'Brick roll!' },
  { id: 'crown', emoji: '👑', name: 'Mini Crown', tagline: 'Respect the Bank' },
];

export const TRASH_TALK_CHIPS: string[] = [
  'Tap the bank! 💰',
  'Cold dice 🧊',
  '4-5-6 incoming 🔥',
  'Pass the bank!',
  'Easy money 💸',
];

export type ChatMessageKind = 'player' | 'system' | 'gift';

export interface ChatMessage {
  id: string;
  kind: ChatMessageKind;
  senderId?: string;
  senderName: string;
  senderIsBanker?: boolean;
  text: string;
  timestamp: number;
  gift?: {
    giftId: GiftId;
    emoji: string;
    name: string;
    tagline: string;
    targetId: string;
    targetName: string;
  };
}

export interface ActiveGiftEvent {
  id: string;
  giftId: GiftId;
  emoji: string;
  name: string;
  tagline: string;
  senderId: string;
  senderName: string;
  targetId: string;
  targetName: string;
  timestamp: number;
}

export interface PlayerState {
  id: string;
  name: string;
  cash: number; // Personal reserve cash outside the Bank Pot (Money mode)
  eliminated: boolean; // True when total wealth (cash + bankPot if Banker) === $0 in Money mode
  cashLossRollId: string | null; // Triggers red shake animation on loss
  lastCashDelta: number; // Net $ change on most recent roll
  currentBet: number; // Challenger's locked bet for the current round
  online: boolean;
  isHost: boolean;
  dice: DiceTriplet | null;
  outcome: DiceOutcome | null;
  roundResult: RoundResultStatus;
  roundDelta: number; // Net $ change accumulated in current round
  isNextBanker: boolean;
  unmatchedCount: number;
}

export type GamePhase =
  | 'PHASE_1_SET_BANK'
  | 'PHASE_2_CLOCKWISE_BETTING'
  | 'PHASE_3_ROLLING'
  | 'round_summary'
  | 'match_over';

export interface CelebrationCallout {
  id: string;
  playerId: string;
  playerName: string;
  kind: '456' | 'trips';
  message: string;
  dice: DiceTriplet;
  timestamp: number;
}

export interface ActiveRollEvent {
  rollId: string;
  playerId: string;
  seatIndex: number;
  totalSeats: number;
  betAmount: number;
  dice: DiceTriplet;
  outcome: DiceOutcome;
  seed: number;
  startedAt: number;
  durationMs: number;
}

export interface TableState {
  roomCode: string | null;
  mode: 'local' | 'live';
  stakesMode: StakesMode;
  startingCash: number; // $10 to $100 in $5 steps
  bankPot: number; // Active money locked in The Bank Pot
  uncoveredBankRemaining: number; // Remaining Bank Pot available for Challengers to cover
  bankPotLocked: boolean; // True once Banker locks the pot for the round
  bankTapped: boolean; // True when uncoveredBankRemaining hits $0 during betting
  maxPlayers: number | null; // null = unlimited
  roundNumber: number;
  phase: GamePhase;
  players: PlayerState[];
  bankerId: string;
  bankerHasRolled: boolean;
  bankerPoint: number | null;
  bankerTrips: number | null;
  bettingQueue: string[]; // Clockwise challenger IDs during PHASE_2_CLOCKWISE_BETTING
  turnQueue: string[]; // Challenger IDs rolling in PHASE_3_ROLLING
  activeTurnPlayerId: string | null;
  nextBankerLocked: boolean;
  nextBankerId: string | null;
  turnExpiresAt: number | null;
  activeRoll: ActiveRollEvent | null;
  lastUnmatchedNotice: {
    rollId: string;
    playerId: string;
    playerName: string;
    dice: DiceTriplet;
    resolvedAt: number;
  } | null;
  lastSkippedNotice: {
    playerId: string;
    playerName: string;
    reason: 'bet_timeout' | 'roll_timeout';
    timestamp: number;
  } | null;
  lastCelebration: CelebrationCallout | null;
  roundSummaryText: string | null;
  matchWinnerId: string | null;
  chatMessages: ChatMessage[];
}

export const TURN_TIMEOUT_MS = 15_000;
export const BANK_SET_TIMEOUT_MS = 60_000;
export const MAX_CHAT_MESSAGES = 80;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function appendSystemChat(
  messages: ChatMessage[],
  text: string
): ChatMessage[] {
  const entry: ChatMessage = {
    id: makeId('sys'),
    kind: 'system',
    senderName: 'Dealer',
    text,
    timestamp: Date.now(),
  };
  const next = [...messages, entry];
  return next.length > MAX_CHAT_MESSAGES
    ? next.slice(next.length - MAX_CHAT_MESSAGES)
    : next;
}

export function createPlayerChatMessage(params: {
  senderId: string;
  senderName: string;
  senderIsBanker: boolean;
  text: string;
}): ChatMessage {
  return {
    id: makeId('msg'),
    kind: 'player',
    senderId: params.senderId,
    senderName: params.senderName,
    senderIsBanker: params.senderIsBanker,
    text: params.text.trim().slice(0, 220),
    timestamp: Date.now(),
  };
}

export function createGiftExchange(params: {
  senderId: string;
  senderName: string;
  senderIsBanker: boolean;
  targetId: string;
  targetName: string;
  giftId: GiftId;
}): { giftEvent: ActiveGiftEvent; chatMessage: ChatMessage } | null {
  const item = GIFT_CATALOG.find((g) => g.id === params.giftId);
  if (!item) return null;

  const now = Date.now();
  const id = makeId('gift');
  const giftEvent: ActiveGiftEvent = {
    id,
    giftId: item.id,
    emoji: item.emoji,
    name: item.name,
    tagline: item.tagline,
    senderId: params.senderId,
    senderName: params.senderName,
    targetId: params.targetId,
    targetName: params.targetName,
    timestamp: now,
  };

  const chatMessage: ChatMessage = {
    id: `${id}-chat`,
    kind: 'gift',
    senderId: params.senderId,
    senderName: params.senderName,
    senderIsBanker: params.senderIsBanker,
    text: `🎁 ${params.senderName} sent ${item.name} ${item.emoji} to ${params.targetName} — "${item.tagline}"`,
    timestamp: now,
    gift: {
      giftId: item.id,
      emoji: item.emoji,
      name: item.name,
      tagline: item.tagline,
      targetId: params.targetId,
      targetName: params.targetName,
    },
  };

  return { giftEvent, chatMessage };
}

export function appendChatMessageToState(
  state: TableState,
  msg: ChatMessage
): TableState {
  const next = [...state.chatMessages, msg];
  return {
    ...state,
    chatMessages:
      next.length > MAX_CHAT_MESSAGES
        ? next.slice(next.length - MAX_CHAT_MESSAGES)
        : next,
  };
}

export function evaluateDice(dice: DiceTriplet): DiceOutcome {
  const sorted = [...dice].sort((a, b) => a - b) as DiceTriplet;
  const [a, b, c] = sorted;

  // 4-5-6: Trumps All (only automatic round-ending sweep for Banker)
  if (a === 4 && b === 5 && c === 6) {
    return {
      kind: '456',
      point: null,
      tripValue: null,
      label: '4-5-6!',
      shortLabel: '4-5-6',
      isCelebration: true,
      isAutoWin: true,
      isAutoLoss: false,
    };
  }

  // Trips ("All the Boys"): Top-tier playable hand (6-6-6 > ... > 1-1-1)
  if (a === b && b === c) {
    return {
      kind: 'trips',
      point: null,
      tripValue: a,
      label: `All the Boys (${a}-${a}-${a})`,
      shortLabel: `Trips ${a}s`,
      isCelebration: true,
      isAutoWin: false,
      isAutoLoss: false,
    };
  }

  // 1-2-3 automatic bust/loss
  if (a === 1 && b === 2 && c === 3) {
    return {
      kind: '123',
      point: null,
      tripValue: null,
      label: '1-2-3 Bust',
      shortLabel: '1-2-3',
      isCelebration: false,
      isAutoWin: false,
      isAutoLoss: true,
    };
  }

  // Pair + odd die = Point (2..6 playable, 1 = instant bust)
  if (a === b && b !== c) {
    return {
      kind: 'point',
      point: c,
      tripValue: null,
      label: `Point ${c}`,
      shortLabel: `Pt ${c}`,
      isCelebration: false,
      isAutoWin: false,
      isAutoLoss: c === 1,
    };
  }

  if (b === c && a !== b) {
    return {
      kind: 'point',
      point: a,
      tripValue: null,
      label: `Point ${a}`,
      shortLabel: `Pt ${a}`,
      isCelebration: false,
      isAutoWin: false,
      isAutoLoss: a === 1,
    };
  }

  return {
    kind: 'unmatched',
    point: null,
    tripValue: null,
    label: 'No Point',
    shortLabel: 'No Point',
    isCelebration: false,
    isAutoWin: false,
    isAutoLoss: false,
  };
}

/**
 * Pure uniform independent 1-6 roll for each of the 3 dice.
 */
export function rollSingleTriplet(): DiceTriplet {
  return [
    Math.floor(Math.random() * 6) + 1,
    Math.floor(Math.random() * 6) + 1,
    Math.floor(Math.random() * 6) + 1,
  ];
}

export function clampStartingCash(raw: number): number {
  const rounded = Math.round((raw || 50) / 5) * 5;
  return Math.max(10, Math.min(100, rounded));
}

export function getPlayerTotalWealth(
  player: PlayerState,
  bankerId: string,
  bankPot: number
): number {
  return player.cash + (player.id === bankerId ? bankPot : 0);
}

export function getSurvivingPlayers(players: PlayerState[]): PlayerState[] {
  return players.filter((p) => !p.eliminated);
}

export function buildChallengerQueue(
  players: PlayerState[],
  bankerId: string
): string[] {
  const bankerIdx = players.findIndex((p) => p.id === bankerId);
  if (bankerIdx === -1) return [];
  const queue: string[] = [];
  for (let offset = 1; offset < players.length; offset++) {
    const p = players[(bankerIdx + offset) % players.length];
    if (!p.eliminated && p.online) {
      queue.push(p.id);
    }
  }
  if (queue.length === 0) {
    for (let offset = 1; offset < players.length; offset++) {
      const p = players[(bankerIdx + offset) % players.length];
      if (!p.eliminated) {
        queue.push(p.id);
      }
    }
  }
  return queue;
}

export function getNextPlayerIdInRotation(
  players: PlayerState[],
  currentId: string,
  requirePositiveCash = false
): string {
  if (players.length === 0) return currentId;
  const idx = players.findIndex((p) => p.id === currentId);
  const eligible = (p: PlayerState) =>
    !p.eliminated && (!requirePositiveCash || p.cash > 0);

  if (idx === -1) {
    return (
      players.find((p) => eligible(p) && p.online)?.id ??
      players.find(eligible)?.id ??
      players[0].id
    );
  }
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(idx + offset) % players.length];
    if (eligible(candidate) && candidate.online) return candidate.id;
  }
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(idx + offset) % players.length];
    if (eligible(candidate)) return candidate.id;
  }
  return players[(idx + 1) % players.length].id;
}

export function createInitialTableState(params: {
  roomCode: string | null;
  mode: 'local' | 'live';
  stakesMode: StakesMode;
  startingCash: number;
  maxPlayers: number | null;
  playerNames: string[];
  playerIds?: string[];
}): TableState {
  const clampedCash = clampStartingCash(params.startingCash);
  const initialCash = params.stakesMode === 'money' ? clampedCash : 0;

  const players: PlayerState[] = params.playerNames.map((name, idx) => ({
    id: params.playerIds?.[idx] ?? `p-${idx + 1}`,
    name: name.trim() || `Player ${idx + 1}`,
    cash: initialCash,
    eliminated: false,
    cashLossRollId: null,
    lastCashDelta: 0,
    currentBet: 0,
    online: true,
    isHost: idx === 0,
    dice: null,
    outcome: null,
    roundResult: 'waiting',
    roundDelta: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  const bankerId = players[0]?.id ?? '';
  const bankerName = players[0]?.name ?? 'Player 1';
  const challengerQueue = buildChallengerQueue(players, bankerId);
  const isMoney = params.stakesMode === 'money';
  const startTimer =
    isMoney && players.length >= 2 ? Date.now() + BANK_SET_TIMEOUT_MS : null;

  const welcomeChat = appendSystemChat(
    [],
    isMoney
      ? `🎲 Table opened ($${clampedCash} buy-in). ${bankerName} has the Bank!`
      : `🎲 Casual table opened! ${bankerName} rolls first as Banker.`
  );

  return {
    roomCode: params.roomCode,
    mode: params.mode,
    stakesMode: params.stakesMode,
    startingCash: clampedCash,
    bankPot: 0,
    uncoveredBankRemaining: 0,
    bankPotLocked: !isMoney,
    bankTapped: false,
    maxPlayers: params.maxPlayers,
    roundNumber: 1,
    phase: isMoney ? 'PHASE_1_SET_BANK' : 'PHASE_3_ROLLING',
    players,
    bankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    bettingQueue: isMoney ? challengerQueue : [],
    turnQueue: isMoney ? [] : challengerQueue,
    activeTurnPlayerId: bankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: startTimer,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
    chatMessages: welcomeChat,
  };
}

/**
 * PHASE_1_SET_BANK: Banker puts $1 up to their total available wealth (cash + existing bankPot)
 * into The Bank Pot, then advances strictly to PHASE_2_CLOCKWISE_BETTING.
 */
export function lockBankPotAction(
  state: TableState,
  desiredPotAmount: number
): TableState {
  if (state.stakesMode !== 'money') return state;
  if (state.phase !== 'PHASE_1_SET_BANK' || state.activeRoll) return state;
  if (getSurvivingPlayers(state.players).length < 2) return state;

  const banker = state.players.find((p) => p.id === state.bankerId);
  if (!banker || banker.eliminated) return state;

  const totalBankerWealth = banker.cash + state.bankPot;
  if (totalBankerWealth < 1) return state;

  const clampedPot = Math.max(
    1,
    Math.min(totalBankerWealth, Math.round(desiredPotAmount))
  );
  const nextReserve = totalBankerWealth - clampedPot;

  const updatedPlayers = state.players.map((p) =>
    p.id === state.bankerId
      ? { ...p, cash: nextReserve, roundResult: 'waiting' as RoundResultStatus }
      : {
          ...p,
          currentBet: 0,
          roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
        }
  );

  const bettingQueue = buildChallengerQueue(updatedPlayers, state.bankerId).filter(
    (id) => {
      const p = updatedPlayers.find((pl) => pl.id === id);
      return Boolean(p && !p.eliminated && p.cash > 0);
    }
  );

  if (bettingQueue.length === 0) return state;

  const firstChallengerId = bettingQueue[0];
  const chatMessages = appendSystemChat(
    state.chatMessages,
    `💰 ${banker.name} put $${clampedPot} in the Bank (Uncovered: $${clampedPot})`
  );

  return {
    ...state,
    phase: 'PHASE_2_CLOCKWISE_BETTING',
    bankPot: clampedPot,
    uncoveredBankRemaining: clampedPot,
    bankPotLocked: true,
    bankTapped: false,
    players: updatedPlayers,
    bettingQueue,
    turnQueue: [],
    activeTurnPlayerId: firstChallengerId,
    turnExpiresAt: Date.now() + TURN_TIMEOUT_MS,
    lastSkippedNotice: null,
    chatMessages,
  };
}

/**
 * PHASE_1_SET_BANK 60s Timeout or 8s Disconnect Handler:
 * Always passes the Bank clockwise to the next active non-eliminated player with cash > 0,
 * returning any existing pot to the outgoing Banker and starting a fresh 60s timer.
 */
export function handleBankTimeoutAction(
  state: TableState,
  reason: 'timeout' | 'disconnect' = 'timeout'
): TableState {
  if (state.stakesMode !== 'money' || state.phase !== 'PHASE_1_SET_BANK') {
    return state;
  }
  return passBankAction(state, reason);
}

/**
 * Pass the Bank before rolling (in PHASE_1_SET_BANK in Money mode, or before rolling in Fun mode).
 * Returns any leftover Bank Pot back into the outgoing Banker's personal cash reserve.
 */
export function passBankAction(
  state: TableState,
  reason: 'manual' | 'timeout' | 'disconnect' = 'manual'
): TableState {
  const allowedInMoney =
    state.stakesMode === 'money' && state.phase === 'PHASE_1_SET_BANK';
  const allowedInFun =
    state.stakesMode === 'fun' &&
    state.phase === 'PHASE_3_ROLLING' &&
    !state.bankerHasRolled;

  if (!allowedInMoney && !allowedInFun) {
    return state;
  }

  const survivors = getSurvivingPlayers(state.players);
  if (survivors.length < 2) return state;

  const isMoney = state.stakesMode === 'money';
  const outgoingBanker = state.players.find((p) => p.id === state.bankerId);
  const returnedPot = isMoney ? state.bankPot : 0;

  // Compute players with pot returned so cash > 0 eligibility reflects actual cash
  const playersWithReturnedPot = state.players.map((p) => ({
    ...p,
    cash: p.id === state.bankerId ? p.cash + returnedPot : p.cash,
  }));

  const nextBankerId = getNextPlayerIdInRotation(
    playersWithReturnedPot,
    state.bankerId,
    isMoney
  );
  const nextBanker = playersWithReturnedPot.find((p) => p.id === nextBankerId);

  const nextPlayers = playersWithReturnedPot.map((p) => ({
    ...p,
    dice: null,
    outcome: null,
    roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
    roundDelta: 0,
    currentBet: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  const challengerQueue = buildChallengerQueue(nextPlayers, nextBankerId);

  const note =
    reason === 'timeout'
      ? `⏱️ ${outgoingBanker?.name ?? 'Banker'} timed out — Bank automatically passed to ${
          nextBanker?.name ?? 'next player'
        }!`
      : reason === 'disconnect'
      ? `⏱️ ${outgoingBanker?.name ?? 'Banker'} disconnected — Bank automatically passed to ${
          nextBanker?.name ?? 'next player'
        }!`
      : `👑 ${outgoingBanker?.name ?? 'Banker'} passed the Bank to ${
          nextBanker?.name ?? 'next player'
        }`;

  return {
    ...state,
    phase: isMoney ? 'PHASE_1_SET_BANK' : 'PHASE_3_ROLLING',
    bankPot: 0,
    uncoveredBankRemaining: 0,
    bankPotLocked: !isMoney,
    bankTapped: false,
    players: nextPlayers,
    bankerId: nextBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    bettingQueue: isMoney ? challengerQueue : [],
    turnQueue: isMoney ? [] : challengerQueue,
    activeTurnPlayerId: nextBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: isMoney
      ? nextPlayers.length >= 2
        ? Date.now() + BANK_SET_TIMEOUT_MS
        : null
      : null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    roundSummaryText: null,
    chatMessages: appendSystemChat(state.chatMessages, note),
  };
}

function advanceOrStartRollingAfterBetStep(
  state: TableState,
  updatedPlayers: PlayerState[],
  currentPlayerId: string,
  nextUncovered: number,
  chatMessages: ChatMessage[],
  lastSkippedNotice: TableState['lastSkippedNotice']
): TableState {
  // Bank Is Tapped Cutoff! Lock out remaining Challengers and immediately start PHASE_3_ROLLING
  if (nextUncovered <= 0) {
    const currentIdx = state.bettingQueue.indexOf(currentPlayerId);
    const laterIds = new Set(
      currentIdx !== -1 ? state.bettingQueue.slice(currentIdx + 1) : []
    );

    const tappedPlayers = updatedPlayers.map((p) => {
      if (laterIds.has(p.id) && !p.eliminated && p.currentBet === 0) {
        return { ...p, roundResult: 'bank_tapped' as RoundResultStatus };
      }
      return p;
    });

    const rollingQueue = state.bettingQueue.filter((id) => {
      const p = tappedPlayers.find((pl) => pl.id === id);
      return Boolean(p && !p.eliminated && p.currentBet > 0);
    });

    const tappedChat = appendSystemChat(
      chatMessages,
      `🔒 Bank is Tapped! ($${state.bankPot} Covered) — Banker rolls now!`
    );

    return {
      ...state,
      phase: 'PHASE_3_ROLLING',
      players: tappedPlayers,
      uncoveredBankRemaining: 0,
      bankTapped: true,
      turnQueue: rollingQueue,
      activeTurnPlayerId: state.bankerId,
      turnExpiresAt: null,
      lastSkippedNotice,
      chatMessages: tappedChat,
    };
  }

  // Find next clockwise Challenger in bettingQueue who has cash > 0
  const currentIdx = state.bettingQueue.indexOf(currentPlayerId);
  let nextBetPlayerId: string | null = null;
  if (currentIdx !== -1) {
    for (let i = currentIdx + 1; i < state.bettingQueue.length; i++) {
      const candidateId = state.bettingQueue[i];
      const candidate = updatedPlayers.find((p) => p.id === candidateId);
      if (candidate && !candidate.eliminated && candidate.cash > 0) {
        nextBetPlayerId = candidateId;
        break;
      }
    }
  }

  if (nextBetPlayerId) {
    return {
      ...state,
      players: updatedPlayers,
      uncoveredBankRemaining: nextUncovered,
      activeTurnPlayerId: nextBetPlayerId,
      turnExpiresAt: Date.now() + TURN_TIMEOUT_MS,
      lastSkippedNotice,
      chatMessages,
    };
  }

  // Clockwise betting finished around the table
  const rollingQueue = state.bettingQueue.filter((id) => {
    const p = updatedPlayers.find((pl) => pl.id === id);
    return Boolean(p && !p.eliminated && p.currentBet > 0);
  });

  // Edge case: Everyone sat out with $0 bet
  if (rollingQueue.length === 0) {
    const banker = updatedPlayers.find((p) => p.id === state.bankerId);
    const noActionChat = appendSystemChat(
      chatMessages,
      `⏸️ All Challengers sat out — ${banker?.name ?? 'Banker'} keeps the $${state.bankPot} Bank Pot.`
    );
    return {
      ...state,
      phase: 'round_summary',
      players: updatedPlayers,
      uncoveredBankRemaining: nextUncovered,
      turnQueue: [],
      activeTurnPlayerId: null,
      turnExpiresAt: null,
      nextBankerLocked: false,
      nextBankerId: state.bankerId,
      lastSkippedNotice,
      roundSummaryText: `All Challengers sat out — no bets placed. ${banker?.name ?? 'Banker'} keeps the Bank ($${state.bankPot}).`,
      chatMessages: noActionChat,
    };
  }

  const readyChat = appendSystemChat(
    chatMessages,
    `🎲 Betting closed ($${state.bankPot - nextUncovered} covered, $${nextUncovered} uncovered) — ${
      updatedPlayers.find((p) => p.id === state.bankerId)?.name ?? 'Banker'
    } rolls now!`
  );

  return {
    ...state,
    phase: 'PHASE_3_ROLLING',
    players: updatedPlayers,
    uncoveredBankRemaining: nextUncovered,
    turnQueue: rollingQueue,
    activeTurnPlayerId: state.bankerId,
    turnExpiresAt: null,
    lastSkippedNotice,
    chatMessages: readyChat,
  };
}

/**
 * PHASE_2_CLOCKWISE_BETTING: Active Challenger places an individual bet from $1
 * up to min(challenger.cash, uncoveredBankRemaining).
 */
export function placeChallengerBetAction(
  state: TableState,
  playerId: string,
  requestedBet: number
): TableState {
  if (state.stakesMode !== 'money') return state;
  if (state.phase !== 'PHASE_2_CLOCKWISE_BETTING') return state;
  if (state.activeTurnPlayerId !== playerId) return state;
  if (state.uncoveredBankRemaining < 1) return state;

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.eliminated || player.cash < 1) return state;

  const maxBet = Math.min(player.cash, state.uncoveredBankRemaining);
  const clampedBet = Math.max(
    1,
    Math.min(maxBet, Math.round(requestedBet || 1))
  );
  const nextUncovered = Math.max(0, state.uncoveredBankRemaining - clampedBet);

  const updatedPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          currentBet: clampedBet,
          roundResult: 'bet_placed' as RoundResultStatus,
        }
      : p
  );

  const betMsg =
    nextUncovered > 0
      ? `💵 ${player.name} bet $${clampedBet} ($${nextUncovered} left in Bank)`
      : `💵 ${player.name} bet $${clampedBet} — Tapping the Bank!`;

  const nextChat = appendSystemChat(state.chatMessages, betMsg);

  return advanceOrStartRollingAfterBetStep(
    state,
    updatedPlayers,
    playerId,
    nextUncovered,
    nextChat,
    state.lastSkippedNotice
  );
}

/**
 * PHASE_2_CLOCKWISE_BETTING: Active Challenger chooses "Sit Out Round" or expires on 15s timer.
 */
export function sitOutRoundAction(
  state: TableState,
  playerId: string,
  timedOut = false
): TableState {
  if (state.stakesMode !== 'money') return state;
  if (state.phase !== 'PHASE_2_CLOCKWISE_BETTING') return state;
  if (state.activeTurnPlayerId !== playerId) return state;

  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;

  const updatedPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          currentBet: 0,
          roundResult: 'sitting_out' as RoundResultStatus,
        }
      : p
  );

  const nextChat = appendSystemChat(
    state.chatMessages,
    timedOut
      ? `⏱️ ${player.name} ran out of time (15s) — Sitting Out this round`
      : `⏸️ ${player.name} is Sitting Out this round`
  );

  const nextSkippedNotice = timedOut
    ? {
        playerId,
        playerName: player.name,
        reason: 'bet_timeout' as const,
        timestamp: Date.now(),
      }
    : state.lastSkippedNotice;

  return advanceOrStartRollingAfterBetStep(
    state,
    updatedPlayers,
    playerId,
    state.uncoveredBankRemaining,
    nextChat,
    nextSkippedNotice
  );
}

export function prepareRollEvent(
  state: TableState,
  playerId: string
): ActiveRollEvent | null {
  if (state.activeRoll) return null;
  if (state.phase !== 'PHASE_3_ROLLING') return null;
  if (state.activeTurnPlayerId !== playerId) return null;
  if (getSurvivingPlayers(state.players).length < 2) return null;

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.eliminated) return null;

  let betAmount = 0;
  if (state.stakesMode === 'money') {
    if (playerId === state.bankerId && !state.bankerHasRolled) {
      if (!state.bankPotLocked || state.bankPot < 1) return null;
      betAmount = state.bankPot;
    } else {
      if (player.currentBet < 1) return null;
      betAmount = player.currentBet;
    }
  }

  const seatIndex = Math.max(
    0,
    state.players.findIndex((p) => p.id === playerId)
  );
  const dice = rollSingleTriplet();
  const outcome = evaluateDice(dice);

  return {
    rollId: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playerId,
    seatIndex,
    totalSeats: Math.max(1, state.players.length),
    betAmount,
    dice,
    outcome,
    seed: Math.floor(Math.random() * 1_000_000_000),
    startedAt: Date.now(),
    durationMs: 1950,
  };
}

export function markRollStarted(state: TableState, roll: ActiveRollEvent): TableState {
  const isBankerThrow =
    state.phase === 'PHASE_3_ROLLING' &&
    !state.bankerHasRolled &&
    roll.playerId === state.bankerId;

  return {
    ...state,
    bankerHasRolled: isBankerThrow ? true : state.bankerHasRolled,
    activeRoll: roll,
    turnExpiresAt: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    players: state.players.map((p) =>
      p.id === roll.playerId
        ? {
            ...p,
            roundResult: 'rolling',
          }
        : p
    ),
  };
}

function checkForMoneyChampion(
  state: TableState,
  updatedPlayers: PlayerState[],
  nextBankPot: number,
  lastCelebration: CelebrationCallout | null,
  chatMessages: ChatMessage[],
  fallbackSummary: string
): TableState | null {
  if (state.stakesMode !== 'money') return null;

  const survivors = getSurvivingPlayers(updatedPlayers);
  if (survivors.length === 1) {
    const champ = survivors[0];
    const settledPlayers = updatedPlayers.map((p) =>
      p.id === champ.id && champ.id === state.bankerId
        ? { ...p, cash: p.cash + nextBankPot }
        : p
    );
    const finalChamp = settledPlayers.find((p) => p.id === champ.id) ?? champ;
    const summary = `🏆 ${finalChamp.name} swept the entire table and wins with 💰 $${finalChamp.cash}!`;

    return {
      ...state,
      players: settledPlayers,
      bankPot: 0,
      uncoveredBankRemaining: 0,
      phase: 'match_over',
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration,
      matchWinnerId: finalChamp.id,
      roundSummaryText: summary,
      chatMessages: appendSystemChat(chatMessages, summary),
    };
  }

  if (survivors.length === 0) {
    return {
      ...state,
      players: updatedPlayers,
      bankPot: nextBankPot,
      uncoveredBankRemaining: nextBankPot,
      phase: 'match_over',
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration,
      matchWinnerId: state.bankerId,
      roundSummaryText: fallbackSummary,
      chatMessages,
    };
  }

  return null;
}

export function resolveActiveRoll(state: TableState): TableState {
  const roll = state.activeRoll;
  if (!roll) return state;

  const { rollId, playerId, dice, outcome } = roll;
  const activePlayer = state.players.find((p) => p.id === playerId);
  if (!activePlayer) return { ...state, activeRoll: null };

  const isBankerRolling =
    playerId === state.bankerId &&
    state.bankerPoint === null &&
    state.bankerTrips === null;

  // UNMATCHED ROLL: keep turn on active player & show "No Point ([...]) — Roll Again!"
  if (outcome.kind === 'unmatched') {
    const updatedPlayers = state.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            dice,
            outcome,
            unmatchedCount: p.unmatchedCount + 1,
            roundResult: 'unmatched' as RoundResultStatus,
          }
        : p
    );

    return {
      ...state,
      players: updatedPlayers,
      activeRoll: null,
      turnExpiresAt: !isBankerRolling ? Date.now() + TURN_TIMEOUT_MS : null,
      lastUnmatchedNotice: {
        rollId,
        playerId,
        playerName: activePlayer.name,
        dice,
        resolvedAt: Date.now(),
      },
    };
  }

  const isMoneyMode = state.stakesMode === 'money';
  let nextChat = state.chatMessages;

  let nextCelebration: CelebrationCallout | null = state.lastCelebration;
  if (outcome.isCelebration && (outcome.kind === '456' || outcome.kind === 'trips')) {
    const message =
      outcome.kind === '456'
        ? `🔥 ${activePlayer.name} rolled 4-5-6!`
        : `👑 ${activePlayer.name} rolled ALL THE BOYS (${dice[0]}-${dice[1]}-${dice[2]})!`;
    nextCelebration = {
      id: rollId,
      playerId,
      playerName: activePlayer.name,
      kind: outcome.kind,
      message,
      dice,
      timestamp: Date.now(),
    };
    nextChat = appendSystemChat(nextChat, message);
  }

  // STEP 1 OF PHASE_3_ROLLING: BANKER ROLLS FIRST
  if (isBankerRolling) {
    // 4-5-6 is the ONLY automatic round-ending sweep for the Banker
    if (outcome.kind === '456') {
      if (!isMoneyMode) {
        const updatedPlayers = state.players.map((p) => {
          if (p.id === state.bankerId) {
            return {
              ...p,
              dice,
              outcome,
              roundResult: 'won' as RoundResultStatus,
              roundDelta: 0,
            };
          }
          if (p.eliminated) {
            return { ...p, roundResult: 'eliminated' as RoundResultStatus };
          }
          return {
            ...p,
            roundResult: 'lost' as RoundResultStatus,
            roundDelta: 0,
          };
        });

        return {
          ...state,
          players: updatedPlayers,
          phase: 'round_summary',
          activeTurnPlayerId: null,
          activeRoll: null,
          lastUnmatchedNotice: null,
          lastCelebration: nextCelebration,
          nextBankerLocked: true,
          nextBankerId: state.bankerId,
          roundSummaryText: `🔥 ${activePlayer.name} rolled 4-5-6 and swept the table! Bank stays with ${activePlayer.name}.`,
          chatMessages: nextChat,
        };
      }

      // Money Mode 4-5-6 Sweep: Betting Challengers pay their locked bet into the Bank Pot
      let totalCollected = 0;
      const updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId) {
          return p; // handled after computing totalCollected
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        if (p.currentBet <= 0) {
          return { ...p, lastCashDelta: 0, roundDelta: 0 };
        }
        const paid = Math.min(p.cash, p.currentBet);
        totalCollected += paid;
        const nextCash = Math.max(0, p.cash - paid);
        const nowEliminated = nextCash === 0;
        return {
          ...p,
          cash: nextCash,
          eliminated: nowEliminated,
          cashLossRollId: paid > 0 ? rollId : p.cashLossRollId,
          lastCashDelta: -paid,
          roundDelta: -paid,
          roundResult: (nowEliminated ? 'eliminated' : 'lost') as RoundResultStatus,
        };
      });

      const nextBankPot = state.bankPot + totalCollected;
      const finalPlayers = updatedPlayers.map((p) =>
        p.id === state.bankerId
          ? {
              ...p,
              dice,
              outcome,
              lastCashDelta: totalCollected,
              roundDelta: totalCollected,
              roundResult: 'won' as RoundResultStatus,
            }
          : p
      );

      const summary = `${activePlayer.name} rolled 4-5-6 and swept +$${totalCollected} into the Bank Pot ($${nextBankPot} total)!`;
      nextChat = appendSystemChat(
        nextChat,
        `💰 Bank Pot grew to $${nextBankPot}!`
      );

      const matchOver = checkForMoneyChampion(
        state,
        finalPlayers,
        nextBankPot,
        nextCelebration,
        nextChat,
        summary
      );
      if (matchOver) return matchOver;

      return {
        ...state,
        bankPot: nextBankPot,
        uncoveredBankRemaining: nextBankPot,
        players: finalPlayers,
        phase: 'round_summary',
        activeTurnPlayerId: null,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
        nextBankerLocked: true,
        nextBankerId: state.bankerId,
        roundSummaryText: summary,
        chatMessages: nextChat,
      };
    }

    // Banker hits 1-2-3 or Point 1 (Pair + 1) => Lose the bets, KEEP THE BANK if money remains!
    if (
      outcome.kind === '123' ||
      (outcome.kind === 'point' && outcome.point === 1)
    ) {
      nextChat = appendSystemChat(
        nextChat,
        `💀 ${activePlayer.name} busted with ${outcome.label}!`
      );

      if (!isMoneyMode) {
        let updatedPlayers = state.players.map((p) => {
          if (p.id === state.bankerId) {
            return {
              ...p,
              dice,
              outcome,
              roundResult: 'busted' as RoundResultStatus,
              roundDelta: 0,
            };
          }
          return {
            ...p,
            roundResult: 'won' as RoundResultStatus,
            roundDelta: 0,
          };
        });

        const nextBankerId = getNextPlayerIdInRotation(
          updatedPlayers,
          state.bankerId
        );
        updatedPlayers = updatedPlayers.map((p) =>
          p.id === nextBankerId
            ? {
                ...p,
                roundResult: 'next_banker' as RoundResultStatus,
                isNextBanker: true,
              }
            : p
        );
        const nextBankerName =
          updatedPlayers.find((p) => p.id === nextBankerId)?.name ??
          'Next player';

        return {
          ...state,
          players: updatedPlayers,
          phase: 'round_summary',
          activeTurnPlayerId: null,
          activeRoll: null,
          lastUnmatchedNotice: null,
          lastCelebration: nextCelebration,
          nextBankerLocked: true,
          nextBankerId,
          roundSummaryText: `${activePlayer.name} busted with ${outcome.label}! ${nextBankerName} takes the Bank next.`,
          chatMessages: nextChat,
        };
      }

      // Money Mode Point 1 / 1-2-3:
      // Pay each betting Challenger their individual bet from Bank Pot; unbet money stays in Bank Pot!
      let totalPaidOut = 0;
      let remainingPot = state.bankPot;

      let updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId || p.eliminated) {
          return p;
        }
        if (p.currentBet <= 0) {
          return { ...p, lastCashDelta: 0, roundDelta: 0 };
        }
        const payout = Math.min(remainingPot, p.currentBet);
        remainingPot -= payout;
        totalPaidOut += payout;
        return {
          ...p,
          cash: p.cash + payout,
          lastCashDelta: payout,
          roundDelta: payout,
          roundResult: 'won' as RoundResultStatus,
        };
      });

      const bankerAfterCash =
        updatedPlayers.find((p) => p.id === state.bankerId)?.cash ?? 0;
      const bankerTotalWealthLeft = bankerAfterCash + remainingPot;
      const bankerEliminated = bankerTotalWealthLeft <= 0;

      updatedPlayers = updatedPlayers.map((p) => {
        if (p.id === state.bankerId) {
          return {
            ...p,
            dice,
            outcome,
            eliminated: bankerEliminated,
            cashLossRollId: totalPaidOut > 0 ? rollId : p.cashLossRollId,
            lastCashDelta: -totalPaidOut,
            roundDelta: -totalPaidOut,
            roundResult: (bankerEliminated ? 'eliminated' : 'busted') as RoundResultStatus,
          };
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        return p;
      });

      let resolvedNextBankerId = state.bankerId;
      if (bankerEliminated) {
        resolvedNextBankerId = getNextPlayerIdInRotation(
          updatedPlayers,
          state.bankerId
        );
        updatedPlayers = updatedPlayers.map((p) =>
          p.id === resolvedNextBankerId && !p.eliminated
            ? {
                ...p,
                roundResult: 'next_banker' as RoundResultStatus,
                isNextBanker: true,
              }
            : p
        );
      }

      const nextBankerName =
        updatedPlayers.find((p) => p.id === resolvedNextBankerId)?.name ??
        'Next player';

      const summary = bankerEliminated
        ? `💀 ${activePlayer.name} busted (${outcome.label}), paid $${totalPaidOut}, and hit $0 — Out as Bystander! ${nextBankerName} takes the Bank.`
        : remainingPot > 0
        ? `💀 ${activePlayer.name} busted (${outcome.label}) and paid $${totalPaidOut} in bets — $${remainingPot} remains in Bank! ${activePlayer.name} keeps the crown.`
        : `💀 ${activePlayer.name} busted (${outcome.label}) and paid $${totalPaidOut} in bets — ${activePlayer.name} stays Banker with $${bankerAfterCash} reserve!`;

      nextChat = appendSystemChat(
        nextChat,
        bankerEliminated
          ? `💸 ${activePlayer.name} hit $0! ${nextBankerName} takes the Bank.`
          : `👑 ${activePlayer.name} paid $${totalPaidOut} and keeps the Bank ($${remainingPot} pot + $${bankerAfterCash} reserve).`
      );

      const matchOver = checkForMoneyChampion(
        state,
        updatedPlayers,
        remainingPot,
        nextCelebration,
        nextChat,
        summary
      );
      if (matchOver) return matchOver;

      return {
        ...state,
        bankPot: remainingPot,
        uncoveredBankRemaining: remainingPot,
        players: updatedPlayers,
        phase: 'round_summary',
        activeTurnPlayerId: null,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
        nextBankerLocked: bankerEliminated,
        nextBankerId: resolvedNextBankerId,
        roundSummaryText: summary,
        chatMessages: nextChat,
      };
    }

    // Banker rolls Trips (1-1-1 to 6-6-6) or Regular Point (2..6)
    const isTrips = outcome.kind === 'trips' && outcome.tripValue !== null;
    const bankerTrips = isTrips ? outcome.tripValue : null;
    const bankerPoint = !isTrips ? (outcome.point ?? 2) : null;

    if (!isTrips && bankerPoint !== null) {
      nextChat = appendSystemChat(
        nextChat,
        `🎯 ${activePlayer.name} set Target Point: ${bankerPoint}`
      );
    }

    const queue = isMoneyMode
      ? state.turnQueue.filter((id) => {
          const p = state.players.find((pl) => pl.id === id);
          return Boolean(p && !p.eliminated && p.currentBet > 0);
        })
      : buildChallengerQueue(state.players, state.bankerId);

    const updatedPlayers = state.players.map((p) =>
      p.id === state.bankerId
        ? {
            ...p,
            dice,
            outcome,
            roundResult: 'bank_set' as RoundResultStatus,
          }
        : p
    );

    const firstChallengerId = queue[0] ?? null;

    return {
      ...state,
      players: updatedPlayers,
      phase: 'PHASE_3_ROLLING',
      bankerPoint,
      bankerTrips,
      turnQueue: queue,
      activeTurnPlayerId: firstChallengerId,
      turnExpiresAt: firstChallengerId ? Date.now() + TURN_TIMEOUT_MS : null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
      chatMessages: nextChat,
    };
  }

  // STEP 2 OF PHASE_3_ROLLING: BETTING CHALLENGERS ROLL AGAINST BANKER'S HAND
  let challengerWon = false;
  let isPush = false;
  let claimedBank = false;

  let nextBankerLocked = state.nextBankerLocked;
  let nextBankerId = state.nextBankerId;

  if (state.bankerTrips !== null) {
    const bankerTrips = state.bankerTrips;
    if (outcome.kind === '456') {
      challengerWon = true;
      if (!nextBankerLocked) {
        nextBankerLocked = true;
        nextBankerId = playerId;
        claimedBank = true;
      }
    } else if (outcome.kind === 'trips' && outcome.tripValue !== null) {
      if (outcome.tripValue > bankerTrips) {
        challengerWon = true;
        if (!nextBankerLocked) {
          nextBankerLocked = true;
          nextBankerId = playerId;
          claimedBank = true;
        }
      } else if (outcome.tripValue === bankerTrips) {
        isPush = true;
      } else {
        challengerWon = false;
      }
    } else {
      challengerWon = false;
    }
  } else {
    const bankerPoint = state.bankerPoint ?? 2;
    if (outcome.kind === '456' || outcome.kind === 'trips') {
      challengerWon = true;
      if (!nextBankerLocked) {
        nextBankerLocked = true;
        nextBankerId = playerId;
        claimedBank = true;
      }
    } else if (
      outcome.kind === '123' ||
      (outcome.kind === 'point' && outcome.point === 1)
    ) {
      challengerWon = false;
    } else if (outcome.kind === 'point' && outcome.point !== null) {
      if (outcome.point > bankerPoint) {
        challengerWon = true;
      } else if (outcome.point < bankerPoint) {
        challengerWon = false;
      } else {
        isPush = true;
      }
    }
  }

  if (outcome.kind === '123' || (outcome.kind === 'point' && outcome.point === 1)) {
    nextChat = appendSystemChat(
      nextChat,
      `💀 ${activePlayer.name} busted with ${outcome.label}`
    );
  }

  // FUN MODE RESOLUTION (No money, no points, no elimination)
  if (!isMoneyMode) {
    const updatedPlayers = state.players.map((p) => {
      if (p.id === playerId) {
        return {
          ...p,
          dice,
          outcome,
          isNextBanker: claimedBank ? true : p.isNextBanker,
          roundResult: (claimedBank
            ? 'next_banker'
            : challengerWon
            ? 'won'
            : isPush
            ? 'push'
            : 'lost') as RoundResultStatus,
        };
      }
      return p;
    });

    const currentIdxInQueue = state.turnQueue.indexOf(playerId);
    let nextChallengerId: string | null = null;
    if (currentIdxInQueue !== -1) {
      for (let i = currentIdxInQueue + 1; i < state.turnQueue.length; i++) {
        const candidateId = state.turnQueue[i];
        const candidate = updatedPlayers.find((p) => p.id === candidateId);
        if (candidate && !candidate.eliminated) {
          nextChallengerId = candidateId;
          break;
        }
      }
    }

    if (nextChallengerId) {
      return {
        ...state,
        players: updatedPlayers,
        nextBankerLocked,
        nextBankerId,
        activeTurnPlayerId: nextChallengerId,
        turnExpiresAt: Date.now() + TURN_TIMEOUT_MS,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
        chatMessages: nextChat,
      };
    }

    const finalNextBankerId = nextBankerId ?? state.bankerId;
    const finalBankerName =
      updatedPlayers.find((p) => p.id === finalNextBankerId)?.name ?? 'Banker';
    const summaryText =
      finalNextBankerId === state.bankerId
        ? `Round ${state.roundNumber} complete! Nobody claimed the crown — ${finalBankerName} keeps the Bank.`
        : `Round ${state.roundNumber} complete! ${finalBankerName} claimed the Banker crown for next round!`;

    return {
      ...state,
      players: updatedPlayers,
      phase: 'round_summary',
      nextBankerLocked,
      nextBankerId: finalNextBankerId,
      activeTurnPlayerId: null,
      turnExpiresAt: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
      roundSummaryText: summaryText,
      chatMessages: nextChat,
    };
  }

  // MONEY MODE RESOLUTION AGAINST LOCKED BET
  const lockedBet = Math.max(1, activePlayer.currentBet);
  let nextBankPot = state.bankPot;
  let cashChangeForChallenger = 0;

  if (challengerWon) {
    const payout = Math.min(lockedBet, nextBankPot);
    nextBankPot -= payout;
    cashChangeForChallenger = payout;
  } else if (!isPush) {
    const loss = Math.min(lockedBet, activePlayer.cash);
    nextBankPot += loss;
    cashChangeForChallenger = -loss;
  }

  let updatedPlayers = state.players.map((p) => {
    if (p.id === playerId) {
      const nextCash = Math.max(0, p.cash + cashChangeForChallenger);
      const nowEliminated = nextCash === 0;
      const validClaimed = claimedBank && !nowEliminated;
      return {
        ...p,
        cash: nextCash,
        eliminated: nowEliminated,
        cashLossRollId:
          cashChangeForChallenger < 0 ? rollId : p.cashLossRollId,
        lastCashDelta: cashChangeForChallenger,
        roundDelta: p.roundDelta + cashChangeForChallenger,
        dice,
        outcome,
        isNextBanker: validClaimed ? true : p.isNextBanker,
        roundResult: (nowEliminated
          ? 'eliminated'
          : validClaimed
          ? 'next_banker'
          : challengerWon
          ? 'won'
          : isPush
          ? 'push'
          : 'lost') as RoundResultStatus,
      };
    }

    if (p.id === state.bankerId) {
      return {
        ...p,
        lastCashDelta: -cashChangeForChallenger,
        roundDelta: p.roundDelta - cashChangeForChallenger,
      };
    }

    return p;
  });

  if (cashChangeForChallenger > 0) {
    nextChat = appendSystemChat(
      nextChat,
      `💵 ${activePlayer.name} beat the Bank and won +$${cashChangeForChallenger}${
        claimedBank ? ' · Claimed Next Banker 👑!' : ''
      }`
    );
  } else if (cashChangeForChallenger < 0) {
    const lostP = updatedPlayers.find((p) => p.id === playerId);
    nextChat = appendSystemChat(
      nextChat,
      lostP?.eliminated
        ? `💸 ${activePlayer.name} lost $${Math.abs(cashChangeForChallenger)} and hit $0 — Out as Bystander!`
        : `💰 Bank collected +$${Math.abs(cashChangeForChallenger)} from ${activePlayer.name}`
    );
  } else {
    nextChat = appendSystemChat(
      nextChat,
      `🤝 ${activePlayer.name} pushed ($0 change)`
    );
  }

  // Check if Banker's total money (Bank Pot + Personal Cash) hit $0
  const bankerAfterRoll = updatedPlayers.find((p) => p.id === state.bankerId);
  if (bankerAfterRoll && nextBankPot === 0 && bankerAfterRoll.cash === 0) {
    updatedPlayers = updatedPlayers.map((p) =>
      p.id === state.bankerId
        ? {
            ...p,
            eliminated: true,
            cashLossRollId: rollId,
            roundResult: 'eliminated' as RoundResultStatus,
          }
        : p
    );
  }

  const matchOver = checkForMoneyChampion(
    state,
    updatedPlayers,
    nextBankPot,
    nextCelebration,
    nextChat,
    'Match complete!'
  );
  if (matchOver) return matchOver;

  // Advance to next betting Challenger in turnQueue
  const currentIdxInQueue = state.turnQueue.indexOf(playerId);
  let nextChallengerId: string | null = null;
  if (currentIdxInQueue !== -1) {
    for (let i = currentIdxInQueue + 1; i < state.turnQueue.length; i++) {
      const candidateId = state.turnQueue[i];
      const candidate = updatedPlayers.find((p) => p.id === candidateId);
      if (candidate && !candidate.eliminated && candidate.currentBet > 0) {
        nextChallengerId = candidateId;
        break;
      }
    }
  }

  if (nextChallengerId) {
    return {
      ...state,
      bankPot: nextBankPot,
      players: updatedPlayers,
      nextBankerLocked,
      nextBankerId,
      activeTurnPlayerId: nextChallengerId,
      turnExpiresAt: Date.now() + TURN_TIMEOUT_MS,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
      chatMessages: nextChat,
    };
  }

  // End of Round Banker Retention Rule:
  // Banker ONLY loses crown automatically if:
  // (a) a Challenger rolled winning 4-5-6 or Trips (nextBankerLocked && nextBankerId), OR
  // (b) Banker's total money (Bank Pot + Personal Cash) hit $0 (eliminated).
  const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
  const lockedChallenger =
    nextBankerLocked && nextBankerId
      ? updatedPlayers.find((p) => p.id === nextBankerId && !p.eliminated)
      : undefined;
  const bankerEliminated = Boolean(
    !bankerAfter ||
      bankerAfter.eliminated ||
      (nextBankPot === 0 && bankerAfter.cash === 0)
  );

  const finalNextBankerId = lockedChallenger
    ? lockedChallenger.id
    : !bankerEliminated
    ? state.bankerId
    : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

  // If crown changes hands, return any leftover Bank Pot to the outgoing Banker's personal cash reserve
  let finalPot = nextBankPot;
  if (finalNextBankerId !== state.bankerId && nextBankPot > 0) {
    updatedPlayers = updatedPlayers.map((p) =>
      p.id === state.bankerId ? { ...p, cash: p.cash + nextBankPot } : p
    );
    finalPot = 0;
  }

  const finalBankerName =
    updatedPlayers.find((p) => p.id === finalNextBankerId)?.name ?? 'Banker';
  const summaryText =
    finalNextBankerId === state.bankerId
      ? `Round ${state.roundNumber} complete! ${finalBankerName} keeps the Bank (${
          finalPot > 0
            ? `$${finalPot} pot remaining`
            : `$${bankerAfter?.cash ?? 0} reserve to reload`
        }).`
      : `Round ${state.roundNumber} complete! ${finalBankerName} takes the Banker crown for next round.`;

  return {
    ...state,
    bankPot: finalPot,
    uncoveredBankRemaining: finalPot,
    players: updatedPlayers,
    phase: 'round_summary',
    nextBankerLocked,
    nextBankerId: finalNextBankerId,
    activeTurnPlayerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastCelebration: nextCelebration,
    roundSummaryText: summaryText,
    chatMessages: nextChat,
  };
}

/**
 * PHASE_3_ROLLING 15-second Shot Clock for rolling Challengers:
 * Passes the Challenger cleanly ($0 change) and advances to the next rolling Challenger.
 */
export function skipChallengerTurnAction(state: TableState): TableState {
  if (state.phase !== 'PHASE_3_ROLLING' || !state.bankerHasRolled) return state;
  if (state.activeRoll) return state;
  const skippedId = state.activeTurnPlayerId;
  if (!skippedId || skippedId === state.bankerId) return state;

  const skippedPlayer = state.players.find((p) => p.id === skippedId);
  if (!skippedPlayer) return state;

  let updatedPlayers = state.players.map((p) =>
    p.id === skippedId
      ? {
          ...p,
          roundResult: 'skipped' as RoundResultStatus,
          lastCashDelta: 0,
        }
      : p
  );

  const skippedNotice = {
    playerId: skippedId,
    playerName: skippedPlayer.name,
    reason: 'roll_timeout' as const,
    timestamp: Date.now(),
  };

  const nextChat = appendSystemChat(
    state.chatMessages,
    `⏱️ ${skippedPlayer.name} was passed after 15s (Push / $0 change)`
  );

  const currentIdxInQueue = state.turnQueue.indexOf(skippedId);
  let nextChallengerId: string | null = null;
  if (currentIdxInQueue !== -1) {
    for (let i = currentIdxInQueue + 1; i < state.turnQueue.length; i++) {
      const candidateId = state.turnQueue[i];
      const candidate = updatedPlayers.find((p) => p.id === candidateId);
      if (
        candidate &&
        !candidate.eliminated &&
        (state.stakesMode !== 'money' || candidate.currentBet > 0)
      ) {
        nextChallengerId = candidateId;
        break;
      }
    }
  }

  if (nextChallengerId) {
    return {
      ...state,
      players: updatedPlayers,
      activeTurnPlayerId: nextChallengerId,
      turnExpiresAt: Date.now() + TURN_TIMEOUT_MS,
      lastUnmatchedNotice: null,
      lastSkippedNotice: skippedNotice,
      chatMessages: nextChat,
    };
  }

  // Last Challenger passed — settle round with Banker retention rules
  const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
  const lockedChallenger =
    state.nextBankerLocked && state.nextBankerId
      ? updatedPlayers.find((p) => p.id === state.nextBankerId && !p.eliminated)
      : undefined;
  const bankerEliminated = Boolean(
    !bankerAfter ||
      bankerAfter.eliminated ||
      (state.stakesMode === 'money' &&
        state.bankPot === 0 &&
        bankerAfter.cash === 0)
  );

  const finalNextBankerId = lockedChallenger
    ? lockedChallenger.id
    : !bankerEliminated
    ? state.bankerId
    : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

  let finalPot = state.bankPot;
  if (
    state.stakesMode === 'money' &&
    finalNextBankerId !== state.bankerId &&
    state.bankPot > 0
  ) {
    updatedPlayers = updatedPlayers.map((p) =>
      p.id === state.bankerId ? { ...p, cash: p.cash + state.bankPot } : p
    );
    finalPot = 0;
  }

  const finalBankerName =
    updatedPlayers.find((p) => p.id === finalNextBankerId)?.name ?? 'Banker';
  const summaryText =
    finalNextBankerId === state.bankerId
      ? `⏱️ ${skippedPlayer.name} was passed after 15s. Round ${state.roundNumber} complete — ${finalBankerName} keeps the Bank!`
      : `⏱️ ${skippedPlayer.name} was passed after 15s. Round ${state.roundNumber} complete — ${finalBankerName} takes the Banker crown!`;

  return {
    ...state,
    bankPot: finalPot,
    uncoveredBankRemaining: finalPot,
    players: updatedPlayers,
    phase: 'round_summary',
    nextBankerLocked: state.nextBankerLocked,
    nextBankerId: finalNextBankerId,
    activeTurnPlayerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: skippedNotice,
    roundSummaryText: summaryText,
    chatMessages: nextChat,
  };
}

export function startNextRoundState(state: TableState): TableState {
  if (state.phase === 'match_over') return state;

  const candidateId = state.nextBankerId ?? state.bankerId;
  const candidate = state.players.find((p) => p.id === candidateId);
  const validBanker =
    candidate && !candidate.eliminated
      ? candidate.id
      : getNextPlayerIdInRotation(state.players, state.bankerId);

  let nextBankPot = state.stakesMode === 'money' ? state.bankPot : 0;
  let adjustedPlayers = state.players;

  // Return leftover pot to outgoing Banker if crown changed
  if (state.stakesMode === 'money' && validBanker !== state.bankerId && nextBankPot > 0) {
    adjustedPlayers = adjustedPlayers.map((p) =>
      p.id === state.bankerId ? { ...p, cash: p.cash + nextBankPot } : p
    );
    nextBankPot = 0;
  }

  const resetPlayers = adjustedPlayers.map((p) => ({
    ...p,
    dice: null,
    outcome: null,
    roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
    roundDelta: 0,
    lastCashDelta: 0,
    currentBet: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  const isMoney = state.stakesMode === 'money';
  const challengerQueue = buildChallengerQueue(resetPlayers, validBanker);

  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: isMoney ? 'PHASE_1_SET_BANK' : 'PHASE_3_ROLLING',
    bankPot: nextBankPot,
    uncoveredBankRemaining: nextBankPot,
    bankPotLocked: !isMoney,
    bankTapped: false,
    players: resetPlayers,
    bankerId: validBanker,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    bettingQueue: isMoney ? challengerQueue : [],
    turnQueue: isMoney ? [] : challengerQueue,
    activeTurnPlayerId: validBanker,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: isMoney ? Date.now() + BANK_SET_TIMEOUT_MS : null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    roundSummaryText: null,
  };
}

export function resetMatchForRematch(state: TableState): TableState {
  const isMoney = state.stakesMode === 'money';
  const restoredCash = isMoney ? state.startingCash : 0;
  const restoredPlayers = state.players.map((p, idx) => ({
    ...p,
    cash: restoredCash,
    eliminated: false,
    cashLossRollId: null,
    lastCashDelta: 0,
    currentBet: 0,
    dice: null,
    outcome: null,
    roundResult: 'waiting' as RoundResultStatus,
    roundDelta: 0,
    isNextBanker: false,
    unmatchedCount: 0,
    isHost: idx === 0 ? true : p.isHost,
  }));

  const firstBankerId = restoredPlayers[0]?.id ?? '';
  const challengerQueue = buildChallengerQueue(restoredPlayers, firstBankerId);

  return {
    ...state,
    roundNumber: 1,
    phase: isMoney ? 'PHASE_1_SET_BANK' : 'PHASE_3_ROLLING',
    bankPot: 0,
    uncoveredBankRemaining: 0,
    bankPotLocked: !isMoney,
    bankTapped: false,
    players: restoredPlayers,
    bankerId: firstBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    bettingQueue: isMoney ? challengerQueue : [],
    turnQueue: isMoney ? [] : challengerQueue,
    activeTurnPlayerId: firstBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: isMoney && restoredPlayers.length >= 2 ? Date.now() + BANK_SET_TIMEOUT_MS : null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
    chatMessages: appendSystemChat(
      state.chatMessages,
      isMoney
        ? `🔄 Rematch started! Everyone reset to 💰 $${restoredCash}.`
        : '🔄 Casual rematch started!'
    ),
  };
}
