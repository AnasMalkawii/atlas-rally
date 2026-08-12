import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { advancePhase, phaseDurationSeconds, type GamePhase } from '@/engine/stateMachine';
import { canSubmitGuess, SUBMIT_GRACE_MS } from '@/engine/guessRules';
import { scoreRoundForTeams } from '@/utils/scoring';
import { computeStandings, type RoundScoreRow } from '@/utils/standings';
import { SCORING } from '@/config/game';
import type { RoundStatus } from '@/types/game';
import type { LatLng } from '@/utils/geo';

/**
 * Integration test: a whole match, played through the real engine modules.
 *
 * This drives the same functions the app uses - the state machine, the guess
 * admission rules, the scoring pipeline and the standings - through a full
 * two-stage match with a deadline expiring, a late submission being refused,
 * a duplicate submission being ignored and a player timing out entirely.
 *
 * What it deliberately does NOT do is re-implement the SQL. The authoritative
 * engine lives in PostgreSQL; this covers the shared rules and the sequencing
 * those rules produce. Parity of the scoring constants is asserted separately
 * in scoring.parity.test.ts.
 */

// -----------------------------------------------------------------------------
// A tiny in-memory match, wired to the real modules
// -----------------------------------------------------------------------------

interface Answer {
  label: string;
  point: LatLng;
}

const CONFIG = {
  stageOneRounds: 2,
  stageTwoRounds: 1,
  stageOneGuessSeconds: 30,
  stageTwoExploreSeconds: 30,
  stageTwoGuessSeconds: 15,
  stageTwoTimerMode: 'split' as const,
  resultsSeconds: 10,
  introSeconds: 5,
};

const ANSWERS: Record<string, Answer> = {
  '1-1': { label: 'Jordan', point: { lat: 31.6, lng: 36.2 } },
  '1-2': { label: 'Japan', point: { lat: 36.0, lng: 138.3 } },
  '2-1': { label: 'Lisbon, Portugal', point: { lat: 38.7223, lng: -9.1393 } },
};

const TEAMS = [
  { id: 'team-a', name: 'North Star', color: '#38bdf8' },
  { id: 'team-b', name: 'Red Meridian', color: '#fb7185' },
];

const PLAYERS = [
  { id: 'anas', name: 'Anas', teamId: 'team-a' },
  { id: 'ali', name: 'Ali', teamId: 'team-a' },
  { id: 'sara', name: 'Sara', teamId: 'team-b' },
];

class MatchSim {
  phase: GamePhase = 'LOBBY';
  roundNumber = 0;
  stage: 1 | 2 = 1;
  phaseEndsAt: number | null = null;
  roundEndsAt: string | null = null;
  roundStatus: RoundStatus | null = null;
  currentRoundId: string | null = null;

  /** roundId -> playerId -> pin. Enforces one guess per player per round. */
  readonly guesses = new Map<string, Map<string, { pin: LatLng; locked: boolean }>>();
  readonly scoreRows: RoundScoreRow[] = [];

  get roundKey(): string {
    return `${this.stage}-${this.roundNumber}`;
  }

  /** Mirrors tick_match: advance only when the deadline has genuinely passed. */
  tick(now: number): boolean {
    if (this.phaseEndsAt === null || now < this.phaseEndsAt) return false;
    this.advance(now);
    return true;
  }

  advance(now: number): void {
    // Leaving a guessing phase resolves the round, exactly as the SQL does.
    if (this.phase === 'STAGE_1_PLAYING' || this.phase === 'STAGE_2_GUESSING') {
      this.resolveRound();
    }

    const result = advancePhase({
      phase: this.phase,
      roundNumber: this.roundNumber,
      stageOneRounds: CONFIG.stageOneRounds,
      stageTwoRounds: CONFIG.stageTwoRounds,
      stageTwoTimerMode: CONFIG.stageTwoTimerMode,
    });

    this.phase = result.phase;
    this.roundNumber = result.roundNumber;
    this.stage = this.phase.startsWith('STAGE_2') ? 2 : 1;

    const duration = phaseDurationSeconds(this.phase, CONFIG);
    this.phaseEndsAt = duration === null ? null : now + duration * 1000;

    if (result.startsNewRound) {
      this.currentRoundId = this.roundKey;
      this.roundStatus = 'active';

      // A stage 2 round stays open across both exploring and guessing.
      const window =
        this.stage === 1
          ? CONFIG.stageOneGuessSeconds
          : CONFIG.stageTwoExploreSeconds + CONFIG.stageTwoGuessSeconds;
      this.roundEndsAt = new Date(now + window * 1000).toISOString();
    }
  }

