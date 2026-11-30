import { Router, type Request, type Response } from "express";
import {
  db,
  recruitingJobsTable,
  recruitingAggregatedJobsTable,
  recruitingContractLeadsTable,
  recruitingContactsTable,
  recruitingCompaniesTable,
  recruitingMoodBoardsTable,
  recruitingPipelineTable,
  recruitingPipelineStageEventsTable,
  recruitingNotesTable,
  recruiterMessagesTable,
  recruiterSequencesTable,
  recruiterOrgMembersTable,
  recruitingResumesTable,
  recruitingUserResumesTable,
  recruitingJobApplicationsTable,
  recruitingSchedulerRunsTable,
  insertRecruitingJobSchema,
  insertRecruitingContactSchema,
  insertRecruitingCompanySchema,
  insertRecruitingPipelineSchema,
  insertRecruitingNoteSchema,
} from "@workspace/db";
import { desc, eq, and, notInArray, sql, inArray, or, ilike, lt } from "drizzle-orm";
import { serp, synthesize, geminiText, webSearchCapabilities } from "../lib/webSearch.js";
import { isRecruitingDraftModelConfigured } from "../lib/recruitingAiConfiguration.js";
import { chat } from "../lib/aiClient.js";
import {
  ensureCanCharge, chargeCredits, getQuota, respondIfQuotaExceeded,
  QuotaExceededError,
} from "../lib/hunterQuota.js";
import { extractTags } from "../services/scoutScoring.js";
import { deriveSkillsFromText } from "../services/skillExtraction.js";
import { assessResumeSafety } from "../services/promptInjectionGuard.js";
import { buildWebsiteBrief, extractBriefSignals, selectBriefCrawlTargets, storedWebsiteBrief } from "../services/moodBoardWebsiteBrief.js";
import { findTopJobMatches, scoreResumeAgainstJob, verifyJobKey } from "../services/resumeJobMatcher.js";
import { sendGmail, isGmailSendConfigured } from "../services/gmailSend.js";
import { isAdminEmail } from "@workspace/admin-emails";
import crypto from "node:crypto";
import { emitPersistedOutcome } from "../services/governedOutcomeEmitter.js";
import { retainApplicationResume, readApplicationResume } from "../services/applicationResumeSnapshot.js";
import { computeScoutResumeFit } from "../services/scoutResumeMatching.js";
import { ensureScoutPriorityTables } from "../services/scoutPriorities.js";
import { ensureCareerTables, savePersonalResume, storeResumeOriginal, clearPersonalPrimary, assertNoDuplicateResume } from "../services/recruitingCareer.js";
import { resumeStorageReady } from "../services/resumeStorageReadiness.js";
import { createPocketImportRouter } from "./recruitingPocket.js";
import { createStaffedEmployeesRouter } from "./recruitingStaffedEmployees.js";
import { createCareerRouter } from "./recruiting-career.js";
import { createVaultManagementRouter } from "./recruiting-vault-management.js";
import { applyVaultAnnotation, vaultAnnotations, vaultAnnotationMatch, vaultDocumentVisible, cleanVaultOriginals } from "../services/recruitingVaultManagement.js";
import { extractPdfResumeText } from "../services/resumeTextExtraction.js";
import { readRecruitingKpis } from "../services/recruitingKpis.js";
import { getCandidatePipeline } from "../services/scoutVaultIntelligence.js";
import personalFunnelRouter from "./recruiting-personal-funnel.js";

const router = Router();
router.use(personalFunnelRouter);

const APOLLO_KEY = process.env.APOLLO_API_KEY ?? null;
const HUNTER_KEY = process.env.HUNTER_API_KEY ?? null;
function readinessMachineAuthorized(req: Request) {
  const expected = process.env.GP_PRODUCT_READINESS_TOKEN_SHA256;
  const token = req.header("authorization")?.match(/^Bearer ([A-Za-z0-9._~-]{32,512})$/)?.[1];
  const actual = token ? crypto.createHash("sha256").update(token).digest("hex") : "";
  return Boolean(expected && token && expected.length === actual.length
    && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual)));
}

// Authenticated, bounded package readiness.  Boolean capability results are
// safe to expose to a signed-in operator; values and provider credentials are
// never returned.
router.get("/recruiting/health", async (req, res) => {
  if (!readinessMachineAuthorized(req)) return res.status(401).json({ error: "product_readiness_authentication_required" });
  let database = false;
  try {
    await Promise.race([
      db.execute(sql`SELECT 1`),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 750)),
    ]);
    database = true;
  } catch { /* readiness remains false */ }
  const auth = Boolean(process.env.CLERK_SECRET_KEY);
  const ready = database && auth;
  return res.status(ready ? 200 : 503).json({ ready, database, authConfigured: auth, recruitingRoute: true });
});

router.get("/recruiting/operational-readiness", async (req, res) => {
  if (!readinessMachineAuthorized(req)) return res.status(401).json({ error: "product_readiness_authentication_required" });
  let database = false;
  try { await db.execute(sql`SELECT 1`); database = true; } catch { /* bounded false */ }
  const providers = {
    email: Boolean(process.env.RESEND_API_KEY || process.env.GMAIL_CLIENT_ID),
    enrichment: Boolean(process.env.APOLLO_API_KEY || process.env.HUNTER_API_KEY),
    jobBoards: Boolean(process.env.SERPAPI_API_KEY || process.env.JOOBLE_API_KEY || process.env.ADZUNA_APP_ID),
    model: Boolean(process.env.GEMINI_API_KEY) || isRecruitingDraftModelConfigured(),
  };
  const ready = database && Boolean(process.env.CLERK_SECRET_KEY) && Object.values(providers).every(Boolean);
  return res.status(ready ? 200 : 503).json({ ready, database, authConfigured: Boolean(process.env.CLERK_SECRET_KEY), providers });
});

if (!APOLLO_KEY) console.warn("[recruiting] APOLLO_API_KEY not set — Apollo endpoints will return 503");
if (!HUNTER_KEY) console.warn("[recruiting] HUNTER_API_KEY not set — Hunter endpoints will return 503");

function requireKey(key: string | null, name: string, res: Response): boolean {
  if (!key) {
    res.status(503).json({
      error: "integration_not_configured",
      message: `${name} API key is not set. Add ${name.toUpperCase()}_API_KEY to your secrets.`,
    });
    return false;
  }
  return true;
}

// Resolve a stable owner key for scoping contacts/pipeline/notes.
//
// Priority:
//   1. `verifiedEmail` set by requireAuth (signed-in guardian-qs users keep
//      their existing data — same key as before).
//   2. `X-Recruiting-Session` header — a client-supplied UUID kept in
//      localStorage by anonymous kojie-tools users so each browser keeps a
//      private workspace without requiring sign-up.
//
// Never trust client body fields for ownership. Header value is normalized to
// `guest:<uuid>` so it can never collide with a real email address.
function ownerOf(req: Request): string {
  const email = (req as any).verifiedEmail as string | undefined;
  if (email) return email.toLowerCase();
  const guest = req.header("x-recruiting-session");
  if (guest && /^[A-Za-z0-9_-]{8,64}$/.test(guest)) return `guest:${guest}`;
  return "";
}

router.get("/recruiting/kpis", async (req, res) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const days = req.query.days === undefined ? 30 : Number(req.query.days);
  if (![7, 30, 90].includes(days)) return res.status(400).json({ error: "days_must_be_7_30_or_90" });
  res.setHeader("Cache-Control", "private, no-store");
  try {
    return res.json(await readRecruitingKpis(owner, days));
  } catch {
    return res.status(503).json({ error: "recruiting_kpis_unavailable" });
  }
});

// Sanitize error messages so we never echo internal URLs (which contain api_key) to clients.
function safeErrorMessage(err: any, fallback: string): string {
  const raw = (err && typeof err.message === "string") ? err.message : "";
  // Strip anything that looks like a URL or api_key fragment
  if (!raw || /https?:\/\//i.test(raw) || /api_?key/i.test(raw)) return fallback;
  return raw.slice(0, 200);
}

// Centralized fetch with retry/backoff for upstream rate limits (429) and 5xx.
// - Honors Retry-After header (seconds or HTTP-date)
// - Capped exponential backoff with jitter
// - Max 3 attempts total
async function fetchWithRetry(url: string, init: RequestInit, label: string): Promise<globalThis.Response> {
  const maxAttempts = 3;
  let lastResp: globalThis.Response | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const r = await fetch(url, init);
    if (r.ok) return r;
    if (r.status !== 429 && r.status < 500) return r; // don't retry 4xx other than 429
    lastResp = r;
    if (attempt === maxAttempts) break;

    let waitMs = Math.min(2000 * Math.pow(2, attempt - 1), 8000) + Math.floor(Math.random() * 250);
    const ra = r.headers.get("retry-after");
    if (ra) {
      const asNum = Number(ra);
      if (Number.isFinite(asNum)) {
        waitMs = Math.min(asNum * 1000, 15000);
      } else {
        const asDate = Date.parse(ra);
        if (!Number.isNaN(asDate)) waitMs = Math.min(Math.max(asDate - Date.now(), 0), 15000);
      }
    }
    console.warn(`[recruiting] ${label} returned ${r.status}; retry ${attempt}/${maxAttempts - 1} in ${waitMs}ms`);
    await new Promise((res) => setTimeout(res, waitMs));
  }
  return lastResp as globalThis.Response;
}

// Integration status moved to recruiting-public.ts so frontend can read it
// without an auth round-trip. The endpoint only returns boolean flags.

// ── OUR OWN JOB POSTINGS ─────────────────────────────────────────────────────
// GET /recruiting/jobs
//   default       → public board: only `moderationStatus = 'approved'` jobs.
//   ?mine=1       → caller's own postings, any moderation status (requires
//                   either auth or X-Recruiting-Session — owner-scoped).
//   ?moderation=pending|rejected|all
//                 → admin moderation queue (requires verifiedIsAdmin from
//                   optionalAuth Bearer token).
router.get("/recruiting/jobs", async (req, res) => {
  try {
    const status = (req.query.status as string) || undefined;
    const mine = req.query.mine === "1" || req.query.mine === "true";
    const moderation = (req.query.moderation as string) || undefined;

    const conds: any[] = [];
    if (status) conds.push(eq(recruitingJobsTable.status, status));

    if (moderation) {
      const isAdminUser = !!(req as any).verifiedIsAdmin;
      if (!isAdminUser) return res.status(403).json({ error: "admin_required" });
      if (moderation !== "all") {
        conds.push(eq(recruitingJobsTable.moderationStatus, moderation));
      }
    } else if (mine) {
      const owner = ownerOf(req);
      if (!owner) return res.status(401).json({ error: "auth_required" });
      conds.push(eq(recruitingJobsTable.postedBy, owner));
    } else {
      conds.push(eq(recruitingJobsTable.moderationStatus, "approved"));
    }

    const where = conds.length === 1 ? conds[0] : (conds.length > 1 ? and(...conds) : undefined);
    const rows = where
      ? await db.select().from(recruitingJobsTable).where(where).orderBy(desc(recruitingJobsTable.updatedAt))
      : await db.select().from(recruitingJobsTable).orderBy(desc(recruitingJobsTable.updatedAt));
    return res.json(rows);
  } catch (err: any) {
    console.error("[recruiting] list jobs failed:", err);
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// ── Cross-app navigation stats ───────────────────────────────────────────────
// Single endpoint that powers the RecruitingNav strip rendered on three
// surfaces (guardian-qs Moderation, talent-scout AppLayout, public Jobs).
// Returns the six counts that describe the end-to-end recruiting funnel so
// every surface shows the same numbers and the user can see where work is
// pooling — "by the math".
//
//   pendingModeration → public submissions awaiting admin review
//   approvedJobs      → jobs visible on the public board
//   activeScouts      → recruiter_sequences with status=active
//   inboxPending      → recruiter_messages.status = draft (awaiting approval)
//   inboxSent         → recruiter_messages.status in (sent, replied) (out the door)
//   inboxReplies      → recruiter_messages.status = inbound (real candidate replies)
//
// Public on purpose — no PII leaks, just counts. Cheap (6 COUNT queries) but
// frontends should still cache with react-query / a short interval.
router.get("/recruiting/nav-stats", async (_req, res) => {
  try {
    const cnt = () => sql<number>`cast(count(*) as int)`.as("c");
    const [
      [{ c: pendingModeration = 0 } = { c: 0 }],
      [{ c: approvedJobs = 0 } = { c: 0 }],
      [{ c: activeScouts = 0 } = { c: 0 }],
      [{ c: inboxPending = 0 } = { c: 0 }],
      [{ c: inboxSent = 0 } = { c: 0 }],
      [{ c: inboxReplies = 0 } = { c: 0 }],
    ] = await Promise.all([
      db.select({ c: cnt() }).from(recruitingJobsTable).where(eq(recruitingJobsTable.moderationStatus, "pending")),
      db.select({ c: cnt() }).from(recruitingJobsTable).where(eq(recruitingJobsTable.moderationStatus, "approved")),
      db.select({ c: cnt() }).from(recruiterSequencesTable).where(eq(recruiterSequencesTable.status, "active")),
      db.select({ c: cnt() }).from(recruiterMessagesTable).where(eq(recruiterMessagesTable.status, "draft")),
      db.select({ c: cnt() }).from(recruiterMessagesTable).where(inArray(recruiterMessagesTable.status, ["sent", "replied"])),
      db.select({ c: cnt() }).from(recruiterMessagesTable).where(eq(recruiterMessagesTable.status, "inbound")),
    ]);
    res.json({
      pendingModeration, approvedJobs, activeScouts,
      inboxPending, inboxSent, inboxReplies,
    });
  } catch (err: any) {
    console.error("[recruiting] nav-stats failed:", err);
    res.status(500).json({ error: safeErrorMessage(err, "stats_failed") });
  }
});

router.post("/recruiting/jobs", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const parsed = insertRecruitingJobSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
    }
    // Stamp postedBy + force moderationStatus to "pending" on every insert,
    // regardless of any client-supplied value. Approval happens via the
    // admin-only POST /jobs/:id/moderate endpoint below.
    const {
      moderationStatus: _ms, moderatedBy: _mb, moderatedAt: _mt, moderationNote: _mn,
      ...safe
    } = parsed.data as any;
    const [row] = await db.insert(recruitingJobsTable)
      .values({ ...safe, postedBy: owner, moderationStatus: "pending" })
      .returning();
    return res.status(201).json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "create_failed") });
  }
});

// Update/delete are restricted to the original poster — anonymous guests
// cannot mutate jobs created by other guests or by signed-in users.
router.patch("/recruiting/jobs/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });
    // Strip fields the owner is never allowed to self-set.
    const {
      postedBy: _ignore,
      moderationStatus: _ms, moderatedBy: _mb, moderatedAt: _mt, moderationNote: _mn,
      ...patch
    } = req.body || {};
    const [row] = await db.update(recruitingJobsTable)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(recruitingJobsTable.id, id), eq(recruitingJobsTable.postedBy, owner)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found_or_forbidden" });
    return res.json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "update_failed") });
  }
});

router.delete("/recruiting/jobs/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });
    const del = await db.delete(recruitingJobsTable)
      .where(and(eq(recruitingJobsTable.id, id), eq(recruitingJobsTable.postedBy, owner)))
      .returning({ id: recruitingJobsTable.id });
    if (del.length === 0) return res.status(404).json({ error: "not_found_or_forbidden" });
    return res.status(204).end();
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "delete_failed") });
  }
});

// ── MODERATION (admin-only) ──────────────────────────────────────────────────
// Admin = signed-in user whose JWT carries isAdmin=true. Comes from the
// optionalAuth middleware that wraps the recruiting router.
router.post("/recruiting/jobs/:id/moderate", async (req, res) => {
  try {
    if (!(req as any).verifiedIsAdmin) return res.status(403).json({ error: "admin_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });
    const decision = String(req.body?.decision || "").toLowerCase();
    if (!["approved", "rejected", "pending"].includes(decision)) {
      return res.status(400).json({ error: "invalid_decision" });
    }
    const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 1000) : null;
    const [row] = await db.update(recruitingJobsTable)
      .set({
        moderationStatus: decision,
        moderatedBy: (req as any).verifiedEmail || null,
        moderatedAt: new Date(),
        moderationNote: note,
        updatedAt: new Date(),
      })
      .where(eq(recruitingJobsTable.id, id))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    return res.json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "moderate_failed") });
  }
});

