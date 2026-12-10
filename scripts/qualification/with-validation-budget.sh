#!/usr/bin/env bash
# Bound aggregate validation load, not just workers inside each test suite.
# Locks and output are local generated state; no check is skipped or retried.
set -euo pipefail

wait_seconds=1800
run_seconds=1500
slots_needed=1
while (( $# )); do
  case "$1" in
    --exclusive) slots_needed=2; shift ;;
    --wait-seconds|--run-seconds)
      if (( $# < 2 )) || [[ ! "$2" =~ ^[1-9][0-9]*$ ]]; then
        echo "[validation-budget] A positive integer deadline is required." >&2
        exit 64
      fi
      if [[ "$1" == "--wait-seconds" ]]; then wait_seconds="$2"; else run_seconds="$2"; fi
      shift 2 ;;
    --) shift; break ;;
    *) break ;;
  esac
done
if (( $# == 0 )); then
  echo "Usage: with-validation-budget.sh [--exclusive] [--wait-seconds N] [--run-seconds N] -- COMMAND [ARG ...]" >&2
  exit 64
fi
for tool in flock timeout; do
  if ! command -v "$tool" >/dev/null; then
    echo "[validation-budget] Required tool unavailable: $tool" >&2
    exit 127
  fi
done
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
mkdir -p generated-artifacts/validation-budget
exec 8>generated-artifacts/validation-budget/slot-0.lock
exec 9>generated-artifacts/validation-budget/slot-1.lock
build_reader="${GP_VALIDATION_BUILD_READER:-0}"
unset GP_VALIDATION_BUILD_READER
if [[ "$build_reader" != 0 && "$build_reader" != 1 ]]; then
  echo "[validation-budget] Invalid build-reader admission mode." >&2
  exit 64
fi
if [[ "$build_reader" == 1 ]]; then
  mkdir -p generated-artifacts/validation-builds
  exec 7>generated-artifacts/validation-builds/build.lock
fi
started=$SECONDS
echo "[validation-budget] Waiting for ${slots_needed} of two execution slots (limit ${wait_seconds}s)."
while :; do
  acquired=0
  for fd in 8 9; do
    status=0
    flock --exclusive --nonblock "$fd" || status=$?
    if (( status == 0 )); then
      acquired=$((acquired + 1))
      if (( acquired == slots_needed )); then
        if [[ "$build_reader" == 1 ]]; then
          build_status=0
          flock --shared --nonblock 7 || build_status=$?
          if (( build_status != 0 )); then
            acquired=0
            if (( build_status != 1 )); then
              flock --unlock 8
              flock --unlock 9
              exit "$build_status"
            fi
          fi
        fi
        break
      fi
    elif (( status != 1 )); then
      echo "[validation-budget] Lock acquisition failed (exit $status)." >&2
      exit "$status"
    fi
  done
  if (( acquired == slots_needed )); then break; fi
  # An exclusive waiter must never hold one slot while sleeping for the other:
  # that would reduce capacity or deadlock two exclusive waiters.
  flock --unlock 8
  flock --unlock 9
  if (( SECONDS - started >= wait_seconds )); then
    echo "[validation-budget] Queue deadline exceeded; requested check was not run." >&2
    exit 75
  fi
  sleep 0.2
done

if [[ "$build_reader" == 1 ]]; then
  # Do not use readiness measured before a potentially long queue wait.
  artifacts/api-server/node_modules/.bin/tsx scripts/qualification/build-evidence-state.mts --quiet 7>&- 8>&- 9>&-
fi
echo "[validation-budget] Running check (limit ${run_seconds}s; forced stop 15s after termination)."
runner_pid=""
cancel() {
  local status="$1"
  trap '' INT TERM HUP
  if [[ -n "$runner_pid" ]]; then
    # GNU timeout forwards termination to its command's process group and
    # enforces --kill-after for commands that do not stop cooperatively.
    kill -TERM "$runner_pid" 2>/dev/null || true
    wait "$runner_pid" 2>/dev/null || true
  fi
  exit "$status"
}
trap 'cancel 130' INT
trap 'cancel 143' TERM
trap 'cancel 129' HUP
# Only this wrapper owns the slot. Subprocesses (including temporary database
# servers) must not retain lock descriptors after the check has finished.
timeout --signal=TERM --kill-after=15s "${run_seconds}s" "$@" 7>&- 8>&- 9>&- &
runner_pid=$!
status=0
wait "$runner_pid" || status=$?
trap - INT TERM HUP
if (( status == 124 || status == 137 )); then
  echo "[validation-budget] Execution deadline exceeded; check FAILED (exit $status)." >&2
fi
exit "$status"
