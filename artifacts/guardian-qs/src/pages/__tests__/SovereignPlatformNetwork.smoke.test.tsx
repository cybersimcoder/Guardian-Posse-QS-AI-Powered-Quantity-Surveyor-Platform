/**
 * Smoke test — Guardian QS Sovereign Platform Network page
 *
 * SovereignPlatformNetwork.tsx is mostly static with one live POST
 * (mesh discovery). Stubs fetch to prevent real network calls.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(() =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ enrolled: true, nodeId: "test-node" }),
    } as Response),
  ));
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

let SovereignPlatformNetwork: React.ComponentType;
async function getComponent() {
  if (!SovereignPlatformNetwork) {
    const mod = await import("../SovereignPlatformNetwork");
    SovereignPlatformNetwork = mod.default;
  }
  return SovereignPlatformNetwork;
}

describe("SovereignPlatformNetwork — smoke (fetch stubbed)", () => {
  it("renders without throwing", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("shows sovereign network content", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Sovereign|Platform|Network|Mesh|SPN/i);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
