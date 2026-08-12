/**
 * Domain types shared across the app.
 *
 * These describe the *shape the UI works with*, which is deliberately close to
 * but not identical to the database rows: snake_case columns become camelCase
 * here, and the mapping happens once, in the services layer.
 */

import type { GamePhase } from '@/engine/stateMachine';
import type { StageTwoTimerMode, TeamScoringMode } from '@/config/game';

export type RoomStatus = 'lobby' | 'in_match' | 'finished' | 'closed';
export type MatchStatus = 'active' | 'finished' | 'abandoned';
export type RoundStatus = 'pending' | 'active' | 'resolved';
export type Stage = 1 | 2;

export interface MatchConfig {
  stageOneRounds: number;
  stageTwoRounds: number;
  stageOneGuessSeconds: number;
  stageTwoTimerMode: StageTwoTimerMode;
  stageTwoExploreSeconds: number;
  stageTwoGuessSeconds: number;
  resultsSeconds: number;
  introSeconds: number;
  autoAdvance: boolean;
  teamScoringMode: TeamScoringMode;
}

export interface Room {
  id: string;
  code: string;
  status: RoomStatus;
  hostPlayerId: string | null;
  config: MatchConfig;
  currentMatchId: string | null;
}

export interface Team {
  id: string;
  roomId: string;
  slot: number;
  name: string;
  color: string;
}

export interface Player {
  id: string;
  roomId: string;
  name: string;
  teamId: string | null;
  isReady: boolean;
  joinedAt: string;
  lastSeenAt: string;
  leftAt: string | null;
}

export interface Match {
  id: string;
  roomId: string;
  config: MatchConfig;
  phase: GamePhase;
  stage: Stage;
  roundNumber: number;
  currentRoundId: string | null;
  phaseStartedAt: string;
  phaseEndsAt: string | null;
  status: MatchStatus;
}

/** What a Stage 1 round tells the client. Notably: no coordinates. */
export interface StageOnePayload {
  countryCode: string;
}

/** What a Stage 2 round tells the client. Notably: no coordinates. */
export interface StageTwoPayload {
  mapillaryImageId: string;
  rerolls?: number;
}

export type RoundPayload = StageOnePayload | StageTwoPayload;

export interface Round {
  id: string;
  matchId: string;
  stage: Stage;
  roundNumber: number;
  ordinal: number;
  payload: RoundPayload;
  status: RoundStatus;
  startedAt: string | null;
  endsAt: string | null;
  resolvedAt: string | null;

  /** All null until the round resolves - this is the reveal. */
  answerLat: number | null;
  answerLng: number | null;
  answerLabel: string | null;
  answerCountryCode: string | null;
}

export interface Guess {
  id: string;
  roundId: string;
  playerId: string;
  teamId: string | null;
  locked: boolean;
  lockedAt: string | null;
  /** Populated only after the round resolves. */
  distanceKm: number | null;
  points: number | null;
  revealedLat: number | null;
  revealedLng: number | null;
}

export interface TeamRoundScore {
  id: string;
  matchId: string;
  roundId: string;
  teamId: string;
  stage: Stage;
  roundNumber: number;
  points: number;
  distanceKm: number | null;
  bestPlayerId: string | null;
}

/** A pin the local player has placed but may not have locked yet. */
export interface PendingGuess {
  lat: number;
  lng: number;
  locked: boolean;
}

export function isStageOnePayload(p: RoundPayload): p is StageOnePayload {
  return 'countryCode' in p && typeof p.countryCode === 'string';
}

export function isStageTwoPayload(p: RoundPayload): p is StageTwoPayload {
  return 'mapillaryImageId' in p && typeof p.mapillaryImageId === 'string';
}
