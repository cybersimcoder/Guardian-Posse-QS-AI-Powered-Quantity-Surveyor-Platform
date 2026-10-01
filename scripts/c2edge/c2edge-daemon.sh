#!/usr/bin/env bash
# ============================================================
# FAM-C2E — C2 Edge Sovereignty Daemon
# GP-#2021..#2029 (C2EH · C2ED · C2ER · C2EI · C2EL · C2EK · C2EN · C2EF · C2EV)
#
# Runs continuously on the Mac Mini (C2 Edge tier).
# Monitors Hub reachability, issues delegated authority when Hub
# is absent, buffers Pi logs, brokers fleet health, distributes
# PQ key grants, proxies inference to local Ollama, and
# countersigns Edge VeriGate anchors.
#
# Usage:
#   bash scripts/c2edge/c2edge-daemon.sh
# Or as a background service (via install-c2edge.sh launchd plist).
# ============================================================
set -uo pipefail

# ── Configuration ────────────────────────────────────────────────────────────
DAEMON_VERSION="1.0.0"
startup_error() {
  echo "$1" >&2
  command -v logger >/dev/null 2>&1 && logger -t gp-c2edge-daemon -- "$1" 2>/dev/null || true
}
decode_config_value() {
  if [[ "$(uname -s)" == Darwin ]]; then base64 -D; else base64 -d; fi
}
if [[ "${GP_C2E_ENV_FILE+x}" ]]; then
  if [[ -z "$GP_C2E_ENV_FILE" || -L "$GP_C2E_ENV_FILE" || ! -f "$GP_C2E_ENV_FILE" || ! -r "$GP_C2E_ENV_FILE" ]]; then
    startup_error "[ERROR] GP_C2E_ENV_FILE is configured but missing, unreadable, or symlinked; refusing to start with defaults."
    exit 1
  fi
  if [[ "$(uname -s)" == Darwin ]]; then
    CONFIG_OWNER="$(stat -f '%u' "$GP_C2E_ENV_FILE" 2>/dev/null || echo invalid)"
    CONFIG_MODE="$(stat -f '%Lp' "$GP_C2E_ENV_FILE" 2>/dev/null || echo 777)"
  else
    CONFIG_OWNER="$(stat -c '%u' "$GP_C2E_ENV_FILE" 2>/dev/null || echo invalid)"
    CONFIG_MODE="$(stat -c '%a' "$GP_C2E_ENV_FILE" 2>/dev/null || echo 777)"
  fi
  if [[ "$CONFIG_OWNER" != "$(id -u)" ]] || (( (8#${CONFIG_MODE} & 077) != 0 )); then
    startup_error "[ERROR] GP_C2E_ENV_FILE must be owned by the daemon account and private (0600 or stricter)."
    exit 1
  fi
  # Parse literal assignments only. Runtime configuration is data, never shell
  # code: substitutions, duplicate keys, unknown keys, and malformed lines fail closed.
  CONFIG_VALUES="$(python3 - "$GP_C2E_ENV_FILE" <<'PY'
import base64, re, shlex, sys

allowed = (
    "GP_HUB_URL", "GP_EDGE_NODE_ID", "GP_API_KEY", "GP_PI_NODES",
    "GP_MODE", "GP_C2E_ENV_FILE", "GP_C2E_LOG_FILE",
)
values = {}
try:
    with open(sys.argv[1], encoding="utf-8") as stream:
        for raw in stream:
            line = raw.rstrip("\n")
            if not line or line.lstrip().startswith("#"):
                continue
            match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_]*)=(.*)", line)
            if not match or match.group(1) not in allowed:
                raise ValueError()
            key, raw_value = match.groups()
            if key in values:
                raise ValueError()
            parsed = shlex.split(raw_value, comments=False, posix=True)
            if len(parsed) != 1:
                raise ValueError()
            value = parsed[0]
            if any(ord(ch) < 32 for ch in value) or "$" in value or "`" in value:
                raise ValueError()
            values[key] = value
    if not values.get("GP_API_KEY") or not values.get("GP_HUB_URL"):
        raise ValueError()
    for key in allowed:
        if key in values:
            print(key + "\t" + base64.b64encode(values[key].encode()).decode())
except Exception:
    print("Invalid C2 Edge runtime configuration; refusing to start.", file=sys.stderr)
    sys.exit(1)
PY
  )" || { startup_error "[ERROR] Invalid C2 Edge runtime configuration; refusing to start."; exit 1; }
  while IFS=$'\t' read -r CONFIG_KEY CONFIG_B64; do
    [[ -n "$CONFIG_KEY" ]] || continue
    CONFIG_VALUE="$(printf '%s' "$CONFIG_B64" | decode_config_value 2>/dev/null)" || {
      startup_error "[ERROR] C2 Edge runtime configuration decode failed."
      exit 1
    }
    case "$CONFIG_KEY" in
      GP_HUB_URL) GP_HUB_URL="$CONFIG_VALUE" ;;
      GP_EDGE_NODE_ID) GP_EDGE_NODE_ID="$CONFIG_VALUE" ;;
      GP_API_KEY) GP_API_KEY="$CONFIG_VALUE" ;;
      GP_PI_NODES) GP_PI_NODES="$CONFIG_VALUE" ;;
      GP_C2E_LOG_FILE) GP_C2E_LOG_FILE="$CONFIG_VALUE" ;;
      GP_MODE|GP_C2E_ENV_FILE) ;;
      *) startup_error "[ERROR] Unsupported C2 Edge runtime configuration key."; exit 1 ;;
    esac
  done <<< "$CONFIG_VALUES"
