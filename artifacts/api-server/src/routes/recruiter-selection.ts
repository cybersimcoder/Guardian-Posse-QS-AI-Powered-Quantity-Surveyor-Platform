// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Selection Layer API (ExPerT Tasks C, D, F.10, H)
//
//  Admin-gated CRUD for Performance Description (accomplishments + work-
//  relationships/conditions JSON), Selection Criteria (Must/Desired
//  qualifications), the forced-choice weight matrix, and the Structured
//  Interview Kit (question bank + sessions + responses + finalize).
//
//  Same conventions as recruiter-agent.ts: every handler wrapped in `handle`,
//  every mutation audited, every failure mode explicit.
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type Request, type Response, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  recruiterSequencesTable,
  recruiterAccomplishmentsTable,
  recruiterQualificationsTable,
  recruiterInterviewQuestionsTable,
  recruiterInterviewSessionsTable,
  recruiterInterviewResponsesTable,
  recruiterMessagesTable,
  recruitingContactsTable,
  recruitingPipelineTable,
} from "@workspace/db";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { generateAuditReport, type GroupKey, type GroupCount } from "../services/biasAudit.js";
import { fitPlatt, plattCurve, plattPredict, type CalibrationSample } from "../services/plattCalibration.js";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import {
  computeForcedChoiceWeights,
  computeInterviewScore,
  enumeratePairs,
  suggestRecommendation,
} from "../services/selectionScoring.js";
import { profileToTags } from "../services/scoutScoring.js";
import { buildEnrichmentHaystack } from "../services/enrichmentHaystack.js";
import { computeCohortFitness } from "../services/cohortFitness.js";
import { emitPersistedOutcome } from "../services/governedOutcomeEmitter.js";

const router: IRouter = Router();
router.use("/recruiter", requireAuth, requireAdmin);

function actor(req: Request): string {
  return ((req as any).verifiedEmail as string | undefined) ?? "unknown";
}
function audit(event: { action: string; actor: string; status?: "ok" | "fail"; [k: string]: unknown }) {
  console.info(JSON.stringify({ ts: new Date().toISOString(), type: "AUDIT", status: event.status ?? "ok", ...event }));
}
function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try { await fn(req, res); }
    catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      audit({ action: "selection.unhandled_error", actor: actor(req), status: "fail", path: req.path, method: req.method, error: msg });
      if (!res.headersSent) res.status(500).json({ error: "Internal error", detail: msg });
    }
  };
}

async function sequenceExists(id: number): Promise<boolean> {
  const [row] = await db.select({ id: recruiterSequencesTable.id })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  return !!row;
}

// ── Performance Description (Task C) ────────────────────────────────────────

router.patch("/recruiter/sequences/:id/performance-description", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  if (!await sequenceExists(id)) { res.status(404).json({ error: "sequence_not_found" }); return; }
  const body = (req.body ?? {}) as { workRelationships?: Record<string, string>; conditions?: Record<string, string> };
  const payload = {
    workRelationships: {
      supervisors: body.workRelationships?.supervisors ?? "",
      subordinates: body.workRelationships?.subordinates ?? "",
      customers: body.workRelationships?.customers ?? "",
    },
    conditions: {
      careerPath: body.conditions?.careerPath ?? "",
      workNature: body.conditions?.workNature ?? "",
      schedule: body.conditions?.schedule ?? "",
      tools: body.conditions?.tools ?? "",
      environment: body.conditions?.environment ?? "",
      security: (body.conditions?.security ?? "") as any,
      salary: (body.conditions?.salary ?? "") as any,
      benefits: (body.conditions?.benefits ?? "") as any,
    },
  };
  await db.update(recruiterSequencesTable)
    .set({ performanceDescriptionJson: payload, updatedAt: new Date() })
    .where(eq(recruiterSequencesTable.id, id));
  audit({ action: "selection.perfdesc.update", actor: actor(req), sequenceId: id });
  res.json({ ok: true, performanceDescription: payload });
}));

// ── Accomplishments ─────────────────────────────────────────────────────────

router.get("/recruiter/sequences/:id/accomplishments", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const rows = await db.select().from(recruiterAccomplishmentsTable)
    .where(eq(recruiterAccomplishmentsTable.sequenceId, id))
    .orderBy(asc(recruiterAccomplishmentsTable.orderIdx), asc(recruiterAccomplishmentsTable.id));
  res.json({ accomplishments: rows });
}));

router.post("/recruiter/sequences/:id/accomplishments", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  if (!await sequenceExists(id)) { res.status(404).json({ error: "sequence_not_found" }); return; }
  const b = req.body ?? {};
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name) { res.status(400).json({ error: "name_required" }); return; }
  const [row] = await db.insert(recruiterAccomplishmentsTable).values({
    sequenceId: id,
    name,
    timePct: typeof b.timePct === "number" ? b.timePct : null,
    criteriaCategoriesJson: Array.isArray(b.criteriaCategories) ? b.criteriaCategories : [],
    criteriaText: typeof b.criteriaText === "string" ? b.criteriaText : null,
    orderIdx: typeof b.orderIdx === "number" ? b.orderIdx : 0,
  }).returning();
  audit({ action: "selection.accomplishment.create", actor: actor(req), sequenceId: id, id: row?.id });
  res.status(201).json({ accomplishment: row });
}));

router.patch("/recruiter/accomplishments/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const b = req.body ?? {};
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof b.name === "string") patch.name = b.name.trim();
  if (typeof b.timePct === "number" || b.timePct === null) patch.timePct = b.timePct;
  if (Array.isArray(b.criteriaCategories)) patch.criteriaCategoriesJson = b.criteriaCategories;
  if (typeof b.criteriaText === "string" || b.criteriaText === null) patch.criteriaText = b.criteriaText;
  if (typeof b.orderIdx === "number") patch.orderIdx = b.orderIdx;
  const [row] = await db.update(recruiterAccomplishmentsTable).set(patch)
    .where(eq(recruiterAccomplishmentsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "not_found" }); return; }
  audit({ action: "selection.accomplishment.update", actor: actor(req), id });
  res.json({ accomplishment: row });
}));

router.delete("/recruiter/accomplishments/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  await db.delete(recruiterAccomplishmentsTable).where(eq(recruiterAccomplishmentsTable.id, id));
  audit({ action: "selection.accomplishment.delete", actor: actor(req), id });
  res.json({ ok: true });
}));

// ── Qualifications (Must/Desired) ───────────────────────────────────────────

router.get("/recruiter/sequences/:id/qualifications", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const rows = await db.select().from(recruiterQualificationsTable)
    .where(eq(recruiterQualificationsTable.sequenceId, id))
    .orderBy(asc(recruiterQualificationsTable.kind), asc(recruiterQualificationsTable.orderIdx), asc(recruiterQualificationsTable.id));
  res.json({ qualifications: rows });
}));

router.post("/recruiter/sequences/:id/qualifications", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  if (!await sequenceExists(id)) { res.status(404).json({ error: "sequence_not_found" }); return; }
  const b = req.body ?? {};
  const kind = b.kind === "must" || b.kind === "desired" ? b.kind : null;
  const outputNoun = typeof b.outputNoun === "string" ? b.outputNoun.trim() : "";
  if (!kind || !outputNoun) { res.status(400).json({ error: "kind_and_output_noun_required" }); return; }
  const [row] = await db.insert(recruiterQualificationsTable).values({
    sequenceId: id, kind, outputNoun,
    accomplishmentId: typeof b.accomplishmentId === "number" ? b.accomplishmentId : null,
    proficiency: typeof b.proficiency === "string" ? b.proficiency : null,
    bemCell: typeof b.bemCell === "string" ? b.bemCell : null,
    signalPattern: typeof b.signalPattern === "string" ? b.signalPattern : null,
    weight: typeof b.weight === "number" ? Math.max(1, Math.floor(b.weight)) : 1,
    orderIdx: typeof b.orderIdx === "number" ? b.orderIdx : 0,
    notes: typeof b.notes === "string" ? b.notes : null,
  }).returning();
  audit({ action: "selection.qualification.create", actor: actor(req), sequenceId: id, id: row?.id, kind });
  res.status(201).json({ qualification: row });
}));

