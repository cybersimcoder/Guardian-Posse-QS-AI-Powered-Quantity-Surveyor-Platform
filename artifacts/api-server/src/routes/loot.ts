/**
 * Guardian Posse™ Loot Ingest API
 * Receives loot artifacts from Pi2 field nodes (HaK5 / OMG Cable / Bash Bunny).
 * Processes with AI to produce compliance-mapped evidence artifacts.
 *
 * Routes:
 *   POST /api/loot/ingest              — Pi2 loot-sync.sh posts here on device connect
 *   GET  /api/loot/list                — list all captured artifacts (public for dashboard)
 *   GET  /api/loot/:id                 — fetch a specific artifact
 *   GET  /api/loot/pcap/list           — list PCAP files on Hub disk (public for dashboard)
 *   GET  /api/loot/pcap/download/:filename — stream a PCAP file (requires API key)
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { requireApiKey } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";

export const lootRouter = Router();

const PCAP_DIR = process.env.PCAP_DIR ?? "/var/gp/pcap";

interface LootIngestBody {
  timestamp: string;
  device: string;
  fileCount: number;
  nodeId?: string;
  raw?: string;
  files?: string[];
}

interface LootArtifact {
  id: string;
  timestamp: string;
  device: string;
  fileCount: number;
  nodeId: string;
  summary: string;
  complianceFlags: string[];
  cmmc: string[];
  nist: string[];
  crtaTag: string;
  createdAt: string;
}

// In-memory store — persists across requests for the lifetime of the process.
// Replace with a DB table (loot_artifacts) when ready to add persistence.
const lootStore: LootArtifact[] = [];

// ── POST /ingest ──────────────────────────────────────────────────────────────
lootRouter.post("/ingest", requireApiKey, async (req: Request, res: Response) => {
  const body = req.body as LootIngestBody;
  if (!body.timestamp || !body.device) {
    return res.status(400).json({ error: "timestamp and device are required" });
  }

  const id = `LOOT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const crtaTag = `LOOT-CR-${id}`;

  // Default values before AI enrichment
  let summary = `${body.fileCount ?? 0} files captured from ${body.device}`;
  let complianceFlags: string[] = ["manual-review-required"];
  let cmmc: string[] = [];
  let nist: string[] = [];

  // AI compliance mapping — graceful fallback if unavailable
  try {
    const resp = await chat<{ summary?: string; flags?: string[]; cmmc?: string[]; nist?: string[] }>(
      [
        {
          role: "system",
          content: `You are a CMMC Level 2 compliance analyst reviewing security assessment output.
Given a field device loot capture summary, return JSON with:
{"summary":"one concise sentence ≤ 120 chars","flags":["credential-exposure","network-map","unauthorized-access-attempt","pii-risk","configuration-data"],"cmmc":["AC.L1-3.1.1"],"nist":["3.1.1"]}
Only include flags and controls that are genuinely relevant.`,
        },
        {
          role: "user",
          content: `Device: ${body.device}\nNode: ${body.nodeId ?? "pi2-field"}\nFiles: ${body.fileCount ?? 0}\nPreview: ${(body.raw ?? "").slice(0, 500)}`,
        },
      ],
      { jsonMode: true },
    );

    const parsed = resp.json;
    if (parsed?.summary) summary = parsed.summary;
    if (Array.isArray(parsed?.flags)) complianceFlags = parsed.flags!;
    if (Array.isArray(parsed?.cmmc)) cmmc = parsed.cmmc!;
    if (Array.isArray(parsed?.nist)) nist = parsed.nist!;
  } catch {
    // Non-fatal — loot is stored regardless of AI availability
  }

  const artifact: LootArtifact = {
    id,
    timestamp: body.timestamp,
    device: body.device,
    fileCount: body.fileCount ?? 0,
    nodeId: body.nodeId ?? "pi2-unknown",
    summary,
    complianceFlags,
    cmmc,
    nist,
    crtaTag,
    createdAt: new Date().toISOString(),
  };

  lootStore.push(artifact);

  console.log(`[loot] ingested ${id} from ${body.device} (${body.fileCount} files)`);

  return res.json({
    ok: true,
    artifact,
    message: "Loot artifact ingested and compliance-mapped",
  });
});

// ── GET /list — public for dashboard (no auth required) ──────────────────────
lootRouter.get("/list", (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: lootStore.length,
    artifacts: [...lootStore].reverse(), // newest first
  });
});

// ── GET /pcap/list — list PCAP files on Hub disk ──────────────────────────────
lootRouter.get("/pcap/list", (_req: Request, res: Response) => {
  if (!fs.existsSync(PCAP_DIR)) {
    return res.json({ ok: true, pcaps: [], pcapDir: PCAP_DIR, note: "PCAP directory not yet created — run pcap_start from SpiderClaw C2" });
  }

  let pcaps: {
    filename: string;
    sizeBytes: number;
    sha256: string;
    capturedAt: string;
    nodeId?: string;
  }[] = [];

  try {
    const files = fs.readdirSync(PCAP_DIR).filter(f => f.endsWith(".pcap") || f.endsWith(".pcapng"));
    pcaps = files.map(filename => {
      const fullPath = path.join(PCAP_DIR, filename);
      const stat = fs.statSync(fullPath);
      // Compute SHA-256 of first 64 KB for quick fingerprint (full hash too slow on large captures)
      let sha256 = "computing";
      try {
        const buf = Buffer.alloc(Math.min(65536, stat.size));
        const fd = fs.openSync(fullPath, "r");
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        sha256 = crypto.createHash("sha256").update(buf.subarray(0, bytesRead)).digest("hex");
      } catch { /* skip hash on permission error */ }

      // Extract nodeId from filename pattern: ptp-<ts>.pcap, sharkjack-<ts>.pcap, etc.
      const nodeMatch = filename.match(/^([a-z-]+)-\d+/);
      const nodeId = nodeMatch ? nodeMatch[1] : undefined;

      return {
        filename,
        sizeBytes: stat.size,
        sha256,
        capturedAt: stat.mtime.toISOString(),
        nodeId,
      };
    }).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)); // newest first
  } catch (err) {
    console.error("[loot] pcap/list error:", err);
    return res.status(500).json({ error: "Failed to read PCAP directory" });
  }

  return res.json({ ok: true, count: pcaps.length, pcaps, pcapDir: PCAP_DIR });
});

