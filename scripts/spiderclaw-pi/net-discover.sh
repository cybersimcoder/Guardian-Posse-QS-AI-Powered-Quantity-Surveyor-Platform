#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Network Hardware Discovery
#  Part of the Supercharged Deploy Suite (FAM-SPDS)
#
#  Discovers and classifies network devices on the local segment via:
#    1. ARP scan    — live host enumeration on local subnet
#    2. LLDP/CDP    — passive 5-second sniff for management frames
#    3. SNMP        — sysDescr poll for managed devices
#    4. OUI + pattern matching — classify as switch / router / firewall / ap
#
#  Emits: /tmp/gp-net-inventory.json
#
#  Usage (as root):
#    sudo bash net-discover.sh [--iface eth0] [--output /tmp/gp-net-inventory.json]
#                              [--snmp-community public] [--timeout 5]
#                              [--quiet]
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

OUTPUT_FILE="/tmp/gp-net-inventory.json"
SNMP_COMMUNITY="${SNMP_COMMUNITY:-public}"
LLDP_TIMEOUT=5
QUIET=false
IFACE=""

for arg in "$@"; do
  case "$arg" in
    --output=*)           OUTPUT_FILE="${arg#--output=}" ;;
    --snmp-community=*)   SNMP_COMMUNITY="${arg#--snmp-community=}" ;;
    --timeout=*)          LLDP_TIMEOUT="${arg#--timeout=}" ;;
    --iface=*)            IFACE="${arg#--iface=}" ;;
    --quiet)              QUIET=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { $QUIET || echo -e "${CYAN}${BOLD}[net-discover]${RESET} $*"; }
ok()   { $QUIET || echo -e "${GREEN}  ✓ $*${RESET}"; }
warn() { $QUIET || echo -e "${AMBER}  ⚠ $*${RESET}"; }
info() { $QUIET || echo -e "    $*"; }

RECEIPT_DIR="${GP_RECEIPT_DIR:-/var/gp/receipts}"
mkdir -p "$RECEIPT_DIR"
TMPDIR_NET=$(mktemp -d)
trap 'rm -rf "$TMPDIR_NET"' EXIT

log "Guardian Posse — Network Hardware Discovery"

# ── Detect primary interface if not specified ──────────────────────────────────
if [ -z "$IFACE" ]; then
  IFACE=$(ip route show default 2>/dev/null | awk '/default via/{print $5; exit}' || \
          ls /sys/class/net/ | grep -v lo | grep -v wlan | head -1 || echo "eth0")
fi
log "Interface: $IFACE"

# ── Local subnet ──────────────────────────────────────────────────────────────
LOCAL_SUBNET=$(ip -o -f inet addr show "$IFACE" 2>/dev/null | awk '{print $4}' | head -1 || echo "")
LOCAL_IP=$(ip -o -f inet addr show "$IFACE" 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1 || echo "")
log "Subnet: ${LOCAL_SUBNET:-unknown}  Local IP: ${LOCAL_IP:-unknown}"

# ── OUI database (top managed-device prefixes) ────────────────────────────────
declare -A OUI_MAP=(
  ["00:1a:a0"]="cisco:switch"    ["00:1b:d4"]="cisco:switch"
  ["00:23:ac"]="cisco:switch"    ["f0:9e:63"]="cisco:switch"
  ["d4:ad:71"]="cisco:switch"    ["00:1e:7a"]="cisco:router"
  ["00:13:c4"]="cisco:router"    ["00:0c:f1"]="cisco:router"
  ["a0:b4:39"]="juniper:switch"  ["2c:6b:f5"]="juniper:router"
  ["00:90:69"]="juniper:router"  ["44:4c:a8"]="aruba:ap"
  ["24:de:c6"]="aruba:ap"        ["70:3a:0e"]="aruba:ap"
  ["d8:c7:c8"]="ubiquiti:ap"     ["fc:ec:da"]="ubiquiti:ap"
  ["04:18:d6"]="ubiquiti:switch" ["e0:63:da"]="ubiquiti:switch"
  ["28:c6:8e"]="fortinet:firewall" ["00:09:0f"]="fortinet:firewall"
  ["a0:1b:29"]="paloalto:firewall" ["00:1b:17"]="paloalto:firewall"
  ["10:4f:58"]="sonicwall:firewall" ["d4:f5:ef"]="meraki:switch"
  ["e8:65:49"]="meraki:switch"   ["00:18:ba"]="meraki:ap"
  ["88:dc:96"]="ruckus:ap"       ["e4:c7:22"]="ruckus:ap"
  ["b0:aa:77"]="hp:switch"       ["00:17:a4"]="hp:switch"
  ["3c:d9:2b"]="hp:switch"       ["00:15:e9"]="dell:switch"
  ["24:b6:fd"]="mikrotik:router" ["64:d1:54"]="mikrotik:router"
  ["dc:9f:db"]="mikrotik:switch" ["b8:27:eb"]="raspberry_pi:host"
  ["dc:a6:32"]="raspberry_pi:host" ["e4:5f:01"]="raspberry_pi:host"
)

