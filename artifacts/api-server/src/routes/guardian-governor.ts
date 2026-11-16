import { Router, type Request, type Response } from "express";
import { observePublicGovernorTransition } from "../services/landingTelemetry.js";
import { z } from "zod";
import { and, eq, max, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  db, guardianAgentsTable, guardianToolsTable, guardianPoliciesTable,
  guardianApprovalsTable, guardianProposalsTable,
  guardianGovernorReceiptsTable,
  projectsTable,
} from "@workspace/db";
import { requireAuth, getUserEmail, isAdmin } from "../middleware/security.js";
import { appendTransition, appendGovernorReceipt as appendPrimaryReceipt, canonical, evaluateWithTx, safeAdapter, sha256, GovernorPolicyDeniedError, GovernorTaskScopeDeniedError, GovernorEngineeringMathDeniedError, validateAdapterInput, type GovernorReceiptInput } from "../lib/guardian-governor.js";
import { appendHostedGovernorReceipt, verifyHostedGovernorReceipt } from "../lib/hosted-governor-evidence.js";
import { assertVerifiedCodecBinding, type VerifiedCodecBinding } from "../hosted/codec-artifact-binding.js";
import { taskResourceRulesSchema } from "../lib/guardian-task-scope.js";
import { engineeringMathRulesSchema } from "../lib/guardian-engineering-math.js";
import { canApproveAs, isSuperAdminEmail } from "../lib/governance-approvers.js";
import { ensureGovernorRequestLogger } from "../lib/governorRequestLogger.js";

