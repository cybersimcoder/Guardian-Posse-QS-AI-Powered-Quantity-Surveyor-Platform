#!/usr/bin/env bash
# Installs the bounded MINT-Pi local interface telemetry service.
# This installer never changes network devices, firewall rules, routes, DNS,
# proxies, or forwarding, and it never downloads or executes remote content.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${SOVEREIGN_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
SOURCE="$REPO_ROOT/scripts/mint-pi/mint-telemetry-agent.mjs"
INSTALL_ROOT="${MINT_TELEMETRY_INSTALL_ROOT:-/opt/guardian-posse/mint-telemetry}"
STATE_DIR="${MINT_TELEMETRY_STATE_DIR:-/var/lib/gp-mint-telemetry}"
UNIT_PATH="${MINT_TELEMETRY_UNIT_PATH:-/etc/systemd/system/gp-mint-telemetry.service}"
ACTION="${1:-install}"
SKIP_START=0
[ "${2:-}" != "--skip-start" ] || SKIP_START=1

die() { printf 'ERROR: %s\n' "$1" >&2; exit 1; }
require_linux_arm64() {
  [ "$(uname -s)" = "Linux" ] || die "MINT-Pi telemetry supports Linux only."
  case "$(uname -m)" in arm64|aarch64) ;; *) die "MINT-Pi telemetry supports aarch64 only." ;; esac
}

verify_install() {
  require_linux_arm64
  [ -f "$INSTALL_ROOT/mint-telemetry-agent.mjs" ] || die "Installed MINT-Pi telemetry runtime is missing."
  [ -f "$UNIT_PATH" ] || die "MINT-Pi telemetry systemd unit is missing."
  command -v systemctl >/dev/null 2>&1 || die "systemd is required."
  systemctl is-active --quiet gp-mint-telemetry.service || die "MINT-Pi telemetry service is not active."
  node - "$STATE_DIR/status.json" <<'NODE'
const fs=require("fs");
const file=process.argv[2], status=JSON.parse(fs.readFileSync(file,"utf8"));
const age=Date.now()-Date.parse(status.observedAt);
if(status.schema!=="gp.mint-pi.local-interface-telemetry-status.v1"||
   status.ready!==true||status.outboundEnabled!==false||
   status.networkDeviceChanges!==false||!Number.isFinite(age)||age<0||age>120000||
   !/^[a-f0-9]{64}$/.test(status.receiptHash||"")) process.exit(1);
NODE
}

case "$ACTION" in
  --verify-install|verify)
    verify_install
    ;;
  install)
    require_linux_arm64
    [ "$(id -u)" -eq 0 ] || die "MINT-Pi telemetry installation requires root."
    [ -f "$SOURCE" ] || die "Verified MINT-Pi telemetry runtime is missing."
    command -v node >/dev/null 2>&1 || die "Node.js is required."
    command -v systemctl >/dev/null 2>&1 || die "systemd is required."
    install -d -m 0755 "$INSTALL_ROOT"
    install -d -m 0700 "$STATE_DIR"
    install -m 0755 "$SOURCE" "$INSTALL_ROOT/mint-telemetry-agent.mjs"
    cat >"$UNIT_PATH" <<EOF
[Unit]
Description=Guardian Posse MINT-Pi Local Interface Telemetry
After=local-fs.target

[Service]
Type=simple
ExecStart=$(command -v node) $INSTALL_ROOT/mint-telemetry-agent.mjs
Environment=MINT_TELEMETRY_STATE_DIR=$STATE_DIR
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$STATE_DIR
RestrictAddressFamilies=AF_UNIX
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
ProtectClock=true
ProtectHostname=true
LockPersonality=true
MemoryDenyWriteExecute=true
RestrictNamespaces=true
RestrictRealtime=true
SystemCallArchitectures=native
UMask=0077

[Install]
WantedBy=multi-user.target
EOF
    chmod 0644 "$UNIT_PATH"
    systemctl daemon-reload
    systemctl enable gp-mint-telemetry.service >/dev/null
    if [ "$SKIP_START" = 0 ]; then
      systemctl restart gp-mint-telemetry.service
      for _ in 1 2 3 4 5; do
        [ -f "$STATE_DIR/status.json" ] && break
        sleep 1
      done
      verify_install
    fi
    ;;
  *)
    die "Usage: $0 install [--skip-start] | --verify-install"
    ;;
esac