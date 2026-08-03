/**
 * KOJIE HUB — Personal Command Center
 * Super-admin tier gated to James "Kojie" Collins' three email addresses.
 *
 * Routes:
 *   GET  /api/kojie/identity           — verify email tier, return alias receipt
 *   GET  /api/kojie/status             — live health of Nucleus, Relay, SpiderClaw, PCM
 *   GET  /api/kojie/pi/script          — ?target=pi1|pi2  → shell install script
 *   POST /api/kojie/notify/test        — send test message via Resend + Gmail log
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { pool } from "@workspace/db";
import { requireAuth } from "../middleware/security.js";

const __dirnameHub = path.dirname(fileURLToPath(import.meta.url));

const router = Router();

// ── Allowlist ──────────────────────────────────────────────────────────────────
const KOJIE_EMAILS = new Set([
  "cpweaeo@gmail.com",
  "kojie@kojie.works",
  "kojie@guardianposse.com",
]);

function isKojie(email: string | undefined): boolean {
  return Boolean(email && KOJIE_EMAILS.has(email.toLowerCase().trim()));
}

function hmac(payload: string): string {
  const secret = process.env.AUDIT_HMAC_SECRET ?? "gp-kojie-hub-dev";
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function hex4(): string {
  return crypto.randomBytes(4).toString("hex");
}

// ── GET /api/kojie/identity ────────────────────────────────────────────────────
// Read route — accepts legacy x-kojie-email header/query so Pi scripts can call
// this without a full JWT.  Write routes use requireAuth + verifiedKojieEmail.
router.get("/kojie/identity", (req: Request, res: Response) => {
  const email = verifiedKojieEmail(req, res);

  if (!email) {
    // verifiedKojieEmail already sent 403
    return;
  }

  const ts = new Date().toISOString();
  const id = `kojie-${hex4()}`;

  res.json({
    ok: true,
    authorized: true,
    alias: "kojie",
    tier: "super-admin",
    email,
    identityId: id,
    receipt: {
      type: "KOJIE-ID-CR",
      id,
      alias: "kojie",
      tier: "super-admin",
      emailHash: crypto.createHash("sha256").update(email).digest("hex"),
      ts,
      hmac: hmac(`KOJIE-ID-CR:${id}:super-admin:${ts}`),
    },
  });
});

// ── GET /api/kojie/status ──────────────────────────────────────────────────────
router.get("/kojie/status", async (req: Request, res: Response) => {
  const localPort = process.env.PORT ?? "8080";
  const base = `http://localhost:${localPort}`;
  const ts = new Date().toISOString();

  async function probe(
    url: string,
    label: string
  ): Promise<{ label: string; ok: boolean; latencyMs: number; data?: unknown; error?: string }> {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      const data = r.ok ? await r.json().catch(() => null) : null;
      return { label, ok: r.ok, latencyMs: Date.now() - t0, data };
    } catch (err) {
      return {
        label,
        ok: false,
        latencyMs: Date.now() - t0,
        error: err instanceof Error ? err.message : "unreachable",
      };
    }
  }

  const [nucleus, relay, spiderclaw, authentiaad] = await Promise.all([
    probe(`${base}/api/nucleus/status`, "Nucleus PCM^RTOS"),
    probe(`${base}/api/relay/status`, "GP Relay"),
    probe(`${base}/api/spiderclaw/health`, "SpiderClaw"),
    probe(`${base}/api/authentia/status`, "AuthentiAAD Bridge"),
  ]);

  const systems = [nucleus, relay, spiderclaw, authentiaad];
  const allOk = systems.every((s) => s.ok);
  const upCount = systems.filter((s) => s.ok).length;

  res.json({
    ok: allOk,
    upCount,
    total: systems.length,
    systems,
    ts,
    receipt: {
      type: "KOJIE-STATUS-CR",
      upCount,
      total: systems.length,
      ts,
      hmac: hmac(`KOJIE-STATUS-CR:${upCount}:${systems.length}:${ts}`),
    },
  });
});

// ── GET /api/kojie/pi/script ───────────────────────────────────────────────────
router.get("/kojie/pi/script", (req: Request, res: Response) => {
  const target = String(req.query.target ?? "pi1").toLowerCase();
  const allowed = ["nuclear-dnd", "doe-facility", "ot-security", "arcs-certification", "medical-device", "drone-c2"];
  if (!allowed.includes(target)) {
    res.status(400).json({ ok: false, error: "target must be one of: " + allowed.join(", ") });
    return;
  }

  // Derive the public base from the request so scripts work in both dev and prod
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const gpBase = `${proto}://${host}`;

    const isPentestTarget = ["pentest-pi", "pentest-linux", "pentest-mac", "mac-wifi-defense"].includes(target);
    const apiKey = isPentestTarget
      ? (process.env.PENTEST_API_KEY ?? "")
      : (process.env.KOJIE_API_KEY ?? "");
    let domainScript = "";
  const discoveryPort = "4445";

  // ── PI1 = Full Hub Installer (Ollama + PostgreSQL + SpiderClaw + Nucleus + nginx) ──
  if (target === "pi1") {
    const kojieKey = process.env.KOJIE_API_KEY ?? "";
    const pi1Script = `#!/usr/bin/env bash
# ================================================================
#  Guardian Posse(tm)  Pi1 -- Full Sovereign Hub Installer  v2
#  PCM^RTOS . Nucleus . SpiderClaw . Ollama
#
#  Phases:
#   1  Hardware detection + RAM-based model selection
#   2  System packages
#   3  Node.js 20 LTS
#   4  PostgreSQL
#   5  Ollama (local AI, no cloud)
#   6  Download + verify pre-built GP bundle (retry loop)
#   7  Write .env.offline + hardware binding token
#   8  nginx (Guardian QS on port 80)
#   9  Systemd services (api-server + nucleus-encoder)
#  10  FAM-PMN mesh hub (Pi1 receives telemetry from Pi2)
#
#  Usage:
#    curl -fsSL "<hub-url>/api/kojie/pi/script?target=pi1" | sudo bash
# ================================================================
set -euo pipefail

RED='\\033[0;31m' GRN='\\033[0;32m' YEL='\\033[1;33m'
CYN='\\033[0;36m' BLD='\\033[1m'    RST='\\033[0m'
ok()   { echo -e "\${GRN}  ok  \$*\${RST}"; }
warn() { echo -e "\${YEL}  WARN \$*\${RST}"; }
die()  { echo -e "\${RED}  FAIL \$*\${RST}" >&2; exit 1; }
step() { echo ""; echo -e "\${CYN}\${BLD}>>> \$*\${RST}"; }

[ "\$(id -u)" -eq 0 ] || die "Must run as root -- prefix with: sudo bash"

# ---- configuration ----------------------------------------------------------
INSTALL_DIR="/opt/guardian-posse"
GP_BUNDLE_URL="${gpBase}/api/kojie/pi/dist-bundle"
KOJIE_API_KEY="${kojieKey}"
DB_NAME="guardian_posse_local"
DB_USER="gp_user"
DB_PASS="\$(openssl rand -hex 16)"
GP_PORT="8080"
NODE_LABEL="KOJIE-Pi1-Hub"
BUNDLE_TMP="/tmp/gp-bundle-\$\$.tar.gz"
BUNDLE_FINAL="/tmp/gp-bundle.tar.gz"

echo ""
echo "  Guardian Posse(tm) Pi1 Full Hub Installer v2"
echo "  PCM^RTOS . Nucleus . SpiderClaw . Ollama"
echo "  Bundle URL: \$GP_BUNDLE_URL"
echo ""

# ---- phase 1: hardware ------------------------------------------------------
step "Phase 1 -- Hardware detection"
ARCH="\$(uname -m)"
TOTAL_RAM_MB="\$(awk '/MemTotal/{printf "%d", \$2/1024}' /proc/meminfo)"
PI_MODEL="\$(grep -m1 '^Model' /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo unknown)"
echo "  Board : \$PI_MODEL"
echo "  Arch  : \$ARCH"
echo "  RAM   : \${TOTAL_RAM_MB} MB"

if   [ "\$TOTAL_RAM_MB" -ge 7500 ]; then OLLAMA_MODEL="llama3.1:8b";   ok "8 GB RAM -> llama3.1:8b"
elif [ "\$TOTAL_RAM_MB" -ge 3500 ]; then OLLAMA_MODEL="llama3.2:3b";   ok "4 GB RAM -> llama3.2:3b"
else                                     OLLAMA_MODEL="tinyllama:1.1b"; warn "< 4 GB RAM -> tinyllama:1.1b"
fi

# ---- phase 2: system packages -----------------------------------------------
step "Phase 2 -- System packages"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \\
  curl wget git jq openssl ca-certificates gnupg \\
  build-essential python3 nginx netcat-openbsd
ok "System packages installed"

# ---- phase 3: node.js 20 lts ------------------------------------------------
step "Phase 3 -- Node.js 20 LTS"
NODE_OK=false
if command -v node >/dev/null 2>&1; then
  NMAJ="\$(node -e 'process.stdout.write(process.versions.node.split(".")[0])' 2>/dev/null || echo 0)"
  if [ "\$NMAJ" -ge 20 ] 2>/dev/null; then
    ok "Node.js \$(node -v) already present"
    NODE_OK=true
  else
    warn "Node.js \$(node -v) too old -- upgrading"
  fi
fi
if [ "\$NODE_OK" = "false" ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - 2>&1 | grep -E '(error|Error|WARN)' || true
  DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs 2>&1 | tail -3
fi
node -e 'process.exit(0)' || die "Node.js installed but not functional"
NMAJ="\$(node -e 'process.stdout.write(process.versions.node.split(".")[0])')"
[ "\$NMAJ" -ge 20 ] || die "Node.js v\$NMAJ found but v20+ required"
ok "Node.js \$(node -v) confirmed"

# ---- phase 4: postgresql ----------------------------------------------------
step "Phase 4 -- PostgreSQL"
if ! command -v psql >/dev/null 2>&1; then
  PG_PKG="postgresql"
  apt-cache show postgresql-15 >/dev/null 2>&1 && PG_PKG="postgresql-15"
  DEBIAN_FRONTEND=noninteractive apt-get install -y "\$PG_PKG" postgresql-client
fi
ok "PostgreSQL: \$(psql --version | head -1)"
systemctl enable postgresql --now 2>/dev/null || true
sleep 2
runuser -u postgres -- psql -tc "SELECT 1 FROM pg_roles WHERE rolname='\${DB_USER}'" | grep -q 1 || \
  runuser -u postgres -- psql -c "CREATE USER \${DB_USER} WITH PASSWORD '\${DB_PASS}';"
runuser -u postgres -- psql -c "ALTER USER \${DB_USER} WITH PASSWORD '\${DB_PASS}';"
runuser -u postgres -- psql -tc "SELECT 1 FROM pg_database WHERE datname='\${DB_NAME}'" | grep -q 1 || \
  runuser -u postgres -- psql -c "CREATE DATABASE \${DB_NAME} OWNER \${DB_USER};"
ok "Database \${DB_NAME} ready"

# ---- phase 5: ollama --------------------------------------------------------
step "Phase 5 -- Ollama (local AI)"
if ! command -v ollama >/dev/null 2>&1; then
  curl -fsSL https://ollama.ai/install.sh | sh
fi
ok "Ollama: \$(ollama --version 2>&1 | head -1)"
systemctl enable ollama --now 2>/dev/null || true
sleep 3
step "Phase 5b -- Pulling \$OLLAMA_MODEL (~2-5 GB, may take several minutes)"
ollama pull "\$OLLAMA_MODEL"
ok "Model \$OLLAMA_MODEL ready"

# ---- phase 6: download pre-built gp bundle ----------------------------------
step "Phase 6 -- Download pre-built GP bundle"
mkdir -p "\$INSTALL_DIR"
echo "  URL  : \$GP_BUNDLE_URL"
echo "  File : \$BUNDLE_FINAL"

# Retry up to 5 times with progressive backoff.
# Downloads headers + body separately so we can detect server-side errors
# (HTML responses from load balancer, auth errors) immediately without
# wasting retry attempts on responses that will never be a gzip tarball.
MAX_TRIES=5
ATTEMPT=0
BUNDLE_OK=false
WAIT_SECS=15

while [ "\$ATTEMPT" -lt "\$MAX_TRIES" ]; do
  ATTEMPT=\$(( ATTEMPT + 1 ))
  if [ "\$ATTEMPT" -gt 1 ]; then
    warn "Retry \$ATTEMPT/\$MAX_TRIES in \${WAIT_SECS}s..."
    sleep "\$WAIT_SECS"
    WAIT_SECS=\$(( WAIT_SECS + 15 ))   # 15 → 30 → 45 → 60 s
  fi

  rm -f "\$BUNDLE_TMP" /tmp/gp-bundle-hdr.txt /tmp/gp-curl-err.txt
  CURL_EXIT=0

  # --dump-header captures response headers to a separate file so we can
  # inspect content-type before trusting the body.
  curl -LS \
    --connect-timeout 30 \
    --max-time 600 \
    --dump-header /tmp/gp-bundle-hdr.txt \
    -H "x-api-key: \$KOJIE_API_KEY" \
    -o "\$BUNDLE_TMP" \
    "\$GP_BUNDLE_URL" \
    2>/tmp/gp-curl-err.txt || CURL_EXIT=\$?

  # ── Check HTTP status from header dump ───────────────────────────────────
  HTTP_STATUS="\$(grep -i '^HTTP/' /tmp/gp-bundle-hdr.txt 2>/dev/null | tail -1 | awk '{print \$2}')"
  if [ -n "\$HTTP_STATUS" ] && [ "\$HTTP_STATUS" -ge 400 ] 2>/dev/null; then
    warn "Attempt \$ATTEMPT: server returned HTTP \$HTTP_STATUS"
    rm -f "\$BUNDLE_TMP"
    continue
  fi

  # ── Bail immediately on HTML response (load-balancer error page) ─────────
  CONTENT_TYPE="\$(grep -i '^content-type:' /tmp/gp-bundle-hdr.txt 2>/dev/null | tail -1)"
  if echo "\$CONTENT_TYPE" | grep -qi 'text/html'; then
    SNIPPET="\$(head -c 120 "\$BUNDLE_TMP" 2>/dev/null | strings | head -3 | tr '\\n' ' ')"
    warn "Attempt \$ATTEMPT: server returned HTML instead of bundle (content-type: \$CONTENT_TYPE)"
    warn "  Server may not be published yet or an older build is live."
    warn "  Snippet: \$SNIPPET"
    rm -f "\$BUNDLE_TMP"
    # HTML won't become a tarball — use full backoff but keep retrying
    # in case the server is mid-deploy and will serve the correct bundle soon.
    continue
  fi

  # ── curl transport error ─────────────────────────────────────────────────
  if [ "\$CURL_EXIT" -ne 0 ]; then
    CURL_ERR="\$(cat /tmp/gp-curl-err.txt 2>/dev/null | head -3 | tr '\\n' ' ')"
    warn "Attempt \$ATTEMPT: curl exit \$CURL_EXIT -- \$CURL_ERR"
    rm -f "\$BUNDLE_TMP"
    continue
  fi

  # ── Size floor: real bundle is ~23 MB compressed ─────────────────────────
  BYTES="\$(stat -c%s "\$BUNDLE_TMP" 2>/dev/null || stat -f%z "\$BUNDLE_TMP" 2>/dev/null || echo 0)"
  if [ "\$BYTES" -lt 5000000 ]; then
    warn "Attempt \$ATTEMPT: only \$BYTES bytes received -- expected > 5 MB"
    warn "  Content-Type was: \$CONTENT_TYPE"
    rm -f "\$BUNDLE_TMP"
    continue
  fi

  # ── gzip integrity ────────────────────────────────────────────────────────
  if ! gzip -t "\$BUNDLE_TMP" 2>/dev/null; then
    warn "Attempt \$ATTEMPT: gzip integrity check failed on \$BYTES-byte file"
    rm -f "\$BUNDLE_TMP"
    continue
  fi

  mv "\$BUNDLE_TMP" "\$BUNDLE_FINAL"
  BUNDLE_OK=true
  ok "Bundle verified -- \$BYTES bytes"
  break
done

if ! \$BUNDLE_OK; then
  echo ""
  echo "  Diagnostic — run this on your Pi to inspect the raw server response:"
  echo "  curl -I -H 'x-api-key: \$KOJIE_API_KEY' '\$GP_BUNDLE_URL'"
  echo ""
  die "Bundle download failed after \$MAX_TRIES attempts. Check the diagnostic above."
fi

# ---- phase 6b: extract ------------------------------------------------------
step "Phase 6b -- Extracting bundle"
tar xzf "\$BUNDLE_FINAL" -C "\$INSTALL_DIR" || die "Extraction failed -- re-run installer"
rm -f "\$BUNDLE_FINAL"
ok "Extracted to \$INSTALL_DIR"

# ---- phase 6c: npm install (arm64-native) ------------------------------------
step "Phase 6c -- npm install (arm64-native)"
cd "\$INSTALL_DIR/api-server"
npm install --omit=dev --no-audit --no-fund 2>&1 | tail -5
ok "npm install complete"

# ---- phase 7: env config + hw binding --------------------------------------
step "Phase 7 -- Writing .env.offline"
SESSION_SECRET_VAL="\$(openssl rand -hex 32)"
cat > "\$INSTALL_DIR/.env.offline" <<ENVEOF
NODE_ENV=production
PORT=\$GP_PORT
SESSION_SECRET=\$SESSION_SECRET_VAL
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=\$OLLAMA_MODEL
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
DATABASE_URL=postgresql://\${DB_USER}:\${DB_PASS}@127.0.0.1:5432/\${DB_NAME}
KOJIE_API_KEY=\$KOJIE_API_KEY
NODE_LABEL=\$NODE_LABEL
LOG_LEVEL=info
ENVEOF
chmod 600 "\$INSTALL_DIR/.env.offline"
ok ".env.offline written (mode 600)"

PI_SERIAL="\$(grep -m1 '^Serial' /proc/cpuinfo 2>/dev/null | awk '{print \$NF}' | tr '[:upper:]' '[:lower:]' || true)"
if [ -n "\$PI_SERIAL" ] && [ "\$PI_SERIAL" != "0000000000000000" ]; then
  HW_TOKEN="\$(echo -n "\$PI_SERIAL" | openssl dgst -sha256 -hmac "\$KOJIE_API_KEY" 2>/dev/null | awk '{print \$NF}')"
  echo "HW_BIND_TOKEN=\$HW_TOKEN" >> "\$INSTALL_DIR/.env.offline"
  ok "Hardware binding token written (serial ....\${PI_SERIAL: -8})"
  warn "Do NOT clone this SD card -- token is tied to this Pi serial"
else
  warn "Pi serial not found -- hardware binding skipped"
fi

export DATABASE_URL="postgresql://\${DB_USER}:\${DB_PASS}@127.0.0.1:5432/\${DB_NAME}"
node -e "
  const {Pool}=require('pg');
  new Pool({connectionString:process.env.DATABASE_URL})
    .query('SELECT 1')
    .then(()=>{console.log('  DB ping OK');process.exit(0);})
    .catch(e=>{console.error('  DB ping FAIL:',e.message);process.exit(1);});
" && ok "Database reachable" || warn "DB not responding -- check PostgreSQL"

# ---- phase 8: nginx ---------------------------------------------------------
step "Phase 8 -- nginx (port 80)"
WEB_ROOT="/var/www/guardian-posse"
mkdir -p "\$WEB_ROOT"
[ -d "\$INSTALL_DIR/web/guardian-qs" ]   && cp -r "\$INSTALL_DIR/web/guardian-qs"   "\$WEB_ROOT/" && ok "Guardian QS copied"
[ -d "\$INSTALL_DIR/web/atombeam-grid" ] && cp -r "\$INSTALL_DIR/web/atombeam-grid" "\$WEB_ROOT/" && ok "PCM^RTOS Grid copied"
chown -R www-data:www-data "\$WEB_ROOT" 2>/dev/null || true
PI1_IP="\$(hostname -I | awk '{print \$1}')"

cat > /etc/nginx/sites-available/guardian-posse <<NGINXEOF
server {
  listen 80 default_server;
  server_name _;
  location /guardian-qs/ {
    alias \$WEB_ROOT/guardian-qs/;
    try_files \\$uri \\$uri/ /guardian-qs/index.html;
  }
  location = / { return 301 /guardian-qs/; }
  location /atombeam-grid/ {
    alias \$WEB_ROOT/atombeam-grid/;
    try_files \\$uri \\$uri/ /atombeam-grid/index.html;
  }
  location /api-server/ {
    proxy_pass http://127.0.0.1:\$GP_PORT/;
    proxy_set_header Host \\$host;
    proxy_set_header X-Real-IP \\$remote_addr;
    proxy_read_timeout 300;
  }
}
NGINXEOF
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/guardian-posse /etc/nginx/sites-enabled/guardian-posse
nginx -t || die "nginx config test failed"
systemctl enable nginx
systemctl restart nginx
ok "nginx ready -> http://\$PI1_IP/"

# ---- phase 9: systemd services ----------------------------------------------
step "Phase 9 -- Systemd services"

cat > /etc/systemd/system/gp-api-server.service <<SVCEOF
[Unit]
Description=Guardian Posse API Server
After=network.target postgresql.service ollama.service
Requires=postgresql.service
[Service]
Type=simple
WorkingDirectory=\$INSTALL_DIR/api-server
EnvironmentFile=\$INSTALL_DIR/.env.offline
ExecStart=/usr/bin/node \$INSTALL_DIR/api-server/dist/index.mjs
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=gp-api-server
[Install]
WantedBy=multi-user.target
SVCEOF

cat > /etc/systemd/system/gp-nucleus-encoder.service <<SVCEOF
[Unit]
Description=Guardian Posse Nucleus Encoder (port 7340)
After=network.target
[Service]
Type=simple
WorkingDirectory=\$INSTALL_DIR
EnvironmentFile=\$INSTALL_DIR/.env.offline
ExecStart=/usr/bin/node \$INSTALL_DIR/.nucleus/encoder-server.js
Restart=on-failure
RestartSec=5
SyslogIdentifier=gp-nucleus-encoder
[Install]
WantedBy=multi-user.target
SVCEOF

systemctl daemon-reload
systemctl enable gp-api-server
systemctl enable gp-nucleus-encoder 2>/dev/null || true
systemctl start gp-api-server
sleep 2
systemctl is-active gp-api-server >/dev/null && ok "gp-api-server started" || warn "gp-api-server not yet active -- check: journalctl -u gp-api-server -n 30"

# ---- phase 10: fam-pmn mesh hub ---------------------------------------------
step "Phase 10 -- FAM-PMN mesh hub (UDP:4446)"
mkdir -p /opt/pi-cubed /etc/pi-cubed

cat > /etc/pi-cubed/hub.env <<HUBENV
NODE_ID=\$NODE_LABEL
API_BASE=http://127.0.0.1:\$GP_PORT
LISTEN_PORT=4446
HUBENV

cat > /opt/pi-cubed/mesh-hub.sh <<'HUBEOF'
#!/usr/bin/env bash
source /etc/pi-cubed/hub.env 2>/dev/null || true
API_BASE="\${API_BASE:-http://127.0.0.1:8080}"
LISTEN_PORT="\${LISTEN_PORT:-4446}"
NODE_ID="\${NODE_ID:-KOJIE-Pi1-Hub}"
echo "[\$(date -u +%H:%M:%SZ)] Mesh hub \$NODE_ID on UDP:\$LISTEN_PORT"
while true; do
  PKT=\$(timeout 30 nc -u -l -p "\$LISTEN_PORT" 2>/dev/null || echo "")
  [ -n "\$PKT" ] && curl -sf --connect-timeout 3 \
    -X POST "\$API_BASE/api/telemetry/ingest" \
    -H "Content-Type: application/json" \
    -d "\$PKT" >/dev/null 2>&1 || true
done
HUBEOF
chmod +x /opt/pi-cubed/mesh-hub.sh

cat > /etc/systemd/system/gp-mesh-hub.service <<SVCEOF
[Unit]
Description=Guardian Posse Pi1 Mesh Hub (FAM-PMN)
After=network.target gp-api-server.service
[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/hub.env
ExecStart=/usr/bin/bash /opt/pi-cubed/mesh-hub.sh
Restart=always
RestartSec=5
SyslogIdentifier=gp-mesh-hub
[Install]
WantedBy=multi-user.target
SVCEOF

systemctl daemon-reload
systemctl enable --now gp-mesh-hub
ok "Mesh hub active"

# ---- phase 11: ARCS™ self-certification (FAM-ARC GP-#1493–#1502) ------------
step "Phase 11 -- ARCS™ Automated Rapid Certification"
CERT_DIR="/var/lib/gp-arc"
CERTIFY_SCRIPT="/tmp/certify-pi-node.sh"
ARCS_SCORE=0
ARCS_SEAL="(not-run)"
ARCS_STATUS="SKIPPED"
ARCS_RECEIPT="(none)"

if curl -sf --connect-timeout 15 \\
    -H "x-api-key: \$KOJIE_API_KEY" \\
    -o "\$CERTIFY_SCRIPT" \\
    "${gpBase}/api/arc/certify-script" 2>/dev/null; then
  chmod +x "\$CERTIFY_SCRIPT"
  ok "ARCS certifier downloaded"
  # Run certifier — non-blocking so a low score never aborts the install
  bash "\$CERTIFY_SCRIPT" --hub-url="http://127.0.0.1:\$GP_PORT" --threshold=75 || true
  NODE_DATE="\$(hostname)-\$(date +%Y%m%d)"
  RECEIPT_FILE="\${CERT_DIR}/arcsd-cr-\${NODE_DATE}.json"
  if [ -f "\$RECEIPT_FILE" ]; then
    ARCS_SCORE="\$(jq -r '.assuranceScore // 0'  "\$RECEIPT_FILE" 2>/dev/null || echo 0)"
    ARCS_SEAL="\$(jq  -r '.arcamSeal    // ""'   "\$RECEIPT_FILE" 2>/dev/null || echo '')"
    ARCS_STATUS="\$(jq -r '.status       // "UNKNOWN"' "\$RECEIPT_FILE" 2>/dev/null || echo UNKNOWN)"
    ARCS_RECEIPT="\$RECEIPT_FILE"
    if [ "\$ARCS_SCORE" -lt 75 ] 2>/dev/null; then
      warn "ARCS score \${ARCS_SCORE}% < 75% threshold -- cert issued with WARNING (non-blocking)"
      warn "Receipt path: \$ARCS_RECEIPT"
    else
      ok "ARCS certified -- score \${ARCS_SCORE}%  seal: \${ARCS_SEAL}"
    fi
  else
    warn "ARCS receipt not found at \$CERT_DIR -- certifier ran but no receipt written"
  fi
else
  warn "ARCS certifier download failed (hub not reachable at install time) -- non-blocking"
  warn "Run manually after boot: curl -fsSL '${gpBase}/api/arc/certify-script' | sudo bash"
fi

# ---- summary ----------------------------------------------------------------
PI1_IP="\$(hostname -I | awk '{print \$1}')"
echo ""
echo "  Guardian Posse Pi1 -- Installation Complete"
echo "  Board    : \$PI_MODEL"
echo "  AI Model : \$OLLAMA_MODEL (offline)"
echo "  Web UI   : http://\$PI1_IP/"
echo "  API      : http://\$PI1_IP:\$GP_PORT/health"
echo "  Pi2 hub  : HUB_URL=http://\$PI1_IP:\$GP_PORT"
echo ""
echo "  ARCS™ Certification (FAM-ARC GP-#1493–#1502)"
echo "  Score    : \${ARCS_SCORE}%"
echo "  Seal     : \${ARCS_SEAL}"
echo "  Status   : \${ARCS_STATUS}"
echo "  Receipt  : \${ARCS_RECEIPT}"
echo ""
echo "  Logs:"
echo "    journalctl -u gp-api-server -f"
echo "    journalctl -u gp-mesh-hub   -f"
echo "    journalctl -u ollama        -f"
echo ""
`;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="gp-pi1-hub-install.sh"');
    res.send(pi1Script);
    return;
  }

  // ── PI2 = Lightweight Field Agent (feeds telemetry to PI1 hub) ──
  const nodeLabel   = "KOJIE-Pi2";
  const script = `#!/usr/bin/env bash
# ============================================================
#  KOJIE Pi2 — Field Agent / Telemetry Sender
#  Guardian Posse™ · FAM-PMN · GP-#1398–#1407
#
#  Role: reads sensors every 10s, signs with CRTA,
#        pushes telemetry to Pi1 hub on your LAN.
#
#  Set HUB_URL before running, or pass --hub-url=http://PI1-IP:8080
#  Usage:
#    HUB_URL=http://192.168.1.10:8080 bash install.sh
#    curl -fsSL "..." | HUB_URL=http://192.168.1.10:8080 bash
# ============================================================
set -euo pipefail

GRN='\\033[0;32m'; YEL='\\033[1;33m'; CYN='\\033[0;36m'; BLD='\\033[1m'; RST='\\033[0m'
ok()   { echo -e "\${GRN}  ✓ \$*\${RST}"; }
warn() { echo -e "\${YEL}  ⚠ \$*\${RST}"; }
step() { echo -e "\${CYN}\${BLD}▶ \$*\${RST}"; }

# Parse --hub-url arg
for arg in "$@"; do
  case "$arg" in --hub-url=*) HUB_URL="\${arg#--hub-url=}" ;; esac
done
HUB_URL="\${HUB_URL:-http://REPLACE-WITH-PI1-IP:8080}"
NODE_ID="${nodeLabel}-$(openssl rand -hex 3 2>/dev/null || echo 'field')"

echo ""
echo "  ╔══════════════════════════════════════════════╗"
echo "  ║  Guardian Posse™ — Pi2 Field Agent          ║"
echo "  ║  PCM^RTOS Telemetry · CRTA Receipt Chain    ║"
echo "  ╚══════════════════════════════════════════════╝"
echo ""
echo "  Node   : $NODE_ID"
echo "  Hub    : $HUB_URL"
echo ""
if echo "$HUB_URL" | grep -q "REPLACE"; then
  warn "HUB_URL not set! Edit /etc/pi-cubed/agent.env after install"
  warn "then: sudo systemctl restart pi-field-agent"
fi

# ── 1. System packages ────────────────────────────────────────
step "1 — System packages"
sudo apt-get update -qq
sudo apt-get install -y -qq curl jq openssl coreutils
ok "curl jq openssl ready"

# ── 2. Node signing key ───────────────────────────────────────
step "2 — Generating node signing key"
sudo mkdir -p /etc/pi-cubed
NODE_KEY="$(openssl rand -hex 32)"
printf '%s\\n' "$NODE_KEY" | sudo tee /etc/pi-cubed/node.key >/dev/null
sudo chmod 600 /etc/pi-cubed/node.key
ok "Signing key: /etc/pi-cubed/node.key"

# ── 3. Config ─────────────────────────────────────────────────
step "3 — Writing agent config"
sudo tee /etc/pi-cubed/agent.env >/dev/null <<ENV
NODE_ID=$NODE_ID
NODE_ROLE=field
UPSTREAM_URL=$HUB_URL
AGENT_PORT=8420
INTERVAL_SECONDS=10
LOG_LEVEL=info
ENV
ok "Config: /etc/pi-cubed/agent.env"

# ── 4. Field agent loop ───────────────────────────────────────
step "4 — Writing field agent (CRTA-signed telemetry loop)"
sudo mkdir -p /opt/pi-cubed
sudo tee /opt/pi-cubed/field-agent.sh >/dev/null <<'AGENTEOF'
#!/usr/bin/env bash
set -euo pipefail
source /etc/pi-cubed/agent.env
NODE_KEY="$(cat /etc/pi-cubed/node.key)"
EPOCH_SEQ=0
PREV_HASH="GENESIS"

crta_hash() { echo -n "\\\${NODE_ID}:\${1}:\${2}:\${3}" | openssl dgst -sha256 | awk '{print $2}'; }

read_sensors() {
  local cpu_temp="N/A"
  [ -f /sys/class/thermal/thermal_zone0/temp ] && \
    cpu_temp="$(awk '{printf "%.1f", $1/1000}' /sys/class/thermal/thermal_zone0/temp)"
  local mem_free mem_total disk_free uptime_s load_1
  mem_free="$(awk '/MemFree/{print $2}' /proc/meminfo)"
  mem_total="$(awk '/MemTotal/{print $2}' /proc/meminfo)"
  disk_free="$(df -BM / | awk 'NR==2{gsub("M","",$4); print $4}')"
  uptime_s="$(awk '{print int($1)}' /proc/uptime)"
  load_1="$(uptime | awk -F'load average:' '{print $2}' | awk -F, '{print $1}' | tr -d ' ')"
  jq -nc --arg t "$cpu_temp" --argjson mf "$mem_free" --argjson mt "$mem_total" \
    --argjson df "$disk_free" --argjson up "$uptime_s" --arg l "$load_1" \
    '{"cpu_temp_c":$t,"mem_free_kb":$mf,"mem_total_kb":$mt,"disk_free_mb":$df,"uptime_s":$up,"load_1m":$l}'
}

echo "[$(date -u +%H:%M:%S)] Pi2 Field Agent \${NODE_ID} started → \${UPSTREAM_URL}"

while true; do
  EPOCH_SEQ=$((EPOCH_SEQ + 1))
  TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  SENSORS="$(read_sensors 2>/dev/null || echo '{}')"
  CRTA="$(crta_hash "$EPOCH_SEQ" "$SENSORS" "$PREV_HASH")"
  PACKET="$(jq -nc \
    --arg nid "$NODE_ID" --arg role "field" --argjson seq "$EPOCH_SEQ" \
    --argjson s "$SENSORS" --arg ts "$TIMESTAMP" --arg crta "$CRTA" --arg prev "$PREV_HASH" \
    '{"nodeId":$nid,"role":$role,"epochSeq":$seq,"payload":$s,"timestamp":$ts,"crtaHash":$crta,"prevCrtaHash":$prev}')"
  if curl -sf --connect-timeout 5 --max-time 10 \
      -X POST "\\\${UPSTREAM_URL}/api/telemetry/ingest" \
      -H "Content-Type: application/json" -d "$PACKET" >/dev/null 2>&1; then
    PREV_HASH="$CRTA"
    echo "[$(date -u +%H:%M:%S)] epoch=\${EPOCH_SEQ} crta=\${CRTA:0:12}… → Pi1 OK"
  else
    echo "[$(date -u +%H:%M:%S)] epoch=\${EPOCH_SEQ} Pi1 unreachable — queuing"
  fi
  sleep "\${INTERVAL_SECONDS}"
done
AGENTEOF
sudo chmod +x /opt/pi-cubed/field-agent.sh
ok "Field agent loop written"

# ── 5. Systemd service ────────────────────────────────────────
step "5 — Systemd service"
sudo tee /etc/systemd/system/pi-field-agent.service >/dev/null <<SERVICE
[Unit]
Description=Guardian Posse Pi2 Field Agent (FAM-PMN)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/agent.env
ExecStart=/usr/bin/bash /opt/pi-cubed/field-agent.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=pi-field-agent

[Install]
WantedBy=multi-user.target
SERVICE
sudo systemctl daemon-reload
sudo systemctl enable --now pi-field-agent
ok "pi-field-agent service started"

# ── 6. ARCS™ self-certification (FAM-ARC GP-#1493–#1502) ─────
step "6 — ARCS™ Automated Rapid Certification"
CERT_DIR="/var/lib/gp-arc"
CERTIFY_SCRIPT="/tmp/certify-pi-node.sh"
ARCS_SCORE=0
ARCS_SEAL="(not-run)"
ARCS_STATUS="SKIPPED"
ARCS_RECEIPT="(none)"

if curl -sf --connect-timeout 15 \\
    -o "\$CERTIFY_SCRIPT" \\
    "${gpBase}/api/arc/certify-script" 2>/dev/null; then
  chmod +x "\$CERTIFY_SCRIPT"
  ok "ARCS certifier downloaded"
  # Run certifier non-blocking — low score must never abort the install
  bash "\$CERTIFY_SCRIPT" --hub-url="\$HUB_URL" --threshold=75 || true
  NODE_DATE="\$(hostname)-\$(date +%Y%m%d)"
  RECEIPT_FILE="\${CERT_DIR}/arcsd-cr-\${NODE_DATE}.json"
  if [ -f "\$RECEIPT_FILE" ]; then
    ARCS_SCORE="\$(jq -r '.assuranceScore // 0'       "\$RECEIPT_FILE" 2>/dev/null || echo 0)"
    ARCS_SEAL="\$(jq  -r '.arcamSeal    // ""'        "\$RECEIPT_FILE" 2>/dev/null || echo '')"
    ARCS_STATUS="\$(jq -r '.status       // "UNKNOWN"' "\$RECEIPT_FILE" 2>/dev/null || echo UNKNOWN)"
    ARCS_RECEIPT="\$RECEIPT_FILE"
    if [ "\$ARCS_SCORE" -lt 75 ] 2>/dev/null; then
      warn "ARCS score \${ARCS_SCORE}% < 75% threshold -- cert issued with WARNING (non-blocking)"
      warn "Receipt path: \$ARCS_RECEIPT"
    else
      ok "ARCS certified -- score \${ARCS_SCORE}%  seal: \${ARCS_SEAL}"
    fi
  else
    warn "ARCS receipt not found at \$CERT_DIR -- certifier ran but no receipt written"
  fi
else
  warn "ARCS certifier download failed (hub not reachable at install time) -- non-blocking"
  warn "Run manually: curl -fsSL '${gpBase}/api/arc/certify-script' | sudo bash"
fi

# ── Summary ────────────────────────────────────────────────────
echo ""
echo "  Pi2 Field Agent installed!"
echo "  Node   : $NODE_ID"
echo "  Hub    : $HUB_URL"
echo "  Sends  : CRTA-signed sensor telemetry every \${INTERVAL_SECONDS:-10}s"
echo ""
echo "  ARCS™ Certification (FAM-ARC GP-#1493–#1502)"
echo "  Score    : \${ARCS_SCORE}%"
echo "  Seal     : \${ARCS_SEAL}"
echo "  Status   : \${ARCS_STATUS}"
echo "  Receipt  : \${ARCS_RECEIPT}"
echo ""
echo "  To point at a different Pi1: edit /etc/pi-cubed/agent.env"
echo "  then: sudo systemctl restart pi-field-agent"
echo ""
echo "  Logs: journalctl -u pi-field-agent -f"
echo ""
`;

  // Send PI2 script and return
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="gp-pi2-field-agent-install.sh"');
  res.send(script);
});

// ── Mesh agent JS (reference, not served directly) ────────────────────────────
/*
 * Guardian Posse™ KOJIE Pi Sovereign Mesh Agent
 * FAM-PMN · GP-#1398–#1407 · PCM^RTOS Receipt-Chained Mesh
 *
 * Implements on the Pi:
 *   PMNSD  — UDP discovery beacon on LAN (no central DNS)
 *   PMNKX  — ECDH-style peer identity exchange over TCP
 *   PMNRG  — Receipt-chained gossip (every relayed packet is receipted)
 *   PMNOL  — Offline receipt accumulator (local file queue + Lamport clock)
 *   PMNBR  — Bridge relay (this Pi proxies offline peer's queue if it has internet)
 *   PMNPA  — Partition detection (reports lost peer to hub when internet returns)
 *   PMNHB  — Health beacon (collective reading sent to hub)
 */

