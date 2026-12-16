import { observeGovernorRecovery } from "../services/auditCollectionHealth.js";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, isNull, gt, desc, sql } from "drizzle-orm";
import { db, guardianAgentsTable, guardianToolsTable, guardianPoliciesTable, guardianApprovalsTable, guardianProposalsTable, guardianGovernorReceiptsTable } from "@workspace/db";
import { appendGovernanceAction } from "./governance-action.js";
import { matchesTaskResourceScope, type TaskResourceRule } from "./guardian-task-scope.js";
import { checkEngineeringMath, type EngineeringMathRule } from "./guardian-engineering-math.js";
import { isNucleusProbePayload, runNucleusProbeWithProfile, NUCLEUS_PROBE_TOOL, NUCLEUS_PROBE_ACTION } from "./nucleus-probe-core.js";
import { assertVerifiedCodecBinding, hostedCodecProfile, type VerifiedCodecBinding } from "../hosted/codec-artifact-binding.js";

export const policySchema: {
  allowedAgentIds: string[]; allowedToolActions: Record<string, string[]>;
  riskByAction: Record<string, string>; approvalRequired: Record<string, boolean>;
  maxPayloadBytes: number; taskResourceRules?: TaskResourceRule[]; engineeringMathRules?: EngineeringMathRule[];
} = {
  allowedAgentIds: [] as string[], allowedToolActions: {} as Record<string, string[]>,
  riskByAction: {} as Record<string, string>, approvalRequired: {} as Record<string, boolean>,
  maxPayloadBytes: 65536,
};
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
}
export function sha256(value: string): string { return createHash("sha256").update(value).digest("hex"); }
export const GOVERNOR_GENESIS_HASH = "0".repeat(64);
/** Policy rejections are distinct from a database/receipt outage. */
export class GovernorPolicyDeniedError extends Error {}
export class GovernorTaskScopeDeniedError extends GovernorPolicyDeniedError {
  constructor(public readonly policyVersion: number, public readonly policyDigest: string) {
    super("task/resource scope denied");
  }
}
export class GovernorEngineeringMathDeniedError extends GovernorPolicyDeniedError {
  constructor(public readonly policyVersion: number, public readonly policyDigest: string,
    public readonly diagnostic: string, public readonly constraintId?: string) {
    super(`engineering math denied: ${diagnostic}`);
  }
}
export function approvalDecision(leaseExpiresAt: Date, now = new Date()) {
  return leaseExpiresAt <= now ? { state: "expired" as const, outcome: "expired" as const, reasonCode: "lease_expired" } : { state: "pending" as const, outcome: "allowed" as const, reasonCode: "eligible" };
}
export function executionReplayDecision(state: string) {
  return state === "executed"
    ? { preserveState: true, outcome: "denied", reasonCode: "replay_terminal" }
    : { preserveState: false, outcome: "denied", reasonCode: "not_pending" };
}
export function staleExecutionDecision(state: string, executingAt: Date | null, now = new Date(), maxAgeMs = 15 * 60_000) {
  return state === "executing" && !!executingAt && now.getTime() - executingAt.getTime() >= maxAgeMs
    ? { state: "unknown" as const, outcome: "unknown" as const, reasonCode: "stale_execution_unresolved" }
    : null;
}
export function governorLockOrder(projectId: number, proposalId?: string) {
  return proposalId ? [`project:${projectId}`, `proposal:${proposalId}`] : [`project:${projectId}`];
}

export interface GovernorReceiptInput {
  projectId: number;
  eventType: string;
  outcome: string;
  proposalId?: string | null;
  agentId?: string | null;
  toolId?: string | null;
  action?: string | null;
  payloadHash?: string | null;
  policyVersion?: number | null;
  policyDigest?: string | null;
  actor: string;
  detail?: Record<string, unknown>;
}

