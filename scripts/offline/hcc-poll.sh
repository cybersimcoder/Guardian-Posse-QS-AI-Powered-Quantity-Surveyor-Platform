#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# hcc-poll.sh — Pi-side Hub Cluster Command polling daemon  (HCCD · GP-#2948)
# Guardian Posse, LLC
#
# Runs on each Pi node enrolled in the Guardian Posse fleet.  Polls the Hub
# every POLL_INTERVAL seconds for queued commands, executes them, and posts an
# acknowledgment (HCCE) back to the Hub so Fleet Live shows the result.
#
# Authentication: time-windowed HMAC-SHA256 using each node's unique
# NODE_ARC_SECRET — the same secret written to .env.offline during ARCS
# enrollment.  Matches the Hub's verifyPiHmac() logic: canonical string is
#   "hcc:<nodeId>:<floor(epoch / 300)>"
# The Hub accepts the current and previous 5-min window (2-window tolerance).
#
# Usage:
#   ./hcc-poll.sh                      # reads .env.offline from $HOME
#   ENV_FILE=/path/.env ./hcc-poll.sh  # custom env file
#   POLL_INTERVAL=30 ./hcc-poll.sh     # poll every 30s (default 60)
#
# Required env vars (read from ENV_FILE):
#   NODE_ARC_SECRET   Per-node HMAC secret registered in Hub's fleet DB
#   KOJIE_NODE_ID     Stable node identifier  (e.g. myrpi-hub)
#   HUB_URL           Base URL of the Guardian Posse Hub API (no trailing /)
#                     e.g. https://hub.example.com/api-server
#
# Optional:
#   POLL_INTERVAL     Seconds between polls                    (default: 60)
#   LOG_FILE          Path to log file                         (default: stderr)
#
# To run as a persistent daemon on Raspberry Pi OS (systemd):
#   sudo cp hcc-poll.sh /usr/local/bin/hcc-poll
#   sudo chmod +x /usr/local/bin/hcc-poll
#   # then create /etc/systemd/system/hcc-poll.service (see bottom of file)
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────

ENV_FILE="${ENV_FILE:-${HOME}/.env.offline}"
POLL_INTERVAL="${POLL_INTERVAL:-60}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ── Logging ───────────────────────────────────────────────────────────────────

log()  { echo "[hcc-poll] $(date -u +%H:%M:%SZ) $*" >&2; }
ok()   { echo "[hcc-poll] ✓ $*" >&2; }
warn() { echo "[hcc-poll] ⚠ $*" >&2; }
err()  { echo "[hcc-poll] ✗ $*" >&2; }

# ── Load .env.offline ─────────────────────────────────────────────────────────

