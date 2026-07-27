/**
 * Smoke tests for the Medical Code Registry tab in CiedChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * The CodeRegistry component uses local useState(0) for the selected
 * family tab. These tests confirm that:
 *
 *  1. Default render — FAM-CIED (index 0) is shown with its ICD-10/CPT/HCPCS rows.
 *  2. Reset on remount — unmounting and remounting (simulating navigate-away-
 *     and-back) resets the selected index to 0, so no stale or out-of-bounds
 *     index persists across navigation cycles.
 *  3. CODE_REGISTRY structural integrity — every entry has ≥1 ICD-10, CPT,
 *     and HCPCS code and a non-empty color and chain description.
 *  4. CODE_REGISTRY-driven mount smoke — the first ICD-10, CPT, and HCPCS code
 *     of every entry renders without error.
 *
 * framer-motion is mocked to plain pass-through wrappers so AnimatePresence
 * and motion.div work in the jsdom environment without real animation timing.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { CodeRegistry, CODE_REGISTRY } from "../CiedChain";

// ── Mock framer-motion ─────────────────────────────────────────────────────────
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

// ── Helpers ────────────────────────────────────────────────────────────────────
function renderRegistry() {
  return render(<CodeRegistry />);
}

// ── Tests ──────────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
});

describe("CiedChain CodeRegistry — default render (index 0 = FAM-CIED)", () => {
  it("renders the three section headers on first mount", () => {
    renderRegistry();
    expect(screen.getByText(/ICD-10-CM Diagnosis Codes/i)).toBeTruthy();
    expect(screen.getByText(/CPT Procedure Codes/i)).toBeTruthy();
    expect(screen.getByText(/HCPCS Level II/i)).toBeTruthy();
  });

  it("shows FAM-CIED ICD-10 code Z45.010 by default (index 0)", () => {
    renderRegistry();
    expect(screen.getByText("Z45.010")).toBeTruthy();
  });

  it("shows FAM-CIED CPT code 93279 by default", () => {
    renderRegistry();
    expect(screen.getByText("93279")).toBeTruthy();
  });

  it("shows FAM-CIED HCPCS code C1786 by default", () => {
    renderRegistry();
    expect(screen.getByText("C1786")).toBeTruthy();
  });

  it("shows the chain binding section containing CIEDTB-CR", () => {
    renderRegistry();
    // getAllByText because the text appears in both the <p> and its containing <div>
    expect(screen.getAllByText(/CIEDTB-CR/).length).toBeGreaterThan(0);
  });
});

describe("CiedChain CodeRegistry — state reset on unmount/remount (navigate-away-and-back)", () => {
  it("resets to index 0 (FAM-CIED) after unmount + remount", () => {
    const { unmount } = renderRegistry();
    expect(screen.getByText("Z45.010")).toBeTruthy();

    unmount();
    renderRegistry();

    // Fresh mount — index 0 must be active
    expect(screen.getByText("Z45.010")).toBeTruthy();
    expect(screen.getByText("93279")).toBeTruthy();
    expect(screen.getByText("C1786")).toBeTruthy();
  });

  it("section headers are visible after remount with no blank render", () => {
    const { unmount } = renderRegistry();
    unmount();
    renderRegistry();
    expect(screen.getByText(/ICD-10-CM Diagnosis Codes/i)).toBeTruthy();
    expect(screen.getByText(/CPT Procedure Codes/i)).toBeTruthy();
    expect(screen.getByText(/HCPCS Level II/i)).toBeTruthy();
  });
});

describe("CiedChain CODE_REGISTRY — structural integrity (every entry has ≥1 ICD-10, CPT, and HCPCS)", () => {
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
  }
});

// ── CODE_REGISTRY-driven mount smoke tests ─────────────────────────────────────
//
// For each entry at index i:
//   - Render <CodeRegistry /> fresh (useState resets to 0 on every render call)
//   - Assert the first ICD-10, CPT, and HCPCS code in the entry renders without error
//
// This catches a class of bug where CODE_REGISTRY gains an entry whose first
// icd10/cpt/hcpcs element is missing or malformed — the structural tests above
// would pass (length > 0) while the rendered component throws.
describe("CiedChain CodeRegistry — CODE_REGISTRY-driven mount smoke test", () => {
  for (let i = 0; i < CODE_REGISTRY.length; i++) {
    const entry = CODE_REGISTRY[i];
    const famPrefix = entry.family.split(" · ")[0].trim();

    it(`index ${i} (${famPrefix}): first ICD-10 code visible on mount`, () => {
      renderRegistry();
      expect(screen.getByText(entry.icd10[0].code)).toBeTruthy();
    });

    it(`index ${i} (${famPrefix}): first CPT code visible on mount`, () => {
      renderRegistry();
      expect(screen.getByText(entry.cpt[0].code)).toBeTruthy();
    });

    it(`index ${i} (${famPrefix}): first HCPCS code visible on mount`, () => {
      renderRegistry();
      expect(screen.getByText(entry.hcpcs[0].code)).toBeTruthy();
    });

    // ── family format guard ───────────────────────────────────────────────────
    // entry.family MUST match /^FAM-[A-Z0-9]+ · / so that
    //   entry.family.split(" · ")[0].trim()
    // returns a valid "FAM-XXX" prefix.  Entries like "FAM-CIED Pacemaker" (no
    // separator) or "Pacemaker" (no prefix) pass the length check above but
    // break tab-button lookup silently.  This assertion fails loudly at
    // data-entry time before any UI assertion is reached.
    it(`${famPrefix}: family matches /^FAM-[A-Z0-9]+ · / (required for tab-label sync)`, () => {
      expect(/^FAM-[A-Z0-9]+ · /.test(entry.family)).toBe(true);
    });
  }
});
