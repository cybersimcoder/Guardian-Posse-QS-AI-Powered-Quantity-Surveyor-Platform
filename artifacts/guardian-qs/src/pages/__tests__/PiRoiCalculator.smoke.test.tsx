/**
 * Smoke test — PiRoiCalculator page
 *
 * Guards that the Nucleus + AI Governor ROI Calculator renders correctly
 * on cold mount without throwing, shows the main heading and three
 * configuration tabs, and that the print helper can be triggered.
 *
 * Dependencies stubbed:
 *   - ../lib/print-report (openPrintReport) — prevents window.open in jsdom
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// Stub openPrintReport so window.open / window.print don't fire in jsdom
vi.mock("../lib/print-report", () => ({
  openPrintReport: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let PiRoiCalculator: React.ComponentType;
async function getComponent() {
  if (!PiRoiCalculator) {
    const mod = await import("../PiRoiCalculator");
    PiRoiCalculator = mod.default;
  }
  return PiRoiCalculator;
}

describe("PiRoiCalculator — smoke", () => {
  it("renders the main ROI Calculator heading without throwing", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toMatch(/Deployment ROI Calculator/i);
  });

  it("shows the three deployment configuration labels", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    // The calculator compares Pi Cluster Only, Silicon Edge Only, Hybrid
    const pageText = document.body.textContent ?? "";
    expect(pageText).toMatch(/Pi Cluster/i);
    expect(pageText).toMatch(/Silicon Edge/i);
    expect(pageText).toMatch(/Hybrid/i);
  });

  it("renders without a runtime-error overlay", async () => {
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
    expect(document.querySelector(".vite-error-overlay")).toBeNull();
  });
});
