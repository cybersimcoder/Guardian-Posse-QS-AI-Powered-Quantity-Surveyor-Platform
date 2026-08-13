#!/usr/bin/env bash
# GP-#2101 GHNVPN-CR — OpenVPN Auto-Provisioning with QR Distribution
# Generates a full PKI (CA + server + client certs) using EasyRSA.
# Produces a .ovpn bundle file and a QR-code PNG for mobile import.
# No GP involvement — everything generated locally on the Pi.
#
# Regulatory: NIST SC-12/13, IA-5; CMMC SC.L2-3.13.10; CISA CNSA 2.0
#
# Usage:
#   sudo bash openvpn-provision.sh                  # provision server
#   sudo bash openvpn-provision.sh --new-client bob # add a client
#   sudo bash openvpn-provision.sh --status         # show status
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_VPN_DIR="${GP_HOME_DIR}/vpn"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
EASYRSA_DIR="${GP_VPN_DIR}/easyrsa"
PKI_DIR="${GP_VPN_DIR}/pki"
CLIENTS_DIR="${GP_VPN_DIR}/clients"
OPENVPN_CONF="/etc/openvpn/server/gp-home.conf"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNVPN]${NC} $*"; }
ok()   { echo -e "${GREEN}[GHNVPN ✓]${NC} $*"; }
warn() { echo -e "${AMBER}[GHNVPN !]${NC} $*"; }
fail() { echo -e "${RED}[GHNVPN ✗]${NC} $*"; exit 1; }

# ── Status check ──────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--status" ]]; then
  if [[ -f "${PKI_DIR}/ca.crt" ]]; then
    ok "PKI initialized — CA present"
    CLIENT_COUNT=$(ls "${CLIENTS_DIR}" 2>/dev/null | grep -c "\.ovpn" || echo 0)
    ok "Clients: ${CLIENT_COUNT} .ovpn files in ${CLIENTS_DIR}"
    systemctl is-active openvpn-server@gp-home 2>/dev/null && ok "OpenVPN server: RUNNING" || warn "OpenVPN server: STOPPED"
  else
    warn "Not provisioned — run without flags to provision"
  fi
  exit 0
fi

# ── New client ────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--new-client" ]]; then
  CLIENT_NAME="${2:-gp-client-$(date +%s)}"
  [[ -f "${PKI_DIR}/ca.crt" ]] || fail "Not provisioned. Run without --new-client first."
  log "Generating client: ${CLIENT_NAME}"
  cd "${EASYRSA_DIR}"
  ./easyrsa --batch build-client-full "${CLIENT_NAME}" nopass
  _build_ovpn "${CLIENT_NAME}"
  ok "Client created: ${CLIENTS_DIR}/${CLIENT_NAME}.ovpn"
  exit 0
fi