// ── AGGREGATED JOBS (cached pulls from public board APIs) ────────────────────
//
// Salary projection: the `raw` jsonb column holds the upstream payload,
// from which a few sources expose machine-readable salary ranges:
//
//   - Adzuna   → `raw.salary_min` / `raw.salary_max` (numeric, per-year USD
//                 by default; `salary_is_predicted` flags Adzuna's own
//                 imputation but we surface the value either way since
//                 their model is calibrated to the local market).
//   - USAJOBS  → `raw.MatchedObjectDescriptor.PositionRemuneration[0]`
//                 with MinimumRange / MaximumRange / RateIntervalCode.
//                 GS-grade postings use "Per Year"; wage-grade use "Per
//                 Hour" — we map to {year,hour} for the UI to render /yr
//                 vs /hr without re-parsing the code.
//
// Greenhouse / Lever / Workable / SmartRecruiters / Ashby / Workday /
// BambooHR / Jooble rarely expose structured salary and we deliberately
// don't string-scrape free-text (high false-positive rate around
// "$50,000 contract value" etc). Those rows surface as "Salary not
// disclosed" — which is itself a signal worth filtering on.
//
// All fields are nullable; the client renders a chip only when at least
// one of {salaryMin, salaryMax} is non-null.
function extractSalaryFromRaw(source: string, raw: any): {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: "year" | "hour" | null;
} {
  const empty = { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null };
  if (!raw || typeof raw !== "object") return empty;
  try {
    if (source === "adzuna") {
      const min = Number(raw.salary_min);
      const max = Number(raw.salary_max);
      const hasMin = Number.isFinite(min) && min > 0;
      const hasMax = Number.isFinite(max) && max > 0;
      if (!hasMin && !hasMax) return empty;
      // Currency truthfulness — the Adzuna board picker accepts country
      // codes (gb/au/ca/…), so a UK pull returns GBP figures. Reading the
      // payload's currency field (or falling back to the per-country
      // domain in `redirect_url` when absent) prevents the UI from
      // labeling a £45k salary as $45k.
      const rawCurrency = String(raw.salary_currency ?? "").trim().toUpperCase();
      let salaryCurrency: string;
      if (/^[A-Z]{3}$/.test(rawCurrency)) {
        salaryCurrency = rawCurrency;
      } else {
        const url = String(raw.redirect_url ?? raw.adref ?? "").toLowerCase();
        const ccMatch = url.match(/api\.adzuna\.com\/v\d+\/api\/jobs\/([a-z]{2})\//);
        const cc = ccMatch?.[1] ?? "us";
        const CC_TO_CCY: Record<string, string> = {
          us: "USD", gb: "GBP", au: "AUD", ca: "CAD", de: "EUR", fr: "EUR",
          es: "EUR", it: "EUR", nl: "EUR", at: "EUR", be: "EUR", ch: "CHF",
          pl: "PLN", in: "INR", sg: "SGD", nz: "NZD", za: "ZAR", br: "BRL",
          mx: "MXN", ru: "RUB",
        };
        salaryCurrency = CC_TO_CCY[cc] ?? "USD";
      }
      return {
        salaryMin: hasMin ? Math.round(min) : null,
        salaryMax: hasMax ? Math.round(max) : null,
        salaryCurrency,
        salaryPeriod: "year",
      };
    }
    if (source === "usajobs") {
      const pr = raw?.MatchedObjectDescriptor?.PositionRemuneration;
      const item = Array.isArray(pr) ? pr[0] : pr;
      if (!item) return empty;
      const min = Number(item.MinimumRange);
      const max = Number(item.MaximumRange);
      const hasMin = Number.isFinite(min) && min > 0;
      const hasMax = Number.isFinite(max) && max > 0;
      if (!hasMin && !hasMax) return empty;
      const code = String(item.RateIntervalCode ?? item.Description ?? "").toLowerCase();
      const salaryPeriod: "year" | "hour" | null =
        /hour|hr/.test(code) ? "hour" : /annu|year|yr|pa/.test(code) ? "year" : null;
      return {
        salaryMin: hasMin ? Math.round(min) : null,
        salaryMax: hasMax ? Math.round(max) : null,
        salaryCurrency: "USD",
        salaryPeriod,
      };
    }
  } catch { /* fall through to empty */ }
  return empty;
}

router.get("/recruiting/jobs/aggregated", async (_req, res) => {
  try {
    const rows = await db.select().from(recruitingAggregatedJobsTable)
      .orderBy(desc(recruitingAggregatedJobsTable.fetchedAt))
      .limit(500);
    const enriched = rows.map((r) => ({
      ...r,
      ...extractSalaryFromRaw(r.source, r.raw),
    }));
    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// Protected operational evidence for the recruiter Morning Brief. Board results
// contain source names, counts, and bounded errors only—never provider secrets.
router.get("/recruiting/scheduler-runs", async (req, res) => {
  if (!ownerOf(req)) return res.status(401).json({ error: "auth_required" });
  try {
    const rows = await db.select().from(recruitingSchedulerRunsTable)
      .orderBy(desc(recruitingSchedulerRunsTable.startedAt))
      .limit(14);
    return res.json({ runs: rows });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "scheduler_run_list_failed") });
  }
});

// Workday list endpoint returns relative posted-on strings like "Posted 3 Days Ago",
// "Posted Today", "Posted Yesterday", or "Posted 30+ Days Ago". Parse defensively
// — if we can't read it, return null rather than a bogus date.
function parseWorkdayPostedOn(s: string): Date | null {
  const now = new Date();
  const m = String(s).trim().toLowerCase();
  if (/today/.test(m)) return now;
  if (/yesterday/.test(m)) return new Date(now.getTime() - 86_400_000);
  const days = m.match(/(\d+)\+?\s*day/);
  if (days) return new Date(now.getTime() - Number(days[1]) * 86_400_000);
  const months = m.match(/(\d+)\+?\s*month/);
  if (months) return new Date(now.getTime() - Number(months[1]) * 30 * 86_400_000);
  return null;
}

type NormalizedJob = {
  externalId: string; title: string; department?: string | null; location?: string | null;
  workType?: string | null; applyUrl: string; description?: string | null;
  companyName?: string | null; raw: any; postedAt?: Date | null;
};

router.post("/recruiting/jobs/aggregate", async (req, res) => {
  // Admin-only. This endpoint hits external partner ATS APIs (Greenhouse,
  // Lever, Workable, USAJobs, Workday) on Kojie's IP — leaving it open to
  // any guest with a minted X-Recruiting-Session UUID means a bot can burn
  // partner quota and potentially get our IP throttled by upstreams. The
  // recruiting-scheduler already refreshes the shared cache before each
  // recruiter workday, so
  // operator-triggered ad-hoc aggregation is the only legitimate caller.
  // Guests/visitors read aggregated jobs via GET /recruiting/jobs/aggregated
  // (the read endpoint, line ~299) which serves the cached rows.
  const email = (req as any).verifiedEmail as string | undefined;
  if (!email) return res.status(401).json({ error: "auth_required" });
  if (!isAdminEmail(email)) return res.status(403).json({ error: "admin_required" });
  // boardToken is `let` so source branches (currently usajobs) can canonicalize
  // it before the shared upsert loop keys cache rows on it.
  let { source, boardToken } = req.body || {};
  if (!source || !boardToken) {
    return res.status(400).json({ error: "missing_source_or_token" });
  }

  try {
    let normalized: NormalizedJob[] = [];

    if (source === "greenhouse") {
      const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardToken)}/jobs?content=true`;
      const r = await fetchWithRetry(url, {}, "greenhouse");
      if (!r.ok) return res.status(502).json({ error: `greenhouse_error_${r.status}` });
      const j: any = await r.json();
      normalized = (j.jobs || []).map((it: any): NormalizedJob => ({
        externalId: String(it.id),
        title: it.title,
        department: it.departments?.[0]?.name || null,
        location: it.location?.name || null,
        workType: it.metadata?.find((m: any) => /work\s*type|remote/i.test(m.name))?.value || null,
        applyUrl: it.absolute_url,
        description: typeof it.content === "string" ? it.content.slice(0, 5000) : null,
        companyName: boardToken,
        raw: it,
        postedAt: it.updated_at ? new Date(it.updated_at) : null,
      }));
    } else if (source === "lever") {
      const url = `https://api.lever.co/v0/postings/${encodeURIComponent(boardToken)}?mode=json`;
      const r = await fetchWithRetry(url, {}, "lever");
      if (!r.ok) return res.status(502).json({ error: `lever_error_${r.status}` });
      const j: any = await r.json();
      normalized = (Array.isArray(j) ? j : []).map((it: any): NormalizedJob => ({
        externalId: it.id,
        title: it.text,
        department: it.categories?.team || it.categories?.department || null,
        location: it.categories?.location || null,
        workType: it.categories?.commitment || null,
        applyUrl: it.applyUrl || it.hostedUrl,
        description: it.descriptionPlain?.slice(0, 5000) || null,
        companyName: boardToken,
        raw: it,
        postedAt: it.createdAt ? new Date(it.createdAt) : null,
      }));
    } else if (source === "workable") {
      const url = `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(boardToken)}?detail=true`;
      const r = await fetchWithRetry(url, {}, "workable");
      if (!r.ok) return res.status(502).json({ error: `workable_error_${r.status}` });
      const j: any = await r.json();
      normalized = (j.jobs || []).map((it: any): NormalizedJob => ({
        externalId: it.id || it.shortcode,
        title: it.title,
        department: it.department || null,
        location: [it.city, it.country].filter(Boolean).join(", ") || null,
        workType: it.workType || it.type || null,
        applyUrl: it.url || it.shortlink,
        description: it.description?.slice(0, 5000) || null,
        companyName: j.name || boardToken,
        raw: it,
        postedAt: it.published ? new Date(it.published) : null,
      }));
    } else if (source === "smartrecruiters") {
      const url = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(boardToken)}/postings?limit=100`;
      const r = await fetchWithRetry(url, {}, "smartrecruiters");
      if (!r.ok) return res.status(502).json({ error: `smartrecruiters_error_${r.status}` });
      const j: any = await r.json();
      normalized = (j.content || []).map((it: any): NormalizedJob => ({
        externalId: String(it.id),
        title: it.name,
        department: it.department?.label || null,
        location: [it.location?.city, it.location?.region, it.location?.country].filter(Boolean).join(", ") || null,
        workType: it.typeOfEmployment?.label || null,
        applyUrl: it.ref || `https://jobs.smartrecruiters.com/${boardToken}/${it.id}`,
        description: null,
        companyName: boardToken,
        raw: it,
        postedAt: it.releasedDate ? new Date(it.releasedDate) : (it.createdOn ? new Date(it.createdOn) : null),
      }));
    } else if (source === "ashby") {
      const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(boardToken)}?includeCompensation=true`;
      const r = await fetchWithRetry(url, {}, "ashby");
      if (!r.ok) return res.status(502).json({ error: `ashby_error_${r.status}` });
      const j: any = await r.json();
      normalized = (j.jobs || []).map((it: any): NormalizedJob => ({
        externalId: String(it.id),
        title: it.title,
        department: it.department || it.team || null,
        location: it.location || it.locationName || null,
        workType: it.employmentType || null,
        applyUrl: it.applyUrl || it.jobUrl,
        description: typeof it.descriptionPlain === "string" ? it.descriptionPlain.slice(0, 5000) : null,
        companyName: boardToken,
        raw: it,
        postedAt: it.publishedAt ? new Date(it.publishedAt) : (it.updatedAt ? new Date(it.updatedAt) : null),
      }));
    } else if (source === "workday") {
      // Workday Customer Experience (CXS) public search. boardToken format:
      //   "<host-prefix>/<site>"   e.g. "bechtel.wd1/Bechtel_Careers"
      //                                    "fluor.wd5/Fluor_External"
      //                                    "amentum.wd1/Amentum_Careers"
      //                                    "jacobs.wd1/Jacobs"
      // The first segment of host-prefix is the tenant id. Workday returns
      // a job list with externalPath; description requires a per-job call
      // we deliberately skip (200 jobs × 1 fetch = rate-limit risk). Users
      // can click the apply URL to read the full JD, and the JD parser /
      // scout-bridge dialogs accept the URL or paste downstream.
      const [hostPrefix, site] = String(boardToken).split("/").map((s: string) => s.trim());
      if (!hostPrefix || !site) {
        return res.status(400).json({
          error: "workday_token_format",
          detail: 'Workday token must be "<host-prefix>/<site>" (e.g. "bechtel.wd1/Bechtel_Careers"). The host-prefix is the subdomain before .myworkdayjobs.com; the site is the path segment after it.',
        });
      }
      const tenant = hostPrefix.split(".")[0];
      const base = `https://${hostPrefix}.myworkdayjobs.com`;
      const apiUrl = `${base}/wday/cxs/${encodeURIComponent(tenant)}/${encodeURIComponent(site)}/jobs`;
      const careersUrl = `${base}/${site}`;
      // Most D&D primes (Bechtel, Amentum, Fluor, Jacobs) front Workday with
      // Cloudflare bot-management. The CXS API rejects a cold POST with HTTP
      // 422 unless we first GET the careers page to acquire __cf_bm and
      // wday_vps_cookie, then replay them on the POST. Plain Workday tenants
      // (NVIDIA, etc.) accept the POST without priming — the prime is cheap
      // when not needed, mandatory when it is. We also send a browser-style
      // User-Agent because both Cloudflare and Workday gate on UA.
      const UA = "Mozilla/5.0 (compatible; KojieTalentScout/1.0; +recruiter)";
      const prime = await fetchWithRetry(careersUrl, {
        method: "GET",
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
      }, "workday:prime");
      // Aggregate every Set-Cookie into a single Cookie header for the POST.
      // node fetch returns a single comma-joined string; split on the
      // ", <name>=" boundary so we don't shred the comma-bearing Expires=.
      const raw = prime.headers.get("set-cookie") ?? "";
      const cookieHeader = raw
        .split(/,(?=\s*[A-Za-z0-9_\-]+=)/)
        .map((c: string) => c.split(";")[0].trim())
        .filter(Boolean)
        .join("; ");
      const r = await fetchWithRetry(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": UA,
          Referer: careersUrl,
          Origin: base,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 50, offset: 0, searchText: "" }),
      }, "workday");
      if (!r.ok) {
        const detail = r.status === 422 || r.status === 403
          ? "Workday rejected the request. The tenant/site may be wrong, or the firm has tightened bot-protection beyond simple cookie priming. Verify the URL works in a browser; if it does, the careers page may now require JavaScript execution."
          : `Workday returned HTTP ${r.status}.`;
        return res.status(502).json({ error: `workday_error_${r.status}`, detail });
      }
      const j: any = await r.json();
      normalized = (j.jobPostings || []).map((it: any): NormalizedJob => ({
        externalId: String(it.bulletFields?.[0] ?? it.externalPath ?? it.title),
        title: String(it.title ?? "Untitled role"),
        department: null, // Workday doesn't surface department on the list endpoint
        location: it.locationsText || null,
        workType: null,   // Workday hides employment type behind the detail endpoint
        applyUrl: it.externalPath ? `${careersUrl}${it.externalPath}` : careersUrl,
        description: null,
        companyName: tenant,
        raw: it,
        postedAt: it.postedOn ? parseWorkdayPostedOn(it.postedOn) : null,
      }));
    } else if (source === "bamboohr") {
      // BambooHR public careers list. boardToken = the company subdomain
      // (e.g. "ovivo" → ovivo.bamboohr.com/careers). The list endpoint
      // returns job metadata; full descriptions need a per-job fetch we
      // skip for the same rate-limit reason as Workday. The applyUrl
      // points at BambooHR's hosted job page where the operator can read
      // the full JD and trigger the "Make scout from this" bridge.
      const url = `https://${encodeURIComponent(boardToken)}.bamboohr.com/careers/list`;
      const r = await fetchWithRetry(url, {
        headers: { Accept: "application/json" },
      }, "bamboohr");
      if (!r.ok) return res.status(502).json({ error: `bamboohr_error_${r.status}` });
      const j: any = await r.json();
      const items: any[] = Array.isArray(j?.result) ? j.result : (Array.isArray(j) ? j : []);
      normalized = items
        // Filter out non-open postings — BambooHR returns drafts and closed roles.
        .filter((it: any) => !it.jobOpeningStatus || /open/i.test(String(it.jobOpeningStatus)))
        .map((it: any): NormalizedJob => {
          const loc = [it.locationCity, it.locationState, it.locationCountry].filter(Boolean).join(", ");
          return {
            externalId: String(it.id ?? it.jobOpeningId ?? ""),
            title: String(it.jobOpeningName ?? "Untitled role"),
            department: it.departmentLabel || null,
            location: loc || null,
            workType: it.employmentStatusLabel || null,
            applyUrl: it.atsCareerSiteJobUrl
              ?? `https://${boardToken}.bamboohr.com/careers/${it.id}`,
            description: null,
            companyName: boardToken,
            raw: it,
            postedAt: it.datePosted ? new Date(it.datePosted) : null,
          };
        });
    } else if (source === "usajobs") {
      // USAJOBS.gov — the federal job board. Unlike the per-company sources
      // above, USAJOBS is searched by KEYWORD across all agencies, so we
      // overload `boardToken` to carry the search term. Example tokens:
      //   "criticality safety"
      //   "decommissioning engineer"
      //   "health physicist"
      //
      // Agency-scoping is intentionally NOT exposed yet. USAJOBS's
      // `HiringAgencyCodes` 2-letter parameter does NOT map to cabinet
      // departments the way the public list suggests (verified: `DE`
      // returns VA/DoD/HHS postings, not DOE). Filtering by Department of
      // Energy requires the 4-char `Organization` codes (DN* family),
      // which differ by sub-agency. Defer until we ship the verified
      // sub-element code table.
      //
      // Auth: USAJOBS requires BOTH an Authorization-Key AND a registered
      // contact email sent as the User-Agent. Either missing → 401/403.
      const apiKey = process.env.USAJOBS_API_KEY ?? "";
      const userAgent = process.env.USAJOBS_USER_AGENT_EMAIL ?? "";
      if (!apiKey || !userAgent) {
        return res.status(503).json({
          error: "usajobs_unconfigured",
          detail: "USAJOBS_API_KEY and USAJOBS_USER_AGENT_EMAIL must both be set. Register at developer.usajobs.gov to obtain credentials.",
        });
      }
      // Canonicalize the keyword before persisting: trim outer whitespace,
      // collapse internal runs, lowercase. USAJOBS keyword search is case-
      // insensitive on the wire, so this prevents direct callers (curl,
      // scripts) from fragmenting the cache into "Criticality Safety" vs
      // "criticality safety" vs " criticality  safety " partitions that all
      // hold the same upstream results. boardToken is also the upsert key
      // — canonicalizing once at the edge is the only safe place.
      const keyword = String(boardToken).trim().replace(/\s+/g, " ").toLowerCase();
      if (!keyword) {
        return res.status(400).json({
          error: "usajobs_empty_query",
          detail: 'Provide a search keyword (e.g. "criticality safety", "decommissioning engineer", "health physicist").',
        });
      }
      // Reflect the canonical token back to the caller + downstream upsert
      // so the cache row is keyed on it, not the raw input.
      boardToken = keyword;
      const params = new URLSearchParams({ ResultsPerPage: "100", Keyword: keyword });
      const url = `https://data.usajobs.gov/api/Search?${params.toString()}`;
      const r = await fetchWithRetry(url, {
        headers: {
          Host: "data.usajobs.gov",
          "User-Agent": userAgent,
          "Authorization-Key": apiKey,
          Accept: "application/json",
        },
      }, "usajobs");
      if (!r.ok) {
        const body = await r.text().catch(() => "");
        return res.status(502).json({
          error: `usajobs_error_${r.status}`,
          detail: r.status === 401 || r.status === 403
            ? "USAJOBS rejected the credentials. Verify USAJOBS_API_KEY matches the key in your developer.usajobs.gov profile and USAJOBS_USER_AGENT_EMAIL is the email registered with that key."
            : body.slice(0, 300),
        });
      }
      const j: any = await r.json();
      const items: any[] = j?.SearchResult?.SearchResultItems ?? [];
      normalized = items.map((it: any): NormalizedJob => {
        const d = it?.MatchedObjectDescriptor ?? {};
        const loc = Array.isArray(d.PositionLocation) && d.PositionLocation.length > 0
          ? (d.PositionLocation[0].LocationName ?? null)
          : (d.PositionLocationDisplay ?? null);
        const applyUrl = (Array.isArray(d.ApplyURI) && d.ApplyURI[0]) || d.PositionURI || "";
        const summary = d?.UserArea?.Details?.JobSummary;
        return {
          // PositionID is USAJOBS's stable announcement number; survives
          // re-postings within an open vacancy window.
          externalId: String(d.PositionID ?? it?.MatchedObjectId ?? applyUrl),
          title: String(d.PositionTitle ?? "Untitled federal role"),
          department: d.OrganizationName ?? d.DepartmentName ?? null,
          location: loc,
          // PositionSchedule = e.g. "Full-time", "Part-time", "Multiple Schedules"
          workType: Array.isArray(d.PositionSchedule) && d.PositionSchedule.length > 0
            ? (d.PositionSchedule[0].Name ?? null)
            : null,
          applyUrl: applyUrl || `https://www.usajobs.gov/Search/Results?k=${encodeURIComponent(keyword)}`,
          description: typeof summary === "string" ? summary.slice(0, 5000) : null,
          // companyName is the cabinet-level department for federal roles,
          // falling back to the sub-agency if Department is absent.
          companyName: d.DepartmentName ?? d.OrganizationName ?? null,
          raw: it,
          postedAt: d.PublicationStartDate ? new Date(d.PublicationStartDate) : null,
        };
      });
    } else if (source === "google_jobs") {
      // SerpAPI Google Jobs engine — aggregates Indeed/LinkedIn/Glassdoor/
      // ZipRecruiter/etc. through Google's own jobs panel. Excellent
      // signal-to-noise for niche queries ("criticality safety engineer
      // Hanford") because Google's de-dup is already applied upstream.
      // boardToken = the search query.
      //
      // Auth: SERPAPI_API_KEY (already configured for SerpAPI Google web
      // search elsewhere in this codebase — no new secret).
      const apiKey = process.env.SERPAPI_API_KEY ?? "";
      if (!apiKey) {
        return res.status(503).json({
          error: "google_jobs_unconfigured",
          detail: "SERPAPI_API_KEY must be set. The SerpAPI Google Jobs engine reuses the same key as the existing web search.",
        });
      }
      const keyword = String(boardToken).trim().replace(/\s+/g, " ").toLowerCase();
      if (!keyword) {
        return res.status(400).json({
          error: "google_jobs_empty_query",
          detail: 'Provide a search query (e.g. "criticality safety engineer", "decommissioning engineer Hanford", "health physicist clearance").',
        });
      }
      boardToken = keyword;
      const params = new URLSearchParams({
        engine: "google_jobs",
        q: keyword,
        hl: "en",
        gl: "us",
        api_key: apiKey,
      });
      const url = `https://serpapi.com/search.json?${params.toString()}`;
      const r = await fetchWithRetry(url, { headers: { Accept: "application/json" } }, "google_jobs");
      if (!r.ok) {
        // Never echo SerpAPI's raw response body — the request URL (which
        // includes api_key as a querystring param) is sometimes reflected
        // back in error payloads. Return a sanitized message keyed on
        // status code with operator guidance for the common cases.
        const detail =
          r.status === 401 || r.status === 403
            ? "SERPAPI_API_KEY rejected. Verify the key at https://serpapi.com/manage-api-key and re-save the secret."
            : r.status === 429
              ? "SerpAPI rate limit / monthly quota exhausted — check usage at https://serpapi.com/dashboard."
              : `SerpAPI returned HTTP ${r.status}. Retry shortly; if persistent, check https://serpapi.com/status.`;
        return res.status(502).json({ error: `google_jobs_error_${r.status}`, detail });
      }
      const j: any = await r.json();
      // SerpAPI returns a top-level "error" string when the query is valid
      // but the engine produced no panel (e.g. region with no Google Jobs
      // coverage). Treat as empty, not failure.
      if (typeof j?.error === "string" && !Array.isArray(j?.jobs_results)) {
        normalized = [];
      } else {
        const items: any[] = Array.isArray(j?.jobs_results) ? j.jobs_results : [];
        normalized = items.map((it: any): NormalizedJob => {
          const apply = Array.isArray(it.apply_options) && it.apply_options.length > 0 ? it.apply_options[0] : null;
          const ext = it.detected_extensions ?? {};
          // posted_at is a relative string ("3 days ago", "Today"); reuse
          // the Workday parser for consistency.
          const postedAt = typeof ext.posted_at === "string" ? parseWorkdayPostedOn(`Posted ${ext.posted_at}`) : null;
          return {
            // job_id is SerpAPI's stable base64 token for the Google Jobs
            // panel entry — survives re-runs within a posting window.
            externalId: String(it.job_id ?? apply?.link ?? `${it.title}|${it.company_name}|${it.location}`),
            title: String(it.title ?? "Untitled role"),
            department: null,
            location: it.location ? String(it.location) : null,
            workType: ext.schedule_type ? String(ext.schedule_type) : null,
            applyUrl: apply?.link ?? it.share_link ?? `https://www.google.com/search?q=${encodeURIComponent(keyword)}&ibp=htl;jobs`,
            description: typeof it.description === "string" ? it.description.slice(0, 5000) : null,
            companyName: it.company_name ? String(it.company_name) : null,
            raw: it,
            postedAt,
          };
        });
      }
    } else if (source === "jooble") {
      // Jooble — global job-aggregator API. Free tier is generous (per-key
      // rate-limited, not per-call quota). Auth = path-segment API key
      // (POST https://jooble.org/api/<key>). boardToken = the search keyword.
      // We could split keyword + location, but keeping boardToken as a single
      // free-text query matches the USAJOBS / google_jobs pattern and lets
      // operators write "criticality safety Hanford" naturally.
      const apiKey = process.env.JOOBLE_API_KEY ?? "";
      if (!apiKey) {
        return res.status(503).json({
          error: "jooble_unconfigured",
          detail: "JOOBLE_API_KEY must be set. Request a free key at https://jooble.org/api/about.",
        });
      }
      const keyword = String(boardToken).trim().replace(/\s+/g, " ").toLowerCase();
      if (!keyword) {
        return res.status(400).json({
          error: "jooble_empty_query",
          detail: 'Provide a search query (e.g. "criticality safety", "decommissioning engineer Hanford").',
        });
      }
      boardToken = keyword;
      const r = await fetchWithRetry(
        `https://jooble.org/api/${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ keywords: keyword }),
        },
        "jooble",
      );
      if (!r.ok) {
        // Never echo Jooble's raw response body — the request URL embeds
        // JOOBLE_API_KEY as a path segment and could be reflected back in
        // error payloads. Sanitize.
        const detail =
          r.status === 401 || r.status === 403
            ? "JOOBLE_API_KEY rejected. Verify the key at https://jooble.org/api/about and re-save the secret."
            : r.status === 429
              ? "Jooble rate limit hit — slow down and retry shortly."
              : `Jooble returned HTTP ${r.status}. Retry shortly; if persistent, the API may be down.`;
        return res.status(502).json({ error: `jooble_error_${r.status}`, detail });
      }
      const j: any = await r.json();
      const items: any[] = Array.isArray(j?.jobs) ? j.jobs : [];
      normalized = items.map((it: any): NormalizedJob => {
        // Jooble `updated` is an ISO timestamp string.
        const postedAt = typeof it.updated === "string" ? new Date(it.updated) : null;
        return {
          // Jooble `id` is numeric & stable for the lifetime of the posting.
          // Fall back to the redirect link if id is missing (rare).
          externalId: String(it.id ?? it.link ?? `${it.title}|${it.company}|${it.location}`),
          title: String(it.title ?? "Untitled role"),
          department: null,
          location: it.location ? String(it.location) : null,
          workType: it.type ? String(it.type) : null,
          // Jooble links go through their redirect; that's fine — it bounces
          // to the original posting and tracks attribution. Fall back to a
          // deterministic Jooble search URL because applyUrl is NOT NULL in
          // recruiting_aggregated_jobs and a missing link would otherwise
          // cause the row to be silently dropped at insert time.
          applyUrl: it.link
            ? String(it.link)
            : `https://jooble.org/SearchResult?ukw=${encodeURIComponent(keyword)}`,
          description: typeof it.snippet === "string" ? it.snippet.slice(0, 5000) : null,
          companyName: it.company ? String(it.company) : null,
          raw: it,
          postedAt: postedAt && !isNaN(postedAt.getTime()) ? postedAt : null,
        };
      });
    } else if (source === "adzuna") {
      // Adzuna — job-board aggregator with country-scoped endpoints. Auth =
      // query params `app_id` + `app_key`. boardToken = the search keyword
      // (optionally "keyword | location" to scope to a city/region). We pin
      // country=us as the default; operators searching UK/AU/etc. can pass
      // boardToken="keyword|location|country" in the future. results_per_page
      // capped at 50 (Adzuna's hard limit).
      const appId = process.env.ADZUNA_APP_ID ?? "";
      const appKey = process.env.ADZUNA_API_KEY ?? "";
      if (!appId || !appKey) {
        return res.status(503).json({
          error: "adzuna_unconfigured",
          detail: "ADZUNA_APP_ID and ADZUNA_API_KEY must both be set. Register at https://developer.adzuna.com.",
        });
      }
      const raw = String(boardToken).trim().replace(/\s+/g, " ");
      if (!raw) {
        return res.status(400).json({
          error: "adzuna_empty_query",
          detail: 'Provide a search query (e.g. "decommissioning engineer" or "criticality safety | Hanford").',
        });
      }
      // Split on "|" into exactly 3 positional slots: keyword | location |
      // country. Empty slots are preserved (so "kw||gb" correctly means
      // UK-wide), country defaults to "us". Canonical boardToken is ALWAYS
      // "keyword|location|country" so equivalent queries collapse to one
      // cache key for stale-reconcile (e.g. "kw|loc" and "kw|loc|us" hash
      // identically).
      const slots = raw.split("|").map((s) => s.trim());
      const keyword = (slots[0] ?? "").toLowerCase();
      const where = slots[1] ?? "";
      const country = (slots[2] ?? "us").toLowerCase() || "us";
      if (!keyword) {
        return res.status(400).json({
          error: "adzuna_empty_query",
          detail: 'Provide a search query (e.g. "decommissioning engineer" or "criticality safety | Hanford").',
        });
      }
      if (!/^[a-z]{2}$/.test(country)) {
        return res.status(400).json({
          error: "adzuna_bad_country",
          detail: 'Country code must be 2 letters (e.g. "us", "gb", "au", "ca").',
        });
      }
      boardToken = `${keyword}|${where}|${country}`;
      const qs = new URLSearchParams({
        app_id: appId,
        app_key: appKey,
        results_per_page: "50",
        what: keyword,
        "content-type": "application/json",
      });
      if (where) qs.set("where", where);
      const r = await fetchWithRetry(
        `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?${qs.toString()}`,
        { headers: { Accept: "application/json" } },
        "adzuna",
      );
      if (!r.ok) {
        // Never echo Adzuna's raw response body — the request URL embeds
        // ADZUNA_APP_ID + ADZUNA_API_KEY as query params and the body can
        // reflect them back. Sanitize.
        const detail =
          r.status === 401 || r.status === 403
            ? "ADZUNA_APP_ID/ADZUNA_API_KEY rejected. Verify both at https://developer.adzuna.com and re-save the secrets."
            : r.status === 429
              ? "Adzuna rate limit hit — slow down and retry shortly."
              : `Adzuna returned HTTP ${r.status}. Retry shortly; if persistent, the API may be down.`;
        return res.status(502).json({ error: `adzuna_error_${r.status}`, detail });
      }
      const j: any = await r.json();
      const items: any[] = Array.isArray(j?.results) ? j.results : [];
      normalized = items.map((it: any): NormalizedJob => {
        const postedAt = typeof it.created === "string" ? new Date(it.created) : null;
        return {
          // Adzuna `id` is numeric & stable.
          externalId: String(it.id ?? it.redirect_url ?? `${it.title}|${it.company?.display_name}|${it.location?.display_name}`),
          title: String(it.title ?? "Untitled role"),
          department: it.category?.label ? String(it.category.label) : null,
          location: it.location?.display_name ? String(it.location.display_name) : null,
          workType: it.contract_time ? String(it.contract_time) : null,
          // redirect_url bounces through Adzuna with attribution; fall back to
          // the search results page so the row is never silently dropped at
          // insert time (applyUrl is NOT NULL).
          applyUrl: it.redirect_url
            ? String(it.redirect_url)
            : `https://www.adzuna.com/search?q=${encodeURIComponent(keyword)}`,
          description: typeof it.description === "string" ? it.description.slice(0, 5000) : null,
          companyName: it.company?.display_name ? String(it.company.display_name) : null,
          raw: it,
          postedAt: postedAt && !isNaN(postedAt.getTime()) ? postedAt : null,
        };
      });
    } else {
      return res.status(400).json({
        error: "unsupported_source",
        supported: ["greenhouse", "lever", "workable", "smartrecruiters", "ashby", "workday", "bamboohr", "usajobs", "google_jobs", "jooble", "adzuna"],
      });
    }

    let upserted = 0;
    for (const job of normalized) {
      try {
        await db.insert(recruitingAggregatedJobsTable).values({
          source, boardToken,
          externalId: job.externalId,
          title: job.title,
          department: job.department,
          location: job.location,
          workType: job.workType,
          applyUrl: job.applyUrl,
          description: job.description,
          companyName: job.companyName,
          raw: job.raw,
          postedAt: job.postedAt,
        }).onConflictDoUpdate({
          target: [
            recruitingAggregatedJobsTable.source,
            recruitingAggregatedJobsTable.boardToken,
            recruitingAggregatedJobsTable.externalId,
          ],
          set: {
            title: job.title, department: job.department, location: job.location,
            workType: job.workType, applyUrl: job.applyUrl, description: job.description,
            companyName: job.companyName, raw: job.raw, fetchedAt: new Date(), postedAt: job.postedAt,
          },
        });
        upserted++;
      } catch (e: any) {
        console.warn(`[recruiting] aggregate upsert failed for ${source}/${boardToken}/${job.externalId}:`, e.message);
      }
    }

    // Reconcile the cache: delete any rows for this (source, boardToken) whose
    // externalId is no longer present on the source board. Without this the
    // public /careers page would surface jobs that have been closed/removed
    // upstream, violating the honesty rule. Skip when the fetch returned
    // nothing — that's likely a transient upstream failure, not a wipe.
    let removed = 0;
    if (normalized.length > 0) {
      const liveIds = normalized.map((j) => j.externalId);
      const del = await db
        .delete(recruitingAggregatedJobsTable)
        .where(and(
          eq(recruitingAggregatedJobsTable.source, source),
          eq(recruitingAggregatedJobsTable.boardToken, boardToken),
          notInArray(recruitingAggregatedJobsTable.externalId, liveIds),
        ))
        .returning({ id: recruitingAggregatedJobsTable.id });
      removed = del.length;
    }

    return res.json({ source, boardToken, fetched: normalized.length, upserted, removed });
  } catch (err: any) {
    console.error("[recruiting] aggregate failed:", err);
    return res.status(500).json({ error: safeErrorMessage(err, "aggregate_failed") });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  CONTRACT LEADS — federal award intelligence (Tier 3)
//
//  USASpending.gov publishes every federal contract action as it's recorded.
//  For Kojie-Talent-Scout the play is: surface companies that just won a
//  DOE / NNSA / EM decommissioning contract → those companies are about to
//  hire → operator clicks "Search jobs" to jump to a Google careers search
//  and feed the slug back into the existing per-company aggregator.
//
//  USASpending is unauthenticated. SAM.gov (upcoming RFPs) will plug into
//  the same table with source='samgov' once its API key arrives.
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/recruiting/contract-leads — list cached leads (newest first).
// Optional ?keyword= to narrow to a specific sourcing pass.
router.get("/recruiting/contract-leads", async (req, res) => {
  try {
    const kw = typeof req.query.keyword === "string" ? req.query.keyword.trim().toLowerCase() : "";
    const base = db.select().from(recruitingContractLeadsTable);
    const rows = await (kw
      ? base.where(eq(recruitingContractLeadsTable.searchKeyword, kw))
      : base
    )
      .orderBy(desc(recruitingContractLeadsTable.actionDate))
      .limit(500);
    return res.json(rows);
  } catch (err: any) {
    console.error("[recruiting] contract-leads list failed:", err);
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// POST /api/recruiting/contract-leads/fetch — pull a fresh batch from
// USASpending.gov and upsert. Body: { keyword?: string, agency?: string,
// monthsBack?: number }.
//
//   keyword     — full-text keyword filter (default "decommissioning")
//   agency      — toptier awarding agency name (default "Department of Energy")
//   monthsBack  — how far back to look (default 24, max 60)
//
// USASpending limits to 100 results per page and 10 pages (1k results) per
// query; we pull the first page sorted by Action Date desc, which is what
// matters for "who just won and is hiring next."
router.post("/recruiting/contract-leads/fetch", async (req, res) => {
  if (!ownerOf(req)) return res.status(401).json({ error: "auth_required" });
  try {
    const keyword = String(req.body?.keyword ?? "decommissioning").trim().replace(/\s+/g, " ").toLowerCase() || "decommissioning";
    const agency  = String(req.body?.agency  ?? "Department of Energy").trim() || "Department of Energy";
    const monthsBackRaw = Number(req.body?.monthsBack ?? 24);
    const monthsBack = Number.isFinite(monthsBackRaw) ? Math.min(60, Math.max(1, Math.floor(monthsBackRaw))) : 24;

    // Build [start, today] range. USASpending requires both ends.
    const today = new Date();
    const startD = new Date(today);
    startD.setMonth(startD.getMonth() - monthsBack);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    const body = {
      filters: {
        // A|B|C|D = federal contract action codes (BPA call, purchase order,
        // delivery order, definitive contract). Skips grants/loans/IDVs.
        award_type_codes: ["A", "B", "C", "D"],
        agencies: [{ type: "awarding", tier: "toptier", name: agency }],
        time_period: [{ start_date: fmt(startD), end_date: fmt(today) }],
        keywords: [keyword],
      },
      // USASpending field names are case- and space-sensitive label strings.
      fields: [
        "Award ID", "Recipient Name", "Recipient UEI", "Award Amount",
        "Description", "Period of Performance Start Date",
        "Period of Performance Current End Date",
        "Awarding Agency", "Awarding Sub Agency", "Award Type",
        "NAICS", "Action Date", "generated_internal_id",
      ],
      page: 1,
      limit: 100,
      sort: "Award Amount",
      order: "desc",
    };

    const r = await fetchWithRetry(
      "https://api.usaspending.gov/api/v2/search/spending_by_award/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      },
      "usaspending",
    );
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      return res.status(502).json({
        error: `usaspending_error_${r.status}`,
        detail: safeErrorMessage(new Error(txt || `HTTP ${r.status}`), `USASpending returned HTTP ${r.status}. Retry shortly.`),
      });
    }
    const j: any = await r.json();
    const results: any[] = Array.isArray(j?.results) ? j.results : [];

    const toDate = (s: any): Date | null => {
      if (!s || typeof s !== "string") return null;
      const d = new Date(s);
      return isNaN(d.getTime()) ? null : d;
    };

    let upserted = 0;
    for (const row of results) {
      // generated_internal_id is the only stable unique handle; fall back to
      // Award ID + recipient if missing (rare but seen on older records).
      const awardId = String(
        row.generated_internal_id ?? row["Award ID"] ?? `${row["Recipient Name"]}|${row["Action Date"]}`,
      );
      const recipient = String(row["Recipient Name"] ?? "Unknown recipient");
      try {
        await db.insert(recruitingContractLeadsTable).values({
          source: "usaspending",
          awardId,
          recipientName: recipient,
          recipientUei: row["Recipient UEI"] ? String(row["Recipient UEI"]) : null,
          awardingAgency: row["Awarding Agency"] ? String(row["Awarding Agency"]) : null,
          awardingSubAgency: row["Awarding Sub Agency"] ? String(row["Awarding Sub Agency"]) : null,
          // Amount can be a float of $billions — store as text so we never
          // lose precision or overflow int4. UI parses to display.
          awardAmount: row["Award Amount"] != null ? String(row["Award Amount"]) : null,
          awardType: row["Award Type"] ? String(row["Award Type"]) : null,
          naicsCode: row["NAICS"]?.code ? String(row["NAICS"].code) : (typeof row["NAICS"] === "string" ? row["NAICS"] : null),
          description: typeof row["Description"] === "string" ? row["Description"].slice(0, 5000) : null,
          actionDate: toDate(row["Action Date"]),
          popStartDate: toDate(row["Period of Performance Start Date"]),
          popEndDate: toDate(row["Period of Performance Current End Date"]),
          searchKeyword: keyword,
          raw: row,
        }).onConflictDoUpdate({
          target: [recruitingContractLeadsTable.source, recruitingContractLeadsTable.awardId],
          set: {
            recipientName: recipient,
            // Re-pulls refresh financial fields in case of mods/de-obligations.
            awardAmount: row["Award Amount"] != null ? String(row["Award Amount"]) : null,
            naicsCode: row["NAICS"]?.code ? String(row["NAICS"].code) : (typeof row["NAICS"] === "string" ? row["NAICS"] : null),
            description: typeof row["Description"] === "string" ? row["Description"].slice(0, 5000) : null,
            actionDate: toDate(row["Action Date"]),
            popEndDate: toDate(row["Period of Performance Current End Date"]),
            searchKeyword: keyword,
            raw: row,
            fetchedAt: new Date(),
          },
        });
        upserted++;
      } catch (rowErr: any) {
        console.warn("[recruiting] contract-lead upsert skipped:", rowErr?.message);
      }
    }

    return res.json({
      source: "usaspending",
      keyword,
      agency,
      monthsBack,
      fetched: results.length,
      upserted,
    });
  } catch (err: any) {
    console.error("[recruiting] contract-leads fetch failed:", err);
    return res.status(500).json({ error: safeErrorMessage(err, "contract_leads_fetch_failed") });
  }
});

// ── COMPANIES (shared reference data) ────────────────────────────────────────
router.get("/recruiting/companies", async (_req, res) => {
  try {
    const rows = await db.select().from(recruitingCompaniesTable)
      .orderBy(desc(recruitingCompaniesTable.updatedAt))
      .limit(500);
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

router.post("/recruiting/companies", async (req, res) => {
  try {
    if (!ownerOf(req)) return res.status(401).json({ error: "auth_required" });
    const parsed = insertRecruitingCompanySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
    const [row] = await db.insert(recruitingCompaniesTable).values(parsed.data).returning();
    return res.status(201).json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "create_failed") });
  }
});

// ── CONTACTS (per-owner CRM) ─────────────────────────────────────────────────
router.get("/recruiting/contacts", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const rows = await db.select().from(recruitingContactsTable)
      .where(eq(recruitingContactsTable.ownerEmail, owner))
      .orderBy(desc(recruitingContactsTable.updatedAt))
      .limit(500);
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// The bounded contacts list may not include an older pipeline card. Open its
// live contact record by ID, but only for the signed-in owner.
router.get("/recruiting/contacts/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "invalid_id" });
    const [contact] = await db.select().from(recruitingContactsTable)
      .where(and(eq(recruitingContactsTable.id, id), eq(recruitingContactsTable.ownerEmail, owner)))
      .limit(1);
    if (!contact) return res.status(404).json({ error: "not_found" });
    return res.json({ contact });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "detail_failed") });
  }
});

router.post("/recruiting/contacts", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const parsed = insertRecruitingContactSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
    // Dedup by email (case-insensitive) within this owner's contacts. We
    // return 200 with `_duplicate: true` instead of 201 so the frontend can
    // surface a "merged with existing" message without treating it as an
    // error. No-email contacts cannot be deduped (we don't guess by name).
    const incomingEmail = parsed.data.email?.trim().toLowerCase();
    if (incomingEmail) {
      const existing = await db.select().from(recruitingContactsTable)
        .where(and(
          eq(recruitingContactsTable.ownerEmail, owner),
          sql`lower(${recruitingContactsTable.email}) = ${incomingEmail}`,
        ))
        .limit(1);
      if (existing.length) {
        return res.status(200).json({ ...existing[0], _duplicate: true });
      }
    }
    // Force ownerEmail from session — never trust client value
    const [row] = await db.insert(recruitingContactsTable)
      .values({ ...parsed.data, ownerEmail: owner })
      .returning();
    return res.status(201).json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "create_failed") });
  }
});

// Explicit allowlist of patchable columns. Previously this was a spread of
// `req.body` minus ownerEmail — that meant a malicious client could rewrite
// any column on the row (enrichment provenance, scores, audit fields). We
// now name every patchable field explicitly. selfReportedDemographicsJson
// is included for the Sovereign144 LL144 self-ID intake on the prospect
// drawer. Adding new patchable columns requires a deliberate edit here.
const CONTACT_PATCH_ALLOWLIST = new Set([
  "fullName", "firstName", "lastName",
  "title", "email", "emailConfidence",
  "linkedinUrl", "companyName", "location",
  "headline", "summary",
  "selfReportedDemographicsJson",
]);

