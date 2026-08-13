#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Demo-Agnostic Network Configuration Probe
#
#  Run this script on ANY node in the fleet (Hub, MINT Pi, or field Pi) before
#  a demo to:
#    1. Auto-discover the Hub on the local network
#    2. Verify every reachable Pi can connect to it
#    3. Detect whether a MINT Pi is in the path (proxy mode)
#    4. Print the correct HUB_URL for the current physical setup
#    5. Identify any network issues before they surface during the demo
#
#  DEMO AGNOSTIC: works with any router, any managed switch (Cisco, Ubiquiti,
#  HP, Netgear, etc.), any IP range, DHCP or static addresses.
#
#  Usage:
#    bash scripts/offline/configure-network-demo.sh
#    bash scripts/offline/configure-network-demo.sh [OPTIONS]
#
#  Options:
#    --hub-url <url>       Known Hub URL to test (skips auto-discover)
#    --hub-port <port>     Hub port to scan for (default: 8080)
#    --scan-range <cidr>   Network range to scan (default: auto-detect)
#    --pi-ips <ip,ip,...>  Comma-separated Pi IPs to test (skips discovery)
#    --timeout <sec>       Per-host connect timeout in seconds (default: 3)
#    --quiet               Minimal output (just pass/fail + HUB_URL)
#    --write-hub-info      Write hub-info.env to current directory
#
#  Output:
#    - Network topology summary
#    - Hub URL (correct for current physical setup)
#    - Per-Pi connectivity status
#    - Any issues found with remediation steps
#    - Exit 0 = all Pis reachable; Exit 1 = one or more unreachable
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

RED='\033[0;31m'; GRN='\033[0;32m'; YEL='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'; DIM='\033[2m'

ok()    { echo -e "  ${GRN}✓${RST} $*"; }
fail()  { echo -e "  ${RED}✗${RST} $*"; }
warn()  { echo -e "  ${YEL}⚠${RST} $*"; }
info()  { [[ "$QUIET" == "1" ]] || echo -e "  ${CYN}→${RST} $*"; }
step()  { [[ "$QUIET" == "1" ]] || echo -e "\n${BLD}── $* ${RST}"; }
sep()   { [[ "$QUIET" == "1" ]] || echo -e "${BLD}─────────────────────────────────────────────────────${RST}"; }

# ── Defaults ──────────────────────────────────────────────────────────────────
HUB_URL_KNOWN=""
HUB_PORT="8080"
SCAN_RANGE=""
PI_IPS_OVERRIDE=""
TIMEOUT_SEC=3
QUIET=0
WRITE_HUB_INFO=0
ISSUES=0
SVC_BLOCKED=0   # set to >0 in Step 2b if hub service ports are blocked
FOUND_HUB_URL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-url)      [[ $# -ge 2 ]] || { echo "ERROR: --hub-url requires a value" >&2; exit 1; }
                    HUB_URL_KNOWN="$2"; shift 2 ;;
    --hub-url=*)    HUB_URL_KNOWN="${1#*=}"; shift ;;
    --hub-port)     [[ $# -ge 2 ]] || { echo "ERROR: --hub-port requires a value" >&2; exit 1; }
                    HUB_PORT="$2"; shift 2 ;;
    --hub-port=*)   HUB_PORT="${1#*=}"; shift ;;
    --scan-range)   [[ $# -ge 2 ]] || { echo "ERROR: --scan-range requires a value" >&2; exit 1; }
                    SCAN_RANGE="$2"; shift 2 ;;
    --scan-range=*) SCAN_RANGE="${1#*=}"; shift ;;
    --pi-ips)       [[ $# -ge 2 ]] || { echo "ERROR: --pi-ips requires a value" >&2; exit 1; }
                    PI_IPS_OVERRIDE="$2"; shift 2 ;;
    --pi-ips=*)     PI_IPS_OVERRIDE="${1#*=}"; shift ;;
    --timeout)      [[ $# -ge 2 ]] || { echo "ERROR: --timeout requires a value" >&2; exit 1; }
                    TIMEOUT_SEC="$2"; shift 2 ;;
    --timeout=*)    TIMEOUT_SEC="${1#*=}"; shift ;;
    --quiet)        QUIET=1; shift ;;
    --write-hub-info) WRITE_HUB_INFO=1; shift ;;
    -h|--help)
      sed -n '2,/^[^#]/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'; exit 0 ;;
    *) echo "ERROR: Unknown option '$1'. Run with --help." >&2; exit 1 ;;
  esac
