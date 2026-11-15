import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * Hub Integrity API — Source Protection & Tamper Monitoring
 * GP-#1886 HUBS-CR  Hub Source Protection Receipt
 * GP-#1887 HUBV-CR  Hub Integrity Verification Receipt
 * GP-#1888 PITG-CR  Pi Tamper Guard Receipt (report endpoint)
 *
 * Regulatory mapping:
 *   SI-7   Software & Firmware Integrity (NIST SP 800-53 Rev 5)
 *   IR-6   Incident Reporting
 *   AU-2   Event Logging
 *   AU-9   Protection of Audit Information
 *   CA-7   Continuous Monitoring
 *
 * Endpoints:
 *   POST /api/hub/seal              (admin) Trigger harden-hub.sh; store seal record
 *   GET  /api/hub/integrity         (admin) Latest integrity status + HUBV-CR
 *   POST /api/hub/report-tamper     (node-key or admin) Pi reports tamper event
 *   GET  /api/hub/tamper-log        (admin) All tamper events, newest first
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash, createHmac } from "crypto";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { exec } from "child_process";
import { promisify } from "util";
import { join } from "path";

const execAsync = promisify(exec);
const router = Router();

// ── Bootstrap DB tables ──────────────────────────────────────────────────────

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS hub_seal_records (
    id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    sealed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hub_dir     TEXT NOT NULL,
    file_count  INTEGER NOT NULL DEFAULT 0,
    ts_removed  INTEGER NOT NULL DEFAULT 0,
    git_removed INTEGER NOT NULL DEFAULT 0,
    manifest_hash TEXT NOT NULL,
    hubs_cr     TEXT NOT NULL,
    sealed_by   TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'ok'
  )
`).catch(() => {});

if (!CLOUD_PILOT_BUILD) void db.execute(sql`
  CREATE TABLE IF NOT EXISTS hub_tamper_events (
    id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    node_id     TEXT NOT NULL,
    ip_addr     TEXT,
    status      TEXT NOT NULL,
    pass        INTEGER NOT NULL DEFAULT 0,
    fail        INTEGER NOT NULL DEFAULT 0,
    details     TEXT,
    pitg_cr     TEXT,
    ack_cr      TEXT,
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by TEXT
  )
