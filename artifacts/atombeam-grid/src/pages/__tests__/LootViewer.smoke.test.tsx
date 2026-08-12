import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@/lib/api", () => ({ API_BASE: "http://localhost:8080/api/" }));

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ getToken: async () => null, isSignedIn: false, isLoaded: true }),
  useUser: () => ({ user: null, isLoaded: true, isSignedIn: false }),
  SignedIn: ({ children }: { children: React.ReactNode }) => children,
  SignedOut: ({ children }: { children: React.ReactNode }) => children,
  ClerkProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Silence fetch — LootViewer calls fetch on mount; return empty payload so effects resolve fast
vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
  ok: true,
  json: async () => ({ artifacts: [], pcaps: [] }),
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useLocation: () => ["/loot-viewer", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as unknown as Record<string, unknown>).IntersectionObserver =
      class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as unknown as Record<string, unknown>).ResizeObserver =
      class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView)
    Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("atombeam-grid LootViewer — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../LootViewer");
    expect(() => render(React.createElement(C))).not.toThrow();
  });
});
