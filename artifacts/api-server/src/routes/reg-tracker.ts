/**
 * reg-tracker.ts — Regulation update tracker API routes.
 *
 * Public (no auth):
 *   GET  /api/reg-tracker/frameworks   — list all tracked frameworks + last state
 *   GET  /api/reg-tracker/events       — paginated event history
 *   GET  /api/reg-tracker/status       — overall status summary
 *
 * Admin (requires x-admin-key or ADMIN_KEY):
 *   POST /api/reg-tracker/run          — trigger a manual check now
 *   GET  /api/reg-tracker/runs         — history of scheduler runs
 *   POST /api/reg-tracker/subscribe    — set/update notification email
 */

import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { TRACKED_FRAMEWORKS } from "../services/regUpdateTracker.js";
import { runOnce } from "../services/regUpdateScheduler.js";

const router = Router();

// ── Simple admin guard ────────────────────────────────────────────────────────

function isAdmin(req: Request): boolean {
  const key = req.headers["x-admin-key"] ?? req.query["admin_key"];
  return !!key && key === process.env.ADMIN_KEY;
}

// ── GET /api/reg-tracker/frameworks ──────────────────────────────────────────

router.get("/reg-tracker/frameworks", async (_req, res) => {
  try {
    const rows = await pool.query<{
      framework_id: string;
      last_version: string;
      last_checked_at: Date;
      url: string;
    }>(
      `SELECT framework_id, last_version, last_checked_at, url
       FROM reg_tracker_state`,
    );

    const stateMap = Object.fromEntries(rows.rows.map((r: { framework_id: string; last_version: string; last_checked_at: Date; url: string }) => [r.framework_id, r]));

    const frameworks = TRACKED_FRAMEWORKS.map((fw) => {
      const state = stateMap[fw.id];
      return {
        id:            fw.id,
        name:          fw.name,
        category:      fw.category,
        url:           fw.url,
        lastVersion:   state?.last_version ?? null,
        lastCheckedAt: state?.last_checked_at ?? null,
        tracked:       !!state,
      };
    });

    return res.json({ ok: true, frameworks, total: frameworks.length });
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// ── GET /api/reg-tracker/events ───────────────────────────────────────────────

router.get("/reg-tracker/events", async (req, res) => {
  try {
    const limit  = Math.min(parseInt((req.query as any).limit  ?? "50", 10), 200);
    const offset = parseInt((req.query as any).offset ?? "0", 10);
    const type   = (req.query as any).type as string | undefined; // filter by change_type
    const fw     = (req.query as any).framework as string | undefined;

    const where: string[] = [];
    const params: unknown[] = [];
    let p = 1;

    if (type) { where.push(`change_type = $${p++}`); params.push(type); }
    if (fw)   { where.push(`framework_id = $${p++}`); params.push(fw); }

    const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const rows = await pool.query(
      `SELECT id, framework_id, framework_name, change_type,
              previous_value, current_value, summary, url,
              detected_at, notified_at
       FROM reg_update_events
       ${whereClause}
       ORDER BY detected_at DESC
       LIMIT $${p++} OFFSET $${p++}`,
      [...params, limit, offset],
    );

    const countRow = await pool.query(
      `SELECT COUNT(*) AS total FROM reg_update_events ${whereClause}`,
      params,
    );

    return res.json({
      ok: true,
      events: rows.rows,
      total:  parseInt(countRow.rows[0]?.total ?? "0", 10),
      limit,
      offset,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// ── GET /api/reg-tracker/status ───────────────────────────────────────────────

router.get("/reg-tracker/status", async (_req, res) => {
  try {
    const [stateRows, pendingRow, lastRunRow] = await Promise.all([
      pool.query(
        `SELECT framework_id, framework_name, last_version, last_checked_at
         FROM reg_tracker_state
         ORDER BY last_checked_at DESC`,
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM reg_update_events
         WHERE change_type != 'baseline_set' AND notified_at IS NULL`,
      ),
      pool.query(
        `SELECT ran_at, frameworks_checked, changes_found, email_sent
         FROM reg_tracker_runs
         ORDER BY ran_at DESC LIMIT 1`,
      ),
    ]);

    const pendingAlerts = parseInt(pendingRow.rows[0]?.count ?? "0", 10);
    const lastRun       = lastRunRow.rows[0] ?? null;
    const trackedCount  = stateRows.rows.length;
    const totalTracked  = TRACKED_FRAMEWORKS.length;

    return res.json({
      ok: true,
      summary: {
        trackedFrameworks:  totalTracked,
        baselineEstablished: trackedCount,
        pendingAlerts,
        lastRun,
        nextRunNote: "Every Monday ~08:00 UTC. Override via REG_TRACKER_CRON_DAY / REG_TRACKER_CRON_HOUR.",
      },
      frameworks: stateRows.rows,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// ── POST /api/reg-tracker/run (admin) ─────────────────────────────────────────

router.post("/reg-tracker/run", async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ ok: false, error: "Admin key required." });

  try {
    const { results, eventsFound, emailSent } = await runOnce({ notify: true });

    const updated  = results.filter((r) => r.status === "updated");
    const errored  = results.filter((r) => r.status === "error");
    const baseline = results.filter((r) => r.status === "baseline_set");

    return res.json({
      ok: true,
      summary: {
        checked:       results.length,
        updated:       updated.length,
        errors:        errored.length,
        baselineSet:   baseline.length,
        eventsFound,
        emailSent,
      },
      results,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// ── GET /api/reg-tracker/runs (admin) ────────────────────────────────────────

router.get("/reg-tracker/runs", async (req: Request, res: Response) => {
  if (!isAdmin(req)) return res.status(403).json({ ok: false, error: "Admin key required." });

  try {
    const rows = await pool.query(
      `SELECT id, ran_at, frameworks_checked, changes_found, email_sent, notify_email
       FROM reg_tracker_runs
       ORDER BY ran_at DESC
       LIMIT 50`,
    );
    return res.json({ ok: true, runs: rows.rows });
  } catch (err) {
    return res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
