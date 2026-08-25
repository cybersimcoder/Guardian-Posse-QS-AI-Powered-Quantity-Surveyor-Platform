#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# GP White Label Update Applier  (FAM-WUP)
# Called by update-checker.sh — never call directly in production.
#
# Steps:
#   1. Get download token from hub
#   2. Download signed tarball
#   3. Verify SHA-256 against bundle hash from /wup/check
#   4. Backup current install directory
#   5. Extract tarball
#   6. Restart GP service (systemd / launchd / manual)
#   7. Health-check new version
#   8. Report ack to hub (applied / failed / rolled_back)
#   9. Clean up temp files
#
# On any failure after step 4: rollback from backup, report rolled_back.
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Parse args ─────────────────────────────────────────────────────────────────
HUB_URL=""
NODE_ID=""
RELEASE_ID=""
RELEASE_VER=""
BUNDLE_HASH=""
ENV_FILE=""
SCRIPT_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-url)      HUB_URL="$2";      shift 2 ;;
    --node-id)      NODE_ID="$2";      shift 2 ;;
    --release-id)   RELEASE_ID="$2";   shift 2 ;;
    --release-ver)  RELEASE_VER="$2";  shift 2 ;;
    --bundle-hash)  BUNDLE_HASH="$2";  shift 2 ;;
    --env-file)     ENV_FILE="$2";     shift 2 ;;
    --script-dir)   SCRIPT_DIR="$2";   shift 2 ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

LOG_FILE="${SCRIPT_DIR}/update-applier.log"
log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [APPLY] $*" | tee -a "$LOG_FILE"; }

INSTALL_DIR="${SCRIPT_DIR}"
BACKUP_DIR="${SCRIPT_DIR}/backup-${RELEASE_VER}-$(date +%s)"
TMP_DIR="$(mktemp -d)"
TARBALL="${TMP_DIR}/gp-update.tar.gz"
SAFE_STAGE_SCRIPT="${SCRIPT_DIR}/stage-safe-update.sh"

STATUS="failed"
HEALTH=""
NODE_PY='import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))'

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

# ── Step 1: Get download token ─────────────────────────────────────────────────
log "Step 1/8: Getting download token..."
TOKEN_RESP=$(curl -sf --max-time 10 \
  "${HUB_URL}/wup/download-token?nodeId=$(python3 -c "$NODE_PY" "$NODE_ID")&releaseId=$(python3 -c "$NODE_PY" "$RELEASE_ID")" \
  2>/dev/null)
