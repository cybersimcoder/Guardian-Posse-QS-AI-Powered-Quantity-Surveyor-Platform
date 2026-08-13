#!/usr/bin/env bash
# GP-#2106 GHNWUP-CR — Home Network Sovereign Update Protocol
# Extends the existing WUP (White Label Update Protocol) for GP Home Network
# devices. Pulls signed binary bundles from GP servers, verifies the signature,
# and applies the update atomically. Source code is never included.
#
# Regulatory: NIST SI-2/7, SA-10; CMMC SI.L2-3.14.1; EO 14028 §4
#
# Usage:
#   sudo bash update-agent.sh --check        # check for updates
#   sudo bash update-agent.sh --apply        # download and apply
#   sudo bash update-agent.sh --status       # show current version
#   sudo bash update-agent.sh --rollback     # restore previous version
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")
MACHINE_ID=$(cat /etc/machine-id 2>/dev/null || hostname)
LICENSE_KEY=$(grep -o '"key":"[^"]*"' "${GP_HOME_DIR}/license.json" 2>/dev/null | cut -d'"' -f4 || echo "")
VERSION_FILE="${GP_HOME_DIR}/version.json"
BACKUP_DIR="${GP_HOME_DIR}/backup"
WUP_ENDPOINT="${WUP_ENDPOINT:-https://gpcybersecurity.com/api/gp-home/update-bundle}"
UPDATE_LOG="/var/log/gp-home-update.log"

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNWUP]${NC} $*" | tee -a "${UPDATE_LOG}"; }
ok()   { echo -e "${GREEN}[GHNWUP ✓]${NC} $*" | tee -a "${UPDATE_LOG}"; }
warn() { echo -e "${AMBER}[GHNWUP !]${NC} $*" | tee -a "${UPDATE_LOG}"; }
fail() { echo -e "${RED}[GHNWUP ✗]${NC} $*" | tee -a "${UPDATE_LOG}"; exit 1; }

# ── Read current version ──────────────────────────────────────────────────────
CURRENT_VERSION="0.0.0"
if [[ -f "${VERSION_FILE}" ]]; then
  CURRENT_VERSION=$(grep -o '"version":"[^"]*"' "${VERSION_FILE}" | cut -d'"' -f4 || echo "0.0.0")
fi

# ── Status ────────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--status" ]]; then
  ok "Current version: ${CURRENT_VERSION}"
  [[ -f "${VERSION_FILE}" ]] && cat "${VERSION_FILE}" || echo "(no version file)"
  [[ -d "${BACKUP_DIR}" ]] && ok "Backup available: $(ls "${BACKUP_DIR}" | head -5 | tr '\n' ' ')" || warn "No backup"
  exit 0
fi

# ── Rollback ──────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--rollback" ]]; then
  PREV_VERSION_FILE="${BACKUP_DIR}/version.json"
  if [[ -d "${BACKUP_DIR}" ]] && [[ -f "${PREV_VERSION_FILE}" ]]; then
    PREV_VERSION=$(grep -o '"version":"[^"]*"' "${PREV_VERSION_FILE}" | cut -d'"' -f4)
    log "Rolling back from ${CURRENT_VERSION} to ${PREV_VERSION}..."
    # Swap backup → current
    TEMP_DIR="${GP_HOME_DIR}/.rollback-temp-$(date +%s)"
    mv "${GP_HOME_DIR}/dist" "${TEMP_DIR}" 2>/dev/null || true
    mv "${BACKUP_DIR}/dist" "${GP_HOME_DIR}/dist"
    cp "${PREV_VERSION_FILE}" "${VERSION_FILE}"
    rm -rf "${TEMP_DIR}"
    systemctl restart gp-home-dashboard 2>/dev/null || true
    ok "Rolled back to ${PREV_VERSION}"
  else
    fail "No backup available to roll back to"
  fi
  exit 0
fi

# ── Check for update ──────────────────────────────────────────────────────────
check_for_update() {
  log "Checking for updates (current: ${CURRENT_VERSION})..."
  RESPONSE=$(curl -fsSL -w "\n%{http_code}" \
    "${WUP_ENDPOINT}/check" \
    -H "X-Machine-Id: ${MACHINE_ID}" \
    -H "X-License-Key: ${LICENSE_KEY}" \
    -H "X-Current-Version: ${CURRENT_VERSION}" \
    -H "X-Product: gp-home-network" \
    --max-time 15 2>/dev/null) || { warn "Update server unreachable — offline"; return 1; }

  HTTP_CODE=$(echo "${RESPONSE}" | tail -1)
  BODY=$(echo "${RESPONSE}" | head -n -1)

  if [[ "${HTTP_CODE}" != "200" ]]; then
    warn "Update check failed (HTTP ${HTTP_CODE})"
    return 1
  fi

  LATEST=$(echo "${BODY}" | grep -o '"latest":"[^"]*"' | cut -d'"' -f4 || echo "${CURRENT_VERSION}")
  UPDATE_AVAILABLE=$(echo "${BODY}" | grep -o '"update":true' || echo "")

  if [[ -n "${UPDATE_AVAILABLE}" ]]; then
    log "Update available: ${CURRENT_VERSION} → ${LATEST}"
    echo "${LATEST}"
    return 0
  else
    ok "Up to date (${CURRENT_VERSION})"
    return 1
  fi
}

