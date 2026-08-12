import { describe, it, expect } from 'vitest';
import {
  scoreForDistance,
  scoreGuess,
  aggregateTeamRound,
  scoreRoundForTeams,
  type PlayerGuessResult,
} from '@/utils/scoring';
import { SCORING } from '@/config/game';

const MAX = SCORING.maxPointsPerRound;

describe('scoreForDistance', () => {
  it('awards full marks inside the perfect radius', () => {
    expect(scoreForDistance(0, 1)).toBe(MAX);
    expect(scoreForDistance(SCORING.stageOne.perfectRadiusKm, 1)).toBe(MAX);
    expect(scoreForDistance(SCORING.stageTwo.perfectRadiusKm, 2)).toBe(MAX);
  });

  it('never exceeds the maximum', () => {
    for (const d of [0, 1, 10, 100, 1000, 20000]) {
      expect(scoreForDistance(d, 1)).toBeLessThanOrEqual(MAX);
      expect(scoreForDistance(d, 2)).toBeLessThanOrEqual(MAX);
    }
  });

  it('decreases monotonically with distance', () => {
    let previous = Infinity;
    for (let d = 0; d <= 20000; d += 250) {
      const points = scoreForDistance(d, 1);
      expect(points).toBeLessThanOrEqual(previous);
      previous = points;
    }
  });

  it('stays generous at middling distances', () => {
    // The brief explicitly asks for scoring that is not overly punishing: a
    // guess in the right region should still feel rewarded.
    expect(scoreForDistance(500, 1)).toBeGreaterThan(3000);
    expect(scoreForDistance(1000, 1)).toBeGreaterThan(2000);
    expect(scoreForDistance(2000, 1)).toBeGreaterThan(1000);
  });

  it('approaches zero for the other side of the world', () => {
    expect(scoreForDistance(15000, 1)).toBe(0);
    expect(scoreForDistance(20000, 2)).toBe(0);
  });

  it('floors trivial scores to zero rather than showing 3 points', () => {
    const justBelow = scoreForDistance(14000, 1);
    expect(justBelow === 0 || justBelow >= SCORING.minimumAwardedPoints).toBe(true);
  });

  it('scores stage 2 more strictly than stage 1 at the same distance', () => {
    expect(scoreForDistance(800, 2)).toBeLessThan(scoreForDistance(800, 1));
  });

  it('treats invalid distances as zero', () => {
    expect(scoreForDistance(NaN, 1)).toBe(0);
    expect(scoreForDistance(-5, 1)).toBe(0);
    expect(scoreForDistance(Infinity, 1)).toBe(0);
  });
});

describe('scoreGuess', () => {
  it('produces distance, points and ratio together', () => {
    const answer = { lat: 31.6, lng: 36.2 };
    const result = scoreGuess({ lat: 31.6, lng: 36.2 }, answer, 1);
    expect(result.distanceKm).toBe(0);
    expect(result.points).toBe(MAX);
    expect(result.ratio).toBe(1);
  });

  it('scales the ratio with the points', () => {
    const result = scoreGuess({ lat: 0, lng: 0 }, { lat: 40, lng: 40 }, 1);
    expect(result.ratio).toBeCloseTo(result.points / MAX, 6);
  });
});

// -----------------------------------------------------------------------------
// Team aggregation - the brief's "best guess counts" rule
// -----------------------------------------------------------------------------

function player(name: string, points: number, distanceKm: number | null): PlayerGuessResult {
  return {
    playerId: name,
    playerName: name,
    points,
    distanceKm,
    hasGuess: distanceKm !== null,
  };
}

describe('aggregateTeamRound', () => {
  it('takes the best guess in the team', () => {
    // The worked example from the brief: 4300 / 3700 / 4600 -> 4600.
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 4300, 120), player('Ali', 3700, 400), player('Sara', 4600, 60)],
      'best',
    );

    expect(result.points).toBe(4600);
    expect(result.bestPlayerId).toBe('Sara');
    expect(result.distanceKm).toBe(60);
  });

  it('keeps every individual result for display', () => {
    const results = [player('Anas', 4300, 120), player('Ali', 3700, 400)];
    const result = aggregateTeamRound('team-a', results, 'best');
    expect(result.playerResults).toHaveLength(2);
  });

  it('scores zero when nobody guessed', () => {
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 0, null), player('Ali', 0, null)],
      'best',
    );
    expect(result.points).toBe(0);
    expect(result.bestPlayerId).toBeNull();
    expect(result.distanceKm).toBeNull();
  });

  it('is not dragged down by a teammate who timed out', () => {
    // A player whose phone died must not cost their team the round.
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 4800, 30), player('Ali', 0, null)],
      'best',
    );
    expect(result.points).toBe(4800);
  });

  it('breaks ties on the shorter distance', () => {
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 4000, 300), player('Ali', 4000, 250)],
      'best',
    );
    expect(result.bestPlayerId).toBe('Ali');
  });

  it('supports average mode over players who actually guessed', () => {
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 4000, 300), player('Ali', 2000, 900), player('Sara', 0, null)],
      'average',
    );
    expect(result.points).toBe(3000);
  });

  it('supports sum mode', () => {
    const result = aggregateTeamRound(
      'team-a',
      [player('Anas', 4000, 300), player('Ali', 2000, 900)],
      'sum',
    );
    expect(result.points).toBe(6000);
  });
});

describe('scoreRoundForTeams', () => {
  const answer = { lat: 31.6, lng: 36.2 }; // Jordan

  it('scores a whole round across teams', () => {
    const results = scoreRoundForTeams(
      answer,
      1,
      [
        {
          teamId: 'a',
          players: [
            { playerId: 'p1', playerName: 'Anas', guess: { lat: 31.9, lng: 35.9 } },
            { playerId: 'p2', playerName: 'Ali', guess: { lat: 48.8, lng: 2.3 } },
          ],
        },
        {
          teamId: 'b',
          players: [{ playerId: 'p3', playerName: 'Sara', guess: { lat: -33.8, lng: 151.2 } }],
        },
        {
          teamId: 'c',
          players: [{ playerId: 'p4', playerName: 'Omar', guess: null }],
        },
      ],
      'best',
    );

    const [teamA, teamB, teamC] = results;

    // Team A had someone practically on top of it.
    expect(teamA.points).toBe(MAX);
    expect(teamA.bestPlayerId).toBe('p1');

    // Sydney is a very long way from Amman.
    expect(teamB.points).toBeLessThan(500);

    // Nobody guessed.
    expect(teamC.points).toBe(0);
  });
});
