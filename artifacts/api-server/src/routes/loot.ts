/**
 * Guardian Posse™ Loot Ingest API
 * Receives loot artifacts from Pi2 field nodes (HaK5 / OMG Cable / Bash Bunny).
 * Processes with AI to produce compliance-mapped evidence artifacts.
 *
 * Routes:
 *   POST /api/loot/ingest              — Pi2 loot-sync.sh posts here (requireApiKey)
 *   POST /api/loot/pcap/upload         — Pi2 posts raw PCAP binary here (requireApiKey)
 *   GET  /api/loot/list                — list global artifacts (GP superadmin)
 *   GET  /api/loot/:id                 — fetch a global artifact (GP superadmin)
 *   GET  /api/loot/pcap/list           — list global PCAP metadata (GP superadmin)
 *   GET  /api/loot/pcap/download/:filename — stream a PCAP file (GP superadmin)
 *
 * Auth split:
 *   Machine-to-machine (Pi nodes, loot-sync.sh): requireApiKey via x-api-key OR Bearer header
 *   Global loot metadata and bytes are restricted to the GP platform superadmin.
 *   They are not tenant/customer-owned records. Upload remains machine-key-only.
 *   Local disk durability depends on the Hub host; autoscale instance storage is
 *   not a durable cloud archive.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { requireApiKey } from "../middleware/security.js";
import { requirePiGlobalOperatorAdmin } from "../middleware/piOperatorAdmin.js";
import { chat } from "../lib/aiClient.js";
import { db } from "@workspace/db";
import { lootArtifactsTable } from "@workspace/db/schema";
import { desc, eq } from "drizzle-orm";

export const lootRouter = Router();

const PCAP_DIR = process.env.PCAP_DIR ?? "/var/gp/pcap";
const MAX_PCAP_BYTES = 100 * 1024 * 1024;
const PCAP_RETENTION_NOTICE =
  "Saved to this Hub's configured local filesystem only; retention and backups depend on the host. Autoscale instance disk is not durable cloud storage.";

function isSafePcapFilename(filename: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(?:pcap|pcapng)$/i.test(filename) &&
    !filename.includes("..");
}

function sha256Buffer(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function sha256Fd(fd: number, size: number): string {
  const hash = crypto.createHash("sha256");
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let offset = 0;
  while (offset < size) {
    const bytesRead = fs.readSync(fd, buffer, 0, Math.min(buffer.length, size - offset), offset);
    if (bytesRead === 0) throw new Error("PCAP file ended before its recorded size");
    hash.update(buffer.subarray(0, bytesRead));
    offset += bytesRead;
  }
  return hash.digest("hex");
}

function inspectExistingPcap(filename: string): { sizeBytes: number; sha256: string } | null {
  let fd: number;
  try {
    fd = fs.openSync(
      path.join(PCAP_DIR, filename),
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW,
    );
  } catch {
    return null;
  }
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size <= 0) return null;
    const sha256 = sha256Fd(fd, stat.size);
    fs.fsyncSync(fd);
    return { sizeBytes: stat.size, sha256 };
  } finally {
    fs.closeSync(fd);
  }
}

function fsyncPcapDirectory(): void {
  const dirFd = fs.openSync(PCAP_DIR, fs.constants.O_RDONLY);
  try {
    fs.fsyncSync(dirFd);
  } finally {
    fs.closeSync(dirFd);
  }
}

// Global PCAP and loot records are unscoped; require the GP-wide superadmin
// session. Reuse the fleet gate so Clerk and platform operators agree.
function requireGpSuperAdmin(req: Request, res: Response, next: NextFunction): void {
  requirePiGlobalOperatorAdmin(req, res, next);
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

// ── GET /list — global artifact metadata (GP superadmin required) ────────────
lootRouter.get("/list", requireGpSuperAdmin, async (_req: Request, res: Response) => {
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

// ── GET /pcap/list — list Hub-local PCAP metadata (GP superadmin required) ───
// Returns full-file SHA-256 and size. O_NOFOLLOW prevents symlink traversal.
lootRouter.get("/pcap/list", requireGpSuperAdmin, (_req: Request, res: Response) => {
  if (!fs.existsSync(PCAP_DIR)) {
    return res.json({
      ok: true,
      pcaps: [],
      storageMode: "hub-local-filesystem",
      retentionNotice: PCAP_RETENTION_NOTICE,
      note: "PCAP directory has not been created on this Hub.",
    });
  }

  let pcaps: {
    filename: string;
    sizeBytes: number;
    sha256: string;
    capturedAt: string;
    nodeId?: string;
  }[] = [];

  try {
    const dirStat = fs.lstatSync(PCAP_DIR);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return res.status(500).json({ error: "PCAP directory must be a real local directory." });
    }
    const files = fs.readdirSync(PCAP_DIR).filter(isSafePcapFilename);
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

      let sha256: string;
      try {
        if (fdStat.size <= 0) {
          fs.closeSync(fd);
          return [];
        }
        sha256 = sha256Fd(fd, fdStat.size);
        fs.closeSync(fd);
      } catch {
        try { fs.closeSync(fd); } catch { /* ignore */ }
        return [];
      }

      const nodeMatch = filename.match(/^([a-z-]+)-\d+/);
      const nodeId = nodeMatch ? nodeMatch[1] : undefined;

      return [{
        filename,
        sizeBytes: fdStat.size,
        sha256,
        capturedAt: fdStat.mtime.toISOString(),
        nodeId,
      }];
    }).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch (err) {
    console.error("[loot] pcap/list error:", err);
    return res.status(500).json({ error: "Failed to read PCAP directory" });
  }

  return res.json({
    ok: true,
    count: pcaps.length,
    pcaps,
    storageMode: "hub-local-filesystem",
    retentionNotice: PCAP_RETENTION_NOTICE,
  });
});

