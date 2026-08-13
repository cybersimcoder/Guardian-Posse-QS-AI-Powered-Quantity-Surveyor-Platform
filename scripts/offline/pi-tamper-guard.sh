#!/usr/bin/env bash
# pi-tamper-guard.sh — Pi self-integrity check + hub tamper report
# GP-#1888 PITG-CR  Pi Tamper Guard Receipt
#
# Regulatory mapping:
#   SI-7   Software & Firmware Integrity (NIST SP 800-53 Rev 5)
#   IR-6   Incident Reporting
#   AU-2   Event Logging
#   SC-28  Protection of Information at Rest
#
# Behaviour:
#   1. Reads the sealed hash file (.pi-script-hashes) — root-owned, 400.
#   2. Re-hashes every Pi script in PI_SCRIPTS_DIR.
#   3. If any script has changed, reports the tamper to the Hub API
#      (POST /api/hub/report-tamper), then exits non-zero.
#   4. If Hub is unreachable and a tamper is detected, FAIL CLOSED —
#      optionally halts the node by writing a halt flag.
#   5. On success (all hashes match) emits a PITG-CR receipt and exits 0.
#
# Usage:
#   sudo bash pi-tamper-guard.sh [--pi-dir DIR] [--hub-url URL] [--node-id ID] [--fail-closed]
#
# Typically run from cron every 15 minutes:
#   */15 * * * * root /opt/pi-scripts/pi-tamper-guard.sh >> /var/log/gp-tamper.log 2>&1

set -euo pipefail

PI_DIR="${GP_PI_DIR:-/opt/pi-scripts}"
HUB_URL="${GP_HUB_URL:-http://localhost:3000}"
NODE_ID="${GP_NODE_ID:-$(hostname)}"
FAIL_CLOSED=0
LOG_TAG="[pi-tamper-guard]"
HASH_FILE="$PI_DIR/.pi-script-hashes"
HALT_FLAG="/tmp/.gp-pi-halt"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --pi-dir)     PI_DIR="$2";    shift 2 ;;
    --hub-url)    HUB_URL="$2";   shift 2 ;;
    --node-id)    NODE_ID="$2";   shift 2 ;;
    --fail-closed) FAIL_CLOSED=1; shift   ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# ── Gate: check if we have been halted ──────────────────────────────────────
if [[ -f "$HALT_FLAG" ]]; then
  echo "$LOG_TAG HALT flag present — refusing to run until cleared by operator." >&2
  exit 1
fi

# ── Check hash file exists ───────────────────────────────────────────────────
if [[ ! -f "$HASH_FILE" ]]; then
  echo "$LOG_TAG WARNING: No hash file found at $HASH_FILE — sealing current state as baseline."
  # First run: create the baseline (root-owned, 400)
  find "$PI_DIR" -maxdepth 2 -type f -name "*.sh" | sort | xargs sha256sum > "$HASH_FILE" 2>/dev/null || true
  chmod 400 "$HASH_FILE"
  chown root:root "$HASH_FILE" 2>/dev/null || true
  echo "$LOG_TAG Baseline sealed: $(wc -l < "$HASH_FILE") scripts."
  exit 0
fi

# ── Verify hashes ────────────────────────────────────────────────────────────
FAIL=0
PASS=0
TAMPER_DETAILS=""

while IFS='  ' read -r expected_hash rel_path; do
  [[ -z "$expected_hash" || -z "$rel_path" ]] && continue
  if [[ ! -f "$rel_path" ]]; then
    FAIL=$((FAIL + 1))
    TAMPER_DETAILS="${TAMPER_DETAILS}MISSING:$rel_path;"
    continue
  fi
  actual_hash=$(sha256sum "$rel_path" | awk '{print $1}')
  if [[ "$actual_hash" == "$expected_hash" ]]; then
    PASS=$((PASS + 1))
  else
    FAIL=$((FAIL + 1))
    TAMPER_DETAILS="${TAMPER_DETAILS}MODIFIED:$rel_path:expected=${expected_hash:0:16}...:actual=${actual_hash:0:16}...;"
  fi
done < "$HASH_FILE"

# ── Compute PITG-CR receipt ──────────────────────────────────────────────────
STATUS="$([[ $FAIL -eq 0 ]] && echo clean || echo tampered)"
PITG_CR=$(echo -n "PITG|${NODE_ID}|${STATUS}|${PASS}|${FAIL}|${TIMESTAMP}" \
          | sha256sum | awk '{print $1}')

# ── Handle clean state ───────────────────────────────────────────────────────
if [[ "$FAIL" -eq 0 ]]; then
  echo "$LOG_TAG ✅ CLEAN — $PASS scripts verified. PITG-CR=$PITG_CR"
  exit 0
fi

# ── Tamper detected — report to hub ─────────────────────────────────────────
echo "$LOG_TAG ❌ TAMPER DETECTED — $FAIL script(s) modified/missing." >&2
echo "$LOG_TAG    Details: $TAMPER_DETAILS" >&2

HUB_REACHABLE=0
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 \
  -X POST "${HUB_URL}/api/hub/report-tamper" \
  -H "Content-Type: application/json" \
  -d "$(cat <<JSON
{
  "nodeId": "$NODE_ID",
  "status": "tampered",
  "pass": $PASS,
  "fail": $FAIL,
  "details": "$TAMPER_DETAILS",
  "pitgCr": "$PITG_CR",
  "ts": "$TIMESTAMP"
}
JSON
)" 2>/dev/null || echo "000")

if [[ "$HTTP_STATUS" == "200" || "$HTTP_STATUS" == "201" ]]; then
  HUB_REACHABLE=1
  echo "$LOG_TAG    Tamper reported to Hub: HTTP $HTTP_STATUS"
else
  echo "$LOG_TAG    WARNING: Could not reach Hub (HTTP $HTTP_STATUS)." >&2
fi

# ── Fail-closed: halt if hub unreachable and tamper detected ─────────────────
if [[ "$FAIL_CLOSED" -eq 1 && "$HUB_REACHABLE" -eq 0 ]]; then
  echo "$LOG_TAG FAIL-CLOSED: Halting Pi operations. Write $HALT_FLAG." >&2
  echo "HALTED_AT=$TIMESTAMP REASON=tamper_hub_unreachable NODE=$NODE_ID PITG_CR=$PITG_CR" > "$HALT_FLAG"
  # Optionally: systemctl stop guardian-pi.service 2>/dev/null || true
fi

exit 1
