/**
 * ClaraNotes — Clinical Documentation AI  (artifacts/claranotes)
 *
 * ALL routes enforce per-user data isolation via Clerk userId.
 * Every action appends an immutable audit log entry.
 * AI generation: assistive only — no diagnosis, no clinical recommendations.
 * Compliance: HIPAA audit pattern, human-in-the-loop enforced (approve before export).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { pool } from "@workspace/db";
import OpenAI from "openai";

const router = Router();

// ── OpenAI client (Replit AI Integrations proxy) ──────────────────────────────
const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "replit-ai-key",
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});
const AI_MODEL = "gpt-4o";
const AI_DISCLOSURE = "AI-assisted draft — human review and approval required before use. This output is assistive documentation only and does not constitute clinical advice, diagnosis, or treatment recommendation. The clinician is responsible for reviewing, editing, and approving this content.";

// ── Usage caps ────────────────────────────────────────────────────────────────
const TIER_CAPS: Record<string, number> = { free: 20, pro: 200 };

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Returns the authenticated Clerk userId, or null if the request is unauthenticated. */
function getUserId(req: Request): string | null {
  return getAuth(req).userId ?? null;
}

/** Convert a snake_case DB column name to camelCase for OpenAPI contract conformance. */
function toCC(s: string): string {
  return s.replace(/_([a-z])/g, (_: string, c: string) => c.toUpperCase());
}

/** Map all keys in a pg row from snake_case to camelCase. Quoted aliases (e.g. "outputCount") pass through unchanged. */
function rowCC(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [toCC(k), v]));
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

async function getOrCreateUsage(userId: string) {
  const month = currentMonth();
  const { rows } = await pool.query(
    `INSERT INTO cn_usage (user_id, period_month, ai_requests_used, tier)
     VALUES ($1, $2, 0, 'free')
     ON CONFLICT (user_id, period_month) DO UPDATE SET updated_at = NOW()
     RETURNING *`,
    [userId, month],
  );
  return rows[0];
}

