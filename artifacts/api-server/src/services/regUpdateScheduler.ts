/**
 * regUpdateScheduler.ts — Weekly regulation update checker.
 *
 * Schedule: every Monday at 08:00 UTC (configurable via REG_TRACKER_CRON_DAY
 * / REG_TRACKER_CRON_HOUR env vars).
 *
 * On each run:
 *  1. Call runRegChecks() against all tracked frameworks.
 *  2. Pull any unnotified update events from DB.
 *  3. Build and send the weekly email digest to REG_TRACKER_NOTIFY_EMAIL
 *     (defaults to GMAIL_EMAIL if not set).
 *  4. Mark notified events.
 *
 * The scheduler stores its last-run timestamp in the DB so a server restart
 * within the same week does not re-fire.
 */

import { pool } from "@workspace/db";
import { runRegChecks, buildDigestEmail, TRACKED_FRAMEWORKS } from "./regUpdateTracker.js";
import { sendMail } from "../lib/mailer.js";

// ── Config ────────────────────────────────────────────────────────────────────

const CRON_DAY  = parseInt(process.env.REG_TRACKER_CRON_DAY  ?? "1", 10); // 0=Sun … 6=Sat; default Monday
const CRON_HOUR = parseInt(process.env.REG_TRACKER_CRON_HOUR ?? "8", 10); // UTC hour; default 08:00

// Notify address — explicit env var, else fall back to the Gmail sender address.
function getNotifyEmail(): string {
  return process.env.REG_TRACKER_NOTIFY_EMAIL ?? process.env.GMAIL_EMAIL ?? "";
}

// ── Internal state ────────────────────────────────────────────────────────────

import { backgroundInterval, backgroundTimeout } from "../lib/applicationLifecycle.js";
let _timer: ReturnType<typeof setInterval> | null = null;
let _running = false; // debounce: never two runs at once

// ── Public: start scheduler ───────────────────────────────────────────────────

export function startRegUpdateScheduler(): void {
  if (_timer) return; // already started

  console.log(
    `[RegTracker] Scheduler started — fires every Monday ~${CRON_HOUR.toString().padStart(2, "0")}:00 UTC`,
  );

  // Check every 60 minutes whether it's time to run.
  _timer = backgroundInterval(() => maybeFire(), 60 * 60 * 1000);

  // Also attempt immediately on boot (handles missed window across restarts).
  backgroundTimeout(() => maybeFire(), 5_000);
}

// ── Run once (manually or from scheduler) ────────────────────────────────────

export async function runOnce(opts: { notify?: boolean } = {}): Promise<{
  results: Awaited<ReturnType<typeof runRegChecks>>;
  eventsFound: number;
  emailSent: boolean;
}> {
  if (_running) throw new Error("A check is already in progress.");
  _running = true;
  try {
    console.log("[RegTracker] Starting regulation check run…");

    const results = await runRegChecks();

    // Fetch unnotified change events (exclude baseline_set from digest unless
    // notify=true, which only happens on the first-ever baseline run).
    const eventTypes = opts.notify
      ? ["new_version", "content_update", "new_publication", "baseline_set"]
      : ["new_version", "content_update", "new_publication"];

    const evtRows = await pool.query<{
      id: number;
      framework_id: string;
      framework_name: string;
      change_type: string;
      previous_value: string | null;
      current_value: string;
      summary: string;
      url: string;
      detected_at: Date;
    }>(
      `SELECT id, framework_id, framework_name, change_type,
              previous_value, current_value, summary, url, detected_at
       FROM reg_update_events
       WHERE notified_at IS NULL
         AND change_type = ANY($1::text[])
       ORDER BY detected_at DESC`,
      [eventTypes],
    );

    const events = evtRows.rows;
    let emailSent = false;
    const notifyEmail = getNotifyEmail();

    if (notifyEmail) {
      const { subject, text, html } = buildDigestEmail(events, results);
      emailSent = await sendMail({ to: notifyEmail, subject, text, html });
    } else {
      console.warn(
        "[RegTracker] No notify email configured. Set REG_TRACKER_NOTIFY_EMAIL or GMAIL_EMAIL.",
      );
    }

    // Mark events as notified regardless of whether email sent (avoid requeue on every run)
    if (events.length > 0) {
      const ids = events.map((e: { id: number }) => e.id);
      await pool.query(
        `UPDATE reg_update_events SET notified_at = NOW() WHERE id = ANY($1::int[])`,
        [ids],
      );
    }

    // Record run in the scheduler state table
    await pool.query(
      `INSERT INTO reg_tracker_runs
         (ran_at, frameworks_checked, changes_found, email_sent, notify_email)
       VALUES (NOW(), $1, $2, $3, $4)`,
      [results.length, events.filter((e: { change_type: string }) => e.change_type !== "baseline_set").length, emailSent, notifyEmail || null],
    );

    console.log(
      `[RegTracker] Run complete — ${results.length} frameworks checked, ${events.length} event(s), email ${emailSent ? "sent" : "skipped"}.`,
    );

    return { results, eventsFound: events.length, emailSent };
  } finally {
    _running = false;
  }
}

// ── Internal: fire if window matches ─────────────────────────────────────────

async function maybeFire(): Promise<void> {
  try {
    const now = new Date();
    if (now.getUTCDay() !== CRON_DAY) return;
    if (now.getUTCHours() !== CRON_HOUR) return;

    // Check we haven't already run in the last 23 hours (prevent double-fire)
    const recent = await pool.query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM reg_tracker_runs WHERE ran_at > NOW() - INTERVAL '23 hours'`,
    );
    if (parseInt(recent.rows[0]?.count ?? "0", 10) > 0) return;

    await runOnce();
  } catch (err) {
    console.error("[RegTracker] Scheduled run failed (non-fatal):", (err as Error).message);
  }
}
