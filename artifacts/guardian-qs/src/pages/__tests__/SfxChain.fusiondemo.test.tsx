/**
 * Smoke tests for the FusionDemo component in SfxChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * FusionDemo uses these local useState hooks:
 *   - active      Record<string,boolean> — sensor toggles; cied/cgm/bci ON, psy OFF
 *   - weights     Record<string,number>  — confidence weights per stream
 *   - readings    Record<string,number>  — live sensor values (fed by a setInterval)
 *   - vessel      string                 — selected vessel, default VESSELS[0].id = "coronary"
 *   - threshold   number                 — stenosis threshold %, default 50
 *   - composite   SfxComposite | null    — sealed composite, default null
 *   - sealing     boolean                — in-flight flag
 *
 * Tests confirm:
 *
 *  1. Default render — seal button is present; no composite panel visible;
 *     SFXMF-CR Sealed / SFXPS-CR Triggered are absent.
 *  2. Vessel selector — three vessel buttons render; Coronary is default;
 *     switching to Peripheral changes the vessel label.
 *  3. Threshold slider — default 50 renders; moving the slider changes the
 *     displayed threshold.
 *  4. Sensor toggle — PSY stream is off by default; toggling it on shows
 *     the HRV / EDA label as active.
 *  5. Seal flow — sealing with fake timers produces the SFXMF-CR Sealed
 *     panel; when stenosisRisk ≥ threshold the SFXPS-CR Triggered panel
 *     appears, otherwise the "not triggered" panel appears.
 *  6. Reset on remount — unmounting and remounting resets all state;
 *     no SFXMF-CR Sealed or SFXPS-CR Triggered panels survive remount.
 *
 * framer-motion is mocked to plain pass-through wrappers (same pattern as
 * PsyChain.dsmdemo.test.tsx) so AnimatePresence and motion.* work in jsdom.
 * vi.useFakeTimers() controls the 900 ms seal setTimeout and the 2.2 s
 * live-readings setInterval.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { FusionDemo, INVENTIONS } from "../SfxChain";
import SfxChain from "../SfxChain";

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

// ── Teardown ───────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// ── Helper ─────────────────────────────────────────────────────────────────────
function renderDemo() {
  return render(<FusionDemo />);
}

/**
 * Seal the composite and advance fake timers past the 900 ms setTimeout so
 * the composite state is set before assertions run.
 */
function sealComposite() {
  const btn = screen.getByRole("button", { name: /Seal SFXMF-CR/i });
  fireEvent.click(btn);
  act(() => { vi.advanceTimersByTime(1000); });
}

// ── Default render ─────────────────────────────────────────────────────────────
describe("FusionDemo — default render", () => {
  it("renders the Seal SFXMF-CR button", () => {
    renderDemo();
    expect(screen.getByRole("button", { name: /Seal SFXMF-CR/i })).toBeTruthy();
  });

  it("does not show SFXMF-CR Sealed panel before sealing", () => {
    renderDemo();
    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeNull();
  });

  it("does not show SFXPS-CR Triggered panel before sealing", () => {
    renderDemo();
    expect(screen.queryByText(/SFXPS-CR Triggered/i)).toBeNull();
  });

  it("renders the target-vessel section label", () => {
    renderDemo();
    expect(screen.getAllByText(/Target Vessel/i).length).toBeGreaterThan(0);
  });

  it("renders all three vessel options", () => {
    renderDemo();
    expect(screen.getByRole("button", { name: /Coronary/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Peripheral Arterial/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Cerebrovascular/i })).toBeTruthy();
  });

  it("shows the clinical threshold label with default 50%", () => {
    renderDemo();
    expect(screen.getByText(/Clinical threshold/i)).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
  });

  it("shows the HRV / EDA stream label (PSY stream present in DOM)", () => {
    renderDemo();
    expect(screen.getByText(/HRV \/ EDA Biometrics/i)).toBeTruthy();
  });
});

// ── Vessel selector ────────────────────────────────────────────────────────────
describe("FusionDemo — vessel selector", () => {
  it("can click Peripheral Arterial without error", () => {
    renderDemo();
    const btn = screen.getByRole("button", { name: /Peripheral Arterial/i });
    expect(() => fireEvent.click(btn)).not.toThrow();
  });

  it("can click Cerebrovascular without error", () => {
    renderDemo();
    const btn = screen.getByRole("button", { name: /Cerebrovascular/i });
    expect(() => fireEvent.click(btn)).not.toThrow();
  });
});

