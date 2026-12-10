#!/usr/bin/env bash
# Run during installation, not as a post-install task. No service changes.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROLE="${1:?Pi role is required}"
GUI_URL="${GP_DESKTOP_APP_URL:-${2:-}}"
HELPER="$SCRIPT_DIR/install-pi-desktop-launcher.py"
if [ ! -f "$HELPER" ]; then
  HELPER="$SCRIPT_DIR/../offline/install-pi-desktop-launcher.py"
fi
[ -f "$HELPER" ] || { echo "failed"; echo "Desktop shortcut: failed — required payload is missing." >&2; exit 1; }
exec python3 "$HELPER" install-auto --role "$ROLE" --url "$GUI_URL" \
  --status-only --evidence-dir "${3:-/var/lib/guardian-posse/pi-desktop-outcomes}"
