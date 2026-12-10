#!/usr/bin/env bash
# Register Guardian Posse as a login-time service so it survives reboots.
#
# macOS  → installs a launchd plist in ~/Library/LaunchAgents/
# Linux  → installs a systemd user unit in ~/.config/systemd/user/
#
# Usage:
#   bash scripts/offline/install-autostart.sh             # install backend services
#   bash scripts/offline/install-autostart.sh --kiosk     # install + Pi kiosk dashboard
#   bash scripts/offline/install-autostart.sh --watchdog  # install + systemd watchdog unit
#   bash scripts/offline/install-autostart.sh --remove    # uninstall all
#
# --kiosk also installs a second systemd unit (Linux only) that opens
# the GP Pi Dashboard in Chromium kiosk mode after the services are up.
# It also copies gp-dashboard.desktop to ~/Desktop for one-click use.
#
# --watchdog installs guardianposse-watchdog.service (Linux only) which
# monitors the API, Nucleus encoder, and decoder; restarts services on failure.
#
# The service is registered for the CURRENT USER only (no sudo required).
# After installation, the platform starts automatically whenever you log in.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
START_SH="$REPO_ROOT/scripts/offline/start.sh"
LAUNCH_SH="$REPO_ROOT/scripts/offline/launch-dashboard.sh"
DESKTOP_SRC="$REPO_ROOT/scripts/offline/gp-dashboard.desktop"
REMOVE=0
KIOSK=0
WATCHDOG=0

for arg in "$@"; do
  case "$arg" in
    --remove|-r)   REMOVE=1 ;;
    --kiosk|-k)    KIOSK=1 ;;
    --watchdog|-w) WATCHDOG=1 ;;
    -h|--help)
      sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'
      exit 0 ;;
  esac
done

OS="$(uname -s)"

# ── macOS — launchd ───────────────────────────────────────────────────────────
if [ "$OS" = Darwin ]; then
  PLIST_DIR="$HOME/Library/LaunchAgents"
  PLIST_FILE="$PLIST_DIR/com.guardianposse.offline.plist"
  LABEL="com.guardianposse.offline"

  if [ "$REMOVE" = 1 ]; then
    echo "Removing Guardian Posse autostart..."
    launchctl unload "$PLIST_FILE" 2>/dev/null || true
    rm -f "$PLIST_FILE"
    echo "Done. The platform will no longer start at login."
    exit 0
  fi

  mkdir -p "$PLIST_DIR"

  # Resolve Homebrew bin dir for PATH inside the plist.
  BREW_BIN="/opt/homebrew/bin"
  [ -x "/usr/local/bin/brew" ] && BREW_BIN="/usr/local/bin"

  cat > "$PLIST_FILE" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${START_SH}</string>
    <string>--no-open</string>
  </array>

  <!-- Give Homebrew, pnpm, and node time to settle after login -->
  <key>StartInterval</key>
  <integer>0</integer>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>

  <!-- PATH must include Homebrew and the global pnpm/node locations -->
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${BREW_BIN}:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>HOME</key>
    <string>${HOME}</string>
  </dict>

  <key>WorkingDirectory</key>
  <string>${REPO_ROOT}</string>

  <key>StandardOutPath</key>
  <string>/tmp/guardianposse-offline.log</string>
  <key>StandardErrorPath</key>
  <string>/tmp/guardianposse-offline-err.log</string>
</dict>
</plist>
PLIST

  # Unload any previous version before loading the updated plist.
  launchctl unload "$PLIST_FILE" 2>/dev/null || true
  launchctl load -w "$PLIST_FILE"

  echo ""
  echo "Guardian Posse autostart installed (launchd)."
  echo "  The platform will start automatically at every login."
  echo "  Logs: /tmp/guardianposse-offline.log"
  echo ""
  echo "To remove: bash scripts/offline/install-autostart.sh --remove"
  exit 0
fi

# ── Linux — systemd user unit ─────────────────────────────────────────────────
if [ "$OS" = Linux ]; then
  UNIT_DIR="$HOME/.config/systemd/user"
  UNIT_FILE="$UNIT_DIR/guardianposse-offline.service"

  KIOSK_UNIT_FILE="$UNIT_DIR/guardianposse-kiosk.service"

  WATCHDOG_UNIT_FILE="$UNIT_DIR/guardianposse-watchdog.service"

  if [ "$REMOVE" = 1 ]; then
    echo "Removing Guardian Posse autostart..."
    systemctl --user disable --now guardianposse-offline.service 2>/dev/null || true
    systemctl --user disable --now guardianposse-kiosk.service 2>/dev/null || true
    systemctl --user disable --now guardianposse-watchdog.service 2>/dev/null || true
    rm -f "$UNIT_FILE" "$KIOSK_UNIT_FILE" "$WATCHDOG_UNIT_FILE"
    systemctl --user daemon-reload 2>/dev/null || true
    echo "Done. The platform will no longer start at login."
    exit 0
  fi

  # Ensure systemd --user linger is enabled so the unit starts without a
  # desktop session (headless / SSH-only servers).
  if command -v loginctl >/dev/null 2>&1; then
    loginctl enable-linger "$(whoami)" 2>/dev/null || true
  fi

  mkdir -p "$UNIT_DIR"

  # Resolve pnpm and node locations at install time so the unit works even
  # when ~/.bashrc / ~/.profile is not sourced by systemd.
  PNPM_PATH="$(command -v pnpm 2>/dev/null || echo /usr/local/bin/pnpm)"
  NODE_PATH="$(dirname "$(command -v node 2>/dev/null || echo /usr/bin/node)")"

  cat > "$UNIT_FILE" <<UNIT
