import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";

export const DEFAULT_BRIEF_TIME_ZONE = "America/New_York";
export const DEFAULT_BRIEF_LOCAL_TIME = "08:00";
export function isValidLocalTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function localDateTime(now = new Date(), timeZone = DEFAULT_BRIEF_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 100) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(); return true; } catch { return false; }
}

type Row = { id: number; contact_id: number; candidate_name: string; role_title: string | null; stage: string; last_activity_at: Date | string; latest_message_status: string | null };
function proposal(row: Row) {
  const stage = row.stage === "replied" || row.latest_message_status === "replied" ? "replied" : row.stage;
  const kind = stage === "contacted" || stage === "replied" ? "followup" : stage === "qualified" ? "screen" : stage === "interview" || stage === "offer" ? "advance" : "new";
  const action = stage === "replied" ? "Follow up on reply" : stage === "contacted" ? "Follow up with candidate" : stage === "qualified" ? "Schedule a screen" : stage === "interview" || stage === "offer" ? "Advance candidate" : "Review new candidate";
  const days = stage === "contacted" ? 4 : ["qualified", "interview", "offer"].includes(stage) ? 1 : 0;
  return { id: `pipeline-${row.id}`, kind, contactId: row.contact_id, candidateName: row.candidate_name, roleTitle: row.role_title, action, dueAt: new Date(new Date(row.last_activity_at).getTime() + days * 86400000).toISOString() };
}

/** Read-only computation. Drafts are intentionally never included in worker snapshots. */
export async function computeDailyBrief(owner: string, includeDrafts: boolean, now = new Date(), timeZone = DEFAULT_BRIEF_TIME_ZONE) {
  const result = await db.execute<Row>(sql`
    SELECT p.id, p.contact_id, COALESCE(c.full_name, 'Unnamed') AS candidate_name, NULL::text AS role_title,
      p.stage, p.last_activity_at, NULL::text AS latest_message_status
    FROM recruiting_pipeline p INNER JOIN recruiting_contacts c ON c.id = p.contact_id AND c.owner_email = ${owner}
    WHERE p.owner_email = ${owner}
    ORDER BY p.last_activity_at ASC, p.id ASC LIMIT 501`);
  const fetchedRows = ((result as any).rows ?? result as any[]) as Row[];
  const rows = fetchedRows.slice(0, 500);
  const active = rows.filter((r) => r.stage !== "hired" && r.stage !== "rejected");
  const businessDate = localDateTime(now, timeZone).date;
  const overdue = active.filter((r) => {
    const days = r.stage === "contacted" ? 4 : ["qualified", "interview", "offer"].includes(r.stage) ? 1 : 0;
    return localDateTime(new Date(new Date(r.last_activity_at).getTime() + days * 86400000), timeZone).date < businessDate;
  }).length;
  return {
    businessDate, generatedAt: now.toISOString(),
    counts: { tracked: rows.length, overdue, replies: rows.filter((r) => r.stage === "replied").length, drafts: 0 },
    proposals: active.slice(0, 20).map(proposal), proposalsLimited: active.length > 20 || fetchedRows.length > 500, truncated: fetchedRows.length > 500,
    provenance: includeDrafts ? "live" : "scheduled_snapshot",
  };
}

export async function ensureRecruitingDailyBriefTables() {
  await pool.query(`CREATE TABLE IF NOT EXISTS recruiting_daily_brief_schedules (
    id SERIAL PRIMARY KEY, owner_email TEXT NOT NULL UNIQUE, enabled BOOLEAN NOT NULL DEFAULT false,
    local_time TEXT NOT NULL DEFAULT '08:00', time_zone TEXT NOT NULL DEFAULT 'America/New_York',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS recruiting_daily_briefs (
    id SERIAL PRIMARY KEY, owner_email TEXT NOT NULL, business_date DATE NOT NULL, status TEXT NOT NULL DEFAULT 'running',
    snapshot JSONB, attempts INTEGER NOT NULL DEFAULT 0, error TEXT, locked_until TIMESTAMPTZ,
    generated_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(owner_email, business_date))`);
}

