#!/usr/bin/env bash
# GP-#2105 GHNLIC-CR — Offline License Activation
# Validates a Whop license key against GP servers.
# On success: writes a local offline receipt that is checked at startup.
# On failure/offline: enters a 7-day grace period before the dashboard
# shows a "complete activation" prompt (never locks out the user abruptly).
#
# Regulatory: NIST IA-2/5; CMMC IA.L2-3.5.1
#
# Usage:
#   sudo bash license-activate.sh --key YOUR_LICENSE_KEY
#   sudo bash license-activate.sh --status
#   sudo bash license-activate.sh --offline-grace   # extend grace period
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
LICENSE_FILE="${GP_HOME_DIR}/license.json"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")
GP_LICENSE_ENDPOINT="${GP_LICENSE_ENDPOINT:-https://gpcybersecurity.com/api/gp-home/license-validate}"
MACHINE_ID=$(cat /etc/machine-id 2>/dev/null || hostname)
GRACE_DAYS=7

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNLIC]${NC} $*"; }
ok()   { echo -e "${GREEN}[GHNLIC ✓]${NC} $*"; }
warn() { echo -e "${AMBER}[GHNLIC !]${NC} $*"; }
fail() { echo -e "${RED}[GHNLIC ✗]${NC} $*"; exit 1; }

# ── Status check ──────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--status" ]]; then
  if [[ -f "${LICENSE_FILE}" ]]; then
    STATUS=$(grep -o '"status":"[^"]*"' "${LICENSE_FILE}" | cut -d'"' -f4)
    KEY=$(grep -o '"key":"[^"]*"' "${LICENSE_FILE}" | cut -d'"' -f4 | sed 's/.\{8\}$/XXXXXXXX/')
    ACTIVATED=$(grep -o '"activatedAt":"[^"]*"' "${LICENSE_FILE}" | cut -d'"' -f4)
    ok "License status: ${STATUS}"
    ok "Key: ${KEY}"
    ok "Activated: ${ACTIVATED}"
    [[ "${STATUS}" == "active" ]] && exit 0 || exit 1
  else
    warn "No license file — not yet activated"
    exit 1
  fi
fi

# ── Grace period extension ────────────────────────────────────────────────────
if [[ "${1:-}" == "--offline-grace" ]]; then
  GRACE_UNTIL=$(date -u -d "+${GRACE_DAYS} days" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || \
                date -u -v+${GRACE_DAYS}d +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || \
                echo "2099-01-01T00:00:00Z")
  cat > "${LICENSE_FILE}" <<EOF
{
  "status": "grace",
  "key": "OFFLINE-GRACE",
  "machineId": "${MACHINE_ID}",
  "activatedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "graceUntil": "${GRACE_UNTIL}",
  "message": "Activate your GP Home Network license at http://gp-home.local:3000"
}
EOF
  ok "Grace period extended to ${GRACE_UNTIL}"
  exit 0
fi

# ── License key argument ──────────────────────────────────────────────────────
KEY=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --key) KEY="$2"; shift 2 ;;
    *) fail "Unknown arg: $1. Usage: $0 --key LICENSE_KEY" ;;
  esac
done

# If already activated and valid, skip
if [[ -f "${LICENSE_FILE}" ]]; then
  STATUS=$(grep -o '"status":"[^"]*"' "${LICENSE_FILE}" | cut -d'"' -f4 || echo "")
  if [[ "${STATUS}" == "active" ]]; then
    ok "License already active — no action needed"
    exit 0
  fi
fi

# If no key provided, try reading from config or env
if [[ -z "${KEY}" ]]; then
  KEY="${GP_LICENSE_KEY:-}"
  [[ -z "${KEY}" ]] && KEY=$(grep -o '"key":"[^"]*"' "${LICENSE_FILE}" 2>/dev/null | cut -d'"' -f4 || echo "")
fi

if [[ -z "${KEY}" ]]; then
  warn "No license key provided — entering grace period"
  bash "$0" --offline-grace
  exit 0
fi

# ── Validate with GP server ───────────────────────────────────────────────────
log "Validating license key with GP servers..."
RESPONSE=""
HTTP_CODE=""

if command -v curl &>/dev/null; then
  RESPONSE=$(curl -fsSL -w "\n%{http_code}" \
    -X POST "${GP_LICENSE_ENDPOINT}" \
    -H "Content-Type: application/json" \
    -d "{\"key\":\"${KEY}\",\"machineId\":\"${MACHINE_ID}\",\"product\":\"gp-home-network\"}" \
    --max-time 10 2>/dev/null) || true
  HTTP_CODE=$(echo "${RESPONSE}" | tail -1)
  BODY=$(echo "${RESPONSE}" | head -n -1)
fi

if [[ "${HTTP_CODE}" == "200" ]]; then
  # Extract fields from response
  PLAN=$(echo "${BODY}" | grep -o '"plan":"[^"]*"' | cut -d'"' -f4 || echo "standard")
  EXPIRES=$(echo "${BODY}" | grep -o '"expiresAt":"[^"]*"' | cut -d'"' -f4 || echo "never")
  ACTIVATED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)

  # Generate local offline receipt (signed with session secret)
  CRTA_PAYLOAD="{\"op\":\"GHNLIC-CR\",\"key\":\"${KEY:0:8}...\",\"machineId\":\"${MACHINE_ID}\",\"plan\":\"${PLAN}\",\"activatedAt\":\"${ACTIVATED_AT}\"}"
  CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

  cat > "${LICENSE_FILE}" <<EOF
{
  "status": "active",
  "key": "${KEY}",
  "machineId": "${MACHINE_ID}",
  "plan": "${PLAN}",
  "activatedAt": "${ACTIVATED_AT}",
  "expiresAt": "${EXPIRES}",
  "crtaTag": "${CRTA_TAG}"
}
EOF
  chmod 600 "${LICENSE_FILE}"

  cat > "${GP_RECEIPT_DIR}/GHNLIC-CR.json" <<EOF
{
  "receipt": "GHNLIC-CR",
  "gp": "GP-#2105",
  "machineId": "${MACHINE_ID}",
  "plan": "${PLAN}",
  "activatedAt": "${ACTIVATED_AT}",
  "expiresAt": "${EXPIRES}",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": { "nist": ["IA-2", "IA-5"] }
}
EOF

  ok "GHNLIC-CR: ${CRTA_TAG}"
  ok "License ACTIVE — Plan: ${PLAN} | Expires: ${EXPIRES}"
else
  warn "Could not reach GP license server (HTTP ${HTTP_CODE:-offline})"
  warn "Entering ${GRACE_DAYS}-day grace period"
  bash "$0" --offline-grace
fi