// ── POST /pcap/upload — Packet Squirrel / Pi posts raw PCAP binary ───────────
lootRouter.post("/pcap/upload", requireApiKey, (req: Request, res: Response) => {
  const hostedRuntime = process.env.REPLIT_DEPLOYMENT === "1" ||
    (process.env.NODE_ENV === "production" && process.env.REPLIT_DEPLOYMENT !== "0");
  if (hostedRuntime) {
    return res.status(410).json({
      error: "Unscoped shared-key PCAP upload is disabled on hosted runtimes. Use owner-bound Pi2 capture ingestion.",
      durableStorage: false,
    });
  }

  const queryFilename = req.query["filename"];
  const headerFilename = req.headers["x-pcap-filename"];
  if ((queryFilename !== undefined && typeof queryFilename !== "string") ||
      (headerFilename !== undefined && typeof headerFilename !== "string")) {
    return res.status(400).json({ error: "Invalid filename" });
  }
  const rawFilename = queryFilename || headerFilename || "";
  const filename = rawFilename;
  const safe = path.basename(filename);
  if (safe !== filename || !isSafePcapFilename(safe)) {
    return res.status(400).json({ error: "Invalid filename" });
  }

  try {
    fs.mkdirSync(PCAP_DIR, { recursive: true, mode: 0o700 });
    const dirStat = fs.lstatSync(PCAP_DIR);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return res.status(500).json({ error: "PCAP directory must be a real local directory." });
    }
  } catch {
    return res.status(500).json({ error: "Could not create or inspect the Hub PCAP directory." });
  }

  const persistBody = (buf: Buffer): void => {
    if (buf.length === 0) {
      res.status(400).json({ error: "PCAP upload is empty." });
      return;
    }
    if (buf.length > MAX_PCAP_BYTES) {
      res.status(413).json({ error: "PCAP exceeds the 100 MiB upload limit." });
      return;
    }
    try {
      const sizeBytes = buf.length;
      const sha256 = sha256Buffer(buf);
      const expectedSize = req.headers["x-pcap-size"];
      const expectedSha256 = req.headers["x-pcap-sha256"];
      if (expectedSize !== undefined &&
          (typeof expectedSize !== "string" || !/^\d+$/.test(expectedSize) || Number(expectedSize) !== sizeBytes)) {
        res.status(422).json({ error: "Declared PCAP size does not match the uploaded bytes." });
        return;
      }
      if (expectedSha256 !== undefined &&
          (typeof expectedSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(expectedSha256) || expectedSha256.toLowerCase() !== sha256)) {
        res.status(422).json({ error: "Declared PCAP SHA-256 does not match the uploaded bytes." });
        return;
      }

      const existing = inspectExistingPcap(safe);
      if (existing) {
        if (existing.sizeBytes === sizeBytes && existing.sha256 === sha256) {
          fsyncPcapDirectory();
          res.json({
            ok: true,
            filename: safe,
            sizeBytes,
            sha256,
            duplicate: true,
            storageMode: "hub-local-filesystem",
            retentionNotice: PCAP_RETENTION_NOTICE,
          });
        } else {
          res.status(409).json({ error: "A different PCAP already exists with this filename; original file was preserved." });
        }
        return;
      }

      const tempPath = path.join(PCAP_DIR, `.pcap-upload-${crypto.randomUUID()}.tmp`);
      let tempFd: number | null = null;
      try {
        tempFd = fs.openSync(
          tempPath,
          fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW,
          0o600,
        );
        fs.writeFileSync(tempFd, buf);
        fs.fsyncSync(tempFd);
        fs.closeSync(tempFd);
        tempFd = null;

        // linkSync is an atomic create-if-absent operation on the same filesystem;
        // unlike renameSync it cannot silently replace an existing capture.
        try {
          fs.linkSync(tempPath, path.join(PCAP_DIR, safe));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "EEXIST") {
            const racedExisting = inspectExistingPcap(safe);
            if (racedExisting?.sizeBytes === sizeBytes && racedExisting.sha256 === sha256) {
              fsyncPcapDirectory();
              res.json({
                ok: true,
                filename: safe,
                sizeBytes,
                sha256,
                duplicate: true,
                storageMode: "hub-local-filesystem",
                retentionNotice: PCAP_RETENTION_NOTICE,
              });
            } else {
              res.status(409).json({ error: "A different PCAP already exists with this filename; original file was preserved." });
            }
            return;
          }
          throw error;
        }

        fs.unlinkSync(tempPath);
        fsyncPcapDirectory();
        res.json({
          ok: true,
          filename: safe,
          sizeBytes,
          sha256,
          duplicate: false,
          storageMode: "hub-local-filesystem",
          retentionNotice: PCAP_RETENTION_NOTICE,
        });
      } finally {
        if (tempFd !== null) {
          try { fs.closeSync(tempFd); } catch { /* preserve original error */ }
        }
        try { fs.unlinkSync(tempPath); } catch { /* removed after successful commit or absent */ }
        // A failed directory sync may occur after the immutable file was linked.
        // Never remove the final entry: identical retries are safe and idempotent.
      }
    } catch (err) {
      console.error("[loot] pcap/upload write error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Failed to write PCAP file" });
    }
  };

  if (req.body instanceof Buffer) { persistBody(req.body); return; }

  const chunks: Buffer[] = [];
  let receivedBytes = 0;
  let oversized = false;
  req.on("data", (chunk: Buffer) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_PCAP_BYTES) {
      oversized = true;
      chunks.length = 0;
      return;
    }
    if (!oversized) chunks.push(chunk);
  });
  req.on("end", () => {
    if (oversized) {
      res.status(413).json({ error: "PCAP exceeds the 100 MiB upload limit." });
      return;
    }
    persistBody(Buffer.concat(chunks));
  });
  req.on("error", (err: Error) => {
    console.error("[loot] pcap/upload req error:", err);
    if (!res.headersSent) res.status(500).json({ error: "Upload interrupted" });
  });
  req.on("aborted", () => {
    if (!res.headersSent) res.status(400).json({ error: "Upload interrupted before all PCAP bytes arrived." });
  });
});

// ── GET /pcap/download/:filename — stream a PCAP file (GP superadmin) ────────
// Machine keys do not grant access to global PCAP bytes. O_NOFOLLOW closes the
// TOCTOU race between validation and the read.
lootRouter.get("/pcap/download/:filename", requireGpSuperAdmin, (req: Request, res: Response) => {
  const raw = req.params["filename"];
  const filename = Array.isArray(raw) ? raw[0]! : raw;

  const safe = path.basename(filename);
  if (safe !== filename || !isSafePcapFilename(safe)) {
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

// ── GET /:id — global artifact detail (GP superadmin required) ───────────────
lootRouter.get("/:id", requireGpSuperAdmin, async (req: Request, res: Response) => {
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
