import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[0] === "zc-train") {
      return {
        data: {
          ok: true,
          totalScore: 40,
          chainHead: "0000",
          categories: [{ key: "cmmc-l2", label: "CMMC Level 2 Controls" }],
          verticals: [{ id: "defense", label: "Defense", score: 40, required: [], covered: [], missing: [], docCount: 0 }],
          history: [],
          ts: "2026-12-11T00:00:00.000Z",
        },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      };
    }
    return { data: undefined, isLoading: false, isError: false, refetch: vi.fn() };
  },
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("@/lib/activityIdentity", () => ({
  useActivityIdentity: () => ({
    mode: "local",
    key: "local:signed-out",
    loading: false,
    getCredential: async () => ({ kind: "signed-out" }),
  }),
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

describe("guardianposse-grid ZeroClawCompliance — smoke & sign-in prompt", () => {
  it("renders without throwing and shows sign-in prompts on Platforms and Submit Training tabs when signed out", async () => {
    const { default: C } = await import("../ZeroClawCompliance");
    render(React.createElement(C));

    fireEvent.click(screen.getByRole("button", { name: "Platforms" }));
    expect((await screen.findByTestId("prompt-enroll-signin")).textContent).toContain("Sign in");

    fireEvent.click(screen.getByRole("button", { name: "Submit Training" }));
    expect((await screen.findByTestId("prompt-train-signin")).textContent).toContain("Sign in");
  });
});
