import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("guardianposse-grid NuclearTelemetry — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../NuclearTelemetry");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("labels browser-generated readings separately from the real chain API and reports HTTP errors", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url.includes("/verigate/nuclear/chain")
        ? { ok: false, status: 403, statusText: "Forbidden" }
        : { ok: false, status: 503, statusText: "Service Unavailable" },
    )));
    const { default: C } = await import("../NuclearTelemetry");
    render(React.createElement(C));

    expect(await screen.findByText(/Chain API returned 403 Forbidden/)).toBeTruthy();
    expect(screen.getByText(/Anchors API returned 503 Service Unavailable/)).toBeTruthy();
    expect(screen.getByText(/Source: API response only/)).toBeTruthy();
    expect(screen.getByText(/example values in this browser/)).toBeTruthy();
    expect(screen.getByText(/not readings from nuclear tools or instruments/)).toBeTruthy();
  });

  it("reports an unavailable API without substituting demo values", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network offline")));
    const { default: C } = await import("../NuclearTelemetry");
    render(React.createElement(C));

    expect(await screen.findByText(/Chain API unavailable: network offline/)).toBeTruthy();
    expect(screen.getByText(/Anchors API unavailable: network offline/)).toBeTruthy();
    expect(screen.queryByText(/Awaiting first chain API response/)).toBeNull();
  });

  it("renders chain state and anchors only from successful API responses", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(
      url.includes("/verigate/nuclear/chain")
        ? {
            ok: true,
            json: async () => ({ sessionIdx: 7, frameIdx: 19, chainHead: "api-chain-head" }),
          }
        : {
            ok: true,
            json: async () => ({
              anchors: [{
                record_type: "reading",
                tool: "MARSSIM WRS",
                frame_idx: 19,
                frame_hash: "api-anchor-hash",
                created_at: "2026-01-01T00:00:00.000Z",
              }],
            }),
          },
    )));
    const { default: C } = await import("../NuclearTelemetry");
    render(React.createElement(C));

    expect(await screen.findByText("api-chain-head", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getAllByText("19").length).toBeGreaterThan(0);
    expect(screen.getByText("Recent Real Anchors")).toBeTruthy();
    expect(screen.getAllByText("MARSSIM WRS").length).toBeGreaterThan(0);
  });
});
