import { afterEach, describe, expect, it, vi } from "vitest";
import { readSpiderClawRelayManifest } from "./spiderclawRelayRead.js";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("SpiderClaw fixed signed read adapter", () => {
  it("sends only the fixed signed GET and retains a digest, not received content", async () => {
    vi.stubEnv("NODE_ROLE", "hub");
    vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
    vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "opportunistic");
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "synthetic-read-key");
    vi.stubEnv("GP_RELAY_ID", "synthetic-relay");
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, marker: "DO_NOT_RETAIN_RECEIVER_CONTENT" }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", send);
    const evidence = await readSpiderClawRelayManifest();
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toBe(evidence.endpoint);
    expect(send.mock.calls[0][1].method).toBe("GET");
    expect(send.mock.calls[0][1].body).toBeUndefined();
    expect(send.mock.calls[0][1].headers["X-GP-Signature"]).toMatch(/^sig=[a-f0-9]{64}$/);
    expect(JSON.stringify(evidence)).not.toMatch(/DO_NOT_RETAIN_RECEIVER_CONTENT|synthetic-read-key/);
    expect(evidence.receiverCustody).toBe("not-established");
  });
  it("honors offline policy without a request or successful fallback", async () => {
    vi.stubEnv("NODE_ROLE", "hub"); vi.stubEnv("GP_HUB_PROFILE", "all-in-one"); vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "offline");
    const send = vi.fn(); vi.stubGlobal("fetch", send);
    await expect(readSpiderClawRelayManifest()).rejects.toThrow(/offline/);
    expect(send).not.toHaveBeenCalled();
  });
});
