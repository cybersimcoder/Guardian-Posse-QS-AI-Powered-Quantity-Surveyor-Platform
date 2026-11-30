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
vi.mock("@clerk/react", () => ({
  useAuth: () => ({ getToken: async () => null, isSignedIn: false, isLoaded: true }),
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardianposse-grid CmmcReadiness — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../CmmcReadiness");
    expect(() => render(React.createElement(C))).not.toThrow();
  });
  it("hands off evidence exports to the canonical owner-authenticated package UI", async () => {
    const { default: C } = await import("../CmmcReadiness");
    render(React.createElement(C));
    expect(screen.getByRole("link", { name: /Open authenticated evidence snapshots/ }).getAttribute("href"))
      .toBe("/ai-governance-evidence/packages");
    expect(screen.queryByText("POA&M Spreadsheet")).toBeNull();
  });
});
