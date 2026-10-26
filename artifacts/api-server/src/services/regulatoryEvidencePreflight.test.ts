import { describe, expect, it } from "vitest";
import { buildRegulatoryEvidencePreflight } from "./regulatoryEvidencePreflight.js";
import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "./cmmcL2SourceCustody.js";

const now = new Date("2026-10-22T12:00:00.000Z");
function fixture() {
  const requirement = { id: 1, frameworkVersionId: 10, controlKey: "NRC-PILOT-REQUIREMENT", catalogDepth: "AVAILABLE" };
  return {
    projectId: 1, pilotId: 2, active: true, selectedFrameworkIds: [10],
    catalogs: [{ id: 10, frameworkKey: "NRC_TEST_FIXTURE", version: "fixture-only", sourceSha256: "a".repeat(64), authorityRecordEligible: true }],
    requirements: [requirement],
    rows: [{
      requirement, applicability: { id: 3, requirementId: 1, tenantId: "project:1", pilotSystemId: 2,
        decision: "APPLICABLE", rationale: "Fixture scope review", decidedBy: "scope-reviewer" },
      verification: { id: 4, tenantId: "project:1", applicabilityDecisionId: 3, evidenceReferenceId: 5,
        outcome: "PASS", verifierActorId: "producer", validUntil: new Date(+now + 60_000) },
      review: { id: 6, verificationResultId: 4, reviewerActorId: "independent", verifierActorId: "producer", decision: "ACCEPTED" },
      evidence: { id: 5, tenantId: "project:1", pilotSystemId: 2, sha256: "b".repeat(64), revokedAt: null as Date | null,
        sourceVerificationStatus: "VERIFIED", lastReverifiedAt: new Date(+now - 1_000) },
      implementations: [] as { ownerActorId: string; statedBy: string }[], poam: null as { status: string } | null,
    }],
  };
}
describe("regulatory evidence prerequisites, not decision permits", () => {
  it("recomputes readiness from canonical references, never from a displayed accepted label", () => {
    const report = buildRegulatoryEvidencePreflight(fixture(), now);
    expect(report.evidenceReadiness).toBe("READY_FOR_INDEPENDENT_DECISION_REVIEW");
    expect(report.decisionAdmission).toBe("NOT_AUTHORIZED");
    expect(report.mathematicalQualification).toBe("NOT_EVALUATED");
    expect(report.offlineQualification).toBe("NOT_TESTED");
    expect(report.certification).toBe(false);
  });
  it("counts unmapped requirements in the full denominator", () => {
    const f = fixture(); f.requirements.push({ ...f.requirements[0], id: 2 });
    const report = buildRegulatoryEvidencePreflight(f, now);
    expect(report.counts).toEqual({ catalogRequirements: 2, evidenceAccepted: 1, notApplicable: 0, blocked: 1 });
    expect(report.reasons).toContain("MISSING_APPLICABILITY");
  });
  it("rejects empty selection, unknown/empty catalogs, and truncated catalogs", () => {
    const f = fixture();
    expect(buildRegulatoryEvidencePreflight({ ...f, selectedFrameworkIds: [] }, now).reasons).toContain("NO_CATALOG_SELECTED");
    expect(buildRegulatoryEvidencePreflight({ ...f, selectedFrameworkIds: [11] }, now).reasons).toContain("CATALOG_UNAVAILABLE");
    expect(buildRegulatoryEvidencePreflight({ ...f, requirements: [] }, now).reasons).toContain("CATALOG_EMPTY");
    expect(buildRegulatoryEvidencePreflight({ ...f, catalogTruncated: true }, now).reasons).toContain("CATALOG_LIMIT_EXCEEDED");
  });
  it("does not treat an unapproved source or all-N/A scope as ready", () => {
    const f = fixture(); f.catalogs[0].authorityRecordEligible = false;
    expect(buildRegulatoryEvidencePreflight(f, now).reasons).toContain("APPROVED_SOURCE_RECORD_REQUIRED");
    f.catalogs[0].authorityRecordEligible = true; f.rows[0].applicability.decision = "NOT_APPLICABLE";
    const report = buildRegulatoryEvidencePreflight(f, now);
    expect(report.counts.notApplicable).toBe(1);
    expect(report.reasons).toContain("NO_ACCEPTED_APPLICABLE_EVIDENCE");
  });
  it.each([
    ["tenant", "MISSING_APPLICABILITY"], ["pilot", "SOURCE_EVIDENCE_UNVERIFIED"],
    ["revoked", "SOURCE_EVIDENCE_UNVERIFIED"], ["expired", "FINITE_CURRENT_VERIFICATION_REQUIRED"],
    ["stale", "SOURCE_REVERIFICATION_REQUIRED"], ["invalid-time", "SOURCE_REVERIFICATION_REQUIRED"],
    ["self-review", "INDEPENDENT_REVIEW_REQUIRED"], ["implementer", "INDEPENDENT_REVIEW_REQUIRED"],
    ["poam", "UNRESOLVED_POAM"], ["pending", "APPLICABILITY_PENDING"],
  ])("blocks %s evidence", (kind, reason) => {
    const f = fixture(), row = f.rows[0];
    if (kind === "tenant") row.applicability.tenantId = "project:9";
    if (kind === "pilot") row.evidence.pilotSystemId = 9;
    if (kind === "revoked") row.evidence.revokedAt = now;
    if (kind === "expired") row.verification.validUntil = now;
    if (kind === "stale") row.evidence.lastReverifiedAt = new Date(+now - 300_001);
    if (kind === "invalid-time") row.evidence.lastReverifiedAt = new Date(NaN);
    if (kind === "self-review") row.review.reviewerActorId = "PRODUCER";
    if (kind === "implementer") row.implementations.push({ ownerActorId: "independent", statedBy: "other" });
    if (kind === "poam") row.poam = { status: "OPEN" };
    if (kind === "pending") row.applicability.decision = "PENDING";
    expect(buildRegulatoryEvidencePreflight(f, now).reasons).toContain(reason);
  });
  it("preserves the exact CMMC Level 2 identifier set, not just a count of 110", () => {
    const f = fixture(); f.catalogs[0].frameworkKey = "CMMC_L2_NIST_800_171_REV2";
    f.requirements = [...CMMC_L2_REV2_CANONICAL_IDENTIFIERS].map((key, i) => ({ ...f.requirements[0], id: i + 1, controlKey: key }));
    expect(buildRegulatoryEvidencePreflight(f, now).reasons).not.toContain("CMMC_LEVEL2_BASELINE_INCOMPLETE");
    f.requirements[0].controlKey = "invented";
    expect(buildRegulatoryEvidencePreflight(f, now).reasons).toContain("CMMC_LEVEL2_BASELINE_INCOMPLETE");
  });
  it("is repeatable at the same evaluation time and binds selection, evidence and expiry", () => {
    const f = fixture(), first = buildRegulatoryEvidencePreflight(f, now);
    expect(buildRegulatoryEvidencePreflight(f, now)).toEqual(first);
    f.rows[0].evidence.sha256 = "c".repeat(64);
    expect(buildRegulatoryEvidencePreflight(f, now).snapshotSha256).not.toBe(first.snapshotSha256);
    expect(buildRegulatoryEvidencePreflight(f, new Date(+now + 60_000)).evidenceReadiness).toBe("BLOCKED");
  });
});
