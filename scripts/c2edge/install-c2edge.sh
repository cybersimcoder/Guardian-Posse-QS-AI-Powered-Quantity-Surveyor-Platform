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
USER_CONFIG_DIR="${HOME}/.config/gp-c2edge"
DAEMON_ENV_FILE="${USER_CONFIG_DIR}/daemon.env"
DAEMON_LOG_DIR="${HOME}/Library/Logs/GP-C2Edge"
DAEMON_LOG_FILE="${DAEMON_LOG_DIR}/daemon.log"
C2E_RUNTIME_DIR="${GP_C2E_RUNTIME_DIR:-/tmp/gp-c2edge}"

# Migrate/use existing local configuration before defaults are applied. Explicit
# installer arguments can still override these values; otherwise reruns retain
# the existing node identity, endpoint, and credential.
EXTERNAL_HUB_URL="${GP_HUB_URL-}"; EXTERNAL_HUB_URL_SET="${GP_HUB_URL+x}"
EXTERNAL_API_KEY="${GP_API_KEY-}"; EXTERNAL_API_KEY_SET="${GP_API_KEY+x}"
EXTERNAL_PI_NODES="${GP_PI_NODES-}"; EXTERNAL_PI_NODES_SET="${GP_PI_NODES+x}"
EXTERNAL_NODE_ID="${GP_EDGE_NODE_ID-}"; EXTERNAL_NODE_ID_SET="${GP_EDGE_NODE_ID+x}"

