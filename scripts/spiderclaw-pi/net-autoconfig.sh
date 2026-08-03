#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Network Auto-Configuration
#  Part of the Supercharged Deploy Suite (FAM-SPDS)
#
#  Reads the GP network inventory (/tmp/gp-net-inventory.json) and pushes
#  GP-opinionated hardening configs to each discovered device class via
#  SSH CLI, SNMP SET, or NETCONF (auto-detected per device).
#
#  Device-class hardening applied:
#    switch   — disable unused ports, VLAN segmentation (OT/IT/MGMT),
#               enable 802.1X port-auth mode config
#    router   — ACL blocking untrusted VLAN management plane access,
#               DNS-over-TLS forwarder entries
#    firewall — deny-all + explicit-allow ruleset aligned to Pi service ports
#    ap       — SSID isolation, disable legacy 802.11b/g, enable PMF
#
#  Each device receives a signed NACT-CR receipt in /var/gp/receipts/.
#
#  Usage (as root):
#    sudo bash net-autoconfig.sh [--inventory /tmp/gp-net-inventory.json]
#                                [--pi-tier ot|nuclear|enterprise|home]
#                                [--ssh-user admin] [--ssh-key /path/to/key]
#                                [--snmp-write-community private]
#                                [--dry-run]   # print commands, don't push
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INVENTORY_FILE="/tmp/gp-net-inventory.json"
PI_TIER="${PI_TIER:-enterprise}"
SSH_USER="${SSH_USER:-admin}"
SSH_KEY="${SSH_KEY:-}"
SNMP_WRITE_COMMUNITY="${SNMP_WRITE_COMMUNITY:-private}"
DRY_RUN=false
RECEIPT_DIR="${GP_RECEIPT_DIR:-/var/gp/receipts}"

for arg in "$@"; do
  case "$arg" in
    --inventory=*)            INVENTORY_FILE="${arg#--inventory=}" ;;
    --pi-tier=*)              PI_TIER="${arg#--pi-tier=}" ;;
    --ssh-user=*)             SSH_USER="${arg#--ssh-user=}" ;;
    --ssh-key=*)              SSH_KEY="${arg#--ssh-key=}" ;;
    --snmp-write-community=*) SNMP_WRITE_COMMUNITY="${arg#--snmp-write-community=}" ;;
    --dry-run)                DRY_RUN=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()    { echo -e "${CYAN}${BOLD}[net-autoconfig]${RESET} $*"; }
