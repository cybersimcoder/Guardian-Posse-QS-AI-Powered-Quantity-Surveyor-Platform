/**
 * Unit tests for the AlertChain component in SfxChain.tsx.
 *
 * What is being tested
 * ────────────────────
 * AlertChain drives four receipt steps using three setTimeout calls:
 *   800 ms  → state "alerting"  (SFXSM-CR becomes active)
 *   1600 ms → state "delivered" (SFXRT-CR becomes active; ACK button appears)
 *   9600 ms → state "escalated" (ESCALATION-CHAIN-CR issued if no ACK)
 *
 * Steps (label → active states):
 *   SFXPS-CR  → predicting / alerting / delivered / acked / escalated
 *   SFXSM-CR  → alerting / delivered / acked / escalated
 *   SFXRT-CR  → delivered / acked / escalated
 *   SFXAC-CR  → acked / escalated
 *
 * Tests confirm:
 *   1. Idle render — trigger button present, no step badges yet.
 *   2. After trigger — steps appear immediately in "predicting" state;
 *      SFXPS-CR, SFXSM-CR, SFXRT-CR, SFXAC-CR labels all in DOM;
 *      ACK button NOT yet visible; step-4 shows "Awaiting acknowledgement…".
 *   3. At 800 ms — state advances to "alerting"; SFXSM-CR step description
 *      "Alert message sent + receipt" remains visible; step-4 still awaiting.
 *   4. At 1600 ms — state advances to "delivered"; ACK button appears;
 *      SFXRT-CR description "Monitoring continuity confirmed" visible;
 *      step-4 still "Awaiting acknowledgement…".
 *   5. ACK path — clicking ACK issues SFXAC-CR; "SFXAC-CR sealed" panel
 *      appears; response latency text visible; step-4 desc shows
 *      "Acknowledged —" with "ms response".
 *   6. Escalation path — without ACK, advancing to 9600 ms fires
 *      ESCALATION-CHAIN-CR; escalation panel visible; step-4 desc shows
 *      "ESCALATION-CHAIN-CR issued".
 *   7. Reset — "reset demo" resets to idle; trigger button re-appears.
 *
 * framer-motion is mocked to plain pass-through wrappers (same pattern used
 * in SfxChain.fusiondemo.test.tsx). vi.useFakeTimers() controls all
 * setTimeout-driven state transitions.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { AlertChain } from "../SfxChain";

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

// ── Helpers ────────────────────────────────────────────────────────────────────
function renderChain() {
  return render(<AlertChain />);
}

function triggerChain() {
  const btn = screen.getByRole("button", { name: /Trigger stenosis alert chain/i });
  fireEvent.click(btn);
}

function advanceTo(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

// ── 1. Idle render ─────────────────────────────────────────────────────────────
describe("AlertChain — idle render", () => {
  it("renders the trigger button in idle state", () => {
    renderChain();
    expect(screen.getByRole("button", { name: /Trigger stenosis alert chain/i })).toBeTruthy();
  });

  it("does not show step badges before triggering", () => {
    renderChain();
    expect(screen.queryByText("SFXPS-CR")).toBeNull();
    expect(screen.queryByText("SFXSM-CR")).toBeNull();
    expect(screen.queryByText("SFXRT-CR")).toBeNull();
    expect(screen.queryByText("SFXAC-CR")).toBeNull();
  });

  it("does not show the ACK button in idle state", () => {
    renderChain();
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });

  it("does not show any escalation panel in idle state", () => {
    renderChain();
    expect(screen.queryByText(/ESCALATION-CHAIN-CR issued/i)).toBeNull();
  });
});

// ── 2. Predicting state (immediately after trigger, before any timer fires) ────
describe("AlertChain — predicting state (0 ms)", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("shows all four step labels after trigger", () => {
    renderChain();
    triggerChain();
    expect(screen.getByText("SFXPS-CR")).toBeTruthy();
    expect(screen.getByText("SFXSM-CR")).toBeTruthy();
    expect(screen.getByText("SFXRT-CR")).toBeTruthy();
    expect(screen.getByText("SFXAC-CR")).toBeTruthy();
  });

  it("shows step-4 description as 'Awaiting acknowledgement' immediately after trigger", () => {
    renderChain();
    triggerChain();
    expect(screen.getByText(/Awaiting acknowledgement/i)).toBeTruthy();
  });

  it("does NOT show the ACK button immediately after trigger (delivered not yet reached)", () => {
    renderChain();
    triggerChain();
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });

  it("shows 'reset demo' link after trigger", () => {
    renderChain();
    triggerChain();
    expect(screen.getByText(/reset demo/i)).toBeTruthy();
  });

  it("SFXPS-CR step description 'Stenosis prediction sealed' is visible", () => {
    renderChain();
    triggerChain();
    expect(screen.getByText(/Stenosis prediction sealed/i)).toBeTruthy();
  });
});

// ── 3. Alerting state (800 ms) ─────────────────────────────────────────────────
describe("AlertChain — alerting state (800 ms)", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("SFXSM-CR step description 'Alert message sent + receipt' is visible at 800 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(800);
    expect(screen.getByText(/Alert message sent \+ receipt/i)).toBeTruthy();
  });

  it("step-4 still shows 'Awaiting acknowledgement' at 800 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(800);
    expect(screen.getByText(/Awaiting acknowledgement/i)).toBeTruthy();
  });

  it("ACK button still absent at 800 ms (delivered not yet reached)", () => {
    renderChain();
    triggerChain();
    advanceTo(800);
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });

  it("no ESCALATION-CHAIN-CR text at 800 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(800);
    expect(screen.queryByText(/ESCALATION-CHAIN-CR issued/i)).toBeNull();
  });
});

// ── 4. Delivered state (1600 ms) — ACK button appears ─────────────────────────
describe("AlertChain — delivered state (1600 ms)", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("ACK button appears at 1600 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    expect(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i })).toBeTruthy();
  });

  it("SFXRT-CR step description 'Monitoring continuity confirmed' is visible at 1600 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    expect(screen.getByText(/Monitoring continuity confirmed/i)).toBeTruthy();
  });

  it("step-4 still shows 'Awaiting acknowledgement' at 1600 ms (not yet acked)", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    expect(screen.getByText(/Awaiting acknowledgement/i)).toBeTruthy();
  });

  it("no escalation panel at 1600 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    expect(screen.queryByText(/ESCALATION-CHAIN-CR issued/i)).toBeNull();
  });

  it("all four step labels still present at 1600 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    expect(screen.getByText("SFXPS-CR")).toBeTruthy();
    expect(screen.getByText("SFXSM-CR")).toBeTruthy();
    expect(screen.getByText("SFXRT-CR")).toBeTruthy();
    expect(screen.getByText("SFXAC-CR")).toBeTruthy();
  });
});

// ── 5. ACK path ────────────────────────────────────────────────────────────────
describe("AlertChain — ACK path (SFXAC-CR)", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("clicking ACK shows 'SFXAC-CR sealed — closure complete' panel", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    expect(screen.getByText(/SFXAC-CR sealed — closure complete/i)).toBeTruthy();
  });

  it("clicking ACK shows 'Response latency' text with milliseconds", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    expect(screen.getByText(/Response latency/i)).toBeTruthy();
    // "Response latency Xms" appears in the acked panel — use getAllByText since
    // "ms" also appears in other elements (e.g. step-4 desc "ms response")
    expect(screen.getAllByText(/ms/i).length).toBeGreaterThan(0);
  });

  it("step-4 desc shows 'Acknowledged —' and 'ms response' after ACK", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    // The desc for SFXAC step becomes "Acknowledged — {ackMs}ms response"
    expect(screen.getByText(/Acknowledged —/i)).toBeTruthy();
    expect(screen.getByText(/ms response/i)).toBeTruthy();
  });

  it("no ESCALATION-CHAIN-CR panel appears after ACK", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    expect(screen.queryByText(/ESCALATION-CHAIN-CR issued/i)).toBeNull();
  });

  it("full chain summary appears after ACK", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    // The acked panel includes the chain summary text
    expect(screen.getByText(/SFXPS-CR → SFXSM-CR → SFXRT-CR → SFXAC-CR all sealed/i)).toBeTruthy();
  });

  it("ACK button disappears after clicking (state leaves 'delivered')", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    fireEvent.click(screen.getByRole("button", { name: /Acknowledge alert \(issue SFXAC-CR\)/i }));
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });
});

// ── 6. Auto-escalation path (9600 ms, no ACK) ─────────────────────────────────
describe("AlertChain — escalation path (9600 ms, no ACK)", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("ESCALATION-CHAIN-CR panel appears after 9600 ms without ACK", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    // The text appears in both the step-4 desc AND the escalation panel header;
    // use getAllByText — at least two occurrences confirms both are rendered.
    const matches = screen.getAllByText(/ESCALATION-CHAIN-CR issued/i);
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  it("step-4 desc shows 'ESCALATION-CHAIN-CR issued' at 9600 ms", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    // step-4 desc is set to "ESCALATION-CHAIN-CR issued" when escalated
    const allMatches = screen.getAllByText(/ESCALATION-CHAIN-CR issued/i);
    expect(allMatches.length).toBeGreaterThanOrEqual(1);
  });

  it("escalation panel shows 'Alert unacknowledged beyond timeout threshold' text", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    expect(screen.getByText(/Alert unacknowledged beyond timeout threshold/i)).toBeTruthy();
  });

  it("no ACK button visible after escalation", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });

  it("all four step labels still present after escalation", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    expect(screen.getByText("SFXPS-CR")).toBeTruthy();
    expect(screen.getByText("SFXSM-CR")).toBeTruthy();
    expect(screen.getByText("SFXRT-CR")).toBeTruthy();
    expect(screen.getByText("SFXAC-CR")).toBeTruthy();
  });

  it("'original delivery and escalation are both attested' message appears", () => {
    renderChain();
    triggerChain();
    advanceTo(9600);
    expect(screen.getByText(/original delivery and escalation are both attested/i)).toBeTruthy();
  });

  it("escalation does NOT fire before 9600 ms (still pending at 9599 ms)", () => {
    renderChain();
    triggerChain();
    advanceTo(9599);
    expect(screen.queryByText(/ESCALATION-CHAIN-CR issued/i)).toBeNull();
  });
});

// ── 7. Reset ───────────────────────────────────────────────────────────────────
describe("AlertChain — reset", () => {
  beforeEach(() => { vi.useFakeTimers(); });

  it("clicking 'reset demo' shows the trigger button again", () => {
    renderChain();
    triggerChain();
    act(() => { vi.advanceTimersByTime(0); });
    fireEvent.click(screen.getByText(/reset demo/i));
    expect(screen.getByRole("button", { name: /Trigger stenosis alert chain/i })).toBeTruthy();
  });

  it("clicking 'reset demo' removes step badges", () => {
    renderChain();
    triggerChain();
    act(() => { vi.advanceTimersByTime(0); });
    fireEvent.click(screen.getByText(/reset demo/i));
    expect(screen.queryByText("SFXPS-CR")).toBeNull();
    expect(screen.queryByText("SFXSM-CR")).toBeNull();
    expect(screen.queryByText("SFXRT-CR")).toBeNull();
    expect(screen.queryByText("SFXAC-CR")).toBeNull();
  });

  it("re-triggering after reset restarts the chain correctly", () => {
    renderChain();
    triggerChain();
    advanceTo(1600);
    // ACK button visible
    expect(screen.getByRole("button", { name: /Acknowledge alert/i })).toBeTruthy();

    // Reset
    fireEvent.click(screen.getByText(/reset demo/i));
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();

    // Re-trigger
    triggerChain();
    // Steps should be back
    expect(screen.getByText("SFXPS-CR")).toBeTruthy();
    // ACK not visible yet at 0 ms
    expect(screen.queryByRole("button", { name: /Acknowledge alert/i })).toBeNull();
  });
});
