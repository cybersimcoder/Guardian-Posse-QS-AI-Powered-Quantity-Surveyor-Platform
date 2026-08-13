#!/usr/bin/env bash
# GP-#2103 GHNDNS-CR — Dynamic DNS Sovereign Bridge
# Configures dynamic DNS so the Pi is reachable remotely when the home
# IP address changes. Supports DuckDNS (free), Cloudflare, No-IP.
# Emits GHNDNS-CR receipt on successful configuration.
#
# Regulatory: NIST SC-5/7; IEC 62443 §4.3.3.6; CMMC SC.L2-3.13.1
#
# Usage:
#   sudo bash ddns-setup.sh --provider duckdns --token YOUR_TOKEN --domain yourhome
#   sudo bash ddns-setup.sh --provider cloudflare --token YOUR_TOKEN --domain sub.yourdomain.com
#   sudo bash ddns-setup.sh --status
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
DDNS_CONF="${GP_HOME_DIR}/ddns.conf"
DDNS_LOG="/var/log/gp-home-ddns.log"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNDNS]${NC} $*"; }
ok()   { echo -e "${GREEN}[GHNDNS ✓]${NC} $*"; }
warn() { echo -e "${AMBER}[GHNDNS !]${NC} $*"; }
fail() { echo -e "${RED}[GHNDNS ✗]${NC} $*"; exit 1; }

PROVIDER="${PROVIDER:-}"
TOKEN="${TOKEN:-}"
DOMAIN="${DOMAIN:-}"

# ── Argument parsing ──────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --provider) PROVIDER="$2"; shift 2 ;;
    --token)    TOKEN="$2";    shift 2 ;;
    --domain)   DOMAIN="$2";   shift 2 ;;
    --status)
      if [[ -f "${DDNS_CONF}" ]]; then
        ok "DDNS configured:"
        cat "${DDNS_CONF}"
        CURRENT_IP=$(curl -fsSL https://ifconfig.me 2>/dev/null || echo "unknown")
        ok "Current WAN IP: ${CURRENT_IP}"
      else
        warn "DDNS not configured"
      fi
      exit 0
      ;;
    *) fail "Unknown arg: $1" ;;
  esac
done

[[ -z "${PROVIDER}" ]] && fail "Usage: $0 --provider [duckdns|cloudflare|noip] --token TOKEN --domain DOMAIN"
[[ -z "${TOKEN}" ]]    && fail "--token required"
[[ -z "${DOMAIN}" ]]   && fail "--domain required"

CURRENT_IP=$(curl -fsSL https://ifconfig.me 2>/dev/null || fail "Cannot detect WAN IP — no internet?")
log "WAN IP: ${CURRENT_IP}"

# ── Provider-specific update function ────────────────────────────────────────
DDNS_UPDATE_SCRIPT="${GP_HOME_DIR}/ddns-update.sh"

case "${PROVIDER}" in
  duckdns)
    log "Configuring DuckDNS for ${DOMAIN}.duckdns.org..."
    cat > "${DDNS_UPDATE_SCRIPT}" <<'EOF'
#!/usr/bin/env bash
TOKEN=$(cat /opt/gp-home/ddns.conf | grep TOKEN | cut -d= -f2)
DOMAIN=$(cat /opt/gp-home/ddns.conf | grep DOMAIN | cut -d= -f2)
IP=$(curl -fsSL https://ifconfig.me 2>/dev/null)
RESULT=$(curl -fsSL "https://www.duckdns.org/update?domains=${DOMAIN}&token=${TOKEN}&ip=${IP}")
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) DuckDNS update: ${RESULT} (IP=${IP})" >> /var/log/gp-home-ddns.log
EOF
    FQDN="${DOMAIN}.duckdns.org"
    ;;

  cloudflare)
    log "Configuring Cloudflare DDNS for ${DOMAIN}..."
    # Requires a Cloudflare API token with Zone:DNS:Edit permission
    # and the domain is the A record to update
    cat > "${DDNS_UPDATE_SCRIPT}" <<'EOF'
