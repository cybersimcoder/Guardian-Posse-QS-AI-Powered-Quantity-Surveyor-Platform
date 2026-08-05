/**
 * NeurPac Field API — Nucleus registration hub for VPS encoder/decoder nodes
 *
 * Encoder VPS (OtCOMPLY) and Decoder VPS (gpcybersecurity.com) register here,
 * send heartbeats, and push CRTA chain receipts. Raw data never arrives —
 * only cryptographic receipts and session metadata.
 *
 * Routes (all public — field nodes call these, no Clerk session):
 *   POST /api/nucleus/field/register-node  — first-time VPS registration
 *   POST /api/nucleus/field/heartbeat      — recurring liveness + stats update
 *   POST /api/nucleus/field/receipt        — accept CRTA chain receipt
 *   GET  /api/nucleus/field/nodes          — list registered nodes + status
 *   GET  /api/nucleus/field/topology       — encoder↔decoder topology
 *   GET  /api/nucleus/field/chain          — receipt audit trail (last 200)
 *   GET  /api/nucleus/field/nodes/:nodeId  — single node detail
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";

const router = Router();

// ── In-memory primary store (survives only for process lifetime) ───────────────
// Optional file persistence: set SPIDERCLAW_STATE_DIR env var on long-lived servers.

const STATE_DIR  = process.env.SPIDERCLAW_STATE_DIR ?? "";
const NODES_PATH = STATE_DIR ? `${STATE_DIR}/neurpac-field-nodes.json` : "";
const CHAIN_PATH = STATE_DIR ? `${STATE_DIR}/neurpac-field-chain.json` : "";

function tryReadFile<T>(p: string): T | null {
  if (!p) return null;
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}
function tryWriteFile(p: string, d: unknown): void {
  if (!p) return;
  try {
    fs.mkdirSync(p.split("/").slice(0, -1).join("/"), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(d, null, 2), "utf8");
  } catch { /* non-fatal — file persistence is optional */ }
}

function sha256(s: string): string { return crypto.createHash("sha256").update(s).digest("hex"); }
function hmac256(k: string, d: string): string { return crypto.createHmac("sha256", k).update(d).digest("hex"); }

// ── Node store ────────────────────────────────────────────────────────────────

interface FieldNode {
  nodeId:          string;
  nodeLabel:       string;
  mode:            "encoder" | "decoder";
  registeredAt:    string;
  lastHeartbeatAt: string | null;
  lastReceiptAt:   string | null;
  platform:        string | null;
  uptimeMs:        number;
  sessionsTotal:   number;
  blocksTotal:     number;
  lastChainHead:   string | null;
  status:          "online" | "offline" | "unknown";
  registrationHmac: string;
}

type NodeStore = Record<string, FieldNode>;

// Primary: in-memory Map; seeded from file on first access
const _nodeMap: NodeStore = tryReadFile<NodeStore>(NODES_PATH) ?? {};

function readNodes(): NodeStore { return _nodeMap; }
function saveNodes(): void { tryWriteFile(NODES_PATH, _nodeMap); }

function nodeStatus(node: FieldNode): "online" | "offline" | "unknown" {
  if (!node.lastHeartbeatAt) return "unknown";
  const ageSec = (Date.now() - new Date(node.lastHeartbeatAt).getTime()) / 1000;
  return ageSec < 90 ? "online" : "offline";
}

// ── Receipt chain ─────────────────────────────────────────────────────────────

interface ChainReceipt {
  receiptId:       string;
  type:            string;
  nodeId:          string;
  sessionId:       string;
  chainHead:       string;
  blockCount:      number;
  originalBytes:   number;
  compressionRatio?: number;
  chainValid?:     boolean;
  failedBlocks?:   string[];
  ts:              string;
  nucleusHmac:     string;  // Nucleus binds each receipt into its own chain
}

// Primary: in-memory chain array; seeded from file on startup
const _chain: ChainReceipt[] = tryReadFile<ChainReceipt[]>(CHAIN_PATH) ?? [];

function readChain(): ChainReceipt[] { return _chain; }

function appendReceipt(r: Omit<ChainReceipt, "receiptId" | "nucleusHmac">): ChainReceipt {
  const prevHead = _chain[_chain.length - 1]?.nucleusHmac ?? "0".repeat(64);
  const receiptId = `nfr-${crypto.randomBytes(6).toString("hex")}`;
  const key     = sha256(`${os.hostname()}:nf:${receiptId}:${r.ts}`);
  const payload = JSON.stringify({ receiptId, prevHead, ...r });
  const receipt: ChainReceipt = { receiptId, ...r, nucleusHmac: hmac256(key, payload) };
  _chain.push(receipt);
  if (_chain.length > 500) _chain.splice(0, _chain.length - 500);
  tryWriteFile(CHAIN_PATH, _chain);
  return receipt;
}