async function audit(
  userId: string,
  action: string,
  opts: { caseId?: number; outputId?: number; meta?: Record<string, unknown> } = {},
) {
  await pool.query(
    `INSERT INTO cn_audit_log (user_id, case_id, output_id, action, metadata)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      userId,
      opts.caseId ?? null,
      opts.outputId ?? null,
      action,
      opts.meta ? JSON.stringify(opts.meta) : null,
    ],
  );
}

// ── Auth gate — all ClaraNotes routes require a signed-in Clerk user ──────────
// IMPORTANT: This router is mounted without a path prefix on the main router,
// so `router.use()` here intercepts ALL requests that reach it — not just
// /cn/* ones. The path guard below is required to prevent this middleware from
// blocking requests destined for route handlers registered after ClaraNotes in
// index.ts. Never remove or widen this guard.
router.use((req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith("/cn/")) { next(); return; }
  const userId = getUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized — sign in to access ClaraNotes" });
    return;
  }
  next();
});

// ── CASES ─────────────────────────────────────────────────────────────────────

// GET /cn/cases
router.get("/cn/cases", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rows } = await pool.query(
    `SELECT c.*,
       COUNT(o.id)::int AS "outputCount",
       COUNT(CASE WHEN o.status = 'draft' THEN 1 END)::int AS "pendingApprovals"
     FROM cn_cases c
     LEFT JOIN cn_outputs o ON o.case_id = c.id
     WHERE c.user_id = $1
     GROUP BY c.id
     ORDER BY c.updated_at DESC`,
    [userId],
  );
  res.json(rows.map(rowCC));
});

// POST /cn/cases
router.post("/cn/cases", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { name, description } = req.body as { name?: string; description?: string };
  if (!name?.trim()) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  const { rows } = await pool.query(
    `INSERT INTO cn_cases (user_id, name, description)
     VALUES ($1, $2, $3) RETURNING *`,
    [userId, name.trim(), description ?? null],
  );
  const row = { ...rowCC(rows[0]), outputCount: 0, pendingApprovals: 0 };
  await audit(userId, "case_created", { caseId: rows[0].id, meta: { name } });
  res.status(201).json(row);
});

// GET /cn/cases/:id
router.get("/cn/cases/:id", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rows } = await pool.query(
    `SELECT c.*,
       COUNT(o.id)::int AS "outputCount",
       COUNT(CASE WHEN o.status = 'draft' THEN 1 END)::int AS "pendingApprovals"
     FROM cn_cases c
     LEFT JOIN cn_outputs o ON o.case_id = c.id
     WHERE c.id = $1 AND c.user_id = $2
     GROUP BY c.id`,
    [req.params.id, userId],
  );
  if (!rows.length) { res.status(404).json({ error: "Case not found" }); return; }
  await audit(userId, "output_viewed", { caseId: rows[0].id });
  res.json(rowCC(rows[0]));
});

// PATCH /cn/cases/:id
router.patch("/cn/cases/:id", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { name, description } = req.body as { name?: string; description?: string };
  const { rows } = await pool.query(
    `UPDATE cn_cases
     SET name = COALESCE($1, name),
         description = COALESCE($2, description),
         updated_at = NOW()
     WHERE id = $3 AND user_id = $4
     RETURNING *`,
    [name ?? null, description ?? null, req.params.id, userId],
  );
  if (!rows.length) { res.status(404).json({ error: "Case not found" }); return; }
  await audit(userId, "case_updated", { caseId: rows[0].id });
  res.json({ ...rowCC(rows[0]), outputCount: 0, pendingApprovals: 0 });
});

// DELETE /cn/cases/:id
router.delete("/cn/cases/:id", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rowCount } = await pool.query(
    `DELETE FROM cn_cases WHERE id = $1 AND user_id = $2`,
    [req.params.id, userId],
  );
  if (!rowCount) { res.status(404).json({ error: "Case not found" }); return; }
  await audit(userId, "case_deleted", { caseId: Number(req.params.id) });
  res.status(204).send();
});

// ── OUTPUTS ───────────────────────────────────────────────────────────────────

function fmtOutput(row: Record<string, unknown>) {
  return { ...rowCC(row), aiDisclosure: AI_DISCLOSURE };
}

// GET /cn/cases/:id/outputs
router.get("/cn/cases/:id/outputs", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rows } = await pool.query(
    `SELECT o.* FROM cn_outputs o
     JOIN cn_cases c ON c.id = o.case_id
     WHERE o.case_id = $1 AND c.user_id = $2
     ORDER BY o.created_at DESC`,
    [req.params.id, userId],
  );
  res.json(rows.map(fmtOutput));
});

// POST /cn/cases/:id/outputs
router.post("/cn/cases/:id/outputs", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { type, content, aiModel } = req.body as {
    type?: string; content?: string; aiModel?: string;
  };
  if (!type || !content) {
    res.status(400).json({ error: "type and content are required" });
    return;
  }
  // Verify case ownership
  const caseCheck = await pool.query(
    `SELECT id FROM cn_cases WHERE id = $1 AND user_id = $2`,
    [req.params.id, userId],
  );
  if (!caseCheck.rows.length) { res.status(404).json({ error: "Case not found" }); return; }

  const { rows } = await pool.query(
    `INSERT INTO cn_outputs (case_id, user_id, type, content, ai_model)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.params.id, userId, type, content, aiModel ?? AI_MODEL],
  );
  await audit(userId, "output_generated", { caseId: Number(req.params.id), outputId: rows[0].id, meta: { type } });
  res.status(201).json(fmtOutput(rows[0]));
});

// GET /cn/cases/:id/outputs/:outputId
router.get("/cn/cases/:id/outputs/:outputId", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rows } = await pool.query(
    `SELECT o.* FROM cn_outputs o JOIN cn_cases c ON c.id = o.case_id
     WHERE o.id = $1 AND o.case_id = $2 AND c.user_id = $3`,
    [req.params.outputId, req.params.id, userId],
  );
  if (!rows.length) { res.status(404).json({ error: "Output not found" }); return; }
  await audit(userId, "output_viewed", { caseId: Number(req.params.id), outputId: rows[0].id });
  res.json(fmtOutput(rows[0]));
});

