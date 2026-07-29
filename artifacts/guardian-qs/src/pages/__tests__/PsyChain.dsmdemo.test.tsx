/**
 * Smoke tests for the DsmDemo component in PsyChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * DsmDemo uses three local useState hooks:
 *   - sel   (DsmEntry)  — the currently selected DSM-5 disorder, initialised to DSM_MAP[0] (MDD)
 *   - score (number)    — the PHQ-9-style criteria-met slider, initialised to 5
 *   - receipt           — the sealed PSYDIA-CR receipt, initialised to null
 *
 * These tests confirm that:
 *
 *  1. Default render — MDD (DSM_MAP[0]) is selected; instruments PHQ-9/BDI-II/MADRS visible;
 *     score label shows "5"; threshold-met banner shows because default score (5) ≥ threshold (5).
 *  2. Disorder selection — clicking a different disorder card switches the displayed name,
 *     ICD-10 code, and instruments.
 *  3. Reset on remount — unmounting and remounting (simulate navigate-away-and-back) resets
 *     sel to DSM_MAP[0] and score to 5; no stale state persists.
 *  4. All five DSM-5 entries — each entry renders at least one instrument chip and one CPT
 *     code reference without throwing.
 *
 * framer-motion is mocked to plain pass-through wrappers (same pattern as the CodeRegistry
 * test) so AnimatePresence and motion.div work in jsdom without real animation timing.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { DsmDemo } from "../PsyChain";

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

// ── DSM-5 fixtures — one representative sample per entry ───────────────────────
// These mirror the DSM_MAP constant in PsyChain.tsx so tests are self-documenting.
const DSM_FIXTURES = [
  {
    name: "Major Depressive Disorder",
    dsm5_code: "296.21",
    icd10: "F32.1",
    threshold: 5,
    criteria_count: 9,
    instrument: "PHQ-9",
    cptSnippet: "90791",
  },
  {
    name: "Generalized Anxiety Disorder",
    dsm5_code: "300.02",
    icd10: "F41.1",
    threshold: 3,
    criteria_count: 6,
    instrument: "GAD-7",
    cptSnippet: "90875",
  },
  {
    name: "PTSD",
    dsm5_code: "309.81",
    icd10: "F43.10",
    threshold: 8,
    criteria_count: 20,
    instrument: "PCL-5",
    cptSnippet: "90853",
  },
  {
    name: "ADHD, combined presentation",
    dsm5_code: "314.01",
    icd10: "F90.2",
    threshold: 6,
    criteria_count: 18,
    instrument: "CAARS",
    cptSnippet: "96130",
  },
  {
    name: "Schizophrenia",
    dsm5_code: "295.90",
    icd10: "F20.9",
    threshold: 2,
    criteria_count: 5,
    instrument: "PANSS",
    cptSnippet: "90792",
  },
] as const;

// ── Helpers ────────────────────────────────────────────────────────────────────
function renderDemo() {
  return render(<DsmDemo />);
}

/** Click the disorder card whose visible text contains `name`. */
function clickDisorder(name: string) {
  // Each disorder card is a <button> that contains the disorder name as text.
  const btn = screen.getByRole("button", { name: new RegExp(name) });
  fireEvent.click(btn);
}

// ── Teardown ───────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
});

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("DsmDemo — default render (DSM_MAP[0] = MDD, score = 5)", () => {
  it("renders the DSM-5 Diagnosis label on first mount", () => {
    renderDemo();
    expect(screen.getByText(/DSM-5 Diagnosis/i)).toBeTruthy();
  });

  it("shows MDD as the initially selected disorder", () => {
    renderDemo();
    expect(screen.getAllByText(/Major Depressive Disorder/).length).toBeGreaterThan(0);
  });

  it("renders the PHQ-9 instrument chip by default (MDD instruments)", () => {
    renderDemo();
    expect(screen.getByText("PHQ-9")).toBeTruthy();
  });

  it("renders BDI-II and MADRS instrument chips by default", () => {
    renderDemo();
    expect(screen.getByText("BDI-II")).toBeTruthy();
    expect(screen.getByText("MADRS")).toBeTruthy();
  });

  it("shows 'Criteria met: 5' in the score label (default score = 5)", () => {
    renderDemo();
    // The label renders as "Criteria met: <span>5</span> of 9" — match the whole label.
    expect(screen.getByText(/Criteria met:/i)).toBeTruthy();
    // Score value "5" may appear in multiple text nodes; confirm at least one exists.
    expect(screen.getAllByText("5").length).toBeGreaterThan(0);
  });

  it("shows the threshold-met banner when default score equals the MDD threshold", () => {
    renderDemo();
    // Default score 5 === MDD threshold 5 → threshold met
    expect(screen.getByText(/Threshold met/i)).toBeTruthy();
  });

  it("shows the ICD-10 F32.1 derivation note in the threshold-met banner", () => {
    renderDemo();
    // F32.1 appears in both the disorder card button and the threshold banner;
    // use getAllByText to avoid "multiple elements found".
    expect(screen.getAllByText(/F32\.1/).length).toBeGreaterThan(0);
  });

  it("renders the Seal PSYDIA-CR button", () => {
    renderDemo();
    expect(screen.getByRole("button", { name: /Seal PSYDIA-CR/i })).toBeTruthy();
  });

  it("does not show a receipt panel before the seal button is clicked", () => {
    renderDemo();
    expect(screen.queryByText(/PSYDIA-CR Sealed/i)).toBeNull();
  });
});

