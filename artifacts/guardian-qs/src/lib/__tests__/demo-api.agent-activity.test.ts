import { afterEach, expect, it, vi } from "vitest";

vi.mock("../demo-data", async importOriginal => ({
  ...await importOriginal<typeof import("../demo-data")>(), isDemoMode: () => true,
}));
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
it.each(["", "/api-server"])("keeps activity history real and authenticated even with a stale demo flag at %s", async prefix => {
  const network = vi.fn().mockResolvedValue(new Response("Unauthorized", { status: 401 }));
  vi.stubGlobal("fetch", network);
  const { installDemoFetchInterceptor } = await import("../demo-api");
  installDemoFetchInterceptor();
  const url = `${prefix}/api/log-agg/agent-activity?hours=24&limit=100`;
  const response = await window.fetch(url, { headers: { Authorization: "Bearer synthetic" } });
  expect(response.status).toBe(401);
  expect(network).toHaveBeenCalledWith(url, { headers: { Authorization: "Bearer synthetic" } });
});
