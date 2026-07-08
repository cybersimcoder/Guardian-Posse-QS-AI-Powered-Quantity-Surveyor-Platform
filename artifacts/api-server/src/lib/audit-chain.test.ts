import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  signAuditRecord,
  verifyAuditChain,
  GENESIS_PREV_MAC,
  type ChainedAuditEntry,
  type SignableAuditRecord,
} from "./audit-integrity.js";
import { applyTruncationHonesty } from "./audit-chain.js";

// Build a genuine, in-order chain by signing each record with the previous
// record's MAC — exactly what appendChainedAudit does, minus the DB.
async function buildChain(events: string[]): Promise<ChainedAuditEntry[]> {
  const entries: ChainedAuditEntry[] = [];
  let prevMac = GENESIS_PREV_MAC;
  for (let i = 0; i < events.length; i++) {
    const eventType = events[i];
    const record: SignableAuditRecord = {
      eventType,
      userEmail: null,
      ipAddress: null,
      method: "POST",
      path: "/x",
      statusCode: 200,
      metadata: { chain: { stream: "test", schemaVersion: 1 }, n: i },
    };
    const integrity = await signAuditRecord(record, undefined, {
      prevMac,
      nonce: `nonce-${i}`,
      signedAt: `2026-06-05T00:00:0${i}.000Z`,
    });
    // Mirror what gets stored: integrity envelope embedded in metadata.
    record.metadata = { ...record.metadata, integrity };
    entries.push({ id: i + 1, record, integrity });
    prevMac = integrity.mac!;
  }
  return entries;
}

describe("hash-chained audit", () => {
  const prevKey = process.env.AUDIT_SIGNING_KEY;
  beforeEach(() => {
    process.env.AUDIT_SIGNING_KEY = "test-chain-key-do-not-use-in-prod";
  });
  afterEach(() => {
    if (prevKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
    else process.env.AUDIT_SIGNING_KEY = prevKey;
  });

  it("verifies an intact, correctly-anchored chain", async () => {
    const chain = await buildChain(["a", "b", "c", "d"]);
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(true);
    expect(v.count).toBe(4);
    expect(v.brokenAt).toBe(-1);
  });

  it("rejects content alteration of a chained record", async () => {
    const chain = await buildChain(["a", "b", "c"]);
    // Tamper the content of entry 1 without re-signing.
    chain[1].record.eventType = "tampered";
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(false);
    expect(v.brokenAt).toBe(1);
  });

  it("detects reordering (swapped records break prevMac linkage)", async () => {
    const chain = await buildChain(["a", "b", "c"]);
    [chain[1], chain[2]] = [chain[2], chain[1]];
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(false);
    expect(v.brokenAt).toBe(1);
  });

  it("detects deletion of a middle record", async () => {
    const chain = await buildChain(["a", "b", "c", "d"]);
    chain.splice(1, 1); // remove "b"
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(false);
    expect(v.brokenAt).toBe(1);
  });

  it("detects replay (re-inserting a copied genuine record)", async () => {
    const chain = await buildChain(["a", "b", "c"]);
    // Replay entry 0 by appending a byte-for-byte copy at the end.
    chain.push({ ...chain[0] });
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(false);
    expect(v.brokenAt).toBe(3);
  });

  it("rejects a chain whose head does not anchor to genesis", async () => {
    const chain = await buildChain(["a", "b"]);
    chain.shift(); // drop the genesis-anchored head
    const v = await verifyAuditChain(chain);
    expect(v.valid).toBe(false);
    expect(v.brokenAt).toBe(0);
  });

  it("reports an unchained (no-prevMac) record as not part of the chain", async () => {
    const record: SignableAuditRecord = {
      eventType: "legacy",
      userEmail: null,
      ipAddress: null,
      method: "GET",
      path: "/legacy",
      statusCode: 200,
      metadata: {},
    };
    const integrity = await signAuditRecord(record); // no prevMac
    record.metadata = { integrity };
    const v = await verifyAuditChain([{ id: 1, record, integrity }]);
    expect(v.valid).toBe(false);
    expect(v.reason).toContain("not chained");
  });

  it("treats an empty chain as trivially valid", async () => {
    expect((await verifyAuditChain([])).valid).toBe(true);
  });

  it("never reports a truncated (partial-window) read as end-to-end valid", async () => {
    const intact = await verifyAuditChain(await buildChain(["a", "b", "c"]));
    expect(intact.valid).toBe(true);
    // Same intact base, but the stream could not be fully loaded.
    const downgraded = applyTruncationHonesty(intact, true);
    expect(downgraded.valid).toBe(false);
    expect(downgraded.reason).toContain("partial window");
    // Without truncation the base verdict is passed through unchanged.
    expect(applyTruncationHonesty(intact, false).valid).toBe(true);
  });
});
