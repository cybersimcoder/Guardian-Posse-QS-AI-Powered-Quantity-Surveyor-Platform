vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { local: false, error: null } }));
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HubEdgeActivity } from "../HubEdgeActivity";

const at = new Date().toISOString();
const incident = (status: "open" | "recovered" | "retired" = "open") => ({
  id: 4, nodeId: "pi-7", keyId: "key-7", status, openedAt: at,
  lastVerifiedAt: at, recoveredAt: status === "recovered" ? at : null,
  reason: "signed_receipt_stale",
});
const snapshot = (alerts: unknown[] = [], capturedAt = at) => ({
  ok: true, capturedAt, evaluatedAt: capturedAt, source: "hub_verified_signed_receipts", freshnessSeconds: 150,
  alerts, total: alerts.length, openTotal: alerts.filter(a => (a as { status?: string })?.status === "open").length, truncated: false,
});
const response = (status: number, body: unknown = {}) => ({ ok: status === 200, status, json: async () => body });
const other = (url: string) => {
  if (url.includes("signed-fleet")) return response(200, { nodes: [], freshnessSeconds: 150, capturedAt: at });
  if (url.includes("telemetry-mine")) return response(200, { ok: true, scope: "owner", nodes: [], freshnessSeconds: 150, capturedAt: at });
  return response(403);
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.removeItem("gp_token"); });

