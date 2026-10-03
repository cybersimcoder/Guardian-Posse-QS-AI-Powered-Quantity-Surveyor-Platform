import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import { pool } from "@workspace/db";
import { requireAuth } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";
import {
  buildScoutPlanRequest, ensureScoutPriorityTables, flattenPriorities,
  getScoutPriorityBoard, withScoutPrioritySourceAuthority,
} from "../services/scoutPriorities.js";

const router = Router();
const priorityDecisionSchema = z.object({
  decision: z.enum(["pursue", "dismiss", "defer"]),
  evidenceHash: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const planCreateSchema = z.object({
  scoutId: z.number().int().positive(),
  priorityId: z.string().uuid(),
  evidenceHash: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const planDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected", "revision_requested"]),
  generation: z.number().int().positive().optional(),
  revision: z.number().int().positive().optional(),
  version: z.number().int().positive().optional(),
  evidenceHash: z.string().regex(/^[a-f0-9]{64}$/),
}).strict().refine((value) => value.revision !== undefined || value.version !== undefined);
const milestonePatchSchema = z.object({
  generation: z.number().int().positive().optional(),
  revision: z.number().int().positive().optional(),
  version: z.number().int().positive().optional(),
  state: z.enum(["proposed", "accepted", "completed", "cancelled"]).optional(),
  proposedDueAt: z.string().datetime({ offset: true }).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
}).strict()
  .refine((value) => value.revision !== undefined || value.version !== undefined)
  .refine((value) => value.state !== undefined || value.proposedDueAt !== undefined || value.notes !== undefined);

const planOutputSchema = z.object({
  rationale: z.string().min(1).max(1200),
  milestones: z.array(z.object({
    what: z.string().min(1).max(240),
    why: z.string().min(1).max(500),
    evidenceRefs: z.array(z.string().min(1).max(160)).min(1).max(8),
    ownerAction: z.string().min(1).max(240),
  }).strict()).min(3).max(8),
}).strict();

function verifiedOwner(req: any): string | null {
  return typeof req.verifiedEmail === "string" && req.verifiedEmail.trim()
    ? req.verifiedEmail.trim().toLowerCase() : null;
}
function errorResponse(res: any, error: unknown, code: string) {
  const message = error instanceof Error ? error.message : "";
  if (/AI provider|no API key|HTTP \d+/i.test(message)) return res.status(503).json({ error: "plan_provider_unavailable" });
  return res.status(503).json({ error: code });
}
function normalizeId(value: unknown) {
  if (typeof value !== "string") return null;
  const match = value.match(/^(?:contact:)?([1-9]\d*)$/);
  return match ? Number(match[1]) : null;
}
function presentPlan(row: any, currentEvidenceHash?: string, currentCustodyHash?: string) {
  const stale = !currentEvidenceHash || row.evidence_hash !== currentEvidenceHash
    || !currentCustodyHash || row.custody_hash !== currentCustodyHash;
  const decision = !stale && row.decision && row.decision_evidence_hash === currentEvidenceHash
    ? {
        decision: row.decision, actor: row.decision_actor, decidedAt: row.decision_at,
        generation: Number(row.generation), revision: Number(row.decision_revision ?? row.decision_version),
        version: Number(row.decision_revision ?? row.decision_version), evidenceHash: row.decision_evidence_hash,
      } : null;
  return {
    id: row.id, generation: Number(row.generation),
    revision: Number(row.revision ?? row.version), version: Number(row.revision ?? row.version),
    candidateKey: `contact:${row.contact_id}`,
    scoutId: Number(row.scout_id), evidenceHash: row.evidence_hash, rationale: row.rationale,
    status: stale ? "stale" : row.status, decision,
    milestones: Array.isArray(row.plan_json?.milestones) ? row.plan_json.milestones : [],
    promptVersion: row.prompt_version, provider: row.provider, model: row.model,
    proposedDateSemantics: "planning_target_not_promise",
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}
function presentPriority(row: any) {
  return {
    priorityId: row.priorityId,
    candidateKey: `contact:${row.contact.id}`,
    scout: { id: Number(row.scout.id), name: row.scout.name, roleTitle: row.scout.role_title },
    candidate: {
      contactId: Number(row.contact.id), fullName: row.contact.full_name,
      title: row.contact.title, companyName: row.contact.company_name,
      location: row.contact.location, profileUrl: row.contact.linkedin_url,
    },
    sources: row.sources,
    resumeState: row.resume ? "available"
      : row.sources.some((source: any) => source.kind === "candidate_upload" || source.kind === "application_snapshot")
        ? "unusable" : "profile_only",
    fit: row.fit, evidenceHash: row.evidenceHash,
    decision: row.decision, linked: row.linked, planIds: row.planIds,
  };
}
async function currentRowById(owner: string, priorityId: string) {
  const board = await getScoutPriorityBoard(owner);
  return { board, row: flattenPriorities(board).find((candidate) => candidate.priorityId === priorityId) ?? null };
}
async function markPlanStale(client: { query: (text: string, values?: any[]) => Promise<any> }, owner: string, plan: any) {
  const revision = Number(plan.revision ?? plan.version);
  const updated = await client.query(`UPDATE recruiting_candidate_plans
    SET status='stale',decision=NULL,decision_actor=NULL,decision_at=NULL,decision_revision=NULL,
      decision_version=NULL,decision_evidence_hash=NULL,revision=revision+1,version=version+1,updated_at=now()
    WHERE id=$1 AND owner_email=$2 AND generation=$3 AND revision=$4 AND status<>'stale' RETURNING *`,
  [plan.id, owner, Number(plan.generation), revision]);
  return updated.rows[0] ?? plan;
}
router.get("/recruiting/agent/scout-priorities", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  try {
    const board = await getScoutPriorityBoard(owner);
    const { _rows, ...response } = board;
    return res.json(response);
  } catch {
    return res.status(503).json({ error: "scout_priorities_unavailable" });
  }
});

router.post("/recruiting/agent/scout-priorities/:id/decision", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const parsed = priorityDecisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
  try {
    const priorityId = req.params.id;
    if (typeof priorityId !== "string") return res.status(400).json({ error: "invalid_priority_id" });
    const result = await withScoutPrioritySourceAuthority(owner, priorityId, async (client, row) => {
      if (!row || row.evidenceHash !== parsed.data.evidenceHash) return { error: "evidence_stale" as const };
      const updated = await client.query(`UPDATE recruiting_scout_priorities SET decision=$1,decision_actor=$2,
        decision_at=now(),decision_evidence_hash=$3,decision_custody_hash=$4,updated_at=now()
        WHERE id=$5 AND owner_email=$2 AND evidence_hash=$3 AND custody_hash=$4
        RETURNING id,decision,decision_actor,decision_at,decision_evidence_hash`,
      [parsed.data.decision, owner, row.evidenceHash, row.custodyHash, priorityId]);
      if (!updated.rowCount) return { error: "evidence_stale" as const };
      row.decision = {
        decision: updated.rows[0].decision, actor: updated.rows[0].decision_actor,
        decidedAt: updated.rows[0].decision_at, evidenceHash: updated.rows[0].decision_evidence_hash,
      };
      return { priority: presentPriority(row) };
    });
    if ("error" in result) return res.status(409).json({ error: result.error });
    return res.json({ priority: result.priority });
  } catch {
    return res.status(503).json({ error: "scout_decision_unavailable" });
  }
});

router.post("/recruiting/agent/candidates/:candidateKey/scout-plans", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const candidateId = normalizeId(req.params.candidateKey);
  if (!candidateId) return res.status(400).json({ error: "invalid_candidate_key" });
  const parsed = planCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
  try {
    await ensureScoutPriorityTables();
    const { row } = await currentRowById(owner, parsed.data.priorityId);
    if (!row || row.contact.id !== candidateId || row.scout.id !== parsed.data.scoutId
      || row.evidenceHash !== parsed.data.evidenceHash) return res.status(409).json({ error: "evidence_stale" });
    if (!row.decision || row.decision.decision !== "pursue" || row.decision.evidenceHash !== row.evidenceHash) {
      return res.status(409).json({ error: "explicit_current_pursue_required" });
    }
    if (!row.linked) return res.status(409).json({ error: "owned_contact_link_required" });

    const prompt = buildScoutPlanRequest(row);
    const ai = await chat<unknown>(prompt.messages, { jsonMode: true, temperature: 0.2, maxTokens: 1800, timeoutMs: 30_000 });
    const structured = planOutputSchema.safeParse(ai.json);
    if (!structured.success) return res.status(502).json({ error: "plan_provider_invalid_output" });
    for (const milestone of structured.data.milestones) {
      if (!milestone.evidenceRefs.length || milestone.evidenceRefs.some((ref) => !prompt.allowedEvidence.has(ref))) {
        return res.status(502).json({ error: "plan_provider_invalid_evidence_reference" });
      }
    }
    const now = new Date().toISOString();
    const milestones = structured.data.milestones.map((milestone) => ({
      id: randomUUID(), ...milestone, proposedDueAt: null,
      state: "proposed", notes: null, updatedBy: owner, updatedAt: now,
    }));
    const result = await withScoutPrioritySourceAuthority(owner, row.priorityId, async (client, current) => {
      if (!current || current.contact.id !== candidateId || current.scout.id !== parsed.data.scoutId
        || current.evidenceHash !== prompt.evidenceHash || current.custodyHash !== row.custodyHash) {
        return { error: "evidence_stale" as const };
      }
      if (!current.decision || current.decision.decision !== "pursue"
        || current.decision.evidenceHash !== current.evidenceHash) {
        return { error: "explicit_current_pursue_required" as const };
      }
      const priority = await client.query(`SELECT id,decision,decision_evidence_hash,decision_custody_hash,
          evidence_hash,custody_hash
        FROM recruiting_scout_priorities WHERE id=$1 AND owner_email=$2 FOR UPDATE`,
      [current.priorityId, owner]);
      const authorized = priority.rows[0];
      if (!authorized || authorized.decision !== "pursue"
        || authorized.evidence_hash !== current.evidenceHash || authorized.custody_hash !== current.custodyHash
        || authorized.decision_evidence_hash !== current.evidenceHash
        || authorized.decision_custody_hash !== current.custodyHash) {
        return { error: "explicit_current_pursue_required" as const };
      }
      const latest = await client.query(`SELECT COALESCE(MAX(generation),0)::int AS max_generation
        FROM recruiting_candidate_plans WHERE owner_email=$1 AND priority_id=$2`,
      [owner, current.priorityId]);
      const generation = Number(latest.rows[0]?.max_generation ?? 0) + 1;
      const inserted = await client.query(`INSERT INTO recruiting_candidate_plans
        (owner_email,priority_id,scout_id,contact_id,generation,revision,version,status,rationale,plan_json,
         prompt_version,evidence_hash,custody_hash,provider,model)
        VALUES($1,$2,$3,$4,$5,1,1,'proposed',$6,$7::jsonb,'scout-forward-plan-v1',$8,$9,$10,$11)
        RETURNING *`,
      [owner, current.priorityId, current.scout.id, current.contact.id, generation,
        structured.data.rationale, JSON.stringify({ milestones }), current.evidenceHash,
        current.custodyHash, ai.provider, ai.model]);
      return { plan: inserted.rows[0], evidenceHash: current.evidenceHash, custodyHash: current.custodyHash };
    });
    if ("error" in result) return res.status(409).json({ error: result.error });
    return res.status(201).json({
      plan: presentPlan(result.plan, result.evidenceHash, result.custodyHash),
    });
  } catch (error) {
    return errorResponse(res, error, "scout_plan_unavailable");
  }
});