if [[ -f "$ENV_FILE" ]]; then
  while IFS= read -r _line; do
    [[ "$_line" =~ ^#   ]] && continue
    [[ -z "$_line"       ]] && continue
    _key="${_line%%=*}"
    _val="${_line#*=}"
    _val="${_val%\"}"   # strip trailing quote
    _val="${_val#\"}"   # strip leading quote
    export "${_key}"="${_val}"
  done < "$ENV_FILE"
else
  warn "ENV_FILE not found: $ENV_FILE"
fi

NODE_ARC_SECRET="${NODE_ARC_SECRET:-}"
KOJIE_NODE_ID="${KOJIE_NODE_ID:-}"
HUB_URL="${HUB_URL:-}"

# ── Validate ──────────────────────────────────────────────────────────────────

_missing=()
[[ -z "$NODE_ARC_SECRET" ]] && _missing+=("NODE_ARC_SECRET")
[[ -z "$KOJIE_NODE_ID"   ]] && _missing+=("KOJIE_NODE_ID")
[[ -z "$HUB_URL"         ]] && _missing+=("HUB_URL")

if [[ ${#_missing[@]} -gt 0 ]]; then
  err "Missing required env vars: ${_missing[*]}"
  err "Set them in $ENV_FILE and retry"
  err "NODE_ARC_SECRET and KOJIE_NODE_ID are written by install-mac-hub.sh (ARCS enrollment)"
  err "HUB_URL must be added manually, e.g.: HUB_URL=https://your-hub.replit.app/api-server"
  exit 1
fi

# Strip trailing slash from HUB_URL for clean concatenation
HUB_URL="${HUB_URL%/}"

# ── HMAC helper  (HCCD) ───────────────────────────────────────────────────────
# Matches Hub's verifyPiHmac(): canonical = "hcc:<nodeId>:<floor(now/300)>"

compute_hmac() {
  local node_id="$1" secret="$2"
  local window_id
  window_id=$(( $(date +%s) / 300 ))
  printf '%s' "hcc:${node_id}:${window_id}" \
    | openssl dgst -sha256 -hmac "$secret" 2>/dev/null \
    | sed 's/^.* //'
}

# ── Acknowledge a command back to the Hub  (HCCE) ─────────────────────────────

ack_command() {
  local cmd_id="$1" status="$2" msg="$3" hmac="$4"
  # Escape double-quotes in msg to avoid broken JSON
  msg="${msg//\"/\'}"
  curl -sf -X POST "${HUB_URL}/hcc/command-ack" \
    -H "Content-Type: application/json" \
    --max-time 10 \
    -d "{\"commandId\":\"${cmd_id}\",\"nodeId\":\"${KOJIE_NODE_ID}\",\"hmac\":\"${hmac}\",\"status\":\"${status}\",\"result\":{\"message\":\"${msg}\"}}" \
    >/dev/null 2>&1 \
    && log "ACK ${cmd_id} → ${status}" \
    || warn "ACK failed for ${cmd_id} (Hub unreachable?)"
}

# ── Push an alert to the Hub  (HCCG) ─────────────────────────────────────────

push_alert() {
  local severity="$1" message="$2" source="${3:-hcc-poll}"
  local hmac
  hmac="$(compute_hmac "$KOJIE_NODE_ID" "$NODE_ARC_SECRET")"
  curl -sf -X POST "${HUB_URL}/hcc/alert" \
    -H "Content-Type: application/json" \
    --max-time 10 \
    -d "{\"nodeId\":\"${KOJIE_NODE_ID}\",\"hmac\":\"${hmac}\",\"severity\":\"${severity}\",\"source\":\"${source}\",\"message\":\"${message}\"}" \
    >/dev/null 2>&1 || true
}

# ── Command executors ─────────────────────────────────────────────────────────

exec_ping() {
  echo "pong from ${KOJIE_NODE_ID} at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
}

exec_status() {
  local uptime_str
  uptime_str="$(uptime 2>/dev/null || echo 'unknown')"
  echo "node=${KOJIE_NODE_ID} | $(uname -srm 2>/dev/null) | uptime: ${uptime_str}"
}

exec_recertify() {
  local certify_script="${SCRIPT_DIR}/certify-pi-node.sh"
  if [[ -x "$certify_script" ]]; then
    if "$certify_script" >/tmp/hcc-recertify-"${KOJIE_NODE_ID}".log 2>&1; then
      echo "recertify: success"
    else
      warn "recertify: script exited non-zero — check /tmp/hcc-recertify-${KOJIE_NODE_ID}.log"
      return 1
    fi
  else
    warn "recertify: certify-pi-node.sh not found at $certify_script"
    return 1
  fi
}

exec_restart() {
  echo "restart: acknowledged — will restart hcc-poll after ACK"
  # Actual restart happens in execute_command after ack is sent
}

exec_update() {
  # Bundle update not yet implemented — push an advisory alert
  push_alert "warn" "update command received but bundle pull not yet wired on ${KOJIE_NODE_ID}" "hcc-update"
  echo "update: not implemented on this node"
  return 1
}

# ── Dispatch a single command ─────────────────────────────────────────────────

execute_command() {
  local cmd_id="$1" cmd_type="$2" hmac="$3"
  local result_msg result_status="done" do_restart=0

  log "Executing: ${cmd_type} (id=${cmd_id})"

  case "$cmd_type" in
    ping)
      result_msg="$(exec_ping)" ;;
    status)
      result_msg="$(exec_status)" ;;
    recertify)
      if result_msg="$(exec_recertify 2>&1)"; then
        :
      else
        result_status="failed"
      fi
      ;;
    restart)
      result_msg="$(exec_restart)"
      do_restart=1
      ;;
    update)
      if result_msg="$(exec_update 2>&1)"; then
        :
      else
        result_status="failed"
      fi
      ;;
    *)
      result_msg="unknown command: ${cmd_type}"
      result_status="failed"
      warn "Unrecognised command type: $cmd_type"
      ;;
  esac

  ack_command "$cmd_id" "$result_status" "$result_msg" "$hmac"

  # Restart AFTER ack so the Hub receives confirmation before we go down
  if [[ "$do_restart" -eq 1 ]]; then
    log "Restarting hcc-poll as requested by Hub command"
    exec "$0"
  fi
}