// (mesh agent JS lives inside the bash heredoc written to the Pi — not executed here)

// ── Pi bundle cache — built ONCE at startup, served as a static file ─────────
//
// ROOT CAUSE of Phase 6a "bundle integrity check failed":
//   OLD code: proc.stdout.pipe(res) — HTTP 200 committed on first byte.
//   Any truncation (proxy timeout, slow Pi link, server restart mid-stream)
//   produces a partial 200 that curl -fsSL cannot detect (exits 0). gzip -t fails.
//
// THIS FIX:
//   1. Build the full bundle to disk ONCE at module load (atomic write via tmp→rename).
//   2. Concurrent requests share a single build Promise (no duplicate tar processes).
//   3. Route serves the pre-built file with Content-Length set — curl detects any
//      truncation as CURLE_PARTIAL_FILE (exit 18) → installer retries cleanly.
//
// Bundle layout:
//   api-server/dist/                  ← esbuild chunks (index.mjs + splits)
//   api-server/package.json           ← for `npm install --omit=dev` on Pi
//   api-server/src/data/training-packs/  ← runtime JSONL files
//   web/guardian-qs/                  ← Vite static build (included if built)
//   web/atombeam-grid/                ← Vite static build (included if built)

// NOTE: CWD differs between dev and prod:
//   dev  — pnpm --filter sets CWD to the package dir (artifacts/api-server/);
//           walking up two levels reaches the monorepo workspace root.
//   prod — Replit runs `node artifacts/api-server/dist/index.mjs` from the
//           workspace root directly; process.cwd() IS already the workspace root.
// We detect which case we're in by checking whether artifacts/api-server exists
// as a child of process.cwd() (true in prod) or not (true in dev).
const _WORKSPACE_ROOT: string = (() => {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "artifacts", "api-server"))) {
    return cwd;                          // prod: CWD is already workspace root
  }
  return path.resolve(cwd, "../..");     // dev:  CWD is package dir, walk up
})();
const _PI_BUNDLE_CACHE = path.join(_WORKSPACE_ROOT, ".pi-bundle-cache.tar.gz");
const _PI_BUNDLE_MIN   = 1_000_000; // 1 MB floor — a real bundle is always > 20 MB
let   _piBundleBuild: Promise<string> | null = null;

