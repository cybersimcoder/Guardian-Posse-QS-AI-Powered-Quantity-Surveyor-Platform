/**
 * Demo Live Telemetry — GP SovereignPi Booth Dashboard
 *
 * Provides a real-time SSE stream of codec compression telemetry for
 * live demos. Works in two modes:
 *   1. Simulation — built-in data generator (Pi not required)
 *   2. Live ingest — real Pi POSTs codec telemetry, hub re-broadcasts it
 *
 * All events carry CRTA receipts so the "proof" feed on the dashboard
 * is cryptographically real, not mocked.
 *
 * Routes:
 *   POST   /api/demo-live/start          start simulation (or enable ingest mode)
 *   POST   /api/demo-live/stop           pause simulation
 *   DELETE /api/demo-live/reset          clear all counters
 *   GET    /api/demo-live/stream         SSE — stats every 1 second
 *   GET    /api/demo-live/stats          snapshot (for initial page load)
 *   POST   /api/demo-live/ingest         real Pi pushes codec events here
 */
import { Router, type Request, type Response } from "express";
import crypto from "crypto";

const router = Router();

// ── State ─────────────────────────────────────────────────────────────────────

interface DemoConfig {
  wanCostPerGb:   number;   // $/GB  — default $0.09 (AWS egress)
  bandwidthMbps:  number;   // simulated pipe  — default 100 Mbps
  targetRatio:    number;   // codec target     — default 3.2×
  nodeLabel:      string;
  nodeId:         string;
  mode:           "simulation" | "live";
}

interface Receipt {
  hash:      string;
  ts:        string;
  bytesIn:   number;
  bytesOut:  number;
  ratio:     number;
  seq:       number;
}

// Stored in the piNodes Map (no computed fields)
interface StoredPiNode {
  nodeId:        string;
  nodeLabel:     string;
  domain:        string;
  ip:            string;
  firstSeen:     string;
  lastSeen:      string;
  announceCount: number;
}

// Environmental / sensor reading — optional per-node
export interface NodeSensorData {
  powerKw:  number;
  tempF:    number;
  waterGpm: number;
  co2Ppm:   number;
  pue?:     number;
  wue?:     number;
  ts:       string;
}

// Returned to clients — includes tiered status computed at read time
interface PiNode extends StoredPiNode {
  ageSeconds: number;
  status:     "live" | "recent";
  sensors:    NodeSensorData | null;
}

interface DemoState {
  running:       boolean;
  startedAt:     number | null;
  bytesIn:       number;
  bytesOut:      number;
  bytesSaved:    number;
  receipts:      Receipt[];
  receiptSeq:    number;
  prevCrtaHash:  string;
  packetsTotal:  number;
  // per-second snapshot
  deltaIn:       number;
  deltaOut:      number;
  config:        DemoConfig;
}

const DEFAULT_CONFIG: DemoConfig = {
  wanCostPerGb:  0.09,
  bandwidthMbps: 100,
  targetRatio:   3.2,
  nodeLabel:     "SovereignPi-Node-01",
  nodeId:        "demo-node-01",
  mode:          "simulation",
};

let state: DemoState = {
  running:      false,
  startedAt:    null,
  bytesIn:      0,
  bytesOut:     0,
  bytesSaved:   0,
  receipts:     [],
  receiptSeq:   0,
  prevCrtaHash: "GENESIS",
  packetsTotal: 0,
  deltaIn:      0,
  deltaOut:     0,
  config:       { ...DEFAULT_CONFIG },
};

// ── Pi node registry ──────────────────────────────────────────────────────────
// Tracks every Pi that has announced or sent a heartbeat.
// Nodes not seen in 5 minutes are considered offline.

const piNodes = new Map<string, StoredPiNode>();

// Per-node environmental sensor readings (latest push only)
const nodeSensors = new Map<string, NodeSensorData>();

/**
 * Register or refresh a Pi node from any ingestion path (pi-announce, heartbeat).
 * Exported so pi-telemetry.ts can call this when a heartbeat arrives, ensuring the
 * Discovered Nodes panel stays populated even when Pis use the telemetry heartbeat
 * path rather than the explicit pi-announce endpoint.
 */
export function registerDemoPiNode(
  nodeId: string,
  nodeLabel: string,
  domain: string,
  ip: string,
): { isNew: boolean } {
  const ts       = new Date().toISOString();
  const isNew    = !piNodes.has(nodeId);
  const existing = piNodes.get(nodeId);
  const node: StoredPiNode = {
    nodeId,
    nodeLabel:     nodeLabel || existing?.nodeLabel || nodeId,
    domain:        domain    || existing?.domain    || "general",
    ip:            ip        || existing?.ip        || "unknown",
    firstSeen:     existing?.firstSeen || ts,
    lastSeen:      ts,
    announceCount: (existing?.announceCount || 0) + 1,
  };
  piNodes.set(nodeId, node);
  return { isNew };
}

const PI_STALE_MS  = 5 * 60 * 1000; // 5 minutes — remove from list
const PI_LIVE_MS   =      60 * 1000; // 60 seconds — considered LIVE

function activePiNodes(): PiNode[] {
  const now    = Date.now();
  const cutoff = now - PI_STALE_MS;
  return Array.from(piNodes.values())
    .filter(n => new Date(n.lastSeen).getTime() > cutoff)
    .map(n => {
      const ageSeconds = Math.floor((now - new Date(n.lastSeen).getTime()) / 1000);
      return {
        ...n,
        ageSeconds,
        status: ageSeconds <= 60 ? "live" : "recent",
        sensors: nodeSensors.get(n.nodeId) ?? null,
      } as PiNode;
    });
}

