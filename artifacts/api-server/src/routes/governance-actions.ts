/**
 * Protected operator review surface for the common agent-action envelope.
 *
 * These endpoints read only the `agent-actions` stream in qs_audit_logs. A
 * healthy chain is operational tamper evidence; it is never presented as an
 * independent certification or legal opinion.
 */

import { Router } from "express";
import { requireAdmin } from "../middleware/security.js";
import { getUserEmail } from "../middleware/security.js";
import {
  GOVERNANCE_OUTCOMES,
  exportGovernanceActions,
  getGovernanceActionByRowId,
  appendGovernanceAction,
  findPendingGovernanceAction,
  listGovernanceActions,
  verifyGovernanceChain,
  type GovernanceOutcome,
} from "../lib/governance-action.js";

const router = Router();
router.use(requireAdmin);

function textParam(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseFilters(query: Record<string, unknown>) {
  const outcome = textParam(query.outcome);
  return {
    agent: textParam(query.agent),
    action: textParam(query.action),
    outcome: GOVERNANCE_OUTCOMES.includes(outcome as GovernanceOutcome)
      ? (outcome as GovernanceOutcome)
      : undefined,
    from: textParam(query.from),
    to: textParam(query.to),
    receipt: textParam(query.receipt),
    limit: Math.min(Math.max(Number(query.limit) || 100, 1), 500),
  };
}

router.get("/", async (req, res) => {
  try {
    const filters = parseFilters(req.query as Record<string, unknown>);
    const actions = await listGovernanceActions(filters);
    return res.json({
      ok: true,
      actions,
      count: actions.length,
      filters,
      stream: "agent-actions",
      proofNote: "tamper-evident operational proof; not independent certification",
      ts: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[governance-actions] list failed", error);
    return res.status(503).json({ ok: false, error: "governance action history unavailable", status: "unknown" });
  }
});

router.get("/verify", async (_req, res) => {
  try {
    return res.json({ ok: true, verification: await verifyGovernanceChain() });
  } catch (error) {
    console.error("[governance-actions] verify failed", error);
    return res.status(503).json({
      ok: false,
      status: "unknown",
      error: "governance chain verification unavailable",
      proofNote: "No verification result is implied when the chain cannot be read.",
    });
  }
});

router.get("/export", async (req, res) => {
  try {
    const document = await exportGovernanceActions(parseFilters(req.query as Record<string, unknown>));
    res.setHeader("Content-Disposition", 'attachment; filename="guardian-governance-actions.json"');
    return res.json(document);
  } catch (error) {
    console.error("[governance-actions] export failed", error);
    return res.status(503).json({ ok: false, error: "governance evidence export unavailable", status: "unknown" });
  }
});

router.post("/approve", async (req, res) => {
  const actionId = textParam(req.body?.actionId);
  if (!actionId) return res.status(400).json({ ok: false, error: "actionId is required" });
  try {
    const pending = await findPendingGovernanceAction(actionId);
    if (!pending) {
      return res.status(404).json({ ok: false, error: "pending high-risk action not found" });
    }
    if (!pending.envelope.approvalBoundary.required) {
      return res.status(409).json({ ok: false, error: "this action does not require operator approval" });
    }
    const actor = getUserEmail(req) ?? "authenticated-admin";
    const decidedAt = new Date().toISOString();
    const approvalReference = `operator-approval:${actionId}`;
    const approval = await appendGovernanceAction({
      actionId,
      requestId: approvalReference,
      replayOf: actionId,
      replayReferences: [pending.envelope.requestId],
      agent: pending.envelope.agent,
      actor,
      actionType: pending.envelope.actionType,
      target: pending.envelope.target,
      phase: "authorization",
      decision: "allowed",
      outcome: "allowed",
      requestedAt: pending.envelope.requestedAt,
      decidedAt,
      approvalRequired: true,
      approvalSatisfied: true,
      approver: actor,
      payloadHashes: pending.envelope.payloadHashes,
      evidenceHashes: pending.envelope.evidenceHashes,
      receiptIds: [...pending.envelope.receiptIds, approvalReference],
    });
    if (!approval.rowId) {
      return res.status(503).json({ ok: false, error: "approval receipt could not be committed", status: "unknown" });
    }
    return res.json({
      ok: true,
      actionId,
      approvalReference,
      governanceReceiptId: approval.rowId,
      replayed: approval.replayed,
      message: "Operator approval is bound to this action and its redacted payload hashes.",
    });
  } catch (error) {
    console.error("[governance-actions] approval failed", error);
    return res.status(503).json({ ok: false, error: "operator approval unavailable", status: "unknown" });
  }
});

router.get("/receipt/:rowId", async (req, res) => {
  const rowId = Number(req.params.rowId);
  if (!Number.isSafeInteger(rowId) || rowId < 1) {
    return res.status(400).json({ ok: false, error: "invalid receipt row id" });
  }
  try {
    const action = await getGovernanceActionByRowId(rowId);
    if (!action) return res.status(404).json({ ok: false, error: "governance receipt not found" });
    return res.json({
      ok: true,
      action,
      proofNote: "Receipt detail is operational evidence, not independent certification.",
    });
  } catch (error) {
    console.error("[governance-actions] receipt failed", error);
    return res.status(503).json({ ok: false, error: "governance receipt unavailable", status: "unknown" });
  }
});

export default router;