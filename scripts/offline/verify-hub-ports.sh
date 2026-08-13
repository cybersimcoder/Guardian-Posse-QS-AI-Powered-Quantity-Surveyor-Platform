#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Hub Port Verification & Firewall Opener
#
#  Checks every hub service port for:
#    1. Local availability  (is the process actually listening?)
#    2. Network reachability (can LAN clients reach it — not just localhost?)
#    3. Bind address        (is the process on 0.0.0.0 or only 127.0.0.1?)
#    4. macOS Firewall      (is the Application Firewall blocking the port?)
#
#  Run this any time services appear to be up locally but unreachable from
#  Pi nodes, laptops, or other machines on the same network.
#
#  Usage:
#    bash scripts/offline/verify-hub-ports.sh
#    bash scripts/offline/verify-hub-ports.sh --fix          # apply firewall exceptions (needs sudo)
#    bash scripts/offline/verify-hub-ports.sh --quiet        # machine-readable, exit 1 on any fail
#    bash scripts/offline/verify-hub-ports.sh --hub-ip 192.168.1.100   # override detected LAN IP
#
#  Exit codes:
#    0 — all network-exposed ports are LAN-reachable
#    1 — one or more ports are blocked or not listening
#    2 — firewall exceptions were applied (--fix); re-run without --fix to verify
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

# ── Colours ───────────────────────────────────────────────────────────────────
if [[ -t 1 ]]; then
  C_RESET='\033[0m'; C_BOLD='\033[1m'
  C_GRN='\033[0;32m';  C_RED='\033[0;31m'
  C_YEL='\033[1;33m';  C_CYN='\033[0;36m'
  C_DIM='\033[2m';     C_MAG='\033[0;35m'
else
  C_RESET=''; C_BOLD=''; C_GRN=''; C_RED=''; C_YEL=''; C_CYN=''; C_DIM=''; C_MAG=''
fi

ok()   { echo -e "  ${C_GRN}✔${C_RESET}  $*"; }
fail() { echo -e "  ${C_RED}✖${C_RESET}  $*"; ISSUES=$((ISSUES+1)); }
warn() { echo -e "  ${C_YEL}⚠${C_RESET}  $*"; }
info() { echo -e "  ${C_CYN}·${C_RESET}  $*"; }
step() { echo -e "\n${C_BOLD}── $* ${C_RESET}"; }
sep()  { echo -e "${C_DIM}  ──────────────────────────────────────────${C_RESET}"; }

# ── Arg parsing ───────────────────────────────────────────────────────────────
FIX_MODE=0
QUIET=0
HUB_IP_OVERRIDE=""
ISSUES=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --fix)          FIX_MODE=1; shift ;;
    --quiet)        QUIET=1;    shift ;;
    --hub-ip)       HUB_IP_OVERRIDE="$2"; shift 2 ;;
    --hub-ip=*)     HUB_IP_OVERRIDE="${1#*=}"; shift ;;
    -h|--help)
      sed -n '3,25p' "${BASH_SOURCE[0]}" | sed 's/^#  \?//'; exit 0 ;;
    *) echo "Unknown option: $1  (try --help)" >&2; exit 1 ;;
  esac
done

# ── Banner ────────────────────────────────────────────────────────────────────
if [[ $QUIET -eq 0 ]]; then
  echo -e "${C_YEL}${C_BOLD}"
  echo "  ╔══════════════════════════════════════════════════════════╗"
  echo "  ║  Guardian Posse™  ·  Hub Port Verification              ║"
  echo "  ║  Network reachability + firewall check for all services  ║"
  echo "  ╚══════════════════════════════════════════════════════════╝"
  echo -e "${C_RESET}"
fi

# ── Detect LAN IP ─────────────────────────────────────────────────────────────
if [[ -n "$HUB_IP_OVERRIDE" ]]; then
  HUB_IP="$HUB_IP_OVERRIDE"
else
  HUB_IP=""
  # macOS: prefer the primary en0/en1 non-loopback IPv4
  if command -v ipconfig >/dev/null 2>&1; then
    for iface in en0 en1 en2; do
      _ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
      if [[ -n "$_ip" ]]; then HUB_IP="$_ip"; break; fi
    done
  fi
  # Fallback: first non-loopback inet addr from ifconfig
  if [[ -z "$HUB_IP" ]]; then
    HUB_IP="$(ifconfig 2>/dev/null \
      | grep -Eo 'inet (addr:)?([0-9]{1,3}\.){3}[0-9]{1,3}' \
      | grep -v '127\.0\.0\.' \
      | awk '{print $NF}' | head -1 || true)"
  fi
  # Linux fallback (Pi or Linux hub)
  if [[ -z "$HUB_IP" ]] && command -v hostname >/dev/null 2>&1; then
    HUB_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