router.patch("/recruiter/qualifications/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const b = req.body ?? {};
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (b.kind === "must" || b.kind === "desired") patch.kind = b.kind;
  if (typeof b.outputNoun === "string") patch.outputNoun = b.outputNoun.trim();
  if ("accomplishmentId" in b) patch.accomplishmentId = typeof b.accomplishmentId === "number" ? b.accomplishmentId : null;
  if ("proficiency" in b) patch.proficiency = b.proficiency ?? null;
  if ("bemCell" in b) patch.bemCell = b.bemCell ?? null;
  if ("signalPattern" in b) patch.signalPattern = b.signalPattern ?? null;
  if (typeof b.weight === "number") patch.weight = Math.max(1, Math.floor(b.weight));
  if (typeof b.orderIdx === "number") patch.orderIdx = b.orderIdx;
  if ("notes" in b) patch.notes = b.notes ?? null;
  const [row] = await db.update(recruiterQualificationsTable).set(patch)
    .where(eq(recruiterQualificationsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "not_found" }); return; }
  audit({ action: "selection.qualification.update", actor: actor(req), id });
  res.json({ qualification: row });
}));

router.delete("/recruiter/qualifications/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  await db.delete(recruiterQualificationsTable).where(eq(recruiterQualificationsTable.id, id));
  audit({ action: "selection.qualification.delete", actor: actor(req), id });
  res.json({ ok: true });
}));

// ── Forced-choice weighting (Task H.1) ──────────────────────────────────────

router.get("/recruiter/sequences/:id/qualifications/pairs", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  // Forced-choice runs only on Desired qualifications — Musts are hard
  // filters, not weighted. Returns pair list + current weights so the UI
  // can resume a partially-completed matrix.
  const quals = await db.select().from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, id), eq(recruiterQualificationsTable.kind, "desired")),
  ).orderBy(asc(recruiterQualificationsTable.orderIdx), asc(recruiterQualificationsTable.id));
  const ids = quals.map((q) => q.id);
  res.json({
    qualifications: quals.map((q) => ({ id: q.id, outputNoun: q.outputNoun, weight: q.weight })),
    pairs: enumeratePairs(ids),
  });
}));

router.post("/recruiter/sequences/:id/qualifications/forced-choice", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const picks = Array.isArray(req.body?.picks) ? req.body.picks as { a: number; b: number; winner: number }[] : [];
  const desired = await db.select({ id: recruiterQualificationsTable.id }).from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, id), eq(recruiterQualificationsTable.kind, "desired")),
  );
  const ids = desired.map((d) => d.id);
  const weights = computeForcedChoiceWeights(ids, picks);
  // Apply weights inside a single DB transaction so a mid-loop failure
  // doesn't leave the matrix in a half-applied state. If picks don't cover
  // a qual it gets weight=1 (the wins+1 default from
  // computeForcedChoiceWeights).
  await db.transaction(async (tx) => {
    for (const [qid, w] of weights) {
      await tx.update(recruiterQualificationsTable).set({ weight: w, updatedAt: new Date() })
        .where(eq(recruiterQualificationsTable.id, qid));
    }
  });
  audit({ action: "selection.forced_choice.apply", actor: actor(req), sequenceId: id, picks: picks.length, qualCount: ids.length });
  res.json({ ok: true, weights: Object.fromEntries(weights) });
}));

// ── Interview question bank ─────────────────────────────────────────────────

router.get("/recruiter/qualifications/:id/questions", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const rows = await db.select().from(recruiterInterviewQuestionsTable)
    .where(eq(recruiterInterviewQuestionsTable.qualificationId, id))
    .orderBy(asc(recruiterInterviewQuestionsTable.orderIdx), asc(recruiterInterviewQuestionsTable.id));
  res.json({ questions: rows });
}));

router.post("/recruiter/qualifications/:id/questions", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const b = req.body ?? {};
  const prompt = typeof b.prompt === "string" ? b.prompt.trim() : "";
  if (!prompt) { res.status(400).json({ error: "prompt_required" }); return; }
  const anchors = Array.isArray(b.ratingAnchors)
    ? (b.ratingAnchors as any[]).filter((a) => a && typeof a.score === "number" && typeof a.anchor === "string")
        .map((a) => ({ score: Math.max(1, Math.min(5, Math.floor(a.score))), anchor: String(a.anchor) }))
    : [];
  const [row] = await db.insert(recruiterInterviewQuestionsTable).values({
    qualificationId: id, prompt, ratingAnchorsJson: anchors,
    orderIdx: typeof b.orderIdx === "number" ? b.orderIdx : 0,
  }).returning();
  audit({ action: "selection.question.create", actor: actor(req), qualificationId: id, id: row?.id });
  res.status(201).json({ question: row });
}));

router.patch("/recruiter/questions/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const b = req.body ?? {};
  const patch: Record<string, unknown> = {};
  if (typeof b.prompt === "string") patch.prompt = b.prompt.trim();
  if (Array.isArray(b.ratingAnchors)) {
    patch.ratingAnchorsJson = (b.ratingAnchors as any[])
      .filter((a) => a && typeof a.score === "number" && typeof a.anchor === "string")
      .map((a) => ({ score: Math.max(1, Math.min(5, Math.floor(a.score))), anchor: String(a.anchor) }));
  }
  if (typeof b.orderIdx === "number") patch.orderIdx = b.orderIdx;
  const [row] = await db.update(recruiterInterviewQuestionsTable).set(patch)
    .where(eq(recruiterInterviewQuestionsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "not_found" }); return; }
  audit({ action: "selection.question.update", actor: actor(req), id });
  res.json({ question: row });
}));

router.delete("/recruiter/questions/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  await db.delete(recruiterInterviewQuestionsTable).where(eq(recruiterInterviewQuestionsTable.id, id));
  audit({ action: "selection.question.delete", actor: actor(req), id });
  res.json({ ok: true });
}));

// ── Interview sessions ──────────────────────────────────────────────────────

router.post("/recruiter/interviews", handle(async (req, res) => {
  const b = req.body ?? {};
  const sequenceId = Number(b.sequenceId);
  const contactId = Number(b.contactId);
  if (!Number.isFinite(sequenceId) || !Number.isFinite(contactId)) {
    res.status(400).json({ error: "sequence_and_contact_required" }); return;
  }
  const messageId = typeof b.messageId === "number" ? b.messageId : null;
  // Reuse an existing in-progress session if one exists for this trio so a
  // double-click on "Start Interview" doesn't generate duplicates. We rely
  // on the partial unique index `recruiter_interview_sessions_inprog_unique`
  // (see createIndexes.ts) to guarantee at most one in-progress row per
  // (sequence, contact) — so even a concurrent racing request will land
  // here, hit the conflict, and fall through to the SELECT path below.
  const inserted = await db.execute(sql`
    INSERT INTO recruiter_interview_sessions (sequence_id, contact_id, message_id, interviewer_email, status)
    VALUES (${sequenceId}, ${contactId}, ${messageId}, ${actor(req)}, 'in_progress')
    ON CONFLICT DO NOTHING
    RETURNING *
  `);
  let session: any = (inserted as any).rows?.[0];
  if (!session) {
    const [existing] = await db.select().from(recruiterInterviewSessionsTable).where(
      and(
        eq(recruiterInterviewSessionsTable.sequenceId, sequenceId),
        eq(recruiterInterviewSessionsTable.contactId, contactId),
        eq(recruiterInterviewSessionsTable.status, "in_progress"),
      ),
    ).orderBy(desc(recruiterInterviewSessionsTable.id)).limit(1);
    session = existing;
  } else {
    audit({ action: "selection.interview.create", actor: actor(req), id: session.id, sequenceId, contactId });
  }
  res.status(201).json({ session });
}));

