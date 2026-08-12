/**
 * Applies every migration to your Supabase database, in order.
 *
 *   npm run db:push
 *
 * A convenience alternative to pasting the files into the Supabase SQL Editor
 * by hand. Uses the `pg` driver directly, so it needs nothing installed beyond
 * this project's dependencies.
 *
 * It reads DATABASE_URL from `.env.local`, which is git-ignored. Put the value
 * there yourself - it contains your database password, so it should never be
 * pasted into a chat, a commit, or a build setting.
 *
 * Where to find it:
 *   Supabase dashboard -> Project Settings -> Database -> Connection string
 *   -> URI tab. Use the **Session pooler** string; the direct connection is
 *   IPv6-only on the free plan and many home networks cannot reach it.
 *
 *   .env.local:
 *     DATABASE_URL=postgresql://postgres.xxxx:YOUR-PASSWORD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
 *
 * If this fails for any reason, the SQL Editor route always works and is
 * documented in README.md step 4. Nothing here is required.
 *
 * Flags:
 *   --only 0007        apply just the migrations whose name contains "0007"
 *   --dry-run          list what would run, and connect, but change nothing
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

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

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error(`
DATABASE_URL is not set.

Create a file called .env.local in the project root (it is git-ignored) with:

  DATABASE_URL=postgresql://postgres.xxxx:YOUR-PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres

Find it in the Supabase dashboard:
  Project Settings -> Database -> Connection string -> URI

Prefer the "Session pooler" string. The direct db.xxxx.supabase.co host is
IPv6-only on the free plan and often unreachable from home connections.

You can skip this script entirely and paste the migrations into the Supabase
SQL Editor instead - see README.md step 4.
`);
  process.exit(1);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const onlyIndex = args.indexOf('--only');
const only = onlyIndex !== -1 ? args[onlyIndex + 1] : null;

// ---------------------------------------------------------------------------
// Discover migrations
// ---------------------------------------------------------------------------

const migrationsDir = resolve(root, 'supabase/migrations');

// Ordered by filename, which is why they are numbered. Each depends on the
// ones before it, so order is not cosmetic.
let migrations = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

if (only) migrations = migrations.filter((f) => f.includes(only));

if (migrations.length === 0) {
  console.error(
    only
      ? `No migrations matched "${only}".`
      : 'No migrations found. Run `npm run gen:seed` if 0002_seed.sql is missing.',
  );
  process.exit(1);
}

console.log(`\nApplying ${migrations.length} migration(s):\n`);

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const client = new pg.Client({
  connectionString: DATABASE_URL,
  // Supabase terminates TLS at the pooler with a publicly-trusted certificate,
  // but some corporate trust stores lack the intermediate. Verification is
  // relaxed rather than failing a one-off admin task on a proxy's CA bundle.
  ssl: { rejectUnauthorized: false },
  // DDL on a cold instance can be slow; the default would give up too early.
  statement_timeout: 120_000,
  connectionTimeoutMillis: 30_000,
});

try {
  await client.connect();
} catch (error) {
  console.error(`
Could not connect to the database.

  ${error.message}

Common causes:
  - the password in DATABASE_URL is wrong, or contains characters that need
    URL-encoding (@ must be written %40, & must be %26, : must be %3A)
  - you used the direct connection string instead of the Session pooler one.
    The direct host is IPv6-only on the free plan.
  - the project is still provisioning, or is paused after 7 days idle

The Supabase SQL Editor route always works - see README.md step 4.
`);
  process.exit(1);
}

let applied = 0;
try {
  for (const file of migrations) {
    process.stdout.write(`  ${file.padEnd(28)}`);

    if (dryRun) {
      console.log('(dry run)');
      continue;
    }

    const sql = readFileSync(resolve(migrationsDir, file), 'utf8');
    try {
      await client.query(sql);
      console.log('ok');
      applied += 1;
    } catch (error) {
      console.log('FAILED\n');
      console.error(`  ${error.message}`);
      if (error.position) console.error(`  at character ${error.position}`);
      console.error(`
Stopped at ${file}. Migrations are ordered and each depends on the ones before
it, so nothing after this point ran.

Re-running from the start is safe - the migrations are written to be idempotent.
`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}

if (process.exitCode === 1) process.exit(1);

console.log(`
${applied}/${migrations.length} migrations applied.

Next:
  1. Supabase dashboard -> Authentication -> Sign In / Providers
     Turn ON "Anonymous sign-ins". Nothing works without this.
  2. npm run verify:live         (proves the whole backend end to end)
  3. npm run seed:mapillary      (only if you skipped 0007_resolved_imagery)
`);