// PATCH /cn/cases/:id/outputs/:outputId
router.patch("/cn/cases/:id/outputs/:outputId", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { content } = req.body as { content?: string };
  if (!content?.trim()) {
    res.status(400).json({ error: "content is required" });
    return;
  }
  const { rows } = await pool.query(
    `UPDATE cn_outputs o SET content = $1, status = 'draft', updated_at = NOW()
     FROM cn_cases c
     WHERE o.id = $2 AND o.case_id = $3 AND c.id = o.case_id AND c.user_id = $4
     RETURNING o.*`,
    [content.trim(), req.params.outputId, req.params.id, userId],
  );
  if (!rows.length) { res.status(404).json({ error: "Output not found" }); return; }
  await audit(userId, "output_edited", { caseId: Number(req.params.id), outputId: rows[0].id });
  res.json(fmtOutput(rows[0]));
});

// POST /cn/cases/:id/outputs/:outputId/approve
router.post("/cn/cases/:id/outputs/:outputId/approve", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rows } = await pool.query(
    `UPDATE cn_outputs o SET status = 'approved', approved_at = NOW(), updated_at = NOW()
     FROM cn_cases c
     WHERE o.id = $1 AND o.case_id = $2 AND c.id = o.case_id AND c.user_id = $3
     RETURNING o.*`,
    [req.params.outputId, req.params.id, userId],
  );
  if (!rows.length) { res.status(404).json({ error: "Output not found" }); return; }
  await audit(userId, "output_approved", { caseId: Number(req.params.id), outputId: rows[0].id });
  res.json(fmtOutput(rows[0]));
});

// DELETE /cn/cases/:id/outputs/:outputId
router.delete("/cn/cases/:id/outputs/:outputId", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rowCount } = await pool.query(
    `DELETE FROM cn_outputs o USING cn_cases c
     WHERE o.id = $1 AND o.case_id = $2 AND c.id = o.case_id AND c.user_id = $3`,
    [req.params.outputId, req.params.id, userId],
  );
  if (!rowCount) { res.status(404).json({ error: "Output not found" }); return; }
  await audit(userId, "output_deleted", { caseId: Number(req.params.id), outputId: Number(req.params.outputId) });
  res.status(204).send();
});

// ── AI GENERATION ─────────────────────────────────────────────────────────────

async function checkAndIncrementUsage(userId: string): Promise<{ ok: boolean; message?: string }> {
  const usage = await getOrCreateUsage(userId);
  const cap = TIER_CAPS[usage.tier] ?? TIER_CAPS.free;
  if (usage.ai_requests_used >= cap) {
    return { ok: false, message: `Monthly limit of ${cap} AI requests reached for your ${usage.tier} tier. Upgrade to Pro for more.` };
  }
  await pool.query(
    `UPDATE cn_usage SET ai_requests_used = ai_requests_used + 1, updated_at = NOW()
     WHERE user_id = $1 AND period_month = $2`,
    [userId, currentMonth()],
  );
  return { ok: true };
}

function extractFlags(text: string): string[] {
  const flags: string[] = [];
  const lowerText = text.toLowerCase();
  if (lowerText.includes("[uncertain]") || lowerText.includes("[unclear]")) flags.push("Flagged: uncertain information — clinician review required");
  if (lowerText.includes("[missing]")) flags.push("Flagged: missing information noted in draft");
  if (lowerText.includes("may indicate") || lowerText.includes("could suggest")) flags.push("Flagged: AI used hedged language — verify clinical accuracy");
  return flags;
}