export function createGuardianGovernorRouter(hosted?: VerifiedCodecBinding) {
if (hosted !== undefined) assertVerifiedCodecBinding(hosted);
const router = Router();
const appendGovernorReceipt = (tx: any, input: GovernorReceiptInput): Promise<any> =>
  hosted ? appendHostedGovernorReceipt(tx, input, hosted) : appendPrimaryReceipt(tx, input);
const transaction = (projectId: number, work: (tx: any) => Promise<any>): Promise<any> =>
  db.transaction(async tx => {
    if (hosted) await tx.execute(sql`SELECT pg_advisory_xact_lock(${projectId})`);
    return work(tx);
  });
function expectedReceipt(proposal: any, eventType: string, receiptId?: number) {
  return {
    projectId: proposal.projectId, proposalId: proposal.proposalId,
    agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action,
    payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest,
    policyVersion: proposal.policyVersion, leaseId: proposal.leaseId,
    leaseExpiresAt: proposal.leaseExpiresAt.toISOString(),
    approvalRequired: proposal.approvalRequired, eventType, receiptId,
  };
}

router.use(ensureGovernorRequestLogger);
/**
 * Every Governor request is scoped before its handler can read or mutate any
 * Governor row.  Authorization is deliberately resolved from the current
 * allowlist, never the JWT's stale isAdmin claim.
 */
async function projectAccessGuard(req: any, res: any, next: any) {
  const email = getUserEmail(req);
  if (!email || email.startsWith("unverified:")) {
    res.status(401).json({ ok: false, error: "verified actor required" });
    return;
  }
  const raw = req.method === "GET" ? req.query.projectId : req.body?.projectId ?? req.query.projectId;
  const parsed = projectId.safeParse(raw);
  if (!parsed.success) { res.status(404).json({ ok: false, error: "project unavailable" }); return; }
  const [project] = await db.select({ id: projectsTable.id, ownerEmail: projectsTable.ownerEmail })
    .from(projectsTable).where(eq(projectsTable.id, parsed.data)).limit(1);
  const owner = !!email && !email.startsWith("unverified:") && !!project?.ownerEmail &&
    email.toLowerCase() === project.ownerEmail.toLowerCase();
  if (!project || (!owner && !isAdmin(email))) {
    res.status(404).json({ ok: false, error: "project unavailable" });
    return;
  }
  (req as any).guardianProject = project;
  (req as any).guardianActor = email.toLowerCase();
  next();
}
router.use(requireAuth, projectAccessGuard);
const projectId = z.coerce.number().int().positive();
const scope = z.object({ projectId });
const id = z.string().trim().min(1).max(120);
const policyDocument = z.object({
  allowedAgentIds: z.array(id).max(500),
  allowedToolActions: z.record(id, z.array(id).max(100)),
  riskByAction: z.record(id, z.enum(["low", "medium", "high", "critical"])),
  approvalRequired: z.record(id, z.boolean()),
  maxPayloadBytes: z.number().int().positive().max(10_000_000),
  taskResourceRules: taskResourceRulesSchema.optional(),
  engineeringMathRules: engineeringMathRulesSchema.optional(),
}).strict();
const payload = z.unknown().refine((value) => value !== undefined, "payload is required");
const proposalInput = z.object({
  projectId, agentId: id, toolId: id, action: id, proposalId: id, payload,
}).strict();
function actor(req: any): string { return req.guardianActor; }
function invalid(res: any, error: z.ZodError) { res.status(400).json({ ok: false, error: "invalid request", details: error.flatten() }); }

type Proposal = typeof guardianProposalsTable.$inferSelect;
async function currentAuthority(tx: any, proposal: Proposal) {
  try {
    return await evaluateWithTx(tx, proposal.projectId, proposal.agentId, proposal.toolId, proposal.action, proposal.payload);
  } catch (error) {
    if (error instanceof GovernorPolicyDeniedError) return null;
    throw error;
  }
}
/** Known-actor rejection evidence commits with any terminal state change. */
async function rejectLifecycle(tx: any, req: any, eventType: string, proposal: Proposal | undefined, proposalId: string, reasonCode: string, options: { outcome?: "denied" | "expired"; state?: "expired" | "invalidated"; submittedPayloadHash?: string; status?: number } = {}) {
  if (proposal && options.state && proposal.state === "pending") {
    await tx.update(guardianProposalsTable).set({ state: options.state }).where(and(eq(guardianProposalsTable.id, proposal.id), eq(guardianProposalsTable.state, "pending")));
  }
  const receipt = await appendGovernorReceipt(tx, {
    projectId: req.guardianProject.id, eventType, outcome: options.outcome ?? "denied", proposalId,
    agentId: proposal?.agentId, toolId: proposal?.toolId, action: proposal?.action,
    payloadHash: proposal?.payloadHash, policyVersion: proposal?.policyVersion,
    policyDigest: proposal?.policyDigest, actor: actor(req),
    detail: { reasonCode, ...(options.submittedPayloadHash ? { submittedPayloadHash: options.submittedPayloadHash } : {}),
      ...(hosted ? { approvalRequired: proposal?.approvalRequired === true, approver: null } : {}) },
  });
  return { denied: true as const, status: options.status ?? 403, reasonCode, state: options.state ?? proposal?.state, receiptId: receipt.id, receiptHash: receipt.receiptHash };
}
/** Legacy feed projection cannot undo a committed primary Governor receipt. */
async function projectTransition(req: any, args: Parameters<typeof appendTransition>[0]) {
  if (hosted) return null; // Hosted projections share the mutation transaction.
  try {
    const committed = await appendTransition(args);
    observePublicGovernorTransition(args.outcome);
    return committed;
  }
  catch (error) { req.log.error(error, "guardian legacy projection unavailable; primary receipt committed"); return null; }
}

router.post("/agents", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, agentId: id, metadata: z.record(z.string(), z.unknown()).optional() }).strict().safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    if (JSON.stringify(parsed.data.metadata ?? {}).length > 20_000) { res.status(400).json({ ok: false, error: "metadata too large" }); return; }
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [existing] = await tx.select().from(guardianAgentsTable).where(and(
        eq(guardianAgentsTable.projectId, parsed.data.projectId), eq(guardianAgentsTable.agentId, parsed.data.agentId),
      )).limit(1);
      if (existing) {
        if (existing.status !== "active") return { kind: "conflict" as const, reason: "agent_revoked_choose_new_identity" };
        if (canonical(existing.metadata ?? null) !== canonical(parsed.data.metadata ?? null)) {
          return { kind: "conflict" as const, reason: "agent_registration_scope_conflict" };
        }
        return { kind: "existing" as const, row: existing };
      }
      const [created] = await tx.insert(guardianAgentsTable).values({ ...parsed.data, metadata: parsed.data.metadata ?? null }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "agent.register", outcome: "requested", agentId: created.agentId, actor: actor(req), payloadHash: sha256(canonical(parsed.data)), detail: { agentId: created.agentId } });
      return { kind: "created" as const, row: created };
    });
    if (result.kind === "conflict") { res.status(409).json({ ok: false, error: result.reason }); return; }
    const row = result.row;
    if (result.kind === "existing") { res.status(200).json({ ok: true, agent: row }); return; }
    await projectTransition(req, { projectId: row.projectId, proposalId: `register-agent:${row.id}`, agentId: row.agentId, toolId: "registry", action: "register", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(canonical(parsed.data)), policyDigest: "registration", policyVersion: 0 });
    res.status(201).json({ ok: true, agent: row });
  } catch (error) { req.log.error(error, "guardian agent registration failed"); res.status(503).json({ ok: false, error: "registration unavailable" }); }
});

