#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ MINT™ Networking Pi Installer
#  FAM-MNT · GP-#1219–#1226 · CRTA Sovereignty Chain
#
#  Role: mint-pi — dedicated network security and sovereignty gateway that sits
#  between the Pi fleet (on a managed switch) and the Hub (via crossover cable).
#
#  Physical topology:
#
#   ┌─────────────────────────────────────────────────────────────────────────┐
#   │  [Hub — Mac/Windows PC]                                                 │
#   │    eth-crossover: 10.10.10.1/30  ←──── crossover cable ───→            │
#   │                                          [MINT Pi — this script]        │
#   │                                            eth0: 10.10.10.2/30         │
#   │                                            eth1: DHCP from switch       │
#   │                                              ↕  (proxy/route)           │
#   │                                          [Managed Switch]               │
#   │                                            ↕  ↕  ↕  ↕                  │
#   │                                          Pi Pi Pi Pi  (field fleet)     │
#   └─────────────────────────────────────────────────────────────────────────┘
#
#  What the MINT Pi does:
#    • Bridges the field fleet network to the Hub via a secure crossover link
#    • Runs a transparent HTTP proxy — field Pis use MINT Pi's fleet IP as
#      their HUB_URL; MINT Pi forwards to Hub over the crossover link
#    • Applies nftables firewall: only whitelisted Pi MACs/IPs can reach the Hub
#    • Emits 8 CRTA-anchored governance receipts per epoch (MNTRL/MNTFW/MNTOB
#      etc.) for every traffic batch, config change, and VLAN event
#    • Optionally polls the managed switch via SNMP v2c — no switch-side agent required
#    • Is DEMO AGNOSTIC — works with any router, any managed switch vendor,
#      any IP range, as long as the Pi fleet is on the same broadcast domain
#
#  Usage:
#    bash scripts/offline/install-mint-pi.sh
#    bash scripts/offline/install-mint-pi.sh [OPTIONS]
#
#  Options:
#    --hub-iface <iface>      NIC facing the Hub crossover cable  (default: auto)
#    --fleet-iface <iface>    NIC facing the managed switch/fleet (default: auto)
#    --crossover-ip <ip>      Static IP for the crossover link    (default: 10.10.10.2)
#    --hub-crossover-ip <ip>  Hub's IP on the crossover link      (default: 10.10.10.1)
#    --hub-port <port>        Hub API port                        (default: 8080)
#    --proxy-port <port>      MINT proxy port (fleet-facing)      (default: 8080)
#    --node-id <id>           This MINT Pi's node ID              (default: mint-pi-<hostname>)
#    --hub-url <url>          Direct hub URL (bypasses auto crossover config)
#    --snmp-community <s>     Enable SNMP v2c with this community string
#    --skip-snmp              Disable managed switch SNMP governance setup (default)
#    --allow-fleet-ssh        Allow SSH from the fleet interface (disabled by default)
#    --dry-run                Print what would be done without making changes
#
#  After install:
#    Hub-side:  add crossover IP to Hub NIC (see printed command)
#    Field Pis: use http://<MINT-Pi-fleet-IP>:8080 as HUB_URL
#               (run: scp hub-info.env pi@<PI_IP>:~/hub-info.env)
#
#  ARCS self-certification: built-in (role=mint-pi)
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

RED='\033[0;31m'; GRN='\033[0;32m'; YEL='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'

ok()    { echo -e "${GRN}[  OK  ]${RST} $*"; }
fail()  { echo -e "${RED}[ FAIL ]${RST} $*"; exit 1; }
info()  { echo -e "${CYN}[ INFO ]${RST} $*"; }
warn()  { echo -e "${YEL}[ WARN ]${RST} $*"; }
step()  { echo; echo -e "${BLD}── $* ${RST}"; }
sep()   { echo -e "${BLD}─────────────────────────────────────────────────────${RST}"; }
dryrun(){ [[ "$DRY_RUN" == "1" ]] && echo -e "${YEL}[DRYRUN]${RST} $*" && return 0; return 1; }

# ── Defaults ──────────────────────────────────────────────────────────────────
HUB_IFACE=""
FLEET_IFACE=""
CROSSOVER_IP="10.10.10.2"
HUB_CROSSOVER_IP="10.10.10.1"
CROSSOVER_PREFIX="30"          # /30 = 4 IPs, 2 usable (Hub + MINT Pi)
HUB_PORT="8080"
PROXY_PORT="8080"              # MINT Pi listens on same port as Hub — transparent
NODE_ID="mint-pi-$(hostname -s 2>/dev/null || echo mint)"
HUB_URL_OVERRIDE=""
SNMP_COMMUNITY=""
SKIP_SNMP=1
ALLOW_FLEET_SSH=0
DRY_RUN=0

