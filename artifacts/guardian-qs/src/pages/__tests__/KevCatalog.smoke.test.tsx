import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({
    data: undefined,
    isLoading: false,
    isError: true,
    error: new Error("Authentication required. Please sign in."),
  }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
  if (typeof window !== "undefined" && !window.EventSource) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).EventSource = class {
      addEventListener() {} removeEventListener() {} close() {}
    };
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});
afterEach(cleanup);

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../KevCatalog"); Cmp = m.default; }
  return Cmp;
}

describe("KevCatalog — smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("shows an explicit service error instead of a blank page", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toContain("CISA KEV data is temporarily unavailable.");
    expect(document.body.textContent).toContain("Authentication required. Please sign in.");
  });
});
