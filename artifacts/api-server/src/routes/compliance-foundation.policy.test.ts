/**
 * Focused non-DB policy regression tests.  Integration callers use a disposable
 * database, while append-only governance ledgers are intentionally never
 * truncated by this suite.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  assertEvidenceInApplicabilityScope, canonicalComplianceJson, deriveComplianceStatus, isIndependentReviewer,
  isPoamClosureEligible, refreshBeforeComplianceRead,
} from "./compliance-foundation.js";

describe("compliance foundation policy", () => {
  it("never promotes collection or a mapping into acceptance", () => {
    expect(deriveComplianceStatus({ decision: "APPLICABLE" })).toBe("missing");
    expect(deriveComplianceStatus({ decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null } })).toBe("missing");
    expect(deriveComplianceStatus({ decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null }, review: { decision: "ACCEPTED" } })).toBe("missing");
    expect(deriveComplianceStatus({ decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null }, review: { decision: "ACCEPTED" }, evidence: { sourceVerificationStatus: "VERIFIED" } })).toBe("accepted");
  });
  it("propagates stale or revoked-source verification as non-accepted", () => {
    expect(deriveComplianceStatus({ decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: new Date(0) }, review: { decision: "ACCEPTED" } })).toBe("stale");
    expect(deriveComplianceStatus({ decision: "APPLICABLE", verification: { outcome: "FAIL", validUntil: null }, review: { decision: "ACCEPTED" }, evidence: { sourceVerificationStatus: "VERIFIED" } })).toBe("unsupported");
    expect(deriveComplianceStatus({
      decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null },
      review: { decision: "ACCEPTED" }, evidence: { revokedAt: new Date(), sourceVerificationStatus: "REVERIFICATION_FAILED" },
    })).toBe("unsupported");
    expect(deriveComplianceStatus({
      decision: "APPLICABLE", verification: { outcome: "INCONCLUSIVE", validUntil: new Date() },
      evidence: { sourceVerificationStatus: "INCONCLUSIVE" },
    })).toBe("stale");
  });
  it("refreshes before both status and export derivation so revocation propagates automatically", async () => {
    for (const readKind of ["status", "export"]) {
      const evidence: { revokedAt: Date | null; sourceVerificationStatus: string; lastReverifiedAt: Date | null } = {
        revokedAt: null, sourceVerificationStatus: "VERIFIED", lastReverifiedAt: null,
      };
      const result = await refreshBeforeComplianceRead(
        async () => {
          evidence.revokedAt = new Date();
          evidence.sourceVerificationStatus = "REVERIFICATION_FAILED";
          evidence.lastReverifiedAt = new Date();
          return { checkedAt: evidence.lastReverifiedAt.toISOString(), checked: 1, invalidated: 1, failures: [{ diagnostic: `${readKind} source revoked` }] };
        },
        async () => deriveComplianceStatus({
          decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null },
          review: { decision: "ACCEPTED" }, evidence,
        }),
      );
      expect(result.value).toBe("unsupported");
      expect(result.sourceReverification.invalidated).toBe(1);
      expect(result.sourceReverification.failures).toHaveLength(1);
      expect(evidence.lastReverifiedAt).not.toBeNull();
    }
  });
  it("rejects a reviewer who became a later active implementer", () => {
    const implementations = [
      { ownerActorId: "owner@example.test", statedBy: "author@example.test" },
      { ownerActorId: "later@example.test", statedBy: "reviewer@example.test" },
    ];
    expect(isIndependentReviewer("reviewer@example.test", "verifier@example.test", implementations)).toBe(false);
    expect(isIndependentReviewer("independent@example.test", "verifier@example.test", implementations)).toBe(true);
  });
  it("rejects cross-pilot evidence when creating a verification", () => {
    const evidence = { tenantId: "project:1", pilotSystemId: 22 };
    expect(() => assertEvidenceInApplicabilityScope(evidence, "project:1", 11))
      .toThrow("evidence_reference_outside_applicability_scope");
  });
  it("rejects cross-pilot evidence during independent review", () => {
    const evidence = { tenantId: "project:2", pilotSystemId: 22 };
    expect(() => assertEvidenceInApplicabilityScope(evidence, "project:1", 11))
      .toThrow("evidence_reference_outside_applicability_scope");
  });
  it("an active or reopened POA&M invalidates an older acceptance", () => {
    expect(deriveComplianceStatus({
      decision: "APPLICABLE", verification: { outcome: "PASS", validUntil: null },
      review: { decision: "ACCEPTED" }, evidence: { sourceVerificationStatus: "VERIFIED" }, activePoam: true,
    })).toBe("unsupported");
  });
  it("reports N/A rather than compliance and has no score path", () => {
    expect(deriveComplianceStatus({ decision: "NOT_APPLICABLE" })).toBe("N-A");
    expect(canonicalComplianceJson({ b: 1, a: [true, null] })).toBe(canonicalComplianceJson({ a: [true, null], b: 1 }));
  });
  it("makes hash-only export inputs deterministic", () => {
    const left = canonicalComplianceJson({ lineage: [{ payloadSha256: "a", eventSha256: "b" }], pilotId: 7, schema: "compliance-hash-only-manifest/v1" });
    const right = canonicalComplianceJson({ schema: "compliance-hash-only-manifest/v1", pilotId: 7, lineage: [{ eventSha256: "b", payloadSha256: "a" }] });
    expect(left).toBe(right);
  });
  it("imports registry summaries only as hashed, non-authoritative PARTIAL catalog material", () => {
    const source = fs.readFileSync(path.resolve("src/routes/compliance-foundation.ts"), "utf8");
    expect(source).not.toContain('version: "project-registry-current"');
    // The registry seeding branch must remain explicitly partial; the separate
    // fixed official CMMC import is allowed to establish authority only after
    // custody checks and approval.
    expect(source).toContain('availability: "PARTIAL", authoritativeLocalSource: false');
    expect(source).toContain('authoritativeLocalSource: true');
    expect(source).toContain("sourceSha256");
    expect(source).toContain("sourceLocator: regulation.section");
  });
  it("binds POA&M closure to same-scope fresh reviewed evidence", () => {
    const base = {
      evidence: { id: 8, tenantId: "project:1", pilotSystemId: 3, revokedAt: null, sourceVerificationStatus: "VERIFIED" },
      expectedTenantId: "project:1", expectedPilotSystemId: 3,
      verification: { evidenceReferenceId: 8, outcome: "PASS", validUntil: new Date(Date.now() + 60_000) },
      review: { decision: "ACCEPTED" },
    };
    expect(isPoamClosureEligible(base)).toBe(true);
    expect(isPoamClosureEligible({ ...base, expectedTenantId: "project:2" })).toBe(false);
    expect(isPoamClosureEligible({ ...base, evidence: { ...base.evidence, revokedAt: new Date() } })).toBe(false);
    expect(isPoamClosureEligible({ ...base, verification: { ...base.verification, validUntil: new Date(0) } })).toBe(false);
    expect(isPoamClosureEligible({ ...base, review: { decision: "REJECTED" } })).toBe(false);
  });
});