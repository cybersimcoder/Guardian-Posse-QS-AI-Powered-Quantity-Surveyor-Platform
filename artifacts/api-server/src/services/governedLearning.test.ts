import { describe, expect, it } from "vitest";
import { buildStagedPosturePack, makeCandidate, reviewCandidate } from "./governedLearning.js";

const candidate = () => makeCandidate({
  ownerScope: "tenant-a", sourceClass: "verified-run", sourceType: "legal_verify_run", sourceId: "run-a",
  evidenceStatus: "hash-recorded",
  evidenceRefs: ["output-hash"], dataHash: "input-hash", configHash: "config-hash", modelHash: null,
});
const activeTarget = { target_id: "smt_target-a", owner_scope: "tenant-a", key_fingerprint: "sha256:target", status: "ACTIVE" };

describe("governed learning contract", () => {
  it("is metadata-only and deterministic, with no raw source content", () => {
    const a = candidate();
    const b = candidate();
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toContain("question");
    expect(JSON.stringify(a)).not.toContain("feedbackDetails");
  });
  it("only permits approval or rejection reviews and says approval is not correctness", () => {
    expect(() => reviewCandidate(candidate(), "not-evidence-of-correctness", "admin")).toThrow();
    const approved = reviewCandidate(candidate(), "approved-for-preparation", "admin");
    expect(approved.reviewRecord?.correctnessCertification).toBe("not-evidence-of-correctness");
  });
  it("binds deterministic staged bytes to an active same-tenant target", () => {
    const approved = reviewCandidate(candidate(), "approved-for-preparation", "admin");
    const a = buildStagedPosturePack(approved, activeTarget);
    const b = buildStagedPosturePack(approved, activeTarget);
    expect(a.canonicalStagedBytesHash).toBe(b.canonicalStagedBytesHash);
    expect(a.receiptState).toBe("STAGED");
    expect(a.readiness).toBe("NOT_OBSERVED");
    expect(() => buildStagedPosturePack(approved, { ...activeTarget, owner_scope: "tenant-b" })).toThrow();
    expect(() => buildStagedPosturePack(approved, { ...activeTarget, status: "REVOKED" })).toThrow();
  });
  it("does not overclaim readiness absent explicit all-ready imported probes", () => {
    const approved = reviewCandidate(candidate(), "approved-for-preparation", "admin");
    const noProbes = buildStagedPosturePack(approved, activeTarget, {
      preparation_id: "prep", status: "ACTIVE", request_json: {}, receipt_json: { integrity: { status: "verified" } },
    });
    expect(noProbes.readiness).toBe("NOT_OBSERVED");
    const ready = buildStagedPosturePack(approved, activeTarget, {
      preparation_id: "prep", status: "ACTIVE", request_json: {}, receipt_json: { readiness: { probes: [{ ready: true }] } },
    });
    expect(ready.readiness).toBe("OBSERVED_READY");
  });
  it("binds immutable imported preparation evidence into the staged-byte hash", () => {
    const approved = reviewCandidate(candidate(), "approved-for-preparation", "admin");
    const basePreparation = {
      preparation_id: "prep",
      status: "ACTIVE",
      request_json: {},
      receipt_json: { readiness: { probes: [{ ready: true }] } },
      linkedEvidence: {
        receiptDigest: "sha256:receipt-a",
        modelOrRuntimeDigest: "sha256:model-a",
        receiptKeyFingerprint: "sha256:key-a",
        receiptSignatureSha256: "signature-a",
      },
    };
    const first = buildStagedPosturePack(approved, activeTarget, basePreparation);
    const changed = buildStagedPosturePack(approved, activeTarget, {
      ...basePreparation,
      linkedEvidence: { ...basePreparation.linkedEvidence, receiptSignatureSha256: "signature-b" },
    });
    expect(first.linkedPreparationEvidence).toEqual(basePreparation.linkedEvidence);
    expect(first.canonicalStagedBytesHash).not.toBe(changed.canonicalStagedBytesHash);
  });
});