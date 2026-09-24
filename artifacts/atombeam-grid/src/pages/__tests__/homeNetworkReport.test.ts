import { describe, expect, it } from "vitest";
import { createHomeNetworkReport } from "../homeNetworkReport";

const posture = {
  hnsvb_receipt: "persisted-bridge-receipt",
  hnszn_receipt: "persisted-zone-receipt",
  hnsgm_receipt: "",
  hnsgf_receipt: null,
};

describe("home network evidence report", () => {
  it("hashes only non-empty API receipt text and produces a stable report digest", async () => {
    const first = await createHomeNetworkReport("HOME-TEST", posture, [
      { event_type: "deployed", layer: "L1-L7", receipt: "persisted-event-receipt", created_at: "2025-01-01T00:00:00.000Z" },
      { event_type: "note", layer: "L2", receipt: null, created_at: "2025-01-02T00:00:00.000Z" },
    ], "2025-01-03T00:00:00.000Z");
    const repeat = await createHomeNetworkReport("HOME-TEST", posture, [
      { event_type: "deployed", layer: "L1-L7", receipt: "persisted-event-receipt", created_at: "2025-01-01T00:00:00.000Z" },
      { event_type: "note", layer: "L2", receipt: null, created_at: "2025-01-02T00:00:00.000Z" },
    ], "2026-01-03T00:00:00.000Z");

    expect(first.receiptRecords.map(record => record.receiptText)).toEqual([
      "persisted-bridge-receipt",
      "persisted-zone-receipt",
      "persisted-event-receipt",
    ]);
    expect(first.receiptRecords[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(first.reportDigest.value).toBe(repeat.reportDigest.value);
    expect(first.evidenceStatus).toContain("not signature verification");
    expect(first.piLiveness).toContain("Not established");
  });

  it("changes the report digest when persisted evidence changes", async () => {
    const original = await createHomeNetworkReport("HOME-TEST", posture, []);
    const changed = await createHomeNetworkReport("HOME-TEST", {
      ...posture,
      hnsvb_receipt: "different-persisted-receipt",
    }, []);
    expect(changed.reportDigest.value).not.toBe(original.reportDigest.value);
  });
});