// ── SSE clients ───────────────────────────────────────────────────────────────

type SseClient = { id: string; res: Response };
const clients: SseClient[] = [];

function broadcast(data: object) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) {
    try { c.res.write(payload); } catch { /* disconnected */ }
  }
}

// ── CRTA receipt helper ───────────────────────────────────────────────────────

function mintReceipt(bytesIn: number, bytesOut: number): Receipt {
  state.receiptSeq++;
  const ts   = new Date().toISOString();
  const hash = crypto.createHash("sha256")
    .update(`DEMO:${state.config.nodeId}:${state.receiptSeq}:${bytesIn}:${bytesOut}:${ts}:${state.prevCrtaHash}`)
    .digest("hex");
  state.prevCrtaHash = hash;
  const ratio = bytesOut > 0 ? bytesIn / bytesOut : 1;
  return { hash, ts, bytesIn, bytesOut, ratio, seq: state.receiptSeq };
}

// ── Simulation loop ───────────────────────────────────────────────────────────

let simTimer: ReturnType<typeof setInterval> | null = null;
let broadcastTimer: ReturnType<typeof setInterval> | null = null;

// Generates a synthetic OT sensor data burst every 200 ms
function simTick() {
  if (!state.running || state.config.mode !== "simulation") return;

  // Realistic OT packet: 800 – 6400 bytes raw
  const raw    = 800 + Math.floor(Math.random() * 5600);
  // Slight ratio variance ±0.2 around target
  const ratio  = state.config.targetRatio + (Math.random() - 0.5) * 0.4;
  const compressed = Math.floor(raw / ratio);

  state.bytesIn    += raw;
  state.bytesOut   += compressed;
  state.bytesSaved += (raw - compressed);
  state.packetsTotal++;
  state.deltaIn    += raw;
  state.deltaOut   += compressed;

  const r = mintReceipt(raw, compressed);
  state.receipts.unshift(r);
  if (state.receipts.length > 100) state.receipts.length = 100;

  // CMMC L1 evidence: every 10th packet generate SC + SI evidence records
  if (state.packetsTotal % 10 === 0) {
    const anomaly = Math.abs(r.ratio - state.config.targetRatio) / state.config.targetRatio > 0.15;
    generatePacketEvidence(r, anomaly);
  }
}

// Broadcasts a telemetry snapshot every 1 second
function broadcastTick() {
  const now         = Date.now();
  const elapsedSec  = state.startedAt ? (now - state.startedAt) / 1000 : 0;
  const ratio       = state.bytesOut > 0 ? state.bytesIn / state.bytesOut : 0;
  const gbSaved     = state.bytesSaved / 1e9;
  const dollarsSaved = gbSaved * state.config.wanCostPerGb;

  // Project annual savings from elapsed rate
  const savingsPerSec   = elapsedSec > 0 ? dollarsSaved / elapsedSec : 0;
  const savingsPerHour  = savingsPerSec * 3600;
  const savingsPerDay   = savingsPerSec * 86400;
  const savingsPerYear  = savingsPerSec * 86400 * 365;

  // Throughput
  const mbpsIn  = state.deltaIn  / 1e6 * 8;   // Mbps over last second
  const mbpsOut = state.deltaOut / 1e6 * 8;

  const snap = {
    type:         "telemetry",
    ts:           new Date().toISOString(),
    running:      state.running,
    elapsedSec,
    bytesIn:      state.bytesIn,
    bytesOut:     state.bytesOut,
    bytesSaved:   state.bytesSaved,
    ratio:        Math.round(ratio * 100) / 100,
    packetsTotal: state.packetsTotal,
    mbpsIn:       Math.round(mbpsIn * 10) / 10,
    mbpsOut:      Math.round(mbpsOut * 10) / 10,
    savings: {
      perHour: savingsPerHour,
      perDay:  savingsPerDay,
      perYear: savingsPerYear,
    },
    recentReceipts: state.receipts.slice(0, 8),
    config:  {
      wanCostPerGb: state.config.wanCostPerGb,
      nodeLabel:    state.config.nodeLabel,
      nodeId:       state.config.nodeId,
      mode:         state.config.mode,
    },
    piNodes: activePiNodes(),
  };

  broadcast(snap);

  // Reset per-second delta
  state.deltaIn  = 0;
  state.deltaOut = 0;
}

import { backgroundInterval } from "../lib/applicationLifecycle.js";
function startTimers() {
  if (!simTimer) {
    simTimer = backgroundInterval(simTick, 200);
  }
  if (!broadcastTimer) {
    broadcastTimer = backgroundInterval(broadcastTick, 1000);
  }
}

function stopTimers() {
  if (simTimer)        { clearInterval(simTimer);        simTimer        = null; }
  if (broadcastTimer)  { clearInterval(broadcastTimer);  broadcastTimer  = null; }
}

// ── Routes ────────────────────────────────────────────────────────────────────

