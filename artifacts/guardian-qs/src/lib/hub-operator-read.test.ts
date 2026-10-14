import { afterEach, describe, expect, it, vi } from "vitest";
import { readHubOperatorJSON } from "./hub-operator-read";

const read = () => readHubOperatorJSON("", "/relay/gp/pcm-telemetry",
  async () => "fixture-token", new AbortController().signal);
const response = (body: unknown, status: number) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});
afterEach(() => vi.unstubAllGlobals());

describe("operator read authentication attribution", () => {
  it.each([401, 403])("distinguishes receiver rejection at HTTP %s", async status => {
    vi.stubGlobal("fetch", vi.fn(async () => response({
      origin: "upstream", error: "gp_relay_upstream_rejected", readOnly: true,
      upstreamStatus: status,
    }, status)));
    await expect(read()).rejects.toThrow("not a browser-session or super-admin permission failure");
  });
  it("preserves the local session-required error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ error: "unauthorized" }, 401)));
    await expect(read()).rejects.toThrow("Verified session required");
  });
  it("does not trust an incomplete upstream marker", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ origin: "upstream" }, 403)));
    await expect(read()).rejects.toThrow("this identity is not authorized");
  });
  it("bounds error bodies and never displays arbitrary upstream text", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ message: "x".repeat(9000) }, 401)));
    await expect(read()).rejects.toThrow("Verified session required");
  });
  it("still returns successful JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ ok: true }, 200)));
    await expect(read()).resolves.toEqual({ ok: true });
  });
});