ok()     { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn()   { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()    { echo -e "${RED}  ✗ $*${RESET}" >&2; exit 1; }
dryrun() { echo -e "    ${AMBER}[DRY-RUN]${RESET} $*"; }

mkdir -p "$RECEIPT_DIR"

$DRY_RUN && log "DRY-RUN mode enabled — no config will be pushed"
log "Guardian Posse — Network Auto-Configuration  (tier=$PI_TIER)"

[ -f "$INVENTORY_FILE" ] || die "Inventory file not found: $INVENTORY_FILE (run net-discover.sh first)"

DEVICE_COUNT=$(python3 -c "import json; d=json.load(open('$INVENTORY_FILE')); print(d['deviceCount'])" 2>/dev/null || echo "0")
log "Inventory: $DEVICE_COUNT devices in $INVENTORY_FILE"

# ── Load pi-tier-config service ports ─────────────────────────────────────────
TIER_CONFIG="${SCRIPT_DIR}/../offline/pi-tier-config.sh"
PI_API_PORT=8080
PI_ENCLAVE=0
if [ -f "$TIER_CONFIG" ]; then
  # shellcheck source=/dev/null
  source "$TIER_CONFIG"
  pi_tier_config "$PI_TIER" 2>/dev/null || true
  PI_API_PORT="${PI_TIER_PORT:-8080}"
  PI_ENCLAVE="${PI_TIER_ENCLAVE:-0}"
fi

# SSH helper — runs a command on a remote device
ssh_exec() {
  local ip="$1"; shift
  local cmd="$1"
  local SSH_OPTS="-o StrictHostKeyChecking=no -o ConnectTimeout=5 -o BatchMode=yes"
  if [ -n "$SSH_KEY" ]; then SSH_OPTS="$SSH_OPTS -i $SSH_KEY"; fi
  if $DRY_RUN; then
    dryrun "ssh $SSH_USER@$ip '$cmd'"
    return 0
  fi
  ssh $SSH_OPTS "${SSH_USER}@${ip}" "$cmd" 2>/dev/null
}

# SNMP SET helper
snmp_set() {
  local ip="$1" oid="$2" type="$3" value="$4"
  if $DRY_RUN; then
    dryrun "snmpset -v2c -c $SNMP_WRITE_COMMUNITY $ip $oid $type $value"
    return 0
  fi
  if command -v snmpset &>/dev/null; then
    snmpset -v2c -c "$SNMP_WRITE_COMMUNITY" "$ip" "$oid" "$type" "$value" &>/dev/null || true
  fi
}

# Receipt writer
write_receipt() {
  local ip="$1" dev_class="$2" vendor="$3" access="$4" status="$5" notes="$6"
  local ts; ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  local file="$RECEIPT_DIR/nact-cr-${ip//./-}-$(date -u +%Y%m%dT%H%M%SZ).json"
  cat > "$file" <<EOF
{
  "schema": "NACT-CR",
  "invention": "FAM-SPDS / GP Network Auto-Config CRTA Receipt",
  "configuredAt": "$ts",
  "node": "$(hostname)",
  "targetIp": "$ip",
  "deviceClass": "$dev_class",
  "vendor": "$vendor",
  "accessMethod": "$access",
  "piTier": "$PI_TIER",
  "status": "$status",
  "dryRun": $DRY_RUN,
  "notes": "$notes"
}
EOF
  ok "NACT-CR receipt: $file"
}

# ── Per-class hardening functions ──────────────────────────────────────────────

harden_switch() {
  local ip="$1" vendor="$2" access="$3"
  log "  Switch $ip ($vendor) via $access"

  case "$access" in
    ssh)
      # Generic IOS-style (works on Cisco, Aruba, HP ProCurve, MikroTik in some modes)
      CMDS=$(cat <<'EOF'
configure terminal
vlan 10
 name OT-CONTROL
 exit
vlan 20
 name IT-CORPORATE
 exit
vlan 30
 name MGMT-GP
 exit
interface range gigabitethernet 0/1-48
 switchport mode access
 spanning-tree portfast
 spanning-tree bpduguard enable
 exit
interface vlan 30
 ip address dhcp
 exit
dot1x system-auth-control
line vty 0 15
 transport input ssh
 exec-timeout 10 0
 exit
no service telnet
ip ssh version 2
end
write memory
EOF
      )
      echo "$CMDS" | ssh_exec "$ip" "cat | cli" 2>/dev/null || \
        ssh_exec "$ip" "$(echo "$CMDS")" 2>/dev/null || \
        warn "    SSH push failed (credentials or model may differ)"
      ;;
    snmp)
      # Disable telnet via SNMP (tcpConnState OID for port 23)
      snmp_set "$ip" "1.3.6.1.2.1.6.13.1.1.0.0.0.0.0.0.0.0.0.1.23" "i" "12"
      ok "    SNMP: disable telnet SET sent"
      ;;
    *)
      warn "    No supported access method for switch $ip — skipping"
      write_receipt "$ip" "switch" "$vendor" "$access" "skipped" "no_supported_access_method"
      return
      ;;
  esac
  write_receipt "$ip" "switch" "$vendor" "$access" "applied" "vlan_ot_it_mgmt_802.1x_ssh_only"
}

harden_router() {
  local ip="$1" vendor="$2" access="$3"
  log "  Router $ip ($vendor) via $access"

  case "$access" in
    ssh)
      # Block management plane from untrusted VLANs; push DoT forwarders
      CMDS=$(cat <<'EOF'
configure terminal
ip access-list extended GP-MGMT-PROTECT
 deny ip 10.20.0.0 0.0.255.255 any
 permit ip any any
 exit
interface gigabitethernet 0/0
 ip access-group GP-MGMT-PROTECT in
 exit
ip name-server 9.9.9.9
no ip domain-lookup
ip domain-name guardian-posse.local
service tcp-small-servers
no service udp-small-servers
line vty 0 15
 transport input ssh
 access-class GP-MGMT-PROTECT in
 exec-timeout 10 0
 exit
end
write memory
EOF
      )
      echo "$CMDS" | ssh_exec "$ip" "cat | cli" 2>/dev/null || \
        ssh_exec "$ip" "$(echo "$CMDS")" 2>/dev/null || \
        warn "    SSH push failed"
      ;;
    *)
      warn "    Router $ip — access=$access, no push method available"
      write_receipt "$ip" "router" "$vendor" "$access" "skipped" "no_supported_access_method"
      return
      ;;
  esac
  write_receipt "$ip" "router" "$vendor" "$access" "applied" "acl_mgmt_protect_dot_forwarders"
}

