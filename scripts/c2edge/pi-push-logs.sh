#!/usr/bin/env bash
# ============================================================
# C2EL-CR — Pi Log Push Client (GP-#2025)
# FAM-C2E: C2 Edge Sovereignty Suite
#
# Runs on each Raspberry Pi node. Collects local GP service
# logs and system events, then POSTs them to the C2 Edge
# (Mac Mini) log-ingest endpoint for buffering and Hub relay.
#
# Usage:
#   bash pi-push-logs.sh                         # one-shot push
#   bash pi-push-logs.sh --watch                 # continuous (60s loop)
#   bash pi-push-logs.sh --since 10m             # journalctl window
#
# Env vars (or .env.offline):
#   GP_EDGE_URL     — Edge api-server, e.g. http://mac-mini.local:3001
#   GP_API_KEY      — shared Pi/Edge API key
#   GP_PI_NODE_ID   — this Pi's node ID (defaults to hostname -s)
# ============================================================
set -uo pipefail

VERSION="1.0.0"
GP_NUMBER="GP-#2025"

EDGE_URL="${GP_EDGE_URL:-}"
API_KEY="${GP_API_KEY:-}"
NODE_ID="${GP_PI_NODE_ID:-$(hostname -s)}"
SINCE="${LOG_SINCE:-5m}"
WATCH=false
WATCH_INTERVAL=60

LOG_CACHE="${GP_PI_LOG_CACHE:-/tmp/gp-pi/log-push-cursor}"
mkdir -p "$(dirname "$LOG_CACHE")"

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; BLUE='\033[0;34m'; NC='\033[0m'
ok()   { echo -e "${GREEN}[OK]${NC}    $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $1"; }
fail() { echo -e "${RED}[FAIL]${NC}  $1"; }
info() { echo -e "${BLUE}[INFO]${NC}  $1"; }

# ── Argument parsing ──────────────────────────────────────────────────────────
parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --edge-url)  EDGE_URL="$2";       shift 2 ;;
      --api-key)   API_KEY="$2";        shift 2 ;;
      --node-id)   NODE_ID="$2";        shift 2 ;;
      --since)     SINCE="$2";          shift 2 ;;
      --watch)     WATCH=true;          shift ;;
      --interval)  WATCH_INTERVAL="$2"; shift 2 ;;
      *) echo "Unknown option: $1"; exit 1 ;;
    esac
  done
}

# Source .env.offline if present
load_env() {
  local ENV_FILE
  for ENV_FILE in "${GP_PI_LOG_PUSH_CONFIG:-}" /opt/gp/.env.offline /etc/gp/.env.offline ~/.env.offline; do
    [[ -z "$ENV_FILE" ]] && continue
    [[ -f "$ENV_FILE" ]] && source "$ENV_FILE" 2>/dev/null && break
  done
  EDGE_URL="${GP_EDGE_URL:-$EDGE_URL}"
  API_KEY="${GP_API_KEY:-$API_KEY}"
  NODE_ID="${GP_PI_NODE_ID:-$NODE_ID}"
}

