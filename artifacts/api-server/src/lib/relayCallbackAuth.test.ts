import { describe, expect, it } from "vitest";
import {
  configuredRelayCallbackKeys,
  signRelayCallback,
  verifyRelayCallback,
  type RelayCallbackKey,
} from "./relayCallbackAuth.js";

const key: RelayCallbackKey = {
  id: "gp-platform-2026-q3",
  secret: "a".repeat(48),
  service: "gpcybersecurity",
};
const rawBody = Buffer.from('{"project_id":7,"tenant_id":"owner@example.com"}');
const timestamp = "1780000000";
const nonce = "callbacknonce_1234567890";

function signedRequest(path = "/api/qs/agent-result", body = rawBody) {
  const signed = signRelayCallback(key, { method: "POST", path, rawBody: body, timestamp, nonce });
  return {
    method: "POST",
    originalUrl: path,
    baseUrl: "",
    path,
    headers: {
      "x-relay-key-id": key.id,
      "x-relay-timestamp": timestamp,
      "x-relay-nonce": nonce,
      "x-relay-signature": signed.signature,
    },
  };
}

describe("relay callback signing contract", () => {
  it("accepts a canonical signed upstream callback", () => {
    const result = verifyRelayCallback(signedRequest() as any, rawBody, Number(timestamp), [key]);
    expect(result).toMatchObject({
      ok: true,
      value: { keyId: key.id, service: "gpcybersecurity", canonicalPath: "/api/qs/agent-result" },
    });
  });

  it("rejects a forged body even when all signed headers are replayed", () => {
    const result = verifyRelayCallback(signedRequest() as any, Buffer.from('{"project_id":8}'), Number(timestamp), [key]);
    expect(result).toEqual({ ok: false, error: "relay_callback_signature_invalid" });
  });

  it("binds query parameters into the signed read path", () => {
    const path = "/api/qs/measurements?project_id=7&tenant_id=owner%40example.com";
    const result = verifyRelayCallback(signedRequest(path) as any, rawBody, Number(timestamp), [key]);
    expect(result).toMatchObject({ ok: true, value: { canonicalPath: path } });
  });

  it("rejects stale requests and malformed nonces before callback processing", () => {
    const stale = verifyRelayCallback(signedRequest() as any, rawBody, Number(timestamp) + 301, [key]);
    expect(stale).toEqual({ ok: false, error: "relay_callback_timestamp_stale" });
    const malformed = signedRequest() as any;
    malformed.headers["x-relay-nonce"] = "short";
    expect(verifyRelayCallback(malformed, rawBody, Number(timestamp), [key]))
      .toEqual({ ok: false, error: "relay_callback_nonce_invalid" });
  });

  it("supports an overlapping key ring and fails closed without a configured key", () => {
    const retired: RelayCallbackKey = { id: "gp-platform-2026-q2", secret: "b".repeat(48), service: "gpcybersecurity" };
    const signed = signRelayCallback(retired, {
      method: "POST", path: "/api/qs/agent-result", rawBody, timestamp, nonce,
    });
    const request = signedRequest() as any;
    request.headers["x-relay-key-id"] = retired.id;
    request.headers["x-relay-signature"] = signed.signature;
    expect(verifyRelayCallback(request, rawBody, Number(timestamp), [key, retired])).toMatchObject({ ok: true, value: { keyId: retired.id } });
    expect(verifyRelayCallback(request, rawBody, Number(timestamp), [])).toEqual({ ok: false, error: "relay_callback_auth_unconfigured" });
  });

  it("parses only valid explicit rotation-ring entries", () => {
    expect(configuredRelayCallbackKeys({ RELAY_CALLBACK_KEY_RING: JSON.stringify([key]) } as NodeJS.ProcessEnv))
      .toMatchObject([{ id: key.id, secret: key.secret, allowedTenants: [], allowedProjectIds: [] }]);
    expect(configuredRelayCallbackKeys({ RELAY_CALLBACK_KEY_RING: "{bad json}" } as NodeJS.ProcessEnv)).toEqual([]);
  });
});