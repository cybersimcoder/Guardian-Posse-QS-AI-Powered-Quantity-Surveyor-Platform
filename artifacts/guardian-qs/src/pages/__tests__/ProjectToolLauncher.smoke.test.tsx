import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: [], isLoading: false, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "test-proj" }),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));
beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});
afterEach(cleanup);

let Cmp: React.ComponentType<{ tool: string }>;
async function load() {
  if (!Cmp) { const m = await import("../ProjectToolLauncher"); Cmp = m.default as React.ComponentType<{ tool: string }>; }
  return Cmp;
}

describe("ProjectToolLauncher — smoke (with tool prop)", () => {
  it("renders without throwing with a valid tool", async () => {
    const C = await load();
    expect(() => render(<C tool="rwp" />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C tool="rwp" />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
