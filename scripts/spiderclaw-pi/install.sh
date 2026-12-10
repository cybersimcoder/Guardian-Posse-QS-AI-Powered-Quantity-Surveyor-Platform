#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ Pi Deployment Installer
#  Guardian Posse · FAM-SW GP-#560–#563
#
#  Plug in the Pi → run this script → SpiderClaw + web apps start on every boot.
#
#  Legacy usage (as root on a fresh Raspberry Pi OS / Ubuntu ARM64):
#    sudo bash install.sh --bundle /media/usb/spiderclaw-bundle-<version>.tar.gz \
#      --bundle-sha256 /media/usb/spiderclaw-bundle-<version>.tar.gz.sha256 \
#      --bundle-manifest /media/usb/spiderclaw-bundle-<version>.manifest.json
#  Legacy archive mode refuses an absent or unverified archive.
#  The SovereignPi PI1 launcher uses --standalone-extracted=PATH only after its
#  ARM64 metadata, MANIFEST.sha256, and explicit required-tool inventory pass.
#  That extracted mode does not claim an archive SHA-256 absent from the tree.
#
#  What it does:
#    1. SITE LACE   — detects hardware, selects model for available RAM
#    2. DEPS        — installs Node.js 20 LTS + nginx + Ollama
#    3. MODEL PULL  — pulls the offline inference model
#    4. KEY PROVISION — generates ECDSA P-256 SCGN genesis bundle
#    5. SERVICE     — installs + enables systemd unit (auto-start on boot)
#    6. WEB APPS    — deploys Guardian Posse QS, Guardian Posse PCM^RTOS, Nuclear Tools via nginx
#    7. LAUNCH      — starts SpiderClaw + nginx
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

SPIDERCLAW_VERSION="${SPIDERCLAW_VERSION:-latest}"
INSTALL_DIR="${SPIDERCLAW_INSTALL_DIR:-/opt/spiderclaw}"
KEYS_DIR="${SPIDERCLAW_KEYS_DIR:-/etc/spiderclaw/keys}"
STATE_DIR="/var/lib/spiderclaw"
LOG_DIR="/var/log/spiderclaw"
WEB_ROOT="/var/www/spiderclaw"
SERVICE_USER="spiderclaw"
RECEIPT_DIR="${SPIDERCLAW_RECEIPT_DIR:-/var/lib/guardian-posse}"
INSTALLATION_RECEIPT="${SPIDERCLAW_RECEIPT_PATH:-$RECEIPT_DIR/installation-readiness.json}"
PORT="${PORT:-8080}"
API_ONLY=false
READINESS_DB=false
READINESS_LOG=false
READINESS_API=false
READINESS_GOVRND=false
READINESS_JOURNAL=false
READINESS_WEB=false
DB_USER="spiderclaw_db"
DB_NAME="spiderclaw"
DB_PASSWORD=""   # generated in phase2b_database()
BUNDLE_PATH=""
BUNDLE_SHA256_FILE=""
BUNDLE_MANIFEST=""
HELPERS_DIR=""
STANDALONE_EXTRACTED_ROOT=""
VERIFY_STANDALONE_ONLY=false
PREFLIGHT_TARGET_ONLY=false
DELIVERY_DIGEST=""
WEB_GATE_SURFACES=()

WITH_ISABELLE=false
for arg in "$@"; do
  case "$arg" in
    --api-only)        API_ONLY=true ;;
    --model=*)         OVERRIDE_MODEL="${arg#--model=}" ;;
    --port=*)          PORT="${arg#--port=}" ;;
    --with-isabelle)   WITH_ISABELLE=true ;;
    --bundle=*)        BUNDLE_PATH="${arg#--bundle=}" ;;
    --bundle-sha256=*) BUNDLE_SHA256_FILE="${arg#--bundle-sha256=}" ;;
    --bundle-manifest=*) BUNDLE_MANIFEST="${arg#--bundle-manifest=}" ;;
    --standalone-extracted=*) STANDALONE_EXTRACTED_ROOT="${arg#--standalone-extracted=}" ;;
    --verify-standalone-only) VERIFY_STANDALONE_ONLY=true ;;
    --preflight-target) PREFLIGHT_TARGET_ONLY=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