# ── JSON command extraction (works with or without jq) ───────────────────────
# Extracts (id, command_type) pairs from the Hub's /hcc/commands JSON response.
# Response shape: {"ok":true,"commands":[{"id":"...","command_type":"..."},...]}

parse_commands() {
  local json="$1"

  if command -v jq >/dev/null 2>&1; then
    # jq available — structured parse
    echo "$json" | jq -r '.commands[]? | "\(.id)\t\(.command_type)"' 2>/dev/null || true
  else
    # Fallback: grep each object out of the array (works for flat object arrays)
    # Extract each {...} block then pull id and command_type
    echo "$json" | grep -oE '\{[^{}]+\}' | while IFS= read -r obj; do
      local id ct
      id="$(echo "$obj" | grep -oE '"id":"[^"]+"' | head -1 | cut -d'"' -f4)"
      ct="$(echo "$obj" | grep -oE '"command_type":"[^"]+"' | head -1 | cut -d'"' -f4)"
      [[ -n "$id" && -n "$ct" ]] && printf '%s\t%s\n' "$id" "$ct"
    done
  fi
}

# ── Main polling loop ─────────────────────────────────────────────────────────

main() {
  log "Starting — node=${KOJIE_NODE_ID} hub=${HUB_URL} interval=${POLL_INTERVAL}s"
  log "Authenticated via time-windowed HMAC-SHA256 (NODE_ARC_SECRET)"

  local consecutive_errors=0

  while true; do
    local hmac response

    # Compute fresh HMAC each iteration (window rolls every 5 min)
    hmac="$(compute_hmac "$KOJIE_NODE_ID" "$NODE_ARC_SECRET")"

    response="$(curl -sf \
      "${HUB_URL}/hcc/commands?nodeId=${KOJIE_NODE_ID}&hmac=${hmac}" \
      -H "Accept: application/json" \
      --max-time 15 \
      2>/dev/null || echo '{}')"

    if echo "$response" | grep -q '"ok":true'; then
      consecutive_errors=0
      local cmd_count=0

      # Parse and execute each command
      while IFS=$'\t' read -r cmd_id cmd_type; do
        [[ -z "$cmd_id" || -z "$cmd_type" ]] && continue
        (( cmd_count++ )) || true
        execute_command "$cmd_id" "$cmd_type" "$hmac"
      done < <(parse_commands "$response")

      [[ "$cmd_count" -eq 0 ]] && log "Poll OK — no pending commands"

    elif echo "$response" | grep -q '"error":"node not enrolled"'; then
      err "Node not enrolled in Hub fleet DB — re-run install-mac-hub.sh or ARCS enrollment"
      push_alert "critical" "hcc-poll: node ${KOJIE_NODE_ID} not enrolled — re-run ARCS enrollment" "hcc-poll"
      sleep 300  # back off for 5 min before retrying
      continue

    elif echo "$response" | grep -q '"error":"invalid HMAC"'; then
      err "HMAC mismatch — NODE_ARC_SECRET may differ from the Hub's record"
      push_alert "critical" "hcc-poll: HMAC rejected for ${KOJIE_NODE_ID} — secrets may be out of sync" "hcc-poll"
      sleep 300
      continue

    else
      (( consecutive_errors++ )) || true
      warn "Poll failed (response: ${response:0:80}…) — consecutive errors: ${consecutive_errors}"

      # After 5 consecutive failures, push a critical alert
      if [[ "$consecutive_errors" -eq 5 ]]; then
        push_alert "critical" "hcc-poll: ${KOJIE_NODE_ID} cannot reach Hub after 5 attempts" "hcc-poll"
      fi
    fi

    sleep "$POLL_INTERVAL"
  done
}

main "$@"

# ─────────────────────────────────────────────────────────────────────────────
# Systemd unit file (save as /etc/systemd/system/hcc-poll.service on Pi OS):
#
# [Unit]
# Description=Guardian Posse Hub Cluster Command Polling Daemon (HCCD)
# After=network-online.target
# Wants=network-online.target
#
# [Service]
# Type=simple
# User=pi
# EnvironmentFile=/home/pi/.env.offline
# ExecStart=/usr/local/bin/hcc-poll
# Restart=always
# RestartSec=30
# StandardOutput=journal
# StandardError=journal
#
# [Install]
# WantedBy=multi-user.target
#
# Enable with:
#   sudo systemctl daemon-reload
#   sudo systemctl enable --now hcc-poll
# ─────────────────────────────────────────────────────────────────────────────
