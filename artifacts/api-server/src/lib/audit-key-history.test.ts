import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signAuditRecord, verifyAuditRecord, verifyAuditChain, GENESIS_PREV_MAC } from "./audit-integrity.js";
import { parseKeyRing, resolveLocalSigningKey, resolveLocalVerifyKey } from "./auditKeyRing.js";
import { sigGenerateKeyPair, toHex } from "./pqcCrypto.js";

const record = { eventType: "synthetic-history", metadata: { source: "synthetic-only" } };
const opts = { nonce: "synthetic-history-nonce", signedAt: "2026-06-01T00:00:00.000Z", prevMac: GENESIS_PREV_MAC };
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
let pair: ReturnType<typeof sigGenerateKeyPair>;
function localEntry(overrides = {}) {
  return { keyId: "old-local", authority: "local", algorithms: ["HMAC-SHA256", "HMAC-SHA384", "HMAC-SHA512"], status: "retired", validFrom: "2026-01-01T00:00:00.000Z", validUntil: "2026-12-31T00:00:00.000Z", ...overrides };
}
function pqcEntry(keys = pair, overrides = {}) {
  return { keyId: `mldsa65:${hash(keys.publicKey).slice(0, 24)}`, authority: "pqc", algorithms: ["ML-DSA-65"], publicKey: toHex(keys.publicKey), fingerprint: hash(keys.publicKey), status: "retired", validFrom: "2026-01-01T00:00:00.000Z", validUntil: "2026-12-31T00:00:00.000Z", ...overrides };
}
function configure(keys: unknown[] = [localEntry(), pqcEntry()]) {
  const raw = JSON.stringify({ schema: "gp.audit-verify-key-registry.v1", keys });
  vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", raw);
  vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", hash(raw));
  return raw;
}
beforeEach(() => {
  pair = sigGenerateKeyPair();
  for (const key of ["AUDIT_SIGNING_KEY_RING", "AUDIT_VERIFY_KEY_REGISTRY", "AUDIT_VERIFY_KEY_REGISTRY_SHA256", "AUDIT_REQUIRE_PQC"]) vi.stubEnv(key, "");
  vi.stubEnv("AUDIT_KEY_AUTHORITY", "local");
  vi.stubEnv("AUDIT_HMAC_ALG", "sha384");
  vi.stubEnv("AUDIT_SIGNING_KEY", "synthetic-old-local");
  vi.stubEnv("AUDIT_SIGNING_KEY_ID", "old-local");
  vi.stubEnv("AUDIT_PQC_SECRET_KEY", toHex(pair.secretKey));
  vi.stubEnv("AUDIT_PQC_PUBLIC_KEY", toHex(pair.publicKey));
});
afterEach(() => vi.unstubAllEnvs());

