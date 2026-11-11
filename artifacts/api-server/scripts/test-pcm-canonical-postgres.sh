#!/usr/bin/env bash
# Explicit opt-in ONLY. Starts/stops a disposable private-socket database.
# No ordinary application environment, installers, native workers or services.
set -euo pipefail
if [[ "${1:-}" != "--allow-disposable-postgres" || $# -ne 1 ]]; then
  echo "NOT RUN: explicit approval required: --allow-disposable-postgres" >&2
  exit 64
fi
API_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ "${GP_PCM_RUNNER_CLEAN:-}" != 1 ]]; then
  exec env -i PATH="$PATH" HOME=/tmp GP_PCM_RUNNER_CLEAN=1 \
    bash "$API_DIR/scripts/test-pcm-canonical-postgres.sh" --allow-disposable-postgres
fi
if [[ "$(id -u)" == 0 ]]; then
  # Use an existing unprivileged account; never create users or chmod the repo.
  id postgres >/dev/null
  exec runuser -u postgres -- env -i PATH="$PATH" HOME=/tmp \
    bash "$API_DIR/scripts/test-pcm-canonical-postgres.sh" --allow-disposable-postgres
fi
umask 077
export PATH="/usr/lib/postgresql/18/bin:$PATH"
for binary in node initdb pg_ctl createdb; do command -v "$binary" >/dev/null; done
ROOT="$(mktemp -d -t gov_pg_XXXXXXXX)"
DATA="$ROOT/data"; SOCKET="$ROOT/socket"
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -f "$DATA/postmaster.pid" ]]; then
    if ! pg_ctl -D "$DATA" -m immediate -w stop >/dev/null 2>&1; then
      echo "Cleanup failed; private test cluster retained at $ROOT" >&2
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
node -e '
  const fs=require("node:fs"); const [root,dataDirectory,socketDirectory]=process.argv.slice(1);
  fs.writeFileSync(root+"/.guardian-governor-test.json",
    JSON.stringify({dataDirectory,socketDirectory,database:"guardian_governor_test",port:5432}),{mode:0o600});
' "$ROOT" "$DATA" "$SOCKET"
cd "$API_DIR"
# Start the test process with a minimal environment, never inherited app keys,
# DB URLs, loader hooks, provider flags or deployment markers.
env -i PATH="$PATH" HOME="$ROOT" TMPDIR=/tmp \
  DATABASE_URL="postgresql://postgres@localhost/guardian_governor_test?host=$SOCKET&port=5432" \
  EPHEMERAL_DATABASE_TESTS=1 GUARDIAN_GOVERNOR_TEST_ROOT="$ROOT" GP_PCM_CANONICAL_TESTS=1 \
  node node_modules/vitest/vitest.mjs run src/routes/pcm-roundtrip-sandbox.postgres.integration.test.ts \
    --configLoader runner --maxWorkers=1 --no-file-parallelism --cache=false