fi

if [[ -z "$HUB_IP" ]]; then
  warn "Could not detect LAN IP — only localhost checks will run"
  warn "Pass --hub-ip 192.168.x.x to force the correct interface"
  HUB_IP="127.0.0.1"
  LAN_CHECK_POSSIBLE=0
else
  LAN_CHECK_POSSIBLE=1
fi

# ── Port definitions ──────────────────────────────────────────────────────────
# Format: "PORT:LABEL:NETWORK_EXPOSED"
# NETWORK_EXPOSED=1 means Pi nodes / LAN clients must reach it
# NETWORK_EXPOSED=0 means intentionally localhost-only (no LAN check)
declare -a PORT_DEFS=(
  "8080:API Server (all GP families):1"
  "5175:Guardian QS UI:1"
  "7340:Nucleus Codec Encoder:1"
  "7341:Nucleus Codec Decoder:1"
  "11434:Ollama (local AI):1"
  "5432:PostgreSQL (localhost-only):0"
)

# Allow env overrides (same vars as start-hub-full.sh)
API_PORT="${PORT:-8080}"
GQS_PORT="${GQS_PORT:-5175}"
NUCLEUS_ENC="${NUCLEUS_ENCODER_PORT:-7340}"
NUCLEUS_DEC="${NUCLEUS_DECODER_PORT:-7341}"

PORT_DEFS=(
  "${API_PORT}:API Server (all GP families):1"
  "${GQS_PORT}:Guardian QS UI:1"
  "${NUCLEUS_ENC}:Nucleus Codec Encoder:1"
  "${NUCLEUS_DEC}:Nucleus Codec Decoder:1"
  "11434:Ollama (local AI):1"
  "5432:PostgreSQL (localhost-only):0"
)

# ── Helper: nc-based connection test ─────────────────────────────────────────
_port_open() {
  local host="$1" port="$2"
  nc -z -w2 "$host" "$port" >/dev/null 2>&1
}

# ── Helper: lsof-based bind address check ────────────────────────────────────
_bind_addr() {
  local port="$1"
  # Returns "*" (all interfaces), "localhost", or ""
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null \
      | awk 'NR>1 {print $9}' \
      | head -1 \
      | sed 's/:.*//'
  fi
}

# ── Step 1: macOS Application Firewall state ──────────────────────────────────
FIREWALL_CMD="/usr/libexec/ApplicationFirewall/socketfilterfw"
FIREWALL_ON=0
IS_MACOS=0

if [[ "$(uname -s)" == "Darwin" ]]; then
  IS_MACOS=1
  step "1. macOS Application Firewall"

  FW_STATE="$("$FIREWALL_CMD" --getglobalstate 2>/dev/null || true)"
  if echo "$FW_STATE" | grep -qi "enabled"; then
    warn "Application Firewall is ${C_YEL}ENABLED${C_RESET}${C_YEL} — inbound connections may be blocked"
    FIREWALL_ON=1
    if [[ $QUIET -eq 0 ]]; then
      info "Firewall state: $FW_STATE"
    fi
  else
    ok  "Application Firewall is disabled — no inbound blocks from macOS firewall"
  fi

  # Stealth mode check (can make ports appear closed even when bound)
  STEALTH="$("$FIREWALL_CMD" --getstealthmode 2>/dev/null || true)"
  if echo "$STEALTH" | grep -qi "enabled"; then
    warn "Stealth mode is ENABLED — Hub will not reply to ICMP probes from Pi nodes"
    ISSUES=$((ISSUES+1))
    if [[ $FIX_MODE -eq 1 ]]; then
      info "Disabling stealth mode…"
      sudo "$FIREWALL_CMD" --setstealthmode off 2>/dev/null && ok "Stealth mode OFF" || warn "Could not disable stealth mode (try running with sudo)"
    else
      info "Fix: sudo $FIREWALL_CMD --setstealthmode off"
    fi
  fi
else
  step "1. Firewall check (Linux)"
  # Check ufw on Linux/Pi
  if command -v ufw >/dev/null 2>&1; then
    UFW_STATUS="$(ufw status 2>/dev/null || true)"
    if echo "$UFW_STATUS" | grep -qi "Status: active"; then
      warn "ufw is active — check that hub ports are allowed"
      FIREWALL_ON=1
    else
      ok "ufw is inactive — no ufw firewall blocks"
    fi
  else
    ok "No ufw/iptables active firewall detected"
  fi