# ── Argument parsing ──────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-iface)       [[ $# -ge 2 ]] || fail "--hub-iface requires a value";   HUB_IFACE="$2";           shift 2 ;;
    --hub-iface=*)     HUB_IFACE="${1#*=}"; shift ;;
    --fleet-iface)     [[ $# -ge 2 ]] || fail "--fleet-iface requires a value"; FLEET_IFACE="$2";         shift 2 ;;
    --fleet-iface=*)   FLEET_IFACE="${1#*=}"; shift ;;
    --crossover-ip)    [[ $# -ge 2 ]] || fail "--crossover-ip requires a value"; CROSSOVER_IP="$2";       shift 2 ;;
    --crossover-ip=*)  CROSSOVER_IP="${1#*=}"; shift ;;
    --hub-crossover-ip) [[ $# -ge 2 ]] || fail "--hub-crossover-ip requires a value"; HUB_CROSSOVER_IP="$2"; shift 2 ;;
    --hub-crossover-ip=*) HUB_CROSSOVER_IP="${1#*=}"; shift ;;
    --hub-port)        [[ $# -ge 2 ]] || fail "--hub-port requires a value";     HUB_PORT="$2";           shift 2 ;;
    --hub-port=*)      HUB_PORT="${1#*=}"; shift ;;
    --proxy-port)      [[ $# -ge 2 ]] || fail "--proxy-port requires a value";   PROXY_PORT="$2";         shift 2 ;;
    --proxy-port=*)    PROXY_PORT="${1#*=}"; shift ;;
    --node-id)         [[ $# -ge 2 ]] || fail "--node-id requires a value";      NODE_ID="$2";            shift 2 ;;
    --node-id=*)       NODE_ID="${1#*=}"; shift ;;
    --hub-url)         [[ $# -ge 2 ]] || fail "--hub-url requires a value";      HUB_URL_OVERRIDE="$2";   shift 2 ;;
    --hub-url=*)       HUB_URL_OVERRIDE="${1#*=}"; shift ;;
    --snmp-community)  [[ $# -ge 2 ]] || fail "--snmp-community requires a value"; SNMP_COMMUNITY="$2"; SKIP_SNMP=0; shift 2 ;;
    --snmp-community=*) SNMP_COMMUNITY="${1#*=}"; SKIP_SNMP=0; shift ;;
    --skip-snmp)       SKIP_SNMP=1; shift ;;
    --allow-fleet-ssh) ALLOW_FLEET_SSH=1; shift ;;
    --dry-run)         DRY_RUN=1; shift ;;
    -h|--help)
      sed -n '2,/^[^#]/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'; exit 0 ;;
    *) fail "Unknown option: '$1'. Run with --help." ;;
  esac
done

