import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { clearOtherFleetCapabilityOwners, fetchFleetCapabilities, fleetCapabilityQueryKey, FleetRevisionConflict, parseFleetCapabilities, putFleetCapability, PRODUCT_IDS } from "./fleetCapabilityApi";
import { fleetBoardEntries, nodeLinkedEvents, pi2EvidenceForNode } from "./FleetCapabilityBoard";
import type { SignedFleet } from "./signedFleet";
import type { GovernanceEvent } from "./governanceChain";

const now = "2026-05-05T12:00:00.000Z";
const node = { nodeId: "pi1", label: "North rack", role: "sovereign", productIds: ["sovereign-pi"], revision: 2, updatedAt: now, retired: false };
const retired = { ...node, nodeId: "pi9", label: "Retired rack", revision: 4, retired: true };
const snapshot = {
  capturedAt: now, nodes: [node, retired],
  changes: [{ nodeId: "pi9", revision: 4, previousProductIds: ["sovereign-pi"], productIds: ["sovereign-pi"], action: "retire", changedAt: now }],
  catalog: PRODUCT_IDS.map(id => ({ id, label: id, controlBoundary: "Owner configuration only" })),
};
const signed: SignedFleet = {
  capturedAt: now, freshnessSeconds: 150,
  nodes: [
    { nodeId: "pi1", role: "sovereign", keyId: "key-1", lastVerifiedAt: now, lastReceivedAt: now, receiptHash: "hash", epochSeq: 1, payload: null, status: "online" },
    { nodeId: "pi2", role: "pentest", keyId: "key-2", lastVerifiedAt: null, lastReceivedAt: null, receiptHash: null, epochSeq: null, payload: null, status: "enrolled" },
  ],
};
afterEach(() => vi.unstubAllGlobals());

describe("owner capability contract", () => {
  it("rejects partial or invalid API responses rather than treating them as empty", () => {
    expect(parseFleetCapabilities(snapshot).nodes).toHaveLength(2);
    expect(parseFleetCapabilities({ ...snapshot, historyTruncated: true, changes: [{ ...snapshot.changes[0], actorSubject: "owner-7" }] }).historyTruncated).toBe(true);
    expect(() => parseFleetCapabilities({ ...snapshot, historyTruncated: "true" })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, changes: [{ ...snapshot.changes[0], actorSubject: 7 }] })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, catalog: undefined })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, changes: undefined })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, nodes: [{ ...node, productIds: ["unknown"] }] })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, nodes: [node, { ...node }] })).toThrow("Invalid");
    expect(() => parseFleetCapabilities({ ...snapshot, nodes: [{ ...node, revision: "2" }] })).toThrow("Invalid");
  });

  it("uses owner-specific cache keys and drops other owners or all data on logout", () => {
    const client = new QueryClient();
    client.setQueryData(fleetCapabilityQueryKey("owner-a"), snapshot);
    client.setQueryData(fleetCapabilityQueryKey("owner-b"), { ...snapshot, nodes: [] });
    clearOtherFleetCapabilityOwners(client, "owner-b");
    expect(client.getQueryData(fleetCapabilityQueryKey("owner-a"))).toBeUndefined();
    expect(client.getQueryData(fleetCapabilityQueryKey("owner-b"))).toBeDefined();
    clearOtherFleetCapabilityOwners(client, null);
    expect(client.getQueryData(fleetCapabilityQueryKey("owner-b"))).toBeUndefined();
  });

  it("fetches owner-scoped records with bearer credentials and fails on partial deployment", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...snapshot, changes: undefined }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchFleetCapabilities(async () => "owner-token")).rejects.toThrow("Invalid");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("telemetry/fleet-capabilities/mine"), {
      credentials: "include", headers: { Authorization: "Bearer owner-token" },
    });
    await expect(fetchFleetCapabilities(async () => null)).rejects.toThrow("Sign in");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends CAS revisions, detects conflicts, and validates returned node identity", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 409, ok: false });
    vi.stubGlobal("fetch", fetchMock);
    const draft = { label: "North rack", role: "sovereign", productIds: ["sovereign-pi"] as const, expectedRevision: 2, retired: true };
    await expect(putFleetCapability("pi1", { ...draft, productIds: [...draft.productIds] }, async () => "token")).rejects.toBeInstanceOf(FleetRevisionConflict);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ ...draft, productIds: ["sovereign-pi"] });
    fetchMock.mockResolvedValue({ status: 200, ok: true, json: async () => ({ node: { ...node, nodeId: "pi2" } }) });
    await expect(putFleetCapability("pi1", { ...draft, productIds: [...draft.productIds] }, async () => "token")).rejects.toThrow("Invalid");
  });
});

