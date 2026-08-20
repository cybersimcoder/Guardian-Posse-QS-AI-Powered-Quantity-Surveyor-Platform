#!/usr/bin/env bash
# SovereignPi portable launcher — runs from the extracted standalone bundle.
# PI1 is a full local hub; PI2 is a small local telemetry agent that reports to PI1.
set -euo pipefail

ROLE=""
BUNDLE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HUB_URL=""
ENROLLMENT_TOKEN=""
ALLOW_NETWORK_DISCOVERY=false

usage() {
  cat <<'EOF'
Usage:
  sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi1 [--bundle-root PATH] [--allow-network-discovery]
  sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi2 --hub-url http://PI1-LAN-IP:8080 --enrollment-token TOKEN [--bundle-root PATH]

PI1 installs the self-governing local hub. Network discovery/configuration is disabled
unless --allow-network-discovery is explicitly supplied.
PI2 generates its own Ed25519 key, consumes a one-time operator enrollment token, then sends verified receipts.
EOF
}

fail() {
  echo "SovereignPi installer: $*" >&2
  exit 1
}

require_supported_pi_runtime() {
  local host_arch node_major bundle_arch
  host_arch="$(uname -m)"
  case "$host_arch" in
    aarch64|arm64) ;;
    *) fail "unsupported architecture '$host_arch'. This package supports 64-bit ARM Raspberry Pi hosts only." ;;
  esac

  command -v node >/dev/null 2>&1 || fail "Node.js 20 or newer is required."
  node_major="$(node --version | sed -E 's/^v([0-9]+).*/\1/')"
  [ "$node_major" -ge 20 ] 2>/dev/null || fail "Node.js 20 or newer is required (found $(node --version))."
  for command in curl openssl python3 sha256sum systemctl; do
    command -v "$command" >/dev/null 2>&1 || fail "required command '$command' is unavailable."
  done

  [ -f SOVEREIGNPI-BUNDLE-METADATA.json ] || fail "bundle metadata is missing; obtain a current ARM64 release."
  bundle_arch="$(python3 - <<'PY'
import json
with open("SOVEREIGNPI-BUNDLE-METADATA.json", encoding="utf-8") as source:
    metadata = json.load(source)
if not metadata.get("piInstallSupported"):
    raise SystemExit(2)
print(metadata.get("runtimeArchitecture", "unknown"))
PY
)" || fail "bundle metadata does not declare an installable ARM64 Pi runtime."
  case "$bundle_arch" in
    arm64|aarch64) ;;
    *) fail "bundle runtime '$bundle_arch' does not match this ARM64 Pi. Build/download an ARM64 release." ;;
  esac
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --role) ROLE="${2:-}"; shift 2 ;;
    --hub-url) HUB_URL="${2:-}"; shift 2 ;;
    --enrollment-token) ENROLLMENT_TOKEN="${2:-}"; shift 2 ;;
    --bundle-root) BUNDLE_ROOT="${2:-}"; shift 2 ;;
    --allow-network-discovery) ALLOW_NETWORK_DISCOVERY=true; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
[ "$ROLE" = "pi1" ] || [ "$ROLE" = "pi2" ] || { echo "--role must be pi1 or pi2." >&2; exit 2; }

cd "$BUNDLE_ROOT"
require_supported_pi_runtime
[ -f MANIFEST.sha256 ] || { echo "MANIFEST.sha256 not found in $BUNDLE_ROOT." >&2; exit 1; }
sha256sum -c MANIFEST.sha256

INSTALL_DIR="/opt/spiderclaw"
install -d -m 0755 "$INSTALL_DIR"
cp -a api-server/dist "$INSTALL_DIR/"
cp -a api-server/package.json "$INSTALL_DIR/package.json"
[ -d api-server/node_modules ] || fail "bundle is missing its packaged production runtime."
cp -a api-server/node_modules "$INSTALL_DIR/"
[ -d web ] && cp -a web "$INSTALL_DIR/"
cp -a standalone/scripts "$INSTALL_DIR/sovereignpi-scripts"

if [ "$ROLE" = "pi1" ]; then
  FLAGS=(--repo-root="$INSTALL_DIR" --skip-net)
  if [ "$ALLOW_NETWORK_DISCOVERY" = "true" ]; then
    FLAGS=(--repo-root="$INSTALL_DIR" --dry-run-net)
  fi
  exec bash "$INSTALL_DIR/sovereignpi-scripts/supercharge-install.sh" "${FLAGS[@]}"
fi

[ -n "$HUB_URL" ] || { echo "PI2 requires --hub-url http://PI1-LAN-IP:8080" >&2; exit 2; }
[ -n "$ENROLLMENT_TOKEN" ] || { echo "PI2 requires --enrollment-token from an authorized operator." >&2; exit 2; }
case "$HUB_URL" in
  http://*|https://*) ;;
  *) echo "--hub-url must start with http:// or https://." >&2; exit 2 ;;
esac

exec bash "$INSTALL_DIR/sovereignpi-scripts/pi2-field-agent.sh" --hub-url "$HUB_URL" --enrollment-token "$ENROLLMENT_TOKEN"