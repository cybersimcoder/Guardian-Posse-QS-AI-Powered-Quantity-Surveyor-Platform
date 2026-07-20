#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ Pi Deployment Installer
#  Guardian Posse · FAM-SW GP-#560–#563
#
#  Plug in the Pi → run this script → SpiderClaw starts on every boot.
#
#  Usage (as root on a fresh Raspberry Pi OS / Ubuntu ARM64):
#    curl -fsSL https://deploy.guardianposse.com/spiderclaw/install.sh | sudo bash
#  Or locally:
#    sudo bash install.sh [--model llama3.2:3b] [--port 8080]
#
#  What it does:
#    1. SITE LACE   — detects hardware, selects model for available RAM
#    2. DEPS        — installs Node.js 20 LTS + Ollama
#    3. MODEL PULL  — pulls the offline inference model
#    4. KEY PROVISION — generates ECDSA P-256 SCGN genesis bundle
#    5. SERVICE     — installs + enables systemd unit (auto-start on boot)
#    6. LAUNCH      — starts SpiderClaw immediately
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SPIDERCLAW_VERSION="${SPIDERCLAW_VERSION:-latest}"
INSTALL_DIR="/opt/spiderclaw"
KEYS_DIR="/etc/spiderclaw/keys"
LOG_DIR="/var/log/spiderclaw"
SERVICE_USER="spiderclaw"
PORT="${PORT:-8080}"

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

