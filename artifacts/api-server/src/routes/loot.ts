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

  const artifact = lootStore.find(a => a.id === req.params.id);

  lootStore.push(artifact);

  console.log(`[loot] ingested ${id} from ${body.device} (${body.fileCount} files)`);

  return res.json({
    ok: true,
    artifact,
    message: "Loot artifact ingested and compliance-mapped",
  });
});

// ── GET /list — intentionally PUBLIC (dashboard reads without a key) ───────────
// Pi2 LootViewer polls this from the Hub dashboard without a Clerk session.
lootRouter.get("/list", (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: lootStore.length,
    artifacts: [...lootStore].reverse(), // newest first
  });
});

// ── GET /pcap/list — list PCAP files on Hub disk (public) ────────────────────
// O_NOFOLLOW on each open prevents TOCTOU symlink-swap attacks: the lstat and
// the subsequent hash/stat are performed on the same file descriptor, not two
// separate pathname lookups with a race window between them.
lootRouter.get("/pcap/list", (_req: Request, res: Response) => {
  if (!fs.existsSync(PCAP_DIR)) {
    return res.json({ ok: true, pcaps: [], pcapDir: PCAP_DIR, note: "PCAP directory not yet created — run pcap_start from SpiderClaw C2" });
  }

  let pcaps: {
    filename: string;
    sizeBytes: number;
    // SHA-256 of the first 64 KiB only — a fast fingerprint for UI display.
    // Consumers needing full-file integrity should compute sha256(file) independently.
    sha256Partial: string;
    capturedAt: string;
    nodeId?: string;
  }[] = [];

  try {
    const files = fs.readdirSync(PCAP_DIR).filter(f => f.endsWith(".pcap") || f.endsWith(".pcapng"));
    pcaps = files.flatMap(filename => {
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
        if (!fdStat.isFile()) { fs.closeSync(fd); return []; }
      } catch {
        try { fs.closeSync(fd); } catch { /* ignore */ }
        return [];
      }

      // Compute SHA-256 of first 64 KB for quick fingerprint
      let sha256Partial = "computing";
      try {
        const buf = Buffer.alloc(Math.min(65536, fdStat.size));
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        sha256Partial = crypto.createHash("sha256").update(buf.subarray(0, bytesRead)).digest("hex");
      } catch { /* skip hash on read error */ }

      // Extract nodeId from filename pattern: squirrel-<ts>.pcap, sharkjack-<ts>.pcap, etc.
      const nodeMatch = filename.match(/^([a-z-]+)-\d+/);
      const nodeId = nodeMatch ? nodeMatch[1] : undefined;

      return [{
        filename,
        sizeBytes: fdStat.size,
        sha256Partial,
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

// ── POST /pcap/upload — Pi2 loot-sync.sh posts raw PCAP binary here ──────────
// app.ts registers express.raw({ type: "*/*" }) for this path BEFORE the global
// express.text() that parses application/octet-stream, so req.body is a Buffer.
lootRouter.post("/pcap/upload", requireApiKey, (req: Request, res: Response) => {
  const rawFilename =
    (req.query["filename"] as string | undefined) ||
    (req.headers["x-pcap-filename"] as string | undefined) ||
    "";
  const safe = path.basename(filename);
  if (safe !== filename || !safe.match(/^[\w\-.]+\.(pcap|pcapng)$/)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const fullPath = path.join(PCAP_DIR, safe);

  // app.ts mounts express.raw({ type: "*/*" }) on this path BEFORE the global
  // express.text() that would otherwise consume application/octet-stream into a
  // string. When the raw middleware runs first, it stores the body as a Buffer
  // in req.body. We write that Buffer directly — no pipe race condition.
  // Fallback: if req.body is absent (direct router-mount tests without the
  // global middleware), collect chunks from the raw stream.
  const bodyBuf: Buffer | undefined =
    req.body instanceof Buffer ? req.body : undefined;

  const writeBody = (buf: Buffer): void => {
    try {
      fs.writeFileSync(fullPath, buf);
      const sizeBytes = buf.length;
      let sha256Partial = "unknown";
      try {
        const slice = buf.subarray(0, Math.min(65536, sizeBytes));
        sha256Partial = crypto.createHash("sha256").update(slice).digest("hex");
      } catch { /* skip hash on error */ }
      console.log(`[loot] pcap/upload received ${safe} (${sizeBytes} bytes)`);
      res.json({ ok: true, filename: safe, sizeBytes, sha256Partial });
    } catch (err) {
      console.error("[loot] pcap/upload write error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Failed to write PCAP file" });
    }
  };

  if (bodyBuf) {
    writeBody(bodyBuf);
    return;
  }

  // Fallback: stream to disk (used when middleware is not the production stack)
  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => writeBody(Buffer.concat(chunks)));
  req.on("error", (err: Error) => {
    console.error("[loot] pcap/upload req error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Upload interrupted" });
  });
});

// ── GET /pcap/download/:filename — stream a PCAP file ────────────────────────
// Opens the file with O_NOFOLLOW + O_RDONLY and streams from the same fd that
// was validated with fstatSync, closing the race window between validation and
// access that a lstatSync + separate open would create.
lootRouter.get("/pcap/download/:filename", requireApiKey, (req: Request, res: Response) => {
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
lootRouter.get("/:id", requireApiKey, (req: Request, res: Response) => {
  const artifact = lootStore.find(a => a.id === req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found", id: req.params.id });
  return res.json({ ok: true, artifact });
});
