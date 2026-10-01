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
LOG_BATCH_LIMIT=100
LOG_BATCH_MAX_CHARS=4096
RETRY_MAX_FILES=20
RETRY_MAX_BYTES=1048576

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

# Read only literal configuration values. Runtime configuration is never
# evaluated as shell; the enrolled system service uses its root-owned 0600 file.
load_env() {
  local ENV_FILE="${GP_PI_LOG_PUSH_CONFIG:-}"
  if [[ -z "$ENV_FILE" ]]; then
    for candidate in /etc/gp-c2edge/pi-log-push.env /opt/gp/.env.offline /etc/gp/.env.offline "${HOME}/.env.offline"; do
      if [[ -e "$candidate" || -L "$candidate" ]]; then ENV_FILE="$candidate"; break; fi
    done
  fi
  [[ -n "$ENV_FILE" ]] || return 0
  local owner mode expected
  [[ ! -L "$ENV_FILE" && -f "$ENV_FILE" && -r "$ENV_FILE" ]] ||
    { fail "Runtime config must be a readable regular file, not a symlink."; exit 1; }
  owner="$(file_owner "$ENV_FILE" 2>/dev/null || echo invalid)"
  mode="$(file_mode "$ENV_FILE" 2>/dev/null || echo 777)"
  expected="$(id -u)"
  [[ "$owner" == "$expected" || "$owner" == 0 ]] ||
    { fail "Runtime config must be owned by root or the invoking account."; exit 1; }
  (( (8#${mode} & 077) == 0 )) ||
    { fail "Runtime config must not be accessible to group or other users."; exit 1; }

  local encoded
  encoded="$(python3 - "$ENV_FILE" <<'PY'
import base64, re, shlex, sys

allowed = ("GP_EDGE_URL", "GP_API_KEY", "GP_PI_NODE_ID")
values = {}
try:
    with open(sys.argv[1], encoding="utf-8") as stream:
        for raw in stream:
            line = raw.rstrip("\n")
            if not line or line.lstrip().startswith("#"):
                continue
            match = re.fullmatch(r"(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)", line)
            if not match:
                raise ValueError()
            key, raw_value = match.groups()
            if key not in allowed:
                continue
            if key in values:
                raise ValueError()
            parts = shlex.split(raw_value, comments=False, posix=True)
            if len(parts) != 1:
                raise ValueError()
            value = parts[0]
            if any(ord(ch) < 32 or ord(ch) == 127 for ch in value) or "$" in value or "`" in value:
                raise ValueError()
            values[key] = value
    for key in allowed:
        print(base64.b64encode(values.get(key, "").encode()).decode())
except Exception:
    print("Invalid literal Pi log-push configuration; refusing to run.", file=sys.stderr)
    sys.exit(1)
PY
  )" || exit 1
  local edge_b64 api_b64 node_b64
  {
    IFS= read -r edge_b64
    IFS= read -r api_b64
    IFS= read -r node_b64
  } <<< "$encoded"
  [[ -n "$EDGE_URL" ]] || EDGE_URL="$(printf '%s' "$edge_b64" | base64 -d)"
  [[ -n "$API_KEY" ]] || API_KEY="$(printf '%s' "$api_b64" | base64 -d)"
  [[ -n "${GP_PI_NODE_ID:-}" ]] || NODE_ID="$(printf '%s' "$node_b64" | base64 -d)"
}

file_owner() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%u' "$1"; else stat -c '%u' "$1"; fi
}
file_mode() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%Lp' "$1"; else stat -c '%a' "$1"; fi
}
file_identity() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%d:%i' "$1"; else stat -c '%d:%i' "$1"; fi
}

