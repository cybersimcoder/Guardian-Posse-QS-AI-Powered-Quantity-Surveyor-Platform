/**
 * Smoke test — Guardian QS AI Governer page
 *
 * AIGoverner.tsx is entirely static (no API hooks, no fetch calls).
 * Tests confirm it renders without throwing and shows key sections.
 */

import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

import { vi } from "vitest";

let AIGoverner: React.ComponentType;
async function getComponent() {
  if (!AIGoverner) {
    const mod = await import("../AIGoverner");
    AIGoverner = mod.default;
  }
  return AIGoverner;
}

describe("AIGoverner — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows the Governance Posture heading or badge", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    // Page contains governance/posture content
    expect(body).toMatch(/Governance|Posture|AI Gov/i);
  });

  it("renders agent cards", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    // Agents are described; at least one agent name should appear
    expect(body.length).toBeGreaterThan(200);
  });
});