router.patch("/recruiting/contacts/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });
    const body = (req.body && typeof req.body === "object") ? req.body : {};
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body)) {
      if (CONTACT_PATCH_ALLOWLIST.has(k)) patch[k] = v;
    }
    // Lightweight shape validation for the demographics blob — we accept
    // any object (LL144 leaves the vocabulary to the deploying employer)
    // but never accept a non-object, since the audit math reads optional
    // fields and would silently treat a string as "prefer_not_to_say".
    if ("selfReportedDemographicsJson" in patch) {
      const d = patch.selfReportedDemographicsJson;
      if (d !== null && (typeof d !== "object" || Array.isArray(d))) {
        return res.status(400).json({ error: "demographics_must_be_object_or_null" });
      }
    }
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: "no_patchable_fields" });
    }
    // Email mutations must re-run the validator. Without this, a recruiter
    // could edit an existing 'valid' contact to a new address and the
    // stale status would let the new (potentially bad) address through
    // the send gate. Run the same 3-stage check used at ingestion; on
    // anything other than 'valid' we still persist the new email but flag
    // it accordingly so the strict list-filter hides it from outreach.
    if (typeof patch.email === "string") {
      const newEmail = (patch.email as string).trim();
      if (newEmail === "") {
        patch.email = null;
        (patch as any).emailStatus = "unknown";
        (patch as any).emailValidatedAt = null;
      } else {
        const { validateEmail: vEmail } = await import("../services/emailValidation.js");
        const v = await vEmail(newEmail, typeof (patch as any).emailConfidence === "number" ? (patch as any).emailConfidence : undefined);
        patch.email = newEmail;
        (patch as any).emailStatus = v.status;
        (patch as any).emailValidatedAt = v.status === "valid" ? new Date() : null;
      }
    }
    const [row] = await db.update(recruitingContactsTable)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(
        eq(recruitingContactsTable.id, id),
        eq(recruitingContactsTable.ownerEmail, owner),
      ))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found_or_not_owner" });
    return res.json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "update_failed") });
  }
});

// DELETE /recruiting/contacts/:id — owner-scoped hard delete.
//
// Rationale: ingestion (Apollo bulk-reveal, LinkedIn import, manual entry)
// routinely lands contacts that have no usable email. Those rows clutter
// the Scouts list and produce un-sendable drafts in the Inbox ("no email"
// badge, Send disabled), which makes the queue look broken. Recruiters
// need a one-click way to purge them rather than asking an admin to run
// SQL.
//
// Safety:
//   • Owner-scoped — only the owner can delete their own contacts.
//   • Refuses if the contact has any real outbound or inbound message
//     history (status in sent/replied/inbound/bounced) — those rows are
//     audit-relevant and must not vanish silently. Returns 409 with a
//     descriptive error so the UI can show "this contact has live
//     correspondence; archive instead" if we add archival later.
//   • DB FKs handle cascade for messages/feedback/interview_sessions;
//     recruiter_calls / mood_boards / pipeline are NO ACTION so we
//     explicitly delete pipeline + mood_boards rows first (calls is
//     opt-in and rarely populated; we refuse if any exist rather than
//     destroying call history).
router.delete("/recruiting/contacts/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });

    // Everything below runs inside one transaction so the audit gate
    // cannot be raced: SELECT…FOR UPDATE locks the contact row, then we
    // re-check live message and call counts under the same lock, then
    // we delete. A concurrent INSERT INTO recruiter_messages with a
    // sent/replied/inbound/bounced status that arrives between the
    // initial check and the delete is still visible to the in-tx
    // count (PostgreSQL READ COMMITTED snapshot), and the row lock on
    // the contact serializes any other delete attempt on this contact.
    let result: { ok: true; deletedId: number } | { status: number; body: { error: string; message?: string } } | null = null;
    await db.transaction(async (tx) => {
      const lockRes = await tx.execute<{ id: number }>(sql`
        SELECT id FROM recruiting_contacts
        WHERE id = ${id} AND owner_email = ${owner}
        FOR UPDATE
      `);
      const lockedRow = (lockRes as any).rows?.[0];
      if (!lockedRow) {
        result = { status: 404, body: { error: "not_found_or_not_owner" } };
        return;
      }
      const liveMsgs = await tx.execute<{ n: string }>(sql`
        SELECT COUNT(*)::text AS n FROM recruiter_messages
        WHERE contact_id = ${id}
          AND status IN ('sent','replied','inbound','bounced')
      `);
      const liveCount = Number((liveMsgs as any).rows?.[0]?.n ?? 0);
      if (liveCount > 0) {
        result = { status: 409, body: {
          error: "has_live_correspondence",
          message: `Contact has ${liveCount} sent/received message(s); cannot delete.`,
        } };
        return;
      }
      const callRes = await tx.execute<{ n: string }>(sql`
        SELECT COUNT(*)::text AS n FROM recruiter_calls WHERE contact_id = ${id}
      `);
      const callCount = Number((callRes as any).rows?.[0]?.n ?? 0);
      if (callCount > 0) {
        result = { status: 409, body: {
          error: "has_call_history",
          message: `Contact has ${callCount} call record(s); cannot delete.`,
        } };
        return;
      }
      // Owner-scoped dependent wipes (defense-in-depth). pipeline uses
      // owner_email; mood_boards uses owner_key — the api-server's
      // ownerOf() returns the verified email for both, so we filter on
      // the owner string regardless of which column name each table
      // chose. If a row somehow exists under a different owner_key
      // (legacy/migrated data), we don't delete it.
      await tx.execute(sql`DELETE FROM recruiting_mood_boards WHERE contact_id = ${id} AND owner_key   = ${owner}`);
      await tx.execute(sql`DELETE FROM recruiting_pipeline    WHERE contact_id = ${id} AND (owner_email = ${owner} OR owner_email IS NULL)`);
      await tx.delete(recruitingContactsTable)
        .where(and(
          eq(recruitingContactsTable.id, id),
          eq(recruitingContactsTable.ownerEmail, owner),
        ));
      result = { ok: true, deletedId: id };
    });
    // Cast — TS does not propagate the inside-callback assignments to
    // the outer `result` binding, so it narrows to `null` after the
    // transaction returns. The runtime shape is the union declared above.
    const r = result as null | { ok: true; deletedId: number } | { status: number; body: { error: string; message?: string } };
    if (r && "status" in r) {
      return res.status(r.status).json(r.body);
    }
    return res.json(r);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "delete_failed") });
  }
});

// ── ENRICHMENT: APOLLO ───────────────────────────────────────────────────────
// Match a single person by email or name+company
router.post("/recruiting/contacts/enrich", async (req, res) => {
  // Owner gate (auth or guest UUID) — these endpoints burn Apollo credits
  // per call, so anonymous drive-by traffic must be blocked before hitting
  // the upstream. The talent-scout UI gates this behind sign-in; kojie-tools
  // satisfies it via X-Recruiting-Session.
  if (!ownerOf(req)) return res.status(401).json({ error: "auth_required" });
  if (!requireKey(APOLLO_KEY, "apollo", res)) return;
  const { email, firstName, lastName, organizationDomain, organizationName } = req.body || {};
  if (!email && !(firstName && (organizationDomain || organizationName))) {
    return res.status(400).json({ error: "need_email_or_name_plus_company" });
  }
  try {
    const r = await fetchWithRetry("https://api.apollo.io/api/v1/people/match", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": APOLLO_KEY!,
      },
      body: JSON.stringify({
        email,
        first_name: firstName,
        last_name: lastName,
        organization_name: organizationName,
        domain: organizationDomain,
        reveal_personal_emails: false,
      }),
    }, "apollo/people/match");
    if (!r.ok) {
      // Surface a safe extract of Apollo's error so the user can fix bad input
      // (e.g. "domain must be a valid hostname"), without leaking auth context.
      const body: any = await r.json().catch(() => ({}));
      const upstreamMsg = String(body?.error || body?.message || body?.errors?.[0] || "").slice(0, 200);
      return res.status(502).json({
        error: "apollo_upstream_error",
        status: r.status,
        message: upstreamMsg || `Apollo returned HTTP ${r.status}`,
      });
    }
    const j: any = await r.json();
    const p = j.person || {};
    return res.json({
      person: {
        fullName: p.name,
        firstName: p.first_name,
        lastName: p.last_name,
        title: p.title,
        email: p.email,
        linkedinUrl: p.linkedin_url,
        location: [p.city, p.state, p.country].filter(Boolean).join(", "),
        companyName: p.organization?.name,
        companyDomain: p.organization?.primary_domain,
        emailStatus: p.email_status,
      },
    });
  } catch (err: any) {
    console.error("[recruiting] apollo match failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "apollo_request_failed") });
  }
});

// People-search by company / titles (Apollo)
router.post("/recruiting/contacts/search", async (req, res) => {
  // Owner gate — bulk people-search is the most expensive Apollo call.
  if (!ownerOf(req)) return res.status(401).json({ error: "auth_required" });
  if (!requireKey(APOLLO_KEY, "apollo", res)) return;
  const { domain, titles, page = 1, perPage = 10 } = req.body || {};
  if (!domain) return res.status(400).json({ error: "domain_required" });
  // Apollo's organization-domain filter expects a real hostname (e.g.
  // "anthropic.com"), not a bare word like "ai". Reject early with a useful
  // hint instead of letting Apollo 422 with an opaque error.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(String(domain).trim())) {
    return res.status(400).json({
      error: "invalid_domain",
      message: `"${domain}" is not a valid domain. Use a full hostname like "anthropic.com".`,
    });
  }

  const titlesArr = Array.isArray(titles) ? titles : (titles ? [titles] : undefined);

  try {
    // NOTE: Apollo deprecated POST /api/v1/mixed_people/search for API callers
    // in 2025 in favour of /mixed_people/api_search. The new endpoint takes
    // the same filter shape but is documented as not consuming credits and is
    // the only one accepted with master API keys going forward.
    const r = await fetchWithRetry("https://api.apollo.io/api/v1/mixed_people/api_search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "accept": "application/json",
        "x-api-key": APOLLO_KEY!,
      },
      body: JSON.stringify({
        q_organization_domains_list: [domain],
        person_titles: titlesArr,
        page,
        per_page: Math.min(Number(perPage) || 10, 25),
      }),
    }, "apollo/people/api_search");
    if (!r.ok) {
      const body: any = await r.json().catch(() => ({}));
      const upstreamMsg = String(body?.error || body?.message || body?.errors?.[0] || "").slice(0, 200);
      // Apollo gates `mixed_people/search` to higher-tier plans (Professional+
      // / Organization). Lower tiers — including the Basic paid plan — get a
      // 403 with the literal text "is not accessible with this api_key".
      // Only translate when BOTH the status AND that specific entitlement
      // phrase are present, so we don't misclassify revoked-key, suspended
      // account, or unrelated 403s as "tier required".
      const isTierBlocked =
        r.status === 403 && /not accessible with this api[_ ]?key/i.test(upstreamMsg);
      if (isTierBlocked) {
        return res.status(403).json({
          error: "apollo_tier_required",
          status: 403,
          message:
            "Apollo gates bulk people-search to higher-tier plans (Professional or Organization). " +
            "Try 'Apollo · match person' for individual lookups, or 'Hunter · all emails @ domain' " +
            "to enumerate a company (both work on lower Apollo tiers when configured).",
        });
      }
      return res.status(502).json({
        error: "apollo_upstream_error",
        status: r.status,
        message: upstreamMsg || `Apollo returned HTTP ${r.status}`,
      });
    }
    const j: any = await r.json();
    // The api_search endpoint returns discovery-grade records: first name +
    // obfuscated last name + title + company, plus has_email / has_direct_phone
    // booleans so callers know what an enrichment call would reveal. Full
    // contact data (email, LinkedIn, location, full last name) requires a
    // follow-up match call by id and consumes 1 Apollo credit per person.
    const people = (j.people || []).map((p: any) => ({
      apolloId: p.id,
      firstName: p.first_name,
      lastName: p.last_name_obfuscated || p.last_name || null,
      lastNameObfuscated: !p.last_name && !!p.last_name_obfuscated,
      title: p.title,
      companyName: p.organization?.name,
      companyDomain: p.organization?.primary_domain,
      hasEmail: !!p.has_email,
      hasDirectPhone:
        p.has_direct_phone === "Yes" ||
        p.has_direct_phone === true ||
        p.has_phone === true ||
        p.has_phone === "Yes",
      hasLocation: !!(p.has_location || p.has_city || p.has_state || p.has_country),
      lastRefreshedAt: p.last_refreshed_at,
    }));
    return res.json({
      people,
      total: j.pagination?.total_entries,
      page: j.pagination?.page,
      note: "Apollo Search returns discovery-grade records with obfuscated last names and no contact details. Use 'Match person' or Hunter to reveal email + LinkedIn (1 Apollo credit per match).",
    });
  } catch (err: any) {
    console.error("[recruiting] apollo search failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "apollo_request_failed") });
  }
});

// ── ENRICHMENT: HUNTER ───────────────────────────────────────────────────────
// NOTE: Hunter requires api_key in query string. We MUST NOT let any error path
// echo the request URL (which contains the key) back to the client.
router.post("/recruiting/contacts/find-email", async (req, res) => {
  // Owner gate — Hunter email-finder counts against per-user monthly quota.
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  if (!requireKey(HUNTER_KEY, "hunter", res)) return;
  const { domain, firstName, lastName, fullName } = req.body || {};
  if (!domain || (!firstName && !fullName)) {
    return res.status(400).json({ error: "need_domain_and_name" });
  }

  // Pre-check quota so we never spend an upstream round-trip when the user
  // is at zero. The actual charge happens after a successful response.
  try { await ensureCanCharge(owner, 1); }
  catch (e) { if (respondIfQuotaExceeded(res, e)) return; throw e; }

  const params = new URLSearchParams({ domain, api_key: HUNTER_KEY! });
  if (firstName) params.set("first_name", firstName);
  if (lastName) params.set("last_name", lastName);
  if (fullName && !firstName) params.set("full_name", fullName);

  try {
    const r = await fetchWithRetry(`https://api.hunter.io/v2/email-finder?${params}`, {}, "hunter/email-finder");
    if (!r.ok) {
      return res.status(502).json({ error: "hunter_upstream_error", status: r.status });
    }
    const j: any = await r.json();
    const d = j.data || {};
    const quota = await chargeCredits(owner, 1);
    res.setHeader("X-Hunter-Credits-Remaining", String(quota.unlimited ? -1 : quota.remaining));
    return res.json({
      person: {
        fullName: [d.first_name, d.last_name].filter(Boolean).join(" "),
        firstName: d.first_name,
        lastName: d.last_name,
        email: d.email,
        emailConfidence: d.score,
        title: d.position,
        linkedinUrl: d.linkedin_url,
        companyName: d.company,
      },
      quota,
    });
  } catch (err: any) {
    // Log scrubbed; never include err.message which may carry the URL with api_key
    console.error("[recruiting] hunter find-email failed: network error");
    return res.status(500).json({ error: "hunter_request_failed" });
  }
});

// GET /recruiting/hunter/quota
// Returns the caller's per-user Hunter credit balance for the current month.
// Public to any authenticated user (signed-in or guest) — they're allowed to
// see their own bucket. Resets on the first day of the next UTC month.
router.get("/recruiting/hunter/quota", async (req, res) => {
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  try {
    const quota = await getQuota(owner);
    return res.json({ quota });
  } catch (err: any) {
    console.error("[recruiting] hunter quota fetch failed:", err?.message);
    return res.status(500).json({ error: "quota_lookup_failed" });
  }
});

// ── Name normalization for Hunter <-> Apollo matching ────────────────────────
// Apollo Search obfuscates last names but returns full first names. Hunter
// domain-search returns first_name verbatim from email signatures, so a
// first-name match is the only join key. Two real-world failure modes:
//   - Apollo "Mike" vs Hunter "Michael" (or vice versa) -> miss
//   - Apollo "José" vs Hunter "Jose" -> miss (different code points)
// We fold diacritics, lowercase, and expand a small bidirectional nickname
// map. ~50 entries covers the long tail of US/EU technical names; we keep
// it conservative to avoid false positives (e.g. "Chris" <-> "Christine").
const NICKNAME_GROUPS: string[][] = [
  ["alexander", "alex", "alec", "xander"],
  ["andrew", "andy", "drew"],
  ["anthony", "tony"],
  ["benjamin", "ben", "benji"],
  ["bradley", "brad"],
  ["catherine", "cathy", "kate", "katie"],
  ["charles", "charlie", "chuck", "chas"],
  ["christopher", "chris", "topher"],
  ["daniel", "dan", "danny"],
  ["david", "dave", "davey"],
  ["donald", "don", "donny"],
  ["edward", "ed", "eddie", "ted", "ned"],
  ["elizabeth", "liz", "beth", "eliza", "lizzie", "betty"],
  ["frederick", "fred", "freddie"],
  ["gabriel", "gabe"],
  ["gregory", "greg"],
  ["henry", "hank", "harry"],
  ["james", "jim", "jimmy", "jamie"],
  ["jeffrey", "jeff"],
  ["jennifer", "jen", "jenny"],
  ["jonathan", "jon", "john", "johnny"],
  ["joseph", "joe", "joey"],
  ["joshua", "josh"],
  ["kenneth", "ken", "kenny"],
  ["lawrence", "larry", "lance"],
  ["leonard", "leo", "lenny"],
  ["margaret", "maggie", "meg", "peggy"],
  ["matthew", "matt", "matty"],
  ["michael", "mike", "mikey"],
  ["nathaniel", "nate", "nat"],
  ["nicholas", "nick", "nico"],
  ["patricia", "pat", "patty", "tricia"],
  ["patrick", "pat"],
  ["peter", "pete"],
  ["philip", "phil"],
  ["rebecca", "becca", "becky"],
  ["richard", "rick", "rich", "dick", "ricky"],
  ["robert", "rob", "bob", "bobby", "robbie"],
  ["ronald", "ron", "ronnie"],
  ["samuel", "sam", "sammy"],
  ["stephen", "steven", "steve"],
  ["susan", "sue", "susie"],
  ["thomas", "tom", "tommy"],
  ["timothy", "tim", "timmy"],
  ["william", "will", "bill", "billy", "willie"],
  ["zachary", "zach", "zack"],
];
// A name can belong to multiple groups (e.g. "pat" is in both patrick and
// patricia). Storing per-name as a *union* of every group it appears in
// keeps matching symmetric: looking up "pat" or "patricia" both yield the
// same superset. The alternative — letting the last group win — produced
// asymmetric false negatives where Apollo-side "Pat" would never match
// Hunter-side "Patricia" even though the reverse would match.
const NICKNAME_MAP = new Map<string, Set<string>>();
for (const group of NICKNAME_GROUPS) {
  for (const name of group) {
    const existing = NICKNAME_MAP.get(name);
    if (existing) {
      for (const peer of group) existing.add(peer);
    } else {
      NICKNAME_MAP.set(name, new Set(group));
    }
  }
}
function foldName(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function nameVariants(s: string): Set<string> {
  const folded = foldName(s);
  if (!folded) return new Set();
  return NICKNAME_MAP.get(folded) ?? new Set([folded]);
}
function nameMatches(a: string, b: string): boolean {
  const av = nameVariants(a);
  if (av.size === 0) return false;
  return av.has(foldName(b));
}

// Bulk reveal endpoint for obfuscated Apollo Search results.
//
// Honest design note: Hunter's email-finder *requires* last_name (we verified
// the 400 directly), and Apollo Search obfuscates last names. So per-person
// enrichment is impossible from Search output alone. Instead we group requested
// people by company domain, fire Hunter domain-search per unique domain
// (returning every published email at that company), and match the requested
// firstName against the returned roster server-side using nickname-aware
// matching. We paginate up to 3 pages (30 emails) per company only when at
// least one requested name is still unmatched AND Hunter says more results
// exist. Cost: 1-3 Hunter credits per company, billed per page actually used.
const HUNTER_DOMAIN_PAGE_SIZE = 10;
const HUNTER_DOMAIN_MAX_PAGES = 3;

router.post("/recruiting/contacts/bulk-reveal", async (req, res) => {
  if (!requireKey(HUNTER_KEY, "hunter", res)) return;
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const { people } = req.body || {};
  if (!Array.isArray(people) || people.length === 0) {
    return res.status(400).json({ error: "people_array_required" });
  }
  if (people.length > 50) {
    return res.status(400).json({ error: "too_many", message: "Maximum 50 inputs per batch." });
  }

  // Group inputs by domain so we only hit Hunter once per company.
  const byDomain = new Map<string, { firstName: string; idx: number }[]>();
  const droppedIdx: number[] = [];
  people.forEach((p: any, idx: number) => {
    const domain = String(p.companyDomain || p.domain || "").trim().toLowerCase();
    const firstName = String(p.firstName || "").trim();
    if (!domain || !firstName) { droppedIdx.push(idx); return; }
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain)!.push({ firstName, idx });
  });

  // Pre-check quota for the BEST case (one credit per domain). Pages 2-3 are
  // best-effort: we check remaining quota before each extra page and skip it
  // gracefully if the user is out. This avoids hard-rejecting batches that
  // could still be useful at single-page depth.
  try { await ensureCanCharge(owner, byDomain.size); }
  catch (e) { if (respondIfQuotaExceeded(res, e)) return; throw e; }

  const matches: Record<number, any> = {};
  type RowReason =
    | "no_domain_or_first_name"
    | "domain_search_failed"
    | "no_emails_at_domain"
    | "first_name_not_in_roster"
    | "matched";
  const rowReasons: Record<number, RowReason> = {};
  for (const idx of droppedIdx) rowReasons[idx] = "no_domain_or_first_name";

  type DomainStat = {
    domain: string;
    ok: boolean;
    emailsFound: number;
    matched: number;
    pagesFetched: number;
    rosterTotal: number | null;
    unmatchedFirstNames: string[];
    error?: string;
  };
  const domainStats: DomainStat[] = [];

  for (const [domain, requested] of byDomain) {
    const unresolved = new Map<string, number[]>(); // foldedKey -> list of idx
    for (const r of requested) {
      const key = foldName(r.firstName);
      if (!unresolved.has(key)) unresolved.set(key, []);
      unresolved.get(key)!.push(r.idx);
    }
    const originalNameByKey = new Map<string, string>();
    for (const r of requested) originalNameByKey.set(foldName(r.firstName), r.firstName);

    let pagesFetched = 0;
    let emailsSeen = 0;
    let matchedHere = 0;
    let rosterTotal: number | null = null;
    let companyName: string | undefined;
    let pageError: string | undefined;
    let domainOk = true;

    for (let page = 0; page < HUNTER_DOMAIN_MAX_PAGES; page++) {
      if (unresolved.size === 0) break; // all names matched — stop paying
      if (page > 0) {
        // Best-effort pagination: skip if quota is gone.
        try { await ensureCanCharge(owner, 1); } catch { break; }
        if (rosterTotal !== null && emailsSeen >= rosterTotal) break;
      }
      const offset = page * HUNTER_DOMAIN_PAGE_SIZE;
      const params = new URLSearchParams({
        domain,
        api_key: HUNTER_KEY!,
        limit: String(HUNTER_DOMAIN_PAGE_SIZE),
        offset: String(offset),
        type: "personal", // Skip info@/sales@/etc — they have no first_name.
      });
      let r: globalThis.Response;
      try {
        r = await fetchWithRetry(`https://api.hunter.io/v2/domain-search?${params}`, {}, "hunter/domain-search/bulk");
      } catch {
        console.error("[recruiting] hunter bulk-reveal request failed for", domain, "page", page);
        if (page === 0) { domainOk = false; pageError = "hunter_request_failed"; }
        break;
      }
      if (!r.ok) {
        if (page === 0) { domainOk = false; pageError = `hunter_http_${r.status}`; }
        break;
      }
      pagesFetched++;
      await chargeCredits(owner, 1);
      const j: any = await r.json();
      if (!companyName && j.data?.organization) companyName = j.data.organization;
      if (rosterTotal === null && typeof j.meta?.results === "number") rosterTotal = j.meta.results;
      const emails: any[] = j.data?.emails || [];
      emailsSeen += emails.length;
      for (const e of emails) {
        const hitName = String(e.first_name || "");
        if (!hitName) continue;
        for (const [key, idxs] of unresolved) {
          if (nameMatches(key, hitName)) {
            for (const idx of idxs) {
              matches[idx] = {
                fullName: [e.first_name, e.last_name].filter(Boolean).join(" "),
                firstName: e.first_name,
                lastName: e.last_name,
                email: e.value,
                emailConfidence: e.confidence,
                title: e.position,
                linkedinUrl: e.linkedin,
                companyName: j.data?.organization,
                companyDomain: domain,
              };
              rowReasons[idx] = "matched";
              matchedHere++;
            }
            unresolved.delete(key);
            break;
          }
        }
        if (unresolved.size === 0) break;
      }
      if (emails.length < HUNTER_DOMAIN_PAGE_SIZE) break; // no more pages
    }

    // Anything still unresolved gets a row-level reason for the UI. The
    // priority is: Hunter request blew up (domain_search_failed) > Hunter
    // returned an empty roster (no_emails_at_domain) > Hunter returned a
    // roster but no first-name match (first_name_not_in_roster). Without
    // this domainOk check, a Hunter outage would show as "no emails at
    // domain" — misleading the user into deleting valid contacts.
    const unmatchedFirstNames: string[] = [];
    for (const [key, idxs] of unresolved) {
      const reason: RowReason = !domainOk
        ? "domain_search_failed"
        : emailsSeen === 0
          ? "no_emails_at_domain"
          : "first_name_not_in_roster";
      for (const idx of idxs) rowReasons[idx] = reason;
      unmatchedFirstNames.push(originalNameByKey.get(key) ?? key);
    }

    domainStats.push({
      domain,
      ok: domainOk,
      emailsFound: emailsSeen,
      matched: matchedHere,
      pagesFetched,
      rosterTotal,
      unmatchedFirstNames,
      error: pageError,
    });
  }

  const matchedCount = Object.keys(matches).length;
  const quota = await getQuota(owner);
  res.setHeader("X-Hunter-Credits-Remaining", String(quota.unlimited ? -1 : quota.remaining));
  return res.json({
    matches,
    rowReasons,
    summary: {
      total: people.length,
      matched: matchedCount,
      unmatched: people.length - matchedCount,
      hunterCalls: domainStats.reduce((sum, s) => sum + s.pagesFetched, 0),
      domainsSearched: byDomain.size,
      droppedNoDomainOrName: droppedIdx.length,
    },
    domainStats,
    quota,
  });
});

router.post("/recruiting/contacts/domain-search", async (req, res) => {
  // Owner gate — Hunter domain-search counts against per-user monthly quota.
  const owner = ownerOf(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  if (!requireKey(HUNTER_KEY, "hunter", res)) return;
  const { domain, limit = 10 } = req.body || {};
  if (!domain) return res.status(400).json({ error: "domain_required" });

  try { await ensureCanCharge(owner, 1); }
  catch (e) { if (respondIfQuotaExceeded(res, e)) return; throw e; }

  const params = new URLSearchParams({
    domain,
    api_key: HUNTER_KEY!,
    limit: String(Math.min(Number(limit) || 10, 25)),
  });
  try {
    const r = await fetchWithRetry(`https://api.hunter.io/v2/domain-search?${params}`, {}, "hunter/domain-search");
    if (!r.ok) {
      // Pull the body so the operator can see *why* Hunter rejected us
      // (invalid key, quota exhausted, plan limit, etc). Hunter returns a
      // structured `errors[]` array with `id` + `details` we can surface.
      let bodyText = "";
      try { bodyText = (await r.text()).slice(0, 800); } catch { /* noop */ }
      let upstream: { id?: string; code?: number; details?: string } | null = null;
      try {
        const parsed = JSON.parse(bodyText);
        const e = parsed?.errors?.[0];
        if (e) upstream = { id: e.id, code: e.code, details: e.details };
      } catch { /* not json */ }
      const keyTail = HUNTER_KEY ? HUNTER_KEY.slice(-4) : "none";
      console.error(`[recruiting] hunter domain-search ${r.status} for ${domain} (keyTail=${keyTail}): ${bodyText || "<empty body>"}`);
      return res.status(502).json({
        error: "hunter_upstream_error",
        status: r.status,
        upstream,
        // Helpful hint when the deployed key has gone stale relative to dev.
        hint: upstream?.id === "invalid_api_key" || upstream?.id === "wrong_auth"
          ? "Hunter rejected the deployed API key. Update HUNTER_API_KEY in the Deployments → Secrets pane and re-deploy."
          : upstream?.id === "usage_exceeded"
          ? "Hunter monthly quota exhausted on this plan."
          : undefined,
      });
    }
    const j: any = await r.json();
    const d = j.data || {};
    const quota = await chargeCredits(owner, 1);
    res.setHeader("X-Hunter-Credits-Remaining", String(quota.unlimited ? -1 : quota.remaining));
    return res.json({
      domain: d.domain,
      organization: d.organization,
      emails: (d.emails || []).map((e: any) => ({
        email: e.value,
        firstName: e.first_name,
        lastName: e.last_name,
        title: e.position,
        confidence: e.confidence,
        linkedinUrl: e.linkedin,
        sources: e.sources?.length || 0,
      })),
      quota,
    });
  } catch (err: any) {
    console.error("[recruiting] hunter domain-search failed: network error");
    return res.status(500).json({ error: "hunter_request_failed" });
  }
});

// ── PIPELINE (per-owner) ─────────────────────────────────────────────────────
// Enriched payload: each row carries the candidate's best BEM score, the
// scout's role title, the top-2 overlapping tags between contact and scout,
// and the status of the most recent message — so the kanban cards aren't
// blank chrome anymore. All joins are LEFT so a pipeline row without an
// associated message/scout still renders (legacy rows, hand-added contacts).
router.get("/recruiting/pipeline", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    // One SQL round-trip. Both CTEs are tenant-scoped: we restrict
    // `recruiter_messages` to those whose contact is owned by the caller, so
    // a guessed contact_id from another owner can't leak message subjects,
    // statuses, or scout names through this endpoint (architect-flagged).
    //
    // `latest_msg` picks truly the most recent message per contact —
    // COALESCE(sent_at, created_at) DESC means a brand-new draft created
    // after the previous sent message wins, which matches the operator's
    // mental model (last thing that happened). `best_score` is the max
    // BEM candidate_score across all the contact's messages.
    const result = await db.execute<any>(sql`
      WITH owned_contacts AS (
        SELECT id FROM recruiting_contacts WHERE owner_email = ${owner}
      ),
      latest_msg AS (
        SELECT DISTINCT ON (m.contact_id)
          m.contact_id, m.sequence_id, m.status, m.candidate_score, m.subject, m.sent_at
        FROM recruiter_messages m
        WHERE m.contact_id IN (SELECT id FROM owned_contacts)
        ORDER BY m.contact_id, COALESCE(m.sent_at, m.created_at) DESC, m.id DESC
      ),
      best_score AS (
        SELECT contact_id, MAX(candidate_score) AS best
        FROM recruiter_messages
        WHERE candidate_score IS NOT NULL
          AND contact_id IN (SELECT id FROM owned_contacts)
        GROUP BY contact_id
      )
      SELECT
        p.id, p.contact_id AS "contactId", p.job_id AS "jobId", p.stage,
        p.owner_email AS "ownerEmail", p.last_activity_at AS "lastActivityAt",
        c.full_name AS "contactName", c.company_name AS "contactCompany",
        c.title AS "contactTitle", c.email AS "contactEmail",
        c.linkedin_url AS "linkedinUrl",
        s.id AS "sequenceId", s.name AS "sequenceName", s.role_title AS "roleTitle",
        s.tags_json AS "seqTags",
        lm.status AS "lastMsgStatus", lm.subject AS "lastMsgSubject", lm.sent_at AS "lastMsgSentAt",
        bs.best AS "bemScore"
      FROM recruiting_pipeline p
      LEFT JOIN recruiting_contacts c ON c.id = p.contact_id
      LEFT JOIN latest_msg lm ON lm.contact_id = p.contact_id
      LEFT JOIN recruiter_sequences s ON s.id = lm.sequence_id
      LEFT JOIN best_score bs ON bs.contact_id = p.contact_id
      WHERE p.owner_email = ${owner}
      ORDER BY p.last_activity_at DESC NULLS LAST
      LIMIT 500
    `);

    const rawRows = (result as { rows?: any[] }).rows ?? (result as any[]);

    // Compute `topTags` (≤2) per row: intersection of scout's tag list with
    // tokens from the contact's title/company. Pure JS — same tokenizer
    // semantics we already use elsewhere (lowercased word-chars). Keeps
    // the SQL above simple and the surface visible/debuggable from the UI.
    const tokenize = (s: string | null | undefined): Set<string> =>
      new Set((s ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? []);

    const enriched = rawRows.map((r: any) => {
      const seqTags: string[] = Array.isArray(r.seqTags) ? r.seqTags : [];
      const haystack = tokenize(`${r.contactTitle ?? ""} ${r.contactCompany ?? ""}`);
      const topTags = seqTags
        .filter((t) => typeof t === "string")
        .filter((t) => {
          const parts = t.toLowerCase().split(/\s+/);
          return parts.every((p) => haystack.has(p));
        })
        .slice(0, 2);
      // Drop the heavy seqTags array from the wire — UI only needs topTags.
      const { seqTags: _drop, ...rest } = r;
      return { ...rest, topTags };
    });

    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

router.post("/recruiting/pipeline", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const parsed = insertRecruitingPipelineSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
    await ensureScoutPriorityTables();
    const row = await db.transaction(async (tx) => {
      const [contact] = await tx.select({ id: recruitingContactsTable.id })
        .from(recruitingContactsTable).where(and(
          eq(recruitingContactsTable.id, parsed.data.contactId),
          eq(recruitingContactsTable.ownerEmail, owner),
        )).limit(1);
      if (!contact) return null;
      const [created] = await tx.insert(recruitingPipelineTable)
        .values({ ...parsed.data, ownerEmail: owner })
        .returning();
      if (created && typeof created.stage === "string") {
        await tx.insert(recruitingPipelineStageEventsTable).values({
          ownerEmail: owner,
          contactId: created.contactId,
          pipelineId: created.id,
          fromStage: null,
          toStage: created.stage,
          actor: owner,
          sourceRef: `pipeline:${created.id}`,
        });
      }
      return created ?? null;
    });
    if (!row) return res.status(404).json({ error: "contact_not_found_or_not_owned" });
    return res.status(201).json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "create_failed") });
  }
});

