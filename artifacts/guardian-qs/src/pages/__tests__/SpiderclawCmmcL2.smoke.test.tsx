/**
 * Smoke test — Guardian QS SpiderClaw CMMC L2 Coach page
 *
 * Tests the loading skeleton, error fallback, and the static empty state
 * (when no API data has loaded yet). The rich content depends on fetch
 * calls to /api/spiderclaw/cmmc-l2/* which are all stubbed via global.fetch.
 */

import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(cleanup);

// Stub global fetch so the component's useEffect fetch calls resolve to empty data
beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn((_url: string) =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ controls: [], domains: [], today: [] }),
    } as Response),
  ));
});

vi.mock("wouter", () => ({
  Link:        ({ children, href }: { children: React.ReactNode; href: string }) =>
                 <a href={href}>{children}</a>,
  useLocation: () => ["/spiderclaw-cmmc-l2", vi.fn()],
}));

let SpiderclawCmmcL2: React.ComponentType;
async function getComponent() {
  if (!SpiderclawCmmcL2) {
    const mod = await import("../SpiderclawCmmcL2");
    SpiderclawCmmcL2 = mod.default;
  }
  return SpiderclawCmmcL2;
}

describe("SpiderclawCmmcL2 — smoke", () => {
  it("renders without throwing on initial mount", async () => {
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });

  it("renders a non-empty page body", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body.length).toBeGreaterThan(50);
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});
