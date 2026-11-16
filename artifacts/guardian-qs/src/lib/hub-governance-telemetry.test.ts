import { createHash, webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalGovernance, hubHealthSchema, parseGovernanceEvidence, summarizeGovernance, verifyGovernanceChain } from "./hub-governance-telemetry";

const now = Date.parse("2026-10-04T12:00:00Z");
const digest = "a".repeat(64);
function exportFixture() {
  const preimage = {
    projectId: 7, sequence: 1, eventType: "execution", outcome: "executed",
    proposalId: "owned-evaluation", agentId: "owned-agent", toolId: "evidence.record",
    action: "record", payloadHash: digest, policyVersion: 1, policyDigest: digest,
    actor: "test:operator", detail: { adapter: "bounded-local", effect: "recorded" },
    predecessorHash: "0".repeat(64),
  };
  const receiptHash = createHash("sha256").update(canonicalGovernance(preimage)).digest("hex");
  return {
    exportFormat: "guardian-governor-v1", projectId: 7,
    proposals: [{
      projectId: 7, proposalId: preimage.proposalId, agentId: preimage.agentId,
      toolId: preimage.toolId, action: "record", payloadHash: digest, policyDigest: digest, policyVersion: 1,
      approvalRequired: true, state: "executed", executionReceiptHash: receiptHash,
      leaseExpiresAt: "2026-10-04T12:01:00Z", createdAt: "2026-10-04T11:59:00Z",
    }], approvals: [],
    receipts: [{ ...preimage, id: 1, receiptHash, createdAt: "2026-10-04T11:59:45Z" }],
    chainHead: receiptHash, disclaimer: "Unkeyed hash chain; no certification.",
  };
}

describe("Hub governance telemetry evidence boundaries", () => {
  beforeEach(() => vi.stubGlobal("crypto", webcrypto));
  afterEach(() => vi.unstubAllGlobals());
  it("verifies exact public hash preimages without claiming signatures or host enforcement", async () => {
    const result = await verifyGovernanceChain(parseGovernanceEvidence(exportFixture(), 7));
    expect(result.status).toBe("consistent");
    expect(result.reason).toMatch(/not independently verified/);
  });
  it("rejects another project, including rows hidden in the right export envelope", () => {
    expect(() => parseGovernanceEvidence(exportFixture(), 8)).toThrow(/different project/);
    const fixture = exportFixture(); fixture.receipts[0].projectId = 9;
    expect(() => parseGovernanceEvidence(fixture, 7)).toThrow(/different project/);
  });
  it("detects tampered content", async () => {
    const data = parseGovernanceEvidence(exportFixture(), 7);
    data.receipts[0].outcome = "denied";
    expect((await verifyGovernanceChain(data)).status).toBe("invalid");
  });
  it("rejects missing prefix, wrong head and duplicate receipt identifiers", async () => {
    const gap = parseGovernanceEvidence(exportFixture(), 7); gap.receipts[0].sequence = 2;
    expect((await verifyGovernanceChain(gap)).status).toBe("invalid");
    const head = parseGovernanceEvidence(exportFixture(), 7); head.chainHead = digest;
    expect((await verifyGovernanceChain(head)).status).toBe("invalid");
    const duplicate = parseGovernanceEvidence(exportFixture(), 7);
    duplicate.receipts.push({ ...duplicate.receipts[0], sequence: 2, predecessorHash: duplicate.receipts[0].receiptHash });
    expect((await verifyGovernanceChain(duplicate)).status).toBe("invalid");
  });
  it("treats no receipts as empty, not passed", async () => {
    const data = parseGovernanceEvidence(exportFixture(), 7); data.receipts = []; data.chainHead = "0".repeat(64);
    expect((await verifyGovernanceChain(data)).status).toBe("empty");
    expect(summarizeGovernance(data, now).evidenceFreshness).toBe("empty");
  });
  it("reports unavailable verification in an insecure browser context", async () => {
    vi.stubGlobal("crypto", {});
    expect((await verifyGovernanceChain(parseGovernanceEvidence(exportFixture(), 7))).status).toBe("unavailable");
  });
  it("does not count old or future receipts as fresh evidence", () => {
    const data = parseGovernanceEvidence(exportFixture(), 7);
    expect(summarizeGovernance(data, now).evidenceFreshness).toBe("recent");
    expect(summarizeGovernance(data, now + 600000).evidenceFreshness).toBe("historical");
    expect(summarizeGovernance(data, now - 600000).evidenceFreshness).toBe("clock-gap");
  });
  it("exposes execution without a matching terminal receipt and expired leases", () => {
    const data = parseGovernanceEvidence(exportFixture(), 7); data.proposals[0].executionReceiptHash = digest;
    expect(summarizeGovernance(data, now).missingTerminal).toBe(1);
    data.proposals[0].state = "executing"; data.proposals[0].leaseExpiresAt = "2026-10-04T11:59:00Z";
    expect(summarizeGovernance(data, now).expired).toBe(1);
    expect(summarizeGovernance(data, now).missingTerminal).toBe(1);
  });
  it("keeps recovered unknown outcomes and unreceipted failures visible as unresolved", () => {
    const data = parseGovernanceEvidence(exportFixture(), 7);
    data.proposals[0].state = "unknown";
    expect(summarizeGovernance(data, now).missingTerminal).toBe(1);
    expect(summarizeGovernance(data, now).failed).toBe(0);
    data.proposals[0].state = "failed";
    expect(summarizeGovernance(data, now).missingTerminal).toBe(1);
    data.receipts[0].outcome = "failed";
    expect(summarizeGovernance(data, now).missingTerminal).toBe(0);
  });
  it("counts pending approval only for unexpired approval-required proposals", () => {
    const data = parseGovernanceEvidence(exportFixture(), 7); data.proposals[0].state = "pending";
    expect(summarizeGovernance(data, now).awaitingApproval).toBe(1);
    data.proposals[0].leaseExpiresAt = "2026-10-04T11:59:00Z";
    expect(summarizeGovernance(data, now).awaitingApproval).toBe(0);
  });
  it("requires exact approval binding and an approval receipt, not merely an approval label", () => {
    const data = parseGovernanceEvidence(exportFixture(), 7);
    const p = data.proposals[0]; p.state = "pending";
    data.approvals.push({ ...p, receiptId: 1 });
    expect(summarizeGovernance(data, now).recordedApprovals).toBe(0);
    data.receipts[0].eventType = "approval.create"; data.receipts[0].outcome = "allowed";
    expect(summarizeGovernance(data, now).recordedApprovals).toBe(1);
    data.receipts[0].outcome = "denied";
    expect(summarizeGovernance(data, now).recordedApprovals).toBe(0);
    data.receipts[0].outcome = "allowed";
    data.approvals[0].payloadHash = "b".repeat(64);
    expect(summarizeGovernance(data, now).recordedApprovals).toBe(0);
  });
  it("validates service probes separately from host identity and control effects", () => {
    expect(hubHealthSchema.parse({
      status: "error", services: { nucleus: { status: "error", latency_ms: -1 } },
      uptime_s: 10, timestamp: new Date(now).toISOString(),
      runtime: { platform: "linux", arch: "x64", scope: "api-host", hostIdentityVerified: false, controlEffectsVerified: false },
    }).status).toBe("error");
    expect(() => hubHealthSchema.parse({ status: "ok", services: {}, uptime_s: 0, timestamp: "invalid" })).toThrow();
  });
});