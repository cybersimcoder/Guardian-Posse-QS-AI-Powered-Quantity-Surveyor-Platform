#!/usr/bin/env bash
# Disposable Unix-socket-only PostgreSQL fixture. No host credentials/DBs.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NODE_BIN="${NODE_BIN:-node}"
PG_BIN="$(pg_config --bindir)"
BASE="$(mktemp -d /tmp/gp-composer-postgres.XXXXXX)"
RUN_AS=()
ADMIN="$(id -un)"
if [ "$(id -u)" -eq 0 ]; then
  ADMIN=postgres
  RUN_AS=(runuser -u postgres --)
  chown postgres "$BASE"
fi
cleanup() {
  "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$BASE/data" -m immediate -w stop >/dev/null 2>&1 || true
  # Only the uniquely owned fixture created by this invocation is removed.
  rm -rf -- "$BASE"
}
trap cleanup EXIT
"${RUN_AS[@]}" mkdir "$BASE/socket"
"${RUN_AS[@]}" "$PG_BIN/initdb" -D "$BASE/data" --auth-local=trust --auth-host=reject >/dev/null
"${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$BASE/data" -l "$BASE/server.log" \
  -o "-h '' -k '$BASE/socket' -p 5432" -w start >/dev/null
PSQL=("$PG_BIN/psql" -X -v ON_ERROR_STOP=1 -h "$BASE/socket" -p 5432 -U "$ADMIN")
"${PSQL[@]}" -d postgres -c "CREATE DATABASE composer_test" >/dev/null
"${PSQL[@]}" -d composer_test -f "$ROOT/docs/deployment/sql/composer-workspace-v1.sql" >/dev/null
"${PSQL[@]}" -d composer_test >/dev/null <<'SQL'
CREATE ROLE composer_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA gp_composer TO composer_runtime;
GRANT SELECT ON gp_composer.schema_version TO composer_runtime;
GRANT SELECT,INSERT ON gp_composer.workspaces, gp_composer.audit TO composer_runtime;
GRANT UPDATE(name,tagline,primary_color,secondary_color,background_color,status,revision,updated_at)
  ON gp_composer.workspaces TO composer_runtime;
SQL
COMPOSER_DISPOSABLE_TESTS=1 COMPOSER_TEST_SOCKET="$BASE/socket" COMPOSER_TEST_ADMIN="$ADMIN" \
  "$NODE_BIN" --test "$ROOT/artifacts/api-server/src/composer/composer-postgres.test.mjs"
