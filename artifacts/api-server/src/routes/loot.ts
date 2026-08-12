/**
 * Guardian Posse™ Loot Ingest API
 * Receives loot artifacts from Pi2 field nodes (HaK5 / OMG Cable / Bash Bunny).
 * Processes with AI to produce compliance-mapped evidence artifacts.
 *
 * Routes:
 *   POST /api/loot/ingest              — Pi2 loot-sync.sh posts here (requireApiKey)
 *   POST /api/loot/pcap/upload         — Pi2 posts raw PCAP binary here (requireApiKey)
 *   GET  /api/loot/list                — list captured artifacts (requireClerkAuth)
 *   GET  /api/loot/:id                 — fetch a specific artifact (requireClerkAuth)
 *   GET  /api/loot/pcap/list           — list PCAP files on Hub disk (public — dashboard poll)
 *   GET  /api/loot/pcap/download/:filename — stream a PCAP file (requireApiKey)
 *
 * Auth split:
 *   Machine-to-machine (Pi nodes, loot-sync.sh): requireApiKey via x-api-key OR Bearer header
 *   Browser dashboard (LootViewer): sends API key as Bearer — same requireApiKey gate
 *   /pcap/list is intentionally public for hub dashboard polling (read-only metadata only)
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { requireApiKey } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";
import { db } from "@workspace/db";
import { lootArtifactsTable } from "@workspace/db/schema";
import { desc, eq } from "drizzle-orm";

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

// ── Dual auth gate: API key OR Clerk session ──────────────────────────────────
// Used on PCAP download so both Pi field nodes (API key) and browser LootViewer
// (Clerk session JWT via Bearer) can stream PCAP files.
// Priority: API key first (fast path for M2M), then Clerk (browser session).
function requireApiKeyOrClerk(req: Request, res: Response, next: NextFunction): void {
  const apiKey = process.env["KOJIE_API_KEY"];
  if (apiKey) {
    const authHeader = req.headers["authorization"] ?? "";
    const xApiKey    = req.headers["x-api-key"] ?? "";
    const bearerKey  = typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;
    if (bearerKey === apiKey || xApiKey === apiKey) {
      return next();
    }
  }
  // Fall through to Clerk session check
  try {
    const auth = getAuth(req);
    const userId = auth?.userId ?? null;
    if (userId) {
      (req as any).clerkUserId = userId;
      return next();
    }
  } catch { /* Clerk unavailable — fall through to 401 */ }
  res.status(401).json({ error: "Authentication required." });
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

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Convert a DB row to the LootArtifact wire shape the frontend expects. */
function rowToArtifact(row: typeof lootArtifactsTable.$inferSelect): LootArtifact {
  return {
    id:              row.lootId,
    timestamp:       row.timestamp,
    device:          row.device,
    fileCount:       row.fileCount,
    nodeId:          row.nodeId,
    summary:         row.summary,
    complianceFlags: parseJsonArray(row.complianceFlags),
    cmmc:            parseJsonArray(row.cmmc),
    nist:            parseJsonArray(row.nist),
    crtaTag:         row.crtaTag,
    createdAt:       row.createdAt.toISOString(),
  };
}