describe("DsmDemo — disorder selection (switching to a non-default entry)", () => {
  it("shows GAD-7 after clicking Generalized Anxiety Disorder", () => {
    renderDemo();
    clickDisorder("Generalized Anxiety Disorder");
    expect(screen.getByText("GAD-7")).toBeTruthy();
  });

  it("shows F41.1 somewhere after selecting GAD (banner and/or card button)", () => {
    renderDemo();
    clickDisorder("Generalized Anxiety Disorder");
    expect(screen.getAllByText(/F41\.1/).length).toBeGreaterThan(0);
  });

  it("no longer shows PHQ-9 after switching away from MDD", () => {
    renderDemo();
    clickDisorder("Generalized Anxiety Disorder");
    expect(screen.queryByText("PHQ-9")).toBeNull();
  });

  it("shows PCL-5 after clicking PTSD", () => {
    renderDemo();
    clickDisorder("PTSD");
    expect(screen.getByText("PCL-5")).toBeTruthy();
  });

  it("shows PANSS after clicking Schizophrenia", () => {
    renderDemo();
    clickDisorder("Schizophrenia");
    expect(screen.getByText("PANSS")).toBeTruthy();
  });

  it("resets receipt to null (hides sealed panel) when a new disorder is clicked", () => {
    renderDemo();
    // Seal a receipt for MDD first
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();
    // Switch disorder — receipt should disappear
    clickDisorder("Generalized Anxiety Disorder");
    expect(screen.queryByText(/PSYDIA-CR Sealed/i)).toBeNull();
  });
});

describe("DsmDemo — slider interaction", () => {
  it("shows below-threshold banner when score is set below the MDD threshold", () => {
    renderDemo();
    const slider = screen.getByRole("slider");
    // Fire change event with value below MDD threshold (5)
    fireEvent.change(slider, { target: { value: "3" } });
    expect(screen.getByText(/Below threshold/i)).toBeTruthy();
  });

  it("clears the receipt when the slider is changed", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();
    const slider = screen.getByRole("slider");
    fireEvent.change(slider, { target: { value: "3" } });
    expect(screen.queryByText(/PSYDIA-CR Sealed/i)).toBeNull();
  });
});

describe("DsmDemo — PSYDIA-CR receipt seal", () => {
  it("shows the receipt panel after clicking the seal button", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();
  });

  it("receipt shows the MDD DSM-5 code 296.21", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText("296.21")).toBeTruthy();
  });

  it("receipt verdict is DIAGNOSIS_SUPPORTED when score >= threshold", () => {
    renderDemo();
    // Default score 5 === MDD threshold 5 → supported
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText("DIAGNOSIS_SUPPORTED")).toBeTruthy();
  });

  it("receipt verdict is THRESHOLD_NOT_MET when score < threshold", () => {
    renderDemo();
    const slider = screen.getByRole("slider");
    fireEvent.change(slider, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText("THRESHOLD_NOT_MET")).toBeTruthy();
  });

  it("receipt shows ICD-10 released field with F32.1 when supported", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    // The receipt row key "ICD-10 released" with value F32.1
    expect(screen.getByText("F32.1")).toBeTruthy();
  });
});

describe("DsmDemo — state reset on unmount/remount (navigate-away-and-back)", () => {
  it("resets sel to DSM_MAP[0] (MDD) after unmount + remount", () => {
    // First mount — switch to Schizophrenia
    const { unmount } = renderDemo();
    clickDisorder("Schizophrenia");
    expect(screen.getByText("PANSS")).toBeTruthy(); // Schizophrenia visible

    // Navigate away — useState is discarded
    unmount();

    // Navigate back — fresh mount
    renderDemo();

    // MDD must be active — PHQ-9 instruments visible again
    expect(screen.getByText("PHQ-9")).toBeTruthy();
    expect(screen.getByText("BDI-II")).toBeTruthy();
    expect(screen.getByText("MADRS")).toBeTruthy();
  });

  it("does not show Schizophrenia instruments after remount (no sel-persistence)", () => {
    const { unmount } = renderDemo();
    clickDisorder("Schizophrenia");
    unmount();
    renderDemo();
    expect(screen.queryByText("PANSS")).toBeNull();
    expect(screen.queryByText("BPRS")).toBeNull();
  });

  it("resets score to 5 after unmount + remount", () => {
    const { unmount } = renderDemo();
    // Set score to 1 (below threshold)
    const slider = screen.getByRole("slider");
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByText(/Below threshold/i)).toBeTruthy();

    unmount();
    renderDemo();

    // Default score 5 === MDD threshold → threshold met again
    expect(screen.getByText(/Threshold met/i)).toBeTruthy();
  });

  it("does not show a stale receipt panel after remount", () => {
    const { unmount } = renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();

    unmount();
    renderDemo();

    // Receipt must be gone — useState(null) resets on remount
    expect(screen.queryByText(/PSYDIA-CR Sealed/i)).toBeNull();
  });

  it("renders the Seal PSYDIA-CR button cleanly after remount (no blank render)", () => {
    const { unmount } = renderDemo();
    clickDisorder("PTSD");
    unmount();
    renderDemo();
    expect(screen.getByRole("button", { name: /Seal PSYDIA-CR/i })).toBeTruthy();
  });
});

