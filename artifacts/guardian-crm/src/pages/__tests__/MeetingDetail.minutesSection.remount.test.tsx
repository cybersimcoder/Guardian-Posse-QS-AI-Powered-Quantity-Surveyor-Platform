/**
 * Remount regression tests — MeetingMinutesSection
 *
 * What is being tested
 * ────────────────────
 * The component fetches /api/crm/meetings/:id/minutes-status inside a
 * useEffect that depends on `meeting.id`.  When React unmounts the
 * component (e.g. SPA route navigates away) and then remounts it on the
 * way back, the effect must fire again so the "Minutes already on record"
 * badge reappears correctly.
 *
 * Tests
 * ──────
 * 1. After initial mount with existing minutes, the ON RECORD badge is
 *    visible and the button reads "REGENERATE MEETING MINUTES".
 * 2. After unmount → remount the badge reappears (useEffect re-fires).
 * 3. After unmount → remount with a DIFFERENT meeting id the badge still
 *    appears (dep array change path).
 * 4. While the status fetch is still in-flight the button stays disabled.
 * 5. When the status endpoint returns exists:false the badge is absent and
 *    the button reads "GENERATE MEETING MINUTES".
 * 6. A cancelled fetch (cleanup) does not cause a state-update-on-unmounted
 *    component warning.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  render,
  screen,
  cleanup,
  waitFor,
  act,
} from "@testing-library/react";
import { MeetingMinutesSection } from "../MeetingDetail";
import { setClerkAuthMode } from "@/lib/gp-auth";

// ── Minimal fixture ────────────────────────────────────────────────────────────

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
  id: 77,
  title: "Quarterly Sync",
  meetingType: "review",
  heldAt: "2026-07-31T14:00:00Z",
  workOrderId: 5,
  workOrderTitle: "WO-2026-005",
  contactId: null,
  dealId: null,
  createdAt: "2026-07-31T14:00:00Z",
  updatedAt: "2026-07-31T14:00:00Z",
};

const EXISTING_COMM = {
  id: 201,
  referenceNumber: "COMM-2026-0201",
  subject: "Q3 Quarterly Sync — Formal Minutes",
};

// ── Fetch mock helpers ─────────────────────────────────────────────────────────

/** Returns a fetch mock that answers the minutes-status call with `exists:true`. */
function mockFetchWithExisting(
  comm = EXISTING_COMM,
): ReturnType<typeof vi.fn> {
  return vi.fn((_url: unknown) => {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ exists: true, comm }),
    });
  });
}

/** Returns a fetch mock that answers the minutes-status call with `exists:false`. */
function mockFetchNoExisting(): ReturnType<typeof vi.fn> {
  return vi.fn((_url: unknown) => {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ exists: false }),
    });
  });
}

/** Returns a fetch mock that never resolves (in-flight simulation). */
function mockFetchPending(): ReturnType<typeof vi.fn> {
  return vi.fn((_url: unknown) => new Promise(() => { /* never resolves */ }));
}

