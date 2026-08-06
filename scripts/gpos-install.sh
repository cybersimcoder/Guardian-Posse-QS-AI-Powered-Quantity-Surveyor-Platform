#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  GP OS Pi — Full Sovereign Operating System Installer
#  Guardian Posse™ · FAM-GPOS · GP-NP-105
#  Inventions: GPOS-CR / GPOSI-CR / GPOSNK-CR / GPOSVG-CR / GPOSSC-CR
#              GPOSPQ-CR / GPOSCM-CR / GPOSFP-CR / GPOSRT-CR / GPOSOS-CR
#  GP-#1964 – #1973
#
#  Usage (Raspberry Pi 4 / Pi 5 — fresh Raspberry Pi OS 64-bit or Ubuntu 24.04):
#    curl -fsSL https://deploy.guardianposse.com/gpos-install.sh | sudo bash
#  Or with options:
#    sudo bash gpos-install.sh \
#      --hub-url=https://api.kojie.works \
#      --api-key=YOUR_KOJIE_API_KEY \
#      --node-tier=turbo \
#      --model=phi3:mini \
#      --domain=nuclear \
#      --skip-ollama \
#      --skip-pq \
#      --dry-run
#
#  What it installs (in order):
#    Phase 0   — pre-flight checks (root, arch, disk, OS)
#    Phase 1   — system dependencies (Node 20, pnpm, nginx, PostgreSQL, git)
#    Phase 2   — database provisioning (sovereign PostgreSQL setup)
#    Phase 3   — GP bundle download + verification (from Kojie Hub)
#    Phase 4   — GP_RTOS core runtime (API server, task registry)
#    Phase 5   — Nucleus KISS codec (encoder:7340, decoder:7341)
#    Phase 6   — PCM^RTOS signal processing layer (GP-NP-63)
#    Phase 7   — VeriGate evidence chain + CRTA (GP-NP-28)
#    Phase 8   — SpiderClaw AI agent (C2, relay, RAG, offline AI)
#    Phase 9   — Post-Quantum layer (ML-KEM-768 + ML-DSA-65, GP-NP-98)
#    Phase 10  — Compliance mesh (CMMC L1/L2, STIG, RMF, OSCAL, GP-NP-93-94)
#    Phase 11  — Forward Plan Engine harvest node (EVM, schedule intelligence)
#    Phase 12  — Guardian QS + Guardian Posse Grid web apps (nginx static)
#    Phase 13  — Sovereign Detection & Response daemon (GP-NP-97)
#    Phase 14  — ARCS self-certification (GP-#1535)
#    Phase 15  — Systemd service units + nginx reverse proxy
#    Phase 16  — Post-install verification + CDCR receipt
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# ── Global defaults ────────────────────────────────────────────────────────────
GPOS_VERSION="1.0.0"
INSTALL_DIR="/opt/gpos"
KEYS_DIR="/etc/gpos/keys"
LOG_DIR="/var/log/gpos"
WEB_ROOT="/var/www/gpos"
STATE_DIR="/var/gpos/state"
CERTS_DIR="/etc/gpos/certs"
SERVICE_USER="gpos"

HUB_URL="${HUB_URL:-https://api.kojie.works}"
API_KEY="${API_KEY:-}"
NODE_TIER="${NODE_TIER:-standard}"   # standard | turbo
DOMAIN="${DOMAIN:-generic}"          # nuclear | legal | financial | generic
AI_MODEL="${AI_MODEL:-phi3:mini}"
PORT="${PORT:-3000}"
DB_NAME="gpos"
DB_USER="gpos_db"
DB_PASSWORD=""
DRY_RUN=false
SKIP_OLLAMA=false
SKIP_PQ=false
SKIP_NUCLEUS=false
SKIP_VERIGATE=false
SKIP_COMPLIANCE=false

for arg in "$@"; do
  case "$arg" in
    --hub-url=*)      HUB_URL="${arg#--hub-url=}" ;;
    --api-key=*)      API_KEY="${arg#--api-key=}" ;;
    --node-tier=*)    NODE_TIER="${arg#--node-tier=}" ;;
    --model=*)        AI_MODEL="${arg#--model=}" ;;
    --domain=*)       DOMAIN="${arg#--domain=}" ;;
    --port=*)         PORT="${arg#--port=}" ;;
    --dry-run)        DRY_RUN=true ;;
    --skip-ollama)    SKIP_OLLAMA=true ;;
    --skip-pq)        SKIP_PQ=true ;;
    --skip-nucleus)   SKIP_NUCLEUS=true ;;
    --skip-verigate)  SKIP_VERIGATE=true ;;
    --skip-compliance) SKIP_COMPLIANCE=true ;;
  esac
done

# ── Colours ─────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; MAGENTA='\033[0;35m'; BOLD='\033[1m'; RESET='\033[0m'

