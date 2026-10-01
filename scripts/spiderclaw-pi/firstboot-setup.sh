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

LOG="${SPIDERCLAW_FIRSTBOOT_LOG:-/var/log/spiderclaw-firstboot.log}"
STATUS_FILE="${SPIDERCLAW_FIRSTBOOT_STATUS_FILE:-/boot/firmware/spiderclaw-status.txt}"
BUNDLE_PATH="${SPIDERCLAW_BUNDLE_PATH:-/boot/firmware/spiderclaw-bundle.tar.gz}"
BUNDLE_MANIFEST="${SPIDERCLAW_BUNDLE_MANIFEST:-${BUNDLE_PATH%.tar.gz}.manifest.json}"
INSTALL_DIR="${SPIDERCLAW_INSTALL_DIR:-/opt/spiderclaw}"
KEYS_DIR="${SPIDERCLAW_KEYS_DIR:-/etc/spiderclaw/keys}"
STATE_DIR="${SPIDERCLAW_STATE_DIR:-/var/lib/spiderclaw}"
WEB_ROOT="${SPIDERCLAW_WEB_ROOT:-/var/www/spiderclaw}"
SERVICE_USER="${SPIDERCLAW_SERVICE_USER:-spiderclaw}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RECEIPT_DIR="${SPIDERCLAW_RECEIPT_DIR:-/var/lib/guardian-posse}"
INSTALLATION_RECEIPT="${SPIDERCLAW_RECEIPT_PATH:-$RECEIPT_DIR/installation-readiness.json}"
RECEIPT_TOOL="${SPIDERCLAW_RECEIPT_TOOL:-$SCRIPT_DIR/installation-receipt.mjs}"
READINESS_DB=false
READINESS_LOG=false
READINESS_API=false
READINESS_GOVRND=false
READINESS_JOURNAL=false
READINESS_WEB=false

exec > >(tee -a "$LOG") 2>&1

ts() { date '+%Y-%m-%d %H:%M:%S'; }
log()  { echo "[$(ts)] $*"; }
status() {
  echo "$*" > "$STATUS_FILE"
  echo "TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$STATUS_FILE"
  log "STATUS: $*"
}

extract_verified_bundle() {
  local checksum_file expected_sum actual_sum manifest_sum

  [ -f "$BUNDLE_PATH" ] && [ -f "$BUNDLE_MANIFEST" ] || {
    log "ERROR: verified bundle and manifest are required for first boot"
    status "PHASE_1_APP_DEPLOY_FAILED_EVIDENCE"
    exit 1
  }

  checksum_file="${BUNDLE_PATH}.sha256"
  [ -f "$checksum_file" ] || {
    log "ERROR: bundle SHA-256 evidence is required for first boot"
    status "PHASE_1_APP_DEPLOY_FAILED_EVIDENCE"
    exit 1
  }

  expected_sum="$(tr -d '[:space:]' < "$checksum_file")"
  actual_sum="$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')"
  manifest_sum="$(sed -n 's/.*"sha256"[[:space:]]*:[[:space:]]*"\([a-fA-F0-9]\{64\}\)".*/\1/p' "$BUNDLE_MANIFEST" | head -n1)"
  if ! [[ "$expected_sum" =~ ^[a-fA-F0-9]{64}$ ]] ||
     [ "$expected_sum" != "$actual_sum" ] || [ "$manifest_sum" != "$actual_sum" ] ||
     ! grep -Eq '"schema"[[:space:]]*:[[:space:]]*"spiderclaw\.bundle-manifest\.v1"' "$BUNDLE_MANIFEST" ||
     ! grep -Eq '"architectureTarget"[[:space:]]*:[[:space:]]*"linux/arm64"' "$BUNDLE_MANIFEST"; then
    log "ERROR: bundle evidence does not authenticate local bytes"
    status "PHASE_1_APP_DEPLOY_FAILED_EVIDENCE"
    exit 1
  fi

  tar -tzf "$BUNDLE_PATH" >/dev/null &&
    ! tar -tzf "$BUNDLE_PATH" | grep -Eq '(^|/)\.\.(/|$)|^/' ||
    { log "ERROR: malformed or unsafe bundle archive"; status "PHASE_1_APP_DEPLOY_FAILED_ARCHIVE"; exit 1; }

  mkdir -p "$INSTALL_DIR"
  tar -xzf "$BUNDLE_PATH" -C "$INSTALL_DIR"
  [ -f "$INSTALL_DIR/installer/provision-db.sql" ] || {
    log "ERROR: verified bundle is missing installer/provision-db.sql"
    status "PHASE_1_APP_DEPLOY_FAILED_SCHEMA"
    exit 1
  }
  install -m 600 "$BUNDLE_MANIFEST" "$KEYS_DIR/bundle-manifest.json"
  log "Bundle SHA-256 and ARM64 manifest verified; extracted to $INSTALL_DIR"
}

