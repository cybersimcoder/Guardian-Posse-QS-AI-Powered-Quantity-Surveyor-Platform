import { afterEach, describe, expect, it, vi } from "vitest";
import { admittedHeartbeatAck, heartbeatToken, type HeartbeatPayload } from "./relayHeartbeatV1.js";
import { decodeRelayCredential, encodeRelayCredential } from "./relayCredentialDatabase.js";
import { createHmac } from "node:crypto";

const payload: HeartbeatPayload = { relay_id: "fixture", tenant_id: "fixture-owner", protocol_version: "relay-heartbeat.v1",
  heartbeat_id: "be9588a1-a0e8-4c19-aeef-53d038cdfa26", heartbeat_seq: 7, sent_at: "2026-11-23T01:00:00Z" };
const now = Date.parse(payload.sent_at);
const ack = { ...payload, success: true, acknowledged: true, received_at: payload.sent_at };
afterEach(() => vi.unstubAllEnvs());
describe("exact sequenced heartbeat admission", () => {
  it("admits only the exact request and excludes unverified command/VeriGate data", () => {
    const admitted = admittedHeartbeatAck({ ...ack, pending_commands: [{ execute: "never" }], verigate: { overall_pass: true } }, payload, now);
    expect(admitted?.heartbeat_seq).toBe(7);
    expect(admitted).not.toHaveProperty("pending_commands"); expect(admitted).not.toHaveProperty("verigate");
  });
  it.each([
    { relay_id: "other" }, { tenant_id: "other" }, { heartbeat_id: "other" },
    { heartbeat_seq: 8 }, { protocol_version: "legacy" }, { acknowledged: false },
    { success: false }, { received_at: "2020-01-01T00:00:00Z" }, { received_at: "invalid" },
  ])("rejects wrong or stale acknowledgement %j", patch => {
    expect(admittedHeartbeatAck({ ...ack, ...patch }, payload, now)).toBeNull();
  });
  it("binds the existing identity and tenant to an expiring HS256 token", () => {
    const token = heartbeatToken(payload, "fixture-key", now);
    const [header, body, sig] = token.split(".");
    const claims = JSON.parse(Buffer.from(body, "base64url").toString());
    expect(claims.relay_id).toBe(payload.relay_id); expect(claims.tenant_id).toBe(payload.tenant_id);
    expect(claims.exp - claims.iat).toBe(300);
    expect(sig).toBe(createHmac("sha256", "fixture-key").update(`${header}.${body}`).digest("base64url"));
  });
});
describe("database credential encryption", () => {
  it("survives reconstruction while rejecting transplantation and tampering", () => {
    vi.stubEnv("PLATFORM_ENCRYPTION_KEY", "synthetic-custody-root");
    const encoded = encodeRelayCredential("https://gpcybersecurity.com", "fixture", "fixture-secret");
    expect(encoded).not.toContain("fixture-secret");
    expect(decodeRelayCredential(encoded, "https://gpcybersecurity.com", "fixture")).toBe("fixture-secret");
    expect(() => decodeRelayCredential(encoded, "https://gpcybersecurity.com", "other")).toThrow();
    expect(() => decodeRelayCredential(encoded.replace(/^./, encoded[0] === "A" ? "B" : "A"), "https://gpcybersecurity.com", "fixture")).toThrow();
    vi.stubEnv("PLATFORM_ENCRYPTION_KEY", "different-root");
    expect(() => decodeRelayCredential(encoded, "https://gpcybersecurity.com", "fixture")).toThrow();
  });
  it("never uses the database crypto development fallback", () => {
    vi.stubEnv("PLATFORM_ENCRYPTION_KEY", "");
    expect(() => encodeRelayCredential("https://gpcybersecurity.com", "fixture", "secret")).toThrow();
    expect(() => decodeRelayCredential("anything", "https://gpcybersecurity.com", "fixture")).toThrow();
  });
});
