import { Router } from "express";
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
import { appendTransition, appendGovernorReceipt, canonical, evaluateWithTx, safeAdapter, sha256 } from "../lib/guardian-governor.js";
import { exportGovernanceActions } from "../lib/governance-action.js";

const router = Router();
/**
 * Every Governor request is scoped before its handler can read or mutate any
 * Governor row.  Authorization is deliberately resolved from the current
 * allowlist, never the JWT's stale isAdmin claim.
 */
async function projectAccessGuard(req: any, res: any, next: any) {
  const raw = req.method === "GET" ? req.query.projectId : req.body?.projectId ?? req.query.projectId;
  const parsed = projectId.safeParse(raw);
  if (!parsed.success) { res.status(404).json({ ok: false, error: "project unavailable" }); return; }
  const [project] = await db.select({ id: projectsTable.id, ownerEmail: projectsTable.ownerEmail })
    .from(projectsTable).where(eq(projectsTable.id, parsed.data)).limit(1);
  const email = getUserEmail(req);
  const owner = !!email && !email.startsWith("unverified:") && !!project?.ownerEmail &&
    email.toLowerCase() === project.ownerEmail.toLowerCase();
  if (!project || (!owner && !isAdmin(email))) {
    res.status(404).json({ ok: false, error: "project unavailable" });
    return;
  }
  (req as any).guardianProject = project;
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
});
const proposalInput = z.object({
  projectId, agentId: id, toolId: id, action: id, proposalId: id, payload: z.unknown(),
});
function actor(req: any) { return getUserEmail(req) ?? "authenticated-admin"; }
function invalid(res: any, error: z.ZodError) { res.status(400).json({ ok: false, error: "invalid request", details: error.flatten() }); }

router.post("/agents", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, agentId: id, metadata: z.record(z.unknown()).optional() }).safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    if (JSON.stringify(parsed.data.metadata ?? {}).length > 20_000) { res.status(400).json({ ok: false, error: "metadata too large" }); return; }
    const [row] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(guardianAgentsTable).values({ ...parsed.data, metadata: parsed.data.metadata ?? null }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "agent.register", outcome: "requested", agentId: created.agentId, actor: actor(req), payloadHash: sha256(canonical(parsed.data)), detail: { agentId: created.agentId } });
      return [created];
    });
    await appendTransition({ projectId: row.projectId, proposalId: `register-agent:${row.id}`, agentId: row.agentId, toolId: "registry", action: "register", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(canonical(parsed.data)), policyDigest: "registration", policyVersion: 0 });
    res.status(201).json({ ok: true, agent: row });
  } catch (error) { req.log.error(error, "guardian agent registration failed"); res.status(503).json({ ok: false, error: "registration unavailable" }); }
});

router.get("/agents", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try { res.json({ ok: true, agents: await db.select().from(guardianAgentsTable).where(eq(guardianAgentsTable.projectId, parsed.data.projectId)) }); }
  catch (error) { req.log.error(error, "guardian agent listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});
router.post("/agents/:agentId/revoke", async (req, res): Promise<void> => {
  const parsed = scope.extend({ agentId: id }).safeParse({ ...req.body, agentId: req.params.agentId });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await db.transaction(async (tx) => {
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
    await appendTransition({ projectId: row.projectId, proposalId: `revoke-agent:${row.id}`, agentId: row.agentId, toolId: "registry", action: "revoke", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(row.agentId), policyDigest: "registration", policyVersion: 0 });
    res.json({ ok: true, agent: row });
  } catch (error) { req.log.error(error, "guardian agent revocation failed"); res.status(503).json({ ok: false, error: "revocation unavailable" }); }
});

router.post("/tools", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, toolId: id, actionScopes: z.array(id).max(100) }).safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const [row] = await db.transaction(async (tx) => {
      const [created] = await tx.insert(guardianToolsTable).values(parsed.data).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "tool.register", outcome: "requested", toolId: created.toolId, actor: actor(req), payloadHash: sha256(canonical(parsed.data)), detail: { toolId: created.toolId } });
      return [created];
    });
    await appendTransition({ projectId: row.projectId, proposalId: `register-tool:${row.id}`, agentId: "registry", toolId: row.toolId, action: "register", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(canonical(parsed.data)), policyDigest: "registration", policyVersion: 0 });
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
  const parsed = scope.extend({ toolId: id }).safeParse({ ...req.body, toolId: req.params.toolId });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await db.transaction(async (tx) => {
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
    await appendTransition({ projectId: row.projectId, proposalId: `revoke-tool:${row.id}`, agentId: "registry", toolId: row.toolId, action: "revoke", phase: "request", outcome: "requested", actor: actor(req), payloadHash: sha256(row.toolId), policyDigest: "registration", policyVersion: 0 });
    res.json({ ok: true, tool: row });
  } catch (error) { req.log.error(error, "guardian tool revocation failed"); res.status(503).json({ ok: false, error: "revocation unavailable" }); }
});