router.get("/recruiting/agent/candidates/:candidateKey/scout-plans", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const candidateId = normalizeId(req.params.candidateKey);
  const scoutId = Number(req.query.scoutId);
  if (!candidateId || !Number.isSafeInteger(scoutId) || scoutId <= 0) return res.status(400).json({ error: "invalid_candidate_or_scout" });
  try {
    const ownership = await pool.query(`SELECT s.id FROM recruiter_sequences s
      INNER JOIN recruiting_contacts c ON c.id=$2 AND c.owner_email=$1
      WHERE s.id=$3 AND s.created_by=$1 LIMIT 1`, [owner, candidateId, scoutId]);
    if (!ownership.rowCount) return res.status(404).json({ error: "not_found_or_not_owned" });
    const priority = await pool.query<any>(`SELECT id FROM recruiting_scout_priorities
      WHERE owner_email=$1 AND contact_id=$2 AND scout_id=$3 LIMIT 1`,
    [owner, candidateId, scoutId]);
    if (!priority.rowCount) return res.json({ plans: [], evidenceHash: null });
    const result = await withScoutPrioritySourceAuthority(owner, priority.rows[0].id, async (client, current) => {
      const plans = await client.query(`SELECT * FROM recruiting_candidate_plans
        WHERE owner_email=$1 AND contact_id=$2 AND scout_id=$3
        ORDER BY created_at DESC,id DESC LIMIT 100 FOR UPDATE`,
      [owner, candidateId, scoutId]);
      const currentPlans: any[] = [];
      for (const plan of plans.rows) {
        const stale = !current || plan.evidence_hash !== current.evidenceHash
          || plan.custody_hash !== current.custodyHash;
        const effective = stale && plan.status !== "stale"
          ? await markPlanStale(client, owner, plan) : plan;
        currentPlans.push(presentPlan(
          effective,
          stale ? undefined : current?.evidenceHash,
          stale ? undefined : current?.custodyHash,
        ));
      }
      return { plans: currentPlans, evidenceHash: current?.evidenceHash ?? null };
    });
    return res.json(result);
  } catch {
    return res.status(503).json({ error: "scout_plans_unavailable" });
  }
});

