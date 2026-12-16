import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { clearOtherGovernanceOwners, fetchGovernanceChain, filterGovernanceEvents, governanceQueryKey, hasQualifiedSignedEvidence, isHistoricalCampaignAuthorization, parseGovernanceChain, snapshotFreshness, type GovernanceEvent } from "./governanceChain";

const example = {
  capturedAt: "2026-06-01T12:00:00.000Z",
  freshnessSeconds: 30,
  events: [{
    sourceClass: "pi_signed_receipt",
    stage: "signed_evidence",
    trust: "verified",
    recordId: "receipt-1",
    recordedAt: "2026-06-01T11:59:59.000Z",
    roleReported: "sovereign",
    mappingStatus: "unmapped",
    requirementRefs: ["client-ref-1"],
    referenceStatus: "source_reported_unvalidated",
  }],
  gaps: [{ sourceClass: "edge_ai", transportStatus: "unavailable", provenanceStatus: "unavailable", detail: "Not integrated" }],
};

afterEach(() => vi.unstubAllGlobals());

describe("owner governance evidence", () => {
  it("accepts the contract but rejects fabricated mapped or malformed results", () => {
    expect(parseGovernanceChain(example).events[0].roleReported).toBe("sovereign");
    expect(() => parseGovernanceChain({ ...example, events: [{ ...example.events[0], mappingStatus: "mapped" }] })).toThrow();
    expect(() => parseGovernanceChain({ ...example, events: undefined })).toThrow();
    expect(parseGovernanceChain({ ...example, events: [{ ...example.events[0], publicNodeId: "pi1", publicKeyId: "verified-key" }] }).events[0].publicKeyId).toBe("verified-key");
    expect(() => parseGovernanceChain({ ...example, events: [{ ...example.events[0], publicKeyId: 8 }] })).toThrow("Invalid");
  });

  it("ages the snapshot from server capturedAt rather than last fetch time", () => {
    const chain = parseGovernanceChain(example);
    const captured = Date.parse(chain.capturedAt);
    expect(snapshotFreshness(chain, captured + 29_000)).toBe("current");
    expect(snapshotFreshness(chain, captured + 31_000)).toBe("stale");
    expect(snapshotFreshness(chain, captured - 1)).toBe("unknown");
  });

  it("sends Clerk bearer auth and credentials to the owner-scoped endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => example });
    vi.stubGlobal("fetch", fetchMock);
    await fetchGovernanceChain(async () => "clerk-token");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("telemetry/governance-chain/mine"),
      { credentials: "include", headers: { Authorization: "Bearer clerk-token" } },
    );
  });

  it("counts only the exact signed-source trust pairs, never Governor hash-chain receipts", () => {
    const base = example.events[0] as GovernanceEvent;
    const governor = { ...base, sourceClass: "governor_receipt", trust: "verified_signed_owner_bound_evidence", receiptHash: "hash" };
    expect(hasQualifiedSignedEvidence([governor])).toBe(false);
    expect(hasQualifiedSignedEvidence([{ ...base, sourceClass: "pi_crypto_receipt", trust: "source_unavailable" }])).toBe(false);
    expect(hasQualifiedSignedEvidence([{ ...base, sourceClass: "pi2_signed_evidence", trust: "accepted_crypto_verified" }])).toBe(false);
    expect(hasQualifiedSignedEvidence([{ ...base, sourceClass: "pi_crypto_receipt", trust: "accepted_crypto_verified" }])).toBe(true);
    expect(hasQualifiedSignedEvidence([{ ...base, sourceClass: "pi2_signed_evidence", trust: "verified_signed_owner_bound_evidence" }])).toBe(true);
  });

  it("filters exact identifiers inside a single source without joining on shared ID or time", () => {
    const base = example.events[0] as GovernanceEvent;
    const events = [
      { ...base, sourceClass: "pi_crypto_receipt", nodeId: "pi-1", campaignId: "c-1", proposalId: "p-1" },
      { ...base, sourceClass: "governor_receipt", nodeId: "pi-1", campaignId: "c-1", proposalId: "p-1" },
      { ...base, sourceClass: "pi_crypto_receipt", nodeId: "pi-10", campaignId: "c-10", proposalId: "p-10" },
    ];
    expect(filterGovernanceEvents(events, "pi_crypto_receipt", "nodeId", "pi-1")).toEqual([events[0]]);
    expect(filterGovernanceEvents(events, "pi_crypto_receipt", "campaignId", "c-1")).toEqual([events[0]]);
    expect(filterGovernanceEvents(events, "governor_receipt", "proposalId", "p-1")).toEqual([events[1]]);
    expect(filterGovernanceEvents(events, "", "nodeId", "pi-1")).toEqual([]);
  });

  it("retains partial-source gaps and optional Governor proof fields", () => {
    const response = parseGovernanceChain({
      ...example,
      events: [{ ...example.events[0], sourceClass: "governor_receipt", trust: "project_owner_governor_receipt", stage: "approved", projectId: "12", proposalId: "proposal-a", action: "deploy", outcome: "approved", agentId: "agent-a", toolId: "tool-a", policyDigest: "policy-hash", policyVersion: 3, payloadHash: "payload-hash", predecessorHash: "prior-hash" }],
      gaps: [{ sourceClass: "email_verification", transportStatus: "source_unavailable", provenanceStatus: "no_verified_email", detail: "No verified email provenance" }],
    });
    expect(response.events[0]).toMatchObject({ agentId: "agent-a", toolId: "tool-a", policyVersion: 3, predecessorHash: "prior-hash" });
    expect(response.gaps[0].transportStatus).toBe("source_unavailable");
    expect(() => parseGovernanceChain({ ...example, events: [{ ...example.events[0], policyVersion: 2.5 }] })).toThrow();
    expect(() => parseGovernanceChain({ ...example, events: [{ ...example.events[0], policyVersion: Infinity }] })).toThrow();
  });

  it("separates owner caches across account changes and a later remount", () => {
    const client = new QueryClient();
    client.setQueryData(governanceQueryKey("clerk:owner-a"), { ...example, events: [{ ...example.events[0], recordId: "private-a" }] });
    clearOtherGovernanceOwners(client, "clerk:owner-b");
    expect(client.getQueryData(governanceQueryKey("clerk:owner-a"))).toBeUndefined();
    expect(client.getQueryData(governanceQueryKey("clerk:owner-b"))).toBeUndefined();
    client.setQueryData(governanceQueryKey("clerk:owner-b"), example);
    // After unmount, a new authenticated mount clears the previous subject before using its key.
    clearOtherGovernanceOwners(client, "clerk:owner-c");
    expect(client.getQueryData(governanceQueryKey("clerk:owner-b"))).toBeUndefined();
    clearOtherGovernanceOwners(client, null);
    client.clear();
  });

  it("describes stopped or expired authorization as historical, not active", () => {
    const authorization = { ...example.events[0], sourceClass: "pi2_campaign_authorization", trust: "operator_approved_authorization" } as GovernanceEvent;
    expect(isHistoricalCampaignAuthorization({ ...authorization, stage: "stopped" })).toBe(true);
    expect(isHistoricalCampaignAuthorization({ ...authorization, stage: "expired" })).toBe(true);
    expect(isHistoricalCampaignAuthorization({ ...authorization, stage: "approved" })).toBe(false);
  });
});