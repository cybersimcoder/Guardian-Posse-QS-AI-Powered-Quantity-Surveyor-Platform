/**
 * PHN Nav-Links Smoke Tests
 *
 * What is being tested
 * ────────────────────
 * After the Wouter <Link> fix, four nav links on SovereignPlatformNetwork and
 * three on ZeroClawCompliance use Wouter's <Link href="..."> instead of plain
 * <a href="...">. These tests confirm:
 *
 *  1. Every expected link renders in the DOM with the correct href attribute.
 *  2. The Wouter fix (Link vs <a>) does not break the visible label text.
 *  3. ZeroClawCompliance renders its three nav links correctly.
 *  4. PersonalHubNetworking renders its supported footer nav links correctly.
 *  5. Withdrawn Home Network Setup is not advertised by these pages.
 *
 * Dependencies mocked:
 *  • wouter            — Link renders a plain <a> in test env (jsdom)
 *  • framer-motion     — motion.* passthrough so AnimatePresence doesn't crash
 *  • @tanstack/react-query — useQuery/useMutation stubs (pages call APIs)
 *  • @/lib/api         — API_BASE stub
 *  • @/components/PageMeta — no-op
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// ── matchMedia stub (jsdom doesn't provide it) ─────────────────────────────
beforeAll(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Wouter mock: Link → plain <a> ─────────────────────────────────────────
vi.mock("wouter", () => ({
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) =>
    React.createElement("a", { href, className }, children),
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
}));

// ── framer-motion mock ────────────────────────────────────────────────────
vi.mock("framer-motion", () => {
  const React = require("react");
  const motion = new Proxy({}, {
    get: (_t: object, tag: string) =>
      React.forwardRef(({ children, ...rest }: Record<string, unknown>, ref: unknown) => {
        const { initial, animate, exit, transition, whileHover, whileTap,
                variants, layout, layoutId, ...domProps } = rest as Record<string, unknown>;
        return React.createElement(tag as string, { ...domProps, ref }, children);
      }),
  });
  return {
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

// ── @tanstack/react-query mock ─────────────────────────────────────────────
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false, isError: false }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

// ── @/lib/api mock ─────────────────────────────────────────────────────────
vi.mock("@/lib/api", () => ({ API_BASE: "http://localhost:5000/api" }));

// ── @/components/PageMeta mock ─────────────────────────────────────────────
vi.mock("@/components/PageMeta", () => ({
  PageMeta: () => null,
}));

// ── Inline auth context mock (PersonalHubNetworking uses useAuth if present) ──
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ isSignedIn: true, user: null }),
  apiHeaders: () => ({ Authorization: "Bearer test" }),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1 — SovereignPlatformNetwork nav links
// ─────────────────────────────────────────────────────────────────────────────

describe("SovereignPlatformNetwork — bottom nav links", () => {
  it("renders the supported nav links without advertising withdrawn setup", async () => {
    const { default: SPN } = await import("@/pages/SovereignPlatformNetwork");
    render(React.createElement(SPN));

    expect(screen.getByText("← Pi Fleet Dashboard")).toBeTruthy();
    expect(screen.queryByText("← Home Network Setup")).toBeNull();
    expect(screen.getByText("SpiderClaw Compliance →")).toBeTruthy();
    expect(screen.getByText("SovereignPi Series →")).toBeTruthy();
  });

  it("each nav link has the correct href", async () => {
    const { default: SPN } = await import("@/pages/SovereignPlatformNetwork");
    render(React.createElement(SPN));

    const links = screen.getAllByRole("link");
    const hrefs = links.map((l) => l.getAttribute("href")).filter(Boolean);

    expect(hrefs).toContain("/pi-fleet");
    expect(hrefs).not.toContain("/home-network");
    expect(hrefs).toContain("/spiderclaw-compliance");
    expect(hrefs).toContain("/sovereignpi-series");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2 — ZeroClawCompliance nav links
// ─────────────────────────────────────────────────────────────────────────────

describe("ZeroClawCompliance — bottom nav links", () => {
  it("renders Pi Fleet Dashboard and SpiderClaw links without withdrawn setup", async () => {
    const { default: ZCC } = await import("@/pages/ZeroClawCompliance");
    render(React.createElement(ZCC));

    // Supported navigation remains visible; withdrawn setup stays absent.
    expect(screen.getByText("← Pi Fleet Dashboard")).toBeTruthy();
    expect(screen.getByText("SpiderClaw C2 →")).toBeTruthy();
    expect(screen.queryByText("← Home Network Setup")).toBeNull();
  });

  it("Pi Fleet and SpiderClaw links point to supported routes", async () => {
    const { default: ZCC } = await import("@/pages/ZeroClawCompliance");
    render(React.createElement(ZCC));

    const links = screen.getAllByRole("link");
    const hrefs = links.map((l) => l.getAttribute("href")).filter(Boolean);

    expect(hrefs).toContain("/pi-fleet");
    expect(hrefs).toContain("/spiderclaw");
    expect(hrefs).not.toContain("/home-network");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3 — PersonalHubNetworking nav links
// ─────────────────────────────────────────────────────────────────────────────

describe("PersonalHubNetworking — footer nav links", () => {
  it("renders the supported footer links without advertising withdrawn setup", async () => {
    const { default: PHN } = await import("@/pages/PersonalHubNetworking");
    render(React.createElement(PHN));

    expect(screen.getByText("← Pi Fleet Dashboard")).toBeTruthy();
    expect(screen.getByText("← SovereignPi Series")).toBeTruthy();
    expect(screen.queryByText("Home Network Setup →")).toBeNull();
    expect(screen.getByText("Zero Trust Architecture →")).toBeTruthy();
  });

  it("footer links have correct hrefs", async () => {
    const { default: PHN } = await import("@/pages/PersonalHubNetworking");
    render(React.createElement(PHN));

    const links = screen.getAllByRole("link");
    const hrefs = links.map((l) => l.getAttribute("href")).filter(Boolean);

    expect(hrefs).toContain("/pi-fleet");
    expect(hrefs).toContain("/sovereignpi-series");
    expect(hrefs).not.toContain("/home-network");
    expect(hrefs).toContain("/zero-trust-architecture");
  });

  it("renders the page title", async () => {
    const { default: PHN } = await import("@/pages/PersonalHubNetworking");
    render(React.createElement(PHN));

    // The h1 text is split across two elements — just confirm the key token
    const matches = screen.queryAllByText(/Personal Hub/i);
    expect(matches.length).toBeGreaterThan(0);
  });

  it("renders all 10 receipt abbreviations in the chain visualizer", async () => {
    const { default: PHN } = await import("@/pages/PersonalHubNetworking");
    render(React.createElement(PHN));

    // Chain: PHNI-CR … PHNX-CR (10 buttons in the hero)
    for (const abbrev of ["PHNI-CR", "WGAT-CR", "HNFW-CR", "MNAT-CR", "PQTL-CR",
                           "HBWL-CR", "HSID-CR", "HNRL-CR", "HPSI-CR", "PHNX-CR"]) {
      const matches = screen.queryAllByText(abbrev);
      expect(matches.length, `Expected ${abbrev} to appear`).toBeGreaterThan(0);
    }
  });
});
