import { afterEach, describe, expect, it, vi } from "vitest";
import { spiderclawRequest } from "./spiderclaw-request";

vi.mock("./api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer test-only" }) }));
afterEach(() => vi.unstubAllGlobals());
describe("SpiderClaw operational requests", () => {
  it("uses the routed API slash and authenticated session", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ packs: [] }) });
    vi.stubGlobal("fetch", request);
    await spiderclawRequest("/skill-packs");
    expect(request).toHaveBeenCalledWith("/api/spiderclaw/skill-packs", expect.objectContaining({
      credentials: "include", headers: { Authorization: "Bearer test-only" },
    }));
  });
  it("does not turn rejected mutations into success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: "spiderclaw_installed_hub_required" }) }));
    await expect(spiderclawRequest("/jobs", { method: "POST" })).rejects.toThrow("spiderclaw_installed_hub_required");
  });
});
