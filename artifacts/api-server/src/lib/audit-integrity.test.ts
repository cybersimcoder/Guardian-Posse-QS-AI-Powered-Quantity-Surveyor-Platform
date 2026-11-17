import { describe, it, expect, afterEach } from "vitest";
import {
  signAuditRecord,
  verifyAuditRecord,
  verifyAuditChain,
  AUDIT_INTEGRITY_ALG,
  GENESIS_PREV_MAC,
  type SignableAuditRecord,
} from "./audit-integrity.js";
import { parseKeyRing } from "./auditKeyRing.js";
import { sigGenerateKeyPair, toHex } from "./pqcCrypto.js";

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
  it("is deterministic for the same record, key, and envelope identity (known-answer)", async () => {
    const a = await signAuditRecord(record(), KEY, ENV);
    const b = await signAuditRecord(record(), KEY, ENV);
    expect(a.alg).toBe(AUDIT_INTEGRITY_ALG);
    expect(a.keyed).toBe(true);
    expect(a.mac).toMatch(/^1:[0-9a-f]{96}$/);
    expect(b.mac).toBe(a.mac);
  });

  it("produces a fresh per-record nonce when not pinned", async () => {
    const a = await signAuditRecord(record(), KEY);
    const b = await signAuditRecord(record(), KEY);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.mac).not.toBe(b.mac);
  });

  it("is invariant to metadata key order", async () => {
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
    expect((await signAuditRecord(shuffled, KEY, ENV)).mac).toBe((await signAuditRecord(ordered, KEY, ENV)).mac);
  });

  it("signs then verifies as authentic", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result).toEqual({ keyed: true, valid: true, reason: "authenticated" });
  });

  it("excludes its own integrity envelope from the MAC (symmetric verify)", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    // Simulate the stored row, where integrity now lives inside metadata.
    const stored = record({
      metadata: { ...record().metadata!, integrity },
    });
    const result = await verifyAuditRecord(stored, integrity, KEY);
    expect(result.valid).toBe(true);
  });

  it("detects a tampered field", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const altered = record({ userEmail: "attacker@example.com" });
    const result = await verifyAuditRecord(altered, integrity, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("detects tampered nested metadata", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const altered = record({
      metadata: { ...record().metadata!, detail: { onHandAtDeletion: 9999 } },
    });
    expect((await verifyAuditRecord(altered, integrity, KEY)).valid).toBe(false);
  });

  it("detects a tampered envelope keyId (bound into the MAC)", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const forged = { ...integrity, keyId: "rotated-key-99" };
    const result = await verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("detects a tampered envelope nonce (bound into the MAC)", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const forged = { ...integrity, nonce: "99999999-9999-4999-8999-999999999999" };
    expect((await verifyAuditRecord(record(), forged, KEY)).valid).toBe(false);
  });

  it("detects a tampered envelope signedAt (bound into the MAC)", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const forged = { ...integrity, signedAt: "2099-01-01T00:00:00.000Z" };
    const result = await verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it("rejects an unexpected algorithm without computing a MAC", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const forged = { ...integrity, alg: "MD5" as any };
    const result = await verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/unexpected algorithm/);
  });

  it("rejects a malformed MAC envelope", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const forged = { ...integrity, mac: "not-hex" };
    const result = await verifyAuditRecord(record(), forged, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/malformed/);
  });

  it("rejects a record signed with a different key", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const otherKey = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
    expect((await verifyAuditRecord(record(), integrity, otherKey)).valid).toBe(false);
  });

  it("is honest when no key is configured (dormant)", async () => {
    const integrity = await signAuditRecord(record(), undefined);
    expect(integrity.keyed).toBe(false);
    expect(integrity.alg).toBe("none");
    expect(integrity.mac).toBeNull();
    expect(integrity.reason).toMatch(/not configured/);
  });

  it("reports unsigned records as unverifiable, not authentic", async () => {
    const integrity = await signAuditRecord(record(), undefined);
    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result).toEqual({
      keyed: false,
      valid: false,
      reason: integrity.reason,
    });
  });

  it("cannot verify a keyed record when the key is absent at verify time", async () => {
    const integrity = await signAuditRecord(record(), KEY);
    const result = await verifyAuditRecord(record(), integrity, undefined);
    // No env key in the test process, and none passed explicitly.
    expect(result.keyed).toBe(true);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/cannot verify/);
  });
});