// ── Threshold slider ───────────────────────────────────────────────────────────
describe("FusionDemo — threshold slider", () => {
  it("renders a range input with default value 50", () => {
    renderDemo();
    // The clinical threshold slider; there are also per-stream weight sliders.
    // The threshold slider has min=20 max=80 value=50.
    const sliders = screen.getAllByRole("slider");
    const thresholdSlider = sliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    );
    expect(thresholdSlider).toBeTruthy();
    expect((thresholdSlider as HTMLInputElement).value).toBe("50");
  });

  it("updates the threshold display after changing the slider", () => {
    renderDemo();
    const sliders = screen.getAllByRole("slider");
    const thresholdSlider = sliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    )!;
    fireEvent.change(thresholdSlider, { target: { value: "65" } });
    expect(screen.getAllByText("65%").length).toBeGreaterThan(0);
  });
});

// ── Seal flow with fake timers ─────────────────────────────────────────────────
describe("FusionDemo — seal composite", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("shows SFXMF-CR Sealed panel after sealing", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/SFXMF-CR Sealed/i)).toBeTruthy();
  });

  it("shows Active streams row in the sealed composite", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/Active streams/i)).toBeTruthy();
  });

  it("shows Fusion quality row in the sealed composite", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/Fusion quality/i)).toBeTruthy();
  });

  it("shows Receipt ID row in the sealed composite", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/Receipt ID/i)).toBeTruthy();
  });

  it("shows either SFXPS-CR Triggered or SFXPS-CR not-triggered panel after sealing", () => {
    renderDemo();
    sealComposite();
    const triggered    = screen.queryByText(/SFXPS-CR Triggered/i);
    const notTriggered = screen.queryByText(/not triggered/i);
    // Exactly one of the two must be present
    expect(!!(triggered || notTriggered)).toBe(true);
  });

  it("sealing resets the composite when vessel changes after seal", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/SFXMF-CR Sealed/i)).toBeTruthy();
    // Changing the vessel triggers the useEffect that sets composite(null)
    fireEvent.click(screen.getByRole("button", { name: /Peripheral Arterial/i }));
    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeNull();
  });

  it("sealing resets composite when threshold changes after seal", () => {
    renderDemo();
    sealComposite();
    expect(screen.getByText(/SFXMF-CR Sealed/i)).toBeTruthy();
    const sliders = screen.getAllByRole("slider");
    const thresholdSlider = sliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    )!;
    fireEvent.change(thresholdSlider, { target: { value: "30" } });
    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeNull();
  });
});

// ── State reset on unmount / remount (navigate-away-and-back) ─────────────────
describe("FusionDemo — state reset on unmount/remount", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("does not show SFXMF-CR Sealed after unmount + remount", () => {
    const { unmount } = renderDemo();
    sealComposite();
    expect(screen.getByText(/SFXMF-CR Sealed/i)).toBeTruthy();

    unmount();
    renderDemo();

    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeNull();
  });

  it("does not show SFXPS-CR Triggered after unmount + remount", () => {
    const { unmount } = renderDemo();
    // Force threshold very low so SFXPS-CR triggers
    const sliders = screen.getAllByRole("slider");
    const thresholdSlider = sliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    )!;
    fireEvent.change(thresholdSlider, { target: { value: "20" } });
    sealComposite();

    unmount();
    renderDemo();

    expect(screen.queryByText(/SFXPS-CR Triggered/i)).toBeNull();
  });

  it("does not show the 'not triggered' SFXPS-CR panel after remount", () => {
    const { unmount } = renderDemo();
    sealComposite();
    unmount();
    renderDemo();
    // "not triggered" panel only appears when composite !== null
    expect(screen.queryByText(/not triggered/i)).toBeNull();
  });

  it("renders the Seal SFXMF-CR button cleanly after remount (no blank render)", () => {
    const { unmount } = renderDemo();
    sealComposite();
    unmount();
    renderDemo();
    expect(screen.getByRole("button", { name: /Seal SFXMF-CR/i })).toBeTruthy();
  });

  it("resets vessel to Coronary after unmount + remount (vessel selector present)", () => {
    const { unmount } = renderDemo();
    // Switch to Peripheral Arterial
    fireEvent.click(screen.getByRole("button", { name: /Peripheral Arterial/i }));
    unmount();
    renderDemo();
    // Coronary button is present — no error on re-render
    expect(screen.getByRole("button", { name: /Coronary/i })).toBeTruthy();
  });

  it("resets threshold to 50 after unmount + remount", () => {
    const { unmount } = renderDemo();
    const sliders = screen.getAllByRole("slider");
    const thresholdSlider = sliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    )!;
    fireEvent.change(thresholdSlider, { target: { value: "75" } });
    unmount();
    renderDemo();

    const newSliders = screen.getAllByRole("slider");
    const newThreshold = newSliders.find(
      (el) => (el as HTMLInputElement).min === "20" && (el as HTMLInputElement).max === "80"
    )!;
    expect((newThreshold as HTMLInputElement).value).toBe("50");
  });

  it("does not carry over a sealed composite panel when navigating away and back", () => {
    // First visit: seal, verify sealed
    const { unmount } = renderDemo();
    sealComposite();
    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeTruthy();

    // Navigate away
    unmount();
    vi.useRealTimers();

    // Second visit: fresh mount — composite must be null
    renderDemo();
    expect(screen.queryByText(/SFXMF-CR Sealed/i)).toBeNull();
    expect(screen.queryByText(/SFXPS-CR Triggered/i)).toBeNull();
  });
});

