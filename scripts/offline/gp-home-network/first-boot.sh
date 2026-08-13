#!/usr/bin/env bash
# GP-#2100 GHNFB-CR — GP Home Network First-Boot Sovereign Provisioning
# Runs once on first boot via systemd one-shot service.
# Orchestrates all provisioning steps: hostname, OpenVPN, WireGuard,
# VLAN config, mDNS, dashboard service start, and CRTA receipt.
#
# Regulatory: NIST SP 800-53 SC-12/13, IA-5, CM-6; IEC 62443 §4.3.3.6
#
# Usage: sudo bash first-boot.sh [--force]
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
GP_CONFIG="${GP_HOME_DIR}/config.json"
GP_LOG="/var/log/gp-home-first-boot.log"
FIRST_BOOT_MARKER="${GP_HOME_DIR}/.first-boot-complete"
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ── Colour output ─────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

log()  { echo -e "${CYAN}[GHNFB]${NC} $*" | tee -a "${GP_LOG}"; }
ok()   { echo -e "${GREEN}[GHNFB ✓]${NC} $*" | tee -a "${GP_LOG}"; }
warn() { echo -e "${AMBER}[GHNFB !]${NC} $*" | tee -a "${GP_LOG}"; }
fail() { echo -e "${RED}[GHNFB ✗]${NC} $*" | tee -a "${GP_LOG}"; exit 1; }

# ── Guard: already provisioned? ───────────────────────────────────────────────
if [[ -f "${FIRST_BOOT_MARKER}" ]] && [[ "${1:-}" != "--force" ]]; then
  ok "First-boot already complete. Use --force to re-run."
  exit 0
fi

mkdir -p "${GP_HOME_DIR}" "${GP_RECEIPT_DIR}"
exec &> >(tee -a "${GP_LOG}")

log "═══════════════════════════════════════════════"
log "  GP HOME NETWORK — FIRST BOOT PROVISIONING"
log "  GP-#2100 GHNFB-CR · $(date -u +%Y-%m-%dT%H:%M:%SZ)"
log "═══════════════════════════════════════════════"

# ── Step 1: Hostname ──────────────────────────────────────────────────────────
log "Step 1/8: Setting hostname..."
CURRENT_HOSTNAME=$(hostname)
if [[ "${CURRENT_HOSTNAME}" != "gp-home" ]]; then
  hostnamectl set-hostname gp-home 2>/dev/null || echo "gp-home" > /etc/hostname
  sed -i "s/${CURRENT_HOSTNAME}/gp-home/g" /etc/hosts 2>/dev/null || true
  ok "Hostname set to gp-home"
else
  ok "Hostname already gp-home"
fi

# ── Step 2: Generate session secret ──────────────────────────────────────────
log "Step 2/8: Generating session secret..."
SESSION_SECRET_FILE="${GP_HOME_DIR}/.session-secret"
if [[ ! -f "${SESSION_SECRET_FILE}" ]]; then
  openssl rand -hex 32 > "${SESSION_SECRET_FILE}"
  chmod 600 "${SESSION_SECRET_FILE}"
  ok "Session secret generated"
else
  ok "Session secret exists"
fi
SESSION_SECRET=$(cat "${SESSION_SECRET_FILE}")

# ── Step 3: Wait for network ──────────────────────────────────────────────────
log "Step 3/8: Waiting for network..."
TRIES=0
until ping -c1 -W2 8.8.8.8 &>/dev/null || [[ ${TRIES} -ge 15 ]]; do
  TRIES=$((TRIES+1))
  warn "No internet yet (attempt ${TRIES}/15)..."
  sleep 4
done
if [[ ${TRIES} -ge 15 ]]; then
  warn "No internet detected — continuing in offline mode."
fi

# ── Step 4: mDNS (avahi) ─────────────────────────────────────────────────────
log "Step 4/8: Configuring mDNS..."
if command -v avahi-daemon &>/dev/null; then
  systemctl enable avahi-daemon 2>/dev/null && systemctl start avahi-daemon 2>/dev/null || true
  ok "avahi-daemon enabled — device reachable at gp-home.local"
