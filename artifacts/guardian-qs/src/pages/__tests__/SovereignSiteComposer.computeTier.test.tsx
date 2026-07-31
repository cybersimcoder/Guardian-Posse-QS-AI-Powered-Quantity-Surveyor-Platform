/**
 * SovereignSiteComposer — Compute-tier manifest row smoke tests
 *
 * What is being tested
 * ────────────────────
 * The QGXGF-CR compute tier is an optional add-on controlled by a single
 * toggle button inside the profile detail panel.  Three things must update
 * atomically when the toggle fires:
 *
 *  1. The "QGXGF-CR compute firmware" manifest row appears / disappears.
 *  2. The bundle-size annotation gains / loses "+0.4 GB compute tier".
 *  3. The receipt-chain strip includes QGXGF-CR between VSFBP-CR and
 *     VSFGF-CR when enabled, and omits it when disabled.
 *
 * All six site profiles are exercised — nuclear, hospital, grid, maritime,
 * defense, financial — because the toggle state is shared across profile
 * switches and each profile drives different bundle contents.
 *
 * Isolation
 * ─────────
 * SovereignSiteComposer initialises both `activeId` and `computeTierActive`
 * from sessionStorage (keys ssc_activeId / ssc_computeTier).  sessionStorage
 * is cleared in beforeEach so every test starts from a clean slate.
 */

import React from "react";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import SovereignSiteComposer, { PROFILES } from "../SovereignSiteComposer";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

beforeEach(() => {
  sessionStorage.clear();
});

// ── Profile display labels as they appear on the selector buttons ─────────────
const PROFILE_LABELS: Record<string, string> = {
  nuclear:   "Nuclear Operations",
  hospital:  "Hospital / Health System",
  grid:      "Grid / Utility Operator",
  maritime:  "Port / Maritime Authority",
  defense:   "Defense / GovCon",
  financial: "Financial Institution",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderPage() {
  return render(<SovereignSiteComposer />);
}

/**
 * Click a profile card by its heading label.
 * The accessible name of each card button is built from all its text content
 * (label + tagline + chain count + reg tags) so a partial regex on the label
 * text is sufficient and unique.
 */
function selectProfile(label: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(label, "i") }));
}

/**
 * Click the compute-tier toggle using its stable data-testid attribute.
 * This avoids matching on the toggle's text content, which alternates between
 * "Enable QGXGF-CR" and "QGXGF-CR ACTIVE".
 */
function clickComputeToggle() {
  fireEvent.click(screen.getByTestId("compute-tier-toggle"));
}

/** Whether the manifest firmware row is in the DOM. */
function firmwareRowPresent(): boolean {
  return !!screen.queryByText(/QGXGF-CR compute firmware/i);
}

/** Whether the "+0.4 GB compute tier" annotation is visible. */
function bundleSizeAnnotationPresent(): boolean {
  return !!screen.queryByText(/\+0\.4 GB compute tier/i);
}

/**
 * Returns the text content of the receipt-chain strip as an ordered array of
 * receipt codes pulled from the visible badge spans.
 *
 * We use `{ selector: 'span' }` so testing-library matches only the leaf
 * span node, not ancestor containers that also contain the same text.
 */
function receiptChainCodes(): string[] {
  const labels = screen.queryAllByText(/Receipt chain:/i, { selector: "span" });
  if (!labels.length) return [];
  const container = labels[0].parentElement;
  if (!container) return [];
  return Array.from(container.querySelectorAll("span > span"))
    .map(el => el.textContent?.trim() ?? "")
    .filter(t => /-CR$/.test(t));
}

// ── Shared per-profile assertions ─────────────────────────────────────────────

function assertComputeTierOff() {
  expect(firmwareRowPresent()).toBe(false);
  expect(bundleSizeAnnotationPresent()).toBe(false);
  const chain = receiptChainCodes();
  expect(chain).not.toContain("QGXGF-CR");
  // VSFBP-CR and VSFGF-CR must still be present in correct order
  const bpIdx = chain.indexOf("VSFBP-CR");
  const gfIdx = chain.indexOf("VSFGF-CR");
  expect(bpIdx).toBeGreaterThanOrEqual(0);
  expect(gfIdx).toBeGreaterThan(bpIdx);
}