fi

sep

# ── Step 2: Per-port check ────────────────────────────────────────────────────
step "2. Port-by-port verification  (hub LAN IP: ${C_CYN}${HUB_IP}${C_RESET})"
echo ""

declare -a BLOCKED_PORTS=()
declare -a NOT_LISTENING=()

for entry in "${PORT_DEFS[@]}"; do
  PORT="${entry%%:*}"
  REST="${entry#*:}"
  LABEL="${REST%:*}"
  NET_EXPOSED="${REST##*:}"

  printf "  ${C_BOLD}%-6s${C_RESET}  ${C_DIM}%-35s${C_RESET}" "$PORT" "$LABEL"

  # a) Is it even listening locally?
  if ! _port_open "127.0.0.1" "$PORT"; then
    echo -e "  ${C_RED}NOT RUNNING${C_RESET}"
    NOT_LISTENING+=("$PORT:$LABEL")
    ISSUES=$((ISSUES+1))
    continue
  fi

  # b) What address is it bound to?
  BIND="$(_bind_addr "$PORT")"
  case "$BIND" in
    "*")           BIND_LABEL="${C_GRN}0.0.0.0 (all interfaces)${C_RESET}" ;;
    "localhost"|"127.0.0.1")
                   BIND_LABEL="${C_YEL}127.0.0.1 (localhost only)${C_RESET}" ;;
    "")            BIND_LABEL="${C_DIM}unknown${C_RESET}" ;;
    *)             BIND_LABEL="${C_CYN}${BIND}${C_RESET}" ;;
  esac

  # c) Check LAN reachability for network-exposed ports
  if [[ "$NET_EXPOSED" == "1" && "$LAN_CHECK_POSSIBLE" == "1" ]]; then
    if _port_open "$HUB_IP" "$PORT"; then
      echo -e "  ${C_GRN}OPEN${C_RESET}"
      if [[ $QUIET -eq 0 ]]; then
        echo -e "             bind=${BIND_LABEL}"
      fi
    else
      echo -e "  ${C_RED}BLOCKED${C_RESET} (running locally but unreachable from network)"
      echo -e "             bind=${BIND_LABEL}"
      if [[ "$BIND" == "localhost" || "$BIND" == "127.0.0.1" ]]; then
        warn "  → Service is binding on localhost only — LAN clients can never reach it"
        warn "  → Fix: ensure HOST=0.0.0.0 is set in .env.offline and restart the service"
      else
        warn "  → macOS Application Firewall is likely blocking inbound port $PORT"
        if [[ $FIX_MODE -eq 0 ]]; then
          info "  → Fix: run  bash scripts/offline/verify-hub-ports.sh --fix  to open this port"
        fi
      fi
      BLOCKED_PORTS+=("$PORT")
      ISSUES=$((ISSUES+1))
    fi
  else
    # localhost-only service or no LAN IP — just confirm it's running
    echo -e "  ${C_GRN}LISTENING${C_RESET} ${C_DIM}(localhost-only, not network-exposed)${C_RESET}"
  fi
done

sep

