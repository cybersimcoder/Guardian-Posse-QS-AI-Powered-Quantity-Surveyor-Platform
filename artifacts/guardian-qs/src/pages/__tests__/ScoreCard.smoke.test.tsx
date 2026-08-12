/**
 * Smoke test — Guardian QS ScoreCard page
 *
 * Tests the demo mode (no network) and verifies that
 * Print / Save as PDF triggers openPrintReport.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// Module-level mock reference captured before lazy import
const mockOpenPrintReport = vi.fn();

// Paths are resolved relative to THIS file (src/pages/__tests__/)
// print-report.ts lives at src/lib/print-report.ts → ../../lib/print-report
vi.mock("../../lib/print-report", () => ({
  openPrintReport: mockOpenPrintReport,
}));

vi.mock("wouter", () => ({
  useParams: () => ({ token: "demo" }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false, isError: false }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

let ScoreCard: React.ComponentType;
async function getComponent() {
  if (!ScoreCard) {
    const mod = await import("../ScoreCard");
    ScoreCard = mod.default;
  }
  return ScoreCard;
}

describe("ScoreCard — demo mode", () => {
  it("renders the Guardian Posse posture header", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Guardian Posse/i);
    expect(body).toMatch(/Compliance Posture/i);
  });

  it("shows the demo-data warning badge", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByText(/Demo data/i)).toBeTruthy();
  });

  it("renders all five compliance framework gauges", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/CMMC L2/i);
    expect(body).toMatch(/FedRAMP/i);
    expect(body).toMatch(/NIST AI RMF/i);
    expect(body).toMatch(/CISA CPG/i);
    expect(body).toMatch(/IEC 62443/i);
  });

  it("renders the Print / Save as PDF button and calls openPrintReport on click", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const btn = screen.getByRole("button", { name: /Print \/ Save as PDF/i });
    expect(btn).toBeTruthy();
    fireEvent.click(btn);
    expect(mockOpenPrintReport).toHaveBeenCalledOnce();
  });

  it("does not render a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
    expect(document.querySelector(".vite-error-overlay")).toBeNull();
  });
});