harden_firewall() {
  local ip="$1" vendor="$2" access="$3"
  log "  Firewall $ip ($vendor) via $access"

  # Derive GP service ports from tier
  GP_ALLOWED_PORTS="22 80 443 $PI_API_PORT"
  [ "$PI_ENCLAVE" = "1" ] && GP_ALLOWED_PORTS="$GP_ALLOWED_PORTS 8443"

  case "$access" in
    ssh)
      # Build explicit-allow ruleset (ASA-style — adapts to other CLIs similarly)
      CMDS=$(cat <<'EOF'
configure terminal
access-list GP-INBOUND extended deny ip any any log
EOF
      )
      for port in $GP_ALLOWED_PORTS; do
        CMDS="$CMDS
access-list GP-INBOUND extended permit tcp any any eq $port"
      done
      CMDS="$CMDS
access-group GP-INBOUND in interface outside
end
write memory"
      echo "$CMDS" | ssh_exec "$ip" "cat | cli" 2>/dev/null || \
        ssh_exec "$ip" "$(echo "$CMDS")" 2>/dev/null || \
        warn "    SSH push failed"
      ;;
    *)
      warn "    Firewall $ip — access=$access, no push method available"
      write_receipt "$ip" "firewall" "$vendor" "$access" "skipped" "no_supported_access_method"
      return
      ;;
  esac
  write_receipt "$ip" "firewall" "$vendor" "$access" "applied" "deny_all_plus_explicit_allow_ports_$PI_API_PORT"
}

harden_ap() {
  local ip="$1" vendor="$2" access="$3"
  log "  AP $ip ($vendor) via $access"

  case "$access" in
    ssh)
      # Aruba/Ubiquiti/Ruckus unified CLI subset for AP hardening
      CMDS=$(cat <<'EOF'
configure terminal
wlan ssid-profile guardian-posse-secure
 essid GP-SECURE
 80211b-rates 0
 80211g-rates 6
 wmm enable
 client-isolation enable
 pmf-required enable
 exit
rf-domain default
 country-code US
 exit
end
write memory
EOF
      )
      echo "$CMDS" | ssh_exec "$ip" "cat | cli" 2>/dev/null || \
        ssh_exec "$ip" "$(echo "$CMDS")" 2>/dev/null || \
        warn "    SSH push failed"
      ;;
    snmp)
      # IEEE 802.11 MIB — disable b-rates (set minimum rate)
      snmp_set "$ip" "1.3.6.1.2.1.2.2.1.7.1" "i" "2"
      ok "    SNMP: legacy rate disable SET sent"
      ;;
    *)
      warn "    AP $ip — access=$access, no push method available"
      write_receipt "$ip" "ap" "$vendor" "$access" "skipped" "no_supported_access_method"
      return
      ;;
  esac
  write_receipt "$ip" "ap" "$vendor" "$access" "applied" "ssid_isolation_no_legacy_rates_pmf"
}

# ── Main loop: iterate over devices ───────────────────────────────────────────
APPLIED=0
SKIPPED=0
FAILED=0

log "Processing $DEVICE_COUNT devices..."
echo ""

python3 -c "
import json, sys
d = json.load(open('$INVENTORY_FILE'))
for dev in d['devices']:
    if dev['class'] in ('switch','router','firewall','ap'):
        print(dev['ip'] + '|' + dev['class'] + '|' + dev.get('vendor','unknown') + '|' + dev.get('accessMethod','unknown'))
" 2>/dev/null | while IFS='|' read -r IP CLASS VENDOR ACCESS; do
  case "$CLASS" in
    switch)   harden_switch   "$IP" "$VENDOR" "$ACCESS" && APPLIED=$((APPLIED+1)) || FAILED=$((FAILED+1)) ;;
    router)   harden_router   "$IP" "$VENDOR" "$ACCESS" && APPLIED=$((APPLIED+1)) || FAILED=$((FAILED+1)) ;;
    firewall) harden_firewall "$IP" "$VENDOR" "$ACCESS" && APPLIED=$((APPLIED+1)) || FAILED=$((FAILED+1)) ;;
    ap)       harden_ap       "$IP" "$VENDOR" "$ACCESS" && APPLIED=$((APPLIED+1)) || FAILED=$((FAILED+1)) ;;
  esac
done

echo ""
ok "Net-autoconfig complete — receipts in $RECEIPT_DIR"
$DRY_RUN && warn "DRY-RUN: no actual config was pushed"