# SNMP sysDescr patterns → device class
declare -A SYSDESC_CLASS=(
  ["[Cc]isco.*[Cc]atalyst"]="switch"
  ["[Cc]isco.*[Nn][Xx][Oo][Ss]"]="switch"
  ["[Cc]isco.*[Ii][Oo][Ss]-[Xx][Ee]"]="router"
  ["[Cc]isco.*[Aa][Ss][Aa]"]="firewall"
  ["[Jj]uniper.*[Ee][Xx][0-9]"]="switch"
  ["[Jj]uniper.*[Ss][Rr][Xx]"]="firewall"
  ["[Jj]uniper.*[Mm][Xx]"]="router"
  ["[Ff]ort[Ii]net\|[Ff]ortigate"]="firewall"
  ["[Pp]alo.*[Aa]lto\|[Pp]aloAlto"]="firewall"
  ["[Ss]onic[Ww][Aa][Ll][Ll]"]="firewall"
  ["[Uu]biquiti\|[Uu]nifi.*[Ss]witch"]="switch"
  ["[Uu]nifi.*[Aa][Pp]\|[Uu]biquiti.*[Aa]ir"]="ap"
  ["[Aa]ruba.*[Aa][Pp]\|ArubaOS"]="ap"
  ["[Rr]uckus"]="ap"
  ["[Mm]eraki.*[Mm][Ss]"]="switch"
  ["[Mm]eraki.*[Mm][Rr]"]="ap"
  ["[Mm]ik[Rr][Oo][Tt]ik\|[Rr]outer[Oo][Ss]"]="router"
  ["[Ll]inux.*[Rr]outer\|[Dd][Dd]-[Ww][Rr][Tt]\|[Oo]pen[Ww][Rr][Tt]"]="router"
  ["[Pp]f[Ss]ense\|[Oo]pn[Ss]ense\|[Ii]pfire"]="firewall"
)

# ── Step 1: ARP scan ──────────────────────────────────────────────────────────
ARP_RESULTS="$TMPDIR_NET/arp-results.txt"
log "Step 1/3: ARP scan on $LOCAL_SUBNET..."

if command -v arp-scan &>/dev/null && [ -n "$LOCAL_SUBNET" ]; then
  arp-scan --localnet --interface="$IFACE" 2>/dev/null | \
    grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' | \
    awk '{print $1, $2}' > "$ARP_RESULTS" || true
  ARP_COUNT=$(wc -l < "$ARP_RESULTS" || echo 0)
  ok "ARP scan: $ARP_COUNT hosts found"
else
  warn "arp-scan not available — using ARP cache"
  arp -n 2>/dev/null | grep -v 'incomplete\|Address' | awk '{print $1, $3}' > "$ARP_RESULTS" || true
  # Also try ip neigh
  ip neigh show 2>/dev/null | awk '$3 == "lladdr" {print $1, $5}' >> "$ARP_RESULTS" || true
  # Deduplicate
  sort -u "$ARP_RESULTS" > "$TMPDIR_NET/arp-dedup.txt" && mv "$TMPDIR_NET/arp-dedup.txt" "$ARP_RESULTS"
  ARP_COUNT=$(wc -l < "$ARP_RESULTS" || echo 0)
  ok "ARP cache: $ARP_COUNT entries"