router.get("/recruiter/interviews/:id", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const [session] = await db.select().from(recruiterInterviewSessionsTable)
    .where(eq(recruiterInterviewSessionsTable.id, id)).limit(1);
  if (!session) { res.status(404).json({ error: "not_found" }); return; }

  // Build the interview pack: ALL Desired qualifications for the sequence
  // (Musts are pre-filtered, not interviewed) + their questions + any
  // ratings the operator already captured.
  const quals = await db.select().from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, session.sequenceId), eq(recruiterQualificationsTable.kind, "desired")),
  ).orderBy(asc(recruiterQualificationsTable.orderIdx), asc(recruiterQualificationsTable.id));
  const qualIds = quals.map((q) => q.id);
  const questions = qualIds.length
    ? await db.select().from(recruiterInterviewQuestionsTable)
        .where(inArray(recruiterInterviewQuestionsTable.qualificationId, qualIds))
        .orderBy(asc(recruiterInterviewQuestionsTable.orderIdx), asc(recruiterInterviewQuestionsTable.id))
    : [];
  const responses = await db.select().from(recruiterInterviewResponsesTable)
    .where(eq(recruiterInterviewResponsesTable.sessionId, id));

  // Contact identity for the dialog header.
  const [contact] = await db.select({
    id: recruitingContactsTable.id,
    fullName: recruitingContactsTable.fullName,
    title: recruitingContactsTable.title,
    companyName: recruitingContactsTable.companyName,
    email: recruitingContactsTable.email,
  }).from(recruitingContactsTable).where(eq(recruitingContactsTable.id, session.contactId)).limit(1);

  res.json({ session, contact, qualifications: quals, questions, responses });
}));

router.post("/recruiter/interviews/:id/responses", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const items = Array.isArray(req.body?.responses) ? req.body.responses as { questionId: number; rating: number; notes?: string }[] : [];
  if (items.length === 0) { res.json({ ok: true, written: 0 }); return; }

  // Upsert on (sessionId, questionId) — the unique index lets ON CONFLICT
  // handle the resume-an-in-progress-interview case without explicit
  // existence checks. Ratings are clamped server-side too (defense in depth).
  let written = 0;
  for (const it of items) {
    if (!Number.isFinite(it.questionId) || !Number.isFinite(it.rating)) continue;
    const rating = Math.max(1, Math.min(5, Math.floor(it.rating)));
    await db.execute(sql`
      INSERT INTO recruiter_interview_responses (session_id, question_id, rating, notes)
      VALUES (${id}, ${it.questionId}, ${rating}, ${it.notes ?? null})
      ON CONFLICT (session_id, question_id) DO UPDATE
        SET rating = EXCLUDED.rating, notes = EXCLUDED.notes
    `);
    written += 1;
  }
  audit({ action: "selection.interview.responses", actor: actor(req), id, written });
  res.json({ ok: true, written });
}));

router.post("/recruiter/interviews/:id/finalize", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const [session] = await db.select().from(recruiterInterviewSessionsTable)
    .where(eq(recruiterInterviewSessionsTable.id, id)).limit(1);
  if (!session) { res.status(404).json({ error: "not_found" }); return; }

  const quals = await db.select().from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, session.sequenceId), eq(recruiterQualificationsTable.kind, "desired")),
  );
  const qualIds = quals.map((q) => q.id);
  const questions = qualIds.length
    ? await db.select().from(recruiterInterviewQuestionsTable)
        .where(inArray(recruiterInterviewQuestionsTable.qualificationId, qualIds))
    : [];
  const responses = await db.select().from(recruiterInterviewResponsesTable)
    .where(eq(recruiterInterviewResponsesTable.sessionId, id));

  const score = computeInterviewScore(
    quals.map((q) => ({ id: q.id, weight: q.weight })),
    questions.map((q) => ({ id: q.id, qualificationId: q.qualificationId })),
    responses.map((r) => ({ questionId: r.questionId, rating: r.rating })),
  );
  const body = req.body ?? {};
  const recommendation = body.recommendation && ["top","possible","reject","other_position"].includes(body.recommendation)
    ? body.recommendation as string
    : suggestRecommendation(score.normalized);
  const notes = typeof body.notes === "string" ? body.notes : session.notes ?? null;

  const [updated] = await db.update(recruiterInterviewSessionsTable).set({
    status: "completed",
    recommendation,
    finalScore: Math.round(score.normalized * 100),  // store ×100 for integer fidelity
    notes,
    completedAt: new Date(),
  }).where(eq(recruiterInterviewSessionsTable.id, id)).returning();

  audit({ action: "selection.interview.finalize", actor: actor(req), id, recommendation, normalized: score.normalized });
  await emitPersistedOutcome({
    tenantId: "talent-scout", actorId: actor(req), toolId: "talent-scout",
    action: "candidate.interviewed", entityType: "candidate", entityId: updated.contactId,
    relatedId: updated.sequenceId, outcome: "verified", contextBucket: "interviewed",
  });
  res.json({ session: updated, score });
}));

// List interview sessions for a contact (for inbox detail badge/history).
router.get("/recruiter/contacts/:id/interviews", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const rows = await db.select().from(recruiterInterviewSessionsTable)
    .where(eq(recruiterInterviewSessionsTable.contactId, id))
    .orderBy(desc(recruiterInterviewSessionsTable.createdAt));
  res.json({ interviews: rows });
}));

// Re-evaluate the must-gate for an already-stored candidate's profile tags
// against the current quals — used by the inbox detail dialog to show WHY a
// 'rejected' draft was rejected. Stateless — no DB writes.
router.post("/recruiter/sequences/:id/must-gate/preview", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const tags = Array.isArray(req.body?.tags) ? req.body.tags as string[] : [];
  const quals = await db.select().from(recruiterQualificationsTable).where(
    and(eq(recruiterQualificationsTable.sequenceId, id), eq(recruiterQualificationsTable.kind, "must")),
  );
  const tokensByQual = quals.map((q) => ({
    id: q.id, outputNoun: q.outputNoun, signalPattern: q.signalPattern,
  }));
  const candidateSet = new Set(tags.map((t) => t.toLowerCase()));
  const results = tokensByQual.map((q) => {
    const toks = (q.signalPattern ?? "").toLowerCase().split(",").map((t) => t.trim()).filter(Boolean);
    const matched = toks.filter((t) => candidateSet.has(t));
    return {
      qualificationId: q.id, outputNoun: q.outputNoun,
      tokens: toks, matched,
      passed: toks.length === 0 || matched.length > 0,
    };
  });
  res.json({ results, allPassed: results.every((r) => r.passed) });
}));

// Profile-tag passthrough helper for the inbox: turn a contact's enrichmentRaw
// into the same tag set the scoring path uses. Lets the UI show "why
// rejected" without re-implementing the extractor.
router.get("/recruiter/contacts/:id/profile-tags", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const [row] = await db.select().from(recruitingContactsTable).where(eq(recruitingContactsTable.id, id)).limit(1);
  if (!row) { res.status(404).json({ error: "not_found" }); return; }
  const p = (row.enrichmentRaw as any) ?? {};
  const tags = profileToTags({
    title: row.title ?? p.title ?? null,
    headline: p.headline ?? null,
    skills: Array.isArray(p.skills) ? p.skills : null,
    summary: p.summary ?? null,
    companyName: row.companyName ?? p.organization?.name ?? null,
    extraText: buildEnrichmentHaystack(row.enrichmentRaw),
  });
  res.json({ tags });
}));

