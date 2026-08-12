#!/usr/bin/env bash
#
# Applies the migrations to a throwaway PostgreSQL container and plays a whole
# match through the real RPCs with RLS active.
#
#   npm run test:db          (or: bash supabase/tests/run.sh)
#
# Requires Docker. Nothing else - no Supabase account, no network calls beyond
# pulling the postgres image once.
#
# This is the only way to verify the authoritative game engine, because the
# engine is SQL. The Vitest suite covers the shared client-side rules; this
# covers the database that actually enforces them.

set -euo pipefail

CONTAINER="${ATLAS_TEST_CONTAINER:-atlas-rally-test-db}"
IMAGE="postgres:15-alpine"

# Host path, in whatever form Docker expects. Git Bash reports /c/Users/... but
# Docker Desktop needs C:/Users/..., and `pwd -W` is the documented way to ask
# for the latter. On Linux and macOS this branch simply does not apply.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if command -v cygpath >/dev/null 2>&1; then
  ROOT_HOST="$(cygpath -w "$ROOT")"
else
  ROOT_HOST="$ROOT"
fi

# Container-side paths must NOT be rewritten by MSYS. Applied per-command rather
# than exported, so the host path above is still translated correctly.
dexec() { MSYS_NO_PATHCONV=1 docker exec "$CONTAINER" "$@"; }

cleanup() {
  if [ "${ATLAS_KEEP_DB:-0}" != "1" ]; then
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  else
    echo "Container $CONTAINER left running (ATLAS_KEEP_DB=1)."
  fi
}
trap cleanup EXIT

echo "Starting $IMAGE as $CONTAINER..."
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD=atlas \
  -e POSTGRES_DB=atlas \
  "$IMAGE" >/dev/null

printf 'Waiting for PostgreSQL'
for _ in $(seq 1 60); do
  if dexec pg_isready -U postgres -d atlas >/dev/null 2>&1; then
    echo " ready."
    break
  fi
  printf '.'
  sleep 1
done

if ! dexec pg_isready -U postgres -d atlas >/dev/null 2>&1; then
  echo ""
  echo "PostgreSQL did not become ready in time."
  exit 1
fi

docker cp "$ROOT_HOST/supabase" "$CONTAINER:/supabase" >/dev/null

psql_run() {
  dexec psql -U postgres -d atlas -v ON_ERROR_STOP=1 -q -f "$1"
}

echo ""
echo "Applying migrations..."
# The shim stands in for the parts of a Supabase project the migrations expect
# (the auth schema, the anon/authenticated roles). It never runs in production.
for file in \
  /supabase/tests/00_supabase_shim.sql \
  /supabase/migrations/0001_schema.sql \
  /supabase/migrations/0002_seed.sql \
  /supabase/migrations/0003_functions.sql \
  /supabase/migrations/0004_match.sql \
  /supabase/migrations/0005_security.sql
do
  printf '  %-28s' "$(basename "$file")"
  if psql_run "$file" >/dev/null 2>&1; then
    echo "ok"
  else
    echo "FAILED"
    psql_run "$file" || true
    exit 1
  fi
done

echo ""
psql_run /supabase/tests/01_match_flow.sql

echo "Done."
