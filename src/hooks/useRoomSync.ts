/**
 * Keeps the local store in step with the server.
 *
 * Three mechanisms, each covering the others' failure modes:
 *
 *  1. Realtime (postgres_changes) - the fast path. Sub-second propagation of
 *     joins, ready flags, phase changes and locked guesses.
 *  2. Heartbeat - proves this client is alive, drives host migration, and
 *     doubles as the clock-calibration sample.
 *  3. Tick - asks the server to advance the match once a deadline passes.
 *     Realtime alone cannot do this: nothing changes in the database when a
 *     timer expires, so *somebody* has to ask.
 *
 * Row Level Security means a subscription only ever delivers rows from the
 * caller's own room, so these subscriptions need no room filter to be safe.
 */

import { useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { recordClockSample, serverNow } from '@/lib/clock';
import { PRESENCE, TICK } from '@/config/game';
import * as api from '@/services/gameService';
import {
  toGuess,
  toMatch,
  toPlayer,
  toRoom,
  toRound,
  toTeam,
  toTeamRoundScore,
} from '@/services/mappers';
import { useGameStore } from '@/store/gameStore';

/* eslint-disable @typescript-eslint/no-explicit-any -- realtime payloads are untyped */

export function useRoomSync(roomId: string | null): void {
  const channelRef = useRef<RealtimeChannel | null>(null);
  // Read through refs inside intervals so the timers never need re-creating
  // when the match object changes - re-subscribing every phase would be a
  // pointless storm of websocket churn.
  const matchIdRef = useRef<string | null>(null);
  const isHostRef = useRef(false);
  const tickInFlight = useRef(false);

  // ---------------------------------------------------------------------------
  // Initial load + realtime subscription
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!roomId) return;

    const store = useGameStore.getState();
    let cancelled = false;

    async function loadAll() {
      try {
        store.setConnection('connecting');

        const [room, teams, players] = await Promise.all([
          api.fetchRoom(roomId!),
          api.fetchTeams(roomId!),
          api.fetchPlayers(roomId!),
        ]);
        if (cancelled) return;

        store.setRoom(room);
        store.setTeams(teams);
        store.setPlayers(players);

        if (room?.currentMatchId) {
          await loadMatch(room.currentMatchId);
        } else {
          store.setMatch(null);
          store.setRounds([]);
          store.setGuesses([]);
          store.setScores([]);
        }

        if (!cancelled) store.setConnection('connected');
      } catch (error) {
        if (!cancelled) {
          store.setError(error instanceof Error ? error.message : 'Failed to load the room.');
          store.setConnection('offline');
        }
      }
    }

    async function loadMatch(matchId: string) {
      const [match, rounds, scores] = await Promise.all([
        api.fetchMatch(matchId),
        api.fetchRounds(matchId),
        api.fetchScores(matchId),
      ]);
      if (cancelled) return;

      store.setMatch(match);
      store.setRounds(rounds);
      store.setScores(scores);
      matchIdRef.current = matchId;

      if (match?.currentRoundId) {
        const guesses = await api.fetchGuesses(match.currentRoundId);
        if (!cancelled) store.setGuesses(guesses);
      }
    }

    void loadAll();

    // --- Realtime ------------------------------------------------------------
    const channel = supabase
      .channel(`room:${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, (payload: any) => {
        if (payload.eventType === 'DELETE') return;
        const room = toRoom(payload.new);
        if (room.id !== roomId) return;

        const previousMatchId = useGameStore.getState().room?.currentMatchId ?? null;
        useGameStore.getState().setRoom(room);

        // A match just started (or was reset): pull the whole match down.
        if (room.currentMatchId && room.currentMatchId !== previousMatchId) {
          void loadMatch(room.currentMatchId);
        } else if (!room.currentMatchId && previousMatchId) {
          const s = useGameStore.getState();
          s.setMatch(null);
          s.setRounds([]);
          s.setGuesses([]);
          s.setPendingGuess(null);
          matchIdRef.current = null;
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, (payload: any) => {
        const s = useGameStore.getState();
        if (payload.eventType === 'DELETE') {
          if (payload.old?.id) s.removeTeam(payload.old.id);
          return;
        }
        s.upsertTeam(toTeam(payload.new));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, (payload: any) => {
        const s = useGameStore.getState();
        if (payload.eventType === 'DELETE') {
          if (payload.old?.id) {
            s.setPlayers(s.players.filter((p) => p.id !== payload.old.id));
          }
          return;
        }
        s.upsertPlayer(toPlayer(payload.new));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, (payload: any) => {
        if (payload.eventType === 'DELETE') return;
        const match = toMatch(payload.new);
        const s = useGameStore.getState();
        if (s.roomId && match.roomId !== s.roomId) return;

        const previousRoundId = s.match?.currentRoundId ?? null;
        s.setMatch(match);
        matchIdRef.current = match.id;

        // New round: clear last round's pins and pull the new round's rows.
        // The round row itself may arrive by realtime a moment later, but
        // fetching is what guarantees we have it before rendering.
        if (match.currentRoundId && match.currentRoundId !== previousRoundId) {
          s.setPendingGuess(null);
          s.setGuesses([]);
          void api.fetchRounds(match.id).then((rounds) => {
            useGameStore.getState().setRounds(rounds);
          });
          void api.fetchGuesses(match.currentRoundId).then((guesses) => {
            useGameStore.getState().setGuesses(guesses);
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds' }, (payload: any) => {
        if (payload.eventType === 'DELETE') return;
        const round = toRound(payload.new);
        const s = useGameStore.getState();
        if (matchIdRef.current && round.matchId !== matchIdRef.current) return;
        s.upsertRound(round);

        // A resolved round carries the answer, so this is also the moment the
        // scored guesses become worth having.
        if (round.status === 'resolved') {
          void api.fetchGuesses(round.id).then((guesses) => {
            useGameStore.getState().setGuesses(guesses);
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guesses' }, (payload: any) => {
        if (payload.eventType === 'DELETE') return;
        const guess = toGuess(payload.new);
        const s = useGameStore.getState();
        // Ignore guesses from a round we are no longer showing.
        const relevant =
          s.match?.currentRoundId === guess.roundId ||
          s.rounds.some((r) => r.id === guess.roundId && r.status === 'resolved');
        if (relevant) s.upsertGuess(guess);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_round_scores' },
        (payload: any) => {
          if (payload.eventType === 'DELETE') return;
          useGameStore.getState().upsertScore(toTeamRoundScore(payload.new));
        },
      )
      .subscribe((status) => {
        const s = useGameStore.getState();
        if (status === 'SUBSCRIBED') {
          s.setConnection('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          s.setConnection('reconnecting');
        } else if (status === 'CLOSED') {
          s.setConnection('reconnecting');
        }
      });

    channelRef.current = channel;

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [roomId]);

  // ---------------------------------------------------------------------------
  // Heartbeat: liveness, host migration, and clock calibration
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!roomId) return;

    let stopped = false;

    async function beat() {
      if (stopped) return;
      const sentAt = Date.now();
      try {
        const result = await api.heartbeat(roomId!);
        recordClockSample(sentAt, result.serverTime, Date.now());

        const s = useGameStore.getState();
        if (s.connection !== 'connected') s.setConnection('connected');
      } catch {
        // A failed heartbeat is normal on a flaky connection. Realtime's own
        // reconnect handles recovery; we only surface the status.
        const s = useGameStore.getState();
        if (s.connection === 'connected') s.setConnection('reconnecting');
      }
    }

    void beat();
    const id = window.setInterval(beat, PRESENCE.heartbeatIntervalMs);

    // Coming back from a locked phone should resync immediately rather than
    // waiting out the interval.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void beat();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [roomId]);

  // ---------------------------------------------------------------------------
  // Tick: drive the match past its deadlines
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!roomId) return;

    const unsubscribe = useGameStore.subscribe((state) => {
      matchIdRef.current = state.match?.id ?? null;
      isHostRef.current = Boolean(
        state.room?.hostPlayerId && state.room.hostPlayerId === state.localPlayerId,
      );
    });

    const id = window.setInterval(async () => {
      const state = useGameStore.getState();
      const match = state.match;
      if (!match || match.status !== 'active' || !match.phaseEndsAt) return;

      const overdueMs = serverNow() - Date.parse(match.phaseEndsAt);
      if (overdueMs < 0) return;

      // The host drives the match. Everyone else waits a beat and only steps in
      // if the host has gone quiet - that keeps this to one request per
      // deadline in the normal case instead of one per player.
      if (!isHostRef.current && overdueMs < TICK.nonHostGraceMs) return;

      if (tickInFlight.current) return;
      tickInFlight.current = true;
      try {
        await api.tickMatch(match.id);
      } catch {
        // Losing a tick race is expected and harmless: the winner already
        // advanced the match and realtime will tell us about it.
      } finally {
        tickInFlight.current = false;
      }
    }, TICK.intervalMs);

    return () => {
      window.clearInterval(id);
      unsubscribe();
    };
  }, [roomId]);
}
