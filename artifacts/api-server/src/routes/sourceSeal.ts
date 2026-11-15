import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SCS: Sovereign Code Seal
 * GP-#2355 — SCSM: Merkle-tree source-code manifest + CRTA chain seal
 * GP-#2356 — SCSV: Seal verification & drift detection
 * GP-#2357 — SCSH: Seal history chain (blockchain-on-blockchain)
 *
 * Protects GP intellectual property by:
 *   1. Walking key source directories and sha256-hashing every file
 *   2. Building a binary Merkle tree over the sorted file hashes
 *   3. CRTA-sealing the Merkle root (HMAC-SHA256 keyed by SESSION_SECRET)
 *   4. Storing each seal in a hash-linked chain — every seal records the
 *      hash of the prior seal, so the history itself is tamper-evident
 *
 * "Blockchain on blockchain" = Merkle tree of file hashes (layer 1)
 *   chained through time by CRTA-linked seal records (layer 2)
 *
 * Routes:
 *   POST /source-seal/seal        — compute + store a new seal
 *   GET  /source-seal/latest      — most recent seal + chain depth
 *   POST /source-seal/verify      — verify the live tree matches a stored seal
 *   GET  /source-seal/history     — seal chain (newest first)
 *   GET  /source-seal/proof/:path — Merkle proof for a single file
 */

import { Router, type Request, type Response } from "express";
import * as fs    from "node:fs";
import * as path  from "node:path";
import * as crypto from "node:crypto";
import { pool }   from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";

const router = Router();

