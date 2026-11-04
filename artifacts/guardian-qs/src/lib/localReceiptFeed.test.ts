import { describe, expect, it } from "vitest";
import { mergeLocalReceiptFeed } from "./localReceiptFeed";
import type { LocalSignedFleet } from "./localSignedFleet";
const snapshot = (hash = "a".repeat(64), hubId = "local-hub"): LocalSignedFleet => ({
  capturedAt: new Date().toISOString(), freshnessSeconds: 150,
  hub: { hubId, observedAt: new Date().toISOString(), source: "local_hub_verified_receipt_database" },
  nodes: [{ nodeId: "pi1", keyId: "key1", role: "sovereign", status: "online", receiptHash: hash,
    lastIssuedAt: new Date().toISOString(), lastReceivedAt: new Date().toISOString(),
    lastVerifiedAt: new Date().toISOString(), payload: { health: { cpuPct: 10 } } }],
});
describe("local session receipt observations", () => {
  it("deduplicates polls but keeps changed receipts without retaining raw payload", () => {
    const first = mergeLocalReceiptFeed(null, "owner-a", snapshot());
    const same = mergeLocalReceiptFeed(first, "owner-a", snapshot());
    expect(same.observations).toHaveLength(1);
    const next = mergeLocalReceiptFeed(same, "owner-a", snapshot("b".repeat(64)));
    expect(next.observations).toHaveLength(2);
    expect(next.observations[0]).not.toHaveProperty("payload");
  });
  it("never mixes owners or Hub identities", () => {
    const first = mergeLocalReceiptFeed(null, "owner-a", snapshot());
    expect(mergeLocalReceiptFeed(first, "owner-b", snapshot("b".repeat(64))).observations).toHaveLength(1);
    expect(mergeLocalReceiptFeed(first, "owner-a", snapshot("b".repeat(64), "other-hub")).observations).toHaveLength(1);
  });
  it("skips incomplete verified-receipt records and bounds session retention", () => {
    const incomplete = snapshot(); incomplete.nodes[0].lastVerifiedAt = null;
    expect(mergeLocalReceiptFeed(null, "owner-a", incomplete).observations).toEqual([]);
    let feed = mergeLocalReceiptFeed(null, "owner-a", snapshot());
    for (let i = 0; i < 60; i++) feed = mergeLocalReceiptFeed(feed, "owner-a", snapshot(i.toString(16).padStart(64, "0")));
    expect(feed.observations).toHaveLength(50);
  });
});
