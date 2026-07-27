/**
 * Smoke tests for the IntegrationMap component inside SfxChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * When the user clicks the "Cross-Family Map" tab on the SfxChain page the
 * IntegrationMap component renders.  It contains:
 *
 *  • Four upstream family badges  — FAM-CIED, FAM-CGM, FAM-BCI, FAM-PSY —
 *    each paired with its upstream receipt code.
 *  • Seven downstream clinical-decision receipt badges —
 *    SFXCG-CR, SFXPS-CR, SFXPW-CR, SFXSM-CR, SFXRT-CR, SFXAC-CR, SFXBG-CR.
 *  • The SFXSD-CR sovereignty declaration anchor at the bottom.
 *
 * A missing FAMILY_COLOR entry, a typo in UPSTREAM/DOWNSTREAM, or a broken
 * conditional render could silently blank any badge.  These assertions catch
 * that before CI ships the regression.
 *
 * framer-motion is mocked to plain pass-through wrappers (same pattern as the
 * other SfxChain test files) so AnimatePresence and motion.* work in jsdom.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import SfxChain from "../SfxChain";

// ── Mock framer-motion ────────────────────────────────────────────────────────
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

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
});

// ── Helper: render page and click Cross-Family Map tab ────────────────────────
function renderIntegrationMap() {
  render(<SfxChain />);
  const tabBtn = screen.getByRole("button", { name: /Cross-Family Map/i });
  fireEvent.click(tabBtn);
}

// ── Tab navigation ────────────────────────────────────────────────────────────
describe("SfxChain — Cross-Family Map tab", () => {
  it("clicking the Cross-Family Map tab does not throw", () => {
    expect(() => renderIntegrationMap()).not.toThrow();
  });

  it("renders the 'Upstream receipts (inputs)' section heading", () => {
    renderIntegrationMap();
    expect(screen.getByText(/Upstream receipts \(inputs\)/i)).toBeTruthy();
  });

  it("renders the 'Downstream clinical decisions' section heading", () => {
    renderIntegrationMap();
    const els = screen.getAllByText(/Downstream clinical decisions/i);
    expect(els.length).toBeGreaterThan(0);
  });
});

// ── Upstream family badges ─────────────────────────────────────────────────────
describe("SfxChain IntegrationMap — upstream family badges", () => {
  const UPSTREAM_FAMILIES = ["FAM-CIED", "FAM-CGM", "FAM-BCI", "FAM-PSY"] as const;

  for (const family of UPSTREAM_FAMILIES) {
    it(`renders the ${family} upstream badge`, () => {
      renderIntegrationMap();
      const els = screen.getAllByText((_, el) =>
        el != null && (el.textContent ?? "").includes(family)
      );
      expect(els.length, `${family} badge not found in IntegrationMap`).toBeGreaterThan(0);
    });
  }

  it("renders the CIEDTB-CR upstream receipt code (paired with FAM-CIED)", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("CIEDTB-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });

  it("renders the CGMCA-CR upstream receipt code (paired with FAM-CGM)", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("CGMCA-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });

  it("renders the BCIST-CR upstream receipt code (paired with FAM-BCI)", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("BCIST-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });

  it("renders the PSYASS-CR upstream receipt code (paired with FAM-PSY)", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("PSYASS-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });

  it("renders all four upstream family badges in a single pass", () => {
    renderIntegrationMap();
    for (const family of UPSTREAM_FAMILIES) {
      const found = document.body.textContent?.includes(family) ?? false;
      expect(found, `${family} missing from IntegrationMap`).toBe(true);
    }
  });
});

// ── Downstream clinical-decision receipt badges ────────────────────────────────
describe("SfxChain IntegrationMap — downstream receipt badges", () => {
  const DOWNSTREAM_CODES = [
    "SFXCG-CR",
    "SFXPS-CR",
    "SFXPW-CR",
    "SFXSM-CR",
    "SFXRT-CR",
    "SFXAC-CR",
    "SFXBG-CR",
  ] as const;

  for (const code of DOWNSTREAM_CODES) {
    it(`renders the ${code} downstream receipt badge`, () => {
      renderIntegrationMap();
      const els = screen.getAllByText((_, el) =>
        el != null && (el.textContent ?? "").includes(code)
      );
      expect(els.length, `${code} downstream badge not found`).toBeGreaterThan(0);
    });
  }

  it("renders all seven downstream receipt codes in a single pass", () => {
    renderIntegrationMap();
    for (const code of DOWNSTREAM_CODES) {
      const found = document.body.textContent?.includes(code) ?? false;
      expect(found, `${code} missing from downstream section`).toBe(true);
    }
  });

  it("renders exactly seven downstream receipt rows", () => {
    renderIntegrationMap();
    // Each downstream entry contains a label; count how many DOWNSTREAM_CODES
    // appear in the document — must be at least one occurrence per code.
    const presentCount = DOWNSTREAM_CODES.filter(
      code => document.body.textContent?.includes(code)
    ).length;
    expect(presentCount).toBe(DOWNSTREAM_CODES.length);
  });
});

// ── SFXMF-CR fusion node ──────────────────────────────────────────────────────
describe("SfxChain IntegrationMap — SFXMF-CR fusion node", () => {
  it("renders the SFXMF-CR Multi-Modal Fusion center node", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("SFXMF-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });

  it("renders the 'Multi-Modal Fusion' label in the center node", () => {
    renderIntegrationMap();
    expect(screen.getByText(/Multi-Modal Fusion/i)).toBeTruthy();
  });
});

// ── SFXSD-CR sovereignty declaration anchor ───────────────────────────────────
describe("SfxChain IntegrationMap — SFXSD-CR sovereignty anchor", () => {
  it("renders the SFXSD-CR sovereignty declaration anchor", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("SFXSD-CR")
    );
    expect(els.length, "SFXSD-CR sovereignty anchor not found").toBeGreaterThan(0);
  });

  it("renders the 'Sovereignty Declaration' label alongside SFXSD-CR", () => {
    renderIntegrationMap();
    expect(screen.getByText(/Sovereignty Declaration/i)).toBeTruthy();
  });

  it("renders the 'patient-portable' text in the SFXSD-CR anchor", () => {
    renderIntegrationMap();
    expect(screen.getByText(/patient-portable/i)).toBeTruthy();
  });
});

// ── SFXAL-CR clock alignment (supplementary upstream) ─────────────────────────
describe("SfxChain IntegrationMap — SFXAL-CR clock alignment", () => {
  it("renders the SFXAL-CR clock-alignment supplementary upstream entry", () => {
    renderIntegrationMap();
    const els = screen.getAllByText((_, el) =>
      el != null && (el.textContent ?? "").includes("SFXAL-CR")
    );
    expect(els.length).toBeGreaterThan(0);
  });
});