// ── GET /pcap/download/:filename — stream a PCAP file ────────────────────────
lootRouter.get("/pcap/download/:filename", requireApiKey, (req: Request, res: Response) => {
  const raw = req.params["filename"];
  const filename = Array.isArray(raw) ? raw[0]! : raw;

  // Security: prevent path traversal
  const safe = path.basename(filename);
  if (safe !== filename || !safe.match(/^[\w\-.]+\.(pcap|pcapng)$/)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const fullPath = path.join(PCAP_DIR, safe);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: "PCAP file not found", filename: safe });
  }

  const stat = fs.statSync(fullPath);
  res.set({
    "Content-Type":        "application/vnd.tcpdump.pcap",
    "Content-Disposition": `attachment; filename="${safe}"`,
    "Content-Length":      String(stat.size),
    "X-GP-PCAP-Dir":      PCAP_DIR,
  });

  const stream = fs.createReadStream(fullPath);
  stream.pipe(res);
  stream.on("error", err => {
    console.error("[loot] pcap stream error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Stream error" });
  });
});

// ── GET /:id ──────────────────────────────────────────────────────────────────
lootRouter.get("/:id", requireApiKey, (req: Request, res: Response) => {
  const artifact = lootStore.find(a => a.id === req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found", id: req.params.id });
  return res.json({ ok: true, artifact });
});
