import { describe, it, expect } from "vitest";
import {
  signAuditRecord,
  verifyAuditRecord,
  AUDIT_INTEGRITY_ALG,
  type SignableAuditRecord,
} from "./audit-integrity.js";

const KEY = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
// Pin the envelope identity so the MAC is reproducible across calls.
const ENV = { nonce: "11111111-1111-4111-8111-111111111111", signedAt: "2026-06-04T00:00:00.000Z" };

function record(overrides: Partial<SignableAuditRecord> = {}): SignableAuditRecord {
  return {
    eventType: "compliance:part.delete_forced",
    userEmail: "qe@example.com",
    ipAddress: "203.0.113.7",
    method: "DELETE",
    path: "/api/projects/1/parts/42",
    statusCode: 200,
    metadata: {
      projectId: 1,
      entityKind: "part",
      entityId: 42,
      summary: "Forced delete of part P-001",
      regulations: ["NQA1_R17"],
      bundles: ["RECORDS_DESTROYED"],
      detail: { onHandAtDeletion: 5 },
      schemaVersion: 1,
    },
    ...overrides,
  };
}

describe("audit-integrity — HMAC-SHA256 authenticated origin", () => {
  it("is deterministic for the same record, key, and envelope identity (known-answer)", () => {
    const a = signAuditRecord(record(), KEY, ENV);
    const b = signAuditRecord(record(), KEY, ENV);
    expect(a.alg).toBe(AUDIT_INTEGRITY_ALG);
    expect(a.keyed).toBe(true);
    expect(a.mac).toMatch(/^[0-9a-f]{64}$/);
    expect(b.mac).toBe(a.mac);
  });

  it("produces a fresh per-record nonce when not pinned", () => {
    const a = signAuditRecord(record(), KEY);
    const b = signAuditRecord(record(), KEY);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.mac).not.toBe(b.mac);
  });

  it("is invariant to metadata key order", () => {
    const ordered = record();
    const shuffled = record({
      metadata: {
        schemaVersion: 1,
        detail: { onHandAtDeletion: 5 },
        bundles: ["RECORDS_DESTROYED"],
        regulations: ["NQA1_R17"],
        summary: "Forced delete of part P-001",
        entityId: 42,
        entityKind: "part",
        projectId: 1,
      },
    });
    expect(signAuditRecord(shuffled, KEY, ENV).mac).toBe(signAuditRecord(ordered, KEY, ENV).mac);
  });

  it("signs then verifies as authentic", () => {
    const integrity = signAuditRecord(record(), KEY);
    const result = verifyAuditRecord(record(), integrity, KEY);
    expect(result).toEqual({ keyed: true, valid: true, reason: "authenticated" });
  });

  it("excludes its own integrity envelope from the MAC (symmetric verify)", () => {
    const integrity = signAuditRecord(record(), KEY);
    // Simulate the stored row, where integrity now lives inside metadata.
    const stored = record({
      metadata: { ...record().metadata!, integrity },
    });
    const result = verifyAuditRecord(stored, integrity, KEY);
    expect(result.valid).toBe(true);
  });

  it("detects a tampered field", () => {
    const integrity = signAuditRecord(record(), KEY);
    const altered = record({ userEmail: "attacker@example.com" });
    const result = verifyAuditRecord(altered, integrity, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("detects tampered nested metadata", () => {
    const integrity = signAuditRecord(record(), KEY);
    const altered = record({
      metadata: { ...record().metadata!, detail: { onHandAtDeletion: 9999 } },
    });
    expect(verifyAuditRecord(altered, integrity, KEY).valid).toBe(false);
  });

  it("detects a tampered envelope keyId (bound into the MAC)", () => {
    const integrity = signAuditRecord(record(), KEY);
    const forged = { ...integrity, keyId: "rotated-key-99" };
    const result = verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("detects a tampered envelope nonce (bound into the MAC)", () => {
    const integrity = signAuditRecord(record(), KEY);
    const forged = { ...integrity, nonce: "99999999-9999-4999-8999-999999999999" };
    expect(verifyAuditRecord(record(), forged, KEY).valid).toBe(false);
  });

  it("detects a tampered envelope signedAt (bound into the MAC)", () => {
    const integrity = signAuditRecord(record(), KEY);
    const forged = { ...integrity, signedAt: "2099-01-01T00:00:00.000Z" };
    const result = verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("rejects an unexpected algorithm without computing a MAC", () => {
    const integrity = signAuditRecord(record(), KEY);
    const forged = { ...integrity, alg: "MD5" as any };
    const result = verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/unexpected algorithm/);
  });

  it("rejects a malformed MAC envelope", () => {
    const integrity = signAuditRecord(record(), KEY);
    const forged = { ...integrity, mac: "not-hex" };
    const result = verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/malformed/);
  });

  it("rejects a record signed with a different key", () => {
    const integrity = signAuditRecord(record(), KEY);
    const otherKey = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
    expect(verifyAuditRecord(record(), integrity, otherKey).valid).toBe(false);
  });

  it("is honest when no key is configured (dormant)", () => {
    const integrity = signAuditRecord(record(), undefined);
    expect(integrity.keyed).toBe(false);
    expect(integrity.alg).toBe("none");
    expect(integrity.mac).toBeNull();
    expect(integrity.reason).toMatch(/not configured/);
  });

  it("reports unsigned records as unverifiable, not authentic", () => {
    const integrity = signAuditRecord(record(), undefined);
    const result = verifyAuditRecord(record(), integrity, KEY);
    expect(result).toEqual({
      keyed: false,
      valid: false,
      reason: integrity.reason,
    });
  });

  it("cannot verify a keyed record when the key is absent at verify time", () => {
    const integrity = signAuditRecord(record(), KEY);
    const result = verifyAuditRecord(record(), integrity, undefined);
    // No env key in the test process, and none passed explicitly.
    expect(result.keyed).toBe(true);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/cannot verify/);
  });
});
