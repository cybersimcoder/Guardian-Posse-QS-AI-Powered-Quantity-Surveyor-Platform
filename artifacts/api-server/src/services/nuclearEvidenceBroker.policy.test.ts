import { describe, expect, it } from "vitest";
import { classifySourceRefresh, verifyProposal, type EvidenceProposalEnvelope } from "./nuclearEvidenceBroker.js";

const request = (sourceClass: "calculator" | "fpe" | "advisory-ai" | "verified-legal-audit-pack") => ({
  projectId: 1, system: "pilot-1", asset: "cm-ci:1", controlCandidate: "CM.L2-3.4.1",
  sourceClass, sourceRecord: "opaque-reference",
});

describe("nuclear evidence broker direct-proof boundary", () => {
  it("rejects unregistered source names before they can fall through to the approval adapter", async () => {
    const result = await verifyProposal({ ...request("advisory-ai"), sourceClass: "spiderclaw-verified" as any });
    expect(result.verificationResult).toBe("rejected");
    expect(result.diagnostic).toBe("unsupported_source_class");
  });
  it.each(["calculator", "fpe", "advisory-ai"] as const)("rejects %s as direct proof without loading a source payload", async (sourceClass) => {
    const result = await verifyProposal(request(sourceClass));
    expect(result.verificationResult).toBe("rejected");
    expect(result.diagnostic).toBe("advisory_and_calculator_outputs_cannot_be_direct_evidence");
    expect(result.sourceHash).toBe("0".repeat(64));
  });

  it("limits legal packs to an explicit provenance-only diagnostic", async () => {
    const result = await verifyProposal(request("verified-legal-audit-pack"));
    expect(result.verificationResult).toBe("unsupported");
    expect(result.diagnostic).toBe("verified_legal_audit_packs_are_legal_review_provenance_only");
    expect(JSON.stringify(result)).not.toContain("calculator text");
  });
});

describe("accepted source refresh policy", () => {
  const envelope = (overrides: Partial<EvidenceProposalEnvelope> = {}): EvidenceProposalEnvelope => ({
    schema: "nuclear-evidence-proposal/v1", proposalId: "nep_test", tenant: "project:1",
    project: 1, system: "pilot-1", asset: "cm-ci:1", controlCandidate: "CM.L2-3.4.1",
    sourceClass: "cmmc-collector", evidenceClass: "direct", sourceRecord: "record",
    sourceHash: "a".repeat(64), signer: "receipt", key: "key", timestamp: new Date().toISOString(),
    freshness: { status: "fresh", checkedAt: new Date().toISOString() },
    verificationResult: "verified", retention: "source-governed", diagnostic: null,
    ...overrides,
  });

  it("persists fresh, stale, and revoked results with fail-closed classifications", () => {
    expect(classifySourceRefresh(envelope(), null)).toMatchObject({
      state: "ACCEPTED", outcome: "PASS", sourceVerificationStatus: "VERIFIED",
    });
    expect(classifySourceRefresh(envelope({ freshness: { status: "stale", checkedAt: new Date().toISOString() } }), null)).toMatchObject({
      state: "STALE", outcome: "INCONCLUSIVE", sourceVerificationStatus: "STALE",
    });
    expect(classifySourceRefresh(envelope({ verificationResult: "rejected" }), null)).toMatchObject({
      state: "SOURCE_INVALID", outcome: "FAIL", sourceVerificationStatus: "REVERIFICATION_FAILED", revoked: true,
    });
  });

  it("fails closed when a source times out or is unavailable", () => {
    expect(classifySourceRefresh(null, "source reverification timed out")).toEqual({
      fresh: false, state: "STALE", outcome: "INCONCLUSIVE",
      sourceVerificationStatus: "INCONCLUSIVE", diagnostic: "source reverification timed out",
      revoked: false,
    });
  });
});