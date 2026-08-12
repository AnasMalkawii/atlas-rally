/**
 * Standings and leaderboard maths.
 *
 * Pure functions over the round-score rows the database produces, so the
 * scoreboard, the round-results panel and the final screen all agree by
 * construction rather than by coincidence.
 */

export interface RoundScoreRow {
  roundId: string;
  teamId: string;
  stage: 1 | 2;
  roundNumber: number;
  points: number;
  distanceKm: number | null;
  bestPlayerId: string | null;
}

export interface TeamStanding {
  teamId: string;
  teamName: string;
  color: string;
  totalScore: number;
  stageOneScore: number;
  stageTwoScore: number;
  roundsWon: number;
  /** Closest single guess the team made all match, in km. */
  bestDistanceKm: number | null;
  /** Mean distance across rounds the team actually guessed in. */
  averageDistanceKm: number | null;
  /** 1-based placement; ties share a rank (1, 2, 2, 4). */
  rank: number;
}

export interface TeamMeta {
  id: string;
  name: string;
  color: string;
}

/**
 * A round is "won" by the team with the highest points in it. Genuine ties
 * award the win to every tied team - it is a party game, not a tournament,
 * and splitting hairs there would only confuse the standings screen.
 *
 * Rounds where nobody scored (everyone timed out) award no win at all.
 */
export function computeRoundWinners(rows: RoundScoreRow[]): Map<string, string[]> {
  const byRound = new Map<string, RoundScoreRow[]>();
  for (const row of rows) {
    const list = byRound.get(row.roundId);
    if (list) list.push(row);
    else byRound.set(row.roundId, [row]);
  }

  const winners = new Map<string, string[]>();
  for (const [roundId, roundRows] of byRound) {
    const top = Math.max(...roundRows.map((r) => r.points));
    if (top <= 0) {
      winners.set(roundId, []);
      continue;
    }
    winners.set(
      roundId,
      roundRows.filter((r) => r.points === top).map((r) => r.teamId),
    );
  }
  return winners;
}

export function computeStandings(teams: TeamMeta[], rows: RoundScoreRow[]): TeamStanding[] {
  const winners = computeRoundWinners(rows);

  const standings = teams.map<Omit<TeamStanding, 'rank'>>((team) => {
    const teamRows = rows.filter((r) => r.teamId === team.id);

    const stageOneScore = teamRows
      .filter((r) => r.stage === 1)
      .reduce((sum, r) => sum + r.points, 0);
    const stageTwoScore = teamRows
      .filter((r) => r.stage === 2)
      .reduce((sum, r) => sum + r.points, 0);

    const distances = teamRows
      .map((r) => r.distanceKm)
      .filter((d): d is number => d !== null && Number.isFinite(d));

    let roundsWon = 0;
    for (const [, winningTeams] of winners) {
      if (winningTeams.includes(team.id)) roundsWon += 1;
    }

    return {
      teamId: team.id,
      teamName: team.name,
      color: team.color,
      totalScore: stageOneScore + stageTwoScore,
      stageOneScore,
      stageTwoScore,
      roundsWon,
      bestDistanceKm: distances.length ? Math.min(...distances) : null,
      averageDistanceKm: distances.length
        ? distances.reduce((a, b) => a + b, 0) / distances.length
        : null,
    };
  });

  // Sort: points, then rounds won, then closest average guess, then name so
  // the order is fully deterministic and never flickers between renders.
  standings.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.roundsWon !== a.roundsWon) return b.roundsWon - a.roundsWon;
    const aAvg = a.averageDistanceKm ?? Infinity;
    const bAvg = b.averageDistanceKm ?? Infinity;
    if (aAvg !== bAvg) return aAvg - bAvg;
    return a.teamName.localeCompare(b.teamName);
  });

  // Standard competition ranking: equal totals share a rank and consume the
  // places below them.
  let lastScore: number | null = null;
  let lastRank = 0;
  return standings.map((s, index) => {
    const rank = lastScore !== null && s.totalScore === lastScore ? lastRank : index + 1;
    lastScore = s.totalScore;
    lastRank = rank;
    return { ...s, rank };
  });
}

export const MEDALS: Record<number, string> = {
  1: '🥇',
  2: '🥈',
  3: '🥉',
};

export function medalFor(rank: number): string | null {
  return MEDALS[rank] ?? null;
}

/** "1st", "2nd", "3rd", "4th"... for the places without a medal. */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
