import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HubEdgeActivity } from "../HubEdgeActivity";

afterEach(() => { cleanup(); localStorage.removeItem("gp_token"); vi.unstubAllGlobals(); vi.useRealTimers(); });

const capturedAt = () => new Date().toISOString();
const mine = (nodes: unknown[] = []) => ({ nodes, freshnessSeconds: 150, capturedAt: capturedAt() });
const field = (nodes: unknown[] = []) => ({ ok: true, nodes, freshnessSeconds: 150, capturedAt: capturedAt() });
const signed = (status = "online", at = capturedAt()) => ({
  nodeId: "edge-7", role: "edge", status, lastVerifiedAt: at,
  lastReceivedAt: at, receiptHash: "abc123", epochSeq: 18, payload: { health: "nominal" },
});
const fieldNode = (receipt: unknown = null) => ({
  nodeId: "edge-7", nodeLabel: "Bay edge", mode: "field", active: true,
  heartbeatStatus: "recent", lastHeartbeatAt: capturedAt(), lastReceiptAt: capturedAt(),
  latestReceipt: receipt,
});
const receipt = (verification = "verified") => ({
  receiptId: "r-8", type: "telemetry", sequence: 8, eventTs: capturedAt(),
  originalBytes: 1173, compressionRatio: 2.37, chainHead: "edge-head",
  hubChainTag: "hub-tag", verification, chainValid: true, failedBlocksCount: 0,
});
const res = (status: number, data: unknown = {}) => ({ ok: status === 200, status, json: async () => data });

describe("Hub + Edge activity", () => {
  it("separates owner signed presence from global admin data and only shows verified per-receipt compression", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      String(url).includes("signed-fleet") ? res(200, mine([signed()])) : res(200, field([fieldNode(receipt())])));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await waitFor(() => expect(screen.getByTestId("status-signed-fleet").textContent).toContain("1 reporting now"));
    expect(screen.getByTestId("text-field-compression-0").textContent).toContain("2.37×");
    expect(screen.getByTestId("status-field-verification-0").textContent).toContain("verified");
    expect(screen.getByTestId("status-field-decode-0").textContent).toContain("No failed blocks");
    expect(screen.getByTestId("status-field-decode-0").textContent).toContain("Node-reported");
    expect(screen.getByTestId("status-field-verification-0").textContent).toContain("Hub re-verification");
    expect(screen.getByTestId("text-field-compression-0").textContent).toContain("Node-reported ratio");
    expect(screen.getByTestId("card-field-node-0").textContent).toContain("Edge CRTA head: edge-head");
    expect(screen.getByTestId("card-field-node-0").textContent).toContain("Hub chain tag: hub-tag");
    expect(fetcher.mock.calls.every(([, init]) => init?.credentials === "include")).toBe(true);
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  });

  it("treats admin 403 as access-limited, not an empty global fleet", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("signed-fleet") ? res(200, mine([])) : res(403)));
    render(<HubEdgeActivity enabled />);
    expect(await screen.findByTestId("status-field-limited")).toBeTruthy();
    expect(screen.getByTestId("status-field-limited").textContent).toContain("super-admin");
    expect(screen.getByTestId("status-signed-empty")).toBeTruthy();
    expect(screen.queryByTestId("status-field-empty")).toBeNull();
  });

  it("does not promote stale online claims, and hides compression when verification fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("signed-fleet")
        ? res(200, mine([signed("online", "2020-01-01T00:00:00Z"), signed("enrolled")]))
        : res(200, field([fieldNode(receipt("failed"))]))));
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("card-signed-node-0");
    expect(screen.getByTestId("status-signed-fleet").textContent).toContain("0 reporting now");
    expect(screen.getByTestId("status-signed-node-0").textContent).toContain("unknown");
    expect(screen.getByTestId("status-signed-node-1").textContent).toContain("Enrolled");
    expect(screen.getByTestId("text-field-compression-0").textContent).toContain("Not available");
  });

  it("shows unknown on failed refresh rather than retaining previous online evidence", async () => {
    let fail = false;
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      if (fail) return res(503);
      return String(url).includes("signed-fleet") ? res(200, mine([signed()])) : res(200, field([]));
    }));
    render(<HubEdgeActivity enabled />);
    await waitFor(() => expect(screen.getByTestId("status-signed-fleet").textContent).toContain("1 reporting now"));
    fail = true;
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    expect(await screen.findByTestId("status-signed-error")).toBeTruthy();
    expect(screen.getByTestId("status-signed-fleet").textContent).toContain("unknown");
    expect(screen.getByTestId("status-field-error")).toBeTruthy();
  });

  it("expires snapshots locally and polls every 30 seconds", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-01T12:00:00.000Z"));
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("signed-fleet") ? res(200, mine([signed()])) : res(200, field([])));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByTestId("status-signed-fleet").textContent).toContain("1 reporting now");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("uses the legacy bearer header on both reads and accepts null signed-fleet role", async () => {
    localStorage.setItem("gp_token", "legacy-token");
    const fetcher = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) =>
      String(url).includes("signed-fleet")
        ? res(200, mine([{ ...signed(), role: null }]))
        : res(200, { ...field([fieldNode(receipt())]), totalNodes: 28, truncated: true }));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("card-signed-node-0");
    await screen.findByTestId("text-field-coverage");
    expect(screen.getByTestId("text-signed-role-0").textContent).toContain("Role unknown");
    expect(screen.getByTestId("text-field-coverage").textContent).toContain("1 shown of 28 total · response truncated");
    expect(fetcher.mock.calls).toHaveLength(2);
    expect(fetcher.mock.calls.every(([, init]) => init?.credentials === "include" && new Headers(init.headers).get("Authorization") === "Bearer legacy-token")).toBe(true);
  });
});