router.post("/policies", async (req, res): Promise<void> => {
  const parsed = z.object({ ...scope.shape, document: policyDocument }).safeParse(req.body);
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const [row] = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [{ latest }] = await tx.select({ latest: max(guardianPoliciesTable.version) }).from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId));
      const [created] = await tx.insert(guardianPoliciesTable).values({ projectId: parsed.data.projectId, version: Number(latest ?? 0) + 1, digest: sha256(canonical(parsed.data.document)), document: parsed.data.document, enabled: false }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "policy.create", outcome: "requested", policyVersion: created.version, policyDigest: created.digest, actor: actor(req), payloadHash: created.digest, detail: {} });
      return [created];
    });
    await appendTransition({ projectId: row.projectId, proposalId: `policy:${row.id}`, agentId: "policy", toolId: "registry", action: "create", phase: "request", outcome: "requested", actor: actor(req), payloadHash: row.digest, policyDigest: row.digest, policyVersion: row.version });
    res.status(201).json({ ok: true, policy: row });
  } catch (error) { req.log.error(error, "guardian policy creation failed"); res.status(503).json({ ok: false, error: "policy unavailable" }); }
});
router.post("/policies/:version/activate", async (req, res): Promise<void> => {
  const parsed = z.object({ projectId, version: z.coerce.number().int().positive() }).safeParse({ ...req.body, version: req.params.version });
  if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [target] = await tx.select().from(guardianPoliciesTable).where(and(eq(guardianPoliciesTable.projectId, parsed.data.projectId), eq(guardianPoliciesTable.version, parsed.data.version)));
      if (!target) return null;
      await tx.update(guardianPoliciesTable).set({ enabled: false }).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId));
      const [enabled] = await tx.update(guardianPoliciesTable).set({ enabled: true }).where(eq(guardianPoliciesTable.id, target.id)).returning();
       const invalidated = await tx.update(guardianProposalsTable).set({ state: "invalidated" }).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.state, "pending"), sql`${guardianProposalsTable.policyVersion} <> ${target.version} OR ${guardianProposalsTable.policyDigest} <> ${target.digest}`)).returning({ id: guardianProposalsTable.id });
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
    const [row] = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const evaluation = await evaluateWithTx(tx, parsed.data.projectId, parsed.data.agentId, parsed.data.toolId, parsed.data.action, parsed.data.payload);
      const [created] = await tx.insert(guardianProposalsTable).values({ projectId: parsed.data.projectId, proposalId: parsed.data.proposalId, agentId: parsed.data.agentId, toolId: parsed.data.toolId, action: parsed.data.action, payload: parsed.data.payload, payloadHash: evaluation.payloadHash, policyDigest: evaluation.policy.digest, policyVersion: evaluation.policy.version, approvalRequired: evaluation.approvalRequired, leaseId, leaseExpiresAt: new Date(Date.now() + 600_000) }).returning();
      await appendGovernorReceipt(tx, { projectId: created.projectId, eventType: "proposal.create", outcome: "requested", proposalId: created.proposalId, agentId: created.agentId, toolId: created.toolId, action: created.action, payloadHash: created.payloadHash, policyVersion: created.policyVersion, policyDigest: created.policyDigest, actor: actor(req), detail: {} });
      return [created];
    });
    const evaluation = { payloadHash: row.payloadHash, policy: { digest: row.policyDigest, version: row.policyVersion } };
    await appendTransition({ projectId: parsed.data.projectId, proposalId: parsed.data.proposalId, agentId: parsed.data.agentId, toolId: parsed.data.toolId, action: parsed.data.action, phase: "request", outcome: "requested", actor: actor(req), payloadHash: evaluation.payloadHash, policyDigest: evaluation.policy.digest, policyVersion: evaluation.policy.version });
    res.status(201).json({ ok: true, proposal: row[0] });
  } catch (error) { req.log.warn(error, "guardian proposal denied"); res.status(403).json({ ok: false, error: "proposal denied" }); }
});
router.get("/proposals", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try { res.json({ ok: true, proposals: await db.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, parsed.data.projectId)) }); }
  catch (error) { req.log.error(error, "guardian proposal listing failed"); res.status(503).json({ ok: false, error: "listing unavailable" }); }
});

