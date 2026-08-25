/**
 * GovernanceFlowModal — mid-simulation close leak test
 *
 * What is being tested
 * ────────────────────
 * GovernanceFlowModal schedules up to 29 setTimeout calls (2 per stage × 14
 * stages + 1 final).  If the user closes the modal while the simulation is running the
 * cleanup effect fires, but a race between the timer callbacks and the unmount
 * could still cause "Can't perform a React state update on unmounted component"
 * warnings or silent uncaught exceptions.
 *
 * Tests confirm:
 *
 *  1. Modal is visible after mounting with open=true.
 *  2. "Run Simulation" button is present before the simulation starts.
 *  3. Clicking "Run Simulation" shows the "Simulating…" indicator.
 *  4. After 3 s of fake time the modal is still open (mid-run).
 *  5. Closing the modal mid-run (open → false) dismisses it immediately —
 *     the modal root is no longer in the DOM.
 *  6. After draining ALL remaining queued timers (full 15 s) no
 *     console.error is called — specifically no React
 *     "state update on unmounted component" warning fires.
 *  7. Re-opening and re-closing without starting a simulation produces no
 *     console.error calls either.
 *
 * framer-motion is mocked to plain pass-through wrappers (same pattern used
 * throughout this test suite) so AnimatePresence and motion.* work in jsdom.
 * vi.useFakeTimers() controls every setTimeout inside the component.
 */

import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { GovernanceFlowModal, ALL_STAGES } from "../GovernanceFlowModal";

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

// ── Test wrapper that holds open state ────────────────────────────────────────
function ModalHarness({ initialOpen = true }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <button data-testid="toggle-open" onClick={() => setOpen(true)}>
        Open
      </button>
      <GovernanceFlowModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

// ── Teardown ──────────────────────────────────────────────────────────────────
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Presentation pace holds each of the 14 stages for at least 3.2 seconds,
 * plus the 200 ms gap after each and the final settle.
 * Total: 14 × 3,200 + 2,800 + 200 = 47,800 ms (rounded up below).
 */
const TOTAL_SIM_MS = 50_000; // conservative upper bound

/** Time to advance before closing (mid-run — several stages still pending) */
const MID_RUN_MS = 3_000;

/** Extra drain buffer well beyond the full simulation */
const DRAIN_MS = 55_000;

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("GovernanceFlowModal — initial render", () => {
  it("renders the modal when open=true", () => {
    render(<ModalHarness />);
    expect(screen.getByText(/Governance Flow Simulator/i)).toBeTruthy();
  });

  it("renders the Run Simulation button before the simulation starts", () => {
    render(<ModalHarness />);
    expect(
      screen.getByRole("button", { name: /Run Simulation/i })
    ).toBeTruthy();
  });

  it("shows the installation run-of-show before starting", () => {
    render(<ModalHarness />);
    expect(screen.getByText(/Sovereign governance installation/i)).toBeTruthy();
    expect(screen.getByText(/Establish custody/i)).toBeTruthy();
    expect(screen.getByText(/Follow one event/i)).toBeTruthy();
    expect(screen.getByText(/Close the evidence loop/i)).toBeTruthy();
  });

  it("does not show the modal when open=false", () => {
    render(<ModalHarness initialOpen={false} />);
    expect(screen.queryByText(/Governance Flow Simulator/i)).toBeNull();
  });
});

describe("GovernanceFlowModal — simulation start", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("shows the 'Installing…' indicator after clicking Run Simulation", () => {
    render(<ModalHarness />);
    const runBtn = screen.getByRole("button", { name: /Run Simulation/i });
    act(() => {
      fireEvent.click(runBtn);
    });
    expect(screen.getByText(/Installing/i)).toBeTruthy();
  });

  it("shows live stage guidance for the active stage", () => {
    render(<ModalHarness />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
      vi.advanceTimersByTime(0);
    });
    expect(screen.getByText(/Current stage · step 1 of 14/i)).toBeTruthy();
    expect(screen.getByText(/Stage overview/i)).toBeTruthy();
    expect(screen.getByText(/Evidence on screen/i)).toBeTruthy();
    expect(screen.getByText(/We begin by establishing software custody/i)).toBeTruthy();
  });

  it("modal is still open after 3 s (mid-run, stages still pending)", () => {
    render(<ModalHarness />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });
    act(() => {
      vi.advanceTimersByTime(MID_RUN_MS);
    });
    // Modal root is still in DOM
    expect(screen.getByText(/Governance Flow Simulator/i)).toBeTruthy();
    // Install still running — "Installing…" indicator present
    expect(screen.getByText(/Installing/i)).toBeTruthy();
  });
});

