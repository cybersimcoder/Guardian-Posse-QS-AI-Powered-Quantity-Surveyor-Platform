/**
 * PiGovernanceModal — Hardware Upgrades link smoke test
 *
 * What is being tested
 * ────────────────────
 * PiGovernanceModal renders a "Hardware Upgrades" CTA that links to
 * /pi-upgrades. A route rename or stale href would silently break the
 * link before a BFS demo. This test catches that regression.
 *
 * Tests confirm:
 *
 *  1. When PiGovernanceModal is open, the "Hardware Upgrades" anchor is
 *     visible and its href is "/pi-upgrades".
 *
 *  2. PiUpgrades renders the "Next Level Upgrades" page heading — confirming
 *     the destination page exists and is not a blank import.
 *
 *  3. PiUpgrades renders the BFS contact link
 *     (href "https://www.brownfederalservices.com/contact") so auditors and
 *     procurement contacts have a clear call-to-action.
 *
 * framer-motion is mocked to plain pass-through elements (same pattern used
 * throughout this test suite) so AnimatePresence and motion.* work in jsdom.
 * react-helmet-async is mocked so PageMeta doesn't throw.
 * PageMeta and ScrollReveal are mocked as transparent wrappers.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

import { PiGovernanceModal } from "@/components/PiGovernanceModal";
import PiUpgrades from "@/pages/PiUpgrades";

// ── Mock framer-motion ────────────────────────────────────────────────────────
vi.mock("framer-motion", () => {
  const React = require("react");
  const motion = new Proxy(
    {},
    {
      get: (_target: object, tag: string) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        React.forwardRef(({ children, ...rest }: any, ref: any) => {
          const {
            initial, animate, exit, transition, whileHover, whileTap,
            variants, layout, layoutId, dragConstraints, drag,
            onAnimationComplete, onUpdate, onViewportEnter, onViewportLeave,
            viewport, ...domProps
          } = rest;
          return React.createElement(tag, { ...domProps, ref }, children);
        }),
    }
  );
  return {
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

// ── Mock react-helmet-async (used by PageMeta) ────────────────────────────────
vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  HelmetProvider: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

// ── Mock ScrollReveal (transparent wrapper) ───────────────────────────────────
vi.mock("@/components/ScrollReveal", () => ({
  ScrollReveal: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

// ── Mock PageMeta (no-op) ─────────────────────────────────────────────────────
vi.mock("@/components/PageMeta", () => ({
  PageMeta: () => null,
}));

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Tests: modal renders Hardware Upgrades link ───────────────────────────────

describe("PiGovernanceModal — Hardware Upgrades link", () => {
  it("renders the Hardware Upgrades anchor with href='/pi-upgrades' when modal is open", () => {
    render(
      <PiGovernanceModal open={true} onClose={() => undefined} />
    );

    // The modal renders an <a> with visible text "Hardware Upgrades"
    const link = screen.getByRole("link", { name: /Hardware Upgrades/i });
    expect(link).toBeTruthy();
    expect((link as HTMLAnchorElement).getAttribute("href")).toBe("/pi-upgrades");
  });

  it("does not render the Hardware Upgrades link when modal is closed", () => {
    render(
      <PiGovernanceModal open={false} onClose={() => undefined} />
    );

    expect(
      screen.queryByRole("link", { name: /Hardware Upgrades/i })
    ).toBeNull();
  });
});

// ── Tests: /pi-upgrades destination page ─────────────────────────────────────

describe("PiUpgrades — destination page content", () => {
  it("renders the 'Next Level Upgrades' page heading", () => {
    render(<PiUpgrades />);

    // The h1 on PiUpgrades reads "Next Level Upgrades"
    expect(
      screen.getByRole("heading", { level: 1, name: /Next Level Upgrades/i })
    ).toBeTruthy();
  });

  it("renders the BFS contact link for procurement inquiries", () => {
    render(<PiUpgrades />);

    // The page renders an anchor pointing to BFS contact for hardware procurement
    const bfsLink = screen.getByRole("link", { name: /Inquire via BFS/i });
    expect(bfsLink).toBeTruthy();
    expect((bfsLink as HTMLAnchorElement).getAttribute("href")).toBe(
      "https://www.brownfederalservices.com/contact"
    );
  });
});