router.post("/approvals", async (req, res): Promise<void> => {
  const parsed = z.object({ projectId, proposalId: id }).safeParse(req.body); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      const [proposal] = await tx.select().from(guardianProposalsTable).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId), eq(guardianProposalsTable.state, "pending")));
      if (!proposal || !proposal.approvalRequired) return null;
      if (proposal.leaseExpiresAt <= new Date()) {
        await tx.update(guardianProposalsTable).set({ state: "expired" }).where(eq(guardianProposalsTable.id, proposal.id));
        await appendGovernorReceipt(tx, { projectId: proposal.projectId, eventType: "approval", outcome: "expired", proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyVersion: proposal.policyVersion, policyDigest: proposal.policyDigest, actor: actor(req), detail: { reasonCode: "lease_expired" } });
        return null;
      }
      const current = await evaluateWithTx(tx, proposal.projectId, proposal.agentId, proposal.toolId, proposal.action, proposal.payload).catch(() => null);
      if (!current || current.policy.version !== proposal.policyVersion || current.policy.digest !== proposal.policyDigest) return null;
      const receipt = await appendGovernorReceipt(tx, { projectId: proposal.projectId, eventType: "approval.create", outcome: "allowed", proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, actor: actor(req), detail: {} });
      const [approval] = await tx.insert(guardianApprovalsTable).values({ projectId: proposal.projectId, proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, receiptId: receipt.id }).returning();
      const refreshed = new Date(Date.now() + 600_000);
      await tx.update(guardianProposalsTable).set({ leaseExpiresAt: refreshed }).where(and(eq(guardianProposalsTable.id, proposal.id), eq(guardianProposalsTable.state, "pending")));
      return { approval, refreshed };
    });
    if (!result) { res.status(409).json({ ok: false, error: "approval not applicable" }); return; }
    const { approval, refreshed } = result;
    res.status(201).json({ ok: true, approval, leaseExpiresAt: refreshed });
  } catch (error) { req.log.error(error, "guardian approval failed"); res.status(503).json({ ok: false, error: "approval unavailable" }); }
});
router.post("/execute", async (req, res): Promise<void> => {
  const parsed = z.object({ projectId, proposalId: id, leaseId: id, payload: z.unknown() }).safeParse(req.body); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const claim = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${parsed.data.projectId})`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${parsed.data.proposalId}, 0))`);
      const [locked] = await tx.select().from(guardianProposalsTable).where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId))).limit(1);
      if (!locked) return null;
      const expectedHash = sha256(canonical(parsed.data.payload));
      const current = locked.state === "pending" ? await evaluateWithTx(tx, locked.projectId, locked.agentId, locked.toolId, locked.action, locked.payload).catch(() => null) : null;
      const [approval] = locked.approvalRequired ? await tx.select().from(guardianApprovalsTable).where(and(eq(guardianApprovalsTable.projectId, locked.projectId), eq(guardianApprovalsTable.proposalId, locked.proposalId), eq(guardianApprovalsTable.agentId, locked.agentId), eq(guardianApprovalsTable.toolId, locked.toolId), eq(guardianApprovalsTable.action, locked.action), eq(guardianApprovalsTable.payloadHash, locked.payloadHash), eq(guardianApprovalsTable.policyVersion, locked.policyVersion), eq(guardianApprovalsTable.policyDigest, locked.policyDigest))) : [true];
      if (locked.state !== "pending" || locked.leaseId !== parsed.data.leaseId || locked.leaseExpiresAt <= new Date() || locked.payloadHash !== expectedHash || !current || current.policy.version !== locked.policyVersion || current.policy.digest !== locked.policyDigest || !approval) return { denied: true, proposal: locked };
      const [claimed] = await tx.update(guardianProposalsTable).set({ state: "executing", executingAt: new Date() }).where(and(eq(guardianProposalsTable.id, locked.id), eq(guardianProposalsTable.state, "pending"))).returning();
      return { claimed, proposal: locked };
    });
    if (!claim || claim.denied) { res.status(403).json({ ok: false, error: "proposal is not executable" }); return; }
    const proposal = claim.proposal;
    const claimed = claim.claimed;
    if (!claimed) { res.status(409).json({ ok: false, error: "proposal already executed" }); return; }
    const result = await safeAdapter(proposal.toolId, proposal.action, parsed.data.payload);
     const finalized = await db.transaction(async (tx) => {
       const receipt = await appendGovernorReceipt(tx, { projectId: proposal.projectId, eventType: "execution", outcome: "executed", proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, actor: actor(req), detail: { leaseId: proposal.leaseId, result } });
       const [row] = await tx.update(guardianProposalsTable).set({ state: "executed", resultJson: result, executionReceiptId: receipt.id, executionReceiptHash: receipt.receiptHash }).where(and(eq(guardianProposalsTable.id, proposal.id), eq(guardianProposalsTable.state, "executing"))).returning();
       if (!row) throw new Error("execution finalization lost claim");
       return receipt;
     });
     await appendTransition({ projectId: proposal.projectId, proposalId: proposal.proposalId, agentId: proposal.agentId, toolId: proposal.toolId, action: proposal.action, phase: "execution", outcome: "executed", actor: actor(req), payloadHash: proposal.payloadHash, policyDigest: proposal.policyDigest, policyVersion: proposal.policyVersion, context: { leaseId: proposal.leaseId, governorReceiptId: finalized.id } });
     res.json({ ok: true, result, leaseId: proposal.leaseId, executionReceiptId: finalized.id, executionReceiptHash: finalized.receiptHash });
  } catch (error) {
    req.log.error(error, "guardian adapter execution failed");
    try {
      const failed = await db.transaction(async (tx) => {
        const [row] = await tx.update(guardianProposalsTable).set({ state: "failed" })
          .where(and(eq(guardianProposalsTable.projectId, parsed.data.projectId), eq(guardianProposalsTable.proposalId, parsed.data.proposalId), eq(guardianProposalsTable.state, "executing"))).returning();
        if (!row) return null;
        const receipt = await appendGovernorReceipt(tx, { projectId: row.projectId, eventType: "execution", outcome: "failed", proposalId: row.proposalId, agentId: row.agentId, toolId: row.toolId, action: row.action, payloadHash: row.payloadHash, policyDigest: row.policyDigest, policyVersion: row.policyVersion, actor: actor(req), detail: { error: "adapter failed" } });
        return { row, receipt };
      });
      if (failed) await appendTransition({ projectId: failed.row.projectId, proposalId: failed.row.proposalId, agentId: failed.row.agentId, toolId: failed.row.toolId, action: failed.row.action, phase: "execution", outcome: "failed", actor: actor(req), payloadHash: failed.row.payloadHash, policyDigest: failed.row.policyDigest, policyVersion: failed.row.policyVersion, context: { governorReceiptId: failed.receipt.id } });
    } catch (receiptError) { req.log.error(receiptError, "guardian failed transition could not be committed"); }
    res.status(403).json({ ok: false, error: "execution failed" });
  }
});
router.get("/evidence", async (req, res): Promise<void> => {
  const parsed = scope.safeParse(req.query); if (!parsed.success) { invalid(res, parsed.error); return; }
  try {
    const [agents, tools, policies, proposals, approvals, receipts] = await Promise.all([
      db.select().from(guardianAgentsTable).where(eq(guardianAgentsTable.projectId, parsed.data.projectId)),
      db.select().from(guardianToolsTable).where(eq(guardianToolsTable.projectId, parsed.data.projectId)),
      db.select().from(guardianPoliciesTable).where(eq(guardianPoliciesTable.projectId, parsed.data.projectId)),
      db.select().from(guardianProposalsTable).where(eq(guardianProposalsTable.projectId, parsed.data.projectId)),
      db.select().from(guardianApprovalsTable).where(eq(guardianApprovalsTable.projectId, parsed.data.projectId)),
      db.select().from(guardianGovernorReceiptsTable).where(eq(guardianGovernorReceiptsTable.projectId, parsed.data.projectId)).orderBy(guardianGovernorReceiptsTable.sequence),
    ]);
    const chainHead = receipts.at(-1)?.receiptHash ?? "0".repeat(64);
    res.json({ exportFormat: "guardian-governor-v1", projectId: parsed.data.projectId, agents, tools, policies, proposals, approvals, receipts, chainHead, receiptIds: approvals.map((a) => a.receiptId), disclaimer: "Self-contained hash-chain evidence only; not independent signature, nonrepudiation, certification, or external anchoring." });
  }
  catch (error) { req.log.error(error, "guardian evidence export failed"); res.status(503).json({ ok: false, error: "evidence unavailable" }); }
});
export default router;