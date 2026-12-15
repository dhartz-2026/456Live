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

export interface PlayerState {
  id: string;
  name: string;
  cash: number; // Personal reserve cash outside the Bank Pot (Money mode)
  eliminated: boolean; // True when total cash === $0 in Money mode (Bystander)
  cashLossRollId: string | null; // Triggers red shake animation on loss
  lastCashDelta: number; // Net $ change on most recent roll
  currentBet: number; // Challenger's active bet for their roll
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
  | 'banker_roll'
  | 'challengers_roll'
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
  bankPotLocked: boolean; // In Money mode, Banker locks the pot before rolling
  maxPlayers: number | null; // null = unlimited
  roundNumber: number;
  phase: GamePhase;
  players: PlayerState[];
  bankerId: string;
  bankerHasRolled: boolean;
  bankerPoint: number | null;
  bankerTrips: number | null;
  turnQueue: string[]; // challenger IDs in turn order for current round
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
    timestamp: number;
  } | null;
  lastCelebration: CelebrationCallout | null;
  roundSummaryText: string | null;
  matchWinnerId: string | null;
}

export const CHALLENGER_TURN_TIMEOUT_MS = 15_000;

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
  currentId: string
): string {
  if (players.length === 0) return currentId;
  const idx = players.findIndex((p) => p.id === currentId);
  if (idx === -1) {
    return players.find((p) => !p.eliminated)?.id ?? players[0].id;
  }
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(idx + offset) % players.length];
    if (!candidate.eliminated && candidate.online) return candidate.id;
  }
  for (let offset = 1; offset <= players.length; offset++) {
    const candidate = players[(idx + offset) % players.length];
    if (!candidate.eliminated) return candidate.id;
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
  const turnQueue = buildChallengerQueue(players, bankerId);

  return {
    roomCode: params.roomCode,
    mode: params.mode,
    stakesMode: params.stakesMode,
    startingCash: clampedCash,
    bankPot: 0,
    bankPotLocked: params.stakesMode === 'fun',
    maxPlayers: params.maxPlayers,
    roundNumber: 1,
    phase: 'banker_roll',
    players,
    bankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue,
    activeTurnPlayerId: bankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
  };
}

/**
 * Banker sets & locks how much of their available cash goes into The Bank Pot
 * for the round before rolling. Any reserve remains safely in banker.cash.
 */
export function setBankPotAction(
  state: TableState,
  desiredPotAmount: number
): TableState {
  if (state.stakesMode !== 'money') return state;
  if (state.phase !== 'banker_roll' || state.bankerHasRolled) return state;
  if (state.activeRoll) return state;

  const banker = state.players.find((p) => p.id === state.bankerId);
  if (!banker || banker.eliminated) return state;

  const totalBankerWealth = banker.cash + state.bankPot;
  if (totalBankerWealth < 1) return state;

  const clampedPot = Math.max(
    1,
    Math.min(totalBankerWealth, Math.round(desiredPotAmount))
  );
  const nextReserve = totalBankerWealth - clampedPot;

  return {
    ...state,
    bankPot: clampedPot,
    bankPotLocked: true,
    players: state.players.map((p) =>
      p.id === state.bankerId ? { ...p, cash: nextReserve } : p
    ),
  };
}

/**
 * Allows the Banker to unlock & adjust the Bank Pot before throwing their dice.
 */
export function unlockBankPotAction(state: TableState): TableState {
  if (state.stakesMode !== 'money') return state;
  if (state.phase !== 'banker_roll' || state.bankerHasRolled) return state;
  if (state.activeRoll) return state;

  return {
    ...state,
    bankPotLocked: false,
  };
}

/**
 * Pass the Bank before the Banker rolls. In Money mode, returns any active
 * Bank Pot back into the outgoing Banker's personal cash reserve.
 */
