// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Agent Loop API
//
//  Admin-gated CRUD for scouts (sequences), runs, messages (drafts → sent),
//  and feedback. Apollo people-search is wrapped here as the only outbound
//  intelligence call so cost guardrails live in one place.
//
//  HONESTY: every endpoint returns 200 / 4xx / honest 503 — no silent
//  degradation. Apollo / Resend / DB outages surface as explicit errors.
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type Request, type Response, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  recruiterSequencesTable,
  recruiterAgentRunsTable,
  recruiterMessagesTable,
  recruiterFeedbackTable,
  recruitingContactsTable,
  type RecruiterSequence,
  type RecruiterMessage,
} from "@workspace/db";
import { and, desc, eq, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z as zod } from "zod";
import { getUserEmail, requireAuth, requireAdmin } from "../middleware/security.js";
import {
  ensureCanCharge as ensureRevealCanCharge,
  chargeCredits as chargeRevealCredits,
  QuotaExceededError as RevealQuotaExceededError,
} from "../lib/hunterQuota.js";
import { sendCandidateGmail, isCandidateGmailConfigured, CANDIDATE_MAILBOX_EMAIL } from "../services/gmailSend.js";
import { triggerPollOnce } from "../services/recruiterMailScheduler.js";
import { triggerFollowupRun } from "../services/followupSequencer.js";
import { upsertPipelineStageWithEvent } from "../services/scoutPriorities.js";
import {
  extractTags,
  profileToTags,
  scoreCandidate,
  applyFeedback,
  applyCellFeedback,
  type FeedbackSignal,
} from "../services/scoutScoring.js";
import { briefToApolloQuery, scoreApolloSignals, type ApolloStructuredQuery } from "../services/apolloQueryBuilder.js";
import { auditLogsTable } from "@workspace/db";
import { evaluateMustGate, computeDesiredPreview } from "../services/selectionScoring.js";
import { claimLegacyMessage, claimReviewedMessage } from "../services/outreachReviewService.js";
import { triageReply, INTENT_LABELS, type IntentLabel } from "../services/llmReplyTriage.js";
import { recruiterQualificationsTable } from "@workspace/db";
import {
  BEM_CELLS,
  BEM_CELL_META,
  DEFAULT_BEM_CELL_WEIGHTS,
  asBemCellWeights,
  asTagClassification,
  classifyTags,
  isClassificationFresh,
  scoreCandidateBEM,
  type BemCell,
} from "../services/bem.js";
import { chatWithFallback } from "../lib/aiClient.js";
import { isRecruitingDraftModelConfigured } from "../lib/recruitingAiConfiguration.js";
import { composeDraftPrompt, parseDraftResponse, SYSTEM_PROMPT, RULES_SUMMARY } from "../services/scoutDraftPrompt.js";
import { pickRelevantJdSnippets } from "../services/jdKnowledge.js";
import { computeDepthBoost } from "../services/depthBoost.js";
import scoutWorkspaceRouter from "./scout-workspace.js";
import { candidateClosed, getCandidatePipeline, getStoredCandidateResumeFit } from "../services/scoutVaultIntelligence.js";
import { emitPersistedOutcome } from "../services/governedOutcomeEmitter.js";
import { getRecruiterReadiness, checkRecruiterMailboxAccess, ReadinessCheckError } from "../services/recruiterReadiness.js";
import { GetRecruiterReadinessResponse as ReadinessResponse } from "@workspace/api-zod";

// ─────────────────────────────────────────────────────────────────────────────
//  Enrichment haystack builder
//
//  profileToTags() default fields (title/headline/summary/companyName/skills)
//  often miss high-signal vocabulary buried elsewhere in the Apollo
//  enrichmentRaw payload — e.g. employment_history descriptions, certifications,
//  education, and any attached resume text. Senior project-controls /
//  cybersecurity / regulatory candidates were scoring 15% on bullseye scouts
//  because terms like "EVMS", "DOE O 413.3B", "Primavera P6", "EIA-748" only
//  appeared in those nested fields.
//
//  This helper walks the entire enrichmentRaw object, plus the optional
//  resumeText override, and returns a flat lowercase string the synonym
//  canonicalizer in scoutScoring.extractTags can scan for substring matches.
//  We strip JSON punctuation so phrase matches like "earned value management
//  system" still work across object boundaries.
// ─────────────────────────────────────────────────────────────────────────────
function buildEnrichmentHaystack(enrichmentRaw: unknown, resumeText?: string | null): string {
  const parts: string[] = [];
  if (enrichmentRaw && typeof enrichmentRaw === "object") {
    try {
      // JSON.stringify gives us every nested string. Replace structural
      // punctuation with spaces so adjacent fields don't accidentally
      // fuse ("...","..." → "  ") and phrase matches survive.
      const flat = JSON.stringify(enrichmentRaw).replace(/[{}\[\]",:\\]+/g, " ");
      parts.push(flat);
    } catch {
      // Cyclic or non-serializable — ignore; downstream still has the
      // shallow fields passed directly into profileToTags().
    }
  }
  if (resumeText) parts.push(resumeText);
  return parts.join(" ");
}

// ─────────────────────────────────────────────────────────────────────────────
//  Sourced-candidate depth-boost helpers + unified fit.
//
//  Sourced candidates have no parsed resume, only an Apollo/LinkedIn profile.
//  These helpers extract the same depth inputs computeFit() derives from a
//  resume (years, prior-role count, title blob) so services/depthBoost.ts can
//  apply an identical boost. unifiedSourcedFit() normalizes the learned
//  weight-sum (which preserves accept/reject feedback) to a 0-100 percentage,
//  then layers the boost — putting sourced and resume candidates on one scale.
// ─────────────────────────────────────────────────────────────────────────────
function profileEmploymentHistory(p: any): any[] {
  return Array.isArray(p?.employment_history) ? p.employment_history : [];
}

function profileYears(p: any): number | null {
  const direct = p?.total_years_experience ?? p?.years_experience;
  if (typeof direct === "number" && Number.isFinite(direct) && direct > 0 && direct < 70) {
    return Math.round(direct);
  }
  // Fall back to the earliest employment-history start date → now.
  const nowYear = new Date().getFullYear();
  let earliest: number | null = null;
  for (const e of profileEmploymentHistory(p)) {
    const sd = e?.start_date ?? e?.start ?? null;
    const y = typeof sd === "string" ? parseInt(sd.slice(0, 4), 10)
      : typeof sd === "number" ? sd : NaN;
    if (Number.isFinite(y) && y > 1950 && y <= nowYear) {
      earliest = earliest == null ? y : Math.min(earliest, y);
    }
  }
  if (earliest != null) {
    const yrs = nowYear - earliest;
    if (yrs >= 1 && yrs <= 70) return yrs;
  }
  return null;
}

function profileTitleBlob(p: any): string {
  return [
    p?.title ?? "",
    p?.headline ?? "",
    ...profileEmploymentHistory(p).map((e: any) => e?.title ?? ""),
  ].join(" ");
}

function maxPossibleWeight(seqTags: string[], weights: Record<string, number>): number {
  // Achievable positive weight mass only. Learned weights can be negative
  // (WEIGHT_MIN = -1 in scoutScoring.ts), so summing raw weights could drive
  // the denominator to ~0 and distort or collapse the percentage. A penalty
  // tag contributes 0 to the best-possible score, so clamp each term at >= 0.
  // Untrained tags default to DEFAULT_WEIGHT (1.0).
  return seqTags.reduce(
    (sum, t) => sum + Math.max(0, typeof weights[t] === "number" ? weights[t]! : 1.0),
    0,
  );
}

function unifiedSourcedFit(opts: {
  flatScore: number;
  signalBoost: number;
  maxPossibleWeight: number;
  matchedCount: number;
  profile: any;
}): { fitPct: number; baseScorePct: number; boost: number; signals: string[] } {
  const weightedRaw = opts.flatScore + opts.signalBoost;
  const baseScorePct = opts.maxPossibleWeight > 0
    ? Math.min(100, Math.round((weightedRaw / opts.maxPossibleWeight) * 100))
    : 0;
  const { boost, signals } = computeDepthBoost({
    matchedCount: opts.matchedCount,
    baseScorePct,
    years: profileYears(opts.profile),
    experienceCount: profileEmploymentHistory(opts.profile).length,
    titleBlob: profileTitleBlob(opts.profile),
    certCount: 0,
  });
  return { fitPct: Math.min(100, baseScorePct + boost), baseScorePct, boost, signals };
}

const router: IRouter = Router();

// All routes require a verified admin. Chained globally so we can never
// accidentally forget the gate on a single handler.
router.use("/recruiter", requireAuth, requireAdmin);
router.use(scoutWorkspaceRouter);

router.get("/recruiter/readiness", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try { res.json(ReadinessResponse.parse(await getRecruiterReadiness())); }
  catch { res.status(503).json({ error: "readiness_unavailable", message: "Readiness sources are unavailable. No passing snapshot was substituted." }); }
});

router.post("/recruiter/readiness/mailbox-check", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try { res.json(ReadinessResponse.parse(await checkRecruiterMailboxAccess(actor(req)))); }
  catch (error) {
    res.status(error instanceof ReadinessCheckError ? error.statusCode : 503).json({
      error: "mailbox_check_unavailable",
      message: error instanceof ReadinessCheckError ? error.message : "Mailbox observation could not be persisted or read back. Verification is not accepted.",
    });
  }
});

// Wrap every handler so an uncaught DB or runtime error becomes an explicit
// 500 with a structured JSON body and an audit entry — never a silent stack
// trace into the global handler. This honors the HONESTY rule: every failure
// has an explicit, structured response.
function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      audit({ action: "endpoint.unhandled_error", actor: actor(req), status: "fail", path: req.path, method: req.method, error: msg });
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal error", detail: msg });
      }
    }
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function actor(req: Request): string {
  return ((req as any).verifiedEmail as string | undefined) ?? "unknown";
}

function asWeightMap(v: unknown): Record<string, number> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, number>;
  return {};
}
function asTagList(v: unknown): string[] {
  return Array.isArray(v) ? (v as string[]) : [];
}

// A scout run is also a candidate discovery event. Keep that event durable in
// the owner's kanban without allowing a repeat run to create another card or
// move a card backwards. This deliberately lives beside run materialization,
// rather than in the UI, so refreshes and other sessions see the same state.
export function shouldCreatePipelineCard(existingCount: number, existingStage?: string | null): boolean {
  return existingCount === 0 && !existingStage;
}

async function materializeRunCandidate(contactId: number, owner: string): Promise<void> {
  // The contact source/external_id upsert is global, so a conflict can resolve
  // to another owner's contact. Keep the ownership check inside the same
  // transaction as materialization. The advisory xact lock closes the
  // SELECT→INSERT race between simultaneous scout runs; ON CONFLICT DO
  // NOTHING remains an atomic last line of defense for any future unique
  // pipeline constraint.
  await upsertPipelineStageWithEvent({
    contactId,
    stage: "new",
    actor: owner,
    sourceRef: `scout-discovery:${contactId}`,
    onlyIfMissing: true,
  });
}

// Cost guardrail — at most 1 Apollo SEARCH ATTEMPT per sequence per N seconds.
// Counts any run for the sequence whose status reached running/completed/failed
// (i.e. an Apollo call was actually attempted) within the window. We exclude
// the current runId so the operator can retry via a NEW run; idempotency on
// the same run is enforced separately by the per-run status check.
async function hasRecentApolloAttempt(sequenceId: number, excludeRunId: number, seconds: number): Promise<boolean> {
  const cutoff = new Date(Date.now() - seconds * 1000);
  const [row] = await db
    .select({ id: recruiterAgentRunsTable.id })
    .from(recruiterAgentRunsTable)
    .where(
      and(
        eq(recruiterAgentRunsTable.sequenceId, sequenceId),
        sql`${recruiterAgentRunsTable.id} <> ${excludeRunId}`,
        sql`${recruiterAgentRunsTable.startedAt} IS NOT NULL`,
        sql`${recruiterAgentRunsTable.startedAt} > ${cutoff}`,
      ),
    )
    .limit(1);
  return !!row;
}

// Structured audit log helper. Single source of truth for AUDIT events so
// every mutation (success OR failure) lands in workflow logs in the same
// shape, scrubbed of secrets.
function audit(event: { action: string; actor: string; status?: "ok" | "fail"; [k: string]: unknown }) {
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", status: event.status ?? "ok", ...event }));
}

// ── Sequences (scouts) ──────────────────────────────────────────────────────

interface SequenceInput {
  name: string;
  roleTitle: string;
  brief: string;
  requirements?: string | null;
  status?: "active" | "paused" | "archived";
  vertical?: string;
}

// Free-form vertical slug — recruiters can spin up new domains without a
// schema/code change. Enforced shape (not value): lowercase letters/digits/
// hyphens, 1-32 chars. Examples we ship starters for: "nuclear", "medical".
const VERTICAL_RE = /^[a-z0-9-]{1,32}$/;

function parseSequenceCreate(body: unknown): { ok: true; data: SequenceInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be an object" };
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  const roleTitle = typeof b.roleTitle === "string" ? b.roleTitle.trim() : "";
  const brief = typeof b.brief === "string" ? b.brief.trim() : "";
  // No silent coercion: reject non-string requirements explicitly.
  let requirements: string | null = null;
  if (b.requirements !== undefined && b.requirements !== null) {
    if (typeof b.requirements !== "string") return { ok: false, error: "requirements must be a string or null" };
    requirements = b.requirements;
  }
  if (!name || name.length > 120) return { ok: false, error: "name required (1-120 chars)" };
  if (!roleTitle || roleTitle.length > 160) return { ok: false, error: "roleTitle required (1-160 chars)" };
  if (brief.length < 10 || brief.length > 8000) return { ok: false, error: "brief required (10-8000 chars)" };
  if (requirements && requirements.length > 8000) return { ok: false, error: "requirements too long (max 8000)" };
  let vertical: string | undefined;
  if (b.vertical !== undefined && b.vertical !== null) {
    if (typeof b.vertical !== "string") return { ok: false, error: "vertical must be a string" };
    const v = b.vertical.trim().toLowerCase();
    if (!VERTICAL_RE.test(v)) return { ok: false, error: "vertical must be 1-32 chars [a-z0-9-]" };
    vertical = v;
  }
  return { ok: true, data: { name, roleTitle, brief, requirements, vertical } };
}

function parseSequenceUpdate(body: unknown): { ok: true; data: Partial<SequenceInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be an object" };
  const b = body as Record<string, unknown>;
  const data: Partial<SequenceInput> = {};
  if (b.name !== undefined) {
    if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 120) return { ok: false, error: "name must be 1-120 chars" };
    data.name = b.name.trim();
  }
  if (b.roleTitle !== undefined) {
    if (typeof b.roleTitle !== "string" || !b.roleTitle.trim() || b.roleTitle.length > 160) return { ok: false, error: "roleTitle must be 1-160 chars" };
    data.roleTitle = b.roleTitle.trim();
  }
  if (b.brief !== undefined) {
    if (typeof b.brief !== "string" || b.brief.length < 10 || b.brief.length > 8000) return { ok: false, error: "brief must be 10-8000 chars" };
    data.brief = b.brief;
  }
  if (b.requirements !== undefined) {
    if (b.requirements !== null && (typeof b.requirements !== "string" || b.requirements.length > 8000)) return { ok: false, error: "requirements too long" };
    data.requirements = b.requirements as string | null;
  }
  if (b.status !== undefined) {
    if (b.status !== "active" && b.status !== "paused" && b.status !== "archived") return { ok: false, error: "status must be active|paused|archived" };
    data.status = b.status;
  }
  if (b.vertical !== undefined) {
    if (typeof b.vertical !== "string") return { ok: false, error: "vertical must be a string" };
    const v = b.vertical.trim().toLowerCase();
    if (!VERTICAL_RE.test(v)) return { ok: false, error: "vertical must be 1-32 chars [a-z0-9-]" };
    data.vertical = v;
  }
  return { ok: true, data };
}

// Surface the live outreach prompt + rule summary + budget caps to the
// Learning page so a recruiter can see exactly what governs the agent
// without reading the source. This is the auditability lever: the prompt
// IS the contract, and the contract should be visible to the people who
// approve its output.
router.get("/recruiter/active-prompt", handle(async (_req: Request, res: Response) => {
  const draftCap = Math.max(1, Number(process.env.RECRUITER_LLM_DRAFTS_PER_RUN_MAX ?? 6));
  res.json({
    status: "active",
    statusMessage: "The outreach drafter is live. Each run scores all candidates, then runs the LLM on the top-N by score; everything else gets the deterministic template fallback.",
    modelCascade: [
      { provider: "openai",    role: "primary",  reason: "JSON-mode reliability" },
      { provider: "grok-fast", role: "fallback", reason: "Used only if primary errors or times out" },
    ],
    draftCapPerRun: draftCap,
    perCallTimeoutMs: 12_000,
    rules: RULES_SUMMARY,
    systemPrompt: SYSTEM_PROMPT,
    note: "Per-scout learned weights (the active-learning signal) live on each Scout's detail page. The agent reads them at draft time as 'priority tags' and prefers them in its justification line.",
  });
}));

router.get("/recruiter/sequences", handle(async (req: Request, res: Response) => {
  const rows = await db
    .select()
    .from(recruiterSequencesTable)
    .where(eq(recruiterSequencesTable.createdBy, actor(req)))
    .orderBy(desc(recruiterSequencesTable.updatedAt))
    .limit(200);
  res.json({ sequences: rows });
}));