// ── Setup / teardown ───────────────────────────────────────────────────────────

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

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("MeetingMinutesSection — badge on initial mount with existing minutes", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetchWithExisting());
  });

  it("shows the ON RECORD badge after the status fetch resolves", async () => {
    renderSection();
    // Both the header badge ("ON RECORD") and the detail badge
    // ("Minutes already on record") contain this pattern — use getAllByText.
    await waitFor(() => {
      const matches = screen.getAllByText(/on record/i);
      expect(matches.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows 'Minutes already on record' detail badge", async () => {
    renderSection();
    await waitFor(() => {
      expect(screen.getByText(/minutes already on record/i)).toBeTruthy();
    });
  });

  it("displays the subject from the existing comm record", async () => {
    renderSection();
    await waitFor(() => {
      expect(screen.getByText(EXISTING_COMM.subject)).toBeTruthy();
    });
  });

  it("displays the reference number from the existing comm record", async () => {
    renderSection();
    await waitFor(() => {
      expect(screen.getByText(new RegExp(EXISTING_COMM.referenceNumber))).toBeTruthy();
    });
  });

  it("shows REGENERATE MEETING MINUTES button (not GENERATE)", async () => {
    renderSection();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /regenerate meeting minutes/i }),
      ).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /^generate meeting minutes$/i })).toBeNull();
  });

  it("the REGENERATE button is NOT disabled", async () => {
    renderSection();
    await waitFor(() => {
      const btn = screen.getByRole("button", {
        name: /regenerate meeting minutes/i,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
  });
});

describe("MeetingMinutesSection — badge reappears after unmount → remount (SPA navigation)", () => {
  it("badge is visible on second mount, confirming useEffect re-fires", async () => {
    vi.stubGlobal("fetch", mockFetchWithExisting());

    // ── First mount (simulate initial visit) ──────────────────────────────
    const { unmount } = renderSection();
    await waitFor(() => {
      expect(screen.getByText(/minutes already on record/i)).toBeTruthy();
    });

    // ── Unmount (simulate navigating away to /meetings list) ──────────────
    act(() => unmount());

    // ── Second mount (simulate navigating back to the meeting detail page) ─
    renderSection();
    await waitFor(() => {
      expect(screen.getByText(/minutes already on record/i)).toBeTruthy();
    });
  });

  it("REGENERATE button label is present after remount, not GENERATE", async () => {
    vi.stubGlobal("fetch", mockFetchWithExisting());

    const { unmount } = renderSection();
    await waitFor(() =>
      screen.getByRole("button", { name: /regenerate meeting minutes/i }),
    );

    act(() => unmount());

    renderSection();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /regenerate meeting minutes/i }),
      ).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: /^generate meeting minutes$/i })).toBeNull();
  });

  it("badge reappears when remounting with a different meeting id (dep array change)", async () => {
    const fetchMock = mockFetchWithExisting();
    vi.stubGlobal("fetch", fetchMock);

    // First mount with meeting id 77
    const { unmount } = renderSection({ id: 77 });
    await waitFor(() =>
      screen.getByText(/minutes already on record/i),
    );

    act(() => unmount());

    // Remount with a different meeting id (id: 88) — same fetch mock for simplicity
    renderSection({ id: 88 });
    await waitFor(() => {
      expect(screen.getByText(/minutes already on record/i)).toBeTruthy();
    });

    // Fetch should have been called twice (once per mount)
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("MeetingMinutesSection — no existing minutes (clean state)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetchNoExisting());
  });

  it("does NOT show the ON RECORD badge", async () => {
    renderSection();
    await waitFor(() => {
      // Wait for existingLoaded to become true (button enabled)
      const btn = screen.getByRole("button", {
        name: /generate meeting minutes/i,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
    expect(screen.queryByText(/on record/i)).toBeNull();
    expect(screen.queryByText(/minutes already on record/i)).toBeNull();
  });

  it("shows GENERATE MEETING MINUTES (not REGENERATE)", async () => {
    renderSection();
    await waitFor(() => {
      const btn = screen.getByRole("button", {
        name: /generate meeting minutes/i,
      }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
    expect(
      screen.queryByRole("button", { name: /regenerate meeting minutes/i }),
    ).toBeNull();
  });
});

describe("MeetingMinutesSection — in-flight status fetch", () => {
  it("button is disabled while the status fetch is still pending", () => {
    vi.stubGlobal("fetch", mockFetchPending());
    renderSection();
    // existingLoaded is false → button disabled regardless of workOrderId
    const btn = screen.getByRole("button", {
      name: /generate meeting minutes/i,
    }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});

describe("MeetingMinutesSection — cleanup / cancellation", () => {
  it("unmounting during an in-flight fetch does not throw or warn", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", mockFetchPending());

    const { unmount } = renderSection();
    // Unmount immediately — the fetch is still pending; cleanup sets cancelled=true
    act(() => unmount());

    // Give microtask queue a tick; no state updates should fire on unmounted
    await Promise.resolve();
    expect(consoleSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("unmounted"),
    );
    consoleSpy.mockRestore();
  });
});
