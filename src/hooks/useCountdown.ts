/**
 * Countdown driven by the calibrated server clock.
 *
 * Note what this hook does NOT do: it never counts down locally from a
 * starting value. It repeatedly asks "how far is it from now to the server's
 * deadline", so a backgrounded tab, a throttled timer or a paused phone all
 * resolve to the correct remaining time the instant they wake up.
 */

import { useEffect, useState } from 'react';
import { msUntil } from '@/lib/clock';

export interface Countdown {
  /** Whole seconds remaining, rounded up. Null when there is no deadline. */
  seconds: number | null;
  /** Fractional milliseconds remaining, for smooth ring animation. */
  ms: number | null;
  /** 0..1 of the phase elapsed, for progress rings. Null without a start. */
  progress: number | null;
  expired: boolean;
}

export function useCountdown(endsAt: string | null, startedAt?: string | null): Countdown {
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (!endsAt) return;

    // ~15fps. Fast enough for a smooth ring, slow enough that a phone with a
    // timer on screen for 90 seconds does not burn noticeable battery.
    const id = window.setInterval(() => forceRender((n) => n + 1), 66);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const ms = msUntil(endsAt);

  let progress: number | null = null;
  if (startedAt && endsAt) {
    const start = Date.parse(startedAt);
    const end = Date.parse(endsAt);
    const total = end - start;
    if (total > 0 && ms !== null) {
      progress = Math.min(1, Math.max(0, 1 - ms / total));
    }
  }

  return {
    seconds: ms === null ? null : Math.ceil(ms / 1000),
    ms,
    progress,
    expired: ms !== null && ms <= 0,
  };
}