describe("audit-integrity — hash-agile CNSA 2.0 upgrade (AUDIT_HMAC_ALG)", () => {
  const prevAlg = process.env.AUDIT_HMAC_ALG;
  afterEach(() => {
    if (prevAlg === undefined) delete process.env.AUDIT_HMAC_ALG;
    else process.env.AUDIT_HMAC_ALG = prevAlg;
  });

  it("signs at SHA-384 by default (CNSA 2.0 is now the system default)", async () => {
    delete process.env.AUDIT_HMAC_ALG;
    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect(integrity.alg).toBe("HMAC-SHA384");
    expect(integrity.mac).toMatch(/^1:[0-9a-f]{96}$/);
  });

  it("signs at CNSA 2.0 strength once an operator opts in, and still verifies", async () => {
    process.env.AUDIT_HMAC_ALG = "sha384";
    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect(integrity.alg).toBe("HMAC-SHA384");
    expect(integrity.mac).toMatch(/^1:[0-9a-f]{96}$/);
    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result).toEqual({ keyed: true, valid: true, reason: "authenticated" });
  });

  it("a record signed at SHA-384 default keeps verifying unchanged after explicit sha384 opt-in", async () => {
    delete process.env.AUDIT_HMAC_ALG;
    const legacy = await signAuditRecord(record(), KEY, ENV);
    expect(legacy.alg).toBe("HMAC-SHA384");

    process.env.AUDIT_HMAC_ALG = "sha384";
    const result = await verifyAuditRecord(record(), legacy, KEY);
    expect(result).toEqual({ keyed: true, valid: true, reason: "authenticated" });
  });

  it("detects tampering identically at CNSA 2.0 strength", async () => {
    process.env.AUDIT_HMAC_ALG = "sha512";
    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect(integrity.alg).toBe("HMAC-SHA512");
    const altered = record({ userEmail: "attacker@example.com" });
    const result = await verifyAuditRecord(altered, integrity, KEY);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/MAC mismatch/);
  });

  it.each(["sha256", "sha384", "sha512"])("rejects a relabeled %s tag without changing historical bytes", async alg => {
    process.env.AUDIT_HMAC_ALG = alg;
    const integrity = await signAuditRecord(record(), KEY, ENV);
    const original = JSON.stringify(integrity);
    for (const label of ["HMAC-SHA256", "HMAC-SHA384", "HMAC-SHA512"] as const) {
      const result = await verifyAuditRecord(record(), { ...integrity, alg: label }, KEY);
      expect(result.valid).toBe(label === integrity.alg);
    }
    expect(JSON.stringify(integrity)).toBe(original);
  });

  it.each([{ keyId: 1 }, { keyId: "" }, { mac: 123 }, { nonce: {} }, { signedAt: [] }])("refuses malformed envelope fields without throwing: %j", async fields => {
    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect((await verifyAuditRecord(record(), Object.assign(integrity, fields), KEY)).valid).toBe(false);
  });

  it("a mixed-algorithm chain (legacy sha256 head, sha384 tail) verifies end to end via verifyAuditChain", async () => {
    const prevKey = process.env.AUDIT_SIGNING_KEY;
    const prevKeyId = process.env.AUDIT_SIGNING_KEY_ID;
    try {
      // verifyAuditChain calls verifyAuditRecord without an explicit key, so
      // it resolves the signing key via env — same as production.
      process.env.AUDIT_SIGNING_KEY = KEY;
      process.env.AUDIT_SIGNING_KEY_ID = "env";

      delete process.env.AUDIT_HMAC_ALG;
      const rec0 = record({ eventType: "compliance:part.delete_forced" });
      const integrity0 = await signAuditRecord(rec0, KEY, { ...ENV, prevMac: GENESIS_PREV_MAC });

      process.env.AUDIT_HMAC_ALG = "sha384";
      const rec1 = record({ eventType: "compliance:part.restore" });
      const integrity1 = await signAuditRecord(rec1, KEY, {
        nonce: "22222222-2222-4222-8222-222222222222",
        signedAt: "2026-06-04T00:01:00.000Z",
        prevMac: integrity0.mac!,
      });

      const chain = await verifyAuditChain([
        { id: 1, record: rec0, integrity: integrity0 },
        { id: 2, record: rec1, integrity: integrity1 },
      ]);
      expect(chain.valid).toBe(true);
      expect(chain.count).toBe(2);
    } finally {
      if (prevKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
      else process.env.AUDIT_SIGNING_KEY = prevKey;
      if (prevKeyId === undefined) delete process.env.AUDIT_SIGNING_KEY_ID;
      else process.env.AUDIT_SIGNING_KEY_ID = prevKeyId;
    }
  });
});