// ── Manual mail-poll trigger ──────────────────────────────────────────────
// Admin-gated escape hatch so an operator (or a roundtrip test) can force
// the IMAP poller to run without waiting up to 5 minutes for the next tick.
// Useful after sending a test draft to verify the reply path end-to-end.
//
// Hardening (architect-flagged):
//   • 15s per-admin cooldown so a noisy operator can't hammer Gmail IMAP.
//   • Distinct HTTP codes — 200 ran, 409 already in flight or rate-limited,
//     503 IMAP/auth failure — so callers can react instead of treating every
//     response as success.
const POLL_COOLDOWN_MS = 15_000;
const lastManualPollByActor = new Map<string, number>();
router.post("/recruiter/mail/poll-now", handle(async (req: Request, res: Response) => {
  const who = actor(req);
  const now = Date.now();
  const last = lastManualPollByActor.get(who) ?? 0;
  const waitMs = POLL_COOLDOWN_MS - (now - last);
  if (waitMs > 0) {
    res.status(409).json({ ok: false, reason: "cooldown", retryAfterMs: waitMs });
    return;
  }
  lastManualPollByActor.set(who, now);
  const result = await triggerPollOnce();
  if (result.ran) {
    res.json({ ok: true, ...result });
    return;
  }
  if (result.reason === "inflight") { res.status(409).json({ ok: false, reason: "inflight" }); return; }
  if (result.reason === "not_configured") { res.status(503).json({ ok: false, reason: "not_configured" }); return; }
  // After narrowing out "inflight" and "not_configured" the only remaining
  // variant is the "failed" one which carries `error`. The discriminator is
  // on `reason`, so check it explicitly so TS narrows the union correctly.
  if (result.reason === "failed") {
    res.status(503).json({ ok: false, reason: "failed", error: result.error });
    return;
  }
  res.status(500).json({ ok: false, reason: "unknown" });
}));

// ── Manual follow-up sequencer trigger ────────────────────────────────────
// Admin-gated. Forces the follow-up sequencer to run NOW instead of waiting
// for the daily tick. Same per-actor 15s cooldown as the mail-poll trigger so
// it can't be used to thrash the DB.
const lastManualFollowupByActor = new Map<string, number>();
router.post("/recruiter/followup/run-now", handle(async (req: Request, res: Response) => {
  const who = actor(req);
  const now = Date.now();
  const last = lastManualFollowupByActor.get(who) ?? 0;
  const waitMs = POLL_COOLDOWN_MS - (now - last);
  if (waitMs > 0) {
    res.status(409).json({ ok: false, reason: "cooldown", retryAfterMs: waitMs });
    return;
  }
  lastManualFollowupByActor.set(who, now);
  const result = await triggerFollowupRun();
  if (result.ran) { res.json({ ok: true, ...result }); return; }
  res.status(409).json({ ok: false, reason: result.reason });
}));

// ── Seed sample scout ──────────────────────────────────────────────────────
// One-click bootstrap so a fresh prod deploy isn't a blank Scouts page. We
// create a generic-but-realistic DOE-decommissioning Project Controls scout
// (the most common ask in this domain) using a stable name so repeat clicks
// are idempotent — we return the existing row rather than creating duplicates.
router.post("/recruiter/sequences/seed", handle(async (req: Request, res: Response) => {
  const SEED_NAME = "Project Controls Engineer (DOE Decommissioning)";
  const existing = await db
    .select()
    .from(recruiterSequencesTable)
    .where(eq(recruiterSequencesTable.name, SEED_NAME))
    .limit(1);
  if (existing.length > 0) {
    res.json({ sequence: existing[0], alreadyExisted: true });
    return;
  }
  const roleTitle = "Project Controls Engineer";
  const brief =
    "Sourcing a senior Project Controls Engineer to support a DOE-funded " +
    "nuclear decommissioning project. The role owns Earned Value Management " +
    "System (EVMS) reporting per ANSI/EIA-748 — control account planning, " +
    "schedule integration in Primavera P6, cost performance index (CPI) and " +
    "schedule performance index (SPI) trend analysis, variance root cause " +
    "narratives, and estimate at completion (EAC) forecasting. Comfortable " +
    "with DOE Order 413.3B reporting cadence and contractor performance " +
    "reviews. Must have hands-on experience on actinide or legacy waste " +
    "facility scopes (e.g. plutonium operations, glove-box D&D, tank " +
    "remediation) — not just commercial construction.";
  const requirements =
    "EVMS · ANSI/EIA-748 · Primavera P6 · cost engineering · DOE 413.3B · " +
    "actinide / D&D experience · US person preferred for cleared site access.";
  // Seed roleTitle ("Project Controls Engineer") + name into the tag-extraction
  // text so the title's own keywords get tagged even when the brief is sparse.
  // This is the source-of-truth fix for scouts that scored 0 against
  // matching resumes because their tagsJson was missing the very words
  // operators put in the role title.
  const tags = extractTags([SEED_NAME, roleTitle, brief].join("\n"), requirements);
  const { tagToCell } = classifyTags(tags);
  const [row] = await db
    .insert(recruiterSequencesTable)
    .values({
      name: SEED_NAME,
      roleTitle,
      brief,
      requirements,
      tagsJson: tags,
      weightsJson: {},
      bemClassificationJson: tagToCell,
      bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
      createdBy: actor(req),
    })
    .returning();
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "scout.seed", actor: actor(req), sequenceId: row!.id }));
  res.status(201).json({ sequence: row, alreadyExisted: false });
}));

router.post("/recruiter/sequences", handle(async (req: Request, res: Response) => {
  const parsed = parseSequenceCreate(req.body);
  if (!parsed.ok) { res.status(400).json({ error: "Invalid sequence", detail: parsed.error }); return; }
  // Include name + roleTitle in the tag-extraction text — see the
  // SEED_NAME path above for the rationale. Without this, a scout
  // named "Cybersecurity Engineer" with an empty brief stored tagsJson=[]
  // and scored 0 against every real cyber resume.
  const tags = extractTags(
    [parsed.data.name, parsed.data.roleTitle, parsed.data.brief].filter(Boolean).join("\n"),
    parsed.data.requirements ?? null,
  );
  // Gilbert BEM rubric: classify every sequence tag into one of 6 cells at
  // write time so search-time scoring is O(matches) not O(tags × patterns).
  const { tagToCell } = classifyTags(tags);
  const [row] = await db
    .insert(recruiterSequencesTable)
    .values({
      name: parsed.data.name,
      roleTitle: parsed.data.roleTitle,
      brief: parsed.data.brief,
      requirements: parsed.data.requirements ?? null,
      vertical: parsed.data.vertical ?? "nuclear",
      tagsJson: tags,
      weightsJson: {},
      bemClassificationJson: tagToCell,
      bemCellWeightsJson: DEFAULT_BEM_CELL_WEIGHTS,
      createdBy: actor(req),
    })
    .returning();
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "scout.create", actor: actor(req), sequenceId: row!.id }));
  res.status(201).json({ sequence: row });
}));

router.get("/recruiter/sequences/:id", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const [row] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ sequence: row });
}));

router.patch("/recruiter/sequences/:id", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const parsed = parseSequenceUpdate(req.body);
  if (!parsed.ok) { res.status(400).json({ error: "Invalid update", detail: parsed.error }); return; }
  const updates: Partial<RecruiterSequence> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.roleTitle !== undefined) updates.roleTitle = parsed.data.roleTitle;
  if (parsed.data.brief !== undefined) updates.brief = parsed.data.brief;
  if (parsed.data.requirements !== undefined) updates.requirements = parsed.data.requirements ?? null;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.vertical !== undefined) updates.vertical = parsed.data.vertical;
  // Re-extract tags if brief or requirements changed; re-classify into BEM
  // cells in the same pass so the rubric stays in sync with the brief.
  // Re-tag whenever ANY field that feeds extractTags changes — name and
  // roleTitle are now part of the extraction input (see POST handler),
  // so a recruiter who only renames a scout from "Engineer" to
  // "Cybersecurity Engineer" must see tagsJson pick up the new keywords.
  // Without this, write-time healing only fires for brief/requirements
  // edits and the scout stays stuck with stale tags.
  if (
    parsed.data.name !== undefined ||
    parsed.data.roleTitle !== undefined ||
    parsed.data.brief !== undefined ||
    parsed.data.requirements !== undefined
  ) {
    const [existing] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    const nextTags = extractTags(
      [
        parsed.data.name ?? existing.name,
        parsed.data.roleTitle ?? existing.roleTitle,
        parsed.data.brief ?? existing.brief,
      ].filter(Boolean).join("\n"),
      parsed.data.requirements ?? existing.requirements,
    );
    updates.tagsJson = nextTags;
    updates.bemClassificationJson = classifyTags(nextTags).tagToCell;
  }
  const [row] = await db.update(recruiterSequencesTable).set(updates).where(eq(recruiterSequencesTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "scout.update", actor: actor(req), sequenceId: id }));
  res.json({ sequence: row });
}));

router.delete("/recruiter/sequences/:id", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const [row] = await db.delete(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).returning({ id: recruiterSequencesTable.id });
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "scout.delete", actor: actor(req), sequenceId: id }));
  res.json({ deleted: id });
}));

// ── BEM rubric — Gilbert (1978) per-cell breakdown for the operator ────────
router.get("/recruiter/sequences/:id/bem", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const [row] = await db
    .select({
      tags: recruiterSequencesTable.tagsJson,
      classification: recruiterSequencesTable.bemClassificationJson,
      cellWeights: recruiterSequencesTable.bemCellWeightsJson,
    })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  const tags = asTagList(row.tags);
  // Honor cached classification ONLY when it covers every current tag.
  // Legacy scouts (predating the column) or scouts where the tag-extractor
  // drifted under the cached map fall back to a fresh classification so the
  // UI never shows a stale or partial 6-cell breakdown.
  const cached = asTagClassification(row.classification);
  const classification = isClassificationFresh(tags, cached)
    && Object.keys(cached).length > 0
    ? cached
    : classifyTags(tags).tagToCell;
  const cellWeights = asBemCellWeights(row.cellWeights);
  // Per-cell tag counts grouped from the classification — useful for the
  // operator to see at a glance which dimensions the brief actually covers.
  const perCellTagCount: Record<string, number> = { K: 0, C: 0, M: 0, I: 0, T: 0, E: 0 };
  const perCellTags: Record<string, string[]> = { K: [], C: [], M: [], I: [], T: [], E: [] };
  for (const t of tags) {
    const cell = classification[t] ?? "K";
    perCellTagCount[cell] = (perCellTagCount[cell] ?? 0) + 1;
    perCellTags[cell]!.push(t);
  }
  res.json({
    cells: BEM_CELLS,
    cellMeta: BEM_CELL_META,
    cellWeights,
    classification,
    perCellTagCount,
    perCellTags,
    citation: "Gilbert, T. F. (1978/2007). Human Competence: Engineering Worthy Performance. Pfeiffer/ISPI.",
    note: "Each tag from your brief is classified into one of six BEM cells. Scoring multiplies per-cell matches by the cell weight; per-cell weights are operator-tunable. The Environmental Information (I) cell defaults to 0 because it cannot be reliably inferred from external profile data — interview required.",
  });
}));

router.get("/recruiter/sequences/:id/weights", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const [row] = await db
    .select({ tags: recruiterSequencesTable.tagsJson, weights: recruiterSequencesTable.weightsJson })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json({
    tags: asTagList(row.tags),
    weights: asWeightMap(row.weights),
    note: "Tags are extracted from your brief at write time. Weights start at default 1.0 per matching tag and shift with each accept/reject signal.",
  });
}));

// ── Apollo dry-run preview (no DB writes, no rate limit) ───────────────────
//
// Smoke-test endpoint for the new structured Apollo query builder. Reads a
// scout sequence, builds a structured Apollo payload via briefToApolloQuery,
// fires the search, and returns the top N candidates with the query + debug
// trace so the operator can iterate on the brief without polluting the run
// history or sequence rate limiter. ZERO writes to recruiting_contacts,
// recruiter_messages, or recruiter_agent_runs. Safe to call repeatedly.
router.post("/recruiter/sequences/:id/apollo-preview", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }

  const apiKey = process.env.APOLLO_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: "Apollo not configured",
      detail: "APOLLO_API_KEY is not set on the server. Configure it to enable people search.",
    });
    return;
  }

  const [seq] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!seq) { res.status(404).json({ error: "Sequence not found" }); return; }

  const { briefToApolloQuery } = await import("../services/apolloQueryBuilder.js");
  const perPage = Math.min(Math.max(Number(req.body?.perPage) || 10, 1), 25);
  const { query, debug } = briefToApolloQuery({
    roleTitle:    seq.roleTitle,
    brief:        seq.brief,
    requirements: seq.requirements ?? null,
    tags:         asTagList(seq.tagsJson),
    vertical:     seq.vertical ?? null,
    perPage,
  });

  let upstreamStatus: number | null = null;
  let upstreamError: string | null = null;
  let people: any[] = [];
  let pagination: any = null;

  try {
    const r = await fetch("https://api.apollo.io/v1/mixed_people/api_search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": apiKey,
      },
      body: JSON.stringify(query),
    });
    upstreamStatus = r.status;
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      upstreamError = `Apollo HTTP ${r.status}: ${text.slice(0, 500)}`;
    } else {
      const json: any = await r.json();
      people = Array.isArray(json?.people) ? json.people : [];
      // Apollo's current response puts `total_entries` at the top level;
      // older docs (and our prod search-apollo route) read it from
      // `pagination.total_entries`, which is undefined. Surface both shapes
      // so the preview UI sees the real corpus size.
      pagination = {
        totalEntries: json?.total_entries ?? json?.pagination?.total_entries ?? null,
        page: query.page,
        perPage: query.per_page,
      };
    }
  } catch (err) {
    upstreamError = err instanceof Error ? err.message : String(err);
  }

  // Trim each person to the structured fields that matter for evaluating
  // query quality. Full Apollo person objects are ~3 KB each and include
  // a lot of noise; this keeps the smoke-test response inspectable.
  const trimmed = people.map((p: any) => ({
    name:         [p.first_name, p.last_name].filter(Boolean).join(" ") || p.name || null,
    title:        p.title ?? null,
    seniority:    p.seniority ?? null,
    departments:  Array.isArray(p.departments) ? p.departments : [],
    subdepts:     Array.isArray(p.subdepartments) ? p.subdepartments : [],
    organization: p.organization?.name ?? null,
    industry:     p.organization?.industry ?? null,
    location:     [p.city, p.state, p.country].filter(Boolean).join(", ") || null,
    email_status: p.email_status ?? null,
    linkedin_url: p.linkedin_url ?? null,
    years_in_role: p.time_in_current_role_months != null
      ? Math.round((p.time_in_current_role_months / 12) * 10) / 10
      : null,
  }));

  console.info(JSON.stringify({
    ts: new Date().toISOString(), type: "AUDIT", action: "scout.apollo-preview",
    actor: actor(req), sequenceId: seq.id, upstreamStatus,
    queryFilters: {
      titles:      query.person_titles?.length ?? 0,
      seniorities: query.person_seniorities?.length ?? 0,
      locations:   query.person_locations?.length ?? 0,
      keywords:    query.q_keywords ?? "",
    },
    candidatesFound: trimmed.length,
    totalEntries: pagination?.total_entries ?? null,
  }));

  res.json({
    ok: !upstreamError,
    sequence: { id: seq.id, name: seq.name, roleTitle: seq.roleTitle, vertical: seq.vertical },
    query,
    debug,
    upstreamStatus,
    upstreamError,
    pagination,
    candidatesFound: trimmed.length,
    people: trimmed,
  });
}));

// ── Runs ────────────────────────────────────────────────────────────────────

router.get("/recruiter/sequences/:id/runs", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const rows = await db
    .select().from(recruiterAgentRunsTable)
    .where(eq(recruiterAgentRunsTable.sequenceId, id))
    .orderBy(desc(recruiterAgentRunsTable.createdAt))
    .limit(50);
  res.json({ runs: rows });
}));

router.post("/recruiter/sequences/:id/runs", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  const [seq] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!seq) { res.status(404).json({ error: "Sequence not found" }); return; }
  if (seq.status !== "active") { res.status(409).json({ error: `Sequence is ${seq.status} — only active sequences can be run.` }); return; }
  const [row] = await db.insert(recruiterAgentRunsTable).values({
    sequenceId: id,
    status: "queued",
    triggeredBy: actor(req),
  }).returning();
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "run.queue", actor: actor(req), sequenceId: id, runId: row!.id }));
  res.status(201).json({ run: row });
}));

// ── Apollo search (intelligence layer) ──────────────────────────────────────
//
// This wraps Apollo's people-search API. It is the only outbound intelligence
// call in this file, and it has explicit guardrails:
//   • Rate-limited to 1 call per sequence per 60s
//   • Honest 503 when APOLLO_API_KEY missing
//   • Honest 502 when Apollo returns a non-200
//   • Result count capped at 25 to keep one search cheap
//   • Every found person is upserted as a recruiting_contact and gets ONE
//     draft message linked to the run, scored against the sequence weights
//
// Drafts are NEVER auto-sent. They land in status=draft pending human
// approve-and-send.

const APOLLO_PER_PAGE_CAP = 25;
const APOLLO_RATE_LIMIT_SECONDS = 60;

