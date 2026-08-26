#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ First-Boot Setup
#  This script runs ONCE on the Pi's first boot, triggered by the systemd
#  unit injected by prep-sdcard.sh.
#
#  It does everything: installs Node, nginx, Ollama, pulls the model,
#  provisions keys, deploys the app bundle + web apps, and starts services.
#
#  All output is logged to /var/log/spiderclaw-firstboot.log
#  A status file is written to /boot/firmware/spiderclaw-ready.txt when done.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

LOG="/var/log/spiderclaw-firstboot.log"
STATUS_FILE="/boot/firmware/spiderclaw-status.txt"
BUNDLE_PATH="/boot/firmware/spiderclaw-bundle.tar.gz"
BUNDLE_MANIFEST="/boot/firmware/spiderclaw-bundle.manifest.json"
INSTALL_DIR="/opt/spiderclaw"
KEYS_DIR="/etc/spiderclaw/keys"
WEB_ROOT="/var/www/spiderclaw"
SERVICE_USER="spiderclaw"

exec > >(tee -a "$LOG") 2>&1

ts() { date '+%Y-%m-%d %H:%M:%S'; }
log()  { echo "[$(ts)] $*"; }
status() {
  echo "$*" > "$STATUS_FILE"
  echo "TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$STATUS_FILE"
  log "STATUS: $*"
}

log "════════════════════════════════════════════════════"
log " SpiderClaw™ First-Boot Setup — GP-#560–#563"
log "════════════════════════════════════════════════════"

# ── Detect hardware ───────────────────────────────────────────────────────────
status "PHASE_1_SITE_LACE"
TOTAL_RAM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)
PI_MODEL=$(grep -m1 "^Model" /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")
log "Board: $PI_MODEL | RAM: ${TOTAL_RAM_MB} MB | Arch: $(uname -m)"
case "$(uname -m)" in
  aarch64|arm64) ;;
  *) log "ERROR: SpiderClaw Pi bundle supports 64-bit ARM hosts only"; status "PHASE_1_UNSUPPORTED_ARCH"; exit 1 ;;
esac

if   [ "$TOTAL_RAM_MB" -ge 7500 ]; then OLLAMA_MODEL="llama3.1:8b"
elif [ "$TOTAL_RAM_MB" -ge 3500 ]; then OLLAMA_MODEL="llama3.2:3b"
else                                     OLLAMA_MODEL="tinyllama:1.1b"
fi
log "Selected model: $OLLAMA_MODEL"

# Write SCSL receipt
mkdir -p "$KEYS_DIR"
cat > "$KEYS_DIR/scsl-receipt.json" <<EOF
{
  "schema": "SCSL-CR",
  "invention": "GP-#560",
  "lacedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "node": "$(hostname)",
  "arch": "$(uname -m)",
  "totalRamMb": $TOTAL_RAM_MB,
  "piModel": "$PI_MODEL",
  "selectedModel": "$OLLAMA_MODEL"
}
EOF
log "SCSL-CR lace receipt written"

# ── Install Node.js ───────────────────────────────────────────────────────────
log "Installing Node.js 20 LTS…"
if ! command -v node > /dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >> "$LOG" 2>&1
  apt-get install -y nodejs >> "$LOG" 2>&1
  log "Node.js $(node --version) installed"
else
  log "Node.js already present: $(node --version)"
fi

# ── Install nginx ────────────────────────────────────────────────────────────
log "Installing nginx…"
if ! command -v nginx > /dev/null 2>&1; then
  apt-get install -y nginx >> "$LOG" 2>&1
  log "nginx installed"
else
  log "nginx already present: $(nginx -v 2>&1)"
fi

# ── Install + provision PostgreSQL ────────────────────────────────────────────
log "Installing PostgreSQL…"
if ! command -v psql > /dev/null 2>&1; then
  PG_PKG="postgresql"
  apt-cache show postgresql-15 >> "$LOG" 2>&1 && PG_PKG="postgresql-15"
  apt-get install -y "$PG_PKG" postgresql-client >> "$LOG" 2>&1
  log "PostgreSQL installed"
else
  log "PostgreSQL already present: $(psql --version 2>&1 | head -1)"
fi

systemctl enable postgresql --now >> "$LOG" 2>&1 || true
sleep 3

