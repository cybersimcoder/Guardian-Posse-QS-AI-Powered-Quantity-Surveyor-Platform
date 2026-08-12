/**
 * Smoke test — Guardian QS Gov Agent Chain page (static)
 */

import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let GovAgentChain: React.ComponentType;
async function getComponent() {
  if (!GovAgentChain) {
    const mod = await import("../GovAgentChain");
    GovAgentChain = mod.default;
  }
  return GovAgentChain;
}

describe("GovAgentChain — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows agent governance content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.body.textContent).toMatch(/Agent|Governance|Chain|Attestation/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