// ── Sourcing-query hygiene ─────────────────────────────────────────────────
// Apollo's q_keywords is AND-ish: every extra token narrows the result set
// multiplicatively. Two distinct problems made every recent scout run come
// back with 0 people:
//
//   (1) Brief-template bleed-through. Every scout brief opens with
//       "Sourcing a <role>...", so `extractTags` ranks "sourcing" as tag #1
//       on every sequence. Joining the top 4 tags into q_keywords yields
//       queries like `"sourcing decommissioning engineer end-state"` —
//       essentially no LinkedIn profile contains the word "sourcing", so
//       Apollo returns 0 hits and the whole pipeline (incl. the SerpAPI /
//       Gemini web-signal enrichment) never executes.
//
//   (2) Over-narrow top-4. Even after stripping junk, four esoteric DOE
//       tokens AND-ed together (e.g. "marssim safstor decommissioning
//       segmentation") still routinely return 0.
//
// Fix: strip a curated list of template-language tokens from the q_keywords
// build set ONLY (tagsJson stays intact for scoring/drafting), then try a
// graceful-degrade ladder: top-4 → top-2 → role title. First non-empty
// Apollo response wins. If the whole ladder comes up empty, fall back to
// SerpAPI candidate discovery (below) before giving up.
const QUERY_STOP_TOKENS = new Set([
  // Template-opener artifacts ("Sourcing a...")
  "sourcing",
  // Brief-prose verbs that never appear on LinkedIn profile titles/headlines
  "owns", "drives", "leads", "performs", "implements", "manages", "integrates",
  "develops", "designs", "modifies", "supports", "authoring", "estimating",
  "generates", "participation", "oversight", "responsible", "building",
  "mentors", "translates", "documents", "executes",
  // Generic nouns that bloat the AND-filter without adding precision
  "site", "program", "programs", "facility", "facilities", "operations",
  "environments", "projects", "evolutions", "activities",
  // Filler from years-of-experience phrases ("15+ yrs")
  "yrs", "plus", "later", "earlier", "across",
]);

function filterQueryTokens(tags: string[]): string[] {
  return tags.filter((t) => !QUERY_STOP_TOKENS.has(t));
}

function buildApolloKeywordLadder(tags: string[], roleTitle: string): string[] {
  const clean = filterQueryTokens(tags);
  const ladder: string[] = [];
  if (clean.length >= 4) ladder.push(clean.slice(0, 4).join(" "));
  if (clean.length >= 2) ladder.push(clean.slice(0, 2).join(" "));
  const rt = roleTitle.trim();
  if (rt) ladder.push(rt);
  // Dedup adjacent identical entries (1-tag scout, role-title overlap, etc).
  return Array.from(new Set(ladder));
}

/**
 * Last-resort candidate discovery via SerpAPI when Apollo is empty across
 * the full keyword ladder. Scrapes public LinkedIn profile snippets via
 * Google search and parses Name / Title / Company out of LinkedIn's
 * canonical title format ("<Name> - <Title> - <Company> | LinkedIn").
 *
 * Returns records shaped like Apollo's `people[]` so the downstream
 * upsert/score/draft loop runs unchanged. Email is null — the operator
 * still reveals via Hunter later.
 *
 * Fail-soft: any SerpAPI error returns []. Caller decides what to do
 * with an empty fallback (see the "no candidates" failure path below).
 */
async function serpDiscoverCandidates(
  roleTitle: string,
  topTechTags: string[],
): Promise<any[]> {
  const rt = roleTitle.trim();
  if (!rt) return [];
  const { serp } = await import("../lib/webSearch.js");
  const tagPart = filterQueryTokens(topTechTags).slice(0, 2).join(" ");
  const query = `site:linkedin.com/in "${rt}" ${tagPart}`.trim().slice(0, 200);
  const r = await serp(query, { num: 10 });
  if (!r.ok) return [];

  const out: any[] = [];
  const seen = new Set<string>();
  for (const hit of r.data.organic) {
    if (!hit.link) continue;
    if (!/linkedin\.com\/in\//i.test(hit.link)) continue;
    // Canonicalize before dedupe/id-build. Google returns the same LinkedIn
    // profile with drifting tracking params, trailing slashes, and
    // www-vs-bare host across runs — if we used the raw URL the unique
    // index (source, external_id) would never fire and we'd accumulate one
    // duplicate per re-run. canonicalLinkedinUrl is total, never throws.
    const canonical = canonicalLinkedinUrl(hit.link);
    if (seen.has(canonical)) continue;
    const parsed = parseLinkedinHit(hit.title ?? "", hit.link);
    if (!parsed) continue;
    seen.add(canonical);
    out.push({
      // Stable external_id keyed on the canonical URL so re-running the
      // scout upserts the same row rather than inserting a near-duplicate.
      id: `serp:${canonical}`,
      name: parsed.fullName,
      first_name: parsed.firstName,
      last_name: parsed.lastName,
      title: parsed.title,
      headline: hit.snippet ?? null,
      email: null,
      email_status: null,
      linkedin_url: canonical,
      organization: parsed.companyName ? { name: parsed.companyName } : null,
      city: null, state: null, country: null,
      skills: null,
      summary: hit.snippet ?? null,
    });
  }
  return out;
}

/**
 * Reduce a LinkedIn profile URL to a stable canonical form for dedupe + id
 * use. Drops scheme variance (we always emit https), www vs bare host,
 * trailing slash, query string, and hash fragment; lower-cases the slug
 * since LinkedIn treats `/in/Jane-Doe` and `/in/jane-doe` as the same
 * profile. Total function — on any parse failure returns the input
 * unchanged so a single weird URL never aborts the SerpAPI fallback batch.
 */
function canonicalLinkedinUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    let host = u.hostname.toLowerCase();
    if (host.startsWith("www.")) host = host.slice(4);
    // Keep only /in/<slug> — strip any /in/<slug>/<detail> sub-paths
    // (LinkedIn detail pages like /detail/contact-info reuse the profile).
    const m = u.pathname.match(/^\/in\/([^/]+)/i);
    if (!m) return raw;
    const slug = decodeURIComponent(m[1]).toLowerCase().replace(/\/+$/, "");
    return `https://${host}/in/${slug}`;
  } catch {
    return raw;
  }
}

/**
 * Parse a LinkedIn SERP hit into a candidate record. Two-stage strategy so we
 * don't silently discard valid profiles when Google's snippet doesn't follow
 * the canonical "<Name> - <Title> - <Company> | LinkedIn" format:
 *
 *   Stage 1: Split the title on " | LinkedIn" then on " - " /" – " /" · ".
 *     Segments are: [name, title?, company?]. This is lenient about
 *     hyphenated names ("Anne-Marie Doe"), em-dashes, mid-dot separators,
 *     and titles that contain dashes ("Sr. Engineer - Decommissioning").
 *
 *   Stage 2: If the title is missing/garbled, derive the name from the URL
 *     slug (`/in/jane-doe-12345` → "Jane Doe"). We still emit the candidate
 *     so the downstream scoring loop can rank them — title is just null.
 *
 * Either stage must produce a name with ≥2 word components, else we skip
 * (single-word names are almost always usernames, not real people).
 */
