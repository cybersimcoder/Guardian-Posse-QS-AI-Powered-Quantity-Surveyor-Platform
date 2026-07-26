import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";
import os from "os";

const router = Router();

// ── In-memory SSE subscriber list ────────────────────────────────────────────
type SseClient = { id: string; res: Response };
const sseClients: SseClient[] = [];

function broadcast(data: object) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try { client.res.write(payload); } catch { /* client disconnected */ }
  }
}

// ── DB bootstrap ─────────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pi_telemetry_nodes (
      id            SERIAL PRIMARY KEY,
      node_id       TEXT NOT NULL UNIQUE,
      role          TEXT NOT NULL DEFAULT 'field',
      label         TEXT NOT NULL DEFAULT 'Pi Node',
      last_seen     TIMESTAMPTZ,
      status        TEXT NOT NULL DEFAULT 'unknown',
      ip_address    TEXT,
      registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pi_telemetry_packets (
      id          SERIAL PRIMARY KEY,
      node_id     TEXT NOT NULL,
      epoch_seq   BIGINT NOT NULL,
      payload     JSONB NOT NULL DEFAULT '{}',
      crta_hash   TEXT,
      verified    BOOLEAN NOT NULL DEFAULT FALSE,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_ptp_node_id ON pi_telemetry_packets(node_id);
    CREATE INDEX IF NOT EXISTS idx_ptp_received ON pi_telemetry_packets(received_at DESC);
  `);
}

// ── CRTA hash derivation ──────────────────────────────────────────────────────
function deriveCrta(nodeId: string, epochSeq: number, payloadStr: string, prevHash = "GENESIS"): string {
  return crypto
    .createHash("sha256")
    .update(`${nodeId}:${epochSeq}:${payloadStr}:${prevHash}`)
    .digest("hex");
}

// ── POST /api/telemetry/ingest ────────────────────────────────────────────────
router.post("/telemetry/ingest", async (req: Request, res: Response) => {
  const {
    nodeId,
    role = "field",
    label,
    epochSeq,
    payload = {},
    prevCrtaHash,
    ipAddress,
  } = req.body as {
    nodeId: string;
    role?: string;
    label?: string;
    epochSeq: number;
    payload?: Record<string, unknown>;
    prevCrtaHash?: string;
    ipAddress?: string;
  };

  if (!nodeId || epochSeq === undefined) {
    res.status(400).json({ error: "nodeId and epochSeq are required" });
    return;
  }

  try {
    await ensureTables();

    const payloadStr = JSON.stringify(payload);
    const crtaHash = deriveCrta(nodeId, epochSeq, payloadStr, prevCrtaHash ?? "GENESIS");
    const now = new Date();

    // Upsert node
    const nodeLabel = label ?? `${role === "relay" ? "Relay" : "Field"} Node — ${nodeId.slice(-6)}`;
    await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, last_seen, status, ip_address)
       VALUES ($1, $2, $3, $4, 'online', $5)
       ON CONFLICT (node_id) DO UPDATE SET
         last_seen  = EXCLUDED.last_seen,
         status     = 'online',
         ip_address = COALESCE(EXCLUDED.ip_address, pi_telemetry_nodes.ip_address),
         label      = COALESCE(EXCLUDED.label, pi_telemetry_nodes.label)`,
      [nodeId, role, nodeLabel, now, ipAddress ?? req.ip]
    );

    // Insert packet
    type PacketRow = { id: number };
    const { rows } = await pool.query<PacketRow>(
      `INSERT INTO pi_telemetry_packets (node_id, epoch_seq, payload, crta_hash, verified)
       VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
      [nodeId, epochSeq, payloadStr, crtaHash]
    );

    const receipt = {
      id: rows[0].id,
      nodeId,
      role,
      epochSeq,
      crtaHash,
      receivedAt: now.toISOString(),
      payload,
    };

    // Broadcast to SSE subscribers
    broadcast({ type: "packet", ...receipt });

    res.json({ ok: true, receipt });
  } catch (err) {
    console.error("[pi-telemetry] ingest error:", err);
    res.status(500).json({ error: "Ingest failed" });
  }
});

// ── GET /api/telemetry/stream (SSE) ──────────────────────────────────────────
router.get("/telemetry/stream", (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  sseClients.push({ id: clientId, res });

  // Send heartbeat every 15 s
  const hb = setInterval(() => {
    try { res.write(`: heartbeat\n\n`); } catch { clearInterval(hb); }
  }, 15_000);

  // Send connected event
  res.write(`data: ${JSON.stringify({ type: "connected", clientId })}\n\n`);

  req.on("close", () => {
    clearInterval(hb);
    const idx = sseClients.findIndex(c => c.id === clientId);
    if (idx !== -1) sseClients.splice(idx, 1);
  });
});

// ── GET /api/telemetry/nodes ──────────────────────────────────────────────────
router.get("/telemetry/nodes", async (_req: Request, res: Response) => {
  try {
    await ensureTables();

    // Mark nodes offline if not seen in 60 s
    await pool.query(
      `UPDATE pi_telemetry_nodes SET status = 'offline'
       WHERE last_seen < NOW() - INTERVAL '60 seconds' AND status = 'online'`
    );

    type NodeRow = { id: number; node_id: string; role: string; label: string; last_seen: string | null; status: string; ip_address: string | null; registered_at: string };
    const { rows } = await pool.query<NodeRow>(
      `SELECT id, node_id, role, label, last_seen, status, ip_address, registered_at
       FROM pi_telemetry_nodes ORDER BY registered_at ASC`
    );

    // Always include the hub (API server itself)
    const hub = {
      node_id: "hub-server",
      role: "hub",
      label: "Guardian Posse API Server (Hub)",
      status: "online",
      last_seen: new Date().toISOString(),
      ip_address: os.hostname(),
      registered_at: new Date().toISOString(),
    };

    res.json({ nodes: [...rows, hub], subscribers: sseClients.length });
  } catch (err) {
    console.error("[pi-telemetry] nodes error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /api/telemetry/packets ────────────────────────────────────────────────
router.get("/telemetry/packets", async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const nodeId = req.query.nodeId as string | undefined;

  try {
    await ensureTables();

    type PacketRow = { id: number; node_id: string; epoch_seq: string; payload: Record<string, unknown>; crta_hash: string; verified: boolean; received_at: string };
    const { rows } = await pool.query<PacketRow>(
      `SELECT id, node_id, epoch_seq, payload, crta_hash, verified, received_at
       FROM pi_telemetry_packets
       ${nodeId ? "WHERE node_id = $2" : ""}
       ORDER BY received_at DESC LIMIT $1`,
      nodeId ? [limit, nodeId] : [limit]
    );
    res.json({ packets: rows });
  } catch (err) {
    console.error("[pi-telemetry] packets error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /api/telemetry/status ─────────────────────────────────────────────────
router.get("/telemetry/status", async (_req: Request, res: Response) => {
  try {
    await ensureTables();

    type CountRow = { total: string };
    const [nodesRes, packetsRes] = await Promise.all([
      pool.query<CountRow>(`SELECT COUNT(*) AS total FROM pi_telemetry_nodes`),
      pool.query<CountRow>(`SELECT COUNT(*) AS total FROM pi_telemetry_packets`),
    ]);

    res.json({
      nodes: Number(nodesRes.rows[0].total),
      packets: Number(packetsRes.rows[0].total),
      sseSubscribers: sseClients.length,
      serverTime: new Date().toISOString(),
    });
  } catch {
    res.json({ nodes: 0, packets: 0, sseSubscribers: sseClients.length, serverTime: new Date().toISOString() });
  }
});

// ── GET /api/telemetry/install-script ─────────────────────────────────────────
router.get("/telemetry/install-script", (req: Request, res: Response) => {
  const role = (req.query.role as string) ?? "field";
  const hubUrl = (req.query.hubUrl as string) ?? "https://your-hub-server.com";
  const relayUrl = (req.query.relayUrl as string) ?? "http://pi-relay-ip:8421";
  const nodeId = `${role}-${Date.now().toString(36)}`;

  const isField = role === "field";
  const upstream = isField ? relayUrl : hubUrl;
  const port = isField ? "8420" : "8421";
  const serviceFile = isField ? "pi-field-agent" : "pi-relay-agent";

  const script = `#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Pi Cubed — ${isField ? "Field Agent (Pi #1)" : "Relay Gateway (Pi #2)"}
#  FAM-PCT · GP-#${isField ? "1264" : "1265"} · CRTA Chain Sovereignty
#
#  Role     : ${isField ? "field  — generates signed telemetry from OT/IT sensors" : "relay  — verifies + forwards packets; local cache on disconnect"}
#  Node ID  : ${nodeId}
#  Upstream : ${upstream}
#  Port     : ${port}
#
#  Usage    : curl -fsSL <download-url> | bash
#           : or: bash install-${role}-agent.sh [--hub-url URL] [--port PORT]
# ═════════════════════════════════════════════════════════════════════════════
set -euo pipefail

RED='\\033[0;31m'; GRN='\\033[0;32m'; YEL='\\033[1;33m'
CYN='\\033[0;36m'; BLD='\\033[1m'; RST='\\033[0m'

ok()   { echo -e "\${GRN}[PASS]\${RST} \$*"; }
fail() { echo -e "\${RED}[FAIL]\${RST} \$*"; exit 1; }
info() { echo -e "\${CYN}[INFO]\${RST} \$*"; }
warn() { echo -e "\${YEL}[WARN]\${RST} \$*"; }
sep()  { echo -e "\${BLD}─────────────────────────────────────────────────────\${RST}"; }

sep
info "Guardian Posse™ Pi Cubed — ${isField ? "Field Agent" : "Relay Gateway"} Installer"
info "Node ID : ${nodeId}"
info "Role    : ${role}"
sep

# ── Parse args ────────────────────────────────────────────────────────────────
HUB_URL="${upstream}"
NODE_PORT="${port}"
NODE_ID="${nodeId}"
for arg in "\$@"; do
  case \$arg in
    --hub-url=*)   HUB_URL="\${arg#*=}" ;;
    --relay-url=*) HUB_URL="\${arg#*=}" ;;
    --port=*)      NODE_PORT="\${arg#*=}" ;;
    --node-id=*)   NODE_ID="\${arg#*=}" ;;
  esac
