/**
 * Guardian Posse™ Loot Ingest API
 * Receives loot artifacts from Pi2 field nodes (HaK5 / OMG Cable / Bash Bunny).
 * Processes with AI to produce compliance-mapped evidence artifacts.
 *
 * Routes:
 *   POST /api/loot/ingest  — Pi2 loot-sync.sh posts here on device connect
 *   GET  /api/loot/list    — list all captured artifacts (auditor view)
 *   GET  /api/loot/:id     — fetch a specific artifact
 */

import { Router, type Request, type Response } from "express";
import { requireApiKey } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";

export const lootRouter = Router();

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

// ── GET /list ─────────────────────────────────────────────────────────────────
lootRouter.get("/list", requireApiKey, (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: lootStore.length,
    artifacts: [...lootStore].reverse(), // newest first
  });
});

// ── GET /:id ──────────────────────────────────────────────────────────────────
lootRouter.get("/:id", requireApiKey, (req: Request, res: Response) => {
  const artifact = lootStore.find(a => a.id === req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found", id: req.params.id });
  return res.json({ ok: true, artifact });
});
