import { Router } from "express";
import { createHash } from "node:crypto";
import { getUserEmail } from "../middleware/security.js";
import { auditKeyRingStatus } from "../lib/auditKeyRing.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  findGovernanceActionEvent,
  getGovernanceActionByRowId,
  verifyGovernanceChain,
  type GovernanceActionEnvelope,
} from "../lib/governance-action.js";
import {
  buildQuadradisicDecision,
  parseQuadradisicRequest,
  verifyQuadradisicDecision,
  type QuadradisicDecision,
} from "../lib/quadradisic-governor.js";

const router = Router();
const ACTION_TYPE = "quadradisic.execution.declaration";
const READINESS_DISCLAIMER = "Readiness is tamper-evident operational evidence only; it is not independent certification and does not prove that hardware executed.";

function actionIdFor(requestId: string): string {
  return `qgx-${createHash("sha256").update(requestId).digest("hex").slice(0, 32)}`;
}

function decisionFromEnvelope(envelope: GovernanceActionEnvelope): QuadradisicDecision | null {
  const quadradisic = envelope.context?.quadradisic;
  if (!quadradisic || typeof quadradisic !== "object") return null;
  const decision = quadradisic as QuadradisicDecision;
  return decision.kind === "execution-declaration" ? decision : null;
}

async function responseFor(actionId: string, replayed: boolean) {
  const authorization = await findGovernanceActionEvent(actionId, "authorization");
  if (!authorization) return null;
  const decision = decisionFromEnvelope(authorization.envelope);
  if (!decision) return null;
  const receipt = await getGovernanceActionByRowId(authorization.rowId);
  const offlineVerification = verifyQuadradisicDecision(decision);
  const chainVerification = await verifyGovernanceChain();
  return {
    ok: true,
    kind: "execution-declaration",
    actionId,
    requestId: decision.request.requestId,
    authorized: decision.authorized
      && offlineVerification.valid
      && chainVerification.valid
      && receipt?.integrity.keyed === true
      && receipt.integrity.valid !== false,
    decision: {
      ...decision,
      authorized: decision.authorized
        && offlineVerification.valid
        && chainVerification.valid
        && receipt?.integrity.keyed === true
        && receipt.integrity.valid !== false,
    },
    receipt: receipt ? {
      rowId: receipt.rowId,
      recordedAt: receipt.recordedAt,
      integrity: receipt.integrity,
    } : null,
    chainVerification,
    offlineVerification,
    replayed,
    proofNote: "Tamper-evident operational evidence; not independent certification, legal advice, or proof that hardware executed.",
  };
}

router.get("/readiness", async (req, res) => {
  const actor = getUserEmail(req);
  if (!actor || actor.startsWith("unverified:")) {
    return res.status(401).json({ ok: false, ready: false, error: "verified authentication is required" });
  }

  try {
    // verifyGovernanceChain reads the canonical audit store, so a successful
    // verification is also the database-reachability check for this probe.
    const [chainVerification, auditKey] = await Promise.all([
      verifyGovernanceChain(),
      Promise.resolve(auditKeyRingStatus()),
    ]);
    const ready = auditKey.currentKeyConfigured
      && chainVerification.valid === true
      && chainVerification.truncated !== true;
    if (!ready) {
      return res.status(503).json({
        ok: false,
        ready: false,
        status: "not_ready",
        auditKey,
        database: { reachable: true, checkedBy: "governance-chain-verification" },
        chainVerification,
        authorizationDecision: false,
        disclaimer: READINESS_DISCLAIMER,
      });
    }
    return res.json({
      ok: true,
      ready: true,
      status: "ready",
      auditKey,
      database: { reachable: true, checkedBy: "governance-chain-verification" },
      chainVerification,
      authorizationDecision: false,
      disclaimer: READINESS_DISCLAIMER,
    });
  } catch (error) {
    console.error("[quadradisic-governor] readiness failed", error);
    return res.status(503).json({
      ok: false,
      ready: false,
      status: "unknown",
      database: { reachable: false, checkedBy: "governance-chain-verification" },
      authorizationDecision: false,
      error: "quadradisic readiness is unavailable; no authorization is implied",
      disclaimer: READINESS_DISCLAIMER,
    });
  }
});