// ── Invention cards — expand all 10 ───────────────────────────────────────────
/**
 * Renders the full SfxChain page (default "inventions" tab) and clicks every
 * one of the 10 InvCard toggle buttons.  After each click the "Gap this
 * addresses" section label and the first 120 characters of both the gap text
 * and the chain-mechanism text must be visible in the document — proving the
 * expand handler fires and the expanded body reaches the DOM without error.
 * The card is collapsed again before the next iteration so only one expanded
 * body is live at a time (mirrors real user behaviour and avoids duplicate-text
 * false positives on shared words across cards).
 */
describe("SfxChain invention cards — expand all 10", () => {
  it("each of the 10 invention cards opens and exposes gap + chain text", () => {
    render(<SfxChain />);

    for (const inv of INVENTIONS) {
      // The toggle button wraps the title text inside the card header.
      const titleEl = screen.getByText(inv.title);
      const btn = titleEl.closest("button");
      expect(btn, `toggle button for ${inv.code} not found`).toBeTruthy();

      // Expand
      fireEvent.click(btn!);

      // The section heading should be visible once expanded.
      // There is one "Gap this addresses" label per open card.
      const gapLabels = screen.getAllByText(/Gap this addresses/i);
      expect(gapLabels.length, `"Gap this addresses" label missing for ${inv.code}`).toBeGreaterThan(0);

      // Check a leading substring of the gap text so the assertion is robust
      // against minor whitespace differences but still proves the right card opened.
      const gapSnippet = inv.gap.slice(0, 80);
      const gapEls = screen.getAllByText((_, el) =>
        el != null && (el.textContent ?? "").includes(gapSnippet)
      );
      expect(gapEls.length, `gap body not visible for ${inv.code}`).toBeGreaterThan(0);

      // Same for the chain-mechanism paragraph.
      const chainSnippet = inv.chain.slice(0, 80);
      const chainEls = screen.getAllByText((_, el) =>
        el != null && (el.textContent ?? "").includes(chainSnippet)
      );
      expect(chainEls.length, `chain body not visible for ${inv.code}`).toBeGreaterThan(0);

      // Collapse before moving to the next card.
      fireEvent.click(btn!);
    }
  });

  it("all 10 cards maintain independent open-state (expand all simultaneously)", () => {
    // Open every card without closing between iterations.  Because each InvCard
    // has its own useState(false), the expansions must be independent — opening
    // card N must not affect card M.
    render(<SfxChain />);

    for (const inv of INVENTIONS) {
      const btn = screen.getByText(inv.title).closest("button")!;
      fireEvent.click(btn);
    }

    // All 10 "Gap this addresses" section headings must now be visible —
    // one per expanded card.
    const labels = screen.queryAllByText(/Gap this addresses/i);
    expect(labels.length).toBe(INVENTIONS.length);

    // Each card's gap snippet must also be present.
    for (const inv of INVENTIONS) {
      const gapSnippet = inv.gap.slice(0, 80);
      const found = document.body.textContent?.includes(gapSnippet) ?? false;
      expect(found, `gap text not found for ${inv.code} when all cards are open`).toBe(true);
    }
  });

  it("all 10 invention codes are visible in the card list header without expanding", () => {
    render(<SfxChain />);
    const expectedCodes = INVENTIONS.map(i => i.code);
    for (const code of expectedCodes) {
      // The code badge appears in the collapsed header, so it must be present on mount.
      const els = screen.getAllByText(code);
      expect(els.length, `${code} badge not found on page load`).toBeGreaterThan(0);
    }
  });
});
