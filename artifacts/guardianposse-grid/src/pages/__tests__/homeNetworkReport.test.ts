import { afterEach, describe, expect, it, vi } from "vitest";
import { createHomeNetworkReport, requestHomeNetworkPiSnapshot } from "../homeNetworkReport";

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
    ], null, "2025-01-03T00:00:00.000Z");
    const repeat = await createHomeNetworkReport("HOME-TEST", posture, [
      { event_type: "deployed", layer: "L1-L7", receipt: "persisted-event-receipt", created_at: "2025-01-01T00:00:00.000Z" },
      { event_type: "note", layer: "L2", receipt: null, created_at: "2025-01-02T00:00:00.000Z" },
    ], null, "2026-01-03T00:00:00.000Z");

    expect(first.receiptRecords.map(record => record.receiptText)).toEqual([
      "persisted-bridge-receipt",
      "persisted-zone-receipt",
      "persisted-event-receipt",
    ]);
    expect(first.receiptRecords[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(first.schemaVersion).toBe(2);
    expect(first.reportDigest.value).toBe(repeat.reportDigest.value);
    expect(first.evidenceStatus).toContain("not signature verification");
    expect(first.piLiveness.status).toBe("unlinked");
  });

  it("changes the report digest when persisted evidence changes", async () => {
    const original = await createHomeNetworkReport("HOME-TEST", posture, [], null);
    const changed = await createHomeNetworkReport("HOME-TEST", {
      ...posture,
      hnsvb_receipt: "different-persisted-receipt",
    }, [], null);
    expect(changed.reportDigest.value).not.toBe(original.reportDigest.value);
  });

  it("includes reporting Pi fields and downgrades an expired reporting snapshot to stale", async () => {
    const snapshot = {
      nodeId: "pi-node-7",
      status: "reporting" as const,
      receiptHash: "receipt-hash-7",
      capturedAt: "2025-01-03T00:00:00.000Z",
      lastVerifiedAt: "2025-01-02T23:59:59.000Z",
      freshnessSeconds: 150,
    };
    const current = await createHomeNetworkReport("HOME-TEST", posture, [], snapshot, "2025-01-03T00:00:30.000Z");
    const expired = await createHomeNetworkReport("HOME-TEST", posture, [], snapshot, "2025-01-03T00:02:31.000Z");

    expect(current.piLiveness).toMatchObject({
      homeId: "HOME-TEST",
      status: "reporting",
      nodeId: "pi-node-7",
      receiptHash: "receipt-hash-7",
      capturedAt: snapshot.capturedAt,
      lastVerifiedAt: snapshot.lastVerifiedAt,
      freshnessSeconds: 150,
      source: { endpoint: "GET hns/office/HOME-TEST/pi" },
    });
    expect(current.piLiveness.source.assertion).toContain("not browser");
    expect(expired.piLiveness.status).toBe("stale");
    expect(expired.reportDigest.value).not.toBe(current.reportDigest.value);
  });

  it("changes the report digest when API-asserted Pi evidence changes", async () => {
    const snapshot = {
      nodeId: "pi-node-7",
      status: "reporting" as const,
      receiptHash: "receipt-hash-7",
      capturedAt: "2025-01-03T00:00:00.000Z",
      lastVerifiedAt: "2025-01-02T23:59:59.000Z",
      freshnessSeconds: 150,
    };
    const original = await createHomeNetworkReport("HOME-TEST", posture, [], snapshot, "2025-01-03T00:00:30.000Z");
    const changed = await createHomeNetworkReport("HOME-TEST", posture, [], {
      ...snapshot,
      receiptHash: "different-receipt-hash",
    }, "2025-01-03T00:00:30.000Z");
    expect(changed.reportDigest.value).not.toBe(original.reportDigest.value);
  });

  it("fails closed for HTTP errors and malformed Pi status responses", async () => {
    const getToken = vi.fn(async () => "owner-session");
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ ok: false }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, candidates: [], pi: { nodeId: "pi-node-7", status: "verified" } }) }));
    try {
      await expect(requestHomeNetworkPiSnapshot("HOME-TEST", getToken)).rejects.toThrow("owner-gated Pi liveness");
      await expect(requestHomeNetworkPiSnapshot("HOME-TEST", getToken)).rejects.toThrow("Invalid owner-gated Pi liveness response");
      expect(getToken).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("requests the exact-home Pi status with the existing owner token", async () => {
    const getToken = vi.fn(async () => "owner-session");
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        candidates: ["pi-node-7"],
        pi: {
          nodeId: "pi-node-7",
          status: "reporting",
          lastVerifiedAt: "2025-01-02T23:59:59.000Z",
          receiptHash: "receipt-hash-7",
          capturedAt: "2025-01-03T00:00:00.000Z",
          freshnessSeconds: 150,
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const snapshot = await requestHomeNetworkPiSnapshot("HOME/TEST", getToken);
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("hns/office/HOME%2FTEST/pi"),
        expect.objectContaining({
          credentials: "include",
          headers: { Authorization: "Bearer owner-session" },
        }),
      );
      expect(snapshot?.status).toBe("reporting");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});