#!/usr/bin/env bash
# Compact GP Pi command agent: outbound poll, allowlisted execution, durable ack spool.
set -euo pipefail
umask 077
COMMAND_GUARD="${GP_COMMAND_GUARD:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/pi-command-approval-guard.mjs}"
[[ -f "$COMMAND_GUARD" && ! -L "$COMMAND_GUARD" ]] || {
  echo "missing trusted command approval guard; refusing execution" >&2; exit 1;
}
CONFIG="${GP_ORCHESTRATOR_CONFIG:-/etc/guardian-posse/orchestrator.env}"
[ -r "$CONFIG" ] || { echo "missing $CONFIG" >&2; exit 1; }
[[ -f "$CONFIG" && ! -L "$CONFIG" && "$(stat -c '%u' "$CONFIG")" == "$(id -u)" ]] || {
  echo "unsafe orchestrator configuration owner or file type" >&2; exit 1;
}
CONFIG_MODE="$(stat -c '%a' "$CONFIG")"
[[ "$CONFIG_MODE" =~ ^[0-7]{3,4}$ ]] && (( (8#$CONFIG_MODE & 077) == 0 )) || {
  echo "orchestrator configuration must be private" >&2; exit 1;
}
source "$CONFIG"
: "${HUB_URL:?}" "${NODE_ID:?}" "${NODE_CREDENTIAL:?}"
STATE="${STATE_DIR:-/var/lib/guardian-posse/orchestrator}"
OUT="$STATE/outbox"; JOURNAL="$STATE/journal"; LAST="$STATE/last-sequence"; mkdir -p "$OUT" "$JOURNAL"
API="${HUB_URL%/}/api/pi/v1"; AUTH=(-H "authorization: Bearer $NODE_CREDENTIAL" -H "x-gp-node-id: $NODE_ID")

compact_status(){ jq -nc --arg host "$(hostname)" --arg up "$(cut -d. -f1 /proc/uptime)" \
  --arg load "$(cut -d' ' -f1 /proc/loadavg)" '{hostname:$host,uptimeSeconds:($up|tonumber),load1:$load}'; }
validate_command(){ printf '%s' "$1" | node "$COMMAND_GUARD" "$NODE_ID" "${2:-}"; }
execute(){
  local op="$1" p="$2" d service model path
  case "$op" in
    status.collect) compact_status ;;
    diagnostic.run)
      d="$(jq -r .diagnostic <<<"$p")"
      case "$d" in
        disk) df -P / | awk 'NR==2{printf "{\"usedPercent\":\"%s\",\"freeKb\":%s}\n",$5,$4}' ;;
        memory) awk '/MemTotal/{t=$2}/MemAvailable/{a=$2}END{printf "{\"totalKb\":%d,\"availableKb\":%d}\n",t,a}' /proc/meminfo ;;
        network) jq -nc --arg route "$(ip -4 route show default | head -1)" --arg addr "$(hostname -I)" '{defaultRoute:$route,addresses:$addr}' ;;
        services) jq -nc --arg field "$(systemctl is-active gp-field-agent 2>/dev/null || true)" --arg sc "$(systemctl is-active spiderclaw 2>/dev/null || true)" '{fieldAgent:$field,spiderclaw:$sc}' ;;
      esac ;;
    telemetry.flush) systemctl start gp-relay-agent 2>/dev/null; jq -nc '{requested:true}' ;;
    config.validate) jq -nc --arg hub "$HUB_URL" --arg node "$NODE_ID" '{valid:true,hub:$hub,nodeId:$node}' ;;
    agent.restart)
      service="$(jq -r .service <<<"$p")"
      case "$service" in gp-field-agent|gp-relay-agent|spiderclaw) systemctl restart "$service";; *) return 22;; esac
      jq -nc --arg service "$service" '{restarted:$service}' ;;
    package.verify)
      path="$(jq -r .manifestPath <<<"$p")"; [[ "$path" == /opt/guardian-posse/* ]] || return 22
      sha256sum -c "$path" >/dev/null; jq -nc --arg manifest "$path" '{verified:$manifest}' ;;
    model.inventory) ollama list --json 2>/dev/null || jq -nc --arg text "$(ollama list 2>/dev/null || true)" '{inventory:$text}' ;;
    model.warm) model="$(jq -r .model <<<"$p")"; [[ "$model" =~ ^[a-zA-Z0-9_.:/-]+$ ]] || return 22
      ollama show "$model" >/dev/null; jq -nc --arg model "$model" '{warmed:$model}' ;;
    *) return 22 ;;
  esac
}
queue_ack(){ local id="$1" lease="$2" status="$3" result="$4"; printf '%s\n' \
  "$(jq -nc --arg id "$id" --arg lease "$lease" --arg status "$status" --argjson result "$result" '{commandId:$id,leaseToken:$lease,status:$status,result:$result}')" \
  >"$OUT/$id.json"; find "$OUT" -type f -printf '%T@ %p\n' 2>/dev/null | sort -n | head -n -128 | cut -d' ' -f2- | xargs -r rm -f; }
flush(){ local f; for f in "$OUT"/*.json; do [ -e "$f" ] || return 0
  curl -fsS "${AUTH[@]}" -H 'content-type: application/json' -d @"$f" "$API/commands/ack" >/dev/null && rm -f "$f" || return 0
done; }
accept(){ local id="$1" lease="$2"; curl -fsS "${AUTH[@]}" -H 'content-type: application/json' \
  -d "$(jq -nc --arg id "$id" --arg lease "$lease" '{commandId:$id,leaseToken:$lease,status:"accepted",result:{durable:true}}')" \
  "$API/commands/ack" >/dev/null; }
run_journal(){
  local file="$1" id cmd op p result status expires
  id="$(basename "$file" .json)"; cmd="$(jq -c .command "$file")"
  validate_command "$cmd" --retained || return 1
  [[ "$(jq -r .commandId <<<"$cmd")" == "$id" ]] || return 1
  expires="$(jq -r .expiresAt <<<"$cmd")"
  if [ "$(date -d "$expires" +%s 2>/dev/null || echo 0)" -le "$(date +%s)" ]; then
    queue_ack "$id" "" rejected '{"reason":"command_expired_before_execution"}'; rm -f "$file"; return 0
  fi
  validate_command "$cmd" || return 1
  jq '.state="executing"' "$file" >"$file.tmp"; mv "$file.tmp" "$file"; sync "$file"
  op="$(jq -r .operation <<<"$cmd")"; p="$(jq -c .parameters <<<"$cmd")"
  if result="$(execute "$op" "$p" 2>&1)"; then status=succeeded; else status=failed; result="$(jq -nc --arg error "${result:0:500}" '{error:$error}')"; fi
  queue_ack "$id" "" "$status" "$result"; rm -f "$file"
}
journal_expired(){ local cmd expires; cmd="$(jq -c .command "$1")"; expires="$(jq -r .expiresAt <<<"$cmd")"
  [ "$(date -d "$expires" +%s 2>/dev/null || echo 0)" -le "$(date +%s)" ]; }
# A crash before an effect resumes safely; a crash during an effect is never retried.
for file in "$JOURNAL"/*.json; do [ -e "$file" ] || break
   validate_command "$(jq -c .command "$file")" --retained || {
     echo "journal command failed approval validation; refusing recovery" >&2; exit 1;
   }
   [[ "$(jq -r .command.commandId "$file")" == "$(basename "$file" .json)" ]] || exit 1
  if [ "$(jq -r .state "$file")" = executing ]; then
    queue_ack "$(basename "$file" .json)" "" indeterminate '{"reason":"agent_restarted_during_execution"}'; rm -f "$file"
  elif journal_expired "$file"; then
    queue_ack "$(basename "$file" .json)" "" rejected '{"reason":"command_expired_before_execution"}'; rm -f "$file"
  elif accept "$(basename "$file" .json)" ""; then
    run_journal "$file"
  fi
done
while sleep "${POLL_SECONDS:-15}"; do
  flush
  curl -fsS "${AUTH[@]}" -H 'content-type: application/json' \
    -d "$(jq -nc --arg host "$(hostname)" --arg ver "${AGENT_VERSION:-1}" '{hostname:$host,version:$ver}')" "$API/heartbeat" >/dev/null || continue
  raw="$(curl -fsS "${AUTH[@]}" "$API/commands/pull" 2>/dev/null || true)"; [ -n "$raw" ] || continue
  cmd="$(jq -c .command <<<"$raw")"; sig="$(jq -r .signature <<<"$raw")"; lease="$(jq -r .leaseToken <<<"$raw")"; seq="$(jq -r .sequence <<<"$cmd")"
  canon="$(jq -cS '{approvalReference,commandId,expiresAt,issuedAt,nodeId,operation,parameters,proposalHash,sequence,version}' <<<"$cmd")"
  expected="$(printf %s "$canon" | openssl dgst -sha256 -hmac "$NODE_CREDENTIAL" -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')"
  # Validate before constructing any journal/outbox path or invoking an effect.
  # Retain a terminal denial only for a signed, same-node, safe command ID.
  if ! validate_command "$cmd"; then
    denied_id="$(jq -r .commandId <<<"$cmd")"
    if [[ "$sig" == "$expected" && "$(jq -r .nodeId <<<"$cmd")" == "$NODE_ID" &&
          "$denied_id" =~ ^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$ ]]; then
      queue_ack "$denied_id" "$lease" rejected '{"reason":"approval_or_command_validation_failed"}'
    fi
    continue
  fi
  id="$(jq -r .commandId <<<"$cmd")"; last="$(cat "$LAST" 2>/dev/null || echo 0)"
  file="$JOURNAL/$id.json"
  if [ -e "$file" ] && [ "$(jq -r .state "$file")" = accepted ]; then
    if journal_expired "$file"; then
      queue_ack "$id" "" rejected '{"reason":"command_expired_before_execution"}'; rm -f "$file"
    else
      accept "$id" "$lease" && run_journal "$file"
    fi
    continue
  fi
  expires="$(jq -r .expiresAt <<<"$cmd")"
  if [ "$sig" != "$expected" ] || [ "$seq" -le "$last" ] || [ "$(jq -r .nodeId <<<"$cmd")" != "$NODE_ID" ] ||
     [ "$(date -d "$expires" +%s 2>/dev/null || echo 0)" -le "$(date +%s)" ]; then
    queue_ack "$id" "$lease" rejected '{"reason":"signature_identity_expiry_or_replay"}'; continue
  fi
  jq -nc --argjson command "$cmd" '{state:"accepted",command:$command}' >"$file"
  printf '%s\n' "$seq" >"$LAST"; sync "$file" "$LAST"
  accept "$id" "$lease" && run_journal "$file"
done