function _buildPiBundle(): Promise<string> {
  const workspaceRoot = _WORKSPACE_ROOT;
  const tmpPath = _PI_BUNDLE_CACHE + ".tmp";
  // Cleaned package.json (workspace:* deps stripped) written before tar runs
  const cleanedPkgPath = path.join(workspaceRoot, ".pi-bundle-package.json");

  return new Promise<string>((resolve, reject) => {
    const distIndex = path.join(workspaceRoot, "artifacts/api-server/dist/index.mjs");
    if (!fs.existsSync(distIndex)) {
      reject(new Error("dist/index.mjs not found — build the API server first")); return;
    }

    // Produce a package.json that npm (on the Pi) can consume:
    //   • workspace:* deps  → strip entirely (compiled into dist/index.mjs by esbuild)
    //   • catalog: deps     → resolve to real semver from pnpm-workspace.yaml catalog
    // Both protocols are pnpm-only; npm rejects them with EUNSUPPORTEDPROTOCOL.
    try {
      // Parse the pnpm catalog from pnpm-workspace.yaml (simple line scan — no full YAML parser needed)
      const catalog: Record<string, string> = {};
      const wsYaml = fs.readFileSync(path.join(workspaceRoot, "pnpm-workspace.yaml"), "utf8");
      let inCatalog = false;
      for (const line of wsYaml.split("\n")) {
        if (/^catalog\s*:/.test(line)) { inCatalog = true; continue; }
        if (inCatalog) {
          if (/^\S/.test(line) && !/^\s/.test(line)) { inCatalog = false; continue; } // new top-level key
          const m = line.match(/^\s{1,4}'?([^':]+)'?\s*:\s*(.+)/);
          if (m) catalog[m[1].trim()] = m[2].trim();
        }
      }

      const rawPkg = JSON.parse(
        fs.readFileSync(path.join(workspaceRoot, "artifacts/api-server/package.json"), "utf8")
      );

      const cleanDeps = (deps: Record<string, string> | undefined) => {
        if (!deps) return deps;
        const out: Record<string, string> = {};
        for (const [name, ver] of Object.entries(deps)) {
          if (String(ver).startsWith("workspace:")) continue;          // compiled in; skip
          if (String(ver).startsWith("catalog:")) {
            const resolved = catalog[name];
            if (resolved) { out[name] = resolved; }
            // if not in catalog (shouldn't happen), skip rather than ship broken entry
          } else {
            out[name] = ver;
          }
        }
        return out;
      };

      rawPkg.dependencies    = cleanDeps(rawPkg.dependencies);
      rawPkg.devDependencies = cleanDeps(rawPkg.devDependencies);
      fs.writeFileSync(cleanedPkgPath, JSON.stringify(rawPkg, null, 2));
    } catch (e) {
      reject(new Error("Failed to generate cleaned package.json: " + (e as Error).message)); return;
    }

    const cleanup = () => { try { fs.unlinkSync(cleanedPkgPath); } catch { /* ignore */ } };

    const required = [
      { src: "artifacts/api-server/dist",                    xform: "s|^artifacts/api-server/dist|api-server/dist|" },
      // Use cleaned package.json (workspace:* stripped) so `npm install` works on the Pi
      { src: ".pi-bundle-package.json",                      xform: "s|^\\.pi-bundle-package\\.json|api-server/package.json|" },
      { src: "artifacts/api-server/src/data/training-packs", xform: "s|^artifacts/api-server/src/data/training-packs|api-server/src/data/training-packs|" },
    ];
    const optional = [
      { src: "artifacts/guardian-qs/dist",   xform: "s|^artifacts/guardian-qs/dist|web/guardian-qs|" },
      { src: "artifacts/atombeam-grid/dist", xform: "s|^artifacts/atombeam-grid/dist|web/atombeam-grid|" },
    ];

    const missingReq = required.filter(e => !fs.existsSync(path.join(workspaceRoot, e.src)));
    if (missingReq.length) {
      cleanup();
      reject(new Error("required entries missing: " + missingReq.map(e => e.src).join(", "))); return;
    }

    const active = [...required, ...optional.filter(e => fs.existsSync(path.join(workspaceRoot, e.src)))];
    const args = [
      "-czf", tmpPath,
      "-C",   workspaceRoot,
      ...active.flatMap(e => ["--transform", e.xform]),
      ...active.map(e => e.src),
    ];

    console.log("[pi-bundle] building...");
    const proc = spawn("tar", args);
    const errLines: string[] = [];

    proc.stderr.on("data", (d: Buffer) => errLines.push(d.toString().trim()));
    proc.on("error", (e: Error) => {
      cleanup();
      try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
      reject(new Error("tar spawn: " + e.message));
    });
    proc.on("close", (code: number | null) => {
      cleanup();
      if (code !== 0) {
        try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
        reject(new Error(`tar exit ${code ?? "?"}: ${errLines.join(" ") || "(no stderr)"}`)); return;
      }
      try {
        const { size } = fs.statSync(tmpPath);
        if (size < _PI_BUNDLE_MIN) {
          fs.unlinkSync(tmpPath);
          reject(new Error(`bundle too small: ${size} bytes — tar may have silently failed`)); return;
        }
        fs.renameSync(tmpPath, _PI_BUNDLE_CACHE);
        console.log(`[pi-bundle] cache ready: ${size.toLocaleString()} bytes → ${_PI_BUNDLE_CACHE}`);
        resolve(_PI_BUNDLE_CACHE);
      } catch (statErr) { reject(statErr); }
    });
  });
}

