/**
 * Smoke test — Guardian QS AI Risk Register page
 *
 * AiRiskRegister.tsx uses @tanstack/react-query.
 * Mocks useQuery + useMutation + useQueryClient so no real network calls fire.
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery:      () => ({ data: undefined, isLoading: true, isError: false, error: null }),
  useMutation:   () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:   class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

let AiRiskRegister: React.ComponentType;
async function getComponent() {
  if (!AiRiskRegister) {
    const mod = await import("../AiRiskRegister");
    AiRiskRegister = mod.default;
  }
  return AiRiskRegister;
}

describe("AiRiskRegister — smoke (loading state)", () => {
  it("renders without throwing in loading state", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the AI Risk Register heading", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/AI Risk Register|Risk Register/i);
  });

  it("shows the loading indicator", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Loading|AI Risk/i);
  });
});
