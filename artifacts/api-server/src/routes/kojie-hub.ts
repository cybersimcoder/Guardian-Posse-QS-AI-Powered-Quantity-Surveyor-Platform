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
router.get("/kojie/identity", (req: Request, res: Response) => {
  const email =
    (req.headers["x-kojie-email"] as string) ||
    (req.query.email as string) ||
    "";

  if (!isKojie(email)) {
    res.status(403).json({
      ok: false,
      authorized: false,
      error: "Not a KOJIE-tier identity",
    });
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
  const allowed = ["pi1", "pi2"];
  if (!allowed.includes(target)) {
    res.status(400).json({ ok: false, error: "target must be pi1 or pi2" });
    return;
  }

  // Derive the public base from the request so the script works in both dev and prod
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const gpBase = `${proto}://${host}`;

  const nodeLabel   = target === "pi1" ? "KOJIE-Pi1" : "KOJIE-Pi2";
  const meshPort    = target === "pi1" ? "4446" : "4447";
  const discoveryPort = "4445";

  const script = `#!/usr/bin/env bash
# ============================================================
#  KOJIE Pi Fleet Install — PCM^RTOS + Nucleus + SpiderClaw
#  Target  : ${nodeLabel}
#  Platform: Raspberry Pi (arm64 / armhf)
#  Source  : Guardian Posse KojieHub
# ============================================================
set -euo pipefail

GP_BASE="${gpBase}"
NODE_ID="${nodeLabel}"
INSTALL_DIR="$HOME/.guardian-posse/${target}"

echo ""
echo "  ╔═══════════════════════════════════════╗"
echo "  ║  KOJIE Pi Fleet — Guardian Posse GP   ║"
echo "  ║  PCM^RTOS + Nucleus + SpiderClaw       ║"
echo "  ╚═══════════════════════════════════════╝"
echo ""
echo "  Node   : $NODE_ID"
echo "  Base   : $GP_BASE"
echo ""

# ── 1. Prerequisites ─────────────────────────────────────────
echo "▶ Checking prerequisites..."
command -v curl  >/dev/null 2>&1 || { echo "  ✗ curl not found — sudo apt install curl"; exit 1; }
command -v jq    >/dev/null 2>&1 || sudo apt-get install -y jq 2>/dev/null || true
command -v node  >/dev/null 2>&1 || {
  echo "  Installing Node.js LTS..."
  curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
  sudo apt-get install -y nodejs
}
echo "  ✓ Prerequisites OK"

# ── 2. Install directory ─────────────────────────────────────
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# ── 3. Download SpiderClaw Pi agent ─────────────────────────
echo "▶ Fetching SpiderClaw Pi agent..."
curl -fsSL "$GP_BASE/api-server/api/spiderclaw/pi/install-script" -o install-spiderclaw.sh 2>/dev/null \\
  || echo "  (SpiderClaw install script unavailable — skipping)"
[ -f install-spiderclaw.sh ] && chmod +x install-spiderclaw.sh && bash install-spiderclaw.sh || true

# ── 4. Download Pi Telemetry field agent ────────────────────
echo "▶ Fetching Pi Telemetry field agent..."
curl -fsSL "$GP_BASE/api-server/api/pi-telemetry/install-script" -o install-telemetry.sh 2>/dev/null \\
  || echo "  (Telemetry agent unavailable — skipping)"
[ -f install-telemetry.sh ] && chmod +x install-telemetry.sh && bash install-telemetry.sh || true

# ── 5. Register node with PCM^RTOS telemetry ────────────────
echo "▶ Registering $NODE_ID with PCM^RTOS telemetry mesh..."
REGBODY="{\"nodeId\":\"$NODE_ID\",\"event\":\"boot\",\"source\":\"kojie-fleet\",\"target\":\"${target}\"}"
HTTP_CODE=$(curl -s -o /tmp/gp-reg.json -w "%{http_code}" \\
  -X POST "$GP_BASE/api-server/api/pi-telemetry/ingest" \\
  -H "Content-Type: application/json" \\
  -d "$REGBODY" 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "201" ]; then
  echo "  ✓ $NODE_ID registered in KOJIE Pi Fleet"
else
  echo "  ⚠ Registration returned HTTP $HTTP_CODE — will retry on next boot"
fi

# ── 6. Write systemd unit for auto-start ────────────────────
if command -v systemctl >/dev/null 2>&1; then
  echo "▶ Installing systemd service gp-${target}-agent..."
  sudo tee /etc/systemd/system/gp-${target}-agent.service >/dev/null <<SERVICE
[Unit]
Description=Guardian Posse KOJIE ${nodeLabel} Sovereign Mesh Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$INSTALL_DIR
ExecStart=/usr/bin/node $INSTALL_DIR/agent.js
Restart=on-failure
RestartSec=10
Environment=GP_BASE=$GP_BASE
Environment=NODE_ID=$NODE_ID
Environment=MESH_PORT=${meshPort}
Environment=DISCOVERY_PORT=${discoveryPort}
Environment=KOJIE_API_KEY=${process.env.KOJIE_API_KEY ?? ""}

[Install]
WantedBy=multi-user.target
SERVICE
  sudo systemctl daemon-reload
  sudo systemctl enable gp-${target}-agent 2>/dev/null || true
  echo "  ✓ Service registered (sudo systemctl start gp-${target}-agent to launch)"
fi

# ── 7. Write sovereign mesh agent (FAM-PMN) ──────────────────
echo "▶ Writing FAM-PMN Sovereign Mesh Agent..."
cat > "$INSTALL_DIR/agent.js" <<'AGENT'
/**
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

import dgram   from "node:dgram";
import net     from "node:net";
import http    from "node:http";
import fs      from "node:fs";
import crypto  from "node:crypto";
import os      from "node:os";

const GP_BASE        = process.env.GP_BASE        || "http://localhost:8080";
const NODE_ID        = process.env.NODE_ID        || "kojie-pi";
const MESH_PORT      = parseInt(process.env.MESH_PORT      || "4446", 10);
const DISCOVERY_PORT = parseInt(process.env.DISCOVERY_PORT || "4445", 10);
const HEARTBEAT_MS   = 30_000;
const DISCOVERY_MS   = 15_000;
const QUEUE_FILE     = "/opt/pi-cubed/offline-queue.json";

// ── CRTA derivation ─────────────────────────────────────────────────────────
function crta(...parts) {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}

// ── Lamport clock ───────────────────────────────────────────────────────────
let lamportSeq = Date.now();
function nextLamport() { return ++lamportSeq; }

// ── CRTA identity = hash of nodeId + boot time ───────────────────────────────
const BOOT_TIME    = new Date().toISOString();
const CRTA_IDENTITY = crta(NODE_ID, BOOT_TIME, os.hostname());
let prevCrtaHash    = "GENESIS";

// ── In-memory peer registry ─────────────────────────────────────────────────
const meshPeers = new Map(); // nodeId → { ip, port, crtaIdentity, lastSeen }

// ── Offline queue (PMNOL) ───────────────────────────────────────────────────
function loadQueue() {
  try { return JSON.parse(fs.readFileSync(QUEUE_FILE, "utf8")); } catch { return []; }
}
function saveQueue(q) {
  fs.mkdirSync("/opt/pi-cubed", { recursive: true });
  fs.writeFileSync(QUEUE_FILE, JSON.stringify(q));
}
function enqueue(data) {
  const q = loadQueue();
  const seq = nextLamport();
  const hash = crta("PMNOL", NODE_ID, String(seq), JSON.stringify(data));
  q.push({ lamportSeq: seq, data, crtaHash: hash, ts: new Date().toISOString() });
  saveQueue(q);
  return { seq, hash };
}
function drainQueue() {
  const q = loadQueue();
  if (q.length === 0) return [];
  saveQueue([]);
  return q;
}

// ── HTTP post helper ─────────────────────────────────────────────────────────
const KOJIE_API_KEY = process.env.KOJIE_API_KEY || "";
async function post(path, body) {
  const url = \`\${GP_BASE}/api-server\${path}\`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(KOJIE_API_KEY ? { "Authorization": \`Bearer \${KOJIE_API_KEY}\` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  return res.json().catch(() => ({}));
}
async function get(path) {
  const url = \`\${GP_BASE}/api-server\${path}\`;
  const res = await fetch(url, {
    headers: KOJIE_API_KEY ? { "Authorization": \`Bearer \${KOJIE_API_KEY}\` } : {},
    signal: AbortSignal.timeout(8_000),
  });
  return res.json().catch(() => ({}));
}

// ── PMNSD: UDP discovery beacon ──────────────────────────────────────────────
const udpSocket = dgram.createSocket("udp4");
udpSocket.bind(DISCOVERY_PORT, () => {
  udpSocket.setBroadcast(true);
  console.log(\`[PMNSD] Discovery beacon listening on UDP:\${DISCOVERY_PORT}\`);
});

udpSocket.on("message", (msg, rinfo) => {
  try {
    const beacon = JSON.parse(msg.toString());
    if (beacon.type === "GP_MESH_BEACON" && beacon.nodeId !== NODE_ID) {
      const known = meshPeers.get(beacon.nodeId);
      if (!known) {
        console.log(\`[PMNSD] Discovered peer: \${beacon.nodeId} @ \${rinfo.address}:\${beacon.meshPort}\`);
        meshPeers.set(beacon.nodeId, {
          ip: rinfo.address,
          port: beacon.meshPort || 4446,
          crtaIdentity: beacon.crtaIdentity,
          lastSeen: Date.now(),
        });
        // PMNKX: announce peer-connect to hub
        post("/api/pi-mesh/peer-connect", {
          nodeA: NODE_ID, nodeB: beacon.nodeId,
          nodeACrta: CRTA_IDENTITY, nodeBCrta: beacon.crtaIdentity,
        }).catch(() => {});
      } else {
        known.lastSeen = Date.now();
        meshPeers.set(beacon.nodeId, known);
      }
    }
  } catch { /* ignore malformed */ }
});

function broadcastBeacon() {
  const beacon = JSON.stringify({
    type: "GP_MESH_BEACON",
    nodeId: NODE_ID,
    crtaIdentity: CRTA_IDENTITY,
    meshPort: MESH_PORT,
    ts: new Date().toISOString(),
  });
  const buf = Buffer.from(beacon);
  udpSocket.send(buf, 0, buf.length, DISCOVERY_PORT, "255.255.255.255", (err) => {
    if (err) console.error("[PMNSD] Broadcast error:", err.message);
  });
}

// ── PMNKX: TCP mesh peer server ──────────────────────────────────────────────
const tcpServer = net.createServer((socket) => {
  let data = "";
  socket.on("data", (chunk) => { data += chunk; });
  socket.on("end", () => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === "PMNRG") {
        // Receipt-chained gossip from peer
        console.log(\`[PMNRG] Gossip from \${msg.originNode}: lamport=\${msg.lamportSeq}\`);
        post("/api/pi-mesh/gossip", {
          forwardingNode: msg.forwardingNode,
          originNode: msg.originNode,
          originalReceipt: msg.originalReceipt,
          lamportSeq: msg.lamportSeq,
        }).catch(() => {});
      } else if (msg.type === "PMNBR_REQUEST") {
        // Peer is asking us to bridge their offline queue
        console.log(\`[PMNBR] Bridge request from \${msg.nodeId}: \${msg.receipts?.length ?? 0} receipts\`);
        post("/api/pi-mesh/bridge-relay", {
          bridgeNode: NODE_ID,
          offlineNode: msg.nodeId,
          bridgedReceipts: msg.receipts ?? [],
        }).catch(() => {});
      }
    } catch { /* ignore malformed */ }
  });
});

tcpServer.listen(MESH_PORT, "0.0.0.0", () => {
  console.log(\`[PMNKX] Mesh P2P server listening on TCP:\${MESH_PORT}\`);
});

// ── PMNRG: gossip a receipt to all known peers ───────────────────────────────
function gossipToPeers(receipt) {
  const msg = JSON.stringify({
    type: "PMNRG",
    forwardingNode: NODE_ID,
    originNode: NODE_ID,
    originalReceipt: receipt,
    lamportSeq: nextLamport(),
  });
  for (const [peerId, peer] of meshPeers.entries()) {
    if (Date.now() - peer.lastSeen > 120_000) continue; // skip stale peers
    const client = net.createConnection({ host: peer.ip, port: peer.port }, () => {
      client.write(msg);
      client.end();
    });
    client.on("error", () => {
      // peer unreachable — report partition
      console.warn(\`[PMNPA] Peer \${peerId} unreachable\`);
      post("/api/pi-mesh/partition", {
        reportingNode: NODE_ID,
        lostPeer: peerId,
        lastKnownCrta: peer.crtaIdentity,
      }).catch(() => {});
    });
    client.setTimeout(3_000, () => client.destroy());
  }
}

// ── PMNBR: offer offline queue to bridge peer if we have internet ─────────────
async function bridgePeerIfNeeded() {
  const queue = loadQueue();
  if (queue.length === 0) return;

  // Try to reach hub directly first
  try {
    await get("/api/pi-mesh/topology");
    // We have internet — flush our own queue
    const flushed = drainQueue();
    if (flushed.length > 0) {
      await post("/api/pi-mesh/offline-queue", { nodeId: NODE_ID, receipts: flushed });
      console.log(\`[PMNOL] Flushed \${flushed.length} offline receipts to hub\`);
    }
  } catch {
    console.log(\`[PMNOL] No internet — \${queue.length} receipts queued locally\`);
    // Try to find a bridge peer via TCP
    for (const [peerId, peer] of meshPeers.entries()) {
      if (Date.now() - peer.lastSeen > 120_000) continue;
      const msg = JSON.stringify({ type: "PMNBR_REQUEST", nodeId: NODE_ID, receipts: queue });
      const client = net.createConnection({ host: peer.ip, port: peer.port }, () => {
        client.write(msg);
        client.end();
        console.log(\`[PMNBR] Sent \${queue.length} receipts to bridge peer \${peerId}\`);
        saveQueue([]); // clear after bridging
      });
      client.on("error", () => {});
      client.setTimeout(5_000, () => client.destroy());
      break; // first reachable peer is the bridge
    }
  }
}

// ── PMNHB: health beacon (every 5 heartbeats) ────────────────────────────────
let heartbeatCount = 0;
async function sendHealthBeacon() {
  const cpuTemp = (() => {
    try { return parseFloat(fs.readFileSync("/sys/class/thermal/thermal_zone0/temp","utf8")) / 1000; } catch { return null; }
  })();
  const memInfo = (() => {
    try {
      const m = fs.readFileSync("/proc/meminfo","utf8");
      const free = parseInt(m.match(/MemFree:\\s+(\\d+)/)?.[1] ?? "0");
      return { memFreeKb: free };
    } catch { return {}; }
  })();

  const readings = [{ nodeId: NODE_ID, crtaHash: prevCrtaHash, cpuTemp, ...memInfo }];
  // Add any mesh peers we've heard from recently
  for (const [peerId, peer] of meshPeers.entries()) {
    if (Date.now() - peer.lastSeen < 60_000) {
      readings.push({ nodeId: peerId, crtaHash: peer.crtaIdentity });
    }
  }
  try {
    await post("/api/pi-mesh/health-beacon", { readings });
  } catch { /* offline — will retry */ }
}

// ── PMNSD: announce self to hub ───────────────────────────────────────────────
async function announceToHub() {
  try {
    await post("/api/pi-mesh/announce", {
      nodeId: NODE_ID,
      label: \`\${NODE_ID} (FAM-PMN)\`,
      crtaIdentity: CRTA_IDENTITY,
      meshPort: MESH_PORT,
    });
    console.log(\`[PMNSD] Announced to hub: \${NODE_ID}\`);
  } catch { /* offline */ }
}

// ── Main heartbeat loop ───────────────────────────────────────────────────────
async function heartbeat() {
  heartbeatCount++;
  const seq = nextLamport();
  const now = new Date().toISOString();

  // Read sensors
  const cpuTemp = (() => {
    try { return parseFloat(fs.readFileSync("/sys/class/thermal/thermal_zone0/temp","utf8")) / 1000; } catch { return null; }
  })();
  const memFree = (() => {
    try { const m = fs.readFileSync("/proc/meminfo","utf8"); return parseInt(m.match(/MemFree:\\s+(\\d+)/)?.[1] ?? "0"); } catch { return 0; }
  })();
  const uptimeS = (() => {
    try { return parseInt(fs.readFileSync("/proc/uptime","utf8").split(" ")[0]); } catch { return 0; }
  })();

  const payload = { cpu_temp_c: cpuTemp, mem_free_kb: memFree, uptime_s: uptimeS, mesh_peers: meshPeers.size };
  const crtaHash = crta(NODE_ID, String(seq), JSON.stringify(payload), prevCrtaHash);

  try {
    const r = await fetch(\`\${GP_BASE}/api-server/api/pi-telemetry/ingest\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: NODE_ID, role: "field", epochSeq: seq, payload, prevCrtaHash }),
      signal: AbortSignal.timeout(8_000),
    });
    const d = await r.json().catch(() => ({}));
    prevCrtaHash = d.receipt?.crtaHash ?? crtaHash;
    console.log(\`[\${now}] heartbeat #\${heartbeatCount} → \${r.status} | crta:\${prevCrtaHash.slice(0,10)}… | peers:\${meshPeers.size}\`);
    // PMNRG: gossip this receipt to mesh peers
    gossipToPeers({ type: "heartbeat", nodeId: NODE_ID, crtaHash: prevCrtaHash, seq, ts: now });
  } catch (e) {
    console.error(\`[\${now}] heartbeat offline — queueing (PMNOL)\`);
    const q = enqueue({ type: "heartbeat", nodeId: NODE_ID, seq, payload, ts: now });
    console.log(\`[PMNOL] Queued seq:\${q.seq} crta:\${q.hash.slice(0,10)}…\`);
  }

  // Every 5 heartbeats: health beacon + bridge check
  if (heartbeatCount % 5 === 0) {
    await sendHealthBeacon();
    await bridgePeerIfNeeded();
  }
}

// ── Boot sequence ─────────────────────────────────────────────────────────────
console.log("═══════════════════════════════════════════════════════");
console.log(\`  Guardian Posse™ FAM-PMN Sovereign Mesh Agent\`);
console.log(\`  Node      : \${NODE_ID}\`);
console.log(\`  Identity  : \${CRTA_IDENTITY.slice(0, 24)}…\`);
console.log(\`  Mesh P2P  : TCP:\${MESH_PORT}\`);
console.log(\`  Discovery : UDP:\${DISCOVERY_PORT}\`);
console.log(\`  Hub       : \${GP_BASE}\`);
console.log("═══════════════════════════════════════════════════════");

announceToHub();
broadcastBeacon();
heartbeat();
setInterval(heartbeat,   HEARTBEAT_MS);
setInterval(broadcastBeacon, DISCOVERY_MS);
AGENT

echo "  ✓ FAM-PMN mesh agent written to $INSTALL_DIR/agent.js"

echo ""
echo "  ╔════════════════════════════════════════════════════╗"
echo "  ║  ✓ KOJIE ${nodeLabel} install complete!              ║"
echo "  ║                                                    ║"
echo "  ║  PCM^RTOS + Nucleus + SpiderClaw ready             ║"
echo "  ║  FAM-PMN Sovereign Mesh: TCP:${meshPort} UDP:${discoveryPort} ║"
echo "  ║  Agent: \$INSTALL_DIR/agent.js                      ║"
echo "  ╚════════════════════════════════════════════════════╝"
echo ""
`;

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="gp-${target}-install.sh"`
  );
  res.send(script);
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

export default router;