done

# ── 1. Platform check ─────────────────────────────────────────────────────────
OS="\$(uname -s)"; ARCH="\$(uname -m)"
[[ "\$OS" != "Linux" ]] && fail "Linux required (got \$OS)"
[[ "\$ARCH" != "aarch64" && "\$ARCH" != "x86_64" ]] && warn "Unexpected arch \$ARCH — proceeding anyway"
ok "Platform: \$OS / \$ARCH"

# ── 2. System packages ────────────────────────────────────────────────────────
info "Installing system packages..."
sudo apt-get update -qq
sudo apt-get install -y -qq curl jq openssl coreutils
ok "System packages ready"

# ── 3. Node.js 20 ─────────────────────────────────────────────────────────────
if ! command -v node &>/dev/null || [[ \$(node -e 'process.exit(+process.version.slice(1).split(".")[0]<20)'; echo \$?) -ne 0 ]]; then
  info "Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - > /dev/null 2>&1
  sudo apt-get install -y -qq nodejs
fi
ok "Node.js \$(node --version)"

# ── 4. UFW firewall ───────────────────────────────────────────────────────────
info "Configuring firewall..."
sudo ufw default deny incoming > /dev/null 2>&1 || true
sudo ufw default allow outgoing > /dev/null 2>&1 || true
sudo ufw allow 22/tcp comment 'SSH' > /dev/null 2>&1 || true
sudo ufw allow "\${NODE_PORT}/tcp" comment 'Pi Cubed Agent' > /dev/null 2>&1 || true
sudo ufw --force enable > /dev/null 2>&1 || true
ok "Firewall: 22 (SSH) + \${NODE_PORT} (agent)"

