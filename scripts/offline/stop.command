#!/usr/bin/env bash
# Finder convenience only; no installation or toolchain changes.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$SCRIPT_DIR/../.."
bash "$SCRIPT_DIR/stop.sh"
printf '\nStopping interrupts Hub availability, but preserves data, shared services and Pis.\n'
printf 'Finish/stop jobs and reconcile unknown writes first. Type STOP to confirm: '
IFS= read -r confirmation
if [ "$confirmation" != STOP ]; then echo "Not applied."; exit 0; fi
bash "$SCRIPT_DIR/stop.sh" --apply --confirm-no-active-work
