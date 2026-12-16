/**
 * Non-production composition only. No new auth policy or native entry operation.
 * Existing authenticated administrators review exact hashes through Governance
 * Operations; the caller supplies a reference, never an approval assertion.
 */
import { Router, type RequestHandler } from "express";
import fs from "node:fs";
import { z } from "zod";
import { nc2RuntimeDigest } from "@guardian-posse/nucleus-sdk/nc2";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  appendGovernanceAction, validateGovernanceApproval, verifyGovernanceChain,
} from "../lib/governance-action.js";
import { bytesHash, hash, inputSchema, type ApprovalReader } from "../services/pcmRoundTripContract.js";
import { PcmRoundTripSandbox } from "../services/pcmRoundTripSandbox.js";
import { GovernanceStoreUnavailable, LocalAuthorityUnavailable, localPrincipal, rejectLocal } from "../services/localAccountAuthority.js";

/** Server-side canonical lookup. A broken/unsigned/incomplete audit stream fails closed. */
export async function readCanonicalRoundTripRecord(id: string, reference: string, jobDigest: string) {
  const record = await validateGovernanceApproval(id, reference, { pcmJob: jobDigest });
  if (!record || !record.integrity.keyed) return null;
  const chain = await verifyGovernanceChain();
  if (!chain.valid || chain.truncated || !chain.ids.includes(record.rowId)) return null;
  const decidedAt = Date.parse(record.envelope.decidedAt ?? "");
  if (!Number.isSafeInteger(decidedAt)) return null;
  const approval = {
    reference, jobDigest, approver: record.envelope.approvalBoundary.approver!,
    decidedAt, expiresAt: decidedAt + 60_000,
  };
  return { approval, stamp: record.envelope.context?.localApprovalAuthority };
}
export const readCanonicalRoundTripApproval: ApprovalReader = async (id, reference, jobDigest) => {
  return (await readCanonicalRoundTripRecord(id, reference, jobDigest))?.approval ?? null;
};

export function roundTripRuntimeIdentity() {
  // This deliberately supports source-run sandbox composition, not an attested
  // production bundle. Missing source files fail closed instead of using a label.
  const sources = [
    "../services/pcmRoundTripContract.ts", "../services/pcmRoundTripSandbox.ts",
    "../services/pcmRoundTripVerifier.ts", "./pcm-roundtrip-sandbox.ts",
    "../services/localAccountAuthority.ts", "../services/localApprovalReaders.ts",
    "../services/localAcceptanceRequest.ts", "../browserAcceptance.ts", "./governance-actions.ts",
  ].map(relative => bytesHash(fs.readFileSync(new URL(relative, import.meta.url))));
  return {
    sourceDigest: hash(sources), codecDigest: nc2RuntimeDigest(),
    toolchainDigest: hash({ node: process.version, v8: process.versions.v8,
      platform: process.platform, architecture: process.arch }),
  };
}

type Dependencies = {
  broker: () => PcmRoundTripSandbox;
  intake: typeof appendGovernanceAction;
  authenticate?: RequestHandler;
};
let store: PcmRoundTripSandbox | undefined;
function defaultBroker() {
  if (process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT ||
      process.env.GP_PCM_ROUNDTRIP_SANDBOX !== "1" ||
      !process.env.GP_PCM_ROUNDTRIP_DIRECTORY) throw Error("sandbox_disabled");
  return store ??= new PcmRoundTripSandbox(
    process.env.GP_PCM_ROUNDTRIP_DIRECTORY, readCanonicalRoundTripApproval, roundTripRuntimeIdentity,
  );
}
const idSchema = z.string().uuid();
const emptySchema = z.object({}).strict();

