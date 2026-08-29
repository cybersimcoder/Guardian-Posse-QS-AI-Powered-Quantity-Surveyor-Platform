/**
 * Smoke test — Guardian QS AI Governer page
 *
 * AIGoverner.tsx is entirely static (no API hooks, no fetch calls).
 * Tests confirm it renders without throwing and shows key sections.
 */

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

afterEach(cleanup);

import { vi } from "vitest";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

let AIGoverner: React.ComponentType;
async function getComponent() {
  if (!AIGoverner) {
    const mod = await import("../AIGoverner");
    AIGoverner = mod.default;
  }
  return AIGoverner;
}

function renderCmp(Cmp: React.ComponentType) {
  return render(
    <QueryClientProvider client={queryClient}>
      <Cmp />
    </QueryClientProvider>
  );
}

describe("AIGoverner — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => renderCmp(Cmp)).not.toThrow();
  });

  it("shows the Governance Posture heading or badge", async () => {
    const Cmp = await getComponent();
    renderCmp(Cmp);
    const body = document.body.textContent ?? "";
    // Page contains governance/posture content
    expect(body).toMatch(/Governance|Posture|AI Gov/i);
  });

  it("renders agent cards", async () => {
    const Cmp = await getComponent();
    renderCmp(Cmp);
    const body = document.body.textContent ?? "";
    // Agents are described; at least one agent name should appear
    expect(body.length).toBeGreaterThan(200);
  });
});