router.patch("/recruiting/pipeline/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid_id" });
    await ensureScoutPriorityTables();
    const { ownerEmail: _ignore, id: _id, contactId: _contactId, ...patch } = req.body || {};
    const row = await db.transaction(async (tx) => {
      const [before] = await tx.select({
        id: recruitingPipelineTable.id,
        contactId: recruitingPipelineTable.contactId,
        stage: recruitingPipelineTable.stage,
      }).from(recruitingPipelineTable).where(and(
        eq(recruitingPipelineTable.id, id),
        eq(recruitingPipelineTable.ownerEmail, owner),
      )).for("update").limit(1);
      if (!before) return null;
      const [ownedContact] = await tx.select({ id: recruitingContactsTable.id })
        .from(recruitingContactsTable).where(and(
          eq(recruitingContactsTable.id, before.contactId),
          eq(recruitingContactsTable.ownerEmail, owner),
        )).limit(1);
      if (!ownedContact) return null;
      const [updated] = await tx.update(recruitingPipelineTable)
        .set({ ...patch, lastActivityAt: new Date() })
        .where(and(eq(recruitingPipelineTable.id, id), eq(recruitingPipelineTable.ownerEmail, owner)))
        .returning();
      if (updated && typeof updated.stage === "string" && updated.stage !== before.stage) {
        await tx.insert(recruitingPipelineStageEventsTable).values({
          ownerEmail: owner,
          contactId: before.contactId,
          pipelineId: before.id,
          fromStage: before.stage,
          toStage: updated.stage,
          actor: owner,
          sourceRef: `pipeline:${before.id}`,
        });
      }
      return updated ?? null;
    });
    if (!row) return res.status(404).json({ error: "not_found_or_not_owner" });
    const stageOutcomes: Record<string, { action: string; outcome: "accepted" | "rejected" | "verified"; bucket: string }> = {
      contacted: { action: "candidate.contacted", outcome: "verified", bucket: "contacted" },
      interview: { action: "candidate.interviewed", outcome: "verified", bucket: "interviewed" },
      hired: { action: "candidate.hired", outcome: "accepted", bucket: "hired" },
      rejected: { action: "candidate.rejected", outcome: "rejected", bucket: "rejected" },
      shortlisted: { action: "candidate.shortlisted", outcome: "accepted", bucket: "shortlisted" },
    };
    const stageEvent = typeof row.stage === "string" ? stageOutcomes[row.stage] : undefined;
    // Guest workspaces are intentionally supported by this route, but governed
    // training evidence is emitted only for an authenticated actor.
    if (stageEvent && !owner.startsWith("guest:")) {
      await emitPersistedOutcome({
        tenantId: "talent-scout", actorId: owner, toolId: "talent-scout",
        action: stageEvent.action, entityType: "candidate", entityId: row.contactId,
        relatedId: row.id, outcome: stageEvent.outcome, contextBucket: stageEvent.bucket,
      });
    }
    return res.json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "update_failed") });
  }
});

// ── NOTES (polymorphic on contact|company|job, per-author) ───────────────────
router.get("/recruiting/notes", async (req, res) => {
  const author = ownerOf(req);
  if (!author) return res.status(401).json({ error: "auth_required" });
  const parentType = req.query.parentType as string;
  const parentId = Number(req.query.parentId);
  if (!parentType || !parentId) return res.status(400).json({ error: "missing_parent" });
  try {
    const rows = await db.select().from(recruitingNotesTable)
      .where(and(
        eq(recruitingNotesTable.parentType, parentType),
        eq(recruitingNotesTable.parentId, parentId),
        eq(recruitingNotesTable.authorEmail, author),
      ))
      .orderBy(desc(recruitingNotesTable.createdAt));
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

router.post("/recruiting/notes", async (req, res) => {
  try {
    const author = ownerOf(req);
    if (!author) return res.status(401).json({ error: "auth_required" });
    const parsed = insertRecruitingNoteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
    // Force authorEmail from session
    const [row] = await db.insert(recruitingNotesTable)
      .values({ ...parsed.data, authorEmail: author })
      .returning();
    return res.status(201).json(row);
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "create_failed") });
  }
});

// ── Shared web search (SerpAPI + Gemini grounding) ──────────────────────────
// Single surface for recruiter web research: SerpAPI for structured hits,
// Gemini-grounded synthesis for a narrative read. Both modes share one
// query input and one set of failure shapes (see lib/webSearch.ts).
//
//   GET /api/recruiting/search?q=...&mode=serp|synthesize|both
//
// Auth: same optionalAuth posture as the rest of the recruiting router.
// Caching: none here — caller decides what to cache (mood-board, scout draft,
// reply triage all have their own warmth/freshness needs).
router.get("/recruiting/search", async (req: Request, res: Response) => {
  // Cost gate: this route burns SerpAPI + Gemini grounding quota on every
  // hit. Match the other quota-consuming recruiting endpoints (Apollo,
  // Hunter) by requiring either a signed-in session or a stable
  // X-Recruiting-Session header. Anonymous callers get 401 before any
  // upstream call is made.
  const owner = ownerOf(req);
  if (!owner) {
    return res.status(401).json({
      error: "auth_required",
      message: "Sign in or provide an X-Recruiting-Session header to use web search.",
    });
  }

  const q = String(req.query.q ?? "").trim();
  if (!q) return res.status(400).json({ error: "missing_q", message: "Query parameter 'q' is required." });
  if (q.length > 500) return res.status(400).json({ error: "query_too_long", message: "Query must be ≤ 500 chars." });

  const modeRaw = String(req.query.mode ?? "serp").toLowerCase();
  const mode: "serp" | "synthesize" | "both" =
    modeRaw === "synthesize" || modeRaw === "both" ? (modeRaw as "synthesize" | "both") : "serp";

  const num = req.query.num ? Math.min(Math.max(Number(req.query.num) || 10, 1), 20) : undefined;
  const location = req.query.location ? String(req.query.location).slice(0, 200) : undefined;

  const wantsSerp       = mode === "serp" || mode === "both";
  const wantsSynthesize = mode === "synthesize" || mode === "both";

  // Run both backends in parallel when mode=both — they're independent and
  // SerpAPI is ~3-5x faster than Gemini grounding, so doing them in sequence
  // would needlessly stall the response on the faster of the two.
  const [serpRes, synthRes] = await Promise.all([
    wantsSerp       ? serp(q, { num, location }) : Promise.resolve(null),
    wantsSynthesize ? synthesize(q)              : Promise.resolve(null),
  ]);

  // If the only requested backend failed, surface the upstream error as 502.
  // For mode=both we degrade gracefully: return whichever succeeded, mark the
  // other in the `errors` field so the UI can show a partial result.
  if (mode === "serp" && serpRes && !serpRes.ok) {
    return res.status(502).json({ error: serpRes.error, detail: serpRes.detail, mode });
  }
  if (mode === "synthesize" && synthRes && !synthRes.ok) {
    return res.status(502).json({ error: synthRes.error, detail: synthRes.detail, mode });
  }

  const errors: Record<string, { error: string; detail?: string }> = {};
  if (serpRes  && !serpRes.ok)  errors.serp       = { error: serpRes.error,  detail: serpRes.detail };
  if (synthRes && !synthRes.ok) errors.synthesize = { error: synthRes.error, detail: synthRes.detail };

  return res.json({
    query: q,
    mode,
    serp:       serpRes  && serpRes.ok  ? serpRes.data  : null,
    synthesize: synthRes && synthRes.ok ? synthRes.data : null,
    errors: Object.keys(errors).length ? errors : undefined,
    capabilities: webSearchCapabilities(),
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// MOOD BOARDS — persistent, per-owner BDM intel briefs on a target company.
// ─────────────────────────────────────────────────────────────────────────────
// A mood board is "everything the LLM knows" about a single company, kept
// fresh on demand. Three upstream signals fan out in parallel inside
// /generate so the first paint is one round-trip:
//   1. Gemini synthesis (grounded if SERPAPI is set, otherwise dry LLM)
//   2. Hunter domain-search → decision makers (best-effort, only if domain)
//   3. Homepage fetch + lightweight DOM scrape → website mood/intel
//
// Idempotency: unique (owner_key, lower(trim(company_name))). A repeat POST
// for the same company updates the existing row in-place — never duplicates.
// Status field tracks generating|ready|error so the UI can poll if needed.

function normalizeCompanyKey(name: string): string {
  return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeDomain(input?: string | null): string | null {
  if (!input) return null;
  const s = String(input).trim().toLowerCase();
  if (!s) return null;
  // Strip protocol, path, trailing slash, leading www.
  const noProto = s.replace(/^https?:\/\//, "").split("/")[0];
  const noWww = noProto.replace(/^www\./, "");
  // Basic domain shape: at least one dot, no spaces, alnum + dashes + dots
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(noWww)) return null;
  return noWww;
}

// Very small HTML → text extractor used to mine homepage signal without
// pulling in cheerio. We only care about <title>, meta description, og:*,
// and the first few <h1>/<h2> for "what does this company say it does".
function extractWebsiteIntel(html: string): {
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
} {
  const pick = (re: RegExp): string | null => {
    const m = html.match(re);
    return m && m[1] ? m[1].trim().replace(/\s+/g, " ").slice(0, 400) : null;
  };
  const title = pick(/<title[^>]*>([^<]+)<\/title>/i);
  const description =
    pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    pick(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const ogImage = pick(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);

  const headings: string[] = [];
  // h1–h5 because Wix/Squarespace section headers commonly use h3/h5,
  // not h1/h2. Cap at 12 to give the LLM enough section structure
  // without pulling in nav chrome.
  const hRe = /<h([1-5])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = hRe.exec(html)) !== null && headings.length < 12) {
    const txt = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (txt && txt.length <= 200 && !headings.includes(txt)) headings.push(txt);
  }
  return { title, description, ogImage, headings };
}

// Block any address that points at our own infrastructure, internal cloud
// metadata services, or generally non-public space. Belt-and-suspenders SSRF
// guard since the domain string is user-controlled and we follow redirects.
function isBlockedIp(ip: string): boolean {
  // IPv6: block ::1 (loopback), fc00::/7 (ULA), fe80::/10 (link-local), ::ffff:0:0/96 (mapped v4)
  if (ip.includes(":")) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) return true;
    // IPv4-mapped IPv6 (::ffff:a.b.c.d) — recurse on the v4 part
    const mapped = lower.match(/^::ffff:([\d.]+)$/);
    if (mapped) return isBlockedIp(mapped[1]);
    return false;
  }
  const parts = ip.split(".").map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10) return true;                          // 10.0.0.0/8
  if (a === 127) return true;                         // 127.0.0.0/8 loopback
  if (a === 0) return true;                           // 0.0.0.0/8
  if (a === 169 && b === 254) return true;            // 169.254.0.0/16 link-local (AWS/GCP metadata!)
  if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
  if (a === 192 && b === 168) return true;            // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true;  // 100.64.0.0/10 CGNAT
  if (a >= 224) return true;                          // multicast + reserved
  return false;
}

async function isHostnameSafe(hostname: string): Promise<boolean> {
  // Refuse anything that's already a raw IP literal — we want named hosts.
  if (/^[\d.]+$/.test(hostname) || hostname.includes(":")) return !isBlockedIp(hostname);
  const dns = await import("node:dns/promises");
  try {
    const addrs = await dns.lookup(hostname, { all: true });
    if (!addrs.length) return false;
    return addrs.every((a) => !isBlockedIp(a.address));
  } catch {
    return false;
  }
}

// SSRF-safe single-URL fetcher. Manually walks redirects (max 4 hops) and
// re-validates the resolved IP at every hop so an attacker can't bounce us
// onto internal infrastructure (e.g. 169.254.169.254 metadata) via a 30x.
// Returns the final URL + HTML body, or null on any failure (DNS-blocked
// host, non-HTML, non-2xx, timeout). Used by both fetchHomepage and the
// multi-page crawlSite walker below.
// Hard byte ceiling per page — enforced via a streamed read so a hostile
// origin cannot exhaust memory by serving a multi-GB body before our
// .slice() runs. 1MB is plenty for modern site-builder pages where the
// real content sits behind ~800KB of <head> CSS/JS.
const MAX_PAGE_BYTES = 1_000_000;

async function safeFetchHtml(
  startUrl: string,
  opts: { timeoutMs?: number; allowedHost?: string } = {},
): Promise<{ url: string; html: string } | null> {
  const { timeoutMs = 8000, allowedHost } = opts;
  const MAX_HOPS = 4;
  let currentUrl = startUrl;
  try {
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      // Origin-pin: when the caller restricts to a known host, refuse to
      // follow any redirect that points off that host. Without this, an
      // attacker-controlled subpage on the target site could 30x our
      // crawler to a third-party origin — broadening attack surface and
      // letting us be used as a request-amplification primitive.
      if (allowedHost && parsed.hostname !== allowedHost && parsed.hostname !== `www.${allowedHost}` && `www.${parsed.hostname}` !== allowedHost) {
        return null;
      }
      if (!(await isHostnameSafe(parsed.hostname))) return null;
      const r = await fetch(currentUrl, {
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; KojieTalentScoutBot/1.0; +mood-board)",
          accept: "text/html,application/xhtml+xml",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get("location");
        if (!loc) return null;
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      if (!r.ok) return null;
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      if (ct && !ct.includes("html") && !ct.includes("text/plain")) return null;
      // Content-Length precheck — short-circuit obviously oversized
      // responses without buffering a single byte.
      const cl = Number(r.headers.get("content-length") || "0");
      if (cl && cl > MAX_PAGE_BYTES * 4) return null;
      // Streamed read with hard byte ceiling — abort the underlying socket
      // the moment we cross MAX_PAGE_BYTES so a multi-GB body can't OOM us.
      const body = r.body;
      if (!body) return null;
      const reader = body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value) continue;
          total += value.length;
          if (total > MAX_PAGE_BYTES) {
            // Truncate the in-flight chunk to keep what we already have
            // exactly at the ceiling, then abort the socket.
            const keep = MAX_PAGE_BYTES - (total - value.length);
            if (keep > 0) chunks.push(value.subarray(0, keep));
            try { await reader.cancel(); } catch { /* ignore */ }
            break;
          }
          chunks.push(value);
        }
      } finally {
        try { reader.releaseLock(); } catch { /* ignore */ }
      }
      // Concatenate + decode. Concat is O(N) — bounded by MAX_PAGE_BYTES.
      const buf = new Uint8Array(Math.min(total, MAX_PAGE_BYTES));
      let off = 0;
      for (const c of chunks) {
        if (off + c.length > buf.length) {
          buf.set(c.subarray(0, buf.length - off), off);
          break;
        }
        buf.set(c, off);
        off += c.length;
      }
      const html = new TextDecoder("utf-8", { fatal: false }).decode(buf);
      return { url: currentUrl, html };
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchHomepage(domain: string): Promise<{ url: string; html: string } | null> {
  // Pin redirects to the apex domain (allowing the www subdomain) so a
  // misconfigured site can't bounce us off-host on the very first hop.
  for (const startUrl of [`https://${domain}/`, `https://www.${domain}/`]) {
    const r = await safeFetchHtml(startUrl, { allowedHost: domain });
    if (r) return r;
  }
  return null;
}

// ── Multi-page crawl ────────────────────────────────────────────────────────
//
// The single-page mood-board scrape (homepage <title> + meta + 8 h1/h2s) is
// not enough signal for a BDM brief on GovCon / small-shop sites where the
// homepage is a landing slide and the real positioning lives on
// /capabilitystatement, /capabilities, /about, /past-performance, /services.
// We extend the crawl by ONE level: pull anchors from the homepage, score
// them against GovCon-relevant keywords, also probe a fixed allowlist of
// well-known paths (some sites don't link the cap statement from the
// homepage chrome), then fetch the top N in parallel. Every fetch reuses
// safeFetchHtml so the SSRF guarantees (DNS revalidation per hop, no
// non-HTML, no internal IPs) hold for every page we touch.
//
// We cap at MAX_EXTRA_PAGES extras (5 pages on top of homepage) and only
// follow same-origin links so a hostile homepage can't redirect our crawl
// to attacker-controlled infrastructure to fish for SSRF or amplify our
// outbound bandwidth.

const MAX_EXTRA_PAGES = 12;

// Hard-coded probes for well-known GovCon / VOSB / small-shop paths. We
// try these even when the homepage doesn't link them — many SBA-style sites
// expose /capabilitystatement only in PDF chrome or as a CTA we can't see
// in the regex anchor extractor.
const PROBE_PATHS = [
  "/capabilitystatement", "/capability-statement", "/capabilities",
  "/about", "/about-us", "/who-we-are",
  "/services", "/what-we-do", "/solutions",
  "/past-performance", "/experience", "/projects", "/portfolio",
  "/contracts", "/naics", "/differentiators",
  "/team", "/leadership", "/our-team",
  "/communityengagement",
  "/careers", "/jobs", "/news", "/press", "/events",
  "/contact", "/contact-us", "/locations", "/offices",
  "/mission", "/approach", "/how-we-work",
];

// Scoring weights for anchor-text + path matching. Higher = pulled in
// first when we have more candidates than MAX_EXTRA_PAGES slots.
const SIGNAL_KEYWORDS: Array<[RegExp, number]> = [
  [/capabilit/i,           10],  // capability/capabilities/capabilitystatement
  [/past[\s-]*performance/i, 9],
  [/differentiat/i,         8],
  [/naics|sba|sdvosb|vosb|hubzone|small[\s-]?business/i, 8],
  [/contract|award/i,       7],
  [/services?|solutions?|what\s+we\s+do/i, 6],
  [/about|who\s+we\s+are/i, 6],
  [/experience|projects?|portfolio/i, 5],
  [/team|leadership/i,      5],
  [/community\s*engagement|partnership/i, 4],
  [/careers|jobs|hiring|vacanc/i, 7],
  [/news|press|events|announc/i, 7],
  [/contact|locations?|offices?/i, 6],
  [/mission|purpose|approach|process|how[\s-]+we[\s-]+work/i, 6],
  [/faq/i,                 1],
];

// Anchors we never follow regardless of text — wastes a slot and rarely
// carries positioning signal we don't already have from the homepage.
const SKIP_PATHS = [
  /\.(pdf|docx?|xlsx?|pptx?|zip|jpg|jpeg|png|gif|svg|mp4|mov)(\?|$)/i,
  /^\/(privacy|terms|cookie|sitemap|robots|login|signin|signup|cart|checkout)/i,
  /#/,  // pure-fragment anchors
  /^mailto:|^tel:/i,
];

// Tiny anchor extractor — regex-grade because we only need href + visible
// text. Returns absolute same-origin URLs only.
function extractAnchors(html: string, baseUrl: string): Array<{ url: string; text: string }> {
  const base = new URL(baseUrl);
  const out = new Map<string, string>(); // url → best text
  const aRe = /<a\b([^>]*?)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = aRe.exec(html)) !== null) {
    const rawHref = m[2];
    const text = m[4].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    let abs: URL;
    try { abs = new URL(rawHref, baseUrl); } catch { continue; }
    if (abs.protocol !== "https:" && abs.protocol !== "http:") continue;
    // Same-origin only — refuse off-site links (no cross-domain crawl,
    // no SSRF-through-redirect-target).
    if (abs.origin !== base.origin) continue;
    const path = abs.pathname + abs.search;
    if (SKIP_PATHS.some((re) => re.test(path))) continue;
    // Normalize: strip trailing slash, drop fragment, lowercase host.
    abs.hash = "";
    const key = abs.toString().replace(/\/$/, "");
    const prior = out.get(key);
    // Prefer the longer/clearer anchor text if we see the same URL twice.
    if (!prior || text.length > prior.length) out.set(key, text);
  }
  return Array.from(out.entries()).map(([url, text]) => ({ url, text }));
}

function scoreLink(link: { url: string; text: string }): number {
  let score = 0;
  const path = (() => { try { return new URL(link.url).pathname; } catch { return ""; } })();
  const blob = `${link.text} ${path}`;
  for (const [re, w] of SIGNAL_KEYWORDS) if (re.test(blob)) score += w;
  // Slight penalty for very deep paths — they're usually blog/article noise.
  const depth = (path.match(/\//g) || []).length;
  if (depth >= 3) score -= 1;
  return score;
}

// Page-level extractor — same as extractWebsiteIntel but also pulls the
// first few <p> blocks so subpage prose actually feeds the LLM. Headings
// alone don't carry capability-statement detail (e.g. NAICS codes, past
// performance customer names).
function extractPageSignal(html: string): {
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
  paragraphs: string[];
  briefSignals: ReturnType<typeof extractBriefSignals>;
} {
  const base = extractWebsiteIntel(html);
  const paragraphs: string[] = [];
  // Strip script/style first so we don't capture inline JS as "text".
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const pRe = /<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRe.exec(stripped)) !== null && paragraphs.length < 36) {
    const txt = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (txt.length >= 20 && !paragraphs.includes(txt.slice(0, 600))) {
      paragraphs.push(txt.slice(0, 600));
    }
  }
  return { ...base, paragraphs, briefSignals: extractBriefSignals(html) };
}

export interface CrawledPage {
  url: string;
  path: string;
  title: string | null;
  description: string | null;
  ogImage: string | null;
  headings: string[];
  paragraphs: string[];
  briefSignals?: ReturnType<typeof extractBriefSignals>;
}

export type MoodBoardNaicsCode = {
  code: string;
  sourceType: "company_website";
  sourceUrl: string;
  sourcePath: string;
  excerpt: string;
};

/**
 * Extract codes only when the crawled site explicitly associates an exact
 * six-digit number with NAICS. This deliberately does not consult the LLM or
 * infer a code from company descriptions/industry labels.
 */