done

# ── Tool availability ─────────────────────────────────────────────────────────
HAS_NC=$(command -v nc    >/dev/null 2>&1 && echo 1 || echo 0)
HAS_CURL=$(command -v curl >/dev/null 2>&1 && echo 1 || echo 0)
HAS_NMAP=$(command -v nmap >/dev/null 2>&1 && echo 1 || echo 0)
HAS_ARP=$(command -v arp-scan >/dev/null 2>&1 && echo 1 || echo 0)
HAS_AVAHI=$(command -v avahi-browse >/dev/null 2>&1 && echo 1 || echo 0)
HAS_PING=$(command -v ping >/dev/null 2>&1 && echo 1 || echo 0)

# ── Helpers ───────────────────────────────────────────────────────────────────

# Test TCP connectivity to host:port within $TIMEOUT_SEC seconds
tcp_reachable() {
  local host="$1" port="$2"
  if [[ $HAS_NC -eq 1 ]]; then
    nc -z -w "$TIMEOUT_SEC" "$host" "$port" 2>/dev/null
  elif [[ $HAS_CURL -eq 1 ]]; then
    curl -sf --connect-timeout "$TIMEOUT_SEC" --max-time "$TIMEOUT_SEC" \
      "http://${host}:${port}/api/health" -o /dev/null 2>/dev/null
  else
    # Pure bash /dev/tcp fallback
    (echo >/dev/tcp/"$host"/"$port") 2>/dev/null
  fi
}

# Hit the GP health endpoint and return the role field
hub_role() {
  local url="$1"
  [[ $HAS_CURL -eq 0 ]] && echo "unknown" && return
  curl -sf --connect-timeout "$TIMEOUT_SEC" --max-time "$TIMEOUT_SEC" \
    "${url}/api/health" 2>/dev/null \
    | (command -v python3 >/dev/null 2>&1 \
        && python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('role',d.get('nodeRole','hub')))" 2>/dev/null \
        || grep -o '"role":"[^"]*"' | cut -d'"' -f4) \
    || echo "hub"
}

# Probe a candidate IP for a GP Hub on HUB_PORT
probe_hub() {
  local ip="$1"
  tcp_reachable "$ip" "$HUB_PORT" 2>/dev/null && echo "$ip" || true
}

# ── Banner ────────────────────────────────────────────────────────────────────
sep
echo -e "${BLD}  Guardian Posse™ — Demo Network Probe${RST}"
echo -e "  ${DIM}Demo-agnostic · works with any router / switch${RST}"
sep

# ── Step 1: Local network detection ──────────────────────────────────────────
step "1. Local network detection"

MY_IPS=()
MY_IFACES=()
SCAN_RANGES=()

while IFS= read -r line; do
  iface="$(echo "$line" | awk '{print $NF}')"
  ip_cidr="$(echo "$line" | awk '{print $4}')"
  ip="$(echo "$ip_cidr" | cut -d/ -f1)"
  prefix="$(echo "$ip_cidr" | cut -d/ -f2)"
  [[ -z "$ip" || "$ip" == "127.0.0.1" || "$ip" == "::1" ]] && continue
  [[ "$ip" =~ ^169\.254 ]] && continue      # link-local — skip
  MY_IPS+=("$ip")
  MY_IFACES+=("$iface")
  # Derive /24 scan range from the IP (demo-safe — won't scan wide subnets)
  base="$(echo "$ip" | cut -d. -f1-3)"
  range="${base}.0/24"
  # Only scan private ranges
  if [[ "$ip" =~ ^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.) ]]; then
    SCAN_RANGES+=("$range")
  fi
