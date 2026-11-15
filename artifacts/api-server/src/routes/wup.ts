import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-WUP — White Label Update Protocol
 * GP-#1683–#1692
 *
 * Hub-to-Pi-fleet update distribution with 10-receipt chain.
 * End-user experience: zero. The Pi polls silently every 15 min.
 * Hub-operator experience: one button → "Publish Update" → done.
 *
 * Endpoints:
 *   POST /wup/release             super-admin: package + publish a new update
 *   GET  /wup/check               Pi polls: ?nodeId=&version=&wlId= → {update,release?}
 *   GET  /wup/download/:id        authenticated Pi: download signed tarball
 *   POST /wup/ack                 Pi reports apply result
 *   POST /wup/ack-offline         air-gapped Pi: deferred ack with WUPPI-CR verification
 *   GET  /wup/fleet               super-admin: all node states (includes air-gap fields)
 *   GET  /wup/releases            super-admin: all releases
 *   GET  /wup/download-token      helper: generate HMAC token for download
 *
 * Receipt chain (GP-#1683–#1692):
 *   WUPRL-CR  Release Ledger
 *   WUPBM-CR  Bundle Manifest
 *   WUPDS-CR  Distribution Seal
 *   WUPNN-CR  Node Notification
 *   WUPPI-CR  Pi Install Receipt  (emitted by Pi, stored on ack)
 *   WUPVR-CR  Verify Receipt      (post-apply health check hash)
 *   WUPRD-CR  Rollback Declaration (failure path)
 *   WUPAK-CR  Acknowledgement
 *   WUPGF-CR  Governance Fusion
 *   WUPSD-CR  Update Sovereignty Declaration (terminal)
 *
 * WUPSD-CR = SHA-256(WUPGF-CR ∥ bundleHash ∥ releaseId ∥ nodeId)
 */

import { Router, Request, Response } from "express";
import { createHash, createHmac } from "crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const router = Router();

// ── Bootstrap DB ─────────────────────────────────────────────────────────────

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS wup_releases (
    id              TEXT PRIMARY KEY,
    version         TEXT NOT NULL,
    update_type     TEXT NOT NULL,
    notes           TEXT DEFAULT '',
    bundle_hash     TEXT NOT NULL,
    bundle_size_kb  INTEGER NOT NULL DEFAULT 0,
    bundle_path     TEXT NOT NULL,
    manifest_hash   TEXT NOT NULL,
    operator        TEXT NOT NULL,
    wl_id           TEXT NOT NULL DEFAULT 'all',
    published_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    wuprl_cr        TEXT NOT NULL,
    wupbm_cr        TEXT NOT NULL,
    wupds_cr        TEXT NOT NULL,
    wupgf_cr        TEXT NOT NULL,
    wupsd_cr        TEXT NOT NULL
  )
`).catch(() => {});

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS wup_node_states (
    node_id         TEXT PRIMARY KEY,
    wl_id           TEXT NOT NULL DEFAULT '',
    current_version TEXT NOT NULL DEFAULT 'unknown',
    target_version  TEXT,
    last_check_at   TIMESTAMPTZ,
    last_ack_at     TIMESTAMPTZ,
    ack_status      TEXT DEFAULT 'pending',
    last_release_id TEXT,
    wuppi_cr        TEXT,
    wupvr_cr        TEXT,
    wuprd_cr        TEXT,
    wupak_cr        TEXT,
    wupsd_cr        TEXT,
    ip_addr         TEXT,
    hostname        TEXT,
    arc_hmac_secret TEXT
  )
`).catch(() => {});

