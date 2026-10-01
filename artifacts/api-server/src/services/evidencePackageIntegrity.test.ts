import { describe, expect, it, vi } from "vitest";
import {
  buildIntegrityEvidencePackage,
  canonicalEvidenceJson,
  cmmcReviewStatus,
  readOwnedEvidenceSnapshot,
  verifyOwnedEvidenceSnapshot,
  verifyEvidencePackage,
  type EvidenceSourceCapture,
} from "./evidencePackageIntegrity.js";

const builtSource: EvidenceSourceCapture = {
  id: "cmmc-evidence-registry",
  status: "Built",
  transportStatus: "available",
  recordCount: 1,
  records: [{
    artifactId: "artifact-1",
    sha256: "a".repeat(64),
    controlLinks: [{
      controlId: "AC.L2-3.1.1",
      reviewState: "accepted",
      reviewStatus: "reviewer_identity_recorded",
      reviewedAt: "2026-01-02T03:04:05.000Z",
      reviewedBy: "reviewer@example.test",
    }],
    observedAt: "2026-01-02T03:04:05.000Z",
  }],
  capturedAt: "2026-01-02T03:05:00.000Z",
  observedAt: "2026-01-02T03:04:05.000Z",
  limitations: ["Evidence links do not imply a control is MET."],
};

function packageWith(source = builtSource) {
  return buildIntegrityEvidencePackage({
    domain: "cmmc-l2",
    label: "CMMC Level 2",
    description: "Owner-scoped evidence snapshot.",
    ownerEmail: "owner@example.test",
    snapshotId: "4a983c24-eceb-4d19-9d6d-a83d79580270",
    generatedAt: "2026-01-02T03:06:00.000Z",
    sources: [source],
  });
}