log "════════════════════════════════════════════════════"
log " SpiderClaw™ First-Boot Setup — GP-#560–#563"
log "════════════════════════════════════════════════════"

# First boot is never an update. A retry after key creation needs operator
# recovery, not a new identity or a regenerated governance secret.
for _identity_file in spiderclaw.key.pem spiderclaw.pub.pem genesis.json \
  governance.key.hex .env.keys; do
  if [ -e "$KEYS_DIR/$_identity_file" ] || [ -L "$KEYS_DIR/$_identity_file" ]; then
    status "NOT_READY_EXISTING_IDENTITY"
    log "ERROR: SpiderClaw identity already exists; refusing automatic reprovisioning"
    exit 1
  fi
done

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

# Extract before database provisioning: the verified installer helper contains
# the schema bootstrap that establishes the governance event store.
extract_verified_bundle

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

# Apply the schema bootstrap from the self-contained installer helpers.
# A missing helper is a failed installation, not a reason to defer schema
# creation until the API starts: governance readiness must be explicit.
SCHEMA_SQL="$INSTALL_DIR/installer/provision-db.sql"
if [ ! -f "$SCHEMA_SQL" ]; then
  log "ERROR: provision-db.sql missing from verified installer helpers"
  status "PHASE_2_DB_FAILED_SCHEMA"
  exit 1
fi
PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" \
  -f "$SCHEMA_SQL" >> "$LOG" 2>&1
log "Schema applied from installer/provision-db.sql"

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

# ── Deploy web apps from the verified bundle ───────────────────────────────────
status "PHASE_3_APP_DEPLOY"
# ── Deploy web apps (if included in bundle) ─────────────────────────────────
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
  log "No web/ directory in verified bundle — API-only deployment"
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
SPIDERCLAW_STATE_DIR=/var/lib/spiderclaw
LOG_LEVEL=info
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
EOF
  chmod 600 "$INSTALL_DIR/.env"
  log ".env written (no template found, used inline defaults)"
fi
if grep -q '^SPIDERCLAW_STATE_DIR=' "$INSTALL_DIR/.env" 2>/dev/null; then
  sed -i "s|^SPIDERCLAW_STATE_DIR=.*|SPIDERCLAW_STATE_DIR=$STATE_DIR|" "$INSTALL_DIR/.env"
else
  printf 'SPIDERCLAW_STATE_DIR=%s\n' "$STATE_DIR" >> "$INSTALL_DIR/.env"
fi

API_PORT="$(sed -n 's/^PORT=//p' "$INSTALL_DIR/.env" | head -n1 || true)"
[[ "$API_PORT" =~ ^[0-9]+$ ]] || API_PORT=8080

# ── Provision keys ────────────────────────────────────────────────────────────
status "PHASE_2_KEY_PROVISION"
log "Provisioning SCGN signing keys…"
NODE_SCRIPT=$(find "$INSTALL_DIR" -name "provision-keys.mjs" 2>/dev/null | head -1 || echo "")
[ -f "$NODE_SCRIPT" ] || {
  status "NOT_READY_KEY_PROVISIONER_MISSING"
  log "ERROR: verified key provisioner is missing; refusing incomplete identity"
  exit 1
}
node "$NODE_SCRIPT" --keys-dir "$KEYS_DIR" >> "$LOG" 2>&1
log "SCGN-CR genesis bundle written"

# ── Create service user and install systemd unit ──────────────────────────────
if ! id "$SERVICE_USER" > /dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
fi
chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_DIR" 2>/dev/null || true
[ ! -L "$STATE_DIR" ] || {
  status "NOT_READY_GOVERNANCE_STATE_SYMLINK"
  log "ERROR: SpiderClaw governance state directory is a symlink; refusing to use it"
  exit 1
}
if [ -e "$STATE_DIR" ]; then
  [ -d "$STATE_DIR" ] &&
    [ "$(stat -c '%U:%G' "$STATE_DIR" 2>/dev/null)" = "$SERVICE_USER:$SERVICE_USER" ] || {
      status "NOT_READY_GOVERNANCE_STATE_OWNERSHIP"
      log "ERROR: existing SpiderClaw governance state has unexpected type or ownership; preserve it and recover explicitly"
      exit 1
    }
  chmod 700 "$STATE_DIR"
else
  install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 "$STATE_DIR"
fi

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

