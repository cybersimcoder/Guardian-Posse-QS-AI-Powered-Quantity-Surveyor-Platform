import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";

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
  window.history.replaceState({}, "", "/");
});

describe("kojie-tools WrsCalculator — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../WrsCalculator");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("withholds the embedded Sign Test decision when every reading ties at DCGL_W", async () => {
    window.history.replaceState({}, "", "/?dcglw=5000&measurements=5000%205000%205000%205000");
    const { default: C } = await import("../WrsCalculator");
    render(React.createElement(C));

    fireEvent.click(screen.getByRole("button", { name: /Sign Test — Class 2 & 3/i }));

    expect((screen.getByPlaceholderText("e.g. 5000") as HTMLInputElement).value).toBe("5000");
    expect((screen.getByPlaceholderText(/Minimum 4 values required per MARSSIM Table 5\.3/i) as HTMLTextAreaElement).value).toBe("5000 5000 5000 5000");
    expect(screen.getByText("n = 4")).toBeTruthy();
    expect(screen.queryByText(/^PASS$/)).toBeNull();
    expect(screen.queryByText(/^FAIL$/)).toBeNull();
    expect(screen.getByTestId("wrs-sign-test-insufficient").textContent).toContain("no Sign Test decision");
    expect(screen.getByTestId("sign-evidence-panel").textContent).toContain("No decision");
  });
});
