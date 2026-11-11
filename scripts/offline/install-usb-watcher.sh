#!/usr/bin/env bash
# =============================================================================
#  GP USB Watcher + Auto-Sync Installer
#  Installs two background services on a Pi:
#
#    1. gp-usb-watcher       — polls for USB, verifies bundle, prompts operator
#    2. gp-sync-on-connect   — syncs ack receipts to hub whenever network comes up
#
#  Supports:
#    Linux/Pi  : systemd units
#    macOS     : launchd plists
#    Fallback  : patches start.sh
#
#  Usage:
#    sudo bash scripts/offline/install-usb-watcher.sh             # install both
#    sudo bash scripts/offline/install-usb-watcher.sh --uninstall # remove both
#    bash scripts/offline/install-usb-watcher.sh --no-sync        # watcher only
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WATCHER="${SCRIPT_DIR}/usb-update-watcher.sh"
SYNC_SCRIPT="${SCRIPT_DIR}/../wup/auto-sync-on-connect.sh"

GREEN='\033[0;32m'; AMBER='\033[0;33m'; BOLD='\033[1m'; RESET='\033[0m'
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }
info() { echo -e "${AMBER}  · $*${RESET}"; }

UNINSTALL=0
NO_SYNC=0
for arg in "$@"; do
  case "$arg" in
    --uninstall) UNINSTALL=1 ;;
    --no-sync)   NO_SYNC=1 ;;
  esac
done

if [[ "$(uname -s)" == "Darwin" && "$(id -u)" != "0" ]]; then
  echo "ERROR: The system USB watcher requires administrator permission." >&2
  echo "No watcher changes made. With explicit approval, run: sudo bash scripts/offline/install-usb-watcher.sh" >&2
  exit 1
fi

chmod +x "$WATCHER"    2>/dev/null || true
chmod +x "$SYNC_SCRIPT" 2>/dev/null || true

# ─────────────────────────────────────────────────────────────────────────────
# systemd  (Linux / Raspberry Pi)
# ─────────────────────────────────────────────────────────────────────────────
if command -v systemctl &>/dev/null; then

  if [[ "$UNINSTALL" -eq 1 ]]; then
    echo "Removing systemd units..."
    for unit in gp-usb-watcher gp-sync-on-connect; do
      systemctl stop    "$unit" 2>/dev/null || true
      systemctl disable "$unit" 2>/dev/null || true
      rm -f "/etc/systemd/system/${unit}.service"
    done
    systemctl daemon-reload
    ok "systemd units removed"
    exit 0
  fi

  # ── 1. USB watcher ──────────────────────────────────────────────────────────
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
  ok "gp-usb-watcher.service written"

  # ── 2. Sync-on-connect (oneshot, After=network-online.target) ──────────────
  if [[ "$NO_SYNC" -eq 0 ]]; then
    echo "Installing systemd unit: gp-sync-on-connect.service"
    cat > /etc/systemd/system/gp-sync-on-connect.service <<UNIT
[Unit]
Description=GP Auto-Sync Ack Receipts on Network Connect
After=network-online.target
Wants=network-online.target
# Re-run on every network reconnect by NOT using RemainAfterExit
# The service exits after each sync attempt; systemd re-triggers on next boot/reconnect.

[Service]
Type=oneshot
EnvironmentFile=-${SCRIPT_DIR}/.env.offline
ExecStart=/bin/bash ${SYNC_SCRIPT}
StandardOutput=journal
StandardError=journal
SyslogIdentifier=gp-sync-on-connect
User=root
WorkingDirectory=${SCRIPT_DIR}

[Install]
WantedBy=multi-user.target
UNIT
    ok "gp-sync-on-connect.service written"

    # Ensure network-online.target is enabled (required for After= to work)
    systemctl enable systemd-networkd-wait-online.service 2>/dev/null || \
    systemctl enable NetworkManager-wait-online.service   2>/dev/null || \
    info "network-online.target provider not found — After= will still work on first boot"

    # ── NetworkManager dispatcher — fires sync on EVERY reconnect ──────────────
    # The systemd service above fires once at boot via network-online.target.
    # Air-gapped Pis that boot offline and reconnect later need a second trigger.
    # A NetworkManager dispatcher script fires `gp-sync-on-connect` on every
    # interface `up` event, regardless of when it happens relative to boot.
    NM_DISPATCHER_DIR="/etc/NetworkManager/dispatcher.d"
    if [ -d "$NM_DISPATCHER_DIR" ]; then
      cat > "${NM_DISPATCHER_DIR}/99-gp-sync-on-connect" <<'DISPATCHER'
