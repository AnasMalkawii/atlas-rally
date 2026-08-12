/**
 * Atlas Rally - scoring.
 *
 * Deliberately isolated and pure so the feel of the game can be retuned by
 * editing `src/config/game.ts` alone. Nothing here touches React, Supabase or
 * the DOM.
 *
 * The authoritative scoring runs in PostgreSQL (`score_guess`). This module is
 * used for previewing a score in the UI and for the test suite; a client that
 * lies about its points is simply ignored, because the database recomputes
 * every score from the stored coordinates at resolution time.
 */

import { SCORING, type TeamScoringMode } from '@/config/game';
import { haversineDistanceKm, type LatLng } from '@/utils/geo';

export type Stage = 1 | 2;

export interface ScoreBreakdown {
  distanceKm: number;
  points: number;
  /** 0..1, useful for progress bars and colour ramps. */
  ratio: number;
}

function paramsForStage(stage: Stage) {
  return stage === 1 ? SCORING.stageOne : SCORING.stageTwo;
}

/**
 * Points for a single guess, given the distance from the true location.
 *
 *   d <= perfectRadius            -> full marks
 *   otherwise                     -> MAX * e^(-(d - perfectRadius) / scale)
 *
 * Anything that would award a trivial handful of points is floored to zero so
 * the scoreboard stays readable.
 */
export function scoreForDistance(distanceKm: number, stage: Stage): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;

  const { perfectRadiusKm, scaleKm } = paramsForStage(stage);
  const max = SCORING.maxPointsPerRound;

  if (distanceKm <= perfectRadiusKm) return max;

  const decayed = max * Math.exp(-(distanceKm - perfectRadiusKm) / scaleKm);
  const points = Math.round(decayed);

  return points < SCORING.minimumAwardedPoints ? 0 : points;
}

/** Full breakdown for a guess against the true location. */
export function scoreGuess(guess: LatLng, answer: LatLng, stage: Stage): ScoreBreakdown {
  const distanceKm = haversineDistanceKm(guess, answer);
  const points = scoreForDistance(distanceKm, stage);
  return {
    distanceKm,
    points,
    ratio: points / SCORING.maxPointsPerRound,
  };
}

// -----------------------------------------------------------------------------
// Team aggregation
// -----------------------------------------------------------------------------

export interface PlayerGuessResult {
  playerId: string;
  playerName: string;
  /** Null when the player never locked anything before the deadline. */
  distanceKm: number | null;
  points: number;
  /** False for players who ran out of time without placing a marker. */
  hasGuess: boolean;
}

export interface TeamRoundResult {
  teamId: string;
  points: number;
  /** Distance of the guess that earned the team its points. */
  distanceKm: number | null;
  /** Which player's guess was used (best mode) - null if nobody guessed. */
  bestPlayerId: string | null;
  playerResults: PlayerGuessResult[];
}

/**
 * Collapse a team's individual guesses into one round score.
 *
 * The brief specifies "best guess wins", which is `best`. The other modes are
 * wired through the same call site so the model is a one-line config change
 * rather than a refactor.
 *
 * Players who did not guess score zero and never drag a team down in `best`
 * or `average` mode - averaging is over players who actually guessed, because
 * punishing a team for a member whose phone died is not fun.
 */
export function aggregateTeamRound(
  teamId: string,
  playerResults: PlayerGuessResult[],
  mode: TeamScoringMode,
): TeamRoundResult {
  const scored = playerResults.filter((r) => r.hasGuess && r.distanceKm !== null);

  if (scored.length === 0) {
    return { teamId, points: 0, distanceKm: null, bestPlayerId: null, playerResults };
  }

  // The best guess is the highest-scoring one; ties break on shorter distance.
  const best = scored.reduce((a, b) => {
    if (b.points !== a.points) return b.points > a.points ? b : a;
    return (b.distanceKm ?? Infinity) < (a.distanceKm ?? Infinity) ? b : a;
  });

  switch (mode) {
    case 'best':
      return {
        teamId,
        points: best.points,
        distanceKm: best.distanceKm,
        bestPlayerId: best.playerId,
        playerResults,
      };

    case 'average': {
      const avg = Math.round(scored.reduce((sum, r) => sum + r.points, 0) / scored.length);
      const avgDistance = scored.reduce((sum, r) => sum + (r.distanceKm ?? 0), 0) / scored.length;
      return {
        teamId,
        points: avg,
        distanceKm: avgDistance,
        bestPlayerId: best.playerId,
        playerResults,
      };
    }

    case 'sum': {
      const total = scored.reduce((sum, r) => sum + r.points, 0);
      return {
        teamId,
        points: total,
        distanceKm: best.distanceKm,
        bestPlayerId: best.playerId,
        playerResults,
      };
    }

    default: {
      const unreachable: never = mode;
      throw new Error(`Unknown team scoring mode: ${String(unreachable)}`);
    }
  }
}

/** Convenience wrapper for the common "score a whole round" path. */
export function scoreRoundForTeams(
  answer: LatLng,
  stage: Stage,
  teams: Array<{
    teamId: string;
    players: Array<{ playerId: string; playerName: string; guess: LatLng | null }>;
  }>,
  mode: TeamScoringMode,
): TeamRoundResult[] {
  return teams.map((team) => {
    const playerResults: PlayerGuessResult[] = team.players.map((p) => {
      if (!p.guess) {
        return {
          playerId: p.playerId,
          playerName: p.playerName,
          distanceKm: null,
          points: 0,
          hasGuess: false,
        };
      }
      const { distanceKm, points } = scoreGuess(p.guess, answer, stage);
      return {
        playerId: p.playerId,
        playerName: p.playerName,
        distanceKm,
        points,
        hasGuess: true,
      };
    });

    return aggregateTeamRound(team.teamId, playerResults, mode);
  });
}
