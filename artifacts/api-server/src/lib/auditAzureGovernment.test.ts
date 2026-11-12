import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac, createHash } from "node:crypto";
const fixture = vi.hoisted(() => ({
  sign: vi.fn(), verify: vi.fn(), token: vi.fn(), clients: [] as any[], identities: [] as any[],
}));
vi.mock("@azure/identity", () => ({ ManagedIdentityCredential: class {
  constructor(options: unknown) { fixture.identities.push(options); }
  getToken(scopes: unknown, options: unknown) { return fixture.token(scopes, options); }
} }));
vi.mock("@azure/keyvault-keys", () => ({ CryptographyClient: class {
  constructor(readonly id: string, readonly credential: any, readonly options: unknown) { fixture.clients.push(this); }
  sign(algorithm: string, bytes: Uint8Array, options: unknown) { return fixture.sign(this, algorithm, bytes, options); }
  verify(algorithm: string, bytes: Uint8Array, mac: Uint8Array, options: unknown) { return fixture.verify(this, algorithm, bytes, mac, options); }
} }));
import { activeAuthorityName, currentKeyIdentity, signPayload, verifyPayload, auditKeyAuthorityStatus } from "./auditKeyAuthority.js";
import { signAuditRecord, verifyAuditRecord, verifyAuditChain, GENESIS_PREV_MAC } from "./audit-integrity.js";
const tenant = "11111111-1111-4111-8111-111111111111";
const A = "https://fixture-a.managedhsm.usgovcloudapi.net/keys/audit/" + "a".repeat(32);
const B = "https://fixture-a.managedhsm.usgovcloudapi.net/keys/audit/" + "b".repeat(32);
const secret = Buffer.from("public-unit-test-hmac-key-not-a-live-HSM-key");
const record = { eventType: "fixture", userEmail: "fixture@example.invalid", ipAddress: null,
  method: "GET", path: "/fixture", statusCode: 200, metadata: { fixture: true } };
