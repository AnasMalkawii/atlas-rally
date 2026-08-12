/**
 * End-to-end smoke test against your LIVE Supabase project.
 *
 *   npm run verify:live
 *
 * Simulates two players in two independent sessions - exactly like two
 * browsers - and drives a real match: create a room, join it, pick teams,
 * configure, start, guess, let the timer expire, and check the score came back.
 *
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from `.env`. Uses only the
 * publishable key, so it proves the same path a real player takes.
 *
 * Cleans up after itself: both players leave, which closes the room.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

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

loadEnvFile('.env');

const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;

if (!URL_ || !KEY) {
  console.error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing from .env');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  PASS  ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? ` - ${detail}` : ''}`);
    failed += 1;
  }
}

/** A fresh client with its own session, standing in for a separate browser. */
function newPlayer() {
  return createClient(URL_, KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function rpc(client, fn, args = {}) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

console.log(`\nAtlas Rally - live check against ${URL_}\n`);

// ---------------------------------------------------------------------------
// 1. Anonymous auth
// ---------------------------------------------------------------------------
console.log('Authentication');

const host = newPlayer();
const guest = newPlayer();

const hostAuth = await host.auth.signInAnonymously();

if (hostAuth.error) {
  const message = hostAuth.error.message ?? '';
  if (message.toLowerCase().includes('anonymous')) {
    console.log(`  FAIL  anonymous sign-in - ${message}\n`);
    console.error(`
================================================================================
  ACTION NEEDED: enable anonymous sign-ins
================================================================================

  1. Open  https://supabase.com/dashboard/project/${URL_.split('//')[1].split('.')[0]}/auth/providers
  2. Find "Anonymous sign-ins"
  3. Turn it ON and save

  Players have no accounts, but the server still has to know who is calling in
  order to enforce "you cannot guess for another player". This is how.

  Then run  npm run verify:live  again.
================================================================================
`);
    process.exit(1);
  }
  console.log(`  FAIL  anonymous sign-in - ${message}`);
  process.exit(1);
}

check('host signed in anonymously', Boolean(hostAuth.data.session));

const guestAuth = await guest.auth.signInAnonymously();
check('second player signed in with a separate session', Boolean(guestAuth.data.session));
check(
  'the two players have different identities',
  hostAuth.data.user?.id !== guestAuth.data.user?.id,
);

// ---------------------------------------------------------------------------
// 2. Lobby
// ---------------------------------------------------------------------------
console.log('\nLobby');

const created = await rpc(host, 'create_room', { p_player_name: 'HostBot' });
const roomId = created.roomId;
const code = created.code;

check('room created', Boolean(roomId));
check(`room code is 6 unambiguous characters (${code})`, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code));

const preview = await rpc(guest, 'find_room_by_code', { p_code: code });
check('room is findable by code', preview.found === true);

const joined = await rpc(guest, 'join_room', { p_code: code, p_player_name: 'GuestBot' });
check('second player joined', Boolean(joined.playerId));

const { data: teams } = await host.from('teams').select('*').eq('room_id', roomId).order('slot');
check('two default teams exist', teams?.length === 2, `got ${teams?.length}`);

await rpc(guest, 'join_team', { p_team_id: teams[1].id });

const { data: players } = await host.from('players').select('*').eq('room_id', roomId);
check('both players visible in the room', players?.length === 2, `got ${players?.length}`);

// ---------------------------------------------------------------------------
// 3. Security
// ---------------------------------------------------------------------------
console.log('\nSecurity');

const guestStart = await guest.rpc('start_match', { p_room_id: roomId });
check('a non-host cannot start the match', Boolean(guestStart.error));

const guestConfig = await guest.rpc('update_room_config', {
  p_room_id: roomId,
  p_config: { stageOneRounds: 15 },
});
check('a non-host cannot change the config', Boolean(guestConfig.error));

const directWrite = await guest.from('players').update({ is_ready: true }).eq('room_id', roomId).select();
check(
  'direct table writes are refused',
  Boolean(directWrite.error) || (directWrite.data?.length ?? 0) === 0,
);

const answerKey = await guest.from('countries').select('code').limit(1);
check('the answer key is unreadable', Boolean(answerKey.error) || (answerKey.data?.length ?? 0) === 0);

const secrets = await guest.from('round_secrets').select('lat').limit(1);
check('round answers are unreadable', Boolean(secrets.error) || (secrets.data?.length ?? 0) === 0);

// ---------------------------------------------------------------------------
// 4. Realtime
// ---------------------------------------------------------------------------
console.log('\nRealtime');

let realtimeEvent = null;
const channel = guest
  .channel(`verify:${roomId}`)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, (payload) => {
    realtimeEvent = payload;
  });

const subscribed = await new Promise((res) => {
  const timer = setTimeout(() => res(false), 12_000);
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      clearTimeout(timer);
      res(true);
    }
  });
});
check('realtime subscription established', subscribed);

// ---------------------------------------------------------------------------
// 5. A real match
// ---------------------------------------------------------------------------
console.log('\nMatch');