function assertComputeTierOn() {
  // 1. Manifest row present
  expect(firmwareRowPresent()).toBe(true);

  // 2. Bundle-size annotation present
  expect(bundleSizeAnnotationPresent()).toBe(true);

  // 3. Receipt chain: QGXGF-CR appears between VSFBP-CR and VSFGF-CR
  const chain = receiptChainCodes();
  expect(chain).toContain("QGXGF-CR");
  const bpIdx  = chain.indexOf("VSFBP-CR");
  const qgxIdx = chain.indexOf("QGXGF-CR");
  const gfIdx  = chain.indexOf("VSFGF-CR");
  expect(bpIdx).toBeGreaterThanOrEqual(0);
  expect(qgxIdx).toBeGreaterThan(bpIdx);
  expect(gfIdx).toBeGreaterThan(qgxIdx);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("SovereignSiteComposer — compute-tier manifest row across all profiles", () => {
  for (const [, label] of Object.entries(PROFILE_LABELS)) {
    describe(`profile: ${label}`, () => {
      it("compute tier row is absent by default (toggle off)", () => {
        renderPage();
        selectProfile(label);
        assertComputeTierOff();
      });

      it("compute tier row appears when toggle is enabled", () => {
        renderPage();
        selectProfile(label);
        clickComputeToggle();
        assertComputeTierOn();
      });

      it("compute tier row disappears when toggle is disabled again", () => {
        renderPage();
        selectProfile(label);
        clickComputeToggle();
        assertComputeTierOn();
        clickComputeToggle();
        assertComputeTierOff();
      });
    });
  }
});

describe("SovereignSiteComposer — compute-tier state persists across profile switches", () => {
  it("enabling compute on nuclear keeps it on when switching to hospital", () => {
    renderPage();
    selectProfile(PROFILE_LABELS.nuclear);
    clickComputeToggle();
    assertComputeTierOn();

    selectProfile(PROFILE_LABELS.hospital);
    assertComputeTierOn();
  });

  it("toggle is off by default when switching profiles without enabling it", () => {
    renderPage();
    selectProfile(PROFILE_LABELS.grid);
    assertComputeTierOff();
    selectProfile(PROFILE_LABELS.defense);
    assertComputeTierOff();
  });
});

/**
 * Task-657 — Compute-tier toggle state when the profile panel is closed and
 * reopened.
 *
 * Intended UX: `computeTierActive` is NOT coupled to the active profile. It is
 * a session-scoped toggle that survives panel close/reopen.  Closing the panel
 * (clicking the selected profile card to deselect it) does NOT reset the
 * toggle.  When the same profile is selected again, the compute tier is in
 * whatever state it was left in before the panel was closed.
 *
 * This describe block pins that contract so any accidental reset is caught.
 */
describe("SovereignSiteComposer — compute-tier toggle state survives panel close/reopen", () => {
  it("nuclear: compute tier stays ON after closing and reopening the panel", () => {
    renderPage();

    // Open nuclear panel and enable compute tier
    selectProfile(PROFILE_LABELS.nuclear);
    clickComputeToggle();
    assertComputeTierOn();

    // Close the panel (click the already-selected card to deselect)
    selectProfile(PROFILE_LABELS.nuclear);
    // Panel is now gone — toggle button is no longer in the DOM
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    // Reopen the same profile
    selectProfile(PROFILE_LABELS.nuclear);

    // Compute tier must still be ON — the toggle state was not reset
    assertComputeTierOn();
  });

  it("maritime: compute tier stays ON after closing and reopening the panel", () => {
    renderPage();

    selectProfile(PROFILE_LABELS.maritime);
    clickComputeToggle();
    assertComputeTierOn();

    // Close panel
    selectProfile(PROFILE_LABELS.maritime);
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    // Reopen
    selectProfile(PROFILE_LABELS.maritime);
    assertComputeTierOn();
  });

  it("nuclear: compute tier stays OFF after closing and reopening the panel (toggle never touched)", () => {
    renderPage();

    // Open panel without enabling the toggle
    selectProfile(PROFILE_LABELS.nuclear);
    assertComputeTierOff();

    // Close panel
    selectProfile(PROFILE_LABELS.nuclear);
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    // Reopen — toggle must still be OFF
    selectProfile(PROFILE_LABELS.nuclear);
    assertComputeTierOff();
  });

  it("financial: compute tier stays OFF after closing and reopening the panel", () => {
    renderPage();

    selectProfile(PROFILE_LABELS.financial);
    assertComputeTierOff();

    selectProfile(PROFILE_LABELS.financial);
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    selectProfile(PROFILE_LABELS.financial);
    assertComputeTierOff();
  });

  it("nuclear: enabling, disabling, then closing and reopening leaves the toggle OFF", () => {
    renderPage();

    selectProfile(PROFILE_LABELS.nuclear);
    clickComputeToggle(); // ON
    assertComputeTierOn();
    clickComputeToggle(); // OFF
    assertComputeTierOff();

    // Close panel
    selectProfile(PROFILE_LABELS.nuclear);
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    // Reopen — must be OFF (last explicit state before closing)
    selectProfile(PROFILE_LABELS.nuclear);
    assertComputeTierOff();
  });

  it("defense: enabling on one profile, closing, and reopening a different profile preserves state", () => {
    renderPage();

    // Enable compute on defense
    selectProfile(PROFILE_LABELS.defense);
    clickComputeToggle();
    assertComputeTierOn();

    // Close defense panel
    selectProfile(PROFILE_LABELS.defense);
    expect(screen.queryByTestId("compute-tier-toggle")).toBeNull();

    // Open a different profile — compute tier must still be ON
    selectProfile(PROFILE_LABELS.grid);
    assertComputeTierOn();

    // Close grid panel
    selectProfile(PROFILE_LABELS.grid);

    // Reopen defense — still ON
    selectProfile(PROFILE_LABELS.defense);
    assertComputeTierOn();
  });
});

// ── Bundle-size parse integrity ───────────────────────────────────────────────
//
// The compute-tier size formula is:
//   parseFloat(profile.bundleSize.replace(/[^0-9.]/g, "")) + 0.4
//
// If any profile's bundleSize string drifts to a format that parseFloat cannot
// handle (e.g. "2,400 MB"), the result is NaN and the UI silently shows
// "NaN GB".  This suite asserts that every profile's bundleSize string already
// resolves to a finite, positive number using the same regex strip, catching
// format regressions before they reach users.

describe("SovereignSiteComposer — bundleSize strings parse to finite numbers", () => {
  for (const profile of PROFILES) {
    it(`profile "${profile.id}" bundleSize "${profile.bundleSize}" parses to a finite positive number`, () => {
      const numeric = parseFloat(profile.bundleSize.replace(/[^0-9.]/g, ""));
      expect(
        Number.isFinite(numeric),
        `parseFloat("${profile.bundleSize}".replace(/[^0-9.]/g, "")) produced ${numeric} — expected a finite number`,
      ).toBe(true);
      expect(numeric).toBeGreaterThan(0);
    });
  }
});