describe("complete evidence package integrity and owner binding", () => {
  it("detects content tampering after byte 2000 and binds all package metadata", () => {
    const packageData = packageWith({
      ...builtSource,
      records: [{ artifactId: "x", largeEvidence: "x".repeat(5000), observedAt: builtSource.observedAt }],
    });
    expect(verifyEvidencePackage(packageData).valid).toBe(true);
    packageData.content.observations[0]!.largeEvidence = `${"x".repeat(4999)}y`;
    expect(verifyEvidencePackage(packageData).valid).toBe(false);

    const changedDescription = packageWith();
    changedDescription.description += " altered";
    expect(verifyEvidencePackage(changedDescription).valid).toBe(false);
  });

  it("canonicalizes object key order without changing array order", () => {
    expect(canonicalEvidenceJson({ z: 1, a: { y: 2, x: 3 } }))
      .toBe(canonicalEvidenceJson({ a: { x: 3, y: 2 }, z: 1 }));
    expect(canonicalEvidenceJson([1, 2])).not.toBe(canonicalEvidenceJson([2, 1]));
  });

  it("counts only independently identified reviews; self-accepted and reviewer-missing links remain unverified", () => {
    const packageData = packageWith({
      ...builtSource,
      records: [{
        artifactId: "artifact-1",
        controlLinks: [
          {
            controlId: "AC.L2-3.1.1",
            reviewState: "accepted",
            reviewStatus: "reviewer_identity_recorded",
            reviewedAt: "2026-01-02T03:04:05.000Z",
            reviewedBy: "independent-reviewer@example.test",
          },
          {
            controlId: "AC.L2-3.1.2",
            reviewState: "accepted",
            reviewStatus: "invalid_self_review",
            reviewedAt: "2026-01-02T03:04:05.000Z",
            reviewedBy: "owner@example.test",
          },
          {
            controlId: "AC.L2-3.1.3",
            reviewState: "accepted",
            reviewStatus: "reviewer_identity_missing",
            reviewedAt: "2026-01-02T03:04:05.000Z",
          },
        ],
      }],
    });

    expect(packageData.content.reviewedCount).toBe(1);
    expect(packageData.content.unreviewedCount).toBe(2);
    expect(packageData.content.reviews.map(review => review.reviewStatus))
      .toEqual(["reviewer_identity_recorded", "invalid_self_review", "reviewer_identity_missing"]);
    expect(verifyEvidencePackage(packageData).valid).toBe(true);
  });

  it("rejects CMMC reviewers matching originator, proposer, or project owner", () => {
    const shared = {
      state: "accepted",
      originatorEmail: "originator@example.test",
      proposerEmail: "proposer@example.test",
      projectOwnerEmail: "project-owner@example.test",
    };
    expect(cmmcReviewStatus({ ...shared, reviewer: " ORIGINATOR@example.test " })).toBe("invalid_self_review");
    expect(cmmcReviewStatus({ ...shared, reviewer: "proposer@example.test" })).toBe("invalid_self_review");
    expect(cmmcReviewStatus({ ...shared, reviewer: "project-owner@example.test" })).toBe("invalid_self_review");
    expect(cmmcReviewStatus({ ...shared, reviewer: null })).toBe("reviewer_identity_missing");
    expect(cmmcReviewStatus({ ...shared, reviewer: "independent@example.test" })).toBe("reviewer_identity_recorded");
  });

  it("reports partial-source failures, missing terminal evidence, and unsigned status without SAT claims", () => {
    const failedSource: EvidenceSourceCapture = {
      id: "owner-governance-ledger",
      status: "Built",
      transportStatus: "failed",
      recordCount: 0,
      records: [],
      capturedAt: "2026-01-02T03:05:00.000Z",
      observedAt: null,
      limitations: ["Governance ledger unavailable."],
      failure: "Source collection failed.",
    };
    const proposedSource: EvidenceSourceCapture = {
      ...failedSource,
      id: "otcomply-live-source",
      status: "Proposed",
      transportStatus: "not-integrated",
      failure: undefined,
    };
    const missingTerminalSource: EvidenceSourceCapture = {
      ...builtSource,
      id: "owner-governance-ledger",
      records: [{
        runId: "run-without-terminal",
        status: "failed",
        terminalHash: null,
        terminalVerified: false,
        receipts: [],
        observedAt: builtSource.observedAt,
      }],
      recordCount: 1,
      limitations: ["Governance run is missing terminal and signature evidence."],
    };
    const packageData = packageWith(builtSource);
    packageData.content.sources.push(failedSource, proposedSource, missingTerminalSource);
    packageData.content.sourceCounts = { total: 4, built: 3, proposed: 1, synthetic: 0 };
    packageData.content.failures.push({ sourceId: failedSource.id, detail: failedSource.failure! });
    packageData.content.limitations.push(...failedSource.limitations, ...proposedSource.limitations, ...missingTerminalSource.limitations);
    packageData.content.assessmentStatus = "not_assessed";
    packageData.integrity.fullDigest = "";
    const rebuilt = buildIntegrityEvidencePackage({
      domain: packageData.domain,
      label: packageData.label,
      description: packageData.description,
      ownerEmail: "owner@example.test",
      snapshotId: packageData.snapshotId,
      generatedAt: packageData.generatedAt,
      sources: [builtSource, failedSource, proposedSource, missingTerminalSource],
    });

    expect(rebuilt.content.failures).toHaveLength(1);
    expect(rebuilt.content.sources.map(source => source.transportStatus))
      .toEqual(["available", "failed", "not-integrated", "available"]);
    expect(rebuilt.content.observations.find(row => row.runId === "run-without-terminal"))
      .toMatchObject({ terminalHash: null, terminalVerified: false });
    expect(rebuilt.content.freshness.receipt).toBeNull();
    expect(rebuilt.content.assessmentStatus).toBe("not_assessed");
    expect(rebuilt.integrity.signature).toEqual({ status: "not-signed", algorithm: null, keyId: null });
    expect(verifyEvidencePackage(rebuilt).valid).toBe(true);
  });

  it("uses exact owner and snapshot ID in persistent reads to prevent cross-owner access", async () => {
    const ownedPackage = packageWith();
    const query = vi.fn(async (_sql: string, values: unknown[]) => ({
      rows: values[1] === "owner@example.test"
        ? [{ package_json: ownedPackage, snapshot_digest: ownedPackage.integrity.fullDigest }]
        : [],
    }));
    const store = { query };

    expect(await readOwnedEvidenceSnapshot(store, ownedPackage.snapshotId, "OWNER@example.test")).toEqual({
      packageData: ownedPackage,
      snapshotDigest: ownedPackage.integrity.fullDigest,
    });
    expect(await readOwnedEvidenceSnapshot(store, ownedPackage.snapshotId, "other@example.test")).toBeNull();
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining("snapshot_id = $1 AND owner_email = $2"),
      [ownedPackage.snapshotId, "other@example.test"],
    );
    const ownerScopedSnapshot = {
      packageData: ownedPackage,
      snapshotDigest: ownedPackage.integrity.fullDigest,
    };
    expect(verifyOwnedEvidenceSnapshot(ownerScopedSnapshot, "owner@example.test")).toMatchObject({
      valid: true,
      hashVerified: true,
      signatureVerified: false,
      scopeVerified: true,
      persistedDigestMatches: true,
    });
    expect(verifyOwnedEvidenceSnapshot(ownerScopedSnapshot, "other@example.test").valid).toBe(false);
    expect(verifyOwnedEvidenceSnapshot({
      ...ownerScopedSnapshot,
      snapshotDigest: "b".repeat(64),
    }, "owner@example.test").valid).toBe(false);
  });
});