const SYSTEM_PROMPT = `You are ClaraNotes, an AI documentation assistant for clinical administrative tasks.
You draft structured clinical documents to assist clinicians with paperwork.

CRITICAL RULES — never violate these:
1. You are ASSISTIVE ONLY — never provide diagnosis, clinical recommendations, or treatment decisions.
2. Every output must be clearly labeled as a draft requiring clinician review.
3. Flag any uncertain, missing, or unclear information with [UNCERTAIN] or [MISSING] markers.
4. Stay strictly within the administrative/documentation scope — never cross into clinical-decision territory.
5. Do not add any information not present in the input — only organize and structure what is provided.
6. This tool operates with SAMPLE DATA ONLY — never request or use real patient PHI.`;

// POST /cn/generate/clinical-note
router.post("/cn/generate/clinical-note", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { rawNotes, patientRef, visitType } = req.body as {
    rawNotes?: string; patientRef?: string; visitType?: string;
  };
  if (!rawNotes?.trim()) { res.status(400).json({ error: "rawNotes is required" }); return; }

  const cap = await checkAndIncrementUsage(userId);
  if (!cap.ok) { res.status(429).json({ error: cap.message }); return; }

  const prompt = `Convert the following raw visit notes into a structured SOAP clinical note format.
Patient Reference: ${patientRef ?? "Not specified"}
Visit Type: ${visitType ?? "Not specified"}

Raw Notes:
${rawNotes}

Structure the output as:
SUBJECTIVE: [Patient's reported symptoms, chief complaint, history]
OBJECTIVE: [Measurable/observable findings]
ASSESSMENT: [Summary of findings — administrative documentation only, not diagnosis]
PLAN: [Administrative next steps — referrals, follow-ups, orders mentioned in notes]

Mark any information that is unclear, missing, or ambiguous with [UNCERTAIN] or [MISSING].
Include a draft header: "DRAFT — AI-ASSISTED CLINICAL NOTE — FOR CLINICIAN REVIEW"`;

  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    max_tokens: 2000,
  });
  const content = response.choices[0]?.message?.content ?? "";
  await audit(userId, "output_generated", { meta: { type: "clinical_note" } });
  res.json({ content, outputType: "clinical_note", aiModel: AI_MODEL, aiDisclosure: AI_DISCLOSURE, uncertaintyFlags: extractFlags(content), generatedAt: new Date().toISOString() });
});

// POST /cn/generate/prior-auth
router.post("/cn/generate/prior-auth", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { procedureDescription, diagnosis, clinicalJustification, insurerName, patientRef } = req.body as Record<string, string | undefined>;
  if (!procedureDescription?.trim() || !diagnosis?.trim()) {
    res.status(400).json({ error: "procedureDescription and diagnosis are required" });
    return;
  }
  const cap = await checkAndIncrementUsage(userId);
  if (!cap.ok) { res.status(429).json({ error: cap.message }); return; }

  const prompt = `Draft a professional prior authorization request letter for insurance purposes.

Insurer: ${insurerName ?? "[INSURER NAME]"}
Patient Reference: ${patientRef ?? "[PATIENT REF]"}
Procedure/Treatment: ${procedureDescription}
Diagnosis: ${diagnosis}
Clinical Justification: ${clinicalJustification ?? "[TO BE COMPLETED BY CLINICIAN]"}

Write a formal, professional prior authorization request. Include:
- Patient and procedure identification
- Medical necessity statement (based only on the information provided)
- Reference to clinical criteria where applicable
- Request for timely review

Begin with "DRAFT — AI-ASSISTED PRIOR AUTHORIZATION REQUEST — FOR CLINICIAN REVIEW AND SUBMISSION"
Mark any missing required information with [MISSING].`;

  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    max_tokens: 2000,
  });
  const content = response.choices[0]?.message?.content ?? "";
  await audit(userId, "output_generated", { meta: { type: "prior_auth" } });
  res.json({ content, outputType: "prior_auth", aiModel: AI_MODEL, aiDisclosure: AI_DISCLOSURE, uncertaintyFlags: extractFlags(content), generatedAt: new Date().toISOString() });
});