describe("GovernanceFlowModal — mid-simulation close (timer leak check)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("dismisses immediately when X is clicked mid-run", () => {
    render(<ModalHarness />);

    // Start the simulation
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    // Advance to mid-run (3 s in, ~9 stages of 14 still pending)
    act(() => {
      vi.advanceTimersByTime(MID_RUN_MS);
    });

    // Close via the X button
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "" })); // X button (icon-only)
    });

    // Modal must be gone immediately
    expect(screen.queryByText(/Governance Flow Simulator/i)).toBeNull();
  });

  it("no console.error fires when remaining timers drain after mid-run close", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ModalHarness />);

    // Start the simulation
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    // Advance to mid-run
    act(() => {
      vi.advanceTimersByTime(MID_RUN_MS);
    });

    // Close the modal — triggers cleanup effect (timerRefs cleared)
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "" }));
    });

    // Drain ALL possible remaining timer callbacks well past total sim length
    act(() => {
      vi.advanceTimersByTime(DRAIN_MS);
    });

    // No React "state update on unmounted component" or any other console.error
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("no console.error fires when component is unmounted mid-run", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = render(<ModalHarness />);

    // Start the simulation
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    // Advance to mid-run
    act(() => {
      vi.advanceTimersByTime(MID_RUN_MS);
    });

    // Hard unmount (simulates navigation away)
    act(() => {
      unmount();
    });

    // Drain all queued timers — they should be inert / cleared
    act(() => {
      vi.advanceTimersByTime(DRAIN_MS);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("no console.error fires when simulation runs to completion normally", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ModalHarness />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    // Run the full simulation to completion
    act(() => {
      vi.advanceTimersByTime(TOTAL_SIM_MS + 500);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("no console.error fires when closed immediately after starting (very early close)", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ModalHarness />);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    // Close after just 100 ms — no stage has completed yet
    act(() => {
      vi.advanceTimersByTime(100);
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "" }));
    });

    act(() => {
      vi.advanceTimersByTime(DRAIN_MS);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("timers do not fire state updates after the modal closes mid-run", () => {
    // Re-open the modal AFTER closing mid-run.  If leaked timers from the
    // first run were still live they would call setStatuses / setRunning on
    // the first (now-closed) instance and trigger a console.error.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { rerender } = render(<ModalHarness />);

    // Start simulation on first open
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));
    });

    act(() => {
      vi.advanceTimersByTime(MID_RUN_MS);
    });

    // Close (open → false)
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "" }));
    });

    // Re-open
    act(() => {
      fireEvent.click(screen.getByTestId("toggle-open"));
    });

    // Drain — any leaked timers from first run would fire here
    act(() => {
      vi.advanceTimersByTime(DRAIN_MS);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });
});

// ─── Stage-count drift guard ──────────────────────────────────────────────────
// Prevents the "14 stages" copy from silently diverging from the actual array.
// If this fails after adding/removing a stage, update BOTH the array AND the copy.
describe("GovernanceFlowModal — stage count integrity", () => {
  it("STAGES array has exactly 14 entries (3 install + 11 governance chain)", () => {
    expect(ALL_STAGES).toHaveLength(14);
  });

  it("exactly 3 stages are phase 0 (install)", () => {
    const phase0 = ALL_STAGES.filter(s => s.phase === 0);
    expect(phase0).toHaveLength(3);
  });

  it("exactly 11 stages are phase 1 (governance chain)", () => {
    const phase1 = ALL_STAGES.filter(s => s.phase === 1);
    expect(phase1).toHaveLength(11);
  });

  it("every stage has a non-empty id, label, receipt, and family", () => {
    for (const stage of ALL_STAGES) {
      expect(stage.id.length, `stage ${stage.id}: missing id`).toBeGreaterThan(0);
      expect(stage.label.length, `stage ${stage.id}: missing label`).toBeGreaterThan(0);
      expect(stage.receipt.length, `stage ${stage.id}: missing receipt`).toBeGreaterThan(0);
      expect(stage.family.length, `stage ${stage.id}: missing family`).toBeGreaterThan(0);
    }
  });
});

describe("GovernanceFlowModal — open/close without simulation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("no console.error fires when modal is opened and closed without starting a simulation", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ModalHarness />);

    // Close without ever clicking Run Simulation
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "" }));
    });

    act(() => {
      vi.advanceTimersByTime(DRAIN_MS);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
