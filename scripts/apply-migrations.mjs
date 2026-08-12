/**
 * Applies every migration to your Supabase database, in order.
 *
 *   npm run db:push
 *
 * This is a convenience alternative to pasting five files into the Supabase SQL
 * Editor by hand. It uses the `psql` inside a throwaway Docker container, so
 * nothing needs installing.
 *
 * It reads DATABASE_URL from `.env.local`, which is git-ignored. Put the value
 * there yourself - it contains your database password, so it should never be
 * pasted into a chat, a commit, or a build setting.
 *
 * Where to find it:
 *   Supabase dashboard -> Project Settings -> Database -> Connection string
 *   -> URI tab.  Use the **Session pooler** string if one is offered; the
 *   direct connection is IPv6-only on the free tier and many home networks
 *   cannot reach it.
 *
 *   .env.local:
 *     DATABASE_URL=postgresql://postgres.xxxx:YOUR-PASSWORD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
 *
 * If this fails for any reason, the SQL Editor route always works and is
 * documented in README.md step 4. Nothing here is required.
 */

import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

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

// Supabase requires TLS. Add it if the copied URL did not include it.
const url = DATABASE_URL.includes('sslmode=')
  ? DATABASE_URL
  : DATABASE_URL + (DATABASE_URL.includes('?') ? '&' : '?') + 'sslmode=require';

// ---------------------------------------------------------------------------

const MIGRATIONS = [
  '0001_schema.sql',
  '0002_seed.sql',
  '0003_functions.sql',
  '0004_match.sql',
  '0005_security.sql',
];

for (const file of MIGRATIONS) {
  if (!existsSync(resolve(root, 'supabase/migrations', file))) {
    console.error(`Missing migration: supabase/migrations/${file}`);
    console.error('Run `npm run gen:seed` if 0002_seed.sql is the missing one.');
    process.exit(1);
  }
}

function docker(args, options = {}) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: options.capture ? 'pipe' : 'inherit',
    ...options,
  });
}

try {
  execFileSync('docker', ['--version'], { stdio: 'ignore' });
} catch {
  console.error(`
Docker is not available, and this script uses the psql inside a container so
that nothing has to be installed.

Use the Supabase SQL Editor instead - README.md step 4. It takes about two
minutes and needs no tooling at all.
`);
  process.exit(1);
}

console.log('\nApplying migrations to your Supabase database...\n');

// Mount the migrations read-only. The connection string is passed as an
// argument to the container, never written to disk or logged.
const mount = `${resolve(root, 'supabase/migrations')}:/migrations:ro`;

// Fail fast with a clear message if we cannot reach the database at all.
try {
  docker(
    [
      'run', '--rm', '-i',
      'postgres:15-alpine',
      'psql', url, '-v', 'ON_ERROR_STOP=1', '-t', '-c', 'select 1',
    ],
    { capture: true },
  );
} catch {
  console.error(`
Could not connect to the database.

Common causes:
  - the password in DATABASE_URL is wrong, or contains characters that need
    URL-encoding (a literal @ must be written %40, : must be %3A)
  - you used the direct connection string instead of the Session pooler one.
    The direct host is IPv6-only on the free plan.
  - the project is still provisioning, or is paused after 7 days idle

The Supabase SQL Editor route always works - see README.md step 4.
`);
  process.exit(1);
}

let applied = 0;
for (const file of MIGRATIONS) {
  process.stdout.write(`  ${file.padEnd(22)}`);
  try {
    docker(
      [
        'run', '--rm',
        '-v', mount,
        'postgres:15-alpine',
        'psql', url, '-v', 'ON_ERROR_STOP=1', '-q', '-f', `/migrations/${file}`,
      ],
      { capture: true },
    );
    console.log('ok');
    applied += 1;
  } catch (error) {
    console.log('FAILED\n');
    // psql writes the useful detail to stderr.
    const detail = error.stderr?.toString().trim();
    if (detail) console.error(detail.split('\n').slice(0, 12).join('\n'));
    console.error(`
Stopped at ${file}. Migrations are ordered and each depends on the ones before
it, so nothing after this point ran.

Re-running from the start is safe - the migrations are written to be idempotent.
`);
    process.exit(1);
  }
}

console.log(`
${applied}/${MIGRATIONS.length} migrations applied.

Next:
  1. Supabase dashboard -> Authentication -> Sign In / Providers
     Turn ON "Anonymous sign-ins". Nothing works without this.
  2. npm run seed:mapillary      (optional - enables Stage 2)
`);
