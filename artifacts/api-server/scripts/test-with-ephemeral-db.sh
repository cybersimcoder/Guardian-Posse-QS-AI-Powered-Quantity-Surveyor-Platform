#!/usr/bin/env bash
# ─── Run the api-server test suite against a disposable Postgres ──────────────
#
# The legal-verify integration suite (legalVerifyEngine.integration.test.ts)
# skips entirely unless DATABASE_URL is set. In CI/validation that means the
# live-pipeline coverage silently does not run. This script boots a throwaway
# Postgres in a temp dir, applies the production-faithful schema, points
# DATABASE_URL at it, runs the suite (so the integration suite RUNS, not skips),
# then tears the database down — leaving the real dev/prod ledger untouched.
#
# Self-contained: no external services, no network. Postgres binaries come from
# the Nix toolchain already on PATH.
set -euo pipefail
umask 077

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PGDATA_DIR="$(mktemp -d -t pg_ephemeral_XXXXXX)"
SOCKET_DIR="$(mktemp -d -t pg_sock_XXXXXX)"
PG_PORT="${EPHEMERAL_PG_PORT:-55432}"
PG_DBNAME="legalverify_test"

cleanup() {
  local status=$?
  trap - EXIT
  set +e
  if [[ -f "$PGDATA_DIR/postmaster.pid" ]]; then
    if ! pg_ctl -D "$PGDATA_DIR" -m immediate -w stop >/dev/null 2>&1; then
      echo "[ephemeral-db] cleanup failed; retained temporary cluster: $PGDATA_DIR" >&2
      exit 1
    fi
  fi
  rm -rf "$PGDATA_DIR" "$SOCKET_DIR"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ ! "$PG_PORT" =~ ^[0-9]{1,5}$ ]] ||
   (( 10#$PG_PORT < 1 || 10#$PG_PORT > 65535 )); then
  echo "[ephemeral-db] EPHEMERAL_PG_PORT must be an integer from 1 to 65535" >&2
  exit 1
fi
PG_PORT="$((10#$PG_PORT))"

echo "[ephemeral-db] initializing cluster in $PGDATA_DIR"
initdb -D "$PGDATA_DIR" --auth=trust --username=postgres >/dev/null

echo "[ephemeral-db] starting Postgres on a private Unix socket (port $PG_PORT; no TCP)"
# Each invocation owns a different socket directory, so simultaneous validation
# runs cannot contend for a shared loopback port or connect to another runner.
if ! pg_ctl -D "$PGDATA_DIR" -l "$PGDATA_DIR/server.log" \
  -o "-p $PG_PORT -k $SOCKET_DIR -c listen_addresses=''" \
  -w -t 30 start >/dev/null; then
  echo "[ephemeral-db] startup failed:" >&2
  cat "$PGDATA_DIR/server.log" >&2 || true
  exit 1
fi

echo "[ephemeral-db] creating database $PG_DBNAME"
createdb -h "$SOCKET_DIR" -p "$PG_PORT" -U postgres "$PG_DBNAME"

export DATABASE_URL="postgresql://postgres@localhost/${PG_DBNAME}?host=${SOCKET_DIR}&port=${PG_PORT}"
export EPHEMERAL_DATABASE_TESTS="1"
export SESSION_SECRET="ephemeral-test-session-secret-not-for-production"
export GUARDIAN_GOVERNOR_TEST_ROOT="$PGDATA_DIR"
node -e '
  const fs = require("node:fs");
  const [dataDirectory, socketDirectory, port] = process.argv.slice(1);
  fs.writeFileSync(dataDirectory + "/.guardian-governor-test.json",
    JSON.stringify({dataDirectory, socketDirectory, database:"legalverify_test", port:Number(port)}), {mode:0o600});
' "$PGDATA_DIR" "$SOCKET_DIR" "$PG_PORT"
# Every Vitest worker writes to the same disposable governance stream. Give
# only that stream one isolated key so cross-worker appends remain verifiable
# without changing the global audit-key state exercised by unit tests.
export GOVERNANCE_TEST_SIGNING_KEY="ephemeral-governance-stream-key-not-for-production"
echo "[ephemeral-db] DATABASE_URL -> $DATABASE_URL"

# Bind the connected server to the private marker before any schema writes.
( cd "$API_DIR" && pnpm exec tsx scripts/guardian-governor-test-isolation.ts )

# Step 1: push the full drizzle schema. This is the source-of-truth for ALL
# feature tables (recruiting, qs_*, rp_*, legal_*, marssim_*). Without this,
# bootstrap-test-db.ts (which only runs createIndexes) would emit dozens of
# benign "relation does not exist" warnings for tables whose CREATE TABLE DDL
# lives in the drizzle schema rather than createIndexes' TABLES list — meaning
# those tables never get provisioned on the throwaway DB and their storage
# regressions could ship unnoticed. --force runs non-interactively.
echo "[ephemeral-db] pushing drizzle schema (all feature tables)"
( cd "$API_DIR" && pnpm --filter @workspace/db run push-force )

# Step 2: layer on the idempotent indexes + the handful of feature tables whose
# DDL only lives in createIndexes (additive; CREATE ... IF NOT EXISTS).
echo "[ephemeral-db] applying indexes"
( cd "$API_DIR" && pnpm exec tsx scripts/bootstrap-test-db.ts )

echo "[ephemeral-db] running test suite"
# Imported route bootstraps and schema-mutating fixtures share this disposable
# database. Run files sequentially; PostgreSQL CREATE TABLE IF NOT EXISTS alone
# does not serialize concurrent creation of its underlying catalogue types.
( cd "$API_DIR" && pnpm exec vitest run --maxWorkers=1 --no-file-parallelism \
  --reporter=default --reporter="$API_DIR/scripts/release-progress-reporter.mjs" "$@" )
