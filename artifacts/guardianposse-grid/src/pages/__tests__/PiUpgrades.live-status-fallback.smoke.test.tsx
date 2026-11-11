/**
 * PiUpgrades — useLiveNodeStatuses fallback smoke tests
 *
 * What is being tested
 * ────────────────────
 * The `useLiveNodeStatuses` hook silently swallows fetch errors and falls back
 * to the hardcoded PI_NODES status values. This path had no test coverage.
 * These tests confirm:
 *
 *  1. When the API fetch rejects (network error / server down), all five node
 *     cards still render with their hardcoded status badges — no blank or broken
 *     badges appear.
 *
 *  2. When the API returns a non-ok HTTP response, the hook falls back cleanly.
 *
 *  3. When the API returns a partial response (only some node IDs present),
 *     the overridden nodes show the new server value, while the unmentioned
 *     nodes keep their hardcoded statuses.
 *
 * Hardcoded defaults (mirrors PI_NODES in PiUpgrades.tsx):
 *   harvest  → preview
 *   hub      → preview
 *   mint     → available
 *   pentest  → preview
 *   signal   → coming-soon
 *
 * framer-motion is mocked to plain pass-through elements (same pattern used
 * throughout this test suite) so motion.* works in jsdom.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";

import PiUpgrades from "@/pages/PiUpgrades";

// ── Mock @/lib/api (API_BASE used by the hook) ────────────────────────────────
vi.mock("@/lib/api", () => ({
  API_BASE: "http://localhost:5000/api",
}));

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

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Helper: count StatusDot badge spans by text ───────────────────────────────
//
// StatusDot renders:
//   <span class="... rounded-full ...">
//     <span class="h-1.5 w-1.5 rounded-full ..." />   ← dot, no text
//     Available | Preview | Coming Soon
//   </span>
//
// queryAllByText returns [] (never throws) so we can safely call .length.
// The status text is unique to badge spans — it does not appear in body copy.
function countBadges(text: "Available" | "Preview" | "Coming Soon"): number {
  return screen.queryAllByText(text).length;
}

// ── Helper: assert a node card name appears (may be duplicated in arch diagram) ─
function expectNodePresent(name: string): void {
  const matches = screen.queryAllByText(name);
  expect(matches.length).toBeGreaterThan(0);
}

// ─────────────────────────────────────────────────────────────────────────────
// Test suite 1: fetch fails entirely (network error / server down)
// ─────────────────────────────────────────────────────────────────────────────

describe("PiUpgrades — fetch fails (network error / server down)", () => {
  beforeEach(() => {
    vi.spyOn(global, "fetch").mockRejectedValue(new Error("Network error"));
  });

  it("still renders all five node cards", async () => {
    render(<PiUpgrades />);

    // Wait briefly for any pending effects to settle (fetch rejection is async)
    await waitFor(() => {
      expectNodePresent("GP-HARVEST-Pi™");
    });

    // All five node names must appear regardless of API availability.
    // Some names also appear in the ecosystem architecture diagram — that's fine.
    expectNodePresent("GP-HARVEST-Pi™");
    expectNodePresent("GP-HUB-Pi Pro™");
    expectNodePresent("MINT-Pi Industrial™");
    expectNodePresent("PenTest-Pi Elite™");
    expectNodePresent("PCM-SIGNAL-Pi™");
  });

  it("shows the hardcoded Preview badge (harvest, hub, pentest) after a failed fetch", async () => {
    render(<PiUpgrades />);

    // Wait for the fetch rejection to be caught and state to settle (no change)
    await waitFor(() => {
      // harvest, hub, pentest are all "preview" by default → 3 Preview badges
      expect(countBadges("Preview")).toBe(3);
    });
  });

  it("shows the hardcoded Available badge (mint) after a failed fetch", async () => {
    render(<PiUpgrades />);

    await waitFor(() => {
      // Only mint is "available" by default → exactly 1 Available badge
      expect(countBadges("Available")).toBe(1);
    });
  });

  it("shows the hardcoded Coming Soon badge (signal) after a failed fetch", async () => {
    render(<PiUpgrades />);

    await waitFor(() => {
      // Only signal is "coming-soon" by default → exactly 1 Coming Soon badge
      expect(countBadges("Coming Soon")).toBe(1);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Test suite 2: API returns a non-ok response (e.g. 503)
// ─────────────────────────────────────────────────────────────────────────────

describe("PiUpgrades — API returns non-ok HTTP status (e.g. 503)", () => {
  beforeEach(() => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(null, { status: 503 })
    );
  });

  it("falls back to all five hardcoded status badges", async () => {
    render(<PiUpgrades />);

    // Non-ok response → hook returns null from r.ok check → no overrides applied
    await waitFor(() => {
      expect(countBadges("Preview")).toBe(3);
      expect(countBadges("Available")).toBe(1);
      expect(countBadges("Coming Soon")).toBe(1);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Test suite 3: API returns a partial response (only some nodes mentioned)
// ─────────────────────────────────────────────────────────────────────────────

describe("PiUpgrades — API returns partial response (some nodes missing)", () => {
  it("overrides only the returned nodes; unmentioned nodes keep hardcoded status", async () => {
    // Server returns only harvest (overridden to "available") and signal
    // (overridden to "preview"). hub, mint, pentest are not in the response.
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            harvest: "available",  // was "preview" → now "available"
            signal: "preview",     // was "coming-soon" → now "preview"
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<PiUpgrades />);

    // After override:
    //   harvest  → available  (server override)
    //   hub      → preview    (hardcoded, not in response)
    //   mint     → available  (hardcoded, not in response)
    //   pentest  → preview    (hardcoded, not in response)
    //   signal   → preview    (server override)
    //
    // Tally: Available=2, Preview=3, Coming Soon=0
    await waitFor(() => {
      expect(countBadges("Coming Soon")).toBe(0);
    });
    expect(countBadges("Available")).toBe(2);
    expect(countBadges("Preview")).toBe(3);
  });

  it("preserves hardcoded statuses for every node absent from the API response", async () => {
    // Server returns only hub (overridden to "available"). The other four
    // must keep their hardcoded values exactly.
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            hub: "available",  // was "preview" → now "available"
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<PiUpgrades />);

    // After override:
    //   harvest  → preview    (hardcoded)
    //   hub      → available  (server override)
    //   mint     → available  (hardcoded)
    //   pentest  → preview    (hardcoded)
    //   signal   → coming-soon (hardcoded)
    //
    // Tally: Available=2, Preview=2, Coming Soon=1
    await waitFor(() => {
      expect(countBadges("Available")).toBe(2);
    });
    expect(countBadges("Preview")).toBe(2);
    expect(countBadges("Coming Soon")).toBe(1);
  });

  it("ignores invalid status values from the API and keeps hardcoded fallbacks", async () => {
    // Server returns invalid status for mint; only valid entries are applied.
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          statuses: {
            mint: "unknown-garbage",  // invalid — must be dropped by the hook
            pentest: "available",     // valid — should be applied
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<PiUpgrades />);

    // After filtering:
    //   harvest  → preview    (hardcoded)
    //   hub      → preview    (hardcoded)
    //   mint     → available  (hardcoded; "unknown-garbage" was dropped)
    //   pentest  → available  (server override; valid)
    //   signal   → coming-soon (hardcoded)
    //
    // Tally: Available=2, Preview=2, Coming Soon=1
    await waitFor(() => {
      expect(countBadges("Available")).toBe(2);
    });
    expect(countBadges("Preview")).toBe(2);
    expect(countBadges("Coming Soon")).toBe(1);
  });
});
