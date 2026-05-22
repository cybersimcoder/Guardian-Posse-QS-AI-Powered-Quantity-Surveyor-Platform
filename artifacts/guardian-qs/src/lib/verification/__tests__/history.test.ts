// Phase 5 — IndexedDB-backed snapshot history (fake-indexeddb polyfill).
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import {
  saveSnapshot, listSnapshots, getSnapshot, deleteSnapshot, clearHistory,
  type SnapshotRecord,
} from "..";
import { __resetHistoryForTests, __MAX_SNAPSHOTS } from "../history";

function makeRecord(key: string, savedAt: number, conforms = false): SnapshotRecord {
  return {
    key, savedAt,
    meta: {
      id: `snap-${key}`, filename: null, projectName: null,
      planStart: null, planEnd: null, dataDate: null, uploadedAt: null,
    },
    delta: { allAgree: true, checks: [] },
    shaclTotalFindings: 0,
    shaclConforms: conforms,
  };
}

beforeEach(async () => {
  // Close our cached connection FIRST — fake-indexeddb's deleteDatabase
  // blocks indefinitely while any connection is open, causing the
  // "Hook timed out" failure cascade seen in 5/6 tests.
  await __resetHistoryForTests();
  const { indexedDB } = globalThis as any;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase("guardian-qs-verification");
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
});

describe("snapshot history", () => {
  it("save → list → get round-trips", async () => {
    const rec = makeRecord("aaa", 1000);
    await saveSnapshot(rec);
    const got = await getSnapshot("aaa");
    expect(got?.key).toEqual("aaa");
    const all = await listSnapshots();
    expect(all.map(r => r.key)).toEqual(["aaa"]);
  });

  // Architect P5-2 follow-up: callers shouldn't have to provide savedAt.
  // saveSnapshot must assign Date.now() when omitted so persisted rows
  // always have a usable wall-clock value.
  it("auto-assigns savedAt when caller omits it", async () => {
    const t0 = Date.now();
    const { savedAt: _drop, ...withoutTime } = makeRecord("auto", 0);
    const persisted = await saveSnapshot(withoutTime);
    expect(persisted.savedAt).toBeGreaterThanOrEqual(t0);
    expect(persisted.savedAt).toBeLessThanOrEqual(Date.now());
  });

  it("orders listSnapshots newest-first by savedAt", async () => {
    await saveSnapshot(makeRecord("a", 1000));
    await saveSnapshot(makeRecord("b", 3000));
    await saveSnapshot(makeRecord("c", 2000));
    const all = await listSnapshots();
    expect(all.map(r => r.key)).toEqual(["b", "c", "a"]);
  });

  it("is idempotent on same key — no duplicate row, savedAt updates", async () => {
    await saveSnapshot(makeRecord("dup", 1000, false));
    await saveSnapshot(makeRecord("dup", 5000, true));
    const all = await listSnapshots();
    expect(all.length).toEqual(1);
    expect(all[0].savedAt).toEqual(5000);
    expect(all[0].shaclConforms).toEqual(true);
  });

  it("deleteSnapshot removes the row", async () => {
    await saveSnapshot(makeRecord("x", 1));
    await saveSnapshot(makeRecord("y", 2));
    await deleteSnapshot("x");
    const all = await listSnapshots();
    expect(all.map(r => r.key)).toEqual(["y"]);
  });

  it("clearHistory removes everything", async () => {
    await saveSnapshot(makeRecord("a", 1));
    await saveSnapshot(makeRecord("b", 2));
    await clearHistory();
    expect((await listSnapshots()).length).toEqual(0);
  });

  it("FIFO-evicts oldest entries beyond MAX_SNAPSHOTS", async () => {
    // Insert MAX+5 with strictly increasing savedAt.
    const N = __MAX_SNAPSHOTS + 5;
    for (let i = 0; i < N; i++) {
      await saveSnapshot(makeRecord(`k${i.toString().padStart(3, "0")}`, 1000 + i));
    }
    const all = await listSnapshots();
    expect(all.length).toEqual(__MAX_SNAPSHOTS);
    // The 5 oldest (k000..k004) should have been evicted; newest first.
    expect(all[0].key).toEqual(`k${(N - 1).toString().padStart(3, "0")}`);
    expect(all[all.length - 1].key).toEqual(`k005`);
    // Confirm the evicted ones are really gone.
    expect(await getSnapshot("k000")).toBeUndefined();
    expect(await getSnapshot("k004")).toBeUndefined();
  });
});