function parseLinkedinHit(rawTitle: string, url: string): {
  fullName: string;
  firstName: string;
  lastName: string | null;
  title: string | null;
  companyName: string | null;
} | null {
  const t = rawTitle.replace(/\s+/g, " ").trim();

  // Stage 1: structured title parse — only attempted when Google actually
  // gave us a canonical LinkedIn-shaped title (suffix "| LinkedIn"). Without
  // this guard, an off-format snippet would get parsed as a name.
  let fullName: string | null = null;
  let title: string | null = null;
  let companyName: string | null = null;
  // Anchored to end-of-string so a stray '| LinkedIn' appearing mid-snippet
  // (e.g. inside a quoted post excerpt) doesn't fool us into treating an
  // off-format title as canonical.
  const linkedinSuffixMatch = t.match(/^(.*?)\s*\|\s*LinkedIn\s*$/i);
  const titleWithoutSuffix = linkedinSuffixMatch ? linkedinSuffixMatch[1].trim() : "";
  if (titleWithoutSuffix) {
    // Split on ASCII hyphen surrounded by whitespace, en-dash, em-dash, or
    // middle dot. Hyphens INSIDE a token ("Anne-Marie") are preserved.
    const segments = titleWithoutSuffix.split(/\s+[-–—·]\s+/).map((s) => s.trim()).filter(Boolean);
    if (segments.length >= 1 && segments[0].split(/\s+/).length >= 2) {
      fullName = segments[0];
      title = segments[1] ?? null;
      companyName = segments[2] ?? null;
    }
  }

  // Stage 2: URL-slug fallback.
  if (!fullName) {
    const slugMatch = url.match(/\/in\/([^/?#]+)/i);
    if (slugMatch) {
      // Strip the trailing numeric/hex disambiguator LinkedIn appends, then
      // split on hyphens and title-case each part. Skip if we can't recover
      // at least two name tokens (single-word slugs are usually handles).
      // `decodeURIComponent` throws on malformed percent-escapes — catch
      // and fall back to the raw slug so a single bad URL doesn't abort
      // the whole fallback batch.
      let raw: string;
      try { raw = decodeURIComponent(slugMatch[1]); }
      catch { raw = slugMatch[1]; }
      const slugWords = raw
        .replace(/-?[0-9a-f]{6,}$/i, "")
        .split("-")
        .filter((w) => w.length > 0 && /^[a-z]/i.test(w));
      if (slugWords.length >= 2) {
        fullName = slugWords.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
      }
    }
  }

  if (!fullName) return null;
  const parts = fullName.split(/\s+/);
  if (parts.length < 2) return null;
  return {
    fullName,
    firstName: parts[0],
    lastName: parts.slice(1).join(" ") || null,
    title: title || null,
    companyName: companyName || null,
  };
}

router.post("/recruiter/runs/:id/search-apollo", handle(async (req: Request, res: Response) => {
  const runId = Number(req.params.id);
  if (!Number.isInteger(runId)) { res.status(400).json({ error: "Bad id" }); return; }

  const apiKey = process.env.APOLLO_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: "Apollo not configured",
      detail: "APOLLO_API_KEY is not set on the server. Configure it to enable people search.",
    });
    return;
  }

  // Read the run + sequence once to surface 404s and to grab the sequence
  // tags/weights we'll need below. We do NOT trust this read for the queued
  // check — that's done atomically via the conditional UPDATE below.
  const [runPeek] = await db.select().from(recruiterAgentRunsTable).where(eq(recruiterAgentRunsTable.id, runId)).limit(1);
  if (!runPeek) { res.status(404).json({ error: "Run not found" }); return; }
  const [seq] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, runPeek.sequenceId)).limit(1);
  if (!seq) { res.status(404).json({ error: "Sequence not found" }); return; }
  if (seq.createdBy !== actor(req)) { res.status(404).json({ error: "Sequence not found in your workspace" }); return; }

  // ATOMIC SEQUENCE-LEVEL CLAIM
  // ───────────────────────────────────────────────────────────────────────
  // Two concurrency hazards exist:
  //   (a) Two POSTs on the SAME runId both find status='queued'.
  //   (b) Two POSTs on DIFFERENT queued runs of the SAME sequenceId both
  //       see "no recent attempt" and both call Apollo within the window.
  //
  // We close both with one transaction that:
  //   1) takes a Postgres advisory_xact_lock keyed by sequenceId, which
  //      serialises all concurrent search-apollo calls for that sequence;
  //   2) re-checks hasRecentApolloAttempt INSIDE the lock;
  //   3) atomically claims the run via conditional UPDATE.
  //
  // The lock is released automatically when the transaction commits/rolls
  // back, so it is safe under crashes.
  const claimResult = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw("hashtext('recruiter_seq_' || ")}${seq.id}${sql.raw("::text)")})`);

    // Re-check rate limit INSIDE the lock so a parallel request that already
    // started a run on this sequence is visible.
    const cutoff = new Date(Date.now() - APOLLO_RATE_LIMIT_SECONDS * 1000);
    const [recent] = await tx
      .select({ id: recruiterAgentRunsTable.id })
      .from(recruiterAgentRunsTable)
      .where(and(
        eq(recruiterAgentRunsTable.sequenceId, seq.id),
        sql`${recruiterAgentRunsTable.id} <> ${runId}`,
        sql`${recruiterAgentRunsTable.startedAt} IS NOT NULL`,
        sql`${recruiterAgentRunsTable.startedAt} > ${cutoff}`,
      ))
      .limit(1);
    if (recent) return { kind: "rate_limited" as const };

    // Atomic per-run claim. RETURNING is empty if the run is no longer queued.
    const claimed = await tx.update(recruiterAgentRunsTable)
      .set({ status: "running", startedAt: new Date() })
      .where(and(eq(recruiterAgentRunsTable.id, runId), eq(recruiterAgentRunsTable.status, "queued")))
      .returning({ id: recruiterAgentRunsTable.id });
    if (claimed.length === 0) return { kind: "claim_lost" as const };
    return { kind: "ok" as const };
  });

  if (claimResult.kind === "rate_limited") {
    audit({ action: "run.search-apollo.rate_limited", actor: actor(req), status: "fail", sequenceId: seq.id, runId });
    res.status(429).json({ error: "Rate limited", detail: `Wait ${APOLLO_RATE_LIMIT_SECONDS}s between Apollo searches per scout.` });
    return;
  }
  if (claimResult.kind === "claim_lost") {
    audit({ action: "run.search-apollo.claim_lost", actor: actor(req), status: "fail", sequenceId: seq.id, runId });
    res.status(409).json({ error: "Run is not queueable", detail: `Run #${runId} is already ${runPeek.status === "queued" ? "claimed by another request" : runPeek.status}. Queue a new run instead.` });
    return;
  }

  // Build Apollo query from the sequence brief.
  // Apollo requires the API key in the `X-Api-Key` header (not the JSON body).
  // Passing it in the body returns HTTP 422 INVALID_API_KEY_LOCATION.
  //
  // q_keywords MUST stay tight. Apollo's matcher is AND-ish across whitespace
  // tokens, so stuffing the full 500-char brief in here returns 0 hits even
  // for common roles. We use the already-extracted tag list (curated 5-15
  // meaningful terms from the brief, surfaced in the BEM rubric) capped at
  // the top 4 (see Apollo AND-narrowing note below), and fall back to the
  // role title when a scout has no tags yet (legacy rows / brand-new scouts
  // before extractTags ran).
  const seqTagsForQuery = asTagList(seq.tagsJson);
  // NOTE: we deliberately do NOT pass `person_titles`. Apollo's title filter
  // is near-exact (verified empirically 2026-05-20: searching `person_titles:
  // ["Project Controls Engineer"]` returns 0 candidates while the same
  // keywords with no title filter return 5+). DOE-contractor-style job
  // grades like "Project Controls Engineer 4" don't exist verbatim on
  // LinkedIn profiles, and even normalised forms collapse the result set
  // to empty because of sparse overlap with the keyword pool. Our in-app
  // BEM scoring pass re-ranks the keyword hits using profile title/headline
  // overlap anyway, so we get the same precision without the empty result
  // problem.
  //
  // Build the q_keywords ladder (top-4 → top-2 → role title), with brief-
  // template junk tokens stripped. See `buildApolloKeywordLadder` above for
  // the full rationale on why each rung exists.
  const apolloLadder = buildApolloKeywordLadder(seqTagsForQuery, seq.roleTitle);

  // Structured query: title-variant map + DOE-site→state mapping + vertical
  // org-keyword tagging. Smoke-tested 2026-05 on the Lead-RCT scout (id=6):
  // structured returned 10/10 perfectly-relevant Senior RCTs at Sandia,
  // ORNL, INL, Bartlett Nuclear, Southern Ohio Cleanup, UT-Battelle —
  // while the legacy keyword ladder returned 0. Structured runs FIRST;
  // the keyword ladder remains as a defense-in-depth fallback for scouts
  // whose role title doesn't match the curated TITLE_VARIANT_MAP (the
  // builder degrades to its own q_keywords fallback in that case, so the
  // structured path is a strict superset, but we keep the ladder for
  // belt-and-suspenders during the cutover).
  const structured = briefToApolloQuery({
    roleTitle:    seq.roleTitle,
    brief:        seq.brief ?? "",
    requirements: seq.requirements ?? null,
    tags:         seqTagsForQuery,
    vertical:     seq.vertical ?? null,
    perPage:      APOLLO_PER_PAGE_CAP,
  });

  let apolloJson: any = null;
  let people: any[] = [];
  let sourceTag: "apollo" | "serpapi" = "apollo";
  let lastApolloError: string | null = null;
  let lastApolloHttpStatus: number | null = null;
  // Tracks whether Apollo errored at the network/transport layer (DNS, TLS,
  // fetch timeout). Distinct from HTTP errors (which set lastApolloHttpStatus)
  // and from clean empty results (neither set). A network failure must NOT be
  // masked as "no candidates" if SerpAPI also returns empty — that would hide
  // a real Apollo outage as market emptiness. See the post-fallback branch
  // below for how this is surfaced.
  let apolloNetworkErrored = false;
  const ladderTrace: Array<{ kw: string; hits: number }> = [];
  // Which Apollo strategy actually produced the results, for audit:
  //   "structured" — new title/seniority/location/org-keyword payload
  //   "ladder"     — legacy q_keywords fallback rung that fired
  //   null         — neither produced people (Apollo error or SerpAPI fallback)
  let apolloStrategy: "structured" | "ladder" | null = null;

  // Attempt 1: structured query. One request, no per-rung loop.
  try {
    const r = await fetch("https://api.apollo.io/v1/mixed_people/api_search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": apiKey,
      },
      body: JSON.stringify(structured.query),
    });
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      lastApolloError = `Apollo HTTP ${r.status}: ${text.slice(0, 500)}`;
      // Only auth/quota statuses are fatal for the whole run — those will
      // recur identically on the ladder fallback and on every retry, so
      // failing fast is the honest behaviour. Payload-validation errors
      // (400/422) and transient server errors (5xx) on the *structured*
      // payload should fall through to the legacy keyword ladder; the
      // ladder uses a different (simpler) body shape and may succeed
      // where structured tripped a validator. Architect-flagged 2026-05.
      const fatal = r.status === 401 || r.status === 403 || r.status === 429;
      if (fatal) {
        lastApolloHttpStatus = r.status;
        audit({ action: "run.search-apollo.upstream_error", actor: actor(req), status: "fail", sequenceId: seq.id, runId, httpStatus: r.status, kw: "[structured]" });
      } else {
        audit({ action: "run.search-apollo.structured_soft_error", actor: actor(req), sequenceId: seq.id, runId, httpStatus: r.status, kw: "[structured]" });
      }
    } else {
      const json: any = await r.json();
      const got: any[] = Array.isArray(json?.people) ? json.people : [];
      ladderTrace.push({ kw: "[structured]", hits: got.length });
      console.info(JSON.stringify({
        ts: new Date().toISOString(), type: "AUDIT", action: "run.search-apollo.attempt",
        sequenceId: seq.id, runId, kw: "[structured]", hits: got.length,
        debug: structured.debug,
      }));
      if (got.length > 0) {
        apolloJson = json;
        people = got;
        apolloStrategy = "structured";
      }
    }
  } catch (err) {
    lastApolloError = err instanceof Error ? err.message : String(err);
    apolloNetworkErrored = true;
    audit({ action: "run.search-apollo.network_error", actor: actor(req), status: "fail", sequenceId: seq.id, runId, kw: "[structured]", error: lastApolloError });
  }

  // Attempt 2: legacy keyword ladder — only if structured returned clean-empty
  // (skipped on HTTP/transport errors since those would just repeat).
  if (people.length === 0 && lastApolloHttpStatus === null && !apolloNetworkErrored) {
    for (const kw of apolloLadder) {
      const body = { q_keywords: kw, page: 1, per_page: APOLLO_PER_PAGE_CAP };
      try {
        const r = await fetch("https://api.apollo.io/v1/mixed_people/api_search", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-cache",
            "X-Api-Key": apiKey,
          },
          body: JSON.stringify(body),
        });
        if (!r.ok) {
          const text = await r.text().catch(() => "");
          lastApolloError = `Apollo HTTP ${r.status}: ${text.slice(0, 500)}`;
          lastApolloHttpStatus = r.status;
          audit({ action: "run.search-apollo.upstream_error", actor: actor(req), status: "fail", sequenceId: seq.id, runId, httpStatus: r.status, kw });
          break;
        }
        const json: any = await r.json();
        const got: any[] = Array.isArray(json?.people) ? json.people : [];
        ladderTrace.push({ kw, hits: got.length });
        console.info(JSON.stringify({
          ts: new Date().toISOString(), type: "AUDIT", action: "run.search-apollo.attempt",
          sequenceId: seq.id, runId, kw, hits: got.length,
        }));
        if (got.length > 0) {
          apolloJson = json;
          people = got;
          apolloStrategy = "ladder";
          break;
        }
      } catch (err) {
        lastApolloError = err instanceof Error ? err.message : String(err);
        apolloNetworkErrored = true;
        audit({ action: "run.search-apollo.network_error", actor: actor(req), status: "fail", sequenceId: seq.id, runId, kw, error: lastApolloError });
        break;
      }
    }
  }

  // SerpAPI candidate-discovery fallback. Triggers whenever Apollo returned
  // 0 people — whether from clean empty results across the ladder OR from a
  // transport-layer error. We still try the fallback on a network error so a
  // transient Apollo blip doesn't deny the recruiter every candidate, but
  // we KEEP `apolloNetworkErrored` set so the final failure path below can
  // tell "Apollo had nothing" from "Apollo was down".
  if (people.length === 0 && lastApolloHttpStatus === null) {
    const discovered = await serpDiscoverCandidates(seq.roleTitle, seqTagsForQuery);
    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "run.serpapi_fallback",
      sequenceId: seq.id, runId,
      hits: discovered.length,
      apolloLadder, apolloError: lastApolloError, apolloNetworkErrored,
    }));
    if (discovered.length > 0) {
      people = discovered;
      sourceTag = "serpapi";
    }
  }

  // Honest no-candidate failure path. Three sub-cases, each surfaced
  // distinctly so monitoring and the operator UI can tell them apart:
  //   (a) Apollo HTTP error (bad key, quota) → 502, run failed.
  //   (b) Apollo network error + Serp also empty → 502 degraded, run failed.
  //       (If Serp DID find people we proceed normally; only the truly
  //        unrecoverable case bubbles up as 502.)
  //   (c) Clean empty from both → 200 completed-but-empty with a clear
  //       reason for the operator to tune brief tags.
  if (people.length === 0) {
    if (lastApolloHttpStatus !== null) {
      await db.update(recruiterAgentRunsTable).set({
        status: "failed", completedAt: new Date(),
        error: lastApolloError ?? `Apollo HTTP ${lastApolloHttpStatus}`,
        summaryJson: { provider: "none", apollo_ladder: apolloLadder, ladder_trace: ladderTrace, apollo_http_status: lastApolloHttpStatus },
      }).where(eq(recruiterAgentRunsTable.id, runId));
      res.status(502).json({
        error: "Apollo upstream error",
        status: lastApolloHttpStatus,
        detail: `Apollo returned HTTP ${lastApolloHttpStatus}. See run #${runId} error log for upstream details.`,
      });
      return;
    }
    if (apolloNetworkErrored) {
      const reason = `Apollo transport error (${lastApolloError}); SerpAPI fallback also returned 0. Treating as degraded — retry the run after upstream recovery.`;
      await db.update(recruiterAgentRunsTable).set({
        status: "failed", completedAt: new Date(),
        error: reason,
        summaryJson: { provider: "none", apollo_ladder: apolloLadder, ladder_trace: ladderTrace, apollo_network_errored: true },
      }).where(eq(recruiterAgentRunsTable.id, runId));
      audit({ action: "run.search-apollo.degraded", actor: actor(req), status: "fail", sequenceId: seq.id, runId, reason: lastApolloError });
      res.status(502).json({ error: "Apollo network error", detail: reason });
      return;
    }
    const reason = `No candidates from Apollo across ${apolloLadder.length} keyword variants (${apolloLadder.join(" | ")}) and SerpAPI fallback also returned 0. Tune the brief tags or broaden the role title.`;
    await db.update(recruiterAgentRunsTable).set({
      status: "completed", completedAt: new Date(),
      candidatesFound: 0, draftsCreated: 0,
      error: reason,
      summaryJson: { provider: "none", apollo_ladder: apolloLadder, ladder_trace: ladderTrace },
    }).where(eq(recruiterAgentRunsTable.id, runId));
    audit({ action: "run.search-apollo.no_candidates", actor: actor(req), sequenceId: seq.id, runId, ladder: apolloLadder });
    res.json({ ok: true, candidatesFound: 0, draftsCreated: 0, provider: "none", reason: "no_candidates", detail: reason, apolloLadder });
    return;
  }

  const seqTags = asTagList(seq.tagsJson);
  const weights = asWeightMap(seq.weightsJson);

  // ExPerT must-gate: load this sequence's Must qualifications once. Each
  // candidate's profile-tag set is evaluated against every Must's
  // signalPattern (comma-separated tag tokens). A failure means the
  // candidate becomes a `rejected` draft with `missingMustsJson` populated
  // — still visible in the inbox (so the operator sees who was filtered
  // out) but never composed for outreach.
  const mustQuals = await db.select({
    id: recruiterQualificationsTable.id,
    kind: recruiterQualificationsTable.kind,
    outputNoun: recruiterQualificationsTable.outputNoun,
    signalPattern: recruiterQualificationsTable.signalPattern,
    weight: recruiterQualificationsTable.weight,
  }).from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, seq.id), eq(recruiterQualificationsTable.kind, "must")),
  );
  // BEM context — honor the cached classification, recomputing as a one-time
  // fallback if this scout predates the column (legacy back-fill on read).
  const bemCellWeights = asBemCellWeights(seq.bemCellWeightsJson);
  const cachedClass = asTagClassification(seq.bemClassificationJson);
  // Same freshness rule as /bem — don't score against a stale classification.
  const seqClassification = isClassificationFresh(seqTags, cachedClass)
    && Object.keys(cachedClass).length > 0
    ? cachedClass
    : classifyTags(seqTags).tagToCell;

  // ── PHASE 1: score + upsert contacts, collect a working set. No draft
  //    writes yet — we want to know who the top candidates are before we
  //    spend LLM tokens on draft composition.
  interface Scored {
    p: any;
    fullName: string;
    firstName: string | null;
    contactId: number;
    cTags: string[];
    matchedTags: string[];
    score: number;
    bem: ReturnType<typeof scoreCandidateBEM>;
    flatScore: number;
    signalBoost: number;
    signalMatches: string[];
    baseScorePct: number;
    depthBoost: number;
    depthSignals: string[];
  }
  const scored: Scored[] = [];
  const seqTagSet = new Set(seqTags.map((t) => t.toLowerCase()));

  // ── Compliance gate (Phase 1) ────────────────────────────────────────────
  // All candidates are upserted as contacts for tracking visibility. The
  // email/suppression gates control CONTACTABILITY (drafting/sending) not
  // PERSISTENCE. Gated candidates produce "rejected" message rows so the
  // recruiter can see WHO was dropped and why in the Candidates Found panel.
  let droppedInvalidEmail = 0;
  let droppedSuppressed = 0;
  let droppedClosedPipeline = 0;
  let droppedForeignOwner = 0;
  // Track every candidate that actually produces a message row (rejected OR
  // draft). This is what the "Candidates Found" badge should reflect — the
  // raw Apollo count (people.length) is misleading when email-gate drops
  // candidates silently, making the badge say 25 while the panel shows 0.
  let candidatesInserted = 0;
  const { validateEmail } = await import("../services/emailValidation.js");
  const { isSuppressed } = await import("../services/suppressions.js");

  for (const p of people) {
    const fullName = (p.name as string) || `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();
    if (!fullName) continue;
    const externalId = (p.id as string) ?? null;

    // ── Email confidence map ──────────────────────────────────────────────
    // Apollo's `email_status` ('verified'|'guessed'|'likely_to_engage'|...)
    // maps to a 0–100 confidence we feed into validateEmail() so "guessed"
    // addresses get filtered out at the configured MIN_CONFIDENCE floor.
    const apolloConfidence = p.email_status === "verified" ? 95
      : p.email_status === "likely_to_engage" ? 70
      : p.email_status === "guessed" ? 50
      : null;
    const ev = await validateEmail(p.email ?? null, apolloConfidence);

    // ── Upsert contact unconditionally ───────────────────────────────────
    // We persist the contact regardless of email validity so that email-gated
    // candidates still appear in the "Candidates Found" panel (as rejected
    // rows) and the recruiter can see WHO was dropped and why. The gate
    // enforces contactability for SENDING — not for tracking visibility.
    const contactValues = {
      fullName,
      firstName: p.first_name ?? null,
      lastName: p.last_name ?? null,
      title: p.title ?? null,
      email: p.email ?? null,
      linkedinUrl: p.linkedin_url ?? null,
      companyName: p.organization?.name ?? null,
      location: [p.city, p.state, p.country].filter(Boolean).join(", ") || null,
      source: sourceTag,
      externalId,
      emailConfidence: apolloConfidence,
      emailStatus: ev.status,
      emailValidatedAt: new Date(),
      enrichmentRaw: p,
      ownerEmail: actor(req),
    };
    let contactId: number | null = null;
    if (externalId) {
      // Atomic upsert against the recruiting_contacts_source_extid_unique
      // partial index. On conflict we refresh enrichment + title/company in
      // case Apollo returned a more recent profile, but keep the original
      // owner and email-confidence (email can disappear from a free Apollo
      // re-fetch — don't downgrade what Hunter has already verified).
      const [upserted] = await db.insert(recruitingContactsTable)
        .values(contactValues)
        .onConflictDoUpdate({
          target: [recruitingContactsTable.source, recruitingContactsTable.externalId],
          // Partial-index inference: the conflict target predicate MUST match
          // the index's WHERE clause, otherwise Postgres throws
          // "no unique or exclusion constraint matching the ON CONFLICT
          // specification". Mirror recruiting_contacts_source_extid_unique.
          targetWhere: sql`external_id IS NOT NULL`,
          setWhere: eq(recruitingContactsTable.ownerEmail, actor(req)),
          set: {
            fullName: contactValues.fullName,
            firstName: contactValues.firstName,
            lastName: contactValues.lastName,
            title: contactValues.title,
            linkedinUrl: contactValues.linkedinUrl,
            companyName: contactValues.companyName,
            location: contactValues.location,
            enrichmentRaw: contactValues.enrichmentRaw,
            email: contactValues.email,
            emailConfidence: contactValues.emailConfidence,
            emailStatus: contactValues.emailStatus,
            emailValidatedAt: contactValues.emailValidatedAt,
            updatedAt: new Date(),
          },
        })
        .returning({ id: recruitingContactsTable.id });
      contactId = upserted?.id ?? null;
    } else {
      const [inserted] = await db.insert(recruitingContactsTable)
        .values(contactValues)
        .returning({ id: recruitingContactsTable.id });
      contactId = inserted!.id;
    }

    // Materialize every discovered person, including email-gated candidates.
    // The pipeline is an owner-scoped durable discovery ledger; it is not an
    // outbound action and does not depend on draft approval.
    if (contactId === null) { droppedForeignOwner++; continue; }
    const recordedPipeline = (await getCandidatePipeline(actor(req), [contactId])).get(contactId) ?? [];
    if (candidateClosed(recordedPipeline)) {
      droppedClosedPipeline++;
      await db.insert(recruiterMessagesTable).values({
        sequenceId: seq.id, contactId, runId, channel: "email",
        subject: `[Recorded pipeline closed] ${seq.roleTitle}`,
        bodyMd: `No outreach drafted. Current recorded pipeline: ${recordedPipeline.map((fact) =>
          `${fact.stage}${fact.jobTitle ? ` (${fact.jobTitle})` : ""}`).join(", ")}.`,
        status: "rejected", candidateScore: 0, failureReason: "recorded_pipeline_closed",
      });
      candidatesInserted++;
      continue;
    }
    await materializeRunCandidate(contactId, actor(req));

    // ── Gate 1: must have a syntactically/DNS-valid email ────────────────
    if (ev.status !== "valid") {
      droppedInvalidEmail += 1;
      await db.insert(recruiterMessagesTable).values({
        sequenceId: seq.id,
        contactId,
        runId,
        channel: "email",
        subject: `[gated] ${seq.roleTitle} — email unavailable`,
        bodyMd: `Candidate visible but not contactable by email: status=${ev.status}${ev.reason ? ` (${ev.reason})` : ""}.`,
        status: "rejected",
        failureReason: `invalid_email:${ev.status}`,
      });
      candidatesInserted += 1;
      continue;
    }
    // ── Gate 2: not suppressed on the email channel ──────────────────────
    if (await isSuppressed({ email: p.email, channel: "email" })) {
      droppedSuppressed += 1;
      await db.insert(recruiterMessagesTable).values({
        sequenceId: seq.id,
        contactId,
        runId,
        channel: "email",
        subject: `[gated] ${seq.roleTitle} — suppressed`,
        bodyMd: `Candidate is on the email suppression list and cannot be contacted.`,
        status: "rejected",
        failureReason: "suppressed",
      });
      candidatesInserted += 1;
      continue;
    }
    const storedCandidate = await getStoredCandidateResumeFit(actor(req), contactId, seqTags);
    const profileTags = profileToTags({
      title: p.title ?? null,
      headline: p.headline ?? null,
      skills: Array.isArray(p.skills) ? p.skills : null,
      summary: p.summary ?? null,
      companyName: p.organization?.name ?? null,
      extraText: buildEnrichmentHaystack(p),
    });
    // Retained resumes enrich candidate signals; learned Scout weights and Must gates still govern.
    const cTags = [...new Set([...profileTags, ...(storedCandidate?.matched ?? [])])];

    // ExPerT must-gate. If this scout defines any Must qualifications with
    // signalPatterns and the candidate's tags don't satisfy them all, we
    // write a `rejected` draft instead of continuing to scoring/LLM. Honest
    // about the filter: the row is still visible in the inbox so the
    // operator can audit who was gated out and tune the Must patterns.
    if (mustQuals.length > 0) {
      const gate = evaluateMustGate(cTags, mustQuals);
      if (!gate.passed) {
        const missing = mustQuals
          .filter((q) => gate.missingMustIds.includes(q.id))
          .map((q) => ({ id: q.id, outputNoun: q.outputNoun }));
        await db.insert(recruiterMessagesTable).values({
          sequenceId: seq.id,
          contactId,
          runId,
          channel: "email",
          subject: `[gated] ${seq.roleTitle} — missing must qualifications`,
          bodyMd: `Candidate gated out by ${missing.length} unmet Must qualification(s): ${missing.map((m) => m.outputNoun).join("; ")}.`,
          status: "rejected",
          failureReason: `missing_must:${missing.map((m) => m.id).join(",")}`,
          missingMustsJson: missing,
        });
        console.info(JSON.stringify({
          ts: new Date().toISOString(), type: "AUDIT", action: "run.must_gate.reject",
          sequenceId: seq.id, runId, contactId,
          missingMustIds: gate.missingMustIds,
        }));
        candidatesInserted += 1;
        continue;
      }
    }

    const matchedTags = cTags.filter((t) => seqTagSet.has(t.toLowerCase()));
    const flatScore = scoreCandidate(cTags, seqTags, weights);
    // Signal-weighted boost — additive on top of the learned tag score.
    // Rewards Apollo profiles whose title/org/seniority match the same
    // signals the structured Apollo query filtered on. Gated to the
    // Apollo provider only: SerpAPI candidates parse title/company from
    // LinkedIn snippet titles which are far noisier than Apollo's
    // structured fields, and conflating the two would silently advantage
    // a less reliable source. Architect-flagged 2026-05. See
    // scoreApolloSignals() for the weighting rationale.
    const signals = sourceTag === "apollo"
      ? scoreApolloSignals(p, structured.query)
      : { boost: 0, matches: [] as string[] };
    // Unified 0-100 fit: normalize the learned weight-sum (preserves
    // accept/reject feedback) to a percentage of this scout's max possible
    // weight, then layer the SAME depth/seniority boost resume candidates get
    // (services/depthBoost.ts). Sourced and resume candidates now share one
    // comparable 0-100 scale.
    const fit = unifiedSourcedFit({
      flatScore,
      signalBoost: signals.boost,
      maxPossibleWeight: maxPossibleWeight(seqTags, weights),
      matchedCount: matchedTags.length,
      profile: p,
    });
    const score = Math.min(100, fit.baseScorePct + Math.max(fit.boost, storedCandidate?.boost ?? 0));
    // BEM hard floor: pass the reachability context so unreachable
    // candidates short-circuit to total=0 (defense-in-depth — the gate
    // above already dropped them, but BEM is reused on other paths).
    const bem = scoreCandidateBEM(cTags, seqTags, weights, bemCellWeights, seqClassification, {
      email: p.email ?? null,
      emailStatus: "valid",
    });
    scored.push({ p, fullName, firstName: p.first_name ?? null, contactId, cTags, matchedTags, score, bem, flatScore, signalBoost: signals.boost, signalMatches: signals.matches, baseScorePct: fit.baseScorePct, depthBoost: Math.max(fit.boost, storedCandidate?.boost ?? 0), depthSignals: [...fit.signals, ...(storedCandidate?.signals ?? []), ...(storedCandidate ? [`Candidate resume vault version ${storedCandidate.resumeId}`] : [])] });
  }

  // Structured funnel-loss audit. The recruiter's "always find qualified
  // leads" rule is only enforceable if we can see where leads are being
  // dropped — this log lets them tune Apollo filters or the confidence
  // floor when a run yields too few qualified candidates.
  console.info(JSON.stringify({
    ts: new Date().toISOString(), type: "AUDIT", action: "run.ingestion_funnel",
    sequenceId: seq.id, runId,
    attempted: people.length,
    qualified: scored.length,
    droppedInvalidEmail,
    droppedSuppressed,
    droppedClosedPipeline,
    droppedForeignOwner,
  }));

  // ── PHASE 2: pick the top-N for LLM drafting, compose prompts in parallel.
  //    Budget cap (env-tunable) protects the request budget against the
  //    Replit edge-proxy ~60s timeout. Anything outside top-N gets the
  //    deterministic template — never blank, never fake.
  const llmCapRaw = Number(process.env.RECRUITER_LLM_DRAFTS_PER_RUN_MAX);
  const llmCap = Number.isFinite(llmCapRaw) && llmCapRaw >= 0 ? Math.floor(llmCapRaw) : 6;
  const sortedIdx = scored
    .map((s, idx) => ({ idx, score: s.score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, llmCap)
    .map((x) => x.idx);
  const llmTargets = new Set<number>(sortedIdx);

  // Top learned tags (weights > 1, sorted desc) — surface only when the
  // recruiter has actually given feedback, so the prompt knows what THIS
  // scout has been trained to value.
  const topLearnedTags = Object.entries(weights)
    .filter(([, w]) => w > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  const recruiterName = actor(req);
  const hasLlmKey = isRecruitingDraftModelConfigured();

  // RAG-lite: pull up to 3 DOE-decommissioning JD entries whose tokens
  // overlap this scout's brief tags. Shared across all candidates in the
  // run (the brief is the same), so we fetch once. Returns [] on any error.
  const jdSnippets = await pickRelevantJdSnippets(seqTags, { limit: 3, minOverlap: 2 });
  if (jdSnippets.length > 0) {
    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "run.jd_rag",
      sequenceId: seq.id, runId, snippetCount: jdSnippets.length,
      titles: jdSnippets.map((s) => s.title),
    }));
  }

  type DraftOut = { subject: string; bodyMd: string; source: "llm" | "template"; provider?: string };
  const drafts: Map<number, DraftOut> = new Map();

  if (hasLlmKey && llmTargets.size > 0) {
    // Per-candidate public web signal. Budget cap: 15 SerpAPI calls per
    // scout run (~$0.075 at current pricing) — beyond that we fall back
    // to drafting without web enrichment for the tail of the target set.
    // The drafter is fail-soft: composeDraftPrompt renders a "no public
    // web signal available" placeholder when webSignal is null/missing.
    const WEB_SIGNAL_CAP = 15;
    const { fetchCandidateWebSignal } = await import("../services/recruiterWebSignal.js");
    const targetIdxs = Array.from(llmTargets);
    const webEnrichedIdxs = new Set(targetIdxs.slice(0, WEB_SIGNAL_CAP));
    const webSignalByIdx = new Map<number, Awaited<ReturnType<typeof fetchCandidateWebSignal>>>();
    if (webEnrichedIdxs.size > 0) {
      const fetches = Array.from(webEnrichedIdxs).map(async (idx) => {
        const s = scored[idx];
        const sig = await fetchCandidateWebSignal({
          fullName: s.fullName,
          companyName: s.p.organization?.name ?? null,
          title: s.p.title ?? null,
        });
        webSignalByIdx.set(idx, sig);
      });
      await Promise.allSettled(fetches);
      console.warn(JSON.stringify({
        ts: new Date().toISOString(), type: "AUDIT", action: "run.web_signal",
        sequenceId: seq.id, runId,
        requested: webEnrichedIdxs.size,
        enriched: Array.from(webSignalByIdx.values()).filter((v) => v).length,
        cappedAt: WEB_SIGNAL_CAP,
        totalLlmTargets: targetIdxs.length,
      }));
    }

    const calls = targetIdxs.map(async (idx) => {
      const s = scored[idx];
      // Top 2 BEM cells by weighted score that the candidate actually hit.
      const topBemCells = (Object.entries(s.bem.perCellWeighted) as [BemCell, number][])
        .filter(([cell, w]) => w > 0 && (s.bem.perCellMatches[cell] ?? 0) > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([code, weighted]) => ({ code, weighted, matches: s.bem.perCellMatches[code] ?? 0 }));

      const messages = composeDraftPrompt({
        sequence: { roleTitle: seq.roleTitle, brief: seq.brief, requirements: seq.requirements ?? null },
        candidate: {
          fullName: s.fullName,
          firstName: s.firstName,
          title: s.p.title ?? null,
          companyName: s.p.organization?.name ?? null,
          location: [s.p.city, s.p.state, s.p.country].filter(Boolean).join(", ") || null,
          linkedinUrl: s.p.linkedin_url ?? null,
          headline: s.p.headline ?? null,
        },
        matchedTags: s.matchedTags,
        topLearnedTags,
        topBemCells,
        recruiterName,
        jdSnippets,
        webSignal: webSignalByIdx.get(idx) ?? null,
      });
      try {
        const r = await chatWithFallback(messages, "openai", "grok-fast", {
          jsonMode: true, temperature: 0.3, maxTokens: 500, timeoutMs: 12_000,
        });
        const parsed = parseDraftResponse(r.json);
        if (!parsed) return { idx, ok: false as const, reason: "json_parse_failed" };
        return { idx, ok: true as const, draft: { ...parsed, source: "llm" as const, provider: r.provider } };
      } catch (err) {
        return { idx, ok: false as const, reason: err instanceof Error ? err.message : String(err) };
      }
    });
    const results = await Promise.allSettled(calls);
    for (const r of results) {
      if (r.status === "fulfilled" && r.value.ok) {
        drafts.set(r.value.idx, r.value.draft);
      } else if (r.status === "fulfilled") {
        console.warn(JSON.stringify({
          ts: new Date().toISOString(), type: "AUDIT", action: "draft.llm_fallback",
          sequenceId: seq.id, runId, idx: r.value.idx, reason: r.value.reason,
        }));
      } else {
        console.warn(JSON.stringify({
          ts: new Date().toISOString(), type: "AUDIT", action: "draft.llm_fallback",
          sequenceId: seq.id, runId, reason: r.reason instanceof Error ? r.reason.message : String(r.reason),
        }));
      }
    }
  }

  // ── PHASE 3: write all drafts (LLM body if we got one, template otherwise).
  let draftsCreated = 0;
  let llmDrafts = 0;
  for (let i = 0; i < scored.length; i++) {
    const s = scored[i];
    const llm = drafts.get(i);
    let out: DraftOut;
    if (llm) {
      out = llm;
      llmDrafts += 1;
    } else {
      const subject = `${seq.roleTitle} — quick note from Kojie.works`;
      const bodyMd = [
        `Hi ${s.firstName ?? s.fullName.split(" ")[0]},`,
        ``,
        `I came across your background ${s.p.title ? `as ${s.p.title}` : ""}${s.p.organization?.name ? ` at ${s.p.organization.name}` : ""} and wanted to reach out about a ${seq.roleTitle} brief I'm running.`,
        ``,
        `${seq.brief.slice(0, 600)}`,
        ``,
        `If this isn't a fit, no worries — feel free to ignore. If it could be, would you be open to a 15-minute call this week?`,
        ``,
        `Thanks,`,
        recruiterName,
      ].join("\n");
      out = { subject, bodyMd, source: "template" };
    }
    await db.insert(recruiterMessagesTable).values({
      sequenceId: seq.id,
      contactId: s.contactId,
      runId,
      channel: "email",
      subject: out.subject,
      bodyMd: out.bodyMd,
      candidateScore: Math.round(s.score),
      status: "draft",
    });
    console.info(JSON.stringify({
      ts: new Date().toISOString(),
      type: "AUDIT",
      action: "draft.score",
      sequenceId: seq.id, runId, contactId: s.contactId,
      flatScore: s.flatScore,
      signalBoost: s.signalBoost,
      signalMatches: s.signalMatches,
      baseScorePct: s.baseScorePct,
      depthBoost: s.depthBoost,
      depthSignals: s.depthSignals,
      totalScore: s.score,
      bemTotal: s.bem.total,
      bemPerCellWeighted: s.bem.perCellWeighted,
      bemPerCellMatches: s.bem.perCellMatches,
      draftSource: out.source,
      llmProvider: out.provider,
    }));
    draftsCreated += 1;
    candidatesInserted += 1;
  }
  console.info(JSON.stringify({
    ts: new Date().toISOString(), type: "AUDIT", action: "run.draft_mix",
    sequenceId: seq.id, runId,
    totalDrafts: draftsCreated, llmDrafts, templateDrafts: draftsCreated - llmDrafts,
    llmCap, hasLlmKey,
  }));

  await db.update(recruiterAgentRunsTable).set({
    status: "completed",
    completedAt: new Date(),
    candidatesFound: candidatesInserted,
    draftsCreated,
    summaryJson: {
      provider: sourceTag,
      // Apollo returns `total_entries` at the top level of the response in
      // the current `/v1/mixed_people/api_search` endpoint; older docs put
      // it under `pagination`. Read both so neither shape regresses this
      // field to null. (Fixed 2026-05 after the structured-query smoke
      // test confirmed top-level placement.)
      apollo_total: apolloJson?.total_entries ?? apolloJson?.pagination?.total_entries ?? null,
      apollo_strategy: apolloStrategy,
      apollo_structured_debug: structured.debug,
      apollo_ladder: apolloLadder,
      ladder_trace: ladderTrace,
      page: 1, per_page: APOLLO_PER_PAGE_CAP,
    },
  }).where(eq(recruiterAgentRunsTable.id, runId));

  audit({ action: "run.search-apollo.complete", actor: actor(req), sequenceId: seq.id, runId, candidatesFound: candidatesInserted, draftsCreated, provider: sourceTag });
  res.json({ ok: true, candidatesFound: candidatesInserted, draftsCreated, provider: sourceTag });
}));

