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
afterEach(cleanup);

describe("guardianposse-grid OfflineComplianceChain — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../OfflineComplianceChain");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("states that structural verification is not compliance", async () => {
    const { default: C } = await import("../OfflineComplianceChain");
    render(React.createElement(C));
    expect(screen.getByText(/A displayed structural PASS means only/i)).toBeTruthy();
    expect(screen.getByText(/not evidence collection, acceptance, or SAT/i)).toBeTruthy();
  });
});
