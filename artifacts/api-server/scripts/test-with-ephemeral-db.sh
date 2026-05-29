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

API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PGDATA_DIR="$(mktemp -d -t pg_ephemeral_XXXXXX)"
SOCKET_DIR="$(mktemp -d -t pg_sock_XXXXXX)"
PG_PORT="${EPHEMERAL_PG_PORT:-55432}"
PG_DBNAME="legalverify_test"

cleanup() {
  set +e
  if [ -n "${PG_STARTED:-}" ]; then
    pg_ctl -D "$PGDATA_DIR" -m immediate stop >/dev/null 2>&1
  fi
  rm -rf "$PGDATA_DIR" "$SOCKET_DIR"
}
trap cleanup EXIT

echo "[ephemeral-db] initializing cluster in $PGDATA_DIR"
initdb -D "$PGDATA_DIR" --auth=trust --username=postgres >/dev/null

echo "[ephemeral-db] starting Postgres on port $PG_PORT"
pg_ctl -D "$PGDATA_DIR" \
  -o "-p $PG_PORT -k $SOCKET_DIR -c listen_addresses=127.0.0.1" \
  -w -t 30 start >/dev/null
PG_STARTED=1

echo "[ephemeral-db] creating database $PG_DBNAME"
createdb -h 127.0.0.1 -p "$PG_PORT" -U postgres "$PG_DBNAME"

export DATABASE_URL="postgresql://postgres@127.0.0.1:${PG_PORT}/${PG_DBNAME}"
echo "[ephemeral-db] DATABASE_URL -> $DATABASE_URL"

echo "[ephemeral-db] applying schema"
( cd "$API_DIR" && pnpm exec tsx scripts/bootstrap-test-db.ts )

echo "[ephemeral-db] running test suite"
( cd "$API_DIR" && pnpm exec vitest run )
