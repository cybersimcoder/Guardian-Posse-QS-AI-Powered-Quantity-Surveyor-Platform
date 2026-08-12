/**
 * Smoke test — Guardian QS Financial Infrastructure page (static)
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

let FinancialInfrastructure: React.ComponentType;
async function getComponent() {
  if (!FinancialInfrastructure) {
    const mod = await import("../FinancialInfrastructure");
    FinancialInfrastructure = mod.default;
  }
  return FinancialInfrastructure;
}

describe("FinancialInfrastructure — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows financial infrastructure content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.body.textContent).toMatch(/Financial|FFIEC|Infrastructure|Compliance/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