// POST /cn/generate/appeal
router.post("/cn/generate/appeal", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { denialReason, procedureDescription, clinicalJustification, additionalEvidence, insurerName, patientRef } = req.body as Record<string, string | undefined>;
  if (!denialReason?.trim() || !procedureDescription?.trim()) {
    res.status(400).json({ error: "denialReason and procedureDescription are required" });
    return;
  }
  const cap = await checkAndIncrementUsage(userId);
  if (!cap.ok) { res.status(429).json({ error: cap.message }); return; }

  const prompt = `Draft a professional insurance denial appeal letter.

Insurer: ${insurerName ?? "[INSURER NAME]"}
Patient Reference: ${patientRef ?? "[PATIENT REF]"}
Procedure/Treatment: ${procedureDescription}
Denial Reason: ${denialReason}
Clinical Justification: ${clinicalJustification ?? "[TO BE COMPLETED BY CLINICIAN]"}
Additional Evidence: ${additionalEvidence ?? "None provided"}

Write a formal, professional appeal letter that:
- Clearly states the basis for appeal
- Addresses the specific denial reason provided
- Presents clinical justification (based only on provided information)
- Requests reconsideration with supporting reasoning

Begin with "DRAFT — AI-ASSISTED DENIAL APPEAL — FOR CLINICIAN REVIEW AND SUBMISSION"
Mark any missing required information with [MISSING].`;

  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    max_tokens: 2000,
  });
  const content = response.choices[0]?.message?.content ?? "";
  await audit(userId, "output_generated", { meta: { type: "appeal" } });
  res.json({ content, outputType: "appeal", aiModel: AI_MODEL, aiDisclosure: AI_DISCLOSURE, uncertaintyFlags: extractFlags(content), generatedAt: new Date().toISOString() });
});

// POST /cn/generate/summary
router.post("/cn/generate/summary", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { documentText, documentType, patientRef } = req.body as {
    documentText?: string; documentType?: string; patientRef?: string;
  };
  if (!documentText?.trim()) { res.status(400).json({ error: "documentText is required" }); return; }
  const cap = await checkAndIncrementUsage(userId);
  if (!cap.ok) { res.status(429).json({ error: cap.message }); return; }

  const prompt = `Summarize the following ${documentType ?? "clinical document"} concisely, surfacing the key clinical and administrative details.

Patient Reference: ${patientRef ?? "Not specified"}

Document:
${documentText}

Provide a structured summary with:
KEY FINDINGS: [Most important clinical/administrative findings]
DATES & TIMELINE: [Relevant dates mentioned]
MEDICATIONS/TREATMENTS: [Any medications or treatments noted]
FOLLOW-UP ITEMS: [Any required follow-up actions]
OPEN QUESTIONS: [Anything unclear or requiring clarification]

Begin with "DRAFT — AI-ASSISTED DOCUMENT SUMMARY — FOR CLINICIAN REVIEW"`;

  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    max_tokens: 1500,
  });
  const content = response.choices[0]?.message?.content ?? "";
  await audit(userId, "output_generated", { meta: { type: "summary" } });
  res.json({ content, outputType: "summary", aiModel: AI_MODEL, aiDisclosure: AI_DISCLOSURE, uncertaintyFlags: extractFlags(content), generatedAt: new Date().toISOString() });
});

// POST /cn/generate/refine
router.post("/cn/generate/refine", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { text, instruction, outputType } = req.body as {
    text?: string; instruction?: string; outputType?: string;
  };
  if (!text?.trim() || !instruction?.trim()) {
    res.status(400).json({ error: "text and instruction are required" });
    return;
  }
  const cap = await checkAndIncrementUsage(userId);
  if (!cap.ok) { res.status(429).json({ error: cap.message }); return; }

  const prompt = `Refine the following clinical document draft according to this instruction: "${instruction}"

Document Type: ${outputType ?? "clinical document"}

Current Draft:
${text}

Apply the instruction faithfully. Do not add new clinical information. Do not make clinical judgments. Preserve all [UNCERTAIN] and [MISSING] flags. Maintain the professional clinical documentation format.`;

  const response = await openai.chat.completions.create({
    model: AI_MODEL,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    max_tokens: 2000,
  });
  const content = response.choices[0]?.message?.content ?? "";
  await audit(userId, "output_edited", { meta: { type: outputType ?? "refine" } });
  res.json({
    content,
    outputType: (outputType as "clinical_note" | "prior_auth" | "appeal" | "summary") ?? "clinical_note",
    aiModel: AI_MODEL,
    aiDisclosure: AI_DISCLOSURE,
    uncertaintyFlags: extractFlags(content),
    generatedAt: new Date().toISOString(),
  });
});

