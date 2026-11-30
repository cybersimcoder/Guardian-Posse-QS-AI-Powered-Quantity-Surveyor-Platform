/**
 * Smoke test — Forward Plan Engine Project Intelligence Hub (#1414)
 *
 * Confirms the page exports a default component and mounts without a
 * runtime crash. Uses the same mock skeleton as projects-list.smoke.test.tsx
 * so transitive imports through @/lib/api and react-query are covered.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── react-query (pulled in transitively) ──────────────────────────────────────
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// ── @/lib/api (transitively loaded by shell) ──────────────────────────────────
vi.mock("@/lib/api", () => ({
  useGetFpeProject:              () => ({ data: undefined, isLoading: true }),
  getGetFpeProjectQueryKey:      (id: unknown) => ["fpeProject", id],
  useListFpeProjects:            () => ({ data: undefined, isLoading: true }),
  useCreateFpeProject:           () => ({ mutate: vi.fn(), isPending: false }),
  useGetFpeHarvestDemoStatus:    () => ({ data: undefined, isLoading: true }),
  useRequestFpeHarvestDemoAction:() => ({ mutateAsync: vi.fn(), isPending: false }),
  useDecideFpeHarvestDemoAction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("wouter", () => ({
  Link:        ({ children, href }: { children: React.ReactNode; href: string }) =>
                 <a href={href}>{children}</a>,
  useLocation: () => ["/intelligence", vi.fn()],
  useRoute:    () => [false, {}],
  useSearch:   () => "",
  useParams:   () => ({}),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

// fetch stays pending so the component stays in its initial loading state
vi.stubGlobal("fetch", vi.fn(() => new Promise<never>(() => {})));

let ProjectIntelligence: React.ComponentType;
async function getComponent() {
  if (!ProjectIntelligence) {
    const mod = await import("../project-intelligence");
    ProjectIntelligence = mod.default;
  }
  return ProjectIntelligence;
}

describe("project-intelligence — smoke (#1414)", () => {
  it("exports a default React component without import-time crash", async () => {
    const Cmp = await getComponent();
    expect(typeof Cmp).toBe("function");
  });

  it("renders the heading row without throwing", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // The drop-zone label is static — always present regardless of fetch state
    expect(document.body.innerHTML).toMatch(/schedule/i);
  });
});
