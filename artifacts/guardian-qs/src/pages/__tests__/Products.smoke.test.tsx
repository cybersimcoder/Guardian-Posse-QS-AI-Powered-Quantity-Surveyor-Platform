/**
 * Smoke test — Guardian QS Products page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../Products"); Cmp = m.default; }
  return Cmp;
}

describe("Products — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("shows the current commercial groups and named offers", async () => {
    const C = await load();
    render(<C />);
    expect(screen.getByText("Commercial Products")).toBeTruthy();
    expect(screen.getByText("Enterprise Platforms")).toBeTruthy();
    expect(screen.getByText("Free Tools & Evaluations")).toBeTruthy();
    expect(screen.getByText("Proposed or Pilot Offers")).toBeTruthy();
    expect(screen.getByText("Kojie Nuclear Calculator Suite")).toBeTruthy();
    expect(screen.getByText("Pen Testing Pi — Pi 2")).toBeTruthy();
    expect(screen.getByText("SpiderClaw Standalone")).toBeTruthy();
    const { PRODUCTS } = await import("../Products");
    const pi2 = PRODUCTS.find((product) => product.id === "pen-testing-pi");
    expect(pi2?.specs).toContainEqual({
      label: "Pricing",
      value: "From $7,500 + $990/month or $9,900/year",
    });
  });
});
