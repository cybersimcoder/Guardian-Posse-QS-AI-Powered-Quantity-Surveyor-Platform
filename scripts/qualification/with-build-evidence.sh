#!/usr/bin/env bash
# Prepare unsigned development build evidence before checks that consume it.
# Original checks still run unchanged. This never installs, signs, or deploys.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
if (( $# == 0 )); then
  echo "Usage: with-build-evidence.sh <validation command> [args...]" >&2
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
  "$state_runner" scripts/qualification/build-evidence-state.mts --quiet || status=$?
  if (( status != 0 && status != 10 )); then
    echo "[validation-builds] Readiness tool failed; refusing to interpret it as stale evidence." >&2
    exit "$status"
  fi
  return "$status"
}
prepared=0

# Readers share prepared outputs. Only the preparer can replace them. Recheck
# after acquiring the lock: concurrent validation jobs must not queue repeated
# builds behind a long-running test that is already reading current outputs.
flock --shared 9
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
    fi
    flock --shared 9
  else
    flock --shared 9
  fi
done
"$@"
# A successful test is not a freshness pass if source changed while it ran.
"$state_runner" scripts/qualification/build-evidence-state.mts
