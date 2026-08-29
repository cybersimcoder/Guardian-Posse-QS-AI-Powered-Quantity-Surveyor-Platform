import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import QuadradisicCompute from "../QuadradisicCompute";

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  global.fetch = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderCmp() {
  return render(
    <QueryClientProvider client={queryClient}>
      <QuadradisicCompute />
    </QueryClientProvider>
  );
}

function submitDeclaration() {
  fireEvent.change(screen.getByTestId("input-digest"), {
    target: { value: "a".repeat(64) },
  });
  fireEvent.click(screen.getByTestId("button-submit"));
}

describe("QuadradisicCompute — execution declaration behavior", () => {
  it("shows form initially", () => {
    renderCmp();
    expect(screen.getByTestId("qgx-form")).toBeTruthy();
  });

  it("handles successful allowed declaration", async () => {
    const mockRes = {
      ok: true,
      actionId: "qgx-123",
      requestId: "req-123",
      authorized: true,
      decision: {
        logicalRequestDigest: "deadbeef",
        decisionDigest: "c0ffee",
        receiptDigest: "baddcafe",
        votes: [
          { role: "safety", agentId: "alara-monitor", allowed: true, reason: "ok" },
          { role: "compliance", agentId: "nrc-filing-agent", allowed: true, reason: "ok" },
          { role: "security", agentId: "cyber-sentinel", allowed: true, reason: "ok" },
          { role: "operations", agentId: "pcm-chain-verifier", allowed: true, reason: "ok" },
        ]
      },
      offlineVerification: { valid: true, fresh: true },
      chainVerification: { valid: true },
      receipt: { rowId: 1, integrity: { keyed: true } }
    };
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockRes
    });

    renderCmp();
    submitDeclaration();

    await waitFor(() => {
      expect(screen.getByTestId("receipt-view")).toBeTruthy();
    });
    expect(screen.getByText("Execution Authorized")).toBeTruthy();
  });

  it("handles denied declaration", async () => {
    const mockRes = {
      ok: true,
      actionId: "qgx-124",
      requestId: "req-124",
      authorized: false,
      decision: {
        logicalRequestDigest: "deadbeef",
        decisionDigest: "c0ffee",
        receiptDigest: "baddcafe",
        votes: [
          { role: "safety", agentId: "alara-monitor", allowed: true, reason: "ok" },
          { role: "compliance", agentId: "nrc-filing-agent", allowed: true, reason: "ok" },
          { role: "security", agentId: "cyber-sentinel", allowed: false, reason: "bad hash" },
          { role: "operations", agentId: "pcm-chain-verifier", allowed: true, reason: "ok" },
        ]
      },
      offlineVerification: { valid: true, fresh: true },
      chainVerification: { valid: true },
      receipt: { rowId: 2, integrity: { keyed: true } }
    };
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockRes
    });

    renderCmp();
    submitDeclaration();

    await waitFor(() => {
      expect(screen.getByTestId("receipt-view")).toBeTruthy();
    });
    expect(screen.getByText("Execution Denied")).toBeTruthy();
    expect(screen.getByText("bad hash")).toBeTruthy();
  });

  it("handles stale/invalid verification", async () => {
    const mockRes = {
      ok: true,
      actionId: "qgx-125",
      requestId: "req-125",
      authorized: false, // failed verification
      decision: {
        logicalRequestDigest: "deadbeef",
        decisionDigest: "c0ffee",
        receiptDigest: "baddcafe",
        votes: []
      },
      offlineVerification: { valid: false, fresh: false }, // stale!
      chainVerification: { valid: true },
      receipt: { rowId: 3, integrity: { keyed: true } }
    };
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockRes
    });

    renderCmp();
    submitDeclaration();

    await waitFor(() => {
      expect(screen.getByTestId("receipt-view")).toBeTruthy();
    });
    // the UI should render STALE and INVALID indicators
    expect(screen.getByText("STALE")).toBeTruthy();
    expect(screen.getAllByText("INVALID").length).toBeGreaterThan(0);
  });

  it("displays backend failure messages", async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "prior governance decision is incomplete" })
    });

    renderCmp();
    submitDeclaration();

    await waitFor(() => {
      expect(screen.getByTestId("error-message")).toBeTruthy();
    });
    expect(screen.getByText("prior governance decision is incomplete")).toBeTruthy();
  });

  it("handles duplicate/replayed behavior", async () => {
    const mockRes = {
      ok: true,
      actionId: "qgx-126",
      requestId: "req-126",
      authorized: true,
      replayed: true, // replayed
      decision: {
        logicalRequestDigest: "deadbeef",
        decisionDigest: "c0ffee",
        receiptDigest: "baddcafe",
        votes: []
      },
      offlineVerification: { valid: true, fresh: true },
      chainVerification: { valid: true },
      receipt: { rowId: 4, integrity: { keyed: true } }
    };
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockRes
    });

    renderCmp();
    submitDeclaration();

    await waitFor(() => {
      expect(screen.getByTestId("receipt-view")).toBeTruthy();
    });
    expect(screen.getByText("This receipt is a historical replay of an existing execution declaration.")).toBeTruthy();
  });
});