fi
HUB_URL="${GP_HUB_URL:-http://macbook.local:3000}"
EDGE_API_URL="${GP_EDGE_API_URL:-http://localhost:3000}"     # this Mac Mini's own api-server
API_KEY="${GP_API_KEY:-}"
NODE_ID="${GP_EDGE_NODE_ID:-$(hostname -s)}"
PI_NODES="${GP_PI_NODES:-}"                                   # comma-separated Pi IPs

# C2EH: Hub absence settings
HEARTBEAT_INTERVAL=30                      # seconds between Hub pings
HUB_TIMEOUT_SEC=90                         # Hub declared absent after this gap
HUB_LAST_SEEN=0
HUB_ABSENT=false

# C2EL: Log buffer
LOG_BUFFER_DIR="${GP_LOG_BUFFER:-/tmp/gp-c2edge/log-buffer}"
LOG_FLUSH_INTERVAL=60                       # seconds between flush attempts to Hub

# C2EF: Fleet health
FLEET_POLL_INTERVAL=45                      # seconds between Pi health polls
declare -A PI_STATUS                        # nodeId → last_seen_epoch

# C2EK: Key grant refresh
KEY_GRANT_INTERVAL=3600                     # seconds between key grant refreshes
KEY_GRANT_DIR="${GP_KEY_DIR:-/tmp/gp-c2edge/key-grants}"

# C2ED: Delegation
DELEGATION_TOKEN=""
DELEGATION_EXPIRES=0
DELEGATION_SCOPE="log-relay inference key-distribution fleet-health verigate-anchor"
DELEGATION_TTL=7200                         # 2-hour delegation window

# State files
STATE_DIR="${GP_C2E_STATE:-/tmp/gp-c2edge/state}"
GAP_DIR="${GP_GAP_DIR:-/tmp/gp-c2edge/gap-records}"