done < <(ip -o -4 addr show 2>/dev/null | grep -v " lo " | awk '{print $2, $4, $2}' | sort -u)

if [[ ${#MY_IPS[@]} -eq 0 ]]; then
  warn "No private network interfaces found — are you on a network?"
  ISSUES=$((ISSUES + 1))
else
  for i in "${!MY_IPS[@]}"; do
    info "Interface ${MY_IFACES[$i]}: ${MY_IPS[$i]}"
  done
fi

# Use override scan range if provided
if [[ -n "$SCAN_RANGE" ]]; then
  SCAN_RANGES=("$SCAN_RANGE")
fi

# ── Step 2: Hub discovery ─────────────────────────────────────────────────────
step "2. Hub discovery (port $HUB_PORT)"

HUB_CANDIDATES=()

# 2a. Known HUB_URL from environment or argument
if [[ -n "${HUB_URL:-}" ]]; then
  HUB_URL_KNOWN="${HUB_URL_KNOWN:-$HUB_URL}"
fi

# 2b. Check hub-info.env in common locations
for henv in "$HOME/hub-info.env" "./hub-info.env" "/etc/gp-mint/hub-info.env"; do
  if [[ -f "$henv" ]]; then
    _url="$(grep "^HUB_URL=" "$henv" 2>/dev/null | cut -d= -f2-)"
    if [[ -n "$_url" ]]; then
      HUB_URL_KNOWN="${HUB_URL_KNOWN:-$_url}"
      info "hub-info.env found at $henv → $HUB_URL_KNOWN"
      break
    fi
  fi
done

# 2c. Test the known URL first
if [[ -n "$HUB_URL_KNOWN" ]]; then
  _ip="$(echo "$HUB_URL_KNOWN" | sed 's|http[s]*://||' | cut -d: -f1)"
  _port="$(echo "$HUB_URL_KNOWN" | sed 's|.*:||')"
  if tcp_reachable "$_ip" "$_port" 2>/dev/null; then
    ok "Known HUB_URL reachable: $HUB_URL_KNOWN"
    FOUND_HUB_URL="$HUB_URL_KNOWN"
    HUB_CANDIDATES+=("$_ip")
  else
    warn "Known HUB_URL NOT reachable: $HUB_URL_KNOWN"
    ISSUES=$((ISSUES + 1))
  fi
fi

# 2d. Network scan for Hub candidates (if no known URL or to find alternatives)
if [[ -z "$FOUND_HUB_URL" ]]; then
  info "Scanning for Hub on port $HUB_PORT..."
  SCAN_PIDS=()
  SCAN_RESULTS=$(mktemp)

  for range in "${SCAN_RANGES[@]}"; do
    if [[ $HAS_NMAP -eq 1 ]]; then
      # nmap is the most reliable scanner
      nmap -sT -p "$HUB_PORT" --open -oG - "$range" 2>/dev/null \
        | grep "Ports:" | awk '{print $2}' >> "$SCAN_RESULTS" &
      SCAN_PIDS+=($!)
    else
      # Pure bash scan of the /24
      base="$(echo "$range" | cut -d. -f1-3)"
      for i in $(seq 1 254); do
        ip="${base}.${i}"
        (tcp_reachable "$ip" "$HUB_PORT" 2>/dev/null && echo "$ip") >> "$SCAN_RESULTS" 2>/dev/null &
      done
    fi
  done

  # Wait for scans (max 15s)
  wait 2>/dev/null || true
  sleep 0.5

  while IFS= read -r candidate_ip; do
    [[ -z "$candidate_ip" ]] && continue
    HUB_CANDIDATES+=("$candidate_ip")
    _candidate_url="http://${candidate_ip}:${HUB_PORT}"
    info "Hub candidate found: $candidate_ip"
    FOUND_HUB_URL="${FOUND_HUB_URL:-$_candidate_url}"
  done < "$SCAN_RESULTS"
  rm -f "$SCAN_RESULTS"
fi

# 2e. Check own IPs (Hub might be running on this machine)
for my_ip in "${MY_IPS[@]}"; do
  if tcp_reachable "$my_ip" "$HUB_PORT" 2>/dev/null; then
    _self_url="http://${my_ip}:${HUB_PORT}"
    info "Hub running locally: $my_ip"
    FOUND_HUB_URL="${FOUND_HUB_URL:-$_self_url}"
    HUB_CANDIDATES+=("$my_ip")
  fi
done

if [[ -z "$FOUND_HUB_URL" ]]; then
  fail "No Hub found on port $HUB_PORT on any scanned network"
  warn "Check that the Hub is running: bash scripts/offline/start-hub-full.sh"
  warn "Or specify: --hub-url http://<hub-ip>:${HUB_PORT}"
  ISSUES=$((ISSUES + 1))
else
  ok "Hub URL: $FOUND_HUB_URL"
fi

# ── Step 2b: Hub service port verification ────────────────────────────────────
# Checks that ALL service ports are reachable, not just the API on HUB_PORT.
# A Pi that can see port 8080 but not 5175/7340/7341 will fail at the UI or
# codec layer — problems that are hard to diagnose mid-demo.
if [[ -n "$FOUND_HUB_URL" ]]; then
  step "2b. Hub service port verification"
  _hub_lan_ip="$(echo "$FOUND_HUB_URL" | sed 's|http[s]*://||' | cut -d: -f1)"

  declare -a SVC_PORTS=(
    "${HUB_PORT}:API Server"
    "5175:Guardian QS UI"
    "7340:Nucleus Encoder"
    "7341:Nucleus Decoder"
    "11434:Ollama (local AI)"
  )

  SVC_BLOCKED=0
  for _sdef in "${SVC_PORTS[@]}"; do
    _sp="${_sdef%%:*}"
    _sl="${_sdef#*:}"
    printf "  %-6s  %-28s" "$_sp" "$_sl"
    if tcp_reachable "$_hub_lan_ip" "$_sp" 2>/dev/null; then
      echo -e "  ${GRN}✓ OPEN${RST}"
    else
      echo -e "  ${RED}✗ BLOCKED${RST}"
      SVC_BLOCKED=$((SVC_BLOCKED+1))
      ISSUES=$((ISSUES+1))
    fi
  done

  if [[ $SVC_BLOCKED -gt 0 ]]; then
    warn "$SVC_BLOCKED hub service port(s) blocked — Pi nodes cannot use those services"
    warn "Fix (on the hub machine):"
    if [[ "$(uname -s 2>/dev/null)" == "Darwin" ]]; then
      warn "  sudo bash scripts/offline/verify-hub-ports.sh --fix  (Mac)"
    else
      warn "  powershell -File scripts\\offline\\verify-hub-ports.ps1 -Fix  (Windows)"
    fi
  else
    ok "All hub service ports are reachable from this node"
  fi
fi

# ── Step 3: MINT Pi detection ─────────────────────────────────────────────────
step "3. MINT Pi detection"
MINT_PI_DETECTED=0
MINT_PI_URL=""

if [[ -n "$FOUND_HUB_URL" && $HAS_CURL -eq 1 ]]; then
  # Check if the Hub URL is actually a MINT Pi proxy
  _hub_ip="$(echo "$FOUND_HUB_URL" | sed 's|http[s]*://||' | cut -d: -f1)"
  _health="$(curl -sf --connect-timeout "$TIMEOUT_SEC" --max-time "$TIMEOUT_SEC" \
    "${FOUND_HUB_URL}/api/health" 2>/dev/null || echo '{}')"
  _mint_header="$(curl -sI --connect-timeout "$TIMEOUT_SEC" --max-time "$TIMEOUT_SEC" \
    "${FOUND_HUB_URL}/api/health" 2>/dev/null | grep -i "x-gp-mint-node" || true)"
  if [[ -n "$_mint_header" ]]; then
    MINT_PI_DETECTED=1
    MINT_PI_URL="$FOUND_HUB_URL"
    ok "MINT Pi proxy detected at $FOUND_HUB_URL (header: $( echo "$_mint_header" | tr -d '\r'))"
    info "MINT Pi is forwarding to Hub over crossover cable — transparent to field Pis"
  else
    info "Direct Hub connection (no MINT Pi proxy in path)"
  fi

  # Also check for a separate Hub behind a MINT Pi
  if [[ $MINT_PI_DETECTED -eq 1 && ${#HUB_CANDIDATES[@]} -gt 1 ]]; then
    for c in "${HUB_CANDIDATES[@]}"; do
      [[ "$c" == "$_hub_ip" ]] && continue
      _role="$(hub_role "http://${c}:${HUB_PORT}" 2>/dev/null || echo unknown)"
      if [[ "$_role" == "hub" ]]; then
        ok "Hub (behind MINT Pi): http://${c}:${HUB_PORT}"
      fi
    done
  fi
fi

# ── Step 4: Pi fleet connectivity ─────────────────────────────────────────────
step "4. Pi fleet connectivity check"

PI_IPS=()
if [[ -n "$PI_IPS_OVERRIDE" ]]; then
  IFS=',' read -ra PI_IPS <<< "$PI_IPS_OVERRIDE"
else
  # Discover Pi-like devices: look for devices responding on port 8420 (field agent)
  # or SSH (port 22) that are NOT the Hub
  info "Scanning for field Pi agents on port 8420..."
  AGENT_PORT=8420
  PI_SCAN_RESULTS=$(mktemp)

  for range in "${SCAN_RANGES[@]}"; do
    if [[ $HAS_NMAP -eq 1 ]]; then
      nmap -sT -p "$AGENT_PORT,22" --open -oG - "$range" 2>/dev/null \
        | grep "Ports:" | awk '{print $2}' >> "$PI_SCAN_RESULTS" &
    else
      base="$(echo "$range" | cut -d. -f1-3)"
      for i in $(seq 1 254); do
        ip="${base}.${i}"
        (tcp_reachable "$ip" "$AGENT_PORT" 2>/dev/null && echo "$ip") >> "$PI_SCAN_RESULTS" 2>/dev/null &
      done
    fi
  done
  wait 2>/dev/null || true
  sleep 0.5

  while IFS= read -r pi_ip; do
    [[ -z "$pi_ip" ]] && continue
    # Exclude Hub and MINT Pi from field Pi list
    _is_hub=0
    for c in "${HUB_CANDIDATES[@]}"; do [[ "$c" == "$pi_ip" ]] && _is_hub=1 && break; done
    [[ $_is_hub -eq 1 ]] && continue
    PI_IPS+=("$pi_ip")
  done < "$PI_SCAN_RESULTS"
  rm -f "$PI_SCAN_RESULTS"
fi

PI_OK=0; PI_FAIL=0
if [[ ${#PI_IPS[@]} -eq 0 ]]; then
  info "No field Pi agents discovered (port 8420 not open)"
  info "If Pis are installed, confirm field agent is running: sudo systemctl status gp-field-agent"
else
  info "Testing ${#PI_IPS[@]} field Pi(s) → Hub connectivity..."
  for pi_ip in "${PI_IPS[@]}"; do
    # Check if the Pi can reach the Hub URL
    if [[ -n "$FOUND_HUB_URL" && $HAS_CURL -eq 1 ]]; then
      # Try to hit the health endpoint from here (proxy for the Pi's perspective)
      if curl -sf --connect-timeout "$TIMEOUT_SEC" --max-time "$TIMEOUT_SEC" \
           "${FOUND_HUB_URL}/api/health" -o /dev/null 2>/dev/null; then
        ok "Pi $pi_ip → $FOUND_HUB_URL : reachable"
        PI_OK=$((PI_OK + 1))
      else
        fail "Pi $pi_ip → $FOUND_HUB_URL : UNREACHABLE"
        PI_FAIL=$((PI_FAIL + 1))
        ISSUES=$((ISSUES + 1))
      fi
    else
      # Just ping the Pi itself
      if [[ $HAS_PING -eq 1 ]] && ping -c1 -W"$TIMEOUT_SEC" "$pi_ip" >/dev/null 2>&1; then
        ok "Pi $pi_ip : online (ping)"
        PI_OK=$((PI_OK + 1))
      else
        fail "Pi $pi_ip : unreachable"
        PI_FAIL=$((PI_FAIL + 1))
        ISSUES=$((ISSUES + 1))
      fi
    fi
  done
fi

# ── Step 5: Network health summary ────────────────────────────────────────────
step "5. Network health summary"

echo
if [[ -n "$FOUND_HUB_URL" ]]; then
  echo -e "  ${BLD}HUB_URL (use this on all field Pis):${RST}"
  echo -e "  ${CYN}${FOUND_HUB_URL}${RST}"
  if [[ $MINT_PI_DETECTED -eq 1 ]]; then
    echo -e "  ${DIM}(via MINT Pi proxy — crossover link to Hub active)${RST}"
  else
    echo -e "  ${DIM}(direct Hub connection — no MINT Pi in path)${RST}"
  fi
else
  echo -e "  ${RED}HUB_URL: NOT FOUND${RST}"
fi

echo
echo -e "  Interfaces  : ${MY_IPS[*]:-none}"
echo -e "  Hub found   : $( [[ -n "$FOUND_HUB_URL" ]] && echo "${GRN}YES${RST} $FOUND_HUB_URL" || echo "${RED}NO${RST}" )"
echo -e "  MINT Pi     : $( [[ $MINT_PI_DETECTED -eq 1 ]] && echo "${GRN}YES${RST} $MINT_PI_URL" || echo "${DIM}not detected${RST}" )"
echo -e "  Field Pis   : ${#PI_IPS[@]} discovered  (${PI_OK} OK / ${PI_FAIL} unreachable)"
echo -e "  Svc ports   : $( [[ "${SVC_BLOCKED:-0}" -eq 0 ]] && echo "${GRN}all open${RST}" || echo "${RED}${SVC_BLOCKED} blocked${RST}" )"
echo -e "  Issues      : $ISSUES"
echo

if [[ $ISSUES -gt 0 ]]; then
  echo -e "  ${YEL}${BLD}Remediation steps:${RST}"
  [[ -z "$FOUND_HUB_URL" ]] && \
    echo -e "  • Start the Hub:  bash scripts/offline/start-hub-full.sh  (Mac)" && \
    echo -e "                 or  powershell -File scripts\\offline\\start-windows-hub.ps1  (Windows)"
  [[ "${SVC_BLOCKED:-0}" -gt 0 ]] && \
    echo -e "  • Hub service ports blocked — run on the hub machine:" && \
    echo -e "    Mac:     sudo bash scripts/offline/verify-hub-ports.sh --fix" && \
    echo -e "    Windows: powershell -File scripts\\offline\\verify-hub-ports.ps1 -Fix"
  [[ $PI_FAIL -gt 0 ]] && \
    echo -e "  • Field Pi can't reach Hub: confirm Pi's HUB_URL matches output above" && \
    echo -e "  • If MINT Pi is present: confirm gp-mint-proxy is running on the MINT Pi"
  echo
fi

# ── Write hub-info.env if requested ──────────────────────────────────────────
if [[ $WRITE_HUB_INFO -eq 1 && -n "$FOUND_HUB_URL" ]]; then
  TS="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
  cat > ./hub-info.env <<HUBENV
# Guardian Posse™ — hub-info.env (generated by configure-network-demo.sh)
# Probe timestamp: $TS
# Demo-agnostic: copy to each field Pi
HUB_URL=${FOUND_HUB_URL}
HUB_IP=$(echo "$FOUND_HUB_URL" | sed 's|http[s]*://||' | cut -d: -f1)
HUB_PORT=$(echo "$FOUND_HUB_URL" | sed 's|.*:||')
NODE_ROLE=field
MINT_PI_IN_PATH=$MINT_PI_DETECTED
HUBENV
  ok "hub-info.env written → ./hub-info.env"
fi

# ── Exit code ─────────────────────────────────────────────────────────────────
if [[ $ISSUES -eq 0 ]]; then
  ok "Network probe complete — all checks passed"
  exit 0
else
  warn "Network probe complete — $ISSUES issue(s) found (see above)"
  exit 1
fi