// Idempotent column addition for existing installations that were created before
// arc_hmac_secret was added to the schema.  PostgreSQL ADD COLUMN IF NOT EXISTS
// is safe to call multiple times and is a no-op when the column already exists.
if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  ALTER TABLE wup_node_states ADD COLUMN IF NOT EXISTS arc_hmac_secret TEXT
`).catch(() => {});

// ── Helpers ──────────────────────────────────────────────────────────────────

const HUB_KEY = () =>
  process.env.RELAY_OPERATOR_KEY ?? process.env.SESSION_SECRET ?? "gp-wup-dev";

function hmac(key: string, data: string): string {
  return createHmac("sha256", key).update(data).digest("hex");
}
function sha(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function makeReleaseId(version: string): string {
  return `WUP-${version.replace(/\./g, "-")}-${Date.now()}`;
}

function getBundlePath(): string | null {
  const candidates = [
    join(process.cwd(), ".pi-bundle-cache.tar.gz"),
    join(process.cwd(), "../../.pi-bundle-cache.tar.gz"),
    join(process.cwd(), "../.pi-bundle-cache.tar.gz"),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function buildReleaseChain(
  rId: string, version: string, updateType: string, wlId: string,
  bundleHash: string, bundleSizeKb: number, operator: string, ts: string
) {
  const K = HUB_KEY();
  const wuprlCr = hmac(K, `WUPRL|${rId}|${version}|${updateType}|${wlId}|${ts}`);
  const wupbmCr = hmac(K, `WUPBM|${bundleHash}|${bundleSizeKb}|${wuprlCr}`);
  const manifestHash = sha(`${wuprlCr}|${wupbmCr}|${bundleHash}`);
  const wupdsCr = hmac(K, `WUPDS|${manifestHash}|${operator}|${wupbmCr}`);
  const wupnnCr = hmac(K, `WUPNN|${wlId}|all|${wupdsCr}`);
  const wupgfCr = hmac(K, `WUPGF|${wuprlCr}|${wupbmCr}|${wupdsCr}|${wupnnCr}||||`);
  const wupsdCr = sha(`${wupgfCr}|${bundleHash}|${rId}|all`);
  return { wuprlCr, wupbmCr, wupdsCr, wupnnCr, wupgfCr, wupsdCr, manifestHash };
}

function buildAckChain(nodeId: string, rId: string, status: string, health: string, ts: string) {
  const K = HUB_KEY();
  const wuppiCr = hmac(K, `WUPPI|${nodeId}|${rId}|${status}|${ts}`);
  const wupvrCr = hmac(K, `WUPVR|${health}|${nodeId}|${wuppiCr}`);
  const wuprdCr = status === "rolled_back"
    ? hmac(K, `WUPRD|${nodeId}|${rId}|rollback|${wupvrCr}`) : "none";
  const wupakCr = hmac(K, `WUPAK|${nodeId}|${status}|${wuprdCr !== "none" ? wuprdCr : wupvrCr}`);
  const wupgfCr = hmac(K, `WUPGF_ACK|${wuppiCr}|${wupvrCr}|${wuprdCr}|${wupakCr}`);
  const wupsdCr = sha(`${wupgfCr}|${rId}|${nodeId}`);
  return { wuppiCr, wupvrCr, wuprdCr, wupakCr, wupgfCr, wupsdCr };
}

// ── POST /wup/release ─────────────────────────────────────────────────────────

router.post("/release", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  const { version, updateType = "security", notes = "", wlId = "all" } = req.body as {
    version?: string; updateType?: string; notes?: string; wlId?: string;
  };
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) {
    return res.status(400).json({ error: "version required (semver e.g. 2.4.1)" });
  }
  if (!["security","system","feature","hotfix"].includes(updateType)) {
    return res.status(400).json({ error: "updateType must be security|system|feature|hotfix" });
  }

  const bundlePath = getBundlePath();
  if (!bundlePath) {
    return res.status(503).json({ error: "Pi bundle cache not found — run the pi-bundle build first" });
  }

  const bundleBytes = readFileSync(bundlePath);
  const bundleHash = createHash("sha256").update(bundleBytes).digest("hex");
  const bundleSizeKb = Math.round(bundleBytes.length / 1024);
  const ts = new Date().toISOString();
  const rId = makeReleaseId(version);
  const operator = (req as any).verifiedEmail ?? "superadmin";
  const r: Record<string, string> = {};

  await db.execute(sql`
    INSERT INTO wup_releases
      (id,version,update_type,notes,bundle_hash,bundle_size_kb,bundle_path,manifest_hash,
       operator,wl_id,published_at,wuprl_cr,wupbm_cr,wupds_cr,wupgf_cr,wupsd_cr)
    VALUES (${rId},${version},${updateType},${notes},${bundleHash},${bundleSizeKb},
            ${bundlePath},${r.manifestHash},${operator},${wlId},${ts},
            ${r.wuprlCr},${r.wupbmCr},${r.wupdsCr},${r.wupgfCr},${r.wupsdCr})
    ON CONFLICT (id) DO NOTHING
  `);

  return res.json({
    ok: true, releaseId: rId, version, bundleHash, bundleSizeKb,
    wuprlCr: r.wuprlCr, wupsdCr: r.wupsdCr,
  });
});

// ── GET /wup/check ────────────────────────────────────────────────────────────

router.get("/check", async (req: Request, res: Response) => {
  const { nodeId, version = "unknown", wlId = "all", hostname = "" } = req.query as Record<string, string>;
  if (!nodeId) return res.status(400).json({ error: "nodeId required" });

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
    ?? req.socket.remoteAddress ?? "";

  await db.execute(sql`
    INSERT INTO wup_node_states (node_id,wl_id,current_version,last_check_at,ip_addr,hostname)
    VALUES (${nodeId},${wlId},${version},NOW(),${ip},${hostname})
    ON CONFLICT (node_id) DO UPDATE SET
      current_version = ${version}, last_check_at = NOW(), ip_addr = ${ip},
      hostname = COALESCE(NULLIF(${hostname},''), wup_node_states.hostname)
  `);

  const latest = await db.execute(sql`
    SELECT id,version,update_type,notes,bundle_hash,bundle_size_kb,published_at,wupds_cr,wupsd_cr
    FROM wup_releases
    WHERE wl_id = ${wlId} OR wl_id = 'all'
    ORDER BY published_at DESC LIMIT 1
  `);

  if (!latest.rows.length) return res.json({ update: false });

  const row = latest.rows[0] as any;
  if (row.version === version) return res.json({ update: false, currentVersion: version });

  await db.execute(sql`
    UPDATE wup_node_states SET target_version=${row.version},last_release_id=${row.id}
    WHERE node_id=${nodeId}
  `);

  return res.json({
    update: true,
    release: {
      id: row.id, version: row.version, updateType: row.update_type, notes: row.notes,
      bundleHash: row.bundle_hash, bundleSizeKb: row.bundle_size_kb,
      publishedAt: row.published_at,
      downloadUrl: `/wup/download/${row.id}`,
      receipts: { "WUPDS-CR": row.wupds_cr, "WUPSD-CR": row.wupsd_cr },
    },
  });
});

// ── GET /wup/download/:id ─────────────────────────────────────────────────────

router.get("/download/:id", async (req: Request, res: Response) => {
  const { id } = req.params;

  const { nodeId, token } = req.query as Record<string, string>;
  if (!nodeId || !token) return res.status(401).json({ error: "nodeId + token required" });

  const expected = hmac(HUB_KEY(), `${nodeId}|${id}`);
  if (token !== expected) {
    return res.status(403).json({ error: "invalid download token" });
  }

  const result = await db.execute(sql`
    SELECT id, version, bundle_hash, bundle_path
    FROM wup_releases
    WHERE id = ${id}
    LIMIT 1
  `);

  if (!result.rows.length) return res.status(404).json({ error: "release not found" });
  const row = result.rows[0] as any;
  if (!existsSync(row.bundle_path)) return res.status(503).json({ error: "bundle file missing — re-publish" });

  const buf = readFileSync(row.bundle_path);
  res.setHeader("Content-Type", "application/gzip");
  res.setHeader("Content-Disposition", `attachment; filename="gp-update-${row.version}.tar.gz"`);
  res.setHeader("X-GP-Bundle-Hash", row.bundle_hash);
  res.setHeader("X-GP-Release-Id", id);
  res.setHeader("Content-Length", buf.length);
  res.end(buf);
});

// ── POST /wup/ack ─────────────────────────────────────────────────────────────

router.post("/ack", async (req: Request, res: Response) => {
  const { nodeId, releaseId: rId, status = "applied", health = "", piVersion = "unknown" } = req.body as {
    nodeId?: string; releaseId?: string; status?: string; health?: string; piVersion?: string;
  };
  if (!["applied","failed","rolled_back"].includes(status)) return res.status(400).json({ error: "invalid status" });
  if (!nodeId || !rId) return res.status(400).json({ error: "nodeId + releaseId required" });

  const ts = new Date().toISOString();
  const c = buildAckChain(nodeId, rId, status, health, ts);

  // Only advance current_version when the node confirms a successful apply.
  // On failed/rolled_back the version reported by the Pi may be a default
  // placeholder, so preserving the existing column avoids corrupting fleet state.
  await db.execute(sql`
    UPDATE wup_node_states SET
      ack_status      = ${status},
      last_ack_at     = NOW(),
      current_version = CASE WHEN ${status} = 'applied' THEN ${piVersion} ELSE current_version END,
      wuppi_cr = ${c.wuppiCr}, wupvr_cr = ${c.wupvrCr}, wuprd_cr = ${c.wuprdCr},
      wupak_cr = ${c.wupakCr}, wupsd_cr = ${c.wupsdCr}
    WHERE node_id = ${nodeId}
  `);

  return res.json({
    ok: true, nodeId, status,
    receipts: { "WUPPI-CR": c.wuppiCr, "WUPAK-CR": c.wupakCr, "WUPSD-CR": c.wupsdCr },
  });
});

// ── POST /wup/ack-offline ─────────────────────────────────────────────────────
// Receives deferred acknowledgements from air-gapped Pis that have regained
// connectivity.  Called by scripts/wup/sync-pending-acks.sh.
// No auth required — receipts are HMAC-verified against RELAY_OPERATOR_KEY.

router.post("/ack-offline", async (req: Request, res: Response) => {
  const { nodeId, releaseId, version, status, health, appliedAt, ackTs, receipts } = req.body as {
    nodeId?: string; releaseId?: string; version?: string; status?: string;
    health?: string; appliedAt?: string; ackTs?: string; receipts?: Record<string, string>;
  };

  if (!nodeId || !releaseId || !version || !status) {
    return res.status(400).json({ error: "nodeId, releaseId, version, status required" });
  }
  if (!["applied", "failed", "rolled_back"].includes(status)) {
    return res.status(400).json({ error: "status must be applied|failed|rolled_back" });
  }

  // Verify the ack receipt chain supplied by the Pi.
  // WUPPI-CR is REQUIRED — callers that omit it cannot forge node state.
  // Use ackTs (Pi's local timestamp) for HMAC re-derivation; fall back to
  // appliedAt for legacy log entries that pre-date the ackTs field.
  const K = HUB_KEY();
  const ts = ackTs ?? appliedAt ?? new Date().toISOString();
  const r = receipts ?? {};

  // Re-derive WUPPI-CR and reject if missing or mismatched
  const expectedWuppiCr = hmac(K, `WUPPI|${nodeId}|${releaseId}|${status}|${ts}`);
  if (!r["WUPPI-CR"] || r["WUPPI-CR"].trim() === "") {
    return res.status(403).json({ error: "WUPPI-CR required — receipt must be present for air-gap sync" });
  }
  if (r["WUPPI-CR"] !== expectedWuppiCr) {
    return res.status(403).json({ error: "WUPPI-CR mismatch — receipt not authentic" });
  }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
    ?? req.socket.remoteAddress ?? "";
  const syncedAt = new Date().toISOString();

  // Upsert into wup_node_states (same table as online acks — unified fleet view)
  await db.execute(sql`
    INSERT INTO wup_node_states
      (node_id, wl_id, current_version, ack_status, last_ack_at, last_release_id,
       wuppi_cr, wupsd_cr, ip_addr)
    VALUES
      (${nodeId}, 'airgap', ${version ?? "unknown"}, ${status}, ${syncedAt},
       ${releaseId}, ${r["WUPPI-CR"]}, ${r["WUPSD-CR"] ?? ""}, ${ip})
    ON CONFLICT (node_id) DO UPDATE SET
      ack_status      = ${status},
      last_ack_at     = ${syncedAt},
      current_version = ${version ?? "unknown"},
      last_release_id = ${releaseId},
      wuppi_cr        = ${r["WUPPI-CR"]},
      wupsd_cr        = COALESCE(${r["WUPSD-CR"] ?? ""}, wup_node_states.wupsd_cr),
      ip_addr         = ${ip}
  `);

  return res.json({ ok: true, nodeId, note: "air-gap ack recorded", syncedAt });
});

// ── GET /wup/fleet ────────────────────────────────────────────────────────────
// Returns all wup_node_states rows, annotated with air-gap fields.

router.get("/fleet", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const result = await db.execute(sql`
      SELECT node_id,wl_id,current_version,target_version,
             last_check_at,last_ack_at,ack_status,last_release_id,
             ip_addr,hostname,wupsd_cr
      FROM wup_node_states ORDER BY last_check_at DESC NULLS LAST
    `);

    const now = Date.now();
    const nodes = (result.rows as any[]).map((n) => {
      const lastAckMs = n.last_ack_at ? new Date(n.last_ack_at).getTime() : null;
      const daysSinceAck =
        lastAckMs !== null
          ? Math.floor((now - lastAckMs) / (24 * 60 * 60 * 1000))
          : null;
      const isAirgap = n.wl_id === "airgap";
      // acks_pending: only flagged on airgap nodes; true when never synced or >30 days stale
      const acksPending = isAirgap
        ? daysSinceAck === null || daysSinceAck > 30
        : false;
      return {
        ...n,
        is_airgap: isAirgap,
        days_since_ack: daysSinceAck,
        acks_pending: acksPending,
      };
    });

    res.json({ ok: true, nodes });
  } catch {
    res.json({ ok: true, nodes: [] });
  }
});

// ── GET /wup/releases ─────────────────────────────────────────────────────────

router.get("/releases", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  const releases = await db.execute(sql`
    SELECT id,version,update_type,notes,bundle_hash,bundle_size_kb,
           operator,wl_id,published_at,wupsd_cr
    FROM wup_releases ORDER BY published_at DESC
  `);
  const acks = await db.execute(sql`
    SELECT last_release_id, ack_status, COUNT(*) as cnt
    FROM wup_node_states WHERE last_release_id IS NOT NULL
    GROUP BY last_release_id,ack_status
  `);

  const ackMap: Record<string, Record<string, number>> = {};
  for (const a of acks.rows as any[]) {
    if (!ackMap[a.last_release_id]) ackMap[a.last_release_id] = {};
    ackMap[a.last_release_id][a.ack_status] = parseInt(a.cnt, 10);
  }
  res.json({
    releases: (releases.rows as any[]).map((r) => ({ ...r, acks: ackMap[r.id] ?? {} })),
  });
});

// ── GET /wup/download-token ───────────────────────────────────────────────────
// FIX GP-#1890: Require nodeId to be a registered node in wup_node_states
// before issuing a download token. Unregistered nodes cannot obtain a valid
// HMAC token and therefore cannot download Pi bundles.
//
// Regulatory: AC-3 (Access Enforcement), SI-7 (Software Integrity)

router.get("/download-token", async (req: Request, res: Response) => {
  const { nodeId, releaseId: rId } = req.query as Record<string, string>;
  if (!nodeId || !rId) return res.status(400).json({ error: "nodeId + releaseId required" });

  // ── Registration check — GP-#1890 security fix ──────────────────────────
  try {
    const nodeCheck = await db.execute(sql`
      SELECT node_id FROM wup_node_states WHERE node_id = ${nodeId} LIMIT 1
    `);
    if ((nodeCheck.rows as any[]).length === 0) {
      console.warn(`[wup] download-token denied: node "${nodeId}" not registered`);
      return res.status(403).json({
        error: "Node not registered. Complete first-boot registration before requesting a download token.",
        nodeId,
        regulatory: ["AC-3", "SI-7"],
      });
    }
  } catch (dbErr) {
    // If DB is unavailable, fail closed — do not issue a token.
    console.error("[wup] download-token DB check failed:", dbErr);
    return res.status(503).json({ error: "Registration check unavailable — retry shortly." });
  }

  const token = hmac(HUB_KEY(), `${nodeId}|${rId}`);
  res.json({ token, nodeId, releaseId: rId });
});

export default router;