// ── DASHBOARD / USAGE / AUDIT ─────────────────────────────────────────────────

// GET /cn/dashboard
router.get("/cn/dashboard", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const [casesResult, outputsResult, pendingResult, approvedResult, recentOutputs, recentCases] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS count FROM cn_cases WHERE user_id = $1`, [userId]),
    pool.query(`SELECT COUNT(*)::int AS count FROM cn_outputs WHERE user_id = $1`, [userId]),
    pool.query(`SELECT COUNT(*)::int AS count FROM cn_outputs WHERE user_id = $1 AND status = 'draft'`, [userId]),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM cn_outputs
       WHERE user_id = $1 AND status IN ('approved','exported')
       AND approved_at >= date_trunc('month', NOW())`,
      [userId],
    ),
    pool.query(
      `SELECT * FROM cn_outputs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [userId],
    ),
    pool.query(
      `SELECT c.*, COUNT(o.id)::int AS "outputCount", COUNT(CASE WHEN o.status = 'draft' THEN 1 END)::int AS "pendingApprovals"
       FROM cn_cases c LEFT JOIN cn_outputs o ON o.case_id = c.id
       WHERE c.user_id = $1 GROUP BY c.id ORDER BY c.updated_at DESC LIMIT 5`,
      [userId],
    ),
  ]);
  const usage = await getOrCreateUsage(userId);
  const cap = TIER_CAPS[usage.tier] ?? TIER_CAPS.free;
  res.json({
    totalCases: casesResult.rows[0].count,
    totalOutputs: outputsResult.rows[0].count,
    pendingApprovals: pendingResult.rows[0].count,
    approvedThisMonth: approvedResult.rows[0].count,
    usagePercent: Math.min(100, Math.round((usage.ai_requests_used / cap) * 100)),
    tier: usage.tier,
    requestsUsed: usage.ai_requests_used,
    requestsCap: cap,
    recentOutputs: recentOutputs.rows.map((r: Record<string, unknown>) => ({ ...rowCC(r), aiDisclosure: AI_DISCLOSURE })),
    recentCases: recentCases.rows.map(rowCC),
  });
});

// GET /cn/usage
router.get("/cn/usage", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const usage = await getOrCreateUsage(userId);
  const cap = TIER_CAPS[usage.tier] ?? TIER_CAPS.free;
  const now = new Date();
  const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString().slice(0, 10);
  const usageCC = rowCC(usage as Record<string, unknown>);
  res.json({
    userId,
    tier: usageCC.tier,
    periodMonth: usageCC.periodMonth,
    requestsUsed: usageCC.aiRequestsUsed,
    requestsCap: cap,
    usagePercent: Math.min(100, Math.round((usage.ai_requests_used as number / cap) * 100)),
    resetDate,
  });
});

// GET /cn/audit
router.get("/cn/audit", async (req: Request, res: Response) => {
  const userId = getUserId(req)!;
  const { caseId, limit = "50" } = req.query as { caseId?: string; limit?: string };
  const params: unknown[] = [userId, Math.min(Number(limit) || 50, 200)];
  let where = "WHERE user_id = $1";
  if (caseId) { where += ` AND case_id = $${params.length + 1}`; params.push(Number(caseId)); }
  const { rows } = await pool.query(
    `SELECT * FROM cn_audit_log ${where} ORDER BY created_at DESC LIMIT $2`,
    params,
  );
  res.json(rows.map((r: Record<string, unknown>) => ({
    ...rowCC(r),
    metadata: r.metadata ? JSON.parse(r.metadata as string) : null,
  })));
});

export default router;
