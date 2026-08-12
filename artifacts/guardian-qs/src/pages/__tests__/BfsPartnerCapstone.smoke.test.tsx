/**
 * Smoke test — Guardian QS BFS Partner Capstone page (static)
 *
 * BfsPartnerCapstone.tsx is fully static (hard-coded briefing content, no API calls).
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  // framer-motion ScrollReveal uses IntersectionObserver; stub for jsdom
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let BfsPartnerCapstone: React.ComponentType;
async function getComponent() {
  if (!BfsPartnerCapstone) {
    const mod = await import("../BfsPartnerCapstone");
    BfsPartnerCapstone = mod.default;
  }
  return BfsPartnerCapstone;
}

describe("BfsPartnerCapstone — static smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("contains BFS or Guardian Posse content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/BFS|Guardian Posse|VeriGate|Platform/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
