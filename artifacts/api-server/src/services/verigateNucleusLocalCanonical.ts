/**
 * Local-only canonical adapter, distinct from the enrolled transfer reader.
 * No database connection on import; exact returned rows must be authenticated.
 */
import { hash, type RoundTripJob } from "./pcmRoundTripContract.js";
import { authorityStamp } from "./localAccountAuthority.js";
import type { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import type { ExpectedEvidence, EvidenceReader } from "./verigateNucleusContract.js";
export type CanonicalRecord = {
  rowId: number; integrity: { keyed: boolean; valid: boolean | null; mac: string | null };
  envelope: {
    actionId: string; requestId: string; phase: string; decision: string; outcome: string;
    actionType: string; target: string; decidedAt: string | null;
    approvalBoundary: { required: boolean; satisfied: boolean; approver: string | null };
    payloadHashes: Record<string, string>; evidenceHashes: string[]; replayReferences: string[];
    receiptIds: string[]; context?: Record<string, unknown>;
  };
};
export type CanonicalBindings = {
  validateGovernanceApproval: (id: string, reference: string, hashes: Record<string, string>) => Promise<CanonicalRecord | null>;
  findAuthenticatedGovernanceActionByRequestId: (reference: string) => Promise<CanonicalRecord | null>;
  verifyGovernanceChain: () => Promise<{
    valid: boolean; truncated: boolean; ids: Array<number | string>;
  }>;
};
export type CanonicalExpected = ExpectedEvidence & {
  canonical: {
    approvalRowId: number; resultRowId: number; resultMac: string;
    approvalReference: string; resultReference: string;
  };
};
export function createCanonicalNucleusReader(
  scope: { workspace: string; source: string },
  broker: Pick<PcmRoundTripSandbox, "verifiedTransferEvidence">,
  canonical: CanonicalBindings,
) {
  return async (workspace: string, source: string, id: string): Promise<CanonicalExpected | null> => {
    if (workspace !== scope.workspace || source !== scope.source) return null;
    const evidence = await broker.verifiedTransferEvidence(id);
    const job: RoundTripJob = evidence.job;
    if (job.id !== id) return null;
    const jobDigest = hash(job), approvalDigest = hash(evidence.approval);
    const receiptDigest = hash(evidence.receipt);
    const [eligible, approval, terminal] = await Promise.all([
      canonical.validateGovernanceApproval(id, evidence.approval.reference, { pcmJob: jobDigest }),
      canonical.findAuthenticatedGovernanceActionByRequestId(evidence.approval.reference),
      canonical.findAuthenticatedGovernanceActionByRequestId(`pcm-host:${id}:evidence`),
    ]);
    // Eligibility and exact-row authentication must refer to the same record.
    if (!eligible || !approval || !terminal || eligible.rowId !== approval.rowId ||
        hash(eligible.envelope) !== hash(approval.envelope) ||
        !approval.integrity.keyed || approval.integrity.valid !== true ||
        !terminal.integrity.keyed || terminal.integrity.valid !== true)
      return null;
    const stamp = authorityStamp.safeParse(approval.envelope.context?.localApprovalAuthority);
    if (!stamp.success || !evidence.approval.localAuthority ||
        hash(stamp.data) !== hash(evidence.approval.localAuthority) ||
        stamp.data.jobId !== id || stamp.data.jobDigest !== jobDigest ||
        stamp.data.reference !== evidence.approval.reference ||
        stamp.data.approverEmail !== evidence.approval.approver)
      return null;
    const a = approval.envelope, t = terminal.envelope;
    const decidedAt = Date.parse(a.decidedAt ?? "");
    if (a.actionId !== id || a.requestId !== evidence.approval.reference ||
        a.phase !== "authorization" || a.decision !== "allowed" || a.outcome !== "allowed" ||
        !a.approvalBoundary.required || !a.approvalBoundary.satisfied ||
        a.payloadHashes.pcmJob !== jobDigest ||
        a.approvalBoundary.approver !== evidence.approval.approver ||
        decidedAt !== evidence.approval.decidedAt ||
        evidence.approval.expiresAt !== decidedAt + 60_000 ||
        t.actionId !== id || t.phase !== "evidence" ||
        t.requestId !== `pcm-host:${id}:evidence` ||
        t.actionType !== job.operation || t.target !== job.target ||
        t.outcome !== "executed" || t.decision !== "allowed" ||
        !t.approvalBoundary.required || !t.approvalBoundary.satisfied ||
        t.approvalBoundary.approver !== evidence.approval.approver ||
        t.payloadHashes.pcmJob !== jobDigest ||
        !t.replayReferences.includes(evidence.approval.reference) ||
        ![receiptDigest, evidence.admissionDigest, approvalDigest].every(d => t.evidenceHashes.includes(d)) ||
        !t.receiptIds.includes(id) || !t.receiptIds.includes(receiptDigest))
      return null;
    const chain = await canonical.verifyGovernanceChain();
    if (!chain.valid || chain.truncated || !terminal.integrity.mac ||
        !/^[a-f0-9]{64}$/.test(terminal.integrity.mac) ||
        !chain.ids.includes(approval.rowId) || !chain.ids.includes(terminal.rowId))
      return null;
    return {
      job, approval: evidence.approval, admissionDigest: evidence.admissionDigest, receiptDigest,
      canonical: { approvalRowId: approval.rowId, resultRowId: terminal.rowId,
        resultMac: terminal.integrity.mac, approvalReference: evidence.approval.reference,
        resultReference: t.requestId },
    };
  };
}
export async function bindCanonicalNucleusReader(
  scope: { workspace: string; source: string }, broker: PcmRoundTripSandbox,
): Promise<ReturnType<typeof createCanonicalNucleusReader>> {
  const modulePath = new URL("../lib/governance-action.js", import.meta.url).href;
  const canonical: CanonicalBindings = await import(modulePath);
  return createCanonicalNucleusReader(scope, broker, canonical);
}
export const asEvidenceReader = (reader: ReturnType<typeof createCanonicalNucleusReader>): EvidenceReader => reader;