#!/bin/bash
# GP: re-trigger air-gap ack sync on every network reconnect.
# Arguments: $1=interface $2=action  (per NetworkManager dispatcher protocol)
[ "$2" = "up" ] || exit 0
systemctl start gp-sync-on-connect 2>/dev/null || true
DISPATCHER
      chmod 755 "${NM_DISPATCHER_DIR}/99-gp-sync-on-connect"
      ok "NetworkManager dispatcher installed — sync fires on every reconnect"
    else
      info "NetworkManager dispatcher dir not found — sync fires on boot only (add systemd-networkd or NM to get reconnect triggers)"
    fi
  fi

  systemctl daemon-reload
  systemctl enable --now gp-usb-watcher
  ok "gp-usb-watcher started"

  if [[ "$NO_SYNC" -eq 0 ]]; then
    systemctl enable gp-sync-on-connect
    ok "gp-sync-on-connect enabled (fires on next network-online.target)"
    # Trigger once right now in case this Pi is already online
    systemctl start gp-sync-on-connect 2>/dev/null || true
  fi

  echo ""
  systemctl status gp-usb-watcher --no-pager || true
  exit 0
fi

# ─────────────────────────────────────────────────────────────────────────────
# launchd  (macOS)
# ─────────────────────────────────────────────────────────────────────────────
if command -v launchctl &>/dev/null; then

  WATCHER_PLIST="/Library/LaunchDaemons/com.gp.usb-watcher.plist"
  SYNC_PLIST="/Library/LaunchDaemons/com.gp.sync-on-connect.plist"

  if [[ "$UNINSTALL" -eq 1 ]]; then
    launchctl unload "$WATCHER_PLIST" 2>/dev/null || true; rm -f "$WATCHER_PLIST"
    launchctl unload "$SYNC_PLIST"   2>/dev/null || true; rm -f "$SYNC_PLIST"
    ok "launchd plists removed"
    exit 0
  fi

  # ── 1. USB watcher ──────────────────────────────────────────────────────────
  cat > "$WATCHER_PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>           <string>com.gp.usb-watcher</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>${WATCHER}</string></array>
  <key>KeepAlive</key>       <true/>
  <key>RunAtLoad</key>       <true/>
  <key>WorkingDirectory</key><string>${SCRIPT_DIR}</string>
  <key>StandardOutPath</key> <string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>StandardErrorPath</key><string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
</dict></plist>
PLIST
  launchctl load -w "$WATCHER_PLIST"
  ok "com.gp.usb-watcher installed and loaded"

  # ── 2. Sync-on-connect (poll-based — macOS has no network-online.target) ───
  # launchd StartInterval gives us a periodic trigger; the script exits fast
  # when nothing is unsynced or hub is unreachable.
  if [[ "$NO_SYNC" -eq 0 ]]; then
    cat > "$SYNC_PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>               <string>com.gp.sync-on-connect</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>${SYNC_SCRIPT}</string></array>
  <key>StartInterval</key>       <integer>300</integer>
  <key>RunAtLoad</key>           <true/>
  <key>WorkingDirectory</key>    <string>${SCRIPT_DIR}</string>
  <key>StandardOutPath</key>     <string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>StandardErrorPath</key>   <string>${SCRIPT_DIR}/usb-watcher.log</string>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
</dict></plist>
PLIST
    launchctl load -w "$SYNC_PLIST"
    ok "com.gp.sync-on-connect installed (runs every 5 min, exits fast when nothing to sync)"
  fi

  exit 0
fi

# ─────────────────────────────────────────────────────────────────────────────
# Fallback: patch start.sh
# ─────────────────────────────────────────────────────────────────────────────
START_SH="${SCRIPT_DIR}/start.sh"

if [[ "$UNINSTALL" -eq 1 ]]; then
  if [[ -f "$START_SH" ]]; then
    sed -i.bak '/GP USB Update Watcher/,/echo "\[start\.sh\] USB/d' "$START_SH" || true
    sed -i.bak '/GP Auto-Sync/,/echo "\[start\.sh\] Sync/d' "$START_SH" || true
    rm -f "${START_SH}.bak"
    ok "USB watcher + sync removed from start.sh"
  fi
  exit 0
fi

if [[ -f "$START_SH" ]]; then
  if ! grep -q "usb-update-watcher" "$START_SH"; then
    info "No systemd/launchd — patching start.sh"
    cat >> "$START_SH" <<'EOF'

# ── GP USB Update Watcher (air-gap) ──────────────────────────────────────────
if [[ -z "${HUB_URL:-}" ]]; then
  bash "$(dirname "$0")/usb-update-watcher.sh" >> "$(dirname "$0")/usb-watcher.log" 2>&1 &
  echo "[start.sh] USB update watcher launched (PID $!)"
fi

# ── GP Auto-Sync on Connect ───────────────────────────────────────────────────
bash "$(dirname "$0")/../wup/auto-sync-on-connect.sh" >> "$(dirname "$0")/usb-watcher.log" 2>&1 &
echo "[start.sh] Sync-on-connect launched (PID $!)"
EOF
    ok "USB watcher + sync-on-connect added to start.sh"
  else
    info "start.sh already patched — skipping"
  fi
fi