describe("verification-only historical key policy", () => {
  it("keeps the unconfigured default result free of a trust-policy claim", async () => {
    const result = await verifyAuditRecord(record, await signAuditRecord(record, undefined, opts));
    expect(result.valid).toBe(true);
    expect(result).not.toHaveProperty("trust");
  });

  it("verifies retired hybrid receipts after rotation without their PQC secret or changing bytes", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    const before = JSON.stringify(integrity);
    const next = sigGenerateKeyPair();
    configure([localEntry(), pqcEntry(), localEntry({ keyId: "new-local", status: "active" }), pqcEntry(next, { status: "active" })]);
    vi.stubEnv("AUDIT_SIGNING_KEY", "synthetic-new-local");
    vi.stubEnv("AUDIT_SIGNING_KEY_ID", "new-local");
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-old-local" }]));
    vi.stubEnv("AUDIT_PQC_PUBLIC_KEY", toHex(next.publicKey));
    vi.stubEnv("AUDIT_PQC_SECRET_KEY", "");
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(true);
    expect(result.policy).toMatchObject({ classicalValid: true, satisfied: true });
    expect(result.trust).toMatchObject({ classicalValid: true, satisfied: true, classical: { trusted: true }, pqc: { trusted: true } });
    expect((await verifyAuditChain([{ id: 1, record, integrity }])).valid).toBe(true);
    expect(JSON.stringify(integrity)).toBe(before);
    vi.stubEnv("AUDIT_PQC_SECRET_KEY", toHex(next.secretKey));
    const fresh = await signAuditRecord(record, undefined, { ...opts, prevMac: integrity.mac! });
    expect(fresh.keyId).toBe("new-local");
    expect(fresh.pqc?.keyId).toBe(pqcEntry(next).keyId);
    const chain = [{ id: 1, record, integrity }, { id: 2, record, integrity: fresh }];
    expect((await verifyAuditChain(chain)).valid).toBe(true);
    configure([localEntry({ status: "revoked" }), pqcEntry(), localEntry({ keyId: "new-local", status: "active" }), pqcEntry(next, { status: "active" })]);
    expect((await verifyAuditChain(chain)).valid).toBe(false);
    expect((await verifyAuditRecord(record, fresh)).valid).toBe(true);
  });

  it("never supplies signing material from the verification registry or retired ring", async () => {
    configure();
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-old-local" }]));
    vi.stubEnv("AUDIT_SIGNING_KEY", "");
    expect((await signAuditRecord(record)).keyed).toBe(false);
    vi.stubEnv("AUDIT_SIGNING_KEY", "synthetic-old-local");
    vi.stubEnv("AUDIT_PQC_SECRET_KEY", "");
    expect((await signAuditRecord(record)).pqc).toBeUndefined();
  });
  it("verifies from retained HMAC material and registry public keys with no current signing material", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure();
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-old-local" }]));
    vi.stubEnv("AUDIT_SIGNING_KEY", "");
    vi.stubEnv("AUDIT_PQC_SECRET_KEY", "");
    vi.stubEnv("AUDIT_PQC_PUBLIC_KEY", "");
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    expect((await verifyAuditRecord(record, integrity)).valid).toBe(true);
    await expect(signAuditRecord(record)).rejects.toThrow(/classical signing is unavailable/);
  });
  it("keeps a mathematically valid but policy-disallowed HMAC algorithm untrusted", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure([localEntry({ algorithms: ["HMAC-SHA256"] }), pqcEntry()]);
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(false);
    expect(result.trust).toMatchObject({ classicalValid: true, classical: { trusted: false, reason: "key_algorithm_or_authority_mismatch" } });
  });

  it.each(["local", "pqc"])("rejects revoked %s trust while retaining mathematical verdicts", async authority => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure([localEntry({ status: authority === "local" ? "revoked" : "retired" }), pqcEntry(pair, { status: authority === "pqc" ? "revoked" : "retired" })]);
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(false);
    expect(result.policy?.classicalValid).toBe(true);
    expect(result.pqc?.valid).toBe(true);
    expect(result.trust).toMatchObject({ classicalValid: true, satisfied: false, [authority === "local" ? "classical" : "pqc"]: { trusted: false, reason: "key_revoked" } });
  });

  it.each([["local", "early"], ["local", "late"], ["pqc", "early"], ["pqc", "late"]])("checks the signed issuance window for %s/%s, not the current clock", async (authority, boundary) => {
    const integrity = await signAuditRecord(record, undefined, opts);
    const outside = boundary === "early" ? { validFrom: "2026-07-01T00:00:00.000Z" } : { validUntil: "2026-05-01T00:00:00.000Z" };
    configure([localEntry(authority === "local" ? outside : {}), pqcEntry(pair, authority === "pqc" ? outside : {})]);
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    expect((await verifyAuditRecord(record, integrity)).valid).toBe(false);
    configure();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2030-01-01T00:00:00.000Z"));
      expect((await verifyAuditRecord(record, integrity)).valid).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("does not let optional PQC trust override classical acceptance, but required policy does", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure([localEntry(), pqcEntry(pair, { status: "revoked" })]);
    const optional = await verifyAuditRecord(record, integrity);
    expect(optional.valid).toBe(true);
    expect(optional.trust?.pqc?.trusted).toBe(false);
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    expect((await verifyAuditRecord(record, integrity)).valid).toBe(false);
  });

  it("never promotes a trusted key or an explicit HMAC test seam to valid receipt authentication", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure();
    const result = await verifyAuditRecord({ ...record, eventType: "altered" }, integrity);
    expect(result.valid).toBe(false);
    expect(result.trust).toMatchObject({ classicalValid: false, classical: { trusted: true } });
    configure([]);
    expect((await verifyAuditRecord(record, integrity, "synthetic-old-local")).valid).toBe(false);
  });

  it.each(["missing-pin", "wrong-pin", "pin-only", "bad-json", "duplicate-json-field", "duplicate", "bad-fingerprint", "wrong-identity", "bad-status", "bad-algorithm", "bad-window", "unknown-secret-field", "too-large", "too-many-keys", "noncanonical-time", "kms-unsupported"])("fails closed for %s registry without echoing its contents", async kind => {
    const integrity = await signAuditRecord(record, undefined, opts);
    let entries: unknown[] = [localEntry(), pqcEntry()];
    if (kind === "duplicate") entries.push(localEntry());
    if (kind === "bad-fingerprint") entries = [localEntry(), pqcEntry(pair, { fingerprint: "0".repeat(64) })];
    if (kind === "wrong-identity") entries = [localEntry(), pqcEntry(pair, { keyId: "mldsa65:unknown" })];
    if (kind === "bad-status") entries = [localEntry({ status: "approved-by-label" })];
    if (kind === "bad-algorithm") entries = [localEntry({ algorithms: ["ML-DSA-65"] })];
    if (kind === "bad-window") entries = [localEntry({ validUntil: "2025-01-01T00:00:00.000Z" })];
    if (kind === "unknown-secret-field") entries = [localEntry({ key: "synthetic-sensitive-marker" })];
    if (kind === "too-many-keys") entries = Array.from({ length: 129 }, (_, i) => localEntry({ keyId: `local-${i}` }));
    if (kind === "noncanonical-time") entries = [localEntry({ validFrom: "2026-01-01" })];
    if (kind === "kms-unsupported") entries = [localEntry({ authority: "aws-kms" })];
    const raw = configure(entries);
    if (kind === "missing-pin") vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", "");
    if (kind === "wrong-pin") vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", "0".repeat(64));
    if (kind === "pin-only") vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", "");
    if (kind === "bad-json") {
      vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", "{broken synthetic-sensitive-marker");
      vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", hash("{broken synthetic-sensitive-marker"));
    }
    if (kind === "duplicate-json-field") {
      const duplicate = raw.replace('"status":"retired"', '"status":"revoked","status":"retired"');
      vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", duplicate);
      vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", hash(duplicate));
    }
    if (kind === "too-large") vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", raw + " ".repeat(65537));
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(false);
    expect(result.trust).toMatchObject({ configured: true, satisfied: false });
    expect(JSON.stringify(result)).not.toContain("synthetic-sensitive-marker");
  });

  it("cannot use a missing registry entry as permission to fall back to today's public key", async () => {
    const integrity = await signAuditRecord(record, undefined, opts);
    configure([localEntry()]);
    vi.stubEnv("AUDIT_REQUIRE_PQC", "1");
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(false);
    expect(result.pqc?.valid).toBe(false);
    expect(result.trust?.pqc?.reason).toBe("key_unknown");
  });
  it("cannot satisfy configured trust with empty evidence or trust a malformed signed timestamp", async () => {
    configure();
    expect((await verifyAuditChain([])).valid).toBe(false);
    const integrity = await signAuditRecord(record, undefined, { ...opts, signedAt: "not-a-time" });
    const result = await verifyAuditRecord(record, integrity);
    expect(result.valid).toBe(false);
    expect(result.trust?.classicalValid).toBe(true);
  });
});