router.post("/govern", async (req, res) => {
  let request;
  try {
    request = parseQuadradisicRequest(req.body);
  } catch (error) {
    return res.status(400).json({
      ok: false,
      error: error instanceof Error ? error.message : "invalid governance request",
    });
  }

  const actor = getUserEmail(req);
  if (!actor || actor.startsWith("unverified:")) {
    return res.status(401).json({ ok: false, error: "verified authentication is required" });
  }

  try {
    const actionId = actionIdFor(request.requestId);
    const prior = await findGovernanceActionByRequestId(request.requestId);
    if (prior) {
      if (prior.envelope.actor !== actor) {
        return res.status(403).json({ ok: false, error: "requestId belongs to another authenticated operator" });
      }
      const priorLogical = prior.envelope.payloadHashes.logicalRequest;
      const probe = buildQuadradisicDecision(request, actor, false);
      if (priorLogical !== probe.logicalRequestDigest
        || prior.envelope.payloadHashes.tierAttestation !== probe.tierAttestationDigest) {
        return res.status(409).json({
          ok: false,
          error: "requestId is already bound to a different governed payload",
        });
      }
      const replay = await responseFor(prior.envelope.actionId, true);
      if (replay) return res.json(replay);
      // A prior request row without an authorization row is a recoverable
      // interrupted write. Continue adjudication with the same action id;
      // appendGovernanceAction will replay the request row and commit only the
      // missing authorization receipt.
    }

    const preflight = await verifyGovernanceChain();
    const keyStatus = auditKeyRingStatus();
    const decision = buildQuadradisicDecision(
      request,
      actor,
      keyStatus.currentKeyConfigured && preflight.valid && !preflight.truncated,
    );
    const payloadHashes = {
      input: request.inputDigest,
      logicalRequest: decision.logicalRequestDigest,
      tierAttestation: decision.tierAttestationDigest,
      decision: decision.decisionDigest,
      receipt: decision.receiptDigest,
    };

    const requested = await appendGovernanceAction({
      actionId,
      requestId: request.requestId,
      agent: "quadradisic-governor",
      actor,
      actionType: ACTION_TYPE,
      target: request.target,
      phase: "request",
      decision: "pending",
      outcome: "requested",
      approvalRequired: true,
      approvalSatisfied: false,
      payloadHashes,
      evidenceHashes: [request.inputDigest],
      receiptIds: [`QGX-REQUEST:${request.requestId}`],
      context: {
        quadradisic: {
          schema: decision.schema,
          kind: "request",
          request,
          logicalRequestDigest: decision.logicalRequestDigest,
          tierAttestationDigest: decision.tierAttestationDigest,
        },
      },
    });
    if (!requested.rowId) {
      return res.status(503).json({ ok: false, status: "unknown", error: "governance request receipt could not be committed" });
    }

    const authorization = await appendGovernanceAction({
      actionId,
      requestId: `${request.requestId}:authorization`,
      replayOf: request.requestId,
      replayReferences: [request.requestId],
      agent: "quadradisic-governor",
      actor,
      actionType: ACTION_TYPE,
      target: request.target,
      phase: "authorization",
      decision: decision.decision,
      outcome: decision.authorized ? "allowed" : "denied",
      requestedAt: decision.issuedAt,
      decidedAt: decision.issuedAt,
      approvalRequired: true,
      approvalSatisfied: decision.authorized,
      approver: decision.authorized
        ? decision.votes.map((vote) => vote.agentId).join("+")
        : null,
      payloadHashes,
      evidenceHashes: [request.inputDigest, decision.logicalRequestDigest, decision.tierAttestationDigest],
      receiptIds: [`QGXSD-CR:${actionId}`],
      context: { quadradisic: decision },
    });
    if (!authorization.rowId) {
      return res.status(503).json({ ok: false, status: "unknown", error: "governance decision receipt could not be committed" });
    }

    const response = await responseFor(actionId, false);
    if (!response) {
      return res.status(503).json({ ok: false, status: "unknown", error: "governance decision could not be reloaded" });
    }
    return res.json(response);
  } catch (error) {
    console.error("[quadradisic-governor] govern failed", error);
    return res.status(503).json({
      ok: false,
      status: "unknown",
      error: "quadradisic governance is unavailable; no authorization is implied",
    });
  }
});

router.get("/receipt/:rowId/export", async (req, res) => {
  const rowId = Number(req.params.rowId);
  if (!Number.isSafeInteger(rowId) || rowId < 1) {
    return res.status(400).json({ ok: false, error: "invalid receipt row id" });
  }
  try {
    const record = await getGovernanceActionByRowId(rowId);
    if (!record) return res.status(404).json({ ok: false, error: "quadradisic receipt not found" });
    const decision = decisionFromEnvelope(record.envelope);
    if (!decision) return res.status(404).json({ ok: false, error: "row is not a quadradisic decision receipt" });
    const actor = getUserEmail(req);
    const isAdmin = (req as typeof req & { verifiedIsAdmin?: boolean }).verifiedIsAdmin === true;
    if (!actor || (record.envelope.actor !== actor && !isAdmin)) {
      return res.status(403).json({ ok: false, error: "receipt belongs to another authenticated operator" });
    }
    const offlineVerification = verifyQuadradisicDecision(decision);
    const chainVerification = await verifyGovernanceChain();
    res.setHeader("Content-Disposition", `attachment; filename="quadradisic-${decision.request.requestId}.json"`);
    return res.json({
      exportFormat: "guardian-quadradisic-receipt-v1",
      exportedAt: new Date().toISOString(),
      decision,
      receipt: {
        rowId: record.rowId,
        recordedAt: record.recordedAt,
        integrity: record.integrity,
      },
      offlineVerification,
      chainVerification,
      disclaimer: "Offline checks verify canonical digests, quorum, and freshness. HMAC authenticity depends on the server-held audit key and full chain verification.",
    });
  } catch (error) {
    console.error("[quadradisic-governor] export failed", error);
    return res.status(503).json({ ok: false, status: "unknown", error: "receipt export unavailable" });
  }
});

export default router;