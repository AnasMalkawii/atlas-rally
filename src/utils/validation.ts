/**
 * Input validation.
 *
 * Every one of these rules is enforced again in SQL. This copy exists to give
 * immediate, friendly feedback in the UI - it is a convenience, never a
 * security boundary. Treat all client data as hostile; the database does.
 */

import { LOBBY_LIMITS, ROUND_LIMITS, TIMER_LIMITS } from '@/config/game';
import { isValidLatLng, type LatLng } from '@/utils/geo';

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): ValidationResult<T> => ({ ok: true, value });
const fail = <T>(error: string): ValidationResult<T> => ({ ok: false, error });

// -----------------------------------------------------------------------------
// Room codes
// -----------------------------------------------------------------------------

/**
 * Unambiguous alphabet: no O/0, no I/1/L. Room codes get read aloud across a
 * room or typed from a photo of someone's screen, and "was that an O or a
 * zero" is the single most common way a join fails.
 */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${LOBBY_LIMITS.roomCodeLength}}$`);

/** Uppercase, strip everything that cannot appear in a code. */
export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LOBBY_LIMITS.roomCodeLength);
}

export function validateRoomCode(input: string): ValidationResult<string> {
  const code = normalizeRoomCode(input);
  if (code.length === 0) return fail('Enter a room code.');
  if (code.length !== LOBBY_LIMITS.roomCodeLength) {
    return fail(`Room codes are ${LOBBY_LIMITS.roomCodeLength} characters.`);
  }
  if (!ROOM_CODE_PATTERN.test(code)) {
    return fail('That code contains characters we never use. Check for O/0 or I/1 mix-ups.');
  }
  return ok(code);
}

/**
 * Generate a room code. Uses crypto randomness where available so codes are
 * not guessable from timing - a predictable code would let a stranger walk
 * into your lobby.
 */
export function generateRoomCode(length = LOBBY_LIMITS.roomCodeLength): string {
  const alphabet = ROOM_CODE_ALPHABET;
  const out: string[] = [];

  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj?.getRandomValues) {
    const bytes = new Uint32Array(length);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      out.push(alphabet[bytes[i] % alphabet.length]);
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      out.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
  }

  return out.join('');
}

// -----------------------------------------------------------------------------
// Player + team names
// -----------------------------------------------------------------------------

// Strip control characters, zero-width characters and bidi overrides: they let
// a player render an invisible or layout-breaking name in the lobby list.
// Mirrored by sanitize_name() in SQL, which is the copy that actually enforces it.
// eslint-disable-next-line no-control-regex -- matching control characters is the entire point
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export function sanitizeName(input: string): string {
  return input.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
}

export function validatePlayerName(input: string): ValidationResult<string> {
  const name = sanitizeName(input);
  if (name.length < LOBBY_LIMITS.minPlayerNameLength) return fail('Enter a name.');
  if (name.length > LOBBY_LIMITS.maxPlayerNameLength) {
    return fail(`Names are up to ${LOBBY_LIMITS.maxPlayerNameLength} characters.`);
  }
  return ok(name);
}

export function validateTeamName(input: string): ValidationResult<string> {
  const name = sanitizeName(input);
  if (name.length < 1) return fail('Enter a team name.');
  if (name.length > LOBBY_LIMITS.maxTeamNameLength) {
    return fail(`Team names are up to ${LOBBY_LIMITS.maxTeamNameLength} characters.`);
  }
  return ok(name);
}

// -----------------------------------------------------------------------------
// Identifiers
// -----------------------------------------------------------------------------

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function validateUuid(value: unknown, label = 'id'): ValidationResult<string> {
  if (!isUuid(value)) return fail(`Invalid ${label}.`);
  return ok(value);
}

// -----------------------------------------------------------------------------
// Coordinates
// -----------------------------------------------------------------------------

export function validateCoordinates(value: unknown): ValidationResult<LatLng> {
  if (!isValidLatLng(value)) {
    return fail('That guess is not a valid location on Earth.');
  }
  return ok(value);
}

// -----------------------------------------------------------------------------
// Match configuration
// -----------------------------------------------------------------------------

export interface MatchConfigInput {
  stageOneRounds: number;
  stageTwoRounds: number;
  stageOneGuessSeconds: number;
  stageTwoTimerMode: 'split' | 'combined';
  stageTwoExploreSeconds: number;
  stageTwoGuessSeconds: number;
  resultsSeconds: number;
  introSeconds: number;
  autoAdvance: boolean;
  teamScoringMode: 'best' | 'average' | 'sum';
}

function inRange(n: unknown, min: number, max: number): boolean {
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
}

export function validateMatchConfig(input: MatchConfigInput): ValidationResult<MatchConfigInput> {
  // Stage 2 may be set to zero rounds (a flags-only match), but stage 1 may
  // not - a match has to contain something.
  if (!inRange(input.stageOneRounds, ROUND_LIMITS.minRoundsPerStage, ROUND_LIMITS.maxRoundsPerStage)) {
    return fail(
      `Stage 1 needs between ${ROUND_LIMITS.minRoundsPerStage} and ${ROUND_LIMITS.maxRoundsPerStage} rounds.`,
    );
  }
  if (!inRange(input.stageTwoRounds, 0, ROUND_LIMITS.maxRoundsPerStage)) {
    return fail(`Stage 2 allows up to ${ROUND_LIMITS.maxRoundsPerStage} rounds.`);
  }
  if (
    !inRange(input.stageOneGuessSeconds, TIMER_LIMITS.minGuessSeconds, TIMER_LIMITS.maxGuessSeconds)
  ) {
    return fail(
      `Stage 1 timer must be ${TIMER_LIMITS.minGuessSeconds}-${TIMER_LIMITS.maxGuessSeconds} seconds.`,
    );
  }
  if (input.stageTwoTimerMode !== 'split' && input.stageTwoTimerMode !== 'combined') {
    return fail('Invalid Stage 2 timer mode.');
  }
  if (
    !inRange(
      input.stageTwoExploreSeconds,
      TIMER_LIMITS.minExploreSeconds,
      TIMER_LIMITS.maxExploreSeconds,
    )
  ) {
    return fail(
      `Exploration time must be ${TIMER_LIMITS.minExploreSeconds}-${TIMER_LIMITS.maxExploreSeconds} seconds.`,
    );
  }
  if (
    !inRange(input.stageTwoGuessSeconds, TIMER_LIMITS.minGuessSeconds, TIMER_LIMITS.maxGuessSeconds)
  ) {
    return fail(
      `Stage 2 guess time must be ${TIMER_LIMITS.minGuessSeconds}-${TIMER_LIMITS.maxGuessSeconds} seconds.`,
    );
  }
  if (
    !inRange(input.resultsSeconds, TIMER_LIMITS.minResultsSeconds, TIMER_LIMITS.maxResultsSeconds)
  ) {
    return fail(
      `Results screens must last ${TIMER_LIMITS.minResultsSeconds}-${TIMER_LIMITS.maxResultsSeconds} seconds.`,
    );
  }
  if (!inRange(input.introSeconds, TIMER_LIMITS.minIntroSeconds, TIMER_LIMITS.maxIntroSeconds)) {
    return fail(`Intro must be ${TIMER_LIMITS.minIntroSeconds}-${TIMER_LIMITS.maxIntroSeconds} seconds.`);
  }
  if (typeof input.autoAdvance !== 'boolean') {
    return fail('Invalid auto-advance setting.');
  }
  if (!['best', 'average', 'sum'].includes(input.teamScoringMode)) {
    return fail('Invalid team scoring mode.');
  }

  return ok(input);
}

export function validateTeamCount(count: number): ValidationResult<number> {
  if (!inRange(count, LOBBY_LIMITS.minTeams, LOBBY_LIMITS.maxTeams)) {
    return fail(`Choose between ${LOBBY_LIMITS.minTeams} and ${LOBBY_LIMITS.maxTeams} teams.`);
  }
  return ok(count);
}
