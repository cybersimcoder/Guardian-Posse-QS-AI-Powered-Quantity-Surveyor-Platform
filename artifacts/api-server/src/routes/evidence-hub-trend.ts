/**
 * Compliance Posture Trend — snapshot store + trend query
 *
 * POST /api/evidence-hub/snapshot   (internal, called by each hub's /status)
 * GET  /api/evidence-hub/trend      — 30-day score history per hub
 */
import { Router } from "express";
import { pool }   from "@workspace/db";
import { requireAuth } from "../middleware/security.js";

export const trendRouter = Router();

// ── Table bootstrap ───────────────────────────────────────────────────────────

let snapshotTableReady: Promise<void> | undefined;

export function ensureSnapshotTableReady(): Promise<void> {
  const pending = snapshotTableReady ?? pool.query(`
      CREATE TABLE IF NOT EXISTS compliance_posture_snapshots (
        hub_id          TEXT    NOT NULL,
        snapshot_date   DATE    NOT NULL DEFAULT CURRENT_DATE,
        score           INTEGER NOT NULL,
        met             INTEGER NOT NULL DEFAULT 0,
        partial         INTEGER NOT NULL DEFAULT 0,
        not_met         INTEGER NOT NULL DEFAULT 0,
        na              INTEGER NOT NULL DEFAULT 0,
        total_controls  INTEGER NOT NULL DEFAULT 0,
        overdue_count   INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (hub_id, snapshot_date)
      );
      CREATE INDEX IF NOT EXISTS idx_cps_hub_date
        ON compliance_posture_snapshots (hub_id, snapshot_date DESC);
    `).then(() => undefined).catch((error) => {
      // Permit a later request to retry after a transient database outage.
      snapshotTableReady = undefined;
      throw error;
    });
  snapshotTableReady = pending;
  return pending;
}

// ── Write helper (called from each hub's status endpoint) ─────────────────────

export async function writePostureSnapshot(opts: {
  hubId:         string;
  score:         number;
  met:           number;
  partial:       number;
  notMet:        number;
  na:            number;
  totalControls: number;
  overdueCount:  number;
}): Promise<void> {
  await ensureSnapshotTableReady();
  const { hubId, score, met, partial, notMet, na, totalControls, overdueCount } = opts;
  await pool.query(
    `INSERT INTO compliance_posture_snapshots
       (hub_id, snapshot_date, score, met, partial, not_met, na, total_controls, overdue_count)
     VALUES ($1, CURRENT_DATE, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (hub_id, snapshot_date)
     DO UPDATE SET
       score          = EXCLUDED.score,
       met            = EXCLUDED.met,
       partial        = EXCLUDED.partial,
       not_met        = EXCLUDED.not_met,
       na             = EXCLUDED.na,
       total_controls = EXCLUDED.total_controls,
       overdue_count  = EXCLUDED.overdue_count`,
    [hubId, score, met, partial, notMet, na, totalControls, overdueCount],
  );
}

// ── GET /trend ────────────────────────────────────────────────────────────────

trendRouter.get("/trend", requireAuth, async (req, res) => {
  await ensureSnapshotTableReady();
  const days = Math.min(Number(req.query["days"] ?? 30), 90);
  const result = await pool.query<{
    hub_id: string;
    snapshot_date: string;
    score: number;
    met: number;
    partial: number;
    not_met: number;
    na: number;
    total_controls: number;
    overdue_count: number;
  }>(
    `SELECT hub_id, snapshot_date::text, score, met, partial, not_met, na,
            total_controls, overdue_count
     FROM   compliance_posture_snapshots
     WHERE  snapshot_date >= CURRENT_DATE - ($1 || ' days')::INTERVAL
     ORDER  BY hub_id, snapshot_date`,
    [days],
  );

  // Group by hubId
  const byHub: Record<string, typeof result.rows> = {};
  for (const row of result.rows) {
    (byHub[row.hub_id] ??= []).push(row);
  }

  res.json({ ok: true, days, data: byHub });
});

// ── GET /trend/:hubId ─────────────────────────────────────────────────────────

trendRouter.get("/trend/:hubId", requireAuth, async (req, res) => {
  await ensureSnapshotTableReady();
  const hubId = req.params["hubId"] as string;
  const days  = Math.min(Number(req.query["days"] ?? 30), 90);
  const result = await pool.query(
    `SELECT snapshot_date::text, score, met, partial, not_met, na,
            total_controls, overdue_count
     FROM   compliance_posture_snapshots
     WHERE  hub_id = $1
       AND  snapshot_date >= CURRENT_DATE - ($2 || ' days')::INTERVAL
     ORDER  BY snapshot_date`,
    [hubId, days],
  );
  res.json({ ok: true, hubId, days, points: result.rows });
});
