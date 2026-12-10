#!/usr/bin/env bash
# Explicit workspace preparation, separate from the read-only acceptance guards.
# Completion can sync newer source before starting concurrent validation jobs.
set -euo pipefail
umask 077
if (( $# == 0 )); then
  echo "Usage: bash scripts/qualification/with-prepared-release.sh COMMAND [ARG ...]" >&2
  exit 64
fi
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
mkdir -p generated-artifacts/validation-preparation
# All three consumers share one lock. Never compile while another consumer is
# preparing the same outputs. The command itself does not inherit this lock.
exec 9>generated-artifacts/validation-preparation/build.lock
if ! flock --timeout 600 9; then
  echo "Could not acquire release preparation lock within 600 seconds; requested check was not run." >&2
  exit 1
fi
check_inputs() {
  pnpm --fail-if-no-match --filter @workspace/api-server exec tsx \
    ../../scripts/qualification/check-release-validation-inputs.mjs
}
if check_inputs; then
  echo "Reusing current release validation inputs."
else
  echo "Preparing current release validation inputs before running the requested check."
  pnpm run build:sovereign-release
  # A completed build alone is not acceptance. Recheck the actual resulting
  # fingerprints and output bytes, failing closed if source moved again.
  check_inputs
fi
flock --unlock 9
exec 9>&-
exec "$@"
