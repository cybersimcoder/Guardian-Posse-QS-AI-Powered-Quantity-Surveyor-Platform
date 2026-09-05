import { describe, expect, it } from "vitest";
import { approvalReceipt, candidateIdFor, datasetManifest, evidenceHash, type UsageEvidence } from "./governedTrainingBridge.js";

const hash = (letter: string) => letter.repeat(64);
const evidence: UsageEvidence = {
  evidenceId: "evidence-1", submittedBy: "operator@example.test", toolId: "calculator/v1",
  runHash: hash("a"), inputHash: hash("b"), outputHash: hash("c"), contextHash: null,
  occurredAt: "2025-01-01T00:00:00.000Z", evidenceHash: "",
};
evidence.evidenceHash = evidenceHash(evidence);

describe("governed training bridge custody", () => {
  it("creates deterministic hash-only candidate and manifest records", () => {
    const candidateId = candidateIdFor(evidence.evidenceHash);
    const one = datasetManifest(candidateId, evidence);
    const two = datasetManifest(candidateId, evidence);
    expect(one.manifestSha256).toBe(two.manifestSha256);
    expect(one.manifest.status).toBe("approved-for-training");
    expect(JSON.stringify(one.manifest)).not.toContain("trained");
    expect(JSON.stringify(one.manifest)).not.toContain("prompt");
  });

  it("binds approval receipt to the exact manifest without claiming training", () => {
    const candidateId = candidateIdFor(evidence.evidenceHash);
    const manifest = datasetManifest(candidateId, evidence);
    const receipt = approvalReceipt({
      receiptId: "r1", candidateId, manifestId: "m1", manifestSha256: manifest.manifestSha256,
      approvedBy: "admin@example.test", approvedAt: "2025-01-01T00:00:00.000Z",
    });
    expect(receipt.receipt.status).toBe("approved-for-training");
    expect(receipt.receipt.statement).toMatch(/not training/i);
    expect(receipt.receiptSha256).toMatch(/^[a-f0-9]{64}$/);
  });
});