# ── Governance logging installation gate ───────────────────────────────────────
phase7_governance_gate() {
  local db_ready log_ready health field journal web_ready web_gate_ready receipt attempt surface
  local max_attempts=30
  status "PHASE_4_GOVERNANCE_GATE"
  for attempt in $(seq 1 "$max_attempts"); do
    db_ready=false; log_ready=false; health=false; field=false; journal=false; web_ready=false; web_gate_ready=false
    if PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" \
      -tAc 'SELECT 1' | grep -qx 1; then db_ready=true; fi
    if curl -fsS --connect-timeout 5 \
      "http://127.0.0.1:${API_PORT}/api/log-agg/install-readiness" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.ok&&body.checks?.eventStore&&body.checks?.writeOnceArchive?0:1)}catch{process.exit(1)}})'; then log_ready=true; fi
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${API_PORT}/health" >/dev/null; then health=true; fi
    if curl -fsS --connect-timeout 5 "http://127.0.0.1:${API_PORT}/api/spiderclaw/field/status" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.ok===true&&body.keys?.provisioned===true?0:1)}catch{process.exit(1)}})'; then field=true; fi
    if curl -fsS --connect-timeout 5 \
      "http://127.0.0.1:${API_PORT}/api/spiderclaw/governance/journal/verify" |
      node -e 'let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{const body=JSON.parse(raw);process.exit(body.valid===true?0:1)}catch{process.exit(1)}})'; then journal=true; fi
    if [ ! -d "$INSTALL_DIR/web" ]; then
      # The API-only bundle has no GUI surface. Preserve that fact in the
      # receipt while allowing the explicitly optional GUI gate to pass.
      web_gate_ready=true
    else
      web_ready=true
      for surface in / /guardianposse-grid/ /nuclear/ /verified-legal-ai/; do
        curl -fsS --connect-timeout 5 "http://127.0.0.1${surface}" >/dev/null || {
          web_ready=false
          break
        }
      done
      web_gate_ready="$web_ready"
    fi
    [ "$db_ready" = true ] && [ "$log_ready" = true ] &&
      [ "$health" = true ] && [ "$field" = true ] && [ "$journal" = true ] &&
      [ "$web_gate_ready" = true ] && break
    [ "$attempt" -lt "$max_attempts" ] && log "Waiting for governed API readiness (attempt ${attempt}/${max_attempts})…"
    sleep 2
  done

  if [ "$db_ready" != true ] || [ "$log_ready" != true ] ||
     [ "$health" != true ] || [ "$field" != true ] || [ "$journal" != true ] ||
     [ "$web_gate_ready" != true ]; then
    log "ERROR: governance logging gate failed after ${max_attempts} attempts (database=$db_ready logAggregation=$log_ready apiHealth=$health fieldStatus=$field governanceJournal=$journal webSurfaces=$web_ready)"
    status "PHASE_4_GOVERNANCE_GATE_FAILED"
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

  receipt="$KEYS_DIR/install-verification-receipt.json"
  cat > "$receipt" <<EOF
{"schema":"spiderclaw.install-verification.v1","verifiedAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","bundleSha256":"$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')","manifest":"$(basename "$BUNDLE_MANIFEST")","architecture":"$(uname -m)","databaseAccessible":true,"logAggregationReady":true,"apiHealth":true,"fieldStatus":true,"governanceJournalValid":$READINESS_JOURNAL,"localRuntime":"$READINESS_LOCAL_RUNTIME","governedAgentAction":"NOT_READY: no operator-authorized action was executed during installation","receiptBridge":"NOT_READY: no owner-bound receipt relay was configured or acknowledged","effectiveEnforcement":"NOT_MEASURED","attestation":"local installation verification only; not an independent certification"}
EOF
  chmod 600 "$receipt"
  log "Local runtime gates passed; governed installation acceptance remains NOT_READY pending signed action and owner-bound receipt evidence"
}

phase7_governance_gate

# The verified bundle carries the same dependency-free receipt tool used by all
# other installers.  During source-tree tests, fall back to scripts/offline.
if [ -f "$INSTALL_DIR/installer/installation-receipt.mjs" ]; then
  RECEIPT_TOOL="$INSTALL_DIR/installer/installation-receipt.mjs"
elif [ ! -f "$RECEIPT_TOOL" ] && [ -f "$SCRIPT_DIR/../offline/installation-receipt.mjs" ]; then
  RECEIPT_TOOL="$SCRIPT_DIR/../offline/installation-receipt.mjs"
fi
[ -f "$RECEIPT_TOOL" ] || {
  log "ERROR: common installation receipt tool is missing"
  status "PHASE_4_RECEIPT_FAILED"
  exit 21
}