step()  { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()    { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn()  { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()   { echo -e "${RED}  ✗ $*${RESET}"; exit 1; }

resolve_and_extract_bundle() {
  local script_dir expected actual manifest_hash stage
  script_dir="$(cd "$(dirname "$0")" && pwd)"
  if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
    [ -d "$STANDALONE_EXTRACTED_ROOT" ] ||
      die "Standalone extracted bundle root is missing: $STANDALONE_EXTRACTED_ROOT"
    STANDALONE_EXTRACTED_ROOT="$(cd "$STANDALONE_EXTRACTED_ROOT" && pwd)"
    [ -f "$STANDALONE_EXTRACTED_ROOT/SOVEREIGNPI-BUNDLE-METADATA.json" ] ||
      die "Standalone bundle metadata is missing"
    python3 - "$STANDALONE_EXTRACTED_ROOT/SOVEREIGNPI-BUNDLE-METADATA.json" <<'PY' ||
import json, sys
try:
    metadata = json.load(open(sys.argv[1], encoding="utf-8"))
    supported = metadata.get("piInstallSupported") is True
    architecture = metadata.get("runtimeArchitecture") in ("arm64", "aarch64")
except Exception:
    raise SystemExit(1)
raise SystemExit(0 if supported and architecture else 1)
PY
      die "Standalone metadata does not declare an installable ARM64 bundle"
    [ -f "$SCRIPT_DIR/verify-pi1-tool-inventory.sh" ] ||
      die "Standalone tool inventory verifier is missing"
    bash "$SCRIPT_DIR/verify-pi1-tool-inventory.sh" \
      --bundle-root "$STANDALONE_EXTRACTED_ROOT" ||
      die "Standalone delivered bytes failed inventory/integrity verification"
    [ -f "$INSTALL_DIR/dist/index.mjs" ] &&
      [ -f "$INSTALL_DIR/package.json" ] &&
      [ -d "$INSTALL_DIR/node_modules" ] ||
      die "Extracted standalone API runtime is incomplete in $INSTALL_DIR"
    bash "$SCRIPT_DIR/verify-pi1-tool-inventory.sh" \
      --bundle-root "$STANDALONE_EXTRACTED_ROOT" \
      --installed-root "$INSTALL_DIR" ||
      die "Installed standalone executable/runtime/static files do not match MANIFEST.sha256"
    cmp -s "$STANDALONE_EXTRACTED_ROOT/api-server/dist/index.mjs" "$INSTALL_DIR/dist/index.mjs" ||
      die "Installed API entrypoint differs from the MANIFEST-verified standalone bytes"
    cmp -s "$STANDALONE_EXTRACTED_ROOT/api-server/package.json" "$INSTALL_DIR/package.json" ||
      die "Installed API package metadata differs from the MANIFEST-verified standalone bytes"
    HELPERS_DIR="$INSTALL_DIR/sovereignpi-scripts"
    for helper in provision-db.sql provision-keys.mjs spiderclaw.service \
      spiderclaw-nginx.conf wait-for-ollama.sh run-api.sh \
      install-standalone-web-surfaces.sh; do
      [ -f "$HELPERS_DIR/$helper" ] ||
        die "Extracted standalone installer helper is missing: $HELPERS_DIR/$helper"
    done
    BUNDLE_MANIFEST="$STANDALONE_EXTRACTED_ROOT/MANIFEST.sha256"
    DELIVERY_DIGEST="unavailable: standalone input is an extracted tree; archive SHA-256 was not retained"
    if [ "$SPIDERCLAW_VERSION" = "latest" ]; then
      SPIDERCLAW_VERSION="sovereignpi-standalone-v1-extracted"
    fi
    ok "Standalone extracted bytes verified; archive digest unavailable and not inferred"
    return
  fi

  # Legacy archive installs remain fail-closed: only an explicit, authenticated
  # tarball path is accepted here. The standalone mode above is a distinct input.
  BUNDLE_PATH="${BUNDLE_PATH:-$script_dir/spiderclaw-bundle.tar.gz}"
  BUNDLE_SHA256_FILE="${BUNDLE_SHA256_FILE:-${BUNDLE_PATH}.sha256}"
  BUNDLE_MANIFEST="${BUNDLE_MANIFEST:-${BUNDLE_PATH%.tar.gz}.manifest.json}"
  [ -f "$BUNDLE_PATH" ] || die "Verified local bundle is required (--bundle PATH); not found: $BUNDLE_PATH"
  [ -f "$BUNDLE_SHA256_FILE" ] || die "Bundle SHA-256 evidence is required: $BUNDLE_SHA256_FILE"
  [ -f "$BUNDLE_MANIFEST" ] || die "Bundle manifest is required: $BUNDLE_MANIFEST"
  expected="$(tr -d '[:space:]' < "$BUNDLE_SHA256_FILE")"
  [[ "$expected" =~ ^[a-fA-F0-9]{64}$ ]] || die "Malformed bundle SHA-256 file"
  actual="$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')"
  [ "$expected" = "$actual" ] || die "Bundle SHA-256 mismatch; refusing extraction"
  grep -Eq '"schema"[[:space:]]*:[[:space:]]*"spiderclaw\.bundle-manifest\.v1"' "$BUNDLE_MANIFEST" || die "Malformed or unsupported bundle manifest"
  grep -Eq '"architectureTarget"[[:space:]]*:[[:space:]]*"linux/arm64"' "$BUNDLE_MANIFEST" || die "Manifest is not an ARM64 SpiderClaw bundle"
  manifest_hash="$(sed -n 's/.*"sha256"[[:space:]]*:[[:space:]]*"\([a-fA-F0-9]\{64\}\)".*/\1/p' "$BUNDLE_MANIFEST" | head -n1)"
  [ "$manifest_hash" = "$actual" ] || die "Manifest hash does not authenticate bundle bytes"
  DELIVERY_DIGEST="sha256:$actual"
  tar -tzf "$BUNDLE_PATH" >/dev/null || die "Bundle is not a readable gzip tar archive"
  tar -tzf "$BUNDLE_PATH" | grep -Eq '(^|/)installer/(smoke-test\.sh|install\.sh)$' || die "Bundle lacks required installer helpers"
  if tar -tzf "$BUNDLE_PATH" | grep -Eq '(^|/)\.\.(/|$)|^/'; then
    die "Bundle contains unsafe extraction paths"
  fi
  stage="$(mktemp -d /tmp/spiderclaw-bundle.XXXXXX)"
  trap 'rm -rf "$stage"' EXIT
  tar -xzf "$BUNDLE_PATH" -C "$stage" --no-same-owner --no-same-permissions
  [ -d "$stage/installer" ] || die "Verified bundle has no installer directory"
  mkdir -p "$INSTALL_DIR"
  cp -a "$stage/." "$INSTALL_DIR/"
  HELPERS_DIR="$INSTALL_DIR/installer"
  [ -x "$HELPERS_DIR/smoke-test.sh" ] || chmod 755 "$HELPERS_DIR/smoke-test.sh"
  ok "Local bundle and manifest verified before extraction"
}

if $VERIFY_STANDALONE_ONLY; then
  [ -n "$STANDALONE_EXTRACTED_ROOT" ] ||
    die "--verify-standalone-only requires --standalone-extracted=PATH"
  resolve_and_extract_bundle
  echo "Standalone preflight passed. No services were activated and no readiness is claimed."
  exit 0
fi

helper_path() { printf '%s/%s\n' "$HELPERS_DIR" "$1"; }

require_root() {
  [ "$(id -u)" -eq 0 ] || die "Run as root: sudo bash install.sh"
}

require_arm64_host() {
  local arch
  arch="$(uname -m)"
  [ "$arch" = "aarch64" ] || [ "$arch" = "arm64" ] ||
    die "Unsupported architecture '$arch'. This Raspberry Pi package supports 64-bit ARM hosts only."
}

# This is a fresh-node installer, not an in-place update. Check before archive
# extraction, database password rotation, model pulls, or key provisioning.
# The standalone extracted mode already has a staged API runtime in INSTALL_DIR.
require_unused_target() {
  [ ! -e "$KEYS_DIR" ] && [ ! -L "$KEYS_DIR" ] ||
    die "SpiderClaw key directory already exists; preserve its identity and use a reviewed update path"
  [ ! -e /etc/systemd/system/spiderclaw.service ] ||
    die "SpiderClaw service already exists; refusing to replace a running installation"
  if [ -z "$STANDALONE_EXTRACTED_ROOT" ]; then
    [ ! -e "$INSTALL_DIR" ] && [ ! -L "$INSTALL_DIR" ] ||
      die "SpiderClaw install directory already exists; refusing to overwrite local state"
  fi
  if [ "$API_ONLY" = false ] && systemctl is-active --quiet nginx 2>/dev/null; then
    die "nginx is already active; refusing to replace another site's configuration"
  fi
}

if $PREFLIGHT_TARGET_ONLY; then
  require_unused_target
  echo "Target preflight passed. No installation was performed; other Pi workloads are not certified absent."
  exit 0
fi

# ── Phase 1 — Site Lace ──────────────────────────────────────────────────────
phase1_site_lace() {
  step "Phase 1 — Site Lace: detecting hardware"
  ARCH=$(uname -m)
  TOTAL_RAM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)

  echo "  Architecture : $ARCH"
  echo "  RAM          : ${TOTAL_RAM_MB} MB"
  echo "  Kernel       : $(uname -r)"

  if [ "$ARCH" != "aarch64" ] && [ "$ARCH" != "arm64" ]; then
    die "Unsupported architecture '$ARCH'. This Raspberry Pi package supports 64-bit ARM hosts only."
  fi

  PI_MODEL=$(grep -m1 "^Model" /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")
  echo "  Board        : $PI_MODEL"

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
  # Update once at the start of the deps phase
  apt-get update -q
  step "Phase 2 — Installing Node.js 20 LTS"
  if command -v node > /dev/null 2>&1; then
    ok "Node.js already present: $(node --version)"
  else
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
    ok "Node.js $(node --version) installed"
  fi

  if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
    step "Phase 2 — Installing Pi 1 hosted harness build prerequisites"
    apt-get install -y build-essential
  fi

  step "Phase 2 — Installing nginx"
  if command -v nginx > /dev/null 2>&1; then
    ok "nginx already present: $(nginx -v 2>&1)"
  else
    apt-get install -y nginx
    ok "nginx installed"
  fi

  step "Phase 2 — Installing Ollama"
  if command -v ollama > /dev/null 2>&1; then
    ok "Ollama already present: $(ollama --version 2>&1 | head -1)"
  else
    curl -fsSL https://ollama.ai/install.sh | sh
    ok "Ollama installed"
  fi

  if ! systemctl is-active --quiet ollama 2>/dev/null; then
    systemctl enable ollama --now
    sleep 3
  fi
  ok "Ollama service running"
}

# ── Phase 2b — PostgreSQL ────────────────────────────────────────────────────
phase2b_database() {
  step "Phase 2b — Installing PostgreSQL"

  # Prefer pg 15; fall back to whatever apt provides
  PG_PKG="postgresql"
  if apt-cache show postgresql-15 > /dev/null 2>&1; then
    PG_PKG="postgresql-15"
  fi

  if command -v psql > /dev/null 2>&1; then
    ok "PostgreSQL already present: $(psql --version 2>&1 | head -1)"
  else
    apt-get install -y "$PG_PKG" postgresql-client
    ok "PostgreSQL installed"
  fi

  # Ensure postgresql service is running
  systemctl enable postgresql --now 2>/dev/null || \
    pg_ctlcluster "$(pg_lsclusters -h | awk '{print $1}' | head -1)" main start 2>/dev/null || true
  sleep 2
  ok "PostgreSQL service running"

  step "Phase 2b — Provisioning SpiderClaw database"

  # Generate a random DB password (32 hex chars = 128-bit)
  DB_PASSWORD="$(openssl rand -hex 16)"

  # Create user (idempotent)
  su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\"" | grep -q 1 || \
    su - postgres -c "psql -c \"CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';\""

  # Always update the password (ensures it matches what we write to .env)
  su - postgres -c "psql -c \"ALTER USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';\""
  ok "Database user ${DB_USER} ready"

  # Create database (idempotent)
  su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\"" | grep -q 1 || \
    su - postgres -c "psql -c \"CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};\""
  ok "Database ${DB_NAME} ready"

  # Run schema bootstrap SQL
  SCHEMA_SQL="$(helper_path provision-db.sql)"
  if [ -f "$SCHEMA_SQL" ]; then
    PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -f "$SCHEMA_SQL"
    ok "Schema applied from provision-db.sql"
  else
    warn "provision-db.sql not found — schema will be applied by API server on first start"
  fi

  ok "DATABASE_URL will be written to .env in phase 5"
}

# ── Phase 3 — Pull Offline Model ────────────────────────────────────────────
phase3_model() {
  step "Phase 3 — Pulling offline model: $OLLAMA_MODEL"
  echo "  This downloads ~2–5 GB. Time depends on connection speed."
  ollama pull "$OLLAMA_MODEL"
  ok "Model $OLLAMA_MODEL ready — SpiderClaw will use it offline"
}

# ── Phase 4 — Key Provisioning ───────────────────────────────────────────────
phase4_keys() {
  step "Phase 4 — Provisioning SCGN signing keys"
  mkdir -p "$INSTALL_DIR/scripts"
  cp "$(helper_path provision-keys.mjs)" "$INSTALL_DIR/scripts/"
  node "$INSTALL_DIR/scripts/provision-keys.mjs" --keys-dir "$KEYS_DIR"
  ok "SCGN-CR genesis bundle written — keys anchored"
}

# ── Phase 5 — SpiderClaw Service Setup ───────────────────────────────────────
phase5_service() {
  step "Phase 5 — Configuring SpiderClaw API service"

  if ! id "$SERVICE_USER" > /dev/null 2>&1; then
    useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
    ok "Created system user: $SERVICE_USER"
  fi

  [ ! -L "$STATE_DIR" ] || die "SpiderClaw governance state directory is a symlink: $STATE_DIR"
  if [ -e "$STATE_DIR" ]; then
    [ -d "$STATE_DIR" ] || die "SpiderClaw governance state path is not a directory: $STATE_DIR"
    [ "$(stat -c '%U:%G' "$STATE_DIR" 2>/dev/null)" = "$SERVICE_USER:$SERVICE_USER" ] ||
      die "Existing SpiderClaw governance state has unexpected ownership; preserve it and recover explicitly."
    chmod 700 "$STATE_DIR"
  else
    install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 "$STATE_DIR"
  fi
  mkdir -p "$INSTALL_DIR" "$LOG_DIR"
  chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR" "$LOG_DIR"
  chmod 755 "$INSTALL_DIR"

  cat > "$INSTALL_DIR/.env" <<EOF
NODE_ENV=production
PORT=$PORT
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=$OLLAMA_MODEL
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=$KEYS_DIR
SPIDERCLAW_STATE_DIR=$STATE_DIR
LOG_LEVEL=info
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
EOF
  chmod 600 "$INSTALL_DIR/.env"
  ok ".env written (includes DATABASE_URL)"

  install -m 755 "$(helper_path wait-for-ollama.sh)" "$INSTALL_DIR/wait-for-ollama.sh"
  install -m 755 "$(helper_path run-api.sh)" "$INSTALL_DIR/run-api.sh"
  install -m 644 "$(helper_path spiderclaw.service)"  /etc/systemd/system/spiderclaw.service
  sed -i "s|/opt/spiderclaw|$INSTALL_DIR|g" /etc/systemd/system/spiderclaw.service

  systemctl daemon-reload
  systemctl enable spiderclaw
  ok "SpiderClaw systemd unit installed and enabled"
}

# ── Phase 6 — Web Apps via nginx ─────────────────────────────────────────────
phase6_web() {
  if [ "$API_ONLY" = "true" ]; then
    warn "Skipping web app deployment (--api-only)"
    return
  fi

  step "Phase 6 — Deploying web apps via nginx"

  if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
    if [ -d "$INSTALL_DIR/web" ]; then
      local mapped_surfaces
      mapped_surfaces="$(bash "$HELPERS_DIR/install-standalone-web-surfaces.sh" \
        "$INSTALL_DIR/web" "$WEB_ROOT")" ||
        die "Included standalone web surface could not be installed safely"
      if [ -n "$mapped_surfaces" ]; then
        while IFS= read -r surface; do
          [ -n "$surface" ] && WEB_GATE_SURFACES+=("$surface")
        done <<< "$mapped_surfaces"
      fi
      chown -R www-data:www-data "$WEB_ROOT" 2>/dev/null || true
    else
      warn "Standalone bundle has no optional web surfaces"
    fi
  else
    # Keep the legacy archive layout and its four-surface readiness contract.
    mkdir -p "$WEB_ROOT"
    if [ -d "$INSTALL_DIR/web/guardian-qs" ]; then
      cp -r "$INSTALL_DIR/web/guardian-qs" "$WEB_ROOT/" && \
      { WEB_GATE_SURFACES+=(/); ok "Guardian Posse QS     → $WEB_ROOT/guardian-qs"; }
    fi
    if [ -d "$INSTALL_DIR/web/guardianposse-grid" ]; then
      cp -r "$INSTALL_DIR/web/guardianposse-grid" "$WEB_ROOT/" && \
      { WEB_GATE_SURFACES+=(/guardianposse-grid/); ok "Guardian Posse PCM^RTOS → $WEB_ROOT/guardianposse-grid"; }
    fi
    [ -d "$INSTALL_DIR/web/nuclear" ] && \
      cp -r "$INSTALL_DIR/web/nuclear" "$WEB_ROOT/" && \
      ok "Nuclear Tools         → $WEB_ROOT/nuclear"
    [ -d "$INSTALL_DIR/web/verified-legal-ai" ] && \
      cp -r "$INSTALL_DIR/web/verified-legal-ai" "$WEB_ROOT/" && \
      ok "Verified Legal AI     → $WEB_ROOT/verified-legal-ai"
    WEB_GATE_SURFACES+=(/nuclear/ /verified-legal-ai/)
    chown -R www-data:www-data "$WEB_ROOT" 2>/dev/null || true
  fi

  # Install nginx site config
  if [ -f "$(helper_path spiderclaw-nginx.conf)" ]; then
    install -m 644 "$(helper_path spiderclaw-nginx.conf)" \
      /etc/nginx/sites-available/spiderclaw
  else
    warn "spiderclaw-nginx.conf not found alongside install.sh"
  fi

  # Disable default nginx site and enable ours
  rm -f /etc/nginx/sites-enabled/default
  ln -sf /etc/nginx/sites-available/spiderclaw \
         /etc/nginx/sites-enabled/spiderclaw

  nginx -t && ok "nginx config valid"
  systemctl enable nginx --now
  ok "nginx enabled and started (port 80)"
}

phase7_governance_gate() {
  local health field journal receipt db_ready log_ready web_ready web_gate_ready attempt surface
  local max_attempts=30
  step "Phase 7b — Governance logging installation gate"
  for attempt in $(seq 1 "$max_attempts"); do
    db_ready=false; log_ready=false; health=false; field=false; journal=false; web_ready=false; web_gate_ready=false
    if PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -tAc 'SELECT 1' | grep -qx 1; then db_ready=true; fi
    # This check is metadata-only and does not ingest a governance event. It
    # exercises the same local API readiness endpoint used by post-install smoke
    # checks, with no browser credential or privileged data access.
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${PORT}/api/log-agg/install-readiness" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.ok&&body.checks?.eventStore&&body.checks?.writeOnceArchive?0:1)}catch{process.exit(1)}})'; then log_ready=true; fi
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${PORT}/health" >/dev/null; then health=true; fi
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${PORT}/api/spiderclaw/field/status" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.ok===true&&body.keys?.provisioned===true?0:1)}catch{process.exit(1)}})'; then field=true; fi
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${PORT}/api/spiderclaw/governance/journal/verify" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.valid===true?0:1)}catch{process.exit(1)}})'; then journal=true; fi
    if [ "$API_ONLY" = "true" ]; then
      # An API-only install has no GUI to prove. Keep the observation false and
      # satisfy the gate through the explicit not-required state instead.
      web_gate_ready=true
    else
      web_ready=true
      if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
        [ "${#WEB_GATE_SURFACES[@]}" -gt 0 ] || web_ready=false
        for surface in "${WEB_GATE_SURFACES[@]}"; do
          curl -fsS --connect-timeout 5 "http://127.0.0.1${surface}" >/dev/null || {
            web_ready=false
            break
          }
        done
      else
      for surface in / /guardianposse-grid/ /nuclear/ /verified-legal-ai/; do
        curl -fsS --connect-timeout 5 "http://127.0.0.1${surface}" >/dev/null || {
          web_ready=false
          break
        }
      done
      fi
      web_gate_ready="$web_ready"
    fi
    [ "$db_ready" = true ] && [ "$log_ready" = true ] &&
      [ "$health" = true ] && [ "$field" = true ] && [ "$journal" = true ] &&
      [ "$web_gate_ready" = true ] && break
    [ "$attempt" -lt "$max_attempts" ] && warn "Waiting for governed API readiness (attempt ${attempt}/${max_attempts})…"
    sleep 2
  done
  if [ "$db_ready" != true ] || [ "$log_ready" != true ] || [ "$health" != true ] ||
     [ "$field" != true ] || [ "$journal" != true ] || [ "$web_gate_ready" != true ]; then
    echo "  ✗ Governance logging gate failed (database=$db_ready logAggregation=$log_ready apiHealth=$health fieldStatus=$field governanceJournal=$journal webSurfaces=$web_ready)" >&2
    exit 20
  fi
  READINESS_DB="$db_ready"
  READINESS_LOG="$log_ready"
  READINESS_API="$health"
  READINESS_LOCAL_RUNTIME="AVAILABLE: API health, provisioned field identity, and hash-linked governance journal verified"
  # Installation never executes a signed governed action or acknowledges an
  # owner-bound receipt relay. Local runtime readiness is not acceptance.
  READINESS_GOVRND=false
  READINESS_JOURNAL="$journal"
  READINESS_WEB="$web_ready"
  mkdir -p -m 700 "$KEYS_DIR"
  receipt="$KEYS_DIR/install-verification-receipt.json"
  if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
    local manifest_digest web_surfaces_json
    manifest_digest="$(sha256sum "$BUNDLE_MANIFEST" | awk '{print $1}')"
    web_surfaces_json="$(printf '%s\n' "${WEB_GATE_SURFACES[@]}" |
      python3 -c 'import json,sys; print(json.dumps([line.strip() for line in sys.stdin if line.strip()]))')"
    cat > "$receipt" <<EOF
{"schema":"spiderclaw.install-verification.v1","verifiedAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","bundleSha256":null,"bundleDigestStatus":"unavailable: extracted standalone tree does not retain the archive bytes","manifest":"MANIFEST.sha256","manifestSha256":"$manifest_digest","manifestAuthenticity":"not-signed","architecture":"$(uname -m)","databaseAccessible":true,"logAggregationReady":true,"apiHealth":true,"fieldStatus":true,"governanceJournalValid":$READINESS_JOURNAL,"localRuntime":"$READINESS_LOCAL_RUNTIME","installationAcceptance":"NOT_READY: no signed governed action or owner-bound receipt relay acknowledgement was verified","governedAgentAction":"NOT_READY: no operator-authorized action was executed during installation","receiptBridge":"NOT_READY: no owner-bound receipt relay was configured or acknowledged","effectiveEnforcement":"NOT_MEASURED","webSurfacesReady":$READINESS_WEB,"webSurfacesChecked":$web_surfaces_json,"attestation":"local runtime checks only; archive digest unavailable; not an independent certification"}
EOF
    install -m 600 "$BUNDLE_MANIFEST" "$KEYS_DIR/bundle-manifest.json"
    chmod 600 "$receipt"
    ok "Local runtime probes passed; archive digest unavailable and no archive-bound receipt was produced"
  else
    cat > "$receipt" <<EOF
{"schema":"spiderclaw.install-verification.v1","verifiedAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","bundleSha256":"$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')","manifest":"$(basename "$BUNDLE_MANIFEST")","architecture":"$(uname -m)","databaseAccessible":true,"logAggregationReady":true,"apiHealth":true,"fieldStatus":true,"governanceJournalValid":$READINESS_JOURNAL,"localRuntime":"$READINESS_LOCAL_RUNTIME","installationAcceptance":"NOT_READY: no signed governed action or owner-bound receipt relay acknowledgement was verified","governedAgentAction":"NOT_READY: no operator-authorized action was executed during installation","receiptBridge":"NOT_READY: no owner-bound receipt relay was configured or acknowledged","effectiveEnforcement":"NOT_MEASURED","attestation":"local installation verification only; not an independent certification"}
EOF
    install -m 600 "$BUNDLE_MANIFEST" "$KEYS_DIR/bundle-manifest.json"
    chmod 600 "$receipt"
    ok "Local runtime probes passed; governed installation acceptance remains NOT_READY pending signed action and owner-bound receipt evidence"
  fi
}

write_installation_readiness_receipt() {
  local web_required=false config verify_rc
  if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
    warn "Common archive-bound readiness receipt omitted: exact standalone archive digest is unavailable; governed installation acceptance remains NOT_READY"
    exit 20
  fi
  if [ "$API_ONLY" = "false" ]; then
    web_required=true
  fi

  mkdir -p -m 700 "$RECEIPT_DIR"
  config="$(mktemp /tmp/spiderclaw-install-receipt.XXXXXX.json)"
  cat > "$config" <<EOF
{
  "installer":"spiderclaw-pi",
  "releaseVersion":"${SPIDERCLAW_VERSION}",
  "bundleDigest":"${DELIVERY_DIGEST}",
  "targetArchitecture":"linux/arm64",
  "componentVersions":{
    "spiderclaw":"${SPIDERCLAW_VERSION}",
    "node":"$(node -v)",
    "postgresql":"$(psql --version 2>/dev/null | head -1)",
    "ollama":"$(ollama --version 2>/dev/null | head -1)",
    "model":"${OLLAMA_MODEL}",
    "spiderclawLocalRuntime":"${READINESS_LOCAL_RUNTIME}",
    "spiderclawGovernedAgentAction":"NOT_READY: no operator-authorized action was executed during installation",
    "spiderclawReceiptBridge":"NOT_READY: no owner-bound receipt relay was configured or acknowledged",
    "spiderclawEffectiveEnforcement":"NOT_MEASURED"
  },
  "dependencies":[
    {"name":"node","required":true,"present":true,"version":"$(node -v)"},
    {"name":"postgresql","required":true,"present":true,"version":"$(psql --version 2>/dev/null | head -1)"},
    {"name":"ollama","required":true,"present":true,"version":"$(ollama --version 2>/dev/null | head -1)"}
  ],
  "readiness":{
    "api":{"required":true,"ready":${READINESS_API},"detail":"SpiderClaw API health endpoint.","endpoint":"http://127.0.0.1:${PORT}/health"},
    "postgresql":{"required":true,"ready":${READINESS_DB},"detail":"SpiderClaw database SELECT 1."},
    "nucleusEncoder":{"required":false,"ready":false,"detail":"Nucleus field servers are not part of this SpiderClaw-only install."},
    "nucleusDecoder":{"required":false,"ready":false,"detail":"Nucleus field servers are not part of this SpiderClaw-only install."},
    "ollama":{"required":true,"ready":true,"detail":"Ollama completed startup and accepted the model pull."},
    "model":{"required":true,"ready":true,"detail":"Offline model ${OLLAMA_MODEL} is available."},
    "govRnd":{"required":true,"ready":${READINESS_GOVRND},"detail":"Governed installation acceptance is NOT_READY: no signed operator-authorized action was executed and no owner-bound receipt relay acknowledgement was verified. Local runtime availability is reported separately."},
    "auditStorage":{"required":true,"ready":${READINESS_LOG},"detail":"Governance event store and write-once archive."},
    "webSurfaces":{"required":${web_required},"ready":${READINESS_WEB},"detail":"Every required bundled web surface responded through nginx."}
  }
}
EOF
  if ! node "$HELPERS_DIR/installation-receipt.mjs" write \
    --config "$config" --output "$INSTALLATION_RECEIPT" >/dev/null; then
    rm -f "$config"
    echo "  ✗ Common installation readiness receipt could not be written" >&2
    exit 21
  fi
  rm -f "$config"
  set +e
  node "$HELPERS_DIR/installation-receipt.mjs" verify \
    --file "$INSTALLATION_RECEIPT" --expected-architecture linux/arm64 >/dev/null
  verify_rc=$?
  set -e
  if [ "$verify_rc" -eq 2 ]; then
    echo "  ✗ Installation is NOT_READY; see $INSTALLATION_RECEIPT" >&2
    exit 20
  elif [ "$verify_rc" -ne 0 ]; then
    echo "  ✗ Common installation readiness receipt verification failed" >&2
    exit 21
  fi
  ok "Common installation readiness receipt written → $INSTALLATION_RECEIPT"
}

# ── Phase 7 — Launch ─────────────────────────────────────────────────────────
phase7_launch() {
  step "Phase 7 — Launching SpiderClaw"

  if [ -f "$INSTALL_DIR/dist/index.mjs" ] || [ -f "$INSTALL_DIR/dist/index.js" ]; then
    systemctl start spiderclaw
    sleep 2
    if systemctl is-active --quiet spiderclaw; then
      ok "SpiderClaw API server running on port $PORT"
    else
      warn "Service started but not yet active — check: journalctl -u spiderclaw -f"
    fi
  else
    warn "App bundle not yet installed at $INSTALL_DIR/dist/index.mjs (or legacy index.js)"
    warn "Run: pnpm --filter @workspace/api-server run build && rsync … $INSTALL_DIR/"
    warn "Then: systemctl start spiderclaw"
  fi
}

# ── Summary ───────────────────────────────────────────────────────────────────
print_summary() {
  NETWORK_HELPER="$SCRIPT_DIR/../offline/lib/network-address.sh"
  if [ -f "$NETWORK_HELPER" ]; then
    # shellcheck source=../offline/lib/network-address.sh
    source "$NETWORK_HELPER"
    IP="$(gp_network_advertised_host || true)"
  else
    IP=""
  fi
  [ -n "$IP" ] || IP="$(hostname -I | awk '{print $1}')"
  echo ""
  echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
  echo -e "${GREEN}${BOLD}  SpiderClaw™ Deployment Complete${RESET}"
  echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
  echo ""
  echo "  Board    : $(grep -m1 "^Model" /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")"
  echo "  Model    : $OLLAMA_MODEL  (offline, no internet required)"
  echo "  API port : $PORT"
  echo "  Keys     : $KEYS_DIR"
  echo "  Desktop shortcut: $DESKTOP_SHORTCUT_OUTCOME (files only; GUI health not measured)"
  echo ""
  if [ "$API_ONLY" = "false" ] && [ -d "$WEB_ROOT/guardian-qs" ]; then
    echo "  Web apps (port 80 via nginx):"
    echo "    Guardian Posse QS      → http://$IP/"
    echo "    Guardian Posse PCM^RTOS → http://$IP/guardianposse-grid/"
    echo "    Nuclear Tools          → http://$IP/nuclear/"
    echo "    Verified Legal AI      → http://$IP/verified-legal-ai/"
    echo ""
  fi
  echo "  API field status: http://$IP:$PORT/api/spiderclaw/field/status"
  echo ""
  echo "  Logs:"
  echo "    journalctl -u spiderclaw -f"
  echo "    journalctl -u nginx -f"
  echo ""
  echo -e "${CYAN}  SpiderClaw™ starts automatically on every boot.${RESET}"
  echo ""
}

# ── Phase 8 — Isabelle Formal Verification ───────────────────────────────────
phase8_isabelle() {
  HARNESS="$(helper_path install-isabelle-harness.sh)"

  if [ ! -f "$HARNESS" ]; then
    if [ "$WITH_ISABELLE" = "true" ]; then
      warn "Required Isabelle harness missing; installation is not accepted."
      exit 1
    fi
    warn "Optional Isabelle harness unavailable; proof readiness remains unverified."
    return
  fi

  if [ "$WITH_ISABELLE" = "true" ]; then
    step "Phase 8 — Isabelle full-chain formal verification (--with-isabelle)"
    echo "  Requires pre-staged native Isabelle2024, complete proof source and cached dependencies."
    bash "$HARNESS" --no-jdk || {
      warn "Required Isabelle kernel/SMT verification failed; installation is not accepted."
      exit 1
    }
  else
    step "Phase 8 — Isabelle source-audit + SMT verification (lightweight)"
    echo "  Running CRTA source audit + SMT Z3 check without downloading Isabelle."
    echo "  Pass --with-isabelle for required four-session Isabelle2024 kernel plus SMT evaluation."
    bash "$HARNESS" --skip-proofs || {
      warn "Source-audit check failed — check /tmp/gp-proofs.log"
    }
  fi
}

# ── Main ──────────────────────────────────────────────────────────────────────
require_root
require_arm64_host
require_unused_target
resolve_and_extract_bundle
phase1_site_lace
phase2_deps
phase2b_database
phase3_model
phase4_keys
phase5_service
phase6_web
phase7_launch
DESKTOP_SHORTCUT_OUTCOME="$(bash "$(helper_path install-desktop-shortcut.sh)" pi1 \
  "$([ "$API_ONLY" = true ] || printf '%s' 'http://127.0.0.1/')" \
  "$KEYS_DIR/desktop-shortcut-outcomes")" || {
    echo "Desktop shortcut: $DESKTOP_SHORTCUT_OUTCOME; installation stopped." >&2
    exit 1
  }
echo "Desktop shortcut: $DESKTOP_SHORTCUT_OUTCOME (files only; GUI health not measured)"
phase7_governance_gate
write_installation_readiness_receipt
phase8_isabelle
print_summary
