import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { clearOtherPcmCyberOwners, fetchPcmCyberActions, parsePcmCyberActions, pcmCyberActionsQueryKey, pcmCyberFreshness } from "./pcmCyberActions";

const denied = {
  recordId: "receipt-9",
  eventType: "denied",
  sourceClass: "pi2_command_lifecycle",
  campaignId: "campaign-7",
  cmdId: "cmd-2",
  occurredAt: "2026-06-01T12:00:00.000Z",
  trust: "server_recorded_hash_chain",
  mappingStatus: "unlinked",
};
const example = {
  capturedAt: "2026-06-01T12:00:00.000Z",
  freshnessSeconds: 150,
  buckets: { blocked: [denied, { ...denied, recordId: "receipt-10", eventType: "stop" }], quarantined: [], sandboxed: [] },
  gaps: [
    { bucket: "quarantined", sourceClass: "pi2_command_lifecycle", status: "not_linked", detail: "No quarantine evidence" },
    { bucket: "sandboxed", sourceClass: "pi2_command_lifecycle", status: "not_evidenced", detail: "No sandbox evidence" },
  ],
};
afterEach(() => vi.unstubAllGlobals());

describe("PCM cybersecurity owner action contract", () => {
  it("preserves denied versus historical stop and exact IDs", () => {
    const result = parsePcmCyberActions(example);
    expect(result.buckets.blocked.map(a => a.eventType)).toEqual(["denied", "stop"]);
    expect(result.buckets.blocked[0]).toMatchObject({ recordId: "receipt-9", campaignId: "campaign-7", cmdId: "cmd-2" });
    expect(result.buckets.quarantined).toEqual([]);
    expect(result.gaps).toHaveLength(2);
  });
  it("rejects malformed or overstated evidence, not treating it as empty", () => {
    expect(() => parsePcmCyberActions({ ...example, buckets: undefined })).toThrow();
    expect(() => parsePcmCyberActions({ ...example, freshnessSeconds: "150" })).toThrow();
    expect(() => parsePcmCyberActions({ ...example, buckets: { ...example.buckets, blocked: [{ ...denied, mappingStatus: "linked" }] } })).toThrow();
    expect(() => parsePcmCyberActions({ ...example, buckets: { ...example.buckets, blocked: [{ ...denied, trust: "signed" }] } })).toThrow();
    expect(() => parsePcmCyberActions({ ...example, buckets: { ...example.buckets, quarantined: [denied] } })).toThrow();
    expect(() => parsePcmCyberActions({ ...example, gaps: [{ bucket: "invalid", sourceClass: "x", status: "y", detail: "z" }] })).toThrow();
  });
  it("calculates freshness from the server capture time", () => {
    const snapshot = parsePcmCyberActions(example);
    const time = Date.parse(snapshot.capturedAt);
    expect(pcmCyberFreshness(snapshot, time + 150_000)).toBe("current");
    expect(pcmCyberFreshness(snapshot, time + 150_001)).toBe("stale");
    expect(pcmCyberFreshness(snapshot, time - 1)).toBe("unknown");
  });
  it("requires Clerk token and sends cookie credentials to mine endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => example });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchPcmCyberActions(async () => null)).rejects.toThrow("Sign in");
    expect(fetchMock).not.toHaveBeenCalled();
    await fetchPcmCyberActions(async () => "token");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("telemetry/pcm-cyber-actions/mine"),
      expect.objectContaining({ credentials: "include", headers: { Authorization: "Bearer token" } }));
  });
  it("isolates account cache and clears it on account change and sign-out", () => {
    const client = new QueryClient();
    client.setQueryData(pcmCyberActionsQueryKey("owner-a"), example);
    clearOtherPcmCyberOwners(client, "owner-b");
    expect(client.getQueryData(pcmCyberActionsQueryKey("owner-a"))).toBeUndefined();
    client.setQueryData(pcmCyberActionsQueryKey("owner-b"), example);
    clearOtherPcmCyberOwners(client, null);
    expect(client.getQueryData(pcmCyberActionsQueryKey("owner-b"))).toBeUndefined();
    client.clear();
  });
});