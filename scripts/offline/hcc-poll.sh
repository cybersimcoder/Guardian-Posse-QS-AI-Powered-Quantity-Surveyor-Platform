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
# NODE_ARC_SECRET — a legacy shared-bearer credential, not a node-signed
# identity. It is written to .env.offline during ARCS enrollment and matches
# the Hub's verifyPiHmac() logic: canonical string is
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
#   ACK_SEQUENCE_FILE Durable monotonic ACK sequence counter
#                     (default: ~/.local/state/hcc-poll/ack-sequence)
#   COMMAND_JOURNAL_DIR Durable at-most-once execution/ACK journal
#                     (default: ~/.local/state/hcc-poll/commands)
#   ACK_RETRY_INTERVAL Seconds between failed ACK/poll recovery attempts
#                     (default: 5)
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
ACK_SEQUENCE_FILE="${ACK_SEQUENCE_FILE:-${HOME}/.local/state/hcc-poll/ack-sequence}"
COMMAND_JOURNAL_DIR="${COMMAND_JOURNAL_DIR:-${HOME}/.local/state/hcc-poll/commands}"
ACK_RETRY_INTERVAL="${ACK_RETRY_INTERVAL:-5}"

# ── Logging ───────────────────────────────────────────────────────────────────

log()  { echo "[hcc-poll] $(date -u +%H:%M:%SZ) $*" >&2; }
ok()   { echo "[hcc-poll] ✓ $*" >&2; }
warn() { echo "[hcc-poll] ⚠ $*" >&2; }
err()  { echo "[hcc-poll] ✗ $*" >&2; }

if [[ ! "$ACK_RETRY_INTERVAL" =~ ^[1-9][0-9]{0,2}$ ]]; then
  warn "Invalid ACK_RETRY_INTERVAL; using 5 seconds"
  ACK_RETRY_INTERVAL=5
elif (( ACK_RETRY_INTERVAL > 60 )); then
  warn "ACK_RETRY_INTERVAL capped at 60 seconds"
  ACK_RETRY_INTERVAL=60
fi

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

if ! command -v jq >/dev/null 2>&1; then
  err "jq is required to canonicalize and sign command acknowledgments"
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

# ── Durable command journal and ACK recovery  (HCCE) ─────────────────────────

command_journal_path() {
  local cmd_id="$1" digest
  digest="$(printf '%s' "$cmd_id" | sha256sum | awk '{print $1}')" || return 1
  printf '%s/%s.json' "$COMMAND_JOURNAL_DIR" "$digest"
}

write_journal() {
  local path="$1" content="$2" tmp="${1}.tmp.$$"
  umask 077
  if ! mkdir -p "$COMMAND_JOURNAL_DIR" "$(dirname "$ACK_SEQUENCE_FILE")" 2>/dev/null; then
    warn "Cannot create durable command journal directories; command execution withheld"
    return 1
  fi
  chmod 700 "$COMMAND_JOURNAL_DIR" 2>/dev/null || true
  if ! printf '%s\n' "$content" > "$tmp"; then
    rm -f "$tmp" 2>/dev/null || true
    warn "Command journal is not writable; command execution/ACK withheld"
    return 1
  fi
  if ! mv -f "$tmp" "$path"; then
    rm -f "$tmp" 2>/dev/null || true
    warn "Could not commit durable command journal $path"
    return 1
  fi
}

write_started_record() {
  local cmd_id="$1" cmd_type="$2" challenge="$3" path record
  path="$(command_journal_path "$cmd_id")" || return 1
  record="$(jq -cn \
    --arg commandId "$cmd_id" \
    --arg nodeId "$KOJIE_NODE_ID" \
    --arg commandType "$cmd_type" \
    --arg challenge "$challenge" \
    '{phase:"started",commandId:$commandId,nodeId:$nodeId,commandType:$commandType,challenge:$challenge,restart_issued:false}')" || return 1
  write_journal "$path" "$record"
}

write_result_record() {
  local cmd_id="$1" cmd_type="$2" challenge="$3" status="$4" msg="$5" path result record
  path="$(command_journal_path "$cmd_id")" || return 1
  result="$(jq -cn --arg message "$msg" '{message:$message}')" || return 1
  record="$(jq -cn \
    --arg commandId "$cmd_id" \
    --arg nodeId "$KOJIE_NODE_ID" \
    --arg commandType "$cmd_type" \
    --arg challenge "$challenge" \
    --arg status "$status" \
    --argjson result "$result" \
    '{phase:"result_ready",commandId:$commandId,nodeId:$nodeId,commandType:$commandType,challenge:$challenge,status:$status,result:$result,restart_issued:false}')" || return 1
  write_journal "$path" "$record"
}

