/** Unit fixtures, not live PostgreSQL or human-approval evidence. */
import { describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { hash, jobSchema, type VerifiedApproval } from "./pcmRoundTripContract.js";
import { authorityStamp } from "./localAccountAuthority.js";
import {
  createCanonicalNucleusReader, type CanonicalBindings, type CanonicalRecord,
} from "./verigateNucleusLocalCanonical.js";

function fixture() {
  const now = Date.now(), id = randomUUID();
  const job = jobSchema.parse({
    schema: "gp.pcm.host-roundtrip.job.v1", id, actor: "unit-reviewer@example.invalid",
    target: "sandbox-in-process-nc2", operation: "nucleus.nc2.host-roundtrip",
    parameters: { profile: "nc2-lz77-v2-binary" }, inputDigest: hash("input"), inputBytes: 20,
    identity: { sourceDigest: hash("source"), codecDigest: hash("codec"), toolchainDigest: hash("tool") },
    policyVersion: "gp.pcm.host-roundtrip.policy.v1", requestedAt: now - 1000, expiresAt: now + 299_000,
    limits: { inputBytes: 4096, dispatches: 1 },
  });
  const stamp = authorityStamp.parse({
    schema: "gp.pcm.local-approval-stamp.v1", scope: "sandbox-pcm-host-review",
    approverId: randomUUID(), approverEmail: "unit-reviewer@example.invalid",
    approverName: "Unit Reviewer", approverRole: "admin", jobId: id, jobDigest: hash(job),
    reference: `review:${id}`, policyVersion: job.policyVersion,
  });
  const approval: VerifiedApproval = {
    reference: stamp.reference, approver: stamp.approverEmail, jobDigest: hash(job),
    decidedAt: now, expiresAt: now + 60_000, localAuthority: stamp,
  };
  const evidence = { job, approval, admissionDigest: hash("admission"), receipt: { unitFixture: true } };
  const record = (rowId: number, phase: string): CanonicalRecord => ({
    rowId, integrity: { keyed: true, valid: true, mac: hash(`unit-record:${rowId}`) }, envelope: {
      actionId: id, requestId: phase === "authorization" ? approval.reference : `pcm-host:${id}:evidence`,
      actionType: job.operation, target: job.target, phase,
      decision: "allowed", outcome: phase === "authorization" ? "allowed" : "executed",
      decidedAt: new Date(now).toISOString(),
      approvalBoundary: { required: true, satisfied: true, approver: approval.approver },
      payloadHashes: { pcmJob: hash(job) }, evidenceHashes: [hash(evidence.receipt), hash(approval), evidence.admissionDigest],
      replayReferences: [approval.reference], receiptIds: [id, hash(evidence.receipt)],
      context: { localApprovalAuthority: stamp },
    },
  });
  const authorization = record(11, "authorization"), terminal = record(12, "evidence");
  const chain = { valid: true, truncated: false, ids: [11, 12] };
  const bindings = {
    validateGovernanceApproval: vi.fn(async () => authorization),
    findAuthenticatedGovernanceActionByRequestId: vi.fn(async (reference: string) =>
      reference === approval.reference ? authorization
        : reference === `pcm-host:${id}:evidence` ? terminal : null),
    verifyGovernanceChain: vi.fn(async () => chain),
  } satisfies CanonicalBindings;
  const broker = { verifiedTransferEvidence: vi.fn(async () => evidence as any) };
  const read = createCanonicalNucleusReader({ workspace: "unit-workspace", source: "unit-source" }, broker, bindings);
  return { read, id, job, evidence, authorization, terminal, chain, broker, bindings };
}
describe("canonical approval and committed-result reader, unit contract only", () => {
  it("requires exact local-account authority and canonical terminal receipt", async () => {
    const f = fixture(), result = await f.read("unit-workspace", "unit-source", f.id);
    expect(result).toMatchObject({ receiptDigest: hash(f.evidence.receipt),
      canonical: { approvalRowId: 11, resultRowId: 12 } });
    expect(JSON.stringify(result)).not.toContain("encodedBase64");
    expect(f.bindings.validateGovernanceApproval).toHaveBeenCalledWith(f.id, f.evidence.approval.reference,
      { pcmJob: hash(f.job) });
  });
  it("rejects wrong owner scope before reading private records", async () => {
    const f = fixture();
    expect(await f.read("other", "unit-source", f.id)).toBeNull();
    expect(await f.read("unit-workspace", "other", f.id)).toBeNull();
    expect(f.broker.verifiedTransferEvidence).not.toHaveBeenCalled();
  });
  it("rejects absent/mismatched approval identity, unsigned records and unapproved outcomes", async () => {
    for (const mutation of [
      (f: ReturnType<typeof fixture>) => { f.authorization.envelope.context = {}; },
      (f: ReturnType<typeof fixture>) => { f.authorization.envelope.approvalBoundary.approver = "forged"; },
      (f: ReturnType<typeof fixture>) => { f.authorization.envelope.payloadHashes.pcmJob = hash("wrong"); },
      (f: ReturnType<typeof fixture>) => { f.authorization.integrity.keyed = false; },
      (f: ReturnType<typeof fixture>) => { f.authorization.envelope.decision = "denied"; },
    ]) {
      const f = fixture(); mutation(f);
      expect(await f.read("unit-workspace", "unit-source", f.id)).toBeNull();
    }
  });
  it("rejects incomplete terminal admission/result/approval bindings and false execution labels", async () => {
    for (const mutation of [
      (f: ReturnType<typeof fixture>) => { f.terminal.envelope.evidenceHashes = []; },
      (f: ReturnType<typeof fixture>) => { f.terminal.envelope.replayReferences = []; },
      (f: ReturnType<typeof fixture>) => { f.terminal.envelope.receiptIds = [f.id]; },
      (f: ReturnType<typeof fixture>) => { f.terminal.envelope.target = "another-target"; },
      (f: ReturnType<typeof fixture>) => { f.terminal.envelope.outcome = "requested"; },
      (f: ReturnType<typeof fixture>) => { f.terminal.integrity.keyed = false; },
    ]) {
      const f = fixture(); mutation(f);
      expect(await f.read("unit-workspace", "unit-source", f.id)).toBeNull();
    }
  });
  it("rejects broken/truncated chains and rows absent from the verified stream", async () => {
    for (const mutation of [
      (f: ReturnType<typeof fixture>) => { f.chain.valid = false; },
      (f: ReturnType<typeof fixture>) => { f.chain.truncated = true; },
      (f: ReturnType<typeof fixture>) => { f.chain.ids = [11]; },
      (f: ReturnType<typeof fixture>) => { f.terminal.integrity.mac = ""; },
    ]) {
      const f = fixture(); mutation(f);
      expect(await f.read("unit-workspace", "unit-source", f.id)).toBeNull();
    }
  });
  it("propagates canonical-store failure instead of manufacturing a passing response", async () => {
    const f = fixture();
    f.bindings.verifyGovernanceChain.mockRejectedValueOnce(Error("store unavailable"));
    await expect(f.read("unit-workspace", "unit-source", f.id)).rejects.toThrow("store unavailable");
  });
  it("rejects unauthenticated rows even when the full chain reports their IDs", async () => {
    for (const role of ["authorization", "terminal"] as const) {
      const f = fixture(); f[role].integrity.valid = false;
      expect(await f.read("unit-workspace", "unit-source", f.id)).toBeNull();
    }
  });
  it("rejects a different authenticated approval from the eligibility lookup", async () => {
    const f = fixture();
    f.bindings.findAuthenticatedGovernanceActionByRequestId.mockResolvedValueOnce({
      ...f.authorization, rowId: 99,
    });
    expect(await f.read("unit-workspace", "unit-source", f.id)).toBeNull();
  });
});