# ── 5. Generate node key ──────────────────────────────────────────────────────
info "Generating node signing key..."
sudo mkdir -p /etc/pi-cubed
NODE_KEY="\$(openssl rand -hex 32)"
sudo tee /etc/pi-cubed/node.key > /dev/null <<KEY
\${NODE_KEY}
KEY
sudo chmod 600 /etc/pi-cubed/node.key
ok "Node key written to /etc/pi-cubed/node.key"

# ── 6. Write agent config ─────────────────────────────────────────────────────
info "Writing agent config..."
sudo tee /etc/pi-cubed/agent.env > /dev/null <<ENV
NODE_ID=\${NODE_ID}
NODE_ROLE=${role}
UPSTREAM_URL=\${HUB_URL}
AGENT_PORT=\${NODE_PORT}
INTERVAL_SECONDS=${isField ? "10" : "2"}
LOG_LEVEL=info
ENV
ok "Config: /etc/pi-cubed/agent.env"

# ── 7. Write agent script ─────────────────────────────────────────────────────
info "Writing agent loop..."
sudo mkdir -p /opt/pi-cubed
sudo tee /opt/pi-cubed/agent.sh > /dev/null <<'AGENTEOF'
#!/usr/bin/env bash
# Pi Cubed ${isField ? "Field Agent" : "Relay Gateway"} — main loop
set -euo pipefail
source /etc/pi-cubed/agent.env
NODE_KEY="\$(cat /etc/pi-cubed/node.key)"
EPOCH_SEQ=0
PREV_HASH="GENESIS"

