import { describe, it, expect } from 'vitest';
import {
  computeStandings,
  computeRoundWinners,
  medalFor,
  ordinal,
  type RoundScoreRow,
  type TeamMeta,
} from '@/utils/standings';

const TEAMS: TeamMeta[] = [
  { id: 'a', name: 'North Star', color: '#38bdf8' },
  { id: 'b', name: 'Red Meridian', color: '#fb7185' },
  { id: 'c', name: 'Green Compass', color: '#4ade80' },
];

function row(
  roundId: string,
  teamId: string,
  points: number,
  stage: 1 | 2 = 1,
  distanceKm: number | null = 100,
): RoundScoreRow {
  return { roundId, teamId, stage, roundNumber: 1, points, distanceKm, bestPlayerId: null };
}

describe('computeRoundWinners', () => {
  it('picks the highest scorer in each round', () => {
    const winners = computeRoundWinners([
      row('r1', 'a', 4000),
      row('r1', 'b', 3000),
      row('r2', 'a', 1000),
      row('r2', 'b', 4500),
    ]);

    expect(winners.get('r1')).toEqual(['a']);
    expect(winners.get('r2')).toEqual(['b']);
  });

  it('awards a tie to every tied team', () => {
    const winners = computeRoundWinners([row('r1', 'a', 4000), row('r1', 'b', 4000)]);
    expect(winners.get('r1')).toHaveLength(2);
  });

  it('awards nothing when nobody scored', () => {
    // Everyone timed out. Nobody "won" that round.
    const winners = computeRoundWinners([row('r1', 'a', 0), row('r1', 'b', 0)]);
    expect(winners.get('r1')).toEqual([]);
  });
});

describe('computeStandings', () => {
  it('ranks teams by total score', () => {
    const standings = computeStandings(TEAMS, [
      row('r1', 'a', 3000),
      row('r1', 'b', 4000),
      row('r1', 'c', 1000),
    ]);

    expect(standings.map((s) => s.teamId)).toEqual(['b', 'a', 'c']);
    expect(standings.map((s) => s.rank)).toEqual([1, 2, 3]);
  });

  it('splits totals by stage', () => {
    const standings = computeStandings(TEAMS, [
      row('r1', 'a', 3000, 1),
      row('r2', 'a', 1500, 2),
    ]);

    const teamA = standings.find((s) => s.teamId === 'a')!;
    expect(teamA.stageOneScore).toBe(3000);
    expect(teamA.stageTwoScore).toBe(1500);
    expect(teamA.totalScore).toBe(4500);
  });

  it('counts rounds won', () => {
    const standings = computeStandings(TEAMS, [
      row('r1', 'a', 5000),
      row('r1', 'b', 100),
      row('r2', 'a', 5000),
      row('r2', 'b', 200),
      row('r3', 'b', 4000),
      row('r3', 'a', 10),
    ]);

    expect(standings.find((s) => s.teamId === 'a')!.roundsWon).toBe(2);
    expect(standings.find((s) => s.teamId === 'b')!.roundsWon).toBe(1);
  });

  it('includes teams that never scored', () => {
    // A team with no rows must still appear, or the final screen has a hole.
    const standings = computeStandings(TEAMS, [row('r1', 'a', 3000)]);
    expect(standings).toHaveLength(3);
    const teamC = standings.find((s) => s.teamId === 'c')!;
    expect(teamC.totalScore).toBe(0);
    expect(teamC.bestDistanceKm).toBeNull();
    expect(teamC.averageDistanceKm).toBeNull();
  });

  it('reports best and average distance', () => {
    const standings = computeStandings(TEAMS, [
      row('r1', 'a', 4000, 1, 300),
      row('r2', 'a', 4500, 1, 100),
      row('r3', 'a', 2000, 1, 800),
    ]);

    const teamA = standings.find((s) => s.teamId === 'a')!;
    expect(teamA.bestDistanceKm).toBe(100);
    expect(teamA.averageDistanceKm).toBeCloseTo(400, 6);
  });

  it('gives tied teams the same rank and consumes the place below', () => {
    // Standard competition ranking: 1, 2, 2, 4 - not 1, 2, 2, 3.
    const standings = computeStandings(
      [...TEAMS, { id: 'd', name: 'Amber Dune', color: '#fbbf24' }],
      [
        row('r1', 'a', 5000, 1, 10),
        row('r1', 'b', 3000, 1, 10),
        row('r1', 'c', 3000, 1, 10),
        row('r1', 'd', 1000, 1, 10),
      ],
    );

    expect(standings.map((s) => s.rank)).toEqual([1, 2, 2, 4]);
  });

  it('breaks ties on rounds won before distance', () => {
    const standings = computeStandings(TEAMS.slice(0, 2), [
      // Both finish on 5000, but team A won a round outright.
      row('r1', 'a', 5000, 1, 500),
      row('r1', 'b', 0, 1, null),
      row('r2', 'a', 0, 1, null),
      row('r2', 'b', 5000, 1, 10),
    ]);

    // Equal totals and equal rounds won -> the closer average wins.
    expect(standings[0].teamId).toBe('b');
  });

  it('produces a deterministic order for identical teams', () => {
    const rows = [row('r1', 'a', 1000, 1, 50), row('r1', 'b', 1000, 1, 50)];
    const first = computeStandings(TEAMS.slice(0, 2), rows).map((s) => s.teamId);
    const second = computeStandings(TEAMS.slice(0, 2), rows).map((s) => s.teamId);
    expect(first).toEqual(second);
  });

  it('handles an empty match', () => {
    const standings = computeStandings(TEAMS, []);
    expect(standings).toHaveLength(3);
    expect(standings.every((s) => s.totalScore === 0)).toBe(true);
  });

  it('ties every team at rank 1 when nobody scored', () => {
    // Degenerate but reachable: everyone times out, or the room disconnects.
    // Tie ranking is correct here, which is exactly why the final screen must
    // not turn "rank 1" into a gold medal for all of them - see FinalResults.
    const standings = computeStandings(TEAMS, [
      row('r1', 'a', 0, 1, null),
      row('r1', 'b', 0, 1, null),
      row('r1', 'c', 0, 1, null),
    ]);

    expect(standings.every((s) => s.rank === 1)).toBe(true);
    expect(standings.every((s) => s.totalScore === 0)).toBe(true);
    expect(standings.every((s) => s.roundsWon === 0)).toBe(true);
  });
});

describe('presentation helpers', () => {
  it('awards medals to the top three only', () => {
    expect(medalFor(1)).toBe('🥇');
    expect(medalFor(2)).toBe('🥈');
    expect(medalFor(3)).toBe('🥉');
    expect(medalFor(4)).toBeNull();
  });

  it('formats ordinals, including the teens', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(13)).toBe('13th');
    expect(ordinal(21)).toBe('21st');
  });
});