ensure_private_state() {
  local dir owner mode
  for dir in "$(dirname "$LOG_CACHE")" "${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}"; do
    if [[ -e "$dir" || -L "$dir" ]]; then
      [[ ! -L "$dir" && -d "$dir" ]] || { fail "State directory is symlinked or not a directory."; return 1; }
      owner="$(file_owner "$dir")"
      mode="$(file_mode "$dir")"
      [[ "$owner" == "$(id -u)" || "$owner" == 0 ]] ||
        { fail "State directory has unexpected owner."; return 1; }
      if (( (8#${mode} & 077) != 0 )); then
        [[ "$owner" == "$(id -u)" ]] ||
          { fail "Unsafe state directory is not owned by the invoking account; cannot migrate permissions."; return 1; }
        chmod 700 "$dir" ||
          { fail "Could not migrate state directory permissions."; return 1; }
        mode="$(file_mode "$dir")"
        (( (8#${mode} & 077) == 0 )) ||
          { fail "State directory remains accessible to group or other users."; return 1; }
      fi
    else
      (umask 077; mkdir -p "$dir") || return 1
    fi
  done
  if [[ -e "$LOG_CACHE" || -L "$LOG_CACHE" ]]; then
    [[ ! -L "$LOG_CACHE" && -f "$LOG_CACHE" ]] || { fail "Log cursor is not a regular file."; return 1; }
    owner="$(file_owner "$LOG_CACHE")"
    mode="$(file_mode "$LOG_CACHE")"
    [[ "$owner" == "$(id -u)" || "$owner" == 0 ]] ||
      { fail "Log cursor has unexpected owner."; return 1; }
    (( (8#${mode} & 077) == 0 )) ||
      { fail "Log cursor must be private."; return 1; }
  fi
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

  # GP log file fallback. Emit at most one cursor-sized batch and advance only
  # after the batch is delivered or durably placed in the bounded retry queue.
  local GP_LOG="${GP_PI_LOG_FILE:-/tmp/gp/api-server.log}"
  local FILE_REPORT='{"events":[],"cursor":null}'
  if [[ -e "$GP_LOG" || -L "$GP_LOG" ]]; then
    [[ ! -L "$GP_LOG" && -f "$GP_LOG" ]] || { fail "Pi API log is symlinked or not a regular file."; return 1; }
    local CURSOR=0 FILE_ID
    FILE_ID="$(file_identity "$GP_LOG")" || { fail "Could not identify the Pi API log file."; return 1; }
    if [[ -f "$LOG_CACHE" ]]; then
      local SAVED_CURSOR
      SAVED_CURSOR="$(cat "$LOG_CACHE" 2>/dev/null || echo invalid)"
      if [[ "$SAVED_CURSOR" =~ ^([0-9]+):([0-9]+):([0-9]+)$ ]]; then
        local SAVED_FILE_ID="${BASH_REMATCH[1]}:${BASH_REMATCH[2]}"
        local SAVED_OFFSET="${BASH_REMATCH[3]}"
        if [[ "$SAVED_FILE_ID" == "$FILE_ID" ]]; then
          CURSOR="$SAVED_OFFSET"
        else
          echo "[WARN] Pi API log identity changed; restarting its cursor at the beginning of the new file." >&2
        fi
      elif [[ "$SAVED_CURSOR" =~ ^[0-9]+$ ]]; then
        # Legacy line-only cursors cannot identify rotation; replay from the
        # beginning rather than risk skipping records in the current file.
        echo "[WARN] Migrating legacy line-only Pi log cursor by replaying the current file." >&2
      else
        fail "Log cursor is malformed; refusing to skip records."
        return 1
      fi
    fi
    FILE_REPORT="$(python3 - "$GP_LOG" "$FILE_ID" "$CURSOR" "$LOG_BATCH_LIMIT" "$LOG_BATCH_MAX_CHARS" <<'PY'
import json, sys
path, file_id, cursor, limit, max_chars = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
def iter_clipped_lines():
    with open(path, encoding="utf-8", errors="replace") as stream:
        while True:
            piece = stream.readline(max_chars + 2)
            if not piece:
                return
            ended = piece.endswith("\n")
            clipped = piece[:max_chars].rstrip("\r\n")
            while not ended:
                rest = stream.readline(max_chars + 2)
                if not rest:
                    break
                ended = rest.endswith("\n")
            yield clipped
total = sum(1 for _ in iter_clipped_lines())
if total < cursor:
    cursor = 0
events = []
next_cursor = cursor
for index, line in enumerate(iter_clipped_lines()):
    if index < cursor:
        continue
    if index >= cursor + limit:
        break
    next_cursor = index + 1
    text = line
    if not text:
        continue
    try:
        event = {"src": "gp-log-file", "event": json.loads(text)}
    except Exception:
        event = {"src": "gp-log-file", "raw": text}
    events.append(event)
print(json.dumps({"events": events, "cursor": "%s:%d" % (file_id, next_cursor)}))
PY
    )" || return 1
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

  EVENTS+=("$(python3 - "$NODE_ID" "$CPU_TEMP" "$MEM_FREE_MB" "$DISK_FREE_GB" "${UPTIME_SECS:-0}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" <<'PY'
import json, sys
node_id, cpu_temp, memory, disk, uptime, timestamp = sys.argv[1:]
try:
    uptime_value = int(uptime)
except ValueError:
    uptime_value = 0
print(json.dumps({
    "src": "pi-health", "nodeId": node_id, "cpu_temp_c": cpu_temp,
    "mem_free_mb": memory, "disk_free_gb": disk,
    "uptime_sec": uptime_value, "ts": timestamp,
}))
PY
  )")

  # Return one envelope so cursor state survives command substitution.
  printf '%s\n' "${EVENTS[@]:-}" | python3 -c '
import json, sys
events = [json.loads(line) for line in sys.stdin if line.strip()]
report = json.loads(sys.argv[1])
events.extend(report.get("events", []))
print(json.dumps({"events": events, "cursor": report.get("cursor")}))
' "$FILE_REPORT"
}

# ── Push to Edge ──────────────────────────────────────────────────────────────
push_to_edge() {
  local REPORT="$1"
  local EVENT_COUNT CURSOR
  EVENT_COUNT=$(python3 -c "import json,sys; print(len(json.loads(sys.argv[1]).get('events',[])))" "$REPORT" 2>/dev/null || echo "0")
  CURSOR=$(python3 -c "import json,sys; print(json.loads(sys.argv[1]).get('cursor') or '')" "$REPORT" 2>/dev/null || echo "")

  [[ "$EVENT_COUNT" -eq 0 ]] && { info "No new events to push"; return 0; }

  info "Pushing ${EVENT_COUNT} events to the configured Edge endpoint..."

  local PAYLOAD
  PAYLOAD=$(python3 - "$REPORT" "$NODE_ID" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" <<'PY'
import json, sys
report, node_id, timestamp = sys.argv[1:]
print(json.dumps({
    "nodeId": node_id,
    "events": json.loads(report).get("events", []),
    "ts": timestamp,
}))
PY
  ) || return 1

  local RESP
  RESP=$(curl -s --max-time 15 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "X-Api-Key: ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" \
    "${EDGE_URL}/api/c2edge/log-ingest" 2>/dev/null || echo '{"error":"unreachable"}')

  if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
    if [[ -n "$CURSOR" ]] && ! write_log_cursor "$CURSOR"; then
      warn "Batch was accepted, but its cursor could not be saved; records may be resent."
    fi
    ok "Pushed ${EVENT_COUNT} events → Edge buffered (C2EL-CR)"
    return 0
  else
    # Never echo arbitrary response bodies; a remote service could reflect
    # request headers or other credentials in an error response.
    warn "Edge push failed — events will retry next cycle (response omitted)."
    # Cache events locally for retry
    local RETRY_DIR="${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}"
    ensure_private_retry_dir || return 1
    # Abandoned temporary writes are safe to discard: their cursor was never
    # advanced, so the same source records will be collected again.
    find "$RETRY_DIR" -maxdepth 1 -type f -name '.retry.*' -delete 2>/dev/null || true
    if find "$RETRY_DIR" -maxdepth 1 -type l -name 'retry-*' -print -quit | grep -q .; then
      fail "Retry cache contains a symlink; refusing to follow it."
      return 1
    fi
    local RETRY_COUNT RETRY_BYTES
    RETRY_COUNT=$(find "$RETRY_DIR" -maxdepth 1 -type f -name 'retry-*.json' 2>/dev/null | wc -l | tr -d ' ')
    RETRY_BYTES=$(find "$RETRY_DIR" -maxdepth 1 -type f -name 'retry-*.json' -exec wc -c {} + 2>/dev/null | awk '{sum += $1} END {print sum+0}')
    local PAYLOAD_BYTES
    PAYLOAD_BYTES=$(printf '%s' "$PAYLOAD" | wc -c | tr -d ' ')
    if [[ "$RETRY_COUNT" -lt "$RETRY_MAX_FILES" ]] &&
       (( PAYLOAD_BYTES <= RETRY_MAX_BYTES && RETRY_BYTES + PAYLOAD_BYTES <= RETRY_MAX_FILES * RETRY_MAX_BYTES )); then
      local RETRY_TMP
      RETRY_TMP="$(mktemp "${RETRY_DIR}/.retry.XXXXXXXX")" || return 1
      chmod 600 "$RETRY_TMP"
      printf '%s' "$PAYLOAD" > "$RETRY_TMP"
      mv "$RETRY_TMP" "${RETRY_DIR}/retry-${RETRY_TMP##*.}.json"
      if [[ -n "$CURSOR" ]] && ! write_log_cursor "$CURSOR"; then
        warn "Batch was cached, but its cursor could not be saved; records may be duplicated."
      fi
    else
      warn "Retry cache is at its bounded limit; this failed batch was not cached."
      return 1
    fi
    return 1
  fi
}

write_log_cursor() {
  local value="$1" tmp
  [[ "$value" =~ ^[0-9]+:[0-9]+:[0-9]+$ ]] || { fail "Refusing malformed log cursor."; return 1; }
  ensure_private_state || return 1
  tmp="$(mktemp "$(dirname "$LOG_CACHE")/.cursor.XXXXXXXX")" || return 1
  chmod 600 "$tmp"
  printf '%s\n' "$value" > "$tmp"
  mv -f "$tmp" "$LOG_CACHE"
}

ensure_private_retry_dir() {
  local dir="${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}" owner mode
  if [[ -e "$dir" || -L "$dir" ]]; then
    [[ ! -L "$dir" && -d "$dir" ]] || { fail "Retry cache is symlinked or not a directory."; return 1; }
    owner="$(file_owner "$dir")"
    mode="$(file_mode "$dir")"
    [[ "$owner" == "$(id -u)" || "$owner" == 0 ]] ||
      { fail "Retry cache has unexpected owner."; return 1; }
    if (( (8#${mode} & 077) != 0 )); then
      [[ "$owner" == "$(id -u)" ]] ||
        { fail "Unsafe retry cache is not owned by the invoking account; cannot migrate permissions."; return 1; }
      chmod 700 "$dir" ||
        { fail "Could not migrate retry cache permissions."; return 1; }
      mode="$(file_mode "$dir")"
      (( (8#${mode} & 077) == 0 )) ||
        { fail "Retry cache remains accessible to group or other users."; return 1; }
    fi
  else
    (umask 077; mkdir -p "$dir") || return 1
  fi
}

# Push any previously cached retry payloads
flush_retries() {
  local RETRY_DIR="${GP_PI_RETRY_DIR:-/tmp/gp-pi/log-retry}"
  [[ -d "$RETRY_DIR" ]] || return 0
  ensure_private_retry_dir || return 1
  local FILES
  FILES=$(find "$RETRY_DIR" -maxdepth 1 -type f -name 'retry-*.json' | sort | head -10)
  [[ -z "$FILES" ]] && return 0

  info "Flushing $(echo "$FILES" | wc -l | tr -d ' ') cached retry payload(s)..."
  while IFS= read -r F; do
    [[ ! -L "$F" && -f "$F" ]] || { fail "Retry payload is not a regular file."; return 1; }
    local FILE_OWNER FILE_MODE
    FILE_OWNER="$(file_owner "$F")"
    FILE_MODE="$(file_mode "$F")"
    [[ "$FILE_OWNER" == "$(id -u)" || "$FILE_OWNER" == 0 ]] ||
      { fail "Retry payload has unexpected owner."; return 1; }
    (( (8#${FILE_MODE} & 077) == 0 )) ||
      { fail "Retry payload is not private."; return 1; }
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

  python3 - "$EDGE_URL" "$API_KEY" "$NODE_ID" "$WATCH_INTERVAL" "$SINCE" <<'PY'
import ipaddress, sys
from urllib.parse import urlsplit

try:
    raw_url, api_key, node_id, interval, since = sys.argv[1:]
    url = urlsplit(raw_url)
    if (url.scheme not in ("http", "https") or not url.hostname or url.username or url.password
            or url.query or url.fragment or any(c.isspace() or ord(c) < 32 for c in raw_url)):
        raise ValueError()
    loopback = url.hostname.lower() == "localhost"
    try:
        loopback = loopback or ipaddress.ip_address(url.hostname).is_loopback
    except ValueError:
        pass
    if url.scheme == "http" and not loopback:
        print("Pending/insecure: plain HTTP to a non-loopback GP_EDGE_URL is not allowed; configure HTTPS or loopback.", file=sys.stderr)
        sys.exit(2)
    if not api_key or any(ord(c) < 32 or ord(c) == 127 for c in api_key):
        raise ValueError()
    if not __import__("re").fullmatch(r"[A-Za-z0-9._-]{1,64}", node_id):
        raise ValueError()
    if not interval.isdecimal() or not 10 <= int(interval) <= 3600:
        raise ValueError()
    if not __import__("re").fullmatch(r"[0-9]+[smhd]", since):
        raise ValueError()
except Exception:
    print("Invalid Pi sender configuration; check endpoint, node ID, interval, and time window.", file=sys.stderr)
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
  load_env
  parse_args "$@"
  validate_config
  ensure_private_state || exit 1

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
