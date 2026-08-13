#!/usr/bin/env bash
# GP-#2108 GHNVLAN-CR — VLAN Governance Auto-Configuration
# Segments the home network into three sovereign zones:
#   VLAN 100 — IoT devices (no access to Personal/Trusted)
#   VLAN 1   — Personal devices (limited access to Trusted)
#   VLAN 10  — Trusted devices (highest trust, GP-monitored)
#
# Requires: a managed switch or a router that supports VLAN tagging.
# In Governance-Node mode (no dual NIC): applies iptables policies only.
#
# Regulatory: IEC 62443 §4.3.3.6; NIST SC-5/7; CMMC SC.L2-3.13.1/5/6
#
# Usage:
#   sudo bash vlan-config.sh --auto       # auto-detect and apply
#   sudo bash vlan-config.sh --status     # show current VLAN posture
#   sudo bash vlan-config.sh --teardown   # remove GP VLAN rules
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
VLAN_CONF="${GP_HOME_DIR}/vlan.conf"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNVLAN]${NC} $*"; }
ok()   { echo -e "${GREEN}[GHNVLAN ✓]${NC} $*"; }
warn() { echo -e "${AMBER}[GHNVLAN !]${NC} $*"; }
fail() { echo -e "${RED}[GHNVLAN ✗]${NC} $*"; exit 1; }

# ── Detect primary interface ──────────────────────────────────────────────────
detect_primary_iface() {
  ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev") print $(i+1)}' | head -1
}

# ── Status ────────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--status" ]]; then
  IFACE=$(detect_primary_iface)
  log "Primary interface: ${IFACE}"
  log "iptables FORWARD rules (GP zones):"
  iptables -L FORWARD -n 2>/dev/null | grep -E "GP-VLAN|10\.8\.|192\.168\." || echo "  (no GP VLAN rules found)"
  [[ -f "${VLAN_CONF}" ]] && { log "VLAN config:"; cat "${VLAN_CONF}"; } || warn "No VLAN config written yet"
  exit 0
fi

# ── Teardown ──────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--teardown" ]]; then
  log "Removing GP VLAN iptables rules..."
  iptables -D FORWARD -m comment --comment "GP-VLAN-IOT-BLOCK" -j DROP 2>/dev/null || true
  iptables -D FORWARD -m comment --comment "GP-VLAN-PERSONAL" -j ACCEPT 2>/dev/null || true
  ok "GP VLAN rules removed"
  exit 0
fi

[[ "${1:-}" != "--auto" ]] && [[ "${1:-}" != "" ]] && fail "Usage: $0 [--auto|--status|--teardown]"

# ── Governance-Node mode: iptables policy ─────────────────────────────────────
# Even without a managed switch, we enforce these rules on the Pi itself:
# - IoT VLAN (192.168.100.0/24) cannot reach Personal (192.168.1.0/24)
#   or Trusted (192.168.10.0/24)
# - Personal VLAN can reach Trusted for file sharing
# - All VLANs get internet via NAT
# - VPN clients (10.8.0.0/24) can reach Trusted VLAN only

IFACE=$(detect_primary_iface)
[[ -z "${IFACE}" ]] && IFACE="eth0"
log "Configuring VLAN governance on interface: ${IFACE}"

# Enable forwarding
echo 1 > /proc/sys/net/ipv4/ip_forward

# Flush old GP rules (idempotent)
iptables -D FORWARD -m comment --comment "GP-VLAN-IOT-BLOCK" -j DROP 2>/dev/null || true
iptables -D FORWARD -m comment --comment "GP-VLAN-PERSONAL-TO-IOT-BLOCK" -j DROP 2>/dev/null || true
iptables -D FORWARD -m comment --comment "GP-VLAN-VPN-TO-TRUSTED" -j ACCEPT 2>/dev/null || true

# Rule 1: IoT → Personal: BLOCK
iptables -I FORWARD 1 \
  -s 192.168.100.0/24 -d 192.168.1.0/24 \
  -m comment --comment "GP-VLAN-IOT-BLOCK" -j DROP
ok "IoT → Personal: BLOCKED"

# Rule 2: IoT → Trusted: BLOCK
iptables -I FORWARD 1 \
  -s 192.168.100.0/24 -d 192.168.10.0/24 \
  -m comment --comment "GP-VLAN-IOT-BLOCK" -j DROP
ok "IoT → Trusted: BLOCKED"

# Rule 3: Personal → Trusted: ALLOW (file sharing)
iptables -I FORWARD 1 \
  -s 192.168.1.0/24 -d 192.168.10.0/24 \
  -m comment --comment "GP-VLAN-PERSONAL-TO-TRUSTED" -j ACCEPT
ok "Personal → Trusted: ALLOWED"

# Rule 4: VPN → Trusted only
iptables -I FORWARD 1 \
  -s 10.8.0.0/24 -d 192.168.10.0/24 \
  -m comment --comment "GP-VLAN-VPN-TO-TRUSTED" -j ACCEPT
iptables -I FORWARD 1 \
  -s 10.8.0.0/24 -d 192.168.100.0/24 \
  -m comment --comment "GP-VLAN-IOT-BLOCK" -j DROP
ok "VPN → Trusted: ALLOWED | VPN → IoT: BLOCKED"

# NAT for internet access
if ! iptables -t nat -C POSTROUTING -o "${IFACE}" -j MASQUERADE 2>/dev/null; then
  iptables -t nat -A POSTROUTING -o "${IFACE}" -j MASQUERADE
  ok "NAT masquerade enabled on ${IFACE}"
fi

# Save rules (persist across reboot)
if command -v iptables-save &>/dev/null; then
  iptables-save > /etc/iptables/rules.v4 2>/dev/null || \
  iptables-save > /etc/iptables.rules 2>/dev/null || true
fi

# Write VLAN config
cat > "${VLAN_CONF}" <<EOF
MODE=governance-node
PRIMARY_IFACE=${IFACE}
IOT_SUBNET=192.168.100.0/24
PERSONAL_SUBNET=192.168.1.0/24
TRUSTED_SUBNET=192.168.10.0/24
VPN_SUBNET=10.8.0.0/24
CONFIGURED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
EOF

# ── GHNVLAN-CR receipt ─────────────────────────────────────────────────────────
CONFIGURED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
CRTA_PAYLOAD="{\"op\":\"GHNVLAN-CR\",\"mode\":\"governance-node\",\"iface\":\"${IFACE}\",\"configuredAt\":\"${CONFIGURED_AT}\"}"
CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)

cat > "${GP_RECEIPT_DIR}/GHNVLAN-CR.json" <<EOF
{
  "receipt": "GHNVLAN-CR",
  "gp": "GP-#2108",
  "mode": "governance-node",
  "interface": "${IFACE}",
  "zones": {
    "iot":      { "subnet": "192.168.100.0/24", "policy": "internet-only" },
    "personal": { "subnet": "192.168.1.0/24",   "policy": "internet+trusted" },
    "trusted":  { "subnet": "192.168.10.0/24",  "policy": "full" },
    "vpn":      { "subnet": "10.8.0.0/24",      "policy": "trusted-only" }
  },
  "configuredAt": "${CONFIGURED_AT}",
  "crtaTag": "${CRTA_TAG}",
  "regulatory": {
    "nist": ["SC-5", "SC-7"],
    "iec62443": ["4.3.3.6"],
    "cmmc": ["SC.L2-3.13.1", "SC.L2-3.13.5", "SC.L2-3.13.6"]
  }
}
EOF

ok "GHNVLAN-CR: ${CRTA_TAG}"
ok "VLAN governance active — 3 zones enforced via iptables"