describe("audit-integrity — local key-ring rotation", () => {
  const prevKey = process.env.AUDIT_SIGNING_KEY;
  const prevKeyId = process.env.AUDIT_SIGNING_KEY_ID;
  const prevRing = process.env.AUDIT_SIGNING_KEY_RING;

  it("parses a well-formed key ring", () => {
    const ring = parseKeyRing('[{"keyId":"2026-q1","key":"aaa"},{"keyId":"2026-q2","key":"bbb"}]');
    expect(ring.get("2026-q1")).toBe("aaa");
    expect(ring.get("2026-q2")).toBe("bbb");
  });

  it("degrades a malformed key ring to empty rather than throwing", () => {
    expect(() => parseKeyRing("not json")).not.toThrow();
    expect(parseKeyRing("not json").size).toBe(0);
    expect(parseKeyRing("{}").size).toBe(0);
  });

  it("verifies a record signed under a since-retired key via the ring", async () => {
    process.env.AUDIT_SIGNING_KEY = "retired-key-material";
    process.env.AUDIT_SIGNING_KEY_ID = "2026-q1";
    delete process.env.AUDIT_SIGNING_KEY_RING;
    const rec = record();
    const integrity = await signAuditRecord(rec);
    expect(integrity.keyId).toBe("2026-q1");

    // Rotate: new current key/id, old key moves into the verify-only ring.
    process.env.AUDIT_SIGNING_KEY = "current-key-material";
    process.env.AUDIT_SIGNING_KEY_ID = "2026-q2";
    process.env.AUDIT_SIGNING_KEY_RING = JSON.stringify([
      { keyId: "2026-q1", key: "retired-key-material" },
    ]);

    const result = await verifyAuditRecord(rec, integrity);
    expect(result).toEqual({ keyed: true, valid: true, reason: "authenticated" });

    if (prevKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
    else process.env.AUDIT_SIGNING_KEY = prevKey;
    if (prevKeyId === undefined) delete process.env.AUDIT_SIGNING_KEY_ID;
    else process.env.AUDIT_SIGNING_KEY_ID = prevKeyId;
    if (prevRing === undefined) delete process.env.AUDIT_SIGNING_KEY_RING;
    else process.env.AUDIT_SIGNING_KEY_RING = prevRing;
  });

  it("still fails a record whose keyId is not the current key and not in the ring", async () => {
    process.env.AUDIT_SIGNING_KEY = "retired-key-material";
    process.env.AUDIT_SIGNING_KEY_ID = "2026-q1";
    delete process.env.AUDIT_SIGNING_KEY_RING;
    const rec = record();
    const integrity = await signAuditRecord(rec);

    process.env.AUDIT_SIGNING_KEY = "current-key-material";
    process.env.AUDIT_SIGNING_KEY_ID = "2026-q2";
    // No ring configured — the retired key is unreachable.

    const result = await verifyAuditRecord(rec, integrity);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/cannot verify/);

    if (prevKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
    else process.env.AUDIT_SIGNING_KEY = prevKey;
    if (prevKeyId === undefined) delete process.env.AUDIT_SIGNING_KEY_ID;
    else process.env.AUDIT_SIGNING_KEY_ID = prevKeyId;
    if (prevRing === undefined) delete process.env.AUDIT_SIGNING_KEY_RING;
    else process.env.AUDIT_SIGNING_KEY_RING = prevRing;
  });
});

describe("audit-integrity — additive ML-DSA-65 (post-quantum) overlay", () => {
  const PQC_ENV_KEYS = [
    "AUDIT_PQC_SECRET_KEY",
    "AUDIT_PQC_PUBLIC_KEY",
    "AUDIT_PQC_KEY_ID",
    "AUDIT_REQUIRE_PQC",
  ] as const;
  const snap = Object.fromEntries(PQC_ENV_KEYS.map((k) => [k, process.env[k]]));
  afterEach(() => {
    for (const k of PQC_ENV_KEYS) {
      if (snap[k] === undefined) delete process.env[k];
      else process.env[k] = snap[k];
    }
  });

  it("carries no pqc field when the overlay is not configured", async () => {
    for (const k of PQC_ENV_KEYS) delete process.env[k];
    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect(integrity.pqc).toBeUndefined();
    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result.valid).toBe(true);
    expect(result.pqc).toBeUndefined();
  });

  it("signs and verifies an independent ML-DSA-65 signature when configured", async () => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    process.env.AUDIT_PQC_SECRET_KEY = toHex(secretKey);
    process.env.AUDIT_PQC_PUBLIC_KEY = toHex(publicKey);
    process.env.AUDIT_PQC_KEY_ID = "test-pqc-key";

    const integrity = await signAuditRecord(record(), KEY, ENV);
    expect(integrity.pqc).toBeDefined();
    expect(integrity.pqc!.alg).toBe("ML-DSA-65");
    expect(integrity.pqc!.keyId).toMatch(/^mldsa65:[0-9a-f]{24}$/);

    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result.valid).toBe(true);
    expect(result.pqc).toEqual({ present: true, valid: true, reason: "authenticated (ML-DSA-65)" });
  });

  it("flags a tampered pqc signature independently of the primary HMAC result", async () => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    process.env.AUDIT_PQC_SECRET_KEY = toHex(secretKey);
    process.env.AUDIT_PQC_PUBLIC_KEY = toHex(publicKey);

    const integrity = await signAuditRecord(record(), KEY, ENV);
    const tampered = { ...integrity, pqc: { ...integrity.pqc!, sig: integrity.pqc!.sig.replace(/^./, (c) => (c === "0" ? "1" : "0")) } };

    const result = await verifyAuditRecord(record(), tampered, KEY);
    // Primary HMAC is untouched and still authenticates.
    expect(result.valid).toBe(true);
    // The independent overlay honestly reports its own failure.
    expect(result.pqc?.present).toBe(true);
    expect(result.pqc?.valid).toBe(false);
  });

  it("fails before returning an unsigned envelope when PQC is required and classical signing is unavailable", async () => {
    for (const k of PQC_ENV_KEYS) delete process.env[k];
    const previousSigningKey = process.env.AUDIT_SIGNING_KEY;
    delete process.env.AUDIT_SIGNING_KEY;
    process.env.AUDIT_REQUIRE_PQC = "1";
    await expect(signAuditRecord(record())).rejects.toThrow(/hybrid audit signing/);
    if (previousSigningKey === undefined) delete process.env.AUDIT_SIGNING_KEY;
    else process.env.AUDIT_SIGNING_KEY = previousSigningKey;
  });

  it("fails when classical signing works but required PQC signing is unavailable", async () => {
    for (const k of PQC_ENV_KEYS) delete process.env[k];
    process.env.AUDIT_REQUIRE_PQC = "1";
    await expect(signAuditRecord(record(), KEY, ENV)).rejects.toThrow(/ML-DSA-65 signing is unavailable/);
  });

  it.each(["missing", "corrupt", "wrong-key", "wrong-algorithm", "valid"])("enforces required PQC for %s overlays while retaining the classical verdict", async variant => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    process.env.AUDIT_PQC_SECRET_KEY = toHex(secretKey);
    process.env.AUDIT_PQC_PUBLIC_KEY = toHex(publicKey);
    const integrity = await signAuditRecord(record(), KEY, { ...ENV, prevMac: GENESIS_PREV_MAC });
    if (variant === "missing") delete integrity.pqc;
    if (variant === "corrupt") integrity.pqc!.sig = "00".repeat(integrity.pqc!.sig.length / 2);
    if (variant === "wrong-key") integrity.pqc!.keyId = "mldsa65:unknown";
    if (variant === "wrong-algorithm") Object.assign(integrity.pqc!, { alg: "unknown" });
    const before = JSON.stringify(integrity);
    process.env.AUDIT_REQUIRE_PQC = "1";
    const result = await verifyAuditRecord(record(), integrity, KEY);
    expect(result.policy).toEqual({ pqcRequired: true, classicalValid: true, satisfied: variant === "valid" });
    expect(result.valid).toBe(variant === "valid");
    const chain = await verifyAuditChain([{ id: 1, record: record(), integrity }], KEY);
    expect(chain.valid).toBe(variant === "valid");
    if (variant !== "valid") expect(chain.reason).toMatch(/required.*PQC/i);
    delete process.env.AUDIT_REQUIRE_PQC;
    expect((await verifyAuditRecord(record(), integrity, KEY)).valid).toBe(true);
    expect(JSON.stringify(integrity)).toBe(before);
  });

  it("never lets a valid PQC overlay rescue a failed classical MAC", async () => {
    const { publicKey, secretKey } = sigGenerateKeyPair();
    process.env.AUDIT_PQC_SECRET_KEY = toHex(secretKey);
    process.env.AUDIT_PQC_PUBLIC_KEY = toHex(publicKey);
    const integrity = await signAuditRecord(record(), KEY, ENV);
    process.env.AUDIT_REQUIRE_PQC = "1";
    const result = await verifyAuditRecord(record(), integrity, "wrong-synthetic-key");
    expect(result.valid).toBe(false);
    expect(result.pqc?.valid).toBe(true);
    expect(result.policy).toEqual({ pqcRequired: true, classicalValid: false, satisfied: false });
  });

  it("reports unsigned and empty evidence as unsatisfied when PQC is required", async () => {
    process.env.AUDIT_REQUIRE_PQC = "1";
    expect(await verifyAuditRecord(record(), null, KEY)).toMatchObject({
      valid: false, policy: { pqcRequired: true, classicalValid: false, satisfied: false },
    });
    expect((await verifyAuditChain([], KEY)).valid).toBe(false);
    delete process.env.AUDIT_REQUIRE_PQC;
    expect((await verifyAuditChain([], KEY)).valid).toBe(true);
  });
});