log "Provisioning SpiderClaw database…"
DB_USER="spiderclaw_db"
DB_NAME="spiderclaw"
DB_PASSWORD="$(openssl rand -hex 16)"

su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\"" | grep -q 1 || \
  su - postgres -c "psql -c \"CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';\"" >> "$LOG" 2>&1

su - postgres -c "psql -c \"ALTER USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';\"" >> "$LOG" 2>&1

su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\"" | grep -q 1 || \
  su - postgres -c "psql -c \"CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};\"" >> "$LOG" 2>&1

# Apply schema bootstrap if provision-db.sql is in the bundle
SCHEMA_SQL="$INSTALL_DIR/scripts/provision-db.sql"
if [ -f "$SCHEMA_SQL" ]; then
  PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" \
    -f "$SCHEMA_SQL" >> "$LOG" 2>&1
  log "Schema applied from provision-db.sql"
else
  log "provision-db.sql not in bundle — drizzle will apply schema on first API start"
fi

log "PostgreSQL ready: postgresql://${DB_USER}:***@127.0.0.1:5432/${DB_NAME}"

# ── Install Ollama ────────────────────────────────────────────────────────────
log "Installing Ollama…"
if ! command -v ollama > /dev/null 2>&1; then
  curl -fsSL https://ollama.ai/install.sh | sh >> "$LOG" 2>&1
  log "Ollama installed"
else
  log "Ollama already present"
fi

systemctl enable ollama --now >> "$LOG" 2>&1 || true
sleep 5

# ── Pull offline model ────────────────────────────────────────────────────────
status "PHASE_3_MODEL_PULL"
log "Pulling $OLLAMA_MODEL — this may take 10–20 minutes on first boot…"
ollama pull "$OLLAMA_MODEL" >> "$LOG" 2>&1
log "Model $OLLAMA_MODEL ready"

# ── Deploy app bundle ─────────────────────────────────────────────────────────
status "PHASE_3_APP_DEPLOY"
if [ -f "$BUNDLE_PATH" ]; then
  log "Deploying SpiderClaw bundle from $BUNDLE_PATH…"

  # Fail closed: first boot only accepts local bytes authenticated by both the
  # checksum and the ARM64 build manifest copied by prep-sdcard.sh.
  CHECKSUM_FILE="${BUNDLE_PATH}.sha256"
  [ -f "$CHECKSUM_FILE" ] && [ -f "$BUNDLE_MANIFEST" ] || {
    log "ERROR: verified bundle evidence (.sha256 and manifest) is required"
    status "PHASE_3_APP_DEPLOY_FAILED_EVIDENCE"; exit 1; }
  EXPECTED_SUM="$(tr -d '[:space:]' < "$CHECKSUM_FILE")"
  ACTUAL_SUM="$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')"
  MANIFEST_SUM="$(sed -n 's/.*"sha256": "\([a-fA-F0-9]\{64\}\)".*/\1/p' "$BUNDLE_MANIFEST" | head -n1)"
  if [[ "$EXPECTED_SUM" =~ ^[a-fA-F0-9]{64}$ ]] &&
     [ "$EXPECTED_SUM" = "$ACTUAL_SUM" ] && [ "$MANIFEST_SUM" = "$ACTUAL_SUM" ] &&
     grep -Fq '"schema": "spiderclaw.bundle-manifest.v1"' "$BUNDLE_MANIFEST" &&
     grep -Fq '"architectureTarget": "linux/arm64"' "$BUNDLE_MANIFEST"; then
    log "Bundle SHA-256 and ARM64 manifest verified: $ACTUAL_SUM"
  else
    log "ERROR: bundle evidence does not authenticate local bytes"
    status "PHASE_3_APP_DEPLOY_FAILED_EVIDENCE"; exit 1
  fi
  tar -tzf "$BUNDLE_PATH" >/dev/null &&
    ! tar -tzf "$BUNDLE_PATH" | grep -Eq '(^|/)\.\.?(/|$)|^/' ||
    { log "ERROR: malformed or unsafe bundle archive"; status "PHASE_3_APP_DEPLOY_FAILED_ARCHIVE"; exit 1; }

  mkdir -p "$INSTALL_DIR"
  tar -xzf "$BUNDLE_PATH" -C "$INSTALL_DIR"
  install -m 600 "$BUNDLE_MANIFEST" "$KEYS_DIR/bundle-manifest.json"
  log "Bundle extracted to $INSTALL_DIR"

  # ── Deploy web apps (if included in bundle) ───────────────────────────────
  if [ -d "$INSTALL_DIR/web" ]; then
    log "Deploying web apps to $WEB_ROOT…"
    mkdir -p "$WEB_ROOT"
    # guardian-qs → /var/www/spiderclaw/guardian-qs/
    [ -d "$INSTALL_DIR/web/guardian-qs" ] && \
      cp -r "$INSTALL_DIR/web/guardian-qs" "$WEB_ROOT/" && \
      log "  guardian-qs deployed → $WEB_ROOT/guardian-qs"
    # guardianposse-grid → /var/www/spiderclaw/guardianposse-grid/
    [ -d "$INSTALL_DIR/web/guardianposse-grid" ] && \
      cp -r "$INSTALL_DIR/web/guardianposse-grid" "$WEB_ROOT/" && \
      log "  guardianposse-grid deployed → $WEB_ROOT/guardianposse-grid"
    # nuclear → /var/www/spiderclaw/nuclear/
    [ -d "$INSTALL_DIR/web/nuclear" ] && \
      cp -r "$INSTALL_DIR/web/nuclear" "$WEB_ROOT/" && \
      log "  nuclear tools deployed → $WEB_ROOT/nuclear"
    [ -d "$INSTALL_DIR/web/verified-legal-ai" ] && \
      cp -r "$INSTALL_DIR/web/verified-legal-ai" "$WEB_ROOT/" && \
      log "  verified-legal-ai deployed → $WEB_ROOT/verified-legal-ai"
    chown -R www-data:www-data "$WEB_ROOT" 2>/dev/null || true
  else
    log "No web/ directory in bundle — API-only deployment"
  fi