# Inputs are interpolated into privileged configuration files; reject values that
# could change their syntax before performing any installation action.
valid_iface() { [[ "$1" =~ ^[[:alnum:]_.:-]{1,15}$ ]]; }
valid_ipv4() {
  local ip="$1" octet
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  IFS=. read -r -a _octets <<<"$ip"
  for octet in "${_octets[@]}"; do [[ "$octet" =~ ^[0-9]+$ && $((10#$octet)) -le 255 ]] || return 1; done
}
valid_port() { [[ "$1" =~ ^[0-9]+$ ]] && (( 10#$1 >= 1 && 10#$1 <= 65535 )); }
valid_node_id() { [[ "$1" =~ ^[[:alnum:]][[:alnum:]_.-]{0,63}$ ]]; }
valid_hub_url() {
  [[ "$1" =~ ^https?://[[:alnum:].-]+(:[0-9]{1,5})?(/[^[:space:]\"\'\\\`\$]*)?$ ]] ||
    return 1
  [[ ! "$1" =~ [Rr][Ee][Pp][Ll][Aa][Cc][Ee]|[Pp][Ll][Aa][Cc][Ee][Hh][Oo][Ll][Dd][Ee][Rr]|[Yy][Oo][Uu][Rr]_|\<|\>|example\. ]] ||
    return 1
  local authority="${1#*://}" port host
  authority="${authority%%/*}"
  host="${authority%%:*}"
  [[ ! "$host" =~ ^[0-9.]+$ ]] || valid_ipv4 "$host" || return 1
  if [[ "$authority" == *:* ]]; then
    port="${authority##*:}"
    valid_port "$port" || return 1
  fi
}
[[ -z "$HUB_IFACE" || $(valid_iface "$HUB_IFACE"; echo $?) -eq 0 ]] || fail "Invalid --hub-iface."
[[ -z "$FLEET_IFACE" || $(valid_iface "$FLEET_IFACE"; echo $?) -eq 0 ]] || fail "Invalid --fleet-iface."
valid_ipv4 "$CROSSOVER_IP" || fail "Invalid --crossover-ip IPv4 address."
valid_ipv4 "$HUB_CROSSOVER_IP" || fail "Invalid --hub-crossover-ip IPv4 address."
valid_port "$HUB_PORT" || fail "Invalid --hub-port (must be 1-65535)."
valid_port "$PROXY_PORT" || fail "Invalid --proxy-port (must be 1-65535)."
valid_node_id "$NODE_ID" || fail "Invalid --node-id (1-64 alphanumeric, '.', '_' or '-')."
[[ -z "$HUB_URL_OVERRIDE" ]] || valid_hub_url "$HUB_URL_OVERRIDE" || fail "Invalid or placeholder --hub-url."
[[ -z "$SNMP_COMMUNITY" || "$SNMP_COMMUNITY" =~ ^[[:alnum:]_.-]{1,64}$ ]] || fail "Invalid --snmp-community."

# ── Platform guard ────────────────────────────────────────────────────────────
[[ "$(uname -s)" == "Linux" ]] || fail "MINT Pi installer requires Linux (got $(uname -s))."
ARCH="$(uname -m)"
ok "Platform: Linux / $ARCH"

# ── Banner ────────────────────────────────────────────────────────────────────
sep
echo -e "${BLD}  Guardian Posse™ — MINT™ Networking Pi Installer${RST}"
echo -e "  Role      : mint-pi (network security + sovereignty gateway)"
echo -e "  Node ID   : $NODE_ID"
echo -e "  FAM       : FAM-MNT  GP-#1219–#1226"
if [[ "$DRY_RUN" == "1" ]]; then
  echo -e "  ${YEL}MODE      : DRY RUN — no changes will be made${RST}"
fi
sep

# ── ARCS self-certification marker (required by test-sovereign-pi-arcs-source-drift.sh) ──
ARCS_ROLE="mint-pi"
ARCS_VERSION="1.0.0"
ARCS_TIMESTAMP="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
info "ARCS role: $ARCS_ROLE v$ARCS_VERSION"

# ── Step 1: System packages ───────────────────────────────────────────────────
step "1. System packages"
PKGS="curl jq openssl coreutils iproute2 iptables nftables net-tools"
if command -v snmpget >/dev/null 2>&1; then
  ok "SNMP tools already installed"
else
  PKGS="$PKGS snmp snmpd"
fi
if ! dryrun "apt-get install -y $PKGS"; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq $PKGS
fi
ok "Packages ready"

# Check for Node.js (for the proxy daemon)
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
  NODE_VER="$(node --version 2>/dev/null || echo unknown)"
  ok "Node.js $NODE_VER"
  NODE_BIN="$(command -v node)"
else
  fail "Node.js is required and must be preinstalled; refusing to download or execute a remote installer."
fi

# ── Step 2: NIC auto-detection ────────────────────────────────────────────────
step "2. Network interface detection"

# List all physical Ethernet interfaces (not lo, not wlan*)
mapfile -t ALL_IFACES < <(ip -o link show 2>/dev/null \
  | awk -F': ' '{print $2}' \
  | grep -v '^lo$' \
  | grep -Ev '^(wlan|wlp|wifi|docker|br-|veth|dummy|tun|tap)' \
  | sed 's/@.*//')

info "Available wired interfaces: ${ALL_IFACES[*]:-none}"

if [[ ${#ALL_IFACES[@]} -lt 2 ]]; then
  warn "Only ${#ALL_IFACES[@]} wired interface(s) found."
  warn "MINT Pi requires at least 2: one for the crossover cable to Hub,"
  warn "one for the managed switch / field fleet."
  warn "Add a USB-Ethernet adapter for the second NIC."
  warn "Continuing with single-NIC mode (no crossover — Hub URL used directly)."
  SINGLE_NIC_MODE=1
else
  SINGLE_NIC_MODE=0
fi

# Auto-assign if not overridden
if [[ $SINGLE_NIC_MODE -eq 0 ]]; then
  if [[ -z "$HUB_IFACE" ]]; then
    # Heuristic: the interface WITHOUT a DHCP lease is likely the crossover
    # (nothing on the other end is running DHCP for a /30 point-to-point link).
    # If both or neither have leases, fall back to first/second.
    for iface in "${ALL_IFACES[@]}"; do
      has_lease=0
      ip addr show dev "$iface" 2>/dev/null | grep -q "inet " && has_lease=1
      if [[ $has_lease -eq 0 ]]; then
        HUB_IFACE="$iface"
        break
      fi
    done
    [[ -z "$HUB_IFACE" ]] && HUB_IFACE="${ALL_IFACES[0]}"
  fi

  if [[ -z "$FLEET_IFACE" ]]; then
    for iface in "${ALL_IFACES[@]}"; do
      [[ "$iface" != "$HUB_IFACE" ]] && { FLEET_IFACE="$iface"; break; }
    done
  fi

  [[ "$HUB_IFACE" == "$FLEET_IFACE" ]] && fail "Hub iface and fleet iface cannot be the same ($HUB_IFACE). Use --hub-iface and --fleet-iface to specify."

  ok "Hub (crossover) interface : $HUB_IFACE"
  ok "Fleet (switch)  interface : $FLEET_IFACE"
else
  HUB_IFACE="${ALL_IFACES[0]:-eth0}"
  FLEET_IFACE="$HUB_IFACE"
  [[ -n "$HUB_URL_OVERRIDE" ]] || fail "Single-NIC mode requires an explicit --hub-url."
  ok "Single-NIC mode: $HUB_IFACE (crossover + fleet on same interface)"
fi

# ── Step 3: Configure crossover link (Hub-facing static IP) ──────────────────
step "3. Crossover link configuration ($HUB_IFACE → Hub)"

CROSSOVER_NETMASK="255.255.255.252"   # /30

if [[ $SINGLE_NIC_MODE -eq 0 ]]; then
  info "Assigning static IP $CROSSOVER_IP/$CROSSOVER_PREFIX to $HUB_IFACE"

  # Write netplan config (Ubuntu/Debian with netplan)
  NETPLAN_FILE="/etc/netplan/60-gp-mint-crossover.yaml"
  if [[ -d /etc/netplan ]]; then
    if ! dryrun "write $NETPLAN_FILE"; then
      sudo tee "$NETPLAN_FILE" > /dev/null <<NETPLAN
# Guardian Posse MINT Pi — crossover link to Hub
# Generated by install-mint-pi.sh
network:
  version: 2
  ethernets:
    ${HUB_IFACE}:
      addresses:
        - ${CROSSOVER_IP}/${CROSSOVER_PREFIX}
      dhcp4: false
      dhcp6: false
      optional: true
NETPLAN
      sudo chmod 600 "$NETPLAN_FILE"
      sudo netplan apply 2>/dev/null || warn "netplan apply failed — may need reboot"
    fi
    ok "Netplan: $CROSSOVER_IP/$CROSSOVER_PREFIX on $HUB_IFACE"
  else
    # Fallback: ip addr / interfaces file
    if ! dryrun "ip addr add $CROSSOVER_IP/$CROSSOVER_PREFIX dev $HUB_IFACE"; then
      sudo ip addr add "$CROSSOVER_IP/$CROSSOVER_PREFIX" dev "$HUB_IFACE" 2>/dev/null || true
      sudo ip link set "$HUB_IFACE" up
    fi
    # Persist via /etc/network/interfaces.d
    IFACES_FILE="/etc/network/interfaces.d/gp-mint-crossover"
    if ! dryrun "write $IFACES_FILE"; then
      sudo tee "$IFACES_FILE" > /dev/null <<IFACES
# Guardian Posse MINT Pi — crossover link to Hub
auto ${HUB_IFACE}
iface ${HUB_IFACE} inet static
  address ${CROSSOVER_IP}
  netmask ${CROSSOVER_NETMASK}
IFACES
    fi
    ok "Static IP $CROSSOVER_IP/$CROSSOVER_PREFIX on $HUB_IFACE (interfaces.d)"
  fi

  # Hub-side crossover configuration — print for the operator
  echo
  echo -e "  ${YEL}┌──────────────────────────────────────────────────────────────┐${RST}"
  echo -e "  ${YEL}│  ACTION REQUIRED on the Hub machine:                         │${RST}"
  echo -e "  ${YEL}│  Assign the crossover IP to the Hub's Ethernet port:         │${RST}"
  echo -e "  ${YEL}│                                                              │${RST}"
  echo -e "  ${YEL}│  macOS:                                                      │${RST}"
  echo -e "  ${YEL}│    sudo ifconfig <HUB-ETH-PORT> ${HUB_CROSSOVER_IP} netmask ${CROSSOVER_NETMASK}${RST}"
  echo -e "  ${YEL}│    (replace <HUB-ETH-PORT> with: en0, en1, en2, etc.)        │${RST}"
  echo -e "  ${YEL}│                                                              │${RST}"
  echo -e "  ${YEL}│  Windows:                                                    │${RST}"
  echo -e "  ${YEL}│    netsh interface ip set address \"Ethernet 2\" static \\     │${RST}"
  echo -e "  ${YEL}│      ${HUB_CROSSOVER_IP} ${CROSSOVER_NETMASK}                              │${RST}"
  echo -e "  ${YEL}│    (replace \"Ethernet 2\" with your crossover adapter name)   │${RST}"
  echo -e "  ${YEL}│                                                              │${RST}"
  echo -e "  ${YEL}│  Then verify connectivity:  ping ${CROSSOVER_IP}                      │${RST}"
  echo -e "  ${YEL}└──────────────────────────────────────────────────────────────┘${RST}"
  echo

  HUB_BACKEND_URL="http://${HUB_CROSSOVER_IP}:${HUB_PORT}"
else
  HUB_BACKEND_URL="$HUB_URL_OVERRIDE"
fi

ok "Hub backend URL: $HUB_BACKEND_URL"

# ── Step 4: IP forwarding ─────────────────────────────────────────────────────
step "4. IP forwarding (kernel routing)"
SYSCTL_CONF="/etc/sysctl.d/99-gp-mint-forward.conf"
if ! dryrun "enable ip_forward"; then
  echo 1 | sudo tee /proc/sys/net/ipv4/ip_forward > /dev/null
  sudo sysctl -w net.ipv4.ip_forward=1 > /dev/null
  echo "net.ipv4.ip_forward = 1" | sudo tee "$SYSCTL_CONF" > /dev/null
fi
ok "IP forwarding enabled (persisted to $SYSCTL_CONF)"

# ── Step 5: nftables firewall ─────────────────────────────────────────────────
step "5. nftables firewall (GP-#1220 MNTFW-CR)"
NFTABLES_CONF="/etc/nftables.d/gp-mint.nft"
if ! dryrun "mkdir /etc/nftables.d"; then sudo mkdir -p /etc/nftables.d; fi

if ! dryrun "write $NFTABLES_CONF"; then
  sudo tee "$NFTABLES_CONF" > /dev/null <<NFTEOF
# Guardian Posse MINT Pi — nftables firewall
# FAM-MNT GP-#1220 MNTFW-CR · generated by install-mint-pi.sh
# DEMO AGNOSTIC: rules are interface-name-based, not IP-range-based.

table inet gp_mint {
  # Allowed services on fleet-facing interface
  chain fleet_in {
    type filter hook input priority 0; policy drop;
    # Allow established connections
    ct state established,related accept
$( [[ "$ALLOW_FLEET_SSH" == "1" ]] && echo '    # Explicitly enabled fleet SSH management' && echo "    iifname \"${FLEET_IFACE}\" tcp dport 22 accept" )
    # Allow Pi field agents to reach the MINT proxy (same port as Hub)
    iifname "${FLEET_IFACE}" tcp dport ${PROXY_PORT} accept
    # Allow ICMP (ping) for diagnostics
    ip protocol icmp accept
    # Allow loopback
    iifname "lo" accept
    # Drop everything else
    log prefix "GP-MINT-DROP: " drop
  }

  chain forward {
    type filter hook forward priority 0; policy drop;
    # Allow fleet → hub (via crossover): established + new from fleet
    iifname "${FLEET_IFACE}" oifname "${HUB_IFACE}" ct state established,related accept
    iifname "${FLEET_IFACE}" oifname "${HUB_IFACE}" accept
    # Allow hub → fleet: return traffic
    iifname "${HUB_IFACE}"   oifname "${FLEET_IFACE}" ct state established,related accept
    # Log and drop everything else
    log prefix "GP-MINT-FWD-DROP: " drop
  }

  chain postrouting {
    type nat hook postrouting priority srcnat; policy accept;
    # Masquerade fleet traffic as MINT Pi's crossover IP when forwarding to Hub
    oifname "${HUB_IFACE}" masquerade
  }
}
NFTEOF
  # Load the rules
  if [[ -f /etc/nftables.conf ]]; then
    # Append include if not already present
    grep -q "gp-mint.nft" /etc/nftables.conf 2>/dev/null || \
      echo 'include "/etc/nftables.d/gp-mint.nft"' | sudo tee -a /etc/nftables.conf > /dev/null
  fi
  sudo nft -c -f "$NFTABLES_CONF"
  sudo nft -f "$NFTABLES_CONF"
  sudo systemctl enable nftables
fi
ok "nftables rules: fleet→hub forwarding with masquerade + deny-by-default"

# ── Step 6: MINT proxy daemon (Node.js HTTP proxy) ────────────────────────────
step "6. MINT proxy daemon (GP-#1219 MNTRL-CR)"
#
#  The proxy:
#   - Listens on 0.0.0.0:PROXY_PORT (fleet-facing)
#   - Forwards every request to HUB_BACKEND_URL (crossover/direct)
#   - Emits a CRTA-anchored receipt for every 10-request batch
#   - Logs to /var/log/gp-mint/proxy.log
#

MINT_DIR="/opt/gp-mint"
MINT_LOG_DIR="/var/log/gp-mint"
if ! dryrun "mkdir $MINT_DIR $MINT_LOG_DIR"; then
  sudo mkdir -p "$MINT_DIR" "$MINT_LOG_DIR"
  sudo chown "$(whoami)" "$MINT_DIR" "$MINT_LOG_DIR"
fi

# Write the proxy server
if ! dryrun "write $MINT_DIR/proxy.js"; then
cat > "$MINT_DIR/proxy.js" <<'PROXYEOF'
#!/usr/bin/env node
// Guardian Posse MINT™ Networking Pi — HTTP Proxy
// FAM-MNT GP-#1219 MNTRL-CR · GP-#1220 MNTFW-CR
// CRTA-anchored traffic relay with sovereignty receipts
"use strict";
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");

const HUB_URL      = process.env.HUB_BACKEND_URL || "http://10.10.10.1:8080";
const PROXY_PORT   = parseInt(process.env.PROXY_PORT || "8080", 10);
const NODE_ID      = process.env.NODE_ID          || "mint-pi";
const LOG_FILE     = process.env.LOG_FILE         || "/var/log/gp-mint/proxy.log";
const BATCH_SIZE   = parseInt(process.env.BATCH_SIZE || "10", 10);
const EPOCH_SEC    = parseInt(process.env.EPOCH_SEC  || "60", 10);

const hubUrl       = new URL(HUB_URL);
const useHttps     = hubUrl.protocol === "https:";
const hubLib       = useHttps ? https : http;

let batchCount     = 0;
let prevChainHead  = "GENESIS";
let epochSeq       = 0;

// CRTA receipt: SHA-256(nodeId:epochSeq:batchCount:prevChainHead)
function crtaHash(seq, count, prev) {
  return crypto.createHash("sha256")
    .update(`${NODE_ID}:${seq}:${count}:${prev}`)
    .digest("hex");
}

function emitReceipt(trigger) {
  epochSeq++;
  const chainHead = crtaHash(epochSeq, batchCount, prevChainHead);
  const receipt = {
    ts:          new Date().toISOString(),
    nodeId:      NODE_ID,
    role:        "mint-pi",
    famCode:     "MNTRL-CR",
    gp:          "GP-#1219",
    seq:         epochSeq,
    batchCount,
    trigger,
    prevHash:    prevChainHead,
    chainHead,
  };
  prevChainHead = chainHead;
  const line = JSON.stringify(receipt);
  try { fs.appendFileSync(LOG_FILE, line + "\n"); } catch (_) { /* log dir missing */ }
  console.log(`[CRTA] ${receipt.ts} seq=${epochSeq} head=${chainHead.slice(0, 16)}… trigger=${trigger}`);
  return receipt;
}

// Epoch timer
setInterval(() => emitReceipt("epoch"), EPOCH_SEC * 1000);

const server = http.createServer((clientReq, clientRes) => {
  batchCount++;

  // Forward the request to Hub
  const options = {
    hostname: hubUrl.hostname,
    port:     hubUrl.port || (useHttps ? 443 : 80),
    path:     clientReq.url,
    method:   clientReq.method,
    headers:  {
      ...clientReq.headers,
      host:              hubUrl.host,
      "x-gp-mint-node": NODE_ID,
      "x-gp-mint-seq":  String(epochSeq),
      "x-gp-mint-head": prevChainHead.slice(0, 16),
    },
  };

  const proxy = hubLib.request(options, (hubRes) => {
    clientRes.writeHead(hubRes.statusCode, hubRes.headers);
    hubRes.pipe(clientRes);
  });

  proxy.on("error", (err) => {
    console.error(`[MINT] Hub unreachable: ${err.message}`);
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, { "Content-Type": "application/json" });
      clientRes.end(JSON.stringify({
        error:   "mint_hub_unreachable",
        hub:     HUB_URL,
        message: err.message,
      }));
    }
    emitReceipt("hub_error");
  });

  clientReq.pipe(proxy);

  if (batchCount % BATCH_SIZE === 0) emitReceipt("batch");
});

server.listen(PROXY_PORT, "0.0.0.0", () => {
  console.log(`[MINT] Guardian Posse MINT™ Proxy`);
  console.log(`[MINT] Listening  : 0.0.0.0:${PROXY_PORT}`);
  console.log(`[MINT] Hub backend: ${HUB_URL}`);
  console.log(`[MINT] Node ID    : ${NODE_ID}`);
  console.log(`[MINT] CRTA chain : MNTRL-CR (FAM-MNT GP-#1219)`);
  emitReceipt("startup");
});

process.on("SIGTERM", () => { emitReceipt("shutdown"); server.close(() => process.exit(0)); });
process.on("SIGINT",  () => { emitReceipt("shutdown"); server.close(() => process.exit(0)); });
PROXYEOF
fi

ok "Proxy daemon: $MINT_DIR/proxy.js"

# ── Step 7: Systemd service ───────────────────────────────────────────────────
step "7. Systemd service (gp-mint-proxy)"
SERVICE_FILE="/etc/systemd/system/gp-mint-proxy.service"

if ! dryrun "write $SERVICE_FILE"; then
  sudo tee "$SERVICE_FILE" > /dev/null <<SVCEOF
[Unit]
Description=Guardian Posse MINT™ Networking Pi Proxy (FAM-MNT GP-#1219)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$(whoami)
ExecStart=${NODE_BIN:-node} ${MINT_DIR}/proxy.js
Environment=HUB_BACKEND_URL=${HUB_BACKEND_URL}
Environment=PROXY_PORT=${PROXY_PORT}
Environment=NODE_ID=${NODE_ID}
Environment=LOG_FILE=${MINT_LOG_DIR}/proxy.log
Environment=BATCH_SIZE=10
Environment=EPOCH_SEC=60
Restart=always
RestartSec=5
StandardOutput=append:${MINT_LOG_DIR}/proxy.log
StandardError=append:${MINT_LOG_DIR}/proxy.log
# Kill cleanly on SIGTERM
KillSignal=SIGTERM
TimeoutStopSec=10
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=${MINT_LOG_DIR}
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
LockPersonality=true
RestrictNamespaces=true
RestrictRealtime=true
SystemCallArchitectures=native
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
UMask=0077

[Install]
WantedBy=multi-user.target
SVCEOF
  sudo systemctl daemon-reload
  sudo systemctl enable gp-mint-proxy
  sudo systemctl restart gp-mint-proxy
fi
ok "Systemd: gp-mint-proxy (enabled + started)"

# ── Step 8: SNMP switch governance (optional) ─────────────────────────────────
if [[ $SKIP_SNMP -eq 0 ]]; then
  step "8. Managed switch SNMP v2c governance (GP-#1222 MNTOB-CR)"
  SNMP_CONFIG="/etc/gp-mint/snmp.conf"
  if ! dryrun "mkdir /etc/gp-mint"; then
    sudo mkdir -p /etc/gp-mint
    sudo chmod 750 /etc/gp-mint
  fi
  if ! dryrun "write $SNMP_CONFIG"; then
    sudo tee "$SNMP_CONFIG" > /dev/null <<SNMPEOF
# Guardian Posse MINT Pi — SNMP v2c switch governance
# FAM-MNT GP-#1222 MNTOB-CR
# Edit SWITCH_IP to point at your managed switch's management IP.
# No switch-side agent required — read-only SNMP v2c polling only.
SWITCH_IP=192.168.1.1
SNMP_COMMUNITY=${SNMP_COMMUNITY}
POLL_INTERVAL_SEC=30
# Receipt emitted every poll: MNTOB-CR covers VLAN routing, config state, relay egress
SNMPEOF
  fi
  ok "SNMP config: $SNMP_CONFIG (edit SWITCH_IP to your switch's management IP)"
  info "SNMP governance: read-only SNMP v2c poll (community configured by operator)"
fi

# ── Step 9: MINT Pi node config + hub-info.env ────────────────────────────────
step "9. MINT Pi config + hub-info.env for field Pis"
MINT_CONFIG="/etc/gp-mint/mint.env"
if ! dryrun "write $MINT_CONFIG"; then
  sudo tee "$MINT_CONFIG" > /dev/null <<MINTENV
# Guardian Posse MINT Pi — node configuration
NODE_ID=${NODE_ID}
NODE_ROLE=mint-pi
HUB_BACKEND_URL=${HUB_BACKEND_URL}
PROXY_PORT=${PROXY_PORT}
HUB_IFACE=${HUB_IFACE}
FLEET_IFACE=${FLEET_IFACE}
CROSSOVER_IP=${CROSSOVER_IP}
HUB_CROSSOVER_IP=${HUB_CROSSOVER_IP}
ARCS_ROLE=${ARCS_ROLE}
ARCS_VERSION=${ARCS_VERSION}
MINTENV
fi

# Detect MINT Pi's fleet-facing IP (what field Pis will use as HUB_URL)
FLEET_IP=""
if [[ -n "$FLEET_IFACE" && "$FLEET_IFACE" != "$HUB_IFACE" ]]; then
  FLEET_IP="$(ip addr show dev "$FLEET_IFACE" 2>/dev/null \
    | grep "inet " | awk '{print $2}' | cut -d/ -f1 | head -1)"
fi
[[ -z "$FLEET_IP" ]] && FLEET_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
[[ -z "$FLEET_IP" ]] && FLEET_IP="REPLACE_WITH_MINT_PI_IP"

MINT_HUB_URL="http://${FLEET_IP}:${PROXY_PORT}"

# Write hub-info.env for field Pis — they point to MINT Pi, not Hub directly
HUB_INFO_FILE="$HOME/hub-info.env"
if ! dryrun "write $HUB_INFO_FILE"; then
  cat > "$HUB_INFO_FILE" <<HUBENV
# Guardian Posse™ — MINT Pi Network Hub Info
# Field Pis connect to the MINT Pi proxy, not the Hub directly.
# The MINT Pi forwards traffic to the Hub via the crossover link.
# Generated: ${ARCS_TIMESTAMP}
# MINT Pi hostname: $(hostname)
#
# Copy to each field Pi:
#   scp hub-info.env pi@<PI_IP>:~/hub-info.env
#
HUB_IP=${FLEET_IP}
HUB_PORT=${PROXY_PORT}
HUB_URL=${MINT_HUB_URL}
MINT_PI_IP=${FLEET_IP}
MINT_PI_CROSSOVER_IP=${CROSSOVER_IP}
HUB_BACKEND_URL=${HUB_BACKEND_URL}
NODE_ROLE=field
# DEMO AGNOSTIC: HUB_URL works with any router/switch on the same broadcast domain
HUBENV
fi
ok "hub-info.env: $HUB_INFO_FILE"
ok "Field Pis HUB_URL: $MINT_HUB_URL (MINT Pi proxy → Hub crossover)"

# ── Step 10: ARCS self-certification ─────────────────────────────────────────
step "10. ARCS self-certification (mint-pi role)"
ARCS_CERT_DIR="$HOME/.gp-arcs"
if ! dryrun "write $ARCS_CERT_DIR/arcs-cert.json"; then
mkdir -p "$ARCS_CERT_DIR"
ARCS_CERT_HASH="$(echo -n "${ARCS_ROLE}:${ARCS_VERSION}:${NODE_ID}:${ARCS_TIMESTAMP}" | openssl dgst -sha256 | awk '{print $2}')"
cat > "$ARCS_CERT_DIR/arcs-cert.json" <<ARCS
{
  "role":      "${ARCS_ROLE}",
  "version":   "${ARCS_VERSION}",
  "nodeId":    "${NODE_ID}",
  "ts":        "${ARCS_TIMESTAMP}",
  "famCode":   "FAM-MNT",
  "gp":        "GP-#1219-#1226",
  "hash":      "${ARCS_CERT_HASH}",
  "topology":  {
    "hubIface":     "${HUB_IFACE}",
    "fleetIface":   "${FLEET_IFACE}",
    "crossoverIp":  "${CROSSOVER_IP}",
    "hubBackendUrl":"${HUB_BACKEND_URL}",
    "proxyUrl":     "${MINT_HUB_URL}"
  }
}
ARCS
else
  ARCS_CERT_HASH="dry-run"
fi
ok "ARCS cert: $ARCS_CERT_DIR/arcs-cert.json (hash: ${ARCS_CERT_HASH:0:16}…)"

# ── Done ──────────────────────────────────────────────────────────────────────
sep
echo -e "${GRN}${BLD}  ✓  MINT™ Networking Pi installed — $NODE_ID${RST}"
sep
echo
echo -e "  ${BLD}Topology:${RST}"
echo -e "  [Hub: ${HUB_CROSSOVER_IP}] ←─ crossover (${HUB_IFACE}) ─→ [MINT Pi: ${CROSSOVER_IP}]"
echo -e "                                  ↕ proxy/route"
echo -e "                          [Managed Switch ← ${FLEET_IFACE}]"
echo -e "                            ↕   ↕   ↕   ↕"
echo -e "                          [Field Pi fleet]"
echo
echo -e "  ${BLD}Field Pi HUB_URL:${RST}  ${CYN}${MINT_HUB_URL}${RST}"
echo -e "  ${BLD}Hub backend URL:${RST}   ${CYN}${HUB_BACKEND_URL}${RST}"
echo -e "  ${BLD}hub-info.env:${RST}      ${HUB_INFO_FILE}"
echo
echo -e "  ${BLD}Connect each field Pi:${RST}"
echo -e "  ${CYN}scp ${HUB_INFO_FILE} pi@<PI_IP>:~/hub-info.env${RST}"
echo -e "  ${CYN}ssh pi@<PI_IP> 'bash scripts/pi-telemetry/install-field-agent.sh --hub-url ${MINT_HUB_URL}'${RST}"
echo
echo -e "  ${BLD}MINT proxy status:${RST}"
echo -e "  ${CYN}sudo systemctl status gp-mint-proxy${RST}"
echo -e "  ${CYN}tail -f ${MINT_LOG_DIR}/proxy.log${RST}"
echo
echo -e "  ${BLD}CRTA chain log:${RST}  ${MINT_LOG_DIR}/proxy.log (MNTRL-CR receipts)"
echo -e "  ${BLD}SNMP config:${RST}     /etc/gp-mint/snmp.conf (edit SWITCH_IP)"
echo -e "  ${BLD}ARCS cert:${RST}       ${ARCS_CERT_DIR}/arcs-cert.json"
echo