[Unit]
Description=Guardian Posse Offline Edition
After=network.target postgresql.service

[Service]
Type=simple
WorkingDirectory=${REPO_ROOT}
ExecStart=/bin/bash ${START_SH} --no-open
Restart=on-failure
RestartSec=10
Environment=PATH=${NODE_PATH}:/usr/local/bin:/usr/bin:/bin
Environment=HOME=${HOME}
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
UNIT

  systemctl --user daemon-reload
  systemctl --user enable --now guardianposse-offline.service

  # ── Watchdog unit (--watchdog flag) ──────────────────────────────────────
  if [ "$WATCHDOG" = 1 ]; then
    WATCHDOG_SH="${REPO_ROOT}/scripts/offline/watchdog.sh"
    if [ ! -f "$WATCHDOG_SH" ]; then
      echo "  !! WARNING: watchdog.sh not found at $WATCHDOG_SH — watchdog unit not installed." >&2
    else
      chmod +x "$WATCHDOG_SH"
      cat > "$WATCHDOG_UNIT_FILE" <<WDOG
[Unit]
Description=Guardian Posse Watchdog — auto-restart on health failure
After=guardianposse-offline.service
Requires=guardianposse-offline.service

[Service]
Type=simple
WorkingDirectory=${REPO_ROOT}
ExecStart=/bin/bash ${WATCHDOG_SH}
Restart=always
RestartSec=30
Environment=PATH=${NODE_PATH}:/usr/local/bin:/usr/bin:/bin
Environment=HOME=${HOME}
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
WDOG

      systemctl --user daemon-reload
      systemctl --user enable --now guardianposse-watchdog.service
      echo "  -> Watchdog unit installed and enabled."
      echo "     Logs: journalctl --user -u guardianposse-watchdog -f"
    fi
  fi

  # ── Kiosk dashboard unit (--kiosk flag) ──────────────────────────────────
  if [ "$KIOSK" = 1 ]; then
    # Find chromium binary
    CHROMIUM_BIN=""
    for _cand in chromium-browser chromium google-chrome google-chrome-stable; do
      if command -v "$_cand" >/dev/null 2>&1; then CHROMIUM_BIN="$(command -v "$_cand")"; break; fi
    done

    if [ -z "$CHROMIUM_BIN" ]; then
      echo ""
      echo "  !! WARNING: No Chromium browser found — kiosk unit not installed." >&2
      echo "  !! Install with: sudo apt-get install -y chromium-browser" >&2
      echo "  !! Then re-run: bash scripts/offline/install-autostart.sh --kiosk" >&2
    else
      API_PORT="${PORT:-8080}"
      cat > "$KIOSK_UNIT_FILE" <<KIOSK
[Unit]
Description=Guardian Posse Pi Dashboard (kiosk)
After=guardianposse-offline.service graphical-session.target
Requires=guardianposse-offline.service

[Service]
Type=simple
Environment=DISPLAY=:0
Environment=HOME=${HOME}
ExecStartPre=/bin/bash -c 'for i in \$(seq 1 30); do curl -sf http://localhost:${API_PORT}/health && break; sleep 1; done'
ExecStart=${CHROMIUM_BIN} --kiosk --noerrdialogs --disable-infobars --no-first-run --disable-session-crashed-bubble --disable-translate --disable-features=TranslateUI --autoplay-policy=no-user-gesture-required --disable-pinch --overscroll-history-navigation=0 --user-data-dir=/tmp/gp-pi-dashboard-profile --start-fullscreen http://localhost:${API_PORT}/api/pi-dashboard
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical-session.target
KIOSK

      systemctl --user daemon-reload
      systemctl --user enable --now guardianposse-kiosk.service

      echo "  -> Kiosk dashboard unit installed."
      echo "     The dashboard will open in Chromium automatically after login."
    fi

    # Copy .desktop file to ~/Desktop for one-click use
    if [ -d "$HOME/Desktop" ] && [ -f "$DESKTOP_SRC" ]; then
      DESKTOP_DEST="$HOME/Desktop/gp-dashboard.desktop"
      # Rewrite the Exec path to use the actual LAUNCH_SH location
      sed "s|/home/pi/guardian-posse/|$REPO_ROOT/|g" "$DESKTOP_SRC" > "$DESKTOP_DEST"
      chmod +x "$DESKTOP_DEST"
      echo "  -> Desktop icon installed: $DESKTOP_DEST"
      echo "     Double-click it to open the dashboard anytime."
    fi
  fi

  echo ""
  echo "Guardian Posse autostart installed (systemd user unit)."
  echo "  Status:  systemctl --user status guardianposse-offline"
  echo "  Logs:    journalctl --user -u guardianposse-offline -f"
  if [ "$KIOSK" = 1 ]; then
    echo ""
    echo "  Kiosk:   systemctl --user status guardianposse-kiosk"
    echo "  URL:     http://localhost:${PORT:-8080}/api/pi-dashboard"
  fi
  if [ "$WATCHDOG" = 1 ]; then
    echo ""
    echo "  Watchdog: systemctl --user status guardianposse-watchdog"
    echo "  Logs:     journalctl --user -u guardianposse-watchdog -f"
  fi
  echo ""
  echo "To remove: bash scripts/offline/install-autostart.sh --remove"
  exit 0
fi

echo "ERROR: Unsupported OS '$OS'. Autostart is supported on macOS and Linux." >&2
exit 1