describe("source separation", () => {
  it("includes signed-only and planned-only nodes without promoting a plan to presence", () => {
    const entries = fleetBoardEntries(parseFleetCapabilities(snapshot), signed);
    expect(entries.map(entry => entry.id)).toEqual(["pi1", "pi2", "pi9"]);
    expect(entries.find(entry => entry.id === "pi2")?.config).toBeUndefined();
    expect(entries.find(entry => entry.id === "pi9")?.signed).toBeUndefined();
    expect(entries.find(entry => entry.id === "pi9")?.config?.retired).toBe(true);
    expect(fleetBoardEntries(parseFleetCapabilities(snapshot), undefined).find(entry => entry.id === "pi1")?.signed).toBeUndefined();
  });

  it("links only crypto receipts with exact trusted public node and public key, never Pi2 or reported key", () => {
    const base = { sourceClass: "pi_crypto_receipt", stage: "observed", trust: "accepted_crypto_verified", recordId: "r1", recordedAt: now, mappingStatus: "unmapped" } as GovernanceEvent;
    const events = [
      { ...base, publicNodeId: "pi1", publicKeyId: "key-1" },
      { ...base, recordId: "r2", publicNodeId: "pi1", publicKeyId: "other" },
      { ...base, recordId: "r3", publicNodeId: "pi2", publicKeyId: "key-1" },
      { ...base, recordId: "r4", nodeId: "pi1", keyId: "key-1" },
      { ...base, recordId: "r5", publicNodeId: "pi1", publicKeyId: "key-1", trust: "source_reported" },
      { ...base, recordId: "r6", publicNodeId: "pi1", keyId: "key-1" },
      { ...base, recordId: "r7", publicNodeId: "pi1", publicKeyId: "key-1", sourceClass: "pi2_signed_evidence", trust: "verified_signed_owner_bound_evidence" },
    ];
    expect(nodeLinkedEvents(events, signed.nodes[0])).toEqual([events[0]]);
    expect(nodeLinkedEvents(events, { ...signed.nodes[0], keyId: null })).toEqual([]);
  });

  it("associates historical Pi2 receipts only by exact configured node, trust and owner/campaign receipt fields", () => {
    const base = {
      sourceClass: "pi2_signed_evidence", trust: "verified_signed_owner_bound_evidence",
      nodeId: "pi3", campaignId: "campaign-a", receiptHash: "signed-hash", stage: "verified",
      recordedAt: now, recordId: "pi2-1", mappingStatus: "unmapped",
    } as GovernanceEvent;
    const entry = { id: "pi3", config: { ...parseFleetCapabilities(snapshot).nodes[0], nodeId: "pi3", productIds: ["pen-testing-pi"] as ["pen-testing-pi"] } };
    const events = [
      base,
      { ...base, recordId: "wrong-node", nodeId: "pi30" },
      { ...base, recordId: "wrong-trust", trust: "source_reported" },
      { ...base, recordId: "wrong-class", sourceClass: "pi_crypto_receipt" },
      { ...base, recordId: "no-campaign", campaignId: undefined },
      { ...base, recordId: "no-receipt", receiptHash: undefined },
    ];
    expect(pi2EvidenceForNode(events, entry)).toEqual([base]);
    expect(pi2EvidenceForNode(events, { ...entry, config: { ...entry.config, productIds: [] } })).toEqual([]);
    expect(pi2EvidenceForNode(events, { id: "pi3" })).toEqual([]);
  });
});