/** Returns a Promise that resolves to the path of a valid cached bundle. */
function _getPiBundle(): Promise<string> {
  // Already building? Piggyback on the in-flight build.
  if (_piBundleBuild) return _piBundleBuild;

  // Valid cache already on disk? Check freshness before serving.
  try {
    const { size, mtimeMs: cacheMtime } = fs.statSync(_PI_BUNDLE_CACHE);
    if (size >= _PI_BUNDLE_MIN) {
      // Freshness gate: cache must be at least as new as the API dist build.
      // If dist is newer the bundle predates the last build and must be rebuilt.
      const distIdx = path.join(_WORKSPACE_ROOT, "artifacts/api-server/dist/index.mjs");
      try {
        const { mtimeMs: distMtime } = fs.statSync(distIdx);
        if (cacheMtime >= distMtime) {
          return Promise.resolve(_PI_BUNDLE_CACHE); // fresh — serve immediately
        }
        const staleSecs = Math.round((distMtime - cacheMtime) / 1000);
        console.log(`[pi-bundle] cache stale (dist is ${staleSecs}s newer) — rebuilding`);
      } catch {
        // dist/index.mjs not found (dev build absent); serve existing cache as-is
        return Promise.resolve(_PI_BUNDLE_CACHE);
      }
    }
  } catch { /* cache not yet built */ }

  // Kick off a new build. Concurrent requests share this single Promise.
  _piBundleBuild = _buildPiBundle().catch(err => {
    _piBundleBuild = null; // reset so next request can retry
    throw err;
  });
  return _piBundleBuild;
}