// ── Messages (drafts → approved → sent) ────────────────────────────────────

router.get("/recruiter/messages", handle(async (req: Request, res: Response) => {
  const owner = getUserEmail(req);
  if (!owner || owner.startsWith("unverified:")) { res.status(401).json({ error: "Verified account required" }); return; }
  const sequenceId = req.query.sequenceId ? Number(req.query.sequenceId) : null;
  const status = typeof req.query.status === "string" ? req.query.status : null;
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  const beforeId = req.query.beforeId === undefined ? null : Number(req.query.beforeId);
  const limit = req.query.limit === undefined ? 200 : Number(req.query.limit);
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 200 ||
      (beforeId !== null && (!Number.isSafeInteger(beforeId) || beforeId <= 0 || offset !== 0))) {
    res.status(400).json({ error: "Bad pagination" }); return;
  }
  const conditions: ReturnType<typeof eq>[] = [];
  if (sequenceId !== null) {
    if (!Number.isInteger(sequenceId)) { res.status(400).json({ error: "Bad sequenceId" }); return; }
    conditions.push(eq(recruiterMessagesTable.sequenceId, sequenceId));
  }
  if (status) conditions.push(eq(recruiterMessagesTable.status, status));
  if (beforeId !== null) conditions.push(lt(recruiterMessagesTable.id, beforeId));
  // Both relationships must belong to this operator. A globally deduplicated
  // Apollo ID must never expose a different owner's contact through a scout.
  conditions.push(sql`lower(${recruiterSequencesTable.createdBy}) = ${owner}`);
  conditions.push(sql`lower(${recruitingContactsTable.ownerEmail}) = ${owner}`);
  // Left-join contact + scout so the Inbox UI can render candidate name,
  // company and scout title without an N+1 client roundtrip.
  const rows = await db
    .select({
      id: recruiterMessagesTable.id,
      sequenceId: recruiterMessagesTable.sequenceId,
      contactId: recruiterMessagesTable.contactId,
      runId: recruiterMessagesTable.runId,
      followupOfId: recruiterMessagesTable.followupOfId,
      channel: recruiterMessagesTable.channel,
      subject: recruiterMessagesTable.subject,
      bodyMd: recruiterMessagesTable.bodyMd,
      status: recruiterMessagesTable.status,
      candidateScore: recruiterMessagesTable.candidateScore,
      approvedBy: recruiterMessagesTable.approvedBy,
      approvedAt: recruiterMessagesTable.approvedAt,
      sentAt: recruiterMessagesTable.sentAt,
      resendMessageId: recruiterMessagesTable.resendMessageId,
      inReplyToId: recruiterMessagesTable.inReplyToId,
      failureReason: recruiterMessagesTable.failureReason,
      missingMustsJson: recruiterMessagesTable.missingMustsJson,
      createdAt: recruiterMessagesTable.createdAt,
      // Triage fields (inbound only — null for drafts/sent/etc).
      intentLabel: recruiterMessagesTable.intentLabel,
      intentConfidence: recruiterMessagesTable.intentConfidence,
      intentRationale: recruiterMessagesTable.intentRationale,
      suggestedReplyMd: recruiterMessagesTable.suggestedReplyMd,
      triagedAt: recruiterMessagesTable.triagedAt,
      contactFullName: recruitingContactsTable.fullName,
      contactEmail: recruitingContactsTable.email,
      contactTitle: recruitingContactsTable.title,
      contactCompanyName: recruitingContactsTable.companyName,
      contactEnrichmentRaw: recruitingContactsTable.enrichmentRaw,
      // Phase 1 channel-compliance fields. Exposed so the inbox card can
      // render badges and disable Send for unsendable rows. The list-time
      // WHERE below also drops hard-invalid contacts as defense in depth.
      contactEmailStatus: recruitingContactsTable.emailStatus,
      contactPhoneE164: recruitingContactsTable.phoneE164,
      contactSmsConsentAt: recruitingContactsTable.smsConsentAt,
      scoutName: recruiterSequencesTable.name,
      scoutRoleTitle: recruiterSequencesTable.roleTitle,
    })
    .from(recruiterMessagesTable)
    .leftJoin(recruitingContactsTable, eq(recruitingContactsTable.id, recruiterMessagesTable.contactId))
    .leftJoin(recruiterSequencesTable, eq(recruiterSequencesTable.id, recruiterMessagesTable.sequenceId))
    .where(conditions.length ? and(...conditions) : undefined)
    // NOTE on Phase 1 list-time filtering:
    // We deliberately do NOT hide unsendable contacts here. Drafts that
    // lack a valid email are exactly what powers the "reveal emails"
    // banner workflow — hiding them would break the operator's path to
    // promoting them to sendable. Sent/inbound history for legacy
    // unknown contacts must also stay visible (you can't audit what you
    // can't see). Enforcement instead lives at:
    //   - approve-and-send handler (returns 409 unless email_status='valid' and not suppressed)
    //   - BEM scoring (capacity-cell floor → 0 for unreachable)
    //   - Inbox card/dialog (Approve & Send disabled with explanatory tooltip + badges)
    // This gives defense-in-depth on the *action* while preserving
    // operator visibility on the *state*.
    // An ID cursor is stable during concurrent scout inserts and gives ties in
    // createdAt a deterministic order. New rows land above the first page.
    .orderBy(desc(recruiterMessagesTable.id))
    .limit(limit + 1)
    .offset(offset);
  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);

  // ── Inline Desired-hit preview ──────────────────────────────────────────
  // Cheap per-row tag-overlap score so the Inbox can show "60% of Desired"
  // next to each card BEFORE the operator interviews. Batched fetch of all
  // qualifications for the sequences present in this response (one query)
  // so we don't N+1 the DB no matter how full the inbox is.
  const seqIds = Array.from(new Set(pageRows.map((r) => r.sequenceId)));
  const qualRows = seqIds.length
    ? await db.select({
        id: recruiterQualificationsTable.id,
        sequenceId: recruiterQualificationsTable.sequenceId,
        kind: recruiterQualificationsTable.kind,
        outputNoun: recruiterQualificationsTable.outputNoun,
        signalPattern: recruiterQualificationsTable.signalPattern,
        weight: recruiterQualificationsTable.weight,
      }).from(recruiterQualificationsTable)
        .where(inArray(recruiterQualificationsTable.sequenceId, seqIds))
    : [];
  const qualsBySeq = new Map<number, typeof qualRows>();
  for (const q of qualRows) {
    const arr = qualsBySeq.get(q.sequenceId) ?? [];
    arr.push(q); qualsBySeq.set(q.sequenceId, arr);
  }

  // Batch suppression lookup: one query for all emails on the page, then
  // tag each row. Avoids N+1 against recruiting_suppressions.
  const emailsLower = Array.from(new Set(
    pageRows.map((r) => (r.contactEmail ? r.contactEmail.trim().toLowerCase() : null))
        .filter((e): e is string => !!e)
  ));
  const suppressedSet = new Set<string>();
  if (emailsLower.length > 0) {
    // Drizzle's `sql` tag expands a JS array into a comma-separated list of
    // bind params (`$1, $2, …`), not a single Postgres array — so the prior
    // `= ANY(${arr}::text[])` produced an invalid `(...)::text[]` tuple cast
    // and 500'd the entire Inbox page. Rewrite as `IN (…)` and bind each
    // value individually via sql.join so the placeholder list is valid.
    const emailParams = sql.join(emailsLower.map((e) => sql`${e}`), sql`, `);
    const sup = await db.execute(sql`
      SELECT lower(email) AS email
      FROM recruiting_suppressions
      WHERE channel IN ('email', 'all')
        AND email IS NOT NULL
        AND lower(email) IN (${emailParams})
    `);
    for (const row of sup.rows as { email: string }[]) suppressedSet.add(row.email);
  }

  const messages = pageRows.map((r) => {
    const enrich = (r.contactEnrichmentRaw ?? {}) as any;
    const cTags = profileToTags({
      title: enrich.title ?? r.contactTitle ?? null,
      headline: enrich.headline ?? null,
      skills: Array.isArray(enrich.skills) ? enrich.skills : null,
      summary: enrich.summary ?? null,
      companyName: enrich.organization?.name ?? r.contactCompanyName ?? null,
      extraText: buildEnrichmentHaystack(enrich),
    });
    const quals = (qualsBySeq.get(r.sequenceId) ?? []).map((q) => ({
      id: q.id, kind: q.kind as "must" | "desired",
      outputNoun: q.outputNoun, signalPattern: q.signalPattern ?? "",
      weight: typeof q.weight === "number" ? q.weight : 1,
    }));
    const previewDesired = computeDesiredPreview(cTags, quals);
    // Strip the heavy enrichment payload from the response shape — it was
    // only needed for the per-row preview computation above.
    const { contactEnrichmentRaw: _drop, ...clean } = r;
    const contactSuppressed = !!(r.contactEmail && suppressedSet.has(r.contactEmail.trim().toLowerCase()));
    return { ...clean, previewDesired, contactSuppressed };
  });
  res.json({ messages, hasMore });
}));

