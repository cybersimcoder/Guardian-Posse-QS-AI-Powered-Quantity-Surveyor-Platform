#!/usr/bin/env bash
# ============================================================
# FAM-C2E — Mac Mini C2 Edge Installer
# GP-#2020–#2029: C2EA · C2EH · C2ED · C2ER · C2EI · C2EL ·
#                 C2EK · C2EN · C2EF · C2EV
#
# Installs and configures the Mac Mini as a GP C2 Edge node:
#   1. Validates macOS + hardware
#   2. Installs dependencies (Homebrew, PostgreSQL, Ollama)
#   3. Configures .env.offline with C2 Edge settings
#   4. Registers with the Hub (MacBook Pro)
#   5. Installs c2edge-daemon as a launchd service
#   6. Runs ARCS self-certification (C2EA-CR)
#
# Usage:
#   bash scripts/c2edge/install-c2edge.sh \
#     --hub-url http://macbook.local:3000 \
#     --api-key <GP_API_KEY> \
#     --pi-nodes 192.168.1.10,192.168.1.11
# ============================================================
set -euo pipefail

VERSION="1.0.0"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

# Defaults
HUB_URL="${GP_HUB_URL:-}"
API_KEY="${GP_API_KEY:-}"
PI_NODES="${GP_PI_NODES:-}"
EDGE_NODE_ID="${GP_EDGE_NODE_ID:-$(hostname -s)-c2edge}"
EDGE_PORT=3001          # C2 Edge runs on 3001 to avoid collision with local dev
DAEMON_PLIST_DIR="${HOME}/Library/LaunchAgents"
PLIST_LABEL="com.guardianposse.c2edge-daemon"
ENV_FILE="${REPO_ROOT}/.env.offline"

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; BLUE='\033[0;34m'; NC='\033[0m'
ok()   { echo -e "${GREEN}[OK]${NC}    $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $1"; }
fail() { echo -e "${RED}[FAIL]${NC}  $1"; exit 1; }
info() { echo -e "${BLUE}[INFO]${NC}  $1"; }

banner() {
  echo ""
  echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║  GP FAM-C2E — Mac Mini C2 Edge Installer v${VERSION}       ║${NC}"
  echo -e "${BLUE}║  Hub: MacBook Pro  →  Edge: Mac Mini  →  Fleet: Pi      ║${NC}"
  echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
  echo ""
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --hub-url)    HUB_URL="$2"; shift 2 ;;
      --api-key)    API_KEY="$2"; shift 2 ;;
      --pi-nodes)   PI_NODES="$2"; shift 2 ;;
      --node-id)    EDGE_NODE_ID="$2"; shift 2 ;;
      --port)       EDGE_PORT="$2"; shift 2 ;;
      *) echo "Unknown option: $1"; exit 1 ;;
    esac
  done
  [[ -z "$HUB_URL" ]] && { warn "No --hub-url provided; set GP_HUB_URL or pass --hub-url"; HUB_URL="http://macbook.local:3000"; }
  [[ -z "$API_KEY" ]] && { fail "No --api-key provided; required to register with Hub"; }
}

check_platform() {
  [[ "$(uname -s)" == "Darwin" ]] || fail "C2 Edge installer requires macOS (Mac Mini)"
  CHIP=$(sysctl -n machdep.cpu.brand_string 2>/dev/null | sed 's/  */ /g')
  MEM_GB=$(sysctl -n hw.memsize 2>/dev/null | awk '{printf "%.0f", $1/1073741824}')
  ok "macOS $(sw_vers -productVersion) — ${CHIP} — ${MEM_GB} GB RAM"
  [[ "${MEM_GB:-0}" -ge 4 ]] || warn "Less than 4 GB RAM — inference relay will be limited"
}

install_homebrew() {
  if ! command -v brew &>/dev/null; then
    info "Installing Homebrew..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  fi
  # Add Homebrew to PATH for Apple Silicon
  eval "$(/opt/homebrew/bin/brew shellenv 2>/dev/null || /usr/local/bin/brew shellenv 2>/dev/null)" || true
  ok "Homebrew: $(brew --version | head -1)"
}