// ── Pre-warm at module load so the first Pi download is instant ───────────────
{
  const _warmDistIdx = path.join(_WORKSPACE_ROOT, "artifacts/api-server/dist/index.mjs");
  if (fs.existsSync(_warmDistIdx)) {
    _getPiBundle()
      .then(() => console.log("[pi-bundle] startup warm complete"))
      .catch(e  => console.error("[pi-bundle] startup warm failed:", e));
  }
}

// ── GET /api/kojie/pi/dist-bundle ─────────────────────────────────────────────
router.get("/kojie/pi/dist-bundle", (req: Request, res: Response) => {
  const providedKey =
    (req.headers["x-api-key"] as string | undefined) ||
    (req.query["key"] as string | undefined) ||
    "";
  const expectedKey = process.env["KOJIE_API_KEY"] ?? "";
  if (!expectedKey || providedKey !== expectedKey) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  _getPiBundle()
    .then(bundlePath => {
      let size: number;
      try {
        size = fs.statSync(bundlePath).size;
      } catch {
        // Cache disappeared between build and serve (rare) — reset and ask client to retry
        _piBundleBuild = null;
        if (!res.headersSent)
          res.status(503).json({ error: "Bundle cache missing — retry in 10 s" });
        return;
      }

      res.setHeader("Content-Type", "application/gzip");
      res.setHeader("Content-Disposition", 'attachment; filename="gp-dist-bundle.tar.gz"');
      res.setHeader("Content-Length", size);
      res.setHeader("X-Bundle-Size-Bytes", size);

      const rs = fs.createReadStream(bundlePath);
      rs.pipe(res);
      rs.on("error", (e: Error) => console.error("[pi-bundle] read error:", e));
    })
    .catch(err => {
      console.error("[pi-bundle]", err);
      if (!res.headersSent)
        res.status(503).json({ error: "Bundle unavailable — " + String(err) });
    });
});