// ── Bootstrap ─────────────────────────────────────────────────────────────────

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS source_code_seals (
  id          SERIAL PRIMARY KEY,
  root_hash   TEXT NOT NULL,
  seal_tag    TEXT NOT NULL,
  prior_tag   TEXT NOT NULL DEFAULT '',
  file_count  INTEGER NOT NULL,
  source_bytes BIGINT NOT NULL,
  manifest    JSONB NOT NULL,
  sealed_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS source_code_seals_sealed_at_idx
  ON source_code_seals (sealed_at DESC);
`;

if (!CLOUD_PILOT_BUILD) pool.query(BOOTSTRAP_SQL)
  .then(() => console.log("[SCS] source_code_seals table ready"))
  .catch((e: Error) => console.error("[SCS] bootstrap error:", e.message));

// ── Constants ─────────────────────────────────────────────────────────────────

const REPO_ROOT = path.resolve(process.cwd(), "../..");

/** Directories to include in the code seal.  Paths relative to REPO_ROOT. */
const SCAN_DIRS = [
  "artifacts/api-server/src",
  "lib/db/src",
  "lib/nucleus-sdk/src",
  "scripts",
];

/** Extensions to hash.  Binaries, build outputs, and node_modules are excluded. */
const INCLUDE_EXT = new Set([
  ".ts", ".tsx", ".js", ".mjs", ".cjs",
  ".json", ".jsonl", ".sql", ".sh", ".ps1",
  ".md", ".toml", ".yaml", ".yml",
]);

const EXCLUDE_DIRS = new Set(["node_modules", "dist", ".cache", "__pycache__", ".git"]);

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(buf: Buffer | string): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function hmacSeal(parts: string[]): string {
  const key = process.env.SESSION_SECRET
    ? `scs-seal:${process.env.SESSION_SECRET}`
    : "scs-seal:dev-insecure";
  return crypto.createHmac("sha256", key).update(parts.join("|")).digest("hex");
}

/** Recursively collect all hashable file paths under a directory. */
function walkDir(dir: string, out: string[]): void {
  let entries: fs.Dirent[];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return; }
  for (const e of entries) {
    if (EXCLUDE_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walkDir(full, out);
    } else if (e.isFile() && INCLUDE_EXT.has(path.extname(e.name))) {
      out.push(full);
    }
  }
}

/** Hash a single file. Returns null if unreadable. */
function hashFile(filePath: string): { relPath: string; hash: string; bytes: number } | null {
  try {
    const buf = fs.readFileSync(filePath);
    return {
      relPath: path.relative(REPO_ROOT, filePath),
      hash: sha256(buf),
      bytes: buf.length,
    };
  } catch {
    return null;
  }
}

/** Build a binary Merkle tree from leaf hashes (sorted for determinism).
 *  Returns the root hash and the sorted list of (relPath, leafHash) pairs. */
function buildMerkle(leaves: { relPath: string; hash: string }[]): {
  root: string;
  depth: number;
} {
  if (leaves.length === 0) return { root: sha256(Buffer.from("EMPTY")), depth: 0 };

  // Sort by path so the tree is deterministic regardless of filesystem walk order
  const sorted = [...leaves].sort((a, b) => a.relPath.localeCompare(b.relPath));
  let level: string[] = sorted.map(l => l.hash);

  let depth = 0;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left  = level[i]!;
      const right = level[i + 1] ?? left;            // duplicate last node if odd
      next.push(sha256(Buffer.from(left + right, "hex")));
    }
    level = next;
    depth++;
  }
  return { root: level[0]!, depth };
}

/** Generate a Merkle proof (sibling hashes) for a single leaf path.
 *  Returns the proof path as [sibling_hash, "left" | "right"][] from leaf to root. */
function merkleProof(
  leaves: { relPath: string; hash: string }[],
  targetPath: string,
): { sibling: string; side: "left" | "right" }[] | null {
  const sorted = [...leaves].sort((a, b) => a.relPath.localeCompare(b.relPath));
  let idx = sorted.findIndex(l => l.relPath === targetPath);
  if (idx === -1) return null;

  let level: string[] = sorted.map(l => l.hash);
  const proof: { sibling: string; side: "left" | "right" }[] = [];

  while (level.length > 1) {
    const sibIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
    const sibling = level[sibIdx] ?? level[idx]!;
    proof.push({ sibling, side: idx % 2 === 0 ? "right" : "left" });
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      next.push(sha256(Buffer.from((level[i]!) + (level[i + 1] ?? level[i]!), "hex")));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return proof;
}

/** Scan all configured source dirs and return the full file manifest. */
function scanSource(): { relPath: string; hash: string; bytes: number }[] {
  const allPaths: string[] = [];
  for (const dir of SCAN_DIRS) {
    walkDir(path.join(REPO_ROOT, dir), allPaths);
  }
  return allPaths.flatMap(p => {
    const r = hashFile(p);
    return r ? [r] : [];
  });
}

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * POST /source-seal/seal
 * Compute a new Merkle seal and store it in the chain.
 * Requires admin — seal creation should be a governed operation.
 */
router.post("/source-seal/seal", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  try {
    // 1. Scan all source files
    const files = scanSource();
    const sourceBytes = files.reduce((s, f) => s + f.bytes, 0);

    // 2. Build Merkle tree
    const leaves = files.map(f => ({ relPath: f.relPath, hash: f.hash }));
    const { root: rootHash, depth } = buildMerkle(leaves);

    // 3. Fetch prior seal tag for chain linking
    const priorRow = await pool.query(
      "SELECT seal_tag FROM source_code_seals ORDER BY id DESC LIMIT 1"
    );
    const priorTag: string = (priorRow.rows[0] as { seal_tag: string } | undefined)?.seal_tag ?? "SCS-GENESIS";

    // 4. CRTA seal: HMAC(rootHash | priorTag | sealedAt)
    const sealedAt = new Date().toISOString();
    const sealTag  = hmacSeal([rootHash, priorTag, sealedAt]);

    // 5. Persist
    const manifest = {
      files:  leaves.map(l => ({ path: l.relPath, hash: l.hash })),
      depth,
      scannedDirs: SCAN_DIRS,
    };
    await pool.query(
      `INSERT INTO source_code_seals
         (root_hash, seal_tag, prior_tag, file_count, source_bytes, manifest, sealed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [rootHash, sealTag, priorTag, files.length, sourceBytes, JSON.stringify(manifest), sealedAt]
    );

    res.json({
      ok: true,
      sealTag,
      rootHash,
      priorTag,
      fileCount: files.length,
      sourceBytes,
      merkleDepth: depth,
      sealedAt,
      patent: "GP-#2355 FAM-SCS SCSM-CR",
    });
  } catch (err) {
    console.error("[SCS] seal error:", err);
    res.status(500).json({ ok: false, error: "Seal failed" });
  }
});

/**
 * GET /source-seal/latest
 * Return the most recent seal without requiring admin.
 * Authenticated users can verify the current code is sealed.
 */