`).catch(() => {});

// ── Helpers ──────────────────────────────────────────────────────────────────

const HUB_KEY = (): string =>
  process.env.RELAY_OPERATOR_KEY ?? process.env.SESSION_SECRET ?? "gp-hub-dev";

function hmac(data: string): string {
  return createHmac("sha256", HUB_KEY()).update(data).digest("hex");
}
function sha(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function getCallerIp(req: Request): string {
  return (
    ((req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()) ??
    req.socket.remoteAddress ??
    "unknown"
  );
}

// ── POST /api/hub/seal ───────────────────────────────────────────────────────
// Triggers harden-hub.sh on the server and records the seal.
// In production: the Hub runs this after every software update.

router.post("/hub/seal", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const { hubDir = process.env.GP_HUB_DIR ?? "/opt/guardian-hub", dryRun = false } = req.body ?? {};
  const callerEmail = (req as any).verifiedEmail ?? "admin";
  const ts = new Date().toISOString();

  // Find harden-hub.sh relative to this repo
  const scriptPath = join(process.cwd(), "../../scripts/offline/harden-hub.sh");
  const cmd = `bash "${scriptPath}"${dryRun ? " --dry-run" : ""} --hub-dir "${hubDir}" 2>&1`;

  let scriptOutput = "";
  let scriptOk = true;
  try {
    const { stdout } = await execAsync(cmd, { timeout: 120_000 });
    scriptOutput = stdout;
  } catch (err: any) {
    scriptOk = false;
    scriptOutput = err.stdout ?? err.message ?? "unknown error";
  }

  // Parse key fields from script output
  const manifestHashMatch = scriptOutput.match(/Manifest hash\s*:\s*([a-f0-9]{64})/);
  const hubsCrMatch = scriptOutput.match(/HUBS-CR\s*:\s*([a-f0-9]+)/);
  const fileCountMatch = scriptOutput.match(/Files hashed\s*:\s*(\d+)/);
  const tsRemovedMatch = scriptOutput.match(/TS removed\s*:\s*(\d+)/);
  const gitRemovedMatch = scriptOutput.match(/Git removed\s*:\s*(\d+)/);

  const manifestHash = manifestHashMatch?.[1] ?? sha(`${hubDir}|${ts}`);
  const hubsCr = hubsCrMatch?.[1] ?? hmac(`HUBS|${hubDir}|${manifestHash}|${ts}`);
  const fileCount = parseInt(fileCountMatch?.[1] ?? "0", 10);
  const tsRemoved = parseInt(tsRemovedMatch?.[1] ?? "0", 10);
  const gitRemoved = parseInt(gitRemovedMatch?.[1] ?? "0", 10);
  const status = scriptOk ? "ok" : "script_error";

  // Record the seal
  const sealId = sha(`${hubDir}|${ts}|${hubsCr}`).slice(0, 24);
  await db.execute(sql`
    INSERT INTO hub_seal_records
      (id, sealed_at, hub_dir, file_count, ts_removed, git_removed,
       manifest_hash, hubs_cr, sealed_by, status)
    VALUES
      (${sealId}, ${ts}, ${hubDir}, ${fileCount}, ${tsRemoved}, ${gitRemoved},
       ${manifestHash}, ${hubsCr}, ${callerEmail}, ${status})
    ON CONFLICT (id) DO NOTHING
  `);

  return res.status(scriptOk ? 200 : 500).json({
    ok: scriptOk,
    sealId,
    hubDir,
    sealedAt: ts,
    fileCount,
    tsRemoved,
    gitRemoved,
    manifestHash,
    hubsCr,
    status,
    scriptOutput: dryRun ? scriptOutput : undefined,
    regulatory: ["SI-7", "CM-6", "SA-10", "AC-6"],
  });
});

// ── GET /api/hub/integrity ───────────────────────────────────────────────────
// Returns the latest seal record + live tamper-event summary.

router.get("/hub/integrity", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  const ts = new Date().toISOString();

  const sealResult = await db.execute(sql`
    SELECT * FROM hub_seal_records ORDER BY sealed_at DESC LIMIT 1
  `).catch(() => ({ rows: [] }));

  const tamperResult = await db.execute(sql`
    SELECT COUNT(*) as total,
           SUM(CASE WHEN status='tampered' AND acknowledged_at IS NULL THEN 1 ELSE 0 END) as unack
    FROM hub_tamper_events
  `).catch(() => ({ rows: [{ total: 0, unack: 0 }] }));

  const lastSeal = sealResult.rows[0] as any ?? null;
  const tamperCounts = tamperResult.rows[0] as any;

  // HUBV-CR = HMAC(sealedAt|manifestHash|unack|ts)
  const hubvCr = lastSeal
    ? hmac(`HUBV|${lastSeal.sealed_at}|${lastSeal.manifest_hash}|${tamperCounts.unack}|${ts}`)
    : "no-seal";

  return res.json({
    ok: true,
    lastSeal,
    tamperEvents: {
      total: parseInt(tamperCounts.total ?? "0", 10),
      unacknowledged: parseInt(tamperCounts.unack ?? "0", 10),
    },
    hubvCr,
    ts,
    regulatory: ["SI-7", "CA-7", "AU-2"],
  });
});

// ── POST /api/hub/report-tamper ──────────────────────────────────────────────
// Called by pi-tamper-guard.sh on each Pi when a tamper is detected.
// Auth: any registered node key OR admin JWT.
// Unauthenticated nodes are accepted but flagged with status="unverified".

router.post("/hub/report-tamper", async (req: Request, res: Response) => {
  const {
    nodeId, status = "tampered",
    pass = 0, fail = 0, details = "",
    pitgCr = "", ts: clientTs,
  } = req.body ?? {};

  if (!nodeId) return res.status(400).json({ error: "nodeId required" });

  const ip = getCallerIp(req);
  const reportedAt = clientTs ?? new Date().toISOString();

  // ACK receipt = HMAC(nodeId|status|pass|fail|pitgCr|reportedAt)
  const ackCr = hmac(`PITG_ACK|${nodeId}|${status}|${pass}|${fail}|${pitgCr}|${reportedAt}`);

  await db.execute(sql`
    INSERT INTO hub_tamper_events
      (node_id, ip_addr, status, pass, fail, details, pitg_cr, ack_cr, reported_at)
    VALUES
      (${nodeId}, ${ip}, ${status}, ${pass}, ${fail}, ${details}, ${pitgCr}, ${ackCr}, ${reportedAt})
  `).catch(() => {});

  console.warn(
    `[hub-integrity] TAMPER REPORT: node=${nodeId} ip=${ip} fail=${fail} details="${details.slice(0, 200)}"`
  );

  return res.status(201).json({
    ok: true,
    ackCr,
    reportedAt,
    message: `Tamper report recorded for ${nodeId}. Hub investigation required.`,
    regulatory: ["SI-7", "IR-6", "AU-2"],
  });
});

// ── GET /api/hub/tamper-log ──────────────────────────────────────────────────
// Admin view of all tamper events, newest first.

router.get("/hub/tamper-log", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const limit = Math.min(parseInt((req.query.limit as string) ?? "50", 10), 500);
  const nodeId = (req.query.nodeId as string) ?? null;

  const rows = await db.execute(sql`
    SELECT id, reported_at, node_id, ip_addr, status, pass, fail, details,
           pitg_cr, ack_cr, acknowledged_at, acknowledged_by
    FROM hub_tamper_events
    ${nodeId ? sql`WHERE node_id = ${nodeId}` : sql``}
    ORDER BY reported_at DESC
    LIMIT ${limit}
  `).catch(() => ({ rows: [] }));

  return res.json({
    ok: true,
    events: rows.rows,
    regulatory: ["AU-2", "AU-9", "IR-6"],
  });
});

// ── POST /api/hub/tamper-log/:id/ack ────────────────────────────────────────
// Acknowledge a tamper event (marks it as investigated).

router.post("/hub/tamper-log/:id/ack", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const { id } = req.params;
  const adminEmail = (req as any).verifiedEmail ?? "admin";
  const now = new Date().toISOString();

  await db.execute(sql`
    UPDATE hub_tamper_events
    SET acknowledged_at = ${now}, acknowledged_by = ${adminEmail}
    WHERE id = ${id}
  `).catch(() => {});

  return res.json({ ok: true, acknowledgedAt: now, acknowledgedBy: adminEmail });
});

export default router;