router.post("/recruiting/agent/scout-plans/:planId/decision", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const parsed = planDecisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
  try {
    const lookup = await pool.query<any>(`SELECT priority_id FROM recruiting_candidate_plans
      WHERE id=$1 AND owner_email=$2 LIMIT 1`, [req.params.planId, owner]);
    if (!lookup.rowCount) return res.status(404).json({ error: "not_found_or_not_owned" });
    const result = await withScoutPrioritySourceAuthority(owner, lookup.rows[0].priority_id, async (client, current) => {
      const found = await client.query(`SELECT * FROM recruiting_candidate_plans
        WHERE id=$1 AND owner_email=$2 FOR UPDATE`, [req.params.planId, owner]);
      const plan = found.rows[0];
      if (!plan) return { error: "not_found_or_not_owned" as const };
      if (!current || current.evidenceHash !== parsed.data.evidenceHash
        || plan.evidence_hash !== current.evidenceHash || plan.custody_hash !== current.custodyHash) {
        const stale = await markPlanStale(client, owner, plan);
        return { error: "plan_stale" as const, plan: presentPlan(stale) };
      }
      if (plan.status === "stale") return { error: "plan_stale" as const, plan: presentPlan(plan) };
      const expectedRevision = parsed.data.revision ?? parsed.data.version!;
      if ((parsed.data.generation !== undefined && Number(plan.generation) !== parsed.data.generation)
        || Number(plan.revision ?? plan.version) !== expectedRevision) {
        return { error: "plan_revision_conflict" as const, plan: presentPlan(plan, current.evidenceHash, current.custodyHash) };
      }
      const updated = await client.query(`UPDATE recruiting_candidate_plans SET status=$1,decision=$1,
        decision_actor=$2,decision_at=now(),revision=revision+1,version=version+1,
        decision_revision=revision+1,decision_version=version+1,decision_evidence_hash=$3,updated_at=now()
        WHERE id=$4 AND owner_email=$2 AND generation=$5 AND revision=$6
          AND evidence_hash=$3 AND custody_hash=$7 RETURNING *`,
      [parsed.data.decision, owner, current.evidenceHash, plan.id, Number(plan.generation),
        expectedRevision, current.custodyHash]);
      if (!updated.rowCount) return { error: "plan_revision_conflict" as const };
      return { plan: presentPlan(updated.rows[0], current.evidenceHash, current.custodyHash) };
    });
    if ("error" in result) return res.status(result.error === "not_found_or_not_owned" ? 404 : 409).json(result);
    return res.json({ plan: result.plan });
  } catch {
    return res.status(503).json({ error: "plan_decision_unavailable" });
  }
});

