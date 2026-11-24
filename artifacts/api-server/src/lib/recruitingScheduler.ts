import {
  db,
  recruitingAggregatedJobsTable,
  recruitingSchedulerRunsTable,
  type RecruitingBoardRunResult,
} from "@workspace/db";
import { eq } from "drizzle-orm";

// Boards we have empirically confirmed return data. Add to this list when you
// discover a new working board token via the /recruiting → Job Board UI.
// The scheduler re-pulls each one before the recruiter workday.
const WATCHED_BOARDS: { source: string; boardToken: string }[] = [
  { source: "greenhouse", boardToken: "kairospower" },
  { source: "greenhouse", boardToken: "oklo" },
  { source: "greenhouse", boardToken: "energysolutions" },
  { source: "smartrecruiters", boardToken: "bwxt" },
  { source: "ashby", boardToken: "radiant" },
  { source: "ashby", boardToken: "antares" },
];

const DEFAULT_LOCAL_TIME = "05:30";
const DEFAULT_TIME_ZONE = "America/New_York";
const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_RETRIES = 2;

type Normalized = {
  externalId: string;
  title: string;
  department: string | null;
  location: string | null;
  workType: string | null;
  applyUrl: string;
  description: string | null;
  companyName: string;
  raw: any;
  postedAt: Date | null;
};

function envInt(name: string, fallback: number, min: number, max: number): number {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export function localDateTime(now = new Date(), timeZone = DEFAULT_TIME_ZONE): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

export function isValidLocalTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

async function fetchWithRetry(url: string, attempts: number, timeoutMs: number): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.ok) return response;
      if (response.status < 500 && response.status !== 429) throw new Error(`HTTP ${response.status}`);
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
  }
  throw lastError instanceof Error ? lastError : new Error("board fetch failed");
}

async function fetchBoard(source: string, boardToken: string): Promise<Normalized[]> {
  let url: string;
  if (source === "greenhouse") url = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs?content=true`;
  else if (source === "lever") url = `https://api.lever.co/v0/postings/${boardToken}?mode=json`;
  else if (source === "workable") url = `https://apply.workable.com/api/v1/widget/accounts/${boardToken}?detail=true`;
  else if (source === "smartrecruiters") url = `https://api.smartrecruiters.com/v1/companies/${boardToken}/postings?limit=100`;
  else if (source === "ashby") url = `https://api.ashbyhq.com/posting-api/job-board/${boardToken}?includeCompensation=true`;
  else throw new Error(`unknown source ${source}`);

  const retries = envInt("RECRUITING_BOARD_FETCH_RETRIES", DEFAULT_RETRIES, 0, 5);
  const timeoutMs = envInt("RECRUITING_BOARD_FETCH_TIMEOUT_MS", DEFAULT_TIMEOUT_MS, 1_000, 60_000);
  const r = await fetchWithRetry(url, retries + 1, timeoutMs);
  const j: any = await r.json();

  if (source === "greenhouse") {
    return (j.jobs || []).map((it: any) => ({
      externalId: String(it.id), title: it.title,
      department: it.departments?.[0]?.name || null,
      location: it.location?.name || null,
      workType: it.metadata?.find((m: any) => /work\s*type|remote/i.test(m.name))?.value || null,
      applyUrl: it.absolute_url,
      description: typeof it.content === "string" ? it.content.slice(0, 5000) : null,
      companyName: boardToken, raw: it,
      postedAt: it.updated_at ? new Date(it.updated_at) : null,
    }));
  }
  if (source === "smartrecruiters") {
    return (j.content || []).map((it: any) => ({
      externalId: String(it.id), title: it.name,
      department: it.department?.label || null,
      location: [it.location?.city, it.location?.region, it.location?.country].filter(Boolean).join(", ") || null,
      workType: it.typeOfEmployment?.label || null,
      applyUrl: it.ref || `https://jobs.smartrecruiters.com/${boardToken}/${it.id}`,
      description: null, companyName: boardToken, raw: it,
      postedAt: it.releasedDate ? new Date(it.releasedDate) : (it.createdOn ? new Date(it.createdOn) : null),
    }));
  }
  if (source === "ashby") {
    return (j.jobs || []).map((it: any) => ({
      externalId: String(it.id), title: it.title,
      department: it.department || it.team || null,
      location: it.location || it.locationName || null,
      workType: it.employmentType || null,
      applyUrl: it.applyUrl || it.jobUrl,
      description: typeof it.descriptionPlain === "string" ? it.descriptionPlain.slice(0, 5000) : null,
      companyName: boardToken, raw: it,
      postedAt: it.publishedAt ? new Date(it.publishedAt) : (it.updatedAt ? new Date(it.updatedAt) : null),
    }));
  }
  return [];
}

