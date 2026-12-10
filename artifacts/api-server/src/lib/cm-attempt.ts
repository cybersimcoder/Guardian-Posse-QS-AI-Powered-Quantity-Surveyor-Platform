import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { appendChainedAuditInTransaction } from "./audit-chain.js";
import { canonical, domainHash } from "../services/governedTrainingBridge.js";
import { retainCollectorWarning } from "../services/auditWarningCustody.js";

export const CM_ATTEMPT_STREAM = "cm-attempts";
type BusinessOutcome = "not_dispatched" | "committed" | "rolled_back" | "unconfirmed" | "prior_commit_observed";
type Attempt = {
  attemptId: string; actorHash: string; action: string; inputHash: string;
  projectReferenceHash: string; requestedAt: string;
  businessOutcome: BusinessOutcome; projectId?: number; primaryActionId?: string;
};
const actions: [string, RegExp, string][] = [
  ["POST", /^\/config-items\/?$/i, "cm.config-item.create"],
  ["PATCH", /^\/config-items\/[^/]+\/?$/i, "cm.config-item.update"],
  ["DELETE", /^\/config-items\/[^/]+\/?$/i, "cm.config-item.delete"],
  ["POST", /^\/config-items\/[^/]+\/revisions\/?$/i, "cm.revision.create"],
  ["POST", /^\/baselines\/?$/i, "cm.baseline.create"],
  ["POST", /^\/baselines\/[^/]+\/approve\/?$/i, "cm.baseline.approve"],
  ["POST", /^\/repositories\/?$/i, "cm.repository.create"],
  ["DELETE", /^\/repositories\/[^/]+\/?$/i, "cm.repository.delete"],
  ["POST", /^\/repositories\/[^/]+\/commits\/?$/i, "cm.repository.commit"],
  ["POST", /^\/repositories\/[^/]+\/branches\/?$/i, "cm.repository.branch"],
  ["POST", /^\/repositories\/[^/]+\/tags\/?$/i, "cm.repository.tag"],
];

function warnAttemptCapture(phase: "admission" | "terminal", attemptId: string) {
  // Keep this independent of the failed database lane. Optional local custody
  // retains only this server UUID and phase, never actor/body/error contents.
  void retainCollectorWarning(`cm-attempt-${phase}`, attemptId);
  console.warn(JSON.stringify({ component: "cm-attempt-evidence", phase, attemptId,
    captureConfirmed: false, businessOutcomeChanged: false,
    message: phase === "admission" ? "Admission capture unconfirmed; business dispatch blocked."
      : "Terminal capture unconfirmed; primary business outcome unchanged." }));
}

async function appendAttempt(req: Request, attempt: Attempt, stage: "started" | "terminal", httpStatus: number | null) {
  return db.transaction(async tx => {
    await tx.execute(sql`SET LOCAL lock_timeout = '1s'`);
    await tx.execute(sql`SET LOCAL statement_timeout = '2s'`);
    const { id } = await appendChainedAuditInTransaction(tx, {
      stream: CM_ATTEMPT_STREAM, eventType: `cm.attempt.${stage}`,
      method: req.method, statusCode: httpStatus,
      metadata: {
        ...(attempt.projectId === undefined ? {} : { projectId: attempt.projectId }),
        cmAttempt: {
          schema: "cm-attempt/v1", attemptId: attempt.attemptId, stage,
          actorHash: attempt.actorHash, action: attempt.action, inputHash: attempt.inputHash,
          projectReferenceHash: attempt.projectReferenceHash, requestedAt: attempt.requestedAt,
          observedAt: new Date().toISOString(), httpStatus,
          outcome: stage === "started" ? "started"
            : attempt.businessOutcome === "not_dispatched" && httpStatus! >= 400 && httpStatus! < 500
              ? "denied" : attempt.businessOutcome,
          projectScopeVerified: attempt.projectId !== undefined,
          primaryActionId: attempt.primaryActionId ?? null,
        },
      },
      signingKey: process.env.EPHEMERAL_DATABASE_TESTS === "1" ? process.env.GOVERNANCE_TEST_SIGNING_KEY : undefined,
    });
    if (!id) throw new Error("CM attempt receipt not acknowledged");
    return id;
  });
}

export async function beginCmAttempt(req: Request, res: Response): Promise<boolean> {
  const action = actions.find(([method, path]) => method === req.method && path.test(req.path))?.[2];
  if (!action) return true;
  const attemptId = randomUUID();
  res.setHeader("X-CM-Attempt-Id", attemptId);
  try {
    const attempt: Attempt = {
      attemptId, actorHash: domainHash("cm/attempt/actor/v1", (req as Request & { verifiedEmail: string }).verifiedEmail),
      action, inputHash: domainHash("cm/attempt/input/v1", canonical({ action, path: req.path, body: req.body ?? null })),
      projectReferenceHash: domainHash("cm/attempt/project/v1", String(req.params.projectId)),
      requestedAt: new Date().toISOString(), businessOutcome: "not_dispatched",
    };
    await appendAttempt(req, attempt, "started", null);
    res.locals.cmAttempt = attempt;
    res.setHeader("X-CM-Attempt-Capture", "started");
    return true;
  } catch {
    warnAttemptCapture("admission", attemptId);
    res.setHeader("X-CM-Attempt-Capture", "admission_unconfirmed");
    res.status(503).json({ error: "cm_attempt_capture_unavailable", businessDispatched: false, attemptId });
    return false;
  }
}

export function observeCmAttempt(res: Response, businessOutcome: BusinessOutcome, primaryActionId?: string) {
  const attempt = res.locals.cmAttempt as Attempt | undefined;
  if (attempt) {
    attempt.businessOutcome = businessOutcome;
    if (primaryActionId) attempt.primaryActionId = primaryActionId;
  }
}

export function authorizeCmAttempt(res: Response, projectId: number) {
  const attempt = res.locals.cmAttempt as Attempt | undefined;
  if (attempt) attempt.projectId = projectId;
}

export async function replyCmAttempt(req: Request, res: Response, status: number, body: unknown) {
  const attempt = res.locals.cmAttempt as Attempt | undefined;
  let capture: { attemptId: string; status: string; receiptId?: number } | undefined;
  if (attempt) {
    try {
      const id = await appendAttempt(req, attempt, "terminal", status);
      capture = { attemptId: attempt.attemptId, status: "recorded", receiptId: id };
      res.setHeader("X-CM-Attempt-Capture", "recorded");
      res.setHeader("X-CM-Attempt-Receipt-Id", String(id));
    } catch {
      capture = { attemptId: attempt.attemptId, status: "terminal_unconfirmed" };
      res.setHeader("X-CM-Attempt-Capture", "terminal_unconfirmed");
      warnAttemptCapture("terminal", attempt.attemptId);
    }
  }
  return res.status(status).json(capture ? { ...body as Record<string, unknown>, cmAttemptCapture: capture } : body);
}
