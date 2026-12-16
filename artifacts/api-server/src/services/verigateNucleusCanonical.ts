/** Independent historical lookup. No caller evidence or execution method is accepted. */
import { z } from "zod";
import { hash, jobSchema, approvalSchema } from "./pcmRoundTripContract.js";
import type { ExpectedEvidence } from "./verigateNucleusContract.js";
import type { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import type { GovernanceActionRecord } from "../lib/governance-action.js";
import { NucleusEnrollment } from "./verigateNucleusEnrollment.js";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const authorityEvidenceSchema = z.object({
  job: jobSchema, approval: approvalSchema, admissionDigest: digest, receiptDigest: digest,
  transfer: z.object({
    actionId: z.string().uuid(), approvalReference: z.string().min(1).max(200),
    approvedBy: z.string().min(1).max(160), evidenceDigest: digest, scopeDigest: digest,
  }).strict().nullable(),
}).strict();
export type AuthorityEvidence = z.infer<typeof authorityEvidenceSchema>;
export function transferScope(enrollment: NucleusEnrollment) {
  const { owner, workspace, source, receiver, receiverEndpoint } = enrollment.body;
  return { owner, workspace, source, receiver, receiverEndpoint };
}
export function transferActionId(jobId: string, scopeDigest: string, evidenceDigest: string) {
  const hex = hash({ domain: "gp.verigate.nc2-host.transfer.v1", jobId, scopeDigest, evidenceDigest });
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
type Dependencies = {
  // Expose read-only capabilities only. No run/authorize/request methods.
  broker: Pick<PcmRoundTripSandbox, "verifiedTransferEvidence">;
  historical: (id: string, reference: string, jobDigest: string) =>
    Promise<{ approval: ExpectedEvidence["approval"] } | null>;
  record: (reference: string) => Promise<GovernanceActionRecord | null>;
  chain: () => Promise<{ valid: boolean; truncated: boolean; ids: (number | string)[] }>;
  enrollment: NucleusEnrollment;
};
function keyed(record: GovernanceActionRecord | null, ids: (number | string)[]): record is GovernanceActionRecord {
  return !!record?.integrity.keyed && record.integrity.valid === true && ids.includes(record.rowId);
}
export function createCanonicalNucleusReader(deps: Dependencies) {
  return async (workspace: string, source: string, jobId: string): Promise<AuthorityEvidence> => {
    const trust = deps.enrollment;
    trust.assertScope(trust.body.owner, workspace, source);
    z.string().uuid().parse(jobId);
    const retained = await deps.broker.verifiedTransferEvidence(jobId);
    if (retained.job.actor !== trust.body.requester) throw Error("job_owner_not_enrolled");
    const jobDigest = hash(retained.job);
    const historical = await deps.historical(jobId, retained.approval.reference, jobDigest);
    if (!historical || hash(historical.approval) !== hash(retained.approval))
      throw Error("canonical_human_approval_unavailable");
    const chain = await deps.chain();
    if (!chain.valid || chain.truncated) throw Error("canonical_chain_unavailable");
    const request = await deps.record(`pcm-host:${jobId}:request`);
    if (!keyed(request, chain.ids) || request.envelope.actionId !== jobId ||
        request.envelope.phase !== "request" || request.envelope.actor !== trust.body.requester ||
        request.envelope.payloadHashes.pcmJob !== jobDigest)
      throw Error("canonical_request_owner_unavailable");
    const authorization = await deps.record(retained.approval.reference);
    if (!keyed(authorization, chain.ids) ||
        authorization.envelope.actionId !== jobId || authorization.envelope.phase !== "authorization" ||
        authorization.envelope.decision !== "allowed" || authorization.envelope.outcome !== "allowed" ||
        !authorization.envelope.approvalBoundary.required || !authorization.envelope.approvalBoundary.satisfied ||
        authorization.envelope.approvalBoundary.approver !== retained.approval.approver ||
        authorization.envelope.payloadHashes.pcmJob !== jobDigest)
      throw Error("canonical_human_approval_unavailable");
    const publication = await deps.record(`pcm-host:${jobId}:evidence`);
    const receiptDigest = hash(retained.receipt), approvalDigest = hash(retained.approval);
    if (!keyed(publication, chain.ids) || publication.envelope.actionId !== jobId ||
        publication.envelope.phase !== "evidence" || publication.envelope.outcome !== "executed" ||
        publication.envelope.decision !== "allowed" || publication.envelope.payloadHashes.pcmJob !== jobDigest ||
        !publication.envelope.replayReferences.includes(retained.approval.reference) ||
        ![receiptDigest, retained.admissionDigest, approvalDigest].every(d => publication.envelope.evidenceHashes.includes(d)))
      throw Error("canonical_admission_result_unavailable");
    const evidenceDigest = hash(retained), scopeDigest = hash(transferScope(trust));
    const actionId = transferActionId(jobId, scopeDigest, evidenceDigest);
    const transfer = await deps.record(`operator-approval:${actionId}`);
    const t = transfer?.envelope;
    const approved = keyed(transfer, chain.ids) && t?.actionId === actionId &&
      t.actionType === "verigate.nc2-host.transfer" && t.target === trust.body.receiverEndpoint &&
      t.phase === "authorization" && t.decision === "allowed" && t.outcome === "allowed" &&
      t.approvalBoundary.required && t.approvalBoundary.satisfied && !!t.approvalBoundary.approver &&
      t.payloadHashes.pcmJob === jobDigest && t.payloadHashes.transferEvidence === evidenceDigest &&
      t.payloadHashes.transferScope === scopeDigest;
    return authorityEvidenceSchema.parse({
      job: retained.job, approval: historical.approval, admissionDigest: retained.admissionDigest,
      receiptDigest, transfer: approved ? {
        actionId, approvalReference: t!.requestId, approvedBy: t!.approvalBoundary.approver,
        evidenceDigest, scopeDigest,
      } : null,
    });
  };
}

/** Real canonical adapter. Importing this module never starts or dispatches a broker. */
export async function canonicalNucleusReader(
  broker: Dependencies["broker"], enrollment: NucleusEnrollment,
  historical: Dependencies["historical"],
) {
  const governance = await import("../lib/governance-action.js");
  return createCanonicalNucleusReader({
    broker, enrollment, historical,
    record: governance.findAuthenticatedGovernanceActionByRequestId, chain: governance.verifyGovernanceChain,
  });
}
