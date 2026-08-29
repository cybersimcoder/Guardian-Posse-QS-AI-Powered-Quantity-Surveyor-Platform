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

describe("kojie-tools Home — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Home");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("shows Guardian Posse and Brown Federal Services around the AI Governer shield", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(screen.getByTestId("ai-governor-brand-alliance")).toBeTruthy();
    expect(screen.getByAltText("Guardian Posse")).toBeTruthy();
    expect(screen.getByText("AI Governer")).toBeTruthy();
    expect(screen.getByAltText("Brown Federal Services")).toBeTruthy();
  });

  it("uses artifact-relative logo URLs so the public preview does not 404 assets", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(screen.getByAltText("Guardian Posse").getAttribute("src")).toMatch(/guardian-posse-logo\.png$/);
    expect(screen.getByAltText("Brown Federal Services").getAttribute("src")).toMatch(/brown-federal-mark\.svg$/);
  });
});
