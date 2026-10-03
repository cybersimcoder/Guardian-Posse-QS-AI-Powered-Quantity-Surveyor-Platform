import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import LanNetworkAnalyst from "../LanNetworkAnalyst";
vi.mock("@/lib/api", () => ({ getApiBase: () => "/local-proxy", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
vi.mock("@/lib/hubUrl", () => ({ isOfflineHub: () => true }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("uses the local same-origin API proxy and never hides a failed load as an empty LAN", async () => {
  const request = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({ detail: "Native database unavailable" }) }));
  vi.stubGlobal("fetch", request);
  render(<LanNetworkAnalyst />);
  expect((await screen.findByRole("alert")).textContent).toContain("not evidence of an empty LAN");
  expect(request.mock.calls.length).toBe(3);
  for (const [url] of request.mock.calls as unknown as [string][]) {
    expect(url).toMatch(/^\/local-proxy\/api\/lna\//);
    expect(url).not.toContain("http:");
  }
});