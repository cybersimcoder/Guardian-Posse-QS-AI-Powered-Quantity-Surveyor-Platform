/**
 * Smoke test — Forward Plan Engine ai-governor page (loading state)
 * Uses useQuery hooks; mock react-query to show loading skeleton.
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/api", () => ({
  useGetFpeProject:            () => ({ data: undefined, isLoading: true }),
  useGetFpeVariance:           () => ({ data: undefined, isLoading: true }),
  useListFpeActivities:        () => ({ data: undefined, isLoading: true }),
  useGetFpeSimulation:         () => ({ data: undefined, isLoading: true }),
  useGetFpeForwardPlan:        () => ({ data: undefined, isLoading: true }),
  useGetFpePatternIntelligence:() => ({ data: undefined, isLoading: true }),
  useGetFpeHarvestDemoStatus:  () => ({ data: undefined, isLoading: true }),
}));
afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "test-project" }),
  useRoute:    () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../ai-governor"); Cmp = m.default; }
  return Cmp;
}

describe("ai-governor — smoke (loading state)", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
