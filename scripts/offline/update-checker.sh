#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# GP White Label Update Checker  (FAM-WUP)
# Runs as a background loop from start.sh
# Polls hub every 15 min → downloads + verifies + applies silently
#
# Environment (read from .env.offline automatically):
#   HUB_URL          e.g. https://gpcybersecurity.com/api-server
#   NODE_ID          unique Pi identifier (set during install)
#   WL_ID            white-label deployment ID (set during install)
#   GP_VERSION       current installed version (bumped after each apply)
#   AUTO_UPDATE      true (default) | false (ask permission — not yet implemented)
#   RELAY_OPERATOR_KEY  shared HMAC key for download token verification
#
# Exit codes: non-fatal — loop continues on all errors
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.offline"
LOG_STREAM="${GP_LOG_STREAM_HELPER:-${SCRIPT_DIR}/log-stream.mjs}"
LOG_FILE="${GP_LOG_DIR:-${SCRIPT_DIR}}/update-checker.log"
APPLY_SCRIPT="${SCRIPT_DIR}/apply-update.sh"
INTERVAL=${UPDATE_CHECK_INTERVAL:-900}   # 15 minutes default

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs)
fi

HUB_URL="${HUB_URL:-}"
NODE_ID="${NODE_ID:-}"
WL_ID="${WL_ID:-all}"
GP_VERSION="${GP_VERSION:-unknown}"
AUTO_UPDATE="${AUTO_UPDATE:-true}"

# ── Logging ───────────────────────────────────────────────────────────────────
log() {
  local line
  line="[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [WUP] $*"
  printf '%s\n' "$line"
  if ! printf '%s\n' "$line" | node "$LOG_STREAM" --append "$LOG_FILE" >/dev/null; then
    printf '[WUP] bounded log append failed: %s\n' "$LOG_FILE" >&2
  fi
}

# ── Validate required vars ────────────────────────────────────────────────────
if [[ -z "$HUB_URL" ]]; then
  log "HUB_URL not set — update checker disabled"
  exit 0
fi
if [[ -z "$NODE_ID" ]]; then
  # Auto-generate from hostname+MAC if not set
  NODE_ID="pi-$(hostname | tr '[:upper:]' '[:lower:]')-$(cat /sys/class/net/eth0/address 2>/dev/null | tr -d ':' || echo unknown)"
  log "NODE_ID not set — using auto: $NODE_ID"
fi

# ── Main loop ─────────────────────────────────────────────────────────────────
log "Update checker started. Hub: $HUB_URL  Node: $NODE_ID  Version: $GP_VERSION  Interval: ${INTERVAL}s"

while true; do
  sleep "$INTERVAL" &
  SLEEP_PID=$!

  {
    log "Checking for updates..."
    HOSTNAME_VAL="$(hostname)"

    CHECK_URL="${HUB_URL}/wup/check?nodeId=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$NODE_ID")&version=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$GP_VERSION")&wlId=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$WL_ID")&hostname=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$HOSTNAME_VAL")"

    RESPONSE=$(curl -sf --max-time 15 "$CHECK_URL" 2>/dev/null || echo '{"update":false,"_error":"network"}')

    if echo "$RESPONSE" | grep -q '"_error"'; then
      log "Hub unreachable — will retry in ${INTERVAL}s"
    elif echo "$RESPONSE" | python3 -c "import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get('update') else 1)" 2>/dev/null; then
      RELEASE_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['release']['id'])")
      RELEASE_VER=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['release']['version'])")
      BUNDLE_HASH=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['release']['bundleHash'])")
      UPDATE_TYPE=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['release']['updateType'])")
      NOTES=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['release'].get('notes',''))")

      log "Update available: $RELEASE_VER ($UPDATE_TYPE). Notes: ${NOTES:-(none)}"

      if [[ "$AUTO_UPDATE" != "true" && "$UPDATE_TYPE" != "security" ]]; then
        log "AUTO_UPDATE=false and type=$UPDATE_TYPE — skipping (set AUTO_UPDATE=true in .env.offline to enable)"
      else
        log "Applying update $RELEASE_VER..."
        if bash "$APPLY_SCRIPT" \
              --hub-url "$HUB_URL" \
              --node-id "$NODE_ID" \
              --release-id "$RELEASE_ID" \
              --release-ver "$RELEASE_VER" \
              --bundle-hash "$BUNDLE_HASH" \
              --env-file "$ENV_FILE" \
              --script-dir "$SCRIPT_DIR"; then
          log "Update $RELEASE_VER applied successfully"
          # Update version in env file
          if grep -q '^GP_VERSION=' "$ENV_FILE" 2>/dev/null; then
            sed -i "s|^GP_VERSION=.*|GP_VERSION=$RELEASE_VER|" "$ENV_FILE"
          else
            echo "GP_VERSION=$RELEASE_VER" >> "$ENV_FILE"
          fi
          GP_VERSION="$RELEASE_VER"
          export GP_VERSION
        else
          log "Update $RELEASE_VER FAILED — rolled back. Will retry next cycle."
        fi
      fi
    else
      log "Up to date ($GP_VERSION)"
    fi
  } || log "Update check error (non-fatal) — continuing"

  wait "$SLEEP_PID" 2>/dev/null || true
done