# ── Logging ──────────────────────────────────────────────────────────────────
LOG_FILE="${GP_C2E_LOG_FILE:-/tmp/gp-c2edge/daemon.log}"
ensure_private_dir() {
  local dir="$1" owner mode
  if [[ -e "$dir" || -L "$dir" ]]; then
    [[ ! -L "$dir" && -d "$dir" ]] || { startup_error "[ERROR] C2 Edge state path is not a safe directory: $dir"; return 1; }
    if [[ "$(uname -s)" == Darwin ]]; then
      owner="$(stat -f '%u' "$dir" 2>/dev/null || echo invalid)"
      mode="$(stat -f '%Lp' "$dir" 2>/dev/null || echo 777)"
    else
      owner="$(stat -c '%u' "$dir" 2>/dev/null || echo invalid)"
      mode="$(stat -c '%a' "$dir" 2>/dev/null || echo 777)"
    fi
    [[ "$owner" == "$(id -u)" ]] ||
      { startup_error "[ERROR] C2 Edge state directory must be owned by this account: $dir"; return 1; }
    if (( (8#${mode} & 077) != 0 )); then
      # Upgrade older daemon installs in place only after confirming the leaf
      # is a real directory owned by this daemon account.
      chmod 700 "$dir" ||
        { startup_error "[ERROR] Could not migrate C2 Edge state directory permissions: $dir"; return 1; }
      if [[ "$(uname -s)" == Darwin ]]; then
        mode="$(stat -f '%Lp' "$dir" 2>/dev/null || echo 777)"
      else
        mode="$(stat -c '%a' "$dir" 2>/dev/null || echo 777)"
      fi
      (( (8#${mode} & 077) == 0 )) ||
        { startup_error "[ERROR] C2 Edge state directory remains accessible to other users: $dir"; return 1; }
    fi
  else
    (umask 077; mkdir -p "$dir") || return 1
    chmod 700 "$dir" || return 1
  fi
}
for PRIVATE_DIR in "$(dirname "$LOG_FILE")" "$LOG_BUFFER_DIR" "$STATE_DIR" "$GAP_DIR" "$KEY_GRANT_DIR"; do
  ensure_private_dir "$PRIVATE_DIR" || exit 1
done
MAX_DAEMON_LOG_BYTES=$((5 * 1024 * 1024))
MAX_PENDING_FILE_BYTES=$((5 * 1024 * 1024))
MAX_SPOOL_FILES=128
MAX_SPOOL_BYTES=$((100 * 1024 * 1024))
MAX_LOG_FILE_BYTES=$((256 * 1024))
MAX_LOG_SPOOL_FILES=64
MAX_LOG_SPOOL_BYTES=$((16 * 1024 * 1024))

append_capped_record() {
  local path="$1" record="$2" per_file_limit="$3" spool_dir="${4:-}" current=0 incoming
  [[ "$record" != *$'\n'* ]] || { echo "[ERROR] Refusing multi-line C2 Edge record." >&2; return 1; }
  [[ ! -L "$path" ]] || { echo "[ERROR] Refusing symlinked C2 Edge state/evidence file: $path" >&2; return 1; }
  if [[ -e "$path" && ! -f "$path" ]]; then
    echo "[ERROR] Refusing non-regular C2 Edge state/evidence file: $path" >&2
    return 1
  fi
  [[ ! -f "$path" ]] || current=$(wc -c < "$path" | tr -d ' ')
  incoming=$(printf '%s\n' "$record" | wc -c | tr -d ' ')
  if (( current + incoming > per_file_limit )); then
    echo "[ERROR] C2 Edge append stopped at the per-file evidence limit; existing bytes were preserved." >&2
    return 1
  fi
  if [[ -n "$spool_dir" ]]; then
    local used_bytes file_count
    if [[ "$spool_dir" == "$LOG_BUFFER_DIR" ]]; then
      used_bytes=$(find "$spool_dir" -type f -name '*.jsonl' -exec wc -c {} + 2>/dev/null | awk '{sum += $1} END {print sum+0}')
      file_count=$(find "$spool_dir" -type f -name '*.jsonl' 2>/dev/null | wc -l | tr -d ' ')
      if (( current + incoming > MAX_LOG_FILE_BYTES )); then
        echo "[ERROR] C2 Edge Pi log file limit reached; existing bytes were preserved." >&2
        return 1
      fi
      if [[ ! -f "$path" ]] && (( file_count >= MAX_LOG_SPOOL_FILES )); then
        echo "[ERROR] C2 Edge log spool file limit reached; refusing new evidence." >&2
        return 1
      fi
      if (( used_bytes + incoming > MAX_LOG_SPOOL_BYTES )); then
        echo "[ERROR] C2 Edge log spool byte limit reached; existing evidence was preserved." >&2
        return 1
      fi
    else
      used_bytes=$(find "$spool_dir" -type f -exec wc -c {} + 2>/dev/null | awk '{sum += $1} END {print sum+0}')
      file_count=$(find "$spool_dir" -type f 2>/dev/null | wc -l | tr -d ' ')
      if [[ ! -f "$path" ]] && (( file_count >= MAX_SPOOL_FILES )); then
        echo "[ERROR] C2 Edge spool is full; refusing new evidence without overwriting existing files." >&2
        return 1
      fi
      if (( used_bytes + incoming > MAX_SPOOL_BYTES )); then
        echo "[ERROR] C2 Edge spool byte limit reached; existing evidence was preserved." >&2
        return 1
      fi
    fi
  fi
  printf '%s\n' "$record" >> "$path"
}

log() {
  local MESSAGE="[$(date -u +%H:%M:%S)] $*"
  if [[ "${GP_C2E_LAUNCHD_LOGGING:-false}" == true ]]; then
    echo "$MESSAGE"
  else
    if [[ -f "$LOG_FILE" && ! -L "$LOG_FILE" ]]; then
      local LOG_SIZE
      LOG_SIZE=$(wc -c < "$LOG_FILE" | tr -d ' ')
      if [[ "$LOG_SIZE" -ge "$MAX_DAEMON_LOG_BYTES" ]]; then
        rm -f "${LOG_FILE}.1"
        mv "$LOG_FILE" "${LOG_FILE}.1"
      fi
    fi
    echo "$MESSAGE" | tee -a "$LOG_FILE"
  fi
}
log_info()  { log "[INFO]  $*"; }
log_warn()  { log "[WARN]  $*"; }
log_error() { log "[ERROR] $*"; }
log_ok()    { log "[OK]    $*"; }

# ── Utilities ─────────────────────────────────────────────────────────────────
now_epoch() { date +%s; }

sha256_stream() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum | awk '{print $1}'
  else
    openssl dgst -sha256 | awk '{print $NF}'
  fi
}

if ! [[ "$NODE_ID" =~ ^[A-Za-z0-9._-]{1,64}$ ]]; then
  startup_error "[ERROR] C2 Edge node ID contains unsupported characters."
  exit 1
fi

hub_post() {
  # hub_post <path> <json_body> → HTTP response body
  local path="$1" body="$2"
  curl -fsS --max-time 8 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "$body" \
    "${HUB_URL}/api/c2edge${path}" 2>/dev/null || echo '{"error":"unreachable"}'
}

hub_get() {
  local path="$1"
  curl -s --max-time 8 \
    -H "Authorization: Bearer ${API_KEY}" \
    "${HUB_URL}/api/c2edge${path}" 2>/dev/null || echo '{"error":"unreachable"}'
}

edge_post() {
  # edge_post <full-path> <json_body> → call this Mac Mini's own api-server
  local path="$1" body="$2"
  curl -s --max-time 5 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "$body" \
    "${EDGE_API_URL}${path}" 2>/dev/null || echo '{"error":"local-unreachable"}'
}

sign_token() {
  # Lightweight HMAC-SHA256 delegation token (requires openssl)
  local payload="$1"
  local secret="${GP_JWT_SECRET:-fallback-rotate-me}"
  echo -n "$payload" | openssl dgst -sha256 -hmac "$secret" 2>/dev/null | awk '{print $2}'
}

# ── C2EH-CR: Hub Absence Protocol (GP-#2021) ─────────────────────────────────
check_hub_reachable() {
  local resp
  resp=$(curl -fsS --max-time 5 "${HUB_URL}/api/health" 2>/dev/null || echo "")
  if [[ -n "$resp" ]]; then
    HUB_LAST_SEEN=$(now_epoch)
    if [[ "$HUB_ABSENT" == true ]]; then
      log_ok "Hub back online — triggering resume attestation (C2ER-CR)"
      HUB_ABSENT=false
      trigger_resume_attestation
    fi
    return 0
  fi
  return 1
}

arm_hub_absence() {
  if [[ "$HUB_ABSENT" == false ]]; then
    HUB_ABSENT=true
    log_warn "Hub ABSENT — arming autonomous C2 Edge command (C2EH-CR)"
    local GAP_EVENT
    GAP_EVENT=$(python3 - "$NODE_ID" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" <<'PY'
import json, sys
print(json.dumps({"event": "hub_absent", "nodeId": sys.argv[1], "ts": sys.argv[2]}))
PY
    )
    append_capped_record "${GAP_DIR}/gap-events.jsonl" "$GAP_EVENT" "$MAX_PENDING_FILE_BYTES" "$GAP_DIR" ||
      log_error "Hub absence evidence could not be appended; spool capacity or file safety check failed."
    # Refresh delegation if we have one; request one if not
    if [[ "$DELEGATION_EXPIRES" -lt $(now_epoch) ]]; then
      request_delegation_from_state
    fi
  fi
}

heartbeat_loop() {
  local NOW RESP
  NOW=$(now_epoch)
  if check_hub_reachable; then
    # This is a legacy shared-API-key beacon, not a signed owner identity.
    RESP=$(hub_post "/heartbeat" \
      "{\"nodeId\":\"${NODE_ID}\",\"role\":\"C2_EDGE\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"piCount\":$(echo "${PI_NODES}" | tr ',' '\n' | grep -c .)}" \
      )
    if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
      log_info "Shared-key C2_EDGE heartbeat accepted by Hub; this is not signed owner identity."
    else
      log_warn "Hub reachable, but shared-key heartbeat was not confirmed; this is not signed owner identity."
    fi
  else
    local ELAPSED=$(( NOW - HUB_LAST_SEEN ))
    if [[ "$ELAPSED" -ge "$HUB_TIMEOUT_SEC" ]]; then
      arm_hub_absence
    else
      log_warn "Hub ping failed (${ELAPSED}s ago last seen; absent in $(( HUB_TIMEOUT_SEC - ELAPSED ))s)"
    fi
  fi
}

# ── C2ED-CR: Delegated Token Authority (GP-#2022) ────────────────────────────
request_delegation() {
  log_info "Requesting authority delegation from Hub (C2ED-CR)..."
  local NOW TTL_UNTIL
  NOW=$(now_epoch)
  TTL_UNTIL=$(( NOW + DELEGATION_TTL ))
  local RESP
  RESP=$(hub_post "/request-delegation" \
    "{\"nodeId\":\"${NODE_ID}\",\"scope\":\"${DELEGATION_SCOPE}\",\"ttlSec\":${DELEGATION_TTL}}")
  local TOKEN
  TOKEN=$(echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token',''))" 2>/dev/null || echo "")
  if [[ -n "$TOKEN" ]]; then
    DELEGATION_TOKEN="$TOKEN"
    DELEGATION_EXPIRES="$TTL_UNTIL"
    echo "$RESP" > "${STATE_DIR}/delegation.json"
    log_ok "Delegation token received (valid ${DELEGATION_TTL}s, C2ED-CR)"
  else
    # Hub unreachable — generate a self-signed emergency delegation
    # (valid only for log buffering and health collection, not key distribution)
    local PAYLOAD="${NODE_ID}:emergency:${NOW}:${TTL_UNTIL}"
    DELEGATION_TOKEN="EMERGENCY-$(sign_token "$PAYLOAD")"
    DELEGATION_EXPIRES="$TTL_UNTIL"
    log_warn "Hub unreachable — emergency delegation self-issued (C2ED-CR limited scope)"
    local EMERGENCY_EVENT
    EMERGENCY_EVENT=$(python3 - "$NODE_ID" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${DELEGATION_TOKEN:0:16}..." <<'PY'
import json, sys
print(json.dumps({"event": "emergency_delegation", "nodeId": sys.argv[1], "ts": sys.argv[2], "token": sys.argv[3]}))
PY
    )
    append_capped_record "${GAP_DIR}/gap-events.jsonl" "$EMERGENCY_EVENT" "$MAX_PENDING_FILE_BYTES" "$GAP_DIR" ||
      log_error "Emergency delegation evidence could not be appended; existing records were preserved."
  fi
}

request_delegation_from_state() {
  # Called when Hub comes back or when existing token is close to expiry
  if [[ "$DELEGATION_EXPIRES" -lt $(( $(now_epoch) + 300 )) ]]; then
    request_delegation
  fi
}

# ── C2ER-CR: Resume Attestation (GP-#2023) ───────────────────────────────────
trigger_resume_attestation() {
  log_info "Running resume attestation sweep (C2ER-CR)..."
  if [[ ! -f "${GAP_DIR}/gap-events.jsonl" ]]; then
    log_ok "No gap records — clean resume"
    return
  fi

  local EVENT_COUNT
  EVENT_COUNT=$(wc -l < "${GAP_DIR}/gap-events.jsonl" | tr -d ' ')
  local GAP_START GAP_END SEAL
  GAP_START=$(head -1 "${GAP_DIR}/gap-events.jsonl" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('ts','unknown'))" 2>/dev/null || echo "unknown")
  GAP_END=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  SEAL=$(cat "${GAP_DIR}/gap-events.jsonl" | sha256_stream | awk '{print $NF}')

  local PAYLOAD
  PAYLOAD=$(python3 -c "
import json, sys
events = []
with open('${GAP_DIR}/gap-events.jsonl') as f:
    for line in f:
        try: events.append(json.loads(line.strip()))
        except: pass
print(json.dumps({'nodeId':'${NODE_ID}','gapStart':'${GAP_START}','gapEnd':'${GAP_END}','eventCount':${EVENT_COUNT},'merkleRoot':'${SEAL}','events':events[:50]}))
" 2>/dev/null || echo "{\"nodeId\":\"${NODE_ID}\",\"error\":\"parse_failed\"}")

  local RESP
  RESP=$(hub_post "/gap-records" "$PAYLOAD")
  if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
    log_ok "Gap records uploaded (${EVENT_COUNT} events, C2ER-CR)"
    # Seal and archive gap record
    local ARCHIVE
    ARCHIVE="$(mktemp "${GAP_DIR}/sealed-gap.XXXXXX")" || {
      log_error "Could not allocate a unique sealed-gap path; retaining pending evidence."
      return
    }
    mv "$GAP_DIR/gap-events.jsonl" "$ARCHIVE"
  else
    log_warn "Gap record upload failed — will retry next cycle"
  fi
}

# ── C2EI-CR: Edge Inference Relay (GP-#2024) ─────────────────────────────────
register_inference_models() {
  # Report available Ollama models to Hub
  local MODELS_JSON
  MODELS_JSON=$(curl -s --max-time 5 http://localhost:11434/api/tags 2>/dev/null | \
    python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
    models=[{'name':m['name'],'size':m.get('size',0)} for m in d.get('models',[])]
    print(json.dumps({'nodeId':'${NODE_ID}','models':models,'ollamaUrl':'http://${NODE_ID}.local:11434'}))
except:
    print('{\"nodeId\":\"${NODE_ID}\",\"models\":[],\"error\":\"ollama_unreachable\"}')" 2>/dev/null)

  hub_post "/inference/register-model" "${MODELS_JSON:-{\"nodeId\":\"${NODE_ID}\",\"models\":[]}}" > /dev/null
  log_info "Inference models registered with Hub (C2EI-CR)"
}

# ── C2EL-CR: Edge Log Aggregation (GP-#2025) ─────────────────────────────────
flush_log_buffer() {
  local BUFFER_FILES
  # Always process the oldest bounded batch. A timestamp watermark can strand
  # files beyond the first 20 forever, so only successful requests remove files.
  BUFFER_FILES=$(find "$LOG_BUFFER_DIR" -maxdepth 1 -type f -name "*.jsonl" -print 2>/dev/null | sort | head -20)
  [[ -z "$BUFFER_FILES" ]] && return

  local PAYLOAD_FILE EVENT_COUNT
  PAYLOAD_FILE="$(mktemp "${STATE_DIR}/.flush.XXXXXXXX")" ||
    { log_error "Could not allocate a bounded temporary log-flush payload."; return 1; }
  chmod 600 "$PAYLOAD_FILE" || { rm -f "$PAYLOAD_FILE"; return 1; }
  EVENT_COUNT=$(python3 - "$BUFFER_FILES" "$NODE_ID" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$PAYLOAD_FILE" <<'PY'
import json, os, sys
paths = sys.argv[1].splitlines()
node_id, timestamp, output_path = sys.argv[2:]
events = []
input_bytes = 0
for path in paths:
    if os.path.islink(path) or not os.path.isfile(path):
        raise SystemExit("unsafe log-buffer file")
    if os.path.getsize(path) > 262144:
        raise SystemExit("oversized log-buffer file")
    with open(path, encoding="utf-8", errors="replace") as stream:
        for line in stream:
            line_bytes = len(line.encode("utf-8"))
            input_bytes += line_bytes
            if (line_bytes > 262144 or input_bytes > 5 * 1024 * 1024
                    or len(events) >= 10000):
                raise SystemExit("oversized log-buffer record")
            events.append(json.loads(line))
payload = json.dumps({
    "nodeId": node_id,
    "eventCount": len(events),
    "events": events,
    "ts": timestamp,
}).encode("utf-8")
if len(payload) > 32 * 1024 * 1024:
    raise SystemExit("oversized serialized log batch")
with open(output_path, "wb") as stream:
    stream.write(payload)
print(len(events))
PY
  ) || {
    rm -f "$PAYLOAD_FILE"
    log_error "C2 Edge log batch is malformed or unsafe; preserving the queued files."
    return 1
  }

  if [[ "$EVENT_COUNT" -gt 0 ]]; then
    log_info "Flushing ${EVENT_COUNT} buffered log events to Hub (C2EL-CR)..."
    local RESP
    RESP=$(curl -fsS --max-time 8 \
      -X POST \
      -H "Authorization: Bearer ${API_KEY}" \
      -H "Content-Type: application/json" \
      -d @"$PAYLOAD_FILE" \
      "${HUB_URL}/api/c2edge/log-relay/flush" 2>/dev/null || echo '{"error":"unreachable"}')
    rm -f "$PAYLOAD_FILE"
    if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
      log_ok "Log buffer flushed (${EVENT_COUNT} events, C2EL-CR)"
      # Remove flushed files
      while IFS= read -r FPATH; do
        [[ -n "$FPATH" ]] && rm -f "$FPATH"
      done <<< "$BUFFER_FILES"
    else
      log_warn "Log flush failed — keeping buffer for retry"
    fi
  else
    rm -f "$PAYLOAD_FILE"
  fi

}

ingest_pi_log() {
  # Called when a Pi POSTs logs to this Edge node's /api/log-agg/ingest
  # The log-agg route on this Mac Mini will write to log buffer dir
  # This function is also wired via the api-server route's edge-buffer hook
  local EVENT_JSON="$1"
  local BUFFER_FILE="${LOG_BUFFER_DIR}/buffer-$(date +%Y%m%d-%H).jsonl"
  append_capped_record "$BUFFER_FILE" "$EVENT_JSON" "$MAX_LOG_FILE_BYTES" "$LOG_BUFFER_DIR" ||
    { log_error "Pi log event refused; the C2 Edge buffer is full or unsafe."; return 1; }
}

# ── C2EF-CR: Fleet Health Broker (GP-#2028) ─────────────────────────────────
poll_pi_fleet_health() {
  [[ -z "$PI_NODES" ]] && return
  local HEALTH_REPORT="[]"

  IFS=',' read -ra PI_LIST <<< "$PI_NODES"
  for PI_IP in "${PI_LIST[@]}"; do
    PI_IP="${PI_IP// /}"
    local STATUS="unreachable" LAST_SEEN=""
    # Try Pi's health endpoint
    local PI_RESP
    PI_RESP=$(curl -s --max-time 3 "http://${PI_IP}:3000/api/health" 2>/dev/null || echo "")
    if [[ -n "$PI_RESP" ]]; then
      STATUS="healthy"
      LAST_SEEN=$(date -u +%Y-%m-%dT%H:%M:%SZ)
      PI_STATUS["$PI_IP"]=$(now_epoch)
    else
      # Check when last seen
      LAST_SEEN_EPOCH="${PI_STATUS[$PI_IP]:-0}"
      if [[ "$LAST_SEEN_EPOCH" -gt 0 ]]; then
        local ELAPSED=$(( $(now_epoch) - LAST_SEEN_EPOCH ))
        STATUS="offline (${ELAPSED}s)"
      fi
    fi

    HEALTH_REPORT=$(python3 -c "
import json
arr=json.loads('${HEALTH_REPORT}')
arr.append({'ip':'${PI_IP}','status':'${STATUS}','lastSeen':'${LAST_SEEN}'})
print(json.dumps(arr))" 2>/dev/null || echo "$HEALTH_REPORT")
  done

  # Report to Hub (C2EF)
  hub_post "/fleet/health-report" \
    "{\"nodeId\":\"${NODE_ID}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"fleet\":${HEALTH_REPORT}}" \
    > /dev/null
  log_info "Fleet health report submitted (C2EF-CR: $(echo "${PI_NODES}" | tr ',' '\n' | grep -c .) nodes)"
}

# ── C2EK-CR: Edge Key Vault (GP-#2026) ───────────────────────────────────────
refresh_key_grants() {
  log_info "Refreshing PQ key grants from Hub (C2EK-CR)..."
  [[ -z "$PI_NODES" ]] && return

  IFS=',' read -ra PI_LIST <<< "$PI_NODES"
  for PI_IP in "${PI_LIST[@]}"; do
    PI_IP="${PI_IP// /}"
    local RESP
    RESP=$(hub_post "/key-grant/request" \
      "{\"nodeId\":\"${NODE_ID}\",\"forPiIp\":\"${PI_IP}\",\"algorithm\":\"ML-KEM-768\",\"ttlSec\":3600}")
    if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('keyGrant') else 1)" 2>/dev/null; then
      # Store grant for Pi to pick up
      echo "$RESP" > "${KEY_GRANT_DIR}/key-grant-${PI_IP//\./-}.json"
      # Deliver to Pi if reachable
      local PI_GRANT
      PI_GRANT=$(cat "${KEY_GRANT_DIR}/key-grant-${PI_IP//\./-}.json")
      curl -s --max-time 5 \
        -X POST \
        -H "Authorization: Bearer ${API_KEY}" \
        -H "Content-Type: application/json" \
        -d "$PI_GRANT" \
        "http://${PI_IP}:3000/api/keys/edge-grant" &>/dev/null || true
    fi
  done
}

# ── C2EN-CR: Edge Network Governance (GP-#2027) ──────────────────────────────
record_network_session() {
  # Called when WireGuard sessions change
  if ! command -v wg &>/dev/null; then return; fi
  local WG_DUMP
  WG_DUMP=$(wg show all dump 2>/dev/null || echo "")
  [[ -z "$WG_DUMP" ]] && return

  local SESSION_HASH
  SESSION_HASH=$(printf '%s' "$WG_DUMP" | sha256_stream | awk '{print $NF}')
  local LAST_HASH
  LAST_HASH=$(cat "${STATE_DIR}/.wg-session-hash" 2>/dev/null || echo "")

  if [[ "$SESSION_HASH" != "$LAST_HASH" ]]; then
    log_info "WireGuard topology changed — recording session CRTA (C2EN-CR)"
    hub_post "/network/session-receipt" \
      "{\"nodeId\":\"${NODE_ID}\",\"sessionHash\":\"${SESSION_HASH}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"algorithm\":\"ML-KEM-768\"}" \
      > /dev/null
    echo "$SESSION_HASH" > "${STATE_DIR}/.wg-session-hash"
  fi
}

# ── C2EV-CR: Edge VeriGate Anchor (GP-#2029) ─────────────────────────────────
submit_verigate_anchor() {
  # Periodically submit an Edge attestation to Hub for countersigning
  local PAYLOAD CHAIN_HASH RECEIPT_JSON
  PAYLOAD="${NODE_ID}:$(now_epoch):${HUB_ABSENT}:${DELEGATION_TOKEN:0:8}"
  CHAIN_HASH=$(printf '%s' "$PAYLOAD" | sha256_stream | awk '{print $NF}')

  RECEIPT_JSON="{
    \"nodeId\": \"${NODE_ID}\",
    \"role\": \"C2_EDGE\",
    \"hubAbsent\": ${HUB_ABSENT},
    \"chainHash\": \"${CHAIN_HASH}\",
    \"delegationActive\": $([ "$DELEGATION_EXPIRES" -gt $(now_epoch) ] && echo true || echo false),
    \"ts\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"
  }"

  local RESP
  RESP=$(hub_post "/verigate/anchor" "$RECEIPT_JSON")
  if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('countersigned') else 1)" 2>/dev/null; then
    local CSIG
    CSIG=$(echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('hubSig','')[:16])" 2>/dev/null)
    log_ok "VeriGate anchor countersigned by Hub (C2EV-CR) sig: ${CSIG}…"
  elif [[ "$HUB_ABSENT" == true ]]; then
    # In Hub-absent mode: self-anchor with delegation token as authority
    local SELF_SIG
    SELF_SIG=$(sign_token "${CHAIN_HASH}:${DELEGATION_TOKEN}")
    # Pending anchors are integrity-relevant; stop accepting at the cap rather
    # than truncating or overwriting an unacknowledged record.
    append_capped_record "${GAP_DIR}/pending-anchors.jsonl" \
      "{\"anchor\":${RECEIPT_JSON},\"selfSig\":\"${SELF_SIG}\",\"pendingHubCountersign\":true}" \
      "$MAX_PENDING_FILE_BYTES" "$GAP_DIR" ||
      log_error "Pending VeriGate anchor was not queued because its evidence spool is full or unsafe."
    log_warn "Hub absent — VeriGate anchor self-signed, queued for countersign on Hub return (C2EV-CR)"
  fi
}

# ── Startup ───────────────────────────────────────────────────────────────────
startup() {
  log_info "═══════════════════════════════════════════════════════"
  log_info "  GP FAM-C2E Daemon v${DAEMON_VERSION} — C2 Edge Sovereignty Suite"
  log_info "  Node: ${NODE_ID}  Hub: ${HUB_URL}"
  log_info "═══════════════════════════════════════════════════════"
  if [[ -n "$PI_NODES" ]]; then
    log_warn "Pi log-push sender is not installed/configured or verified by this Mac daemon; listed Pi nodes alone do not establish sender status."
  else
    log_warn "Pi log-push status: not configured (GP_PI_NODES is empty); no Pi sender has been verified."
  fi

  # Initial hub check
  if check_hub_reachable; then
    log_ok "Hub online — requesting delegation (C2ED-CR)"
    request_delegation
    register_inference_models
  else
    log_warn "Hub not reachable at startup — arming Hub absence protocol"
    HUB_LAST_SEEN=0
    arm_hub_absence
  fi

  # Run ARCS self-cert on startup
  if command -v bash &>/dev/null && [[ -f "$(dirname "$0")/certify-c2edge.sh" ]]; then
    bash "$(dirname "$0")/certify-c2edge.sh" --skip-upload > /tmp/gp-c2edge/arcs-startup.log 2>&1 && \
      log_ok "ARCS self-cert passed (C2EA-CR)" || \
      log_warn "ARCS self-cert warnings — check /tmp/gp-c2edge/arcs-startup.log"
  fi
}

# ── Main Event Loop ───────────────────────────────────────────────────────────
main() {
  touch "${STATE_DIR}/.last-flush" "${STATE_DIR}/.wg-session-hash" 2>/dev/null || true
  startup

  # Stagger timers
  local LAST_HEARTBEAT=0 LAST_LOG_FLUSH=0 LAST_FLEET_POLL=0
  local LAST_KEY_REFRESH=0 LAST_VERIGATE=0 LAST_NET_CHECK=0

  while true; do
    local NOW
    NOW=$(now_epoch)

    # C2EH: Heartbeat (every 30s)
    if (( NOW - LAST_HEARTBEAT >= HEARTBEAT_INTERVAL )); then
      heartbeat_loop
      LAST_HEARTBEAT=$NOW
    fi

    # C2EL: Log flush (every 60s, only when Hub reachable)
    if (( NOW - LAST_LOG_FLUSH >= LOG_FLUSH_INTERVAL )) && [[ "$HUB_ABSENT" == false ]]; then
      flush_log_buffer
      LAST_LOG_FLUSH=$NOW
    fi

    # C2EF: Fleet health poll (every 45s)
    if (( NOW - LAST_FLEET_POLL >= FLEET_POLL_INTERVAL )); then
      poll_pi_fleet_health
      LAST_FLEET_POLL=$NOW
    fi

    # C2EK: Key grant refresh (every hour, only when Hub reachable)
    if (( NOW - LAST_KEY_REFRESH >= KEY_GRANT_INTERVAL )) && [[ "$HUB_ABSENT" == false ]]; then
      refresh_key_grants
      LAST_KEY_REFRESH=$NOW
    fi

    # C2EV: VeriGate anchor (every 5 minutes)
    if (( NOW - LAST_VERIGATE >= 300 )); then
      submit_verigate_anchor
      LAST_VERIGATE=$NOW
    fi

    # C2EN: Network session check (every 2 minutes)
    if (( NOW - LAST_NET_CHECK >= 120 )); then
      record_network_session
      LAST_NET_CHECK=$NOW
    fi

    # C2ED: Refresh delegation token before it expires
    if [[ "$HUB_ABSENT" == false ]]; then
      request_delegation_from_state
    fi

    sleep 5
  done
}

# Trap SIGTERM for clean shutdown
trap 'log_info "c2edge-daemon shutting down"; exit 0' SIGTERM SIGINT

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main
fi