router.patch("/recruiting/agent/scout-plans/:planId/milestones/:milestoneId", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const parsed = milestonePatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input", details: parsed.error.flatten() });
  if (parsed.data.proposedDueAt) {
    const due = Date.parse(parsed.data.proposedDueAt);
    const now = Date.now();
    if (!Number.isFinite(due) || due < now - 86_400_000 || due > now + 365 * 86_400_000) {
      return res.status(400).json({ error: "proposed_due_date_out_of_range" });
    }
  }
  try {
    const lookup = await pool.query<any>(`SELECT priority_id FROM recruiting_candidate_plans
      WHERE id=$1 AND owner_email=$2 LIMIT 1`, [req.params.planId, owner]);
    if (!lookup.rowCount) return res.status(404).json({ error: "not_found_or_not_owned" });
    const result = await withScoutPrioritySourceAuthority(owner, lookup.rows[0].priority_id, async (client, current) => {
      const found = await client.query(`SELECT * FROM recruiting_candidate_plans
        WHERE id=$1 AND owner_email=$2 FOR UPDATE`, [req.params.planId, owner]);
      const plan = found.rows[0];
      if (!plan) return { error: "not_found_or_not_owned" as const };
      if (!current || plan.evidence_hash !== current.evidenceHash || plan.custody_hash !== current.custodyHash) {
        const stale = await markPlanStale(client, owner, plan);
        return { error: "plan_stale" as const, plan: presentPlan(stale) };
      }
      if (plan.status === "stale") return { error: "plan_stale" as const, plan: presentPlan(plan) };
      const expectedRevision = parsed.data.revision ?? parsed.data.version!;
      if ((parsed.data.generation !== undefined && Number(plan.generation) !== parsed.data.generation)
        || Number(plan.revision ?? plan.version) !== expectedRevision) {
        return { error: "plan_revision_conflict" as const, plan: presentPlan(plan, current.evidenceHash, current.custodyHash) };
      }
      const planJson = plan.plan_json && typeof plan.plan_json === "object" ? plan.plan_json : {};
      const milestones = Array.isArray(planJson.milestones) ? [...planJson.milestones] : [];
      const index = milestones.findIndex((milestone: any) => milestone?.id === req.params.milestoneId);
      if (index < 0) return { error: "milestone_not_found" as const };
      milestones[index] = {
        ...milestones[index],
        ...(parsed.data.state === undefined ? {} : { state: parsed.data.state }),
        ...(parsed.data.proposedDueAt === undefined ? {} : { proposedDueAt: parsed.data.proposedDueAt }),
        ...(parsed.data.notes === undefined ? {} : { notes: parsed.data.notes }),
        updatedBy: owner, updatedAt: new Date().toISOString(),
      };
      const updated = await client.query(`UPDATE recruiting_candidate_plans
        SET plan_json=$1::jsonb,status='proposed',decision=NULL,decision_actor=NULL,decision_at=NULL,
          decision_revision=NULL,decision_version=NULL,decision_evidence_hash=NULL,
          revision=revision+1,version=version+1,updated_at=now()
        WHERE id=$2 AND owner_email=$3 AND generation=$4 AND revision=$5
          AND evidence_hash=$6 AND custody_hash=$7 RETURNING *`,
      [JSON.stringify({ ...planJson, milestones }), plan.id, owner, Number(plan.generation),
        expectedRevision, current.evidenceHash, current.custodyHash]);
      if (!updated.rowCount) return { error: "plan_revision_conflict" as const };
      return { plan: presentPlan(updated.rows[0], current.evidenceHash, current.custodyHash) };
    });
    if ("error" in result) return res.status(result.error === "not_found_or_not_owned" || result.error === "milestone_not_found" ? 404 : 409).json(result);
    return res.json({ plan: result.plan });
  } catch {
    return res.status(503).json({ error: "milestone_update_unavailable" });
  }
});