fi

# ── Step 2: Passive LLDP/CDP sniff ────────────────────────────────────────────
LLDP_FILE="$TMPDIR_NET/lldp-raw.txt"
log "Step 2/3: Passive LLDP/CDP sniff (${LLDP_TIMEOUT}s on $IFACE)..."

if command -v tcpdump &>/dev/null; then
  # Capture LLDP (01:80:c2:00:00:0e) and CDP (01:00:0c:cc:cc:cc)
  timeout "$LLDP_TIMEOUT" tcpdump -i "$IFACE" -xx -n \
    '(ether dst 01:80:c2:00:00:0e) or (ether dst 01:00:0c:cc:cc:cc)' \
    2>/dev/null > "$LLDP_FILE" || true

  LLDP_LINES=$(wc -l < "$LLDP_FILE" || echo 0)
  if [ "$LLDP_LINES" -gt 0 ]; then
    ok "LLDP/CDP: $LLDP_LINES lines captured (management frames present)"
  else
    ok "LLDP/CDP: no frames in ${LLDP_TIMEOUT}s window"
  fi
else
  warn "tcpdump not available — LLDP/CDP passive sniff skipped"
  touch "$LLDP_FILE"
fi

# Parse system name from LLDP text (best-effort ASCII extraction)
LLDP_NAMES="$TMPDIR_NET/lldp-names.txt"
strings "$LLDP_FILE" 2>/dev/null | grep -Ei '[a-z]{3,}\-[a-z0-9]+|SW[0-9]+|RT[0-9]+|FW[0-9]+' \
  | head -20 > "$LLDP_NAMES" || touch "$LLDP_NAMES"

# ── Step 3: SNMP sysDescr poll ────────────────────────────────────────────────
SNMP_FILE="$TMPDIR_NET/snmp-results.txt"
log "Step 3/3: SNMP sysDescr poll (community=$SNMP_COMMUNITY)..."

if command -v snmpget &>/dev/null && [ -s "$ARP_RESULTS" ]; then
  while IFS= read -r line; do
    IP=$(echo "$line" | awk '{print $1}')
    [ -z "$IP" ] && continue
    SYSDESC=$(timeout 2 snmpget -v2c -c "$SNMP_COMMUNITY" "$IP" \
      1.3.6.1.2.1.1.1.0 2>/dev/null | grep -oP 'STRING: \K.*' | head -1 || true)
    if [ -n "$SYSDESC" ]; then
      echo "$IP|$SYSDESC" >> "$SNMP_FILE"
    fi
  done < "$ARP_RESULTS"
  SNMP_COUNT=$(wc -l < "$SNMP_FILE" 2>/dev/null || echo 0)
  ok "SNMP: $SNMP_COUNT devices responded"
else
  warn "snmpget not available or no ARP results — SNMP poll skipped"
  touch "$SNMP_FILE"
fi

# ── Step 4: Build inventory ────────────────────────────────────────────────────
log "Building device inventory..."

DEVICES_JSON="["
FIRST=true
DEVICE_COUNT=0

