/**
 * Atlas Rally - match state machine.
 *
 * The match is modelled as an explicit finite state machine rather than a bag
 * of booleans. Exactly one phase is active at a time, every phase knows what
 * it may transition into, and the reason for a transition is always one of
 * three things: a deadline elapsed, the host pressed a button, or every player
 * finished early.
 *
 * The authoritative copy of these transitions lives in SQL (`tick_match` /
 * `advance_phase`). This module gives the client the same vocabulary so the UI
 * can render, validate and predict without inventing its own parallel rules.
 */

export const GAME_PHASES = [
  'LOBBY',
  'STAGE_1_INTRO',
  'STAGE_1_PLAYING',
  'STAGE_1_RESULTS',
  'STAGE_2_INTRO',
  'STAGE_2_EXPLORING',
  'STAGE_2_GUESSING',
  'STAGE_2_RESULTS',
  'FINAL_RESULTS',
] as const;

export type GamePhase = (typeof GAME_PHASES)[number];

export type TransitionTrigger =
  /** The authoritative deadline for the phase passed. */
  | 'deadline'
  /** The host pressed "Start match" / "Next round" / "Skip". */
  | 'host'
  /** Every connected player locked a guess, so waiting is pointless. */
  | 'all_locked';

export interface PhaseDefinition {
  /** Which stage this phase belongs to; null for lobby and final results. */
  stage: 1 | 2 | null;
  /** Phases legally reachable from here. */
  next: readonly GamePhase[];
  /** Does the phase run against a server deadline (`phase_ends_at`)? */
  timed: boolean;
  /** Can players place or move a marker on the guessing map right now? */
  acceptsGuesses: boolean;
  /** May the host force an early transition out of this phase? */
  hostSkippable: boolean;
  /** Human label used in the UI chrome. */
  label: string;
}

export const PHASE_DEFINITIONS: Record<GamePhase, PhaseDefinition> = {
  LOBBY: {
    stage: null,
    next: ['STAGE_1_INTRO'],
    timed: false,
    acceptsGuesses: false,
    hostSkippable: false,
    label: 'Lobby',
  },
  STAGE_1_INTRO: {
    stage: 1,
    next: ['STAGE_1_PLAYING'],
    timed: true,
    acceptsGuesses: false,
    hostSkippable: true,
    label: 'Stage 1 - Flags',
  },
  STAGE_1_PLAYING: {
    stage: 1,
    next: ['STAGE_1_RESULTS'],
    timed: true,
    acceptsGuesses: true,
    hostSkippable: false,
    label: 'Place your pin',
  },
  STAGE_1_RESULTS: {
    // A stage-1 results screen either starts the next flag round or, if that
    // was the last one, hands over to stage 2.
    stage: 1,
    next: ['STAGE_1_PLAYING', 'STAGE_2_INTRO', 'FINAL_RESULTS'],
    timed: true,
    acceptsGuesses: false,
    hostSkippable: true,
    label: 'Round results',
  },
  STAGE_2_INTRO: {
    stage: 2,
    next: ['STAGE_2_EXPLORING'],
    timed: true,
    acceptsGuesses: false,
    hostSkippable: true,
    label: 'Stage 2 - Streets',
  },
  STAGE_2_EXPLORING: {
    stage: 2,
    next: ['STAGE_2_GUESSING'],
    timed: true,
    // In `combined` timer mode the map is on screen during exploration, so
    // guesses are accepted here too. `canGuess()` below resolves that.
    acceptsGuesses: false,
    hostSkippable: false,
    label: 'Explore',
  },
  STAGE_2_GUESSING: {
    stage: 2,
    next: ['STAGE_2_RESULTS'],
    timed: true,
    acceptsGuesses: true,
    hostSkippable: false,
    label: 'Place your pin',
  },
  STAGE_2_RESULTS: {
    stage: 2,
    next: ['STAGE_2_EXPLORING', 'FINAL_RESULTS'],
    timed: true,
    acceptsGuesses: false,
    hostSkippable: true,
    label: 'Round results',
  },
  FINAL_RESULTS: {
    stage: null,
    next: [],
    timed: false,
    acceptsGuesses: false,
    hostSkippable: false,
    label: 'Final standings',
  },
};

/** Is `to` a legal successor of `from`? */
export function canTransition(from: GamePhase, to: GamePhase): boolean {
  return PHASE_DEFINITIONS[from].next.includes(to);
}

/**
 * Throwing variant, used by the client store so an illegal realtime payload
 * surfaces loudly in development instead of corrupting the UI silently.
 */
export function assertTransition(from: GamePhase, to: GamePhase): void {
  if (from === to) return;
  if (!canTransition(from, to)) {
    throw new Error(`Illegal phase transition: ${from} -> ${to}`);
  }
}

/**
 * Resolve the next phase from the current one.
 *
 * This mirrors the SQL `advance_phase` function exactly. Keeping it pure and
 * dependency-free is what makes the round-progression tests possible without
 * a database.
 */
export interface AdvanceInput {
  phase: GamePhase;
  /** 1-based index of the round being played inside the current stage. */
  roundNumber: number;
  stageOneRounds: number;
  stageTwoRounds: number;
  stageTwoTimerMode: 'split' | 'combined';
}

export interface AdvanceResult {
  phase: GamePhase;
  /** Round number after the transition (1-based, within its stage). */
  roundNumber: number;
  /** True when the transition starts a brand new round. */
  startsNewRound: boolean;
}