/** The exact, public hash preimage used by the offline verifier. */
export function governorReceiptPreimage(input: {
  projectId: number; sequence: number; eventType: string; outcome: string;
  proposalId: string | null; agentId: string | null; toolId: string | null;
  action: string | null; payloadHash: string | null; policyVersion: number | null;
  policyDigest: string | null; actor: string; detail: unknown; predecessorHash: string;
}): string {
  return canonical(input);
}

/**
 * Append a receipt using the caller's transaction.  Callers must invoke this
 * before committing their mutation; the advisory lock serializes each project
 * chain across API instances.
 */
export async function appendGovernorReceipt(tx: any, input: GovernorReceiptInput) {
  await tx.execute(sql`select pg_advisory_xact_lock(${input.projectId})`);
  const [last] = await tx.select({ sequence: guardianGovernorReceiptsTable.sequence, receiptHash: guardianGovernorReceiptsTable.receiptHash })
    .from(guardianGovernorReceiptsTable)
    .where(eq(guardianGovernorReceiptsTable.projectId, input.projectId))
    .orderBy(desc(guardianGovernorReceiptsTable.sequence)).limit(1);
  const sequence = (last?.sequence ?? 0) + 1;
  const predecessorHash = last?.receiptHash ?? GOVERNOR_GENESIS_HASH;
  const detail = input.detail ?? {};
  const preimage = governorReceiptPreimage({
    projectId: input.projectId, sequence, eventType: input.eventType, outcome: input.outcome,
    proposalId: input.proposalId ?? null, agentId: input.agentId ?? null,
    toolId: input.toolId ?? null, action: input.action ?? null,
    payloadHash: input.payloadHash ?? null, policyVersion: input.policyVersion ?? null,
    policyDigest: input.policyDigest ?? null, actor: input.actor, detail, predecessorHash,
  });
  const receiptHash = sha256(preimage);
  const [row] = await tx.insert(guardianGovernorReceiptsTable).values({
    ...input, proposalId: input.proposalId ?? null, agentId: input.agentId ?? null,
    toolId: input.toolId ?? null, action: input.action ?? null,
    payloadHash: input.payloadHash ?? null, policyVersion: input.policyVersion ?? null,
    policyDigest: input.policyDigest ?? null, detail, sequence, predecessorHash, receiptHash,
  }).returning();
  if (!row) throw new Error("guardian receipt could not be committed");
  return { ...row, preimage };
}
async function receipt(input: Parameters<typeof appendGovernanceAction>[0]) {
  const r = await appendGovernanceAction(input);
  if (!r.rowId) throw new Error("governance receipt could not be committed");
  return r;
}
export async function activePolicy(projectId: number) {
  const [p] = await db.select().from(guardianPoliciesTable).where(and(eq(guardianPoliciesTable.projectId, projectId), eq(guardianPoliciesTable.enabled, true))).orderBy(desc(guardianPoliciesTable.version)).limit(1);
  return p;
}
export async function evaluate(projectId: number, agentId: string, toolId: string, action: string, payload: unknown) {
  const [agent] = await db.select().from(guardianAgentsTable).where(and(eq(guardianAgentsTable.projectId, projectId), eq(guardianAgentsTable.agentId, agentId), eq(guardianAgentsTable.status, "active")));
  const [tool] = await db.select().from(guardianToolsTable).where(and(eq(guardianToolsTable.projectId, projectId), eq(guardianToolsTable.toolId, toolId), eq(guardianToolsTable.status, "active")));
  const policy = await activePolicy(projectId);
  if (!agent || !tool || !policy) throw new GovernorPolicyDeniedError("agent, tool, or enabled policy is unavailable");
  const doc = policy.document as typeof policySchema;
  const payloadHash = sha256(canonical(payload));
  const allowed = doc.allowedAgentIds.includes(agentId) && (doc.allowedToolActions[toolId] ?? []).includes(action) && (tool.actionScopes.includes(action) || tool.actionScopes.includes(`${toolId}:${action}`)) && Buffer.byteLength(canonical(payload), "utf8") <= doc.maxPayloadBytes;
  if (!allowed) throw new GovernorPolicyDeniedError("policy denied proposed action");
  if (!matchesTaskResourceScope(doc.taskResourceRules, agentId, toolId, action, payload)) {
    throw new GovernorTaskScopeDeniedError(policy.version, policy.digest);
  }
  const math = checkEngineeringMath(doc.engineeringMathRules, toolId, action, payload);
  if (!math.allowed) {
    throw new GovernorEngineeringMathDeniedError(policy.version, policy.digest, math.reason, math.constraintId);
  }
  return { agent, tool, policy, payloadHash, approvalRequired: doc.approvalRequired[action] === true, risk: doc.riskByAction[action] ?? "low" };
}
export async function evaluateWithTx(tx: any, projectId: number, agentId: string, toolId: string, action: string, payload: unknown) {
  const [agent] = await tx.select().from(guardianAgentsTable).where(and(eq(guardianAgentsTable.projectId, projectId), eq(guardianAgentsTable.agentId, agentId), eq(guardianAgentsTable.status, "active")));
  const [tool] = await tx.select().from(guardianToolsTable).where(and(eq(guardianToolsTable.projectId, projectId), eq(guardianToolsTable.toolId, toolId), eq(guardianToolsTable.status, "active")));
  const [policy] = await tx.select().from(guardianPoliciesTable).where(and(eq(guardianPoliciesTable.projectId, projectId), eq(guardianPoliciesTable.enabled, true))).orderBy(desc(guardianPoliciesTable.version)).limit(1);
  if (!agent || !tool || !policy) throw new GovernorPolicyDeniedError("agent, tool, or enabled policy is unavailable");
  const doc = policy.document as typeof policySchema;
  const payloadHash = sha256(canonical(payload));
  if (!doc.allowedAgentIds.includes(agentId) || !(doc.allowedToolActions[toolId] ?? []).includes(action) ||
      (!tool.actionScopes.includes(action) && !tool.actionScopes.includes(`${toolId}:${action}`)) ||
       Buffer.byteLength(canonical(payload), "utf8") > doc.maxPayloadBytes) throw new GovernorPolicyDeniedError("policy denied proposed action");
  if (!matchesTaskResourceScope(doc.taskResourceRules, agentId, toolId, action, payload)) {
    throw new GovernorTaskScopeDeniedError(policy.version, policy.digest);
  }
  const math = checkEngineeringMath(doc.engineeringMathRules, toolId, action, payload);
  if (!math.allowed) {
    throw new GovernorEngineeringMathDeniedError(policy.version, policy.digest, math.reason, math.constraintId);
  }
  return { agent, tool, policy, payloadHash, approvalRequired: doc.approvalRequired[action] === true, risk: doc.riskByAction[action] ?? "low" };
}
export async function appendTransition(args: { projectId: number; proposalId: string; agentId: string; toolId: string; action: string; phase: "request" | "authorization" | "execution"; outcome: "requested" | "allowed" | "executed" | "failed"; actor: string; payloadHash: string; policyDigest: string; policyVersion: number; context?: Record<string, unknown> }) {
  return receipt({ actionId: args.proposalId, requestId: `guardian:${args.projectId}:${args.proposalId}:${args.phase}`, agent: args.agentId, actor: args.actor, actionType: args.action, target: `guardian://${args.projectId}/${args.toolId}`, phase: args.phase, decision: args.outcome === "failed" ? "denied" : args.outcome === "requested" ? "pending" : "allowed", outcome: args.outcome, approvalRequired: args.phase === "authorization", approvalSatisfied: args.phase === "authorization", payloadHashes: { payload: args.payloadHash, policy: args.policyDigest }, context: { projectId: args.projectId, toolId: args.toolId, policyVersion: args.policyVersion, ...args.context } });
}