router.get("/source-seal/latest", requireAuth, async (_req: Request, res: Response) => {
  try {
    const row = await pool.query(
      "SELECT id, root_hash, seal_tag, prior_tag, file_count, source_bytes, sealed_at FROM source_code_seals ORDER BY id DESC LIMIT 1"
    );
    if (!row.rows.length) {
      res.json({ ok: true, sealed: false, message: "No seal on record — run POST /source-seal/seal" });
      return;
    }
    const r = row.rows[0] as {
      id: number; root_hash: string; seal_tag: string; prior_tag: string;
      file_count: number; source_bytes: string; sealed_at: string;
    };

    const chainCount = (await pool.query("SELECT COUNT(*) AS n FROM source_code_seals")).rows[0] as { n: string };

    res.json({
      ok: true,
      sealed: true,
      id: r.id,
      rootHash: r.root_hash,
      sealTag: r.seal_tag,
      priorTag: r.prior_tag,
      fileCount: r.file_count,
      sourceBytes: Number(r.source_bytes),
      sealedAt: r.sealed_at,
      chainDepth: Number(chainCount.n),
      patent: "GP-#2356 FAM-SCS SCSV-CR",
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

/**
 * POST /source-seal/verify
 * Re-scan the live source tree and compare to the stored seal.
 * Returns drifted files (added, removed, changed) if the seal is broken.
 */
router.post("/source-seal/verify", requireAuth, async (_req: Request, res: Response) => {
  try {
    const latestRow = await pool.query(
      "SELECT root_hash, seal_tag, prior_tag, sealed_at, manifest FROM source_code_seals ORDER BY id DESC LIMIT 1"
    );
    if (!latestRow.rows.length) {
      res.json({ ok: true, verified: false, reason: "no-seal" });
      return;
    }
    const stored = latestRow.rows[0] as {
      root_hash: string; seal_tag: string; prior_tag: string; sealed_at: string;
      manifest: { files: { path: string; hash: string }[] };
    };

    // Re-compute the CRTA seal tag to verify the DB record itself hasn't been altered
    const expectedTag = hmacSeal([stored.root_hash, stored.prior_tag, stored.sealed_at]);
    if (expectedTag !== stored.seal_tag) {
      res.json({ ok: true, verified: false, reason: "seal-tag-tampered", sealTag: stored.seal_tag });
      return;
    }

    // Scan live source and compute current Merkle root
    const liveFiles = scanSource();
    const liveLeaves = liveFiles.map(f => ({ relPath: f.relPath, hash: f.hash }));
    const { root: liveRoot } = buildMerkle(liveLeaves);

    if (liveRoot === stored.root_hash) {
      res.json({
        ok: true,
        verified: true,
        rootHash: liveRoot,
        sealTag: stored.seal_tag,
        sealedAt: stored.sealed_at,
        fileCount: liveFiles.length,
        patent: "GP-#2356 FAM-SCS SCSV-CR",
      });
      return;
    }

    // Drift analysis — identify changed, added, removed files
    const storedMap = new Map(stored.manifest.files.map(f => [f.path, f.hash]));
    const liveMap   = new Map(liveLeaves.map(l => [l.relPath, l.hash]));
    const changed   = liveLeaves.filter(l => storedMap.has(l.relPath) && storedMap.get(l.relPath) !== l.hash).map(l => l.relPath);
    const added     = liveLeaves.filter(l => !storedMap.has(l.relPath)).map(l => l.relPath);
    const removed   = stored.manifest.files.filter(f => !liveMap.has(f.path)).map(f => f.path);

    res.json({
      ok: true,
      verified: false,
      reason: "merkle-drift",
      sealedAt: stored.sealed_at,
      storedRoot: stored.root_hash,
      liveRoot,
      drift: { changed, added, removed },
      patent: "GP-#2356 FAM-SCS SCSV-CR",
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

/**
 * GET /source-seal/history
 * Full seal chain, newest first.  Manifests are omitted for brevity.
 */
router.get("/source-seal/history", requireAuth, async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 100);
  try {
    const rows = await pool.query(
      "SELECT id, root_hash, seal_tag, prior_tag, file_count, source_bytes, sealed_at FROM source_code_seals ORDER BY id DESC LIMIT $1",
      [limit]
    );
    res.json({
      ok: true,
      seals: rows.rows,
      patent: "GP-#2357 FAM-SCS SCSH-CR",
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

/**
 * GET /source-seal/proof?path=<urlencoded-relative-path>
 * Return a Merkle proof for a single file so any party can independently verify
 * that the file was included in the most recent seal.
 */
router.get("/source-seal/proof", requireAuth, async (req: Request, res: Response) => {
  const raw = ((req.query as Record<string, string | undefined>)["path"]) ?? "";
  const filePath = decodeURIComponent(raw);
  try {
    const latestRow = await pool.query(
      "SELECT root_hash, seal_tag, prior_tag, sealed_at, manifest FROM source_code_seals ORDER BY id DESC LIMIT 1"
    );
    if (!latestRow.rows.length) {
      res.status(404).json({ ok: false, error: "No seal on record" });
      return;
    }
    const stored = latestRow.rows[0] as {
      root_hash: string; seal_tag: string; prior_tag: string; sealed_at: string;
      manifest: { files: { path: string; hash: string }[] };
    };
    const leaves = stored.manifest.files.map(f => ({ relPath: f.path, hash: f.hash }));
    const leaf   = leaves.find(l => l.relPath === filePath);
    if (!leaf) {
      res.status(404).json({ ok: false, error: `File not found in seal: ${filePath}` });
      return;
    }
    const proof = merkleProof(leaves, filePath);
    res.json({
      ok: true,
      filePath,
      leafHash: leaf.hash,
      rootHash: stored.root_hash,
      sealTag: stored.seal_tag,
      sealedAt: stored.sealed_at,
      proof,
      patent: "GP-#2355 FAM-SCS SCSM-CR",
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