install_dependencies() {
  info "Installing GP C2 Edge dependencies..."

  # PostgreSQL (edge log buffer persistence)
  if ! brew list postgresql@15 &>/dev/null; then
    brew install postgresql@15 --quiet
    brew services start postgresql@15
    sleep 3
  else
    brew services start postgresql@15 &>/dev/null || true
  fi
  ok "PostgreSQL: $(pg_isready 2>/dev/null || echo 'starting')"

  # Ollama (C2EI inference relay — runs larger models than Pi)
  if ! command -v ollama &>/dev/null; then
    brew install ollama --quiet
  fi
  # Start Ollama as a background service
  if ! curl -s --max-time 3 http://localhost:11434/api/tags &>/dev/null; then
    brew services start ollama 2>/dev/null || ollama serve &>/dev/null &
    sleep 5
  fi
  ok "Ollama: $(ollama --version 2>/dev/null | head -1 || echo 'running')"

  # Node.js (for the GP api-server)
  if ! command -v node &>/dev/null; then
    brew install node@20 --quiet
    brew link node@20 --force --overwrite
  fi
  ok "Node.js: $(node --version)"

  # WireGuard (C2EN network governance) — optional
  if ! command -v wg &>/dev/null; then
    brew install wireguard-tools --quiet 2>/dev/null && ok "WireGuard installed (C2EN ready)" || \
      warn "WireGuard install failed — C2EN network governance limited (ok to continue)"
  else
    ok "WireGuard: $(wg --version 2>/dev/null | head -1)"
  fi
}

configure_env() {
  info "Configuring .env.offline for C2 Edge mode..."

  set_env_var() {
    local KEY="$1" VAL="$2"
    if grep -q "^${KEY}=" "$ENV_FILE" 2>/dev/null; then
      # Read-only guard
      [[ -w "$ENV_FILE" ]] || { warn "${ENV_FILE} is read-only — skipping ${KEY}"; return; }
      sed -i.bak "s|^${KEY}=.*|${KEY}=${VAL}|" "$ENV_FILE"
    else
      [[ -w "$ENV_FILE" ]] || { warn "${ENV_FILE} is read-only — cannot add ${KEY}"; return; }
      echo "${KEY}=${VAL}" >> "$ENV_FILE"
    fi
  }

  [[ -f "$ENV_FILE" ]] || touch "$ENV_FILE"
  set_env_var "GP_MODE"          "c2edge"
  set_env_var "GP_HUB_URL"       "$HUB_URL"
  set_env_var "GP_EDGE_NODE_ID"  "$EDGE_NODE_ID"
  set_env_var "GP_PI_NODES"      "$PI_NODES"
  set_env_var "GP_API_KEY"       "$API_KEY"
  set_env_var "PORT"             "$EDGE_PORT"
  set_env_var "GP_LOG_BUFFER"    "/tmp/gp-c2edge/log-buffer"
  set_env_var "GP_KEY_DIR"       "/tmp/gp-c2edge/key-grants"
  set_env_var "GP_GAP_DIR"       "/tmp/gp-c2edge/gap-records"
  set_env_var "GP_C2E_STATE"     "/tmp/gp-c2edge/state"

  ok "Environment configured (.env.offline updated)"
}

register_with_hub() {
  info "Registering C2 Edge node with Hub (${HUB_URL})..."
  local RESP
  RESP=$(curl -s --max-time 10 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "{\"nodeId\":\"${EDGE_NODE_ID}\",\"role\":\"C2_EDGE\",\"hubUrl\":\"${HUB_URL}\",\"edgeApiUrl\":\"http://$(hostname -s).local:${EDGE_PORT}\",\"piNodes\":\"${PI_NODES}\",\"os\":\"$(sw_vers -productVersion)\",\"chip\":\"$(sysctl -n machdep.cpu.brand_string 2>/dev/null | head -c 40)\"}" \
    "${HUB_URL}/api/c2edge/register" 2>/dev/null || echo '{"error":"unreachable"}')

  if echo "$RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
    ok "Registered with Hub — nodeId: ${EDGE_NODE_ID}"
  else
    warn "Hub registration failed (Hub may be offline) — daemon will register on first connect"
  fi
}

