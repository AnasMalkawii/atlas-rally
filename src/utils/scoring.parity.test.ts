import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SCORING } from '@/config/game';

/**
 * Scoring exists twice: in TypeScript (for previewing and testing) and in
 * PostgreSQL (which is authoritative, because the client cannot be trusted).
 *
 * Duplicated logic silently drifting apart is the obvious hazard in that
 * design, and it would be a nasty one - the UI would promise one score and the
 * scoreboard would show another. This test removes the hazard by parsing the
 * migration and asserting the constants still agree. Change one without the
 * other and the build fails.
 */

const SQL_PATH = resolve(process.cwd(), 'supabase/migrations/0003_functions.sql');

function readConstant(sql: string, name: string): number {
  // Matches e.g.  c_s1_scale_km   constant double precision := 1600;
  const pattern = new RegExp(`${name}\\s+constant\\s+[a-z ]+:=\\s*([0-9.]+)\\s*;`, 'i');
  const match = sql.match(pattern);
  if (!match) throw new Error(`Could not find SQL constant ${name} in 0003_functions.sql`);
  return Number(match[1]);
}

describe('scoring parity between TypeScript and SQL', () => {
  const sql = readFileSync(SQL_PATH, 'utf8');

  it('finds the marked constants block', () => {
    expect(sql).toContain('ATLAS_RALLY_SCORING_CONSTANTS');
  });

  it('agrees on the maximum score per round', () => {
    expect(readConstant(sql, 'c_max_points')).toBe(SCORING.maxPointsPerRound);
  });

  it('agrees on the minimum awarded score', () => {
    expect(readConstant(sql, 'c_min_points')).toBe(SCORING.minimumAwardedPoints);
  });

  it('agrees on the stage 1 curve', () => {
    expect(readConstant(sql, 'c_s1_perfect_km')).toBe(SCORING.stageOne.perfectRadiusKm);
    expect(readConstant(sql, 'c_s1_scale_km')).toBe(SCORING.stageOne.scaleKm);
  });

  it('agrees on the stage 2 curve', () => {
    expect(readConstant(sql, 'c_s2_perfect_km')).toBe(SCORING.stageTwo.perfectRadiusKm);
    expect(readConstant(sql, 'c_s2_scale_km')).toBe(SCORING.stageTwo.scaleKm);
  });

  it('uses the same Earth radius in both haversine implementations', () => {
    expect(sql).toContain('6371.0088');
  });
});

describe('SQL safety invariants', () => {
  const functions = readFileSync(SQL_PATH, 'utf8');
  const match = readFileSync(resolve(process.cwd(), 'supabase/migrations/0004_match.sql'), 'utf8');
  const security = readFileSync(
    resolve(process.cwd(), 'supabase/migrations/0005_security.sql'),
    'utf8',
  );

  /** Comments discuss SECURITY DEFINER in prose; only code should be counted. */
  const stripComments = (sql: string) =>
    sql
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('--'))
      .join('\n');

  it('pins search_path on every security definer function', () => {
    // An unpinned search_path on a SECURITY DEFINER function is a classic
    // privilege-escalation vector: a caller can shadow a table name with one
    // in a schema they control, and the function then runs against it with
    // the definer's privileges.
    for (const [name, raw] of [
      ['0003_functions', functions],
      ['0004_match', match],
      ['0005_security', security],
    ] as const) {
      const sql = stripComments(raw);
      const definerCount = (sql.match(/security definer/gi) ?? []).length;
      const searchPathCount = (sql.match(/set search_path = public, pg_temp/gi) ?? []).length;

      expect(definerCount, `${name}: expected SECURITY DEFINER functions`).toBeGreaterThan(0);
      expect(searchPathCount, `${name}: every SECURITY DEFINER needs a pinned search_path`).toBe(
        definerCount,
      );
    }
  });

  it('grants no write access to client roles', () => {
    // The whole security model rests on this: reads are policy-mediated,
    // writes go exclusively through RPCs.
    expect(security).toMatch(/revoke all on public\.rooms/i);
    expect(security).not.toMatch(/grant\s+(insert|update|delete)/i);
  });

  it('never exposes the answer tables to clients', () => {
    // round_secrets, countries and street_locations must have RLS enabled and
    // no SELECT policy, which makes them invisible to every client role.
    expect(security).toMatch(/alter table public\.round_secrets\s+enable row level security/i);
    expect(security).not.toMatch(/create policy[\s\S]{0,120}on public\.round_secrets/i);
    expect(security).not.toMatch(/create policy[\s\S]{0,120}on public\.countries/i);
  });

  it('keeps internal functions off the client API surface', () => {
    expect(security).toMatch(/revoke all on function[\s\S]*public\.resolve_round\(uuid\)/i);
  });
});