// ── POST /api/nucleus/field/register-node ─────────────────────────────────────

router.post("/nucleus/field/register-node", (req: Request, res: Response) => {
  const { nodeId, nodeLabel, mode, platform } =
    req.body as { nodeId?: string; nodeLabel?: string; mode?: string; platform?: string };

  if (!nodeId || !["encoder", "decoder"].includes(mode ?? "")) {
    res.status(400).json({ ok: false, error: "nodeId and mode (encoder|decoder) required" }); return;
  }

  const store = readNodes();
  const existing = store[nodeId];
  const registeredAt = existing?.registeredAt ?? new Date().toISOString();
  const ts = new Date().toISOString();
  const key = sha256(`${os.hostname()}:nf-reg:${nodeId}:${registeredAt}`);
  const payload = JSON.stringify({ nodeId, mode, platform, registeredAt });

  const node: FieldNode = {
    nodeId, nodeLabel: nodeLabel ?? nodeId,
    mode:             mode as "encoder" | "decoder",
    registeredAt,
    lastHeartbeatAt:  existing?.lastHeartbeatAt ?? null,
    lastReceiptAt:    existing?.lastReceiptAt ?? null,
    platform:         platform ?? null,
    uptimeMs:         0,
    sessionsTotal:    existing?.sessionsTotal ?? 0,
    blocksTotal:      existing?.blocksTotal ?? 0,
    lastChainHead:    existing?.lastChainHead ?? null,
    status:           "unknown",
    registrationHmac: hmac256(key, payload),
  };
  _nodeMap[nodeId] = node;
  saveNodes();

  res.json({
    ok: true, nodeId, mode, registeredAt,
    nucleusEndpoints: {
      heartbeat: "/api/nucleus/field/heartbeat",
      receipt:   "/api/nucleus/field/receipt",
      topology:  "/api/nucleus/field/topology",
    },
    receipt: {
      type: "NFREG-CR", nodeId, mode, platform: platform ?? null,
      registeredAt, ts, hmac: node.registrationHmac,
      message: `${mode} node "${nodeLabel ?? nodeId}" registered in Nucleus field topology`,
    },
  });
});

// ── POST /api/nucleus/field/heartbeat ─────────────────────────────────────────
// Also aliased at /api/neurpac/field/heartbeat for field devices configured
// before the nucleus path was standardised.

function handleFieldHeartbeat(req: Request, res: Response): void {
  const { nodeId, nodeLabel, mode, uptimeMs, sessionsTotal, blocksTotal, lastChainHead, ts } =
    req.body as { nodeId?: string; nodeLabel?: string; mode?: string; uptimeMs?: number; sessionsTotal?: number; blocksTotal?: number; lastChainHead?: string; ts?: string };

  if (!nodeId) { res.status(400).json({ ok: false, error: "nodeId required" }); return; }

  const store = readNodes();
  const existing = store[nodeId];
  const now = new Date().toISOString();

  const node: FieldNode = {
    ...(existing ?? {
      registeredAt:    now,
      lastReceiptAt:   null,
      platform:        null,
      registrationHmac: "",
    }),
    nodeId, nodeLabel: nodeLabel ?? existing?.nodeLabel ?? nodeId,
    mode:             (mode ?? existing?.mode ?? "encoder") as "encoder" | "decoder",
    lastHeartbeatAt:  ts ?? now,
    lastChainHead:    lastChainHead ?? existing?.lastChainHead ?? null,
    uptimeMs:         uptimeMs ?? existing?.uptimeMs ?? 0,
    sessionsTotal:    sessionsTotal ?? existing?.sessionsTotal ?? 0,
    blocksTotal:      blocksTotal ?? existing?.blocksTotal ?? 0,
    status:           "online",
  };
  _nodeMap[nodeId] = node;
  saveNodes();

  res.json({ ok: true, nodeId, acknowledged: now });
}

router.post("/nucleus/field/heartbeat", handleFieldHeartbeat);
// Legacy alias: field devices configured before the nucleus path was standardised
router.post("/neurpac/field/heartbeat", handleFieldHeartbeat);

// ── POST /api/nucleus/field/receipt ───────────────────────────────────────────