describe("owner signed-delivery incidents", () => {
  it("shows open, recovered and retired service evaluations without calling them device presence", async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      String(url).includes("/alerts/mine")
        ? response(200, { ...snapshot([incident(), { ...incident("recovered"), id: 5 }, { ...incident("retired"), id: 6 }]), total: 8, truncated: true })
        : other(String(url)));
    vi.stubGlobal("fetch", fetcher);
    localStorage.setItem("gp_token", "test-token");
    render(<HubEdgeActivity enabled />);
    expect((await screen.findByTestId("status-delivery-summary")).textContent).toContain("1 open total");
    expect(screen.getByTestId("text-delivery-coverage").textContent).toContain("3 shown of 8 total · 1 of 1 open visible · response truncated");
    expect(screen.getByTestId("text-delivery-coverage").textContent).toContain("1 of 1 open visible");
    expect(screen.getByTestId("status-delivery-incident-0").textContent).toContain("Open · receipts stale");
    expect(screen.getByTestId("status-delivery-incident-1").textContent).toContain("Recovered · service evaluation");
    expect(screen.getByTestId("status-delivery-incident-2").textContent).toContain("Retired");
    expect(screen.getByTestId("section-signed-delivery-incidents").textContent).toContain("not a physical offline-device diagnosis");
    const request = fetcher.mock.calls.find(([url]) => String(url).includes("/alerts/mine"))?.[1];
    expect(request?.cache).toBe("no-store");
    expect(request?.credentials).toBe("include");
    expect(new Headers(request?.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("uses authoritative openTotal when 100 newer recovered incidents bound the response", async () => {
    const olderOpen = { ...incident(), id: 101, openedAt: new Date(Date.parse(at) - 86_400_000).toISOString() };
    const recovered = Array.from({ length: 100 }, (_, i) => ({ ...incident("recovered"), id: i + 1 }));
    // The API orders open incidents before newest history; the 100-row limit keeps the older open.
    const bounded = [olderOpen, ...recovered.slice(0, 99)];
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("/alerts/mine")
        ? response(200, { ...snapshot(bounded), total: 101, openTotal: 1, truncated: true })
        : other(String(url))));
    render(<HubEdgeActivity enabled />);
    await waitFor(() => expect(screen.getByTestId("status-delivery-summary").textContent).toContain("1 open total"));
    expect(screen.getByTestId("text-delivery-coverage").textContent).toContain("100 shown of 101 total · 1 of 1 open visible · response truncated");
    expect(screen.getByTestId("status-delivery-incident-0").textContent).toContain("Open");
    expect(screen.queryByTestId("status-delivery-empty")).toBeNull();
    expect(screen.queryByTestId("status-delivery-open-not-visible")).toBeNull();
  });

  it("never reports no incidents or zero open when openTotal exceeds the visible open rows", async () => {
    // Even a malformed bounded ordering must not make an authoritative open incident appear healthy.
    const recovered = Array.from({ length: 100 }, (_, i) => ({ ...incident("recovered"), id: i + 1 }));
    let current = { ...snapshot(recovered), total: 101, openTotal: 1, truncated: true };
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("/alerts/mine") ? response(200, current) : other(String(url))));
    render(<HubEdgeActivity enabled />);
    await waitFor(() => expect(screen.getByTestId("status-delivery-summary").textContent).toContain("1 open total"));
    expect(screen.getByTestId("text-delivery-coverage").textContent).toContain("0 of 1 open visible");
    expect(screen.getByTestId("status-delivery-open-not-visible").textContent).toContain("1 open incident not visible");
    expect(screen.queryByTestId("status-delivery-empty")).toBeNull();

    current = { ...snapshot([]), total: 1, openTotal: 1, truncated: true };
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    await waitFor(() => expect(screen.getByTestId("text-delivery-coverage").textContent).toContain("0 shown of 1 total"));
    expect(screen.getByTestId("status-delivery-open-not-visible")).toBeTruthy();
    expect(screen.queryByTestId("status-delivery-empty")).toBeNull();
    expect(screen.getByTestId("section-signed-delivery-incidents").textContent).not.toContain("No delivery incidents");
  });

  it("distinguishes empty, forbidden, malformed and failed reads, and retries without retaining old incidents", async () => {
    let next = response(200, snapshot());
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("/alerts/mine") ? next : other(String(url))));
    render(<HubEdgeActivity enabled />);
    expect(await screen.findByTestId("status-delivery-empty")).toBeTruthy();
    next = response(403);
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    expect(await screen.findByTestId("status-delivery-limited")).toBeTruthy();
    expect(screen.queryByTestId("status-delivery-empty")).toBeNull();
    next = response(200, { ...snapshot(), openTotal: undefined });
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    expect((await screen.findByTestId("status-delivery-error")).textContent).toContain("Unexpected response");
    next = response(200, { ...snapshot(), source: "unverified" });
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    expect((await screen.findByTestId("status-delivery-error")).textContent).toContain("Unexpected response");
    next = response(503);
    fireEvent.click(screen.getByTestId("button-refresh-hub-edge"));
    expect((await screen.findByTestId("status-delivery-error")).textContent).toContain("HTTP 503");
    expect(screen.getByTestId("status-delivery-summary").textContent).toContain("unknown");
  });

  it("does not treat a fresh API response as a current evaluation when the monitor is stale", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("/alerts/mine")
        ? response(200, { ...snapshot(), evaluatedAt: null })
        : other(String(url))));
    render(<HubEdgeActivity enabled />);
    expect(await screen.findByTestId("status-delivery-stale")).toBeTruthy();
    expect(screen.queryByTestId("status-delivery-empty")).toBeNull();
    expect(screen.getByTestId("status-delivery-summary").textContent).toContain("unknown");
  });

  it("expires local snapshots, polls only while enabled and clears scoped data on disable", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(at));
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes("/alerts/mine") ? response(200, snapshot([incident()])) : other(String(url)));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<HubEdgeActivity enabled />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByTestId("card-delivery-incident-0")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(fetcher.mock.calls.filter(([url]) => String(url).includes("/alerts/mine"))).toHaveLength(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(125_000); });
    expect(screen.getByTestId("status-delivery-stale")).toBeTruthy();
    view.rerender(<HubEdgeActivity enabled={false} />);
    expect(screen.queryByTestId("card-delivery-incident-0")).toBeNull();
    const before = fetcher.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(fetcher).toHaveBeenCalledTimes(before);
  });
});