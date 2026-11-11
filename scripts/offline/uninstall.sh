#!/usr/bin/env bash
# Data-preserving uninstall: removes owned login startup integration, NOT data/program files.
# bash scripts/offline/uninstall.sh --apply --confirm-no-active-work --confirm-uninstall
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null 2>&1 || { echo "ERROR: use the installed Hub's selected Node toolchain." >&2; exit 1; }
exec node "$SCRIPT_DIR/hub-lifecycle.mjs" uninstall "$@"
