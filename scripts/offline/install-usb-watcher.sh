#!/usr/bin/env bash
# =============================================================================
#  GP USB Watcher Installer
#  Installs usb-update-watcher.sh as a persistent background service.
#
#  Supports:
#    - Linux/Pi: systemd unit  (gp-usb-watcher.service)
#    - macOS:    launchd plist (com.gp.usb-watcher.plist)
#    - Fallback: adds to start.sh background launcher
#
#  Usage: bash scripts/offline/install-usb-watcher.sh [--uninstall]
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WATCHER="${SCRIPT_DIR}/usb-update-watcher.sh"

GREEN='\033[0;32m'; AMBER='\033[0;33m'; BOLD='\033[1m'; RESET='\033[0m'
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }
info() { echo -e "${AMBER}  · $*${RESET}"; }

UNINSTALL=0
[[ "${1:-}" == "--uninstall" ]] && UNINSTALL=1

chmod +x "$WATCHER" 2>/dev/null || true

# ── systemd (Linux / Raspberry Pi) ───────────────────────────────────────────
if command -v systemctl &>/dev/null && [[ "$UNINSTALL" -eq 0 ]]; then
  echo "Installing systemd unit: gp-usb-watcher.service"
  cat > /etc/systemd/system/gp-usb-watcher.service <<UNIT
[Unit]
Description=GP USB Air-Gap Update Watcher
After=network.target gp-hub.service guardian-posse.service
Wants=gp-hub.service

[Service]
Type=simple
EnvironmentFile=-${SCRIPT_DIR}/.env.offline
ExecStart=/bin/bash ${WATCHER}
Restart=on-failure
RestartSec=15
StandardOutput=journal
StandardError=journal
SyslogIdentifier=gp-usb-watcher
User=root
WorkingDirectory=${SCRIPT_DIR}

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable gp-usb-watcher
  systemctl start  gp-usb-watcher
  ok "gp-usb-watcher.service installed and started"
  systemctl status gp-usb-watcher --no-pager || true
  exit 0
fi

if command -v systemctl &>/dev/null && [[ "$UNINSTALL" -eq 1 ]]; then
  echo "Removing systemd unit: gp-usb-watcher.service"
  systemctl stop    gp-usb-watcher 2>/dev/null || true
  systemctl disable gp-usb-watcher 2>/dev/null || true
  rm -f /etc/systemd/system/gp-usb-watcher.service
  systemctl daemon-reload
  ok "gp-usb-watcher.service removed"
  exit 0
fi

# ── launchd (macOS) ───────────────────────────────────────────────────────────
if command -v launchctl &>/dev/null && [[ "$UNINSTALL" -eq 0 ]]; then
  PLIST="/Library/LaunchDaemons/com.gp.usb-watcher.plist"
  echo "Installing launchd plist: $PLIST"
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>           <string>com.gp.usb-watcher</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${WATCHER}</string>
  </array>
  <key>KeepAlive</key>       <true/>
  <key>RunAtLoad</key>       <true/>
  <key>WorkingDirectory</key><string>${SCRIPT_DIR}</string>
  <key>StandardOutPath</key> <string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>StandardErrorPath</key><string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
</dict>
</plist>
PLIST
  launchctl load -w "$PLIST"
  ok "com.gp.usb-watcher.plist installed and loaded"
  exit 0
fi

if command -v launchctl &>/dev/null && [[ "$UNINSTALL" -eq 1 ]]; then
  PLIST="/Library/LaunchDaemons/com.gp.usb-watcher.plist"
  launchctl unload "$PLIST" 2>/dev/null || true
  rm -f "$PLIST"
  ok "com.gp.usb-watcher.plist removed"
  exit 0
fi

# ── Fallback: patch start.sh ──────────────────────────────────────────────────
START_SH="${SCRIPT_DIR}/start.sh"
if [[ "$UNINSTALL" -eq 0 ]]; then
  if [[ -f "$START_SH" ]] && ! grep -q "usb-update-watcher" "$START_SH"; then
    info "No systemd/launchd — appending USB watcher launch to start.sh"
    cat >> "$START_SH" <<'EOF'

# ── GP USB Update Watcher (air-gap) ──────────────────────────────────────────
if [[ -z "${HUB_URL:-}" ]]; then
  bash "$(dirname "$0")/usb-update-watcher.sh" >> "$(dirname "$0")/usb-watcher.log" 2>&1 &
  echo "[start.sh] USB update watcher launched (PID $!)"
fi
EOF
    ok "USB watcher launch added to start.sh"
  else
    info "start.sh already references usb-update-watcher — skipping"
  fi
else
  if [[ -f "$START_SH" ]]; then
    sed -i.bak '/GP USB Update Watcher/,/echo "\[start.sh\] USB update watcher launched/d' "$START_SH" && \
      rm -f "${START_SH}.bak"
    ok "USB watcher removed from start.sh"
  fi
fi