/** Legacy persisted claims are not proof that an adapter failed or never ran. */
export async function recoverStaleExecuting(maxAgeMs = 15 * 60_000) {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs <= 0) throw new Error("INVALID_RECOVERY_AGE");
  const report = { selected: 0, recovered: 0, skipped: 0, failed: 0, scanFailed: false };
  const cutoff = new Date(Date.now() - maxAgeMs);
  let candidates;
  try {
    candidates = await db.transaction(async tx => {
      await tx.execute(sql`SET LOCAL statement_timeout = '5000ms'`);
      return tx.select({ id: guardianProposalsTable.id, projectId: guardianProposalsTable.projectId })
        .from(guardianProposalsTable)
        .where(and(eq(guardianProposalsTable.state, "executing"), sql`${guardianProposalsTable.executingAt} <= ${cutoff}`))
        .orderBy(guardianProposalsTable.id).limit(100);
    });
  } catch {
    report.scanFailed = true;
    observeGovernorRecovery(report);
    return report;
  }
  report.selected = candidates.length;
  for (const candidate of candidates) {
    try {
      const recovered = await db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL statement_timeout = '5000ms'`);
        await tx.execute(sql`SET LOCAL lock_timeout = '1000ms'`);
        await tx.execute(sql`select pg_advisory_xact_lock(${candidate.projectId})`);
        const [row] = await tx.select().from(guardianProposalsTable)
          .where(and(eq(guardianProposalsTable.id, candidate.id), eq(guardianProposalsTable.projectId, candidate.projectId)))
          .limit(1).for("update");
        const decision = row && staleExecutionDecision(row.state, row.executingAt, new Date(), maxAgeMs);
        if (!decision) return false;
        const receipt = await appendGovernorReceipt(tx, {
          projectId: row.projectId, eventType: "execution.recovery", outcome: decision.outcome,
          proposalId: row.proposalId, agentId: row.agentId, toolId: row.toolId, action: row.action,
          payloadHash: row.payloadHash, policyVersion: row.policyVersion, policyDigest: row.policyDigest,
          actor: "system:recovery", detail: { reasonCode: decision.reasonCode, maxAgeMs,
            leaseId: row.leaseId, executingAt: row.executingAt!.toISOString(), automaticRetry: false },
        });
        await tx.update(guardianProposalsTable).set({ state: decision.state,
          executionReceiptId: receipt.id, executionReceiptHash: receipt.receiptHash })
          .where(eq(guardianProposalsTable.id, row.id));
        return true;
      });
      if (recovered) report.recovered++;
      else report.skipped++;
    } catch { report.failed++; }
  }
  observeGovernorRecovery(report);
  return report;
}
export function validateAdapterInput(toolId: string, action: string, payload: unknown): void {
  if (toolId === NUCLEUS_PROBE_TOOL && action === NUCLEUS_PROBE_ACTION && isNucleusProbePayload(payload)) return;
  if (toolId === "echo.record" && action === "record") return;
  if (toolId === "hash.sha256" && action === "hash" && typeof payload === "string") return;
  throw new GovernorPolicyDeniedError("adapter or payload is not approved for deterministic validation");
}
export async function safeAdapter(toolId: string, action: string, payload: unknown, binding?: VerifiedCodecBinding) {
  if (binding !== undefined) assertVerifiedCodecBinding(binding);
  validateAdapterInput(toolId, action, payload);
  if (toolId === NUCLEUS_PROBE_TOOL && action === NUCLEUS_PROBE_ACTION) {
    if (binding !== undefined) return runNucleusProbeWithProfile(payload, hostedCodecProfile(binding));
    // Preserve the offline wrapper; hosted callers always supply a verified
    // binding and cannot fall back to a checkout or an "unavailable" digest.
    const { runNucleusGovernedProbe } = await import("./nucleus-governed-probe.js");
    return runNucleusGovernedProbe(payload);
  }
  if (toolId === "echo.record" && action === "record") return { adapter: "echo.record", deterministicValidation: true, recorded: payload };
  if (toolId === "hash.sha256" && action === "hash") {
    if (typeof payload !== "string") throw new Error("hash.sha256 requires a supplied text string");
    return { adapter: "hash.sha256", deterministicValidation: true, sha256: sha256(payload) };
  }
  throw new Error("adapter is not an approved deterministic validation adapter");
}