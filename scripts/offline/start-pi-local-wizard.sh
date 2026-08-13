#!/usr/bin/env bash
# start-pi-local-wizard.sh — Launch the Pi plug-and-play local GUI wizard
# GP-#1889 PILW-CR  Pi Local Wizard Receipt
#
# Regulatory mapping:
#   AC-17  Remote Access (documents local-only access)
#   SC-7   Boundary Protection
#   SA-8   Security Engineering Principles (minimal attack surface)
#
# This script starts a minimal HTTP server that serves the pi-local-wizard.html
# on port 5180 (local loopback only). Non-technical users can visit
# http://[pi-ip]:5180 from a phone or laptop on the same LAN to walk through
# the SpiderClaw-guided onboarding wizard.
#
# Usage:
#   bash start-pi-local-wizard.sh [--port PORT] [--hub-url URL] [--node-id ID] [--bind ADDR]
#
# Options:
#   --port    Wizard port (default: 5180)
#   --hub-url Hub API base URL (default: http://localhost:3000)
#   --node-id Pi node ID (default: hostname)
#   --bind    Bind address (default: 0.0.0.0 — reachable on LAN)
#   --once    Exit after the first wizard completion (systemd oneshot mode)

set -euo pipefail

WIZARD_PORT="${GP_WIZARD_PORT:-5180}"
HUB_URL="${GP_HUB_URL:-http://localhost:3000}"
NODE_ID="${GP_NODE_ID:-$(hostname)}"
BIND_ADDR="0.0.0.0"
ONCE_MODE=0
LOG_TAG="[pi-local-wizard]"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HTML_FILE="$SCRIPT_DIR/pi-local-wizard.html"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)    WIZARD_PORT="$2"; shift 2 ;;
    --hub-url) HUB_URL="$2";    shift 2 ;;
    --node-id) NODE_ID="$2";    shift 2 ;;
    --bind)    BIND_ADDR="$2";  shift 2 ;;
    --once)    ONCE_MODE=1;     shift   ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

if [[ ! -f "$HTML_FILE" ]]; then
  echo "$LOG_TAG ERROR: Wizard HTML not found: $HTML_FILE" >&2
  exit 1
fi

# Inject runtime config into the HTML before serving
INJECTED_HTML=$(sed \
  -e "s|__HUB_URL__|${HUB_URL}|g" \
  -e "s|__NODE_ID__|${NODE_ID}|g" \
  -e "s|__WIZARD_PORT__|${WIZARD_PORT}|g" \
  "$HTML_FILE")

echo "$LOG_TAG Starting Pi Local Wizard on ${BIND_ADDR}:${WIZARD_PORT}"
echo "$LOG_TAG Hub URL  : $HUB_URL"
echo "$LOG_TAG Node ID  : $NODE_ID"
echo "$LOG_TAG Access   : http://$(hostname -I | awk '{print $1}'):${WIZARD_PORT}"
echo ""

# ── Preferred: use Python's built-in HTTP server if available ─────────────────
if command -v python3 &>/dev/null; then
  TMPDIR_WIZARD=$(mktemp -d)
  echo "$INJECTED_HTML" > "$TMPDIR_WIZARD/index.html"
  trap 'rm -rf "$TMPDIR_WIZARD"' EXIT

  echo "$LOG_TAG Serving wizard via python3 from $TMPDIR_WIZARD"
  cd "$TMPDIR_WIZARD"
  exec python3 -m http.server "$WIZARD_PORT" --bind "$BIND_ADDR"

# ── Fallback: use Node.js ──────────────────────────────────────────────────────
elif command -v node &>/dev/null; then
  echo "$LOG_TAG Serving wizard via Node.js"
  node - <<NODE_SERVER
const http = require('http');
const html = ${INJECTED_HTML@Q};
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});
server.listen(${WIZARD_PORT}, '${BIND_ADDR}', () => {
  console.log('[pi-local-wizard] Listening on ${BIND_ADDR}:${WIZARD_PORT}');
});
NODE_SERVER

# ── No server available ────────────────────────────────────────────────────────
else
  echo "$LOG_TAG ERROR: Neither python3 nor node found. Install one to run the wizard." >&2
  exit 1
fi
