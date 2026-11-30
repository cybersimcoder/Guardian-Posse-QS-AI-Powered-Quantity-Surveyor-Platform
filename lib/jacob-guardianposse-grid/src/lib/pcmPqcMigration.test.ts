import { webcrypto } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { classifyPqcAlgorithm, issueKrtReceipt, issuePqvReceipt } from "./pcmPqcMigration";

beforeAll(() => vi.stubGlobal("crypto", webcrypto));
afterAll(() => vi.unstubAllGlobals());

describe("PQC algorithm classification, not conformance certification", () => {
  it.each(["ML-DSA-44", "ML-DSA-65", "SLH-DSA-128f", "ML-KEM-768"])(
    "recognizes %s as NIST-standardized but not the reviewed CNSA parameter set", algorithm => {
      expect(classifyPqcAlgorithm(algorithm)).toMatchObject({
        isNistStandardized: true, isCnsa2Algorithm: false,
        moduleValidated: false, deploymentConformanceVerified: false,
      });
    },
  );
  it.each(["ML-DSA-87", "ML-KEM-1024"])("recognizes the profile parameter set %s without certifying deployment", algorithm => {
    expect(classifyPqcAlgorithm(algorithm)).toEqual({
      isNistStandardized: true, isCnsa2Algorithm: true,
      moduleValidated: false, deploymentConformanceVerified: false,
    });
  });
  it("does not approve unknown or classical algorithms", () => {
    expect(classifyPqcAlgorithm("RSA-2048")).toMatchObject({ isNistStandardized: false, isCnsa2Algorithm: false });
  });
  it("does not emit a passing CNSA approval receipt for ML-DSA-65", async () => {
    const receipt = await issueKrtReceipt("synthetic-test-key", {
      siteId: "test-site", oldKeyId: "old", oldKeyLastPrvTag: "old-tag",
      oldKeyRevokedAt: "2026-11-06T00:00:00Z",
      newKeyId: "new", newKeyAlgorithm: "ML-DSA-65", newKeyFingerprint: "test-fingerprint",
      newKeyProvisionedAt: "2026-11-06T00:00:00Z", rotationPerformedBy: "test-fixture", prevKrtTag: "previous",
    });
    expect(receipt.isNistStandardized).toBe(true);
    expect(receipt.isCnsa2Algorithm).toBe(false);
    expect(receipt.theorems.find(t => t.id === "KRT.2")).toMatchObject({ verdict: "FAIL" });
  });
});

it("never promotes a matching-algorithm HMAC simulation into verified ML-DSA evidence", async () => {
  const receipt = await issuePqvReceipt("synthetic-test-key", {
    siteId: "fixture", challengeNonce: "fixture-nonce", newKeyFingerprint: "fixture-fingerprint",
    algorithmUsed: "ML-DSA-65", expectedAlgorithm: "ML-DSA-65", krtReceiptTag: "fixture", prevPqvTag: "fixture",
  });
  expect(receipt).toMatchObject({ evidenceKind: "synthetic", simulationPassed: true, verificationPassed: false });
  expect(receipt.theorems.find(t => t.id === "PQV.4")).toMatchObject({ verdict: "FAIL" });
});
