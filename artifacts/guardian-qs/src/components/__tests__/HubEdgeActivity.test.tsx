import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HubEdgeActivity } from "../HubEdgeActivity";
// Hosted bearer fixtures must not depend on development Clerk configuration.
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));

afterEach(() => { cleanup(); localStorage.removeItem("gp_token"); vi.unstubAllGlobals(); vi.useRealTimers(); });

const capturedAt = () => new Date().toISOString();
const mine = (nodes: unknown[] = []) => ({ nodes, freshnessSeconds: 150, capturedAt: capturedAt() });
const field = (nodes: unknown[] = [], scope = "owner") => ({ ok: true, scope, nodes, freshnessSeconds: 150, capturedAt: capturedAt() });
const candidates = { ok: true, candidates: [{ piKeyId: "pi-key-4", ownerId: "owner-2", lastVerifiedAt: capturedAt() }] };
const replies = (url: RequestInfo | URL, nodes: unknown[] = [], globalNodes: unknown[] = []) => {
  const path = String(url);
  if (path.includes("signed-fleet")) return res(200, mine([signed()]));
  if (path.includes("owner-candidates")) return res(200, candidates);
  if (path.includes("telemetry-summary")) return res(200, field(globalNodes, "global_operator_only"));
  return res(200, field(nodes));
};
const signed = (status = "online", at = capturedAt()) => ({
  nodeId: "edge-7", role: "edge", status, lastVerifiedAt: at,
  lastReceivedAt: at, receiptHash: "abc123", epochSeq: 18, payload: { health: "nominal" },
});
const fieldNode = (receipt: unknown = null) => ({
  nodeId: "edge-7", nodeLabel: "Bay edge", mode: "field", active: true,
  heartbeatStatus: "recent", lastHeartbeatAt: capturedAt(), lastReceiptAt: capturedAt(),
  heartbeatCounters: { uptimeMs: 7_200_000, sessionsTotal: 12, blocksTotal: 347, sequence: 18 },
  latestReceipt: receipt,
});
const receipt = (verification = "verified") => ({
  receiptId: "r-8", type: "telemetry", sequence: 8, eventTs: capturedAt(),
  originalBytes: 1173, compressionRatio: 2.37, chainHead: "edge-head",
  hubChainTag: "hub-tag", verification, chainValid: true, failedBlocksCount: 0,
});
const res = (status: number, data: unknown = {}) => ({ ok: status === 200, status, json: async () => data });

