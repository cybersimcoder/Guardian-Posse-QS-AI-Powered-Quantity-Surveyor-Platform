#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Read-only Hub Port Verification
#
#  Checks every hub service port for:
#    1. Local availability  (is the process actually listening?)
#    2. Network reachability (can LAN clients reach it — not just localhost?)
#    3. Bind address        (is the process on 0.0.0.0 or only 127.0.0.1?)
#    4. macOS Firewall      (reported only; this script never changes policy)
#
#  Run this any time services appear to be up locally but unreachable from
#  Pi nodes, laptops, or other machines on the same network.
#
#  Usage:
#    bash scripts/offline/verify-hub-ports.sh
#    bash scripts/offline/verify-hub-ports.sh --fix          # legacy alias; read-only guidance only
#    bash scripts/offline/verify-hub-ports.sh --quiet        # machine-readable, exit 1 on any fail
#    bash scripts/offline/verify-hub-ports.sh --hub-ip 192.168.1.100   # override detected LAN IP
#
#  Exit codes:
#    0 — all network-exposed ports were measured LAN-reachable
#    1 — a check failed or LAN reachability could not be measured
#    --fix never mutates firewall state; it only retains remediation guidance
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib/network-address.sh"
source "$SCRIPT_DIR/lib/hub-port-config.sh"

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
    --hub-ip)       [[ $# -ge 2 && -n "${2:-}" ]] || { echo "ERROR: --hub-ip requires an address" >&2; exit 1; }
                    HUB_IP_OVERRIDE="$2"; shift 2 ;;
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
if [[ $FIX_MODE -eq 1 ]]; then
  warn "--fix is read-only; no firewall policy or system setting is changed."
fi

# ── Detect LAN IP ─────────────────────────────────────────────────────────────
if [[ -n "$HUB_IP_OVERRIDE" ]]; then
  GP_ADVERTISE_IP="$HUB_IP_OVERRIDE"
fi
HUB_IP="$(gp_network_select_ipv4 || true)"

if [[ -z "$HUB_IP" ]]; then
  warn "Could not detect a usable LAN IPv4 — localhost probes remain available, but LAN reachability is UNKNOWN"
  warn "Pass --hub-ip <usable-lan-ip> only when it is the intended Hub address"
  HUB_IP="127.0.0.1"
  LAN_CHECK_POSSIBLE=0
  LAN_REACHABILITY_UNKNOWN=1
else
  LAN_CHECK_POSSIBLE=1
  LAN_REACHABILITY_UNKNOWN=0
fi

# ── Effective local Hub ports (read selected keys only; never source secrets) ─
ENV_FILE="${OFFLINE_ENV_FILE:-$SCRIPT_DIR/../../.env.offline}"
_config_value() {
  gp_hub_config_value "$ENV_FILE" "$1"
}
_effective_port() {
  local name="$1" fallback="$2" configured rc
  if [[ -n "${!name:-}" ]]; then
    printf '%s' "${!name}"
    return
  fi
  if configured="$(_config_value "$name")"; then
    printf '%s' "${configured:-$fallback}"
  else
    rc=$?
    [[ "$rc" == 1 ]] || {
      echo "ERROR: unsupported or invalid reserved port/profile syntax in local config." >&2
      exit 1
    }
    printf '%s' "$fallback"
  fi
}
API_PORT="$(_effective_port PORT 8080)"
GQS_PORT="$(_effective_port GUARDIAN_PORT 5173)"
NUCLEUS_ENC="$(_effective_port NUCLEUS_ENCODER_PORT 7340)"
NUCLEUS_DEC="$(_effective_port NUCLEUS_DECODER_PORT 7341)"
if _CORE_ONLY_CONFIG="$(_config_value CORE_ONLY)"; then
  CORE_ONLY="$_CORE_ONLY_CONFIG"
else
  _config_rc=$?
  [[ "$_config_rc" == 1 ]] || {
    echo "ERROR: unsupported or invalid reserved port/profile syntax in local config." >&2
    exit 1
  }
  CORE_ONLY="${CORE_ONLY:-0}"
fi

_JACOB_SINGLE_FRONTEND=0
_JACOB_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
if [ -f "$_JACOB_ROOT/scripts/jacob/packaging-inputs.cjs" ]; then
  node "$_JACOB_ROOT/scripts/jacob/packaging-inputs.cjs" "$_JACOB_ROOT" >/dev/null || {
    echo "ERROR: unified frontend source incomplete; listener selection not verified." >&2
    exit 1
  }
  _JACOB_SINGLE_FRONTEND=1
fi

# Format: "PORT:LABEL:NETWORK_EXPOSED". Unified tools share the selected UI
# listener; historical sources without the descriptor retain their old floor.
declare -a PORT_DEFS=(
  "${API_PORT}:API Server (all GP families):1"
  "${GQS_PORT}:Guardian QS UI:1"
  "${NUCLEUS_ENC}:Nucleus Codec Encoder:1"
  "${NUCLEUS_DEC}:Nucleus Codec Decoder:1"
)
if [[ "$CORE_ONLY" != "1" ]] && [ "$_JACOB_SINGLE_FRONTEND" = 0 ]; then
  PORT_DEFS+=(
    "5174:Forward Plan Engine:1"
    "5176:PCM^RTOS Grid:1"
    "5177:Guardian CRM:1"
    "5178:Verified Legal AI:1"
    "5179:AI Governance Evidence:1"
    "5180:Kojie Tools:1"
    "5181:Kojie Talent Scout:1"
    "5182:Sovereign WL Composer:1"
    "5183:LSOA Desktop Agent:1"
    "5184:AutoSpec:1"
  )
fi
PORT_DEFS+=(
  "11434:Ollama (local AI, loopback only):0"
  "5432:PostgreSQL (localhost-only):0"
)

declare -a SELECTED_HUB_PORTS=("$API_PORT" "$GQS_PORT" "$NUCLEUS_ENC" "$NUCLEUS_DEC")
if [[ "$CORE_ONLY" != "1" ]] && [ "$_JACOB_SINGLE_FRONTEND" = 0 ]; then
  SELECTED_HUB_PORTS+=(5174 5176 5177 5178 5179 5180 5181 5182 5183 5184)
fi
declare -a SEEN_HUB_PORTS=()
for _selected_port in "${SELECTED_HUB_PORTS[@]}"; do
  [[ "$_selected_port" =~ ^[0-9]{1,5}$ ]] &&
    (( 10#$_selected_port >= 1 && 10#$_selected_port <= 65535 )) || {
      echo "ERROR: invalid effective Hub port configuration." >&2
      exit 1
    }
  _normalized_port="$((10#$_selected_port))"
  for _seen_port in "${SEEN_HUB_PORTS[@]}"; do
    [[ "$_seen_port" != "$_normalized_port" ]] || {
      echo "ERROR: selected Hub services share port $_normalized_port." >&2
      exit 1
    }
  done
  SEEN_HUB_PORTS+=("$_normalized_port")
done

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
IS_MACOS=0

if [[ "$(uname -s)" == "Darwin" ]]; then
  IS_MACOS=1
  step "1. macOS Application Firewall"

  FW_STATE="$("$FIREWALL_CMD" --getglobalstate 2>/dev/null || true)"
  if echo "$FW_STATE" | grep -qi "enabled"; then
    warn "Application Firewall is ${C_YEL}ENABLED${C_RESET}${C_YEL} — inbound connections may be blocked"
    if [[ $QUIET -eq 0 ]]; then
      info "Firewall state: $FW_STATE"
    fi
  elif echo "$FW_STATE" | grep -qi "disabled"; then
    ok "Application Firewall is disabled"
  else
    warn "Application Firewall state is UNKNOWN; no firewall-policy conclusion is available"
  fi

  # Stealth mode check (can make ports appear closed even when bound)
  STEALTH="$("$FIREWALL_CMD" --getstealthmode 2>/dev/null || true)"
  if echo "$STEALTH" | grep -qi "enabled"; then
      warn "Stealth mode is ENABLED — ICMP visibility may be limited; TCP port reachability is measured separately"
  fi
else
  step "1. Firewall check (Linux)"
  # Check ufw on Linux/Pi
  if command -v ufw >/dev/null 2>&1; then
    UFW_STATUS="$(ufw status 2>/dev/null || true)"
    if echo "$UFW_STATUS" | grep -qi "Status: active"; then
      warn "ufw is active — check that hub ports are allowed"
    elif echo "$UFW_STATUS" | grep -qi "Status: inactive"; then
      ok "ufw is inactive"
    else
      warn "ufw state is UNKNOWN; no firewall-policy conclusion is available"
    fi
  else
    warn "ufw is unavailable; other host or network firewall policy is unverified"
  fi
fi

sep

# ── Step 2: Per-port check ────────────────────────────────────────────────────
step "2. Port-by-port verification  (hub LAN IP: ${C_CYN}${HUB_IP}${C_RESET})"
echo ""

declare -a BLOCKED_PORTS=()
declare -a NOT_LISTENING=()
declare -a LAN_UNKNOWN_PORTS=()

for entry in "${PORT_DEFS[@]}"; do
  PORT="${entry%%:*}"
  REST="${entry#*:}"
  LABEL="${REST%:*}"
  NET_EXPOSED="${REST##*:}"
  if [[ "$NET_EXPOSED" == "1" && "$LAN_CHECK_POSSIBLE" == "0" ]]; then
    LAN_UNKNOWN_PORTS+=("$PORT:$LABEL")
  fi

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
    if [[ "$NET_EXPOSED" == "1" ]]; then
      echo -e "  ${C_YEL}LISTENING LOCALLY; LAN UNKNOWN${C_RESET}"
      LAN_REACHABILITY_UNKNOWN=1
    else
      echo -e "  ${C_GRN}LISTENING${C_RESET} ${C_DIM}(localhost-only, not network-exposed)${C_RESET}"
    fi
  fi
done

sep

# ── Step 3 (no fix): remediation hints ───────────────────────────────────────
if [[ ${#NOT_LISTENING[@]} -gt 0 || ${#BLOCKED_PORTS[@]} -gt 0 || ${#LAN_UNKNOWN_PORTS[@]} -gt 0 ]]; then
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

    if [[ "$IS_MACOS" == "1" ]]; then
      warn "No firewall rules were changed. Manually review app-specific inbound access for the exact Hub runtime and intended peers; do not replace or disable the active ruleset."
    else
      warn "No firewall rules were changed. Manually review narrow protocol/port rules for intended peers; do not replace or disable the active ruleset."
    fi
  fi

  if [[ ${#LAN_UNKNOWN_PORTS[@]} -gt 0 ]]; then
    echo ""
    warn "LAN reachability is UNKNOWN for ${#LAN_UNKNOWN_PORTS[@]} network-exposed service(s); local TCP success is not LAN evidence."
    info "Supply a validated, usable Hub LAN address with --hub-ip <address> and rerun."
  fi
fi

# ── Step 4: Summary ───────────────────────────────────────────────────────────
sep
echo ""
if [[ $ISSUES -eq 0 && "$LAN_REACHABILITY_UNKNOWN" -eq 0 ]]; then
  ok  "${C_BOLD}All hub ports are LAN-reachable${C_RESET}  ·  Pi nodes can connect to all services"
  if [[ $QUIET -eq 0 ]]; then
    echo ""
    echo -e "  ${C_DIM}Hub LAN IP : ${HUB_IP}${C_RESET}"
    echo -e "  ${C_DIM}API Server : http://${HUB_IP}:${API_PORT}${C_RESET}"
    echo -e "  ${C_DIM}Guardian QS: http://${HUB_IP}:${GQS_PORT}${C_RESET}"
    echo -e "  ${C_DIM}Nucleus Enc: http://${HUB_IP}:${NUCLEUS_ENC}${C_RESET}"
    echo -e "  ${C_DIM}Nucleus Dec: http://${HUB_IP}:${NUCLEUS_DEC}${C_RESET}"
    echo -e "  ${C_DIM}Ollama     : local-only at http://127.0.0.1:11434${C_RESET}"
  fi
  echo ""
  exit 0
else
  fail "${C_BOLD}Hub port verification incomplete${C_RESET}  ·  ${ISSUES} failed check(s), ${#LAN_UNKNOWN_PORTS[@]} network-exposed service(s) with unknown LAN reachability"
  echo ""
  exit 1
fi
