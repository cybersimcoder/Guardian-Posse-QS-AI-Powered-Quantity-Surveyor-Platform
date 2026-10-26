#!/usr/bin/env bash
# Data-preserving removal of owned startup integration; not secure erasure.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$SCRIPT_DIR/../.."
bash "$SCRIPT_DIR/uninstall.sh"
printf '\nUninstall stops the Hub and removes its login registrations.\n'
printf 'Installation files, database, evidence, keys, models, shared services and Pis remain.\n'
printf 'Obtain administrator approval; finish/stop jobs and reconcile writes.\n'
printf 'Type UNINSTALL to confirm this data-preserving uninstall: '
IFS= read -r confirmation
if [ "$confirmation" != UNINSTALL ]; then echo "Not applied."; exit 0; fi
bash "$SCRIPT_DIR/uninstall.sh" --apply --confirm-no-active-work --confirm-uninstall
