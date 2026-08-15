// ── Smoke: LSOA seal-engine chain integrity across multiple sequential actions ──
//
// Tests the pure functions in lsoa-seal.ts without hitting the DB or HTTP.
// Covers:
//   1. buildPreSeal produces a deterministic hash from the same inputs
//   2. chainHash links to the prior record — each record's priorHash equals
//      the previous record's chainHash
//   3. verifyLink returns true for every correctly formed record in a 4-action chain
//   4. verifyLink returns false when ANY field in a record is tampered
//   5. Genesis record (priorHash = null) verifies correctly
//   6. Different actionTypes produce different preSealHashes (no collision)

import { describe, it, expect } from "vitest";
import { buildPreSeal, verifyLink } from "./lsoa-seal.js";

// ── Fixture helpers ────────────────────────────────────────────────────────────

function fakeId(n: number) {
  return `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
}

const SESSION_ID = "test-session-00000000-abcd-1234-efgh-567890";

interface ChainRecord {
  actionId: string;
  actionType: string;
  instruction: string;
  timestamp: string;
  priorHash: string | null;
  preSealHash: string;
  chainHash: string;
}

/** Build a synthetic 4-action chain and return all records */
function buildChain(): ChainRecord[] {
  const actions = [
    { type: "file_read",     instruction: "Read the compliance summary document" },
    { type: "chat",          instruction: "Summarise the CMMC Level 2 gap findings" },
    { type: "m365_read",     instruction: "Fetch the last 30 days of SharePoint activity" },
    { type: "pi_scan",       instruction: "Scan the LAN for unregistered devices on subnet 192.168.1.0/24" },
  ];

  const records: ChainRecord[] = [];
  let prevChainHash: string | null = null;

  for (let i = 0; i < actions.length; i++) {
    const actionId  = fakeId(i + 1);
    const timestamp = `2026-08-15T15:0${i}:00.000Z`;
    const { preSealHash, chainHash } = buildPreSeal({
      actionId,
      sessionId:   SESSION_ID,
      actionType:  actions[i].type,
      instruction: actions[i].instruction,
      timestamp,
      priorHash:   prevChainHash,
    });
    records.push({
      actionId,
      actionType:  actions[i].type,
      instruction: actions[i].instruction,
      timestamp,
      priorHash:   prevChainHash,
      preSealHash,
      chainHash,
    });
    prevChainHash = chainHash;
  }

  return records;
}

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("lsoa-seal chain integrity", () => {
  const chain = buildChain();

  it("produces 4 records", () => {
    expect(chain).toHaveLength(4);
  });

  it("genesis record has null priorHash", () => {
    expect(chain[0].priorHash).toBeNull();
  });

  it("each non-genesis record's priorHash equals the previous chainHash", () => {
    for (let i = 1; i < chain.length; i++) {
      expect(chain[i].priorHash).toBe(chain[i - 1].chainHash);
    }
  });

  it("all preSealHashes are 64-character hex strings", () => {
    for (const r of chain) {
      expect(r.preSealHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("all chainHashes are 64-character hex strings", () => {
    for (const r of chain) {
      expect(r.chainHash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("all 4 records verify correctly (verifyLink returns true)", () => {
    for (const r of chain) {
      const valid = verifyLink({
        actionId:          r.actionId,
        sessionId:         SESSION_ID,
        actionType:        r.actionType,
        instruction:       r.instruction,
        timestamp:         r.timestamp,
        priorHash:         r.priorHash,
        storedPreSealHash: r.preSealHash,
        storedChainHash:   r.chainHash,
      });
      expect(valid, `record ${r.actionType} should verify`).toBe(true);
    }
  });

  it("same inputs always produce the same hash (deterministic)", () => {
    const r = chain[0];
    const { preSealHash: h2 } = buildPreSeal({
      actionId:    r.actionId,
      sessionId:   SESSION_ID,
      actionType:  r.actionType,
      instruction: r.instruction,
      timestamp:   r.timestamp,
      priorHash:   r.priorHash,
    });
    expect(h2).toBe(r.preSealHash);
  });

  it("different actionTypes produce different preSealHashes", () => {
    const hashes = chain.map(r => r.preSealHash);
    const unique  = new Set(hashes);
    expect(unique.size).toBe(chain.length);
  });

  it("tampered instruction breaks verifyLink", () => {
    const r = chain[1];
    const valid = verifyLink({
      actionId:          r.actionId,
      sessionId:         SESSION_ID,
      actionType:        r.actionType,
      instruction:       r.instruction + " TAMPERED",
      timestamp:         r.timestamp,
      priorHash:         r.priorHash,
      storedPreSealHash: r.preSealHash,
      storedChainHash:   r.chainHash,
    });
    expect(valid).toBe(false);
  });

  it("tampered actionId breaks verifyLink", () => {
    const r = chain[2];
    const valid = verifyLink({
      actionId:          fakeId(99),           // wrong id
      sessionId:         SESSION_ID,
      actionType:        r.actionType,
      instruction:       r.instruction,
      timestamp:         r.timestamp,
      priorHash:         r.priorHash,
      storedPreSealHash: r.preSealHash,
      storedChainHash:   r.chainHash,
    });
    expect(valid).toBe(false);
  });

  it("wrong priorHash breaks verifyLink (chain link tampered)", () => {
    const r = chain[3];
    const valid = verifyLink({
      actionId:          r.actionId,
      sessionId:         SESSION_ID,
      actionType:        r.actionType,
      instruction:       r.instruction,
      timestamp:         r.timestamp,
      priorHash:         "deadbeef".repeat(8),  // wrong prior
      storedPreSealHash: r.preSealHash,
      storedChainHash:   r.chainHash,
    });
    expect(valid).toBe(false);
  });

  it("stored preSealHash mismatch returns false even when chainHash matches", () => {
    const r = chain[0];
    const valid = verifyLink({
      actionId:          r.actionId,
      sessionId:         SESSION_ID,
      actionType:        r.actionType,
      instruction:       r.instruction,
      timestamp:         r.timestamp,
      priorHash:         r.priorHash,
      storedPreSealHash: "ff".repeat(32),  // wrong stored hash
      storedChainHash:   r.chainHash,
    });
    expect(valid).toBe(false);
  });
});