// ─────────────────────────────────────────────────────────────────────────────
//  Auto-fill Performance Description from a scout's job description.
//
//  Read-only LLM proposal — never writes to the DB. The operator reviews the
//  shape in a dialog and explicitly applies the bits they want via the
//  existing create endpoints (POST .../accomplishments, .../qualifications,
//  PATCH .../performance-description). Returning 502 on bad LLM output is
//  intentional: the failure is upstream, not in this handler.
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
//  Auto-suggest additional qualifications from an existing Performance Desc.
//
//  Operator is sitting on the Qualifications tab; this endpoint reads the
//  scout's perf-desc JSON + accomplishments + existing quals, and asks the
//  LLM what's missing. Pure proposal — never writes. Empty `qualifications`
//  array is a valid response ("you've covered everything").
// ─────────────────────────────────────────────────────────────────────────────
router.post("/recruiter/sequences/:id/auto-qualifications", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Bad sequence id" }); return; }
  const [seq] = await db
    .select({
      roleTitle: recruiterSequencesTable.roleTitle,
      brief: recruiterSequencesTable.brief,
      requirements: recruiterSequencesTable.requirements,
      perfDesc: recruiterSequencesTable.performanceDescriptionJson,
    })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!seq) { res.status(404).json({ error: "Scout not found" }); return; }
  if (!seq.brief?.trim()) {
    res.status(409).json({ error: "Scout has no brief", detail: "Add a brief before suggesting — the LLM grounds proposals in the JD." });
    return;
  }
  const pd = (seq.perfDesc as any) ?? {};
  const accomplishments = await db
    .select({ name: recruiterAccomplishmentsTable.name, timePct: recruiterAccomplishmentsTable.timePct })
    .from(recruiterAccomplishmentsTable)
    .where(eq(recruiterAccomplishmentsTable.sequenceId, id));
  const existing = await db
    .select({ kind: recruiterQualificationsTable.kind, outputNoun: recruiterQualificationsTable.outputNoun })
    .from(recruiterQualificationsTable)
    .where(eq(recruiterQualificationsTable.sequenceId, id));
  try {
    const { autoProposeAdditionalQualifications } = await import("../services/llmAutoQualify.js");
    const proposal = await autoProposeAdditionalQualifications({
      roleTitle: seq.roleTitle,
      brief: seq.brief,
      requirements: seq.requirements,
      perfDesc: {
        accomplishments: accomplishments.map((a) => ({ name: a.name, timePct: a.timePct })),
        workRelationships: {
          supervisors: String(pd?.workRelationships?.supervisors ?? ""),
          subordinates: String(pd?.workRelationships?.subordinates ?? ""),
          customers: String(pd?.workRelationships?.customers ?? ""),
        },
        conditions: {
          careerPath: String(pd?.conditions?.careerPath ?? ""),
          workNature: String(pd?.conditions?.workNature ?? ""),
          schedule: String(pd?.conditions?.schedule ?? ""),
          tools: String(pd?.conditions?.tools ?? ""),
          environment: String(pd?.conditions?.environment ?? ""),
          security: String(pd?.conditions?.security ?? ""),
          salary: String(pd?.conditions?.salary ?? ""),
          benefits: String(pd?.conditions?.benefits ?? ""),
        },
      },
      existing: existing.map((q) => ({ kind: q.kind as "must" | "desired", outputNoun: q.outputNoun })),
    });
    audit({ action: "selection.auto_qualifications", actor: actor(req), sequenceId: id,
      proposed: proposal.qualifications.length, existingCount: existing.length });
    res.json({ sequenceId: id, proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.auto_qualifications", actor: actor(req), status: "fail", sequenceId: id, error: msg });
    res.status(502).json({ error: "Suggest failed", detail: msg });
  }
}));

// ─────────────────────────────────────────────────────────────────────────────
//  Auto-suggest BARS interview questions for one qualification.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/recruiter/qualifications/:id/auto-questions", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Bad qualification id" }); return; }
  const [qual] = await db
    .select({
      id: recruiterQualificationsTable.id,
      sequenceId: recruiterQualificationsTable.sequenceId,
      outputNoun: recruiterQualificationsTable.outputNoun,
      proficiency: recruiterQualificationsTable.proficiency,
      signalPattern: recruiterQualificationsTable.signalPattern,
    })
    .from(recruiterQualificationsTable)
    .where(eq(recruiterQualificationsTable.id, id)).limit(1);
  if (!qual) { res.status(404).json({ error: "Qualification not found" }); return; }
  const [seq] = await db
    .select({
      roleTitle: recruiterSequencesTable.roleTitle,
      brief: recruiterSequencesTable.brief,
      perfDesc: recruiterSequencesTable.performanceDescriptionJson,
    })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, qual.sequenceId)).limit(1);
  if (!seq || !seq.brief?.trim()) {
    res.status(409).json({ error: "Scout has no brief", detail: "Add a brief before suggesting questions." });
    return;
  }
  const pd = (seq.perfDesc as any) ?? {};
  const accs = await db
    .select({ name: recruiterAccomplishmentsTable.name })
    .from(recruiterAccomplishmentsTable)
    .where(eq(recruiterAccomplishmentsTable.sequenceId, qual.sequenceId));
  const existingQs = await db
    .select({ prompt: recruiterInterviewQuestionsTable.prompt })
    .from(recruiterInterviewQuestionsTable)
    .where(eq(recruiterInterviewQuestionsTable.qualificationId, id));
  try {
    const { autoProposeInterviewQuestions } = await import("../services/llmAutoQualify.js");
    const proposal = await autoProposeInterviewQuestions({
      roleTitle: seq.roleTitle,
      brief: seq.brief,
      qual: {
        outputNoun: qual.outputNoun,
        proficiency: qual.proficiency,
        signalPattern: qual.signalPattern,
      },
      perfDesc: {
        accomplishments: accs.map((a) => ({ name: a.name })),
        workNature: pd?.conditions?.workNature ? String(pd.conditions.workNature) : null,
        tools: pd?.conditions?.tools ? String(pd.conditions.tools) : null,
      },
      existingPrompts: existingQs.map((q) => q.prompt),
    });
    audit({ action: "selection.auto_questions", actor: actor(req), qualificationId: id,
      proposed: proposal.questions.length, existingCount: existingQs.length });
    res.json({ qualificationId: id, proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.auto_questions", actor: actor(req), status: "fail", qualificationId: id, error: msg });
    res.status(502).json({ error: "Suggest failed", detail: msg });
  }
}));

router.post("/recruiter/sequences/:id/auto-perf-desc", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Bad sequence id" }); return; }
  const [seq] = await db
    .select({
      id: recruiterSequencesTable.id,
      roleTitle: recruiterSequencesTable.roleTitle,
      brief: recruiterSequencesTable.brief,
      requirements: recruiterSequencesTable.requirements,
    })
    .from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!seq) { res.status(404).json({ error: "Scout not found" }); return; }
  if (!seq.brief?.trim()) {
    res.status(409).json({ error: "Scout has no brief", detail: "Add a brief to the scout before auto-filling — the LLM needs the JD as input." });
    return;
  }
  try {
    const { autoProposePerformanceDescription } = await import("../services/llmAutoQualify.js");
    const proposal = await autoProposePerformanceDescription({
      roleTitle: seq.roleTitle,
      brief: seq.brief,
      requirements: seq.requirements,
    });
    audit({ action: "selection.auto_perf_desc", actor: actor(req), sequenceId: id,
      counts: { accomplishments: proposal.accomplishments.length, qualifications: proposal.qualifications.length } });
    res.json({ sequenceId: id, proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.auto_perf_desc", actor: actor(req), status: "fail", sequenceId: id, error: msg });
    res.status(502).json({ error: "Auto-fill failed", detail: msg });
  }
}));

// ─────────────────────────────────────────────────────────────────────────────
//  AI-assisted JD Writer — draft a fresh scout brief from a seed.
//
//  Read-only proposal surface, identical contract style to auto-perf-desc
//  above: never writes to recruiter_sequences. The dialog calls this, the
//  operator clicks "Use this", the parent CreateScoutDialog form fills,
//  ACORN + Create remain the gate. 400 on bad input (thin seed), 502 on
//  bad LLM output — the failure is upstream, not in this handler.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/recruiter/jd-writer/draft", handle(async (req, res) => {
  const body = req.body ?? {};
  const seedRoleTitle = typeof body.seedRoleTitle === "string" ? body.seedRoleTitle : "";
  const seedNotes = typeof body.seedNotes === "string" ? body.seedNotes : "";
  const seedRequirements = typeof body.seedRequirements === "string" ? body.seedRequirements : "";
  // Length caps mirror the create-sequence validator (8000 chars on each
  // text field). Reject oversized seeds at the boundary so the LLM call
  // never sees them.
  if (seedRoleTitle.length > 400 || seedNotes.length > 8000 || seedRequirements.length > 8000) {
    res.status(400).json({ error: "Seed too large", detail: "Each seed field has a per-field cap; trim and try again." });
    return;
  }
  try {
    const { draftJobDescriptionWithAi } = await import("../services/llmJdWriter.js");
    const proposal = await draftJobDescriptionWithAi({ seedRoleTitle, seedNotes, seedRequirements });
    audit({ action: "selection.jd_writer_draft", actor: actor(req),
      seedLen: { title: seedRoleTitle.length, notes: seedNotes.length, reqs: seedRequirements.length },
      sources: proposal.sourceTitles.length });
    res.json({ proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.jd_writer_draft", actor: actor(req), status: "fail", error: msg });
    // "Seed too thin" is the user's fault → 400, everything else upstream → 502.
    const status = msg.startsWith("Seed too thin") ? 400 : 502;
    res.status(status).json({ error: status === 400 ? "Seed too thin" : "Draft failed", detail: msg });
  }
}));