export function advancePhase(input: AdvanceInput): AdvanceResult {
  // `stageTwoTimerMode` affects phase *durations*, not phase *ordering*, so it
  // is intentionally not read here - see `phaseDurationSeconds`.
  const { phase, roundNumber, stageOneRounds, stageTwoRounds } = input;

  switch (phase) {
    case 'LOBBY':
      return { phase: 'STAGE_1_INTRO', roundNumber: 1, startsNewRound: false };

    case 'STAGE_1_INTRO':
      return { phase: 'STAGE_1_PLAYING', roundNumber: 1, startsNewRound: true };

    case 'STAGE_1_PLAYING':
      return { phase: 'STAGE_1_RESULTS', roundNumber, startsNewRound: false };

    case 'STAGE_1_RESULTS': {
      if (roundNumber < stageOneRounds) {
        return { phase: 'STAGE_1_PLAYING', roundNumber: roundNumber + 1, startsNewRound: true };
      }
      // Stage 1 is done. Skip stage 2 entirely if the host configured 0 rounds.
      if (stageTwoRounds > 0) {
        return { phase: 'STAGE_2_INTRO', roundNumber: 1, startsNewRound: false };
      }
      return { phase: 'FINAL_RESULTS', roundNumber, startsNewRound: false };
    }

    case 'STAGE_2_INTRO':
      return { phase: 'STAGE_2_EXPLORING', roundNumber: 1, startsNewRound: true };

    case 'STAGE_2_EXPLORING':
      // In combined mode the map was already available while exploring, but we
      // still pass through the guessing phase so that both modes share one
      // resolution path. The difference is purely how long each window lasts.
      return { phase: 'STAGE_2_GUESSING', roundNumber, startsNewRound: false };

    case 'STAGE_2_GUESSING':
      return { phase: 'STAGE_2_RESULTS', roundNumber, startsNewRound: false };

    case 'STAGE_2_RESULTS': {
      if (roundNumber < stageTwoRounds) {
        return { phase: 'STAGE_2_EXPLORING', roundNumber: roundNumber + 1, startsNewRound: true };
      }
      return { phase: 'FINAL_RESULTS', roundNumber, startsNewRound: false };
    }

    case 'FINAL_RESULTS':
      return { phase: 'FINAL_RESULTS', roundNumber, startsNewRound: false };

    default: {
      // Exhaustiveness guard: adding a phase without handling it fails to compile.
      const unreachable: never = phase;
      throw new Error(`Unhandled phase: ${String(unreachable)}`);
    }
  }
}

/**
 * How long the given phase should last, in seconds, under a match config.
 * Returns null for phases that have no deadline at all.
 */
export interface PhaseDurationConfig {
  introSeconds: number;
  stageOneGuessSeconds: number;
  stageTwoExploreSeconds: number;
  stageTwoGuessSeconds: number;
  stageTwoTimerMode: 'split' | 'combined';
  resultsSeconds: number;
}

export function phaseDurationSeconds(
  phase: GamePhase,
  config: PhaseDurationConfig,
): number | null {
  switch (phase) {
    case 'STAGE_1_INTRO':
    case 'STAGE_2_INTRO':
      return config.introSeconds;
    case 'STAGE_1_PLAYING':
      return config.stageOneGuessSeconds;
    case 'STAGE_2_EXPLORING':
      return config.stageTwoExploreSeconds;
    case 'STAGE_2_GUESSING':
      // In combined mode the imagery and the map share one window, so the
      // guessing phase is a short grace period to lock in rather than a
      // second full timer.
      return config.stageTwoTimerMode === 'combined' ? 3 : config.stageTwoGuessSeconds;
    case 'STAGE_1_RESULTS':
    case 'STAGE_2_RESULTS':
      return config.resultsSeconds;
    case 'LOBBY':
    case 'FINAL_RESULTS':
      return null;
    default:
      return null;
  }
}

// -----------------------------------------------------------------------------
// Phase predicates used across the UI
// -----------------------------------------------------------------------------

export function isResultsPhase(phase: GamePhase): boolean {
  return phase === 'STAGE_1_RESULTS' || phase === 'STAGE_2_RESULTS';
}

export function isPlayingPhase(phase: GamePhase): boolean {
  return (
    phase === 'STAGE_1_PLAYING' ||
    phase === 'STAGE_2_EXPLORING' ||
    phase === 'STAGE_2_GUESSING'
  );
}

export function isStageTwo(phase: GamePhase): boolean {
  return PHASE_DEFINITIONS[phase].stage === 2;
}

export function isMatchOver(phase: GamePhase): boolean {
  return phase === 'FINAL_RESULTS';
}

/**
 * Whether a player may place or move a marker right now.
 *
 * Stage 2 in `combined` mode is the one case where the phase table alone is
 * not enough: the map is live during exploration, so guessing is permitted in
 * a phase whose static definition says otherwise.
 */
export function canGuess(phase: GamePhase, stageTwoTimerMode: 'split' | 'combined'): boolean {
  if (PHASE_DEFINITIONS[phase].acceptsGuesses) return true;
  return phase === 'STAGE_2_EXPLORING' && stageTwoTimerMode === 'combined';
}

/** Whether the guessing map should be visible on screen. */
export function shouldShowMap(phase: GamePhase, stageTwoTimerMode: 'split' | 'combined'): boolean {
  if (canGuess(phase, stageTwoTimerMode)) return true;
  return isResultsPhase(phase) || phase === 'FINAL_RESULTS';
}

/** Whether the street imagery viewer should be mounted. */
export function shouldShowImagery(phase: GamePhase): boolean {
  return phase === 'STAGE_2_EXPLORING';
}
