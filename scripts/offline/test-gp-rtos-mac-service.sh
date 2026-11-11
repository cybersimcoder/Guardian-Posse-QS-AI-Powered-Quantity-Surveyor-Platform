#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$ROOT/native/gp-rtos-harness/build/gp_rtos_service"
# The Linux POSIX check validates the worker logic only, NOT a Darwin build.
make -C "$ROOT/native/gp-rtos-harness" service >/dev/null
OUT="$(timeout 10 "$BIN" --once)"
node - "$OUT" <<'NODE'
const r = JSON.parse(process.argv[2]);
if (r.schema !== "gp.rtos.mac.host-service.v1" ||
    r.readiness !== "NOT_READY" || r.codecSelfTest !== "passed" ||
    r.hubAdapter !== "not_connected" || r.governedActions !== false ||
    r.targetRtosReady !== false) throw Error("host candidate overstated readiness");
NODE
if "$BIN" --run-command >/dev/null 2>&1; then
  echo "service accepted unsupported action" >&2
  exit 1
fi
if bash "$ROOT/scripts/offline/install-gp-rtos-mac-service.sh" --activate >/dev/null 2>&1; then
  echo "unaccepted macOS candidate activated" >&2
  exit 1
fi
bash -n "$ROOT/scripts/offline/install-gp-rtos-mac-service.sh" \
  "$ROOT/scripts/offline/build-gp-rtos-mac-candidate.sh"
echo "PASS: host worker stays NOT_READY and installer refuses activation"