// ── GET /api/kojie/training-pack/:domain — serve JSONL training data ──────────
router.get("/kojie/training-pack/:domain", (req: Request, res: Response) => {
  const domain = String(req.params.domain);
  const allowed = ["nuclear-dnd", "doe-facility", "ot-security", "arcs-certification", "medical-device", "drone-c2"];
  if (!allowed.includes(domain)) {
    res.status(400).json({ ok: false, error: "domain must be one of: " + allowed.join(", ") });
    return;
  }
  try {
    const filePath = path.resolve(__dirnameHub, `../data/training-packs/${domain}.jsonl`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ ok: false, error: "Training pack not found on server" });
      return;
    }
    const content = fs.readFileSync(filePath, "utf8");
    const lineCount = content.split("\n").filter(l => l.trim()).length;
    res.setHeader("Content-Type", "application/jsonlines+json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="gp-training-${domain}.jsonl"`);
    res.setHeader("X-GP-Training-Domain", domain);
    res.setHeader("X-GP-Training-Lines", String(lineCount));
    const familyMap: Record<string, string> = {
      "nuclear-dnd":       "FAM-NDP GP-#1408-1417",
      "doe-facility":      "FAM-DFI GP-#1418-1427",
      "ot-security":       "FAM-DFI GP-#1419",
      "arcs-certification":"FAM-ARC GP-#1493-1502",
      "medical-device":    "FAM-CIED GP-#1288-1297 FAM-BCI GP-#1308-1317",
      "drone-c2":          "FAM-DAC GP-#1203-1210 FAM-LCC GP-#1171-1178",
      "mcp-doc-server":    "FAM-ARC GP-#1493-1502 MCP-Protocol",
      "mcp-relay-bridge":  "FAM-PMN GP-#1398-1407 FAM-ARC GP-#1498",
      "water-scada-sentinel":   "FAM-DFI GP-#1418-1427",
      "chemical-safety-monitor":"FAM-DFI GP-#1419 IEC-61511",
    };
    res.setHeader("X-GP-Patent-Family", familyMap[domain] ?? "FAM-GP");
    res.send(content);
  } catch (err) {
    console.error("[training-pack] serve error:", err);
    res.status(500).json({ ok: false, error: "Failed to read training pack" });
  }
});

