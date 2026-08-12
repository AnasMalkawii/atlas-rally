/**
 * Atlas Rally - centralized game configuration.
 *
 * This module is the single source of truth for every tunable number in the
 * game. Nothing else in the codebase should hard-code a scoring constant, a
 * timer bound, or a lobby limit.
 *
 * IMPORTANT: the authoritative implementations of scoring and timing live in
 * PostgreSQL (see supabase/migrations/0003_functions.sql), because the client
 * cannot be trusted. The constants below are mirrored there. `scoring.parity
 * .test.ts` reads the SQL file and asserts the two copies agree, so drift
 * fails the build rather than silently changing gameplay.
 */

// -----------------------------------------------------------------------------
// Lobby + match shape
// -----------------------------------------------------------------------------

export const LOBBY_LIMITS = {
  /** A match needs at least one team; the board holds at most eight. */
  minTeams: 1,
  maxTeams: 8,
  /** Hard cap per team, enforced in SQL on every join. */
  maxPlayersPerTeam: 3,
  /** 8 teams x 3 players. Also enforced in SQL. */
  maxPlayersPerRoom: 24,
  minPlayerNameLength: 1,
  maxPlayerNameLength: 16,
  maxTeamNameLength: 18,
  roomCodeLength: 6,
} as const;

export const ROUND_LIMITS = {
  minRoundsPerStage: 1,
  maxRoundsPerStage: 15,
} as const;

export const TIMER_LIMITS = {
  minGuessSeconds: 5,
  maxGuessSeconds: 300,
  minExploreSeconds: 10,
  maxExploreSeconds: 600,
  minResultsSeconds: 3,
  maxResultsSeconds: 60,
  minIntroSeconds: 0,
  maxIntroSeconds: 30,
} as const;

/** Timer presets offered as one-tap buttons in the lobby. */
export const TIMER_PRESETS = [15, 30, 45, 60, 90] as const;

// -----------------------------------------------------------------------------
// Scoring
// -----------------------------------------------------------------------------

/**
 * Scoring model: exponential decay on great-circle distance.
 *
 *   points = MAX                                  when d <= perfectRadiusKm
 *   points = MAX * e^(-(d - perfectRadiusKm) / scaleKm)   otherwise
 *
 * Why exponential rather than linear: a linear falloff makes every guess in
 * the wrong hemisphere score identically zero, which kills the tension of
 * "how wrong was I". Exponential decay keeps a long, readable tail - a guess
 * 2000km out still banks a meaningful ~1300 points - which matches the brief's
 * instruction not to be overly punishing.
 *
 * `scaleKm` is the distance at which you keep 1/e (~37%) of the maximum.
 */
export const SCORING = {
  maxPointsPerRound: 5000,

  stageOne: {
    /** Country-location guessing is coarse, so the bullseye is generous. */
    perfectRadiusKm: 50,
    scaleKm: 1600,
  },

  stageTwo: {
    /** Street imagery gives real clues, so precision is rewarded harder. */
    perfectRadiusKm: 25,
    scaleKm: 1400,
  },

  /** Scores below this round down to 0 to avoid noisy 1-2 point results. */
  minimumAwardedPoints: 10,
} as const;

/**
 * How a team's round score is derived from its players' individual guesses.
 * The brief specifies `best`; the other modes exist so the model can be
 * changed from one place without touching scoring, UI, or SQL call sites.
 */
export type TeamScoringMode = 'best' | 'average' | 'sum';

export const DEFAULT_TEAM_SCORING_MODE: TeamScoringMode = 'best';

// -----------------------------------------------------------------------------
// Match configuration defaults
// -----------------------------------------------------------------------------

export const DEFAULT_MATCH_CONFIG = {
  stageOneRounds: 5,
  stageTwoRounds: 5,

  /** Stage 1: single window to look at the flag and place a pin. */
  stageOneGuessSeconds: 30,

  /**
   * Stage 2 timing model.
   *  - `split`    : explore the imagery, then the map appears for a short
   *                 guessing window. (Recommended, and the default.)
   *  - `combined` : one window covering both; the map is available throughout.
   */
  stageTwoTimerMode: 'split' as StageTwoTimerMode,
  stageTwoExploreSeconds: 30,
  stageTwoGuessSeconds: 15,

  /** Seconds the round-results screen stays up before auto-advancing. */
  resultsSeconds: 12,
  /** "Stage 1 - Flags" splash before the first round of a stage. */
  introSeconds: 5,

  /** When false, the host must press "Next round" to leave a results screen. */
  autoAdvance: true,

  teamScoringMode: DEFAULT_TEAM_SCORING_MODE,
} as const;

export type StageTwoTimerMode = 'split' | 'combined';

// -----------------------------------------------------------------------------
// Connection / liveness
// -----------------------------------------------------------------------------

export const PRESENCE = {
  /** How often each client pings the server to prove it is alive. */
  heartbeatIntervalMs: 10_000,
  /** No heartbeat for this long => the player renders as disconnected. */
  staleAfterSeconds: 30,
  /**
   * A disconnected host keeps the crown this long before the room migrates
   * host to the longest-connected remaining player. Generous on purpose:
   * a phone locking its screen should not cost you the room.
   */
  hostGraceSeconds: 45,
} as const;

export const TICK = {
  /** How often clients re-check whether the authoritative deadline passed. */
  intervalMs: 1000,
  /**
   * Non-host clients wait this long past a deadline before nudging the server
   * themselves. The host normally drives the match; this is the safety net for
   * when the host's tab is backgrounded or their connection dropped.
   */
  nonHostGraceMs: 1500,
  /** Clock-offset samples kept when estimating server time. */
  clockSamples: 5,
} as const;

// -----------------------------------------------------------------------------
// Map defaults
// -----------------------------------------------------------------------------

export const MAP_DEFAULTS = {
  center: [12, 25] as [number, number],
  zoom: 1.1,
  minZoom: 0.4,
  maxZoom: 16,
} as const;

/** Team colours, in assignment order. Chosen for contrast on a dark map. */
export const TEAM_COLORS = [
  '#38bdf8', // sky
  '#fb7185', // rose
  '#4ade80', // green
  '#fbbf24', // amber
  '#a78bfa', // violet
  '#2dd4bf', // teal
  '#f472b6', // pink
  '#fb923c', // orange
] as const;

export const TEAM_NAMES = [
  'North Star',
  'Red Meridian',
  'Green Compass',
  'Amber Dune',
  'Violet Summit',
  'Teal Current',
  'Pink Horizon',
  'Orange Basin',
] as const;
