#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ First-Boot Setup
#  This script runs ONCE on the Pi's first boot, triggered by the systemd
#  unit injected by prep-sdcard.sh.
#
#  It does everything: installs Node, Ollama, pulls the model, provisions
#  keys, deploys the app bundle, and starts the SpiderClaw service.
#
#  All output is logged to /var/log/spiderclaw-firstboot.log
#  A status file is written to /boot/firmware/spiderclaw-ready.txt when done.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

LOG="/var/log/spiderclaw-firstboot.log"
STATUS_FILE="/boot/firmware/spiderclaw-status.txt"
BUNDLE_PATH="/boot/firmware/spiderclaw-bundle.tar.gz"
INSTALL_DIR="/opt/spiderclaw"
KEYS_DIR="/etc/spiderclaw/keys"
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

# ── Install Ollama ────────────────────────────────────────────────────────────
log "Installing Ollama…"
if ! command -v ollama > /dev/null 2>&1; then
  curl -fsSL https://ollama.ai/install.sh | sh >> "$LOG" 2>&1
  log "Ollama installed"
else
  log "Ollama already present"
fi

systemctl enable ollama --now >> "$LOG" 2>&1 || true
# Give Ollama a moment to start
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
  mkdir -p "$INSTALL_DIR"
  tar -xzf "$BUNDLE_PATH" -C "$INSTALL_DIR"
  log "Bundle extracted to $INSTALL_DIR"
else
  log "No bundle found at $BUNDLE_PATH — app will need to be deployed separately"
fi

# Write .env from template, substituting the selected model
if [ -f "$INSTALL_DIR/app/.env.template" ]; then
  sed "s/__MODEL__/$OLLAMA_MODEL/g" "$INSTALL_DIR/app/.env.template" > "$INSTALL_DIR/app/.env"
  chmod 600 "$INSTALL_DIR/app/.env"
  log ".env written with model=$OLLAMA_MODEL"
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
EOF
  chmod 600 "$INSTALL_DIR/.env"
fi

# ── Provision keys ────────────────────────────────────────────────────────────
status "PHASE_2_KEY_PROVISION"
log "Provisioning SCGN signing keys…"
NODE_SCRIPT=$(find "$INSTALL_DIR" -name "provision-keys.mjs" 2>/dev/null | head -1 || echo "")
if [ -n "$NODE_SCRIPT" ]; then
  node "$NODE_SCRIPT" --keys-dir "$KEYS_DIR" >> "$LOG" 2>&1
else
  # Inline minimal key provisioning using openssl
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

# Use the bundled service file or generate one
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

systemctl daemon-reload
systemctl enable spiderclaw --now >> "$LOG" 2>&1 || true

# ── Mark first-boot complete ──────────────────────────────────────────────────
status "PHASE_4_LAUNCHED"
IP=$(hostname -I | awk '{print $1}')
cat > "$STATUS_FILE" <<EOF
STATUS=READY
TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
NODE=$(hostname)
MODEL=$OLLAMA_MODEL
IP=$IP
PORT=8080
FIELD_STATUS=http://$IP:8080/api/spiderclaw/field/status
EOF

log ""
log "════════════════════════════════════════════════════"
log " SpiderClaw™ READY"
log " Field status: http://$IP:8080/api/spiderclaw/field/status"
log " Logs:         journalctl -u spiderclaw -f"
log "════════════════════════════════════════════════════"

# Remove this service so it never runs again
systemctl disable spiderclaw-firstboot 2>/dev/null || true
rm -f /etc/systemd/system/spiderclaw-firstboot.service
systemctl daemon-reload
