/**
 * Resolves a real Mapillary image for every curated street location and writes
 * it into the database.
 *
 *   npm run seed:mapillary
 *
 * Run this ONCE after applying the migrations, and again whenever you add new
 * locations to src/data/streetLocations.ts. It runs on your machine, not in
 * the browser, because it needs the service-role key to write directly to the
 * street_locations table.
 *
 * Why a one-off script instead of calling Mapillary at round time:
 *   - it keeps the runtime dependency surface at zero. A match never fails
 *     because a third-party search API was slow or rate-limited.
 *   - it lets the database guarantee "every playable location has imagery",
 *     which is what makes Stage 2 reliable.
 *   - it avoids sending the secret answer coordinates to the browser, which is
 *     exactly what a client-side search would have to do.
 *
 * Required in .env.local (git-ignored):
 *   SUPABASE_URL=...
 *   SUPABASE_SERVICE_ROLE_KEY=...
 *   MAPILLARY_TOKEN=MLY|...
 *
 * IMPORTANT - which Mapillary token
 * ---------------------------------
 * The developer dashboard shows two tokens per application, and they are not
 * interchangeable:
 *
 *   Client Token  - may return `{"data":[]}` with HTTP 200 for every query,
 *                   including places with obviously dense coverage. It looks
 *                   like "no imagery anywhere" rather than an auth error.
 *   Access Token  - the one that actually returns imagery.
 *
 * Use the **Access Token**. If this script reports "no imagery" for London,
 * Paris and Tokyo alike, you are almost certainly using the wrong one - the
 * preflight check below catches exactly that case.
 */

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/** Minimal .env reader - avoids adding dotenv for a script that runs twice. */
function loadEnvFile(name) {
  const path = resolve(root, name);
  if (!existsSync(path)) return;

  for (const rawLine of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MAPILLARY_TOKEN = process.env.MAPILLARY_TOKEN ?? process.env.VITE_MAPILLARY_TOKEN;

const missing = [];
if (!SUPABASE_URL) missing.push('SUPABASE_URL');
if (!SERVICE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
if (!MAPILLARY_TOKEN) missing.push('MAPILLARY_TOKEN');

if (missing.length) {
  console.error('\nMissing environment variables: ' + missing.join(', '));
  console.error('\nCreate a .env.local file in the project root containing:\n');
  console.error('  SUPABASE_URL=https://your-project-ref.supabase.co');
  console.error('  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key');
  console.error('  MAPILLARY_TOKEN=MLY|your|client-token\n');
  console.error('Both keys are in the Supabase dashboard under');
  console.error('Project Settings -> API. The service-role key bypasses all');
  console.error('security, so keep it out of .env and out of git.\n');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const LIMIT = (() => {
  const i = process.argv.indexOf('--limit');
  return i !== -1 ? Number(process.argv[i + 1]) : Infinity;
})();

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

const { STREET_LOCATION_SEEDS } = await import(
  pathToFileURL(resolve(root, 'src/data/streetLocations.ts')).href
);

// ---------------------------------------------------------------------------
// Mapillary
// ---------------------------------------------------------------------------

const GRAPH = 'https://graph.mapillary.com';

/** Metres -> rough degrees, for building a bounding box around a seed point. */
function bboxAround(lat, lng, radiusM) {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
}

function distanceKm(a, b) {
  const R = 6371.0088;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Finds the best image near a seed point.
 *
 * "Best" means: a 360 panorama if one exists (they are far more fun to explore
 * than a flat dashcam frame), then the most recent, then the closest. Falls
 * back to flat imagery when no panorama is available, and widens the search
 * radius before giving up.
 */
async function findImage(seed) {
  // Search small first and grow only while empty.
  //
  // Mapillary rejects an over-large bounding box with HTTP 500 "Please reduce
  // the amount of data you're asking for" - which means naively widening the
  // search on failure makes things worse, not better. In a dense city a 300m
  // box already returns plenty; the larger steps are for rural seeds.
  const radii = [...new Set([300, 600, seed.searchRadiusM, seed.searchRadiusM * 2])]
    .filter((r) => r > 0 && r <= 4000)
    .sort((a, b) => a - b);

  for (const radius of radii) {
    const bbox = bboxAround(seed.lat, seed.lng, radius);
    const url =
      `${GRAPH}/images?fields=id,computed_geometry,geometry,is_pano,captured_at` +
      `&bbox=${bbox.join(',')}&limit=50`;

    let response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `OAuth ${MAPILLARY_TOKEN}` },
      });
    } catch (error) {
      console.warn(`    network error: ${error.message}`);
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Mapillary rejected the token (HTTP ' +
          response.status +
          '). MAPILLARY_TOKEN must be a token with read access to imagery.',
      );
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      // Asking for too much: every larger radius will fail the same way, so
      // stop growing rather than wasting three more round trips.
      if (/reduce the amount of data/i.test(text)) break;
      console.warn(`    HTTP ${response.status} from Mapillary`);
      continue;
    }

    const body = await response.json();
    const images = Array.isArray(body?.data) ? body.data : [];
    if (images.length === 0) continue;

    const scored = images
      .map((image) => {
        const coords = image.computed_geometry?.coordinates ?? image.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const point = { lat: coords[1], lng: coords[0] };
        return {
          id: image.id,
          ...point,
          isPano: Boolean(image.is_pano),
          capturedAt: image.captured_at ?? 0,
          distance: distanceKm(seed, point),
        };
      })
      .filter(Boolean);

    if (scored.length === 0) continue;

    scored.sort((a, b) => {
      if (a.isPano !== b.isPano) return a.isPano ? -1 : 1;
      if (b.capturedAt !== a.capturedAt) return b.capturedAt - a.capturedAt;
      return a.distance - b.distance;
    });

    return scored[0];
  }

  return null;
}

// ---------------------------------------------------------------------------
// Preflight: prove the token can actually see imagery
// ---------------------------------------------------------------------------
// A Client Token returns HTTP 200 with an empty data array for every query, so
// without this check a wrong token looks like "the whole world has no street
// coverage" and takes fifteen minutes to say so.

{
  // Central Paris - if there is no imagery here, the token is the problem.
  const probe =
    `${GRAPH}/images?fields=id&bbox=2.3480,48.8546,2.3560,48.8600&limit=1`;

  let ok = false;
  try {
    const response = await fetch(probe, {
      headers: { Authorization: `OAuth ${MAPILLARY_TOKEN}` },
    });
    if (response.status === 401 || response.status === 403) {
      console.error(`\nMapillary rejected the token (HTTP ${response.status}).\n`);
      process.exit(1);
    }
    const body = await response.json().catch(() => ({}));
    ok = Array.isArray(body?.data) && body.data.length > 0;
  } catch (error) {
    console.error(`\nCould not reach Mapillary: ${error.message}\n`);
    process.exit(1);
  }

  if (!ok) {
    console.error(`
================================================================================
  This token cannot see imagery
================================================================================

  A test query over central Paris returned no images. Paris has some of the
  densest coverage on Mapillary, so this is a token problem, not a coverage one.

  Your application at https://www.mapillary.com/dashboard/developers shows two
  tokens. They are NOT interchangeable:

    Client Token  -> returns an empty result for every query (HTTP 200)
    Access Token  -> the one that works

  Put the **Access Token** in .env.local as MAPILLARY_TOKEN and run again.
================================================================================
`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const { data: existing, error: fetchError } = await supabase
  .from('street_locations')
  .select('slug, mapillary_image_id');

if (fetchError) {
  console.error('Could not read street_locations:', fetchError.message);
  console.error('Have you applied the migrations in supabase/migrations yet?');
  process.exit(1);
}

const resolved = new Set(
  (existing ?? []).filter((r) => r.mapillary_image_id).map((r) => r.slug),
);

const known = new Set((existing ?? []).map((r) => r.slug));
const missingRows = STREET_LOCATION_SEEDS.filter((s) => !known.has(s.slug));

if (missingRows.length) {
  console.warn(
    `\n${missingRows.length} seed(s) are not in the database yet. ` +
      'Run `npm run gen:seed` and apply 0002_seed.sql first.\n',
  );
}

const todo = STREET_LOCATION_SEEDS.filter(
  (s) => known.has(s.slug) && (FORCE || !resolved.has(s.slug)),
).slice(0, LIMIT);

console.log(`\nAtlas Rally - Mapillary seeding`);
console.log(`  locations in database : ${known.size}`);
console.log(`  already resolved      : ${resolved.size}`);
console.log(`  to process now        : ${todo.length}${FORCE ? ' (forced)' : ''}\n`);

if (todo.length === 0) {
  console.log('Nothing to do. Stage 2 is ready.\n');
  process.exit(0);
}

let ok = 0;
let failed = 0;

for (const [index, seed] of todo.entries()) {
  const label = `[${index + 1}/${todo.length}] ${seed.city}, ${seed.country}`;
  process.stdout.write(`${label.padEnd(46)}`);

  let image;
  try {
    image = await findImage(seed);
  } catch (error) {
    console.log('FATAL');
    console.error(`\n${error.message}\n`);
    process.exit(1);
  }

  if (!image) {
    console.log('no imagery');
    failed += 1;
    // Deactivate rather than delete: adding coverage later just needs --force.
    await supabase
      .from('street_locations')
      .update({ is_active: false, last_verified_at: new Date().toISOString() })
      .eq('slug', seed.slug);
    continue;
  }

  // The image's own coordinates become the answer, not the seed's. The seed
  // was only ever a search origin, and scoring must measure against the place
  // the player is actually looking at.
  const { error } = await supabase
    .from('street_locations')
    .update({
      mapillary_image_id: image.id,
      lat: image.lat,
      lng: image.lng,
      is_active: true,
      failure_count: 0,
      last_verified_at: new Date().toISOString(),
    })
    .eq('slug', seed.slug);

  if (error) {
    console.log(`db error: ${error.message}`);
    failed += 1;
    continue;
  }

  console.log(`${image.isPano ? '360' : 'flat'}  ${image.id}`);
  ok += 1;

  // Gentle on a free API that is doing us a favour.
  await new Promise((r) => setTimeout(r, 120));
}

console.log(`\nDone. ${ok} resolved, ${failed} without imagery.`);
if (ok > 0) {
  console.log('Stage 2 is now playable.\n');
} else {
  console.log('Stage 2 has no playable locations yet - matches will run Stage 1 only.\n');
}
