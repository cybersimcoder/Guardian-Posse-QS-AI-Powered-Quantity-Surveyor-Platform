#!/usr/bin/env bash
# =============================================================================
#  GP Auto-Sync On Connect  (FAM-WUP air-gap extension)
#  Oneshot script — runs automatically when the Pi gains network connectivity.
#  Checks for unsynced ack receipts in gp-update-audit.log and posts them to
#  the GP hub as soon as it is reachable.
#
#  Installed as:
#    Linux/Pi  — gp-sync-on-connect.service (After=network-online.target, Type=oneshot)
#    macOS     — com.gp.sync-on-connect.plist (started on load, polls for network)
#
#  Can also be run manually at any time:
#    bash scripts/wup/auto-sync-on-connect.sh
#
#  Environment (read from scripts/offline/.env.offline):
#    HUB_URL             GP hub base URL (required for sync)
#    SYNC_HUB_TIMEOUT    seconds to wait for hub to become reachable (default 120)
#    SYNC_RETRY_DELAY    seconds between hub reachability retries (default 10)
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OFFLINE_DIR="${SCRIPT_DIR}/../offline"
ENV_FILE="${OFFLINE_DIR}/.env.offline"
AUDIT_LOG="${OFFLINE_DIR}/gp-update-audit.log"
LOG_FILE="${OFFLINE_DIR}/usb-watcher.log"  # shared log for easy tailing

log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [SYNC-ON-CONNECT] $*" | tee -a "$LOG_FILE"
}

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs) 2>/dev/null || true
fi

HUB_URL="${HUB_URL:-}"
TIMEOUT="${SYNC_HUB_TIMEOUT:-120}"
RETRY_DELAY="${SYNC_RETRY_DELAY:-10}"

# ── Quick exit if nothing to sync ─────────────────────────────────────────────
if [[ ! -f "$AUDIT_LOG" ]]; then
  log "No audit log — nothing to sync. Exiting."
  exit 0
fi

unsynced=$(grep -c '"synced":false' "$AUDIT_LOG" 2>/dev/null || true)
if [[ "$unsynced" -eq 0 ]]; then
  log "No unsynced receipts in audit log. Exiting."
  exit 0
fi

log "Found ${unsynced} unsynced receipt(s) in audit log."

# ── Require HUB_URL ───────────────────────────────────────────────────────────
if [[ -z "$HUB_URL" ]]; then
  log "HUB_URL not set in .env.offline — cannot sync. Set it and re-run."
  exit 1
fi

# ── Wait for hub to become reachable ─────────────────────────────────────────
HEALTH_URL="${HUB_URL%/}/health"
elapsed=0
log "Waiting for hub at $HEALTH_URL (timeout ${TIMEOUT}s)..."

while true; do
  http_code=$(curl -sf --max-time 8 -o /dev/null -w "%{http_code}" "$HEALTH_URL" 2>/dev/null || echo "000")
  if [[ "$http_code" == "200" ]]; then
    log "Hub reachable (HTTP 200). Proceeding with sync."
    break
  fi

  if [[ $elapsed -ge $TIMEOUT ]]; then
    log "Hub not reachable after ${TIMEOUT}s (last HTTP $http_code). Will retry next time network comes up."
    exit 1
  fi

  log "Hub not yet reachable (HTTP $http_code) — retrying in ${RETRY_DELAY}s (${elapsed}/${TIMEOUT}s elapsed)"
  sleep "$RETRY_DELAY"
  elapsed=$(( elapsed + RETRY_DELAY ))
done

# ── Run sync ──────────────────────────────────────────────────────────────────
SYNC_SCRIPT="${SCRIPT_DIR}/sync-pending-acks.sh"
[[ -f "$SYNC_SCRIPT" ]] || { log "sync-pending-acks.sh not found at $SYNC_SCRIPT"; exit 1; }

log "Running sync-pending-acks.sh..."
bash "$SYNC_SCRIPT" --hub-url "$HUB_URL" 2>&1 | tee -a "$LOG_FILE"
sync_rc=${PIPESTATUS[0]}

if [[ $sync_rc -eq 0 ]]; then
  log "Sync complete ✓"
else
  log "Sync finished with some failures (rc=$sync_rc) — will retry on next connect."
fi

exit $sync_rc