router.get("/agents", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try { res.json({ ok: true, agents: await db.select().from(guardianAgentsTable).where(eq(guardianAgentsTable.projectId, parsed.data.projectId)) }); }
  catch (error) { req.log.error(error, "guardian agent listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});
router.post("/agents/:agentId/revoke", async (req, res): Promise<void> => {
  const parsed = scope.extend({ agentId: id }).strict().safeParse({ ...req.body, agentId: req.params.agentId });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [row] = await tx.update(guardianAgentsTable).set({ status: "revoked", revokedAt: new Date() })
        .where(and(eq(guardianAgentsTable.projectId, parsed.data.projectId), eq(guardianAgentsTable.agentId, parsed.data.agentId), eq(guardianAgentsTable.status, "active"))).returning();
      if (!row) return null;
      const invalidated = await tx.update(guardianProposalsTable).set({ state: "invalidated" })
        .where(and(eq(guardianProposalsTable.projectId, row.projectId), eq(guardianProposalsTable.agentId, row.agentId), eq(guardianProposalsTable.state, "pending"))).returning({ id: guardianProposalsTable.id });
      const receipt = await appendGovernorReceipt(tx, { projectId: row.projectId, eventType: "agent.revoke", outcome: "executed", agentId: row.agentId, actor: actor(req), payloadHash: sha256(row.agentId), detail: { invalidatedProposalCount: invalidated.length } });
      return { row, receipt };
    });
    const row = result?.row;
    if (!row) { res.status(404).json({ ok: false, error: "active agent not found" }); return; }
    await projectTransition(req, { projectId: row.projectId, proposalId: `revoke-agent:${row.id}`, agentId: row.agentId, toolId: "registry", action: "revoke", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(row.agentId), policyDigest: "registration", policyVersion: 0 });
    res.json({ ok: true, agent: row });
  } catch (error) { req.log.error(error, "guardian agent revocation failed"); res.status(503).json({ ok: false, error: "revocation unavailable" }); }
});

router.post("/tools", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, toolId: id, actionScopes: z.array(id).max(100) }).strict().safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const scopes = [...new Set(parsed.data.actionScopes)].sort();
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [existing] = await tx.select().from(guardianToolsTable).where(and(
        eq(guardianToolsTable.projectId, parsed.data.projectId), eq(guardianToolsTable.toolId, parsed.data.toolId),
      )).limit(1);
      if (existing) {
        if (existing.status !== "active") return { kind: "conflict" as const, reason: "tool_revoked_choose_another_scope" };
        if (canonical([...new Set(existing.actionScopes)].sort()) !== canonical(scopes)) {
          return { kind: "conflict" as const, reason: "tool_registration_scope_conflict" };
        }
        return { kind: "existing" as const, row: existing };
      }
      const [created] = await tx.insert(guardianToolsTable).values({ ...parsed.data, actionScopes: scopes }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "tool.register", outcome: "requested", toolId: created.toolId, actor: actor(req), payloadHash: sha256(canonical(parsed.data)), detail: { toolId: created.toolId } });
      return { kind: "created" as const, row: created };
    });
    if (result.kind === "conflict") { res.status(409).json({ ok: false, error: result.reason }); return; }
    const row = result.row;
    if (result.kind === "existing") { res.status(200).json({ ok: true, tool: row }); return; }
    await projectTransition(req, { projectId: row.projectId, proposalId: `register-tool:${row.id}`, agentId: "registry", toolId: row.toolId, action: "register", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(canonical(parsed.data)), policyDigest: "registration", policyVersion: 0 });
    res.status(201).json({ ok: true, tool: row });
  }
  catch (error) { req.log.error(error, "guardian tool registration failed"); res.status(503).json({ ok: false, error: "registration unavailable" }); }
});
router.get("/tools", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try { res.json({ ok: true, tools: await db.select().from(guardianToolsTable).where(eq(guardianToolsTable.projectId, parsed.data.projectId)) }); }
  catch (error) { req.log.error(error, "guardian tool listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});
router.post("/tools/:toolId/revoke", async (req, res): Promise<void> => {
  const parsed = scope.extend({ toolId: id }).strict().safeParse({ ...req.body, toolId: req.params.toolId });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [row] = await tx.update(guardianToolsTable).set({ status: "revoked", revokedAt: new Date() })
        .where(and(eq(guardianToolsTable.projectId, parsed.data.projectId), eq(guardianToolsTable.toolId, parsed.data.toolId), eq(guardianToolsTable.status, "active"))).returning();
      if (!row) return null;
      const invalidated = await tx.update(guardianProposalsTable).set({ state: "invalidated" })
        .where(and(eq(guardianProposalsTable.projectId, row.projectId), eq(guardianProposalsTable.toolId, row.toolId), eq(guardianProposalsTable.state, "pending"))).returning({ id: guardianProposalsTable.id });
      const receipt = await appendGovernorReceipt(tx, { projectId: row.projectId, eventType: "tool.revoke", outcome: "executed", toolId: row.toolId, actor: actor(req), payloadHash: sha256(row.toolId), detail: { invalidatedProposalCount: invalidated.length } });
      return { row, receipt };
    });
    const row = result?.row;
    if (!row) { res.status(404).json({ ok: false, error: "active tool not found" }); return; }
    await projectTransition(req, { projectId: row.projectId, proposalId: `revoke-tool:${row.id}`, agentId: "registry", toolId: row.toolId, action: "revoke", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(row.toolId), policyDigest: "registration", policyVersion: 0 });
    res.json({ ok: true, tool: row });
  } catch (error) { req.log.error(error, "guardian tool revocation failed"); res.status(503).json({ ok: false, error: "revocation unavailable" }); }
});