// ── POST /ingest — machine-to-machine (Pi node → Hub) ────────────────────────
lootRouter.post("/ingest", requireApiKey, async (req: Request, res: Response) => {
  const body = req.body as LootIngestBody;
  if (!body.timestamp || !body.device) {
    return res.status(400).json({ error: "timestamp and device are required" });
  }

  const id = `LOOT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const crtaTag = `LOOT-CR-${id}`;

  let summary = `${body.fileCount ?? 0} files captured from ${body.device}`;
  let complianceFlags: string[] = ["manual-review-required"];
  let cmmc: string[] = [];
  let nist: string[] = [];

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

  try {
    await db.insert(lootArtifactsTable).values({
      lootId:          id,
      timestamp:       body.timestamp,
      device:          body.device,
      fileCount:       body.fileCount ?? 0,
      nodeId:          body.nodeId ?? "pi2-unknown",
      summary,
      complianceFlags: JSON.stringify(complianceFlags),
      cmmc:            JSON.stringify(cmmc),
      nist:            JSON.stringify(nist),
      crtaTag,
    });
  } catch (err) {
    console.error("[loot] DB insert failed:", err);
    return res.status(500).json({ error: "Failed to persist loot artifact" });
  }

  const artifact: LootArtifact = {
    id,
    timestamp:       body.timestamp,
    device:          body.device,
    fileCount:       body.fileCount ?? 0,
    nodeId:          body.nodeId ?? "pi2-unknown",
    summary,
    complianceFlags,
    cmmc,
    nist,
    crtaTag,
    createdAt:       new Date().toISOString(),
  };

  console.log(`[loot] ingested ${id} from ${body.device} (${body.fileCount} files)`);

  return res.json({
    ok: true,
    artifact,
    message: "Loot artifact ingested and compliance-mapped",
  });
});

// ── GET /list — browser dashboard (Clerk session required) ───────────────────
lootRouter.get("/list", requireClerkAuth, async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(lootArtifactsTable)
      .orderBy(desc(lootArtifactsTable.createdAt));

    const artifacts = rows.map(rowToArtifact);
    return res.json({ ok: true, count: artifacts.length, artifacts });
  } catch (err) {
    console.error("[loot] DB list failed:", err);
    return res.status(500).json({ error: "Failed to retrieve loot artifacts" });
  }
});

// ── GET /pcap/list — list PCAP files on Hub disk (public — dashboard poll) ────
// Returns metadata only (filename, size, sha256Partial, capturedAt) — no file
// contents are exposed. O_NOFOLLOW on each open prevents TOCTOU symlink attacks.
lootRouter.get("/pcap/list", (_req: Request, res: Response) => {
  if (!fs.existsSync(PCAP_DIR)) {
    return res.json({ ok: true, pcaps: [], pcapDir: PCAP_DIR, note: "PCAP directory not yet created — run pcap_start from SpiderClaw C2" });
  }

  let pcaps: {
    filename: string;
    sizeBytes: number;
    sha256Partial: string;
    capturedAt: string;
    nodeId?: string;
  }[] = [];

  try {
    const files = fs.readdirSync(PCAP_DIR).filter(f => f.endsWith(".pcap") || f.endsWith(".pcapng"));
    pcaps = files.flatMap(filename => {
      const fullPath = path.join(PCAP_DIR, filename);

      let fd: number;
      try {
        fd = fs.openSync(fullPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      } catch {
        return [];
      }

      let fdStat: fs.Stats;
      try {
        fdStat = fs.fstatSync(fd);
        if (!fdStat.isFile()) { fs.closeSync(fd); return []; }
      } catch {
        try { fs.closeSync(fd); } catch { /* ignore */ }
        return [];
      }

      let sha256Partial = "computing";
      try {
        const buf = Buffer.alloc(Math.min(65536, fdStat.size));
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        sha256Partial = crypto.createHash("sha256").update(buf.subarray(0, bytesRead)).digest("hex");
      } catch { /* skip hash on read error */ }

      const nodeMatch = filename.match(/^([a-z-]+)-\d+/);
      const nodeId = nodeMatch ? nodeMatch[1] : undefined;

      return [{
        filename,
        sizeBytes: fdStat.size,
        sha256Partial,
        capturedAt: fdStat.mtime.toISOString(),
        nodeId,
      }];
    }).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch (err) {
    console.error("[loot] pcap/list error:", err);
    return res.status(500).json({ error: "Failed to read PCAP directory" });
  }

  return res.json({ ok: true, count: pcaps.length, pcaps, pcapDir: PCAP_DIR });
});

// ── POST /pcap/upload — Pi2 loot-sync.sh posts raw PCAP binary here ──────────
lootRouter.post("/pcap/upload", requireApiKey, (req: Request, res: Response) => {
  const rawFilename =
    (req.query["filename"] as string | undefined) ||
    (req.headers["x-pcap-filename"] as string | undefined) ||
    "";
  const filename = rawFilename;
  const safe = path.basename(filename);
  if (safe !== filename || !safe.match(/^[\w\-.]+\.(pcap|pcapng)$/)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  if (!fs.existsSync(PCAP_DIR)) {
    try { fs.mkdirSync(PCAP_DIR, { recursive: true }); } catch { /* ignore */ }
  }

  const fullPath = path.join(PCAP_DIR, safe);
  const bodyBuf: Buffer | undefined = req.body instanceof Buffer ? req.body : undefined;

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

  if (bodyBuf) { writeBody(bodyBuf); return; }

  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => writeBody(Buffer.concat(chunks)));
  req.on("error", (err: Error) => {
    console.error("[loot] pcap/upload req error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Upload interrupted" });
  });
});

// ── GET /pcap/download/:filename — stream a PCAP file (API key or Clerk) ─────
// Accepts both KOJIE_API_KEY Bearer/x-api-key (Pi nodes, tests, loot-sync.sh)
// and a Clerk session JWT (browser LootViewer). O_NOFOLLOW closes the TOCTOU
// race between validation and the read.
lootRouter.get("/pcap/download/:filename", requireApiKeyOrClerk, (req: Request, res: Response) => {
  const raw = req.params["filename"];
  const filename = Array.isArray(raw) ? raw[0]! : raw;

  const safe = path.basename(filename);
  if (safe !== filename || !safe.match(/^[\w\-.]+\.(pcap|pcapng)$/)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  const fullPath = path.join(PCAP_DIR, safe);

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

  const stream = fs.createReadStream(fullPath, { fd, autoClose: true });
  stream.pipe(res);
  stream.on("error", err => {
    console.error("[loot] pcap stream error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Stream error" });
  });
});

// ── GET /:id — browser dashboard (Clerk session required) ────────────────────
lootRouter.get("/:id", requireClerkAuth, async (req: Request, res: Response) => {
  try {
    const rawId = req.params["id"];
    const lootId: string = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");

    const rows = await db
      .select()
      .from(lootArtifactsTable)
      .where(eq(lootArtifactsTable.lootId, lootId))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: "Artifact not found", id: lootId });
    }
    return res.json({ ok: true, artifact: rowToArtifact(rows[0]!) });
  } catch (err) {
    console.error("[loot] DB fetch failed:", err);
    return res.status(500).json({ error: "Failed to retrieve loot artifact" });
  }
});
