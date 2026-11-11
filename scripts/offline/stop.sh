#!/usr/bin/env bash
# Preview by default. Apply only after jobs are quiesced:
# bash scripts/offline/stop.sh --apply --confirm-no-active-work
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null 2>&1 || { echo "ERROR: use the installed Hub's selected Node toolchain." >&2; exit 1; }
exec node "$SCRIPT_DIR/hub-lifecycle.mjs" stop "$@"
