#!/usr/bin/env bash
# =============================================================================
#  launch-dashboard.sh — Open the Guardian Posse Pi Dashboard in kiosk mode
#
#  This script:
#    1. Ensures the GP services are running (starts them if not).
#    2. Opens Chromium in full-screen kiosk mode at the Pi Dashboard page.
#    3. Configures Chromium for an unattended display (no cursor, no bars).
#
#  How to run:
#    bash scripts/offline/launch-dashboard.sh
#
#  Desktop double-click:
#    Copy (or symlink) gp-dashboard.desktop to ~/Desktop/ or use the
#    install-dashboard.sh helper to install it and the autostart service.
#
#  Auto-restart:
#    Install the kiosk autostart service so the dashboard returns after
#    power-cycle or crash:
#      bash scripts/offline/install-autostart.sh --kiosk
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
API_PORT="${PORT:-8080}"
DASHBOARD_URL="http://localhost:${API_PORT}/api/pi-dashboard"
START_SH="$REPO_ROOT/scripts/offline/start.sh"

# ── 1. Ensure GP services are running ────────────────────────────────────────
if ! curl -sf "http://localhost:${API_PORT}/health" >/dev/null 2>&1; then
  echo "Guardian Posse services not running — starting them now..."
  # Launch in background so the browser can open while services boot
  bash "$START_SH" --no-open &
  START_PID=$!

  echo "Waiting for API server (up to 30 s)..."
  for _ in $(seq 1 30); do
    if curl -sf "http://localhost:${API_PORT}/health" >/dev/null 2>&1; then
      echo "  -> API server ready"
      break
    fi
    sleep 1
  done
else
  echo "  -> GP services already running"
fi

# ── 2. Detect Chromium binary ────────────────────────────────────────────────
CHROMIUM=""
for candidate in chromium-browser chromium google-chrome google-chrome-stable; do
  if command -v "$candidate" >/dev/null 2>&1; then
    CHROMIUM="$candidate"
    break
  fi
done

if [ -z "$CHROMIUM" ]; then
  echo ""
  echo "ERROR: No Chromium/Chrome browser found on PATH." >&2
  echo ""
  echo "Install it with:" >&2
  echo "  sudo apt-get install -y chromium-browser    # Raspberry Pi OS / Debian" >&2
  echo "  sudo apt-get install -y chromium            # Ubuntu / Raspbian Lite" >&2
  echo ""
  echo "Then re-run this script." >&2
  exit 1
fi

# ── 3. Launch Chromium in kiosk mode ─────────────────────────────────────────
echo "Opening GP Pi Dashboard in kiosk mode..."
echo "  Browser: $CHROMIUM"
echo "  URL:     $DASHBOARD_URL"
echo ""
echo "Press Ctrl+C in this terminal or close the window to exit."
echo ""

# Suppress crash-restore dialog; clear any stale lock file
CHROMIUM_USER_DATA_DIR="/tmp/gp-pi-dashboard-profile"
mkdir -p "$CHROMIUM_USER_DATA_DIR"
rm -f "$CHROMIUM_USER_DATA_DIR/SingletonLock" 2>/dev/null || true

exec "$CHROMIUM" \
  --kiosk \
  --noerrdialogs \
  --disable-infobars \
  --disable-session-crashed-bubble \
  --no-first-run \
  --disable-translate \
  --disable-features=TranslateUI \
  --autoplay-policy=no-user-gesture-required \
  --disable-pinch \
  --overscroll-history-navigation=0 \
  --user-data-dir="$CHROMIUM_USER_DATA_DIR" \
  --window-size=1920,1080 \
  --start-fullscreen \
  "$DASHBOARD_URL"