// ── Reply triage (on-demand) ────────────────────────────────────────────────
// Mail scheduler triages inbound automatically (best-effort); this endpoint
// lets the operator manually re-run triage if the auto run failed or if
// they want to refresh after editing the scout brief. Idempotent — always
// overwrites prior intent/suggestion. Only valid on status='inbound' rows.
router.post("/recruiter/messages/:id/triage", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Bad message id" }); return; }

  const [inbound] = await db.select().from(recruiterMessagesTable).where(eq(recruiterMessagesTable.id, id)).limit(1);
  if (!inbound) { res.status(404).json({ error: "Message not found" }); return; }
  if (inbound.status !== "inbound") {
    res.status(409).json({ error: "Triage only valid on inbound replies", detail: `Message is ${inbound.status}.` });
    return;
  }

  // Find the parent outbound (the message the candidate replied to) by
  // matching In-Reply-To header → outbound resendMessageId.
  let outboundSubject = inbound.subject?.replace(/^Re:\s*/i, "") ?? "";
  let outboundBodyMd = "";
  if (inbound.inReplyToId) {
    const [outbound] = await db.select({
      subject: recruiterMessagesTable.subject,
      bodyMd: recruiterMessagesTable.bodyMd,
    }).from(recruiterMessagesTable)
      .where(eq(recruiterMessagesTable.resendMessageId, inbound.inReplyToId)).limit(1);
    if (outbound) { outboundSubject = outbound.subject; outboundBodyMd = outbound.bodyMd; }
  }

  const [seq] = await db.select({ roleTitle: recruiterSequencesTable.roleTitle, brief: recruiterSequencesTable.brief })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, inbound.sequenceId)).limit(1);
  const [contact] = await db.select().from(recruitingContactsTable)
    .where(eq(recruitingContactsTable.id, inbound.contactId)).limit(1);
  if (!seq || !contact) { res.status(404).json({ error: "Scout or contact missing" }); return; }

  try {
    const triaged = await triageReply({
      inboundBodyMd: inbound.bodyMd,
      outboundSubject,
      outboundBodyMd,
      scout: { roleTitle: seq.roleTitle, brief: seq.brief ?? "" },
      candidate: {
        fullName: contact.fullName,
        firstName: contact.fullName.split(" ")[0] ?? null,
        title: contact.title ?? null,
        companyName: contact.companyName ?? null,
      },
      recruiterName: actor(req),
    });
    const [updated] = await db.update(recruiterMessagesTable).set({
      intentLabel: triaged.intent,
      intentConfidence: triaged.confidence,
      intentRationale: triaged.rationale,
      suggestedReplyMd: triaged.suggestedReplyMd,
      triagedAt: new Date(),
    }).where(eq(recruiterMessagesTable.id, id)).returning();
    console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "message.triage",
      actor: actor(req), messageId: id, intent: triaged.intent, confidence: triaged.confidence }));
    res.json({
      messageId: id,
      intent: updated.intentLabel,
      confidence: updated.intentConfidence,
      rationale: updated.intentRationale,
      suggestedReplyMd: updated.suggestedReplyMd,
      triagedAt: updated.triagedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "message.triage",
      status: "fail", actor: actor(req), messageId: id, error: msg }));
    res.status(502).json({ error: "Triage failed", detail: msg });
  }
}));

// Re-export INTENT_LABELS for any callers needing the canonical list.
export { INTENT_LABELS, type IntentLabel };

// ── Prospect brief: contact + why-chosen for a single draft ────────────────
//
// Powers the Inbox prospect-detail drawer. The matched-tag breakdown here is
// a CURRENT-state recompute, not a replay of what was scored at draft time:
// we re-derive candidate tags from the contact row's enrichment payload and
// intersect them with the scout's *current* tag set + weights. If either
// the enrichment row or the scout's weights have changed since the draft
// was written, this view shows the new reasoning, not the historical one.
// `storedScore` is surfaced alongside `liveScore` so the UI can flag drift.
router.get("/recruiter/messages/:id/brief", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Bad message id" }); return; }
  const owner = getUserEmail(req);
  if (!owner || owner.startsWith("unverified:")) { res.status(401).json({ error: "Verified account required" }); return; }
  const [row] = await db
    .select({
      msg: recruiterMessagesTable,
      contact: recruitingContactsTable,
      seq: recruiterSequencesTable,
    })
    .from(recruiterMessagesTable)
    .leftJoin(recruitingContactsTable, eq(recruitingContactsTable.id, recruiterMessagesTable.contactId))
    .leftJoin(recruiterSequencesTable, eq(recruiterSequencesTable.id, recruiterMessagesTable.sequenceId))
    .where(and(
      eq(recruiterMessagesTable.id, id),
      sql`lower(${recruiterSequencesTable.createdBy}) = ${owner}`,
      sql`lower(${recruitingContactsTable.ownerEmail}) = ${owner}`,
    ))
    .limit(1);
  if (!row || !row.msg) { res.status(404).json({ error: "Not found" }); return; }

  const contact = row.contact;
  const seq = row.seq;
  const seqTags = seq ? asTagList(seq.tagsJson) : [];
  const weights = seq ? asWeightMap(seq.weightsJson) : {};
  const seqTagSet = new Set(seqTags.map((t) => t.toLowerCase()));

  // Reconstruct candidate tags from the enrichment payload. Mirror the
  // exact shape used at scoring time (recruiter-agent.ts line 702) so the
  // brief is faithful to how this draft was actually scored.
  const enrich = (contact?.enrichmentRaw ?? {}) as any;
  const cTags = contact
    ? profileToTags({
        title: enrich.title ?? contact.title ?? null,
        headline: enrich.headline ?? null,
        skills: Array.isArray(enrich.skills) ? enrich.skills : null,
        summary: enrich.summary ?? null,
        companyName: enrich.organization?.name ?? contact.companyName ?? null,
        extraText: buildEnrichmentHaystack(enrich),
      })
    : [];

  // Matched tags = candidate ∩ scout, each annotated with its learned
  // weight (or DEFAULT_WEIGHT=1.0 if untrained). Sorted by contribution
  // descending so the top "why chosen" reasons render first.
  const matched = cTags
    .filter((t) => seqTagSet.has(t.toLowerCase()))
    .map((tag) => ({ tag, weight: typeof weights[tag] === "number" ? weights[tag]! : 1.0 }))
    .sort((a, b) => b.weight - a.weight);
  // Recompute the unified 0-100 fit the same way the scoring loop does, so the
  // brief drawer matches the inbox. Apollo signal boost isn't reconstructable
  // here (the structured query is gone), so it's omitted — liveScore is a
  // weights-only recompute, which is why it can differ from storedScore.
  const liveFit = unifiedSourcedFit({
    flatScore: matched.reduce((s, m) => s + m.weight, 0),
    signalBoost: 0,
    maxPossibleWeight: maxPossibleWeight(seqTags, weights),
    matchedCount: matched.length,
    profile: enrich,
  });
  const liveScore = liveFit.fitPct;

  res.json({
    message: {
      id: row.msg.id,
      sequenceId: row.msg.sequenceId,
      contactId: row.msg.contactId,
      subject: row.msg.subject,
      bodyMd: row.msg.bodyMd,
      status: row.msg.status,
      candidateScore: row.msg.candidateScore,
      sentAt: row.msg.sentAt,
      createdAt: row.msg.createdAt,
    },
    contact: contact ? {
      id: contact.id,
      fullName: contact.fullName,
      firstName: contact.firstName,
      lastName: contact.lastName,
      title: contact.title,
      email: contact.email,
      emailConfidence: contact.emailConfidence,
      // Phase 1 strict-valid surface: dialog Approve & Send must mirror
      // the server gate (email_status='valid' AND not suppressed) so we
      // never render a button that's guaranteed to 409.
      emailStatus: contact.emailStatus,
      phoneE164: contact.phoneE164,
      smsConsentAt: contact.smsConsentAt,
      suppressed: contact.email
        ? await (await import("../services/suppressions.js")).isSuppressed({ email: contact.email, channel: "email" })
        : false,
      linkedinUrl: contact.linkedinUrl,
      companyName: contact.companyName,
      location: contact.location,
      source: contact.source,
      headline: enrich.headline ?? null,
      summary: enrich.summary ?? null,
      // Sovereign144 / LL144 self-reported demographics. May be null on
      // legacy rows. The drawer edit-mode reads this to prefill the
      // optional Self-ID form.
      selfReportedDemographicsJson: (contact as any).selfReportedDemographicsJson ?? null,
    } : null,
    scout: seq ? {
      id: seq.id,
      name: seq.name,
      roleTitle: seq.roleTitle,
      brief: seq.brief,
      requirements: seq.requirements,
    } : null,
    scoring: {
      matchedTags: matched,
      matchedCount: matched.length,
      candidateTagCount: cTags.length,
      scoutTagCount: seqTags.length,
      liveScore: Math.round(liveScore),
      storedScore: row.msg.candidateScore,
      depthBoost: liveFit.boost,
      depthSignals: liveFit.signals,
    },
  });
}));

// ── Apollo email-reveal for emailless drafts ───────────────────────────────
//
// Apollo's people-search endpoint returns names + LinkedIn but withholds
// personal emails — those only come back from the `/people/match` enrichment
// endpoint with `reveal_personal_emails: true`, which consumes one credit
// per successful reveal. We expose a bulk endpoint scoped to a single scout
// so the operator can opt-in to spending credits *after* seeing the candidate
// shortlist, not before.
//
// Hard cap of 25 reveals per call so a stray click can't drain the Apollo
// quota. The Inbox UI surfaces the cap in the confirmation prompt.
const REVEAL_EMAILS_MAX_PER_CALL = 25;