// ── POST /api/kojie/notify/test ────────────────────────────────────────────────
router.post("/kojie/notify/test", async (req: Request, res: Response) => {
  const { channel = "resend", email } = req.body as {
    channel?: "resend" | "gmail";
    email?: string;
  };

  if (!email || !isKojie(email)) {
    res.status(403).json({ ok: false, error: "Not a KOJIE-tier identity" });
    return;
  }

  const ts = new Date().toISOString();
  const subject = `KOJIE Hub Test — PCM^RTOS Family Check-In (${ts})`;
  const html = `
<div style="font-family:monospace;background:#0a0a14;color:#f5f5f5;padding:24px;border-radius:8px;">
  <h2 style="color:#f59e0b;">⌘ KOJIE — PCM^RTOS Family</h2>
  <p>All systems watching each other's backs.</p>
  <hr style="border-color:#333;"/>
  <ul>
    <li>GP_RTOS ✓</li>
    <li>Nucleus PCM^RTOS ✓</li>
    <li>SpiderClaw Compliance ✓</li>
    <li>Secure Comms ✓</li>
    <li>Automations ✓</li>
  </ul>
  <p style="color:#6b7280;font-size:12px;">Sent from Guardian Posse KojieHub · ${ts}</p>
</div>`;

  try {
    // Try Resend first
    if (process.env.RESEND_API_KEY) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Guardian Posse <noreply@guardianposse.com>",
          to: [email],
          subject,
          html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await r.json().catch(() => ({}));
      res.json({
        ok: r.ok,
        channel: "resend",
        httpStatus: r.status,
        data,
        ts,
      });
      return;
    }

    res.json({
      ok: false,
      channel,
      error: "RESEND_API_KEY not configured — add it to secrets",
      ts,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : "send failed",
      ts,
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Fleet Deploy — DB bootstrap + CRUD + bulk-deploy
// ─────────────────────────────────────────────────────────────────────────────

async function ensureFleetTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pi_deployment_assignments (
      node_id         TEXT PRIMARY KEY,
      domain          TEXT NOT NULL DEFAULT '',
      tier            TEXT NOT NULL DEFAULT 'ot',
      placement_json  JSONB NOT NULL DEFAULT '{}',
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pi_bulk_deploy_batches (
      id            TEXT PRIMARY KEY,
      operator      TEXT NOT NULL DEFAULT '',
      node_manifest JSONB NOT NULL DEFAULT '[]',
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pi_bulk_deploy_nodes (
      batch_id    TEXT NOT NULL,
      node_id     TEXT NOT NULL,
      domain      TEXT NOT NULL DEFAULT '',
      tier        TEXT NOT NULL DEFAULT 'ot',
      release_id  TEXT,
      status      TEXT NOT NULL DEFAULT 'dispatched',
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (batch_id, node_id)
    );
  `);
}
ensureFleetTables().catch(() => {/* non-critical on boot — tables created on first request if absent */});

// ── Helper: extract verified Kojie identity from JWT ─────────────────────────
// Read routes accept the legacy email query/header as fallback for Pi scripts.
// Write routes REQUIRE a valid JWT (requireAuth middleware); they use only
// (req as any).verifiedEmail which cannot be spoofed.
function requireKojieEmail(req: Request, res: Response): string | null {
  const email = (req.query.email as string) || (req.headers["x-kojie-email"] as string) || "";
  if (!isKojie(email)) { res.status(403).json({ ok: false, error: "forbidden" }); return null; }
  return email;
}
function verifiedKojieEmail(req: Request, res: Response): string | null {
  const email = (req as any).verifiedEmail as string | undefined;
  if (!email || !isKojie(email)) {
    res.status(403).json({ ok: false, error: "forbidden — Kojie identity required" }); return null;
  }
  return email;
}

// ── GET /api/kojie/deploy-assignments ─────────────────────────────────────────
// JWT required — identity verified server-side.
router.get("/kojie/deploy-assignments", requireAuth, async (req: Request, res: Response) => {
  if (!verifiedKojieEmail(req, res)) return;
  const batchId = crypto.randomUUID();
  try {
    const { rows } = await pool.query(`
      SELECT b.node_id, b.domain, b.tier, b.release_id, b.status, w.ack_status
      FROM pi_bulk_deploy_nodes b
      LEFT JOIN wup_node_states w ON w.node_id = b.node_id
      WHERE b.batch_id = $1
      ORDER BY b.node_id
    `, [batchId]);
    type AssignRow = { node_id: string; domain: string; tier: string; placement_json: Record<string, string> };
    const assignments = (rows as AssignRow[]).map(r => ({
      nodeId: r.node_id, domain: r.domain, tier: r.tier, placement: r.placement_json ?? {},
    }));
    res.json({ ok: true, assignments });
  } catch {
    res.json({ ok: true, assignments: [] });
  }
});

// ── PUT /api/kojie/deploy-assignments ─────────────────────────────────────────
// Write route — JWT required; identity verified server-side via requireAuth.
router.put("/kojie/deploy-assignments", requireAuth, async (req: Request, res: Response) => {
  if (!verifiedKojieEmail(req, res)) return;
  const { nodeId, domain, tier, placement } = req.body as {
    nodeId: string; domain: string; tier: string; placement?: Record<string, string>;
  };
  if (!nodeId) { res.status(400).json({ ok: false, error: "nodeId required" }); return; }
  try {
    await pool.query(`
      INSERT INTO pi_deployment_assignments (node_id, domain, tier, placement_json, updated_at)
      VALUES ($1, $2, $3, $4, NOW())
      ON CONFLICT (node_id) DO UPDATE
        SET domain         = EXCLUDED.domain,
            tier           = EXCLUDED.tier,
            placement_json = EXCLUDED.placement_json,
            updated_at     = NOW()
    `, [nodeId, domain ?? "", tier ?? "ot", JSON.stringify(placement ?? {})]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "db error" });
  }
});

// ── DELETE /api/kojie/deploy-assignments/:nodeId ──────────────────────────────
// Write route — JWT required.
router.delete("/kojie/deploy-assignments/:nodeId", requireAuth, async (req: Request, res: Response) => {
  if (!verifiedKojieEmail(req, res)) return;
  const { nodeId } = req.params;
  try {
    await pool.query(`DELETE FROM pi_deployment_assignments WHERE node_id = $1`, [nodeId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "db error" });
  }
});

// ── POST /api/kojie/bulk-deploy ───────────────────────────────────────────────
// Write route — JWT required. Targets each node at the most recently published
// WUP release (via wup_node_states), then records a batch for progress polling.
// Does NOT create WUP releases — use POST /wup/release first to publish one.
router.post("/kojie/bulk-deploy", requireAuth, async (req: Request, res: Response) => {
  const email = verifiedKojieEmail(req, res);
  if (!email) return;

  const { nodes } = req.body as { nodes: Array<{ nodeId: string; domain: string; tier: string }> };
  if (!Array.isArray(nodes) || nodes.length === 0) {
    res.status(400).json({ ok: false, error: "nodes[] required" }); return;
  }

  const batchId = crypto.randomUUID();

  // Find the most recently published WUP release — fail hard if none exists.
  let release: { id: string; version: string; bundle_hash: string };
  try {
    const { rows } = await pool.query(`
      SELECT b.node_id, b.domain, b.tier, b.release_id, b.status, w.ack_status
      FROM pi_bulk_deploy_nodes b
      LEFT JOIN wup_node_states w ON w.node_id = b.node_id
      WHERE b.batch_id = $1
      ORDER BY b.node_id
    `, [batchId]);
    if (!rows.length) {
      res.status(503).json({
        ok: false,
        error: "No WUP release published yet. Publish a Pi bundle first via POST /wup/release (requires superAdmin).",
      });
      return;
    }
    release = rows[0] as { id: string; version: string; bundle_hash: string };
  } catch (err) {
    res.status(500).json({ ok: false, error: `wup_releases query failed: ${err instanceof Error ? err.message : String(err)}` });
    return;
  }

  // All three write targets (wup_node_states, pi_bulk_deploy_nodes,
  // pi_bulk_deploy_batches) are wrapped in a single transaction so a
  // mid-loop failure never leaves partially-retargeted nodes.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const n of nodes) {
      await client.query(`
        INSERT INTO wup_node_states (node_id, wl_id, current_version, target_version, last_release_id, ack_status, last_check_at)
        VALUES ($1, $2, 'unknown', $3, $4, 'pending', NOW())
        ON CONFLICT (node_id) DO UPDATE
          SET wl_id           = EXCLUDED.wl_id,
              target_version  = EXCLUDED.target_version,
              last_release_id = EXCLUDED.last_release_id,
              ack_status      = 'pending',
              last_check_at   = NOW()
      `, [n.nodeId, `${n.domain}-${n.tier}`, release.version, release.id]);

      await client.query(`
        INSERT INTO pi_bulk_deploy_nodes (batch_id, node_id, domain, tier, release_id, status, updated_at)
        VALUES ($1, $2, $3, $4, $5, 'dispatched', NOW())
        ON CONFLICT (batch_id, node_id) DO UPDATE
          SET status = 'dispatched', updated_at = NOW()
      `, [batchId, n.nodeId, n.domain, n.tier, release.id]);
    }

    await client.query(`
      INSERT INTO pi_bulk_deploy_batches (id, operator, node_manifest, created_at)
      VALUES ($1, $2, $3, NOW())
    `, [batchId, email, JSON.stringify(nodes)]);

    await client.query("COMMIT");

    res.json({
      ok: true, batchId,
      version: release.version, bundleHash: release.bundle_hash,
      nodes: nodes.map(n => ({
        nodeId: n.nodeId, domain: n.domain, tier: n.tier,
        releaseId: release.id, status: "dispatched", ackStatus: "pending",
      })),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {/* already aborted */});
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "deploy failed" });
  } finally {
    client.release();
  }
});

// ── GET /api/kojie/bulk-deploy/:batchId ──────────────────────────────────────
// Live per-node ack status — joins batch nodes with wup_node_states.
// JWT required — identity verified server-side.
router.get("/kojie/bulk-deploy/:batchId", requireAuth, async (req: Request, res: Response) => {
  if (!verifiedKojieEmail(req, res)) return;
  const { batchId } = req.params;
  try {
    const { rows } = await pool.query(`
      SELECT b.node_id, b.domain, b.tier, b.release_id, b.status, w.ack_status
      FROM pi_bulk_deploy_nodes b
      LEFT JOIN wup_node_states w ON w.node_id = b.node_id
      WHERE b.batch_id = $1
      ORDER BY b.node_id
    `, [batchId]);
    type BatchRow = { node_id: string; domain: string; tier: string; release_id: string | null; status: string; ack_status: string | null };
    const batchNodes = (rows as BatchRow[]).map(r => ({
      nodeId: r.node_id, domain: r.domain, tier: r.tier,
      releaseId: r.release_id, status: r.status, ackStatus: r.ack_status,
    }));
    res.json({ ok: true, batchId, nodes: batchNodes });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "query failed" });
  }
});

export default router;