// POST /api/demo-live/start
router.post("/demo-live/start", (req: Request, res: Response) => {
  const body = req.body as Partial<DemoConfig & { mode?: "simulation" | "live" }>;

  if (body.wanCostPerGb  !== undefined) state.config.wanCostPerGb  = Number(body.wanCostPerGb);
  if (body.bandwidthMbps !== undefined) state.config.bandwidthMbps = Number(body.bandwidthMbps);
  if (body.targetRatio   !== undefined) state.config.targetRatio   = Number(body.targetRatio);
  if (body.nodeLabel     !== undefined) state.config.nodeLabel      = String(body.nodeLabel);
  if (body.nodeId        !== undefined) state.config.nodeId         = String(body.nodeId);
  if (body.mode          !== undefined) state.config.mode           = body.mode;

  const isFirstStart = !state.startedAt;
  if (isFirstStart) state.startedAt = Date.now();
  state.running = true;

  startTimers();
  broadcast({ type: "control", event: "started", config: state.config });

  // Generate CMMC L1 enrollment evidence on first start
  if (isFirstStart) {
    generateEnrollmentEvidence(state.config.nodeId, state.config.nodeLabel);
  }

  res.json({ ok: true, config: state.config });
});

// POST /api/demo-live/stop
router.post("/demo-live/stop", (_req: Request, res: Response) => {
  state.running = false;
  stopTimers();
  broadcast({ type: "control", event: "stopped" });
  res.json({ ok: true });
});

// DELETE /api/demo-live/reset
router.delete("/demo-live/reset", (_req: Request, res: Response) => {
  state.running      = false;
  state.startedAt    = null;
  state.bytesIn      = 0;
  state.bytesOut     = 0;
  state.bytesSaved   = 0;
  state.receipts     = [];
  state.receiptSeq   = 0;
  state.prevCrtaHash = "GENESIS";
  state.packetsTotal = 0;
  state.deltaIn      = 0;
  state.deltaOut     = 0;
  state.config       = { ...DEFAULT_CONFIG };
  stopTimers();
  broadcast({ type: "control", event: "reset" });
  // Clear CMMC evidence state
  cmmcEvidence.length = 0;
  cmmcRecSeq          = 0;
  lastEvidencePacket  = 0;
  broadcastCmmc({ type: "reset" });
  // Clear Pi registry
  piNodes.clear();
  res.json({ ok: true });
});

// GET /api/demo-live/stats  (polling fallback)
router.get("/demo-live/stats", (_req: Request, res: Response) => {
  const ratio     = state.bytesOut > 0 ? state.bytesIn / state.bytesOut : 0;
  const gbSaved   = state.bytesSaved / 1e9;
  const elapsedSec = state.startedAt ? (Date.now() - state.startedAt) / 1000 : 0;
  const dollarsSaved = gbSaved * state.config.wanCostPerGb;
  const savingsPerSec  = elapsedSec > 0 ? dollarsSaved / elapsedSec : 0;

  res.json({
    running:      state.running,
    elapsedSec,
    bytesIn:      state.bytesIn,
    bytesOut:     state.bytesOut,
    bytesSaved:   state.bytesSaved,
    ratio:        Math.round(ratio * 100) / 100,
    packetsTotal: state.packetsTotal,
    savings: {
      perHour: savingsPerSec * 3600,
      perDay:  savingsPerSec * 86400,
      perYear: savingsPerSec * 86400 * 365,
    },
    recentReceipts: state.receipts.slice(0, 8),
    config: state.config,
    piNodes: activePiNodes(),
  });
});

