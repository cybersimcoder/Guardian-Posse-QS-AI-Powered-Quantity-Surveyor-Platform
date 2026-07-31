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
import SovereignSiteComposer from "../SovereignSiteComposer";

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