WEB_REQUIRED="false"
[ -d "$INSTALL_DIR/web" ] && WEB_REQUIRED="true"
RECEIPT_CONFIG="$(mktemp /tmp/spiderclaw-firstboot-receipt.XXXXXX.json)"
cat > "$RECEIPT_CONFIG" <<EOF
{
  "installer":"spiderclaw-pi-firstboot",
  "releaseVersion":"$(node -e 'try{const m=require(process.argv[1]);process.stdout.write(String(m.version||"unknown"))}catch{process.stdout.write("unknown")}' "$BUNDLE_MANIFEST")",
  "bundleDigest":"sha256:$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')",
  "targetArchitecture":"linux/arm64",
  "componentVersions":{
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
    "api":{"required":true,"ready":${READINESS_API},"detail":"SpiderClaw API health endpoint.","endpoint":"http://127.0.0.1:${API_PORT}/health"},
    "postgresql":{"required":true,"ready":${READINESS_DB},"detail":"SpiderClaw database SELECT 1."},
    "nucleusEncoder":{"required":false,"ready":false,"detail":"Nucleus field servers are not part of this SpiderClaw-only image."},
    "nucleusDecoder":{"required":false,"ready":false,"detail":"Nucleus field servers are not part of this SpiderClaw-only image."},
    "ollama":{"required":true,"ready":true,"detail":"Ollama completed startup and accepted the model pull."},
    "model":{"required":true,"ready":true,"detail":"Offline model ${OLLAMA_MODEL} is available."},
    "govRnd":{"required":true,"ready":${READINESS_GOVRND},"detail":"Governed installation acceptance is NOT_READY: no signed operator-authorized action was executed and no owner-bound receipt relay acknowledgement was verified. Local runtime availability is reported separately."},
    "auditStorage":{"required":true,"ready":${READINESS_LOG},"detail":"Governance event store and write-once archive."},
    "webSurfaces":{"required":${WEB_REQUIRED},"ready":${READINESS_WEB},"detail":"Every required bundled web surface responded through nginx."}
  }
}
EOF
mkdir -p -m 700 "$RECEIPT_DIR"
if ! node "$RECEIPT_TOOL" write --config "$RECEIPT_CONFIG" --output "$INSTALLATION_RECEIPT" >/dev/null; then
  rm -f "$RECEIPT_CONFIG"
  log "ERROR: common installation readiness receipt could not be written"
  status "PHASE_4_RECEIPT_FAILED"
  exit 21
fi
rm -f "$RECEIPT_CONFIG"
set +e
node "$RECEIPT_TOOL" verify --file "$INSTALLATION_RECEIPT" \
  --expected-architecture linux/arm64 >/dev/null
RECEIPT_VERIFY_RC=$?
set -e
if [ "$RECEIPT_VERIFY_RC" -eq 2 ]; then
  log "ERROR: installation is NOT_READY; see $INSTALLATION_RECEIPT"
  status "PHASE_4_NOT_READY"
  exit 20
elif [ "$RECEIPT_VERIFY_RC" -ne 0 ]; then
  log "ERROR: common installation readiness receipt verification failed"
  status "PHASE_4_RECEIPT_FAILED"
  exit 21
fi
log "Common installation readiness receipt written: $INSTALLATION_RECEIPT"

# ── Mark first-boot complete ──────────────────────────────────────────────────
status "PHASE_4_LAUNCHED"
DEFAULT_IFACE="$(ip -4 route show default 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1); exit}}' || true)"
IP=""
if [ -n "$DEFAULT_IFACE" ]; then
  IP="$(ip -o -4 addr show dev "$DEFAULT_IFACE" scope global 2>/dev/null |
    awk '{split($4,a,"/"); print a[1]; exit}' || true)"
fi
if [ -z "$IP" ]; then
  IP="$(hostname -I | tr ' ' '\n' | grep -Ev '^(127\.|169\.254\.|$)' | head -1)"
fi
ADVERTISED_HOST="${GP_ADVERTISE_HOST:-$IP}"

cat > "$STATUS_FILE" <<EOF
STATUS=READY
TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
NODE=$(hostname)
MODEL=$OLLAMA_MODEL
IP=$IP
API_PORT=8080
WEB_APPS=$WEB_REQUIRED
GUARDIAN_QS=http://$ADVERTISED_HOST/
GUARDIANPOSSE_GRID=http://$ADVERTISED_HOST/guardianposse-grid/
NUCLEAR_TOOLS=http://$ADVERTISED_HOST/nuclear/
VERIFIED_LEGAL_AI=http://$ADVERTISED_HOST/verified-legal-ai/
FIELD_STATUS=http://$ADVERTISED_HOST:8080/api/spiderclaw/field/status
EOF

log ""
log "════════════════════════════════════════════════════"
log " SpiderClaw™ READY"
log ""
if [ "$WEB_REQUIRED" = "true" ]; then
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
