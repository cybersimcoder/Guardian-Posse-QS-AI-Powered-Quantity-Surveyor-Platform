import { describe, it, expect } from "vitest";
import { rbsaGate, rbsaTag, rbsaVerify } from "./ringBufferSequenceAttestation.js";

const KEY = "a".repeat(64);

describe("rbsaGate", () => {
  it("classifies the first frame fresh when within capacity", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 0, consumerSeq: 0, capacity: 4 }, null);
    expect(result.verdict).toBe("fresh");
    expect(result.producerLead).toBe(0);
  });

  it("classifies in-order delivery within capacity as fresh", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 5, consumerSeq: 2, capacity: 4 }, 1);
    expect(result.verdict).toBe("fresh");
    expect(result.producerLead).toBe(3);
  });

  it("flags a stale overwrite when producer lead exceeds capacity", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 10, consumerSeq: 2, capacity: 4 }, 1);
    expect(result.verdict).toBe("stale_overwritten");
    expect(result.producerLead).toBe(8);
  });

  it("flags a gap in consumer sequence as sequence_gap_or_reorder", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 5, consumerSeq: 3, capacity: 4 }, 1);
    expect(result.verdict).toBe("sequence_gap_or_reorder");
  });

  it("flags a duplicate/reorder consumer sequence", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 5, consumerSeq: 1, capacity: 4 }, 1);
    expect(result.verdict).toBe("sequence_gap_or_reorder");
  });

  it("rejects an impossible cursor pair (consumer ahead of producer)", () => {
    expect(() => rbsaGate({ producerSeqAtDelivery: 1, consumerSeq: 2, capacity: 4 }, 1)).toThrow();
  });

  it("rejects non-positive capacity", () => {
    expect(() => rbsaGate({ producerSeqAtDelivery: 1, consumerSeq: 1, capacity: 0 }, null)).toThrow();
  });

  it("sequencing fault takes priority over a would-be stale classification (RBSA.3)", () => {
    const result = rbsaGate({ producerSeqAtDelivery: 20, consumerSeq: 3, capacity: 4 }, 1);
    expect(result.verdict).toBe("sequence_gap_or_reorder");
  });
});

describe("rbsaTag / rbsaVerify", () => {
  const base = { producerSeqAtDelivery: 3, consumerSeq: 1, capacity: 4, contentHash: "deadbeef" };

  it("is deterministic for identical inputs", () => {
    expect(rbsaTag(KEY, base)).toBe(rbsaTag(KEY, base));
  });

  it("changes when producerSeqAtDelivery changes, all else equal", () => {
    expect(rbsaTag(KEY, base)).not.toBe(rbsaTag(KEY, { ...base, producerSeqAtDelivery: 4 }));
  });

  it("chains via prevTag", () => {
    const tag0 = rbsaTag(KEY, base);
    const tag1 = rbsaTag(KEY, { ...base, consumerSeq: 2, prevTag: tag0 });
    const tag1Broken = rbsaTag(KEY, { ...base, consumerSeq: 2, prevTag: "0".repeat(64) });
    expect(tag1).not.toBe(tag1Broken);
  });

  it("verifies a correctly computed tag and rejects a tampered one", () => {
    const tag = rbsaTag(KEY, base);
    expect(rbsaVerify(KEY, base, tag)).toBe(true);
    expect(rbsaVerify(KEY, { ...base, consumerSeq: 2 }, tag)).toBe(false);
  });
});
