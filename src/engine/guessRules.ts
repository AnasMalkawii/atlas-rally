/**
 * Rules governing whether a guess may be accepted.
 *
 * These mirror the checks inside the `submit_guess` SQL function one for one.
 * The database's copy is the one that enforces anything - a modified client
 * can call the RPC directly, so nothing here is a security control. What this
 * module buys is a client that knows *why* it cannot submit, so the UI can say
 * "time is up" instead of firing a doomed request and surfacing whatever the
 * server said.
 *
 * Keeping the rules in one named place also makes them testable, which matters
 * because "can this guess be accepted" is the single most consequential
 * question in the game.
 */

import { canGuess, type GamePhase } from '@/engine/stateMachine';
import type { RoundStatus } from '@/types/game';
import { isValidLatLng, type LatLng } from '@/utils/geo';

/**
 * Latency grace, matching `c_grace_secs` in submit_guess.
 *
 * A player who taps Lock at T-0.05s should not lose their guess to their own
 * round trip. This is not exploitable: a round's status flips to 'resolved'
 * the instant it is scored, and that check has no grace at all.
 */
export const SUBMIT_GRACE_MS = 1500;

export type GuessRejection =
  | 'no_round'
  | 'not_current_round'
  | 'round_closed'
  | 'wrong_phase'
  | 'deadline_passed'
  | 'already_locked'
  | 'spectating'
  | 'invalid_coordinates';

export interface GuessAttempt {
  phase: GamePhase;
  stageTwoTimerMode: 'split' | 'combined';
  roundId: string | null;
  currentRoundId: string | null;
  roundStatus: RoundStatus | null;
  /** ISO timestamp after which the round stops accepting guesses. */
  roundEndsAt: string | null;
  /** Server-corrected current time, in epoch ms. */
  now: number;
  alreadyLocked: boolean;
  hasTeam: boolean;
  coordinates?: LatLng | null;
}

export type GuessVerdict = { allowed: true } | { allowed: false; reason: GuessRejection };

const ALLOW: GuessVerdict = { allowed: true };
const deny = (reason: GuessRejection): GuessVerdict => ({ allowed: false, reason });

export function canSubmitGuess(attempt: GuessAttempt): GuessVerdict {
  if (!attempt.roundId) return deny('no_round');

  // Guessing at a round that is not in play - a stale tab, or a tampered call.
  if (attempt.currentRoundId !== attempt.roundId) return deny('not_current_round');

  if (attempt.roundStatus !== 'active') return deny('round_closed');

  if (!attempt.hasTeam) return deny('spectating');

  if (!canGuess(attempt.phase, attempt.stageTwoTimerMode)) return deny('wrong_phase');

  if (attempt.alreadyLocked) return deny('already_locked');

  if (attempt.roundEndsAt) {
    const deadline = Date.parse(attempt.roundEndsAt);
    if (Number.isFinite(deadline) && attempt.now > deadline + SUBMIT_GRACE_MS) {
      return deny('deadline_passed');
    }
  }

  if (attempt.coordinates !== undefined && !isValidLatLng(attempt.coordinates)) {
    return deny('invalid_coordinates');
  }

  return ALLOW;
}

/** Player-facing copy for a rejection. */
export function explainRejection(reason: GuessRejection): string {
  switch (reason) {
    case 'no_round':
      return 'There is no round in play right now.';
    case 'not_current_round':
      return 'That round has moved on.';
    case 'round_closed':
      return 'That round is already closed.';
    case 'wrong_phase':
      return 'Guessing is not open yet.';
    case 'deadline_passed':
      return 'Time is up for this round.';
    case 'already_locked':
      return 'Your guess is already locked in.';
    case 'spectating':
      return 'You are spectating - join a team to play the next match.';
    case 'invalid_coordinates':
      return 'That is not a valid location on Earth.';
    default:
      return 'That guess could not be accepted.';
  }
}
