/**
 * Database row -> domain object mapping.
 *
 * Isolated here so the snake_case/camelCase boundary exists in exactly one
 * place. Components never see a raw database row.
 */

import { DEFAULT_MATCH_CONFIG } from '@/config/game';
import type {
  Guess,
  Match,
  MatchConfig,
  Player,
  Room,
  Round,
  RoundPayload,
  Stage,
  Team,
  TeamRoundScore,
} from '@/types/game';
import type { GamePhase } from '@/engine/stateMachine';

/* eslint-disable @typescript-eslint/no-explicit-any -- rows arrive untyped from PostgREST */
type Row = Record<string, any>;

/**
 * Config values are read back from a jsonb column, so anything could be in
 * there in principle. Fall back to the defaults per-field rather than trusting
 * the blob wholesale.
 */
export function toMatchConfig(raw: unknown): MatchConfig {
  const r = (raw ?? {}) as Row;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

  return {
    stageOneRounds: num(r.stageOneRounds, DEFAULT_MATCH_CONFIG.stageOneRounds),
    stageTwoRounds: num(r.stageTwoRounds, DEFAULT_MATCH_CONFIG.stageTwoRounds),
    stageOneGuessSeconds: num(r.stageOneGuessSeconds, DEFAULT_MATCH_CONFIG.stageOneGuessSeconds),
    stageTwoTimerMode:
      r.stageTwoTimerMode === 'combined' ? 'combined' : DEFAULT_MATCH_CONFIG.stageTwoTimerMode,
    stageTwoExploreSeconds: num(
      r.stageTwoExploreSeconds,
      DEFAULT_MATCH_CONFIG.stageTwoExploreSeconds,
    ),
    stageTwoGuessSeconds: num(r.stageTwoGuessSeconds, DEFAULT_MATCH_CONFIG.stageTwoGuessSeconds),
    resultsSeconds: num(r.resultsSeconds, DEFAULT_MATCH_CONFIG.resultsSeconds),
    introSeconds: num(r.introSeconds, DEFAULT_MATCH_CONFIG.introSeconds),
    autoAdvance: typeof r.autoAdvance === 'boolean' ? r.autoAdvance : DEFAULT_MATCH_CONFIG.autoAdvance,
    teamScoringMode:
      r.teamScoringMode === 'average' || r.teamScoringMode === 'sum'
        ? r.teamScoringMode
        : DEFAULT_MATCH_CONFIG.teamScoringMode,
  };
}

export function toRoom(row: Row): Room {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    hostPlayerId: row.host_player_id ?? null,
    config: toMatchConfig(row.config),
    currentMatchId: row.current_match_id ?? null,
  };
}

export function toTeam(row: Row): Team {
  return {
    id: row.id,
    roomId: row.room_id,
    slot: row.slot,
    name: row.name,
    color: row.color,
  };
}

export function toPlayer(row: Row): Player {
  return {
    id: row.id,
    roomId: row.room_id,
    name: row.name,
    teamId: row.team_id ?? null,
    isReady: Boolean(row.is_ready),
    joinedAt: row.joined_at,
    lastSeenAt: row.last_seen_at,
    leftAt: row.left_at ?? null,
  };
}

export function toMatch(row: Row): Match {
  return {
    id: row.id,
    roomId: row.room_id,
    config: toMatchConfig(row.config),
    phase: row.phase as GamePhase,
    stage: (row.stage === 2 ? 2 : 1) as Stage,
    roundNumber: row.round_number ?? 0,
    currentRoundId: row.current_round_id ?? null,
    phaseStartedAt: row.phase_started_at,
    phaseEndsAt: row.phase_ends_at ?? null,
    status: row.status,
  };
}

export function toRound(row: Row): Round {
  return {
    id: row.id,
    matchId: row.match_id,
    stage: (row.stage === 2 ? 2 : 1) as Stage,
    roundNumber: row.round_number,
    ordinal: row.ordinal,
    payload: (row.payload ?? {}) as RoundPayload,
    status: row.status,
    startedAt: row.started_at ?? null,
    endsAt: row.ends_at ?? null,
    resolvedAt: row.resolved_at ?? null,
    answerLat: row.answer_lat ?? null,
    answerLng: row.answer_lng ?? null,
    answerLabel: row.answer_label ?? null,
    answerCountryCode: row.answer_country_code ?? null,
  };
}

export function toGuess(row: Row): Guess {
  return {
    id: row.id,
    roundId: row.round_id,
    playerId: row.player_id,
    teamId: row.team_id ?? null,
    locked: Boolean(row.locked),
    lockedAt: row.locked_at ?? null,
    distanceKm: row.distance_km ?? null,
    points: row.points ?? null,
    revealedLat: row.revealed_lat ?? null,
    revealedLng: row.revealed_lng ?? null,
  };
}

export function toTeamRoundScore(row: Row): TeamRoundScore {
  return {
    id: row.id,
    matchId: row.match_id,
    roundId: row.round_id,
    teamId: row.team_id,
    stage: (row.stage === 2 ? 2 : 1) as Stage,
    roundNumber: row.round_number,
    points: row.points ?? 0,
    distanceKm: row.distance_km ?? null,
    bestPlayerId: row.best_player_id ?? null,
  };
}
