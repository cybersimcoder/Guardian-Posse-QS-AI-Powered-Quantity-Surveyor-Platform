import { afterEach, describe, expect, it, vi } from "vitest";
import { effectiveSignedStatus, fetchSignedFleet, hasSignedEvidence, parseSignedFleet, signedPayloadFacts, type SignedFleetNode } from "../signedFleet";

const t = "2026-01-01T00:00:00.000Z";
const node: SignedFleetNode = {
  nodeId: "pi-sovereign", role: "sovereign", keyId: "key-21", lastVerifiedAt: t,
  lastReceivedAt: t, receiptHash: "abc123", epochSeq: 12,
  payload: { health: { temperatureC: 47.2 }, role: "sovereign" }, status: "online",
};
const fleet = { nodes: [node], freshnessSeconds: 150, capturedAt: t };

afterEach(() => vi.restoreAllMocks());

describe("signed fleet evidence", () => {
  it("fetches the authenticated signed-fleet contract, including cookies", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(fleet), { status: 200 }));
    await expect(fetchSignedFleet(vi.fn().mockResolvedValue("clerk-token"))).resolves.toEqual(fleet);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/telemetry\/signed-fleet\/mine$/), {
      credentials: "include", headers: { Authorization: "Bearer clerk-token" },
    });
  });
  it("rejects malformed responses instead of replacing failed data with a false zero", () => {
    expect(() => parseSignedFleet({ nodes: null, capturedAt: t, freshnessSeconds: 150 })).toThrow();
    expect(() => parseSignedFleet({ ...fleet, nodes: [{ nodeId: "pi", status: "unknown" }] })).toThrow();
  });
  it("requires enrolled key or verified receipt, not a manual timestamp", () => {
    expect(hasSignedEvidence({ ...node, keyId: null, receiptHash: null, lastVerifiedAt: null })).toBe(false);
    expect(hasSignedEvidence({ ...node, keyId: null })).toBe(true);
    expect(hasSignedEvidence({ ...node, receiptHash: null })).toBe(true);
  });
  it("expires online state locally without waiting for another network poll", () => {
    const now = Date.parse(t);
    expect(effectiveSignedStatus(node, 150, now + 149_000, t)).toBe("online");
    expect(effectiveSignedStatus(node, 150, now + 151_000, t)).toBe("stale");
    expect(effectiveSignedStatus({ ...node, status: "stale" }, 150, now, t)).toBe("stale");
    expect(effectiveSignedStatus({ ...node, lastVerifiedAt: null, receiptHash: null }, 150, now, t)).toBe("enrolled");
  });
  it("surfaces only bounded real payload facts and no synthetic measurements", () => {
    expect(signedPayloadFacts(node.payload)).toEqual([
      { label: "health / temperatureC", value: "47.2" },
      { label: "role", value: "sovereign" },
    ]);
    expect(signedPayloadFacts(null)).toEqual([]);
  });
});