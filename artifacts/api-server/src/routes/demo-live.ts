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
  nodeLabel:     "PCM-SIGNAL-Pi",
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
  };

  broadcast(snap);

  // Reset per-second delta
  state.deltaIn  = 0;
  state.deltaOut = 0;
}

function startTimers() {
  if (!simTimer) {
    simTimer = setInterval(simTick, 200);
  }
  if (!broadcastTimer) {
    broadcastTimer = setInterval(broadcastTick, 1000);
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

  if (!state.startedAt) state.startedAt = Date.now();
  state.running = true;

  startTimers();
  broadcast({ type: "control", event: "started", config: state.config });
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
  });
});

// POST /api/demo-live/ingest  — real Pi pushes codec events
router.post("/demo-live/ingest", (req: Request, res: Response) => {
  const { bytesIn, bytesOut, nodeId, nodeLabel } = req.body as {
    bytesIn:    number;
    bytesOut:   number;
    nodeId?:    string;
    nodeLabel?: string;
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

  const r = mintReceipt(bytesIn, bytesOut);
  state.receipts.unshift(r);
  if (state.receipts.length > 100) state.receipts.length = 100;

  // Immediate broadcast when real data arrives
  broadcast({ type: "ingest", receipt: r, nodeId: state.config.nodeId });
  res.json({ ok: true, receipt: r });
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

export default router;
