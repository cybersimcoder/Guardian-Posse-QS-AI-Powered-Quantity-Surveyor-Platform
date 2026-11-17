import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signAuditRecord, verifyAuditRecord, verifyAuditChain, GENESIS_PREV_MAC } from "./audit-integrity.js";
import { signPayload } from "./auditKeyAuthority.js";

const kms = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@aws-sdk/client-kms", () => ({
  KMSClient: class { send = kms.send; },
  GenerateMacCommand: class { kind = "generate"; constructor(public input: any) {} },
  VerifyMacCommand: class { kind = "verify"; constructor(public input: any) {} },
}));

const record = {
  eventType: "cm.attempt.started", userEmail: null, ipAddress: null,
  method: "POST", path: null, statusCode: 200,
  metadata: { chain: { stream: "synthetic-kms", schemaVersion: 1 } },
};

beforeEach(() => {
  vi.stubEnv("AUDIT_KEY_AUTHORITY", "aws-kms");
  vi.stubEnv("AUDIT_KMS_KEY_ID", "synthetic-kms-key-not-an-AWS-resource");
  vi.stubEnv("AUDIT_REQUIRE_PQC", "");
  vi.stubEnv("AUDIT_PQC_SECRET_KEY", "");
  vi.stubEnv("AUDIT_PQC_PUBLIC_KEY", "");
  kms.send.mockReset().mockImplementation(async command => {
    const mac = createHmac("sha384", "synthetic-kms-test-only").update(command.input.Message).digest();
    return command.kind === "generate" ? { Mac: mac } : { MacValid: mac.equals(command.input.Mac) };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("KMS receipt wire compatibility — mocked SDK, no network", () => {
  it("verifies its unchanged raw SHA384 tag and exact-byte chain", async () => {
    const integrity = await signAuditRecord(record, undefined, { prevMac: GENESIS_PREV_MAC });
    const before = JSON.stringify(integrity);
    expect(integrity.alg).toBe("HMAC-SHA384");
    expect(integrity.mac).toMatch(/^[a-f0-9]{96}$/);
    expect((await verifyAuditRecord(record, integrity)).valid).toBe(true);
    expect((await verifyAuditChain([{ id: 1, record, integrity }])).valid).toBe(true);
    expect(JSON.stringify(integrity)).toBe(before);
    expect(kms.send.mock.calls.every(([command]) => command.input.MacAlgorithm === "HMAC_SHA_384")).toBe(true);
  });

  it("reports the actual signing algorithm from the authority", async () => {
    expect(await signPayload("synthetic")).toMatchObject({ ok: true, algName: "HMAC-SHA384" });
  });

  it("rejects a valid receipt with altered content", async () => {
    const integrity = await signAuditRecord(record);
    expect((await verifyAuditRecord({ ...record, eventType: "altered" }, integrity)).valid).toBe(false);
  });

  it.each(["HMAC-SHA256", "HMAC-SHA512"] as const)("rejects a KMS tag relabeled %s before SDK verification", async alg => {
    const integrity = await signAuditRecord(record);
    kms.send.mockClear();
    expect((await verifyAuditRecord(record, { ...integrity, alg })).valid).toBe(false);
    expect(kms.send).not.toHaveBeenCalled();
  });

  it("does not admit bare SHA384 for a local key identity", async () => {
    const integrity = await signAuditRecord(record);
    expect((await verifyAuditRecord(record, { ...integrity, keyId: "local" })).valid).toBe(false);
  });

  it.each([0, 32, 47, 49])("rejects a malformed %i-byte KMS response at signing", async length => {
    kms.send.mockResolvedValue({ Mac: Buffer.alloc(length) });
    const integrity = await signAuditRecord(record);
    expect(integrity.keyed).toBe(false);
    expect(integrity.mac).toBeNull();
  });

  it("fails closed on SDK failure without a local-authority fallback", async () => {
    kms.send.mockRejectedValue(new Error("synthetic SDK unavailable"));
    vi.stubEnv("AUDIT_SIGNING_KEY", "synthetic-local-key-must-not-be-used");
    const integrity = await signAuditRecord(record);
    expect(integrity.keyed).toBe(false);
    expect(integrity.mac).toBeNull();
  });
});
