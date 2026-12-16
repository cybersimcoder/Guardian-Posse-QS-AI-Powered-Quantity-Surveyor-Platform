import { describe, expect, it } from "vitest";
import { isFreshPiReport, parseSignedFleetSnapshot } from "./piFleetPresence";

const now = Date.parse("2026-11-26T03:11:14.000Z");
const stamp = new Date(now - 1000).toISOString();
const node = (extra: Record<string, unknown> = {}) => ({
  nodeId: "operator-enrolled-alias", keyId: "public-key-1", role: "pentest", status: "online",
  lastIssuedAt: stamp, lastReceivedAt: stamp, lastVerifiedAt: stamp, receiptHash: "a".repeat(64), ...extra,
});
const snapshot = (nodes: unknown[], extra: Record<string, unknown> = {}) => ({
  nodes, freshnessSeconds: 150, capturedAt: new Date(now).toISOString(), ...extra,
});

describe("signed pentest fleet projection", () => {
  it("uses the signed role rather than one installation alias, retaining multiple identities", () => {
    const data = parseSignedFleetSnapshot(snapshot([node(), node({ nodeId: "another-pentest" })]), now, "mine");
    expect(data.nodes.map(n => n.nodeId)).toEqual(["operator-enrolled-alias", "another-pentest"]);
    expect(data.nodes.every(n => isFreshPiReport(n, data, now))).toBe(true);
    expect(isFreshPiReport(data.nodes[0]!, data, now + 151_000)).toBe(false);
  });
  it("does not treat API health, non-pentest nodes or revoked keys as pentest presence", () => {
    const data = parseSignedFleetSnapshot(snapshot([
      node({ role: "sovereign" }), node({ nodeId: "revoked", role: null, status: "revoked" }),
    ]), now, "mine");
    expect(data.nodes).toEqual([]);
  });
  it("retains enrolled but unclassified identities without inventing a signed role", () => {
    const data = parseSignedFleetSnapshot(snapshot([node({
      role: null, status: "enrolled", lastIssuedAt: null, lastReceivedAt: null,
      lastVerifiedAt: null, receiptHash: null,
    })]), now, "mine");
    expect(data.nodes[0]!.role).toBeNull();
    expect(isFreshPiReport(data.nodes[0]!, data, now)).toBe(false);
  });
  it("keeps unassigned and owner-bound records separate in the global projection", () => {
    const data = parseSignedFleetSnapshot(snapshot([
      node({ ownerId: null, ownership: "legacy-unscoped" }),
      node({ ownerId: "owner-a", ownership: "scoped" }),
    ]), now, "global");
    expect(data.nodes.map(n => n.ownership)).toEqual(["legacy-unscoped", "scoped"]);
  });
  it.each([
    { ownerId: null, ownership: "scoped" },
    { ownerId: "owner-a", ownership: "legacy-unscoped" },
    { ownership: undefined },
    { ownerId: null, ownership: "legacy-unscoped", keyId: null },
  ])("rejects incomplete or contradictory global ownership metadata: %j", extra => {
    expect(() => parseSignedFleetSnapshot(snapshot([node(extra)]), now, "global")).toThrow();
  });
  it.each([
    { receiptHash: null }, { lastReceivedAt: undefined }, { lastVerifiedAt: undefined },
    { lastVerifiedAt: new Date(now + 1000).toISOString() },
    { lastIssuedAt: new Date(now + 1000).toISOString() },
    { status: "enrolled" },
  ])("rejects malformed or future-dated matching evidence: %j", extra => {
    expect(() => parseSignedFleetSnapshot(snapshot([node(extra)]), now, "mine")).toThrow();
  });
  it.each([
    { capturedAt: new Date(now - 151_000).toISOString() },
    { capturedAt: new Date(now + 1).toISOString() },
    { freshnessSeconds: 151 },
  ])("rejects an invalid snapshot boundary: %j", extra => {
    expect(() => parseSignedFleetSnapshot(snapshot([node()], extra), now, "mine")).toThrow();
  });
  it("rejects duplicate identities instead of choosing an arbitrary receipt", () => {
    expect(() => parseSignedFleetSnapshot(snapshot([node(), node()]), now, "mine")).toThrow();
  });
});