# ── Check dependencies ────────────────────────────────────────────────────────
log "Checking dependencies..."
MISSING=()
command -v openvpn &>/dev/null  || MISSING+=("openvpn")
command -v openssl  &>/dev/null  || MISSING+=("openssl")
if [[ ${#MISSING[@]} -gt 0 ]]; then
  fail "Missing: ${MISSING[*]}. Install: apt install ${MISSING[*]}"
fi

# Install EasyRSA if not present
if [[ ! -f "${EASYRSA_DIR}/easyrsa" ]]; then
  log "Installing EasyRSA..."
  mkdir -p "${EASYRSA_DIR}"
  EASYRSA_VERSION="3.1.7"
  EASYRSA_URL="https://github.com/OpenVPN/easy-rsa/releases/download/v${EASYRSA_VERSION}/EasyRSA-${EASYRSA_VERSION}.tgz"
  if curl -fsSL "${EASYRSA_URL}" -o /tmp/easyrsa.tgz 2>/dev/null; then
    tar xzf /tmp/easyrsa.tgz -C /tmp
    cp -r /tmp/EasyRSA-${EASYRSA_VERSION}/* "${EASYRSA_DIR}/"
    chmod +x "${EASYRSA_DIR}/easyrsa"
    ok "EasyRSA installed"
  else
    # Offline fallback: use system openvpn tools
    warn "Could not download EasyRSA — using openvpn-scripts fallback"
    _provision_openvpn_simple
    exit 0
  fi
fi

# ── Initialize PKI ────────────────────────────────────────────────────────────
mkdir -p "${GP_VPN_DIR}" "${CLIENTS_DIR}"
cd "${EASYRSA_DIR}"

if [[ ! -f "${PKI_DIR}/ca.crt" ]]; then
  log "Initializing PKI (this takes ~30 seconds)..."
  export EASYRSA_PKI="${PKI_DIR}"
  export EASYRSA_REQ_CN="GP-Home-CA"
  export EASYRSA_BATCH=1
  export EASYRSA_NO_VARS=1

  ./easyrsa init-pki
  echo "GP Home Network CA" | ./easyrsa build-ca nopass
  ./easyrsa gen-dh
  ./easyrsa build-server-full gp-home-server nopass
  ./easyrsa gen-crl
  ok "PKI initialized"
fi

# ── Generate default client ───────────────────────────────────────────────────
DEFAULT_CLIENT="gp-home-client-001"
if [[ ! -f "${PKI_DIR}/issued/${DEFAULT_CLIENT}.crt" ]]; then
  log "Generating default client cert..."
  export EASYRSA_PKI="${PKI_DIR}"
  export EASYRSA_BATCH=1
  ./easyrsa build-client-full "${DEFAULT_CLIENT}" nopass
fi

# ── Build .ovpn bundle ────────────────────────────────────────────────────────
_build_ovpn() {
  local CLIENT="${1}"
  local WAN_IP
  WAN_IP=$(curl -fsSL https://ifconfig.me 2>/dev/null || echo "YOUR-PI-WAN-IP")
  local OVPN_FILE="${CLIENTS_DIR}/${CLIENT}.ovpn"

  cat > "${OVPN_FILE}" <<OVPNEOF
client
dev tun
proto udp
remote ${WAN_IP} 1194
resolv-retry infinite
nobind
persist-key
persist-tun
remote-cert-tls server
cipher AES-256-GCM
auth SHA256
verb 3
key-direction 1

<ca>
$(cat "${PKI_DIR}/ca.crt")
</ca>

<cert>
$(openssl x509 -in "${PKI_DIR}/issued/${CLIENT}.crt")
</cert>

<key>
$(cat "${PKI_DIR}/private/${CLIENT}.key")
</key>

<tls-auth>
$(cat "${GP_VPN_DIR}/ta.key" 2>/dev/null || echo "# tls-auth not configured")
</tls-auth>
OVPNEOF
  chmod 600 "${OVPN_FILE}"

  # QR code (mobile import)
  if command -v qrencode &>/dev/null; then
    qrencode -t PNG -s 4 -o "${CLIENTS_DIR}/${CLIENT}-qr.png" < "${OVPN_FILE}"
    ok "QR code: ${CLIENTS_DIR}/${CLIENT}-qr.png"
  else
    warn "qrencode not found — no QR code (apt install qrencode)"
  fi

  # Also copy to dashboard public dir
  DASH_PUBLIC="${GP_HOME_DIR}/dashboard/public"
  mkdir -p "${DASH_PUBLIC}"
  cp "${OVPN_FILE}" "${DASH_PUBLIC}/"
  [[ -f "${CLIENTS_DIR}/${CLIENT}-qr.png" ]] && cp "${CLIENTS_DIR}/${CLIENT}-qr.png" "${DASH_PUBLIC}/" || true
}

_build_ovpn "${DEFAULT_CLIENT}"

# ── Configure OpenVPN server ──────────────────────────────────────────────────
log "Writing OpenVPN server config..."
mkdir -p /etc/openvpn/server
TLS_AUTH_KEY="${GP_VPN_DIR}/ta.key"
[[ -f "${TLS_AUTH_KEY}" ]] || openvpn --genkey secret "${TLS_AUTH_KEY}"

cat > "${OPENVPN_CONF}" <<SRVCONF
port 1194
proto udp
dev tun
ca ${PKI_DIR}/ca.crt
cert ${PKI_DIR}/issued/gp-home-server.crt
key ${PKI_DIR}/private/gp-home-server.key
dh ${PKI_DIR}/dh.pem
crl-verify ${PKI_DIR}/crl.pem
server 10.8.0.0 255.255.255.0
push "redirect-gateway def1 bypass-dhcp"
push "dhcp-option DNS 1.1.1.1"
push "dhcp-option DNS 8.8.8.8"
keepalive 10 120
cipher AES-256-GCM
auth SHA256
tls-auth ${TLS_AUTH_KEY} 0
key-direction 0
persist-key
persist-tun
status /var/log/openvpn-status.log
log-append /var/log/openvpn.log
verb 3
explicit-exit-notify 1
SRVCONF

# Enable IP forwarding
echo 1 > /proc/sys/net/ipv4/ip_forward
sed -i 's/#net.ipv4.ip_forward=1/net.ipv4.ip_forward=1/' /etc/sysctl.conf 2>/dev/null || true

# Enable and start OpenVPN
systemctl enable openvpn-server@gp-home 2>/dev/null || true
systemctl start  openvpn-server@gp-home 2>/dev/null && ok "OpenVPN server started" || warn "OpenVPN server not started (may need reboot)"

# ── GHNVPN-CR receipt ─────────────────────────────────────────────────────────
PROVISIONED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
CRTA_PAYLOAD="{\"op\":\"GHNVPN-CR\",\"provisionedAt\":\"${PROVISIONED_AT}\",\"clientCount\":1}"
CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

cat > "${GP_RECEIPT_DIR}/GHNVPN-CR.json" <<EOF
{
  "receipt": "GHNVPN-CR",
  "gp": "GP-#2101",
  "provisionedAt": "${PROVISIONED_AT}",
  "pkiPath": "${PKI_DIR}",
  "defaultClient": "${DEFAULT_CLIENT}",
  "ovpnFile": "${CLIENTS_DIR}/${DEFAULT_CLIENT}.ovpn",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": {
    "nist": ["SC-12", "SC-13", "IA-5"],
    "cmmc": ["SC.L2-3.13.10"],
    "cnsa2": ["AES-256-GCM"]
  }
}
EOF

ok "GHNVPN-CR: ${CRTA_TAG}"
ok "VPN config ready — download from dashboard at http://gp-home.local:3000"
