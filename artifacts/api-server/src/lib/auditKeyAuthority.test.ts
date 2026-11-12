import { describe, it, expect, afterEach } from "vitest";
import {
  activeAuthorityName,
  currentKeyIdentity,
  signPayload,
  verifyPayload,
  auditKeyAuthorityStatus,
} from "./auditKeyAuthority.js";

const ENV_KEYS = [
  "AUDIT_KEY_AUTHORITY",
  "AUDIT_SIGNING_KEY",
  "AUDIT_SIGNING_KEY_ID",
  "AUDIT_KMS_KEY_ID",
  "AUDIT_HMAC_ALG",
] as const;

function snapshot() {
  return Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
}

function restore(snap: Record<string, string | undefined>) {
  for (const k of ENV_KEYS) {
    if (snap[k] === undefined) delete process.env[k];
    else process.env[k] = snap[k];
  }
}

describe("auditKeyAuthority — pluggable audit signing backend", () => {
  const snap = snapshot();
  afterEach(() => restore(snap));

  it("defaults to the local authority", () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    expect(activeAuthorityName()).toBe("local");
  });

  it("selects aws-kms only on exact opt-in", () => {
    process.env.AUDIT_KEY_AUTHORITY = "aws-kms";
    expect(activeAuthorityName()).toBe("aws-kms");
    process.env.AUDIT_KEY_AUTHORITY = "something-else";
    expect(activeAuthorityName()).toBe("unavailable");
  });

  it("local authority signs and verifies round-trip", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    const identity = await currentKeyIdentity();
    expect(identity.keyId).toBe("local-1");
    expect(identity.unavailable).toBeUndefined();

    const signed = await signPayload("payload-a");
    expect(signed.ok).toBe(true);
    expect(signed.cmvpValidated).toBe(false);
    expect(signed.mac).toMatch(/^1:[0-9a-f]{96}$/);

    const verified = await verifyPayload("payload-a", "local-1", signed.mac!);
    expect(verified.ok).toBe(true);

    const tampered = await verifyPayload("payload-b", "local-1", signed.mac!);
    expect(tampered.ok).toBe(false);
  });

  it("local authority reports unconfigured honestly, never fabricates a key", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    delete process.env.AUDIT_SIGNING_KEY;
    const identity = await currentKeyIdentity();
    expect(identity.unavailable).toMatch(/not configured/);
    const outcome = await signPayload("x");
    expect(outcome.ok).toBe(false);
  });

  it("aws-kms authority is dormant (unsigned, not silently downgraded to local) when unconfigured", async () => {
    process.env.AUDIT_KEY_AUTHORITY = "aws-kms";
    process.env.AUDIT_SIGNING_KEY = "local-test-key"; // present but must NOT be used
    delete process.env.AUDIT_KMS_KEY_ID;

    const identity = await currentKeyIdentity();
    expect(identity.unavailable).toMatch(/AUDIT_KMS_KEY_ID/);

    const outcome = await signPayload("x");
    expect(outcome.ok).toBe(false);
    expect(outcome.cmvpValidated).toBe(false);
    expect(outcome.reason).toMatch(/AUDIT_KMS_KEY_ID/);
  });

  it("aws-kms authority never claims cmvpValidated on a failed call", async () => {
    process.env.AUDIT_KEY_AUTHORITY = "aws-kms";
    process.env.AUDIT_KMS_KEY_ID = "arn:aws:kms:us-east-1:000000000000:key/does-not-exist";
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    const outcome = await signPayload("x");
    // No real AWS credentials/network in this environment — the call must
    // fail closed (unsigned) rather than ever fabricating a validated tag.
    expect(outcome.ok).toBe(false);
    expect(outcome.cmvpValidated).toBe(false);
  }, 20_000);

  it("hash agility defaults to SHA-384 (CNSA 2.0 system default)", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    delete process.env.AUDIT_HMAC_ALG;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    const signed = await signPayload("payload-a");
    expect(signed.mac).toMatch(/^1:[0-9a-f]{96}$/);
    expect(signed.algName).toBe("HMAC-SHA384");
  });

  it("opting into AUDIT_HMAC_ALG=sha384 signs new records at CNSA 2.0 strength", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    process.env.AUDIT_HMAC_ALG = "sha384";
    const signed = await signPayload("payload-a");
    expect(signed.ok).toBe(true);
    expect(signed.algName).toBe("HMAC-SHA384");
    expect(signed.mac).toMatch(/^1:[0-9a-f]{96}$/);

    const verified = await verifyPayload("payload-a", "local-1", signed.mac!);
    expect(verified.ok).toBe(true);
    expect(verified.algName).toBe("HMAC-SHA384");

    const tampered = await verifyPayload("payload-b", "local-1", signed.mac!);
    expect(tampered.ok).toBe(false);
  });

  it("opting into AUDIT_HMAC_ALG=sha512 signs new records at max CNSA 2.0 strength", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    process.env.AUDIT_HMAC_ALG = "sha512";
    const signed = await signPayload("payload-a");
    expect(signed.algName).toBe("HMAC-SHA512");
    expect(signed.mac).toMatch(/^2:[0-9a-f]{128}$/);
    const verified = await verifyPayload("payload-a", "local-1", signed.mac!);
    expect(verified.ok).toBe(true);
  });

  it("verifies a SHA-384 default record unchanged after AUDIT_HMAC_ALG is explicitly set to sha384", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    delete process.env.AUDIT_HMAC_ALG;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    const legacySigned = await signPayload("payload-a");
    expect(legacySigned.mac).toMatch(/^1:[0-9a-f]{96}$/);

    // Operator rotates the config to CNSA 2.0 strength for NEW records only.
    process.env.AUDIT_HMAC_ALG = "sha384";
    const verifiedOld = await verifyPayload("payload-a", "local-1", legacySigned.mac!);
    expect(verifiedOld.ok).toBe(true);
    expect(verifiedOld.algName).toBe("HMAC-SHA384");

    const newSigned = await signPayload("payload-a");
    expect(newSigned.mac).toMatch(/^1:[0-9a-f]{96}$/);
    const verifiedNew = await verifyPayload("payload-a", "local-1", newSigned.mac!);
    expect(verifiedNew.ok).toBe(true);
    expect(verifiedNew.algName).toBe("HMAC-SHA384");
  });

  it("rejects a malformed/unrecognized mac tag rather than throwing", async () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    process.env.AUDIT_SIGNING_KEY = "local-test-key";
    process.env.AUDIT_SIGNING_KEY_ID = "local-1";
    const outcome = await verifyPayload("payload-a", "local-1", "3:deadbeef");
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toMatch(/malformed/);
  });

  it("status note reflects the active hash algorithm honestly", () => {
    delete process.env.AUDIT_KEY_AUTHORITY;
    delete process.env.AUDIT_HMAC_ALG;
    expect(auditKeyAuthorityStatus().note).toMatch(/HMAC-SHA384/);
    process.env.AUDIT_HMAC_ALG = "sha384";
    expect(auditKeyAuthorityStatus().note).toMatch(/HMAC-SHA384/);
  });

  it("status report never claims validation without configuration", () => {
    process.env.AUDIT_KEY_AUTHORITY = "aws-kms";
    delete process.env.AUDIT_KMS_KEY_ID;
    const status = auditKeyAuthorityStatus();
    expect(status.authority).toBe("aws-kms");
    expect(status.configured).toBe(false);
    expect(status.potentialCmvpValidated).toBe(false);

    process.env.AUDIT_KEY_AUTHORITY = "local";
    const localStatus = auditKeyAuthorityStatus();
    expect(localStatus.potentialCmvpValidated).toBe(false);
  });
});
