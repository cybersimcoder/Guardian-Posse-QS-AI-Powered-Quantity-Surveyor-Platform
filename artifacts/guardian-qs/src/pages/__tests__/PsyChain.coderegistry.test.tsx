/**
 * Smoke tests for the Medical Code Registry tab in PsyChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * The CodeRegistry component uses local useState(0) for the selected
 * family tab. These tests confirm that:
 *
 *  1. Default render — FAM-PSY (index 0) is shown with its ICD-10/CPT/HCPCS rows.
 *  2. Tab switching — clicking FAM-SFX Vascular (index 4) switches content.
 *  3. Reset on remount — unmounting and remounting (simulating navigate-away-
 *     and-back) resets the selected index to 0, so no stale or out-of-bounds
 *     index persists across navigation cycles.
 *  4. All five family tabs — every entry in CODE_REGISTRY renders at least
 *     one ICD-10, CPT, and HCPCS row without error.
 *
 * framer-motion is mocked to plain pass-through wrappers so AnimatePresence
 * and motion.div work in the jsdom environment without real animation timing.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { CodeRegistry, CODE_REGISTRY } from "../PsyChain";

// ── Mock framer-motion ─────────────────────────────────────────────────────────
// AnimatePresence with mode="wait" and motion.div both render as plain divs in
// jsdom — no real animation, no timing dependencies.
vi.mock("framer-motion", () => {
  const React = require("react");
  return {
    motion: new Proxy(
      {},
      {
        get: (_target: object, tag: string) =>
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          React.forwardRef(({ children, ...rest }: any, ref: any) =>
            React.createElement(tag, { ...rest, ref }, children)
          ),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

// ── Fixtures ───────────────────────────────────────────────────────────────────
// One representative ICD-10 code per family — enough to confirm the right
// family's data is rendered without asserting every row.
const FAMILY_FIXTURES = [
  {
    tabLabel: /FAM-PSY/,
    sampleIcd10: "F32.1",
    sampleCpt: "90791",
    sampleHcpcs: "H2019",
    chainSnippet: "PSYDIA-CR",
  },
  {
    tabLabel: /FAM-CIED/,
    sampleIcd10: "Z45.010",
    sampleCpt: "93279",
    sampleHcpcs: "C1786",
    chainSnippet: "CIEDTB-CR",
  },
  {
    tabLabel: /FAM-CGM/,
    sampleIcd10: "E11.649",
    sampleCpt: "95250",
    sampleHcpcs: "A9278",
    chainSnippet: "CGMCA-CR",
  },
  {
    tabLabel: /FAM-BCI/,
    sampleIcd10: "Z45.42",
    sampleCpt: "61885",
    sampleHcpcs: "C1816",
    chainSnippet: "BCISC-CR",
  },
  {
    tabLabel: /FAM-SFX/,
    sampleIcd10: "I25.10",
    sampleCpt: "93922",
    sampleHcpcs: "G0278",
    chainSnippet: "SFXPS-CR",
  },
] as const;

// ── Helpers ────────────────────────────────────────────────────────────────────
function renderRegistry() {
  return render(<CodeRegistry />);
}

function clickFamilyTab(label: RegExp) {
  // The family tabs are <button> elements whose text content matches the label.
  const btn = screen.getByRole("button", { name: label });
  fireEvent.click(btn);
}

// ── Tests ──────────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
});

describe("CodeRegistry — default render (index 0 = FAM-PSY)", () => {
  it("renders the three section headers on first mount", () => {
    renderRegistry();
    expect(screen.getByText(/ICD-10-CM Diagnosis Codes/i)).toBeTruthy();
    expect(screen.getByText(/CPT Procedure Codes/i)).toBeTruthy();
    expect(screen.getByText(/HCPCS Level II/i)).toBeTruthy();
  });

  it("shows FAM-PSY ICD-10 code F32.1 by default (index 0)", () => {
    renderRegistry();
    expect(screen.getByText("F32.1")).toBeTruthy();
  });

  it("shows FAM-PSY CPT code 90791 by default", () => {
    renderRegistry();
    expect(screen.getByText("90791")).toBeTruthy();
  });

  it("shows FAM-PSY HCPCS code H2019 by default", () => {
    renderRegistry();
    expect(screen.getByText("H2019")).toBeTruthy();
  });

  it("shows the chain binding section containing PSYDIA-CR", () => {
    renderRegistry();
    expect(screen.getByText(/PSYDIA-CR/)).toBeTruthy();
  });
});

describe("CodeRegistry — FAM-SFX Vascular tab (index 4)", () => {
  it("shows FAM-SFX ICD-10 code I25.10 after clicking the Vascular tab", () => {
    renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    expect(screen.getByText("I25.10")).toBeTruthy();
  });

  it("shows FAM-SFX CPT code 93922 after clicking the Vascular tab", () => {
    renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    expect(screen.getByText("93922")).toBeTruthy();
  });

  it("shows FAM-SFX HCPCS code G0278 after clicking the Vascular tab", () => {
    renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    expect(screen.getByText("G0278")).toBeTruthy();
  });

  it("shows chain binding containing SFXPS-CR after clicking the Vascular tab", () => {
    renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    expect(screen.getByText(/SFXPS-CR/)).toBeTruthy();
  });

  it("no longer shows FAM-PSY code F32.1 while FAM-SFX is selected", () => {
    renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    // F32.1 is not in the FAM-SFX data set — confirming the content switched.
    expect(screen.queryByText("F32.1")).toBeNull();
  });
});

describe("CodeRegistry — state reset on unmount/remount (navigate-away-and-back)", () => {
  it("resets to index 0 (FAM-PSY) after unmount + remount", () => {
    // First mount — navigate to FAM-SFX (index 4)
    const { unmount } = renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    expect(screen.getByText("I25.10")).toBeTruthy(); // FAM-SFX visible

    // Simulate navigating away — component unmounts, useState(0) is discarded
    unmount();

    // Simulate navigating back — fresh mount, useState(0) reinitialises
    renderRegistry();

    // Index 0 (FAM-PSY) must be active — no stale index survives the remount
    expect(screen.getByText("F32.1")).toBeTruthy();  // FAM-PSY ICD-10
    expect(screen.getByText("90791")).toBeTruthy();  // FAM-PSY CPT
    expect(screen.getByText("H2019")).toBeTruthy();  // FAM-PSY HCPCS
  });

  it("does not render FAM-SFX codes after remount (no index-persistence)", () => {
    const { unmount } = renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    unmount();
    renderRegistry();
    // None of the FAM-SFX–only codes should appear after a clean remount
    expect(screen.queryByText("I25.10")).toBeNull();
    expect(screen.queryByText("93922")).toBeNull();
    expect(screen.queryByText("G0278")).toBeNull();
  });

  it("section headers are visible after remount with no blank render", () => {
    const { unmount } = renderRegistry();
    clickFamilyTab(/FAM-SFX/);
    unmount();
    renderRegistry();
    expect(screen.getByText(/ICD-10-CM Diagnosis Codes/i)).toBeTruthy();
    expect(screen.getByText(/CPT Procedure Codes/i)).toBeTruthy();
    expect(screen.getByText(/HCPCS Level II/i)).toBeTruthy();
  });
});

describe("CODE_REGISTRY — structural integrity (every family has ≥1 ICD-10, CPT, and HCPCS)", () => {
  it("CODE_REGISTRY is non-empty", () => {
    expect(CODE_REGISTRY.length).toBeGreaterThan(0);
  });

  for (const entry of CODE_REGISTRY) {
    const label = entry.family;
    it(`${label}: has at least one ICD-10 code`, () => {
      expect(entry.icd10.length).toBeGreaterThan(0);
    });
    it(`${label}: has at least one CPT code`, () => {
      expect(entry.cpt.length).toBeGreaterThan(0);
    });
    it(`${label}: has at least one HCPCS code`, () => {
      expect(entry.hcpcs.length).toBeGreaterThan(0);
    });
    it(`${label}: has a non-empty chain description`, () => {
      expect(typeof entry.chain).toBe("string");
      expect(entry.chain.trim().length).toBeGreaterThan(0);
    });
    it(`${label}: has a non-empty color field`, () => {
      expect(typeof entry.color).toBe("string");
      expect(entry.color.trim().length).toBeGreaterThan(0);
    });
    it(`${label}: color field is a valid hex color string (starts with #)`, () => {
      expect(entry.color.trim().startsWith("#")).toBe(true);
    });
    // ── family format guard ───────────────────────────────────────────────────
    // entry.family MUST match /^FAM-[A-Z0-9]+ · / so that
    //   entry.family.split(" · ")[0].trim()
    // returns a valid "FAM-XXX" prefix.  Entries like "FAM-SFX Vascular" (no
    // separator) or "Vascular" (no prefix) pass the length check above but
    // break tab-button lookup silently.  This assertion fails loudly at
    // data-entry time before any UI assertion is reached.
    it(`${label}: family matches /^FAM-[A-Z0-9]+ · / (required for tab-label sync)`, () => {
      expect(/^FAM-[A-Z0-9]+ · /.test(entry.family)).toBe(true);
    });
  }
});

describe("CodeRegistry — all five family tabs render without error", () => {
  for (const fixture of FAMILY_FIXTURES) {
    const label = fixture.tabLabel.source; // e.g. "FAM-PSY"
    it(`${label} tab renders its sample ICD-10, CPT, and HCPCS codes`, () => {
      renderRegistry();
      clickFamilyTab(fixture.tabLabel);
      expect(screen.getByText(fixture.sampleIcd10)).toBeTruthy();
      expect(screen.getByText(fixture.sampleCpt)).toBeTruthy();
      expect(screen.getByText(fixture.sampleHcpcs)).toBeTruthy();
    });

    it(`${label} tab shows its chain binding text`, () => {
      renderRegistry();
      clickFamilyTab(fixture.tabLabel);
      expect(screen.getByText(new RegExp(fixture.chainSnippet))).toBeTruthy();
    });
  }
});

// ── New: mount-only smoke tests driven directly from CODE_REGISTRY ─────────────
//
// These tests iterate CODE_REGISTRY (the exported data array) itself rather than
// a separate fixtures constant.  For each entry at index `i`:
//   - Render <CodeRegistry /> fresh (useState resets to 0 on every render call)
//   - If i > 0, click the tab whose button text contains the FAM-XXX prefix so
//     the component switches to that family
//   - Assert the first ICD-10 code in entry.icd10[0].code appears in the DOM
//
// This catches a class of bug where CODE_REGISTRY gains a new entry whose first
// icd10/cpt/hcpcs element is missing or malformed — the structural integrity
// tests above would pass (length > 0) while the rendered component throws.
describe("CodeRegistry — CODE_REGISTRY-driven mount smoke test (no click for index 0)", () => {
  for (let i = 0; i < CODE_REGISTRY.length; i++) {
    const entry = CODE_REGISTRY[i];
    // Extract "FAM-PSY" from "FAM-PSY · Psychology" for the tab-button matcher
    const famPrefix = entry.family.split(" · ")[0].trim(); // e.g. "FAM-PSY"
    const tabLabel = new RegExp(famPrefix);

    it(`index ${i} (${famPrefix}): first ICD-10 code visible on mount/click`, () => {
      renderRegistry();
      // Index 0 is already active by default; click for every other index
      if (i > 0) {
        clickFamilyTab(tabLabel);
      }
      // The first code in the family's icd10 array must appear without error
      expect(screen.getByText(entry.icd10[0].code)).toBeTruthy();
    });

    it(`index ${i} (${famPrefix}): first CPT code visible on mount/click`, () => {
      renderRegistry();
      if (i > 0) {
        clickFamilyTab(tabLabel);
      }
      expect(screen.getByText(entry.cpt[0].code)).toBeTruthy();
    });

    it(`index ${i} (${famPrefix}): first HCPCS code visible on mount/click`, () => {
      renderRegistry();
      if (i > 0) {
        clickFamilyTab(tabLabel);
      }
      expect(screen.getByText(entry.hcpcs[0].code)).toBeTruthy();
    });
  }
});

// ── New: tab-label sync guard ──────────────────────────────────────────────────
//
// For every CODE_REGISTRY entry, assert that a tab button whose accessible
// name matches /FAM-XXX/ (extracted by splitting entry.family on " · ") is
// actually present in the DOM.  getByRole throws when the element is not
// found, so a family-name reformatting (e.g. "FAM-PSY — Psychology" or just
// "PSY") causes an explicit test failure instead of silently passing because
// the regex matched nothing and the assertion was never reached.
//
// This covers index 0 (FAM-PSY) too — the CODE_REGISTRY-driven smoke tests
// above skip the click for index 0, so they never exercise the button itself.
describe("CodeRegistry — tab button exists for every CODE_REGISTRY entry (label-sync guard)", () => {
  for (let i = 0; i < CODE_REGISTRY.length; i++) {
    const entry = CODE_REGISTRY[i];
    // Derive the FAM-XXX prefix the same way clickFamilyTab does so any
    // format drift between CODE_REGISTRY and the rendered button text is
    // caught here, not buried in a content assertion.
    const famPrefix = entry.family.split(" · ")[0].trim(); // e.g. "FAM-PSY"
    const tabLabel = new RegExp(famPrefix);

    it(`index ${i} (${famPrefix}): tab button with label /${famPrefix}/ is present in the DOM`, () => {
      renderRegistry();
      // getByRole throws (not returns null) when the element is absent,
      // so this assertion fails loudly if the family label drifts.
      const btn = screen.getByRole("button", { name: tabLabel });
      expect(btn).toBeTruthy();
    });
  }
});
