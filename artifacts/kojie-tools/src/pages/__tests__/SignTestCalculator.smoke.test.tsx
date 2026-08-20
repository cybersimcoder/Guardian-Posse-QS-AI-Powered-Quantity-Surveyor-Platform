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
afterEach(cleanup);

describe("kojie-tools SignTestCalculator — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../SignTestCalculator");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it.each([
    ["all DCGL_W ties", "5000 5000 5000 5000", "0 non-tied measurements"],
    ["a mostly tied sample", "4900 5000 5000 5000", "1 non-tied measurement"],
  ])("with %s, withholds a Sign Test decision", async (_scenario, measurements, effectiveCount) => {
    const { default: C } = await import("../SignTestCalculator");
    render(React.createElement(C));

    fireEvent.change(screen.getByRole("textbox"), { target: { value: measurements } });
    fireEvent.click(screen.getByRole("button", { name: "Run Sign Test" }));

    expect(screen.getByTestId("sign-test-insufficient").textContent).toContain(effectiveCount);
    expect(screen.getByText(/no statistical decision is made/i)).toBeTruthy();
    expect(screen.queryByText("Sign Test PASS")).toBeNull();
    expect(screen.queryByText("Sign Test FAIL")).toBeNull();
    expect(screen.getByTestId("sign-evidence-panel").textContent).toContain("No decision");
  });
});
