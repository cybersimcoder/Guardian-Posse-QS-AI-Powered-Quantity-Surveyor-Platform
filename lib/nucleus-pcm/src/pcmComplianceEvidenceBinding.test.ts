import { describe, it, expect } from "vitest";
import {
  classifyClaim,
  ComplianceEvidenceChain,
  verifyPcebChain,
  PCEB_GENESIS_TAG,
  type ComplianceEvidenceClaim,
} from "./pcmComplianceEvidenceBinding.js";

function claim(overrides: Partial<ComplianceEvidenceClaim> = {}): ComplianceEvidenceClaim {
  return {
    standard: "NIST SP 800-171 Rev. 2",
    controlId: "3.13.11",
    relevance: "evidenced",
    sourceInvention: "CRTA (#01)",
    evidenceArtifactHash: "a".repeat(64),
    claimedAtMs: 1_700_000_000_000,
    ...overrides,
  };
}

describe("classifyClaim (PCEB.1 — classification soundness)", () => {
  it("valid: evidenced with a hash", () => {
    expect(classifyClaim(claim())).toBe("valid");
  });

  it("valid: governs with no hash", () => {
    expect(classifyClaim(claim({ relevance: "governs", evidenceArtifactHash: undefined }))).toBe("valid");
  });

  it("valid: gated with no hash", () => {
    expect(classifyClaim(claim({ relevance: "gated", evidenceArtifactHash: undefined }))).toBe("valid");
  });

  it("missing-evidence: evidenced with no hash", () => {
    expect(classifyClaim(claim({ evidenceArtifactHash: undefined }))).toBe("missing-evidence");
  });

  it("missing-evidence: evidenced with an empty-string hash", () => {
    expect(classifyClaim(claim({ evidenceArtifactHash: "" }))).toBe("missing-evidence");
  });

  it("unauthorized-evidence: governs with a hash", () => {
    expect(classifyClaim(claim({ relevance: "governs" }))).toBe("unauthorized-evidence");
  });

  it("unauthorized-evidence: gated with a hash", () => {
    expect(classifyClaim(claim({ relevance: "gated" }))).toBe("unauthorized-evidence");
  });

  it("exhaustive: every relevance x hash-presence combination classifies", () => {
    const relevances: ComplianceEvidenceClaim["relevance"][] = ["governs", "evidenced", "gated"];
    for (const relevance of relevances) {
      for (const hash of [undefined, "b".repeat(64)]) {
        const result = classifyClaim(claim({ relevance, evidenceArtifactHash: hash }));
        expect(["valid", "missing-evidence", "unauthorized-evidence"]).toContain(result);
      }
    }
  });
});

describe("ComplianceEvidenceChain.bind (PCEB.2 — binding soundness)", () => {
  it("emits a receipt and advances the head for a valid claim", () => {
    const chain = new ComplianceEvidenceChain();
    expect(chain.headTag()).toBe(PCEB_GENESIS_TAG);

    const result = chain.bind(claim());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.receipt.prevPcebTag).toBe(PCEB_GENESIS_TAG);
      expect(result.receipt.pcebTag).not.toBe(PCEB_GENESIS_TAG);
    }
    expect(chain.headTag()).not.toBe(PCEB_GENESIS_TAG);
    expect(chain.receipts).toHaveLength(1);
  });

  it("rejects a missing-evidence claim without advancing the head", () => {
    const chain = new ComplianceEvidenceChain();
    const before = chain.headTag();
    const result = chain.bind(claim({ evidenceArtifactHash: undefined }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.classification).toBe("missing-evidence");
    expect(chain.headTag()).toBe(before);
    expect(chain.receipts).toHaveLength(0);
  });

  it("rejects an unauthorized-evidence claim without advancing the head", () => {
    const chain = new ComplianceEvidenceChain();
    const before = chain.headTag();
    const result = chain.bind(claim({ relevance: "governs" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.classification).toBe("unauthorized-evidence");
    expect(chain.headTag()).toBe(before);
    expect(chain.receipts).toHaveLength(0);
  });

  it("chains multiple valid claims, each binding to the prior tag", () => {
    const chain = new ComplianceEvidenceChain();
    const r1 = chain.bind(claim({ controlId: "3.13.11" }));
    const r2 = chain.bind(claim({ controlId: "3.3.1", sourceInvention: "AHAC (#45)" }));
    expect(r1.ok && r2.ok).toBe(true);
    if (r1.ok && r2.ok) {
      expect(r2.receipt.prevPcebTag).toBe(r1.receipt.pcebTag);
    }
  });

  it("produces different tags for an HMAC-keyed vs unkeyed chain over the same claim", () => {
    const unkeyed = new ComplianceEvidenceChain();
    const keyed = new ComplianceEvidenceChain({ hmacKey: "aa".repeat(16) });
    const a = unkeyed.bind(claim());
    const b = keyed.bind(claim());
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.receipt.pcebTag).not.toBe(b.receipt.pcebTag);
    }
  });
});

describe("verifyPcebChain", () => {
  it("verifies a clean chain", () => {
    const chain = new ComplianceEvidenceChain({ hmacKey: "bb".repeat(16) });
    chain.bind(claim({ controlId: "3.13.11" }));
    chain.bind(claim({ controlId: "CC6.1", standard: "SOC 2 Type II", sourceInvention: "AHAC (#45)" }));

    const result = verifyPcebChain(chain.receipts, { hmacKey: "bb".repeat(16) });
    expect(result.valid).toBe(true);
    expect(result.brokenAtIndex).toBeNull();
  });

  it("detects a tampered claim field", () => {
    const chain = new ComplianceEvidenceChain();
    chain.bind(claim());
    const tampered = [{ ...chain.receipts[0]!, claim: { ...chain.receipts[0]!.claim, controlId: "TAMPERED" } }];

    const result = verifyPcebChain(tampered);
    expect(result.valid).toBe(false);
    expect(result.brokenAtIndex).toBe(0);
  });

  it("detects a broken prevPcebTag link", () => {
    const chain = new ComplianceEvidenceChain();
    chain.bind(claim({ controlId: "A" }));
    chain.bind(claim({ controlId: "B" }));
    const tampered = [chain.receipts[1]!, chain.receipts[0]!];

    const result = verifyPcebChain(tampered);
    expect(result.valid).toBe(false);
  });

  it("rejects a receipt log containing an unwitnessed invalid claim", () => {
    const chain = new ComplianceEvidenceChain();
    chain.bind(claim());
    const forged = [{
      claim: claim({ relevance: "governs" }),
      prevPcebTag: PCEB_GENESIS_TAG,
      pcebTag: "forged-tag",
    }];

    const result = verifyPcebChain(forged);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("does not classify as valid");
  });
});