router.get("/recruiting/agent/candidates/:candidateKey/timeline", requireAuth, async (req, res) => {
  const owner = verifiedOwner(req);
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const contactId = normalizeId(req.params.candidateKey);
  const scoutId = req.query.scoutId == null ? null : Number(req.query.scoutId);
  if (!contactId || (scoutId != null && (!Number.isSafeInteger(scoutId) || scoutId <= 0))) {
    return res.status(400).json({ error: "invalid_candidate_or_scout" });
  }
  try {
    const contact = await pool.query(`SELECT id FROM recruiting_contacts WHERE id=$1 AND owner_email=$2 LIMIT 1`, [contactId, owner]);
    if (!contact.rowCount) return res.status(404).json({ error: "not_found_or_not_owned" });
    if (scoutId != null) {
      const scout = await pool.query(`SELECT id FROM recruiter_sequences WHERE id=$1 AND created_by=$2 LIMIT 1`, [scoutId, owner]);
      if (!scout.rowCount) return res.status(404).json({ error: "not_found_or_not_owned" });
    }
    const [stageEvents, messages, currentPipeline, linkedScouts] = await Promise.all([
      pool.query<any>(`SELECT e.id,e.from_stage,e.to_stage,e.actor,e.occurred_at,e.source_ref
        FROM recruiting_pipeline_stage_events e INNER JOIN recruiting_contacts c ON c.id=e.contact_id AND c.owner_email=$1
        WHERE e.owner_email=$1 AND e.contact_id=$2 ORDER BY e.occurred_at,e.id LIMIT 501`, [owner, contactId]),
      pool.query<any>(`SELECT m.id,m.status,m.subject,m.sent_at,m.created_at
        FROM recruiter_messages m INNER JOIN recruiter_sequences s ON s.id=m.sequence_id AND s.created_by=$1
        INNER JOIN recruiting_contacts c ON c.id=m.contact_id AND c.owner_email=$1
        WHERE m.contact_id=$2 AND m.status IN ('sent','replied','inbound')
          AND ($3::int IS NULL OR m.sequence_id=$3)
        ORDER BY COALESCE(m.sent_at,m.created_at),m.id LIMIT 501`, [owner, contactId, scoutId]),
      pool.query<any>(`SELECT p.id,p.stage,p.last_activity_at
        FROM recruiting_pipeline p INNER JOIN recruiting_contacts c ON c.id=p.contact_id AND c.owner_email=$1
        WHERE p.owner_email=$1 AND p.contact_id=$2
        ORDER BY p.last_activity_at DESC,p.id DESC LIMIT 1`, [owner, contactId]),
      pool.query<any>(`SELECT DISTINCT s.id,s.name,s.role_title
        FROM recruiter_messages m
        INNER JOIN recruiter_sequences s ON s.id=m.sequence_id AND s.created_by=$1
        INNER JOIN recruiting_contacts c ON c.id=m.contact_id AND c.owner_email=$1
        WHERE m.contact_id=$2 ORDER BY s.id LIMIT 100`, [owner, contactId]),
    ]);
    const mergedEvents = [
      ...stageEvents.rows.map((row) => ({
        id: `stage:${row.id}`, kind: "stage", from: row.from_stage, to: row.to_stage,
        actor: row.actor, occurredAt: new Date(row.occurred_at).toISOString(), sourceRef: row.source_ref,
      })),
      ...messages.rows.flatMap((row) => {
        const result: any[] = [];
        if ((row.status === "sent" || row.status === "replied") && row.sent_at) result.push({
          id: `message-sent:${row.id}`, kind: "message_sent", from: null, to: "sent",
          actor: null, occurredAt: new Date(row.sent_at).toISOString(), sourceRef: `message:${row.id}`,
          subject: row.subject,
        });
        if (row.status === "inbound") result.push({
          id: `message-reply:${row.id}`, kind: "message_reply", from: "sent", to: "reply_observed",
          actor: null, occurredAt: new Date(row.created_at).toISOString(), sourceRef: `message:${row.id}`,
          subject: row.subject,
        });
        return result;
      }),
    ].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
    const events = mergedEvents.slice(0, 500);
    const pipeline = currentPipeline.rows[0];
    return res.json({
      events, truncated: stageEvents.rows.length > 500 || messages.rows.length > 500 || mergedEvents.length > 500,
      asOf: new Date().toISOString(),
      currentPipeline: pipeline ? {
        id: Number(pipeline.id), stage: pipeline.stage,
        lastActivityAt: new Date(pipeline.last_activity_at).toISOString(),
      } : null,
      linkedScouts: linkedScouts.rows.map((scout) => ({
        id: Number(scout.id), name: scout.name, roleTitle: scout.role_title,
      })),
      hasLinkedScout: linkedScouts.rows.length > 0,
    });
  } catch {
    return res.status(503).json({ error: "candidate_timeline_unavailable" });
  }
});

export default router;