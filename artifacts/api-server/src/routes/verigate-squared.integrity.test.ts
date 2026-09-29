import { describe, expect, it } from "vitest";
import { analyzeRecords, verifyV2ChainIntegrity, verifyV2ReceiptIntegrity } from "./verigate-squared.js";

describe("VeriGate² receipt field consistency", () => {
  const makeRun = () => analyzeRecords([
    { source: "node-a", seq: 1, timestamp: "2026-09-29T12:00:00Z", value: 10 },
    { source: "node-b", seq: 7, timestamp: "2026-09-29T12:00:01Z", value: 12 },
    { source: "node-a", seq: 2, timestamp: "2026-09-29T12:00:02Z", value: 11 },
  ], "test", "test-run");

  it("retains the full payload hash, predecessor and epoch needed to check the linked fields", () => {
    const receipts = makeRun();
    expect(receipts[0].payload_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(receipts[0].crta_tag).toMatch(/^[a-f0-9]{32}$/);
    expect(receipts[0].prev_tag).toBe("GENESIS");
    expect(receipts[1].prev_tag).toBe("GENESIS");
    expect(receipts[2].prev_tag).toBe(receipts[0].crta_tag);
    expect(receipts[0].gate_a.handshake_epoch).toEqual(expect.any(Number));
    expect(verifyV2ChainIntegrity(receipts)).toBe(true);
  });

  it("rejects tampered tags, handshake epochs, hashes and broken stream linkage", () => {
    const original = makeRun();
    const tamper = (change: (receipts: typeof original) => void) => {
      const receipts = structuredClone(original);
      change(receipts);
      expect(verifyV2ChainIntegrity(receipts)).toBe(false);
    };
    tamper(receipts => { receipts[2].payload_hash = "f".repeat(64); });
    tamper(receipts => { receipts[2].gate_a.handshake_epoch! += 1; });
    tamper(receipts => { receipts[2].prev_tag = "0".repeat(32); });
    tamper(receipts => { receipts[2].crta_tag = receipts[0].crta_tag; });
    expect(verifyV2ReceiptIntegrity({ ...original[0], crta_tag: "0".repeat(32) })).toBe(false);
  });

  it("does not accept old display-truncated fields as a valid receipt", () => {
    const old = makeRun()[0];
    old.payload_hash = old.payload_hash.slice(0, 32);
    old.crta_tag = old.crta_tag.slice(0, 16);
    delete old.gate_a.handshake_epoch;
    expect(verifyV2ReceiptIntegrity(old)).toBe(false);
  });

  it("binds nested record values instead of hashing only top-level fields", () => {
    const first = analyzeRecords([{ source: "node-a", seq: 1, reading: { value: 10 } }], "test", "one");
    const altered = analyzeRecords([{ source: "node-a", seq: 1, reading: { value: 11 } }], "test", "two");
    expect(first[0].payload_hash).not.toBe(altered[0].payload_hash);
  });
});