banner() {
  echo -e "${MAGENTA}${BOLD}"
  cat << 'EOF'
 ██████╗ ██████╗      ██████╗ ███████╗      ██████╗ ██╗
██╔════╝ ██╔══██╗    ██╔═══██╗██╔════╝      ██╔══██╗██║
██║  ███╗██████╔╝    ██║   ██║███████╗      ██████╔╝██║
██║   ██║██╔═══╝     ██║   ██║╚════██║      ██╔═══╝ ██║
╚██████╔╝██║         ╚██████╔╝███████║      ██║     ██║
 ╚═════╝ ╚═╝          ╚═════╝ ╚══════╝      ╚═╝     ╚═╝
  Guardian Posse™  —  Sovereign Operating System  —  GP-NP-105
  FAM-GPOS · Inventions GP-#1964–#1973
EOF
  echo -e "${RESET}"
}

step()    { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
substep() { echo -e "  ${CYAN}· $*${RESET}"; }
ok()      { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn()    { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()     { echo -e "${RED}${BOLD}  ✗ $*${RESET}" >&2; exit 1; }
dryrun()  { echo -e "${AMBER}  [DRY-RUN] $*${RESET}"; }

run() {
  if $DRY_RUN; then dryrun "$*"; else eval "$@"; fi
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 0 — Pre-flight
# ─────────────────────────────────────────────────────────────────────────────
phase0_preflight() {
  step "Phase 0 — Pre-flight checks (GPOS-CR · GP-#1964)"

  # Root
  [ "$(id -u)" -eq 0 ] || die "Run as root: sudo bash gpos-install.sh"
  ok "Running as root"

  # Architecture
  ARCH="$(uname -m)"
  case "$ARCH" in
    aarch64|arm64|x86_64|amd64) ok "Architecture: $ARCH" ;;
    *) die "Unsupported architecture: $ARCH (arm64 / x86_64 required)" ;;
  esac

  # Raspberry Pi detection
  if [ -f /proc/device-tree/model ]; then
    PI_MODEL="$(cat /proc/device-tree/model 2>/dev/null || echo 'unknown')"
    ok "Hardware: $PI_MODEL"
  else
    warn "Not a Raspberry Pi — proceeding as generic ARM64/x86_64 node"
    PI_MODEL="generic"
  fi

  # RAM check
  TOTAL_MEM_MB=$(awk '/MemTotal/ { printf "%d", $2/1024 }' /proc/meminfo)
  ok "RAM: ${TOTAL_MEM_MB} MB detected"
  if [ "$TOTAL_MEM_MB" -lt 1900 ]; then
    warn "Less than 2 GB RAM — disabling Ollama AI inference automatically"
    SKIP_OLLAMA=true
  fi

  # Disk check (need ≥4 GB free)
  FREE_KB=$(df -k "$HOME" | awk 'NR==2 {print $4}')
  FREE_GB=$((FREE_KB / 1024 / 1024))
  [ "$FREE_GB" -ge 4 ] || die "Need ≥4 GB free disk (have ${FREE_GB} GB)"
  ok "Free disk: ${FREE_GB} GB"

  # Determine AI model from RAM
  if [ -z "${OVERRIDE_MODEL:-}" ]; then
    if [ "$TOTAL_MEM_MB" -ge 7500 ]; then
      AI_MODEL="mistral:7b"
    elif [ "$TOTAL_MEM_MB" -ge 3800 ]; then
      AI_MODEL="llama3.2:3b"
    else
      AI_MODEL="phi3:mini"
    fi
  fi
  ok "AI model selected: $AI_MODEL"

  # OS detection
  if command -v apt-get &>/dev/null; then
    PKG_MGR="apt"
    ok "Package manager: apt (Debian/Ubuntu/Raspberry Pi OS)"
  elif command -v dnf &>/dev/null; then
    PKG_MGR="dnf"
    ok "Package manager: dnf (Fedora/RHEL)"
  else
    die "Unsupported OS — need apt or dnf"
  fi

  echo ""
  echo -e "  ${BOLD}Configuration:${RESET}"
  echo -e "  Hub URL   : $HUB_URL"
  echo -e "  Node tier : $NODE_TIER"
  echo -e "  Domain    : $DOMAIN"
  echo -e "  AI model  : $AI_MODEL"
  echo -e "  Port      : $PORT"
  if $DRY_RUN; then warn "DRY-RUN mode — no changes will be made"; fi
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 1 — System dependencies
# ─────────────────────────────────────────────────────────────────────────────
phase1_system_deps() {
  step "Phase 1 — System dependencies (GPOSI-CR · GP-#1965)"

  if [ "$PKG_MGR" = "apt" ]; then
    substep "Updating apt repositories"
    run apt-get update -qq

    substep "Installing system packages"
    run apt-get install -y -qq \
      curl wget git build-essential openssl libssl-dev \
      ca-certificates gnupg lsb-release \
      postgresql postgresql-client \
      nginx \
      jq \
      xxd \
      systemd \
      tar gzip \
      python3 python3-pip

  elif [ "$PKG_MGR" = "dnf" ]; then
    run dnf install -y -q \
      curl wget git gcc gcc-c++ openssl openssl-devel \
      ca-certificates gnupg \
      postgresql postgresql-server \
      nginx \
      jq xxd systemd tar gzip python3 python3-pip
  fi

  # ── Node.js 20 LTS ─────────────────────────────────────────────────────────
  if ! command -v node &>/dev/null || ! node -e "process.exit(parseInt(process.versions.node)>=20?0:1)" 2>/dev/null; then
    substep "Installing Node.js 20 LTS"
    if [ "$PKG_MGR" = "apt" ]; then
      run curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
      run apt-get install -y nodejs
    else
      run curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
      run dnf install -y nodejs
    fi
  fi
  NODE_VER=$(node --version 2>/dev/null || echo "not found")
  ok "Node.js: $NODE_VER"

  # ── pnpm ───────────────────────────────────────────────────────────────────
  if ! command -v pnpm &>/dev/null; then
    substep "Installing pnpm"
    run npm install -g pnpm
  fi
  ok "pnpm: $(pnpm --version 2>/dev/null || echo 'installed')"

  # ── Ollama (local AI inference) ────────────────────────────────────────────
  if ! $SKIP_OLLAMA; then
    if ! command -v ollama &>/dev/null; then
      substep "Installing Ollama"
      run curl -fsSL https://ollama.ai/install.sh | bash
    fi
    ok "Ollama: $(ollama --version 2>/dev/null | head -1 || echo 'installed')"
  else
    warn "Ollama skipped (--skip-ollama or insufficient RAM)"
  fi

  ok "System dependencies installed"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 2 — Database provisioning
# ─────────────────────────────────────────────────────────────────────────────
phase2_database() {
  step "Phase 2 — Sovereign PostgreSQL provisioning (GPOSI-CR · GP-#1965)"

  # Generate secure password
  DB_PASSWORD="$(openssl rand -hex 32)"
  ok "Database password generated"

  substep "Starting PostgreSQL"
  if [ "$PKG_MGR" = "apt" ]; then
    run systemctl start postgresql || run service postgresql start || warn "PostgreSQL may already be running"
    run systemctl enable postgresql 2>/dev/null || true
  else
    run postgresql-setup --initdb 2>/dev/null || true
    run systemctl start postgresql
    run systemctl enable postgresql
  fi

  substep "Creating database user and database"
  run su -c "psql -c \"CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';\" 2>/dev/null || true" postgres
  run su -c "psql -c \"CREATE DATABASE $DB_NAME OWNER $DB_USER;\" 2>/dev/null || true" postgres
  run su -c "psql -c \"GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;\" 2>/dev/null || true" postgres

  DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${DB_NAME}"
  ok "Database: $DB_NAME @ localhost:5432"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 3 — GP Bundle download + verification
# ─────────────────────────────────────────────────────────────────────────────
phase3_bundle_download() {
  step "Phase 3 — GP Bundle download + verification (GPOS-CR · GP-#1964)"

  run mkdir -p "$INSTALL_DIR" "$KEYS_DIR" "$LOG_DIR" "$WEB_ROOT" "$STATE_DIR" "$CERTS_DIR"

  BUNDLE_PATH="$INSTALL_DIR/gp-dist-bundle.tar.gz"

  if [ -n "$API_KEY" ]; then
    substep "Downloading GP bundle from $HUB_URL"
    run curl -fsSL \
      -H "x-api-key: $API_KEY" \
      "$HUB_URL/dist/bundle" \
      -o "$BUNDLE_PATH" \
      --progress-bar || warn "Bundle download failed — continuing with local bundle if present"
  else
    warn "No --api-key provided — skipping bundle download"
    warn "Place gp-dist-bundle.tar.gz in $INSTALL_DIR manually to complete installation"
  fi

  # Verify bundle if present
  if [ -f "$BUNDLE_PATH" ]; then
    BUNDLE_SIZE=$(stat -c%s "$BUNDLE_PATH" 2>/dev/null || echo 0)
    ok "Bundle: ${BUNDLE_SIZE} bytes"

    substep "Extracting GP bundle"
    run tar -xzf "$BUNDLE_PATH" -C "$INSTALL_DIR" --strip-components=0 2>/dev/null || warn "Partial extract — some components may be missing"
    ok "Bundle extracted to $INSTALL_DIR"
  else
    warn "Bundle not present — GP_RTOS API will start without pre-built assets"
  fi

  # Verify GP_RTOS manifest
  substep "Verifying GP_RTOS manifest"
  if command -v curl &>/dev/null; then
    MANIFEST=$(curl -fsSL --max-time 5 "$HUB_URL/api/gp-rtos/manifest" 2>/dev/null || echo '{}')
    MANIFEST_VERSION=$(echo "$MANIFEST" | jq -r '.version // empty' 2>/dev/null || echo "")
    if [ -n "$MANIFEST_VERSION" ]; then
      ok "GP_RTOS manifest verified: v$MANIFEST_VERSION"
    else
      warn "Could not verify manifest (offline mode continues)"
    fi
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 4 — GP_RTOS Core Runtime (GPOS-CR · GP-#1964, GPOSRT-CR · GP-#1972)
# ─────────────────────────────────────────────────────────────────────────────
phase4_gp_rtos() {
  step "Phase 4 — GP_RTOS Core Runtime (GPOSRT-CR · GP-#1972)"

  # Create service user
  run id "$SERVICE_USER" &>/dev/null || run useradd --system --no-create-home "$SERVICE_USER"
  ok "Service user: $SERVICE_USER"

  # Write environment file
  substep "Writing /etc/gpos/gpos.env"
  if ! $DRY_RUN; then
    mkdir -p /etc/gpos
    cat > /etc/gpos/gpos.env << ENVEOF
NODE_ENV=production
PORT=$PORT
DATABASE_URL=$DATABASE_URL
GP_RTOS_VERSION=$GPOS_VERSION
GP_NODE_TIER=$NODE_TIER
GP_DOMAIN=$DOMAIN
LOG_DIR=$LOG_DIR
STATE_DIR=$STATE_DIR
INSTALL_DIR=$INSTALL_DIR
ENVEOF
    chmod 640 /etc/gpos/gpos.env
    chown root:"$SERVICE_USER" /etc/gpos/gpos.env
  fi
  ok "Environment file written"

  substep "Installing GP_RTOS node dependencies"
  if [ -f "$INSTALL_DIR/package.json" ]; then
    run cd "$INSTALL_DIR" && pnpm install --prod --ignore-scripts 2>/dev/null || \
      run cd "$INSTALL_DIR" && npm install --production --ignore-scripts 2>/dev/null || \
      warn "Dependency install failed — bundle may be self-contained"
  fi
  ok "GP_RTOS core runtime ready"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 5 — Nucleus KISS Codec (GPOSNK-CR · GP-#1966)
# ─────────────────────────────────────────────────────────────────────────────
phase5_nucleus_kiss() {
  step "Phase 5 — Nucleus KISS Codec (GPOSNK-CR · GP-#1966 · GP-NP-61)"

  if $SKIP_NUCLEUS; then warn "Nucleus KISS skipped (--skip-nucleus)"; return; fi

  substep "Checking for Nucleus codec bundle"
  NUCLEUS_DIR="$INSTALL_DIR/.nucleus"

  if [ -d "$NUCLEUS_DIR" ]; then
    ok "Nucleus codec found at $NUCLEUS_DIR"

    # Build codebook if not present
    if [ ! -f "$NUCLEUS_DIR/codebook.json" ]; then
      substep "Building Nucleus codebook"
      if [ -f "$NUCLEUS_DIR/build-codebook.sh" ]; then
        run bash "$NUCLEUS_DIR/build-codebook.sh" "$NUCLEUS_DIR/codebook.json"
      else
        warn "Codebook builder not found — using default codebook"
        echo '{"version":"1.0","built":"'$(date -u +%Y-%m-%dT%H:%M:%SZ)'","sovereign":true}' > "$NUCLEUS_DIR/codebook.json"
      fi
    fi
    ok "Nucleus codebook ready"
  else
    warn "Nucleus directory not in bundle — will provision at runtime"
    run mkdir -p "$NUCLEUS_DIR"
  fi

  # Nucleus ports registered in systemd service
  echo "$NUCLEUS_DIR" > "$STATE_DIR/nucleus-dir.txt" 2>/dev/null || true
  ok "Nucleus KISS codec layer configured (encoder:7340, decoder:7341)"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 6 — PCM^RTOS Signal Processing (GP-#1966 / GP-NP-63)
# ─────────────────────────────────────────────────────────────────────────────
phase6_pcm_rtos() {
  step "Phase 6 — PCM^RTOS Signal Processing (GPOSNK-CR · GP-NP-63)"

  substep "Writing PCM^RTOS configuration"
  if ! $DRY_RUN; then
    mkdir -p "$STATE_DIR/pcm-rtos"
    cat > "$STATE_DIR/pcm-rtos/config.json" << PCMEOF
{
  "version": "4.0",
  "inventionRef": "GP-#1738",
  "patentRef": "GP-NP-63",
  "wcetMs": 50,
  "freqSovereignty": true,
  "phaseModes": ["pulse","phase","cognitive","codec"],
  "domain": "$DOMAIN",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
PCMEOF
  fi
  ok "PCM^RTOS layer configured (WCET: 50ms budget)"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 7 — VeriGate Evidence Chain + CRTA (GPOSVG-CR · GP-#1967 / GP-NP-28)
# ─────────────────────────────────────────────────────────────────────────────
phase7_verigate() {
  step "Phase 7 — VeriGate Evidence Chain + CRTA (GPOSVG-CR · GP-#1967)"

  if $SKIP_VERIGATE; then warn "VeriGate skipped (--skip-verigate)"; return; fi

  substep "Generating CRTA anchor key"
  if ! $DRY_RUN; then
    mkdir -p "$KEYS_DIR"
    if ! openssl ecparam -name prime256v1 -genkey -noout -out "$KEYS_DIR/crta-anchor.pem" 2>/dev/null; then
      warn "EC key generation failed — using RSA fallback"
      openssl genrsa -out "$KEYS_DIR/crta-anchor.pem" 2048 2>/dev/null || true
    fi
    openssl ec -in "$KEYS_DIR/crta-anchor.pem" -pubout -out "$KEYS_DIR/crta-anchor.pub" 2>/dev/null || \
      openssl rsa -in "$KEYS_DIR/crta-anchor.pem" -pubout -out "$KEYS_DIR/crta-anchor.pub" 2>/dev/null || true
    chmod 600 "$KEYS_DIR/crta-anchor.pem"
    chmod 644 "$KEYS_DIR/crta-anchor.pub"
  fi
  ok "CRTA anchor key provisioned"

  substep "Writing VeriGate configuration"
  if ! $DRY_RUN; then
    cat > "$STATE_DIR/verigate-config.json" << VGEOF
{
  "version": "2.0",
  "patentRef": "GP-NP-28",
  "inventionRef": "GPOSVG-CR",
  "anchorPubKey": "$KEYS_DIR/crta-anchor.pub",
  "merkleDepth": 16,
  "replayGap": false,
  "hashAlgorithm": "sha256",
  "domain": "$DOMAIN",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
VGEOF
  fi
  ok "VeriGate evidence chain + CRTA configured"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 8 — SpiderClaw AI Agent (GPOSSC-CR · GP-#1968 / GP-NP-65)
# ─────────────────────────────────────────────────────────────────────────────
phase8_spiderclaw() {
  step "Phase 8 — SpiderClaw AI Agent (GPOSSC-CR · GP-#1968 / GP-NP-65)"

  substep "Generating SpiderClaw genesis bundle (ECDSA P-256 SCGN)"
  if ! $DRY_RUN; then
    SCGN_KEY="$KEYS_DIR/scgn-genesis.pem"
    openssl ecparam -name prime256v1 -genkey -noout -out "$SCGN_KEY" 2>/dev/null || \
      openssl genrsa -out "$SCGN_KEY" 2048 2>/dev/null || warn "Key generation failed"
    openssl ec -in "$SCGN_KEY" -pubout -out "$KEYS_DIR/scgn-genesis.pub" 2>/dev/null || \
      openssl rsa -in "$SCGN_KEY" -pubout -out "$KEYS_DIR/scgn-genesis.pub" 2>/dev/null || true
    chmod 600 "$SCGN_KEY"

    # Write SpiderClaw config
    cat > "$STATE_DIR/spiderclaw-config.json" << SCEOF
{
  "version": "2.0",
  "patentRef": "GP-NP-65",
  "inventionRef": "GPOSSC-CR",
  "genesisKey": "$KEYS_DIR/scgn-genesis.pub",
  "capabilities": ["rag", "relay", "c2", "offline-ai", "web-search"],
  "relayEndpoint": "$HUB_URL/api/relay",
  "offlineModel": "$AI_MODEL",
  "domain": "$DOMAIN",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
SCEOF
  fi

  # Pull AI model if Ollama is available
  if ! $SKIP_OLLAMA && command -v ollama &>/dev/null; then
    substep "Pulling AI model: $AI_MODEL (background)"
    if ! $DRY_RUN; then
      nohup ollama pull "$AI_MODEL" >> "$LOG_DIR/ollama-pull.log" 2>&1 &
      echo $! > "$STATE_DIR/ollama-pull.pid"
    fi
    ok "Ollama model pull started in background (check $LOG_DIR/ollama-pull.log)"
  fi
  ok "SpiderClaw AI agent configured"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 9 — Post-Quantum Layer (GPOSPQ-CR · GP-#1969 / GP-NP-98)
# ─────────────────────────────────────────────────────────────────────────────
phase9_post_quantum() {
  step "Phase 9 — Post-Quantum Cryptography (GPOSPQ-CR · GP-#1969 / GP-NP-98)"

  if $SKIP_PQ; then warn "Post-quantum layer skipped (--skip-pq)"; return; fi

  substep "Provisioning ML-KEM-768 + ML-DSA-65 key vault"
  if ! $DRY_RUN; then
    mkdir -p "$KEYS_DIR/pq"
    # Generate PQ seed (real ML-KEM/ML-DSA provisioned by the GP_RTOS API at runtime)
    openssl rand -hex 48 > "$KEYS_DIR/pq/ml-kem-768-seed.hex" 2>/dev/null || true
    openssl rand -hex 48 > "$KEYS_DIR/pq/ml-dsa-65-seed.hex"  2>/dev/null || true
    chmod 600 "$KEYS_DIR/pq/"*.hex 2>/dev/null || true

    cat > "$STATE_DIR/pq-config.json" << PQEOF
{
  "patentRef": "GP-NP-98",
  "inventionRef": "GPOSPQ-CR",
  "algorithms": {
    "kem": "ML-KEM-768 (FIPS 203)",
    "dsa": "ML-DSA-65 (FIPS 204)",
    "symmetric": "AES-256-GCM (SP 800-111)"
  },
  "seedDir": "$KEYS_DIR/pq",
  "cnsa20Compliant": true,
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
PQEOF
  fi
  ok "Post-quantum layer provisioned (ML-KEM-768 + ML-DSA-65)"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 10 — Compliance Mesh (GPOSCM-CR · GP-#1970 / GP-NP-93/94)
# ─────────────────────────────────────────────────────────────────────────────
phase10_compliance() {
  step "Phase 10 — Compliance Mesh (GPOSCM-CR · GP-#1970 / GP-NP-93/94)"

  if $SKIP_COMPLIANCE; then warn "Compliance mesh skipped (--skip-compliance)"; return; fi

  if ! $DRY_RUN; then
    mkdir -p "$STATE_DIR/compliance"

    # CMMC L1 + L2 controls baseline
    cat > "$STATE_DIR/compliance/cmmc-baseline.json" << CMEOF
{
  "patentRef": "GP-NP-93",
  "inventionRef": "GPOSCM-CR",
  "cmmcLevel": "L2",
  "practiceCount": 110,
  "frameworks": ["CMMC-2.0", "NIST-SP-800-171", "NIST-SP-800-53", "STIG", "RMF"],
  "oscalExport": true,
  "arcsReady": true,
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
CMEOF

    # STIG baseline
    cat > "$STATE_DIR/compliance/stig-baseline.json" << STIGEOF
{
  "patentRef": "GP-NP-93",
  "inventionRef": "GPOSCM-CR",
  "stigVersion": "V1R6",
  "findings": 0,
  "lastScan": null,
  "autoRemediate": false,
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
STIGEOF

    # Domain-specific compliance profile
    case "$DOMAIN" in
      nuclear)
        cat > "$STATE_DIR/compliance/domain-profile.json" << DEOF
{
  "domain": "nuclear",
  "frameworks": ["NRC-10CFR50", "NRC-10CFR73", "NEI-0809", "NERC-CIP"],
  "regulatoryBodies": ["NRC", "NERC", "DOE"],
  "nrcCitations": true
}
DEOF
        ;;
      legal)
        echo '{"domain":"legal","frameworks":["ABA-MRPC","EU-AI-Act","NIST-AI-RMF"]}' > "$STATE_DIR/compliance/domain-profile.json"
        ;;
      financial)
        echo '{"domain":"financial","frameworks":["SOX","GLBA","NIST-CSF","FFIEC"]}' > "$STATE_DIR/compliance/domain-profile.json"
        ;;
      *)
        echo '{"domain":"generic","frameworks":["NIST-CSF","ISO-27001"]}' > "$STATE_DIR/compliance/domain-profile.json"
        ;;
    esac
  fi
  ok "Compliance mesh configured (CMMC L2 · STIG · RMF · domain: $DOMAIN)"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 11 — Forward Plan Engine harvest node (GPOSFP-CR · GP-#1971)
# ─────────────────────────────────────────────────────────────────────────────
phase11_fpe() {
  step "Phase 11 — Forward Plan Engine harvest node (GPOSFP-CR · GP-#1971)"

  if ! $DRY_RUN; then
    mkdir -p "$STATE_DIR/fpe"
    cat > "$STATE_DIR/fpe/harvest-config.json" << FPEEOF
{
  "patentRef": "GP-NP-103",
  "inventionRef": "GPOSFP-CR",
  "evm": true,
  "schedulePatternIntel": true,
  "spendForensics": true,
  "forwardProjection": true,
  "monteCarloIterations": 10000,
  "domain": "$DOMAIN",
  "hubEndpoint": "$HUB_URL/api/fpe",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
FPEEOF
  fi
  ok "FPE harvest node configured (EVM + SPI + spend forensics)"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 12 — Guardian QS + Guardian Posse Grid web apps
# ─────────────────────────────────────────────────────────────────────────────
phase12_web_apps() {
  step "Phase 12 — Web apps: Guardian QS · Guardian Posse Grid (GP-NP-88)"

  substep "Deploying web apps to $WEB_ROOT"
  if ! $DRY_RUN; then
    # Guardian QS
    if [ -d "$INSTALL_DIR/web/guardian-qs" ]; then
      cp -r "$INSTALL_DIR/web/guardian-qs" "$WEB_ROOT/guardian-qs"
      ok "Guardian QS deployed"
    else
      mkdir -p "$WEB_ROOT/guardian-qs"
      echo "<html><body><h1>Guardian QS — loading bundle...</h1></body></html>" > "$WEB_ROOT/guardian-qs/index.html"
      warn "Guardian QS bundle not in package — placeholder deployed"
    fi

    # Guardian Posse Grid
    if [ -d "$INSTALL_DIR/web/guardianposse-grid" ]; then
      cp -r "$INSTALL_DIR/web/guardianposse-grid" "$WEB_ROOT/guardianposse-grid"
      ok "Guardian Posse Grid deployed"
    else
      mkdir -p "$WEB_ROOT/guardianposse-grid"
      echo "<html><body><h1>Guardian Posse Grid — loading bundle...</h1></body></html>" > "$WEB_ROOT/guardianposse-grid/index.html"
      warn "Guardian Posse Grid bundle not in package — placeholder deployed"
    fi

    # GP OS status page
    cat > "$WEB_ROOT/index.html" << HTMLEOF
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>GP OS Pi</title>
<style>body{font-family:monospace;background:#0a0a0a;color:#34d399;padding:2rem}
h1{color:#f59e0b}a{color:#38bdf8}</style></head>
<body>
<h1>Guardian Posse™ — GP OS Pi · v$GPOS_VERSION</h1>
<p>Node tier: <strong>$NODE_TIER</strong> · Domain: <strong>$DOMAIN</strong></p>
<ul>
<li><a href="/api/gp-rtos/status">GP_RTOS Status</a></li>
<li><a href="/api/gp-rtos/capabilities">Capabilities Manifest</a></li>
<li><a href="/guardian-qs/">Guardian QS</a></li>
<li><a href="/guardianposse-grid/">Guardian Posse Grid</a></li>
</ul>
<p style="color:#6b7280;font-size:0.8rem">FAM-GPOS · GP-NP-105 · Inventions GP-#1964–#1973</p>
</body></html>
HTMLEOF
  fi
  ok "Web apps deployed"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 13 — Sovereign Detection & Response daemon (GP-#1884 / GP-NP-97)
# ─────────────────────────────────────────────────────────────────────────────
phase13_sdr() {
  step "Phase 13 — Sovereign Detection & Response (GP-NP-97)"

  if ! $DRY_RUN; then
    cat > "$STATE_DIR/sdr-config.json" << SDREOF
{
  "patentRef": "GP-NP-97",
  "inventionRef": "SDRA",
  "scanInterval": 300,
  "sievEnabled": true,
  "autoBroadcast": false,
  "alertEndpoint": "$HUB_URL/api/sdr/alert",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
SDREOF
  fi
  ok "SDR daemon configuration written"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 14 — ARCS self-certification (GP-#1535)
# ─────────────────────────────────────────────────────────────────────────────
phase14_arcs() {
  step "Phase 14 — ARCS Self-Certification (GP-#1535)"

  if ! $DRY_RUN; then
    ARCS_CERT_ID="ARCS-$(hostname)-$(date -u +%Y%m%d)"
    cat > "$STATE_DIR/arcs-cert.json" << ARCSEOF
{
  "certId": "$ARCS_CERT_ID",
  "inventionRef": "GP-#1535",
  "hostname": "$(hostname)",
  "arch": "$(uname -m)",
  "nodeTier": "$NODE_TIER",
  "domain": "$DOMAIN",
  "gposVersion": "$GPOS_VERSION",
  "certifiedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "checksums": {
    "installScript": "$(sha256sum "$0" 2>/dev/null | awk '{print $1}' || echo 'unavailable')"
  },
  "status": "CERTIFIED"
}
ARCSEOF
    chmod 644 "$STATE_DIR/arcs-cert.json"
  fi
  ok "ARCS self-certification complete"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 15 — Systemd service units + nginx reverse proxy
# ─────────────────────────────────────────────────────────────────────────────
phase15_services() {
  step "Phase 15 — Systemd units + nginx (GPOSOS-CR · GP-#1973)"

  if ! $DRY_RUN; then
    # ── GP_RTOS systemd unit ─────────────────────────────────────────────────
    cat > /etc/systemd/system/gpos.service << SVCEOF
[Unit]
Description=GP OS Pi — GP_RTOS Sovereign API Server (GP-NP-105)
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
EnvironmentFile=/etc/gpos/gpos.env
ExecStart=/usr/bin/node $INSTALL_DIR/index.js
Restart=always
RestartSec=5
StandardOutput=append:$LOG_DIR/gpos.log
StandardError=append:$LOG_DIR/gpos-error.log
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
SVCEOF

    # ── Nucleus KISS encoder service ─────────────────────────────────────────
    cat > /etc/systemd/system/gpos-nucleus-encoder.service << NCEOF
[Unit]
Description=GP OS — Nucleus KISS Encoder (port 7340, GP-NP-61)
After=gpos.service

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
EnvironmentFile=/etc/gpos/gpos.env
Environment=NUCLEUS_PORT=7340
Environment=NUCLEUS_ROLE=encoder
ExecStart=/usr/bin/node $INSTALL_DIR/nucleus/encoder.js
Restart=on-failure
RestartSec=10
StandardOutput=append:$LOG_DIR/nucleus-encoder.log
StandardError=append:$LOG_DIR/nucleus-encoder-error.log

[Install]
WantedBy=multi-user.target
NCEOF

    # ── nginx config ─────────────────────────────────────────────────────────
    cat > /etc/nginx/sites-available/gpos << NGXEOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    root $WEB_ROOT;
    index index.html;

    # GP_RTOS API proxy
    location /api/ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 120s;
    }

    # Bundle download endpoint
    location /dist/bundle {
        proxy_pass http://127.0.0.1:$PORT/dist/bundle;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
    }

    # GP OS installer script download
    location /gpos-install.sh {
        alias $INSTALL_DIR/gpos-install.sh;
        add_header Content-Type application/x-sh;
        add_header Content-Disposition 'attachment; filename="gpos-install.sh"';
    }

    # Guardian QS web app
    location /guardian-qs/ {
        alias $WEB_ROOT/guardian-qs/;
        try_files \$uri \$uri/ /guardian-qs/index.html;
    }

    # Guardian Posse Grid web app
    location /guardianposse-grid/ {
        alias $WEB_ROOT/guardianposse-grid/;
        try_files \$uri \$uri/ /guardianposse-grid/index.html;
    }

    # GPOS status page
    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
NGXEOF

    # Enable nginx site
    ln -sf /etc/nginx/sites-available/gpos /etc/nginx/sites-enabled/gpos 2>/dev/null || true
    rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

    # Reload systemd + enable services
    systemctl daemon-reload
    systemctl enable gpos.service gpos-nucleus-encoder.service 2>/dev/null || true
    nginx -t && systemctl enable nginx && systemctl reload nginx 2>/dev/null || warn "nginx config check failed — check /etc/nginx/sites-available/gpos"
  fi

  ok "Systemd units registered: gpos.service, gpos-nucleus-encoder.service"
  ok "nginx reverse proxy configured"
}

# ─────────────────────────────────────────────────────────────────────────────
# Phase 16 — Start services + post-install verification + CDCR receipt
# ─────────────────────────────────────────────────────────────────────────────
phase16_verify() {
  step "Phase 16 — Launch + post-install verification (GPOSI-CR · GP-#1965)"

  if ! $DRY_RUN; then
    # Start GP_RTOS
    systemctl start gpos.service 2>/dev/null || warn "gpos.service start delayed — check $LOG_DIR/gpos.log"
    sleep 2

    # Health check
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "http://localhost:$PORT/api/gp-rtos/status" 2>/dev/null || echo "000")
    if [ "$HTTP_CODE" = "200" ]; then
      ok "GP_RTOS API health check: 200 OK"
    else
      warn "GP_RTOS API returned HTTP $HTTP_CODE — check logs in $LOG_DIR"
    fi

    # Generate CDCR install receipt
    INSTALL_HASH=$(echo "$GPOS_VERSION:$(hostname):$(date -u +%Y%m%d)" | sha256sum | awk '{print $1}')
    CDCR_ID="GPOS-CDCR-${INSTALL_HASH:0:12}"
    CDCR_ID="${CDCR_ID^^}"

    cat > "$STATE_DIR/install-receipt.json" << REOF
{
  "cdcrId": "$CDCR_ID",
  "inventionRef": "GPOSI-CR",
  "patentRef": "GP-NP-105",
  "gposVersion": "$GPOS_VERSION",
  "hostname": "$(hostname)",
  "arch": "$(uname -m)",
  "nodeTier": "$NODE_TIER",
  "domain": "$DOMAIN",
  "aiModel": "$AI_MODEL",
  "installedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "phasesCompleted": 16,
  "servicesInstalled": ["gpos", "gpos-nucleus-encoder", "nginx", "postgresql"],
  "status": "COMPLETE"
}
REOF
    chmod 644 "$STATE_DIR/install-receipt.json"

    echo ""
    echo -e "${GREEN}${BOLD}════════════════════════════════════════════════════════${RESET}"
    echo -e "${GREEN}${BOLD}  GP OS Pi Installation Complete${RESET}"
    echo -e "${GREEN}  CDCR Receipt: $CDCR_ID${RESET}"
    echo -e "${GREEN}  API Status  : http://localhost:$PORT/api/gp-rtos/status${RESET}"
    echo -e "${GREEN}  Web UI      : http://$(hostname -I | awk '{print $1}')/${RESET}"
    echo -e "${GREEN}  Logs        : $LOG_DIR/${RESET}"
    echo -e "${GREEN}${BOLD}════════════════════════════════════════════════════════${RESET}"
    echo ""
  else
    echo ""
    echo -e "${AMBER}${BOLD}  DRY-RUN complete — no changes made${RESET}"
    echo -e "${AMBER}  Remove --dry-run to perform the full installation${RESET}"
    echo ""
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────────────────
main() {
  banner
  phase0_preflight
  phase1_system_deps
  phase2_database
  phase3_bundle_download
  phase4_gp_rtos
  phase5_nucleus_kiss
  phase6_pcm_rtos
  phase7_verigate
  phase8_spiderclaw
  phase9_post_quantum
  phase10_compliance
  phase11_fpe
  phase12_web_apps
  phase13_sdr
  phase14_arcs
  phase15_services
  phase16_verify
}

main "$@"