describe("Hub + Edge activity", () => {
  it("separates owner signed presence from field data and only shows verified per-receipt compression", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => replies(url, [fieldNode(receipt())]));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await waitFor(() => expect(screen.getByTestId("status-signed-fleet").textContent).toContain("1 reporting now"));
    expect(screen.getByTestId("text-field-compression-0").textContent).toContain("2.37×");
    expect(screen.getByTestId("status-field-verification-0").textContent).toContain("verified");
    expect(screen.getByTestId("status-field-decode-0").textContent).toContain("No failed blocks");
    expect(screen.getByTestId("status-field-decode-0").textContent).toContain("Node-reported");
    expect(screen.getByTestId("status-field-verification-0").textContent).toContain("Hub re-verification");
    expect(screen.getByTestId("text-field-compression-0").textContent).toContain("Node-reported ratio");
    expect(screen.getByTestId("card-field-node-0").textContent).toContain("Edge CRTA head (node-reported): edge-head");
    expect(screen.getByTestId("card-field-node-0").textContent).toContain("Hub chain tag (Hub-recorded): hub-tag");
    expect(screen.getByTestId("text-field-work-0").textContent).toContain("Node-reported uptime 2.0 h");
    expect(screen.getByTestId("text-field-work-0").textContent).toContain("Blocks 347");
    expect(fetcher.mock.calls.every(([, init]) => init?.credentials === "include")).toBe(true);
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
     await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(10));
  });

  it("treats owner 403 as access-limited and keeps admin-only inventory hidden", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("signed-fleet") ? res(200, mine([])) : res(403)));
    render(<HubEdgeActivity enabled />);
    expect(await screen.findByTestId("status-field-limited")).toBeTruthy();
    expect(screen.getByTestId("status-field-limited").textContent).toContain("Verified owner");
    expect(screen.getByTestId("status-signed-empty")).toBeTruthy();
    expect(screen.queryByTestId("status-field-empty")).toBeNull();
    expect(screen.queryByTestId("section-field-owner-management")).toBeNull();
  });

  it("does not promote stale online claims, and hides compression when verification fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("signed-fleet")
        ? res(200, mine([signed("online", "2020-01-01T00:00:00Z"), signed("enrolled")]))
        : replies(url, [fieldNode(receipt("failed"))])));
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
      return replies(url);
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
    const fetcher = vi.fn(async (url: RequestInfo | URL) => replies(url));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByTestId("status-signed-fleet").textContent).toContain("1 reporting now");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
     expect(fetcher).toHaveBeenCalledTimes(10);
  });

  it("uses the legacy bearer header on both reads and accepts null signed-fleet role", async () => {
    localStorage.setItem("gp_token", "legacy-token");
    const fetcher = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) =>
      String(url).includes("signed-fleet")
        ? res(200, mine([{ ...signed(), role: null }]))
        : String(url).includes("telemetry-mine") ? res(200, { ...field([fieldNode(receipt())]), totalNodes: 28, truncated: true }) : replies(url));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("card-signed-node-0");
    await screen.findByTestId("text-field-coverage");
    expect(screen.getByTestId("text-signed-role-0").textContent).toContain("Role unknown");
    expect(screen.getByTestId("text-field-coverage").textContent).toContain("1 shown of 28 total · response truncated");
     expect(fetcher.mock.calls).toHaveLength(5);
    expect(fetcher.mock.calls.every(([, init]) => init?.credentials === "include" && new Headers(init.headers).get("Authorization") === "Bearer legacy-token")).toBe(true);
  });

  it("renders only owner-scoped field nodes for a customer even when global read is forbidden", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes("telemetry-mine")) return res(200, field([fieldNode(receipt())]));
      if (String(url).includes("telemetry-summary") || String(url).includes("owner-candidates")) return res(403);
      return res(200, mine([]));
    });
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("card-field-node-0");
    expect(screen.getByTestId("card-field-node-0").textContent).toContain("Bay edge");
    expect(screen.queryByTestId("section-field-owner-management")).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("telemetry-mine"))).toBe(true);
  });

  it("explains explicit binding for an empty owner view, even if global inventory contains nodes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes("telemetry-mine")) return res(200, field([]));
      if (String(url).includes("telemetry-summary")) return res(200, field([fieldNode()], "global_operator_only"));
      if (String(url).includes("owner-candidates")) return res(403);
      return res(200, mine([]));
    }));
    render(<HubEdgeActivity enabled />);
    expect((await screen.findByTestId("status-field-empty")).textContent).toContain("explicitly bind");
    expect(screen.queryByText("Bay edge")).toBeNull();
    expect(screen.queryByTestId("section-field-owner-management")).toBeNull();
  });

  it("requires explicit two-step selection, sends the chosen Pi key and refetches after successful binding", async () => {
    let bound = false;
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") { bound = true; return res(200, { ok: true, nodeId: "edge-7", ownerId: "owner-2" }); }
      return replies(url, bound ? [fieldNode(receipt())] : [], [fieldNode()]);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("section-field-owner-management");
    expect(screen.queryByTestId("button-review-binding")).toBeNull();
    fireEvent.change(screen.getByTestId("select-field-node"), { target: { value: "edge-7" } });
    fireEvent.change(screen.getByTestId("select-pi-key"), { target: { value: "pi-key-4" } });
    fireEvent.click(screen.getByTestId("button-review-binding"));
    expect(screen.getByTestId("confirm-field-binding").textContent).toContain("owner-2");
    expect(screen.getByTestId("confirm-field-binding").textContent).toContain("not prove the same physical node");
    fireEvent.click(screen.getByTestId("button-confirm-binding"));
    await screen.findByTestId("status-binding-success");
    await screen.findByTestId("card-field-node-0");
    const put = fetcher.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(String(put?.[0])).toContain("/api/nucleus/field/nodes/edge-7/owner");
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ piKeyId: "pi-key-4" });
    expect(put?.[1]?.credentials).toBe("include");
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("telemetry-mine"))).toHaveLength(2);
  });

  it("reports 409 historical receipt conflicts without claiming ownership or hiding the owner empty state", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PUT" ? res(409, { ok: false }) : replies(url, [], [fieldNode()]));
    vi.stubGlobal("fetch", fetcher);
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("section-field-owner-management");
    fireEvent.change(screen.getByTestId("select-field-node"), { target: { value: "edge-7" } });
    fireEvent.change(screen.getByTestId("select-pi-key"), { target: { value: "pi-key-4" } });
    fireEvent.click(screen.getByTestId("button-review-binding"));
    fireEvent.click(screen.getByTestId("button-confirm-binding"));
    expect((await screen.findByTestId("status-binding-conflict")).textContent).toContain("historical telemetry");
    expect(screen.getByTestId("status-field-empty")).toBeTruthy();
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("telemetry-mine"))).toHaveLength(1);
  });

  it("hides management after a binding attempt is rejected as forbidden", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PUT" ? res(403) : replies(url, [], [fieldNode()])));
    render(<HubEdgeActivity enabled />);
    await screen.findByTestId("section-field-owner-management");
    fireEvent.change(screen.getByTestId("select-field-node"), { target: { value: "edge-7" } });
    fireEvent.change(screen.getByTestId("select-pi-key"), { target: { value: "pi-key-4" } });
    fireEvent.click(screen.getByTestId("button-review-binding"));
    fireEvent.click(screen.getByTestId("button-confirm-binding"));
    expect((await screen.findByTestId("status-binding-limited")).textContent).toContain("Super-admin");
    expect(screen.queryByTestId("section-field-owner-management")).toBeNull();
  });

  it("shows an operator read failure rather than silently hiding binding tools", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("owner-candidates") ? res(503) : replies(url, [], [fieldNode()])));
    render(<HubEdgeActivity enabled />);
    expect((await screen.findByTestId("status-field-management-unavailable")).textContent).toContain("read failed (HTTP 503)");
    expect(screen.queryByTestId("section-field-owner-management")).toBeNull();
  });
});