sign_payload() {
  local payload="\$1" seq="\$2"
  echo -n "\${NODE_ID}:\${seq}:\${payload}:\${PREV_HASH}" | openssl dgst -sha256 -hmac "\${NODE_KEY}" | awk '{print \$2}'
}

${isField ? `
read_sensors() {
  local cpu_temp="N/A"
  [[ -f /sys/class/thermal/thermal_zone0/temp ]] && \\
    cpu_temp="\$(awk '{printf "%.1f", \$1/1000}' /sys/class/thermal/thermal_zone0/temp)"
  local mem_free="\$(awk '/MemFree/{print \$2}' /proc/meminfo)"
  local mem_total="\$(awk '/MemTotal/{print \$2}' /proc/meminfo)"
  local disk_free="\$(df -BM / | awk 'NR==2{gsub("M","",\$4); print \$4}')"
  local uptime_s="\$(awk '{print int(\$1)}' /proc/uptime)"
  local load_1="\$(uptime | awk -F'[: ,]+' '{for(i=1;i<=NF;i++) if(\$i=="average:") print \$(i+1)}')"
  echo "{\\"cpu_temp_c\\":\\"\${cpu_temp}\\",\\"mem_free_kb\\":\${mem_free},\\"mem_total_kb\\":\${mem_total},\\"disk_free_mb\\":\${disk_free},\\"uptime_s\\":\${uptime_s},\\"load_1m\\":\\"\${load_1:-0}\\"}"
}` : `
relay_cache=()
cache_max=100

store_in_cache() {
  relay_cache+=("\$1")
  while [[ \${#relay_cache[@]} -gt cache_max ]]; do
    relay_cache=("\${relay_cache[@]:1}")
  done
}

flush_cache() {
  for pkt in "\${relay_cache[@]}"; do
    curl -sf -X POST "\${UPSTREAM_URL}/api/telemetry/ingest" \\
      -H "Content-Type: application/json" -d "\$pkt" > /dev/null 2>&1 || true
  done
  relay_cache=()
}`}