# ── Step 3: --fix — apply macOS Application Firewall exceptions ───────────────
if [[ $FIX_MODE -eq 1 && ${#BLOCKED_PORTS[@]} -gt 0 && $IS_MACOS -eq 1 ]]; then
  step "3. Applying firewall exceptions (--fix mode)"

  # Find the node binary used to run hub services
  NODE_BIN="$(command -v node 2>/dev/null || true)"
  if [[ -z "$NODE_BIN" ]]; then
    # Try nvm / brew paths
    for candidate in \
      "/opt/homebrew/bin/node" \
      "/usr/local/bin/node" \
      "$HOME/.nvm/versions/node/$(ls $HOME/.nvm/versions/node/ 2>/dev/null | tail -1)/bin/node"
    do
      if [[ -x "$candidate" ]]; then NODE_BIN="$candidate"; break; fi
    done
  fi

  # Find the pnpm binary (used for Guardian QS dev server)
  PNPM_BIN="$(command -v pnpm 2>/dev/null || true)"
  OLLAMA_BIN="$(command -v ollama 2>/dev/null || true)"

  _add_fw_exception() {
    local binary="$1" name="$2"
    if [[ -z "$binary" || ! -x "$binary" ]]; then
      warn "Cannot find $name binary — skipping firewall exception"
      return
    fi
    info "Adding firewall exception for: $binary"
    sudo "$FIREWALL_CMD" --add "$binary"       >/dev/null 2>&1 && \
    sudo "$FIREWALL_CMD" --unblockapp "$binary" >/dev/null 2>&1 && \
    ok  "Firewall exception set for $name ($binary)" || \
    warn "Could not set exception for $name — try running the full script with sudo"
  }

  _add_fw_exception "$NODE_BIN"    "Node.js"
  [[ -n "$PNPM_BIN"   ]] && _add_fw_exception "$PNPM_BIN"   "pnpm"
  [[ -n "$OLLAMA_BIN" ]] && _add_fw_exception "$OLLAMA_BIN" "Ollama"

  sep
  echo ""
  warn "Firewall exceptions applied.  ${C_BOLD}Restart hub services for changes to take effect:${C_RESET}"
  info "bash scripts/offline/start-hub-full.sh"
  info "Then re-run:  bash scripts/offline/verify-hub-ports.sh"
  echo ""
  exit 2
fi

if [[ $FIX_MODE -eq 1 && ${#BLOCKED_PORTS[@]} -eq 0 && $IS_MACOS -eq 1 ]]; then
  ok "--fix requested but no blocked ports found — nothing to change"
fi

# ── Step 3 (no fix): remediation hints ───────────────────────────────────────
if [[ ${#NOT_LISTENING[@]} -gt 0 || ${#BLOCKED_PORTS[@]} -gt 0 ]]; then
  step "3. Remediation"

  if [[ ${#NOT_LISTENING[@]} -gt 0 ]]; then
    echo ""
    warn "Services not running — restart the hub:"
    info "  bash scripts/offline/start-hub-full.sh"
    echo ""
  fi

  if [[ ${#BLOCKED_PORTS[@]} -gt 0 ]]; then
    BLOCKED_LIST="$(IFS=','; echo "${BLOCKED_PORTS[*]}")"
    echo ""
    warn "Ports blocked at the network level: ${C_RED}${BLOCKED_LIST}${C_RESET}"
    echo ""

    if [[ $IS_MACOS -eq 1 ]]; then
      if [[ $FIREWALL_ON -eq 1 ]]; then
        info "Quick fix (opens firewall for Node.js + pnpm + Ollama):"
        info "  sudo bash scripts/offline/verify-hub-ports.sh --fix"
        echo ""
        info "Manual option (open specific ports via pf):"
        info "  echo 'pass in proto tcp from any to any port {${BLOCKED_LIST}}' | sudo pfctl -f -"
        info "  sudo pfctl -e"
        echo ""
        info "One-time option (allow all for testing — revert after):"
        info "  sudo /usr/libexec/ApplicationFirewall/socketfilterfw --setglobalstate off"
        info "  (re-enable with: sudo ... --setglobalstate on)"
      else
        # Firewall is off but port is still blocked — binding issue
        warn "Application Firewall is OFF but port is still blocked."
        warn "This means the service is binding on 127.0.0.1 (localhost) only."
        info "Fix: ensure .env.offline contains  HOST=0.0.0.0  then restart:"
        info "  bash scripts/offline/start-hub-full.sh"
      fi
    else
      # Linux
      info "To open ports on Linux/Pi:"
      for p in "${BLOCKED_PORTS[@]}"; do
        info "  sudo ufw allow $p/tcp"
      done
    fi
  fi
fi

# ── Step 4: Summary ───────────────────────────────────────────────────────────
sep
echo ""
if [[ $ISSUES -eq 0 ]]; then
  ok  "${C_BOLD}All hub ports are LAN-reachable${C_RESET}  ·  Pi nodes can connect to all services"
  if [[ $QUIET -eq 0 ]]; then
    echo ""
    echo -e "  ${C_DIM}Hub LAN IP : ${HUB_IP}${C_RESET}"
    echo -e "  ${C_DIM}API Server : http://${HUB_IP}:${API_PORT}${C_RESET}"
    echo -e "  ${C_DIM}Guardian QS: http://${HUB_IP}:${GQS_PORT}${C_RESET}"
    echo -e "  ${C_DIM}Nucleus Enc: http://${HUB_IP}:${NUCLEUS_ENC}${C_RESET}"
    echo -e "  ${C_DIM}Nucleus Dec: http://${HUB_IP}:${NUCLEUS_DEC}${C_RESET}"
    echo -e "  ${C_DIM}Ollama     : http://${HUB_IP}:11434${C_RESET}"
  fi
  echo ""
  exit 0
else
  fail "${C_BOLD}${ISSUES} issue(s) found${C_RESET}  ·  see remediation steps above"
  echo ""
  exit 1
fi
