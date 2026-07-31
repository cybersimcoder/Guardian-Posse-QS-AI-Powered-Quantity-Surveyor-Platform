/**
 * QuadradisicCompute — 768 px tablet layout smoke test
 *
 * Confirms that at a tablet viewport (768 × 1024) every key section of the
 * page is present in the DOM and the layout classes that prevent horizontal
 * overflow are correctly applied:
 *
 *  1. All four chip-selector cards (Pi/ARM, CUDA, ROCm, Gaudi).
 *  2. The QGXGF-CR cross-silicon fusion badge.
 *  3. The MPI-Parallel (QGXMP-CR) and Training-Bound (QGXTB-CR) panels.
 *  4. Compute-budget buttons are w-full so they span full width at tablet size.
 *  5. The outer container carries overflowX:hidden to prevent horizontal scroll.
 *  6. Budget-button path text uses flex-wrap so it wraps below the label.
 *  7. Fusion-flow dashes use hidden sm:flex so they collapse below 640 px.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

// Lucide icons — stub as functions returning null (no JSX in mock factory)
vi.mock("lucide-react", () => {
  const noop = () => null;
  return {
    Cpu: noop, Zap: noop, GitMerge: noop, CheckCircle2: noop,
    ChevronRight: noop, Lock: noop, Activity: noop, BarChart3: noop,
    Shield: noop, Layers: noop, Radio: noop, Network: noop,
    AlertTriangle: noop, Globe: noop, BatteryCharging: noop, Package: noop,
  };
});

import QuadradisicCompute from "../QuadradisicCompute";

describe("QuadradisicCompute — tablet layout (768 × 1024)", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth",  { value: 768,  writable: true, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 1024, writable: true, configurable: true });
  });

  // ── 1. Chip cards ──────────────────────────────────────────────────────────

  it("renders all four silicon chip-selector cards", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getByText(/Raspberry Pi \/ ARM Cortex-A/)).toBeTruthy();
    expect(screen.getByText(/NVIDIA H100 \/ A100/)).toBeTruthy();
    expect(screen.getByText(/AMD MI300X \/ RX 7900/)).toBeTruthy();
    expect(screen.getByText(/Intel Gaudi 3 \/ Gaudi 2/)).toBeTruthy();
  });

  it("chip grid uses sm:grid-cols-2 for 2-column tablet layout", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const grid = container.querySelector(
      ".grid.grid-cols-1.sm\\:grid-cols-2.lg\\:grid-cols-4",
    );
    expect(grid).not.toBeNull();
  });

  // ── 2. QGXGF-CR fusion flow ────────────────────────────────────────────────

  it("renders the QGXGF-CR cross-silicon fusion badge", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText("QGXGF-CR · Cross-Silicon Fusion").length).toBeGreaterThanOrEqual(1);
  });

  it("renders the cross-silicon fusion section heading", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText(/Cross-Silicon Governance Fusion — QGXGF-CR/).length).toBeGreaterThanOrEqual(1);
  });

  it("fusion-flow dash decorators use hidden sm:flex (collapse below 640 px, show at 768 px)", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const dashWrappers = container.querySelectorAll(".hidden.sm\\:flex");
    expect(dashWrappers.length).toBeGreaterThanOrEqual(2);
  });

  // ── 3. MPI + Training panels ───────────────────────────────────────────────

  it("renders the QGXMP-CR MPI-Parallel panel", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText(/QGXMP-CR — MPI-Parallel Governance/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/MPI_Allreduce/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders the QGXTB-CR Training-Bound panel", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText(/QGXTB-CR — Training-Bound Attestation/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Epoch 1/).length).toBeGreaterThanOrEqual(1);
  });

  it("MPI + Training panels grid stacks to 1 column at tablet (grid-cols-1 lg:grid-cols-2)", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const panelGrid = container.querySelector(".grid.grid-cols-1.lg\\:grid-cols-2");
    expect(panelGrid).not.toBeNull();
  });

  // ── 4. Compute budget selector ─────────────────────────────────────────────

  it("renders five compute-budget buttons with w-full class", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const budgetButtons = Array.from(container.querySelectorAll("button.w-full"));
    expect(budgetButtons.length).toBeGreaterThanOrEqual(5);
  });

  it("all five budget labels are present", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText(/Ultra-edge.*< 5 W/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Edge server.*< 25 W/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Workstation GPU/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/HPC node/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/HPC cluster/).length).toBeGreaterThanOrEqual(1);
  });

  it("budget button inner wrapper uses flex-wrap so path text drops below label on narrow screens", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const wrapper = container.querySelector(".flex.flex-wrap.items-center.gap-x-3");
    expect(wrapper).not.toBeNull();
  });

  // ── 5. Overflow guard ──────────────────────────────────────────────────────

  it("outer container has overflowX:hidden to suppress horizontal scroll", () => {
    const { container } = render(React.createElement(QuadradisicCompute));
    const outer = container.firstElementChild as HTMLElement;
    expect(outer?.style?.overflowX).toBe("hidden");
  });

  // ── 6. Invention strip and use-case matrix ─────────────────────────────────

  it("renders the 10-invention patent chain strip", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText("QGXAR-CR").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("QGXSD-CR").length).toBeGreaterThanOrEqual(1);
  });

  it("renders all four vertical use-case matrix entries", () => {
    render(React.createElement(QuadradisicCompute));
    expect(screen.getAllByText(/Nuclear D&D Sensor Mesh/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/CMMC L2 Edge Posture/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Grid SCADA Mesh/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Maritime AIS/).length).toBeGreaterThanOrEqual(1);
  });
});
