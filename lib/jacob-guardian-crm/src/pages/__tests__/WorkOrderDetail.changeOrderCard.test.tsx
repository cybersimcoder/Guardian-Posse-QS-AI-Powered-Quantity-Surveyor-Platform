/**
 * ChangeOrderCard — action-error smoke tests
 *
 * What is being tested
 * ────────────────────
 * When a PATCH call to approve, reject, or implement a change order
 * returns a non-OK response, ChangeOrderCard must render the inline
 * error text rather than leaving the card in a blank or silent state.
 *
 *   1. A failed "approve" action shows the inline error message.
 *   2. A failed "reject" action shows the inline error message.
 *   3. A failed "implement" action shows the inline error message.
 *   4. The error message includes the server-returned text when present.
 *   5. The error message falls back to "HTTP <status>" when no body .error.
 *   6. After an error, the action buttons are still enabled (loading cleared).
 *   7. onAction callback is NOT called when the action fails.
 */

import React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { ChangeOrderCard } from "../WorkOrderDetail";

// ── Fixtures ───────────────────────────────────────────────────────────────────

type CO = {
  id: number;
  workOrderId: number;
  sequenceNumber: number;
  changeType: string;
  title: string;
  description: string;
  justification?: string | null;
  impactAssessment?: string | null;
  previousBaseline?: Record<string, unknown> | null;
  newBaseline?: Record<string, unknown> | null;
  status: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  implementedAt?: string | null;
  prevReceiptHash?: string | null;
  crtaReceiptHash?: string | null;
  govCoSig?: string | null;
  chainPosition: number;
  createdAt: string;
};

const PROPOSED_CO: CO = {
  id: 55,
  workOrderId: 7,
  sequenceNumber: 1,
  changeType: "scope",
  title: "Expand firewall ruleset",
  description: "Add 12 new deny rules for east-west traffic.",
  justification: null,
  impactAssessment: null,
  previousBaseline: null,
  newBaseline: null,
  status: "proposed",
  approvedBy: null,
  approvedAt: null,
  implementedAt: null,
  prevReceiptHash: null,
  crtaReceiptHash: null,
  govCoSig: null,
  chainPosition: 1,
  createdAt: "2026-07-20T09:00:00Z",
};

const APPROVED_CO: CO = {
  ...PROPOSED_CO,
  id: 56,
  sequenceNumber: 2,
  status: "approved",
  approvedBy: "Guardian Posse",
  approvedAt: "2026-07-21T10:00:00Z",
  chainPosition: 2,
};

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Returns a fetch mock that always responds with a non-OK result. */
function mockFetchFail(status = 500, errorMsg?: string) {
  return vi.fn((_url: unknown) =>
    Promise.resolve({
      ok: false,
      status,
      json: () =>
        Promise.resolve(errorMsg ? { error: errorMsg } : {}),
    }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  localStorage.setItem("gp_session_token", "change-order-test-session");
});

// ── Approve action failure ─────────────────────────────────────────────────────

describe("ChangeOrderCard — approve action failure", () => {
  it("shows the inline error message after a failed approve PATCH", async () => {
    vi.stubGlobal("fetch", mockFetchFail(500, "Approval chain locked"));
    const onAction = vi.fn();
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction } as any));

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => {
      expect(screen.getByText(/approval chain locked/i)).toBeTruthy();
    });
  });

  it("does NOT call onAction when approve fails", async () => {
    vi.stubGlobal("fetch", mockFetchFail(500, "Locked"));
    const onAction = vi.fn();
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction } as any));

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => {
      expect(screen.getByText(/locked/i)).toBeTruthy();
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("approve button is re-enabled after the failed action", async () => {
    vi.stubGlobal("fetch", mockFetchFail(500, "Error A"));
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => {
      const btn = screen.getByRole("button", { name: /approve/i }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
  });

  it("falls back to HTTP status text when server body has no .error field", async () => {
    vi.stubGlobal("fetch", mockFetchFail(422)); // no errorMsg → empty body
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => {
      expect(screen.getByText(/http 422/i)).toBeTruthy();
    });
  });
});

// ── Reject action failure ─────────────────────────────────────────────────────

describe("ChangeOrderCard — reject action failure", () => {
  it("shows the inline error message after a failed reject PATCH", async () => {
    vi.stubGlobal("fetch", mockFetchFail(503, "Service temporarily unavailable"));
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    await waitFor(() => {
      expect(screen.getByText(/service temporarily unavailable/i)).toBeTruthy();
    });
  });

  it("does NOT call onAction when reject fails", async () => {
    vi.stubGlobal("fetch", mockFetchFail(503, "Down"));
    const onAction = vi.fn();
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction } as any));

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    await waitFor(() => {
      expect(screen.getByText(/down/i)).toBeTruthy();
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("reject button is re-enabled after the failed action", async () => {
    vi.stubGlobal("fetch", mockFetchFail(503, "Error B"));
    render(React.createElement(ChangeOrderCard, { co: PROPOSED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    await waitFor(() => {
      const btn = screen.getByRole("button", { name: /reject/i }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
  });
});

// ── Implement action failure ──────────────────────────────────────────────────

describe("ChangeOrderCard — implement action failure", () => {
  it("shows the inline error message after a failed implement PATCH", async () => {
    vi.stubGlobal("fetch", mockFetchFail(409, "Baseline conflict detected"));
    render(React.createElement(ChangeOrderCard, { co: APPROVED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /implement/i }));

    await waitFor(() => {
      expect(screen.getByText(/baseline conflict detected/i)).toBeTruthy();
    });
  });

  it("does NOT call onAction when implement fails", async () => {
    vi.stubGlobal("fetch", mockFetchFail(409, "Conflict"));
    const onAction = vi.fn();
    render(React.createElement(ChangeOrderCard, { co: APPROVED_CO, onAction } as any));

    fireEvent.click(screen.getByRole("button", { name: /implement/i }));

    await waitFor(() => {
      expect(screen.getByText(/conflict/i)).toBeTruthy();
    });
    expect(onAction).not.toHaveBeenCalled();
  });

  it("implement button is re-enabled after the failed action", async () => {
    vi.stubGlobal("fetch", mockFetchFail(409, "Error C"));
    render(React.createElement(ChangeOrderCard, { co: APPROVED_CO, onAction: vi.fn() } as any));

    fireEvent.click(screen.getByRole("button", { name: /implement/i }));

    await waitFor(() => {
      const btn = screen.getByRole("button", { name: /implement/i }) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });
  });
});