else
  warn "avahi-daemon not found — install via: apt install avahi-daemon"
fi

# ── Step 5: OpenVPN provisioning ─────────────────────────────────────────────
log "Step 5/8: Provisioning OpenVPN..."
if [[ -f "${SCRIPTS_DIR}/openvpn-provision.sh" ]]; then
  bash "${SCRIPTS_DIR}/openvpn-provision.sh" && ok "OpenVPN provisioned" || warn "OpenVPN provision failed — run manually"
else
  warn "openvpn-provision.sh not found — skipping"
fi

# ── Step 6: VLAN config ───────────────────────────────────────────────────────
log "Step 6/8: Configuring VLANs..."
if [[ -f "${SCRIPTS_DIR}/vlan-config.sh" ]]; then
  bash "${SCRIPTS_DIR}/vlan-config.sh" --auto && ok "VLAN segmentation applied" || warn "VLAN config failed — run manually"
else
  warn "vlan-config.sh not found — skipping"
fi

# ── Step 7: License activation ────────────────────────────────────────────────
log "Step 7/8: Activating license..."
if [[ -f "${SCRIPTS_DIR}/license-activate.sh" ]]; then
  bash "${SCRIPTS_DIR}/license-activate.sh" || warn "License activation deferred — complete via dashboard"
else
  warn "license-activate.sh not found — activate via dashboard"
fi

# ── Step 8: Dashboard service ─────────────────────────────────────────────────
log "Step 8/8: Starting dashboard service..."
SYSTEMD_DIR="${SCRIPTS_DIR}/systemd"
if [[ -f "${SYSTEMD_DIR}/gp-home-dashboard.service" ]]; then
  cp "${SYSTEMD_DIR}/gp-home-dashboard.service" /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable gp-home-dashboard
  systemctl start gp-home-dashboard && ok "Dashboard started at http://gp-home.local:3000" || warn "Dashboard start failed"
else
  # Fallback: start directly
  if command -v node &>/dev/null && [[ -f "${SCRIPTS_DIR}/dashboard-server.js" ]]; then
    nohup node "${SCRIPTS_DIR}/dashboard-server.js" >> /var/log/gp-home-dashboard.log 2>&1 &
    ok "Dashboard started (background) at http://gp-home.local:3000"
  else
    warn "Dashboard service could not start — node not found or server missing"
  fi
fi

# ── Self-diagnostic daemon ────────────────────────────────────────────────────
if [[ -f "${SYSTEMD_DIR}/gp-home-diagnostic.service" ]]; then
  cp "${SYSTEMD_DIR}/gp-home-diagnostic.service" /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable gp-home-diagnostic
  systemctl start gp-home-diagnostic || true
fi

# ── GHNFB-CR receipt ─────────────────────────────────────────────────────────
MACHINE_ID=$(cat /etc/machine-id 2>/dev/null || hostname)
PROVISIONED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
RECEIPT_PAYLOAD="{\"op\":\"GHNFB-CR\",\"machineId\":\"${MACHINE_ID}\",\"provisionedAt\":\"${PROVISIONED_AT}\",\"version\":\"1.0.0\"}"
CRTA_TAG=$(echo -n "${RECEIPT_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

cat > "${GP_RECEIPT_DIR}/GHNFB-CR.json" <<EOF
{
  "receipt": "GHNFB-CR",
  "gp": "GP-#2100",
  "machineId": "${MACHINE_ID}",
  "provisionedAt": "${PROVISIONED_AT}",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": {
    "nist": ["SC-12", "SC-13", "IA-5", "CM-6"],
    "iec62443": ["4.3.3.6"]
  }
}
EOF

# Mark first boot complete
touch "${FIRST_BOOT_MARKER}"
chmod 444 "${FIRST_BOOT_MARKER}"

log "═══════════════════════════════════════════════"
ok "GHNFB-CR: ${CRTA_TAG}"
ok "GP Home Network provisioned — open http://gp-home.local:3000"
log "═══════════════════════════════════════════════"
