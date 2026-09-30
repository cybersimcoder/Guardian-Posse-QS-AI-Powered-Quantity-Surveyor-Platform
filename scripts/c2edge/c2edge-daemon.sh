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
if [[ "${GP_C2E_ENV_FILE+x}" ]]; then
  if [[ -z "$GP_C2E_ENV_FILE" || -L "$GP_C2E_ENV_FILE" || ! -f "$GP_C2E_ENV_FILE" || ! -r "$GP_C2E_ENV_FILE" ]]; then
    echo "[ERROR] GP_C2E_ENV_FILE is configured but missing, unreadable, or symlinked; refusing to start with defaults." >&2
    exit 1
  fi
  # Owner-only config written by install-c2edge.sh; credentials never belong
  # in the launchd plist or daemon log.
  # shellcheck disable=SC1090
  source "$GP_C2E_ENV_FILE"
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
mkdir -p "$(dirname "$LOG_FILE")" "$LOG_BUFFER_DIR" "$STATE_DIR" "$GAP_DIR" "$KEY_GRANT_DIR"

log() {
  local MESSAGE="[$(date -u +%H:%M:%S)] $*"
  if [[ "${GP_C2E_LAUNCHD_LOGGING:-false}" == true ]]; then
    echo "$MESSAGE"
  else
    echo "$MESSAGE" | tee -a "$LOG_FILE"
  fi
}
log_info()  { log "[INFO]  $*"; }
log_warn()  { log "[WARN]  $*"; }
log_error() { log "[ERROR] $*"; }
log_ok()    { log "[OK]    $*"; }

# ── Utilities ─────────────────────────────────────────────────────────────────
now_epoch() { date +%s; }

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
    echo "{\"event\":\"hub_absent\",\"nodeId\":\"${NODE_ID}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}" \
      >> "${GAP_DIR}/gap-events.jsonl"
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
    echo "{\"event\":\"emergency_delegation\",\"nodeId\":\"${NODE_ID}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"token\":\"${DELEGATION_TOKEN:0:16}...\"}" \
      >> "${GAP_DIR}/gap-events.jsonl"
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
  SEAL=$(cat "${GAP_DIR}/gap-events.jsonl" | sha256sum | awk '{print $1}')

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
    mv "${GAP_DIR}/gap-events.jsonl" "${GAP_DIR}/sealed-gap-${GAP_END//:/-}.jsonl"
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
  BUFFER_FILES=$(find "$LOG_BUFFER_DIR" -name "*.jsonl" -newer "${STATE_DIR}/.last-flush" 2>/dev/null | head -20)
  [[ -z "$BUFFER_FILES" ]] && return

  local EVENTS_JSON="[]" EVENT_COUNT=0
  while IFS= read -r FPATH; do
    while IFS= read -r LINE; do
      EVENTS_JSON=$(python3 -c "
import json,sys
try:
    arr=json.loads('${EVENTS_JSON}')
    e=json.loads(sys.stdin.read())
    arr.append(e)
    print(json.dumps(arr))
except:
    print('${EVENTS_JSON}')" <<< "$LINE" 2>/dev/null || echo "$EVENTS_JSON")
      ((EVENT_COUNT++))
    done < "$FPATH"
  done <<< "$BUFFER_FILES"

  if [[ "$EVENT_COUNT" -gt 0 ]]; then
    log_info "Flushing ${EVENT_COUNT} buffered log events to Hub (C2EL-CR)..."
    local RESP
    RESP=$(hub_post "/log-relay/flush" \
      "{\"nodeId\":\"${NODE_ID}\",\"eventCount\":${EVENT_COUNT},\"events\":${EVENTS_JSON},\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}")
    if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
      log_ok "Log buffer flushed (${EVENT_COUNT} events, C2EL-CR)"
      # Remove flushed files
      echo "$BUFFER_FILES" | xargs rm -f 2>/dev/null || true
    else
      log_warn "Log flush failed — keeping buffer for retry"
    fi
  fi

  touch "${STATE_DIR}/.last-flush" 2>/dev/null || true
}

ingest_pi_log() {
  # Called when a Pi POSTs logs to this Edge node's /api/log-agg/ingest
  # The log-agg route on this Mac Mini will write to log buffer dir
  # This function is also wired via the api-server route's edge-buffer hook
  local EVENT_JSON="$1"
  local BUFFER_FILE="${LOG_BUFFER_DIR}/buffer-$(date +%Y%m%d-%H).jsonl"
  echo "$EVENT_JSON" >> "$BUFFER_FILE"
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
  SESSION_HASH=$(echo "$WG_DUMP" | sha256sum | awk '{print $1}')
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
  CHAIN_HASH=$(echo "$PAYLOAD" | sha256sum | awk '{print $1}')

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
    echo "{\"anchor\":${RECEIPT_JSON},\"selfSig\":\"${SELF_SIG}\",\"pendingHubCountersign\":true}" \
      >> "${GAP_DIR}/pending-anchors.jsonl"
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
