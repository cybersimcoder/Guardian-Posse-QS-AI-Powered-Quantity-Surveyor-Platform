import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});

afterEach(cleanup);

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../FleetCommissioning"); Cmp = m.default; }
  return Cmp;
}

describe("FleetCommissioning — smoke", () => {
  it("renders without crashing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  
  it("renders loading state initially", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText(/Loading Fleet State/i)).not.toBeNull();
  });
});
