/**
 * Module-integrity smoke test — ai-governance-evidence Registry
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";
import { afterEach, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ai-governance-evidence Registry — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Registry");
    expect(typeof mod.default).toBe("function");
  });

  it("hands registry users to authenticated package snapshots instead of direct JSON exports", async () => {
    localStorage.setItem("gp_session_token", "registry-session-token");
    const mod = await import("../Registry");
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), init });
      return {
        ok: true,
        json: async () => ({ framework: "CMMC L2 catalog", total: 0, met: 0, families: [] }),
      };
    }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const Registry = mod.default;
    render(<QueryClientProvider client={queryClient}><Registry /></QueryClientProvider>);

    const handoff = await screen.findByRole("link", { name: "Open authenticated evidence snapshot" });
    expect(handoff.getAttribute("href")).toBe("/packages");
    expect(requests[0]?.init?.headers).toMatchObject({ Authorization: "Bearer registry-session-token" });
  });
});