else
  log "No bundle found at $BUNDLE_PATH — app will need to be deployed separately"
fi

# Write .env at $INSTALL_DIR/.env — the canonical location expected by
# spiderclaw.service (EnvironmentFile=) and smoke-test.sh (Section 5).
# The template lives at $INSTALL_DIR/.env.template (root, not under app/).
ENV_TEMPLATE=""
for candidate in "$INSTALL_DIR/.env.template" "$INSTALL_DIR/app/.env.template"; do
  [ -f "$candidate" ] && { ENV_TEMPLATE="$candidate"; break; }
done

if [ -n "$ENV_TEMPLATE" ]; then
  sed "s/__MODEL__/$OLLAMA_MODEL/g; s/__DBPASS__/$DB_PASSWORD/g" \
    "$ENV_TEMPLATE" > "$INSTALL_DIR/.env"
  # Ensure DATABASE_URL is present (older templates may omit it)
  grep -q "^DATABASE_URL=" "$INSTALL_DIR/.env" || \
    echo "DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}" \
    >> "$INSTALL_DIR/.env"
  chmod 600 "$INSTALL_DIR/.env"
  log ".env written from template with model=$OLLAMA_MODEL and DATABASE_URL"
else
  cat > "$INSTALL_DIR/.env" <<EOF
NODE_ENV=production
PORT=8080
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=$OLLAMA_MODEL
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=$KEYS_DIR
LOG_LEVEL=info
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
EOF
  chmod 600 "$INSTALL_DIR/.env"
  log ".env written (no template found, used inline defaults)"
fi

# ── Provision keys ────────────────────────────────────────────────────────────
status "PHASE_2_KEY_PROVISION"
log "Provisioning SCGN signing keys…"
NODE_SCRIPT=$(find "$INSTALL_DIR" -name "provision-keys.mjs" 2>/dev/null | head -1 || echo "")
if [ -n "$NODE_SCRIPT" ]; then
  node "$NODE_SCRIPT" --keys-dir "$KEYS_DIR" >> "$LOG" 2>&1