import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";
let started = false;
let scheduleCursor: string | null = null;
export function startRecruitingDailyBriefScheduler() {
  if (started) return; started = true;
  backgroundNow(() => ensureRecruitingDailyBriefTables().then(() => tick()).catch((error) => {
    console.error(JSON.stringify({ type: "RECRUITING_DAILY_BRIEF_SCHEDULER_FAILURE", phase: "startup", error: String(error) }));
  }));
  const timer = backgroundInterval(() => tick().catch((error) => {
    console.error(JSON.stringify({ type: "RECRUITING_DAILY_BRIEF_SCHEDULER_FAILURE", phase: "tick", error: String(error) }));
  }), 30_000); timer.unref();
}

export async function tick(now = new Date()) {
  const schedules = await pool.query(`SELECT owner_email, local_time, time_zone
    FROM recruiting_daily_brief_schedules
    WHERE enabled = true AND ($1::text IS NULL OR owner_email > $1)
    ORDER BY owner_email ASC LIMIT 100`, [scheduleCursor]);
  if (!schedules.rows.length) { scheduleCursor = null; return; }
  scheduleCursor = schedules.rows[schedules.rows.length - 1].owner_email;
  for (const schedule of schedules.rows) {
    let local;
    try { local = localDateTime(now, schedule.time_zone); } catch { continue; }
    const existing = await pool.query(
      `SELECT status, attempts, locked_until FROM recruiting_daily_briefs WHERE owner_email=$1 AND business_date=$2`,
      [schedule.owner_email, local.date],
    );
    const stale = existing.rows[0] && existing.rows[0].status !== "completed" &&
      (!existing.rows[0].locked_until || new Date(existing.rows[0].locked_until) < now);
    // Normal work is due at the configured minute. A stale claim is also
    // eligible outside that minute, allowing another replica to recover a
    // crashed worker.
    // A delayed tick must still run today's brief. The unique date row makes
    // this safe when several ticks/replicas observe the same due schedule.
    if (local.time < schedule.local_time && !stale) continue;
    const claim = await pool.query(`INSERT INTO recruiting_daily_briefs(owner_email,business_date,status,attempts,locked_until)
      VALUES($1,$2,'running',1,now()+interval '10 minutes')
      ON CONFLICT(owner_email,business_date) DO UPDATE SET status='running', attempts=recruiting_daily_briefs.attempts+1,
      locked_until=now()+interval '10 minutes', updated_at=now()
      WHERE recruiting_daily_briefs.status <> 'completed' AND
        (recruiting_daily_briefs.attempts < 3) AND
        (recruiting_daily_briefs.locked_until IS NULL OR recruiting_daily_briefs.locked_until < now())
      RETURNING id, attempts`, [schedule.owner_email, local.date]);
    if (!claim.rowCount) continue;
    const claimId = claim.rows[0].id;
    const claimAttempt = claim.rows[0].attempts;
    try {
      const snapshot = await computeDailyBrief(schedule.owner_email, false, now, schedule.time_zone);
      await pool.query(`UPDATE recruiting_daily_briefs SET status='completed',snapshot=$1,generated_at=$2,locked_until=NULL,updated_at=now() WHERE id=$3 AND attempts=$4 AND status='running'`, [snapshot, now, claimId, claimAttempt]);
    } catch (error) {
      await pool.query(`UPDATE recruiting_daily_briefs SET status='failed',error=$1,locked_until=NULL,updated_at=now() WHERE id=$2 AND attempts=$3 AND status='running'`, [error instanceof Error ? error.message : String(error), claimId, claimAttempt]);
      console.error(JSON.stringify({ type: "RECRUITING_DAILY_BRIEF_GENERATION_FAILURE", owner: schedule.owner_email, error: String(error) }));
    }
  }
}

export async function latestSnapshot(owner: string) {
  const result = await pool.query(`SELECT business_date, status, snapshot, generated_at FROM recruiting_daily_briefs WHERE owner_email=$1 ORDER BY business_date DESC LIMIT 1`, [owner]);
  return result.rows[0] ?? null;
}