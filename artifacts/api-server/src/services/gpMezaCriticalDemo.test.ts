import { describe, expect, it } from "vitest";
import {
  compileControlGraph,
  composeAuditorProof,
  evaluateEvidenceFitness,
  reconcileDualView,
  runCriticalInstallDemo,
  verifyReceipt,
  verifyReport,
} from "../../../../lib/gp-meza-critical-demo/index.mjs";

describe("GP-MEZA critical install demonstration", () => {
  it("runs all four GP-owned decision boundaries deterministically", () => {
    const one = runCriticalInstallDemo();
    const two = runCriticalInstallDemo();
    expect(one).toEqual(two);
    expect(one.passed).toBe(true);
    expect(one.receipts.map(receipt => receipt.candidateId)).toEqual([
      "GP-MEZA-01", "GP-MEZA-02", "GP-MEZA-03", "GP-MEZA-04",
    ]);
    expect(verifyReport(one)).toBe(true);
    expect(one.targetReadinessEstablished).toBe(false);
    expect(one.independentCertification).toBe(false);
  });

  it("fails closed for unresolved graph dependencies", () => {
    expect(compileControlGraph({
      controlId: "control",
      graphVersion: "1",
      checks: [{ id: "execute", dependencies: ["missing"], evidenceInputIds: [] }],
    })).toMatchObject({ decision: "UNRESOLVED", reasons: ["UNRESOLVED_DEPENDENCY:execute:missing"] });
  });

  it("rejects stale, unauthorized, and predecessor-mismatched evidence", () => {
    const result = evaluateEvidenceFitness({
      observedAt: "2026-08-28T12:00:00.000Z",
      requiredAuthority: "installer",
      requiredContext: "critical-install",
      expectedPredecessorHash: "expected",
      evidence: {
        id: "e1",
        collectedAt: "2026-08-28T10:00:00.000Z",
        expiresAt: "2026-08-28T11:00:00.000Z",
        authority: "other",
        context: "critical-install",
        predecessorHash: "wrong",
      },
    });
    expect(result.decision).toBe("REJECTED");
    expect(result.reasons).toEqual(expect.arrayContaining(["EVIDENCE_EXPIRED", "AUTHORITY_MISMATCH", "PREDECESSOR_MISMATCH"]));
  });

  it("routes dual-view disagreement to explicit verification", () => {
    expect(reconcileDualView({
      subjectId: "target",
      observedAt: "2026-08-28T12:00:00.000Z",
      maxAgeMs: 600_000,
      inside: { state: "READY", evidenceHash: "a", observedAt: "2026-08-28T11:59:00.000Z" },
      outside: { state: "NOT_READY", evidenceHash: "b", observedAt: "2026-08-28T11:59:00.000Z" },
    })).toMatchObject({
      decision: "DISAGREEMENT",
      output: { nextAction: "VERIFY_SOURCE_AND_PREDECESSOR" },
    });
  });

  it("binds least-disclosure scope and detects receipt mutation", () => {
    const result = composeAuditorProof({
      requestId: "r1",
      requestedControlIds: ["c1", "c2"],
      evidence: [{ id: "e1", controlIds: ["c1"], disclosureAllowed: true, contentHash: "a".repeat(64), redactions: ["private"] }],
    });
    expect(result).toMatchObject({ decision: "INCOMPLETE", reasons: ["NO_PERMITTED_EVIDENCE:c2"] });
    expect(verifyReceipt(result)).toBe(true);
    expect(verifyReceipt({ ...result, decision: "COMPOSED" })).toBe(false);
  });
});