describe("legacy local identity ambiguity", () => {
  it.each([false, true])("rejects duplicate retired IDs even when material is identical: %s", identical => {
    expect(parseKeyRing(JSON.stringify([{ keyId: "old", key: "synthetic-one" }, { keyId: "old", key: identical ? "synthetic-one" : "synthetic-two" }])).size).toBe(0);
  });
  it("refuses conflicting current/retired identity without changing the signing key", () => {
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-conflicting" }]));
    expect(resolveLocalVerifyKey("old-local").key).toBeNull();
    expect(resolveLocalSigningKey().key).toBe("synthetic-old-local");
  });
  it("allows staging the identical outgoing pair before changing the current identity", () => {
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-old-local" }]));
    expect(resolveLocalVerifyKey("old-local").key).toBe("synthetic-old-local");
  });
  it("can verify retained HMAC material without any current signing key", () => {
    vi.stubEnv("AUDIT_SIGNING_KEY", "");
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", JSON.stringify([{ keyId: "old-local", key: "synthetic-old-local" }]));
    expect(resolveLocalVerifyKey("old-local").key).toBe("synthetic-old-local");
  });
  it("rejects malformed selected rings without changing the current signing key", () => {
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", "not-json");
    expect(resolveLocalVerifyKey("old-local").key).toBeNull();
    expect(resolveLocalSigningKey().key).toBe("synthetic-old-local");
  });
});