step()  { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()    { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn()  { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()   { echo -e "${RED}  ✗ $*${RESET}"; exit 1; }

require_root() {
  [ "$(id -u)" -eq 0 ] || die "Run as root: sudo bash install.sh"
}

# ── Phase 1 — Site Lace ──────────────────────────────────────────────────────
phase1_site_lace() {
  step "Phase 1 — Site Lace: detecting hardware"
  ARCH=$(uname -m)
  TOTAL_RAM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)

  echo "  Architecture : $ARCH"
  echo "  RAM          : ${TOTAL_RAM_MB} MB"
  echo "  Kernel       : $(uname -r)"

  if [ "$ARCH" != "aarch64" ] && [ "$ARCH" != "arm64" ]; then
    warn "Not ARM64 (got $ARCH) — proceeding but Pi-optimised model may differ"
  fi

  # Detect Pi model from /proc/cpuinfo
  PI_MODEL=$(grep -m1 "^Model" /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")
  echo "  Board        : $PI_MODEL"

  # Choose model based on RAM
  if [ -n "${OVERRIDE_MODEL:-}" ]; then
    OLLAMA_MODEL="$OVERRIDE_MODEL"
  elif [ "$TOTAL_RAM_MB" -ge 7500 ]; then
    OLLAMA_MODEL="llama3.1:8b"
    ok "8 GB RAM — selecting llama3.1:8b"
  elif [ "$TOTAL_RAM_MB" -ge 3500 ]; then
    OLLAMA_MODEL="llama3.2:3b"
    ok "4 GB RAM — selecting llama3.2:3b (best fit)"
  else
    OLLAMA_MODEL="tinyllama:1.1b"
    warn "< 4 GB RAM — selecting tinyllama:1.1b (lightweight fallback)"
  fi

  # Write SCSL site-lace receipt
  mkdir -p "$KEYS_DIR"
  cat > "$KEYS_DIR/scsl-receipt.json" <<EOF
{
  "schema": "SCSL-CR",
  "invention": "GP-#560 / PCM-CCCCXLVII",
  "lacedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "node": "$(hostname)",
  "arch": "$ARCH",
  "totalRamMb": $TOTAL_RAM_MB,
  "piModel": "$PI_MODEL",
  "selectedModel": "$OLLAMA_MODEL",
  "port": $PORT
}
EOF
  ok "SCSL-CR lace receipt written"
}

# ── Phase 2 — Install Dependencies ──────────────────────────────────────────
phase2_deps() {
  step "Phase 2 — Installing Node.js 20 LTS"
  if command -v node > /dev/null 2>&1; then
    NODE_VER=$(node --version)
    ok "Node.js already present: $NODE_VER"
  else
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
    ok "Node.js $(node --version) installed"
  fi

  step "Phase 2 — Installing Ollama"
  if command -v ollama > /dev/null 2>&1; then
    ok "Ollama already present: $(ollama --version 2>&1 | head -1)"
  else
    curl -fsSL https://ollama.ai/install.sh | sh
    ok "Ollama installed"
  fi

  # Ensure Ollama is running
  if ! systemctl is-active --quiet ollama 2>/dev/null; then
    systemctl enable ollama --now
    sleep 3
  fi
  ok "Ollama service running"
}

# ── Phase 3 — Pull Offline Model ────────────────────────────────────────────
phase3_model() {
  step "Phase 3 — Pulling offline model: $OLLAMA_MODEL"
  echo "  This downloads ~2–5 GB. Time depends on connection speed."
  echo "  Progress:"
  ollama pull "$OLLAMA_MODEL"
  ok "Model $OLLAMA_MODEL ready — SpiderClaw will use it offline"
}

# ── Phase 4 — Key Provisioning ───────────────────────────────────────────────
phase4_keys() {
  step "Phase 4 — Provisioning SCGN signing keys"
  mkdir -p "$INSTALL_DIR/scripts"
  cp "$(dirname "$0")/provision-keys.mjs" "$INSTALL_DIR/scripts/"
  node "$INSTALL_DIR/scripts/provision-keys.mjs" --keys-dir "$KEYS_DIR"
  ok "SCGN-CR genesis bundle written — keys anchored"
}

# ── Phase 5 — Service Setup ──────────────────────────────────────────────────
phase5_service() {
  step "Phase 5 — Configuring SpiderClaw service"

  # Create user
  if ! id "$SERVICE_USER" > /dev/null 2>&1; then
    useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
    ok "Created system user: $SERVICE_USER"
  fi

  # Create directories
  mkdir -p "$INSTALL_DIR" "$LOG_DIR"
  chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR" "$LOG_DIR"
  chmod 755 "$INSTALL_DIR"

  # Write .env
  cat > "$INSTALL_DIR/.env" <<EOF
NODE_ENV=production
PORT=$PORT
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=$OLLAMA_MODEL
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=$KEYS_DIR
LOG_LEVEL=info
EOF
  chmod 600 "$INSTALL_DIR/.env"
  ok ".env written"

  # Install wait-for-ollama helper
  install -m 755 "$(dirname "$0")/wait-for-ollama.sh" "$INSTALL_DIR/scripts/wait-for-ollama.sh"

  # Install systemd unit
  install -m 644 "$(dirname "$0")/spiderclaw.service" /etc/systemd/system/spiderclaw.service

  # Fix path in service file to match install dir
  sed -i "s|/opt/spiderclaw|$INSTALL_DIR|g" /etc/systemd/system/spiderclaw.service

  systemctl daemon-reload
  systemctl enable spiderclaw
  ok "systemd unit installed and enabled (auto-starts on boot)"
}

# ── Phase 6 — Launch ─────────────────────────────────────────────────────────
phase6_launch() {
  step "Phase 6 — Launching SpiderClaw"

  if [ -f "$INSTALL_DIR/dist/index.js" ]; then
    systemctl start spiderclaw
    sleep 2
    if systemctl is-active --quiet spiderclaw; then
      ok "SpiderClaw is running on port $PORT"
    else
      warn "Service started but not yet active — check: journalctl -u spiderclaw -f"
    fi
  else
    warn "App bundle not yet installed at $INSTALL_DIR/dist/index.js"
    warn "Run: pnpm --filter @workspace/api-server run build && rsync … $INSTALL_DIR/"
    warn "Then: systemctl start spiderclaw"
  fi
}

# ── Summary ───────────────────────────────────────────────────────────────────
print_summary() {
  echo ""
  echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
  echo -e "${GREEN}${BOLD}  SpiderClaw™ Deployment Complete${RESET}"
  echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
  echo ""
  echo "  Board    : $(grep -m1 "^Model" /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")"
  echo "  Model    : $OLLAMA_MODEL  (offline, no internet required)"
  echo "  Port     : $PORT"
  echo "  Keys     : $KEYS_DIR"
  echo "  Service  : systemctl status spiderclaw"
  echo "  Logs     : journalctl -u spiderclaw -f"
  echo ""
  echo "  Field status endpoint (when app bundle is loaded):"
  echo "  http://$(hostname -I | awk '{print $1}'):$PORT/api/spiderclaw/field/status"
  echo ""
  echo -e "${CYAN}  SpiderClaw™ starts automatically on every boot.${RESET}"
  echo ""
}

# ── Main ──────────────────────────────────────────────────────────────────────
require_root
phase1_site_lace
phase2_deps
phase3_model
phase4_keys
phase5_service
phase6_launch
print_summary