router.post("/recruiter/sequences/:id/reveal-emails", handle(async (req: Request, res: Response) => {
  const sequenceId = Number(req.params.id);
  if (!Number.isInteger(sequenceId) || sequenceId <= 0) {
    res.status(400).json({ error: "Bad sequenceId" }); return;
  }
  const apiKey = process.env.APOLLO_API_KEY || process.env.APOLLO_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "Apollo not configured", detail: "Set APOLLO_API_KEY to enable email reveals." });
    return;
  }
  const [seq] = await db.select().from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, sequenceId)).limit(1);
  if (!seq) { res.status(404).json({ error: "Scout not found" }); return; }

  // Distinct contacts that have an active draft for this scout AND no email.
  // We dedupe by contact_id (one contact can have multiple drafts) so we
  // never charge twice for the same person.
  const rows = await db.execute<{ id: number; external_id: string | null; full_name: string; first_name: string | null; last_name: string | null; company_name: string | null; linkedin_url: string | null }>(sql`
    SELECT DISTINCT ON (c.id)
      c.id, c.external_id, c.full_name, c.first_name, c.last_name, c.company_name, c.linkedin_url
    FROM recruiting_contacts c
    JOIN recruiter_messages m ON m.contact_id = c.id
    WHERE m.sequence_id = ${sequenceId}
      AND m.status = 'draft'
      AND (c.email IS NULL OR c.email = '')
    ORDER BY c.id ASC
    LIMIT ${REVEAL_EMAILS_MAX_PER_CALL}
  `);
  const candidates = (rows as any).rows ?? rows;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    res.json({ checked: 0, revealed: 0, stillMissing: 0, remaining: 0, capped: false });
    return;
  }

  // Sequential calls (not parallel) so we respect Apollo's per-key rate limit
  // and stop early if auth fails. 25 calls × ~400ms ≈ 10s — well under the
  // edge-proxy timeout. Each failure is captured per-row, never aborts the batch.
  let revealed = 0;
  let stillMissing = 0;
  const errors: { contactId: number; reason: string }[] = [];
  // Set to a non-null reason string if Apollo returns 401/403 — surfaces a
  // systemic-failure signal at the top level so the UI doesn't bury the
  // problem in `errorSamples` when no reveals succeed.
  let fatalError: string | null = null;
  // Hunter per-user quota. Route is admin-gated (line 60), so revealOwner is
  // always the admin's verified email — they're "unlimited" tier in
  // hunterQuota.ts. Wiring is still present so a future opening of the
  // endpoint to non-admins inherits the same accounting.
  const revealOwner: string | null = (((req as any).verifiedEmail as string | undefined) ?? "").trim().toLowerCase() || null;
  // Incremented every time a contact would have triggered the Hunter
  // fallback but the user is out of credits. Surfaced in the response so the
  // UI can explain why some rows came back unrevealed even though Apollo
  // didn't fail them.
  let quotaSkipped = 0;

  for (const c of candidates) {
    // Prefer Apollo id (most reliable). Fall back to name + LinkedIn URL +
    // company. If we have nothing identifying, skip.
    const matchBody: Record<string, unknown> = { reveal_personal_emails: true };
    if (c.external_id) matchBody.id = c.external_id;
    else if (c.linkedin_url) matchBody.linkedin_url = c.linkedin_url;
    else if (c.first_name && c.last_name && c.company_name) {
      matchBody.first_name = c.first_name;
      matchBody.last_name = c.last_name;
      matchBody.organization_name = c.company_name;
    } else {
      stillMissing += 1;
      errors.push({ contactId: c.id, reason: "no_identifier" });
      continue;
    }

    try {
      const r = await fetch("https://api.apollo.io/api/v1/people/match", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
          "X-Api-Key": apiKey,
        },
        body: JSON.stringify(matchBody),
      });
      if (!r.ok) {
        const text = await r.text().catch(() => "");
        const reason = `apollo_http_${r.status}: ${text.slice(0, 120)}`;
        stillMissing += 1;
        errors.push({ contactId: c.id, reason });
        // 401/403 = bad/expired key, no point continuing. Flag at top level.
        if (r.status === 401 || r.status === 403) { fatalError = reason; break; }
        continue;
      }
      const j: any = await r.json();
      const p = j?.person ?? {};
      // Apollo returns email under `email` (work) and personal emails in
      // `personal_emails[]`. Prefer personal for cold outreach so we don't
      // hit corporate spam filters; fall back to the primary email.
      const personal = Array.isArray(p.personal_emails) && p.personal_emails.length > 0
        ? String(p.personal_emails[0])
        : null;
      const email = personal || (typeof p.email === "string" && !p.email.includes("email_not_unlocked") ? p.email : null);

      let finalEmail = email;
      let finalConfidence = p.email_status === "verified" ? 95 : p.email_status === "likely_to_engage" ? 70 : 50;
      let provider: "apollo" | "hunter" = "apollo";

      // ── Hunter fallback ──
      // Apollo returned no email. Try Hunter email-finder if we have a
      // hunter key + enough identity (first + last name + company). Hunter
      // accepts `company=` when domain is unknown, but quality is lower —
      // we only accept matches with score ≥ 50 (Hunter's own "good guess"
      // threshold). One Hunter credit per attempt regardless of result.
      if (!finalEmail) {
        const hunterKey = process.env.HUNTER_API_KEY;
        const orgDomain = (p.organization && typeof p.organization === "object" && "primary_domain" in p.organization)
          ? String((p.organization as any).primary_domain ?? "").trim().toLowerCase()
          : "";
        const companyForHunter = orgDomain || c.company_name || "";
        if (hunterKey && c.first_name && c.last_name && companyForHunter && revealOwner) {
          // Quota check — out-of-credit users silently skip the Hunter
          // fallback (the contact stays unrevealed; the rest of the batch
          // still runs). We don't 429 the whole reveal batch because the
          // operator may already have Apollo-only contacts that *will*
          // succeed; failing here would lose those wins.
          let canHunter = true;
          try { await ensureRevealCanCharge(revealOwner, 1); }
          catch (e) {
            if (e instanceof RevealQuotaExceededError) {
              canHunter = false;
              quotaSkipped += 1;
            } else { throw e; }
          }
          if (canHunter) {
            const hunterParams = new URLSearchParams({
              first_name: c.first_name,
              last_name: c.last_name,
              api_key: hunterKey,
            });
            // Prefer domain (more precise); fall back to company name.
            if (orgDomain) hunterParams.set("domain", orgDomain);
            else hunterParams.set("company", companyForHunter);
            try {
              const hr = await fetch(`https://api.hunter.io/v2/email-finder?${hunterParams}`);
              if (hr.ok) {
                const hj: any = await hr.json();
                const hEmail = typeof hj?.data?.email === "string" ? hj.data.email : null;
                const hScore = Number(hj?.data?.score ?? 0);
                // Charge AFTER successful parse so malformed responses don't
                // burn a credit. Race past cap is logged but allowed once.
                try { await chargeRevealCredits(revealOwner, 1); }
                catch (qe) {
                  if (qe instanceof RevealQuotaExceededError) {
                    console.warn(`[reveal] hunter charge raced past cap for ${revealOwner}; allowing this row`);
                  } else { throw qe; }
                }
                if (hEmail && hScore >= 50) {
                  finalEmail = hEmail;
                  finalConfidence = hScore;
                  provider = "hunter";
                }
              } else {
                // Don't surface Hunter's status code in errors (URL contains
                // api_key) — log a sanitized note instead.
                console.warn(`[reveal] hunter fallback http ${hr.status} for contact ${c.id}`);
              }
            } catch {
              console.warn(`[reveal] hunter fallback network error for contact ${c.id}`);
            }
          }
        }
      }

      if (!finalEmail) {
        stillMissing += 1;
        errors.push({ contactId: c.id, reason: "apollo_returned_no_email" });
        continue;
      }
      // Validate the freshly-revealed address through the same gate the
      // ingestion path uses. Without this, revealed contacts would land
      // with emailStatus='unknown' and become invisible to the list-time
      // strict filter (`email_status='valid'`), breaking the whole point
      // of reveal. The validator runs syntax + MX + confidence; DNS
      // timeouts return 'unknown' (which we treat as a reveal failure
      // here, not a persisted bad state, so the recruiter can retry).
      const { validateEmail: revealValidate } = await import("../services/emailValidation.js");
      const v = await revealValidate(finalEmail, finalConfidence);
      if (v.status !== "valid") {
        stillMissing += 1;
        errors.push({ contactId: c.id, reason: `validation_${v.status}${v.reason ? `:${v.reason}` : ""}` });
        continue;
      }
      await db.update(recruitingContactsTable).set({
        email: finalEmail,
        emailConfidence: finalConfidence,
        emailStatus: "valid",
        emailValidatedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(recruitingContactsTable.id, c.id));
      revealed += 1;
      if (provider === "hunter") {
        // Tag the per-row error array with a positive-outcome marker so the
        // UI can show "X via Apollo, Y via Hunter". Not an error.
        errors.push({ contactId: c.id, reason: "revealed_via_hunter" });
      }
    } catch (err) {
      stillMissing += 1;
      errors.push({ contactId: c.id, reason: err instanceof Error ? err.message : String(err) });
    }
  }

  // Were there more candidates than the cap? If so, hint that another click
  // will reveal the next batch.
  const [{ remaining }] = (await db.execute<{ remaining: number }>(sql`
    SELECT COUNT(DISTINCT c.id)::int AS remaining
    FROM recruiting_contacts c
    JOIN recruiter_messages m ON m.contact_id = c.id
    WHERE m.sequence_id = ${sequenceId}
      AND m.status = 'draft'
      AND (c.email IS NULL OR c.email = '')
  `) as any).rows;

  audit({ action: "sequence.reveal-emails", actor: actor(req), sequenceId, checked: candidates.length, revealed, stillMissing, fatalError });
  res.json({
    checked: candidates.length,
    revealed,
    stillMissing,
    remaining,
    capped: candidates.length >= REVEAL_EMAILS_MAX_PER_CALL,
    fatalError,
    errorSamples: errors.slice(0, 5),
    quotaSkipped,
  });
}));

function parseApproveSend(body: unknown): { ok: true; data: { subject?: string; bodyMd?: string } } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const out: { subject?: string; bodyMd?: string } = {};
  if (b.subject !== undefined) {
    if (typeof b.subject !== "string" || !b.subject.trim() || b.subject.length > 300) return { ok: false, error: "subject must be 1-300 chars" };
    out.subject = b.subject.trim();
  }
  if (b.bodyMd !== undefined) {
    if (typeof b.bodyMd !== "string" || !b.bodyMd.trim() || b.bodyMd.length > 20000) return { ok: false, error: "bodyMd must be 1-20000 chars" };
    out.bodyMd = b.bodyMd;
  }
  return { ok: true, data: out };
}