  /** Mirrors submit_guess: check admission, then upsert one row per player. */
  submit(
    playerId: string,
    roundId: string,
    pin: LatLng,
    lock: boolean,
    now: number,
  ): { ok: boolean; reason?: string } {
    const player = PLAYERS.find((p) => p.id === playerId);
    const existing = this.guesses.get(roundId)?.get(playerId);

    const verdict = canSubmitGuess({
      phase: this.phase,
      stageTwoTimerMode: CONFIG.stageTwoTimerMode,
      roundId,
      currentRoundId: this.currentRoundId,
      roundStatus: this.roundStatus,
      roundEndsAt: this.roundEndsAt,
      now,
      alreadyLocked: Boolean(existing?.locked),
      hasTeam: Boolean(player?.teamId),
      coordinates: pin,
    });

    if (!verdict.allowed) return { ok: false, reason: verdict.reason };

    if (!this.guesses.has(roundId)) this.guesses.set(roundId, new Map());
    this.guesses.get(roundId)!.set(playerId, { pin, locked: lock });
    return { ok: true };
  }

  /** Mirrors resolve_round, including auto-locking whatever was on the map. */
  resolveRound(): void {
    const roundId = this.currentRoundId;
    if (!roundId || this.roundStatus === 'resolved') return;

    const answer = ANSWERS[roundId];
    const placed = this.guesses.get(roundId) ?? new Map();

    const results = scoreRoundForTeams(
      answer.point,
      this.stage,
      TEAMS.map((team) => ({
        teamId: team.id,
        players: PLAYERS.filter((p) => p.teamId === team.id).map((p) => ({
          playerId: p.id,
          playerName: p.name,
          guess: placed.get(p.id)?.pin ?? null,
        })),
      })),
      'best',
    );

    for (const result of results) {
      this.scoreRows.push({
        roundId,
        teamId: result.teamId,
        stage: this.stage,
        roundNumber: this.roundNumber,
        points: result.points,
        distanceKm: result.distanceKm,
        bestPlayerId: result.bestPlayerId,
      });
    }

    this.roundStatus = 'resolved';
  }
}

// -----------------------------------------------------------------------------

