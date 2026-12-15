export type DiceTriplet = [number, number, number];

export type OutcomeKind = '456' | 'trips' | '123' | 'point' | 'unmatched';

export type StakesMode = 'points' | 'lives';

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
  | 'eliminated';

export interface PlayerState {
  id: string;
  name: string;
  score: number;
  lives: number;
  eliminated: boolean;
  lostLifeRollId: string | null;
  online: boolean;
  isHost: boolean;
  dice: DiceTriplet | null;
  outcome: DiceOutcome | null;
  roundResult: RoundResultStatus;
  roundDelta: number;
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
  startingLives: number;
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
  activeRoll: ActiveRollEvent | null;
  lastUnmatchedNotice: {
    rollId: string;
    playerId: string;
    playerName: string;
    dice: DiceTriplet;
    resolvedAt: number;
  } | null;
  lastCelebration: CelebrationCallout | null;
  roundSummaryText: string | null;
  matchWinnerId: string | null;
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
  startingLives: number;
  maxPlayers: number | null;
  playerNames: string[];
  playerIds?: string[];
}): TableState {
  const clampedLives = Math.max(1, Math.min(10, Math.round(params.startingLives || 5)));

  const players: PlayerState[] = params.playerNames.map((name, idx) => ({
    id: params.playerIds?.[idx] ?? `p-${idx + 1}`,
    name: name.trim() || `Player ${idx + 1}`,
    score: 0,
    lives: clampedLives,
    eliminated: false,
    lostLifeRollId: null,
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
    startingLives: clampedLives,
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
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
  };
}

export function passBankAction(state: TableState): TableState {
  if (state.phase !== 'banker_roll' || state.bankerHasRolled) {
    return state;
  }
  const survivors = getSurvivingPlayers(state.players);
  if (survivors.length < 2) return state;

  const nextBankerId = getNextPlayerIdInRotation(state.players, state.bankerId);
  const nextPlayers = state.players.map((p) => ({
    ...p,
    dice: null,
    outcome: null,
    roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
    roundDelta: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  return {
    ...state,
    players: nextPlayers,
    bankerId: nextBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(nextPlayers, nextBankerId),
    activeTurnPlayerId: nextBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    roundSummaryText: null,
  };
}

export function prepareRollEvent(state: TableState, playerId: string): ActiveRollEvent | null {
  if (state.activeRoll) return null;
  if (state.phase === 'round_summary' || state.phase === 'match_over') return null;
  if (state.activeTurnPlayerId !== playerId) return null;
  if (getSurvivingPlayers(state.players).length < 2) return null;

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
    lastUnmatchedNotice: null,
    players: state.players.map((p) =>
      p.id === roll.playerId ? { ...p, roundResult: 'rolling' } : p
    ),
  };
}

function deductOneLife(player: PlayerState, rollId: string): PlayerState {
  const nextLives = Math.max(0, player.lives - 1);
  const isNowEliminated = nextLives === 0;
  return {
    ...player,
    lives: nextLives,
    eliminated: isNowEliminated,
    lostLifeRollId: rollId,
    roundResult: isNowEliminated ? 'eliminated' : 'lost',
  };
}

function checkForMatchChampion(
  state: TableState,
  updatedPlayers: PlayerState[],
  lastCelebration: CelebrationCallout | null,
  fallbackSummary: string
): TableState | null {
  if (state.stakesMode !== 'lives') return null;
  const survivors = getSurvivingPlayers(updatedPlayers);
  if (survivors.length === 1) {
    const champ = survivors[0];
    return {
      ...state,
      players: updatedPlayers,
      phase: 'match_over',
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration,
      matchWinnerId: champ.id,
      roundSummaryText: `🏆 ${champ.name} is the last player standing with ${champ.lives} ${
        champ.lives === 1 ? 'life' : 'lives'
      } remaining!`,
    };
  }
  if (survivors.length === 0) {
    return {
      ...state,
      players: updatedPlayers,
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

export function resolveActiveRoll(state: TableState): TableState {
  const roll = state.activeRoll;
  if (!roll) return state;

  const { rollId, playerId, dice, outcome } = roll;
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
      lastUnmatchedNotice: {
        rollId,
        playerId,
        playerName: activePlayer.name,
        dice,
        resolvedAt: Date.now(),
      },
    };
  }

  const isLivesMode = state.stakesMode === 'lives';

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
    const survivingChallengers = state.players.filter(
      (p) => p.id !== state.bankerId && !p.eliminated
    );
    const challengerCount = survivingChallengers.length;

    // 4-5-6 is the ONLY automatic round-ending sweep for the Banker
    if (outcome.kind === '456') {
      const updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId) {
          return {
            ...p,
            dice,
            outcome,
            score: p.score + challengerCount,
            roundDelta: challengerCount,
            roundResult: 'won' as RoundResultStatus,
          };
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        if (isLivesMode) {
          return {
            ...deductOneLife(p, rollId),
            roundDelta: 0,
          };
        }
        return {
          ...p,
          roundResult: 'lost' as RoundResultStatus,
          roundDelta: 0,
        };
      });

      const summary = isLivesMode
        ? `${activePlayer.name} rolled 4-5-6 and swept the table — every challenger loses 1 ❤️!`
        : `${activePlayer.name} rolled 4-5-6 and swept the table (+${challengerCount} pts). Bank stays!`;

      const matchOver = checkForMatchChampion(
        state,
        updatedPlayers,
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

    // Banker hits 1-2-3 or Point 1 (Pair + 1) => instant bust & loses to all surviving Challengers
    if (
      outcome.kind === '123' ||
      (outcome.kind === 'point' && outcome.point === 1)
    ) {
      let updatedPlayers = state.players.map((p) => {
        if (p.id === state.bankerId) {
          if (isLivesMode) {
            const afterLoss = deductOneLife(p, rollId);
            return {
              ...afterLoss,
              dice,
              outcome,
              roundResult: (afterLoss.eliminated
                ? 'eliminated'
                : 'busted') as RoundResultStatus,
              roundDelta: 0,
            };
          }
          return {
            ...p,
            dice,
            outcome,
            roundResult: 'busted' as RoundResultStatus,
            roundDelta: 0,
          };
        }
        if (p.eliminated) {
          return { ...p, roundResult: 'eliminated' as RoundResultStatus };
        }
        return {
          ...p,
          score: p.score + 1,
          roundDelta: 1,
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

      const nextBankerName =
        updatedPlayers.find((p) => p.id === nextBankerId)?.name ?? 'Next player';
      const bankerEliminated =
        updatedPlayers.find((p) => p.id === state.bankerId)?.eliminated ?? false;

      const summary = isLivesMode
        ? bankerEliminated
          ? `${activePlayer.name} busted with ${outcome.label} and was eliminated! ${nextBankerName} takes the Bank.`
          : `${activePlayer.name} busted with ${outcome.label} (-1 ❤️)! ${nextBankerName} takes the Bank next.`
        : `${activePlayer.name} busted with ${outcome.label}! Every challenger scores +1 pt. ${nextBankerName} takes the Bank next.`;

      const matchOver = checkForMatchChampion(
        state,
        updatedPlayers,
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
    // Banker holds Trips (e.g. 3-3-3)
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
        // Exact matching Trips => Push (Tie), no points/lives change & no Bank takeover
        isPush = true;
      } else {
        // Lower Trips loses to Banker's Trips
        challengerWon = false;
      }
    } else {
      // Any Regular Point (6..2), Point 1, or 1-2-3 loses to Banker's Trips
      challengerWon = false;
    }
  } else {
    // Banker holds Regular Point (2..6)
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

  let updatedPlayers = state.players.map((p) => {
    if (p.id === playerId) {
      if (!challengerWon && !isPush && isLivesMode) {
        const afterLoss = deductOneLife(p, rollId);
        return {
          ...afterLoss,
          dice,
          outcome,
          roundDelta: 0,
        };
      }
      return {
        ...p,
        dice,
        outcome,
        score: challengerWon ? p.score + 1 : p.score,
        roundDelta: challengerWon ? 1 : 0,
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

    if (p.id === state.bankerId) {
      if (challengerWon && isLivesMode) {
        const afterBankerLoss = deductOneLife(p, rollId);
        return {
          ...afterBankerLoss,
          roundResult: (afterBankerLoss.eliminated
            ? 'eliminated'
            : p.roundResult) as RoundResultStatus,
        };
      }
      if (!challengerWon && !isPush) {
        return {
          ...p,
          score: p.score + 1,
          roundDelta: p.roundDelta + 1,
        };
      }
    }

    return p;
  });

  const matchOver = checkForMatchChampion(
    state,
    updatedPlayers,
    nextCelebration,
    'Match complete!'
  );
  if (matchOver) return matchOver;

  const bankerAfter = updatedPlayers.find((p) => p.id === state.bankerId);
  if (isLivesMode && bankerAfter?.eliminated) {
    const lockedStillAlive =
      nextBankerId &&
      updatedPlayers.some((p) => p.id === nextBankerId && !p.eliminated);
    const resolvedNextBankerId = lockedStillAlive
      ? nextBankerId!
      : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

    updatedPlayers = updatedPlayers.map((p) =>
      p.id === resolvedNextBankerId
        ? { ...p, isNextBanker: true, roundResult: 'next_banker' as RoundResultStatus }
        : p
    );

    const nextBankerName =
      updatedPlayers.find((p) => p.id === resolvedNextBankerId)?.name ?? 'Next player';

    return {
      ...state,
      players: updatedPlayers,
      phase: 'round_summary',
      nextBankerLocked: true,
      nextBankerId: resolvedNextBankerId,
      activeTurnPlayerId: null,
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
      roundSummaryText: `${bankerAfter.name} lost their final life and was eliminated! ${nextBankerName} inherits the Banker crown.`,
    };
  }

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
      activeRoll: null,
      lastUnmatchedNotice: null,
      lastCelebration: nextCelebration,
    };
  }

  const lockedPlayer = nextBankerId
    ? updatedPlayers.find((p) => p.id === nextBankerId && !p.eliminated)
    : undefined;
  const currentBankerAlive = bankerAfter && !bankerAfter.eliminated;

  const finalNextBankerId = lockedPlayer
    ? lockedPlayer.id
    : currentBankerAlive
    ? state.bankerId
    : getNextPlayerIdInRotation(updatedPlayers, state.bankerId);

  const finalBankerName =
    updatedPlayers.find((p) => p.id === finalNextBankerId)?.name ?? 'Banker';
  const summaryText =
    finalNextBankerId === state.bankerId
      ? `Round ${state.roundNumber} complete! Nobody claimed the crown — ${finalBankerName} keeps the Bank.`
      : `Round ${state.roundNumber} complete! ${finalBankerName} takes the Banker crown for next round.`;

  return {
    ...state,
    players: updatedPlayers,
    phase: 'round_summary',
    nextBankerLocked,
    nextBankerId: finalNextBankerId,
    activeTurnPlayerId: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastCelebration: nextCelebration,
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

  const resetPlayers = state.players.map((p) => ({
    ...p,
    dice: null,
    outcome: null,
    roundResult: (p.eliminated ? 'eliminated' : 'waiting') as RoundResultStatus,
    roundDelta: 0,
    isNextBanker: false,
    unmatchedCount: 0,
  }));

  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: 'banker_roll',
    players: resetPlayers,
    bankerId: validBanker,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(resetPlayers, validBanker),
    activeTurnPlayerId: validBanker,
    nextBankerLocked: false,
    nextBankerId: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    roundSummaryText: null,
  };
}

export function resetMatchForRematch(state: TableState): TableState {
  const restoredPlayers = state.players.map((p, idx) => ({
    ...p,
    score: 0,
    lives: state.startingLives,
    eliminated: false,
    lostLifeRollId: null,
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
    players: restoredPlayers,
    bankerId: firstBankerId,
    bankerHasRolled: false,
    bankerPoint: null,
    bankerTrips: null,
    turnQueue: buildChallengerQueue(restoredPlayers, firstBankerId),
    activeTurnPlayerId: firstBankerId,
    nextBankerLocked: false,
    nextBankerId: null,
    activeRoll: null,
    lastUnmatchedNotice: null,
    lastCelebration: null,
    roundSummaryText: null,
    matchWinnerId: null,
  };
}