else
  log "Using openssl for key provisioning (provision-keys.mjs not found in bundle)"
  openssl ecparam -name prime256v1 -genkey -noout -out "$KEYS_DIR/spiderclaw.key.pem" 2>>"$LOG"
  openssl ec -in "$KEYS_DIR/spiderclaw.key.pem" -pubout -out "$KEYS_DIR/spiderclaw.pub.pem" 2>>"$LOG"
  chmod 600 "$KEYS_DIR/spiderclaw.key.pem"
  cat > "$KEYS_DIR/genesis.json" <<EOF
{
  "schemaVersion": "SCGN-1.0",
  "invention": "GP-#563",
  "node": "$(hostname)",
  "provisionedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "keyAlgorithm": "ECDSA-P256"
}
EOF
fi
cat > "$KEYS_DIR/.env.keys" <<EOF
SPIDERCLAW_KEYS_DIR=$KEYS_DIR
SPIDERCLAW_SIGNING_KEY_PATH=$KEYS_DIR/spiderclaw.key.pem
SPIDERCLAW_PUBLIC_KEY_PATH=$KEYS_DIR/spiderclaw.pub.pem
SPIDERCLAW_GENESIS_PATH=$KEYS_DIR/genesis.json
EOF
chmod 600 "$KEYS_DIR/.env.keys"
log "SCGN-CR genesis bundle written"

# ── Create service user and install systemd unit ──────────────────────────────
if ! id "$SERVICE_USER" > /dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
fi
chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR" 2>/dev/null || true

if [ -f "$INSTALL_DIR/spiderclaw.service" ]; then
  install -m 644 "$INSTALL_DIR/spiderclaw.service" /etc/systemd/system/spiderclaw.service
else
  cat > /etc/systemd/system/spiderclaw.service <<EOF
[Unit]
Description=SpiderClaw™ Agentic AI — Guardian Posse Field Node
After=network-online.target ollama.service
Wants=network-online.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR/app
EnvironmentFile=$INSTALL_DIR/.env
EnvironmentFile=$KEYS_DIR/.env.keys
ExecStart=/usr/bin/node $INSTALL_DIR/app/dist/index.js
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=spiderclaw

[Install]
WantedBy=multi-user.target
EOF
fi

# ── Configure nginx ───────────────────────────────────────────────────────────
if [ -f "$INSTALL_DIR/spiderclaw-nginx.conf" ]; then
  log "Configuring nginx…"
  install -m 644 "$INSTALL_DIR/spiderclaw-nginx.conf" \
    /etc/nginx/sites-available/spiderclaw
  rm -f /etc/nginx/sites-enabled/default
  ln -sf /etc/nginx/sites-available/spiderclaw \
         /etc/nginx/sites-enabled/spiderclaw
  nginx -t >> "$LOG" 2>&1 && log "nginx config OK"
  systemctl enable nginx --now >> "$LOG" 2>&1 || true
  log "nginx enabled and started"
fi

systemctl daemon-reload
systemctl enable spiderclaw --now >> "$LOG" 2>&1 || true

# ── Mark first-boot complete ──────────────────────────────────────────────────
status "PHASE_4_LAUNCHED"
IP=$(hostname -I | awk '{print $1}')

HAS_WEB="false"
[ -d "$WEB_ROOT/guardian-qs" ] && HAS_WEB="true"

cat > "$STATUS_FILE" <<EOF
STATUS=READY
TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
NODE=$(hostname)
MODEL=$OLLAMA_MODEL
IP=$IP
API_PORT=8080
WEB_APPS=$HAS_WEB
GUARDIAN_QS=http://$IP/
GUARDIANPOSSE_GRID=http://$IP/guardianposse-grid/
NUCLEAR_TOOLS=http://$IP/nuclear/
VERIFIED_LEGAL_AI=http://$IP/verified-legal-ai/
FIELD_STATUS=http://$IP:8080/api/spiderclaw/field/status
EOF

log ""
log "════════════════════════════════════════════════════"
log " SpiderClaw™ READY"
log ""
if [ "$HAS_WEB" = "true" ]; then
log " Web apps:"
log "   Guardian Posse QS     → http://$IP/"
log "   Guardian Posse PCM^RTOS → http://$IP/guardianposse-grid/"
log "   Nuclear Tools         → http://$IP/nuclear/"
log "   Verified Legal AI     → http://$IP/verified-legal-ai/"
fi
log " API (field status)     → http://$IP:8080/api/spiderclaw/field/status"
log " Logs: journalctl -u spiderclaw -f"
log "════════════════════════════════════════════════════"

# Remove this service so it never runs again
systemctl disable spiderclaw-firstboot 2>/dev/null || true
rm -f /etc/systemd/system/spiderclaw-firstboot.service
systemctl daemon-reload
