import { describe, expect, it } from "vitest";
import { canonicalJson, envelopePreimage, sha256, validateEnvelope } from "./guardianConnectionFabric.js";

const validEnvelope = () => ({
  protocolVersion: "guardian-connection-fabric/v1",
  schema: "https://guardianposse.com/schema/guardian-connection-fabric/envelope/v1",
  messageId: "0dc65019-97e5-458e-96f4-5c3d7ccbe1f7",
  sender: "partner-a",
  recipient: "guardian-posse",
  keyId: "ed25519-2026",
  tenant: "project:42",
  project: 42,
  pilot: "17",
  purpose: "evidence-reference",
  classification: "INTERNAL",
  payload: { sha256: "a".repeat(64), byteCount: 14, reference: "guardian-fabric://partner-a/ref-17" },
  manifestDigest: "b".repeat(64),
  sequence: "1",
  previousReceiptHash: null,
  issuedAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2026-01-01T00:15:00.000Z",
  nonce: "nonce-with-at-least-sixteen-characters",
  signature: "a".repeat(64),
});

describe("Guardian Connection Fabric canonical bytes", () => {
  it("sorts object keys recursively with a stable vector", () => {
    const vector = { z: [true, { b: 2, a: "x" }], a: null };
    expect(canonicalJson(vector)).toBe('{"a":null,"z":[true,{"a":"x","b":2}]}');
    expect(sha256(canonicalJson(vector))).toBe("942f653eb2fdeb65000fb8c714fda34dbcdf5a3646bbd9f1be2a2198ab5bcd55");
  });
  it("never includes the detached signature in its preimage", () => {
    const envelope: any = { b: 1, signature: "ignored", a: 2 };
    expect(envelopePreimage(envelope)).toBe('{"a":2,"b":1}');
  });

  it("accepts the required reference-only payload metadata but rejects raw material recursively", () => {
    expect(validateEnvelope(validEnvelope()).payload.reference).toContain("guardian-fabric://");
    for (const mutation of [
      { payload: { ...validEnvelope().payload, rawContent: "do-not-store" } },
      { extensions: { nested: [{ document: "do-not-store" }] } },
      { Content: "do-not-store" },
    ]) {
      expect(() => validateEnvelope({ ...validEnvelope(), ...mutation })).toThrow(/raw_content_forbidden/);
    }
  });

  it("binds the tenant identifier exactly to its numeric project", () => {
    expect(() => validateEnvelope({ ...validEnvelope(), tenant: "project:43" })).toThrow(/tenant_project_mismatch/);
    expect(() => validateEnvelope({ ...validEnvelope(), tenant: "other:42" })).toThrow(/tenant_project_mismatch/);
  });

  it("rejects unexpected fields rather than treating them as executable instructions", () => {
    expect(() => validateEnvelope({ ...validEnvelope(), command: "curl https://example.invalid" })).toThrow();
    expect(() => validateEnvelope({ ...validEnvelope(), payload: { ...validEnvelope().payload, uri: "https://example.invalid" } })).toThrow();
  });
});