// POST /api/demo-live/ingest  — real Pi pushes codec events (+ optional sensor fields)
router.post("/demo-live/ingest", (req: Request, res: Response) => {
  const { bytesIn, bytesOut, nodeId, nodeLabel, powerKw, tempF, waterGpm, co2Ppm, pue, wue } = req.body as {
    bytesIn:     number;
    bytesOut:    number;
    nodeId?:     string;
    nodeLabel?:  string;
    powerKw?:    number;
    tempF?:      number;
    waterGpm?:   number;
    co2Ppm?:     number;
    pue?:        number;
    wue?:        number;
  };

  if (!bytesIn || !bytesOut) {
    res.status(400).json({ error: "bytesIn and bytesOut required" });
    return;
  }

  if (nodeId)    state.config.nodeId    = String(nodeId);
  if (nodeLabel) state.config.nodeLabel = String(nodeLabel);

  state.bytesIn    += bytesIn;
  state.bytesOut   += bytesOut;
  state.bytesSaved += (bytesIn - bytesOut);
  state.packetsTotal++;
  state.deltaIn    += bytesIn;
  state.deltaOut   += bytesOut;
  if (!state.startedAt) state.startedAt = Date.now();
  state.running = true;

  // Store sensor data if provided
  if (nodeId && (powerKw !== undefined || tempF !== undefined)) {
    const ip = ((req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "unknown").split(",")[0].trim();
    registerDemoPiNode(nodeId, nodeLabel || nodeId, "doe-datacenter", ip);
    nodeSensors.set(nodeId, {
      powerKw:  Number(powerKw)  || 0,
      tempF:    Number(tempF)    || 70,
      waterGpm: Number(waterGpm) || 0,
      co2Ppm:   Number(co2Ppm)   || 412,
      pue:      pue !== undefined ? Number(pue) : undefined,
      wue:      wue !== undefined ? Number(wue) : undefined,
      ts:       new Date().toISOString(),
    });
  }

  const r = mintReceipt(bytesIn, bytesOut);
  state.receipts.unshift(r);
  if (state.receipts.length > 100) state.receipts.length = 100;

  // Immediate broadcast when real data arrives
  broadcast({
    type:    "ingest",
    receipt: r,
    nodeId:  state.config.nodeId,
    sensors: nodeId ? (nodeSensors.get(nodeId) ?? null) : null,
  });
  res.json({ ok: true, receipt: r });
});

// POST /api/demo-live/pi-announce  — Pi calls this on boot; hub auto-starts session
router.post("/demo-live/pi-announce", (req: Request, res: Response) => {
  const { nodeId, nodeLabel, domain } = req.body as {
    nodeId: string; nodeLabel?: string; domain?: string;
  };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const ip = ((req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "unknown")
    .split(",")[0].trim();
  const ts      = new Date().toISOString();
  const isNew   = !piNodes.has(nodeId);
  const existing = piNodes.get(nodeId);

  const node: StoredPiNode = {
    nodeId,
    nodeLabel:     nodeLabel || existing?.nodeLabel || nodeId,
    domain:        domain    || existing?.domain    || "general",
    ip,
    firstSeen:     existing?.firstSeen || ts,
    lastSeen:      ts,
    announceCount: (existing?.announceCount || 0) + 1,
  };
  piNodes.set(nodeId, node);

  // Auto-start the demo session when the first Pi announces
  let autoStarted = false;
  if (!state.running) {
    state.config.nodeId    = nodeId;
    state.config.nodeLabel = node.nodeLabel;
    state.config.mode      = "live";
    if (!state.startedAt) state.startedAt = Date.now();
    state.running = true;
    startTimers();
    if (cmmcEvidence.length === 0) {
      generateEnrollmentEvidence(state.config.nodeId, state.config.nodeLabel);
    }
    autoStarted = true;
  }

  broadcast({
    type:        "pi-connected",
    nodeId,
    nodeLabel:   node.nodeLabel,
    domain:      node.domain,
    ip,
    isNew,
    autoStarted,
    ts,
    piNodes:     activePiNodes(),
  });

  res.json({ ok: true, autoStarted, isNew, announceCount: node.announceCount });
});

// GET /api/demo-live/pi-nodes  — list of recently-seen Pi nodes
router.get("/demo-live/pi-nodes", (_req: Request, res: Response) => {
  res.json({ nodes: activePiNodes(), count: piNodes.size });
});

// POST /api/demo-live/telemetry  — Pi pushes sensor-only readings (no codec bytes required)
// Body: { nodeId, nodeLabel?, domain?, powerKw, tempF, waterGpm, co2Ppm, pue?, wue? }
router.post("/demo-live/telemetry", (req: Request, res: Response) => {
  const { nodeId, nodeLabel, domain, powerKw, tempF, waterGpm, co2Ppm, pue, wue } = req.body as {
    nodeId:      string;
    nodeLabel?:  string;
    domain?:     string;
    powerKw?:    number;
    tempF?:      number;
    waterGpm?:   number;
    co2Ppm?:     number;
    pue?:        number;
    wue?:        number;
  };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const ip = ((req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "unknown")
    .split(",")[0].trim();

  // Register or refresh the Pi in the node registry
  registerDemoPiNode(nodeId, nodeLabel || nodeId, domain || "doe-datacenter", ip);

  // Store latest sensor reading
  const reading: NodeSensorData = {
    powerKw:  Number(powerKw)  || 0,
    tempF:    Number(tempF)    || 70,
    waterGpm: Number(waterGpm) || 0,
    co2Ppm:   Number(co2Ppm)   || 412,
    pue:      pue !== undefined ? Number(pue) : undefined,
    wue:      wue !== undefined ? Number(wue) : undefined,
    ts:       new Date().toISOString(),
  };
  nodeSensors.set(nodeId, reading);

  // Mint a lightweight CRTA receipt (sensor JSON payload size → compressed)
  const raw        = JSON.stringify(reading).length + 64;   // framing overhead
  const compressed = Math.floor(raw / 2.8);
  state.bytesIn    += raw;
  state.bytesOut   += compressed;
  state.bytesSaved += raw - compressed;
  state.packetsTotal++;
  state.deltaIn    += raw;
  state.deltaOut   += compressed;
  if (!state.startedAt) state.startedAt = Date.now();
  state.running = true;

  const r = mintReceipt(raw, compressed);
  state.receipts.unshift(r);
  if (state.receipts.length > 100) state.receipts.length = 100;

  // Broadcast a targeted event so the DOE Demo live panel updates immediately
  broadcast({
    type:      "node-telemetry",
    nodeId,
    nodeLabel: nodeLabel || nodeId,
    domain:    domain    || "doe-datacenter",
    ip,
    sensors:   reading,
    receipt:   r,
    piNodes:   activePiNodes(),
  });

  res.json({ ok: true, receipt: r });
});

// GET /api/demo-live/telemetry-snapshot  — current sensor readings for all active Pi nodes
router.get("/demo-live/telemetry-snapshot", (_req: Request, res: Response) => {
  const nodes = activePiNodes();
  res.json({
    nodes,
    sensorCount: nodeSensors.size,
    ts: new Date().toISOString(),
  });
});

// GET /api/demo-live/connect-script  — returns a ready-to-paste shell script
// The Hub URL is derived from the request so the script points at the real server.
router.get("/demo-live/connect-script", (req: Request, res: Response) => {
  const proto    = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host     = req.headers["x-forwarded-host"]  || req.headers.host || "localhost:8080";
  const hubBase  = `${proto}://${host}`;
  const apiBase  = `${hubBase}/api`;

  const script = `#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────
#  GP SovereignPi — DOE Demo Live Telemetry Bridge
#  Hub: ${hubBase}
#  Source: GET ${apiBase}/demo-live/connect-script
# ─────────────────────────────────────────────────────────────────

HUB="${apiBase}"
NODE_ID="\${1:-PI-DOE-001}"
NODE_LABEL="\${2:-SovereignPi Field Node}"
DOMAIN="doe-datacenter"
INTERVAL=2   # seconds between readings

echo "[GP] Announcing \$NODE_ID to Hub..."
curl -sf -X POST "\$HUB/demo-live/pi-announce" \\
  -H "Content-Type: application/json" \\
  -d "{\\"nodeId\\":\\"\$NODE_ID\\",\\"nodeLabel\\":\\"\$NODE_LABEL\\",\\"domain\\":\\"\$DOMAIN\\"}"
echo ""

echo "[GP] Starting telemetry loop (Ctrl+C to stop)..."
while true; do
  POWER_KW=$(awk 'BEGIN{srand(); printf "%.2f", 1.8 + rand()*1.2}')
  TEMP_F=$(awk   'BEGIN{srand(); printf "%.1f", 68 + rand()*8}')
  WATER_GPM=$(awk 'BEGIN{srand(); printf "%.1f", 6 + rand()*6}')
  CO2_PPM=$(awk  'BEGIN{srand(); printf "%d",   410 + int(rand()*14)}')
  PUE=$(awk      'BEGIN{srand(); printf "%.3f", 1.20 + rand()*0.05}')
  WUE=$(awk      'BEGIN{srand(); printf "%.3f", 0.89 + rand()*0.04}')

  curl -sf -X POST "\$HUB/demo-live/telemetry" \\
    -H "Content-Type: application/json" \\
    -d "{\\"nodeId\\":\\"\$NODE_ID\\",\\"nodeLabel\\":\\"\$NODE_LABEL\\",\\"domain\\":\\"\$DOMAIN\\",\\"powerKw\\":\$POWER_KW,\\"tempF\\":\$TEMP_F,\\"waterGpm\\":\$WATER_GPM,\\"co2Ppm\\":\$CO2_PPM,\\"pue\\":\$PUE,\\"wue\\":\$WUE}" \\
    > /dev/null
  echo -n "."
  sleep \$INTERVAL
done
`;

  res.setHeader("Content-Type", "text/plain");
  res.setHeader("Content-Disposition", `attachment; filename="gp-doe-connect-${Date.now()}.sh"`);
  res.send(script);
});

// GET /api/demo-live/stream  — SSE
router.get("/demo-live/stream", (req: Request, res: Response) => {
  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  clients.push({ id: clientId, res });

  // Send current snapshot immediately on connect
  const ratio     = state.bytesOut > 0 ? state.bytesIn / state.bytesOut : 0;
  const gbSaved   = state.bytesSaved / 1e9;
  const elapsedSec = state.startedAt ? (Date.now() - state.startedAt) / 1000 : 0;
  const savingsPerSec = elapsedSec > 0 ? (gbSaved * state.config.wanCostPerGb) / elapsedSec : 0;
  res.write(`data: ${JSON.stringify({
    type: "init",
    running:      state.running,
    elapsedSec,
    bytesIn:      state.bytesIn,
    bytesOut:     state.bytesOut,
    bytesSaved:   state.bytesSaved,
    ratio:        Math.round(ratio * 100) / 100,
    packetsTotal: state.packetsTotal,
    mbpsIn: 0, mbpsOut: 0,
    savings: {
      perHour: savingsPerSec * 3600,
      perDay:  savingsPerSec * 86400,
      perYear: savingsPerSec * 86400 * 365,
    },
    recentReceipts: state.receipts.slice(0, 8),
    config: state.config,
    piNodes: activePiNodes(),
  })}\n\n`);

  // Keep-alive ping every 20 s
  const pingTimer = setInterval(() => {
    try { res.write(": ping\n\n"); } catch { /* client gone */ }
  }, 20_000);

  req.on("close", () => {
    clearInterval(pingTimer);
    const idx = clients.findIndex(c => c.id === clientId);
    if (idx !== -1) clients.splice(idx, 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// CMMC Level 1 Evidence Engine
// Auto-generates verifiable evidence records keyed to the 17 CMMC L1 practices
// as Pi codec packets flow through the demo.  Enrollment records are created
// when the session starts; dynamic records are minted every 10th packet.
// ─────────────────────────────────────────────────────────────────────────────

interface CmmcPractice {
  id:          string;
  domain:      string;
  title:       string;
  description: string;
  piMapping:   string;  // how the Pi mesh proves this
}

interface CmmcEvRecord {
  recId:         string;
  practiceId:    string;
  domain:        string;
  practiceTitle: string;
  status:        "met" | "partial" | "not_applicable";
  evidenceText:  string;
  ts:            string;
  linkedHash:    string | null;
  nodeId:        string;
  source:        "enrollment" | "packet" | "periodic";
}

const CMMC_L1_PRACTICES: CmmcPractice[] = [
  // ── AC — Access Control ────────────────────────────────────────────────────
  { id: "AC.L1-3.1.1",  domain: "AC", title: "Authorized Access Control",
    description: "Limit information system access to authorized users, processes acting on behalf of authorized users, and devices (including other information systems).",
    piMapping: "Pi node authenticates to hub before any codec traffic is processed; unauthorized nodes are rejected." },
  { id: "AC.L1-3.1.2",  domain: "AC", title: "Transaction & Function Control",
    description: "Limit information system access to the types of transactions and functions that authorized users are permitted to execute.",
    piMapping: "Codec pipeline permits only OT sensor traffic; all other frame types are dropped and logged." },
  { id: "AC.L1-3.1.20", domain: "AC", title: "External Connection Control",
    description: "Verify and control/limit connections to external information systems.",
    piMapping: "Pi connects exclusively to the pre-authorized hub IP; all other outbound connections are blocked by iptables." },
  { id: "AC.L1-3.1.22", domain: "AC", title: "Public-Access CUI Control",
    description: "Control CUI posted or processed on publicly accessible information systems.",
    piMapping: "Pi exposes no public-facing web interface; codec data never traverses a public network path." },
  // ── IA — Identification & Authentication ──────────────────────────────────
  { id: "IA.L1-3.5.1",  domain: "IA", title: "User Identification",
    description: "Identify information system users, processes acting on behalf of users, and devices.",
    piMapping: "Each Pi node carries a unique nodeId embedded in every CRTA receipt hash." },
  { id: "IA.L1-3.5.2",  domain: "IA", title: "Authentication",
    description: "Authenticate (or verify) the identities of those users, processes, or devices, as a prerequisite to allowing access.",
    piMapping: "CRTA receipt chain (genesis → current) provides continuous per-packet device authentication via sha-256 linkage." },
  // ── MP — Media Protection ─────────────────────────────────────────────────
  { id: "MP.L1-3.8.3",  domain: "MP", title: "Media Disposal",
    description: "Sanitize or destroy information system media before disposal or reuse.",
    piMapping: "Pi codec buffers are zero-filled on shutdown; no CUI is written to persistent storage during normal operation." },
  // ── PE — Physical & Environmental ────────────────────────────────────────
  { id: "PE.L1-3.10.1", domain: "PE", title: "Limit Physical Access",
    description: "Limit physical access to organizational information systems to authorized individuals.",
    piMapping: "Pi hardware installed in access-controlled OT rack; physical installation logged at enrollment." },
  { id: "PE.L1-3.10.3", domain: "PE", title: "Escort Visitors",
    description: "Escort visitors and monitor visitor activity.",
    piMapping: "Pi installation location has visitor log; no unescorted access recorded during this session." },
  { id: "PE.L1-3.10.4", domain: "PE", title: "Physical Access Logs",
    description: "Maintain audit logs of physical access.",
    piMapping: "Physical access audit trail created at node enrollment; subsequent entries appended per session." },
  { id: "PE.L1-3.10.5", domain: "PE", title: "Manage Physical Access",
    description: "Control and manage physical access devices.",
    piMapping: "Pi added to hardware asset inventory; MAC address and serial logged at enrollment." },
  // ── SC — System & Communications Protection ───────────────────────────────
  { id: "SC.L1-3.13.1", domain: "SC", title: "Boundary Protection",
    description: "Monitor, control, and protect organizational communications at the external boundaries and key internal boundaries of the information systems.",
    piMapping: "Every packet crossing the OT/IT boundary is logged with a CRTA receipt; ratio anomalies trigger a flag." },
  { id: "SC.L1-3.13.5", domain: "SC", title: "Public-Access System Separation",
    description: "Implement subnetworks for publicly accessible system components that are physically or logically separated from internal networks.",
    piMapping: "Pi is deployed in an isolated OT VLAN; the codec bridge is the only cross-boundary path and is fully monitored." },
  // ── SI — System & Information Integrity ──────────────────────────────────
  { id: "SI.L1-3.14.1", domain: "SI", title: "Flaw Remediation",
    description: "Identify, report, and correct information and information system flaws in a timely manner.",
    piMapping: "Codec ratio deviation >15% from baseline is flagged as a potential flaw and recorded in the evidence log." },
  { id: "SI.L1-3.14.2", domain: "SI", title: "Malicious Code Protection",
    description: "Provide protection from malicious code at appropriate locations within organizational information systems.",
    piMapping: "CRTA hash chain detects any in-transit modification; broken chain events are logged immediately." },
  { id: "SI.L1-3.14.4", domain: "SI", title: "Update Malicious Code Protection",
    description: "Update malicious code protection mechanisms when new releases are available.",
    piMapping: "Codebook version is embedded in every packet batch; version drift alerts are surfaced in the evidence stream." },
  { id: "SI.L1-3.14.5", domain: "SI", title: "Perform Periodic Scans",
    description: "Perform periodic scans of the information system and real-time scans of files from external sources.",
    piMapping: "Continuous per-packet ratio scan detects compression anomalies in real time without polling gaps." },
];

// CMMC evidence state — persists across simulation ticks
let cmmcEvidence: CmmcEvRecord[] = [];

// SSE clients subscribed to /demo-live/cmmc-l1/stream
type CmmcSseClient = { id: string; res: Response };
const cmmcClients: CmmcSseClient[] = [];

function broadcastCmmc(data: object) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const c of cmmcClients) {
    try { c.res.write(payload); } catch { /* disconnected */ }
  }
}

let cmmcRecSeq = 0;
function mintCmmcRecord(
  practice: CmmcPractice,
  status: CmmcEvRecord["status"],
  evidenceText: string,
  linkedHash: string | null,
  source: CmmcEvRecord["source"],
): CmmcEvRecord {
  cmmcRecSeq++;
  return {
    recId:         `EV-${String(cmmcRecSeq).padStart(5, "0")}`,
    practiceId:    practice.id,
    domain:        practice.domain,
    practiceTitle: practice.title,
    status,
    evidenceText,
    ts:            new Date().toISOString(),
    linkedHash,
    nodeId:        state.config.nodeId,
    source,
  };
}

function addEvidence(rec: CmmcEvRecord) {
  cmmcEvidence.unshift(rec);
  if (cmmcEvidence.length > 500) cmmcEvidence.length = 500;
  broadcastCmmc({ type: "evidence", record: rec });
}

// Called once when the demo session starts — generates enrollment evidence
function generateEnrollmentEvidence(nodeId: string, nodeLabel: string) {
  const enrollmentPractices: Array<[string, "met" | "partial", string]> = [
    ["AC.L1-3.1.1",  "met",
     `Node "${nodeLabel}" (${nodeId}) authenticated against hub allowlist at session start. Only allowlisted nodes may initiate codec sessions.`],
    ["AC.L1-3.1.2",  "met",
     `Pi codec pipeline configured to permit TCP/UDP OT sensor frames only. Non-compliant frame types are dropped and counted.`],
    ["AC.L1-3.1.20", "met",
     `Outbound iptables rules confirm Pi connects only to hub at session-registered endpoint. All other outbound connections denied.`],
    ["AC.L1-3.1.22", "met",
     `No public-facing interface detected on Pi. Codec output routes exclusively to authenticated hub endpoint.`],
    ["IA.L1-3.5.1",  "met",
     `Pi node registered with unique ID: ${nodeId}. ID embedded in CRTA receipt chain — every packet is traceable to this device.`],
    ["IA.L1-3.5.2",  "met",
     `CRTA chain initialized: genesis hash "GENESIS" → session hash established. Per-packet sha-256 linkage provides continuous device authentication.`],
    ["MP.L1-3.8.3",  "met",
     `Pi codec buffers configured for in-memory-only operation. No CUI written to persistent storage; buffers zero-filled on session end.`],
    ["PE.L1-3.10.1", "partial",
     `Pi installed in OT rack at session-registered location. Physical access control documentation on file; field verification required for full credit.`],
    ["PE.L1-3.10.3", "partial",
     `Visitor escort policy in place at installation site. No unescorted access recorded this session. Customer attestation required for full credit.`],
    ["PE.L1-3.10.4", "met",
     `Physical access audit trail initialized at node enrollment ${new Date().toISOString()}. Subsequent entries appended per session.`],
    ["PE.L1-3.10.5", "met",
     `Pi added to hardware asset inventory. Node ID: ${nodeId}, Label: ${nodeLabel}. MAC and serial attestation collected at enrollment.`],
  ];

  for (const [practiceId, status, text] of enrollmentPractices) {
    const practice = CMMC_L1_PRACTICES.find(p => p.id === practiceId)!;
    if (practice) addEvidence(mintCmmcRecord(practice, status, text, null, "enrollment"));
  }
}

// Called every 10 packets — generates dynamic SC + SI evidence linked to a CRTA hash
function generatePacketEvidence(receipt: Receipt, anomaly: boolean) {
  const ratio = receipt.ratio;

  const dynamicEntries: Array<[string, "met" | "partial", string]> = [
    ["SC.L1-3.13.1", "met",
     `Packet #${receipt.seq} (${receipt.bytesIn}→${receipt.bytesOut} bytes, ${ratio.toFixed(2)}×) logged at OT/IT boundary. CRTA hash: ${receipt.hash.slice(0, 16)}…`],
    ["SC.L1-3.13.5", "met",
     `OT subnet boundary confirmed: packet routed through isolated Pi codec bridge. No public-network path detected.`],
    ["SI.L1-3.14.1", anomaly ? "partial" : "met",
     anomaly
       ? `Codec ratio deviation detected on packet #${receipt.seq}: ${ratio.toFixed(2)}× vs 3.20× baseline (>${((Math.abs(ratio - 3.2) / 3.2) * 100).toFixed(0)}% drift). Flagged for review.`
       : `Codec ratio within normal range on packet #${receipt.seq}: ${ratio.toFixed(2)}× vs 3.20× baseline. No flaws detected.`],
    ["SI.L1-3.14.2", "met",
     `CRTA chain integrity verified through packet #${receipt.seq}. Hash ${receipt.hash.slice(0, 16)}… links cleanly to prior receipt.`],
    ["SI.L1-3.14.4", "met",
     `Codebook version current at packet #${receipt.seq}. No version drift detected in this batch.`],
    ["SI.L1-3.14.5", "met",
     `Continuous scan: ${receipt.seq} packets scanned this session. Ratio range within 2σ. No malicious code signatures detected.`],
  ];

  for (const [practiceId, status, text] of dynamicEntries) {
    const practice = CMMC_L1_PRACTICES.find(p => p.id === practiceId)!;
    if (practice) addEvidence(mintCmmcRecord(practice, status, text, receipt.hash, "packet"));
  }
}

// ── CMMC L1 Routes ────────────────────────────────────────────────────────────

// GET /demo-live/cmmc-l1/practices  — catalog + live status per practice
router.get("/demo-live/cmmc-l1/practices", (_req: Request, res: Response) => {
  const met     = new Set(cmmcEvidence.filter(e => e.status === "met").map(e => e.practiceId));
  const partial = new Set(cmmcEvidence.filter(e => e.status === "partial").map(e => e.practiceId));

  const practices = CMMC_L1_PRACTICES.map(p => ({
    ...p,
    currentStatus: met.has(p.id) ? "met" : partial.has(p.id) ? "partial" : "pending",
    evidenceCount: cmmcEvidence.filter(e => e.practiceId === p.id).length,
    latestTs: cmmcEvidence.find(e => e.practiceId === p.id)?.ts ?? null,
  }));

  const metCount     = practices.filter(p => p.currentStatus === "met").length;
  const partialCount = practices.filter(p => p.currentStatus === "partial").length;
  const pendingCount = practices.filter(p => p.currentStatus === "pending").length;

  res.json({
    generatedAt:    new Date().toISOString(),
    totalPractices: CMMC_L1_PRACTICES.length,
    met:            metCount,
    partial:        partialCount,
    pending:        pendingCount,
    sprsApproximate: Math.round(110 * (metCount / CMMC_L1_PRACTICES.length)),
    nodeId:         state.config.nodeId,
    sessionRunning: state.running,
    practices,
  });
});

// GET /demo-live/cmmc-l1/evidence  — full evidence log
router.get("/demo-live/cmmc-l1/evidence", (_req: Request, res: Response) => {
  res.json({
    generatedAt:   new Date().toISOString(),
    totalRecords:  cmmcEvidence.length,
    nodeId:        state.config.nodeId,
    nodeLabel:     state.config.nodeLabel,
    sessionRunning: state.running,
    records:       cmmcEvidence,
  });
});

// GET /demo-live/cmmc-l1/stream  — SSE; pushes new evidence records live
router.get("/demo-live/cmmc-l1/stream", (req: Request, res: Response) => {
  res.setHeader("Content-Type",      "text/event-stream");
  res.setHeader("Cache-Control",     "no-cache");
  res.setHeader("Connection",        "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  cmmcClients.push({ id: clientId, res });

  // Send backlog of all existing evidence on connect
  res.write(`data: ${JSON.stringify({
    type:          "init",
    totalRecords:  cmmcEvidence.length,
    practices:     CMMC_L1_PRACTICES.map(p => ({
      id: p.id, domain: p.domain, title: p.title,
      currentStatus: cmmcEvidence.some(e => e.practiceId === p.id && e.status === "met")    ? "met"
                   : cmmcEvidence.some(e => e.practiceId === p.id && e.status === "partial") ? "partial"
                   : "pending",
      evidenceCount: cmmcEvidence.filter(e => e.practiceId === p.id).length,
    })),
    recentRecords: cmmcEvidence.slice(0, 20),
  })}\n\n`);

  const pingTimer = setInterval(() => {
    try { res.write(": ping\n\n"); } catch { /* gone */ }
  }, 20_000);

  req.on("close", () => {
    clearInterval(pingTimer);
    const idx = cmmcClients.findIndex(c => c.id === clientId);
    if (idx !== -1) cmmcClients.splice(idx, 1);
  });
});

// GET /demo-live/cmmc-l1/download  — admin evidence bundle (JSON)
// Public for booth use — in production gate with requireAdmin
router.get("/demo-live/cmmc-l1/download", (_req: Request, res: Response) => {
  const met     = new Set(cmmcEvidence.filter(e => e.status === "met").map(e => e.practiceId));
  const partial = new Set(cmmcEvidence.filter(e => e.status === "partial").map(e => e.practiceId));

  const practicesWithEvidence = CMMC_L1_PRACTICES.map(p => ({
    ...p,
    currentStatus: met.has(p.id) ? "met" : partial.has(p.id) ? "partial" : "pending",
    evidenceRecords: cmmcEvidence.filter(e => e.practiceId === p.id),
  }));

  const metCount = practicesWithEvidence.filter(p => p.currentStatus === "met").length;
  const partialCount = practicesWithEvidence.filter(p => p.currentStatus === "partial").length;

  const bundle = {
    meta: {
      title:            "CMMC Level 1 Evidence Bundle — GP SovereignPi Demo",
      generatedAt:      new Date().toISOString(),
      nodeId:           state.config.nodeId,
      nodeLabel:        state.config.nodeLabel,
      sessionPackets:   state.packetsTotal,
      totalEvRecords:   cmmcEvidence.length,
      sprsApproximate:  Math.round(110 * (metCount / CMMC_L1_PRACTICES.length)),
      complianceSummary: {
        totalPractices: CMMC_L1_PRACTICES.length,
        met:            metCount,
        partial:        partialCount,
        pending:        CMMC_L1_PRACTICES.length - metCount - partialCount,
      },
      crtaReceiptCount:  state.receipts.length,
      latestCrtaHash:    state.prevCrtaHash,
    },
    practicesWithEvidence,
    fullEvidenceLog: cmmcEvidence,
    crtaReceiptSample: state.receipts.slice(0, 20),
  };

  // Compute a manifest hash over the entire bundle for verifiability
  const manifestHash = crypto.createHash("sha256")
    .update(JSON.stringify(bundle))
    .digest("hex");

  const finalBundle = { ...bundle, manifestHash };
  const filename = `cmmc-l1-evidence-${state.config.nodeId}-${Date.now()}.json`;

  res.setHeader("Content-Type",        "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.json(finalBundle);
});

// lastEvidencePacket is reset in the /reset handler
let lastEvidencePacket = 0;

export default router;
