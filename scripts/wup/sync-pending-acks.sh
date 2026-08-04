#!/usr/bin/env bash
# =============================================================================
#  GP Deferred Ack Sync  (FAM-WUP air-gap extension)
#  Runs once when a previously air-gapped Pi regains connectivity.
#  Reads gp-update-audit.log, posts each unsynced receipt to the GP hub,
#  marks it synced in the log, and reports a summary.
#
#  Usage:
#    bash scripts/wup/sync-pending-acks.sh [--hub-url <URL>] [--dry-run]
#
#  Environment (read from .env.offline):
#    HUB_URL             GP hub base URL (overridden by --hub-url flag)
#    NODE_ID             Pi node identifier
#    RELAY_OPERATOR_KEY  shared HMAC key
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OFFLINE_DIR="${SCRIPT_DIR}/../../scripts/offline"
ENV_FILE="${OFFLINE_DIR}/.env.offline"
AUDIT_LOG="${OFFLINE_DIR}/gp-update-audit.log"

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs) 2>/dev/null || true
fi

HUB_URL="${HUB_URL:-}"
NODE_ID="${NODE_ID:-$(hostname)}"
DRY_RUN=0
HUB_OVERRIDE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-url)  HUB_OVERRIDE="$2"; shift 2 ;;
    --dry-run)  DRY_RUN=1;         shift   ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

[[ -n "$HUB_OVERRIDE" ]] && HUB_URL="$HUB_OVERRIDE"
[[ -z "$HUB_URL" ]] && { echo "HUB_URL not set — cannot sync. Pass --hub-url or set in .env.offline"; exit 1; }

# ── Helpers ───────────────────────────────────────────────────────────────────
log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [SYNC-ACKS] $*"; }

urlencode() {
  python3 -c "import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))" "$1"
}

# ── Check log exists ──────────────────────────────────────────────────────────
if [[ ! -f "$AUDIT_LOG" ]]; then
  log "No audit log found at $AUDIT_LOG — nothing to sync"
  exit 0
fi

TOTAL=0
SYNCED=0
FAILED=0
SKIPPED=0
TMP_LOG="$(mktemp)"
trap 'rm -f "$TMP_LOG"' EXIT

# ── Process each audit line ───────────────────────────────────────────────────
while IFS= read -r line; do
  [[ -z "$line" ]] && { echo "" >> "$TMP_LOG"; continue; }

  # Only process "applied" events that haven't been synced yet
  event=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('event',''))" 2>/dev/null || true)
  synced=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('synced',True))" 2>/dev/null || true)

  if [[ "$event" != "applied" || "$synced" == "True" ]]; then
    echo "$line" >> "$TMP_LOG"
    [[ "$event" == "applied" && "$synced" == "True" ]] && SKIPPED=$(( SKIPPED + 1 )) || true
    continue
  fi

  TOTAL=$(( TOTAL + 1 ))
  r_id=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('releaseId',''))" 2>/dev/null || true)
  version=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('version',''))" 2>/dev/null || true)
  receipts_json=$(echo "$line" | python3 -c "import sys,json; d=json.loads(sys.stdin.read()); print(json.dumps(d.get('receipts',{})))" 2>/dev/null || echo "{}")
  health=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('health','unknown'))" 2>/dev/null || true)
  ts=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('ts',''))" 2>/dev/null || true)
  ack_ts=$(echo "$line" | python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('ackTs',''))" 2>/dev/null || true)

  log "Syncing: releaseId=$r_id  version=$version  appliedAt=$ts  ackTs=${ack_ts:-<none>}"

  if [[ "$DRY_RUN" -eq 1 ]]; then
    log "  DRY RUN — would POST to ${HUB_URL}/wup/ack-offline"
    echo "$line" >> "$TMP_LOG"
    SYNCED=$(( SYNCED + 1 ))
    continue
  fi

  # POST to /wup/ack-offline
  # Include ackTs when present — the hub uses it to re-derive and verify WUPPI-CR.
  PAYLOAD=$(python3 -c "
import json, sys
payload = {
  'nodeId': '${NODE_ID}',
  'releaseId': '${r_id}',
  'version': '${version}',
  'status': 'applied',
  'health': '${health}',
  'appliedAt': '${ts}',
  'receipts': ${receipts_json}
}
ack_ts = '${ack_ts}'
if ack_ts:
    payload['ackTs'] = ack_ts
print(json.dumps(payload))
")

  HTTP_STATUS=$(curl -sf --max-time 15 \
    -X POST "${HUB_URL}/wup/ack-offline" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" \
    -w "%{http_code}" -o /dev/null 2>/dev/null || echo "000")

  if [[ "$HTTP_STATUS" == "200" || "$HTTP_STATUS" == "201" ]]; then
    log "  Synced ✓ (HTTP $HTTP_STATUS)"
    # Mark as synced in the log line
    updated_line=$(echo "$line" | python3 -c "
import sys, json
d = json.loads(sys.stdin.read())
d['synced'] = True
import datetime
d['syncedAt'] = datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
print(json.dumps(d))
" 2>/dev/null || echo "$line")
    echo "$updated_line" >> "$TMP_LOG"
    SYNCED=$(( SYNCED + 1 ))
  else
    log "  FAILED (HTTP $HTTP_STATUS) — will retry next sync"
    echo "$line" >> "$TMP_LOG"
    FAILED=$(( FAILED + 1 ))
  fi

done < "$AUDIT_LOG"

# Replace audit log with updated version (synced flags set)
mv "$TMP_LOG" "$AUDIT_LOG"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "Sync complete:"
echo "  Total pending  : $TOTAL"
echo "  Synced now     : $SYNCED"
echo "  Failed (retry) : $FAILED"
echo "  Already synced : $SKIPPED"
[[ $FAILED -gt 0 ]] && exit 1 || exit 0