export function passBankAction(state: TableState): TableState {
  if (state.phase !== 'banker_roll' || state.bankerHasRolled) {
    return state;
  }
  const survivors = getSurvivingPlayers(state.players);
  if (survivors.length < 2) return state;

  const nextBankerId = getNextPlayerIdInRotation(state.players, state.bankerId);
  const returnedPot = state.stakesMode === 'money' ? state.bankPot : 0;

  const nextPlayers = state.players.map((p) => ({
    ...p,
    cash: p.id === state.bankerId ? p.cash + returnedPot : p.cash,
    dice: null,
    outcome: null,
    roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
    roundDelta: 0,
    currentBet: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  return {
    ...state,
    bankPot: 0,
    bankPotLocked: state.stakesMode === 'fun',
    players: nextPlayers,
    bankerId: nextBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(nextPlayers, nextBankerId),
    activeTurnPlayerId: nextBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    roundSummaryText: null,
  };
}

export function prepareRollEvent(
  state: TableState,
  playerId: string,
  requestedBet?: number
): ActiveRollEvent | null {
  if (state.activeRoll) return null;
  if (state.phase === 'round_summary' || state.phase === 'match_over') return null;
  if (state.activeTurnPlayerId !== playerId) return null;
  if (getSurvivingPlayers(state.players).length < 2) return null;

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.eliminated) return null;

  let betAmount = 0;
  if (state.stakesMode === 'money') {
    if (state.phase === 'banker_roll') {
      if (!state.bankPotLocked || state.bankPot < 1) return null;
      betAmount = state.bankPot;
    } else {
      const maxBet = Math.min(player.cash, state.bankPot);
      if (maxBet < 1) return null;
      const fallbackBet = Math.min(maxBet, 10);
      const raw =
        typeof requestedBet === 'number' && Number.isFinite(requestedBet)
          ? Math.round(requestedBet)
          : player.currentBet > 0
          ? player.currentBet
          : fallbackBet;
      betAmount = Math.max(1, Math.min(maxBet, raw));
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
  return {
    ...state,
    bankerHasRolled:
      state.phase === 'banker_roll' && roll.playerId === state.bankerId
        ? true
        : state.bankerHasRolled,
    activeRoll: roll,
    turnExpiresAt: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    players: state.players.map((p) =>
      p.id === roll.playerId
        ? {
            ...p,
            roundResult: 'rolling',
            currentBet: roll.betAmount,
          }
        : p
    ),
  };
}

function splitPotEvenly(
  potAmount: number,
  challengersInOrder: PlayerState[]
): Map<string, number> {
  const shares = new Map<string, number>();
  const count = challengersInOrder.length;
  if (count === 0 || potAmount <= 0) return shares;

  const base = Math.floor(potAmount / count);
  const remainder = potAmount % count;
  challengersInOrder.forEach((c, idx) => {
    shares.set(c.id, base + (idx < remainder ? 1 : 0));
  });
  return shares;
}

function checkForMoneyChampion(
  state: TableState,
  updatedPlayers: PlayerState[],
  nextBankPot: number,
  lastCelebration: CelebrationCallout | null,
  fallbackSummary: string
): TableState | null {
  if (state.stakesMode !== 'money') return null;

  const survivors = getSurvivingPlayers(updatedPlayers);
  if (survivors.length === 1) {
    const champ = survivors[0];
    // Fold any remaining Bank Pot into the champion's cash display
    const settledPlayers = updatedPlayers.map((p) =>
      p.id === champ.id && champ.id === state.bankerId
        ? { ...p, cash: p.cash + nextBankPot }
        : p
    );
    const finalChamp = settledPlayers.find((p) => p.id === champ.id) ?? champ;

    return {
      ...state,
      players: settledPlayers,
      bankPot: 0,
      phase: 'match_over',
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration,
      matchWinnerId: finalChamp.id,
      roundSummaryText: `🏆 ${finalChamp.name} swept the entire table and wins with 💰 $${finalChamp.cash}!`,
    };
  }

  if (survivors.length === 0) {
    return {
      ...state,
      players: updatedPlayers,
      bankPot: nextBankPot,
      phase: 'match_over',
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration,
      matchWinnerId: state.bankerId,
      roundSummaryText: fallbackSummary,
    };
  }

  return null;
}

function getOrderedSurvivingChallengers(
  players: PlayerState[],
  bankerId: string
): PlayerState[] {
  const queue = buildChallengerQueue(players, bankerId);
  return queue
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is PlayerState => Boolean(p && !p.eliminated));
}

export function resolveActiveRoll(state: TableState): TableState {
  const roll = state.activeRoll;
  if (!roll) return state;

  const { rollId, playerId, dice, outcome, betAmount } = roll;
  const activePlayer = state.players.find((p) => p.id === playerId);
  if (!activePlayer) return { ...state, activeRoll: null };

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
      turnExpiresAt:
        state.phase === 'challengers_roll'
          ? Date.now() + CHALLENGER_TURN_TIMEOUT_MS
          : null,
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
  }

  // STEP 1: BANKER ROLLS FIRST
  if (state.phase === 'banker_roll' && playerId === state.bankerId) {
    const orderedChallengers = getOrderedSurvivingChallengers(
      state.players,
      state.bankerId
    );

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
        };
      }

      // Money Mode 4-5-6 Sweep: Challengers pay Banker up to their share of Bank Pot
      const shares = splitPotEvenly(state.bankPot, orderedChallengers);
      let totalCollected = 0;

      const paidById = new Map<string, number>();
      for (const ch of orderedChallengers) {
        const share = shares.get(ch.id) ?? 0;
        const paid = Math.min(ch.cash, share);
        paidById.set(ch.id, paid);
        totalCollected += paid;
      }

      const updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId) {
          return {
            ...p,
            dice,
            outcome,
            cash: p.cash + totalCollected,
            lastCashDelta: totalCollected,
            roundDelta: totalCollected,
            roundResult: 'won' as RoundResultStatus,
          };
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        const paid = paidById.get(p.id) ?? 0;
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

      const summary = `${activePlayer.name} rolled 4-5-6 and swept the table (+$${totalCollected})! Bank stays.`;

      const matchOver = checkForMoneyChampion(
        state,
        updatedPlayers,
        state.bankPot,
        nextCelebration,
        summary
      );
      if (matchOver) return matchOver;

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
        roundSummaryText: summary,
      };
    }

    // Banker hits 1-2-3 or Point 1 (Pair + 1) => instant bust
    if (
      outcome.kind === '123' ||
      (outcome.kind === 'point' && outcome.point === 1)
    ) {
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

        const nextBankerId = getNextPlayerIdInRotation(updatedPlayers, state.bankerId);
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
          updatedPlayers.find((p) => p.id === nextBankerId)?.name ?? 'Next player';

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
        };
      }

      // Money Mode Instant Bust: Entire Bank Pot is wiped out & paid out evenly to Challengers
      const wipedPot = state.bankPot;
      const payouts = splitPotEvenly(wipedPot, orderedChallengers);

      let updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId) {
          const bankerOut = p.cash === 0;
          return {
            ...p,
            dice,
            outcome,
            eliminated: bankerOut,
            cashLossRollId: wipedPot > 0 ? rollId : p.cashLossRollId,
            lastCashDelta: -wipedPot,
            roundDelta: -wipedPot,
            roundResult: (bankerOut ? 'eliminated' : 'busted') as RoundResultStatus,
          };
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        const won = payouts.get(p.id) ?? 0;
        return {
          ...p,
          cash: p.cash + won,
          lastCashDelta: won,
          roundDelta: won,
          roundResult: 'won' as RoundResultStatus,
        };
      });

      const nextBankerId = getNextPlayerIdInRotation(updatedPlayers, state.bankerId);
      updatedPlayers = updatedPlayers.map((p) =>
        p.id === nextBankerId && !p.eliminated
          ? {
              ...p,
              roundResult: 'next_banker' as RoundResultStatus,
              isNextBanker: true,
            }
          : p
      );

      const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
      const nextBankerName =
        updatedPlayers.find((p) => p.id === nextBankerId)?.name ?? 'Next player';

      const summary = bankerAfter?.eliminated
        ? `${activePlayer.name} busted (${outcome.label}) and lost their final $${wipedPot} — Out as Bystander! ${nextBankerName} takes the Bank.`
        : `${activePlayer.name} busted (${outcome.label}) and lost the $${wipedPot} Bank Pot! ${activePlayer.name} stays in with $${bankerAfter?.cash ?? 0} reserve · ${nextBankerName} takes the Bank.`;

      const matchOver = checkForMoneyChampion(
        state,
        updatedPlayers,
        0,
        nextCelebration,
        summary
      );
      if (matchOver) return matchOver;

      return {
        ...state,
        bankPot: 0,
        players: updatedPlayers,
        phase: 'round_summary',
        activeTurnPlayerId: null,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
        nextBankerLocked: true,
        nextBankerId,
        roundSummaryText: summary,
      };
    }

    // Banker rolls Trips (1-1-1 to 6-6-6): celebratory confetti, lock Target Hand, pass turn to Challengers
    if (outcome.kind === 'trips' && outcome.tripValue !== null) {
      const queue = buildChallengerQueue(state.players, state.bankerId);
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

      return {
        ...state,
        players: updatedPlayers,
        phase: 'challengers_roll',
        bankerPoint: null,
        bankerTrips: outcome.tripValue,
        turnQueue: queue,
        activeTurnPlayerId: queue[0] ?? null,
        turnExpiresAt: queue[0] ? Date.now() + CHALLENGER_TURN_TIMEOUT_MS : null,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
      };
    }

    // Banker sets Regular Point (2, 3, 4, 5, or 6) — playable hand
    const bankerPoint = outcome.point ?? 2;
    const queue = buildChallengerQueue(state.players, state.bankerId);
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

    return {
      ...state,
      players: updatedPlayers,
      phase: 'challengers_roll',
      bankerPoint,
      bankerTrips: null,
      turnQueue: queue,
      activeTurnPlayerId: queue[0] ?? null,
      turnExpiresAt: queue[0] ? Date.now() + CHALLENGER_TURN_TIMEOUT_MS : null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
    };
  }

  // STEP 2: CHALLENGERS ROLL AGAINST BANKER'S HAND (Trips OR Regular Point 2-6)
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
        turnExpiresAt: Date.now() + CHALLENGER_TURN_TIMEOUT_MS,
        activeRoll: null,
        lastUnmatchedNotice: null,
        lastCelebration: nextCelebration,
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
    };
  }

  // MONEY MODE RESOLUTION AGAINST LIVE BANK POT
  let nextBankPot = state.bankPot;
  let cashChangeForChallenger = 0;

  if (challengerWon) {
    const payout = Math.min(Math.max(1, betAmount), nextBankPot);
    nextBankPot -= payout;
    cashChangeForChallenger = payout;
  } else if (!isPush) {
    const loss = Math.min(Math.max(1, betAmount), activePlayer.cash);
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

  // If the Bank Pot was drained to $0, check if Banker also has $0 reserve (eliminated)
  if (nextBankPot === 0) {
    updatedPlayers = updatedPlayers.map((p) => {
      if (p.id === state.bankerId && p.cash === 0) {
        return {
          ...p,
          eliminated: true,
          cashLossRollId: rollId,
          roundResult: 'eliminated' as RoundResultStatus,
        };
      }
      return p;
    });
  }

  const matchOver = checkForMoneyChampion(
    state,
    updatedPlayers,
    nextBankPot,
    nextCelebration,
    'Match complete!'
  );
  if (matchOver) return matchOver;

  // If Challengers drained The Bank Pot down to $0, the round ends immediately and the Bank passes!
  if (nextBankPot === 0) {
    const lockedStillAlive =
      nextBankerId &&
      updatedPlayers.some((p) => p.id === nextBankerId && !p.eliminated);
    const resolvedNextBankerId = lockedStillAlive
      ? nextBankerId!
      : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

    updatedPlayers = updatedPlayers.map((p) =>
      p.id === resolvedNextBankerId
        ? {
            ...p,
            isNextBanker: true,
            roundResult: 'next_banker' as RoundResultStatus,
          }
        : p
    );

    const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
    const nextBankerName =
      updatedPlayers.find((p) => p.id === resolvedNextBankerId)?.name ??
      'Next player';

    const summary = bankerAfter?.eliminated
      ? `💥 Bank Pot drained to $0 and ${bankerAfter.name} is out ($0 left)! ${nextBankerName} takes the Bank.`
      : `💥 Challengers drained the Bank Pot to $0! ${
          bankerAfter?.name ?? 'Banker'
        } stays in with $${bankerAfter?.cash ?? 0} reserve · ${nextBankerName} takes the Bank.`;

    return {
      ...state,
      bankPot: 0,
      players: updatedPlayers,
      phase: 'round_summary',
      nextBankerLocked: true,
      nextBankerId: resolvedNextBankerId,
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
      roundSummaryText: summary,
    };
  }

  // Advance to next surviving Challenger in turn order
  const currentIdxInQueue = state.turnQueue.indexOf(playerId);
  let nextChallengerId: string | null = null;
  if (currentIdxInQueue !== -1) {
    for (let i = currentIdxInQueue + 1; i < state.turnQueue.length; i++) {
      const candidateId = state.turnQueue[i];
      const candidate = updatedPlayers.find((p) => p.id === candidateId);
      if (candidate && !candidate.eliminated && candidate.cash > 0) {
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
      turnExpiresAt: Date.now() + CHALLENGER_TURN_TIMEOUT_MS,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
    };
  }

  // Round Complete with Bank Pot > $0
  const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
  const lockedPlayer = nextBankerId
    ? updatedPlayers.find((p) => p.id === nextBankerId && !p.eliminated)
    : undefined;
  const currentBankerAlive =
    bankerAfter && !bankerAfter.eliminated && (bankerAfter.cash > 0 || nextBankPot > 0);

  const finalNextBankerId = lockedPlayer
    ? lockedPlayer.id
    : currentBankerAlive
    ? state.bankerId
    : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

  // If the crown is changing hands, return leftover Bank Pot to the outgoing Banker's reserve immediately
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
      ? `Round ${state.roundNumber} complete! ${finalBankerName} keeps the Bank ($${finalPot} pot remaining).`
      : `Round ${state.roundNumber} complete! ${finalBankerName} takes the Banker crown for next round.`;

  return {
    ...state,
    bankPot: finalPot,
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
  };
}

/**
 * Pace-of-Play 15-second Shot Clock:
 * If a Challenger fails to roll within 15 seconds, the Banker passes them and
 * advances to the next eligible Challenger (or ends the round if they were last).
 */
export function skipChallengerTurnAction(state: TableState): TableState {
  if (state.phase !== 'challengers_roll') return state;
  if (state.activeRoll) return state;
  const skippedId = state.activeTurnPlayerId;
  if (!skippedId) return state;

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
    timestamp: Date.now(),
  };

  const currentIdxInQueue = state.turnQueue.indexOf(skippedId);
  let nextChallengerId: string | null = null;
  if (currentIdxInQueue !== -1) {
    for (let i = currentIdxInQueue + 1; i < state.turnQueue.length; i++) {
      const candidateId = state.turnQueue[i];
      const candidate = updatedPlayers.find((p) => p.id === candidateId);
      if (
        candidate &&
        !candidate.eliminated &&
        (state.stakesMode !== 'money' || candidate.cash > 0)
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
      turnExpiresAt: Date.now() + CHALLENGER_TURN_TIMEOUT_MS,
      lastUnmatchedNotice: null,
      lastSkippedNotice: skippedNotice,
    };
  }

  // Last Challenger was passed — complete the round cleanly
  const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
  const lockedPlayer = state.nextBankerId
    ? updatedPlayers.find((p) => p.id === state.nextBankerId && !p.eliminated)
    : undefined;
  const currentBankerAlive =
    bankerAfter &&
    !bankerAfter.eliminated &&
    (state.stakesMode !== 'money' ||
      bankerAfter.cash > 0 ||
      state.bankPot > 0);

  const finalNextBankerId = lockedPlayer
    ? lockedPlayer.id
    : currentBankerAlive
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

  // Ensure leftover pot is returned to outgoing Banker if crown rotated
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

  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: 'banker_roll',
    bankPot: nextBankPot,
    bankPotLocked: state.stakesMode === 'fun',
    players: resetPlayers,
    bankerId: validBanker,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(resetPlayers, validBanker),
    activeTurnPlayerId: validBanker,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    roundSummaryText: null,
  };
}

export function resetMatchForRematch(state: TableState): TableState {
  const restoredCash = state.stakesMode === 'money' ? state.startingCash : 0;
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

  return {
    ...state,
    roundNumber: 1,
    phase: 'banker_roll',
    bankPot: 0,
    bankPotLocked: state.stakesMode === 'fun',
    players: restoredPlayers,
    bankerId: firstBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(restoredPlayers, firstBankerId),
    activeTurnPlayerId: firstBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    turnExpiresAt: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastSkippedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
  };
}