config_owner() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%u' "$1"; else stat -c '%u' "$1"; fi
}
config_mode() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%Lp' "$1"; else stat -c '%a' "$1"; fi
}
config_is_private() {
  local MODE="$1"
  (( (8#${MODE} & 077) == 0 ))
}
decode_config_value() {
  if [[ "$(uname -s)" == Darwin ]]; then base64 -D; else base64 -d; fi
}
config_fail() {
  echo "[FAIL] Unsafe C2 Edge secret config; refusing to read or change it." >&2
  exit 1
}

load_config_data() {
  local PATH_TO_CONFIG="$1" encoded
  encoded="$(python3 - "$PATH_TO_CONFIG" <<'PY'
import base64, re, shlex, sys

wanted = ("GP_HUB_URL", "GP_EDGE_NODE_ID", "GP_API_KEY", "GP_PI_NODES")
values = {}
try:
    with open(sys.argv[1], encoding="utf-8") as stream:
        for raw in stream:
            line = raw.rstrip("\n")
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            match = re.fullmatch(r"(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)", line)
            if not match:
                # A general .env.offline may contain unrelated legacy syntax;
                # it is ignored, never interpreted.
                continue
            key, raw_value = match.groups()
            if key not in wanted:
                continue
            if key in values:
                raise ValueError()
            parts = shlex.split(raw_value, comments=False, posix=True)
            if len(parts) != 1:
                raise ValueError()
            value = parts[0]
            if any(ord(ch) < 32 or ord(ch) == 127 for ch in value) or "$" in value or "`" in value:
                raise ValueError()
            values[key] = value
    for key in wanted:
        print(base64.b64encode(values.get(key, "").encode()).decode())
except Exception:
    print("Invalid C2 Edge config values; refusing to read config.", file=sys.stderr)
    sys.exit(1)
PY
  )" || config_fail
  local HUB_B64 NODE_B64 API_B64 PI_B64
  {
    IFS= read -r HUB_B64
    IFS= read -r NODE_B64
    IFS= read -r API_B64
    IFS= read -r PI_B64
  } <<< "$encoded"
  [[ -n "${GP_HUB_URL:-}" ]] || GP_HUB_URL="$(printf '%s' "$HUB_B64" | decode_config_value)"
  [[ -n "${GP_EDGE_NODE_ID:-}" ]] || GP_EDGE_NODE_ID="$(printf '%s' "$NODE_B64" | decode_config_value)"
  [[ -n "${GP_API_KEY:-}" ]] || GP_API_KEY="$(printf '%s' "$API_B64" | decode_config_value)"
  [[ -n "${GP_PI_NODES:-}" ]] || GP_PI_NODES="$(printf '%s' "$PI_B64" | decode_config_value)"
}

# Validate all existing secret custody before reading or changing permissions.
if [[ -e "$USER_CONFIG_DIR" || -L "$USER_CONFIG_DIR" ]]; then
  [[ ! -L "$USER_CONFIG_DIR" && -d "$USER_CONFIG_DIR" ]] || config_fail
  [[ "$(config_owner "$USER_CONFIG_DIR")" == "$(id -u)" ]] || config_fail
  config_is_private "$(config_mode "$USER_CONFIG_DIR")" || config_fail
fi
if [[ -e "$DAEMON_ENV_FILE" || -L "$DAEMON_ENV_FILE" ]]; then
  [[ ! -L "$DAEMON_ENV_FILE" && -f "$DAEMON_ENV_FILE" && -r "$DAEMON_ENV_FILE" ]] || config_fail
  [[ "$(config_owner "$DAEMON_ENV_FILE")" == "$(id -u)" ]] || config_fail
  config_is_private "$(config_mode "$DAEMON_ENV_FILE")" || config_fail
  load_config_data "$DAEMON_ENV_FILE"
elif [[ "${C2E_TEST_MODE:-false}" != true && -f "${REPO_ROOT}/.env.offline" ]]; then
  # Compatibility with installations that kept settings in .env.offline.
  [[ ! -L "${REPO_ROOT}/.env.offline" && -f "${REPO_ROOT}/.env.offline" ]] || config_fail
  [[ "$(config_owner "${REPO_ROOT}/.env.offline")" == "$(id -u)" ]] || config_fail
  config_is_private "$(config_mode "${REPO_ROOT}/.env.offline")" || config_fail
  load_config_data "${REPO_ROOT}/.env.offline"
fi
[[ -n "$EXTERNAL_HUB_URL_SET" ]] && GP_HUB_URL="$EXTERNAL_HUB_URL"
[[ -n "$EXTERNAL_API_KEY_SET" ]] && GP_API_KEY="$EXTERNAL_API_KEY"
[[ -n "$EXTERNAL_PI_NODES_SET" ]] && GP_PI_NODES="$EXTERNAL_PI_NODES"
[[ -n "$EXTERNAL_NODE_ID_SET" ]] && GP_EDGE_NODE_ID="$EXTERNAL_NODE_ID"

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

  set_env_var_if_missing() {
    local KEY="$1" VAL="$2"
    grep -q "^${KEY}=" "$ENV_FILE" 2>/dev/null && return
    [[ -w "$ENV_FILE" ]] || { warn "${ENV_FILE} is read-only — cannot add ${KEY}"; return; }
    printf '%s=%s\n' "$KEY" "$VAL" >> "$ENV_FILE"
  }

  [[ -f "$ENV_FILE" ]] || touch "$ENV_FILE"
  set_env_var_if_missing "GP_MODE"          "c2edge"
  set_env_var_if_missing "GP_HUB_URL"       "$HUB_URL"
  set_env_var_if_missing "GP_EDGE_NODE_ID"  "$EDGE_NODE_ID"
  set_env_var_if_missing "GP_PI_NODES"      "$PI_NODES"
  set_env_var_if_missing "PORT"             "$EDGE_PORT"
  set_env_var_if_missing "GP_LOG_BUFFER"    "${C2E_RUNTIME_DIR}/log-buffer"
  set_env_var_if_missing "GP_KEY_DIR"       "${C2E_RUNTIME_DIR}/key-grants"
  set_env_var_if_missing "GP_GAP_DIR"       "${C2E_RUNTIME_DIR}/gap-records"
  set_env_var_if_missing "GP_C2E_STATE"     "${C2E_RUNTIME_DIR}/state"

  # Keep launchd's plist free of credentials. The daemon reads this owner-only
  # file at startup; write atomically so an interrupted rerun cannot truncate it.
  mkdir -p "$USER_CONFIG_DIR"
  chmod 700 "$USER_CONFIG_DIR"
  local TMP_ENV
  TMP_ENV=$(mktemp "${USER_CONFIG_DIR}/daemon.env.XXXXXX")
  {
    printf 'GP_HUB_URL=%q\n' "$HUB_URL"
    printf 'GP_EDGE_NODE_ID=%q\n' "$EDGE_NODE_ID"
    printf 'GP_API_KEY=%q\n' "$API_KEY"
    printf 'GP_PI_NODES=%q\n' "$PI_NODES"
    printf 'GP_MODE=%q\n' "c2edge"
    printf 'GP_C2E_ENV_FILE=%q\n' "$DAEMON_ENV_FILE"
    printf 'GP_C2E_LOG_FILE=%q\n' "$DAEMON_LOG_FILE"
  } > "$TMP_ENV"
  chmod 600 "$TMP_ENV"
  mv "$TMP_ENV" "$DAEMON_ENV_FILE"

  ok "Environment configured (credentials stored in owner-only local config)"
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
  mkdir -p "$DAEMON_LOG_DIR" "$C2E_RUNTIME_DIR"
  chmod 700 "$DAEMON_LOG_DIR" "$C2E_RUNTIME_DIR"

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
    <key>GP_C2E_ENV_FILE</key> <string>${DAEMON_ENV_FILE}</string>
    <key>GP_C2E_LAUNCHD_LOGGING</key> <string>false</string>
    <key>HOME</key>            <string>${HOME}</string>
    <key>PATH</key>            <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>   <true/>
  <key>KeepAlive</key>   <true/>
  <key>StandardOutPath</key>  <string>/dev/null</string>
  <key>StandardErrorPath</key><string>/dev/null</string>
</dict>
</plist>
PLIST
  chmod 600 "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist"

  # Modern per-user launchd domain. Bootout tolerates a first install; bootstrap
  # registers RunAtLoad and KeepAlive for this user's login session.
  local GUI_DOMAIN="gui/$(id -u)"
  launchctl bootout "$GUI_DOMAIN" "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist" 2>/dev/null || true
  launchctl enable "${GUI_DOMAIN}/${PLIST_LABEL}"
  launchctl bootstrap "$GUI_DOMAIN" "${DAEMON_PLIST_DIR}/${PLIST_LABEL}.plist"
  sleep 2

  if launchctl print "${GUI_DOMAIN}/${PLIST_LABEL}" >/dev/null 2>&1; then
    ok "c2edge-daemon bootstrapped in ${GUI_DOMAIN} (launchd: ${PLIST_LABEL})"
  else
    warn "Daemon bootstrap may have failed — check: launchctl print ${GUI_DOMAIN}/${PLIST_LABEL}"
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
  echo "Logs:   tail -f ${DAEMON_LOG_FILE}"
  echo "Stop:   launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/${PLIST_LABEL}.plist"
  echo "Pi logs: sender is NOT installed/configured on the Pi nodes by this Mac installer."
  echo "         On each Pi, inspect existing config and explicitly opt in with:"
  echo "         sudo bash ${SCRIPT_DIR}/activate-pi-log-push.sh --enable"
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

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
