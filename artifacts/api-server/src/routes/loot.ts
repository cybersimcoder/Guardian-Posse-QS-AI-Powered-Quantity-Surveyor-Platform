/**
 * Guardian Posse™ Loot Ingest API
 * Receives loot artifacts from Pi2 field nodes (HaK5 / OMG Cable / Bash Bunny).
 * Processes with AI to produce compliance-mapped evidence artifacts.
 *
 * Routes:
 *   POST /api/loot/ingest              — Pi2 loot-sync.sh posts here (requireApiKey)
 *   GET  /api/loot/list                — list captured artifacts (requireClerkAuth)
 *   GET  /api/loot/:id                 — fetch a specific artifact (requireClerkAuth)
 *   GET  /api/loot/pcap/list           — list PCAP files on Hub disk (requireClerkAuth)
 *   GET  /api/loot/pcap/download/:filename — stream a PCAP file (requireClerkAuth)
 *
 * Auth split:
 *   Machine-to-machine (Pi nodes, loot-sync.sh): requireApiKey via x-api-key header
 *   Browser dashboard (LootViewer): requireClerkAuth via Clerk session JWT
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { requireApiKey } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";

export const lootRouter = Router();

const PCAP_DIR = process.env.PCAP_DIR ?? "/var/gp/pcap";

// ── Local Clerk auth gate ─────────────────────────────────────────────────────
// Mirrors the pattern in legal-verify.ts — signed-in user only, no admin gate.
// Defensive: if Clerk middleware is absent (e.g. integration test env) getAuth
// may throw; we catch and return 401 so the route stays fail-closed.
function requireClerkAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    const auth = getAuth(req);
    const userId = auth?.userId ?? null;
    if (!userId) {
      res.status(401).json({ error: "Authentication required. Please sign in." });
      return;
    }
    (req as any).clerkUserId = userId;
    next();
  } catch {
    res.status(401).json({ error: "Authentication required." });
  }
}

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

// ── POST /ingest — machine-to-machine (Pi node → Hub) ────────────────────────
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

// ── GET /list — browser dashboard (Clerk session required) ────────────────────
lootRouter.get("/list", requireClerkAuth, (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: lootStore.length,
    artifacts: [...lootStore].reverse(), // newest first
  });
});

// ── GET /pcap/list — list PCAP files on Hub disk ──────────────────────────────
// O_NOFOLLOW on each open prevents TOCTOU symlink-swap attacks: the lstat and
// the subsequent hash/stat are performed on the same file descriptor, not two
// separate pathname lookups with a race window between them.
lootRouter.get("/pcap/list", requireClerkAuth, (_req: Request, res: Response) => {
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
    pcaps = files.flatMap(filename => {
      const fullPath = path.join(PCAP_DIR, filename);

      // Security: open with O_NOFOLLOW so the kernel rejects symlinks atomically.
      // If the open succeeds, we fstat the fd we hold — no race window.
      let fd: number;
      try {
        fd = fs.openSync(fullPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      } catch {
        return []; // ELOOP = symlink target; ENOENT/EACCES = gone/denied — skip
      }

      let fdStat: fs.Stats;
      try {
        fdStat = fs.fstatSync(fd);
        if (!fdStat.isFile()) { fs.closeSync(fd); return []; }
      } catch {
        try { fs.closeSync(fd); } catch { /* ignore */ }
        return [];
      }

      // Compute SHA-256 of first 64 KB for quick fingerprint
      let sha256 = "computing";
      try {
        const buf = Buffer.alloc(Math.min(65536, fdStat.size));
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        sha256 = crypto.createHash("sha256").update(buf.subarray(0, bytesRead)).digest("hex");
      } catch { /* skip hash on read error */ } finally {
        try { fs.closeSync(fd); } catch { /* ignore */ }
      }

      // Extract nodeId from filename pattern: ptp-<ts>.pcap, sharkjack-<ts>.pcap, etc.
      const nodeMatch = filename.match(/^([a-z-]+)-\d+/);
      const nodeId = nodeMatch ? nodeMatch[1] : undefined;

      return [{
        filename,
        sizeBytes: fdStat.size,
        sha256,
        capturedAt: fdStat.mtime.toISOString(),
        nodeId,
      }];
    }).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)); // newest first
  } catch (err) {
    console.error("[loot] pcap/list error:", err);
    return res.status(500).json({ error: "Failed to read PCAP directory" });
  }

  return res.json({ ok: true, count: pcaps.length, pcaps, pcapDir: PCAP_DIR });
});

// ── GET /pcap/download/:filename — stream a PCAP file ────────────────────────
// Opens the file with O_NOFOLLOW + O_RDONLY and streams from the same fd that
// was validated with fstatSync, closing the race window between validation and
// access that a lstatSync + separate open would create.
lootRouter.get("/pcap/download/:filename", requireClerkAuth, (req: Request, res: Response) => {
  const raw = req.params["filename"];
  const filename = Array.isArray(raw) ? raw[0]! : raw;

  // Security: basename + allowlist pattern prevents path traversal via ../
  const safe = path.basename(filename);
  if (safe !== filename || !safe.match(/^[\w\-.]+\.(pcap|pcapng)$/)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const fullPath = path.join(PCAP_DIR, safe);

  // Security: open with O_NOFOLLOW — kernel atomically rejects symlinks.
  // fstatSync on the held fd (not a fresh pathname lookup) verifies type.
  let fd: number;
  try {
    fd = fs.openSync(fullPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  } catch {
    return res.status(404).json({ error: "PCAP file not found", filename: safe });
  }

  let fdStat: fs.Stats;
  try {
    fdStat = fs.fstatSync(fd);
  } catch {
    try { fs.closeSync(fd); } catch { /* ignore */ }
    return res.status(500).json({ error: "File stat failed" });
  }

  if (!fdStat.isFile()) {
    try { fs.closeSync(fd); } catch { /* ignore */ }
    return res.status(403).json({ error: "Access denied", filename: safe });
  }

  res.set({
    "Content-Type":        "application/vnd.tcpdump.pcap",
    "Content-Disposition": `attachment; filename="${safe}"`,
    "Content-Length":      String(fdStat.size),
  });

  // Stream from the validated fd — autoClose lets Node close it when done.
  const stream = fs.createReadStream(fullPath, { fd, autoClose: true });
  stream.pipe(res);
  stream.on("error", err => {
    console.error("[loot] pcap stream error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Stream error" });
  });
});

// ── GET /:id ──────────────────────────────────────────────────────────────────
lootRouter.get("/:id", requireClerkAuth, (req: Request, res: Response) => {
  const artifact = lootStore.find(a => a.id === req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found", id: req.params.id });
  return res.json({ ok: true, artifact });
});