router.post("/policies", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, document: policyDocument }).strict().safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const [row] = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [{ latest }] = await tx.select({ latest: max(guardianPoliciesTable.version) }).from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId));
      const [created] = await tx.insert(guardianPoliciesTable).values({ projectId: parsed.data.projectId, version: Number(latest ?? 0) + 1, digest: sha256(canonical(parsed.data.document)), document: parsed.data.document, enabled: false }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "policy.create", outcome: "requested", policyVersion: created.version, policyDigest: created.digest, actor: actor(req), payloadHash: created.digest, detail: {} });
      return [created];
    });
    await projectTransition(req, { projectId: row.projectId, proposalId: `policy:${row.id}`, agentId: "policy", toolId: "registry", action: "create", phase: "request", outcome: "requested", actor: actor(req), payloadHash: row.digest, policyDigest: row.digest, policyVersion: row.version });
    res.status(201).json({ ok: true, policy: row });
  } catch (error) { req.log.error(error, "guardian policy creation failed"); res.status(503).json({ ok: false, error: "policy unavailable" }); }
});
router.post("/policies/:version/activate", async (req, res): Promise<void> => {
  const parsed = z.object({ projectId, version: z.coerce.number().int().positive() }).strict().safeParse({ ...req.body, version: req.params.version });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [target] = await tx.select().from(guardianPoliciesTable).where(and(eq(guardianPoliciesTable.projectId, parsed.data.projectId), eq(guardianPoliciesTable.version, parsed.data.version)));
      if (!target) return null;
      await tx.update(guardianPoliciesTable).set({ enabled: false }).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId));
      const [enabled] = await tx.update(guardianPoliciesTable).set({ enabled: true }).where(eq(guardianPoliciesTable.id, target.id)).returning();
       const invalidated = await tx.update(guardianProposalsTable).set({ state: "invalidated" }).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.state, "pending"), sql`(${guardianProposalsTable.policyVersion} <> ${target.version} OR ${guardianProposalsTable.policyDigest} <> ${target.digest})`)).returning({ id: guardianProposalsTable.id });
       const receipt = await appendGovernorReceipt(tx, { projectId: target.projectId, eventType: "policy.activate", outcome: "allowed", policyVersion: target.version, policyDigest: target.digest, actor: actor(req), payloadHash: target.digest, detail: { invalidatedProposalCount: invalidated.length } });
       return { enabled, receiptId: receipt.id, receiptHash: receipt.receiptHash };
    });
    if (!result) { res.status(404).json({ ok: false, error: "policy version not found" }); return; }
    res.json({ ok: true, policy: result.enabled, receiptId: result.receiptId });
  } catch (error) { req.log.error(error, "guardian policy activation failed"); res.status(503).json({ ok: false, error: "policy activation unavailable" }); }
});
router.get("/policies", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try { res.json({ ok: true, policies: await db.select().from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId)) }); }
  catch (error) { req.log.error(error, "guardian policy listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});

router.post("/proposals", async (req, res): Promise<void> => {
  const parsed = proposalInput.safeParse(req.body); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const leaseId = `lease:${randomUUID()}`;
    const result = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [existing] = await tx.select().from(guardianProposalsTable).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId))).limit(1);
      if (existing) return rejectLifecycle(tx, req, "proposal.create", existing, parsed.data.proposalId, "proposal_id_reused", { status: 409, submittedPayloadHash: sha256(canonical(parsed.data.payload)) });
      let evaluation;
      try {
        validateAdapterInput(parsed.data.toolId, parsed.data.action, parsed.data.payload);
        evaluation = await evaluateWithTx(tx, parsed.data.projectId, parsed.data.agentId, parsed.data.toolId, parsed.data.action, parsed.data.payload);
        if (hosted && evaluation.policy.digest !== sha256(canonical(evaluation.policy.document)))
          throw new Error("HOSTED_POLICY_IDENTITY_MISMATCH");
      } catch (error) {
        if (!(error instanceof GovernorPolicyDeniedError)) throw error;
        const reasonCode = error instanceof GovernorEngineeringMathDeniedError ? "engineering_math_denied" : error instanceof GovernorTaskScopeDeniedError ? "task_resource_scope_denied" : "policy_or_adapter_denied";
        const receipt = await appendGovernorReceipt(tx, { projectId: parsed.data.projectId, eventType: "proposal.create", outcome: "denied", proposalId: parsed.data.proposalId, agentId: parsed.data.agentId, toolId: parsed.data.toolId, action: parsed.data.action, payloadHash: sha256(canonical(parsed.data.payload)), actor: actor(req),
          policyVersion: error instanceof GovernorTaskScopeDeniedError || error instanceof GovernorEngineeringMathDeniedError ? error.policyVersion : undefined,
          policyDigest: error instanceof GovernorTaskScopeDeniedError || error instanceof GovernorEngineeringMathDeniedError ? error.policyDigest : undefined,
          detail: { reasonCode, ...(error instanceof GovernorEngineeringMathDeniedError
            ? { diagnostic: error.diagnostic, constraintId: error.constraintId ?? null } : {}) } });
        return { denied: true as const, status: 403, reasonCode, receiptId: receipt.id, receiptHash: receipt.receiptHash };
      }
      const leaseExpiresAt = new Date(Date.now() + 600_000);
      const [created] = await tx.insert(guardianProposalsTable).values({ projectId: parsed.data.projectId, proposalId: parsed.data.proposalId, agentId: parsed.data.agentId, toolId: parsed.data.toolId, action: parsed.data.action, payload: sql`${canonical(parsed.data.payload)}::jsonb`, payloadHash: evaluation.payloadHash, policyDigest: evaluation.policy.digest, policyVersion: evaluation.policy.version, approvalRequired: evaluation.approvalRequired, leaseId, leaseExpiresAt }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "proposal.create", outcome: "requested", proposalId: created.proposalId, agentId: created.agentId, toolId: created.toolId, action: created.action, payloadHash: created.payloadHash, policyVersion: created.policyVersion, policyDigest: created.policyDigest, actor: actor(req), detail: { leaseId, leaseExpiresAt: leaseExpiresAt.toISOString(), ...(hosted ? { approvalRequired: created.approvalRequired } : {}) } });
      return { row: created };
    });
    if ("denied" in result) { res.status(result.status ?? 403).json({ ok: false, error: "proposal denied", ...result }); return; }
    const row = result.row;
    const evaluation = { payloadHash: row.payloadHash, policy: { digest: row.policyDigest, version: row.policyVersion } };
    await projectTransition(req, { projectId: parsed.data.projectId, proposalId: parsed.data.proposalId, agentId: parsed.data.agentId, toolId: parsed.data.toolId, action: parsed.data.action, phase: "request", outcome: "requested", actor: actor(req), payloadHash: evaluation.payloadHash, policyDigest: evaluation.policy.digest, policyVersion: evaluation.policy.version });
    res.status(201).json({ ok: true, proposal: row });
  } catch (error) { req.log.error(error, "guardian proposal unavailable"); res.status(503).json({ ok: false, error: "proposal unavailable" }); }
});
router.get("/proposals", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const [proposals, approvals, receipts] = await Promise.all([
      db.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, parsed.data.projectId)),
      db.select().from(guardianApprovalsTable).where(eq(guardianApprovalsTable.projectId, parsed.data.projectId)),
      db.select({ id: guardianGovernorReceiptsTable.id, actor: guardianGovernorReceiptsTable.actor })
        .from(guardianGovernorReceiptsTable).where(eq(guardianGovernorReceiptsTable.projectId, parsed.data.projectId)),
    ]);
    res.json({ ok: true, canApprove: canApproveAs(req, undefined), proposals: proposals.map((proposal) => ({ ...proposal, approvalGranted: approvals.some((approval) => approval.proposalId === proposal.proposalId && approval.agentId === proposal.agentId && approval.toolId === proposal.toolId && approval.action === proposal.action && approval.payloadHash === proposal.payloadHash && approval.policyVersion === proposal.policyVersion && approval.policyDigest === proposal.policyDigest && receipts.some(receipt => receipt.id === approval.receiptId && isSuperAdminEmail(receipt.actor))) })) });
  }
  catch (error) { req.log.error(error, "guardian proposal listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});

const approvalInput = z.object({ projectId, proposalId: id, approverEmail: z.string().email().optional() }).strict();
const decisionInput = z.object({
  projectId, proposalId: id, decision: z.enum(["approve", "deny"]),
  expectedPayloadHash: z.string().regex(/^[a-f0-9]{64}$/),
  expectedPolicyDigest: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
async function recordHumanDecision(req: Request, res: Response, compact: boolean): Promise<void> {
  const parsed = (compact ? decisionInput : approvalInput).safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  const selection = "approverEmail" in parsed.data ? parsed.data.approverEmail : undefined;
  const decision = "decision" in parsed.data ? parsed.data.decision : "approve";
  if (!canApproveAs(req, selection)) {
    res.status(403).json({ ok: false, error: "selected_super_admin_must_sign_in" }); return;
  }
  try {
    const result = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [proposal] = await tx.select().from(guardianProposalsTable).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId)));
      if (!proposal) return rejectLifecycle(tx, req, "approval", undefined, parsed.data.proposalId, "proposal_unavailable", { status: 404 });
      if (proposal.state !== "pending" || !proposal.approvalRequired) return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "approval_not_applicable", { status: 409 });
      if ("expectedPayloadHash" in parsed.data && (parsed.data.expectedPayloadHash !== proposal.payloadHash ||
          parsed.data.expectedPolicyDigest !== proposal.policyDigest)) {
        return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "reviewed_snapshot_changed", { status: 409 });
      }
      if (proposal.leaseExpiresAt <= new Date()) {
        return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "lease_expired", { outcome: "expired", state: "expired", status: 409 });
      }
      const current = await currentAuthority(tx, proposal);
      if (hosted && current && (current.policy.digest !== sha256(canonical(current.policy.document)) ||
          current.approvalRequired !== proposal.approvalRequired)) throw new Error("HOSTED_POLICY_IDENTITY_MISMATCH");
      if (!current || current.payloadHash !== proposal.payloadHash || current.policy.version !== proposal.policyVersion || current.policy.digest !== proposal.policyDigest) return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "authority_changed", { state: "invalidated", status: 409 });
      const requested = hosted ? await verifyHostedGovernorReceipt(tx, hosted, expectedReceipt(proposal, "proposal.create")) : null;
      if (decision === "deny") {
        const decisionReceipt = await appendGovernorReceipt(tx, {
          projectId: proposal.projectId, eventType: "approval.deny", outcome: "denied",
          proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId,
          action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest,
          policyVersion: proposal.policyVersion, actor: actor(req),
          detail: { reason: "explicit_human_denial", leaseId: proposal.leaseId },
        });
        await tx.update(guardianProposalsTable).set({ state: "denied" })
          .where(and(eq(guardianProposalsTable.id, proposal.id), eq(guardianProposalsTable.state, "pending")));
        return { decisionReceipt, proposalId: proposal.proposalId };
      }
      const [existing] = await tx.select().from(guardianApprovalsTable).where(and(eq(guardianApprovalsTable.projectId, proposal.projectId), eq(guardianApprovalsTable.proposalId, proposal.proposalId)));
      if (existing) {
        const [receipt] = await tx.select().from(guardianGovernorReceiptsTable).where(eq(guardianGovernorReceiptsTable.id, existing.receiptId));
        if (!receipt || !isSuperAdminEmail(receipt.actor)) return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "approver_authority_changed", { state: "invalidated", status: 409 });
        if (existing.agentId !== proposal.agentId || existing.toolId !== proposal.toolId || existing.action !== proposal.action || existing.payloadHash !== proposal.payloadHash || existing.policyDigest !== proposal.policyDigest || existing.policyVersion !== proposal.policyVersion) return rejectLifecycle(tx, req, "approval", proposal, proposal.proposalId, "approval_binding_mismatch", { status: 409 });
        if (hosted) await verifyHostedGovernorReceipt(tx, hosted, expectedReceipt(proposal, "approval.create", existing.receiptId));
        return { approval: existing, refreshed: proposal.leaseExpiresAt, replayed: true };
      }
      if (hosted && requested.detail.leaseExpiresAt !== proposal.leaseExpiresAt.toISOString())
        throw new Error("HOSTED_LEASE_IDENTITY_MISMATCH");
      const refreshed = new Date(Date.now() + 600_000);
      const receipt = await appendGovernorReceipt(tx, { projectId: proposal.projectId, eventType: "approval.create", outcome: "allowed", proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, actor: actor(req), detail: { leaseId: proposal.leaseId, leaseExpiresAt: refreshed.toISOString() } });
      const [approval] = await tx.insert(guardianApprovalsTable).values({ projectId: proposal.projectId, proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, receiptId: receipt.id }).returning();
      await tx.update(guardianProposalsTable).set({ leaseExpiresAt: refreshed }).where(and(eq(guardianProposalsTable.id, proposal.id), eq(guardianProposalsTable.state, "pending")));
      return { approval, refreshed, replayed: false };
    });
    if ("denied" in result) { res.status(result.status).json({ ok: false, error: "approval not applicable", ...result }); return; }
    if ("decisionReceipt" in result) {
      res.status(201).json({ ok: true, decision: "deny", proposalId: result.proposalId, receiptId: result.decisionReceipt.id });
      return;
    }
    const { approval, refreshed } = result;
    if (compact) {
      res.status(result.replayed ? 200 : 201).json({ ok: true, decision: "approve",
        proposalId: parsed.data.proposalId, receiptId: approval.receiptId, leaseExpiresAt: refreshed, replayed: result.replayed });
      return;
    }
    res.status(result.replayed ? 200 : 201).json({ ok: true, approval, leaseExpiresAt: refreshed, replayed: result.replayed });
  } catch (error) { req.log.error(error, "guardian approval failed"); res.status(503).json({ ok: false, error: "approval unavailable" }); }
}
router.post("/approvals", (req, res) => recordHumanDecision(req, res, false));
router.post("/decisions", (req, res) => recordHumanDecision(req, res, true));
router.post("/execute", async (req, res): Promise<void> => {
  const parsed = z.object({ projectId, proposalId: id, leaseId: id, payload }).strict().safeParse(req.body); if (!parsed.success) { invalid(res, parsed.error); return; }
  let adapterInvoked = false;
  try {
    const execution = await transaction(parsed.data.projectId, async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${parsed.data.proposalId}, 0))`);
      const [locked] = await tx.select().from(guardianProposalsTable).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId))).limit(1);
      const expectedHash = sha256(canonical(parsed.data.payload));
      if (!locked) return rejectLifecycle(tx, req, "execution", undefined, parsed.data.proposalId, "proposal_unavailable", { status: 404, submittedPayloadHash: expectedHash });
      if (locked.state !== "pending") return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, locked.state === "executed" ? "replay_terminal" : "not_pending", { status: 409, outcome: locked.state === "expired" ? "expired" : "denied", submittedPayloadHash: expectedHash });
      if (locked.leaseId !== parsed.data.leaseId) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "lease_mismatch", { submittedPayloadHash: expectedHash });
      if (locked.leaseExpiresAt <= new Date()) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "lease_expired", { outcome: "expired", state: "expired", status: 409, submittedPayloadHash: expectedHash });
      if (locked.payloadHash !== expectedHash) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "payload_mismatch", { submittedPayloadHash: expectedHash });
      const current = await currentAuthority(tx, locked);
      if (hosted && current && (current.policy.digest !== sha256(canonical(current.policy.document)) ||
          current.approvalRequired !== locked.approvalRequired)) throw new Error("HOSTED_POLICY_IDENTITY_MISMATCH");
      if (!current || current.payloadHash !== locked.payloadHash || current.policy.version !== locked.policyVersion || current.policy.digest !== locked.policyDigest) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "authority_changed", { state: "invalidated", status: 409 });
      try { validateAdapterInput(locked.toolId, locked.action, locked.payload); }
      catch (error) {
        if (!(error instanceof GovernorPolicyDeniedError)) throw error;
        return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "adapter_not_qualified", { state: "invalidated", status: 409 });
      }
      const [approval] = locked.approvalRequired ? await tx.select().from(guardianApprovalsTable).where(and(eq(guardianApprovalsTable.projectId, locked.projectId), eq(guardianApprovalsTable.proposalId, locked.proposalId), eq(guardianApprovalsTable.agentId, locked.agentId), eq(guardianApprovalsTable.toolId, locked.toolId), eq(guardianApprovalsTable.action, locked.action), eq(guardianApprovalsTable.payloadHash, locked.payloadHash), eq(guardianApprovalsTable.policyVersion, locked.policyVersion), eq(guardianApprovalsTable.policyDigest, locked.policyDigest))) : [true];
      if (!approval) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "approval_required");
      if (typeof approval === "object") {
        const [approvalReceipt] = await tx.select().from(guardianGovernorReceiptsTable).where(eq(guardianGovernorReceiptsTable.id, approval.receiptId));
        if (!approvalReceipt || !isSuperAdminEmail(approvalReceipt.actor)) {
          return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "approver_authority_changed", { state: "invalidated", status: 409 });
        }
      }
      let approver: string | undefined;
      if (hosted) {
        const requested = await verifyHostedGovernorReceipt(tx, hosted, expectedReceipt(locked, "proposal.create"));
        if (!locked.approvalRequired && requested.detail.leaseExpiresAt !== locked.leaseExpiresAt.toISOString())
          throw new Error("HOSTED_LEASE_IDENTITY_MISMATCH");
        if (locked.approvalRequired) {
          const approved = await verifyHostedGovernorReceipt(tx, hosted, expectedReceipt(locked, "approval.create", (approval as any).receiptId));
          approver = approved.actor;
        }
      }
      const approvalContext = {
        approvalRequired: locked.approvalRequired, approver,
        approvalReceiptId: locked.approvalRequired ? (approval as any).receiptId : null,
      };
      const [claimed] = await tx.update(guardianProposalsTable).set({ state: "executing", executingAt: new Date() }).where(and(eq(guardianProposalsTable.id, locked.id), eq(guardianProposalsTable.state, "pending"))).returning();
      if (!claimed) return rejectLifecycle(tx, req, "execution", locked, locked.proposalId, "claim_unavailable", { status: 409 });
      // Keep the project lock through these bounded, no-side-effect adapters.
      // This contract must not be reused for network/process/containment adapters.
      if (hosted) await appendGovernorReceipt(tx, {
        projectId: locked.projectId, eventType: "execution.admission", outcome: "allowed",
        proposalId: locked.proposalId, agentId: locked.agentId, toolId: locked.toolId,
        action: locked.action, payloadHash: locked.payloadHash, policyDigest: locked.policyDigest,
        policyVersion: locked.policyVersion, actor: actor(req),
        detail: { leaseId: locked.leaseId, ...approvalContext },
      });
      let result;
      try {
        adapterInvoked = true;
        result = await safeAdapter(locked.toolId, locked.action, parsed.data.payload, hosted);
      }
      catch (error) {
        req.log.error(error, "guardian deterministic adapter failed");
        const receipt = await appendGovernorReceipt(tx, { projectId: locked.projectId, eventType: "execution", outcome: "failed", proposalId: locked.proposalId, agentId: locked.agentId, toolId: locked.toolId, action: locked.action, payloadHash: locked.payloadHash, policyDigest: locked.policyDigest, policyVersion: locked.policyVersion, actor: actor(req), detail: { reasonCode: "adapter_failed", leaseId: locked.leaseId, ...(hosted ? approvalContext : {}) } });
        await tx.update(guardianProposalsTable).set({ state: "failed", executionReceiptId: receipt.id, executionReceiptHash: receipt.receiptHash }).where(eq(guardianProposalsTable.id, locked.id));
        return { failed: true as const, receipt };
      }
      const receipt = await appendGovernorReceipt(tx, { projectId: locked.projectId, eventType: "execution", outcome: "executed", proposalId: locked.proposalId, agentId: locked.agentId, toolId: locked.toolId, action: locked.action, payloadHash: locked.payloadHash, policyDigest: locked.policyDigest, policyVersion: locked.policyVersion, actor: actor(req), detail: { leaseId: locked.leaseId, result, ...(hosted ? approvalContext : {}) } });
      const [row] = await tx.update(guardianProposalsTable).set({ state: "executed", resultJson: result, executionReceiptId: receipt.id, executionReceiptHash: receipt.receiptHash }).where(and(eq(guardianProposalsTable.id, locked.id), eq(guardianProposalsTable.state, "executing"))).returning();
      if (!row) throw new Error("execution finalization lost claim");
      return { proposal: locked, result, receipt };
    });
    if ("denied" in execution) { res.status(execution.status).json({ ok: false, error: "proposal is not executable", ...execution }); return; }
    if ("failed" in execution) { res.status(422).json({ ok: false, error: "adapter failed", receiptId: execution.receipt.id }); return; }
    const { proposal, result, receipt } = execution;
    const operationBinding = {
      projectId: proposal.projectId, proposalId: proposal.proposalId, leaseId: proposal.leaseId,
      toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash,
      policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion,
      resultSha256: sha256(canonical(result)), governorReceiptId: receipt.id, governorReceiptHash: receipt.receiptHash,
    };
    const operationBindingDigest = sha256(canonical(operationBinding));
    const projected = hosted ? { rowId: receipt.hostedProjectionRowId } : await projectTransition(req, { projectId: proposal.projectId, proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, phase: "execution", outcome: "executed", actor: actor(req), payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, context: { ...operationBinding, operationBindingDigest } });
    res.json({ ok: true, result, leaseId: proposal.leaseId, executionReceiptId: receipt.id, executionReceiptHash: receipt.receiptHash,
      operationBinding, operationBindingDigest, veriGateReceiptRowId: projected?.rowId ?? null,
      veriGateProjection: hosted ? "recorded_keyed_verified_in_transaction" : projected ? "recorded_not_independently_verified" : "not_recorded" });
  } catch (error) {
    req.log.error(error, "guardian execution transaction unavailable");
    res.status(503).json({ ok: false, error: "execution unavailable",
      ...(hosted ? { completion: "not_confirmed", reconciliationRequired: true, adapterInvoked } : {}) });
  }
});
router.get("/evidence", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const evidence = await db.transaction(async tx => {
      await tx.execute(sql`SET LOCAL statement_timeout = '5s'`);
      await tx.execute(sql`SET LOCAL lock_timeout = '1s'`);
      const [project] = await tx.select({ ownerEmail: projectsTable.ownerEmail }).from(projectsTable)
        .where(eq(projectsTable.id, parsed.data.projectId)).limit(1);
      if (!project || (project.ownerEmail?.toLowerCase() !== actor(req) && !isAdmin(actor(req)))) return null;
      const agents = await tx.select().from(guardianAgentsTable).where(eq(guardianAgentsTable.projectId, parsed.data.projectId));
      const tools = await tx.select().from(guardianToolsTable).where(eq(guardianToolsTable.projectId, parsed.data.projectId));
      const policies = await tx.select().from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId));
      const proposals = await tx.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, parsed.data.projectId));
      const approvals = await tx.select().from(guardianApprovalsTable).where(eq(guardianApprovalsTable.projectId, parsed.data.projectId));
      const receipts = await tx.select().from(guardianGovernorReceiptsTable).where(eq(guardianGovernorReceiptsTable.projectId, parsed.data.projectId)).orderBy(guardianGovernorReceiptsTable.sequence);
      const chainHead = receipts.at(-1)?.receiptHash ?? "0".repeat(64);
      return { exportFormat: "guardian-governor-v1", projectId: parsed.data.projectId, agents, tools, policies, proposals, approvals, receipts, chainHead, receiptIds: approvals.map(a => a.receiptId), disclaimer: "Self-contained hash-chain evidence only; not independent signature, nonrepudiation, certification, or external anchoring." };
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    if (!evidence) { res.status(404).json({ ok: false, error: "project unavailable" }); return; }
    res.json(evidence);
  }
  catch (error) { req.log.error(error, "guardian evidence export failed"); res.status(503).json({ ok: false, error: "evidence unavailable" }); }
});
return router;
}
export default createGuardianGovernorRouter();