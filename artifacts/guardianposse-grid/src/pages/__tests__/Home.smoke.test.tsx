import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";

vi.mock("@/components/PageMeta", () => ({ PageMeta: () => null }));

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement("a", { href, ...props }, children),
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

describe("guardianposse-grid Home — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Home");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("uses the real contact destination instead of a showcase modal", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(screen.getByRole("link", { name: "Contact Guardian Posse" }).getAttribute("href")).toBe("/contact");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("retains Pi operations and exposes real installation and verification paths", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    const operations = screen.getByRole("navigation", { name: "Pi operations" });
    expect(within(operations).getAllByRole("link").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-home-installer-pi").getAttribute("href")).toBe("/installer-pi");
    expect(screen.getByTestId("link-home-pi-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("link-home-receipts").getAttribute("href")).toBe("/receipts");
    expect(screen.queryByText("See Governance Demos")).toBeNull();
  });
});