/** Dependencies are trusted server composition, not HTTP options. */
export function createPcmRoundTripRouter(deps: Dependencies) {
  const router = Router();
  router.use(deps.authenticate ?? requireAuth, requireAdmin);
  router.post("/jobs", async (req, res) => {
    const parsed = z.object({ inputBase64: inputSchema }).strict().safeParse(req.body);
    if (!parsed.success) return deps.authenticate ? rejectLocal(req, res, "request_invalid")
      : res.status(400).json({ error: "invalid_request" });
    const actor = getUserEmail(req);
    if (!actor) return res.status(401).json({ error: "verified_actor_required" });
    let pending: { core: PcmRoundTripSandbox; id: string } | undefined;
    try {
      const core = deps.broker(), { job, digest } = core.request(actor, parsed.data.inputBase64);
      pending = { core, id: job.id };
      const intake = await deps.intake({
        actionId: job.id, requestId: `pcm-host:${job.id}:request`,
        agent: "pcm-host-roundtrip-sandbox", actor,
        actionType: job.operation, target: job.target, phase: "request",
        decision: "pending", outcome: "requested", approvalRequired: true, approvalSatisfied: false,
        payloadHashes: { pcmJob: digest }, receiptIds: [job.id],
        ...(localPrincipal(req) ? { context: {
          localRequester: { schema: "gp.pcm.local-requester.v1", accountId: localPrincipal(req)!.id },
        } } : {}),
      });
      if (!intake.rowId) throw Error("approval_intake_unavailable");
      return res.status(202).json({ ...core.inspect(job.id),
        approvalSurface: "/api/governance-actions/approve", actionId: job.id });
    } catch {
      // An orphaned request must not become authorizable after failed intake.
      if (pending) { try { pending.core.revoke(pending.id); } catch { /* still fail closed */ } }
      if (deps.authenticate) return rejectLocal(req, res, "governance_store_unavailable");
      return res.status(503).json({ error: "request_not_admitted", productionReady: false });
    }
  });
  router.get("/jobs/:id", (req, res) => {
    if (!idSchema.safeParse(req.params.id).success) return deps.authenticate
      ? rejectLocal(req, res, "request_invalid") : res.status(400).json({ error: "invalid_job" });
    try {
      const result = deps.broker().inspect(String(req.params.id));
      return result ? res.json(result) : deps.authenticate ? rejectLocal(req, res, "resource_unavailable")
        : res.status(404).json({ error: "not_found" });
    } catch { return deps.authenticate ? rejectLocal(req, res, "governance_store_unavailable")
      : res.status(503).json({ error: "sandbox_unavailable" }); }
  });
  router.post("/jobs/:id/authorize", async (req, res) => {
    const parsed = z.object({ approvalReference: z.string().min(1).max(200) }).strict().safeParse(req.body);
    if (!idSchema.safeParse(req.params.id).success || !parsed.success)
      return deps.authenticate ? rejectLocal(req, res, "request_invalid")
        : res.status(400).json({ error: "invalid_approval_request" });
    try {
      return res.json(await deps.broker().authorize(String(req.params.id), parsed.data.approvalReference));
    } catch (error) {
      if (deps.authenticate) return rejectLocal(req, res, error instanceof LocalAuthorityUnavailable
        ? "local_authority_unavailable" : error instanceof GovernanceStoreUnavailable
        ? "governance_store_unavailable" : "approval_not_usable");
      return res.status(403).json({ error: "approval_not_usable", productionReady: false });
    }
  });
  router.post("/jobs/:id/run", async (req, res) => {
    if (!idSchema.safeParse(req.params.id).success || !emptySchema.safeParse(req.body).success)
      return deps.authenticate ? rejectLocal(req, res, "request_invalid")
        : res.status(400).json({ error: "invalid_request" });
    try { return res.json(await deps.broker().run(String(req.params.id))); }
    catch (error) {
      if (deps.authenticate) return rejectLocal(req, res, error instanceof LocalAuthorityUnavailable
        ? "local_authority_unavailable" : error instanceof GovernanceStoreUnavailable
        ? "governance_store_unavailable" : "admission_not_usable");
      return res.status(409).json({ error: "not_executed_or_outcome_unknown", productionReady: false,
      next: "Inspect the job state. Never retry SPENT/UNKNOWN; a new job requires new approval." }); }
  });
  router.post("/jobs/:id/revoke", (req, res) => {
    if (!idSchema.safeParse(req.params.id).success || !emptySchema.safeParse(req.body).success)
      return deps.authenticate ? rejectLocal(req, res, "request_invalid")
        : res.status(400).json({ error: "invalid_request" });
    try { return res.json({ status: deps.broker().revoke(String(req.params.id)) }); }
    catch { return deps.authenticate ? rejectLocal(req, res, "governance_store_unavailable")
      : res.status(503).json({ error: "sandbox_unavailable" }); }
  });
  router.post("/jobs/:id/publish-evidence", async (req, res) => {
    if (!idSchema.safeParse(req.params.id).success || !emptySchema.safeParse(req.body).success)
      return deps.authenticate ? rejectLocal(req, res, "request_invalid")
        : res.status(400).json({ error: "invalid_request" });
    let publicationAttempted = false;
    try {
      // Revalidates retained evidence only. This path can never call run().
      const evidence = await deps.broker().verifiedEvidence(String(req.params.id));
      const requestId = `pcm-host:${evidence.job.id}:evidence`;
      publicationAttempted = true;
      const result = await deps.intake({
        actionId: evidence.job.id, requestId,
        agent: "pcm-host-roundtrip-sandbox", actor: getUserEmail(req)!,
        actionType: evidence.job.operation, target: evidence.job.target,
        phase: "evidence", decision: "allowed", outcome: "executed",
        approvalRequired: true, approvalSatisfied: true,
        approver: evidence.approver,
        // The canonical authorization remains the approver source of truth.
        replayReferences: [evidence.approvalReference],
        payloadHashes: { pcmJob: evidence.jobDigest },
        evidenceHashes: [evidence.receiptDigest, evidence.admissionDigest, evidence.approvalDigest],
        receiptIds: [evidence.job.id, evidence.receiptDigest],
        context: { classification: evidence.classification, productionReady: false,
          nativeRtosDispatch: false, kernelChecked: false, generatedCodebookCrta: false,
          independentReceiptAuthentication: false },
      });
      if (!result.rowId || result.envelope?.actionId !== evidence.job.id ||
          result.envelope.phase !== "evidence" || result.envelope.requestId !== requestId ||
          result.envelope.payloadHashes.pcmJob !== evidence.jobDigest ||
          !result.envelope.evidenceHashes.includes(evidence.receiptDigest))
        return deps.authenticate ? rejectLocal(req, res, "evidence_publication_unconfirmed")
          : res.status(503).json({ error: "publication_unconfirmed",
        executionRetryAllowed: false, next: "Inspect canonical evidence history; never rerun the job." });
      return res.json({ canonicalReceiptId: result.rowId, reference: requestId,
        receiptDigest: evidence.receiptDigest, replayed: result.replayed,
        productionReady: false, executionRetryAllowed: false });
    } catch (error) {
      if (deps.authenticate) return rejectLocal(req, res, publicationAttempted
        ? "evidence_publication_unconfirmed" : error instanceof GovernanceStoreUnavailable
        ? "governance_store_unavailable" : "evidence_not_verifiable");
      return res.status(409).json({ error: "verified_evidence_not_publishable", executionRetryAllowed: false });
    }
  });
  return router;
}
export default createPcmRoundTripRouter({ broker: defaultBroker, intake: appendGovernanceAction });
