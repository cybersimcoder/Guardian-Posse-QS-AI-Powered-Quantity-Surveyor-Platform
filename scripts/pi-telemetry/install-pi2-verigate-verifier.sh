#!/usr/bin/env bash
#
# install-pi2-verigate-verifier.sh
#
# Installs the independent Pi 2 VeriGate Verifier side-by-side on Pi 2 without
# modifying Pi 2's Pen Testing Pi role, identity, keys, or existing services.
#
# Usage:
#   sudo bash scripts/pi-telemetry/install-pi2-verigate-verifier.sh --check
#   sudo bash scripts/pi-telemetry/install-pi2-verigate-verifier.sh [--bind 0.0.0.0] [--port 7440] [--hub-url http://<hub-ip>:8080]
#
set -euo pipefail

MODE="install"
BIND_ADDR="0.0.0.0"
PORT="7440"
HUB_URL=""
PI1_PUBKEY_FILE=""
INSTALL_DIR="/opt/gp-pi2-verigate"
STATE_DIR="/var/lib/gp-pi2-verigate"
UNIT_PATH="/etc/systemd/system/gp-pi2-verigate-verifier.service"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_SCRIPT="$SCRIPT_DIR/pi2-verigate-verifier.mjs"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check) MODE="check"; shift ;;
    --bind) BIND_ADDR="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --hub-url) HUB_URL="$2"; shift 2 ;;
    --pi1-pubkey-file) PI1_PUBKEY_FILE="$2"; shift 2 ;;
    -h|--help)
      echo "Usage: sudo bash $0 [--check] [--bind ADDR] [--port PORT] [--hub-url URL] [--pi1-pubkey-file PATH]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "$SRC_SCRIPT" ]]; then
  echo "Error: $SRC_SCRIPT not found." >&2
  exit 1
fi

NODE_BIN="$(command -v node || true)"
if [[ -z "$NODE_BIN" ]]; then
  echo "Error: Node.js 20+ is required on Pi 2." >&2
  exit 1
fi

if [[ "$MODE" == "check" ]]; then
  echo "[check] source=$SRC_SCRIPT"
  echo "[check] node=$NODE_BIN ($("$NODE_BIN" -v))"
  echo "[check] target_dir=$INSTALL_DIR state_dir=$STATE_DIR port=$PORT bind=$BIND_ADDR"
  if [[ -f "$UNIT_PATH" ]]; then
    echo "[check] unit_exists=yes ($UNIT_PATH)"
  else
    echo "[check] unit_exists=no (not installed yet)"
  fi
  echo "[check] pentest_preservation=guaranteed (does not modify /etc/guardian-posse or pentest services)"
  exit 0
fi

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Error: run with sudo for systemd installation (or use --check)." >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR" "$STATE_DIR"
chmod 700 "$STATE_DIR"
install -m 0755 "$SRC_SCRIPT" "$INSTALL_DIR/pi2-verigate-verifier.mjs"

EXEC_ARGS="--bind ${BIND_ADDR} --port ${PORT} --state-dir ${STATE_DIR}"
if [[ -n "$HUB_URL" ]]; then
  EXEC_ARGS="${EXEC_ARGS} --hub-url ${HUB_URL}"
fi
if [[ -n "$PI1_PUBKEY_FILE" ]]; then
  if [[ ! -f "$PI1_PUBKEY_FILE" ]]; then
    echo "Error: Pi 1 public key file not found: $PI1_PUBKEY_FILE" >&2
    exit 1
  fi
  install -m 0644 "$PI1_PUBKEY_FILE" "$STATE_DIR/pi1-public.pem"
  EXEC_ARGS="${EXEC_ARGS} --pi1-pubkey-file ${STATE_DIR}/pi1-public.pem"
fi

cat > "$UNIT_PATH" <<EOF
[Unit]
Description=Guardian Posse Pi 2 Independent VeriGate Verifier (side-by-side)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=${NODE_BIN} ${INSTALL_DIR}/pi2-verigate-verifier.mjs ${EXEC_ARGS}
Restart=on-failure
RestartSec=3
WorkingDirectory=${STATE_DIR}
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=${STATE_DIR}

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now gp-pi2-verigate-verifier.service

echo "[installed] gp-pi2-verigate-verifier.service is active on ${BIND_ADDR}:${PORT}"
echo "[health]    curl -s http://127.0.0.1:${PORT}/health"
echo "[posture]   http://<pi2-ip>:${PORT}/"