#!/usr/bin/env bash
TOKEN=$(cat /opt/gp-home/ddns.conf | grep TOKEN | cut -d= -f2)
DOMAIN=$(cat /opt/gp-home/ddns.conf | grep DOMAIN | cut -d= -f2)
IP=$(curl -fsSL https://ifconfig.me 2>/dev/null)
# Get zone and record IDs
ZONE_ID=$(curl -fsSL -H "Authorization: Bearer ${TOKEN}" \
  "https://api.cloudflare.com/client/v4/zones?name=${DOMAIN##*.}" \
  | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
RECORD_ID=$(curl -fsSL -H "Authorization: Bearer ${TOKEN}" \
  "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records?type=A&name=${DOMAIN}" \
  | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
curl -fsSL -X PATCH \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  --data "{\"content\":\"${IP}\"}" \
  "https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records/${RECORD_ID}" \
  >> /var/log/gp-home-ddns.log 2>&1
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) Cloudflare update: IP=${IP}" >> /var/log/gp-home-ddns.log
EOF
    FQDN="${DOMAIN}"
    ;;

  noip)
    log "Configuring No-IP DDNS for ${DOMAIN}..."
    cat > "${DDNS_UPDATE_SCRIPT}" <<'EOF'
#!/usr/bin/env bash
TOKEN=$(cat /opt/gp-home/ddns.conf | grep TOKEN | cut -d= -f2)
DOMAIN=$(cat /opt/gp-home/ddns.conf | grep DOMAIN | cut -d= -f2)
IP=$(curl -fsSL https://ifconfig.me 2>/dev/null)
curl -fsSL -u "gphome:${TOKEN}" \
  "https://dynupdate.no-ip.com/nic/update?hostname=${DOMAIN}&myip=${IP}" \
  >> /var/log/gp-home-ddns.log 2>&1
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) No-IP update: IP=${IP}" >> /var/log/gp-home-ddns.log
EOF
    FQDN="${DOMAIN}"
    ;;

  *) fail "Unknown provider '${PROVIDER}'. Use: duckdns | cloudflare | noip" ;;
esac

chmod +x "${DDNS_UPDATE_SCRIPT}"

# ── Write config ──────────────────────────────────────────────────────────────
cat > "${DDNS_CONF}" <<EOF
PROVIDER=${PROVIDER}
TOKEN=${TOKEN}
DOMAIN=${DOMAIN}
FQDN=${FQDN}
CONFIGURED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
EOF
chmod 600 "${DDNS_CONF}"

# ── Cron job (every 5 minutes) ────────────────────────────────────────────────
CRON_LINE="*/5 * * * * root bash ${DDNS_UPDATE_SCRIPT} >> ${DDNS_LOG} 2>&1"
if ! grep -qF "gp-home-ddns" /etc/cron.d/gp-home-ddns 2>/dev/null; then
  echo "${CRON_LINE}" > /etc/cron.d/gp-home-ddns
  ok "Cron job installed — IP will update every 5 minutes"
fi

# First update
log "Running initial DDNS update..."
bash "${DDNS_UPDATE_SCRIPT}"

# Update OpenVPN client configs with new FQDN
CLIENTS_DIR="${GP_HOME_DIR}/vpn/clients"
if [[ -d "${CLIENTS_DIR}" ]]; then
  for OVPN in "${CLIENTS_DIR}"/*.ovpn; do
    [[ -f "${OVPN}" ]] || continue
    sed -i "s/^remote .*/remote ${FQDN} 1194/" "${OVPN}" 2>/dev/null && ok "Updated: ${OVPN##*/}"
  done
fi

# ── GHNDNS-CR receipt ─────────────────────────────────────────────────────────
CONFIGURED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
CRTA_PAYLOAD="{\"op\":\"GHNDNS-CR\",\"provider\":\"${PROVIDER}\",\"fqdn\":\"${FQDN}\",\"configuredAt\":\"${CONFIGURED_AT}\"}"
CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

cat > "${GP_RECEIPT_DIR}/GHNDNS-CR.json" <<EOF
{
  "receipt": "GHNDNS-CR",
  "gp": "GP-#2103",
  "provider": "${PROVIDER}",
  "fqdn": "${FQDN}",
  "currentIp": "${CURRENT_IP}",
  "configuredAt": "${CONFIGURED_AT}",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": {
    "nist": ["SC-5", "SC-7"],
    "iec62443": ["4.3.3.6"]
  }
}
EOF

ok "GHNDNS-CR: ${CRTA_TAG}"
ok "DDNS configured — your Pi is reachable at: ${FQDN}"
ok "VPN remote address updated in all .ovpn files"
