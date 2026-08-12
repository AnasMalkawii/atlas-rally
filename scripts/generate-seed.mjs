/**
 * Generates supabase/migrations/0002_seed.sql from the TypeScript datasets.
 *
 * Keeping the datasets in TypeScript and generating the SQL means there is
 * exactly one source of truth. Editing src/data/countries.ts and re-running
 * this script is the whole workflow for adding content.
 *
 *   npm run gen:seed
 *
 * Requires Node 22.6+ for --experimental-strip-types (wired up in the npm
 * script), which lets us import the .ts data files without a build step.
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// pathToFileURL, not a bare path: on Windows a "C:\..." string is rejected by
// the ESM loader as an unknown URL scheme.
const load = (relative) => import(pathToFileURL(resolve(root, relative)).href);

const { COUNTRIES } = await load('src/data/countries.ts');
const { STREET_LOCATION_SEEDS, seedCountsByRegion } = await load('src/data/streetLocations.ts');

/** Single-quote escaping for SQL string literals. */
const q = (value) => `'${String(value).replace(/'/g, "''")}'`;

const countryRows = COUNTRIES.map(
  (c) =>
    `  (${q(c.code)}, ${q(c.name)}, ${c.lat}, ${c.lng}, ${q(c.region)}, ${c.difficulty})`,
).join(',\n');

const streetRows = STREET_LOCATION_SEEDS.map(
  (s) =>
    `  (${q(s.slug)}, ${q(s.country)}, ${q(s.countryCode)}, ${q(s.city)}, ` +
    `${q(s.region)}, ${s.lat}, ${s.lng}, ${s.searchRadiusM})`,
).join(',\n');

const regionSummary = Object.entries(seedCountsByRegion())
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([region, count]) => `--   ${region.padEnd(16)} ${count}`)
  .join('\n');

const sql = `-- =============================================================================
-- Atlas Rally - 0002 seed data
-- =============================================================================
-- GENERATED FILE - DO NOT EDIT BY HAND.
-- Source: src/data/countries.ts and src/data/streetLocations.ts
-- Regenerate with: npm run gen:seed
--
-- Countries: ${COUNTRIES.length}
-- Street location seeds: ${STREET_LOCATION_SEEDS.length}
${regionSummary}
--
-- Street locations are inserted WITHOUT a mapillary_image_id and are therefore
-- not yet playable. Run \`npm run seed:mapillary\` once to resolve real imagery
-- for each of them; until then a match simply plays Stage 1 only.
-- =============================================================================

insert into public.countries (code, name, lat, lng, region, difficulty) values
${countryRows}
on conflict (code) do update set
  name       = excluded.name,
  lat        = excluded.lat,
  lng        = excluded.lng,
  region     = excluded.region,
  difficulty = excluded.difficulty;


insert into public.street_locations
  (slug, country, country_code, city, region, lat, lng, search_radius_m) values
${streetRows}
on conflict (slug) do update set
  country         = excluded.country,
  country_code    = excluded.country_code,
  city            = excluded.city,
  region          = excluded.region,
  -- Deliberately does NOT overwrite lat/lng or mapillary_image_id: those are
  -- refined by the Mapillary seeding script and re-running gen:seed must not
  -- throw that work away.
  search_radius_m = excluded.search_radius_m;
`;

const outPath = resolve(root, 'supabase/migrations/0002_seed.sql');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, sql, 'utf8');

console.log(`Wrote ${outPath}`);
console.log(`  ${COUNTRIES.length} countries`);
console.log(`  ${STREET_LOCATION_SEEDS.length} street location seeds`);