const id = (uri: string) => "azure-gov-hsm:HS384:" + createHash("sha256").update(uri).digest("hex");
beforeEach(() => {
  vi.stubEnv("AUDIT_KEY_AUTHORITY", "azure-government-hsm"); vi.stubEnv("AUDIT_AZURE_GOV_ENABLED", "1");
  vi.stubEnv("ENCLAVE_OFFLINE", "0"); vi.stubEnv("AUDIT_AZURE_GOV_KEY_VERSION", A);
  vi.stubEnv("AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS", "[]"); vi.stubEnv("AUDIT_AZURE_GOV_TENANT_ID", tenant);
  vi.stubEnv("AUDIT_AZURE_GOV_MANAGED_IDENTITY_CLIENT_ID", "");
  vi.stubEnv("AUDIT_REQUIRE_PQC", "0"); vi.stubEnv("AUDIT_PQC_SECRET_KEY", "");
  fixture.sign.mockReset(); fixture.verify.mockReset(); fixture.token.mockReset();
  fixture.clients.length = 0; fixture.identities.length = 0;
  fixture.token.mockResolvedValue({ token: "fixture." + Buffer.from(JSON.stringify({ tid: tenant })).toString("base64url") + ".fixture",
    expiresOnTimestamp: Date.now() + 3600000 });
  fixture.sign.mockImplementation(async (client, algorithm, bytes) => {
    await client.credential.getToken("https://managedhsm.usgovcloudapi.net/.default");
    return { keyID: client.id, algorithm, result: createHmac("sha384", secret).update(bytes).digest() };
  });
  fixture.verify.mockImplementation(async (client, _algorithm, bytes, mac) => {
    await client.credential.getToken("https://managedhsm.usgovcloudapi.net/.default");
    return { keyID: client.id, result: createHmac("sha384", secret).update(bytes).digest().equals(Buffer.from(mac)) };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
describe("disabled-by-default Azure Government audit adapter (simulated SDK, not live qualification)", () => {
  it("does not load credentials or call the SDK without both activation settings", async () => {
    vi.stubEnv("AUDIT_AZURE_GOV_ENABLED", "");
    expect((await signPayload("x", "a local key must not be used")).ok).toBe(false);
    expect((await currentKeyIdentity()).unavailable).toMatch(/disabled/);
    expect(fixture.clients.length).toBe(0);
    vi.stubEnv("AUDIT_KEY_AUTHORITY", "local"); vi.stubEnv("AUDIT_AZURE_GOV_ENABLED", "1");
    expect((await verifyPayload("x", id(A), "1:" + "a".repeat(96))).ok).toBe(false);
    expect(fixture.identities.length).toBe(0);
  });
  it("rejects unknown providers rather than falling back to a local key", async () => {
    vi.stubEnv("AUDIT_KEY_AUTHORITY", "azure-government-hms");
    expect(activeAuthorityName()).toBe("unavailable");
    expect((await signPayload("x", "must-not-sign")).ok).toBe(false);
    expect(auditKeyAuthorityStatus().configured).toBe(false);
  });
  it("preserves raw canonical bytes, HS384 and the existing SHA384 tag format", async () => {
    const payload = '{"exact":"message","unicode":"é"}';
    const result = await signPayload(payload);
    expect(result).toMatchObject({ ok: true, algName: "HMAC-SHA384", cmvpValidated: false });
    expect(result.mac).toBe("1:" + createHmac("sha384", secret).update(payload, "utf8").digest("hex"));
    expect(fixture.sign.mock.calls[0][1]).toBe("HS384");
    expect(Buffer.from(fixture.sign.mock.calls[0][2]).equals(Buffer.from(payload))).toBe(true);
    expect(fixture.clients[0].options).toMatchObject({ retryOptions: { maxRetries: 0 }, redirectOptions: { maxRetries: 0 } });
    expect((await verifyPayload(payload, id(A), result.mac!)).ok).toBe(true);
    expect((await verifyPayload(payload + "altered", id(A), result.mac!)).ok).toBe(false);
  });
  it("records the exact version's identity and verifies retained versions after rotation", async () => {
    const first = await signPayload("old");
    expect((await currentKeyIdentity()).keyId).toBe(id(A));
    vi.stubEnv("AUDIT_AZURE_GOV_KEY_VERSION", B); vi.stubEnv("AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS", JSON.stringify([A]));
    expect((await verifyPayload("old", id(A), first.mac!)).ok).toBe(true);
    expect(fixture.clients.at(-1).id).toBe(A);
    expect((await currentKeyIdentity()).keyId).toBe(id(B));
    const before = fixture.clients.length;
    vi.stubEnv("AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS", "[]");
    expect((await verifyPayload("old", id(A), first.mac!)).ok).toBe(false);
    expect(fixture.clients.length).toBe(before);
  });
  it("rejects a signing identity changed between envelope construction and signing", async () => {
    const first = (await currentKeyIdentity()).keyId;
    vi.stubEnv("AUDIT_AZURE_GOV_KEY_VERSION", B);
    expect((await signPayload("x", undefined, first)).ok).toBe(false);
    expect(fixture.sign).not.toHaveBeenCalled();
  });
  it.each([
    A.replace("usgovcloudapi.net", "azure.net"), A.replace("https:", "http:"),
    A.replace("https://", "https://user:password@"), A + "?override=1", A + "#fragment",
    A.replace("/keys/", ":443/keys/"), A.replace("/keys/", "/secrets/"), A.slice(0, -32),
    A.replace("usgovcloudapi.net", "usgovcloudapi.net.attacker.invalid"), A.replace("/keys/audit/", "/keys/%61udit/"),
  ])("refuses non-canonical or non-Government version URL without network access: %s", async value => {
    vi.stubEnv("AUDIT_AZURE_GOV_KEY_VERSION", value);
    expect((await signPayload("x")).ok).toBe(false); expect(fixture.clients.length).toBe(0);
  });
  it("rejects malformed historical registries without exposing parser input", async () => {
    vi.stubEnv("AUDIT_AZURE_GOV_VERIFY_KEY_VERSIONS", '{"private-fixture-data":');
    const outcome = await signPayload("x");
    expect(outcome.ok).toBe(false); expect(outcome.reason).not.toContain("private-fixture-data");
    expect(fixture.clients.length).toBe(0);
  });
  it("rejects a managed identity from a different tenant", async () => {
    fixture.token.mockResolvedValue({ token: "fixture." + Buffer.from('{"tid":"wrong-tenant"}').toString("base64url") + ".fixture" });
    const signed = await signPayload("x");
    expect(signed.ok).toBe(false); expect(signed.reason).not.toContain("wrong-tenant");
  });
  it("rejects unexpected versions, algorithms and MAC lengths returned by the service", async () => {
    for (const result of [{ keyID: B, algorithm: "HS384", result: Buffer.alloc(48) },
      { keyID: A, algorithm: "HS256", result: Buffer.alloc(48) }, { keyID: A, algorithm: "HS384", result: Buffer.alloc(32) }]) {
      fixture.sign.mockResolvedValueOnce(result);
      expect((await signPayload("x")).ok).toBe(false);
    }
  });
  it("does not expose SDK failures or silently downgrade", async () => {
    fixture.sign.mockRejectedValue(new Error("private-token-fixture"));
    const signed = await signPayload("x", "local-test-key");
    expect(signed.ok).toBe(false); expect(signed.cmvpValidated).toBe(false);
    expect(signed.reason).not.toContain("private-token-fixture");
    const envelope = await signAuditRecord(record);
    expect(envelope).toMatchObject({ alg: "none", keyed: false, mac: null });
  });
  it("bounds a stalled SDK request and aborts it", async () => {
    vi.useFakeTimers(); fixture.sign.mockImplementation(() => new Promise(() => {}));
    const pending = signPayload("x");
    await vi.waitFor(() => expect(fixture.sign).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(10001);
    const result = await pending;
    expect(result).toMatchObject({ ok: false, cmvpValidated: false, reason: "Azure Government audit operation timed out" });
    expect(fixture.sign.mock.calls[0][3].abortSignal.aborted).toBe(true);
  });
  it("rejects oversized payloads, malformed tags and offline enclave mode before network access", async () => {
    expect((await signPayload("x".repeat(4097))).ok).toBe(false);
    expect((await verifyPayload("x", id(A), "1:deadbeef")).ok).toBe(false);
    vi.stubEnv("ENCLAVE_OFFLINE", "1"); expect((await signPayload("x")).ok).toBe(false);
    expect(fixture.clients.length).toBe(0);
  });
  it("verifies real envelope/chain bindings without upgrading the FIPS posture", async () => {
    const first = await signAuditRecord(record, undefined, { prevMac: GENESIS_PREV_MAC });
    const second = await signAuditRecord(record, undefined, { prevMac: first.mac! });
    expect(first).toMatchObject({ keyId: id(A), alg: "HMAC-SHA384", keyed: true });
    expect((await verifyAuditRecord(record, first)).valid).toBe(true);
    expect((await verifyAuditRecord(record, { ...first, alg: "HMAC-SHA256" })).valid).toBe(false);
    expect((await verifyAuditChain([{ id: 1, record, integrity: first }, { id: 2, record, integrity: second }])).valid).toBe(true);
    expect(auditKeyAuthorityStatus()).toMatchObject({ configured: true, potentialCmvpValidated: false });
  });
});
