/**
 * Smoke tests — MeetingMinutesSection: no Work Order linked
 *
 * What is being tested
 * ────────────────────
 * When a meeting record has workOrderId === null (no Work Order linked):
 *
 *   1. The yellow warning banner is visible in the DOM.
 *   2. The "GENERATE MEETING MINUTES" button is present and carries the
 *      `disabled` attribute so it cannot be clicked.
 *   3. Clicking the disabled button does NOT transition state to "generating"
 *      or "error" — the component stays in the "idle" state.
 *   4. The warning text references linking a Work Order (not some other copy).
 *
 * When a meeting record DOES have a workOrderId:
 *
 *   5. The yellow warning banner is absent.
 *   6. The "GENERATE MEETING MINUTES" button is present and NOT disabled.
 *
 * framer-motion is NOT imported by MeetingMinutesSection so no mock is needed.
 * fetch is mocked via vi.fn() to prevent real network calls from the generate()
 * handler (even though the button is disabled, this keeps the suite hermetic).
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MeetingMinutesSection } from "../MeetingDetail";
import { setClerkAuthMode } from "@/lib/gp-auth";

// ── Minimal MeetingFull fixture ────────────────────────────────────────────────

type MinimalMeeting = {
  id: number;
  title: string;
  meetingType: string;
  heldAt: string;
  workOrderId?: number | null;
  workOrderTitle?: string | null;
  contactId?: number | null;
  dealId?: number | null;
  createdAt: string;
  updatedAt: string;
};

const BASE_MEETING: MinimalMeeting = {
  id: 42,
  title: "Quarterly Review",
  meetingType: "review",
  heldAt: "2026-07-31T10:00:00Z",
  workOrderId: null,
  workOrderTitle: null,
  contactId: null,
  dealId: null,
  createdAt: "2026-07-31T10:00:00Z",
  updatedAt: "2026-07-31T10:00:00Z",
};

// ── Setup / teardown ───────────────────────────────────────────────────────────

beforeEach(() => {
  // The component's useEffect fires a GET to /minutes-status on every mount.
  // Return a well-formed "no existing minutes" response so existingLoaded
  // resolves to true without triggering the existing-badge branch.
  // The generate() POST path is also covered: ok:false keeps tests hermetic.
  vi.stubGlobal(
    "fetch",
    vi.fn((input: unknown) => {
      const url = input instanceof URL ? input.toString() : String(input);
      if (url.includes("minutes-status")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ exists: false }),
        });
      }
      // Fallback for any other call (e.g. generate POST)
      return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  setClerkAuthMode(false);
});

beforeEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  localStorage.setItem("gp_session_token", "meeting-test-session");
});

// ── Helper ─────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function renderSection(overrides: Partial<MinimalMeeting> = {}) {
  const meeting = { ...BASE_MEETING, ...overrides } as any;
  return render(<MeetingMinutesSection meeting={meeting} />);
}

function getGenerateButton() {
  return screen.getByRole("button", { name: /generate meeting minutes/i });
}

// ── No Work Order linked ───────────────────────────────────────────────────────

describe("MeetingMinutesSection — no Work Order linked", () => {
  it("renders the yellow warning banner", () => {
    renderSection({ workOrderId: null });
    // The banner text is visible somewhere in the document
    const banner = screen.getByText(/must be linked to a work order/i);
    expect(banner).toBeTruthy();
  });

  it("warning banner mentions linking before minutes can be filed", () => {
    renderSection({ workOrderId: null });
    const banner = screen.getByText(/must be linked to a work order/i);
    expect((banner.textContent ?? "").toLowerCase()).toContain("work order");
  });

  it("the Generate button is present in the DOM", () => {
    renderSection({ workOrderId: null });
    expect(getGenerateButton()).toBeTruthy();
  });

  it("the Generate button has the disabled attribute", () => {
    renderSection({ workOrderId: null });
    const btn = getGenerateButton() as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it("clicking the disabled Generate button does NOT trigger a generate POST", () => {
    // The useEffect fires one GET to /minutes-status on mount — that is expected.
    // Clicking a disabled button must NOT fire a second call (the generate POST).
    renderSection({ workOrderId: null });
    const callsBefore = vi.mocked(fetch).mock.calls.length;
    const btn = getGenerateButton();
    fireEvent.click(btn);
    expect(vi.mocked(fetch).mock.calls.length).toBe(callsBefore);
  });

  it("clicking the disabled button does NOT show the generating spinner", () => {
    renderSection({ workOrderId: null });
    fireEvent.click(getGenerateButton());
    expect(screen.queryByText(/ai is drafting formal minutes/i)).toBeNull();
  });

  it("clicking the disabled button does NOT show an error message", () => {
    renderSection({ workOrderId: null });
    fireEvent.click(getGenerateButton());
    // Error state renders "Try again" link — must be absent
    expect(screen.queryByText(/try again/i)).toBeNull();
  });

  it("workOrderId set to undefined also shows the warning", () => {
    // Some callers may omit the field entirely
    renderSection({ workOrderId: undefined });
    expect(screen.getByText(/must be linked to a work order/i)).toBeTruthy();
    const btn = getGenerateButton() as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});

// ── Work Order IS linked ───────────────────────────────────────────────────────

describe("MeetingMinutesSection — Work Order linked", () => {
  it("does NOT render the yellow warning banner", () => {
    renderSection({ workOrderId: 99, workOrderTitle: "WO-2026-001" });
    expect(screen.queryByText(/must be linked to a work order/i)).toBeNull();
  });

  it("the Generate button is present", () => {
    renderSection({ workOrderId: 99 });
    expect(getGenerateButton()).toBeTruthy();
  });

  it("the Generate button is NOT disabled", async () => {
    // Button starts disabled while existingLoaded=false; wait for the
    // status fetch to resolve (existingLoaded→true) before asserting.
    renderSection({ workOrderId: 99 });
    await waitFor(() => {
      const btn = getGenerateButton() as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
  });
});