// ─────────────────────────────────────────────────────────────────────────────
//  AI-assisted JD Writer (file) — same proposal contract as /jd-writer/draft
//  but the seed comes from an uploaded JD file (PDF/DOCX/TXT/MD). Extracts
//  text server-side using the same pdf-parse / mammoth stack the postings
//  parser uses, then passes the extracted text as `seedNotes` into the
//  llmJdWriter so the operator gets a finished scout brief in one click.
//
//  Read-only: never writes to recruiter_sequences. The dialog calls this,
//  the operator clicks "Use this draft" in JdWriterDialog, ACORN + Create
//  remain the gate.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/recruiter/jd-writer/parse-file", handle(async (req, res) => {
  const body = req.body ?? {};
  const filename = typeof body.filename === "string" ? body.filename : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
  const content = typeof body.content === "string" ? body.content : "";
  const seedRoleTitle = typeof body.seedRoleTitle === "string" ? body.seedRoleTitle : "";
  const seedRequirements = typeof body.seedRequirements === "string" ? body.seedRequirements : "";
  if (!filename || !content) {
    res.status(400).json({ error: "missing_fields", detail: "filename and content (base64) are required" });
    return;
  }
  if (seedRoleTitle.length > 400 || seedRequirements.length > 8000) {
    res.status(400).json({ error: "Seed too large", detail: "seedRoleTitle ≤400, seedRequirements ≤8000." });
    return;
  }
  const buffer = Buffer.from(content, "base64");
  if (buffer.length > 50 * 1024 * 1024) {
    res.status(400).json({ error: "file_too_large", detail: "Max 50 MB; for larger files, paste the JD text instead." });
    return;
  }

  // Identical extraction logic to /recruiter/postings/parse-file so a JD
  // that parses there will also parse here. If we ever change one we
  // should refactor both into a shared helper — kept inline for now to
  // avoid premature abstraction.
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const lowerMime = mimeType.toLowerCase();
  let extracted = "";
  try {
    if (ext === "pdf" || lowerMime.includes("pdf")) {
      const { createRequire } = await import("module");
      const _req = createRequire(import.meta.url);
      const pdfParse: (b: Buffer) => Promise<{ text: string }> = _req("pdf-parse");
      const pdf = await pdfParse(buffer);
      extracted = (pdf.text ?? "").trim();
    } else if (ext === "docx" || lowerMime.includes("wordprocessingml") || lowerMime.includes("msword")) {
      const mammoth = (await import("mammoth")).default;
      const r = await mammoth.extractRawText({ buffer });
      extracted = (r.value ?? "").trim();
    } else if (["txt", "md"].includes(ext) || lowerMime.startsWith("text/")) {
      extracted = buffer.toString("utf8").trim();
    } else {
      res.status(415).json({ error: "unsupported_type", detail: `Unsupported file type ".${ext}". Supported: .pdf, .docx, .txt, .md` });
      return;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.jd_writer_parse_file", actor: actor(req), status: "fail",
      filename: filename.slice(0, 120), step: "extract", error: msg });
    res.status(422).json({ error: "extraction_failed", detail: `Could not extract text from "${filename}". ${msg}` });
    return;
  }

  if (extracted.length < 120) {
    res.status(422).json({ error: "no_text", detail: `Extracted only ${extracted.length} chars from "${filename}" — likely a scanned PDF with no text layer. Paste the JD instead.` });
    return;
  }

  // Cap at 8000 chars to match the seedNotes contract on /jd-writer/draft —
  // the LLM truncates anything longer anyway and we want the limit visible
  // to the operator rather than silently dropped.
  const seedNotes = extracted.length > 8000 ? extracted.slice(0, 8000) : extracted;
  try {
    const { draftJobDescriptionWithAi } = await import("../services/llmJdWriter.js");
    const proposal = await draftJobDescriptionWithAi({ seedRoleTitle, seedNotes, seedRequirements });
    audit({ action: "selection.jd_writer_parse_file", actor: actor(req),
      filename: filename.slice(0, 120), bytes: buffer.length, extractedLen: extracted.length,
      truncated: extracted.length > 8000, sources: proposal.sourceTitles.length });
    res.json({ proposal, extractedChars: extracted.length, truncated: extracted.length > 8000 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.jd_writer_parse_file", actor: actor(req), status: "fail",
      filename: filename.slice(0, 120), step: "llm", error: msg });
    const status = msg.startsWith("Seed too thin") ? 400 : 502;
    res.status(status).json({ error: status === 400 ? "Seed too thin" : "Draft failed", detail: msg });
  }
}));

// ─────────────────────────────────────────────────────────────────────────────
//  Job Posting bridge — turn arbitrary JD text or an uploaded JD file into
//  posting-shaped fields for the Job Board "New posting" form.
//
//  Two entry points, both read-only proposal surfaces (no DB writes):
//    • POST /recruiter/postings/parse-text  — {text, sourceLabel?}
//        Used by the "Draft with AI" → "Use this for a posting" path, the
//        "Paste a JD" path, and the "From scout" path (client sends the
//        scout's brief as text).
//    • POST /recruiter/postings/parse-file  — {filename, mimeType, content: base64}
//        Used by the "Upload JD" path. Server-side extracts text from
//        PDF / DOCX / TXT, then parses. Mirrors /api/documents/parse-
//        universal's envelope so the client uses one upload pattern
//        everywhere. Mounted under largeJson (50mb) in app.ts.
//
//  The operator clicks "Use this draft" in the dialog and the parent
//  posting form fills; Create + admin moderation remain the gate.
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
//  Clone & Revise — take an EXISTING posting we already cached from a partner
//  board (Adzuna, USAJOBS, Greenhouse, …) and rewrite it for the cleared /
//  nuclear / biomed buyer using the same Gilbert tone + W=A/B framing the
//  rest of the platform uses.
//
//  Read-only proposal surface, same as parse-text / parse-file above. The
//  dialog renders the proposal, the operator clicks "Use this draft" in
//  ProposalReview, and the parent posting form fills. Admin moderation
//  remains the gate before anything appears on the public board.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/recruiter/postings/clone-revise", handle(async (req, res) => {
  const body = req.body ?? {};
  const sourceKind = String(body.sourceKind ?? "agg");
  const sourceId = Number(body.sourceId);
  const targetPersona = typeof body.targetPersona === "string" ? body.targetPersona : "";

  if (!Number.isFinite(sourceId) || sourceId <= 0) {
    res.status(400).json({ error: "missing_fields", detail: "sourceId (positive integer) is required" });
    return;
  }
  if (targetPersona.length > 1200) {
    res.status(400).json({ error: "persona_too_large", detail: "targetPersona must be ≤ 1200 chars" });
    return;
  }
  // v1 scope — agg rows only. Own postings already have a posting form
  // and don't need a rewrite path; if we add /own support later, branch
  // here on sourceKind and select from the right table.
  if (sourceKind !== "agg") {
    res.status(400).json({ error: "unsupported_kind", detail: `sourceKind="${sourceKind}" not supported yet — only "agg"` });
    return;
  }

  try {
    const { eq } = await import("drizzle-orm");
    const { db, recruitingAggregatedJobsTable } = await import("@workspace/db");
    const rows = await db.select().from(recruitingAggregatedJobsTable)
      .where(eq(recruitingAggregatedJobsTable.id, sourceId))
      .limit(1);
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "not_found", detail: `No aggregated job with id=${sourceId}` });
      return;
    }
    const { cloneAndRevisePosting } = await import("../services/llmJdCloneRevise.js");
    const proposal = await cloneAndRevisePosting({
      source: {
        source: row.source,
        companyName: row.companyName,
        title: row.title,
        location: row.location,
        department: row.department,
        workType: row.workType,
        description: row.description,
        applyUrl: row.applyUrl,
      },
      targetPersona: targetPersona || undefined,
    });
    audit({ action: "selection.posting_clone_revise", actor: actor(req),
      sourceId, sourceKind, sourceSource: row.source,
      personaLen: targetPersona.length,
      signalCount: proposal.signalTokens.length });
    res.json({ proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.posting_clone_revise", actor: actor(req), status: "fail",
      sourceId, sourceKind, error: msg });
    // "Source too thin" is operator-input fault (400); "Model produced …"
    // and everything else is upstream LLM fault (502). Architect LOW —
    // reserves 400 for genuine input validation failures.
    const status = msg.startsWith("Source too thin") ? 400 : 502;
    res.status(status).json({ error: status === 400 ? "Source too thin" : "Revise failed", detail: msg });
  }
}));