while IFS= read -r line; do
  IP=$(echo "$line" | awk '{print $1}')
  MAC=$(echo "$line" | awk '{print $2}' | tr '[:upper:]' '[:lower:]')
  [ -z "$IP" ] || [ -z "$MAC" ] && continue

  VENDOR="unknown"
  CLASS="unknown"
  SYSDESC_VAL=""
  ACCESS_METHOD="unknown"

  # OUI lookup (first 3 octets)
  OUI=$(echo "$MAC" | cut -d: -f1-3)
  OUI_ENTRY="${OUI_MAP[$OUI]:-}"
  if [ -n "$OUI_ENTRY" ]; then
    VENDOR=$(echo "$OUI_ENTRY" | cut -d: -f1)
    CLASS=$(echo "$OUI_ENTRY" | cut -d: -f2)
  fi

  # SNMP sysDescr override
  SNMP_ENTRY=$(grep "^$IP|" "$SNMP_FILE" 2>/dev/null | head -1 | cut -d'|' -f2 || true)
  if [ -n "$SNMP_ENTRY" ]; then
    SYSDESC_VAL="$SNMP_ENTRY"
    for PATTERN in "${!SYSDESC_CLASS[@]}"; do
      if echo "$SNMP_ENTRY" | grep -Eq "$PATTERN"; then
        CLASS="${SYSDESC_CLASS[$PATTERN]}"
        break
      fi
    done
  fi

  # Access method detection
  if timeout 1 bash -c "echo >/dev/tcp/$IP/22" 2>/dev/null; then
    ACCESS_METHOD="ssh"
  elif timeout 1 bash -c "echo >/dev/tcp/$IP/830" 2>/dev/null; then
    ACCESS_METHOD="netconf"
  elif [ -n "$SNMP_ENTRY" ]; then
    ACCESS_METHOD="snmp"
  fi

  # Escape for JSON
  SYSDESC_ESCAPED=$(echo "$SYSDESC_VAL" | sed 's/\\/\\\\/g; s/"/\\"/g')
  VENDOR_ESCAPED=$(echo "$VENDOR" | sed 's/"/\\"/g')

  if $FIRST; then FIRST=false; else DEVICES_JSON="${DEVICES_JSON},"; fi
  DEVICES_JSON="${DEVICES_JSON}
  {
    \"ip\": \"$IP\",
    \"mac\": \"$MAC\",
    \"vendor\": \"$VENDOR_ESCAPED\",
    \"class\": \"$CLASS\",
    \"sysDescr\": \"$SYSDESC_ESCAPED\",
    \"accessMethod\": \"$ACCESS_METHOD\"
  }"
  DEVICE_COUNT=$((DEVICE_COUNT + 1))
done < "$ARP_RESULTS"

DEVICES_JSON="${DEVICES_JSON}
]"

# ── Step 5: Emit inventory JSON ───────────────────────────────────────────────
DISC_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
mkdir -p "$(dirname "$OUTPUT_FILE")"

cat > "$OUTPUT_FILE" <<EOF
{
  "schema": "GP-NET-INVENTORY-v1",
  "discoveredAt": "$DISC_TS",
  "node": "$(hostname)",
  "iface": "$IFACE",
  "localSubnet": "$LOCAL_SUBNET",
  "localIp": "$LOCAL_IP",
  "deviceCount": $DEVICE_COUNT,
  "devices": $DEVICES_JSON
}
EOF

ok "Inventory written: $OUTPUT_FILE ($DEVICE_COUNT devices)"

# Class summary
SWITCHES=$(python3 -c "import json; d=json.load(open('$OUTPUT_FILE')); print(sum(1 for x in d['devices'] if x['class']=='switch'))" 2>/dev/null || echo "?")
ROUTERS=$(python3 -c "import json; d=json.load(open('$OUTPUT_FILE')); print(sum(1 for x in d['devices'] if x['class']=='router'))" 2>/dev/null || echo "?")
FIREWALLS=$(python3 -c "import json; d=json.load(open('$OUTPUT_FILE')); print(sum(1 for x in d['devices'] if x['class']=='firewall'))" 2>/dev/null || echo "?")
APS=$(python3 -c "import json; d=json.load(open('$OUTPUT_FILE')); print(sum(1 for x in d['devices'] if x['class']=='ap'))" 2>/dev/null || echo "?")
UNKNOWN=$(python3 -c "import json; d=json.load(open('$OUTPUT_FILE')); print(sum(1 for x in d['devices'] if x['class']=='unknown'))" 2>/dev/null || echo "?")

echo ""
echo -e "${BOLD}  ┌─ Network Inventory Summary ───────────────────┐${RESET}"
printf "  │  %-20s %-26s│\n" "Total devices:"  "$DEVICE_COUNT"
printf "  │  %-20s %-26s│\n" "Switches:"        "$SWITCHES"
printf "  │  %-20s %-26s│\n" "Routers:"         "$ROUTERS"
printf "  │  %-20s %-26s│\n" "Firewalls:"       "$FIREWALLS"
printf "  │  %-20s %-26s│\n" "Access Points:"   "$APS"
printf "  │  %-20s %-26s│\n" "Unclassified:"    "$UNKNOWN"
echo -e "  └────────────────────────────────────────────────┘"
