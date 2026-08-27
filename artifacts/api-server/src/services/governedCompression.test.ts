import { describe, expect, it } from "vitest";
import { runGovernedCompressionTrial } from "./governedCompression.js";

describe("governed Nucleus compression trials", () => {
  it("reports exact byte recovery and a bounded non-delivery trial receipt for GP-owned payloads", () => {
    const canonicalPayload = JSON.stringify({ posture: "reviewed", mappings: ["AC-1", "AC-2", "AC-2"] });
    const report = runGovernedCompressionTrial({
      payloadClass: "gp-owned-posture-pack",
      canonicalPayload,
    });
    expect(report.originalBytes).toBe(Buffer.byteLength(canonicalPayload));
    expect(report.roundTrip).toBe("passed");
    expect(report.trialReceipt?.byteForByteRoundTrip).toBe(true);
    expect(report.trialReceipt?.deliveryStatus).toBe("NOT_DELIVERED");
    expect(report.trialReceipt?.claimScope).toContain("no durable delivery");
    expect(report.codecFingerprint).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it("fails closed and withholds a trial receipt when decode bytes drift", () => {
    const report = runGovernedCompressionTrial(
      { payloadClass: "gp-owned-evidence-metadata", canonicalPayload: "{\"evidence\":\"hash-only\"}" },
      {
        encode: (value) => ({
          compressed: Buffer.from(value).toString("base64"),
          originalBytes: Buffer.byteLength(value),
          compressedBytes: Buffer.byteLength(value),
          receiptId: "encoder",
          strategy: "raw-passthrough",
        }),
        decode: () => ({ data: "{\"evidence\":\"changed\"}", receiptId: "decoder" }),
      },
    );
    expect(report.roundTrip).toBe("failed");
    expect(report.trialReceipt).toBeNull();
  });

  it("rejects AtomBeam or NeurPac payload labels instead of relabeling third-party IP", () => {
    expect(() => runGovernedCompressionTrial({
      payloadClass: "atombeam-neurpac" as never,
      canonicalPayload: "{}",
    })).toThrow(/Guardian Posse-owned/);
  });
});