TOKEN=$(echo "$TOKEN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
log "Token acquired"

# ── Step 2: Download tarball ───────────────────────────────────────────────────
log "Step 2/8: Downloading bundle for $RELEASE_VER..."
DOWNLOAD_URL="${HUB_URL}/wup/download/${RELEASE_ID}?nodeId=$(python3 -c "$NODE_PY" "$NODE_ID")&token=$(python3 -c "$NODE_PY" "$TOKEN")"
HTTP_STATUS=$(curl -sf --max-time 120 -w "%{http_code}" \
  -o "$TARBALL" "$DOWNLOAD_URL" 2>/dev/null)

if [[ "$HTTP_STATUS" != "200" ]]; then
  log "Download failed (HTTP $HTTP_STATUS)"
  _report_ack "failed" "download_error_$HTTP_STATUS"
  exit 1
fi
log "Downloaded $(du -sh "$TARBALL" | cut -f1)"

# ── Step 3: Verify SHA-256 ────────────────────────────────────────────────────
log "Step 3/8: Verifying bundle hash..."
if command -v sha256sum &>/dev/null; then
  ACTUAL_HASH=$(sha256sum "$TARBALL" | awk '{print $1}')
else
  ACTUAL_HASH=$(shasum -a 256 "$TARBALL" | awk '{print $1}')
fi

if [[ "$ACTUAL_HASH" != "$BUNDLE_HASH" ]]; then
  log "HASH MISMATCH! Expected: $BUNDLE_HASH  Got: $ACTUAL_HASH"
  log "Rejecting tampered bundle."
  _report_ack "failed" "hash_mismatch"
  exit 1
fi
log "Hash verified ✓"

# ── Step 4: Backup current install ────────────────────────────────────────────
log "Step 4/8: Backing up current install to $BACKUP_DIR..."
mkdir -p "$BACKUP_DIR"
# Backup key files (not the bundle cache itself — too large)
for f in start.sh start.command update-checker.sh apply-update.sh .env.offline; do
  [[ -f "${INSTALL_DIR}/${f}" ]] && cp "${INSTALL_DIR}/${f}" "${BACKUP_DIR}/" || true
done
# Keep last 3 backups only
ls -dt "${SCRIPT_DIR}"/backup-* 2>/dev/null | tail -n +4 | xargs rm -rf || true
log "Backup complete"

# ── Rollback function ──────────────────────────────────────────────────────────
rollback() {
  log "Rolling back from $BACKUP_DIR..."
  for f in start.sh start.command update-checker.sh apply-update.sh; do
    [[ -f "${BACKUP_DIR}/${f}" ]] && cp "${BACKUP_DIR}/${f}" "${INSTALL_DIR}/" || true
  done
  STATUS="rolled_back"
  HEALTH="rollback_from_$RELEASE_VER"
}

# ── Step 5: Extract tarball ────────────────────────────────────────────────────
log "Step 5/8: Extracting update..."
[[ -f "$SAFE_STAGE_SCRIPT" ]] || {
  log "Safe staging helper missing — refusing update."
  _report_ack "failed" "safe_extractor_missing"
  exit 1
}
bash "$SAFE_STAGE_SCRIPT" "$TARBALL" "$INSTALL_DIR" >>"$LOG_FILE" 2>&1 || {
  log "Extraction failed — rolling back"
  rollback
  _report_ack "$STATUS" "extract_failed"
  exit 1
}
log "Extraction complete"

# ── Step 6: Restart service ────────────────────────────────────────────────────
log "Step 6/8: Restarting GP service..."
RESTARTED=false
if systemctl is-active --quiet gp-hub 2>/dev/null; then
  systemctl restart gp-hub && RESTARTED=true
elif systemctl is-active --quiet guardian-posse 2>/dev/null; then
  systemctl restart guardian-posse && RESTARTED=true
elif launchctl list 2>/dev/null | grep -q com.gp; then
  # macOS launchd
  PLIST=$(launchctl list 2>/dev/null | grep com.gp | awk '{print $NF}')
  launchctl unload "/Library/LaunchDaemons/${PLIST}.plist" 2>/dev/null || true
  launchctl load "/Library/LaunchDaemons/${PLIST}.plist" 2>/dev/null && RESTARTED=true
fi

if [[ "$RESTARTED" == "false" ]]; then
  log "No managed service found — service restart skipped (process restart required)"
fi

# ── Step 7: Health check ───────────────────────────────────────────────────────
log "Step 7/8: Health check (waiting 10s for service to stabilize)..."
sleep 10
HEALTH_PORT="${GP_PORT:-4000}"
HEALTH_URL="http://localhost:${HEALTH_PORT}/health"
HEALTH_RESP=$(curl -sf --max-time 5 "$HEALTH_URL" 2>/dev/null || echo '{"status":"unknown"}')
HEALTH_STATUS=$(echo "$HEALTH_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null || echo "unknown")

if [[ "$HEALTH_STATUS" == "ok" || "$HEALTH_STATUS" == "healthy" || "$HEALTH_STATUS" == "up" ]]; then
  HEALTH="healthy_$RELEASE_VER"
  STATUS="applied"
  log "Health check passed ✓ ($HEALTH_STATUS)"
else
  log "Health check returned: $HEALTH_STATUS — rolling back"
  HEALTH="unhealthy_$RELEASE_VER"
  rollback
  # Restart with rolled-back files
  [[ "$RESTARTED" == "true" ]] && systemctl restart gp-hub 2>/dev/null || \
    systemctl restart guardian-posse 2>/dev/null || true
fi

# ── Step 8: Report ack ────────────────────────────────────────────────────────
_report_ack() {
  local s="$1" h="${2:-}"
  log "Step 8/8: Reporting ack: $s"
  curl -sf --max-time 10 -X POST "${HUB_URL}/wup/ack" \
    -H "Content-Type: application/json" \
    -d "{\"nodeId\":\"${NODE_ID}\",\"releaseId\":\"${RELEASE_ID}\",\"status\":\"${s}\",\"health\":\"${h}\",\"piVersion\":\"${RELEASE_VER}\"}" \
    >>"$LOG_FILE" 2>&1 || log "Ack report failed (non-fatal)"
}

_report_ack "$STATUS" "$HEALTH"
log "Done. Status: $STATUS"

[[ "$STATUS" == "applied" ]]
