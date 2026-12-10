/**
 * Module-integrity smoke test — ai-governance-evidence Registry
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";
import { afterEach, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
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
    render(<Router base="/ai-governance-evidence"><QueryClientProvider client={queryClient}><Registry /></QueryClientProvider></Router>);

    const handoff = await screen.findByRole("link", { name: "Open authenticated evidence snapshot" });
    expect(handoff.getAttribute("href")).toBe("/ai-governance-evidence/packages");
    expect(requests[0]?.init?.headers).toMatchObject({ Authorization: "Bearer registry-session-token" });
  });

  it("shows a static catalog as unassessed rather than blank totals and 0% compliance", async () => {
    const { default: Registry } = await import("../Registry");
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({
        framework: "CMMC Level 2 catalog", total: 110, catalogOnly: true,
        families: [{
          abbrev: "AC", name: "Access Control", practices: 22, met: 0, score: 0, gpReceipt: "reference",
          controls: [{ id: "3.1.1", title: "Limit access", status: "CATALOG_ONLY", mechanism: "Reference guidance", gpReceipt: "reference" }],
        }],
      }),
    })));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<Router base="/ai-governance-evidence"><QueryClientProvider client={queryClient}><Registry /></QueryClientProvider></Router>);
    expect(await screen.findByText(/110 catalog practices · not assessed/)).toBeTruthy();
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.queryByText("0/22")).toBeNull();
    expect(screen.getByRole("button", { name: "MET" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: /CATALOG ONLY/ }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: /Access Control/ }).getAttribute("aria-expanded")).toBe("false");
  });
});
