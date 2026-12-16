/**
 * SpiderClaw Pi Deployment Package — FAM-DOB GP-#1105–#1114
 *
 *   GP-#1105 DOBS  Daily Operations Briefing Synthesis
 *   GP-#1106 DOBF  Deferred Offline Build Fetcher
 *   GP-#1107 DOBV  Own-Harness Isabelle Splice
 *   GP-#1108 DOBP  Governed Proof Gate Pipeline
 *   GP-#1109 DOBO  OPHV-CR Receipt Emitter
 *   GP-#1110 DOBX  Cross-Platform Harness Adapter
 *   GP-#1111 DOBR  Reproducible Proof Re-run Scheduler
 *   GP-#1112 DOBIA Isabelle-Agnostic Audit Bridge
 *   GP-#1113 DOBSC Space-Constrained Bootstrap Protocol
 *   GP-#1114 DOBSD FAM-DOB Sovereignty Declaration
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { isabelleHarnessDownload } from "../lib/isabelleHarnessDownload.js";

const router = Router();

// ── DB tables ─────────────────────────────────────────────────────────────────
async function ensureTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_pi_deployments (
      id            SERIAL PRIMARY KEY,
      label         TEXT NOT NULL,
      node_id       TEXT NOT NULL UNIQUE,
      model         TEXT NOT NULL DEFAULT 'llama3.2:3b',
      skill_packs   TEXT[] NOT NULL DEFAULT '{}',
      script_hash   TEXT,
      deployed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_checkin  TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS sc_dob_receipts (
      id            SERIAL PRIMARY KEY,
      node_id       TEXT,
      receipt_type  TEXT NOT NULL,
      receipt_ts    TIMESTAMPTZ NOT NULL,
      run_counter   INTEGER NOT NULL DEFAULT 1,
      platform      TEXT,
      proof_mode    TEXT,
      gates_passed  INTEGER NOT NULL DEFAULT 0,
      gates_failed  INTEGER NOT NULL DEFAULT 0,
      gates_skipped INTEGER NOT NULL DEFAULT 0,
      space_gate    TEXT NOT NULL DEFAULT 'PASS',
      tarball_source TEXT,
      dobia_mode    BOOLEAN NOT NULL DEFAULT FALSE,
      result        TEXT NOT NULL DEFAULT 'PASS',
      raw_receipt   JSONB,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

// ── Checklist definition ──────────────────────────────────────────────────────
const CHECKLIST = [
  { id: "os",         label: "Raspberry Pi OS 64-bit (Bookworm)",   instructions: "Flash the latest Raspberry Pi OS 64-bit onto a microSD card. Enable SSH in the Imager advanced settings." },
  { id: "ram",        label: "Minimum 4 GB RAM",                    instructions: "Raspberry Pi 4 Model B with 4 GB or 8 GB RAM recommended. Pi 5 also supported." },
  { id: "storage",    label: "32 GB+ microSD or SSD",               instructions: "A fast microSD (A2 rated) or USB SSD is recommended for model storage. 32 GB minimum; 64 GB preferred." },
  { id: "network",    label: "Internet access for initial setup",   instructions: "A temporary internet connection is needed to install dependencies and pull the model. Once set up, the agent can run fully offline." },
  { id: "ollama",     label: "Ollama installed",                    instructions: "Run: curl -fsSL https://ollama.com/install.sh | sh && ollama pull llama3.2:3b" },
  { id: "node",       label: "Node.js 20+ installed",               instructions: "Run: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs" },
  { id: "postgres",   label: "PostgreSQL 15+ installed",            instructions: "Run: sudo apt install -y postgresql && sudo systemctl enable --now postgresql" },
  { id: "skillpack",  label: "At least one Skill Pack ingested",    instructions: "Log into SpiderClaw → Skill Packs and ingest the CMMC L1 Pack before going offline." },
  { id: "firewall",   label: "UFW firewall configured",             instructions: "Run: sudo ufw default deny incoming && sudo ufw allow 22/tcp && sudo ufw allow 3001/tcp && sudo ufw enable" },
  { id: "checkin",    label: "Verification link configured",        instructions: "Copy your Verification QR URL and test it from another device before going offline." },
];

// ── GET /pi-deploy/checklist ──────────────────────────────────────────────────
router.get("/pi-deploy/checklist", (_req, res) => {
  res.json({ checklist: CHECKLIST, total: CHECKLIST.length });
});

// ── POST /pi-deploy/generate-script ──────────────────────────────────────────
router.post("/pi-deploy/generate-script", async (req, res) => {
  const {
    label = "Pi Agent Node",
    model = "llama3.2:3b",
    skillPacks = ["cmmc-l1"],
    dbName = "spiderclaw",
    dbUser = "scuser",
    apiPort = 3001,
  } = req.body as {
    label?: string; model?: string; skillPacks?: string[];
    dbName?: string; dbUser?: string; apiPort?: number;
  };

  const nodeId = `pi-${Date.now().toString(36)}`;
  const generatedAt = new Date().toISOString();

  const script = `#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw Governed Offline Agent — Pi Bootstrap Script
#  Node label  : ${label}
#  Node ID     : ${nodeId}
#  Model       : ${model}
#  Skill Packs : ${skillPacks.join(", ")}
#  Generated   : ${generatedAt}
#  Generated by: Guardian Posse™ SpiderClaw Pi Deployment Package (FAM-PID)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

BLUE='\\033[0;34m'; GREEN='\\033[0;32m'; YELLOW='\\033[1;33m'; RED='\\033[0;31m'; NC='\\033[0m'

log()  { echo -e "\${BLUE}[SC]\${NC} \$1"; }
ok()   { echo -e "\${GREEN}[OK]\${NC} \$1"; }
warn() { echo -e "\${YELLOW}[WARN]\${NC} \$1"; }
fail() { echo -e "\${RED}[FAIL]\${NC} \$1"; exit 1; }

log "SpiderClaw Pi Bootstrap — Node: ${nodeId}"
echo "───────────────────────────────────────────────"

# ── 1. System update ──────────────────────────────────────────────────────────
log "Updating system packages..."
sudo apt-get update -qq && sudo apt-get upgrade -y -qq
ok "System updated"

# ── 2. Install Node.js 20 ─────────────────────────────────────────────────────
if ! command -v node &>/dev/null || ! node -e 'process.exit(parseInt(process.versions.node)>=20?0:1)' 2>/dev/null; then
  log "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - > /dev/null 2>&1
  sudo apt-get install -y -qq nodejs
fi
ok "Node.js $(node --version)"

# ── 3. Install pnpm ───────────────────────────────────────────────────────────
if ! command -v pnpm &>/dev/null; then
  log "Installing pnpm..."
  npm install -g pnpm --silent
fi
ok "pnpm $(pnpm --version)"

# ── 4. Install PostgreSQL ─────────────────────────────────────────────────────
if ! command -v psql &>/dev/null; then
  log "Installing PostgreSQL..."
  sudo apt-get install -y -qq postgresql
  sudo systemctl enable --now postgresql
fi
ok "PostgreSQL ready"

# ── 5. Create database + user ─────────────────────────────────────────────────
log "Setting up database: ${dbName}..."
sudo -u postgres psql -c "CREATE USER ${dbUser} WITH PASSWORD '$(openssl rand -hex 16)' CREATEDB;" 2>/dev/null || true
sudo -u postgres psql -c "CREATE DATABASE ${dbName} OWNER ${dbUser};" 2>/dev/null || true
ok "Database: ${dbName}"

# ── 6. Install Ollama ─────────────────────────────────────────────────────────
if ! command -v ollama &>/dev/null; then
  log "Installing Ollama..."
  curl -fsSL https://ollama.com/install.sh | sh
  sudo systemctl enable --now ollama
fi
ok "Ollama $(ollama --version 2>/dev/null | head -1)"

# ── 7. Pull AI model ─────────────────────────────────────────────────────────
log "Pulling model: ${model} (this may take several minutes)..."
ollama pull ${model}
ok "Model ready: ${model}"

# ── 8. Configure UFW firewall ─────────────────────────────────────────────────
log "Configuring firewall..."
sudo ufw --force reset > /dev/null 2>&1
sudo ufw default deny incoming > /dev/null
sudo ufw default allow outgoing > /dev/null
sudo ufw allow 22/tcp comment 'SSH' > /dev/null
sudo ufw allow ${apiPort}/tcp comment 'SpiderClaw API' > /dev/null
sudo ufw allow 11434/tcp comment 'Ollama local' > /dev/null
sudo ufw --force enable > /dev/null
ok "Firewall configured (22, ${apiPort}, 11434)"

# ── 9. Write environment config ───────────────────────────────────────────────
log "Writing /etc/spiderclaw/agent.env..."
sudo mkdir -p /etc/spiderclaw
cat << 'ENV' | sudo tee /etc/spiderclaw/agent.env > /dev/null
NODE_ID=${nodeId}
NODE_LABEL=${label}
OLLAMA_BASE_URL=http://localhost:11434
AI_PROVIDER_DEFAULT=local
PORT=${apiPort}
SC_OFFLINE_MODE=true
ENV
ok "Agent environment configured"

# ── 10. Create systemd service ────────────────────────────────────────────────
log "Creating systemd service: spiderclaw-agent..."
cat << 'SERVICE' | sudo tee /etc/systemd/system/spiderclaw-agent.service > /dev/null
[Unit]
Description=SpiderClaw Governed Offline Agent
After=network.target ollama.service postgresql.service

[Service]
Type=simple
EnvironmentFile=/etc/spiderclaw/agent.env
WorkingDirectory=/opt/spiderclaw
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE
sudo systemctl daemon-reload
ok "Systemd service created (not started yet — deploy your app bundle first)"

# ── 11. Skill pack auto-ingest helper ────────────────────────────────────────
# Call this function AFTER you start the agent service.
ingest_skill_packs() {
  local BASE_URL="http://localhost:${apiPort}"
  local PACKS=(${skillPacks.join(" ")})
  log "Waiting for SpiderClaw agent to accept connections..."
  for i in $(seq 1 30); do
    if curl -sf "\${BASE_URL}/health" > /dev/null 2>&1; then
      ok "Agent is up"
      break
    fi
    sleep 2
    if [[ \$i -eq 30 ]]; then
      warn "Agent did not respond after 60 s — run ingest_skill_packs() manually later"
      return 1
    fi
  done
  for PACK_ID in "\${PACKS[@]}"; do
    log "Ingesting skill pack: \${PACK_ID}..."
    RESULT=\$(curl -sf -X POST "\${BASE_URL}/api/spiderclaw/skill-packs/\${PACK_ID}/ingest" 2>&1)
    if echo "\${RESULT}" | grep -q '"ok":true'; then
      ok "Ingested: \${PACK_ID}"
    else
      warn "Ingest failed for \${PACK_ID} — retry: curl -X POST \${BASE_URL}/api/spiderclaw/skill-packs/\${PACK_ID}/ingest"
    fi
  done
  ok "Skill pack ingest complete (${skillPacks.length} pack(s))"
}

# ── 12. Summary ───────────────────────────────────────────────────────────────
echo ""
echo "───────────────────────────────────────────────"
ok "Bootstrap complete! Node ID: ${nodeId}"
echo ""
echo "Next steps:"
echo "  1. Deploy your app bundle to /opt/spiderclaw/"
echo "  2. sudo systemctl enable --now spiderclaw-agent"
echo "  3. ingest_skill_packs      ← auto-ingests: ${skillPacks.join(", ")}"
echo "  4. Verify at: http://\$(hostname -I | awk '{print \$1}'):${apiPort}/health"
echo "  5. Run pre-deploy checklist: curl http://localhost:${apiPort}/api/spiderclaw/agent-equipment/checklist"
echo ""
echo "  Manual re-ingest at any time:"
${skillPacks.map(p => `echo "    curl -X POST http://localhost:${apiPort}/api/spiderclaw/skill-packs/${p}/ingest"`).join("\n")}
echo "───────────────────────────────────────────────"
`;

  try {
    await ensureTable();
    await pool.query(
      `INSERT INTO sc_pi_deployments (label, node_id, model, skill_packs)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (node_id) DO UPDATE SET label = EXCLUDED.label`,
      [label, nodeId, model, skillPacks]
    );
  } catch { /* non-fatal */ }

  res.json({ ok: true, nodeId, label, model, skillPacks, generatedAt, script });
});