router.post("/nucleus/field/receipt", (req: Request, res: Response) => {
  const { type, nodeId, sessionId, chainHead, blockCount, originalBytes,
    compressionRatio, chainValid, failedBlocks, ts } =
    req.body as {
      type?: string; nodeId?: string; sessionId?: string; chainHead?: string;
      blockCount?: number; originalBytes?: number; compressionRatio?: number;
      chainValid?: boolean; failedBlocks?: string[]; ts?: string;
    };

  if (!nodeId || !sessionId || !chainHead) {
    res.status(400).json({ ok: false, error: "nodeId, sessionId, chainHead required" }); return;
  }

  if (_nodeMap[nodeId]) {
    _nodeMap[nodeId].lastReceiptAt = ts ?? new Date().toISOString();
    if (chainHead) _nodeMap[nodeId].lastChainHead = chainHead;
    saveNodes();
  }

  const receipt = appendReceipt({
    type:            type ?? "FIELD-RECEIPT",
    nodeId, sessionId, chainHead,
    blockCount:      blockCount ?? 0,
    originalBytes:   originalBytes ?? 0,
    compressionRatio, chainValid, failedBlocks,
    ts:              ts ?? new Date().toISOString(),
  });

  res.json({ ok: true, receiptId: receipt.receiptId, nucleusHmac: receipt.nucleusHmac });
});

// ── GET /api/nucleus/field/nodes ──────────────────────────────────────────────

router.get("/nucleus/field/nodes", (_req: Request, res: Response) => {
  const store  = readNodes();
  const nodes  = Object.values(store).map(n => ({ ...n, status: nodeStatus(n) }));
  const online = nodes.filter(n => n.status === "online").length;
  res.json({
    ok: true, count: nodes.length, online,
    encoders: nodes.filter(n => n.mode === "encoder").length,
    decoders: nodes.filter(n => n.mode === "decoder").length,
    nodes:    nodes.sort((a, b) => (b.lastHeartbeatAt ?? "") > (a.lastHeartbeatAt ?? "") ? 1 : -1),
  });
});

// ── GET /api/nucleus/field/nodes/:nodeId ──────────────────────────────────────

router.get("/nucleus/field/nodes/:nodeId", (req: Request, res: Response) => {
  const nodeId = req.params["nodeId"] as string;
  const node   = _nodeMap[nodeId];
  if (!node) { res.status(404).json({ ok: false, error: "node not found" }); return; }
  const chain = readChain().filter(r => r.nodeId === nodeId).slice(-20);
  res.json({ ok: true, node: { ...node, status: nodeStatus(node) }, recentReceipts: chain });
});

// ── GET /api/nucleus/field/topology ───────────────────────────────────────────

router.get("/nucleus/field/topology", (_req: Request, res: Response) => {
  const store    = readNodes();
  const nodes    = Object.values(store).map(n => ({ ...n, status: nodeStatus(n) }));
  const encoders = nodes.filter(n => n.mode === "encoder");
  const decoders = nodes.filter(n => n.mode === "decoder");
  const chain    = readChain();

  // Compute per-node stats from chain
  const stats: Record<string, { receipts: number; totalBlocks: number; lastTs: string | null; lastRatio: number | null }> = {};
  for (const r of chain) {
    if (!stats[r.nodeId]) stats[r.nodeId] = { receipts: 0, totalBlocks: 0, lastTs: null, lastRatio: null };
    stats[r.nodeId].receipts     += 1;
    stats[r.nodeId].totalBlocks  += r.blockCount ?? 0;
    stats[r.nodeId].lastTs        = r.ts;
    if (r.compressionRatio) stats[r.nodeId].lastRatio = r.compressionRatio;
  }

  res.json({
    ok: true, ts: new Date().toISOString(),
    summary: {
      totalNodes:     nodes.length,
      onlineNodes:    nodes.filter(n => n.status === "online").length,
      totalReceipts:  chain.length,
      encoderNodes:   encoders.length,
      decoderNodes:   decoders.length,
    },
    encoders: encoders.map(n => ({ ...n, chainStats: stats[n.nodeId] ?? null })),
    decoders: decoders.map(n => ({ ...n, chainStats: stats[n.nodeId] ?? null })),
    flow: encoders.flatMap(enc =>
      decoders.map(dec => ({
        from: enc.nodeId, to: dec.nodeId,
        fromLabel: enc.nodeLabel, toLabel: dec.nodeLabel,
        active: enc.status === "online" && dec.status === "online",
      }))
    ),
    nucleusNode: {
      nodeId:    `nucleus-${os.hostname()}`,
      nodeLabel: "Nucleus (hosted)",
      host:      os.hostname(),
      chainDepth: chain.length,
      ts:        new Date().toISOString(),
    },
  });
});

// ── GET /api/nucleus/field/chain ──────────────────────────────────────────────

router.get("/nucleus/field/chain", (req: Request, res: Response) => {
  const all    = readChain();
  const limit  = Math.min(200, parseInt(String(req.query.limit ?? "50"), 10));
  const nodeId = req.query.nodeId as string | undefined;
  const filtered = nodeId ? all.filter(r => r.nodeId === nodeId) : all;
  res.json({
    ok: true, total: all.length, returned: Math.min(filtered.length, limit),
    chain: filtered.slice(-limit).reverse(),
  });
});

export default router;