describe('full match flow', () => {
  let now = 0;
  const advanceClock = (seconds: number) => {
    now += seconds * 1000;
  };

  beforeEach(() => {
    now = Date.parse('2026-08-11T12:00:00.000Z');
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays two flag rounds and one street round through to final standings', () => {
    const sim = new MatchSim();

    // --- Host starts the match ---------------------------------------------
    sim.advance(now);
    expect(sim.phase).toBe('STAGE_1_INTRO');

    // --- Intro expires ------------------------------------------------------
    advanceClock(CONFIG.introSeconds);
    expect(sim.tick(now)).toBe(true);
    expect(sim.phase).toBe('STAGE_1_PLAYING');
    expect(sim.roundNumber).toBe(1);

    // --- Round 1: everyone guesses -----------------------------------------
    advanceClock(4);
    expect(sim.submit('anas', '1-1', { lat: 31.9, lng: 35.9 }, true, now).ok).toBe(true);
    expect(sim.submit('ali', '1-1', { lat: 25.0, lng: 45.0 }, true, now).ok).toBe(true);
    expect(sim.submit('sara', '1-1', { lat: 48.8, lng: 2.3 }, true, now).ok).toBe(true);

    // --- Timer expires, round resolves --------------------------------------
    advanceClock(CONFIG.stageOneGuessSeconds);
    expect(sim.tick(now)).toBe(true);
    expect(sim.phase).toBe('STAGE_1_RESULTS');

    const round1 = sim.scoreRows.filter((r) => r.roundId === '1-1');
    expect(round1).toHaveLength(2);

    const teamA1 = round1.find((r) => r.teamId === 'team-a')!;
    const teamB1 = round1.find((r) => r.teamId === 'team-b')!;

    // Anas was almost on top of Jordan, so team A takes full marks.
    expect(teamA1.points).toBe(SCORING.maxPointsPerRound);
    expect(teamA1.bestPlayerId).toBe('anas');
    // Paris is a long way from Amman.
    expect(teamB1.points).toBeLessThan(teamA1.points);

    // --- Results expire, round 2 begins -------------------------------------
    advanceClock(CONFIG.resultsSeconds);
    expect(sim.tick(now)).toBe(true);
    expect(sim.phase).toBe('STAGE_1_PLAYING');
    expect(sim.roundNumber).toBe(2);

    // --- Round 2: Ali never guesses ----------------------------------------
    advanceClock(3);
    sim.submit('anas', '1-2', { lat: 20, lng: 100 }, true, now);
    sim.submit('sara', '1-2', { lat: 35.7, lng: 139.7 }, true, now);

    advanceClock(CONFIG.stageOneGuessSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('STAGE_1_RESULTS');

    const round2 = sim.scoreRows.filter((r) => r.roundId === '1-2');
    const teamB2 = round2.find((r) => r.teamId === 'team-b')!;
    // Sara pinned Tokyo; Japan's reference point is close by.
    expect(teamB2.points).toBeGreaterThan(4000);

    // --- Into stage 2 -------------------------------------------------------
    advanceClock(CONFIG.resultsSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('STAGE_2_INTRO');

    advanceClock(CONFIG.introSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('STAGE_2_EXPLORING');
    expect(sim.stage).toBe(2);

    // The map is closed while exploring in split mode.
    advanceClock(5);
    const duringExploration = sim.submit('anas', '2-1', { lat: 38, lng: -9 }, false, now);
    expect(duringExploration.ok).toBe(false);
    expect(duringExploration.reason).toBe('wrong_phase');

    // --- Exploration ends, map appears --------------------------------------
    advanceClock(CONFIG.stageTwoExploreSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('STAGE_2_GUESSING');

    expect(sim.submit('anas', '2-1', { lat: 38.72, lng: -9.14 }, true, now).ok).toBe(true);
    expect(sim.submit('sara', '2-1', { lat: 40.4, lng: -3.7 }, true, now).ok).toBe(true);

    // --- Final round resolves ------------------------------------------------
    advanceClock(CONFIG.stageTwoGuessSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('STAGE_2_RESULTS');

    advanceClock(CONFIG.resultsSeconds);
    sim.tick(now);
    expect(sim.phase).toBe('FINAL_RESULTS');
    expect(sim.phaseEndsAt).toBeNull();

    // --- Standings ------------------------------------------------------------
    const standings = computeStandings(TEAMS, sim.scoreRows);

    expect(standings).toHaveLength(2);
    expect(standings[0].rank).toBe(1);
    expect(standings.every((s) => s.stageOneScore + s.stageTwoScore === s.totalScore)).toBe(true);

    // Three rounds were scored for each team.
    expect(sim.scoreRows).toHaveLength(6);

    const totalRoundsWon = standings.reduce((sum, s) => sum + s.roundsWon, 0);
    expect(totalRoundsWon).toBeGreaterThanOrEqual(3);
  });
});

// -----------------------------------------------------------------------------
// The rules that stop cheating
// -----------------------------------------------------------------------------

describe('guess admission rules', () => {
  const now = Date.parse('2026-08-11T12:00:00.000Z');

  const base = {
    phase: 'STAGE_1_PLAYING' as GamePhase,
    stageTwoTimerMode: 'split' as const,
    roundId: 'r1',
    currentRoundId: 'r1',
    roundStatus: 'active' as RoundStatus,
    roundEndsAt: new Date(now + 10_000).toISOString(),
    now,
    alreadyLocked: false,
    hasTeam: true,
  };

  it('accepts a normal guess', () => {
    expect(canSubmitGuess(base).allowed).toBe(true);
  });

  it('refuses a submission after the deadline', () => {
    const late = { ...base, now: now + 20_000 };
    const verdict = canSubmitGuess(late);
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('deadline_passed');
  });

  it('allows a submission inside the latency grace window', () => {
    // Tapping Lock at T-0 with 300ms of network latency must still count.
    const justLate = { ...base, now: Date.parse(base.roundEndsAt) + SUBMIT_GRACE_MS - 300 };
    expect(canSubmitGuess(justLate).allowed).toBe(true);
  });

  it('refuses once the grace window has passed', () => {
    const tooLate = { ...base, now: Date.parse(base.roundEndsAt) + SUBMIT_GRACE_MS + 1 };
    expect(canSubmitGuess(tooLate).allowed).toBe(false);
  });

  it('refuses to modify a locked guess', () => {
    const verdict = canSubmitGuess({ ...base, alreadyLocked: true });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('already_locked');
  });

  it('refuses a guess for a round that has already resolved', () => {
    // This is the hole the grace window would otherwise open: once a round is
    // scored the answer is public, so status is checked with no tolerance.
    const verdict = canSubmitGuess({ ...base, roundStatus: 'resolved' });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('round_closed');
  });

  it('refuses a guess aimed at a different round', () => {
    const verdict = canSubmitGuess({ ...base, roundId: 'r2' });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('not_current_round');
  });

  it('refuses a spectator with no team', () => {
    const verdict = canSubmitGuess({ ...base, hasTeam: false });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('spectating');
  });

  it('refuses guessing during results', () => {
    expect(canSubmitGuess({ ...base, phase: 'STAGE_1_RESULTS' }).allowed).toBe(false);
    expect(canSubmitGuess({ ...base, phase: 'FINAL_RESULTS' }).allowed).toBe(false);
  });

  it('refuses coordinates that are not on Earth', () => {
    const verdict = canSubmitGuess({ ...base, coordinates: { lat: 999, lng: 0 } });
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe('invalid_coordinates');
  });
});

// -----------------------------------------------------------------------------

describe('duplicate submissions', () => {
  it('keeps exactly one guess per player per round', () => {
    const sim = new MatchSim();
    const now = Date.parse('2026-08-11T12:00:00.000Z');

    sim.advance(now);
    sim.advance(now); // through the intro into round 1

    expect(sim.phase).toBe('STAGE_1_PLAYING');

    // Moving the pin repeatedly is normal play, not a duplicate.
    sim.submit('anas', '1-1', { lat: 10, lng: 10 }, false, now);
    sim.submit('anas', '1-1', { lat: 20, lng: 20 }, false, now);
    sim.submit('anas', '1-1', { lat: 31.9, lng: 35.9 }, true, now);

    const round = sim.guesses.get('1-1')!;
    expect(round.size).toBe(1);
    expect(round.get('anas')!.pin).toEqual({ lat: 31.9, lng: 35.9 });
    expect(round.get('anas')!.locked).toBe(true);

    // A second lock attempt is refused outright.
    const second = sim.submit('anas', '1-1', { lat: 0, lng: 0 }, true, now);
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('already_locked');
    expect(round.get('anas')!.pin).toEqual({ lat: 31.9, lng: 35.9 });
  });
});

describe('timer expiry auto-locks whatever is on the map', () => {
  it('scores an unlocked pin when the round ends', () => {
    const sim = new MatchSim();
    const now = Date.parse('2026-08-11T12:00:00.000Z');

    sim.advance(now);
    sim.advance(now);

    // Anas places a pin but never presses Lock.
    sim.submit('anas', '1-1', { lat: 31.9, lng: 35.9 }, false, now);

    sim.advance(now + CONFIG.stageOneGuessSeconds * 1000);

    const teamA = sim.scoreRows.find((r) => r.teamId === 'team-a')!;
    expect(teamA.points).toBe(SCORING.maxPointsPerRound);
    expect(teamA.bestPlayerId).toBe('anas');
  });

  it('scores zero for a player who placed nothing', () => {
    const sim = new MatchSim();
    const now = Date.parse('2026-08-11T12:00:00.000Z');

    sim.advance(now);
    sim.advance(now);
    sim.advance(now + CONFIG.stageOneGuessSeconds * 1000);

    expect(sim.scoreRows.every((r) => r.points === 0)).toBe(true);
    expect(sim.scoreRows.every((r) => r.distanceKm === null)).toBe(true);
  });
});

describe('tick idempotency', () => {
  it('does nothing before the deadline', () => {
    const sim = new MatchSim();
    const now = Date.parse('2026-08-11T12:00:00.000Z');

    sim.advance(now);
    expect(sim.phase).toBe('STAGE_1_INTRO');

    // Every client polls; none of them should advance the match early.
    for (let i = 0; i < 24; i += 1) {
      expect(sim.tick(now + 1000)).toBe(false);
    }
    expect(sim.phase).toBe('STAGE_1_INTRO');
  });

  it('advances exactly once when many clients tick at the same deadline', () => {
    const sim = new MatchSim();
    const now = Date.parse('2026-08-11T12:00:00.000Z');

    sim.advance(now);
    const deadline = now + CONFIG.introSeconds * 1000;

    const advanced = Array.from({ length: 24 }, () => sim.tick(deadline)).filter(Boolean);

    expect(advanced).toHaveLength(1);
    expect(sim.phase).toBe('STAGE_1_PLAYING');
    expect(sim.roundNumber).toBe(1);
  });
});