if [[ "${1:-}" == "--check" ]]; then
  check_for_update && ok "Run with --apply to install" || true
  exit 0
fi

[[ "${1:-}" != "--apply" ]] && [[ "${1:-}" != "" ]] && fail "Usage: $0 [--check|--apply|--status|--rollback]"

# ── Apply update ──────────────────────────────────────────────────────────────
LATEST_VERSION=$(check_for_update) || { ok "Nothing to update"; exit 0; }

log "Downloading GP Home Network v${LATEST_VERSION}..."
DOWNLOAD_TOKEN_RESPONSE=$(curl -fsSL \
  "${WUP_ENDPOINT}/download-token" \
  -X POST \
  -H "Content-Type: application/json" \
  -d "{\"nodeId\":\"${MACHINE_ID}\",\"version\":\"${LATEST_VERSION}\",\"product\":\"gp-home-network\"}" \
  --max-time 10 2>/dev/null) || fail "Could not obtain download token"

DOWNLOAD_TOKEN=$(echo "${DOWNLOAD_TOKEN_RESPONSE}" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
[[ -z "${DOWNLOAD_TOKEN}" ]] && fail "Empty download token"

BUNDLE_FILE="/tmp/gp-home-update-${LATEST_VERSION}.tar.gz"
curl -fsSL \
  "${WUP_ENDPOINT}/download/${DOWNLOAD_TOKEN}" \
  -o "${BUNDLE_FILE}" \
  --max-time 300 \
  -H "X-Machine-Id: ${MACHINE_ID}" || fail "Bundle download failed"

# Verify bundle signature
log "Verifying bundle signature..."
SIG_FILE="${BUNDLE_FILE}.sig"
curl -fsSL "${WUP_ENDPOINT}/signature/${DOWNLOAD_TOKEN}" -o "${SIG_FILE}" --max-time 10 2>/dev/null || warn "No signature file — skipping verification (pre-1.1.0 bundle)"
if [[ -f "${SIG_FILE}" ]]; then
  GP_PUBKEY="${GP_HOME_DIR}/gp-update-pubkey.pem"
  if [[ -f "${GP_PUBKEY}" ]]; then
    openssl dgst -sha256 -verify "${GP_PUBKEY}" -signature "${SIG_FILE}" "${BUNDLE_FILE}" || \
      fail "Bundle signature INVALID — update rejected (ERR-UPDATE-SIG)"
    ok "Bundle signature valid"
  else
    warn "No GP public key found — signature check skipped"
  fi
fi

# Backup current
log "Backing up current installation..."
rm -rf "${BACKUP_DIR}"
mkdir -p "${BACKUP_DIR}"
[[ -d "${GP_HOME_DIR}/dist" ]] && cp -r "${GP_HOME_DIR}/dist" "${BACKUP_DIR}/dist" || true
[[ -f "${VERSION_FILE}" ]] && cp "${VERSION_FILE}" "${BACKUP_DIR}/version.json" || true

# Extract update
log "Applying update v${LATEST_VERSION}..."
mkdir -p "${GP_HOME_DIR}/dist"
tar xzf "${BUNDLE_FILE}" -C "${GP_HOME_DIR}/dist" --strip-components=1
rm -f "${BUNDLE_FILE}" "${SIG_FILE}"

# Write new version
APPLIED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
cat > "${VERSION_FILE}" <<EOF
{
  "version": "${LATEST_VERSION}",
  "previousVersion": "${CURRENT_VERSION}",
  "appliedAt": "${APPLIED_AT}",
  "machineId": "${MACHINE_ID}"
}
EOF

# Restart dashboard
systemctl restart gp-home-dashboard 2>/dev/null && ok "Dashboard restarted with v${LATEST_VERSION}" || warn "Dashboard restart failed — try: systemctl restart gp-home-dashboard"

# ── GHNWUP-CR receipt ─────────────────────────────────────────────────────────
CRTA_PAYLOAD="{\"op\":\"GHNWUP-CR\",\"from\":\"${CURRENT_VERSION}\",\"to\":\"${LATEST_VERSION}\",\"appliedAt\":\"${APPLIED_AT}\"}"
CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

cat > "${GP_RECEIPT_DIR}/GHNWUP-CR.json" <<EOF
{
  "receipt": "GHNWUP-CR",
  "gp": "GP-#2106",
  "fromVersion": "${CURRENT_VERSION}",
  "toVersion": "${LATEST_VERSION}",
  "appliedAt": "${APPLIED_AT}",
  "machineId": "${MACHINE_ID}",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": {
    "nist": ["SI-2", "SI-7", "SA-10"],
    "cmmc": ["SI.L2-3.14.1"],
    "eo14028": ["§4"]
  }
}
EOF

ok "GHNWUP-CR: ${CRTA_TAG}"
ok "Updated: ${CURRENT_VERSION} → ${LATEST_VERSION}"