next_ack_sequence() {
  local previous_sequence=0 sequence_tmp
  if [[ -f "$ACK_SEQUENCE_FILE" ]]; then
    if ! previous_sequence="$(cat "$ACK_SEQUENCE_FILE" 2>/dev/null)"; then
      err "Cannot read durable ACK sequence $ACK_SEQUENCE_FILE"
      return 1
    fi
  fi
  if [[ ! "$previous_sequence" =~ ^[0-9]{1,16}$ ]]; then
    err "Invalid durable ACK sequence in $ACK_SEQUENCE_FILE"
    return 1
  fi
  previous_sequence=$((10#$previous_sequence))
  if (( previous_sequence >= 9007199254740990 )); then
    err "Durable ACK sequence is exhausted"
    return 1
  fi
  ACK_NEXT_SEQUENCE=$((previous_sequence + 1))
  sequence_tmp="${ACK_SEQUENCE_FILE}.tmp.$$"
  if ! printf '%s\n' "$ACK_NEXT_SEQUENCE" > "$sequence_tmp" \
      || ! mv -f "$sequence_tmp" "$ACK_SEQUENCE_FILE"; then
    rm -f "$sequence_tmp" 2>/dev/null || true
    err "Could not persist durable ACK sequence; ACK withheld"
    return 1
  fi
}

write_ack_record() {
  local path="$1" cmd_id="$2" cmd_type="$3" status="$4" challenge="$5" result="$6"
  local sequence timestamp ack canonical signature body record
  next_ack_sequence || return 1
  sequence="$ACK_NEXT_SEQUENCE"
  timestamp="$(date +%s%3N)"
  if [[ ! "$timestamp" =~ ^[0-9]+$ ]]; then
    err "System date did not provide an epoch-millisecond timestamp"
    return 1
  fi
  ack="$(jq -cnS \
    --arg commandId "$cmd_id" \
    --arg nodeId "$KOJIE_NODE_ID" \
    --arg status "$status" \
    --arg challenge "$challenge" \
    --argjson sequence "$sequence" \
    --argjson timestamp "$timestamp" \
    --argjson result "$result" \
    '{version:1,commandId:$commandId,nodeId:$nodeId,status:$status,sequence:$sequence,timestamp:$timestamp,challenge:$challenge,result:$result}')" || return 1
  canonical="hcc:ack:v1:${ack}"
  signature="$(printf '%s' "$canonical" \
    | openssl dgst -sha256 -hmac "$NODE_ARC_SECRET" 2>/dev/null \
    | sed 's/^.* //')" || return 1
  if [[ ! "$signature" =~ ^[a-fA-F0-9]{64}$ ]]; then
    err "Could not compute signed ACK HMAC"
    return 1
  fi
  body="$(jq -cnS --argjson ack "$ack" --arg hmac "$signature" '$ack + {hmac:$hmac}')" || return 1
  record="$(jq -cn \
    --arg commandId "$cmd_id" \
    --arg nodeId "$KOJIE_NODE_ID" \
    --arg commandType "$cmd_type" \
    --arg challenge "$challenge" \
    --arg status "$status" \
    --argjson result "$result" \
    --argjson body "$body" \
    '{phase:"ack_pending",commandId:$commandId,nodeId:$nodeId,commandType:$commandType,challenge:$challenge,status:$status,result:$result,body:$body,restart_issued:false}')" || return 1
  write_journal "$path" "$record"
}

mark_restart_issued() {
  local path="$1" issued record
  issued="$(jq -r '.restart_issued // false' "$path" 2>/dev/null)" || return 1
  if [[ "$issued" == "true" ]]; then
    warn "Restart already durably issued for $(jq -r '.commandId' "$path")"
    return 1
  fi
  record="$(jq -c '.phase="acked" | .restart_issued=true' "$path" 2>/dev/null)" || return 1
  write_journal "$path" "$record"
}

post_ack_record() {
  local path="$1" body cmd_id status cmd_type attempt
  body="$(jq -c '.body' "$path" 2>/dev/null)" || return 1
  cmd_id="$(jq -r '.commandId' "$path" 2>/dev/null)" || return 1
  status="$(jq -r '.status' "$path" 2>/dev/null)" || return 1
  cmd_type="$(jq -r '.commandType' "$path" 2>/dev/null)" || return 1

  for attempt in 1 2 3; do
    if curl -sf -X POST "${HUB_URL}/hcc/command-ack" \
      -H "Content-Type: application/json" \
      --max-time 10 \
      -d "$body" >/dev/null 2>&1; then
      log "Signed ACK ${cmd_id} → ${status} (durable journal retained until confirmed)"
      if [[ "$cmd_type" == "restart" ]]; then
        if ! mark_restart_issued "$path"; then
          warn "ACK accepted, but restart withheld because its at-most-once marker could not be persisted"
          return 1
        fi
        log "Restarting hcc-poll once after accepted ACK"
        exec "$0"
      fi
      if ! rm -f "$path" 2>/dev/null; then
        warn "ACK accepted; journal cleanup unavailable, exact ACK will be retried idempotently"
      fi
      return 0
    fi
    sleep 1
  done
  warn "Signed ACK failed for ${cmd_id}; durable ACK retained for recovery"
  return 1
}

ack_command() {
  local cmd_id="$1" status="$2" msg="$3" challenge="$4"
  local path phase stored_challenge stored_status stored_result cmd_type result
  path="$(command_journal_path "$cmd_id")" || return 1
  if [[ -f "$path" ]]; then
    phase="$(jq -r '.phase // empty' "$path" 2>/dev/null)" || return 1
    if [[ "$phase" == "acked" ]]; then
      return 0
    fi
    cmd_type="$(jq -r '.commandType // empty' "$path" 2>/dev/null)" || return 1
    stored_challenge="$(jq -r '.challenge // empty' "$path" 2>/dev/null)" || return 1
    if [[ "$phase" == "ack_pending" || "$phase" == "result_ready" ]]; then
      stored_status="$(jq -r '.status' "$path" 2>/dev/null)" || return 1
      stored_result="$(jq -c '.result' "$path" 2>/dev/null)" || return 1
      status="$stored_status"
      result="$stored_result"
      if [[ "$phase" == "ack_pending" && "$stored_challenge" == "$challenge" ]]; then
        post_ack_record "$path"
        return $?
      fi
    elif [[ "$phase" == "started" ]]; then
      status="failed"
      result="$(jq -cn --arg message "Execution outcome interrupted; command was not repeated to preserve at-most-once effects." '{message:$message}')" || return 1
    else
      err "Unknown command journal phase for $cmd_id; command execution withheld"
      return 1
    fi
  else
    result="$(jq -cn --arg message "$msg" '{message:$message}')" || return 1
    cmd_type="${cmd_type:-unknown}"
  fi
  write_ack_record "$path" "$cmd_id" "$cmd_type" "$status" "$challenge" "$result" || return 1
  post_ack_record "$path"
}

retry_pending_acks() {
  local path phase cmd_id challenge
  local sequence
  local -a records=() ordered_records=()
  [[ -d "$COMMAND_JOURNAL_DIR" ]] || return 0
  shopt -s nullglob
  records=("$COMMAND_JOURNAL_DIR"/*.json)
  shopt -u nullglob
  if (( ${#records[@]} == 0 )); then return 0; fi
  mapfile -t ordered_records < <(
    for path in "${records[@]}"; do
      phase="$(jq -r '.phase // empty' "$path" 2>/dev/null)"
      if [[ "$phase" == "ack_pending" ]]; then
        sequence="$(jq -r '.body.sequence // 0' "$path" 2>/dev/null)"
      else
        sequence=9007199254740991
      fi
      printf '%s\t%s\n' "$sequence" "$path"
    done | sort -n -t $'\t' -k1,1 | cut -f2-
  )
  for path in "${ordered_records[@]}"; do
    phase="$(jq -r '.phase // empty' "$path" 2>/dev/null)" || return 1
    case "$phase" in
      ack_pending)
        if ! post_ack_record "$path"; then return 1; fi
        ;;
      result_ready)
        cmd_id="$(jq -r '.commandId' "$path" 2>/dev/null)" || return 1
        challenge="$(jq -r '.challenge' "$path" 2>/dev/null)" || return 1
        if ! ack_command "$cmd_id" failed \
            "Command result was durably journaled before ACK recovery." \
            "$challenge"; then
          return 1
        fi
        ;;
      started)
        cmd_id="$(jq -r '.commandId' "$path" 2>/dev/null)" || return 1
        challenge="$(jq -r '.challenge' "$path" 2>/dev/null)" || return 1
        if ! ack_command "$cmd_id" failed \
            "Execution outcome interrupted; command was not repeated to preserve at-most-once effects." \
            "$challenge"; then
          return 1
        fi
        ;;
      acked)
        # A restart marker is committed before exec; never replay the restart.
        rm -f "$path" 2>/dev/null || true
        ;;
      *)
        warn "Ignoring unknown command journal state at $path"
        return 1
        ;;
    esac
  done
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
  local cmd_id="$1" cmd_type="$2" challenge="$3"
  local result_msg result_status="done" journal_path journal_type

  log "Executing: ${cmd_type} (id=${cmd_id})"

  journal_path="$(command_journal_path "$cmd_id")" || return 1
  if [[ -f "$journal_path" ]]; then
    journal_type="$(jq -r '.commandType // empty' "$journal_path" 2>/dev/null)" || return 1
    if [[ "$journal_type" != "$cmd_type" ]]; then
      warn "Command type changed for journaled command ${cmd_id}; execution withheld"
      return 1
    fi
    if ! ack_command "$cmd_id" failed \
        "Previously journaled command result recovered without re-execution." \
        "$challenge"; then
      [[ "$cmd_type" == "restart" ]] && warn "Restart withheld because the Hub did not accept the signed ACK"
      return 1
    fi
    return 0
  fi

  # Persist before any executor can have a side effect. A crash after this
  # point is treated as an interrupted execution and is never blindly replayed.
  if ! write_started_record "$cmd_id" "$cmd_type" "$challenge"; then
    warn "Command ${cmd_id} withheld because its at-most-once journal could not be persisted"
    return 1
  fi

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

  result_msg="${result_msg:0:8192}"
  if ! write_result_record "$cmd_id" "$cmd_type" "$challenge" "$result_status" "$result_msg"; then
    warn "Command result could not be journaled; no ACK sent and command will not be re-executed"
    return 1
  fi
  if ! ack_command "$cmd_id" "$result_status" "$result_msg" "$challenge"; then
    [[ "$cmd_type" == "restart" ]] && warn "Restart withheld because the Hub did not accept the signed ACK"
    return 1
  fi
}

# ── JSON command extraction (works with or without jq) ───────────────────────
# Extracts (id, command_type, ack_challenge) from the Hub command response.
# Challenges are persisted by the Hub and single-use.

parse_commands() {
  local json="$1"

  if command -v jq >/dev/null 2>&1; then
    # jq available — structured parse
    echo "$json" | jq -r '.commands[]? | "\(.id)\t\(.command_type)\t\(.ack_challenge)"' 2>/dev/null || true
  else
    # Fallback: grep each object out of the array (works for flat object arrays)
    # Extract each {...} block then pull id and command_type
    echo "$json" | grep -oE '\{[^{}]+\}' | while IFS= read -r obj; do
      local id ct challenge
      id="$(echo "$obj" | grep -oE '"id":"[^"]+"' | head -1 | cut -d'"' -f4)"
      ct="$(echo "$obj" | grep -oE '"command_type":"[^"]+"' | head -1 | cut -d'"' -f4)"
      challenge="$(echo "$obj" | grep -oE '"ack_challenge":"[^"]+"' | head -1 | cut -d'"' -f4)"
      [[ -n "$id" && -n "$ct" && -n "$challenge" ]] && printf '%s\t%s\t%s\n' "$id" "$ct" "$challenge"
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
    local ack_unresolved=0

    # Retry the exact durable ACK before asking for more work. If it is still
    # unavailable, continue polling only so a renewed challenge can be learned;
    # do not execute later commands out of sequence.
    if ! retry_pending_acks; then
      ack_unresolved=1
    fi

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
      while IFS=$'\t' read -r cmd_id cmd_type challenge; do
        [[ -z "$cmd_id" || -z "$cmd_type" || -z "$challenge" ]] && continue
        (( cmd_count++ )) || true
        if (( ack_unresolved )); then
          local journal_path
          journal_path="$(command_journal_path "$cmd_id")" || continue
          if [[ ! -f "$journal_path" ]]; then
            warn "Deferring ${cmd_id} while an earlier ACK is unresolved"
            continue
          fi
        fi
        if ! execute_command "$cmd_id" "$cmd_type" "$challenge"; then
          ack_unresolved=1
          # Later batch entries remain leased at the Hub and will be recovered.
          break
        fi
        ack_unresolved=0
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

    if (( ack_unresolved )); then
      sleep "$ACK_RETRY_INTERVAL"
    else
      sleep "$POLL_INTERVAL"
    fi
  done
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi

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
