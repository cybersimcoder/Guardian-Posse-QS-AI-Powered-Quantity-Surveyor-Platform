import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href, to }: { children: React.ReactNode; href?: string; to?: string }) => React.createElement("a", { href: href ?? to }, children),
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

describe("kojie-tools RegulationsLibrary — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../RegulationsLibrary");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("uses the shared PCM backdrop without the old blue background utility", async () => {
    const { default: C } = await import("../RegulationsLibrary");
    const { container } = render(<C />);
    const page = container.querySelector(".regulations-page");
    expect(page?.classList.contains("gp-forest-stage")).toBe(true);
    expect(page?.classList.contains("bg-background")).toBe(false);
  });

  it("preserves search, category filters, related links and expandable references", async () => {
    const { default: C } = await import("../RegulationsLibrary");
    render(<C />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search regulations" }), { target: { value: "10 CFR 20" } });
    expect(screen.getByText("10 CFR 20")).toBeTruthy();
    expect(screen.getByRole("link", { name: "DAC Calculator" }).getAttribute("href")).toBe("/dac-calculator");
    fireEvent.click(screen.getAllByRole("button", { name: "Toggle details" })[0]);
    expect(screen.getByText(/§20.1001 Purpose/)).toBeTruthy();

    const electrical = screen.getByRole("button", { name: /Electrical/ });
    fireEvent.click(electrical);
    expect(electrical.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("No standards match your search.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.queryByText("No standards match your search.")).toBeNull();
    expect(screen.queryByText("10 CFR 20")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /All Standards/ }));
    expect(screen.getByText("10 CFR 20")).toBeTruthy();
  });
});
