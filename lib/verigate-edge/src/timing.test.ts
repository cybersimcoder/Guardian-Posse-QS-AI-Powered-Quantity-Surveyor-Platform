import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { hashInput, verifyReceiptDigest } from "@workspace/verigate-contract";
import { EdgeVerifier } from "./verifier.js";
import { DEFAULT_CONFIG } from "./registry.js";
import { makeTrack } from "./synthetic.js";

describe("complete receipt timing", () => {
  it("native SHA-256 preserves canonical payload hashes and portable receipt verification", () => {
    const envelope = makeTrack("clean");
    const native = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
    const result = new EdgeVerifier(DEFAULT_CONFIG, native).verify(envelope);
    expect(result.receipt.inputHash).toBe(hashInput(envelope));
    expect(verifyReceiptDigest(result.receipt)).toBe(true);
    const portable = new EdgeVerifier().verify(envelope);
    expect(result.receipt.verdict).toBe(portable.receipt.verdict);
    expect(result.receipt.checksRun).toEqual(portable.receipt.checksRun);
    expect(result.receipt.formalAssertions).toEqual(portable.receipt.formalAssertions);
  });
  it("includes receipt assembly/hash while preserving the digest-bound checks timing", () => {
    const clock = vi.spyOn(performance, "now")
      .mockReturnValueOnce(0).mockReturnValueOnce(0.01).mockReturnValueOnce(2);
    try {
      const result = new EdgeVerifier().verify(makeTrack("clean"));
      expect(result.receipt.latencyMicros).toBe(10);
      expect(result.timing.checksMicros).toBe(10);
      expect(result.timing.totalMicros).toBe(2000);
      expect(result.timing.withinBudget).toBe(false);
      expect(verifyReceiptDigest(result.receipt)).toBe(true);
    } finally { clock.mockRestore(); }
  });
  it("treats exactly 1 ms as outside a strict sub-1 ms budget", () => {
    const clock = vi.spyOn(performance, "now")
      .mockReturnValueOnce(0).mockReturnValueOnce(0.01).mockReturnValueOnce(1);
    try {
      expect(new EdgeVerifier({ ...DEFAULT_CONFIG, fastPathBudgetMicros: 1000 })
        .verify(makeTrack("clean")).timing.withinBudget).toBe(false);
    } finally { clock.mockRestore(); }
  });
});