router.post("/recruiter/postings/parse-text", handle(async (req, res) => {
  const body = req.body ?? {};
  const text = typeof body.text === "string" ? body.text : "";
  const sourceLabel = typeof body.sourceLabel === "string" ? body.sourceLabel : "";
  // 30k cap — sanitizer caps to 20k anyway, but reject oversized bodies
  // at the boundary so a 100kb paste doesn't tie up the JSON parser.
  if (text.length > 30_000 || sourceLabel.length > 200) {
    res.status(400).json({ error: "Input too large", detail: "Text must be ≤30,000 chars; trim and try again." });
    return;
  }
  try {
    const { parsePostingFromText } = await import("../services/llmJdParser.js");
    const proposal = await parsePostingFromText(text, sourceLabel || undefined);
    audit({ action: "selection.posting_parse_text", actor: actor(req),
      textLen: text.length, source: sourceLabel.slice(0, 80) || "(unlabeled)" });
    res.json({ proposal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.posting_parse_text", actor: actor(req), status: "fail", error: msg });
    const status = msg.startsWith("Source too thin") || msg.startsWith("Model produced no title") ? 400 : 502;
    res.status(status).json({ error: status === 400 ? "Source too thin" : "Parse failed", detail: msg });
  }
}));

router.post("/recruiter/postings/parse-file", handle(async (req, res) => {
  const body = req.body ?? {};
  const filename = typeof body.filename === "string" ? body.filename : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
  const content = typeof body.content === "string" ? body.content : "";
  if (!filename || !content) {
    res.status(400).json({ error: "missing_fields", detail: "filename and content (base64) are required" });
    return;
  }
  // Cap raw decoded size at 20 MB. Anything larger is almost certainly a
  // scan-only PDF that won't yield text anyway — fail loud, not silent.
  const buffer = Buffer.from(content, "base64");
  if (buffer.length > 50 * 1024 * 1024) {
    res.status(400).json({ error: "file_too_large", detail: "Max 50 MB; for larger files, paste the JD text instead." });
    return;
  }

  // Extract text. Reuse the same parsers /documents/parse-universal uses
  // so behavior is identical: pdf-parse for .pdf, mammoth for .docx,
  // utf8 for .txt/.md. Unknown types → 415.
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const lowerMime = mimeType.toLowerCase();
  let extracted = "";
  try {
    if (ext === "pdf" || lowerMime.includes("pdf")) {
      const { createRequire } = await import("module");
      const _req = createRequire(import.meta.url);
      const pdfParse: (b: Buffer) => Promise<{ text: string }> = _req("pdf-parse");
      const pdf = await pdfParse(buffer);
      extracted = (pdf.text ?? "").trim();
    } else if (ext === "docx" || lowerMime.includes("wordprocessingml") || lowerMime.includes("msword")) {
      const mammoth = (await import("mammoth")).default;
      const r = await mammoth.extractRawText({ buffer });
      extracted = (r.value ?? "").trim();
    } else if (["txt", "md"].includes(ext) || lowerMime.startsWith("text/")) {
      extracted = buffer.toString("utf8").trim();
    } else {
      res.status(415).json({ error: "unsupported_type", detail: `Unsupported file type ".${ext}". Supported: .pdf, .docx, .txt, .md` });
      return;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.posting_parse_file", actor: actor(req), status: "fail",
      filename: filename.slice(0, 120), step: "extract", error: msg });
    res.status(422).json({ error: "extraction_failed", detail: `Could not extract text from "${filename}". ${msg}` });
    return;
  }

  if (extracted.length < 120) {
    res.status(422).json({ error: "no_text", detail: `Extracted only ${extracted.length} chars from "${filename}" — likely a scanned PDF with no text layer. Paste the JD instead.` });
    return;
  }

  try {
    const { parsePostingFromText } = await import("../services/llmJdParser.js");
    const proposal = await parsePostingFromText(extracted, filename);
    audit({ action: "selection.posting_parse_file", actor: actor(req),
      filename: filename.slice(0, 120), bytes: buffer.length, extractedLen: extracted.length });
    res.json({ proposal, extractedChars: extracted.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    audit({ action: "selection.posting_parse_file", actor: actor(req), status: "fail",
      filename: filename.slice(0, 120), step: "llm", error: msg });
    const status = msg.startsWith("Source too thin") || msg.startsWith("Model produced no title") ? 400 : 502;
    res.status(status).json({ error: status === 400 ? "Source too thin" : "Parse failed", detail: msg });
  }
}));

// ─────────────────────────────────────────────────────────────────────────────
//  Sovereign144 / LL144 bias audit.
//
//  GET /api/recruiter/bias-audit?windowDays=365[&sequenceId=..]
//
//  Returns the full LL144 §5-301 shape (per-group selection rates, four-
//  fifths impact ratios, Fisher exact p-values, sensitivity gaps, average
//  AEDT scores). Demographics come from recruiting_contacts.self_reported_
//  demographics_json — missing/empty rows are bucketed as "prefer_not_to_say"
//  and excluded from the four-fifths comparison but counted in the totals.
//
//  Two stage slices today:
//    • "contacted":  any contact who has at least one sent recruiter message
//    • "interviewed": any contact at pipeline stage interview|offer|hired
//  The pool for both stages is the contact set that meets the window
//  filter. This intentionally matches what LL144 §5-301(b)(2) requires:
//  selection rate at each *stage* of the AEDT-assisted process.
// ─────────────────────────────────────────────────────────────────────────────

/** Bucket a contact's self-reported demographics into a stable group key.
 *  Vocabulary: the EEO-1 short codes plus "prefer_not_to_say" for nulls.
 *  We bucket on `race` primarily and fold `sex` in only when present so the
 *  audit can also slice by intersectional category. Callers that want a
 *  different vocabulary (e.g. UK NS-SEC) override by writing their preferred
 *  key into `group_override` on the demographics JSON. */
function bucketDemographic(raw: unknown): GroupKey {
  if (!raw || typeof raw !== "object") return "prefer_not_to_say";
  const obj = raw as Record<string, unknown>;
  if (typeof obj.group_override === "string" && obj.group_override.length > 0) {
    return obj.group_override;
  }
  if (obj.prefer_not_to_say === true) return "prefer_not_to_say";
  const race = typeof obj.race === "string" ? obj.race.toLowerCase().trim() : null;
  const sex = typeof obj.sex === "string" ? obj.sex.toLowerCase().trim() : null;
  if (race && sex) return `${race}_${sex}`;
  if (race) return race;
  if (sex) return sex;
  return "prefer_not_to_say";
}

// ─────────────────────────────────────────────────────────────────────────────
//  Platt calibration — score → P(reply) per scout.
//
//  GET  /recruiter/sequences/:id/calibration  — return current fit + curve.
//  POST /recruiter/sequences/:id/calibrate    — refit from historic data.
//
//  Source of truth for (score, outcome) pairs: recruiter_messages rows
//  where the AEDT actually *sent* a draft to the candidate. We exclude
//  status='draft' (never sent), 'rejected' (must-gate fail, the model
//  never had a chance to be tested), and 'failed'/'bounced' (delivery
//  failure unrelated to candidate fit). Outcome = (status === 'replied').
//  Score = recruiter_messages.candidate_score, a unified 0-100 fit integer
//  (same scale for resume-uploaded and sourced candidates). NOTE: rows drafted
//  before the unified-scoring change stored the learned weight-sum *100 (e.g.
//  400-500) and are NOT on this scale — they must be cleared/backfilled or they
//  will corrupt the Platt fit. The fit is gated (n>=20, positives>=3) so a
//  handful of stale rows stays inert until legacy data is purged.
// ─────────────────────────────────────────────────────────────────────────────

async function loadCalibrationSamples(sequenceId: number): Promise<CalibrationSample[]> {
  // Exclude follow-up messages (followupOfId IS NOT NULL). Architect-flagged:
  // a follow-up copies the parent's candidate_score and shares a candidate
  // with the parent row, so counting both double-counts the outcome and
  // biases the curve toward non-reply (typical follow-up behavior). One
  // sample per candidate-contact per sequence — keep only the originating
  // message (followup_of_id IS NULL).
  const rows = await db
    .select({
      score: recruiterMessagesTable.candidateScore,
      status: recruiterMessagesTable.status,
    })
    .from(recruiterMessagesTable)
    .where(and(
      eq(recruiterMessagesTable.sequenceId, sequenceId),
      inArray(recruiterMessagesTable.status, ["sent", "replied"]),
      isNull(recruiterMessagesTable.followupOfId),
    ));
  const out: CalibrationSample[] = [];
  for (const r of rows) {
    // Skip rows where the score wasn't persisted at draft time — those
    // are pre-feature historical rows and would skew the fit toward 0.
    if (r.score === null || r.score === undefined) continue;
    out.push({ score: r.score, replied: r.status === "replied" });
  }
  return out;
}

router.get("/recruiter/sequences/:id/calibration", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  if (!(await sequenceExists(id))) { res.status(404).json({ error: "sequence_not_found" }); return; }
  const [row] = await db
    .select({ calibrationJson: (recruiterSequencesTable as any).calibrationJson })
    .from(recruiterSequencesTable)
    .where(eq(recruiterSequencesTable.id, id))
    .limit(1);
  const fit = row?.calibrationJson ?? null;
  // Always include the eligible sample count so the UI can say
  // "47 sent · 6 replies — refit available" even before first calibration.
  const samples = await loadCalibrationSamples(id);
  const positives = samples.filter((s) => s.replied).length;
  res.json({
    sequenceId: id,
    fit,
    curve: fit && fit.A !== undefined ? plattCurve(fit as any, 25) : null,
    eligibleSamples: { n: samples.length, positives },
    notes: {
      source: "recruiter_messages where status in (sent, replied) AND candidate_score IS NOT NULL",
      method: "Platt 1999 §2.2 smoothed MLE, Newton's method",
      threshold: "fit marked trustworthy when n >= 20 AND positives >= 3 AND both classes present",
    },
  });
}));

router.post("/recruiter/sequences/:id/calibrate", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  if (!(await sequenceExists(id))) { res.status(404).json({ error: "sequence_not_found" }); return; }
  const samples = await loadCalibrationSamples(id);
  const fit = fitPlatt(samples);
  const stamped = { ...fit, fittedAt: new Date().toISOString() };
  await db.update(recruiterSequencesTable)
    .set({ calibrationJson: stamped as any, updatedAt: new Date() } as any)
    .where(eq(recruiterSequencesTable.id, id));
  audit({
    action: "recruiter.calibration.fit", actor: actor(req),
    sequenceId: id, n: fit.n, positives: fit.positives,
    trustworthy: fit.trustworthy, A: fit.A, B: fit.B,
  });
  res.json({
    sequenceId: id,
    fit: stamped,
    curve: plattCurve(fit, 25),
    sampleProbe: {
      // Worked example for the operator — reply probability at a 25 / 50 / 75
      // fit on the unified 0-100 scale.
      at25: plattPredict(fit, 25),
      at50: plattPredict(fit, 50),
      at75: plattPredict(fit, 75),
    },
  });
}));

