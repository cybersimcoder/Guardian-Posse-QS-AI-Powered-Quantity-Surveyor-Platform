#!/usr/bin/env bash
# No TCP listener; no app/dev/production DB connection or schema changes.
set -euo pipefail
umask 077
API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(mktemp -d -t gov_pg_XXXXXXXX)"
DATA="$ROOT/data"
SOCKET="$ROOT/socket"
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -f "$DATA/postmaster.pid" ]]; then
    if ! pg_ctl -D "$DATA" -m immediate -w stop >/dev/null 2>&1; then
      echo "[governor-postgres] cleanup failed; retained temporary cluster: $ROOT" >&2
      exit 1
    fi
  fi
  rm -rf -- "$ROOT"
  exit "$status"
}
trap cleanup EXIT
mkdir -m 700 "$DATA" "$SOCKET"
initdb -D "$DATA" --auth=trust --username=postgres >/dev/null
pg_ctl -D "$DATA" -l "$ROOT/server.log" \
  -o "-p 5432 -k $SOCKET -c listen_addresses=''" -w -t 30 start >/dev/null
createdb -h "$SOCKET" -p 5432 -U postgres guardian_governor_test
export EPHEMERAL_DATABASE_TESTS=1
export GUARDIAN_GOVERNOR_TEST_ROOT="$ROOT"
export DATABASE_URL="postgresql://postgres@localhost/guardian_governor_test?host=$SOCKET&port=5432"
node -e '
  const fs = require("node:fs");
  const [root, dataDirectory, socketDirectory] = process.argv.slice(1);
  fs.writeFileSync(root + "/.guardian-governor-test.json",
    JSON.stringify({dataDirectory, socketDirectory, database:"guardian_governor_test", port:5432}), {mode:0o600});
' "$ROOT" "$DATA" "$SOCKET"
cd "$API_DIR"
pnpm exec tsx scripts/guardian-governor-test-isolation.ts
# Push the real schema only after actual server identity has been verified.
pnpm --filter @workspace/db run push-force
echo "[governor-postgres] running isolated Governor regression groups"
pnpm exec vitest run \
  src/routes/cm.postgres.test.ts \
  src/routes/guardian-governor.retention.postgres.test.ts \
  src/routes/projects.retention.postgres.test.ts \
  src/routes/projects.retention.test.ts \
  src/routes/guardian-governor.postgres.integration.test.ts \
  src/routes/guardian-governor.smoke.test.ts \
  src/lib/guardian-governor.test.ts \
  src/lib/guardian-engineering-math.test.ts \
  src/lib/guardian-task-scope.test.ts \
  src/services/guardianNativeBridge/bridge.test.ts \
  src/lib/guardian-governor-offline.test.ts \
  src/services/guardianGovernorOfflineVerifierCli.smoke.test.ts \
  src/lib/guardian-governor-test-isolation.test.ts "$@"