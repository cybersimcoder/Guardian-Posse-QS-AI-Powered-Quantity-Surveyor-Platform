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

describe("guardianposse-grid NucleusCodec — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../NucleusCodec");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("shows bounded statuses and receipt fields for the integrated proof", async () => {
    const { default: C } = await import("../NucleusCodec");
    render(React.createElement(C));
    fireEvent.click(screen.getByRole("button", { name: /run integrated proof/i }));

    expect(screen.getByText("PCM_TARGET")).toBeTruthy();
    expect(screen.getByText("UNAVAILABLE")).toBeTruthy();
    expect(screen.getAllByText("APWR").length).toBeGreaterThan(0);
    expect(screen.getByText("ADVISORY")).toBeTruthy();
    expect(screen.getByText(/final governed receipt tag/i)).toBeTruthy();
    expect(screen.getByText(/not a patentability opinion/i)).toBeTruthy();
  });
});
