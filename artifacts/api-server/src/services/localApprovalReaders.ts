/** Purpose separation: current eligibility for execution, immutable binding for history. */
import {
  authorityStamp, currentApprover, localPrincipal, stampApproval, LocalApprovalDenied,
  GovernanceStoreUnavailable, type AccountReader,
} from "./localAccountAuthority.js";
import { type ApprovalReader, type VerifiedApproval } from "./pcmRoundTripContract.js";
import type { GovernanceActionRecord } from "../lib/governance-action.js";
import type { Request } from "express";
import type { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";

export type CanonicalLocalApproval = {
  approval: VerifiedApproval;
  stamp: unknown;
};
export function createLocalApprovalReaders(
  resolve: (id: string, reference: string, jobDigest: string) => Promise<CanonicalLocalApproval | null>,
  accounts: AccountReader,
) {
  const historical: ApprovalReader = async (id, reference, jobDigest) => {
    let record: CanonicalLocalApproval | null;
    try { record = await resolve(id, reference, jobDigest); }
    catch { throw new GovernanceStoreUnavailable(); }
    if (!record) return null;
    const parsed = authorityStamp.safeParse(record.stamp);
    if (!parsed.success) return null;
    const stamp = parsed.data;
    if (stamp.jobId !== id || stamp.jobDigest !== jobDigest || stamp.reference !== reference ||
        record.approval.reference !== reference || record.approval.jobDigest !== jobDigest ||
        stamp.approverEmail !== record.approval.approver) return null;
    return { ...record.approval, localAuthority: stamp };
  };
  const live: ApprovalReader = async (id, reference, jobDigest) => {
    const approval = await historical(id, reference, jobDigest);
    if (!approval?.localAuthority || !await currentApprover(accounts, approval.localAuthority)) return null;
    return approval;
  };
  return { live, historical };
}
export function createLocalApprovalContext(
  inspect: (id: string) => ReturnType<PcmRoundTripSandbox["inspect"]>,
) {
  return async (req: Request, pending: GovernanceActionRecord, reference: string) => {
    const snapshot = inspect(pending.envelope.actionId);
    const requester = pending.envelope.context?.localRequester as Record<string, unknown> | undefined;
    if (!localPrincipal(req) || !snapshot || snapshot.state !== "REQUESTED" ||
        !snapshot.localIntegrity || pending.envelope.actionType !== snapshot.job.operation ||
        pending.envelope.target !== snapshot.job.target ||
        pending.envelope.payloadHashes.pcmJob !== snapshot.digest ||
        requester?.schema !== "gp.pcm.local-requester.v1" ||
        typeof requester.accountId !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requester.accountId))
      throw new LocalApprovalDenied();
    return { localApprovalAuthority: stampApproval(req, snapshot.job.id, snapshot.digest, reference) };
  };
}
