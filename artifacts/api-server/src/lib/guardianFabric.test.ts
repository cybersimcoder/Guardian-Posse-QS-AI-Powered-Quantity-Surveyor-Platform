import { describe, expect, it, vi } from "vitest";
import {
  boundedBackoffMs, discoverGuardianFabric, deriveGuardianConnectionState,
  pollSignedReceipt, resolveManifestEndpoint, submitSignedEnvelope, type DiscoveredGuardianFabric,
} from "./guardianFabric.js";

const publicDns = async () => ({ address: "8.8.8.8" });
const manifest = {
  protocolVersion: "guardian-connection-fabric/v1" as const, schemaVersion: 1 as const,
  trustBootstrap: "out-of-band" as const, signed: false as const, recipientId: "guardian-posse",
  capabilities: ["reference-only-envelope", "offline-signed-acks"],
  endpoints: { envelopes: "/api/guardian-fabric/v1/envelopes", acknowledgements: "/api/guardian-fabric/v1/acks" },
  classifications: ["PUBLIC", "INTERNAL", "CUI"] as ("PUBLIC" | "INTERNAL" | "CUI")[],
  ackDispositions: ["ACK_PENDING", "ACKNOWLEDGED", "REJECTED"] as ("ACK_PENDING" | "ACKNOWLEDGED" | "REJECTED")[],
};
const discovered: DiscoveredGuardianFabric = { manifest, canonicalDigest: "a".repeat(64) };
const envelope = { messageId: "msg-1", bytes: new Uint8Array([1, 2, 3]) };
const json = (value: unknown, status = 200, contentType = "application/json") =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": contentType } });

describe("Guardian Fabric discovery", () => {
  it("fails closed for the currently missing manifest", async () => {
    await expect(discoverGuardianFabric({ lookup: publicDns, fetch: vi.fn().mockResolvedValue(new Response("", { status: 404 })) }))
      .rejects.toThrow("HTTP 404");
  });
  it("rejects HTML, oversized bodies, redirects, and manifest mismatch", async () => {
    for (const response of [
      json("<html>", 200, "text/html"),
      new Response("x".repeat(20), { headers: { "content-type": "application/json", "content-length": "20" } }),
      new Response(null, { status: 302, headers: { location: "https://evil.test" } }),
      json({ ...manifest, schemaVersion: 2 }),
    ]) await expect(discoverGuardianFabric({ lookup: publicDns, maxBytes: 10, fetch: vi.fn().mockResolvedValue(response) })).rejects.toThrow();
  });
  it("rejects path traversal, encoded authority, and non-origin-relative paths", () => {
    for (const path of ["/../admin", "/%2f%2fevil.test", "//evil.test/ack", "https://evil.test/ack"]) {
      expect(() => resolveManifestEndpoint(path)).toThrow();
    }
  });
  it("derives states and bounds jittered exponential backoff", () => {
    expect(deriveGuardianConnectionState({ discovered: true, trusted: false, now: 1 })).toBe("DISCOVERED_UNTRUSTED");
    expect(deriveGuardianConnectionState({ discovered: true, trusted: true, retryAt: 2, now: 1 })).toBe("BACKING_OFF");
    expect(boundedBackoffMs(100, 1, 100, 1000)).toBe(1000);
  });
});

describe("Guardian Fabric transport", () => {
  it("does not acknowledge a tampered acknowledgement", async () => {
    const result = await submitSignedEnvelope(discovered, envelope, {
      lookup: publicDns, fetch: vi.fn().mockResolvedValue(json({ message_id: "other", status: "ok", signature: "bad" })),
      verifyAcknowledgement: vi.fn().mockReturnValue(true),
    });
    expect(result.status).toBe("SUBMITTED_UNKNOWN");
  });
  it("treats HTTP 202 as pending rather than a rejection or acknowledgement", async () => {
    const verifier = vi.fn();
    const result = await submitSignedEnvelope(discovered, envelope, {
      lookup: publicDns, fetch: vi.fn().mockResolvedValue(new Response(null, { status: 202 })),
      verifyAcknowledgement: verifier,
    });
    expect(result.status).toBe("ACK_PENDING");
    expect(verifier).not.toHaveBeenCalled();
  });
  it("returns unknown after timeout and preserves exact bytes/message id on caller retry", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
      .mockResolvedValueOnce(json({ message_id: "msg-1", status: "ok", signature: "sig" }));
    const dependencies = { lookup: publicDns, fetch: fetchMock, verifyAcknowledgement: vi.fn().mockReturnValue(true) };
    expect((await submitSignedEnvelope(discovered, envelope, dependencies)).status).toBe("SUBMITTED_UNKNOWN");
    expect((await submitSignedEnvelope(discovered, envelope, dependencies)).status).toBe("ACKNOWLEDGED");
    expect(fetchMock.mock.calls[0][1].body).toBe(envelope.bytes);
    expect(fetchMock.mock.calls[1][1].body).toBe(envelope.bytes);
    expect(fetchMock.mock.calls[1][1].headers["X-Guardian-Message-Id"]).toBe("msg-1");
  });
  it("polls only the explicit acknowledgement endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ message_id: "msg-1", status: "ok", signature: "sig" }));
    expect((await pollSignedReceipt(discovered, envelope, { lookup: publicDns, fetch: fetchMock, verifyAcknowledgement: () => true })).status).toBe("ACKNOWLEDGED");
    expect(fetchMock.mock.calls[0][0].toString()).toContain("/api/guardian-fabric/v1/acks");
  });

  it("passes the signed-wire digest and message identity to acknowledgement verification", async () => {
    const verifier = vi.fn().mockReturnValue(true);
    const signedBytes = new TextEncoder().encode('{"signature":"detached","z":1}');
    const result = await submitSignedEnvelope(discovered, { messageId: "wire-id", bytes: signedBytes }, {
      lookup: publicDns,
      fetch: vi.fn().mockResolvedValue(json({ message_id: "wire-id", status: "ok", signature: "sig" })),
      verifyAcknowledgement: verifier,
    });
    expect(result.status).toBe("ACKNOWLEDGED");
    expect(verifier).toHaveBeenCalledWith(
      expect.objectContaining({ message_id: "wire-id", signature: "sig" }),
      { messageId: "wire-id", envelopeDigest: "2cf64326e3869c58d383de5c9bfc1237bee853086ff44d61ec6d55012f032e22" },
    );
  });
});