router.post("/recruiter/messages/:id/approve-and-send", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }
  // Casey is the designated sender AND reply inbox. A different configured
  // Gmail account or the generic Resend sender must not impersonate Casey.
  if (!isCandidateGmailConfigured()) {
    res.status(503).json({
      error: "Candidate sender mailbox not configured",
      detail: `Candidate email requires TALENT_SCOUT_GMAIL_EMAIL to be ${CANDIDATE_MAILBOX_EMAIL} with a working TALENT_SCOUT_GMAIL_APP_PASSWORD for that mailbox. Shared Gmail is not a fallback.`,
    });
    return;
  }
  const parsed = parseApproveSend(req.body ?? {});
  if (!parsed.ok) { res.status(400).json({ error: "Invalid edits", detail: parsed.error }); return; }

  const [msg] = await db.select().from(recruiterMessagesTable).where(eq(recruiterMessagesTable.id, id)).limit(1);
  if (!msg) { res.status(404).json({ error: "Message not found" }); return; }
  if (msg.status !== "draft") { res.status(409).json({ error: `Message is already ${msg.status}.` }); return; }

  const [contact] = await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, msg.contactId)).limit(1);
  if (!contact?.email) { res.status(409).json({ error: "Contact has no email on file." }); return; }
  // ── Compliance gate #1: email_status MUST be 'valid' ──────────────────
  // Strict per Phase 1: "valid email required". `unknown` means we never
  // re-validated this legacy row; the recruiter has to trigger a re-ingest
  // (which runs the validator) before send is unlocked.
  if (contact.emailStatus !== "valid") {
    res.status(409).json({
      error: `Contact's email status is '${contact.emailStatus ?? "null"}' — only 'valid' addresses can receive outreach.`,
      reason: "email_not_validated",
    });
    return;
  }
  // ── Compliance gate #2: suppression list (CAN-SPAM + courtesy) ───────
  // Loaded lazily so cold paths don't pay the import cost; service is
  // backed by a partial-index probe so the lookup is O(log n).
  const { isSuppressed: isSuppressedSend } = await import("../services/suppressions.js");
  if (await isSuppressedSend({ email: contact.email, channel: "email" })) {
    res.status(409).json({
      error: "Recipient is on the email suppression list (previously unsubscribed/bounced).",
      reason: "suppressed",
    });
    return;
  }

  const subject = parsed.data.subject ?? msg.subject;
  const rawBodyMd = parsed.data.bodyMd ?? msg.bodyMd;
  // ── CAN-SPAM footer (postal address + one-click unsubscribe) ─────────
  // Required on every commercial email under 15 U.S.C. § 7704(a)(5). The
  // footer is appended at send time (not draft time) so the unsubscribe
  // token's iat reflects the actual dispatch and editorial review can't
  // accidentally edit it out.
  const { appendComplianceFooter } = await import("../services/emailFooter.js");
  const footer = appendComplianceFooter({
    bodyMd: rawBodyMd,
    contactId: msg.contactId,
    messageId: msg.id,
  });
  const bodyMd = footer.bodyMd;
  // Plain-text email — escape and convert linebreaks to <br>. No third-party
  // markdown lib needed for this small surface.
  const html = rawBodyMd
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
  const wrappedHtml =
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#0f1316">${html}</div>` +
    footer.bodyHtml;
  // RFC 8058 one-click unsubscribe headers. Gmail bulk-sender enforcement
  // (May 2024) treats a missing List-Unsubscribe-Post as spam.
  const complianceHeaders: Record<string, string> = {
    "List-Unsubscribe": `<${footer.unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };

  const requiresHumanReview = msg.runId !== null || msg.followupOfId !== null;
  const claimed = requiresHumanReview
    ? await claimReviewedMessage(id, subject, rawBodyMd, getUserEmail(req) ?? "")
    : await claimLegacyMessage(id);
  if (!claimed) {
    res.status(409).json({
      error: requiresHumanReview
        ? "AI-found outreach can only be sent after a human approves this exact draft. Request review or restore the approved draft."
        : "Draft changed, has review history, or is already being sent.",
      reason: requiresHumanReview ? "human_review_required" : undefined,
    });
    return;
  }
  let providerMessageId: string | null = null;
  const provider = "gmail";
  try {
    const r = await sendCandidateGmail({
      to: contact.email,
      subject,
      html: wrappedHtml,
      text: bodyMd,
      replyTo: CANDIDATE_MAILBOX_EMAIL,
      fromName: "Casey Williams | Brown Federal Services",
      headers: complianceHeaders,
    });
    providerMessageId = r.messageId;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await db.update(recruiterMessagesTable).set({
      status: "failed", failureReason: reason,
    }).where(eq(recruiterMessagesTable.id, id));
    await emitPersistedOutcome({
      tenantId: "talent-scout", actorId: actor(req), toolId: "talent-scout",
      action: "outreach.failed", entityType: "outreach", entityId: id,
      relatedId: msg.contactId, outcome: "failure", contextBucket: "send-failed",
    });
    audit({ action: "message.send.fail", actor: actor(req), status: "fail", messageId: id, contactId: msg.contactId, error: reason, provider });
    res.status(502).json({ error: "Send failed", detail: reason });
    return;
  }

  const [updated] = await db.update(recruiterMessagesTable).set({
    status: "sent",
    subject,
    bodyMd,
    bodyHtml: wrappedHtml,
    approvedBy: actor(req),
    approvedAt: new Date(),
    sentAt: new Date(),
    // resendMessageId is the canonical "provider message id" column —
    // historically Resend, now reused for Gmail's RFC 2822 Message-ID so
    // recruiterMailScheduler.ts can match In-Reply-To against it.
    resendMessageId: providerMessageId,
  }).where(eq(recruiterMessagesTable.id, id)).returning();

  // Pipeline transition: atomic monotonic upsert.
  //
  // Architect fix #1: previously this was a read-then-write that could (a)
  // create duplicate rows when racing another send for the same contact, or
  // (b) downgrade a more-advanced stage written by a faster concurrent
  // worker. With the unique index on (contact_id) added in createIndexes.ts
  // we can do a single statement that:
  //   - INSERTs at 'contacted' if no row exists, OR
  //   - UPDATEs stage only if the existing stage is earlier in STAGE_ORDER
  //     (otherwise keeps current stage; always bumps last_activity_at).
  //
  // The CASE block encodes STAGE_ORDER directly in SQL so the comparison
  // happens under the row lock acquired by ON CONFLICT. Failure to update
  // the pipeline must NOT block the send (the email already went out).
  try {
    await upsertPipelineStageWithEvent({
      contactId: msg.contactId,
      stage: "contacted",
      actor: actor(req),
      sourceRef: `message:${id}`,
    });
  } catch (pipeErr) {
    console.warn("[recruiter] pipeline upsert failed (send succeeded):", pipeErr instanceof Error ? pipeErr.message : pipeErr);
  }

  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "message.send", actor: actor(req), messageId: id, contactId: msg.contactId, provider, providerMessageId }));
  res.json({ message: updated });
}));

// ── Send a reply to an inbound conversation (closes the loop in-app) ─────────
//
// The run loop drafts the FIRST outreach (status='draft' → approve-and-send).
// When a candidate replies, recruiterMailScheduler.ts ingests an inbound row
// and llmReplyTriage.ts drafts a `suggestedReplyMd`. This endpoint lets the
// recruiter review/edit that suggestion and send it from inside the app,
// threaded into the same Gmail conversation — instead of copy-pasting into
// Gmail by hand.
//
// Human-in-the-loop is preserved: nothing auto-sends. Same compliance gates as
// approve-and-send (valid email + suppression + CAN-SPAM footer). The reply is
// a NEW outbound row (status='sent') whose Gmail Message-ID is stored in
// resend_message_id so the poller can match the candidate's NEXT reply and keep
// the thread flowing. We stamp approved_at/approved_by on the inbound row as an
// "answered" marker so the inbox can show a reply was already sent — no schema
// change required.
router.post("/recruiter/messages/:id/send-reply", handle(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Bad id" }); return; }

  // Replies must thread into the recruiter's Gmail conversation, so Gmail is
  // required here — Resend can't thread against the original Message-ID.
  if (!isCandidateGmailConfigured()) {
    res.status(503).json({
      error: "Candidate sender mailbox not configured",
      detail: `Replies require TALENT_SCOUT_GMAIL_EMAIL to be ${CANDIDATE_MAILBOX_EMAIL} with a working TALENT_SCOUT_GMAIL_APP_PASSWORD for that mailbox.`,
    });
    return;
  }

  const parsed = parseApproveSend(req.body ?? {});
  if (!parsed.ok) { res.status(400).json({ error: "Invalid edits", detail: parsed.error }); return; }

  const [inbound] = await db.select().from(recruiterMessagesTable).where(eq(recruiterMessagesTable.id, id)).limit(1);
  if (!inbound) { res.status(404).json({ error: "Message not found" }); return; }
  if (inbound.status !== "inbound") { res.status(409).json({ error: `Can only reply to inbound messages (this one is ${inbound.status}).` }); return; }
  if (inbound.approvedAt) { res.status(409).json({ error: "A reply was already sent to this message." }); return; }
  // Threading precondition: every inbound row the poller creates carries the
  // original outbound Message-ID (recruiterMailScheduler.ts skips messages with
  // no In-Reply-To), so this is structurally guaranteed. Guard defensively so we
  // never send a reply that would start a NEW thread and silently break the
  // "threaded into the same conversation" promise.
  if (!inbound.inReplyToId) { res.status(409).json({ error: "This message has no thread reference — cannot send a threaded reply.", reason: "no_thread_ref" }); return; }

  const [contact] = await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, inbound.contactId)).limit(1);
  if (!contact?.email) { res.status(409).json({ error: "Contact has no email on file." }); return; }
  // ── Compliance gate #1: email_status MUST be 'valid' (Phase 1) ────────
  if (contact.emailStatus !== "valid") {
    res.status(409).json({
      error: `Contact's email status is '${contact.emailStatus ?? "null"}' — only 'valid' addresses can receive a reply.`,
      reason: "email_not_validated",
    });
    return;
  }
  // ── Compliance gate #2: suppression list (CAN-SPAM + courtesy) ───────
  const { isSuppressed: isSuppressedReply } = await import("../services/suppressions.js");
  if (await isSuppressedReply({ email: contact.email, channel: "email" })) {
    res.status(409).json({
      error: "Recipient is on the email suppression list (previously unsubscribed/bounced).",
      reason: "suppressed",
    });
    return;
  }

  // Reply body: an explicit edit wins, else the LLM suggestion. Never send empty.
  const rawBodyMd = parsed.data.bodyMd ?? inbound.suggestedReplyMd ?? "";
  if (!rawBodyMd.trim()) { res.status(400).json({ error: "Reply body is empty — nothing to send.", reason: "empty_body" }); return; }
  // Subject: keep the candidate's subject (already "Re: …" from their client),
  // else prefix Re: once.
  const baseSubject = parsed.data.subject ?? inbound.subject;
  const subject = /^re:/i.test(baseSubject.trim()) ? baseSubject.trim() : `Re: ${baseSubject.trim()}`;

  // CAN-SPAM footer (postal address + one-click unsubscribe) appended at send.
  const { appendComplianceFooter } = await import("../services/emailFooter.js");
  const footer = appendComplianceFooter({ bodyMd: rawBodyMd, contactId: inbound.contactId, messageId: inbound.id });
  const bodyMd = footer.bodyMd;
  const html = rawBodyMd
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
  const wrappedHtml =
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.6;color:#0f1316">${html}</div>` +
    footer.bodyHtml;
  // Threading: point In-Reply-To/References at the original outbound Message-ID
  // (stored on the inbound row's in_reply_to_id) so Gmail keeps the reply in the
  // same conversation. RFC 8058 one-click unsubscribe headers stay on every send.
  const headers: Record<string, string> = {
    "List-Unsubscribe": `<${footer.unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    "In-Reply-To": `<${inbound.inReplyToId}>`,
    "References": `<${inbound.inReplyToId}>`,
  };

  // ── Atomic claim: stamp approved_at on the inbound row BEFORE sending, but
  // only while it's still unanswered. This conditional UPDATE is the REAL
  // idempotency guard (the approvedAt read above is just a fast/friendly
  // pre-check). Two concurrent requests race here and exactly one wins the
  // `approved_at IS NULL` update; the loser gets 0 rows and bails — so a
  // candidate can never receive two replies. On send failure we release the
  // claim so the recruiter can retry (the email never went out).
  const replyActor = actor(req);
  const claimedAt = new Date();
  const claim = await db.update(recruiterMessagesTable)
    .set({ approvedBy: replyActor, approvedAt: claimedAt })
    .where(and(
      eq(recruiterMessagesTable.id, id),
      eq(recruiterMessagesTable.status, "inbound"),
      isNull(recruiterMessagesTable.approvedAt),
    ))
    .returning({ id: recruiterMessagesTable.id });
  if (claim.length === 0) { res.status(409).json({ error: "A reply was already sent to this message." }); return; }

  let providerMessageId: string | null = null;
  try {
    const r = await sendCandidateGmail({
      to: contact.email,
      subject,
      html: wrappedHtml,
      text: bodyMd,
      replyTo: CANDIDATE_MAILBOX_EMAIL,
      fromName: "Casey Williams | Brown Federal Services",
      headers,
    });
    providerMessageId = r.messageId;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    // Release the claim — the email never went out, so the recruiter may retry.
    try {
      await db.update(recruiterMessagesTable)
        .set({ approvedBy: null, approvedAt: null })
        .where(eq(recruiterMessagesTable.id, id));
    } catch { /* best-effort claim release */ }
    audit({ action: "message.reply.fail", actor: replyActor, status: "fail", messageId: id, contactId: inbound.contactId, error: reason, provider: "gmail" });
    res.status(502).json({ error: "Send failed", detail: reason });
    return;
  }

  // New outbound row for the reply. resend_message_id holds our reply's Gmail
  // Message-ID so the poller can match the candidate's NEXT inbound reply.
  const [sent] = await db.insert(recruiterMessagesTable).values({
    sequenceId: inbound.sequenceId,
    contactId: inbound.contactId,
    runId: inbound.runId,
    channel: "email",
    subject,
    bodyMd,
    bodyHtml: wrappedHtml,
    status: "sent",
    approvedBy: replyActor,
    approvedAt: new Date(),
    sentAt: new Date(),
    resendMessageId: providerMessageId,
  }).returning();

  // Inbound row was already stamped answered by the atomic claim above.

  // Pipeline: a two-way conversation is at least 'replied'. Monotonic upsert
  // (never downgrades a later stage). Failure must not block the send.
  try {
    await upsertPipelineStageWithEvent({
      contactId: inbound.contactId,
      stage: "replied",
      actor: replyActor,
      sourceRef: `message:${id}`,
    });
  } catch (pipeErr) {
    console.warn("[recruiter] pipeline upsert failed (reply sent):", pipeErr instanceof Error ? pipeErr.message : pipeErr);
  }

  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "message.reply", actor: actor(req), inboundId: id, replyId: sent.id, contactId: inbound.contactId, provider: "gmail", providerMessageId }));
  res.json({ message: sent });
}));

// ── Feedback ───────────────────────────────────────────────────────────────

function parseFeedback(body: unknown): { ok: true; data: { sequenceId: number; contactId: number; runId: number | null; signal: FeedbackSignal; reason: string | null } } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be an object" };
  const b = body as Record<string, unknown>;
  const sequenceId = Number(b.sequenceId);
  const contactId = Number(b.contactId);
  if (!Number.isInteger(sequenceId) || sequenceId <= 0) return { ok: false, error: "sequenceId must be a positive integer" };
  if (!Number.isInteger(contactId) || contactId <= 0) return { ok: false, error: "contactId must be a positive integer" };
  const runId = b.runId == null ? null : Number(b.runId);
  if (runId !== null && (!Number.isInteger(runId) || runId <= 0)) return { ok: false, error: "runId must be a positive integer or null" };
  if (b.signal !== "accept" && b.signal !== "reject" && b.signal !== "skip" && b.signal !== "reply") return { ok: false, error: "signal must be accept|reject|skip|reply" };
  // No silent coercion: reject invalid reason explicitly.
  let reason: string | null = null;
  if (b.reason !== undefined && b.reason !== null) {
    if (typeof b.reason !== "string") return { ok: false, error: "reason must be a string or null" };
    if (b.reason.length > 500) return { ok: false, error: "reason too long (max 500 chars)" };
    reason = b.reason;
  }
  return { ok: true, data: { sequenceId, contactId, runId, signal: b.signal as FeedbackSignal, reason } };
}

router.post("/recruiter/feedback", handle(async (req: Request, res: Response) => {
  const parsed = parseFeedback(req.body);
  if (!parsed.ok) { res.status(400).json({ error: "Invalid feedback", detail: parsed.error }); return; }
  const { sequenceId, contactId, runId, signal, reason } = parsed.data;

  // Contact read is independent of the sequence and never mutated here —
  // safe to do outside the transaction.
  const [contact] = await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, contactId)).limit(1);
  if (!contact) { res.status(404).json({ error: "Contact not found" }); return; }

  const cTags = profileToTags({
    title: contact.title,
    companyName: contact.companyName,
    summary: typeof contact.enrichmentRaw === "object" && contact.enrichmentRaw && "headline" in contact.enrichmentRaw
      ? (contact.enrichmentRaw as any).headline
      : null,
    extraText: buildEnrichmentHaystack(contact.enrichmentRaw),
  });

  // Transactional read-modify-write with row lock on the sequence.
  // Architect-flagged 2026-05: prior implementation was a classic lost-
  // update race — two concurrent feedback POSTs for the same sequence
  // would each read the same baseline weights, compute next, and the
  // last UPDATE would silently drop the other's delta. SELECT … FOR
  // UPDATE serializes the critical section per-sequence; concurrent
  // feedback against different sequences still proceeds in parallel.
  //
  // The feedback row insert and audit row insert live inside the same
  // transaction so either all three writes commit or none do — the
  // weight trajectory reconstructable from qs_audit_logs cannot diverge
  // from the actual weights on the sequence.
  type FeedbackTxResult = {
    nextWeights: typeof asWeightMap extends (x: unknown) => infer R ? R : never;
    nextCellWeights: Record<string, number>;
    delta: Record<string, number>;
    cellDelta: Record<string, number>;
    feedbackRow: typeof recruiterFeedbackTable.$inferSelect;
  };
  let txResult: FeedbackTxResult;
  try {
    txResult = await db.transaction(async (tx) => {
      // Row lock — concurrent feedback to the same sequence will block
      // here until the prior transaction commits/rolls back.
      const lockedRows = await tx.execute<typeof recruiterSequencesTable.$inferSelect>(sql`
        SELECT * FROM recruiter_sequences WHERE id = ${sequenceId} FOR UPDATE
      `);
      const seq = (lockedRows as any).rows?.[0] ?? (lockedRows as any)[0];
      if (!seq) throw new Error("__sequence_not_found__");

      const { weights: nextWeights, delta } = applyFeedback(
        asWeightMap(seq.weights_json ?? seq.weightsJson),
        signal, cTags,
      );
      // BEM cell-weight feedback bridge. The tag→cell map is cached on
      // the scout; tags not in the cache simply skip the cell nudge.
      const currentCellWeights = asBemCellWeights(seq.bem_cell_weights_json ?? seq.bemCellWeightsJson);
      const tagToCell = asTagClassification(seq.bem_classification_json ?? seq.bemClassificationJson);
      const { cellWeights: nextCellWeights, cellDelta } = applyCellFeedback(
        currentCellWeights, delta, tagToCell,
      );

      await tx.update(recruiterSequencesTable).set({
        weightsJson: nextWeights,
        bemCellWeightsJson: nextCellWeights,
        updatedAt: new Date(),
      }).where(eq(recruiterSequencesTable.id, sequenceId));

      const [feedbackRow] = await tx.insert(recruiterFeedbackTable).values({
        sequenceId, contactId, runId: runId ?? null,
        signal, reason: reason ?? null,
        weightDeltaJson: delta,
        createdBy: actor(req),
      }).returning();

      // Persisted audit row — Sovereign144 requirement #6. Inside the
      // transaction so trajectory and state never diverge. If the
      // qs_audit_logs INSERT fails, the whole feedback is rolled back
      // and the client can retry without risk of double-applying.
      await tx.insert(auditLogsTable).values({
        eventType: "recruiter.feedback.weight_change",
        userEmail: actor(req),
        metadata: {
          sequenceId, contactId, runId: runId ?? null, signal,
          tagDelta: delta,
          cellDelta,
          nextWeights, nextCellWeights,
        },
      });

      return { nextWeights, nextCellWeights, delta, cellDelta, feedbackRow } as FeedbackTxResult;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "__sequence_not_found__") { res.status(404).json({ error: "Sequence not found" }); return; }
    throw err;
  }

  const { nextWeights, nextCellWeights, delta, cellDelta, feedbackRow } = txResult;
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", action: "feedback.submit", actor: actor(req), sequenceId, contactId, signal, deltaTags: Object.keys(delta).length, deltaCells: Object.keys(cellDelta).length }));
  const feedbackOutcome = signal === "accept" ? "accepted" : signal === "reply" ? "verified" : "rejected";
  const feedbackBucket = signal === "accept" ? "shortlisted" : signal === "skip" ? "dismissed" : signal;
  await emitPersistedOutcome({
    tenantId: "talent-scout", actorId: actor(req), toolId: "talent-scout",
    action: `candidate.${feedbackBucket}`, entityType: "candidate", entityId: contactId,
    relatedId: sequenceId, outcome: feedbackOutcome, contextBucket: feedbackBucket,
  });
  res.status(201).json({ feedback: feedbackRow, weights: nextWeights, cellWeights: nextCellWeights });
}));

// ── Learning ledger — recent per-event feedback log (read-only) ─────────────
// Surfaces the accept/reject/skip/reply events that POST /recruiter/feedback
// persists, joined to the contact and scout they applied to, so the Learning
// page can render an auditable trail instead of a "captured server-side but
// not shown here" placeholder. Scoped to the caller's own decisions
// (created_by = actor) — the /recruiter mount already requires auth + admin.
router.get("/recruiter/feedback/recent", handle(async (req: Request, res: Response) => {
  const who = actor(req);
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
  const events = await db
    .select({
      id: recruiterFeedbackTable.id,
      signal: recruiterFeedbackTable.signal,
      reason: recruiterFeedbackTable.reason,
      weightDeltaJson: recruiterFeedbackTable.weightDeltaJson,
      createdAt: recruiterFeedbackTable.createdAt,
      sequenceId: recruiterFeedbackTable.sequenceId,
      scoutName: recruiterSequencesTable.name,
      scoutVertical: recruiterSequencesTable.vertical,
      contactName: recruitingContactsTable.fullName,
      contactTitle: recruitingContactsTable.title,
      contactCompany: recruitingContactsTable.companyName,
    })
    .from(recruiterFeedbackTable)
    .leftJoin(recruiterSequencesTable, eq(recruiterFeedbackTable.sequenceId, recruiterSequencesTable.id))
    .leftJoin(recruitingContactsTable, eq(recruiterFeedbackTable.contactId, recruitingContactsTable.id))
    .where(eq(recruiterFeedbackTable.createdBy, who))
    .orderBy(desc(recruiterFeedbackTable.createdAt))
    .limit(limit);
  res.json({ events });
}));

// ── SpiderClaw™ Agentic AI ───────────────────────────────────────────────────
// Local-first intelligence: primary = local (Ollama / LM Studio / mlx),
// fallback = OpenAI. Set AI_PROVIDER_DEFAULT=local in your .env / VPS config
// to keep all inference on-prem. The UI badge reports which provider ran.

const SpiderclawAnalyzeBodySchema = zod.object({
  // Existing contact lookup
  contactId: zod.number().int().optional(),
  // OR free-form profile (cold analysis, no DB record required)
  profile: zod.object({
    fullName:    zod.string(),
    title:       zod.string().optional(),
    companyName: zod.string().optional(),
    location:    zod.string().optional(),
    linkedinUrl: zod.string().optional(),
    summary:     zod.string().optional(),
    skills:      zod.array(zod.string()).optional(),
  }).optional(),
  // Context passed by caller (scout name, role requirements, etc.)
  context: zod.string().optional(),
});

router.post("/recruiter/spiderclaw/analyze", handle(async (req: Request, res: Response) => {
  const parsed = SpiderclawAnalyzeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_input", detail: String(parsed.error) });
    return;
  }

  const { contactId, profile: rawProfile, context: jobContext } = parsed.data;

  // ── Resolve profile ──────────────────────────────────────────────────────
  let profile = rawProfile;
  if (contactId && !profile) {
    const rows = await db
      .select({
        fullName:    recruitingContactsTable.fullName,
        title:       recruitingContactsTable.title,
        companyName: recruitingContactsTable.companyName,
        location:    recruitingContactsTable.location,
        linkedinUrl: recruitingContactsTable.linkedinUrl,
        enrichmentRaw: recruitingContactsTable.enrichmentRaw,
      })
      .from(recruitingContactsTable)
      .where(eq(recruitingContactsTable.id, contactId))
      .limit(1);

    if (!rows.length) {
      res.status(404).json({ error: "contact_not_found" });
      return;
    }
    const c = rows[0];
    const enriched = c.enrichmentRaw as Record<string, any> | null;
    profile = {
      fullName:    c.fullName,
      title:       c.title ?? undefined,
      companyName: c.companyName ?? undefined,
      location:    c.location ?? undefined,
      linkedinUrl: c.linkedinUrl ?? undefined,
      summary:     enriched?.summary ?? undefined,
      skills:      Array.isArray(enriched?.skills) ? enriched.skills.slice(0, 15) : undefined,
    };
  }

  if (!profile) {
    res.status(400).json({ error: "no_profile", message: "Provide contactId or profile object." });
    return;
  }

  // ── Build prompt ─────────────────────────────────────────────────────────
  const profileText = [
    `Name: ${profile.fullName}`,
    profile.title       ? `Title: ${profile.title}` : null,
    profile.companyName ? `Company: ${profile.companyName}` : null,
    profile.location    ? `Location: ${profile.location}` : null,
    profile.linkedinUrl ? `LinkedIn: ${profile.linkedinUrl}` : null,
    profile.summary     ? `Summary: ${profile.summary}` : null,
    profile.skills?.length ? `Skills: ${profile.skills.join(", ")}` : null,
  ].filter(Boolean).join("\n");

  const contextLine = jobContext
    ? `\nRecruitment context: ${jobContext}`
    : "";

  const systemPrompt = `You are SpiderClaw™ — an agentic recruiting AI built by Guardian Posse.
Your job is to perform a rapid, honest candidate intelligence analysis.
Return ONLY a valid JSON object with these exact keys:
{
  "fit_score": integer 0-100,
  "fit_label": "Strong Fit" | "Possible Fit" | "Stretch" | "Not a Match",
  "web_signals": string (2-3 sentences on public web presence, LinkedIn visibility, thought-leadership),
  "outreach_angle": string (1-2 sentences — the strongest hook to open with),
  "risk_flags": array of strings (0-3 items, honest concerns — seniority mismatch, gaps, etc.),
  "interview_questions": array of 3 strings (tailored discovery questions),
  "summary": string (3-4 sentence executive brief on this candidate),
  "confidence": "high" | "medium" | "low"
}
Be direct, specific, and honest. Never invent credentials not in the profile.`;

  const userMsg = `Analyze this candidate:${contextLine}

${profileText}`;

  // ── Run local-first inference ─────────────────────────────────────────────
  interface SpiderclawResult {
    fit_score: number;
    fit_label: string;
    web_signals: string;
    outreach_angle: string;
    risk_flags: string[];
    interview_questions: string[];
    summary: string;
    confidence: string;
  }

  const result = await chatWithFallback<SpiderclawResult>(
    [
      { role: "system", content: systemPrompt },
      { role: "user",   content: userMsg },
    ],
    "local",    // primary — Ollama / LM Studio on VPS
    "openai",   // fallback — cloud if local unavailable
    { jsonMode: true, maxTokens: 1200, timeoutMs: 45_000 },
  );

  const analysis = result.json ?? (() => {
    // Graceful parse if jsonMode didn't fire
    try { return JSON.parse(result.content); } catch { return null; }
  })();

  if (!analysis) {
    res.status(502).json({ error: "parse_failed", raw: result.content.slice(0, 400) });
    return;
  }

  res.json({
    analysis,
    provider: result.provider,
    model:    result.model,
    profile:  { fullName: profile.fullName, title: profile.title, companyName: profile.companyName },
  });
}));

// ── SpiderClaw contact search ──────────────────────────────────────────────
router.get("/recruiter/spiderclaw/search", handle(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  if (!q) { res.json({ contacts: [] }); return; }

  const term = `%${q}%`;
  const contacts = await db
    .select({
      id:          recruitingContactsTable.id,
      fullName:    recruitingContactsTable.fullName,
      title:       recruitingContactsTable.title,
      companyName: recruitingContactsTable.companyName,
      location:    recruitingContactsTable.location,
      linkedinUrl: recruitingContactsTable.linkedinUrl,
    })
    .from(recruitingContactsTable)
    .where(
      or(
        ilike(recruitingContactsTable.fullName,    term),
        ilike(recruitingContactsTable.title,       term),
        ilike(recruitingContactsTable.companyName, term),
      )!
    )
    .limit(12);

  res.json({ contacts });
}));

export default router;