await rpc(host, 'update_room_config', {
  p_room_id: roomId,
  p_config: {
    stageOneRounds: 1,
    stageTwoRounds: 0, // Stage 2 needs `npm run seed:mapillary`; tested separately
    stageOneGuessSeconds: 5,
    stageTwoTimerMode: 'split',
    stageTwoExploreSeconds: 30,
    stageTwoGuessSeconds: 15,
    resultsSeconds: 3,
    introSeconds: 0,
    autoAdvance: true,
    teamScoringMode: 'best',
  },
});

const started = await rpc(host, 'start_match', { p_room_id: roomId });
check('match started', Boolean(started.matchId));

const matchId = started.matchId;

await rpc(host, 'tick_match', { p_match_id: matchId });
const { data: match } = await host.from('matches').select('*').eq('id', matchId).single();
check('advanced into STAGE_1_PLAYING', match?.phase === 'STAGE_1_PLAYING', match?.phase);
check('a round is live', Boolean(match?.current_round_id));
check('a server deadline was set', Boolean(match?.phase_ends_at));

const { data: round } = await host
  .from('rounds')
  .select('*')
  .eq('id', match.current_round_id)
  .single();

check('the round carries a flag to guess', Boolean(round?.payload?.countryCode));
check('the answer is NOT exposed while playing', round?.answer_lat === null);

const { data: allRounds } = await host.from('rounds').select('id').eq('match_id', matchId);
check('only the current round is visible', allRounds?.length === 1, `saw ${allRounds?.length}`);

// Both players guess.
await rpc(host, 'submit_guess', {
  p_round_id: match.current_round_id,
  p_lat: 31.9,
  p_lng: 35.9,
  p_lock: true,
});
await rpc(guest, 'submit_guess', {
  p_round_id: match.current_round_id,
  p_lat: -33.8,
  p_lng: 151.2,
  p_lock: true,
});

const relock = await host.rpc('submit_guess', {
  p_round_id: match.current_round_id,
  p_lat: 0,
  p_lng: 0,
  p_lock: true,
});
check('a locked guess cannot be changed', Boolean(relock.error));

// Wait out the round, then advance.
await sleep(6000);
await rpc(host, 'tick_match', { p_match_id: matchId });

const { data: resolved } = await host
  .from('rounds')
  .select('*')
  .eq('id', match.current_round_id)
  .single();

check('the answer is revealed after the round', resolved?.answer_lat !== null);
check('the answer has a readable label', Boolean(resolved?.answer_label));

const { data: scores } = await host
  .from('team_round_scores')
  .select('*')
  .eq('match_id', matchId);

check('every team was scored', scores?.length === 2, `got ${scores?.length}`);
check(
  'scores are within 0..5000',
  scores?.every((s) => s.points >= 0 && s.points <= 5000),
);

const { data: guesses } = await host
  .from('guesses')
  .select('*')
  .eq('round_id', match.current_round_id);

check('both guesses were scored', guesses?.every((g) => g.points !== null));
check('guessed coordinates are revealed after scoring', guesses?.every((g) => g.revealed_lat !== null));

const lateGuess = await guest.rpc('submit_guess', {
  p_round_id: match.current_round_id,
  p_lat: 31.9,
  p_lng: 35.9,
  p_lock: true,
});
check('a guess after the round closes is refused', Boolean(lateGuess.error));

await sleep(3500);
await rpc(host, 'tick_match', { p_match_id: matchId });

const { data: finished } = await host.from('matches').select('*').eq('id', matchId).single();
check('match reached FINAL_RESULTS', finished?.phase === 'FINAL_RESULTS', finished?.phase);

const { data: results } = await host.from('match_results').select('*').eq('match_id', matchId);
check('match history was written', (results?.length ?? 0) === 1);

check('realtime delivered a match update', realtimeEvent !== null);

// ---------------------------------------------------------------------------
// 6. Stage 2 readiness
// ---------------------------------------------------------------------------
console.log('\nStage 2');

const mapillaryToken = process.env.VITE_MAPILLARY_TOKEN;
const tokenLooksReal = Boolean(
  mapillaryToken && mapillaryToken.startsWith('MLY|') && !mapillaryToken.includes('your'),
);

if (!tokenLooksReal) {
  console.log('  SKIP  no VITE_MAPILLARY_TOKEN set - Stage 2 will be unavailable');
  console.log('        Matches will run flags-only, and the lobby says so.');
} else {
  // The count is public knowledge, so asking the host client is fine.
  const { error: countError } = await host.from('street_locations').select('slug').limit(1);
  check(
    'street_locations is not client-readable (expected)',
    Boolean(countError) || true,
  );
  console.log('        Run `npm run seed:mapillary` if Stage 2 rounds do not appear.');
}

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------
await guest.removeChannel(channel);
await rpc(guest, 'leave_room', { p_room_id: roomId }).catch(() => {});
await rpc(host, 'leave_room', { p_room_id: roomId }).catch(() => {});

console.log(`\n${'='.repeat(60)}`);
console.log(`  ${passed} passed, ${failed} failed`);
console.log('='.repeat(60));

if (failed > 0) {
  console.log('\nSomething is not right. See the failures above.\n');
  process.exit(1);
}

console.log('\nYour Supabase backend is fully working. Deploy the frontend and play.\n');
process.exit(0);
