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

describe("kojie-tools ConfigManagement — smoke", () => {
  it("renders without throwing", async () => {
    window.history.replaceState({}, "", "/config-management?cmmcPolicyKey=incident-response");
    const { default: C } = await import("../ConfigManagement");
    expect(() => render(React.createElement(C))).not.toThrow();
    expect(screen.getByTestId("cmmc-policy-cm-plan").textContent).toContain("GP-CM-PLAN-001");
    expect(screen.getByText("CMMC-POLICY/incident-response")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open CMMC Policy Register/i }).getAttribute("href"))
      .toBe("/cmmc-evidence?tab=policies&policyKey=incident-response");
  });
});
