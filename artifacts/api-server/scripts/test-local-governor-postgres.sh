#!/usr/bin/env bash
set -euo pipefail
ROOT="$(mktemp -d /tmp/gp_local_governor_XXXXXX)"
cleanup() { pg_ctl -D "$ROOT/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$ROOT"; }
trap cleanup EXIT
mkdir "$ROOT/socket"
initdb -D "$ROOT/data" --auth=trust -U postgres >/dev/null
pg_ctl -D "$ROOT/data" -l "$ROOT/server.log" -o "-k $ROOT/socket -h '' -p 15479" -w start >/dev/null
PGHOST="$ROOT/socket" PGPORT=15479 PGUSER=postgres createdb local_governor_test
# Discrete connection variables point only at the disposable Unix socket.
env -u DATABASE_URL PGHOST="$ROOT/socket" PGPORT=15479 PGUSER=postgres PGDATABASE=local_governor_test \
  LOCAL_GOVERNOR_EPHEMERAL=1 pnpm exec vitest run src/routes/local-governor.postgres.test.ts