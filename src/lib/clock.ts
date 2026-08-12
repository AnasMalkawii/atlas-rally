/**
 * Server clock calibration.
 *
 * Every deadline in the game is a server timestamp. Browser clocks routinely
 * disagree with a server by seconds - occasionally by minutes - so rendering a
 * countdown against `Date.now()` would give two players in the same room
 * visibly different timers, and would let a device with a slow clock believe
 * it still had time to guess after the round had closed.
 *
 * The fix is the standard NTP-style offset estimate: time a round trip, assume
 * latency is roughly symmetric, and keep the sample with the lowest round-trip
 * time (least contaminated by network jitter).
 */

import { TICK } from '@/config/game';

interface Sample {
  offsetMs: number;
  roundTripMs: number;
}

const samples: Sample[] = [];
let bestOffsetMs = 0;
let calibrated = false;

/**
 * Feeds one measurement into the estimate.
 *
 * @param requestSentAt   performance-corrected local time the call left
 * @param serverIso       the timestamp the server reported
 * @param responseAt      local time the response arrived
 */
export function recordClockSample(
  requestSentAt: number,
  serverIso: string,
  responseAt: number,
): void {
  const serverMs = Date.parse(serverIso);
  if (!Number.isFinite(serverMs)) return;

  const roundTripMs = responseAt - requestSentAt;
  if (roundTripMs < 0 || roundTripMs > 10_000) return;

  // Assume the server produced its timestamp at the midpoint of the round trip.
  const localMidpoint = requestSentAt + roundTripMs / 2;
  const offsetMs = serverMs - localMidpoint;

  samples.push({ offsetMs, roundTripMs });
  if (samples.length > TICK.clockSamples) samples.shift();

  // Lowest round-trip time is the least noisy sample, so trust that one.
  bestOffsetMs = samples.reduce((best, s) => (s.roundTripMs < best.roundTripMs ? s : best)).offsetMs;
  calibrated = true;
}

/** Current best estimate of server time, in epoch milliseconds. */
export function serverNow(): number {
  return Date.now() + bestOffsetMs;
}

/** Milliseconds until an ISO deadline, floored at zero. Null if no deadline. */
export function msUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  return Math.max(0, target - serverNow());
}

/** Whole seconds remaining, rounded up so "1" shows for the final second. */
export function secondsUntil(iso: string | null | undefined): number | null {
  const ms = msUntil(iso);
  return ms === null ? null : Math.ceil(ms / 1000);
}

export function isClockCalibrated(): boolean {
  return calibrated;
}

export function clockOffsetMs(): number {
  return bestOffsetMs;
}

/** Test seam. */
export function resetClock(): void {
  samples.length = 0;
  bestOffsetMs = 0;
  calibrated = false;
}
