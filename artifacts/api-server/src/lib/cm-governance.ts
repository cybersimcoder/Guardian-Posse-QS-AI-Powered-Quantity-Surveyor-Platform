import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { db, projectsTable, auditLogsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { type AuditTransaction } from "./audit-chain.js";
import {
  appendGovernanceActionInTransaction, GOVERNANCE_STREAM,
  type GovernanceActionInput, type GovernanceActionEnvelope,
} from "./governance-action.js";
import { canonical, domainHash, emitGovernedTrainingEvent } from "../services/governedTrainingBridge.js";
import { observeCmAttempt } from "./cm-attempt.js";
import { hasCmProjectAccess } from "./cm-access.js";

export class CmOperationError extends Error {
  constructor(readonly status: number, readonly body: Record<string, unknown>) {
    super(String(body.error));
  }
}

type MutationResult<T> = { value: T; artifactId: number; status: string; itemCount?: number };
const bucket = (n: number) => n === 0 ? "zero" : n === 1 ? "one"
  : n <= 10 ? "two-to-ten" : n <= 100 ? "eleven-to-one-hundred" : "over-one-hundred";

export async function runCmMutation<T>(
  req: Request, res: Response, projectId: number, action: string,
  mutate: (tx: AuditTransaction) => Promise<MutationResult<T>>,
): Promise<T> {
  const supplied = req.get("Idempotency-Key");
  if (supplied !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(supplied)) {
    throw new CmOperationError(400, { error: "invalid_cm_operation_id" });
  }
  const operationId = (supplied ?? randomUUID()).toLowerCase();
  res.setHeader("X-CM-Operation-Id", operationId);
  const actor = (req as Request & { verifiedEmail: string }).verifiedEmail.trim().toLowerCase();
  const actorHash = domainHash("cm/governance/actor/v1", actor);
  const actionId = `cm_${domainHash("cm/governance/operation/v2", canonical({ projectId, actorHash, operationId })).slice(0, 48)}`;
  const inputHash = domainHash("cm/governance/input/v2", canonical({
    action, params: req.params, body: req.body ?? null,
  }));
  const requestedAt = new Date().toISOString();
  const approvalRequired = action === "cm.baseline.approve";
  const base = {
    actionId, agent: "site-command-center.cm", actor: actorHash, actionType: action,
    target: `cm/project/${projectId}`, payloadHashes: { input: inputHash }, requestedAt,
    approvalRequired, approvalSatisfied: approvalRequired,
    approver: approvalRequired ? actorHash : null,
    context: { projectId, protocol: "cm-transaction/v2" },
  };
  const receipt = (phase: GovernanceActionInput["phase"]) =>
    domainHash(`cm/governance/${phase}/v2`, actionId);

  let callbackFailure: { error: unknown } | undefined;
  let priorCommitObserved = false;
  observeCmAttempt(res, "unconfirmed", actionId);
  const result = await db.transaction(async tx => {
    try {
      await tx.execute(sql`SET LOCAL lock_timeout = '1s'`);
      await tx.execute(sql`SET LOCAL statement_timeout = '5s'`);
      const [project] = await tx.select({ ownerEmail: projectsTable.ownerEmail })
        .from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1).for("update");
      if (!project) throw new CmOperationError(404, { error: "project_not_found" });
      if (!(await hasCmProjectAccess(req, project.ownerEmail, tx))) {
        throw new CmOperationError(403, { error: "project_access_denied" });
      }
      const prior = await tx.select({ id: auditLogsTable.id, metadata: auditLogsTable.metadata }).from(auditLogsTable)
        .where(and(
          sql`${auditLogsTable.metadata}->'chain'->>'stream' = ${GOVERNANCE_STREAM}`,
          sql`${auditLogsTable.metadata}->'governance'->>'requestId' IN (${receipt("request")}, ${receipt("execution")})`,
        )).limit(5);
      if (prior.length) {
        const envelopes = prior.map(r => (r.metadata as { governance?: GovernanceActionEnvelope })?.governance);
        const request = envelopes.find(e => e?.phase === "request");
        const terminal = prior.find(r => (r.metadata as { governance?: GovernanceActionEnvelope })?.governance?.phase === "execution");
        const sameInput = request?.payloadHashes.input === inputHash && request.actionType === action;
        priorCommitObserved = Boolean(sameInput && terminal);
        throw new CmOperationError(409, {
          error: !sameInput ? "cm_operation_id_conflict" : terminal ? "cm_operation_already_committed" : "cm_operation_requires_review",
          operationId, actionId, ...(sameInput && terminal ? { receiptId: terminal.id } : {}),
        });
      }
      const decidedAt = new Date().toISOString();
      const startedAt = new Date().toISOString();
      const value = await mutate(tx);
      const completedAt = new Date().toISOString();
      // The mutation is still uncommitted. Acquire the shared chain lock last,
      // so resource reads/writes do not hold up unrelated stream appenders.
      await appendGovernanceActionInTransaction(tx, {
        ...base, requestId: receipt("request"), phase: "request", decision: "pending", outcome: "requested",
        approvalSatisfied: false, approver: null,
      });
      await appendGovernanceActionInTransaction(tx, {
        ...base, requestId: receipt("authorization"), phase: "authorization",
        decision: "allowed", outcome: "allowed", decidedAt,
      });
      const outputHash = domainHash("cm/governance/output/v2", canonical({
        artifactId: value.artifactId, status: value.status, itemCount: value.itemCount ?? 1,
        result: JSON.parse(JSON.stringify(value.value)),
      }));
      for (const phase of ["execution", "evidence"] as const) {
        await appendGovernanceActionInTransaction(tx, {
          ...base, requestId: receipt(phase), phase, decision: "allowed", outcome: "executed",
          startedAt, completedAt, evidenceHashes: [outputHash],
          payloadHashes: { input: inputHash, output: outputHash },
          context: { ...base.context, artifactId: value.artifactId, status: value.status, itemCountBucket: bucket(value.itemCount ?? 1) },
        });
      }
      return { ...value, outputHash };
    } catch (error) {
      callbackFailure = { error };
      throw error;
    }
  }).catch(error => {
    // Drizzle rethrows the callback error only after ROLLBACK resolves. A
    // COMMIT error or a different rollback error cannot prove non-commit.
    observeCmAttempt(res, priorCommitObserved ? "prior_commit_observed"
      : callbackFailure?.error === error && callbackFailure ? "rolled_back" : "unconfirmed");
    if (error instanceof CmOperationError) throw error;
    const code = error?.code ?? error?.cause?.code;
    if (["23505", "23514", "23503", "23001"].includes(code)) throw error;
    throw new CmOperationError(503, { error: "cm_operation_unconfirmed", operationId, actionId });
  });
  observeCmAttempt(res, "committed");

  try {
    await emitGovernedTrainingEvent({
      eventClass: approvalRequired ? "approval.reviewed" : "outcome.recorded",
      tenantId: `project:${projectId}`, actorId: actorHash,
      idempotencyKey: domainHash("cm/training/idempotency/v2", actionId),
      toolId: "site-command-center.cm", toolVersion: "v2",
      runHash: domainHash("cm/training/run/v2", actionId), inputHash, outputHash: result.outputHash,
      correlationHash: domainHash("cm/training/correlation/v2", actionId),
      outcome: approvalRequired ? "accepted" : "success",
      inputSizeBucket: "one", outputSizeBucket: bucket(result.itemCount ?? 1),
    });
  } catch {
    console.warn("[CM] Committed primary outcome; secondary training signal unconfirmed.");
  }
  return result.value;
}
