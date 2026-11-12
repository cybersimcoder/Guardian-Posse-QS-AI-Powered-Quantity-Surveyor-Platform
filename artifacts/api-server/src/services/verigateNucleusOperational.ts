/** Opt-in enrolled composition. No listener, default activation or execution path. */
import { z } from "zod";
import { hash } from "./pcmRoundTripContract.js";
import {
  envelopeSchema, transferSchema, type Signer, type DeliveryEnvelope,
} from "./verigateNucleusContract.js";
import { NucleusVeriGateOutbox, VeriGateNucleusReceiver, type RetainedAcceptance } from "./verigateNucleusExchange.js";
import { NucleusEnrollment, assertRetainedNucleusEnrollment } from "./verigateNucleusEnrollment.js";
import { createRpcClient, createRpcEndpoint } from "./verigateNucleusWire.js";
import {
  authorityEvidenceSchema, transferActionId, transferScope,
  type AuthorityEvidence,
} from "./verigateNucleusCanonical.js";
import type { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import type { appendGovernanceAction } from "../lib/governance-action.js";

type Rpc = ReturnType<typeof createRpcClient>;
const jobRequest = z.object({ jobId: z.string().uuid() }).strict();
function authorizedEvidence(
  value: unknown, evidence: DeliveryEnvelope["body"]["evidence"], trust: NucleusEnrollment,
) {
  const expected = authorityEvidenceSchema.parse(value);
  if (evidence.job.actor !== trust.body.requester || hash(expected.job) !== hash(evidence.job) ||
      hash(expected.approval) !== hash(evidence.approval) ||
      expected.admissionDigest !== evidence.admissionDigest ||
      expected.receiptDigest !== hash(evidence.receipt))
    throw Error("independent_canonical_binding_unavailable");
  const scopeDigest = hash(transferScope(trust));
  if (!expected.transfer || expected.transfer.scopeDigest !== scopeDigest ||
      expected.transfer.evidenceDigest !== hash(evidence) ||
      expected.transfer.actionId !== transferActionId(evidence.job.id, scopeDigest, hash(evidence)))
    throw Error("explicit_reconstructible_transfer_approval_required");
  return expected;
}
function sourceTrust(trust: NucleusEnrollment, keyId: string) {
  return {
    workspace: trust.body.workspace, source: trust.body.source, keyId,
    publicKey: trust.key("source", keyId, Date.now()),
    keyHistory: (id: string, at: number) => trust.key("source", id, at),
  };
}
export function createEnrolledNucleusSource(options: {
  directory: string; enrollment: NucleusEnrollment; signer: Signer;
  receiverKeyId: string;
}) {
  const { enrollment: trust, signer } = options;
  assertRetainedNucleusEnrollment(trust);
  trust.assertSigner("source", signer);
  const authority = createRpcClient({ enrollment: trust, caller: "source", signer, role: "authority" });
  const receiver = createRpcClient({ enrollment: trust, caller: "source", signer, role: "receiver" });
  return composeEnrolledSource(options, authority, receiver);
}
/** Injectable RPCs are trusted composition capabilities, never HTTP request fields. */
export function composeEnrolledSource(options: {
  directory: string; enrollment: NucleusEnrollment; signer: Signer; receiverKeyId: string;
}, authority: Rpc, receiver: Rpc) {
  const { enrollment: trust, signer } = options;
  trust.assertSigner("source", signer);
  const outbox = new NucleusVeriGateOutbox(options.directory, sourceTrust(trust, signer.id), signer, {
    receiver: trust.body.receiver, keyId: options.receiverKeyId,
    publicKey: trust.key("receiver", options.receiverKeyId, Date.now()),
    keyHistory: (id, at) => trust.key("receiver", id, at),
  });
  const check = async (evidence: DeliveryEnvelope["body"]["evidence"], signal?: AbortSignal) =>
    authorizedEvidence(await authority("expected", { jobId: evidence.job.id }, signal), evidence, trust);
  return {
    close: () => outbox.close(),
    retained: (jobId: string) => outbox.retained(jobId),
    async enqueue(value: unknown) {
      const evidence = transferSchema.parse(value);
      // Only job ID (not encoded bytes) reaches authority before custody approval.
      await check(evidence);
      return outbox.enqueue(evidence);
    },
    async deliver(value: unknown) {
      const envelope = envelopeSchema.parse(value);
      trust.assertScope(trust.body.owner, envelope.body.workspace, envelope.body.source);
      // Even retries need current caller credentials; old payload signatures use historical keys.
      trust.assertSigner("source", signer);
      return outbox.deliver(envelope, async (e, signal) => {
        await check(e.body.evidence, signal);
        return receiver("accept", e, signal);
      }, async (e, signal) => {
        await check(e.body.evidence, signal);
        return await receiver("readback", e, signal) as RetainedAcceptance | null;
      });
    },
  };
}
export function createEnrolledNucleusReceiver(options: {
  directory: string; enrollment: NucleusEnrollment; signer: Signer;
  sourceKeyId: string;
}) {
  const { enrollment: trust, signer } = options;
  assertRetainedNucleusEnrollment(trust);
  const authority = createRpcClient({ enrollment: trust, caller: "receiver", signer, role: "authority" });
  return composeEnrolledReceiver(options, authority);
}
export function composeEnrolledReceiver(options: {
  directory: string; enrollment: NucleusEnrollment; signer: Signer; sourceKeyId: string;
}, authority: Rpc) {
  const { enrollment: trust, signer } = options;
  trust.assertSigner("receiver", signer);
  // The receiver's reader is remote, separately pinned authority, not sender evidence.
  const expected = async (workspace: string, source: string, id: string) => {
    trust.assertScope(trust.body.owner, workspace, source);
    return authorityEvidenceSchema.parse(await authority("expected", { jobId: id }));
  };
  const receiver = new VeriGateNucleusReceiver(
    options.directory, sourceTrust(trust, options.sourceKeyId), trust.body.receiver,
    signer, trust.key("receiver", signer.id, Date.now()), expected,
    (id, at) => trust.key("receiver", id, at),
  );
  const endpoint = createRpcEndpoint({
    enrollment: trust, role: "receiver", signer,
    handle: async (operation, payload) => {
      const envelope = envelopeSchema.parse(payload);
      trust.assertScope(trust.body.owner, envelope.body.workspace, envelope.body.source);
      authorizedEvidence(await expected(envelope.body.workspace, envelope.body.source, envelope.body.evidence.job.id),
        envelope.body.evidence, trust);
      return operation === "accept" ? receiver.accept(envelope) : receiver.readback(envelope);
    },
  });
  return { endpoint, close: () => receiver.close() };
}
export function createCanonicalAuthorityEndpoint(options: {
  enrollment: NucleusEnrollment; signer: Signer;
  reader: (workspace: string, source: string, jobId: string) => Promise<AuthorityEvidence>;
}) {
  assertRetainedNucleusEnrollment(options.enrollment);
  return createRpcEndpoint({
    ...options, role: "authority",
    handle: async (_operation, payload) => {
      const { jobId } = jobRequest.parse(payload), { workspace, source } = options.enrollment.body;
      return authorityEvidenceSchema.parse(await options.reader(workspace, source, jobId));
    },
  });
}

/** Call from the existing authenticated admin composition with verified actor.
 * Creates a PENDING review only. The normal governance approval UI must decide it.
 */
export async function requestCanonicalTransferReview(options: {
  jobId: string; actor: string; enrollment: NucleusEnrollment;
  broker: Pick<PcmRoundTripSandbox, "verifiedTransferEvidence">;
  intake: typeof appendGovernanceAction;
}) {
  const { enrollment: trust, actor } = options;
  if (actor !== trust.body.requester) throw Error("transfer_request_owner_denied");
  const evidence = await options.broker.verifiedTransferEvidence(options.jobId);
  if (evidence.job.actor !== actor) throw Error("transfer_request_job_owner_denied");
  const scope = transferScope(trust), scopeDigest = hash(scope), evidenceDigest = hash(evidence);
  const actionId = transferActionId(evidence.job.id, scopeDigest, evidenceDigest);
  const pending = await options.intake({
    actionId, requestId: `verigate-host:${actionId}:request`, agent: "verigate-nc2-host",
    actor, actionType: "verigate.nc2-host.transfer", target: trust.body.receiverEndpoint,
    phase: "request", decision: "pending", outcome: "requested",
    approvalRequired: true, approvalSatisfied: false,
    payloadHashes: { pcmJob: hash(evidence.job), transferEvidence: evidenceDigest, transferScope: scopeDigest },
    context: { ...scope, reconstructibleArtifactTransfer: true, productionReady: false },
    receiptIds: [evidence.job.id],
  });
  if (!pending.rowId) throw Error("transfer_review_not_retained");
  return { actionId, approvalReference: `operator-approval:${actionId}`, scope, evidenceDigest,
    approved: false, productionReady: false };
}
