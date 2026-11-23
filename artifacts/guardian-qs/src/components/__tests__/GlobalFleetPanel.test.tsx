import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GlobalFleetPanel } from "../GlobalFleetPanel";

const auth = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth.value }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));

const getApiToken = vi.fn(async () => "tok-1");
const setAuth = (o: Record<string, unknown> = {}) => {
  auth.value = { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userEmail: "a@x.io", userId: "u1", authSource: "clerk", getApiToken, ...o };
};
const iso = (ms = 0) => new Date(Date.now() + ms).toISOString();
const node = (o: Record<string, unknown> = {}) => ({
  nodeId: "pi-7", keyId: "key-7", role: "edge", ownerId: null, ownership: "legacy-unscoped", status: "online",
  lastVerifiedAt: iso(-5000), lastReceivedAt: iso(-5000), lastIssuedAt: iso(-6000), receiptHash: "hash-abc", epochSeq: 42, payload: null, ...o,
});
const snap = (nodes: unknown[], o = {}) => ({ nodes, freshnessSeconds: 150, capturedAt: iso(-1000), ...o });
const reply = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const stub = (f: (...a: any[]) => any) => { const m = vi.fn(f); vi.stubGlobal("fetch", m); return m; };
const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(0); }); };

beforeEach(() => { vi.useFakeTimers(); getApiToken.mockClear(); setAuth(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("GlobalFleetPanel", () => {
  it("uses the global path, GET, no-store, token header; shows labels", async () => {
    localStorage.setItem("gp_token", "other");
    const f = stub(async () => reply(200, snap([node()])));
    render(<GlobalFleetPanel />);
    await flush();
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api-server/api/telemetry/signed-fleet/global");
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.credentials).toBe("include");
    expect(init.headers.Authorization).toBe("Bearer tok-1");
    expect(screen.getByText(/Global fleet/)).toBeTruthy();
    expect(screen.getByText(/Super-admin only/)).toBeTruthy();
    expect(screen.getByTestId("global-fleet-ownership-pi-7").textContent).toMatch(/unassigned, not owned by current viewer/);
    expect(screen.getByText("hash-abc")).toBeTruthy();
    expect(screen.getByTestId("global-fleet-status-pi-7").textContent).toBe("Reporting");
    localStorage.removeItem("gp_token");
  });

  it("labels scoped owner independently of the viewer", async () => {
    stub(async () => reply(200, snap([node({ ownership: "scoped", ownerId: "owner-9" })])));
    render(<GlobalFleetPanel />);
    await flush();
    const t = screen.getByTestId("global-fleet-ownership-pi-7").textContent!;
    expect(t).toMatch(/owner-9/);
    expect(t).not.toMatch(/unassigned/);
  });

  it.each([[401, "global-fleet-signin"], [403, "global-fleet-forbidden"], [500, "global-fleet-error"]])("status %i", async (s, id) => {
    stub(async () => reply(s));
    render(<GlobalFleetPanel />);
    await flush();
    expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryByText("pi-7")).toBeNull();
  });

  it("shows empty inventory distinct from errors", async () => {
    stub(async () => reply(200, snap([])));
    render(<GlobalFleetPanel />);
    await flush();
    expect(screen.getByTestId("global-fleet-empty")).toBeTruthy();
  });

  it("treats malformed responses as errors", async () => {
    stub(async () => reply(200, { nodes: [{ nodeId: 3 }], freshnessSeconds: 150, capturedAt: iso() }));
    render(<GlobalFleetPanel />);
    await flush();
    expect(screen.getByTestId("global-fleet-error")).toBeTruthy();
  });

  it("does not claim reporting for stale, future, or old-issue nodes", async () => {
    stub(async () => reply(200, snap([
      node({ nodeId: "a", status: "stale" }),
      node({ nodeId: "b", lastReceivedAt: iso(60_000) }),
      node({ nodeId: "c", lastIssuedAt: iso(-400_000) }),
      node({ nodeId: "d", status: "enrolled", lastVerifiedAt: null, lastReceivedAt: null, lastIssuedAt: null }),
    ], { freshnessSeconds: 9999 })));
    render(<GlobalFleetPanel />);
    await flush();
    for (const id of ["a", "b", "c"]) expect(screen.getByTestId(`global-fleet-status-${id}`).textContent).not.toBe("Reporting");
    expect(screen.getByTestId("global-fleet-status-a").textContent).toBe("Stale");
    expect(screen.getByTestId("global-fleet-status-d").textContent).toMatch(/Enrolled/);
  });

  it("polls every 30s and clears prior reporting data on timeout", async () => {
    const f = stub(async () => f.mock.calls.length === 1 ? reply(200, snap([node()])) : new Promise(() => {}));
    render(<GlobalFleetPanel />);
    await flush();
    expect(f).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(29_000); });
    expect(f).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("global-fleet-status-pi-7").textContent).toBe("Reporting");
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(f).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(screen.getByTestId("global-fleet-error").textContent).toContain("timed out");
    expect(screen.queryByTestId("global-fleet-status-pi-7")).toBeNull();
  });

  it("expires receipt evidence locally without waiting for polling", async () => {
    const f = stub(async () => reply(200, snap([node()])));
    render(<GlobalFleetPanel />);
    await flush();
    vi.setSystemTime(Date.now() + 151_000);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(f).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("global-fleet-status-pi-7").textContent).toContain("Unknown");
  });

  it("rejects inconsistent ownership and nonfinite freshness", async () => {
    stub(async () => reply(200, snap([node({ ownership: "scoped", ownerId: null })], { freshnessSeconds: Infinity })));
    render(<GlobalFleetPanel />);
    await flush();
    expect(screen.getByTestId("global-fleet-error").textContent).toContain("Malformed");
    expect(screen.queryByText("pi-7")).toBeNull();
  });

  it("refresh button refetches", async () => {
    const f = stub(async () => reply(200, snap([node()])));
    render(<GlobalFleetPanel />);
    await flush();
    fireEvent.click(screen.getByTestId("button-refresh-global-fleet"));
    await flush();
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("does not cancel a fleet read when its token request renews the session", async () => {
    let release!: (token: string) => void;
    const renew = vi.fn(() => new Promise<string>(resolve => { release = resolve; }));
    setAuth({ getApiToken: renew });
    const fetchFleet = stub(async () => reply(200, snap([node()])));
    const { rerender } = render(<GlobalFleetPanel />);
    setAuth({ getApiToken: renew, apiSessionStatus: "loading" });
    rerender(<GlobalFleetPanel />);
    await act(async () => { release("renewed-token"); });
    setAuth({ getApiToken: renew });
    rerender(<GlobalFleetPanel />);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(fetchFleet).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("global-fleet-status-pi-7").textContent).toBe("Reporting");
  });

  it("clears data on account change and ignores delayed prior response", async () => {
    let release: (v: unknown) => void = () => {};
    const f = stub(() => f.mock.calls.length === 1
      ? new Promise(r => { release = r; })
      : Promise.resolve(reply(200, snap([node({ nodeId: "new-node" })]))));
    const { rerender } = render(<GlobalFleetPanel />);
    await flush();
    setAuth({ userId: "u2", userEmail: "b@x.io" });
    rerender(<GlobalFleetPanel />);
    await flush();
    await act(async () => { release(reply(200, snap([node({ nodeId: "old-node" })]))); });
    await flush();
    expect(screen.queryByText("old-node")).toBeNull();
    expect(screen.getByText("new-node")).toBeTruthy();
  });

  it("hides data on logout", async () => {
    stub(async () => reply(200, snap([node()])));
    const { rerender } = render(<GlobalFleetPanel />);
    await flush();
    expect(screen.getByText("pi-7")).toBeTruthy();
    setAuth({ isSignedIn: false });
    rerender(<GlobalFleetPanel />);
    expect(screen.queryByText("pi-7")).toBeNull();
  });

  it("does not fetch unless the session is ready", async () => {
    const f = stub(async () => reply(200, snap([])));
    setAuth({ apiSessionStatus: "loading" });
    render(<GlobalFleetPanel />);
    await flush();
    expect(f).not.toHaveBeenCalled();
    expect(getApiToken).not.toHaveBeenCalled();
  });
});