export function extractMoodBoardNaicsCodes(pages: CrawledPage[]): MoodBoardNaicsCode[] {
  const found = new Map<string, MoodBoardNaicsCode>();
  for (const page of pages) {
    const passages = [...(page.headings || []), ...(page.paragraphs || [])];
    for (const passage of passages) {
      const naicsRef = /\bNAICS\b/gi;
      let ref: RegExpExecArray | null;
      while ((ref = naicsRef.exec(passage)) !== null) {
        const refIndex = ref.index;
        const refEnd = refIndex + ref[0].length;
        // Limit the match to the sentence/line containing the NAICS label.
        const left = Math.max(
          passage.lastIndexOf(".", refIndex - 1),
          passage.lastIndexOf(";", refIndex - 1),
          passage.lastIndexOf("\n", refIndex - 1),
        ) + 1;
        const rightCandidates = [".", ";", "\n"]
          .map((delimiter) => passage.indexOf(delimiter, refEnd))
          .filter((index) => index >= 0);
        const right = rightCandidates.length ? Math.min(...rightCandidates) : passage.length;
        const excerpt = passage.slice(left, right).trim();
        // Avoid broad matches across unrelated text if a sentence is unusually
        // long; NAICS lists are normally compact, and this remains source text.
        if (!excerpt || excerpt.length > 500) continue;
        const codes = new Set<string>();
        const labeledCodes = /\bNAICS(?:\s+codes?)?\s*[:#-]?\s*((?:\d{6})(?:\s*(?:,|\/|;|\band\b)\s*\d{6})*)/gi;
        let labeled: RegExpExecArray | null;
        while ((labeled = labeledCodes.exec(excerpt)) !== null) {
          (labeled[1].match(/(?<!\d)\d{6}(?!\d)/g) || []).forEach((code) => codes.add(code));
        }
        // Some capability statements use the inverse form: "541330 (NAICS)".
        const inverseCodes = /(?<!\d)(\d{6})(?!\d)\s*(?:\(\s*NAICS\s*\)|\bNAICS\b)/gi;
        let inverse: RegExpExecArray | null;
        while ((inverse = inverseCodes.exec(excerpt)) !== null) codes.add(inverse[1]);
        for (const code of codes) {
          const key = `${page.url}\u0000${code}`;
          if (!found.has(key)) {
            found.set(key, {
              code,
              sourceType: "company_website",
              sourceUrl: page.url,
              sourcePath: page.path,
              excerpt: excerpt.slice(0, 500),
            });
          }
        }
      }
    }
  }
  return Array.from(found.values());
}

function storedMoodBoardNaics(raw: unknown): MoodBoardNaicsCode[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const values = (raw as Record<string, unknown>).naicsCodes;
  if (!Array.isArray(values)) return [];
  return values.filter((item): item is MoodBoardNaicsCode =>
    !!item && typeof item === "object" && !Array.isArray(item)
    && typeof (item as any).code === "string" && /^\d{6}$/.test((item as any).code)
    && (item as any).sourceType === "company_website"
    && typeof (item as any).sourceUrl === "string"
    && typeof (item as any).sourcePath === "string"
    && typeof (item as any).excerpt === "string",
  );
}

// Top-level crawler: homepage + best N subpages, SSRF-safe, same-origin.
async function crawlSite(domain: string): Promise<{
  homepageUrl: string;
  pages: CrawledPage[];
} | null> {
  const home = await fetchHomepage(domain);
  if (!home) return null;
  const homeOrigin = new URL(home.url).origin;
  const homeKey = home.url.replace(/\/$/, "");

  // 1) Discovered anchors, scored.
  const discovered = extractAnchors(home.html, home.url)
    .map((l) => ({ ...l, score: scoreLink(l) }))
    .filter((l) => l.score > 0 && l.url.replace(/\/$/, "") !== homeKey)
    .sort((a, b) => b.score - a.score);

  // 2) Probe allowlist (same origin), scored equivalent to a top anchor
  //    so they survive the cap when the homepage doesn't link them.
  const probed = PROBE_PATHS.map((p) => {
    const url = `${homeOrigin}${p}`;
    return { url, text: p, score: scoreLink({ url, text: p }) + 1 };
  });

  // 3) Merge, dedupe, take top N.
  const seen = new Set<string>([homeKey]);
  const queue: Array<{ url: string; text: string; score: number }> = [];
  for (const c of [...discovered, ...probed]) {
    const k = c.url.replace(/\/$/, "");
    if (seen.has(k)) continue;
    seen.add(k);
    queue.push(c);
  }
  queue.sort((a, b) => b.score - a.score);
  const targets = selectBriefCrawlTargets(queue, MAX_EXTRA_PAGES);

  // 4) Fetch in parallel; tolerate per-page failures. Origin-pin every
  // subpage fetch to the homepage's host so a 30x cannot bounce us
  // off-site mid-crawl (the same-origin filter at discovery time only
  // covers hop 0).
  const homeHost = new URL(home.url).hostname.replace(/^www\./, "");
  const extras = await Promise.all(
    targets.map((t) => safeFetchHtml(t.url, { timeoutMs: 6000, allowedHost: homeHost })
      .then((r) => r ? { url: r.url, html: r.html } : null)),
  );

  // 5) Extract + assemble. Homepage always comes first.
  const pages: CrawledPage[] = [];
  const pushPage = (url: string, html: string) => {
    const sig = extractPageSignal(html);
    let path = "/";
    try { path = new URL(url).pathname || "/"; } catch { /* keep "/" */ }
    pages.push({ url, path, ...sig });
  };
  pushPage(home.url, home.html);
  for (const e of extras) {
    if (!e) continue;
    // De-dupe by canonical path — many sites 200 the same template at
    // multiple aliases and we don't want to feed the LLM the same text twice.
    const path = (() => { try { return new URL(e.url).pathname; } catch { return e.url; } })();
    if (pages.some((p) => p.path === path)) continue;
    pushPage(e.url, e.html);
  }
  return { homepageUrl: home.url, pages };
}

// Deterministic fallback brief used when Gemini synthesis is unavailable.
// Composes only from real signal (homepage scrape + Hunter people) so we
// never fabricate facts — and the UI never shows an empty Executive Brief.
function buildFallbackSummary(
  companyName: string,
  domain: string | null,
  intel: { title?: string | null; description?: string | null; headings?: string[] } | null,
  people: Array<{ name?: string | null; title?: string | null }> | null,
): string {
  const lines: string[] = [];
  const domainStr = domain ? ` (${domain})` : "";
  if (intel?.description) {
    lines.push(`**${companyName}**${domainStr} positions itself as: _${intel.description}_`);
  } else if (intel?.title) {
    lines.push(`**${companyName}**${domainStr} — homepage tagline: _${intel.title}_`);
  } else {
    lines.push(`**${companyName}**${domainStr} — limited public signal captured at generation time.`);
  }
  const heads = (intel?.headings || []).filter(Boolean).slice(0, 4);
  if (heads.length) {
    lines.push(`Homepage emphasizes: ${heads.map((h) => `"${h}"`).join(", ")}.`);
  }
  const seniorPeople = (people || []).filter((p) => p.title).slice(0, 3);
  if (seniorPeople.length) {
    const peopleStr = seniorPeople
      .map((p) => `${p.name || "—"} (${p.title})`)
      .join("; ");
    lines.push(`Surfaced contacts: ${peopleStr}.`);
  }
  lines.push(
    "_(Auto-generated outline from captured homepage and contact signal — refresh once Gemini synthesis is available for a richer narrative brief.)_",
  );
  return lines.join("\n\n");
}

// Deterministic fallback BDM angle (4 bullets) for the same failure case.
function buildFallbackBdmAngle(
  companyName: string,
  _domain: string | null,
  intel: { title?: string | null; description?: string | null; headings?: string[] } | null,
  people: Array<{ name?: string | null; title?: string | null }> | null,
): string {
  const hook = intel?.description || intel?.title;
  const focus = (intel?.headings || []).find(Boolean);
  const topExec = (people || []).find((p) => /chief|c[ef]o|founder|president|vp|head of/i.test(p.title || ""));
  const bullets: string[] = [];
  if (hook) {
    bullets.push(`- **Hook:** Open by referencing ${companyName}'s stated positioning — "${hook}".`);
  } else {
    bullets.push(`- **Hook:** Open with what you already know about ${companyName} and ask them to correct the picture.`);
  }
  if (focus) {
    bullets.push(`- **Question:** "We saw ${companyName} talking about ${focus} — how is that sequenced internally today, and where does it currently stall?"`);
  } else {
    bullets.push(`- **Question:** Ask what they're trying to ship next quarter and what's blocking it.`);
  }
  bullets.push(`- **Proof:** Position the conversation around our full-service implementation model — design, build, integrate, and operate under one accountable team.`);
  if (topExec?.name) {
    bullets.push(`- **Ask:** 30-minute discovery with ${topExec.name} (${topExec.title ?? "leadership"}) to scope where delivery time can be compressed.`);
  } else {
    bullets.push(`- **Ask:** 30-minute discovery with a leadership stakeholder to scope where delivery time can be compressed.`);
  }
  bullets.push("");
  bullets.push("_(Auto-generated angle from captured homepage and contact signal — refresh once Gemini synthesis is available for grounded talk-tracks.)_");
  return bullets.join("\n");
}

// GET /recruiting/mood-boards — list all boards owned by caller, newest first.
router.get("/recruiting/mood-boards", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const rows = await db
      .select({
        id: recruitingMoodBoardsTable.id,
        companyName: recruitingMoodBoardsTable.companyName,
        domain: recruitingMoodBoardsTable.domain,
        homepageUrl: recruitingMoodBoardsTable.homepageUrl,
        status: recruitingMoodBoardsTable.status,
        errorMessage: recruitingMoodBoardsTable.errorMessage,
        tags: recruitingMoodBoardsTable.tags,
        raw: recruitingMoodBoardsTable.raw,
        generatedAt: recruitingMoodBoardsTable.generatedAt,
        updatedAt: recruitingMoodBoardsTable.updatedAt,
      })
      .from(recruitingMoodBoardsTable)
      .where(eq(recruitingMoodBoardsTable.ownerKey, owner))
      .orderBy(desc(recruitingMoodBoardsTable.updatedAt));
    return res.json(rows.map(({ raw, ...row }) => ({
      ...row,
      naicsCodes: storedMoodBoardNaics(raw),
    })));
  } catch (err: any) {
    console.error("[recruiting] mood-boards list failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// GET /recruiting/mood-boards/:id — full detail (owner-scoped).
router.get("/recruiting/mood-boards/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_id" });
    const [row] = await db
      .select()
      .from(recruitingMoodBoardsTable)
      .where(and(
        eq(recruitingMoodBoardsTable.id, id),
        eq(recruitingMoodBoardsTable.ownerKey, owner),
      ))
      .limit(1);
    if (!row) return res.status(404).json({ error: "not_found" });
    return res.json({ ...row, naicsCodes: storedMoodBoardNaics(row.raw), websiteBrief: storedWebsiteBrief(row.raw) });
  } catch (err: any) {
    console.error("[recruiting] mood-board get failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "get_failed") });
  }
});

// DELETE /recruiting/mood-boards/:id — owner-scoped, idempotent.
router.delete("/recruiting/mood-boards/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_id" });
    await db
      .delete(recruitingMoodBoardsTable)
      .where(and(
        eq(recruitingMoodBoardsTable.id, id),
        eq(recruitingMoodBoardsTable.ownerKey, owner),
      ));
    return res.json({ ok: true });
  } catch (err: any) {
    console.error("[recruiting] mood-board delete failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "delete_failed") });
  }
});

