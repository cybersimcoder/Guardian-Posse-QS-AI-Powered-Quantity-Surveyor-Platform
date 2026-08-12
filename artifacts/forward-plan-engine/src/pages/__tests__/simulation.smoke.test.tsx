/**
 * Smoke test — Forward Plan Engine simulation page (loading state)
 * The simulation.tablet.test.tsx covers tablet-specific behavior;
 * this smoke test confirms the page loads without crashing at any viewport.
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/api", () => ({
  useRunFpeSimulation: () => ({ mutate: vi.fn(), isPending: false }),
  useGetFpeSimulation: () => ({ data: undefined, isLoading: true, refetch: vi.fn() }),
  useGetFpeProject:    () => ({ data: undefined, isLoading: true }),
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "1" }),
  useRoute:    () => [false, {}],
  useSearch:   () => ({}),
}));
vi.mock("recharts", () => ({
  AreaChart: ({ children }: any) => <div>{children}</div>,
  Area: () => null, XAxis: () => null, YAxis: () => null,
  CartesianGrid: () => null, Tooltip: () => null,
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  ReferenceLine: () => null, BarChart: ({ children }: any) => <div>{children}</div>,
  Bar: () => null, Cell: () => null,
}));

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});
afterEach(cleanup);

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../simulation"); Cmp = m.default; }
  return Cmp;
}

describe("FPE simulation — smoke (loading state)", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
