/**
 * WorkOrderDetail — load-error smoke tests
 *
 * What is being tested
 * ────────────────────
 * When the GET /api/crm/work-orders/:id endpoint returns a non-OK response
 * (simulated network failure):
 *
 *   1. The red error banner is rendered in the DOM.
 *   2. The banner contains the text "Failed to load work order".
 *   3. A RETRY button is present.
 *   4. No blank screen — the loading spinner is gone and the page has visible
 *      error content.
 *   5. Clicking RETRY fires a new fetch (the load function is re-invoked).
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";

// ── Mock wouter before importing the component ─────────────────────────────────

vi.mock("wouter", () => ({
  useParams: () => ({ id: "7" }),
  useLocation: () => ["/work-orders/7", vi.fn()],
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) =>
    React.createElement("a", { href, className }, children),
}));

import WorkOrderDetail from "../WorkOrderDetail";

// ── Fetch mock helpers ─────────────────────────────────────────────────────────

/** Both the work-order and communications endpoints fail. */
function mockFetchAllFail() {
  return vi.fn((_url: unknown) =>
    Promise.resolve({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Internal Server Error" }),
    }),
  );
}

/** Work-order endpoint fails; communications endpoint succeeds (empty list). */
function mockFetchWoFail() {
  return vi.fn((url: unknown) => {
    const u = String(url);
    if (u.includes("/communications")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    }
    return Promise.resolve({
      ok: false,
      status: 503,
      json: () => Promise.resolve({ error: "Service Unavailable" }),
    });
  });
}

// ── Setup / teardown ───────────────────────────────────────────────────────────

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("WorkOrderDetail — work order load failure", () => {
  beforeEach(() => {
    localStorage.setItem("gp_session_token", "work-order-test-session");
    vi.stubGlobal("fetch", mockFetchAllFail());
  });

  it("renders the red error banner after a failed fetch", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText(/failed to load work order/i)).toBeTruthy();
    });
  });

  it("error banner shows the server-returned error detail", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText(/internal server error/i)).toBeTruthy();
    });
  });

  it("renders a RETRY button", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();
    });
  });

  it("does NOT show the loading spinner after the error resolves", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.queryByText(/loading work order/i)).toBeNull();
    });
  });

  it("does NOT render the work order title or baseline banner", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      // The baseline banner text only renders on success
      expect(screen.queryByText(/baseline intact/i)).toBeNull();
    });
  });

  it("clicking RETRY invokes fetch again", async () => {
    const fetchMock = mockFetchAllFail();
    vi.stubGlobal("fetch", fetchMock);

    render(React.createElement(WorkOrderDetail));
    const callsBefore = await waitFor(() => {
      // At least the initial load attempted
      expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
      return fetchMock.mock.calls.length;
    });

    const retryBtn = await waitFor(() =>
      screen.getByRole("button", { name: /retry/i }),
    );
    fireEvent.click(retryBtn);

    await waitFor(() => {
      // A new fetch was triggered
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });
});

describe("WorkOrderDetail — work order load failure (error from server body)", () => {
  it("shows HTTP status text when error body has no .error field", async () => {
    localStorage.setItem("gp_session_token", "work-order-test-session");
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: unknown) =>
        Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({}), // no .error field
        }),
      ),
    );
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText(/http 404/i)).toBeTruthy();
    });
  });
});