async function refreshOne(source: string, boardToken: string): Promise<{ ok: boolean; count: number; rowErrors: number; error?: string }> {
  try {
    const jobs = await fetchBoard(source, boardToken);
    let upserted = 0, rowErrors = 0;
    for (const j of jobs) {
      try {
        await db.insert(recruitingAggregatedJobsTable).values({
          source, boardToken, externalId: j.externalId,
          title: j.title, department: j.department, location: j.location,
          workType: j.workType, applyUrl: j.applyUrl, description: j.description,
          companyName: j.companyName, raw: j.raw, postedAt: j.postedAt,
        }).onConflictDoUpdate({
          target: [recruitingAggregatedJobsTable.source, recruitingAggregatedJobsTable.boardToken, recruitingAggregatedJobsTable.externalId],
          set: {
            title: j.title, department: j.department, location: j.location,
            workType: j.workType, applyUrl: j.applyUrl, description: j.description,
            companyName: j.companyName, raw: j.raw, fetchedAt: new Date(), postedAt: j.postedAt,
          },
        });
        upserted++;
      } catch { rowErrors++; }
    }
    return { ok: rowErrors === 0, count: upserted, rowErrors, error: rowErrors ? `${rowErrors} row upserts failed` : undefined };
  } catch (e: any) {
    return { ok: false, count: 0, rowErrors: 0, error: e?.message || "unknown" };
  }
}

type RefreshTrigger = "startup" | "schedule" | "manual";

let refreshInFlight: Promise<void> | null = null;