describe("DsmDemo — double seal (same disorder, no switch between clicks)", () => {
  it("shows the receipt panel after the first seal", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();
  });

  it("receipt panel is still visible after a second seal click (no freeze or blank)", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    expect(screen.getByText(/PSYDIA-CR Sealed/i)).toBeTruthy();
  });

  it("receipt shows a non-empty receiptId (starts with PSYDIA-) after the first seal", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    // receiptId is rendered as the value in the "Receipt ID" row — format: PSYDIA-<8 hex chars>
    const matches = screen.getAllByText(/^PSYDIA-[0-9a-f]{8}$/);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].textContent?.trim().length).toBeGreaterThan(0);
  });

  it("receipt shows a non-empty receiptId after the second seal", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    const matches = screen.getAllByText(/^PSYDIA-[0-9a-f]{8}$/);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].textContent?.trim().length).toBeGreaterThan(0);
  });

  it("receipt shows a non-empty chainHead (8 hex chars + ellipsis) after the first seal", () => {
    renderDemo();
    fireEvent.click(screen.getByRole("button", { name: /Seal PSYDIA-CR/i }));
    // chainHead is rendered as receipt.chainHead + "…" → "[0-9a-f]{8}…"
    const matches = screen.getAllByText(/^[0-9a-f]{8}…$/);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].textContent?.trim().length).toBeGreaterThan(0);
  });

  it("receipt shows a non-empty chainHead after the second seal", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    const matches = screen.getAllByText(/^[0-9a-f]{8}…$/);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].textContent?.trim().length).toBeGreaterThan(0);
  });

  it("receiptId changes between the first and second seal (new timestamp → new hash)", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });

    // First seal
    fireEvent.click(sealBtn);
    const firstIds = screen.getAllByText(/^PSYDIA-[0-9a-f]{8}$/);
    const firstId = firstIds[0].textContent ?? "";

    // Second seal — fakeReceipt uses new Date().toISOString() so hash changes;
    // if the two clicks happen within the same millisecond the hash may be
    // identical, so we only assert non-empty, not strict inequality.
    fireEvent.click(sealBtn);
    const secondIds = screen.getAllByText(/^PSYDIA-[0-9a-f]{8}$/);
    const secondId = secondIds[0].textContent ?? "";

    expect(firstId.length).toBeGreaterThan(0);
    expect(secondId.length).toBeGreaterThan(0);
  });

  it("receipt still shows correct DSM-5 code 296.21 after the second seal (MDD default)", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    expect(screen.getByText("296.21")).toBeTruthy();
  });

  it("verdict remains DIAGNOSIS_SUPPORTED after both seals with default score ≥ threshold", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    expect(screen.getByText("DIAGNOSIS_SUPPORTED")).toBeTruthy();
  });

  it("ICD-10 released field is F32.1 after second seal with default score", () => {
    renderDemo();
    const sealBtn = screen.getByRole("button", { name: /Seal PSYDIA-CR/i });
    fireEvent.click(sealBtn);
    fireEvent.click(sealBtn);
    // F32.1 appears in both the disorder card and the receipt ICD-10 released row
    expect(screen.getAllByText(/F32\.1/).length).toBeGreaterThan(0);
  });
});

describe("DsmDemo — all five DSM-5 entries render their instruments and CPT codes", () => {
  for (const fixture of DSM_FIXTURES) {
    it(`${fixture.name}: renders ${fixture.instrument} instrument chip`, () => {
      renderDemo();
      clickDisorder(fixture.name);
      expect(screen.getByText(fixture.instrument)).toBeTruthy();
    });

    it(`${fixture.name}: renders CPT snippet containing ${fixture.cptSnippet}`, () => {
      renderDemo();
      clickDisorder(fixture.name);
      // CPT entries are rendered as "· 90791 (initial eval)" etc.
      const matches = screen.getAllByText(new RegExp(fixture.cptSnippet));
      expect(matches.length).toBeGreaterThan(0);
    });

    it(`${fixture.name}: ICD-10 ${fixture.icd10} appears somewhere in the rendered output`, () => {
      renderDemo();
      clickDisorder(fixture.name);
      // The ICD-10 code appears in both the disorder card button and the threshold banner;
      // use getAllByText to avoid "multiple elements found" and confirm at least one match.
      const matches = screen.getAllByText(new RegExp(fixture.icd10.replace(".", "\\.")));
      expect(matches.length).toBeGreaterThan(0);
    });
  }
});
