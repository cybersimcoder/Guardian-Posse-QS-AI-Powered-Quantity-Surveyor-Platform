import { describe, expect, it } from "vitest";
import { localReceiptStatus, parseLocalSignedFleet } from "../localSignedFleet";
const now = Date.now();
const time = new Date(now).toISOString();
function fixture() {
  return {
    capturedAt: time, freshnessSeconds: 150,
    hub: { hubId: "test-hub", observedAt: time, source: "local_hub_verified_receipt_database" },
    nodes: [{ nodeId: "scoped-pi:test", keyId: "test-key", role: "sovereign", status: "online",
      lastIssuedAt: time, lastReceivedAt: time, lastVerifiedAt: time, receiptHash: "a".repeat(64),
      payload: { health: { cpuPct: 10 } } }],
  };
}
describe("local Hub signed receipt evidence", () => {
  it("requires an explicit local Hub source, not a generic/cloud fleet", () => {
    const value = fixture();
    expect(parseLocalSignedFleet(value).nodes).toHaveLength(1);
    expect(() => parseLocalSignedFleet({ ...value, hub: undefined })).toThrow();
    expect(() => parseLocalSignedFleet({ ...value, hub: { ...value.hub, source: "cloud" } })).toThrow();
  });
  it("only reports fresh matching evidence", () => {
    const value = parseLocalSignedFleet(fixture());
    expect(localReceiptStatus(value.nodes[0], value, now)).toBe("reporting");
    expect(localReceiptStatus(value.nodes[0], value, now + 151_000)).toBe("unknown");
    expect(localReceiptStatus(value.nodes[0], value, now - 1)).toBe("unknown");
  });
  it("a late old receipt is stale, not current online presence", () => {
    const raw = fixture();
    raw.nodes[0].lastIssuedAt = new Date(now - 600_000).toISOString();
    const value = parseLocalSignedFleet(raw);
    expect(localReceiptStatus(value.nodes[0], value, now)).toBe("stale signed receipt");
  });
  it("an active key without a receipt does not prove reporting", () => {
    const value = parseLocalSignedFleet(fixture());
    expect(localReceiptStatus({ ...value.nodes[0], receiptHash: null, lastIssuedAt: null }, value, now))
      .toBe("enrolled / no verified receipt");
  });
  it("rejects malformed statuses, hashes and clock fields", () => {
    for (const patch of [{ status: "secure" }, { receiptHash: "invalid" }, { lastIssuedAt: "bad" }]) {
      const value = fixture();
      expect(() => parseLocalSignedFleet({ ...value, nodes: [{ ...value.nodes[0], ...patch }] })).toThrow();
    }
  });
});