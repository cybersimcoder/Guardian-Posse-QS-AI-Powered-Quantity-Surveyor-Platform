import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({
    data: { error: "Authentication required. Please sign in." },
    isLoading: false,
    isError: true,
    error: new Error("Authentication required. Please sign in."),
  }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "test-proj" }),
  useRoute:    () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../EvidenceRelayDashboard"); Cmp = m.default; }
  return Cmp;
}

describe("EvidenceRelayDashboard — smoke (loading state)", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("does not show a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("shows a service warning instead of crashing on an API error", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent).toContain("Some Evidence Relay data is temporarily unavailable.");
  });
});
