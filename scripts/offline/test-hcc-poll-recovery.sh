#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/home"

cat > "$TMP/bin/curl" <<'STUB'
#!/usr/bin/env bash
body=""
previous=""
for argument in "$@"; do
  if [[ "$previous" == "-d" ]]; then body="$argument"; fi
  previous="$argument"
done
if [[ "$*" == *"/hcc/command-ack"* ]]; then
  count="$(cat "$FAKE_ACK_COUNT" 2>/dev/null || printf '0')"
  count=$((count + 1))
  printf '%s\n' "$count" > "$FAKE_ACK_COUNT"
  printf '%s\n' "$body" >> "$FAKE_ACK_LOG"
  if (( count <= FAKE_ACK_FAILURES )); then exit 22; fi
  exit 0
fi
exit 0
STUB
cat > "$TMP/bin/sleep" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
chmod +x "$TMP/bin/curl" "$TMP/bin/sleep"

export HOME="$TMP/home"
export PATH="$TMP/bin:$PATH"
export NODE_ARC_SECRET="test-node-secret"
export KOJIE_NODE_ID="test-node"
export HUB_URL="https://hcc.invalid"
export ENV_FILE="$TMP/missing-env"
export ACK_SEQUENCE_FILE="$TMP/home/state/ack-sequence"
export COMMAND_JOURNAL_DIR="$TMP/home/state/commands"
export FAKE_ACK_COUNT="$TMP/ack-count"
export FAKE_ACK_LOG="$TMP/ack-log"
export FAKE_ACK_FAILURES=3

# Source defines the production functions without starting the daemon.
source "$ROOT/scripts/offline/hcc-poll.sh"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

path="$(command_journal_path "lost-ack")"
write_started_record "lost-ack" ping "challenge-original" || fail "started record persisted"
write_result_record "lost-ack" ping "challenge-original" done "pong" || fail "result persisted"
if ack_command "lost-ack" done "pong" "challenge-original"; then
  fail "initial ACK outage is reported"
fi
[[ "$(jq -r '.phase' "$path")" == "ack_pending" ]] || fail "failed ACK remains journaled"
[[ "$(cat "$ACK_SEQUENCE_FILE")" == "1" ]] || fail "ACK sequence persisted before first send"

retry_pending_acks || fail "same signed ACK is retried successfully"
[[ ! -e "$path" ]] || fail "confirmed ACK journal is cleared"
[[ "$(cat "$ACK_SEQUENCE_FILE")" == "1" ]] || fail "lost ACK response retry does not consume another sequence"
first_body="$(sed -n '1p' "$FAKE_ACK_LOG")"
fourth_body="$(sed -n '4p' "$FAKE_ACK_LOG")"
[[ "$first_body" == "$fourth_body" ]] || fail "ACK retry body is byte-identical after lost response"
echo "PASS: lost ACK response retries the exact durable ACK"

export FAKE_ACK_FAILURES=7
path="$(command_journal_path "expired-challenge")"
write_started_record "expired-challenge" ping "challenge-old" || fail "expired challenge start persisted"
write_result_record "expired-challenge" ping "challenge-old" done "pong result" || fail "expired challenge result persisted"
if ack_command "expired-challenge" done "pong result" "challenge-old"; then
  fail "unavailable old challenge ACK remains pending"
fi
ack_command "expired-challenge" done "ignored" "challenge-renewed" || fail "renewed challenge rebinds stored result"
renewed_body="$(tail -n 1 "$FAKE_ACK_LOG")"
[[ "$(jq -r '.challenge' <<< "$renewed_body")" == "challenge-renewed" ]] || fail "renewed challenge appears in signed ACK"
[[ "$(jq -r '.result.message' <<< "$renewed_body")" == "pong result" ]] || fail "renewal preserves prior result without replaying effect"
[[ "$(jq -r '.sequence' <<< "$renewed_body")" == "3" ]] || fail "renewal advances monotonic sequence"
[[ ! -e "$path" ]] || fail "renewed accepted ACK journal is cleared"
echo "PASS: expired challenge is renewed without repeating the command effect"

path="$(command_journal_path "restart-once")"
write_started_record "restart-once" restart "restart-challenge" || fail "restart started record persisted"
write_result_record "restart-once" restart "restart-challenge" done "restart queued" || fail "restart result persisted"
result="$(jq -c '.result' "$path")"
write_ack_record "$path" "restart-once" restart done "restart-challenge" "$result" || fail "restart ACK body persisted"
mark_restart_issued "$path" || fail "restart marker is committed before restart"
if mark_restart_issued "$path"; then
  fail "restart command cannot be issued twice"
fi
[[ "$(jq -r '.phase' "$path")" == "acked" && "$(jq -r '.restart_issued' "$path")" == "true" ]] \
  || fail "restart marker records terminal at-most-once state"
echo "PASS: restart is durably marked at most once before replacing the daemon"

effect_count=0
exec_recertify() {
  effect_count=$((effect_count + 1))
  echo "effect"
}
path="$(command_journal_path "interrupted-command")"
write_started_record "interrupted-command" recertify "challenge-interrupted" || fail "interrupted command journal persisted"
execute_command "interrupted-command" recertify "challenge-interrupted" || fail "interrupted execution is acknowledged as failed"
[[ "$effect_count" == "0" ]] || fail "interrupted side effect is not repeated after daemon restart"
echo "PASS: interrupted command journal prevents a second side effect"

echo "HCC poller recovery tests: 4 passed"