export async function refreshAll(trigger: RefreshTrigger = "manual") {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = runRefreshAll(trigger).finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

async function persistRunStart(input: {
  runId: string;
  trigger: RefreshTrigger;
  businessDate: string;
  timeZone: string;
  startedAt: Date;
}) {
  try {
    await db.insert(recruitingSchedulerRunsTable).values({
      ...input,
      status: "running",
      boardsTotal: WATCHED_BOARDS.length,
      boardResults: [],
    });
  } catch (error) {
    console.warn(JSON.stringify({
      type: "RECRUITING_RUN_LEDGER_WRITE_FAILED",
      runId: input.runId,
      phase: "start",
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

async function persistRunComplete(runId: string, values: {
  status: "completed" | "partial" | "failed";
  jobs: number;
  boardsOk: number;
  boardsTotal: number;
  rowErrors: number;
  boardResults: RecruitingBoardRunResult[];
  error: string | null;
  completedAt: Date;
}) {
  try {
    await db.update(recruitingSchedulerRunsTable)
      .set(values)
      .where(eq(recruitingSchedulerRunsTable.runId, runId));
  } catch (error) {
    console.warn(JSON.stringify({
      type: "RECRUITING_RUN_LEDGER_WRITE_FAILED",
      runId,
      phase: "complete",
      error: error instanceof Error ? error.message : String(error),
    }));
  }
}

async function runRefreshAll(trigger: RefreshTrigger) {
  const start = Date.now();
  const startedAt = new Date(start);
  const timeZone = process.env.RECRUITING_MORNING_TIME_ZONE || DEFAULT_TIME_ZONE;
  const businessDate = localDateTime(startedAt, timeZone).date;
  const runId = `recruiting-${startedAt.toISOString()}`;
  await persistRunStart({ runId, trigger, businessDate, timeZone, startedAt });
  const results = await Promise.allSettled(WATCHED_BOARDS.map(b => refreshOne(b.source, b.boardToken)));
  let total = 0, failed = 0, rowErrors = 0;
  const boardResults: RecruitingBoardRunResult[] = [];
  results.forEach((r, i) => {
    const b = WATCHED_BOARDS[i];
    if (r.status === "fulfilled" && r.value.ok) {
      total += r.value.count;
      boardResults.push({ source: b.source, boardToken: b.boardToken, status: "ok", jobs: r.value.count, rowErrors: 0 });
      console.log(JSON.stringify({ type: "RECRUITING_BOARD_REFRESH", runId, source: b.source, boardToken: b.boardToken, status: "ok", jobs: r.value.count }));
    } else {
      failed++;
      if (r.status === "fulfilled") {
        total += r.value.count;
        rowErrors += r.value.rowErrors;
      }
      const reason = r.status === "fulfilled" ? r.value.error : (r.reason as any)?.message;
      boardResults.push({
        source: b.source,
        boardToken: b.boardToken,
        status: "failed",
        jobs: r.status === "fulfilled" ? r.value.count : 0,
        rowErrors: r.status === "fulfilled" ? r.value.rowErrors : 0,
        error: reason || "unknown",
      });
      console.warn(JSON.stringify({ type: "RECRUITING_BOARD_REFRESH", runId, source: b.source, boardToken: b.boardToken, status: "failed", error: reason }));
    }
  });
  const boardsOk = WATCHED_BOARDS.length - failed;
  const status = failed === 0 ? "completed" : boardsOk > 0 ? "partial" : "failed";
  await persistRunComplete(runId, {
    status,
    jobs: total,
    boardsOk,
    boardsTotal: WATCHED_BOARDS.length,
    rowErrors,
    boardResults,
    error: failed ? `${failed} of ${WATCHED_BOARDS.length} boards failed` : null,
    completedAt: new Date(),
  });
  console.log(JSON.stringify({ type: "RECRUITING_REFRESH_COMPLETE", runId, status, jobs: total, boardsOk, boardsTotal: WATCHED_BOARDS.length, rowErrors, durationMs: Date.now() - start }));
}

import { backgroundInterval, backgroundNow } from "./applicationLifecycle.js";
let started = false;
export function startRecruitingScheduler() {
  if (started) return;
  started = true;
  const configuredTime = process.env.RECRUITING_MORNING_LOCAL_TIME || DEFAULT_LOCAL_TIME;
  const localTime = isValidLocalTime(configuredTime) ? configuredTime : DEFAULT_LOCAL_TIME;
  const timeZone = process.env.RECRUITING_MORNING_TIME_ZONE || DEFAULT_TIME_ZONE;
  let lastBusinessDate = "";
  const run = (reason: "startup" | "schedule") => refreshAll(reason).catch(error =>
    console.error(JSON.stringify({ type: "RECRUITING_REFRESH_FAILED", reason, error: error instanceof Error ? error.message : String(error) }))
  );
  if (process.env.RECRUITING_REFRESH_ON_STARTUP !== "false") backgroundNow(() => run("startup"));
  const timer = backgroundInterval(() => {
    const local = localDateTime(new Date(), timeZone);
    if (local.time !== localTime || local.date === lastBusinessDate) return;
    lastBusinessDate = local.date;
    return run("schedule");
  }, 30_000);
  timer.unref();
  console.log(`[recruiting-scheduler] started — ${WATCHED_BOARDS.length} boards at ${localTime} ${timeZone}; startup=${process.env.RECRUITING_REFRESH_ON_STARTUP !== "false"}`);
}