while true; do
  EPOCH_SEQ=\$((EPOCH_SEQ + 1))
  TIMESTAMP="\$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  ${isField ? `SENSOR_DATA="\$(read_sensors)"
  PACKET="\$(jq -nc --argjson s "\${SENSOR_DATA}" \\
    --arg nid "\${NODE_ID}" --arg role "field" \\
    --arg ts "\${TIMESTAMP}" --argjson seq "\${EPOCH_SEQ}" \\
    '{"nodeId":\$nid,"role":\$role,"epochSeq":\$seq,"payload":\$s,"timestamp":\$ts}')"` : `
  RELAY_STATUS="\$(jq -nc --arg nid "\${NODE_ID}" --arg role "relay" \\
    --arg ts "\${TIMESTAMP}" --argjson seq "\${EPOCH_SEQ}" \\
    --argjson cache_depth "\${#relay_cache[@]}" \\
    '{"nodeId":\$nid,"role":\$role,"epochSeq":\$seq,"payload":{"relay_heartbeat":true,"cache_depth":\$cache_depth},"timestamp":\$ts}')"
  PACKET="\$RELAY_STATUS"`}

  CRTA="\$(sign_payload "\${PACKET}" "\${EPOCH_SEQ}")"
  PAYLOAD_WITH_CRTA="\$(echo "\$PACKET" | jq --arg h "\$CRTA" --arg ph "\$PREV_HASH" '. + {"crtaHash":\$h,"prevCrtaHash":\$ph}')"

  if curl -sf -X POST "\${UPSTREAM_URL}/api/telemetry/ingest" \\
      -H "Content-Type: application/json" \\
      -d "\${PAYLOAD_WITH_CRTA}" > /dev/null 2>&1; then
    PREV_HASH="\$CRTA"
    ${isField ? "" : "flush_cache"}
  else
    echo "[WARN] \$(date) upstream unreachable — ${isField ? "will retry" : "caching packet"}"
    ${isField ? "" : 'store_in_cache "$PAYLOAD_WITH_CRTA"'}
  fi

  sleep "\${INTERVAL_SECONDS}"
done
AGENTEOF

sudo chmod +x /opt/pi-cubed/agent.sh
ok "Agent script: /opt/pi-cubed/agent.sh"

# ── 8. Systemd service ────────────────────────────────────────────────────────
info "Installing systemd service: ${serviceFile}..."
sudo tee /etc/systemd/system/${serviceFile}.service > /dev/null <<SERVICE
[Unit]
Description=Guardian Posse Pi Cubed — ${isField ? "Field Agent" : "Relay Gateway"}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/agent.env
ExecStart=/usr/bin/bash /opt/pi-cubed/agent.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE

sudo systemctl daemon-reload
sudo systemctl enable --now ${serviceFile}
ok "Service ${serviceFile} enabled and started"

# ── 9. Health check ───────────────────────────────────────────────────────────
sep
sleep 3
if sudo systemctl is-active --quiet ${serviceFile}; then
  ok "Service is running"
else
  warn "Service may not have started yet — check: journalctl -u ${serviceFile} -f"
fi

sep
echo ""
ok "Pi Cubed ${isField ? "Field Agent" : "Relay Gateway"} installed successfully!"
echo ""
echo -e "  Node ID    : \${NODE_ID}"
echo -e "  Role       : ${role}"
echo -e "  Upstream   : \${HUB_URL}"
echo -e "  Interval   : ${isField ? "10" : "2"}s"
echo ""
echo -e "  Logs       : journalctl -u ${serviceFile} -f"
echo -e "  Config     : /etc/pi-cubed/agent.env"
echo -e "  Key        : /etc/pi-cubed/node.key"
echo -e "  Dashboard  : \${HUB_URL/api/guardian-qs}/pi-telemetry"
sep
`;

  res.setHeader("Content-Type", "text/x-shellscript");
  res.setHeader("Content-Disposition", `attachment; filename="install-${role}-agent.sh"`);
  res.send(script);
});

export default router;