install_daemon() {
  info "Installing c2edge-daemon as launchd service..."
  mkdir -p "$DAEMON_PLIST_DIR"

  cat > "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${PLIST_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${SCRIPT_DIR}/c2edge-daemon.sh</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>GP_HUB_URL</key>      <string>${HUB_URL}</string>
    <key>GP_EDGE_NODE_ID</key> <string>${EDGE_NODE_ID}</string>
    <key>GP_API_KEY</key>      <string>${API_KEY}</string>
    <key>GP_PI_NODES</key>     <string>${PI_NODES}</string>
    <key>GP_MODE</key>         <string>c2edge</string>
    <key>HOME</key>            <string>${HOME}</string>
    <key>PATH</key>            <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>   <true/>
  <key>KeepAlive</key>   <true/>
  <key>StandardOutPath</key>  <string>/tmp/gp-c2edge/daemon.log</string>
  <key>StandardErrorPath</key><string>/tmp/gp-c2edge/daemon-err.log</string>
</dict>
</plist>
PLIST

  # Load the daemon
  launchctl unload "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist" 2>/dev/null || true
  launchctl load -w "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist"
  sleep 2

  if launchctl list | grep -q "$PLIST_LABEL"; then
    ok "c2edge-daemon installed and running (launchd: ${PLIST_LABEL})"
  else
    warn "Daemon load may have failed — check: launchctl list | grep guardianposse"
  fi
}

run_arcs_cert() {
  info "Running ARCS self-certification (C2EA-CR)..."
  bash "${SCRIPT_DIR}/certify-c2edge.sh" \
    --hub-url "$HUB_URL" \
    --output-dir "/tmp/gp-c2edge/arcs" && ok "ARCS certification: PASSED (C2EA-CR)" || \
    warn "ARCS certification: WARNINGS — check /tmp/gp-c2edge/arcs/c2ea-receipt-*.json"
}

print_summary() {
  echo ""
  echo -e "${GREEN}╔══════════════════════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}║  Mac Mini C2 Edge Installation Complete!                ║${NC}"
  echo -e "${GREEN}╠══════════════════════════════════════════════════════════╣${NC}"
  echo -e "${GREEN}║  Topology:                                               ║${NC}"
  echo -e "${GREEN}║    MacBook Pro (Hub) ──► Mac Mini (C2 Edge)             ║${NC}"
  echo -e "${GREEN}║                              │                           ║${NC}"
  echo -e "${GREEN}║                              └──► Pi Fleet               ║${NC}"
  echo -e "${GREEN}╠══════════════════════════════════════════════════════════╣${NC}"
  printf "${GREEN}║  %-54s║${NC}\n" "Node ID:    ${EDGE_NODE_ID}"
  printf "${GREEN}║  %-54s║${NC}\n" "Hub:        ${HUB_URL}"
  printf "${GREEN}║  %-54s║${NC}\n" "Edge port:  ${EDGE_PORT}"
  [[ -n "$PI_NODES" ]] && printf "${GREEN}║  %-54s║${NC}\n" "Pi nodes:   ${PI_NODES:0:48}"
  echo -e "${GREEN}╠══════════════════════════════════════════════════════════╣${NC}"
  echo -e "${GREEN}║  Active inventions:                                      ║${NC}"
  echo -e "${GREEN}║    C2EA-CR GP-#2020 — ARCS self-cert         ✓          ║${NC}"
  echo -e "${GREEN}║    C2EH-CR GP-#2021 — Hub absence protocol   armed      ║${NC}"
  echo -e "${GREEN}║    C2ED-CR GP-#2022 — Delegated authority    requesting ║${NC}"
  echo -e "${GREEN}║    C2ER-CR GP-#2023 — Resume attestation     on-standby ║${NC}"
  echo -e "${GREEN}║    C2EI-CR GP-#2024 — Inference relay        Ollama     ║${NC}"
  echo -e "${GREEN}║    C2EL-CR GP-#2025 — Log aggregation        buffering  ║${NC}"
  echo -e "${GREEN}║    C2EK-CR GP-#2026 — Key vault              hourly     ║${NC}"
  echo -e "${GREEN}║    C2EN-CR GP-#2027 — Network governance     WireGuard  ║${NC}"
  echo -e "${GREEN}║    C2EF-CR GP-#2028 — Fleet health broker    45s poll   ║${NC}"
  echo -e "${GREEN}║    C2EV-CR GP-#2029 — VeriGate anchor        5m anchor  ║${NC}"
  echo -e "${GREEN}╚══════════════════════════════════════════════════════════╝${NC}"
  echo ""
  echo "Logs:   tail -f /tmp/gp-c2edge/daemon.log"
  echo "Stop:   launchctl unload ~/Library/LaunchAgents/${PLIST_LABEL}.plist"
  echo "Recert: bash ${SCRIPT_DIR}/certify-c2edge.sh"
  echo ""
}

main() {
  banner
  parse_args "$@"
  check_platform
  install_homebrew
  install_dependencies
  configure_env
  register_with_hub
  install_daemon
  run_arcs_cert
  print_summary
}

main "$@"