router.get("/recruiter/bias-audit", handle(async (req, res) => {
  const windowDays = Math.max(1, Math.min(3650, Number(req.query.windowDays ?? 365)));
  const sequenceIdRaw = req.query.sequenceId;
  const sequenceId = sequenceIdRaw === undefined || sequenceIdRaw === null || sequenceIdRaw === ""
    ? null
    : Number(sequenceIdRaw);
  if (sequenceId !== null && !Number.isFinite(sequenceId)) {
    res.status(400).json({ error: "bad_sequence_id" }); return;
  }
  const windowStart = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);

  // ── Cohort definition (architect-flagged 2026-05) ─────────────────────
  // LL144 §5-301(b)(2) requires "selection rate at each stage of the
  // selection process." The honest cohort is *not* "contacts created in
  // window" — that double-counts pre-existing contacts and conflates the
  // outreach decision with the data-entry decision.
  //
  // Stage 1 — pool→contacted:
  //   pool       = every contact for whom the scout drafted ≥1 message
  //                in the window (the AEDT *evaluated* them)
  //   selected   = those whose message was actually sent (status in
  //                sent|replied) — the AEDT *advanced* them
  //   scoping    = sequenceId filters BOTH pool and selected — if you
  //                ask for one scout's audit, you see only that scout's
  //                evaluated and contacted populations.
  //
  // Stage 2 — contacted→interviewed:
  //   pool       = the Stage-1 *contacted* set (people we actually
  //                reached out to) for the same scoping
  //   selected   = those who reached pipeline stage interview|offer|hired
  //
  // Demographics are read from recruiting_contacts.self_reported_
  // demographics_json. Missing/null is bucketed as "prefer_not_to_say"
  // and reported separately — never folded into another group.
  // ─────────────────────────────────────────────────────────────────────

  // 1. Pull every message-row for the window that scopes our cohort.
  //    `draft`, `approved`, `sent`, `replied`, `failed`, `bounced` are all
  //    AEDT outputs; `rejected` is the must-gate fail (still an AEDT
  //    decision and still counted in the pool).
  const POOL_STATUSES = ["draft", "approved", "sent", "replied", "failed", "bounced", "rejected"];
  const SELECTED_STATUSES = ["sent", "replied"];
  const messageRows = await db
    .select({
      contactId: recruiterMessagesTable.contactId,
      status: recruiterMessagesTable.status,
      sequenceId: recruiterMessagesTable.sequenceId,
      createdAt: recruiterMessagesTable.createdAt,
    })
    .from(recruiterMessagesTable)
    .where(and(
      gte(recruiterMessagesTable.createdAt, windowStart),
      inArray(recruiterMessagesTable.status, POOL_STATUSES),
      sequenceId !== null ? eq(recruiterMessagesTable.sequenceId, sequenceId) : sql`TRUE`,
    ));

  const poolIds = new Set<number>();
  const contactedIds = new Set<number>();
  for (const m of messageRows) {
    poolIds.add(m.contactId);
    if (SELECTED_STATUSES.includes(m.status as any)) contactedIds.add(m.contactId);
  }

  // 2. Pull demographics for the pool only (one query, not per-row).
  const poolList = Array.from(poolIds);
  const contacts = poolList.length === 0 ? [] : await db
    .select({
      id: recruitingContactsTable.id,
      demographics: (recruitingContactsTable as any).selfReportedDemographicsJson,
    })
    .from(recruitingContactsTable)
    .where(inArray(recruitingContactsTable.id, poolList));
  const groupOf = new Map<number, GroupKey>(
    contacts.map((c) => [c.id, bucketDemographic(c.demographics)] as const),
  );

  // 3. Stage 2 — interviewed: pipeline stage in {interview, offer, hired}.
  //    Pool = the Stage-1 contacted set (consistent scoping). We could
  //    optionally filter pipeline by jobId tied to the sequence, but the
  //    schema doesn't carry that link today — explicit limitation noted.
  const contactedList = Array.from(contactedIds);
  const interviewedRows = contactedList.length === 0 ? [] : await db
    .select({ contactId: recruitingPipelineTable.contactId })
    .from(recruitingPipelineTable)
    .where(and(
      inArray(recruitingPipelineTable.contactId, contactedList),
      inArray(recruitingPipelineTable.stage, ["interview", "offer", "hired"]),
    ));
  const interviewedIds = new Set(interviewedRows.map((r) => r.contactId));

  function countByGroup(poolSet: Set<number>, selectedSet: Set<number>): Record<GroupKey, GroupCount> {
    const counts: Record<GroupKey, GroupCount> = {};
    for (const id of poolSet) {
      const g = groupOf.get(id) ?? "prefer_not_to_say";
      if (!counts[g]) counts[g] = { n: 0, selected: 0 };
      counts[g].n += 1;
      if (selectedSet.has(id)) counts[g].selected += 1;
    }
    return counts;
  }

  const reports = {
    contacted: generateAuditReport({
      windowStart: windowStart.toISOString(),
      windowEnd: null,
      stage: "pool→contacted",
      counts: countByGroup(poolIds, contactedIds),
    }),
    interviewed: generateAuditReport({
      windowStart: windowStart.toISOString(),
      windowEnd: null,
      stage: "contacted→interviewed",
      counts: countByGroup(contactedIds, interviewedIds),
    }),
  };

  audit({
    action: "recruiter.bias_audit.read",
    actor: actor(req),
    sequenceId: sequenceId ?? null,
    windowDays,
    poolSize: poolIds.size,
    contactedSize: contactedIds.size,
    interviewedSize: interviewedIds.size,
  });

  res.json({
    generatedAt: new Date().toISOString(),
    windowDays,
    sequenceId: sequenceId ?? null,
    cohort: {
      poolSize: poolIds.size,
      contactedSize: contactedIds.size,
      interviewedSize: interviewedIds.size,
      definition: {
        stage1Pool: "contacts with ≥1 recruiter_messages row (any status) in window",
        stage1Selected: "subset whose message reached status sent|replied",
        stage2Pool: "stage-1 selected (the contacted set)",
        stage2Selected: "subset whose pipeline stage is interview|offer|hired",
      },
    },
    citations: {
      ll144: "NYC Admin Code §20-870 et seq. and 6 RCNY §5-301",
      uniformGuidelines: "29 CFR 1607.4(D)",
    },
    reports,
  });
}));