# ── Event collection ──────────────────────────────────────────────────────────
collect_gp_service_logs() {
  # GP api-server log via journalctl (if systemd) or log file
  local EVENTS=()

  # journalctl — GP api-server unit (if running under systemd)
  if command -v journalctl &>/dev/null && journalctl -u gp-api-server --since="${SINCE}" \
     --output=json -q 2>/dev/null | head -1 | python3 -c "import json,sys; json.load(sys.stdin)" 2>/dev/null; then
    while IFS= read -r LINE; do
      MSG=$(echo "$LINE" | python3 -c "
import json,sys
try:
  d=json.load(sys.stdin)
  print(json.dumps({'src':'gp-api-server','msg':d.get('MESSAGE',''),'ts':d.get('__REALTIME_TIMESTAMP','')}))
except: pass" 2>/dev/null || echo "")
      [[ -n "$MSG" ]] && EVENTS+=("$MSG")
    done < <(journalctl -u gp-api-server --since="${SINCE}" --output=json -q 2>/dev/null | head -200 | cut -c1-4096)
  fi

  # GP log file fallback
  local GP_LOG="/tmp/gp/api-server.log"
  if [[ -f "$GP_LOG" ]]; then
    local CURSOR=0
    [[ -f "$LOG_CACHE" ]] && CURSOR=$(cat "$LOG_CACHE" 2>/dev/null || echo 0)
    local NEW_LINES
    NEW_LINES=$(tail -n +"$((CURSOR + 1))" "$GP_LOG" 2>/dev/null | head -100 | cut -c1-4096)
    if [[ -n "$NEW_LINES" ]]; then
      while IFS= read -r LINE; do
        [[ -z "$LINE" ]] && continue
        EVENTS+=("$(echo "$LINE" | python3 -c "
import json,sys
line=sys.stdin.read().strip()
try:
  d=json.loads(line)
  print(json.dumps({'src':'gp-log-file','event':d}))
except:
  print(json.dumps({'src':'gp-log-file','raw':line}))" 2>/dev/null || echo "{\"src\":\"gp-log-file\",\"raw\":\"${LINE//\"/\\\"}\"}")")
      done <<< "$NEW_LINES"
      local TOTAL_LINES
      TOTAL_LINES=$(wc -l < "$GP_LOG" | tr -d ' ')
      echo "$TOTAL_LINES" > "$LOG_CACHE"
    fi
  fi

  # System health snapshot
  local CPU_TEMP=""
  [[ -f /sys/class/thermal/thermal_zone0/temp ]] && \
    CPU_TEMP=$(awk '{printf "%.1f", $1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo "")
  local MEM_FREE_MB
  MEM_FREE_MB=$(awk '/MemAvailable/{printf "%.0f", $2/1024}' /proc/meminfo 2>/dev/null || echo "")
  local DISK_FREE_GB
  DISK_FREE_GB=$(df -BG / 2>/dev/null | awk 'NR==2{gsub("G",""); print $4}' || echo "")
  local UPTIME_SECS
  UPTIME_SECS=$(awk '{print int($1)}' /proc/uptime 2>/dev/null || echo "0")

  EVENTS+=("$(python3 -c "
import json
print(json.dumps({
  'src':'pi-health',
  'nodeId':'${NODE_ID}',
  'cpu_temp_c':'${CPU_TEMP}',
  'mem_free_mb':'${MEM_FREE_MB}',
  'disk_free_gb':'${DISK_FREE_GB}',
  'uptime_sec':${UPTIME_SECS:-0},
  'ts':'$(date -u +%Y-%m-%dT%H:%M:%SZ)'
}))" 2>/dev/null || echo "{\"src\":\"pi-health\",\"nodeId\":\"${NODE_ID}\"}")")

  # Return as JSON array string
  python3 -c "
import json,sys
events=[]
for line in '''$(printf '%s\n' "${EVENTS[@]:-}")'''.strip().split('\n'):
  line=line.strip()
  if not line: continue
  try: events.append(json.loads(line))
  except: events.append({'raw':line})
print(json.dumps(events))" 2>/dev/null || echo "[]"
}

# ── Push to Edge ──────────────────────────────────────────────────────────────
push_to_edge() {
  local EVENTS_JSON="$1"
  local EVENT_COUNT
  EVENT_COUNT=$(python3 -c "import json,sys; print(len(json.loads(sys.argv[1])))" "$EVENTS_JSON" 2>/dev/null || echo "0")

  [[ "$EVENT_COUNT" -eq 0 ]] && { info "No new events to push"; return 0; }

  info "Pushing ${EVENT_COUNT} events to the configured Edge endpoint..."

  local PAYLOAD
  PAYLOAD=$(python3 -c "
import json,sys
events=json.loads(sys.argv[1])
print(json.dumps({'nodeId':'${NODE_ID}','events':events,'ts':'$(date -u +%Y-%m-%dT%H:%M:%SZ)'}))" \
  "$EVENTS_JSON" 2>/dev/null)

  local RESP
  RESP=$(curl -s --max-time 15 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "X-Api-Key: ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" \
    "${EDGE_URL}/api/c2edge/log-ingest" 2>/dev/null || echo '{"error":"unreachable"}')

  if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
    ok "Pushed ${EVENT_COUNT} events → Edge buffered (C2EL-CR)"
    return 0
  else
    # Never echo arbitrary response bodies; a remote service could reflect
    # request headers or other credentials in an error response.
    warn "Edge push failed — events will retry next cycle (response omitted)."
    # Cache events locally for retry
    local RETRY_DIR="${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}"
    mkdir -p "$RETRY_DIR"
    local RETRY_COUNT
    RETRY_COUNT=$(find "$RETRY_DIR" -maxdepth 1 -name "*.json" 2>/dev/null | wc -l | tr -d ' ')
    if [[ "$RETRY_COUNT" -lt 20 && "${#PAYLOAD}" -le 1048576 ]]; then
      echo "$PAYLOAD" > "${RETRY_DIR}/retry-$(date +%s).json"
    else
      warn "Retry cache is at its bounded limit; this failed batch was not cached."
    fi
    return 1
  fi
}

# Push any previously cached retry payloads
flush_retries() {
  local RETRY_DIR="${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}"
  [[ -d "$RETRY_DIR" ]] || return 0
  local FILES
  FILES=$(find "$RETRY_DIR" -name "*.json" | head -10)
  [[ -z "$FILES" ]] && return 0

  info "Flushing $(echo "$FILES" | wc -l | tr -d ' ') cached retry payload(s)..."
  while IFS= read -r F; do
    local RESP
    RESP=$(curl -s --max-time 15 \
      -X POST \
      -H "Authorization: Bearer ${API_KEY}" \
      -H "X-Api-Key: ${API_KEY}" \
      -H "Content-Type: application/json" \
      -d @"$F" \
      "${EDGE_URL}/api/c2edge/log-ingest" 2>/dev/null || echo '{"error":"unreachable"}')
    if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
      rm -f "$F"
      ok "Retry payload flushed: $(basename "$F")"
    fi
  done <<< "$FILES"
}

# ── Validation ────────────────────────────────────────────────────────────────
validate_config() {
  local OK=true
  [[ -z "$EDGE_URL" ]] && { fail "GP_EDGE_URL not set — pass --edge-url or set in .env.offline"; OK=false; }
  [[ -z "$API_KEY" ]] && { fail "GP_API_KEY not set — pass --api-key or set in .env.offline";   OK=false; }
  [[ "$OK" == false ]] && exit 1

  python3 - "$EDGE_URL" <<'PY'
import ipaddress, sys
from urllib.parse import urlsplit

try:
    url = urlsplit(sys.argv[1])
    if url.scheme not in ("http", "https") or not url.hostname or any(c.isspace() for c in sys.argv[1]):
        raise ValueError()
    loopback = url.hostname.lower() == "localhost"
    try:
        loopback = loopback or ipaddress.ip_address(url.hostname).is_loopback
    except ValueError:
        pass
    if url.scheme == "http" and not loopback:
        print("Pending/insecure: plain HTTP to a non-loopback GP_EDGE_URL is not allowed; configure HTTPS or loopback.", file=sys.stderr)
        sys.exit(2)
except Exception:
    print("Invalid GP_EDGE_URL; configure a valid HTTPS endpoint or loopback URL.", file=sys.stderr)
    sys.exit(1)
PY
  [[ "$?" -eq 0 ]] || exit 1
}

# ── Main ──────────────────────────────────────────────────────────────────────
one_shot() {
  flush_retries
  local EVENTS_JSON
  EVENTS_JSON=$(collect_gp_service_logs)
  push_to_edge "$EVENTS_JSON"
}

main() {
  parse_args "$@"
  load_env
  validate_config

  echo ""
  echo -e "${BLUE}╔════════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║  C2EL-CR — Pi Log Push Client  ${VERSION}            ║${NC}"
  echo -e "${BLUE}║  ${GP_NUMBER} · Node: ${NODE_ID}                 ║${NC}"
  echo -e "${BLUE}║  Edge endpoint configured                         ║${NC}"
  echo -e "${BLUE}╚════════════════════════════════════════════════════╝${NC}"
  echo ""

  if [[ "$WATCH" == true ]]; then
    info "Watch mode — pushing every ${WATCH_INTERVAL}s (Ctrl-C to stop)"
    while true; do
      one_shot
      sleep "$WATCH_INTERVAL"
    done
  else
    one_shot
  fi
}

trap 'echo ""; info "pi-push-logs shutting down"; exit 0' SIGTERM SIGINT

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
