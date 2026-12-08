#!/usr/bin/env bash
# Prepare unsigned development build evidence before checks that consume it.
# Original checks still run unchanged. This never installs, signs, or deploys.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
lock_mode=shared
prepare_catalog=0
while (( $# )); do
case "$1" in
--exclusive)
  # Tamper/recovery suites temporarily modify delivered bytes. They must not
  # overlap a reader's readiness check, validation body, or final freshness check.
  lock_mode=exclusive
  shift
  ;;
--api-release) prepare_catalog=1; shift ;;
*) break ;;
esac
done
if (( $# == 0 )); then
  echo "Usage: with-build-evidence.sh [--exclusive] [--api-release] <validation command> [args...]" >&2
  exit 64
fi

mkdir -p generated-artifacts/validation-builds
exec 9>generated-artifacts/validation-builds/build.lock
state_runner="$PWD/artifacts/api-server/node_modules/.bin/tsx"
if [[ ! -x "$state_runner" ]]; then
  echo "[validation-builds] Install the declared api-server development dependencies; tsx is unavailable." >&2
  exit 127
fi
ready() {
  local status=0
  # pnpm --filter exec normalizes child failures to 1, losing our stale/tool
  # distinction. The declaring package's installed runner preserves the status.
  "$state_runner" scripts/qualification/build-evidence-state.mts --quiet 9>&- || status=$?
  if (( status != 0 && status != 10 )); then
    echo "[validation-builds] Readiness tool failed; refusing to interpret it as stale evidence." >&2
    exit "$status"
  fi
  return "$status"
}
prepared=0

# Read-only checks share outputs; declared tamper suites hold the writer lock.
# Only the preparer can replace outputs. Recheck
# after acquiring the lock: concurrent validation jobs must not queue repeated
# builds behind a long-running test that is already reading current outputs.
flock --"$lock_mode" 9
until ready; do
  flock --unlock 9
  if flock --exclusive --nonblock 9; then
    if ! ready; then
      if (( prepared )); then
        echo "[validation-builds] Inputs changed again after preparation; refusing repeated rebuilds." >&2
        exit 1
      fi
      prepared=1
      echo "[validation-builds] Preparing matching development builds; no release signatures or device effects."
      (
      # The parent owns the lock. Build tools and any background descendants
      # must not keep it alive after this wrapper exits.
      exec 9>&-
      pnpm --filter @guardian-posse/nucleus-sdk run build
      # Grid's export producer updates canonical shared source/public bytes.
      # Run it before any frontend that fingerprints the unified library tree.
      PORT=8081 BASE_PATH=/guardianposse-grid/ pnpm --filter @workspace/guardianposse-grid run build
      PORT=5000 BASE_PATH=/ai-governance-evidence/ pnpm --filter @workspace/ai-governance-evidence run build
      PORT=5000 BASE_PATH=/ pnpm --filter @workspace/guardian-qs run build
      pnpm --filter @workspace/api-server run enclave:sbom
      pnpm --filter @workspace/api-server run build
      pnpm run sovereign:integrity
      pnpm run sovereign:integrity:check
      "$state_runner" scripts/qualification/build-evidence-state.mts
      )
    fi
    flock --"$lock_mode" 9
  else
    flock --"$lock_mode" 9
  fi
done
if (( prepare_catalog )); then
  # Compilation is preparation, not test execution. The original preflight
  # rechecks the cache and still runs its SQL/process assertions in the budget.
  bash scripts/offline/prepare-catalog-postgres-fixture.sh 9>&-
fi
if [[ "$lock_mode" == shared && "${1:-}" == bash &&
      "${2:-}" == scripts/qualification/with-validation-budget.sh ]]; then
  # Readers must not reserve build access while waiting for an execution slot:
  # that can keep a full-suite writer queued behind unrelated validations.
  # The budget wrapper admits the reader only when BOTH locks are available
  # without waiting while holding either one, then rechecks input freshness.
  flock --unlock 9
  GP_VALIDATION_BUILD_READER=1 "$@" 9>&-
  flock --shared 9
else
  "$@" 9>&-
fi
# A successful test is not a freshness pass if source changed while it ran.
"$state_runner" scripts/qualification/build-evidence-state.mts 9>&-