// Mood-board card — fast AI synthesis of a candidate for the operator.
// POST /recruiter/contacts/:id/mood-board          → Apollo + Gemini, ~2s
// POST /recruiter/contacts/:id/mood-board?web=true → + Google Search grounding, ~10s
// No DB cache yet — React Query on the client side. Optional ?scoutId=N adds
// the active scout's brief + must/desired quals to the prompt so fitFlags
// can score against the role we're hiring for. 502 on bad LLM output keeps
// the failure visible rather than handing the operator a blank card.
router.post("/recruiter/contacts/:id/mood-board", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) { res.status(400).json({ error: "bad_id" }); return; }
  const useWeb = String(req.query.web ?? req.body?.web ?? "") === "true";
  const scoutId = Number(req.query.scoutId ?? req.body?.scoutId ?? 0) || null;

  const [contact] = await db.select().from(recruitingContactsTable)
    .where(eq(recruitingContactsTable.id, id)).limit(1);
  if (!contact) { res.status(404).json({ error: "contact_not_found" }); return; }

  let scoutCtx: { roleTitle: string | null; brief: string | null; mustHaves: string[]; desired: string[] } | undefined;
  if (scoutId) {
    const [seq] = await db.select({
      roleTitle: recruiterSequencesTable.roleTitle,
      brief: recruiterSequencesTable.brief,
    }).from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, scoutId)).limit(1);
    if (seq) {
      const quals = await db.select({
        kind: recruiterQualificationsTable.kind,
        outputNoun: recruiterQualificationsTable.outputNoun,
      }).from(recruiterQualificationsTable)
        .where(eq(recruiterQualificationsTable.sequenceId, scoutId));
      scoutCtx = {
        roleTitle: seq.roleTitle,
        brief: seq.brief,
        mustHaves: quals.filter((q) => q.kind === "must").map((q) => q.outputNoun),
        desired:   quals.filter((q) => q.kind === "desired").map((q) => q.outputNoun),
      };
    }
  }

  try {
    const { synthesizeMoodBoard, synthesizeMoodBoardWithWeb } = await import("../services/llmMoodBoard.js");
    const input = {
      contact: {
        fullName: contact.fullName ?? null,
        title: contact.title ?? null,
        companyName: contact.companyName ?? null,
        location: contact.location ?? null,
        linkedinUrl: contact.linkedinUrl ?? null,
        enrichmentRaw: contact.enrichmentRaw,
      },
      scout: scoutCtx,
    };
    const result = useWeb ? await synthesizeMoodBoardWithWeb(input) : await synthesizeMoodBoard(input);
    if (!result.ok) {
      audit({ action: "moodBoard.synth", actor: actor(req), status: "fail", contactId: id, scoutId, useWeb, error: result.error });
      res.status(502).json({ error: result.error, detail: result.detail ?? null });
      return;
    }
    audit({ action: "moodBoard.synth", actor: actor(req), contactId: id, scoutId, useWeb,
      source: result.source, durationMs: result.durationMs,
      sourceCount: result.card.sources?.length ?? 0 });
    res.json({
      contactId: id,
      scoutId: scoutId ?? null,
      source: result.source,
      generatedAt: new Date(result.generatedAtMs).toISOString(),
      durationMs: result.durationMs,
      card: result.card,
    });
  } catch (err: any) {
    audit({ action: "moodBoard.synth", actor: actor(req), status: "fail", contactId: id, scoutId, useWeb,
      error: err?.message ?? String(err) });
    res.status(502).json({ error: "moodboard_failed", detail: err?.message ?? String(err) });
  }
}));

// ── Cohort Fitness — Truth Sequence Ω (Invention #10) ───────────────────────
//
//  GET /recruiter/sequences/:id/cohort-fitness
//
//  Returns Ω = (1/N)·Σ(Φ_W · R · Ψ_B · δ_A)ᵢ computed from the sequence's
//  sent+replied messages. See services/cohortFitness.ts for full derivation.

router.get("/recruiter/sequences/:id/cohort-fitness", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const [seq] = await db.select({
    id: recruiterSequencesTable.id,
    bemCellWeightsJson: recruiterSequencesTable.bemCellWeightsJson,
  }).from(recruiterSequencesTable).where(eq(recruiterSequencesTable.id, id)).limit(1);
  if (!seq) { res.status(404).json({ error: "sequence_not_found" }); return; }

  const messages = await db.select({
    sentAt: recruiterMessagesTable.sentAt,
    status: recruiterMessagesTable.status,
  }).from(recruiterMessagesTable)
    .where(and(
      eq(recruiterMessagesTable.sequenceId, id),
      inArray(recruiterMessagesTable.status, ["sent", "replied", "bounced"]),
    ))
    .orderBy(asc(recruiterMessagesTable.sentAt));

  const entries = messages
    .filter((m) => m.sentAt !== null)
    .map((m) => ({
      sentAt: m.sentAt!,
      replied: m.status === "replied",
      creditCost: 1,
    }));

  const result = computeCohortFitness(
    entries,
    { cellWeights: seq.bemCellWeightsJson ?? {} },
  );
  audit({ action: "selection.cohort_fitness.read", actor: actor(req), sequenceId: id, n: result.n });
  res.json({ sequenceId: id, ...result });
}));

// Read missing-musts written by the run handler onto a recruiter_messages row.
router.get("/recruiter/messages/:id/missing-musts", handle(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "bad_id" }); return; }
  const [row] = await db.select({
    id: recruiterMessagesTable.id,
    status: recruiterMessagesTable.status,
    missingMustsJson: (recruiterMessagesTable as any).missingMustsJson,
  }).from(recruiterMessagesTable).where(eq(recruiterMessagesTable.id, id)).limit(1);
  if (!row) { res.status(404).json({ error: "not_found" }); return; }
  res.json({ messageId: row.id, status: row.status, missingMusts: row.missingMustsJson ?? null });
}));

export default router;