// POST /recruiting/mood-boards/generate
// body: { companyName: string, domain?: string, contactId?: number, refresh?: boolean }
//
// Upserts a board for (owner, lower(companyName)). If a fresh row already
// exists and !refresh, returns it as-is (cheap path). Otherwise fans out
// Gemini + Hunter + homepage fetch in parallel and writes the result.
// Per-IP throttle for /generate — the crawl now fans out up to 6 outbound
// HTTPS fetches per call, and the endpoint accepts guest sessions. Without
// this, a single IP rotating X-Recruiting-Session UUIDs could amplify a
// trickle of inbound requests into a flood of outbound bandwidth to
// arbitrary public hosts. 20/day is well above what a legitimate BDM
// generates from one workstation.
const GENERATE_IP_DAILY_CAP = 20;
const GENERATE_IP_LOG = {
  hits: new Map<string, number[]>(),
  record(ip: string) {
    const now = Date.now();
    const arr = (this.hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
    arr.push(now);
    this.hits.set(ip, arr);
    if (this.hits.size > 5_000) {
      const stale = Array.from(this.hits.keys()).slice(0, 2_500);
      for (const k of stale) this.hits.delete(k);
    }
  },
  tooManyForIp(ip: string): boolean {
    const now = Date.now();
    const arr = (this.hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
    return arr.length >= GENERATE_IP_DAILY_CAP;
  },
};

router.post("/recruiting/mood-boards/generate", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    // Throttle BEFORE we spin up the multi-page crawl + Gemini calls so
    // an abusive client can't keep us busy on outbound work it'll never
    // see the result of. Authenticated users (verified email) skip the
    // IP cap since their owner-keyed cache is the natural rate limit.
    const generateIp = ipOf(req);
    if (owner.startsWith("guest:") && generateIp && GENERATE_IP_LOG.tooManyForIp(generateIp)) {
      return res.status(429).json({
        error: "ip_cap_exceeded",
        detail: "Too many mood-board generations from your network in the last 24 hours. Try again later.",
      });
    }
    if (generateIp) GENERATE_IP_LOG.record(generateIp);

    const companyName = String(req.body?.companyName || "").trim();
    if (!companyName || companyName.length > 200) {
      return res.status(400).json({ error: "company_name_required" });
    }
    const companyNameKey = normalizeCompanyKey(companyName);
    const domain = normalizeDomain(req.body?.domain);
    const contactIdRaw = req.body?.contactId;
    let contactId: number | null = Number.isFinite(Number(contactIdRaw)) ? Number(contactIdRaw) : null;
    const refresh = !!req.body?.refresh;

    // Validate that contactId actually belongs to this owner so we never
    // cross-link to another account's contact. (recruiting_contacts uses
    // owner_email for emails; guest sessions can't own contacts today, so
    // any guest-supplied contactId is dropped.)
    if (contactId != null) {
      if (owner.startsWith("guest:")) {
        contactId = null;
      } else {
        const [c] = await db
          .select({ id: recruitingContactsTable.id })
          .from(recruitingContactsTable)
          .where(and(
            eq(recruitingContactsTable.id, contactId),
            eq(recruitingContactsTable.ownerEmail, owner),
          ))
          .limit(1);
        if (!c) contactId = null;
      }
    }

    // Fresh-cache hit: short-circuit before any write so the cheap path
    // returns the existing row as-is without races. (Errored rows fall
    // through and re-generate.)
    if (!refresh) {
      const [existing] = await db
        .select()
        .from(recruitingMoodBoardsTable)
        .where(and(
          eq(recruitingMoodBoardsTable.ownerKey, owner),
          eq(recruitingMoodBoardsTable.companyNameKey, companyNameKey),
        ))
        .limit(1);
      if (existing && existing.status === "ready") {
        return res.json({
          board: { ...existing, naicsCodes: storedMoodBoardNaics(existing.raw), websiteBrief: storedWebsiteBrief(existing.raw) },
          cached: true,
        });
      }
    }

    // Atomic upsert: removes the read-then-insert race that could cause
    // two concurrent /generate calls for the same (owner, company) to
    // collide on the unique index. The returning clause gives us the id
    // regardless of whether we inserted or updated.
    const [upserted] = await db
      .insert(recruitingMoodBoardsTable)
      .values({
        ownerKey: owner,
        companyName,
        companyNameKey,
        domain,
        contactId,
        status: "generating",
      })
      .onConflictDoUpdate({
        target: [recruitingMoodBoardsTable.ownerKey, recruitingMoodBoardsTable.companyNameKey],
        set: {
          status: "generating",
          errorMessage: null,
          // Keep newer signal but don't clobber prior data with nulls.
          domain: sql`coalesce(${domain ?? null}, ${recruitingMoodBoardsTable.domain})`,
          contactId: sql`coalesce(${contactId ?? null}, ${recruitingMoodBoardsTable.contactId})`,
          updatedAt: new Date(),
        },
      })
      .returning({ id: recruitingMoodBoardsTable.id });
    const boardId = upserted.id;

    // ── Parallel fan-out ──────────────────────────────────────────────────
    // We don't fail the whole board if one upstream call fails. Each branch
    // resolves to either a result object or null, and the synthesis text
    // is just summarized from whatever we got.
    // Multi-page crawl: homepage + up to 5 high-signal same-origin subpages
    // (capabilitystatement, services, past-performance, about, etc). This
    // pulls in the actual positioning copy that single-page sites — Wix
    // landing pages, SBA cap-statement microsites — hide one click away.
    const crawlP: Promise<{ homepageUrl: string; pages: CrawledPage[] } | null> = domain
      ? crawlSite(domain)
      : Promise.resolve(null);

    const decisionMakersP: Promise<any[] | null> = (async () => {
      if (!domain || !HUNTER_KEY) return null;
      // Quota check — if the user is out of Hunter credits, skip the
      // decision-maker enrichment branch rather than failing the whole
      // mood-board. Website intel + Gemini synthesis still run.
      try { await ensureCanCharge(owner, 1); }
      catch (e) {
        if (e instanceof QuotaExceededError) {
          console.warn(`[recruiting] mood-board hunter skipped — quota exhausted for ${owner}`);
          return null;
        }
        throw e;
      }
      try {
        const params = new URLSearchParams({ domain, api_key: HUNTER_KEY, limit: "10" });
        const r = await fetchWithRetry(
          `https://api.hunter.io/v2/domain-search?${params}`,
          {},
          "hunter/domain-search/mood-board",
        );
        if (!r.ok) return null;
        const j: any = await r.json();
        const emails: any[] = Array.isArray(j?.data?.emails) ? j.data.emails : [];
        // Charge AFTER successful JSON parse — a malformed body should not
        // burn the user's credit.
        try { await chargeCredits(owner, 1); }
        catch (e) {
          if (e instanceof QuotaExceededError) {
            console.warn(`[recruiting] mood-board hunter raced past cap for ${owner}; returning emails this time`);
          } else { throw e; }
        }
        // Keep the senior signal — anything matching exec / leadership patterns
        // bubbles up first; the rest are kept for completeness.
        const SENIOR = /(chief|c[ef]o|founder|owner|president|vp|vice president|head of|director|principal|partner)/i;
        const ranked = emails
          .map((e: any) => ({
            name: [e.first_name, e.last_name].filter(Boolean).join(" ") || null,
            firstName: e.first_name || null,
            lastName: e.last_name || null,
            title: e.position || null,
            email: e.value || null,
            linkedinUrl: e.linkedin || null,
            twitter: e.twitter || null,
            confidence: typeof e.confidence === "number" ? e.confidence : null,
            seniority: e.seniority || null,
            department: e.department || null,
          }))
          .sort((a: any, b: any) => {
            const aSr = SENIOR.test(a.title || "") ? 1 : 0;
            const bSr = SENIOR.test(b.title || "") ? 1 : 0;
            if (aSr !== bSr) return bSr - aSr;
            return (b.confidence ?? 0) - (a.confidence ?? 0);
          });
        return ranked;
      } catch (err: any) {
        console.warn("[recruiting] mood-board hunter failed:", err?.message);
        return null;
      }
    })();

    const [crawl, decisionMakers] = await Promise.all([crawlP, decisionMakersP]);
    const naicsCodes = extractMoodBoardNaicsCodes(crawl?.pages || []);
    const websiteBrief = buildWebsiteBrief(crawl?.pages ?? [], new Date().toISOString(), crawl?.homepageUrl ?? null);

    // Homepage signal (back-compat fields the UI already renders) is the
    // first page of the crawl; `pages` carries the full multi-page payload
    // for Evidence Drawer attribution and richer LLM grounding.
    const homepagePage = crawl?.pages[0] ?? null;
    const websiteIntel = crawl && homepagePage
      ? {
          homepageUrl: crawl.homepageUrl,
          title: homepagePage.title,
          description: homepagePage.description,
          ogImage: homepagePage.ogImage,
          headings: homepagePage.headings,
          pages: crawl.pages.map((p) => ({
            url: p.url,
            path: p.path,
            title: p.title,
            headings: p.headings,
            paragraphs: p.paragraphs,
          })),
        }
      : null;

    // Build the Gemini prompt with whatever real signal we just gathered so
    // the model can't fabricate facts — it has to lean on the website text
    // and (when available) the Hunter people list.
    const intelLines: string[] = [];
    for (const section of websiteBrief.sections) {
      for (const finding of section.findings.slice(0, 2)) {
        intelLines.push(`Website-stated ${section.title} excerpt (${finding.sourceUrl}): ${finding.excerpt}`);
      }
    }
    if (websiteIntel?.title) intelLines.push(`Homepage <title>: ${websiteIntel.title}`);
    if (websiteIntel?.description) intelLines.push(`Meta description: ${websiteIntel.description}`);
    if (websiteIntel?.headings?.length) {
      intelLines.push(`Homepage headings: ${websiteIntel.headings.slice(0, 6).join(" | ")}`);
    }
    // Per-subpage section blocks — give the LLM the actual paragraph copy
    // from /capabilitystatement, /about, /services, etc. so the brief can
    // ground in specifics (NAICS codes, past customers, contract vehicles)
    // instead of paraphrasing the homepage chrome.
    const subpages = (crawl?.pages || []).slice(1);
    for (const p of subpages.slice(0, 5)) {
      const block: string[] = [`Page ${p.path}`];
      if (p.title) block.push(`  title: ${p.title}`);
      if (p.headings.length) block.push(`  headings: ${p.headings.slice(0, 5).join(" | ")}`);
      if (p.paragraphs.length) {
        // Cap the per-page paragraph quote so we don't blow the prompt
        // token budget on long pages — top 4 paragraphs is enough for
        // positioning grounding.
        block.push(`  copy: ${p.paragraphs.slice(0, 4).join(" • ").slice(0, 1200)}`);
      }
      intelLines.push(block.join("\n"));
    }
    if (decisionMakers && decisionMakers.length) {
      const peopleSnip = decisionMakers
        .slice(0, 8)
        .map((p: any) => [p.name, p.title].filter(Boolean).join(" — "))
        .filter(Boolean)
        .join("; ");
      if (peopleSnip) intelLines.push(`Known people at the company: ${peopleSnip}`);
    }
    const intelBlock = intelLines.length ? `\n\nGround your answer in these real signals:\n${intelLines.join("\n")}\n` : "";

    const summaryQuery = [
      `Company: ${companyName}${domain ? ` (${domain})` : ""}`,
      "",
      "Write a BDM-grade brief for an account executive walking into a first meeting.",
      "Cover: (1) what this company does in plain English, (2) the markets and",
      "customers they serve, (3) recent strategic signals or projects worth name-dropping,",
      "(4) likely pain points or initiatives a full-service automation/integration partner",
      "could land. Keep it tight — 5-8 sentences total, no preamble, no headings.",
      intelBlock,
    ].join("\n");

    const bdmQuery = [
      `Company: ${companyName}${domain ? ` (${domain})` : ""}`,
      "",
      "You are advising a BDM about to pitch full-service implementation (we will",
      "design, build, and operate the solution end-to-end). Give a 4-bullet",
      "go-to-market angle, each bullet ≤ 25 words: (a) opening line / hook,",
      "(b) the question that exposes their biggest gap, (c) the proof point we lead",
      "with, (d) the conservative ask for a follow-up meeting. Use real verticals,",
      "not generic platitudes.",
      intelBlock,
    ].join("\n");

    // Token-cost optimization: the BDM pitch is a creative-writing task
    // grounded entirely in the crawled signal we already have in
    // `intelBlock` — it does NOT benefit from Gemini's web-search
    // grounding the way the summary does (which pulls "recent strategic
    // signals" from the live web). So we route BDM to the cheaper
    // configured provider via aiClient.chat() and keep summary on
    // Gemini synthesize() for the grounding boost.
    //
    // Env MOOD_BOARD_BDM_PROVIDER picks between "grok-fast" (default,
    // cheap), "openai", or "gemini" to revert to the legacy synthesize()
    // path. (A "copilot" option existed briefly but was removed: GitHub
    // rejects PAT-based auth at /copilot_internal/v2/token, and the only
    // workable path requires OAuth tokens issued to VS Code's client_id,
    // which we can't legitimately use server-side.)
    const bdmProviderEnv = (process.env.MOOD_BOARD_BDM_PROVIDER ?? "grok-fast").trim().toLowerCase();
    const bdmViaAiClient = bdmProviderEnv === "grok-fast" || bdmProviderEnv === "openai";

    const summaryP = synthesize(summaryQuery, { temperature: 0.4, maxOutputTokens: 2500 });
    const bdmP = bdmViaAiClient
      ? (async () => {
          try {
            const r = await chat(
              [
                { role: "system", content: "You write tight, vertical-specific BDM pitch angles for a full-service automation/integration consultancy. No platitudes. Cite real verticals." },
                { role: "user",   content: bdmQuery },
              ],
              {
                provider: bdmProviderEnv as "grok-fast" | "openai",
                pinProvider: true,
                temperature: 0.55,
                maxTokens: 700,
                timeoutMs: 25_000,
              },
            );
            // Adapt to the synthesize() result shape the rest of the
            // route expects (ok / data.text / data.sources / error).
            // aiClient providers don't do grounded web search, so
            // sources is always empty — pointsOfInterest still surfaces
            // every crawled page/heading independently.
            return { ok: true as const, data: { text: r.content, sources: [] as Array<{ url: string; title?: string }> }, providerLabel: r.provider };
          } catch (err: any) {
            // Fall back to Gemini synthesize so the BDM bullet doesn't
            // disappear if grok-fast/copilot is rate-limited or revoked.
            console.warn(`[mood-board] BDM provider=${bdmProviderEnv} failed (${String(err?.message).slice(0, 120)}); falling back to gemini`);
            return await synthesize(bdmQuery, { temperature: 0.55, maxOutputTokens: 2000 });
          }
        })()
      : synthesize(bdmQuery, { temperature: 0.55, maxOutputTokens: 2000 });

    const [summaryRes, bdmRes] = await Promise.all([summaryP, bdmP]);

    // Deterministic fallbacks so the UI is never an empty placeholder when
    // Gemini is rate-limited, the proxy is down, or grounding returned no
    // useful text. These compose strictly from real signal we already
    // gathered (homepage scrape + Hunter) — no fabrication.
    const summaryText = summaryRes.ok && summaryRes.data.text?.trim()
      ? summaryRes.data.text
      : buildFallbackSummary(companyName, domain, websiteIntel, decisionMakers);
    const bdmText = bdmRes.ok && bdmRes.data.text?.trim()
      ? bdmRes.data.text
      : buildFallbackBdmAngle(companyName, domain, websiteIntel, decisionMakers);
    const sources = [
      ...(summaryRes.ok ? summaryRes.data.sources : []),
      ...(bdmRes.ok ? bdmRes.data.sources : []),
    ];

    // Points of interest = whatever we actually surfaced, surfaced honestly.
    const pointsOfInterest: Array<{ label: string; value: string; source: string }> = [];
    if (websiteIntel?.title)       pointsOfInterest.push({ label: "Tagline", value: websiteIntel.title, source: "homepage" });
    if (websiteIntel?.description) pointsOfInterest.push({ label: "Positioning", value: websiteIntel.description, source: "homepage meta" });
    (websiteIntel?.headings || []).slice(0, 4).forEach((h: string) => {
      pointsOfInterest.push({ label: "Homepage signal", value: h, source: "homepage h1/h2" });
    });
    // Surface up to 2 lines from each crawled subpage so the Evidence Drawer
    // can attribute brief claims back to the actual page (/capabilitystatement,
    // /about, /services) rather than a generic "homepage" source.
    for (const p of (crawl?.pages || []).slice(1)) {
      const lines = [...(p.headings || []), ...(p.paragraphs || [])].slice(0, 2);
      for (const v of lines) {
        pointsOfInterest.push({
          label: `${p.path} signal`,
          value: v.length > 240 ? `${v.slice(0, 237)}…` : v,
          source: p.path,
        });
      }
    }
    sources.slice(0, 5).forEach((s) => {
      pointsOfInterest.push({ label: s.title?.slice(0, 80) || "Source", value: s.url, source: "gemini-grounded" });
    });

    // Tags = light enrichment from the title/description (no LLM hallucination).
    const tags: string[] = [];
    const blob = `${websiteIntel?.title || ""} ${websiteIntel?.description || ""}`.toLowerCase();
    [
      ["smart grid", "smart grid"], ["substation", "substation"], ["utility", "utilities"],
      ["energy", "energy"], ["nuclear", "nuclear"], ["scada", "SCADA"],
      ["automation", "automation"], ["integration", "integration"], ["renewable", "renewables"],
      ["transmission", "transmission"], ["distribution", "distribution"], ["microgrid", "microgrid"],
    ].forEach(([needle, tag]) => { if (blob.includes(needle)) tags.push(tag); });

    // If literally everything failed (no homepage, no Hunter, no Gemini) we
    // still write a row but mark it errored so the user sees an honest state
    // rather than an empty board pretending to be ready.
    const everythingFailed = !summaryText && !bdmText && !websiteIntel && !(decisionMakers && decisionMakers.length);

    await db
      .update(recruitingMoodBoardsTable)
      .set({
        status: everythingFailed ? "error" : "ready",
        errorMessage: everythingFailed ? "no_upstream_signal" : null,
        homepageUrl: websiteIntel?.homepageUrl || null,
        summary: summaryText,
        bdmAngle: bdmText,
        decisionMakers: decisionMakers || null,
        pointsOfInterest: pointsOfInterest.length ? pointsOfInterest : null,
        websiteIntel: websiteIntel || null,
        tags: tags.length ? tags : null,
        raw: {
          summarySource: summaryRes.ok ? "gemini" : { error: summaryRes.error, detail: summaryRes.detail },
          // bdmRes may come from aiClient.chat (carries providerLabel like
          // "grok-fast" / "copilot" / "openai") OR from the legacy
          // synthesize() Gemini path (no providerLabel). Record the real
          // origin so the Evidence Drawer / audit trail doesn't lie about
          // which model wrote the pitch.
          bdmSource: bdmRes.ok
            ? ("providerLabel" in bdmRes ? (bdmRes as any).providerLabel as string : "gemini")
            : { error: bdmRes.error, detail: bdmRes.detail },
          hunterUsed: !!(decisionMakers && decisionMakers.length),
          homepageFetched: !!websiteIntel,
          pagesCrawled: crawl?.pages.map((p) => p.path) ?? [],
          naicsCodes,
          websiteBrief,
          sources,
        },
        generatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(recruitingMoodBoardsTable.id, boardId));

    const [board] = await db
      .select()
      .from(recruitingMoodBoardsTable)
      .where(eq(recruitingMoodBoardsTable.id, boardId))
      .limit(1);

    return res.json({
      board: board ? { ...board, naicsCodes: storedMoodBoardNaics(board.raw), websiteBrief: storedWebsiteBrief(board.raw) } : board,
      cached: false,
    });
  } catch (err: any) {
    console.error("[recruiting] mood-board generate failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "generate_failed") });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Resume intelligence — upload a candidate's resume to a scout (role).
//
//  Pipeline:
//    1. Decode base64 → extract text (pdf / docx / txt/md).
//    2. Gemini structured-JSON pass → ParsedResume.
//    3. Compute fit vs scout.tagsJson (matched / missing / extra, 0..100).
//    4. Upsert recruiting_contacts (by owner + email) so the parsed
//       candidate flows into the contact list / pipeline.
//    5. Gemini outbound-draft pass → { email{subject,body}, callOpener }
//       grounded in scout.roleTitle + parsed resume + fit gaps.
//    6. Persist recruiting_resumes row and return everything.
//
//  The mood-board cascade is intentionally *passive*: the parsed candidate's
//  currentCompany lands on the contact row; the next mood-board generate for
//  that company will pick it up via its existing contact-grounding logic.
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedResume {
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  location: string | null;
  currentTitle: string | null;
  currentCompany: string | null;
  totalYears: number | null;
  summary: string | null;
  skills: string[];
  experience: Array<{ company: string | null; title: string | null; start: string | null; end: string | null; bullets: string[] }>;
  education: Array<{ school: string | null; degree: string | null; year: string | null }>;
  certifications: string[];
}

function stripCodeFences(s: string): string {
  let t = s.trim();
  if (t.startsWith("```")) {
    t = t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  }
  return t.trim();
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    const cleaned = stripCodeFences(raw);
    // Some models wrap JSON in prose — grab the first {...} block.
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) return fallback;
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return fallback;
  }
}

// Best-effort year extraction from free-text date strings the LLM emits
// for experience.start (e.g. "1979", "Jan 1979", "01/1979", "Spring '79").
// Returns null if no plausible 4-digit year (1950..currentYear+1) is found.
function extractYear(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = String(s).match(/\b(19[5-9]\d|20\d{2})\b/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const now = new Date().getFullYear();
  if (y < 1950 || y > now + 1) return null;
  return y;
}

function normParsed(raw: any): ParsedResume {
  const p = raw && typeof raw === "object" ? raw : {};
  const asStr = (v: any) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const asArr = (v: any): string[] => Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
  type Exp = ParsedResume["experience"][number];
  const experience: Exp[] = Array.isArray(p.experience) ? p.experience.slice(0, 12).map((e: any): Exp => ({
    company: asStr(e?.company), title: asStr(e?.title),
    start: asStr(e?.start), end: asStr(e?.end),
    bullets: asArr(e?.bullets).slice(0, 8),
  })) : [];
  // ── totalYears fallback ────────────────────────────────────────────────────
  // The Gemini prompt asks for an integer totalYears, but on long/atypical
  // resumes (career spans 4+ decades, non-standard date formats) it sometimes
  // returns null. Without this, candidates like Jack Pernice (45 yrs) silently
  // fail to trigger the depth boost in computeFit. Fallback: find the earliest
  // recognizable 4-digit year across experience.start and use (now − that) as
  // a conservative estimate. Pure heuristic, no DB write — recomputed live.
  let totalYears: number | null = typeof p.totalYears === "number" && Number.isFinite(p.totalYears) ? p.totalYears : null;
  if (totalYears == null && experience.length > 0) {
    const startYears = experience.map((e) => extractYear(e.start)).filter((y): y is number => y != null);
    if (startYears.length > 0) {
      const earliest = Math.min(...startYears);
      const derived = new Date().getFullYear() - earliest;
      if (derived >= 1 && derived <= 60) totalYears = derived;
    }
  }
  return {
    fullName: asStr(p.fullName),
    firstName: asStr(p.firstName),
    lastName: asStr(p.lastName),
    email: asStr(p.email),
    phone: asStr(p.phone),
    linkedinUrl: asStr(p.linkedinUrl),
    location: asStr(p.location),
    currentTitle: asStr(p.currentTitle),
    currentCompany: asStr(p.currentCompany),
    totalYears,
    summary: asStr(p.summary),
    skills: asArr(p.skills),
    experience,
    education: Array.isArray(p.education) ? p.education.slice(0, 8).map((e: any) => ({
      school: asStr(e?.school), degree: asStr(e?.degree), year: asStr(e?.year),
    })) : [],
    certifications: asArr(p.certifications).slice(0, 20),
  };
}

// computeFit — symmetric keyword-overlap scoring used by ALL match endpoints
// (scout-vs-resume, resume-vs-all-scouts, scout-vs-all-resumes). Two
// improvements over the v1 substring-only impl:
//   1. The haystack now includes the candidate's currentTitle / currentCompany
//      / each experience company / education school+degree — previously a
//      resume whose `skills` list was sparse but whose job titles screamed
//      "Cybersecurity Engineer" scored 0 because none of those fields were
//      consulted. Real fix for the Travis-Taylor cyber-resume 0% bug.
//   2. Matching goes through haystackContains() which expands each scout
//      tag to its synonym set before substring checking. This is what
//      lets a "cybersecurity" tag match a resume that says "infosec",
//      "cyber security", or "CISSP" but never the literal "cybersecurity".
// deriveDepthFromText — best-effort depth signals from raw resume text.
//
// The structured parser sometimes extracts skills but misses the work-history
// block entirely (e.g. .docx files whose experience lives in a narrative
// "Professional Qualifications" paragraph rather than a bulleted list). When
// that happens parsed.totalYears / experience / certifications come back empty,
// so the depth/seniority boost can never fire even for a 30-year veteran —
// they get scored on keyword overlap alone (the Jack-Pernice 19% bug). This
// recovers years / a senior-title haystack / a rough cert count straight from
// the extracted text so computeDepthBoost has something to work with.
function computeFit(parsed: ParsedResume, scoutTags: string[], rawText?: string | null): { score: number; baseScore: number; boost: number; signals: string[]; matched: string[]; missing: string[]; extra: string[] } {
  return computeScoutResumeFit(parsed, scoutTags, rawText);
}

// buildOutboundDraft — Gemini outbound email + call opener for a candidate.
//
// Extracted from the resume-upload handler so the regenerate endpoint can
// reuse the identical prompt (no drift). Returns null when Gemini is
// unavailable OR the call fails (transient quota/proxy error) — callers
// surface that to the recruiter rather than persisting a half-baked draft.
async function buildOutboundDraft(
  scout: { roleTitle?: string | null; name: string },
  tags: string[],
  parsed: ParsedResume,
  fit: { matched: string[]; missing: string[] },
): Promise<{ email?: { subject: string; body: string }; callOpener?: string } | null> {
  if (!webSearchCapabilities().geminiGrounded) return null;
  const matchedStr = fit.matched.length ? fit.matched.join(", ") : "(no direct keyword matches)";
  const missingStr = fit.missing.length ? fit.missing.join(", ") : "(none)";
  const draftPrompt = [
    `Draft outbound recruiting outreach for the candidate below for the role "${scout.roleTitle ?? scout.name}".`,
    `Return ONLY a JSON object: {"email":{"subject":"...","body":"..."},"callOpener":"..."}.`,
    `Tone: warm, specific, executive-recruiter style. No emojis. Reference 1-2 concrete experience bullets. Acknowledge fit honestly.`,
    `Email body 90-140 words, 2-3 short paragraphs. Subject ≤60 chars. callOpener = a 2-sentence phone opener (≤45 words).`,
    ``,
    `ROLE: ${scout.roleTitle ?? scout.name}`,
    `MUST-HAVE TAGS: ${tags.join(", ") || "(none specified)"}`,
    `MATCHED: ${matchedStr}`,
    `GAPS: ${missingStr}`,
    ``,
    `CANDIDATE:`,
    `Name: ${parsed.fullName ?? "(unknown)"}`,
    `Current: ${parsed.currentTitle ?? "?"} @ ${parsed.currentCompany ?? "?"}`,
    `Years: ${parsed.totalYears ?? "?"}`,
    `Summary: ${parsed.summary ?? "(none)"}`,
    `Top skills: ${parsed.skills.slice(0, 12).join(", ")}`,
    `Recent role bullets: ${parsed.experience[0]?.bullets?.slice(0, 3).join(" | ") ?? "(none)"}`,
  ].join("\n");
  const r = await geminiText(draftPrompt, {
    systemHint: "You are an executive recruiter writing outbound. Output strict JSON only.",
    json: true,
    temperature: 0.5,
    maxOutputTokens: 1500,
  });
  if (!r.ok) return null;
  const draft = safeParseJson<any>(r.data.text, {});
  const emailObj = draft?.email && typeof draft.email === "object"
    ? { subject: String(draft.email.subject ?? "").slice(0, 200), body: String(draft.email.body ?? "").slice(0, 4000) }
    : undefined;
  const callOpener = typeof draft?.callOpener === "string" ? draft.callOpener.slice(0, 600) : undefined;
  return (emailObj || callOpener) ? { email: emailObj, callOpener } : null;
}

// Effective tags for matching = stored tagsJson UNION extractTags(roleTitle+name).
// Why: older scouts saved before the role-title-in-extraction fix have
// tagsJson missing the words that come from their title alone (e.g. a
// "Cybersecurity Engineer" scout created with an empty brief stored []).
// Re-deriving title tags at query time heals those rows automatically
// without a migration. Dedup preserves insertion order so the stored
// (operator-curated) tags rank first in the breakdown UI.
// Match-time enrichment for stored resume rows. computeFit builds its
// matching haystack from parsed fields only (skills/summary/experience/...),
// never the raw extracted text — so any skill the LLM phrased differently,
// missed, or stored as a random-word token is invisible to the scorer.
// This folds the CURATED, vocabulary-bound skills found in the raw resume
// text into parsed.skills (union, dedup) so:
//   1. Rows parsed BEFORE the curated fallback shipped (skills=[] OR skills
//      full of random words) still score against scouts without a re-upload.
//   2. Every resume's matching haystack contains the real domain terms
//      actually present in its body — only ADDS true matches, never removes.
// No DB writes, no migration; this is a per-request, read-side enrichment.
function enrichParsedForMatching(parsed: ParsedResume, extractedText: string | null | undefined): ParsedResume {
  const text = (extractedText ?? "").trim();
  if (text.length < 40) return parsed;
  const derived = deriveSkillsFromText(text, 30);
  if (derived.length === 0) return parsed;
  const seen = new Set(parsed.skills.map((s) => s.toLowerCase()));
  const merged = [...parsed.skills];
  for (const d of derived) {
    const k = d.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(d);
  }
  return { ...parsed, skills: merged };
}

function effectiveScoutTags(scout: any): string[] {
  const stored = Array.isArray(scout?.tagsJson) ? (scout.tagsJson as string[]) : [];
  const fromTitle = extractTags(
    [scout?.name ?? "", scout?.roleTitle ?? ""].filter(Boolean).join("\n"),
    null,
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of [...stored, ...fromTitle]) {
    const k = String(t ?? "").toLowerCase().trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

async function extractResumeText(filename: string, mimeType: string, buffer: Buffer): Promise<string> {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const lowerMime = (mimeType ?? "").toLowerCase();
  if (ext === "pdf" || lowerMime.includes("pdf")) {
    return extractPdfResumeText(buffer);
  }
  if (ext === "docx" || lowerMime.includes("wordprocessingml") || lowerMime.includes("msword")) {
    const mammoth = (await import("mammoth")).default;
    const r = await mammoth.extractRawText({ buffer });
    return (r.value ?? "").trim();
  }
  if (["txt", "md"].includes(ext) || lowerMime.startsWith("text/")) {
    return buffer.toString("utf8").trim();
  }
  throw new Error(`unsupported_type: ".${ext}" — supported: .pdf .docx .txt .md`);
}

// Scout-scope guard. Scouts may be:
//   - shared catalog (orgId IS NULL) — any authenticated owner may use
//   - org-scoped (orgId set)         — only members of that org may use
// We return 404 (not 403) on mismatch so a probing client can't enumerate
// scout ids belonging to other orgs.
async function loadScoutForOwner(scoutId: number, owner: string) {
  const [scout] = await db.select().from(recruiterSequencesTable)
    .where(eq(recruiterSequencesTable.id, scoutId)).limit(1);
  if (!scout) return null;
  if (scout.orgId == null) return scout;             // shared catalog
  if (owner.startsWith("guest:")) return null;       // guests can't see org scouts
  const [membership] = await db.select({ id: recruiterOrgMembersTable.id })
    .from(recruiterOrgMembersTable)
    .where(and(
      eq(recruiterOrgMembersTable.orgId, scout.orgId),
      eq(recruiterOrgMembersTable.email, owner),
    )).limit(1);
  return membership ? scout : null;
}

router.post(["/recruiting/scouts/:id/resume", "/recruiting/resumes"], async (req, res) => {
  try {
    const scoutId = req.params.id === undefined ? null : Number(req.params.id);
    if (scoutId !== null && (!Number.isSafeInteger(scoutId) || scoutId < 1))
      return res.status(400).json({ error: "bad_scout_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    await ensureCareerTables();
    const requestedContactId = req.body?.contactId;
    if (requestedContactId !== undefined && (!Number.isSafeInteger(requestedContactId) || requestedContactId < 1))
      return res.status(400).json({ error: "bad_contact_id" });
    const [selectedContact] = requestedContactId === undefined ? [] : await db.select().from(recruitingContactsTable)
      .where(and(eq(recruitingContactsTable.id, requestedContactId), eq(recruitingContactsTable.ownerEmail, owner))).limit(1);
    if (requestedContactId !== undefined && !selectedContact)
      return res.status(404).json({ error: "candidate_not_found" });

    const body = req.body ?? {};
    const filename = typeof body.filename === "string" ? body.filename : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const content = typeof body.content === "string" ? body.content : "";
    if (!filename || !content) return res.status(400).json({ error: "missing_fields", detail: "filename + content (base64) required" });

    const buffer = Buffer.from(content, "base64");
    if (buffer.length > 20 * 1024 * 1024) return res.status(400).json({ error: "file_too_large", detail: "Max 20 MB" });

    const scout = scoutId === null ? null : await loadScoutForOwner(scoutId, owner);
    if (scoutId !== null && !scout) return res.status(404).json({ error: "scout_not_found" });
    const resumeDigest = crypto.createHash("sha256").update(buffer).digest("hex");
    await assertNoDuplicateResume(db, owner, resumeDigest);

    if (!await resumeStorageReady()) {
      return res.status(503).json({
        error: "candidate_history_unavailable",
        detail: "Candidate history storage is unavailable. No file was parsed or saved. An administrator must publish the pending database schema before uploads can continue.",
      });
    }

    // 1. Extract text
    let extracted = "";
    try {
      extracted = await extractResumeText(filename, mimeType, buffer);
    } catch (err: any) {
      const msg = err?.message ?? String(err);
      const code = msg.startsWith("unsupported_type") ? 415 : 422;
      return res.status(code).json({ error: "extraction_failed", detail: msg });
    }
    if (extracted.length < 80) {
      return res.status(422).json({ error: "no_text", detail: `Only ${extracted.length} characters were readable. Upload a complete resume or a clearer document.` });
    }
    const capped = extracted.length > 12000 ? extracted.slice(0, 12000) : extracted;

    // 2. LLM structured extract
    let parsed: ParsedResume = normParsed({});
    const caps = webSearchCapabilities();
    if (caps.geminiGrounded) {
      const prompt = [
        `Extract structured candidate data from the resume below. Return ONLY a JSON object with these exact keys (use null when absent, never invent data):`,
        `{"fullName","firstName","lastName","email","phone","linkedinUrl","location","currentTitle","currentCompany","totalYears","summary","skills":[],"experience":[{"company","title","start","end","bullets":[]}],"education":[{"school","degree","year"}],"certifications":[]}`,
        `- totalYears = integer estimate from earliest job to now`,
        `- summary = 1-2 sentence professional summary in your own words`,
        `- skills = concise technical/professional skill keywords (max 30)`,
        `- experience = reverse-chronological, max 8 roles, max 5 bullets each`,
        ``,
        `RESUME:`,
        capped,
      ].join("\n");
      const r = await geminiText(prompt, {
        systemHint: "You are a resume parser. Output strict JSON only — no prose, no markdown.",
        json: true,
        temperature: 0.1,
        maxOutputTokens: 4096,
      });
      if (r.ok) {
        parsed = normParsed(safeParseJson(r.data.text, {}));
      } else {
        console.warn(`[recruiting] scout-upload LLM parse failed: ${r.error} ${r.detail ?? ""}`);
      }
    }
    // Fallback: at least grab the email + name from a heuristic
    if (!parsed.email) {
      const emailMatch = capped.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      if (emailMatch) parsed.email = emailMatch[0];
    }
    if (!parsed.fullName) {
      const firstLine = capped.split("\n").map((s) => s.trim()).find(Boolean);
      if (firstLine && firstLine.length < 80 && !firstLine.includes("@")) parsed.fullName = firstLine;
    }

    // 3. Fit vs scout
    const tags = scout ? effectiveScoutTags(scout) : [];
    const fit = computeFit(parsed, tags, extracted);

    // 4. Upsert contact (owner + email). recruiting_contacts.fullName is NOT NULL,
    // so we derive a fallback when the LLM/heuristic both missed: prefer email
    // local-part, else the bare filename. We use case-insensitive email match,
    // mirroring the dedup logic in POST /recruiting/contacts.
    //
    // ALWAYS produce a non-null contactId for recruiter-side uploads.
    // recruiting_resumes uses contact_id IS NULL as the discriminator for
    // candidate self-applications (see /me/resume/apply below) so that the
    // partial unique index recruiting_resumes_self_apply_unique can enforce
    // one self-application per (owner, scout). If recruiter uploads were
    // allowed to leave contact_id NULL, they would collide with the
    // self-application invariant. When the resume has no parseable email,
    // we synthesize a placeholder contact (email = NULL, source =
    // "resume_upload_no_email") so the recruiter still gets a pipeline row
    // they can later attach an email to.
    const saved = await db.transaction(async tx => {
    // Serialize identity resolution per owner so simultaneous first uploads
    // cannot create two candidate records for the same parsed email.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-resume:${owner}`},0))`);
    await assertNoDuplicateResume(tx, owner, resumeDigest);
    let contactId: number | null = null;
    if (selectedContact) {
      if (selectedContact.email && parsed.email && selectedContact.email.toLowerCase() !== parsed.email.toLowerCase())
        throw Object.assign(new Error("Resume email does not match the selected candidate."),
          { resumeConflict: "resume_candidate_email_mismatch" });
      contactId = selectedContact.id;
    } else if (parsed.email) {
      const emailLc = parsed.email.toLowerCase();
      const composed = [parsed.firstName, parsed.lastName].filter(Boolean).join(" ").trim();
      const fullNameForInsert =
        parsed.fullName
        || composed
        || parsed.email.split("@")[0]
        || filename.replace(/\.[^.]+$/, "")
        || "Unnamed candidate";
      const existing = await tx.select().from(recruitingContactsTable)
        .where(and(
          eq(recruitingContactsTable.ownerEmail, owner),
          sql`lower(${recruitingContactsTable.email}) = ${emailLc}`,
        ))
        .limit(1);
      if (existing.length > 0) {
        if (scoutId === null) throw Object.assign(new Error(
          "This email already belongs to a saved candidate. Select that candidate to retain a new resume version, then upload again."),
          { resumeConflict: "candidate_confirmation_required" });
        contactId = existing[0].id;
        await tx.update(recruitingContactsTable).set({
          fullName: parsed.fullName ?? existing[0].fullName,
          firstName: parsed.firstName ?? existing[0].firstName,
          lastName: parsed.lastName ?? existing[0].lastName,
          title: parsed.currentTitle ?? existing[0].title,
          companyName: parsed.currentCompany ?? existing[0].companyName,
          phone: parsed.phone ?? existing[0].phone,
          linkedinUrl: parsed.linkedinUrl ?? existing[0].linkedinUrl,
          location: parsed.location ?? existing[0].location,
          enrichmentRaw: {
            ...((existing[0].enrichmentRaw as any) ?? {}),
            resume: { uploadedAt: new Date().toISOString(), skills: parsed.skills, totalYears: parsed.totalYears },
          },
          updatedAt: new Date(),
        }).where(eq(recruitingContactsTable.id, contactId));
      } else {
        const [ins] = await tx.insert(recruitingContactsTable).values({
          ownerEmail: owner,
          email: parsed.email,
          fullName: fullNameForInsert,
          firstName: parsed.firstName,
          lastName: parsed.lastName,
          title: parsed.currentTitle,
          companyName: parsed.currentCompany,
          phone: parsed.phone,
          linkedinUrl: parsed.linkedinUrl,
          location: parsed.location,
          source: "resume_upload",
          enrichmentRaw: { resume: { uploadedAt: new Date().toISOString(), skills: parsed.skills, totalYears: parsed.totalYears } },
        }).returning({ id: recruitingContactsTable.id });
        contactId = ins?.id ?? null;
      }
    } else {
      // No email parseable from resume — synthesize a placeholder contact so
      // contact_id remains non-null for recruiter uploads. Without this, this
      // row would be indistinguishable from a candidate self-application and
      // would collide with the partial unique index on (owner_key, scout_id)
      // WHERE contact_id IS NULL.
      const composed = [parsed.firstName, parsed.lastName].filter(Boolean).join(" ").trim();
      const fullNameForInsert =
        parsed.fullName
        || composed
        || filename.replace(/\.[^.]+$/, "")
        || "Unnamed candidate";
      const [ins] = await tx.insert(recruitingContactsTable).values({
        ownerEmail: owner,
        email: null,
        fullName: fullNameForInsert,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        title: parsed.currentTitle,
        companyName: parsed.currentCompany,
        phone: parsed.phone,
        linkedinUrl: parsed.linkedinUrl,
        location: parsed.location,
        source: "resume_upload_no_email",
        enrichmentRaw: { resume: { uploadedAt: new Date().toISOString(), skills: parsed.skills, totalYears: parsed.totalYears, scoutId } },
      }).returning({ id: recruitingContactsTable.id });
      contactId = ins?.id ?? null;
    }

    // 5. Outbound draft
    const outboundDraft = scout ? await buildOutboundDraft(scout, tags, parsed, fit) : null;

    // 6. Persist (per-scout record).
    const original = await storeResumeOriginal(buffer, mimeType);
    const [row] = await tx.insert(recruitingResumesTable).values({
      ownerKey: owner,
      scoutId,
      contactId,
      filename,
      ...original,
      mimeType: mimeType || null,
      extractedText: capped,
      parsed: parsed as any,
      fitScore: scout ? fit.score : null,
      fitBreakdown: scout ? { matched: fit.matched, missing: fit.missing, extra: fit.extra, baseScore: fit.baseScore, boost: fit.boost, signals: fit.signals } as any : null,
      outboundDraft: outboundDraft as any,
    }).returning();

    return {
      resume: {
        id: row.id,
        scoutId: row.scoutId,
        contactId: row.contactId,
        filename: row.filename,
        fitScore: row.fitScore,
        fitBreakdown: row.fitBreakdown,
        parsed: row.parsed,
        outboundDraft: row.outboundDraft,
        createdAt: row.createdAt,
      },
      contactId,
    };
    });
    return res.json(saved);
  } catch (err: any) {
    if (err?.resumeConflict) return res.status(409).json({ error: err.resumeConflict, detail: err.message });
    console.error("[recruiting] resume upload failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "resume_upload_failed") });
  }
});

// GET /recruiting/scouts/:scoutId/resumes/:resumeId/job-matches
// Re-score one recruiter-uploaded candidate against live first-party postings.
// The job scorer is shared with the public job-board matcher: tags come from
// the job title/description, the candidate haystack uses parsed fields plus
// extracted resume text, and matched/missing tags explain the score. This is
// a read-only shortlist, not an application or an assertion of qualification.
// Results are restricted to this owner's open postings plus approved public
// open postings; jobs from private tenants and closed/unapproved jobs are never
// exposed here.
async function scoreResumeAgainstOpenPostings(
  owner: string,
  resume: { parsed: unknown; extractedText: string | null },
) {
  const openStatuses = ["open", "published"];
  const parsed = enrichParsedForMatching(normParsed(resume.parsed), resume.extractedText);
  type Match = {
    jobId: number; title: string; companyName: string | null; location: string | null;
    status: string; visibility: "owned" | "public"; applyUrl: string | null;
    score: number; matched: string[]; missing: string[];
  };
  const matches: Match[] = [];
  let scannedJobs = 0;
  let beforeId: number | null = null;
  // Keyset pagination scores every currently visible first-party open posting
  // without loading the whole board into memory. Only the best 30 are retained.
  while (true) {
    const jobs = await db.select().from(recruitingJobsTable).where(and(
      inArray(recruitingJobsTable.status, openStatuses),
      or(
        eq(recruitingJobsTable.postedBy, owner),
        eq(recruitingJobsTable.moderationStatus, "approved"),
      ),
      beforeId === null ? undefined : lt(recruitingJobsTable.id, beforeId),
    )).orderBy(desc(recruitingJobsTable.id)).limit(500);
    if (!jobs.length) break;
    scannedJobs += jobs.length;
    for (const job of jobs) {
      const description = [job.description, job.requirements, job.department, job.workType, job.employmentType]
        .filter(Boolean).join("\n");
      const fit = scoreResumeAgainstJob(parsed, job.title, description, resume.extractedText);
      if (!fit.matched.length) continue;
      matches.push({
        jobId: job.id, title: job.title, companyName: job.companyName,
        location: job.location, status: job.status,
        visibility: job.postedBy === owner ? "owned" : "public",
        applyUrl: typeof job.applyUrl === "string" && /^https?:\/\//i.test(job.applyUrl)
          ? job.applyUrl : null,
        score: fit.score, matched: fit.matched, missing: fit.missing,
      });
    }
    matches.sort((a, b) => b.score - a.score || b.matched.length - a.matched.length || a.jobId - b.jobId);
    matches.length = Math.min(matches.length, 30);
    beforeId = jobs[jobs.length - 1].id;
    if (jobs.length < 500) break;
  }
  return { matches, scannedJobs, truncated: false };
}

router.get("/recruiting/scouts/:scoutId/resumes/:resumeId/job-matches", async (req, res) => {
  try {
    const scoutId = Number.parseInt(req.params.scoutId, 10);
    const resumeId = Number.parseInt(req.params.resumeId, 10);
    if (!Number.isFinite(scoutId) || !Number.isFinite(resumeId)) return res.status(400).json({ error: "bad_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const scout = await loadScoutForOwner(scoutId, owner);
    if (!scout) return res.status(404).json({ error: "scout_not_found" });

    const [resume] = await db.select().from(recruitingResumesTable).where(and(
      eq(recruitingResumesTable.id, resumeId),
      eq(recruitingResumesTable.scoutId, scoutId),
      eq(recruitingResumesTable.ownerKey, owner),
    )).limit(1);
    if (!resume) return res.status(404).json({ error: "resume_not_found" });

    return res.json(await scoreResumeAgainstOpenPostings(owner, resume));
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "job_match_failed") });
  }
});

router.get("/recruiting/scouts/:id/resumes", async (req, res) => {
  try {
    const scoutId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(scoutId)) return res.status(400).json({ error: "bad_scout_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    // Load the scout so we can RE-DERIVE fit at read time (mirrors
    // /match-resumes). Stored fitScore/fitBreakdown can be stale — computed
    // under older scout tags or before scoring-engine improvements (e.g. the
    // text-fallback depth boost). Recomputing here keeps the panel honest
    // without a re-upload. This is cheap (no LLM); the outbound DRAFT stays
    // as last persisted and is refreshed only via the regenerate endpoint.
    const scout = await loadScoutForOwner(scoutId, owner);
    const tags = scout ? effectiveScoutTags(scout) : [];
    const rows = await db.select({
      id: recruitingResumesTable.id,
      scoutId: recruitingResumesTable.scoutId,
      contactId: recruitingResumesTable.contactId,
      filename: recruitingResumesTable.filename,
      fitScore: recruitingResumesTable.fitScore,
      fitBreakdown: recruitingResumesTable.fitBreakdown,
      parsed: recruitingResumesTable.parsed,
      extractedText: recruitingResumesTable.extractedText,
      outboundDraft: recruitingResumesTable.outboundDraft,
      createdAt: recruitingResumesTable.createdAt,
    }).from(recruitingResumesTable)
      .where(and(eq(recruitingResumesTable.ownerKey, owner), eq(recruitingResumesTable.scoutId, scoutId)))
      .orderBy(desc(recruitingResumesTable.createdAt))
      .limit(50);
    const resumes = rows.map(({ extractedText, ...rest }) => {
      if (!tags.length) return rest;
      const fit = computeFit(normParsed(rest.parsed), tags, extractedText);
      return {
        ...rest,
        fitScore: fit.score,
        fitBreakdown: {
          matched: fit.matched, missing: fit.missing, extra: fit.extra,
          baseScore: fit.baseScore, boost: fit.boost, signals: fit.signals,
        },
      };
    });
    return res.json({ resumes });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// Regenerate a stored resume's fit + outbound draft. Recomputes fit with the
// current engine (text-fallback depth boost included) and re-runs the Gemini
// draft, then persists both. Used when the upload-time draft failed (transient
// Gemini outage) or the scout's tags changed. Surfaces a live Gemini failure
// to the recruiter via draftGenerated=false rather than silently no-op'ing.
router.post("/recruiting/scouts/:scoutId/resumes/:resumeId/regenerate", async (req, res) => {
  try {
    const scoutId = Number.parseInt(req.params.scoutId, 10);
    const resumeId = Number.parseInt(req.params.resumeId, 10);
    if (!Number.isFinite(scoutId) || !Number.isFinite(resumeId)) return res.status(400).json({ error: "bad_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const scout = await loadScoutForOwner(scoutId, owner);
    if (!scout) return res.status(404).json({ error: "scout_not_found" });
    const [row] = await db.select().from(recruitingResumesTable)
      .where(and(
        eq(recruitingResumesTable.id, resumeId),
        eq(recruitingResumesTable.ownerKey, owner),
        eq(recruitingResumesTable.scoutId, scoutId),
      )).limit(1);
    if (!row) return res.status(404).json({ error: "resume_not_found" });

    const parsed = normParsed(row.parsed);
    const tags = effectiveScoutTags(scout);
    const fit = computeFit(parsed, tags, row.extractedText);
    const fitBreakdown = {
      matched: fit.matched, missing: fit.missing, extra: fit.extra,
      baseScore: fit.baseScore, boost: fit.boost, signals: fit.signals,
    };
    const fresh = await buildOutboundDraft(scout, tags, parsed, fit);
    // Merge so a self-apply candidateInterest flag (set elsewhere) survives a
    // draft regen. Keep the prior draft if Gemini is currently unavailable.
    const mergedDraft = fresh
      ? { ...(row.outboundDraft as any), ...fresh }
      : row.outboundDraft;

    await db.update(recruitingResumesTable).set({
      fitScore: fit.score,
      fitBreakdown: fitBreakdown as any,
      outboundDraft: mergedDraft as any,
    }).where(and(
      eq(recruitingResumesTable.id, resumeId),
      eq(recruitingResumesTable.ownerKey, owner),
      eq(recruitingResumesTable.scoutId, scoutId),
    ));

    return res.json({
      resume: {
        id: row.id,
        scoutId: row.scoutId,
        contactId: row.contactId,
        filename: row.filename,
        fitScore: fit.score,
        fitBreakdown,
        parsed: row.parsed,
        outboundDraft: mergedDraft,
        createdAt: row.createdAt,
      },
      draftGenerated: !!fresh,
    });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "regenerate_failed") });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Resume Vault — unified search across EVERY stored resume.
//
//  Recruiter scenario: a candidate says "I already sent you my resume." Rather
//  than hunting scout-by-scout, the vault searches all three resume surfaces
//  this owner has — per-scout candidate uploads (recruiting_resumes), the
//  operator's own primary resume (recruiting_user_resumes), and candidate
//  job-board applications (recruiting_job_applications) — by name, email,
//  phone, skills, filename, company, job title, and full extracted text, in
//  one round trip. An empty q returns the most recent so the page doubles as a
//  browse-all view. Strictly owner-scoped (never leaks across tenants),
//  read-only (no LLM, no writes). Searches the text/JSON we already persist —
//  Original binaries for new uploads live in private storage; this endpoint
//  searches only retained parsed/text fields.
// ─────────────────────────────────────────────────────────────────────────────
function vaultParsedBits(parsed: any, skillKeyword = ""): { name: string | null; email: string | null; phone: string | null; skills: string[] } {
  const p = parsed && typeof parsed === "object" ? parsed : {};
  const skills = Array.isArray(p.skills)
    ? p.skills.filter((s: any) => typeof s === "string" && s.trim())
    : [];
  if (skillKeyword) skills.sort((a: string, b: string) =>
    Number(b.toLowerCase().includes(skillKeyword.toLowerCase()))
    - Number(a.toLowerCase().includes(skillKeyword.toLowerCase())));
  return {
    name: typeof p.fullName === "string" ? p.fullName : null,
    email: typeof p.email === "string" ? p.email : null,
    phone: typeof p.phone === "string" ? p.phone : null,
    skills: skills.slice(0, 12),
  };
}

// A short excerpt of the extracted text centered on the first match, so the
// recruiter sees WHY a resume matched (e.g. the line mentioning "SCWE") without
// opening it. Returns null when q is empty or doesn't appear in the body.
function vaultSnippet(text: string | null | undefined, q: string): string | null {
  if (!text || !q) return null;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return null;
  const start = Math.max(0, i - 60);
  const end = Math.min(text.length, i + q.length + 60);
  const core = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${core}${end < text.length ? "…" : ""}`;
}

router.get("/recruiting/vault/search", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    await cleanVaultOriginals(owner);
    const q = String(req.query.q ?? "").trim().slice(0, 120);
    const has = q.length > 0;
    const skillsOnly = has && String(req.query.skillsOnly ?? "").toLowerCase() === "true";
    // Escape LIKE wildcards so a literal % or _ in the query doesn't widen it.
    const pat = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    // Match only the persisted parsed.skills JSONB array. Applications do not
    // have parsed skills and therefore are deliberately excluded in this mode.
    const parsedSkillMatch = (parsed: any) => sql`EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(${parsed}->'skills') = 'array'
          THEN ${parsed}->'skills' ELSE '[]'::jsonb END
      ) AS vault_skill(value)
      WHERE value ILIKE ${pat}
    )`;

    // 1. Per-scout candidate uploads — joined to the scout for a context label.
    const scoutWhere = has
      ? and(eq(recruitingResumesTable.ownerKey, owner), skillsOnly
        ? parsedSkillMatch(recruitingResumesTable.parsed)
        : or(
            ilike(recruitingResumesTable.filename, pat),
            ilike(recruitingResumesTable.extractedText, pat),
            sql`${recruitingResumesTable.parsed}::text ILIKE ${pat}`,
            vaultAnnotationMatch(owner,"scout",recruitingResumesTable.id,pat),
          ))
      : eq(recruitingResumesTable.ownerKey, owner);
    const scoutRowsP = db.select({
      id: recruitingResumesTable.id,
      scoutId: recruitingResumesTable.scoutId,
      contactId: recruitingResumesTable.contactId,
      filename: recruitingResumesTable.filename,
      parsed: recruitingResumesTable.parsed,
      extractedText: recruitingResumesTable.extractedText,
      fitScore: recruitingResumesTable.fitScore,
      isSelfApply: recruitingResumesTable.isSelfApply,
      createdAt: recruitingResumesTable.createdAt,
      scoutName: recruiterSequencesTable.name,
    }).from(recruitingResumesTable)
      .leftJoin(recruiterSequencesTable, eq(recruitingResumesTable.scoutId, recruiterSequencesTable.id))
      .where(scoutWhere)
      .orderBy(desc(recruitingResumesTable.createdAt))
      .limit(50);

    // 2. Candidate job-board applications (no extracted text persisted here).
    const appWhere = skillsOnly
      ? and(eq(recruitingJobApplicationsTable.ownerKey, owner), sql`false`)
      : has
        ? and(eq(recruitingJobApplicationsTable.ownerKey, owner), or(
            ilike(recruitingJobApplicationsTable.candidateName, pat),
            ilike(recruitingJobApplicationsTable.candidateEmail, pat),
            ilike(recruitingJobApplicationsTable.resumeFilename, pat),
            ilike(recruitingJobApplicationsTable.jobTitle, pat),
            ilike(recruitingJobApplicationsTable.companyName, pat),
            vaultAnnotationMatch(owner,"application",recruitingJobApplicationsTable.id,pat),
          ))
        : eq(recruitingJobApplicationsTable.ownerKey, owner);
    const appRowsP = db.select().from(recruitingJobApplicationsTable)
      .where(and(appWhere,vaultDocumentVisible(owner,"application",recruitingJobApplicationsTable.id)))
      .orderBy(desc(recruitingJobApplicationsTable.createdAt))
      .limit(50);

    // 3. Operator's own primary resume (one row per owner).
    const primWhere = has
      ? and(eq(recruitingUserResumesTable.ownerKey, owner), skillsOnly
        ? parsedSkillMatch(recruitingUserResumesTable.parsed)
        : or(
            ilike(recruitingUserResumesTable.filename, pat),
            ilike(recruitingUserResumesTable.extractedText, pat),
            sql`${recruitingUserResumesTable.parsed}::text ILIKE ${pat}`,
            vaultAnnotationMatch(owner,"primary",sql`'me'`,pat),
          ))
      : eq(recruitingUserResumesTable.ownerKey, owner);
    const primRowsP = db.select().from(recruitingUserResumesTable).where(primWhere).limit(1);

    // Run all three source queries concurrently — they're independent.
    const [scoutRows, appRows, primRows] = await Promise.all([scoutRowsP, appRowsP, primRowsP]);
    const pipelineByContact = await getCandidatePipeline(owner, scoutRows.flatMap((row) =>
      !row.isSelfApply && row.contactId != null ? [row.contactId] : []));

    const results: any[] = [];
    for (const r of scoutRows) {
      const bits = vaultParsedBits(r.parsed, skillsOnly ? q : "");
      results.push({
        key: `scout:${r.id}`,
        source: "scout",
        id: r.id,
        candidateName: bits.name,
        email: bits.email,
        phone: bits.phone,
        filename: r.filename,
        skills: bits.skills,
        context: r.scoutName
          ? `${r.isSelfApply ? "Applied to" : "Candidate for"} ${r.scoutName}`
          : "Candidate upload",
        scoutId: r.scoutId,
        isSelfApply: r.isSelfApply,
        contactId: r.isSelfApply ? null : r.contactId,
        pipeline: r.isSelfApply || r.contactId == null ? [] : pipelineByContact.get(r.contactId) ?? [],
        fitScore: r.fitScore,
        createdAt: r.createdAt,
        snippet: vaultSnippet(r.extractedText, q),
      });
    }
    for (const a of appRows) {
      results.push({
        key: `application:${a.id}`,
        source: "application",
        id: a.id,
        candidateName: a.candidateName,
        email: a.candidateEmail,
        phone: null,
        filename: a.resumeFilename,
        skills: [],
        context: `Applied: ${a.jobTitle}${a.companyName ? ` @ ${a.companyName}` : ""}`,
        scoutId: null,
        fitScore: a.fitScore,
        createdAt: a.createdAt,
        snippet: null,
      });
    }
    for (const u of primRows) {
      const bits = vaultParsedBits(u.parsed, skillsOnly ? q : "");
      results.push({
        key: "primary:me",
        source: "primary",
        id: "me",
        candidateName: bits.name,
        email: bits.email,
        phone: bits.phone,
        filename: u.filename,
        skills: bits.skills,
        context: "Your primary resume",
        scoutId: null,
        fitScore: null,
        createdAt: u.createdAt,
        snippet: vaultSnippet(u.extractedText, q),
      });
    }
    // Most-recent first across all sources, then cap the merged set.
    const annotations=await vaultAnnotations(owner,results.map(r=>`${r.source}:${r.id}`));
    const visible=results.map(r=>applyVaultAnnotation(r,annotations)).filter(Boolean);
    visible.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ query: q, total: visible.length, results: visible.slice(0, 80) });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "vault_search_failed") });
  }
});

// Full detail for one vault entry. `source` selects the table; `id` is the
// numeric resume/application id (or "me" for the primary resume). Owner-scoped.
router.get("/recruiting/vault/resume/:source/:id", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const source = req.params.source;
    const annotations=await vaultAnnotations(owner,[`${source}:${req.params.id}`]);
    const annotation=annotations.find(a=>a.source === source && a.source_id === req.params.id);
    if (annotation?.deleted_at) return res.status(404).json({error:"not_found"});

    if (source === "scout") {
      if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "bad_id" });
      const id = Number.parseInt(req.params.id, 10);
      const [row] = await db.select({
        id: recruitingResumesTable.id,
        scoutId: recruitingResumesTable.scoutId,
        filename: recruitingResumesTable.filename,
        mimeType: recruitingResumesTable.mimeType,
        parsed: recruitingResumesTable.parsed,
        extractedText: recruitingResumesTable.extractedText,
        fitScore: recruitingResumesTable.fitScore,
        fitBreakdown: recruitingResumesTable.fitBreakdown,
        isSelfApply: recruitingResumesTable.isSelfApply,
        createdAt: recruitingResumesTable.createdAt,
        scoutName: recruiterSequencesTable.name,
        scoutRole: recruiterSequencesTable.roleTitle,
      }).from(recruitingResumesTable)
        .leftJoin(recruiterSequencesTable, eq(recruitingResumesTable.scoutId, recruiterSequencesTable.id))
        .where(and(eq(recruitingResumesTable.id, id), eq(recruitingResumesTable.ownerKey, owner)))
        .limit(1);
      if (!row) return res.status(404).json({ error: "not_found" });
      return res.json({ record: {
        source, id: row.id, filename: annotation?.filename ?? row.filename, vaultNotes:annotation?.notes ?? "", mimeType: row.mimeType,
        parsed: row.parsed, extractedText: row.extractedText,
        fitScore: row.fitScore, fitBreakdown: row.fitBreakdown,
        scoutId: row.scoutId, scoutName: row.scoutName, scoutRole: row.scoutRole,
        context: row.scoutName
          ? `${row.isSelfApply ? "Applied to" : "Candidate for"} ${row.scoutName}`
          : "Candidate upload",
        createdAt: row.createdAt,
      } });
    }

    if (source === "primary") {
      // The primary resume is unique per owner; the id segment is a fixed "me"
      // sentinel (see client). Reject anything else so the contract is exact.
      if (req.params.id !== "me") return res.status(400).json({ error: "bad_id" });
      const [row] = await db.select().from(recruitingUserResumesTable)
        .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
      if (!row) return res.status(404).json({ error: "not_found" });
      return res.json({ record: {
        source, id: "me", filename: annotation?.filename ?? row.filename, vaultNotes:annotation?.notes ?? "", mimeType: row.mimeType,
        parsed: row.parsed, extractedText: row.extractedText,
        fitScore: null, fitBreakdown: null, scoutId: null,
        context: "Your primary resume", createdAt: row.createdAt,
      } });
    }

    if (source === "application") {
      if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "bad_id" });
      const id = Number.parseInt(req.params.id, 10);
      const [row] = await db.select().from(recruitingJobApplicationsTable)
        .where(and(eq(recruitingJobApplicationsTable.id, id), eq(recruitingJobApplicationsTable.ownerKey, owner)))
        .limit(1);
      if (!row) return res.status(404).json({ error: "not_found" });
      const retainedResume = readApplicationResume(row.resumeSnapshot);
      return res.json({ record: {
        source, id: row.id, filename: annotation?.filename ?? retainedResume?.filename ?? row.resumeFilename,
        vaultNotes:annotation?.notes ?? "", mimeType: null,
        parsed: retainedResume?.parsed ?? null, extractedText: retainedResume?.extractedText ?? null,
        resumeRetainedAt: retainedResume?.retainedAt ?? null,
        hasRetainedResume: row.resumeSnapshot != null,
        fitScore: row.fitScore, fitBreakdown: null,
        scoutId: null,
        context: `Applied: ${row.jobTitle}${row.companyName ? ` @ ${row.companyName}` : ""}`,
        candidateName: row.candidateName, email: row.candidateEmail,
        applyUrl: row.applyUrl, jobTitle: row.jobTitle, companyName: row.companyName,
        notes: row.notes, status: row.status, createdAt: row.createdAt,
      } });
    }

    return res.status(400).json({ error: "bad_source" });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "vault_fetch_failed") });
  }
});

// Match the resume represented by one owner-scoped Vault entry against the
// same owned-open + approved-public posting set used by the recruiter resume
// detail. Application matching uses only explicitly retained, hash-verified
// candidate evidence; never silently substitute the account primary resume.
router.get("/recruiting/vault/resume/:source/:id/job-matches", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    const { source, id: rawId } = req.params;
    const annotation=(await vaultAnnotations(owner,[`${source}:${rawId}`])).find(a=>a.source === source && a.source_id === rawId);
    if (annotation?.deleted_at) return res.status(404).json({error:"not_found"});
    if (!["scout", "primary", "application"].includes(source)) {
      return res.status(400).json({ error: "bad_source" });
    }
    if (source === "primary") {
      if (rawId !== "me") return res.status(400).json({ error: "bad_id" });
    } else if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(Number(rawId))) {
      return res.status(400).json({ error: "bad_id" });
    }

    if (source === "scout") {
      const id = Number(rawId);
      const [resume] = await db.select({
        parsed: recruitingResumesTable.parsed,
        extractedText: recruitingResumesTable.extractedText,
      }).from(recruitingResumesTable).where(and(
        eq(recruitingResumesTable.id, id),
        eq(recruitingResumesTable.ownerKey, owner),
      )).limit(1);
      if (!resume) return res.status(404).json({ error: "not_found" });
      return res.json({ available: true, ...(await scoreResumeAgainstOpenPostings(owner, resume)) });
    }

    if (source === "primary") {
      const [resume] = await db.select({
        parsed: recruitingUserResumesTable.parsed,
        extractedText: recruitingUserResumesTable.extractedText,
      }).from(recruitingUserResumesTable)
        .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
      if (!resume) return res.status(404).json({ error: "not_found" });
      return res.json({ available: true, ...(await scoreResumeAgainstOpenPostings(owner, resume)) });
    }

    const id = Number(rawId);
    const [application] = await db.select({
      id: recruitingJobApplicationsTable.id,
      resumeSnapshot: recruitingJobApplicationsTable.resumeSnapshot,
    })
      .from(recruitingJobApplicationsTable).where(and(
        eq(recruitingJobApplicationsTable.id, id),
        eq(recruitingJobApplicationsTable.ownerKey, owner),
      )).limit(1);
    if (!application) return res.status(404).json({ error: "not_found" });
    const retainedResume = readApplicationResume(application.resumeSnapshot);
    if (retainedResume) {
      return res.json({ available: true, ...(await scoreResumeAgainstOpenPostings(owner, retainedResume)) });
    }
    return res.json({
      available: false,
      unavailableReason: "No verified resume copy is retained for this application. Select the candidate's document below to enable matching; your current primary resume is never substituted automatically.",
      matches: [],
      scannedJobs: 0,
      truncated: false,
    });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "vault_job_match_failed") });
  }
});

// Explicitly attach parsed evidence from a document the same owner can access.
// Retention requires permission and matching candidate identity. Later source
// uploads cannot change the snapshot used for this application.
router.post("/recruiting/vault/resume/application/:id/document", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) return res.status(400).json({ error: "bad_id" });
    const { source, resumeId, consent } = req.body ?? {};
    if (consent !== true) return res.status(400).json({ error: "resume_retention_permission_required" });
    if (source !== "scout" && source !== "primary") return res.status(400).json({ error: "bad_source" });
    if ((source === "primary" && resumeId !== "me")
      || (source === "scout" && (!["string", "number"].includes(typeof resumeId)
        || !/^[1-9]\d*$/.test(String(resumeId)) || !Number.isSafeInteger(Number(resumeId))))) {
      return res.status(400).json({ error: "bad_resume_id" });
    }
    const [application] = await db.select().from(recruitingJobApplicationsTable).where(and(
      eq(recruitingJobApplicationsTable.id, id), eq(recruitingJobApplicationsTable.ownerKey, owner),
    )).limit(1);
    if (!application) return res.status(404).json({ error: "not_found" });
    const [resume] = source === "primary"
      ? await db.select().from(recruitingUserResumesTable)
          .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1)
      : await db.select().from(recruitingResumesTable).where(and(
          eq(recruitingResumesTable.id, Number(resumeId)), eq(recruitingResumesTable.ownerKey, owner),
        )).limit(1);
    if (!resume) return res.status(404).json({ error: "resume_not_found" });
    const snapshot = retainApplicationResume(application, resume, { type: source, id: String(resumeId) });
    const retained = await db.update(recruitingJobApplicationsTable).set({ resumeSnapshot: snapshot }).where(and(
      eq(recruitingJobApplicationsTable.id, id), eq(recruitingJobApplicationsTable.ownerKey, owner),
    )).returning({ id: recruitingJobApplicationsTable.id });
    if (!retained.length) return res.status(404).json({ error: "not_found" });
    await ensureCareerTables();
    await db.execute(sql`DELETE FROM recruiting_vault_metadata WHERE owner_key=${owner}
      AND source='application' AND source_id=${String(id)} AND deleted_at IS NOT NULL`);
    return res.json({ retainedAt: snapshot.retainedAt, filename: snapshot.filename });
  } catch (err: any) {
    if (err?.message === "candidate_identity_mismatch" || err?.message === "resume_not_parsed") {
      return res.status(409).json({ error: err.message });
    }
    return res.status(500).json({ error: "application_resume_retention_failed" });
  }
});

router.delete("/recruiting/vault/resume/application/:id/document", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const id = Number(req.params.id);
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) return res.status(400).json({ error: "bad_id" });
    const removed = await db.update(recruitingJobApplicationsTable).set({ resumeSnapshot: null }).where(and(
      eq(recruitingJobApplicationsTable.id, id), eq(recruitingJobApplicationsTable.ownerKey, owner),
    )).returning({ id: recruitingJobApplicationsTable.id });
    if (!removed.length) return res.status(404).json({ error: "not_found" });
    return res.json({ removed: true });
  } catch {
    return res.status(500).json({ error: "application_resume_removal_failed" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Per-user PRIMARY resume — persistent across scouts.
//
//  Distinct from /recruiting/scouts/:id/resume (which is per-scout candidate
//  upload). The primary resume lives on the user's account (ownerKey PK) so
//  the operator can upload once and apply it to any scout to see fit/draft
//  outreach. Recruiter-uploaded candidate resumes stay in their per-scout
//  records and never replace the operator's own account resume.
// ─────────────────────────────────────────────────────────────────────────────

// Shared parse-and-extract helper. Returns { extracted (capped), parsed }.
// Throws a tagged Error on extraction failure; caller maps to status code.
async function extractAndParseResume(
  filename: string,
  mimeType: string,
  buffer: Buffer,
): Promise<{ extracted: string; parsed: ParsedResume }> {
  const extracted = await extractResumeText(filename, mimeType, buffer);
  if (extracted.length < 80) {
    const e: any = new Error(`no_text: only ${extracted.length} characters were readable. Upload a complete resume or a clearer document.`);
    e.code = "no_text";
    throw e;
  }
  const capped = extracted.length > 12000 ? extracted.slice(0, 12000) : extracted;

  let parsed: ParsedResume = normParsed({});
  const caps = webSearchCapabilities();
  if (caps.geminiGrounded) {
    const prompt = [
      `Extract structured candidate data from the resume below. Return ONLY a JSON object with these exact keys (use null when absent, never invent data):`,
      `{"fullName","firstName","lastName","email","phone","linkedinUrl","location","currentTitle","currentCompany","totalYears","summary","skills":[],"experience":[{"company","title","start","end","bullets":[]}],"education":[{"school","degree","year"}],"certifications":[]}`,
      `- totalYears = integer estimate from earliest job to now`,
      `- summary = 1-2 sentence professional summary in your own words`,
      `- skills = concise technical/professional skill keywords (max 30)`,
      `- experience = reverse-chronological, max 8 roles, max 5 bullets each`,
      ``,
      `RESUME:`,
      capped,
    ].join("\n");
    const r = await geminiText(prompt, {
      systemHint: "You are a resume parser. Output strict JSON only — no prose, no markdown.",
      json: true,
      temperature: 0.1,
      maxOutputTokens: 4096,
    });
    if (r.ok) {
      parsed = normParsed(safeParseJson(r.data.text, {}));
    } else {
      console.warn(`[recruiting] resume LLM parse failed: ${r.error} ${r.detail ?? ""}`);
    }
  }
  if (!parsed.email) {
    const emailMatch = capped.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    if (emailMatch) parsed.email = emailMatch[0];
  }
  if (!parsed.fullName) {
    const firstLine = capped.split("\n").map((s) => s.trim()).find(Boolean);
    if (firstLine && firstLine.length < 80 && !firstLine.includes("@")) parsed.fullName = firstLine;
  }
  // Heal markdown / decoration noise that bleeds into the first non-blank
  // line ("# Marcus T. Halloran", "**John Smith**", "==John==", etc.) —
  // without this, scoring downstream uses the literal "# Marcus..." which
  // matches nothing and the candidate sees a broken-looking name in the UI.
  if (parsed.fullName) {
    parsed.fullName = parsed.fullName
      .replace(/^[#*_=>\-\s]+/, "")
      .replace(/[*_=]+$/, "")
      .trim() || null;
  }
  // Empty-parse fallback — the LLM occasionally returns near-empty JSON
  // (no skills, no experience), which made computeFit produce 0% against
  // every scout (the "Travis-Taylor 0%" bug). When both signal lists are
  // empty, derive a skill set from the raw extracted text using the
  // CURATED, vocabulary-bound extractor (deriveSkillsFromText) — NOT the
  // generic extractTags tokenizer, which dumped names/employers/city names
  // and arbitrary nouns as "skills". This guarantees the haystack has real
  // skill terms to match against and never surfaces random words to the
  // candidate. If the resume contains no recognized skills, we leave skills
  // empty (the honest answer for an out-of-domain resume).
  if (parsed.skills.length === 0 && parsed.experience.length === 0) {
    const derived = deriveSkillsFromText(capped, 30);
    if (derived.length > 0) {
      parsed.skills = derived;
      console.warn(`[recruiting] resume LLM parse returned no skills/experience; derived ${derived.length} curated skills from text fallback.`);
    }
  }
  return { extracted: capped, parsed };
}

// POST /recruiting/me/resume — upload, extract, parse, persist as the
// signed-in user's primary resume. Replaces any previous primary.
router.post("/recruiting/me/resume", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    const body = req.body ?? {};
    const filename = typeof body.filename === "string" ? body.filename : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const content  = typeof body.content  === "string" ? body.content  : "";
    if (!filename || !content) return res.status(400).json({ error: "missing_fields", detail: "filename + content (base64) required" });

    const buffer = Buffer.from(content, "base64");
    // Cap server-side at 20 MB to match the UI cap (Scouts.tsx + Match.tsx).
    // Previously 50 MB, which let a tampered client ship >2× the UI limit
    // straight to the parser — the LLM resume parse is the costly step,
    // so tightening here protects spend without breaking real visitors.
    if (buffer.length > 20 * 1024 * 1024) return res.status(400).json({ error: "file_too_large", detail: "Max 20 MB" });
    await ensureCareerTables();
    const resumeDigest = crypto.createHash("sha256").update(buffer).digest("hex");
    await assertNoDuplicateResume(db, owner, resumeDigest);

    let extracted: string;
    let parsed: ParsedResume;
    try {
      const out = await extractAndParseResume(filename, mimeType, buffer);
      extracted = out.extracted; parsed = out.parsed;
    } catch (err: any) {
      const msg = err?.message ?? String(err);
      const code = err?.code === "no_text" ? 422 : msg.startsWith("unsupported_type") ? 415 : 422;
      return res.status(code).json({ error: "extraction_failed", detail: msg });
    }

    const versionId = await savePersonalResume(owner, {
      filename, mimeType, sizeBytes: buffer.length, extractedText: extracted, parsed,
    }, () => storeResumeOriginal(buffer, mimeType), resumeDigest);

    const [row] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    return res.json({
      resume: row ? {
        versionId,
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        parsed: row.parsed,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      } : null,
    });
  } catch (err: any) {
    if (err?.resumeConflict) return res.status(409).json({ error: err.resumeConflict, detail: err.message });
    console.error("[recruiting] /me/resume upload failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "resume_upload_failed") });
  }
});

// GET /recruiting/me/resume — return the user's primary resume (sans raw text).
router.get("/recruiting/me/resume", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const [row] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!row) return res.json({ resume: null });
    return res.json({
      resume: {
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        parsed: row.parsed,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "fetch_failed") });
  }
});

// DELETE /recruiting/me/resume — clear the user's primary resume.
router.delete("/recruiting/me/resume", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    await clearPersonalPrimary(owner);
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ error: safeErrorMessage(err, "delete_failed") });
  }
});

// POST /recruiting/me/resume/apply/:scoutId — score the user's stored primary
// resume against a target scout. Computes fit + outbound draft using the
// already-parsed resume JSON (no re-upload, no re-LLM-parse). Persists into
// recruiting_resumes so the result shows up in the scout's existing
// ResumeIntelCard alongside any candidate uploads.
router.post("/recruiting/me/resume/apply/:scoutId", async (req, res) => {
  try {
    const scoutId = Number.parseInt(req.params.scoutId, 10);
    if (!Number.isFinite(scoutId)) return res.status(400).json({ error: "bad_scout_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    const scout = await loadScoutForOwner(scoutId, owner);
    if (!scout) return res.status(404).json({ error: "scout_not_found" });

    const [stored] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!stored) return res.status(404).json({ error: "no_primary_resume", detail: "Upload your resume first." });

    const parsed = enrichParsedForMatching(normParsed(stored.parsed), stored.extractedText);
    const tags = effectiveScoutTags(scout);
    const fit = computeFit(parsed, tags, stored.extractedText);

    // "Quick-qualify" interest flag — the candidate can fast-track themselves
    // without typing a cover letter. We persist it on outboundDraft (jsonb,
    // no migration needed) so the recruiter UI can surface a "HIGH INTEREST"
    // banner on the per-scout intel card. Honest urgency: no fabricated
    // queue position, just an explicit signal from the candidate.
    const interested = req.body?.interested === true;

    // Outbound draft (same shape as per-scout upload).
    let outboundDraft: { email?: { subject: string; body: string }; callOpener?: string } | null = null;
    const caps = webSearchCapabilities();
    if (caps.geminiGrounded) {
      const matchedStr = fit.matched.length ? fit.matched.join(", ") : "(no direct keyword matches)";
      const missingStr = fit.missing.length ? fit.missing.join(", ") : "(none)";
      const draftPrompt = [
        `Draft outbound recruiting outreach for the candidate below for the role "${scout.roleTitle ?? scout.name}".`,
        `Return ONLY a JSON object: {"email":{"subject":"...","body":"..."},"callOpener":"..."}.`,
        `Tone: warm, specific, executive-recruiter style. No emojis. Reference 1-2 concrete experience bullets. Acknowledge fit honestly.`,
        `Email body 90-140 words, 2-3 short paragraphs. Subject ≤60 chars. callOpener = a 2-sentence phone opener (≤45 words).`,
        ``,
        `ROLE: ${scout.roleTitle ?? scout.name}`,
        `MUST-HAVE TAGS: ${tags.join(", ") || "(none specified)"}`,
        `MATCHED: ${matchedStr}`,
        `GAPS: ${missingStr}`,
        ``,
        `CANDIDATE:`,
        `Name: ${parsed.fullName ?? "(unknown)"}`,
        `Current: ${parsed.currentTitle ?? "?"} @ ${parsed.currentCompany ?? "?"}`,
        `Years: ${parsed.totalYears ?? "?"}`,
        `Summary: ${parsed.summary ?? "(none)"}`,
        `Top skills: ${parsed.skills.slice(0, 12).join(", ")}`,
        `Recent role bullets: ${parsed.experience[0]?.bullets?.slice(0, 3).join(" | ") ?? "(none)"}`,
      ].join("\n");
      const r = await geminiText(draftPrompt, {
        systemHint: "You are an executive recruiter writing outbound. Output strict JSON only.",
        json: true,
        temperature: 0.5,
        maxOutputTokens: 1500,
      });
      if (r.ok) {
        const draft = safeParseJson<any>(r.data.text, {});
        const emailObj = draft?.email && typeof draft.email === "object"
          ? { subject: String(draft.email.subject ?? "").slice(0, 200), body: String(draft.email.body ?? "").slice(0, 4000) }
          : undefined;
        const callOpener = typeof draft?.callOpener === "string" ? draft.callOpener.slice(0, 600) : undefined;
        if (emailObj || callOpener) outboundDraft = { email: emailObj, callOpener };
      }
    }
    if (interested) {
      outboundDraft = {
        ...(outboundDraft ?? {}),
        candidateInterest: { fastTrack: true, at: new Date().toISOString() },
      } as any;
    }

    // Idempotency + race-safety (architect rounds 1-3). Approach:
    //   (1) Discriminator: is_self_apply=TRUE marks rows written by this
    //       route. Recruiter-side /scouts/:id/resume writes is_self_apply=
    //       FALSE (the column default), so its multi-candidate uploads per
    //       scout cannot collide with the self-application invariant.
    //   (2) DB invariant: a partial unique index on (owner_key, scout_id)
    //       WHERE is_self_apply enforces exactly one self-apply per
    //       (owner, scout). See createIndexes.ts.
    //   (3) Cheap contention serializer: a transaction-scoped
    //       pg_advisory_xact_lock(hashtext(owner), scoutId) so parallel
    //       first-applies don't have to race at the index level. Both
    //       layers are present for defense-in-depth — if either is removed
    //       the other still keeps the invariant.
    //   (4) NEVER-DEMOTE: prior candidateInterest.fastTrack is preserved
    //       across update when this call has interested=false, so an
    //       un-checked re-apply cannot silently clear a fast-track flag.
    const { row, alreadyApplied } = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${owner}), ${scoutId}::int)`);

      const [prev] = await tx.select({
        id: recruitingResumesTable.id,
        outboundDraft: recruitingResumesTable.outboundDraft,
      })
        .from(recruitingResumesTable)
        .where(and(
          eq(recruitingResumesTable.ownerKey, owner),
          eq(recruitingResumesTable.scoutId, scoutId),
          eq(recruitingResumesTable.isSelfApply, true),
        ))
        .orderBy(desc(recruitingResumesTable.createdAt))
        .limit(1);

      let finalDraft = outboundDraft;
      if (prev && !interested) {
        const prior = (prev.outboundDraft as any)?.candidateInterest;
        if (prior && prior.fastTrack) {
          finalDraft = { ...(finalDraft ?? {}), candidateInterest: prior } as any;
        }
      }

      if (prev) {
        const [updated] = await tx.update(recruitingResumesTable)
          .set({
            filename: stored.filename,
            mimeType: stored.mimeType,
            extractedText: stored.extractedText,
            parsed: parsed as any,
            fitScore: fit.score,
            fitBreakdown: { matched: fit.matched, missing: fit.missing, extra: fit.extra, baseScore: fit.baseScore, boost: fit.boost, signals: fit.signals } as any,
            outboundDraft: finalDraft as any,
            updatedAt: new Date(),
          })
          .where(eq(recruitingResumesTable.id, prev.id))
          .returning();
        return { row: updated, alreadyApplied: true };
      }

      const [inserted] = await tx.insert(recruitingResumesTable).values({
        ownerKey: owner,
        scoutId,
        contactId: null,
        isSelfApply: true,
        filename: stored.filename,
        mimeType: stored.mimeType,
        extractedText: stored.extractedText,
        parsed: parsed as any,
        fitScore: fit.score,
        fitBreakdown: { matched: fit.matched, missing: fit.missing, extra: fit.extra, baseScore: fit.baseScore, boost: fit.boost, signals: fit.signals } as any,
        outboundDraft: finalDraft as any,
      }).returning();
      return { row: inserted, alreadyApplied: false };
    });

    return res.json({
      alreadyApplied,
      resume: {
        id: row.id,
        scoutId: row.scoutId,
        contactId: row.contactId,
        filename: row.filename,
        fitScore: row.fitScore,
        fitBreakdown: row.fitBreakdown,
        parsed: row.parsed,
        outboundDraft: row.outboundDraft,
        createdAt: row.createdAt,
      },
    });
  } catch (err: any) {
    console.error("[recruiting] /me/resume/apply failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "apply_failed") });
  }
});

// POST /recruiting/me/resume/match-scouts — rank every scout the caller can
// see against the caller's stored primary resume. This is the bidirectional
// counterpart to /scouts/:id/resume (which scores ONE resume against ONE
// scout from the recruiter's side). Same symmetric scoring function
// (computeFit), no LLM, no DB writes — pure read + math so it's safe to
// call repeatedly during a demo.
//
// Visibility rules mirror loadScoutForOwner:
//   - shared catalog scouts (orgId IS NULL) are visible to everyone
//   - org scouts are visible only to members of that org
//   - guests see only shared scouts
//
// Response is sorted by score desc, then tie-broken by # matched tags so
// a scout with 3/4 matched outranks one with 1/1 matched at the same %.
router.post("/recruiting/me/resume/match-scouts", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    const [stored] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!stored) return res.status(404).json({ error: "no_primary_resume", detail: "Upload your resume first via POST /recruiting/me/resume." });

    const parsed = enrichParsedForMatching(normParsed(stored.parsed), stored.extractedText);

    // Visible scouts: shared catalog + (if authenticated) any org scouts the
    // owner is a member of. Guests get shared only.
    // Hard cap at 2000 — if a single tenant ever exceeds that we should
    // page rather than silently truncate the ranking (architect-flagged).
    const SCOUT_SCAN_CAP = 2000;
    const allScouts = await db.select().from(recruiterSequencesTable)
      .orderBy(desc(recruiterSequencesTable.updatedAt))
      .limit(SCOUT_SCAN_CAP);
    const truncated = allScouts.length === SCOUT_SCAN_CAP;

    let visibleOrgIds = new Set<number>();
    if (!owner.startsWith("guest:")) {
      const memberships = await db.select({ orgId: recruiterOrgMembersTable.orgId })
        .from(recruiterOrgMembersTable)
        .where(eq(recruiterOrgMembersTable.email, owner));
      visibleOrgIds = new Set(memberships.map((m) => m.orgId));
    }

    const visible = allScouts.filter((s) => s.orgId == null || visibleOrgIds.has(s.orgId));

    const matches = visible.map((scout) => {
      const tags = effectiveScoutTags(scout);
      const fit = computeFit(parsed, tags, stored.extractedText);
      return {
        scoutId: scout.id,
        name: scout.name,
        roleTitle: (scout as any).roleTitle ?? null,
        status: (scout as any).status ?? null,
        orgId: scout.orgId,
        tags,
        fit,
      };
    });

    matches.sort((a, b) => {
      // Primary: boosted score (recruiter priority — seasoned candidates rise).
      if (b.fit.score !== a.fit.score) return b.fit.score - a.fit.score;
      // Tiebreaker: prefer stronger raw keyword overlap so a 50%-base candidate
      // outranks a 30%-base+20-boost candidate when both land at 50%.
      const aBase = a.fit.baseScore ?? a.fit.score;
      const bBase = b.fit.baseScore ?? b.fit.score;
      if (bBase !== aBase) return bBase - aBase;
      return b.fit.matched.length - a.fit.matched.length;
    });

    return res.json({
      candidate: {
        fullName: parsed.fullName ?? null,
        currentTitle: parsed.currentTitle ?? null,
        currentCompany: parsed.currentCompany ?? null,
        totalYears: parsed.totalYears ?? null,
        topSkills: parsed.skills.slice(0, 12),
      },
      totalScouts: visible.length,
      truncated,
      matches,
    });
  } catch (err: any) {
    console.error("[recruiting] /me/resume/match-scouts failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "match_failed") });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
//  Candidate-facing job board match + apply (nuclear-domain scoped)
//
//  POST /recruiting/me/resume/job-matches
//    Find the top external job-board postings that fit the caller's primary
//    resume. Pure read endpoint, no DB writes. Returns at most 3 ranked
//    matches each with an HMAC-signed `jobKey` the client echoes back to
//    /submit so we know we issued that pairing.
//
//  POST /recruiting/me/resume/job-matches/:jobKey/submit
//    Record an application and email the caller's resume to the configured
//    recruiter inbox. Idempotent on (ownerKey, source, externalId).
//
//  Security: see services/promptInjectionGuard.ts + resumeJobMatcher.ts.
//  In short — resume TEXT is never put in an LLM prompt downstream of the
//  upload-time safety classifier; queries use sanitized structured fields
//  only; applyUrls in /submit must match an HMAC-signed key we issued.
// ─────────────────────────────────────────────────────────────────────────────

// Per-owner per-day cap on application submissions. Protects the shared
// GMAIL_EMAIL outbound channel from a hostile guest spamming our recruiter
// inbox. 10/day is well above what a real candidate would send.
const SUBMIT_DAILY_CAP = 10;
// Per-IP per-day cap — defense against owner-key rotation (an attacker
// minting a fresh guest:<uuid> per request to bypass the owner cap). 30
// is the daily ceiling for one residential IP; well above the legitimate
// signal a single household generates.
const SUBMIT_IP_DAILY_CAP = 30;

// Tiny in-process LRU of recent submit IPs → timestamps. Survives only
// as long as the api-server process; that's fine — it's a soft throttle,
// not an auth boundary. Cleared on restart by design.
const IP_SUBMIT_LOG = {
  hits: new Map<string, number[]>(),
  record(ip: string) {
    const now = Date.now();
    const arr = (this.hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
    arr.push(now);
    this.hits.set(ip, arr);
    if (this.hits.size > 5_000) {
      // Evict the oldest half — keeps memory bounded under sustained load.
      const stale = Array.from(this.hits.keys()).slice(0, 2_500);
      for (const k of stale) this.hits.delete(k);
    }
  },
  tooManyForIp(ip: string): boolean {
    const now = Date.now();
    const arr = (this.hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
    return arr.length >= SUBMIT_IP_DAILY_CAP;
  },
};

// Pull a stable remote IP from the request. Trust the X-Forwarded-For
// only if Express trust-proxy was already set elsewhere (req.ip resolves
// it then). Returns null if unknown so the IP throttle becomes a no-op
// rather than blocking everyone behind a single proxy hop.
function ipOf(req: Request): string | null {
  const ip = (req.ip ?? "").trim();
  if (!ip || ip === "::1" || ip === "127.0.0.1") return null;
  return ip;
}

router.post("/recruiting/me/resume/job-matches", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    // Load the caller's primary resume — same source of truth /match uses.
    const [row] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!row || !row.parsed) {
      return res.status(404).json({
        error: "no_resume",
        detail: "Upload a resume first via POST /recruiting/me/resume.",
      });
    }
    const parsed = normParsed(row.parsed);

    // SAFETY: run the prompt-injection classifier on the extracted text
    // BEFORE we use anything from this resume downstream. Heuristic-blocked
    // resumes are a hard 422; the candidate has to re-upload a clean file.
    // LLM-blocked is the same. "Suspicious" proceeds but is surfaced to
    // the UI so the operator can scrutinize.
    const safety = await assessResumeSafety(row.extractedText ?? "");
    if (safety.verdict === "blocked") {
      return res.status(422).json({
        error: "unsafe_resume",
        detail: "This resume was flagged by our document-safety check and cannot be used for job-board search. Please upload a clean copy without embedded instructions.",
        safety,
      });
    }

    const result = await findTopJobMatches(parsed, owner, {
      limit: 3,
      extractedText: row.extractedText ?? null,
    });
    return res.json({
      candidate: {
        fullName: parsed.fullName,
        currentTitle: parsed.currentTitle,
        currentCompany: parsed.currentCompany,
        totalYears: parsed.totalYears,
      },
      safety,
      ...result,
    });
  } catch (err: any) {
    console.error("[recruiting] /me/resume/job-matches failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "job_match_failed") });
  }
});

router.post("/recruiting/me/resume/job-matches/:jobKey/submit", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    // VALIDATE: the client can only submit to jobs WE matched for them.
    // verifyJobKey rejects (a) bad HMACs, (b) keys issued to a different
    // owner, (c) keys older than 24h. Without this gate, the client could
    // POST an arbitrary applyUrl and we'd email it — open-relay primitive.
    const verified = verifyJobKey(req.params.jobKey, owner);
    if (!verified) {
      return res.status(400).json({
        error: "bad_job_key",
        detail: "This job match has expired or wasn't issued to you. Re-run job matching and try again.",
      });
    }

    const body = req.body ?? {};
    // Per-job metadata the client mirrors back from the match response —
    // we treat it as display-only (verified.* is the trust anchor for
    // ownership/URL). Falls back to empty string when client omits.
    const jobTitle = sanitizeFieldLocal(body.jobTitle, 200) || "Untitled role";
    const companyName = sanitizeFieldLocal(body.companyName, 200) || null;
    const location = sanitizeFieldLocal(body.location, 200) || null;
    const fitScore = Number.isFinite(body.fitScore) ? Math.max(0, Math.min(100, Math.round(Number(body.fitScore)))) : null;
    const candidateNote = sanitizeFieldLocal(body.note, 1000) || null;

    // Throttle per owner per day AND per remote IP per day. The owner cap
    // alone is bypassable on this unauthenticated surface because an
    // attacker can rotate X-Recruiting-Session UUIDs to mint fresh
    // ownerKeys. IP capping closes that loop (still imperfect — proxies,
    // tor, CGNAT — but raises cost significantly for the spam vector
    // we're guarding against: blasting our recruiter inbox).
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const ip = ipOf(req);
    const recent = await db.select({ id: recruitingJobApplicationsTable.id, owner: recruitingJobApplicationsTable.ownerKey })
      .from(recruitingJobApplicationsTable)
      .where(sql`${recruitingJobApplicationsTable.createdAt} > ${since}`);
    const ownerHits = recent.filter((r) => r.owner === owner).length;
    if (ownerHits >= SUBMIT_DAILY_CAP) {
      return res.status(429).json({
        error: "daily_cap_exceeded",
        detail: `You've submitted ${ownerHits} applications in the last 24 hours. Wait a bit before submitting more.`,
      });
    }
    if (ip && IP_SUBMIT_LOG.tooManyForIp(ip)) {
      return res.status(429).json({
        error: "ip_cap_exceeded",
        detail: "Too many submissions from your network in the last 24 hours. Try again later.",
      });
    }

    // Load resume for parsed.fullName + email + filename. Required —
    // verifyJobKey passed, so the same owner that issued the match must
    // still have a resume on file.
    const [resumeRow] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!resumeRow) {
      return res.status(409).json({
        error: "resume_missing",
        detail: "Your primary resume was deleted between match and submit. Re-upload and try again.",
      });
    }
    const parsed = normParsed(resumeRow.parsed);

    // Idempotency: same owner re-submitting to the same posting hits the
    // unique index. Return 200 with the existing row instead of 409 —
    // candidates often double-click the button.
    const [existing] = await db.select().from(recruitingJobApplicationsTable)
      .where(and(
        eq(recruitingJobApplicationsTable.ownerKey, owner),
        eq(recruitingJobApplicationsTable.source, verified.s),
        eq(recruitingJobApplicationsTable.externalId, verified.e),
      )).limit(1);
    if (existing) {
      return res.json({ application: existing, alreadySubmitted: true });
    }

    // Insert the audit row FIRST in status=queued so we never lose track
    // of an intent even if the email send fails partway. Use ON CONFLICT
    // DO NOTHING on the (owner_key, source, external_id) unique index so
    // concurrent double-clicks resolve cleanly to alreadySubmitted=true
    // instead of bubbling up a 23505 as a 500.
    const inserted = await db.insert(recruitingJobApplicationsTable).values({
      ownerKey: owner,
      source: verified.s,
      externalId: verified.e,
      jobTitle, companyName, location,
      applyUrl: verified.u,
      fitScore,
      resumeFilename: resumeRow.filename,
      candidateEmail: parsed.email ?? null,
      candidateName: parsed.fullName ?? null,
      notes: candidateNote,
      status: "queued",
    }).onConflictDoNothing({ target: [
      recruitingJobApplicationsTable.ownerKey,
      recruitingJobApplicationsTable.source,
      recruitingJobApplicationsTable.externalId,
    ] }).returning();
    if (inserted.length === 0) {
      // Lost the insert race — another concurrent request won. Treat as
      // idempotent success; return the row the winner created.
      const [winner] = await db.select().from(recruitingJobApplicationsTable)
        .where(and(
          eq(recruitingJobApplicationsTable.ownerKey, owner),
          eq(recruitingJobApplicationsTable.source, verified.s),
          eq(recruitingJobApplicationsTable.externalId, verified.e),
        )).limit(1);
      return res.json({ application: winner, alreadySubmitted: true });
    }
    const appRow = inserted[0];
    if (ip) IP_SUBMIT_LOG.record(ip);

    // Email to the recruiter inbox (GMAIL_EMAIL is the recruiter-side
    // inbox configured for the rest of the recruiter outreach pipeline).
    // If Gmail isn't configured, leave status=queued — the recruiter can
    // process from the audit table later. No external IO failure should
    // surface as a 5xx to the candidate; we already persisted intent.
    if (isGmailSendConfigured()) {
      try {
        const toEmail = process.env.RECRUITING_INBOX_EMAIL ?? process.env.GMAIL_EMAIL!;
        const subjectLine = `Candidate submission: ${parsed.fullName ?? "applicant"} → ${jobTitle}`;
        const lines = [
          `A candidate submitted their resume via kojie.works for the following posting.`,
          ``,
          `CANDIDATE`,
          `  Name:    ${parsed.fullName ?? "(not extracted)"}`,
          `  Email:   ${parsed.email ?? "(not extracted)"}`,
          `  Title:   ${parsed.currentTitle ?? "(not extracted)"}`,
          `  Company: ${parsed.currentCompany ?? "(not extracted)"}`,
          `  Years:   ${parsed.totalYears ?? "?"}`,
          ``,
          `JOB POSTING`,
          `  Title:    ${jobTitle}`,
          `  Company:  ${companyName ?? "(unknown)"}`,
          `  Location: ${location ?? "(unknown)"}`,
          `  Source:   ${verified.s}`,
          `  Apply:    ${verified.u}`,
          `  Fit:      ${fitScore != null ? `${fitScore}%` : "(not scored)"}`,
          ``,
          candidateNote ? `CANDIDATE NOTE\n${candidateNote}\n` : "",
          `Owner key (audit): ${owner}`,
          `Application id:    ${appRow.id}`,
        ].join("\n");
        const html = `<pre style="font:13px/1.4 ui-monospace,SFMono-Regular,monospace">${lines.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!))}</pre>`;

        const sent = await sendGmail({
          to: toEmail,
          subject: subjectLine,
          text: lines,
          html,
          replyTo: parsed.email ?? undefined,
          fromName: "Kojie Talent Scout",
        });
        await db.update(recruitingJobApplicationsTable)
          .set({ status: "emailed", emailMessageId: sent.messageId })
          .where(eq(recruitingJobApplicationsTable.id, appRow.id));
        appRow.status = "emailed";
        appRow.emailMessageId = sent.messageId;
      } catch (err: any) {
        const msg = String(err?.message ?? err).slice(0, 300);
        console.warn(`[recruiting] application email failed for app#${appRow.id}: ${msg}`);
        await db.update(recruitingJobApplicationsTable)
          .set({ status: "failed", emailError: msg })
          .where(eq(recruitingJobApplicationsTable.id, appRow.id));
        appRow.status = "failed";
        appRow.emailError = msg;
      }
    }

    return res.json({ application: appRow, alreadySubmitted: false });
  } catch (err: any) {
    console.error("[recruiting] /me/resume/job-matches/:jobKey/submit failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "submit_failed") });
  }
});

// POST /recruiting/me/jobs/:jobId/apply-own — Apply-Now for OUR OWN postings.
//
// Design notes:
//  - Aggregated jobs use a signed jobKey (verifyJobKey) because their applyUrl
//    is supplied by the client and we'd otherwise be an open relay. Our own
//    jobs live in our DB with a known internal id, so we just authorize on
//    (status=open, moderationStatus=approved) — no HMAC needed.
//  - We reuse the SUBMIT_DAILY_CAP / IP_SUBMIT_LOG throttles and the
//    (ownerKey, source, externalId) unique index for idempotency, treating
//    source='own' as the namespace for our postings. This means double-click
//    resolves to alreadySubmitted=true, same as the aggregated path.
//  - Recruiter notification: prefer the job's postedBy if it looks like an
//    email (sign-in is required to post a job, so it usually does), else
//    fall back to the configured recruiter inbox.
router.post("/recruiting/me/jobs/:jobId/apply-own", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });
    const jobId = Number.parseInt(req.params.jobId, 10);
    if (!Number.isFinite(jobId)) return res.status(400).json({ error: "bad_job_id" });

    const [job] = await db.select().from(recruitingJobsTable)
      .where(eq(recruitingJobsTable.id, jobId)).limit(1);
    if (!job) return res.status(404).json({ error: "job_not_found" });
    // Strict status gate: must be explicitly open or published. A null/empty
    // status (drafts that never moved through the lifecycle) is treated as
    // not-open — better to reject a fixable typo than accept a row whose
    // intended visibility we can't determine.
    const acceptingApplications =
      job.moderationStatus === "approved" &&
      (job.status === "open" || job.status === "published");
    if (!acceptingApplications) {
      return res.status(409).json({
        error: "job_not_open",
        detail: "This posting is no longer accepting applications.",
      });
    }

    // Same throttles as /job-matches/:jobKey/submit — applies to BOTH paths
    // collectively (one shared daily quota per owner). Prevents an attacker
    // from using own-job apply as a fresh quota namespace.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const ip = ipOf(req);
    const recent = await db.select({ id: recruitingJobApplicationsTable.id, owner: recruitingJobApplicationsTable.ownerKey })
      .from(recruitingJobApplicationsTable)
      .where(sql`${recruitingJobApplicationsTable.createdAt} > ${since}`);
    const ownerHits = recent.filter((r) => r.owner === owner).length;
    if (ownerHits >= SUBMIT_DAILY_CAP) {
      return res.status(429).json({
        error: "daily_cap_exceeded",
        detail: `You've submitted ${ownerHits} applications in the last 24 hours. Wait a bit before submitting more.`,
      });
    }
    if (ip && IP_SUBMIT_LOG.tooManyForIp(ip)) {
      return res.status(429).json({
        error: "ip_cap_exceeded",
        detail: "Too many submissions from your network in the last 24 hours. Try again later.",
      });
    }

    // Resume required — 404 with a structured signal so the client can flip
    // to the inline upload UX instead of just showing an error toast.
    const [resumeRow] = await db.select().from(recruitingUserResumesTable)
      .where(eq(recruitingUserResumesTable.ownerKey, owner)).limit(1);
    if (!resumeRow) {
      return res.status(404).json({
        error: "no_resume",
        detail: "Upload a resume before applying.",
      });
    }

    // Same safety gate as the aggregated path — heuristic/LLM-blocked resumes
    // never reach the recruiter. "Suspicious" passes through but the verdict
    // is returned so we can surface it on the recruiter side later.
    const safety = await assessResumeSafety(resumeRow.extractedText ?? "");
    if (safety.verdict === "blocked") {
      return res.status(422).json({
        error: "unsafe_resume",
        detail: "This resume was flagged by our document-safety check. Please upload a clean copy without embedded instructions.",
        safety,
      });
    }
    const parsed = normParsed(resumeRow.parsed);
    const candidateNote = sanitizeFieldLocal(req.body?.note, 1000) || null;

    // Idempotency: same owner re-submitting hits the unique index. Return
    // 200 with the existing row instead of 409 — candidates double-click.
    const externalId = String(jobId);
    const [existing] = await db.select().from(recruitingJobApplicationsTable)
      .where(and(
        eq(recruitingJobApplicationsTable.ownerKey, owner),
        eq(recruitingJobApplicationsTable.source, "own"),
        eq(recruitingJobApplicationsTable.externalId, externalId),
      )).limit(1);
    if (existing) {
      return res.json({ application: existing, alreadySubmitted: true });
    }

    const jobTitle = sanitizeFieldLocal(job.title, 200) || "Untitled role";
    const companyName = sanitizeFieldLocal((job as any).companyName ?? "Kojie.works", 200);
    const location = sanitizeFieldLocal(job.location, 200) || null;
    const applyUrlForRecord = sanitizeFieldLocal((job as any).applyUrl ?? "", 500) || `internal:job/${jobId}`;

    const inserted = await db.insert(recruitingJobApplicationsTable).values({
      ownerKey: owner,
      source: "own",
      externalId,
      jobTitle, companyName, location,
      applyUrl: applyUrlForRecord,
      fitScore: null,
      resumeFilename: resumeRow.filename,
      candidateEmail: parsed.email ?? null,
      candidateName: parsed.fullName ?? null,
      notes: candidateNote,
      status: "queued",
    }).onConflictDoNothing({ target: [
      recruitingJobApplicationsTable.ownerKey,
      recruitingJobApplicationsTable.source,
      recruitingJobApplicationsTable.externalId,
    ] }).returning();
    if (inserted.length === 0) {
      // Lost an insert race — return the winner's row as alreadySubmitted.
      const [winner] = await db.select().from(recruitingJobApplicationsTable)
        .where(and(
          eq(recruitingJobApplicationsTable.ownerKey, owner),
          eq(recruitingJobApplicationsTable.source, "own"),
          eq(recruitingJobApplicationsTable.externalId, externalId),
        )).limit(1);
      return res.json({ application: winner, alreadySubmitted: true });
    }
    const appRow = inserted[0];
    if (ip) IP_SUBMIT_LOG.record(ip);

    // Notify the recruiter. Prefer the job's postedBy when it's an email
    // (own jobs require sign-in to post, so postedBy is typically the
    // poster's verified email). Otherwise fall back to the global inbox.
    if (isGmailSendConfigured()) {
      const postedByLooksLikeEmail = typeof job.postedBy === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(job.postedBy);
      const toEmail = postedByLooksLikeEmail
        ? job.postedBy!
        : (process.env.RECRUITING_INBOX_EMAIL ?? process.env.GMAIL_EMAIL!);
      try {
        const subjectLine = `New application: ${parsed.fullName ?? "applicant"} → ${jobTitle}`;
        const lines = [
          `A candidate applied to your posting on kojie.works.`,
          ``,
          `CANDIDATE`,
          `  Name:    ${parsed.fullName ?? "(not extracted)"}`,
          `  Email:   ${parsed.email ?? "(not extracted)"}`,
          `  Title:   ${parsed.currentTitle ?? "(not extracted)"}`,
          `  Company: ${parsed.currentCompany ?? "(not extracted)"}`,
          `  Years:   ${parsed.totalYears ?? "?"}`,
          ``,
          `JOB POSTING`,
          `  Title:    ${jobTitle}`,
          `  Company:  ${companyName ?? "(unknown)"}`,
          `  Location: ${location ?? "(unknown)"}`,
          `  Source:   own (recruiting_jobs#${jobId})`,
          ``,
          candidateNote ? `CANDIDATE NOTE\n${candidateNote}\n` : "",
          `Owner key (audit): ${owner}`,
          `Application id:    ${appRow.id}`,
          `Resume file:       ${resumeRow.filename}`,
        ].join("\n");
        const html = `<pre style="font:13px/1.4 ui-monospace,SFMono-Regular,monospace">${lines.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!))}</pre>`;
        const sent = await sendGmail({
          to: toEmail,
          subject: subjectLine,
          text: lines,
          html,
          replyTo: parsed.email ?? undefined,
          fromName: "Kojie Talent Scout",
        });
        await db.update(recruitingJobApplicationsTable)
          .set({ status: "emailed", emailMessageId: sent.messageId })
          .where(eq(recruitingJobApplicationsTable.id, appRow.id));
        appRow.status = "emailed";
        appRow.emailMessageId = sent.messageId;
      } catch (err: any) {
        // Don't 5xx the candidate — intent is already persisted in our DB.
        const msg = String(err?.message ?? err).slice(0, 300);
        console.warn(`[recruiting] own-job application email failed for app#${appRow.id}: ${msg}`);
        await db.update(recruitingJobApplicationsTable)
          .set({ status: "failed", emailError: msg })
          .where(eq(recruitingJobApplicationsTable.id, appRow.id));
        appRow.status = "failed";
        appRow.emailError = msg;
      }
    }

    return res.json({ application: appRow, alreadySubmitted: false, safety });
  } catch (err: any) {
    console.error("[recruiting] /me/jobs/:jobId/apply-own failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "apply_failed") });
  }
});

// GET /recruiting/me/applications/received — recruiter-side inbox.
//
// Returns every candidate application submitted to a posting THIS owner
// created. Pairs with POST /me/jobs/:jobId/apply-own (which writes the
// rows). Aggregated submissions (source != 'own') are intentionally
// excluded — those went out to an external ATS, not into the owner's
// inbox, so showing them here would be misleading.
//
// Authorization model: rows are filtered by joining
// recruiting_job_applications.externalId (text holding the recruiting_jobs
// row id when source='own') against recruiting_jobs.postedBy = ownerOf(req).
// So even if a candidate's ownerKey is the same as the recruiter's owner
// (e.g. a recruiter testing their own posting), each row only appears
// for the recruiter who posted the job — not for the candidate side.
//
// We snapshot candidate name/email at submit time, so this stays
// truthful even if the candidate later overwrites their stored resume.
// The current job title/status/moderationStatus is joined LIVE from
// recruiting_jobs so a closed-and-renamed posting still groups
// correctly under its current title.
router.get("/recruiting/me/applications/received", async (req, res) => {
  try {
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    // Single query — left join the application rows against the owner's
    // jobs. We could pull jobs first and then apps, but that's two
    // round-trips; a single join keeps the path warm and lets Postgres
    // use the (owner_key,source,external_id) unique index for the
    // applications side and the postedBy index for the jobs side.
    const rows = await db
      .select({
        appId: recruitingJobApplicationsTable.id,
        appStatus: recruitingJobApplicationsTable.status,
        appCreatedAt: recruitingJobApplicationsTable.createdAt,
        candidateName: recruitingJobApplicationsTable.candidateName,
        candidateEmail: recruitingJobApplicationsTable.candidateEmail,
        resumeFilename: recruitingJobApplicationsTable.resumeFilename,
        notes: recruitingJobApplicationsTable.notes,
        fitScore: recruitingJobApplicationsTable.fitScore,
        emailError: recruitingJobApplicationsTable.emailError,
        jobId: recruitingJobsTable.id,
        jobTitle: recruitingJobsTable.title,
        jobLocation: recruitingJobsTable.location,
        jobStatus: recruitingJobsTable.status,
        jobModerationStatus: recruitingJobsTable.moderationStatus,
      })
      .from(recruitingJobApplicationsTable)
      .innerJoin(
        recruitingJobsTable,
        and(
          eq(recruitingJobApplicationsTable.source, "own"),
          // externalId is text, jobs.id is integer — cast both sides
          // to text in the join condition so the planner doesn't try to
          // coerce a text column to integer (which would fail for any
          // non-numeric source data left over from other code paths).
          sql`${recruitingJobApplicationsTable.externalId} = ${recruitingJobsTable.id}::text`,
        ),
      )
      .where(eq(recruitingJobsTable.postedBy, owner))
      .orderBy(sql`${recruitingJobApplicationsTable.createdAt} desc`)
      .limit(500); // hard cap — UI groups by job, no one needs more

    return res.json({ applications: rows });
  } catch (err: any) {
    console.error("[recruiting] /me/applications/received failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "list_failed") });
  }
});

// Local field sanitizer for endpoint bodies. Wraps sanitizeField from
// the prompt-injection guard so route handlers don't import it directly
// for one-line uses. Keeps the import surface here minimal.
function sanitizeFieldLocal(v: unknown, max: number): string {
  if (v == null) return "";
  return String(v).replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
    .replace(/\s+/g, " ").trim().slice(0, max);
}

// GET /recruiting/scouts/:id/match-resumes — the recruiter-side counterpart
// to /me/resume/match-scouts. Given ONE scout, rank ALL the candidate
// resumes the owner has already uploaded against any scout, using the
// same (improved) computeFit engine. Lets a recruiter who just created
// a new scout instantly see who from their existing candidate pool fits
// without having to re-upload anything.
//
// Why we re-derive tags & re-score at read time: the stored fitScore on
// each row was computed under the OLD scout's tags at upload time. A new
// scout has different tags, and the engine itself improved (synonym
// expansion + title-derived tags). We never persist these recomputed
// scores — the call is read-only and idempotent, safe to hammer.
//
// Visibility: owner scope only. Recruiter resumes are tenant-isolated by
// ownerKey, so a guest can only see resumes they themselves uploaded,
// and a signed-in operator sees only those tied to their verified email.
router.get("/recruiting/scouts/:id/match-resumes", async (req, res) => {
  try {
    const scoutId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(scoutId)) return res.status(400).json({ error: "bad_scout_id" });
    const owner = ownerOf(req);
    if (!owner) return res.status(401).json({ error: "auth_required" });

    const scout = await loadScoutForOwner(scoutId, owner);
    if (!scout) return res.status(404).json({ error: "scout_not_found" });

    const tags = effectiveScoutTags(scout);

    // Cap the scan at 500 resumes per tenant — protects the server from
    // a pathological client with thousands of saved resumes pinging this
    // endpoint repeatedly. We sort by createdAt desc so the most recently
    // uploaded resumes always win the cap.
    const RESUME_SCAN_CAP = 500;
    const rows = await db.select().from(recruitingResumesTable)
      .where(eq(recruitingResumesTable.ownerKey, owner))
      .orderBy(desc(recruitingResumesTable.createdAt))
      .limit(RESUME_SCAN_CAP);

    // Dedup by candidate identity (contactId when present, else filename)
    // — without this, a recruiter who uploaded the same resume to 3
    // different scouts sees 3 identical rows in the ranking. Keep the
    // most-recently-touched row per identity.
    const seen = new Set<string>();
    const deduped: typeof rows = [];
    for (const r of rows) {
      const key = r.contactId != null ? `c:${r.contactId}` : `f:${r.filename}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(r);
    }

    const matches = deduped.map((row) => {
      const parsed = normParsed(row.parsed);
      const fit = computeFit(parsed, tags, row.extractedText);
      // Surface self-apply state so the saved-resume row can show an
      // "Applied" badge without an extra round-trip to fetch ResumeDetail.
      const candidateInterest = (row.outboundDraft as any)?.candidateInterest;
      const appliedAt: string | null =
        (row.isSelfApply && typeof candidateInterest?.at === "string")
          ? candidateInterest.at
          : (row.isSelfApply ? (row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt)) : null);
      return {
        resumeId: row.id,
        scoutId: row.scoutId,
        contactId: row.contactId,
        filename: row.filename,
        uploadedAt: row.createdAt,
        candidate: {
          fullName: parsed.fullName,
          currentTitle: parsed.currentTitle,
          currentCompany: parsed.currentCompany,
          totalYears: parsed.totalYears,
          topSkills: parsed.skills.slice(0, 12),
        },
        isSelfApply: !!row.isSelfApply,
        appliedAt,
        fit,
      };
    });

    matches.sort((a, b) => {
      // Primary: boosted score (recruiter priority — seasoned candidates rise).
      if (b.fit.score !== a.fit.score) return b.fit.score - a.fit.score;
      // Tiebreaker: prefer stronger raw keyword overlap so a 50%-base candidate
      // outranks a 30%-base+20-boost candidate when both land at 50%.
      const aBase = a.fit.baseScore ?? a.fit.score;
      const bBase = b.fit.baseScore ?? b.fit.score;
      if (bBase !== aBase) return bBase - aBase;
      return b.fit.matched.length - a.fit.matched.length;
    });

    return res.json({
      scout: { id: scout.id, name: scout.name, roleTitle: (scout as any).roleTitle ?? null, tags },
      totalResumes: rows.length,
      uniqueCandidates: matches.length,
      truncated: rows.length === RESUME_SCAN_CAP,
      matches,
    });
  } catch (err: any) {
    console.error("[recruiting] /scouts/:id/match-resumes failed:", err?.message);
    return res.status(500).json({ error: safeErrorMessage(err, "match_failed") });
  }
});

router.use(createVaultManagementRouter(ownerOf));
router.use(createPocketImportRouter(ownerOf));
router.use(createStaffedEmployeesRouter(ownerOf));
router.use(createCareerRouter({
  ownerOf,
  loadScoutForOwner,
  scoreJobs: scoreResumeAgainstOpenPostings,
  scoreScout: (scout, parsed, text) => computeFit(
    enrichParsedForMatching(normParsed(parsed), text), effectiveScoutTags(scout), text ?? "",
  ).score,
}));

export default router;
