/**
 * WorkOrderDetail — communications load-error smoke tests
 *
 * What is being tested
 * ────────────────────
 * When the work order loads successfully but the subsequent GET to
 * /api/crm/work-orders/:id/communications returns a non-OK response:
 *
 *   1. The inline communications error message appears ("Could not load
 *      communications").
 *   2. The error message includes the HTTP status detail.
 *   3. The work order title and baseline banner still render (the page is
 *      NOT blank — only the comms section shows an error).
 *   4. The error does NOT cause the full-page load-error banner to render.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";

// ── Mock wouter before importing the component ─────────────────────────────────

vi.mock("wouter", () => ({
  useParams: () => ({ id: "12" }),
  useLocation: () => ["/work-orders/12", vi.fn()],
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) =>
    React.createElement("a", { href, className }, children),
}));

import WorkOrderDetail from "../WorkOrderDetail";

// ── Fixtures ───────────────────────────────────────────────────────────────────

const WORK_ORDER = {
  id: 12,
  contactId: 3,
  title: "Install Firewall Cluster",
  description: "Deploy and configure HA firewall pair.",
  type: "installation",
  priority: "high",
  status: "in_progress",
  assignee: "Alice",
  estimatedHours: 40,
  actualHours: null,
  dueDate: null,
  baselineHash: "sha256:aabbccddeeff",
  currentHash: "sha256:aabbccddeeff",
  changeOrderCount: 0,
  crtaReceiptHash: "sha256:112233",
  contactName: "Bob Smith",
  contactCompany: "Acme Corp",
  dealTitle: null,
  changeOrders: [],
  createdAt: "2026-07-01T10:00:00Z",
  updatedAt: "2026-07-15T12:00:00Z",
};

// ── Fetch mock ─────────────────────────────────────────────────────────────────

/**
 * Work-order endpoint succeeds; communications endpoint fails with 502.
 */
function mockFetchCommsFail() {
  return vi.fn((url: unknown) => {
    const u = String(url);
    if (u.includes("/communications")) {
      return Promise.resolve({
        ok: false,
        status: 502,
        json: () => Promise.resolve({ error: "Bad Gateway" }),
      });
    }
    // Work-order detail — success
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(WORK_ORDER),
    });
  });
}

// ── Setup / teardown ───────────────────────────────────────────────────────────

beforeEach(() => {
  localStorage.setItem("gp_session_token", "work-order-test-session");
  vi.stubGlobal("fetch", mockFetchCommsFail());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("WorkOrderDetail — communications load failure", () => {
  it("renders the inline comms error message", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText(/could not load communications/i)).toBeTruthy();
    });
  });

  it("comms error message includes the HTTP status detail", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      // The error text set in loadComms catches the thrown Error message
      const errEl = screen.getByText(/could not load communications/i);
      expect(errEl.textContent).toMatch(/http 502/i);
    });
  });

  it("work order title still renders (page is NOT blank)", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText("Install Firewall Cluster")).toBeTruthy();
    });
  });

  it("baseline integrity banner still renders", async () => {
    render(React.createElement(WorkOrderDetail));
    await waitFor(() => {
      expect(screen.getByText(/baseline intact/i)).toBeTruthy();
    });
  });

  it("full-page load-error banner does NOT appear", async () => {
    render(React.createElement(WorkOrderDetail));
    // Wait for loading to finish
    await waitFor(() => {
      expect(screen.queryByText(/loading work order/i)).toBeNull();
    });
    // The full-page error path includes a RETRY button — must be absent
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
  });
});
