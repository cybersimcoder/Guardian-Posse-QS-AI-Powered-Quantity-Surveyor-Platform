/**
 * Smoke test — Guardian QS VeriGate Sovereign Bridge page
 *
 * VeriGateSovereignBridge.tsx POSTs to /vgs/compose and /vgs/verify-gate.
 * Stubs fetch + IntersectionObserver for a clean jsdom render.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  vi.stubGlobal("fetch", vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ receipt: "ok", metaChainId: "meta-1" }),
    } as Response),
  ));
});

afterEach(cleanup);

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

let VeriGateSovereignBridge: React.ComponentType;
async function getComponent() {
  if (!VeriGateSovereignBridge) {
    const mod = await import("../VeriGateSovereignBridge");
    VeriGateSovereignBridge = mod.default;
  }
  return VeriGateSovereignBridge;
}

describe("VeriGateSovereignBridge — smoke", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows VeriGate or sovereign bridge content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/VeriGate|Sovereign|Bridge|Gate/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("separates legacy bridge demonstrations from VCG execution authority", async () => {
    const Cmp = await getComponent();
    const { getByTestId } = render(<Cmp />);
    expect(getByTestId("bridge-demonstration-boundary").textContent).toMatch(/demonstrations, not SpiderClaw execution authority/);
    expect(getByTestId("bridge-demonstration-boundary").textContent).toMatch(/do not verify source provenance/);
  });
});