// ── GET /pi-deploy/nodes ──────────────────────────────────────────────────────
router.get("/pi-deploy/nodes", async (_req, res) => {
  try {
    await ensureTable();
    type NodeRow = { id: number; label: string; node_id: string; model: string; skill_packs: string[]; deployed_at: string; last_checkin: string | null };
    const { rows } = await pool.query<NodeRow>(
      `SELECT id, label, node_id, model, skill_packs, deployed_at, last_checkin
       FROM sc_pi_deployments ORDER BY deployed_at DESC`
    );
    res.json({ nodes: rows as NodeRow[] });
  } catch (err) {
    console.error("[pi-deploy] nodes error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /pi-deploy/verification-url ──────────────────────────────────────────
router.get("/pi-deploy/verification-url", (req, res) => {
  const { nodeId } = req.query as { nodeId?: string };
  const hostname = (req.headers.host ?? "").replace(/:\d+$/, "");
  const base = `https://${hostname}`;
  const url = nodeId
    ? `${base}/legal-verify/verifier-hashes?node=${nodeId}`
    : `${base}/legal-verify/verifier-hashes`;
  res.json({ verificationUrl: url, qrData: url });
});

// ── GET /pi-deploy/isabelle-harness ──────────────────────────────────────────
// FAM-DOB GP-#1106–#1113: serves the full harness script as a downloadable .sh
router.get("/pi-deploy/isabelle-harness", (_req, res) => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  try {
    const script = isabelleHarnessDownload(__dirname, process.env.GP_SOURCE_ROOT);
    res.setHeader("Content-Type", "text/x-shellscript");
    res.setHeader("Content-Disposition", 'attachment; filename="install-isabelle-harness.sh"');
    res.setHeader("Cache-Control", "no-store");
    res.send(script);
  } catch {
    res.status(503).json({ error: "Packaged Isabelle harness assets unavailable" });
  }
});

// ── GET /pi-deploy/fam-dob-inventions ────────────────────────────────────────
// Returns the full FAM-DOB invention manifest (GP-#1105–#1114)
router.get("/pi-deploy/fam-dob-inventions", (_req, res) => {
  res.json({
    family: "FAM-DOB",
    range: "GP-#1105–#1114",
    description: "Deferred Offline Build — space-aware Isabelle harness chain",
    inventions: [
      { gp: "GP-#1105", code: "DOBS",  title: "Daily Operations Briefing Synthesis",      receipt: "DOBS-CR",  file: "sc-daily-briefing.ts" },
      { gp: "GP-#1106", code: "DOBF",  title: "Deferred Offline Build Fetcher",            receipt: "DOBF-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1107", code: "DOBV",  title: "Own-Harness Isabelle Splice",               receipt: "DOBV-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1108", code: "DOBP",  title: "Governed Proof Gate Pipeline",              receipt: "DOBP-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1109", code: "DOBO",  title: "OPHV-CR Receipt Emitter",                  receipt: "OPHV-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1110", code: "DOBX",  title: "Cross-Platform Harness Adapter",            receipt: "DOBX-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1111", code: "DOBR",  title: "Reproducible Proof Re-run Scheduler",       receipt: "DOBR-CR",  file: "install-isabelle-harness.sh" },
      { gp: "GP-#1112", code: "DOBIA", title: "Isabelle-Agnostic Audit Bridge",            receipt: "DOBIA-CR", file: "install-isabelle-harness.sh" },
      { gp: "GP-#1113", code: "DOBSC", title: "Space-Constrained Bootstrap Protocol",      receipt: "DOBSC-CR", file: "install-isabelle-harness.sh" },
      { gp: "GP-#1114", code: "DOBSD", title: "FAM-DOB Sovereignty Declaration",           receipt: "DOBSD-CR", file: "sc-pi-deploy.ts" },
    ],
    submitted: "2026-07-07",
    stage: "submitted",
  });
});

// ── POST /pi-deploy/dob-receipt ───────────────────────────────────────────────
// Store an OPHV-CR or DOBSD-CR receipt uploaded from a Pi node after harness run
router.post("/pi-deploy/dob-receipt", async (req, res) => {
  const {
    nodeId, receiptType, receiptTs, runCounter = 1,
    platform, proofMode, gatesPassed = 0, gatesFailed = 0, gatesSkipped = 0,
    spaceGate = "PASS", tarballSource, dobiaMode = false,
    result = "PASS", rawReceipt,
  } = req.body as {
    nodeId?: string; receiptType: string; receiptTs: string; runCounter?: number;
    platform?: string; proofMode?: string; gatesPassed?: number; gatesFailed?: number;
    gatesSkipped?: number; spaceGate?: string; tarballSource?: string; dobiaMode?: boolean;
    result?: string; rawReceipt?: unknown;
  };

  if (!receiptType || !receiptTs) {
    res.status(400).json({ error: "receiptType and receiptTs are required" });
    return;
  }

  try {
    await ensureTable();
    const { rows: [saved] } = await pool.query(
      `INSERT INTO sc_dob_receipts
         (node_id, receipt_type, receipt_ts, run_counter, platform, proof_mode,
          gates_passed, gates_failed, gates_skipped, space_gate, tarball_source,
          dobia_mode, result, raw_receipt)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [nodeId ?? null, receiptType, receiptTs, runCounter, platform ?? null,
       proofMode ?? null, gatesPassed, gatesFailed, gatesSkipped, spaceGate,
       tarballSource ?? null, dobiaMode, result, rawReceipt ? JSON.stringify(rawReceipt) : null]
    );
    res.json({ ok: true, receipt: saved });
  } catch (err) {
    console.error("[dob-receipt]", err);
    res.status(500).json({ error: "Failed to store receipt" });
  }
});

// ── GET /pi-deploy/dob-receipts ───────────────────────────────────────────────
// List stored OPHV-CR / DOBSD-CR receipts for the compliance evidence panel
router.get("/pi-deploy/dob-receipts", async (_req, res) => {
  try {
    await ensureTable();
    const { rows } = await pool.query(
      `SELECT id, node_id, receipt_type, receipt_ts, run_counter, platform,
              proof_mode, gates_passed, gates_failed, gates_skipped,
              space_gate, dobia_mode, result, created_at
       FROM sc_dob_receipts ORDER BY created_at DESC LIMIT 50`
    );
    res.json({ receipts: rows, total: rows.length });
  } catch (err) {
    console.error("[dob-receipts]", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /pi-deploy/server-info ────────────────────────────────────────────────
router.get("/pi-deploy/server-info", (_req, res) => {
  res.json({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / 1024 / 1024),
    freeMemMb: Math.round(os.freemem() / 1024 / 1024),
    uptime: Math.round(os.uptime()),
  });
});

export default router;
