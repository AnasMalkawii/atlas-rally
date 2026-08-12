/**
 * Owns the "place a pin, then lock it" interaction for both stages.
 *
 * Two behaviours here matter more than they look:
 *
 * 1. Moving the pin is persisted to the server *unlocked*. That is what makes
 *    the brief's auto-lock-on-expiry work: when the timer runs out the server
 *    already holds the player's latest position and can score it, even though
 *    they never pressed the button.
 *
 * 2. Persisting is debounced. Dragging a marker fires continuously, and
 *    writing every intermediate position would flood both the database and
 *    the free plan's realtime budget for no gameplay benefit.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import * as api from '@/services/gameService';
import { GameError } from '@/services/gameService';
import { useGameStore, selectLocalGuess, selectLocalPlayer } from '@/store/gameStore';
import { canSubmitGuess, explainRejection, type GuessVerdict } from '@/engine/guessRules';
import { serverNow } from '@/lib/clock';
import { playSound } from '@/lib/sound';
import type { LatLng } from '@/utils/geo';

const PERSIST_DEBOUNCE_MS = 450;

export interface Guessing {
  /** Where the player's pin currently is, or null. */
  pin: LatLng | null;
  /** True once the guess is committed and can no longer be moved. */
  locked: boolean;
  /** Whether the map should accept input right now. */
  canPlace: boolean;
  /** True while a lock request is in flight. */
  submitting: boolean;
  error: string | null;
  place: (point: LatLng) => void;
  lock: () => Promise<void>;
}

export function useGuessing(): Guessing {
  const match = useGameStore((s) => s.match);
  const rounds = useGameStore((s) => s.rounds);
  const pendingGuess = useGameStore((s) => s.pendingGuess);
  const setPendingGuess = useGameStore((s) => s.setPendingGuess);
  const localPlayerId = useGameStore((s) => s.localPlayerId);
  const guesses = useGameStore((s) => s.guesses);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);
  const latestPinRef = useRef<LatLng | null>(null);

  const roundId = match?.currentRoundId ?? null;
  const round = roundId ? rounds.find((r) => r.id === roundId) : null;

  const players = useGameStore((s) => s.players);

  const snapshot = {
    room: null,
    teams: [],
    players,
    match: match ?? null,
    rounds,
    guesses,
    scores: [],
    localPlayerId,
  };

  const serverGuess = selectLocalGuess(snapshot);
  const localPlayer = selectLocalPlayer(snapshot);

  const locked = Boolean(serverGuess?.locked) || Boolean(pendingGuess?.locked);

  // One shared rule set with the server, so the UI never offers an action the
  // database is going to refuse. Memoised because it feeds `lock`'s dependency
  // list - a fresh object each render would rebuild that callback constantly.
  const verdict = useMemo<GuessVerdict>(() => {
    if (!match) return { allowed: false, reason: 'no_round' };

    return canSubmitGuess({
      phase: match.phase,
      stageTwoTimerMode: match.config.stageTwoTimerMode,
      roundId,
      currentRoundId: match.currentRoundId,
      roundStatus: round?.status ?? null,
      roundEndsAt: round?.endsAt ?? null,
      now: serverNow(),
      alreadyLocked: locked,
      hasTeam: Boolean(localPlayer?.teamId),
    });
  }, [
    match,
    roundId,
    round?.status,
    round?.endsAt,
    locked,
    localPlayer?.teamId,
  ]);

  const canPlace = verdict.allowed;

  // --- Restore a pin after a refresh ---------------------------------------
  // A player who reloads mid-round should find their marker where they left it.
  useEffect(() => {
    if (!roundId || !localPlayerId || pendingGuess) return;

    let cancelled = false;
    void api
      .fetchOwnGuessCoords(roundId, localPlayerId)
      .then((coords) => {
        if (cancelled || !coords) return;
        setPendingGuess({ ...coords, locked: Boolean(serverGuess?.locked) });
      })
      .catch(() => {
        /* nothing to restore - the player simply has not guessed yet */
      });

    return () => {
      cancelled = true;
    };
    // Deliberately keyed on the round only: re-running when pendingGuess
    // changes would fight the player's own dragging.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundId, localPlayerId]);

  // --- Clear the debounce when the round changes ---------------------------
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [roundId]);

  const place = useCallback(
    (point: LatLng) => {
      if (!roundId || !canPlace) return;

      setError(null);
      // Only on the first drop, not on every drag frame while adjusting.
      if (!latestPinRef.current) playSound('place');
      setPendingGuess({ ...point, locked: false });
      latestPinRef.current = point;

      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        const pin = latestPinRef.current;
        if (!pin) return;
        void api.submitGuess(roundId, pin.lat, pin.lng, false).catch(() => {
          // A rejected intermediate save is not worth interrupting the player
          // for - the lock press is the one that has to succeed, and it
          // reports its own errors.
        });
      }, PERSIST_DEBOUNCE_MS);
    },
    [roundId, canPlace, setPendingGuess],
  );

  const lock = useCallback(async () => {
    if (!roundId || !pendingGuess) return;

    if (!verdict.allowed) {
      // Locked is the expected end state, not an error worth shouting about.
      if (verdict.reason !== 'already_locked') {
        setError(explainRejection(verdict.reason));
        playSound('error');
      }
      return;
    }

    // Cancel any queued unlocked write so it cannot land after the lock and
    // get rejected (or worse, race it).
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.submitGuess(roundId, pendingGuess.lat, pendingGuess.lng, true);
      setPendingGuess({ ...pendingGuess, locked: true });
      playSound('lock');
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not lock your guess.');
      playSound('error');
    } finally {
      setSubmitting(false);
    }
  }, [roundId, pendingGuess, verdict, setPendingGuess]);

  return {
    pin: pendingGuess ? { lat: pendingGuess.lat, lng: pendingGuess.lng } : null,
    locked,
    canPlace,
    submitting,
    error,
    place,
    lock,
  };
}
