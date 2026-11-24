import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { LocalHubFleetView } from "../LocalHubFleetView";
vi.mock("../LocalLanDiscoveryPanel", () => ({
  LocalLanDiscoveryPanel: () => <section aria-label="Local discovery and registration review">Local discovery</section>,
}));
const auth = vi.hoisted(() => ({ userId: "owner-a", isSignedIn: true, apiSessionStatus: "ready" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server", apiHeaders: () => ({ Authorization: "Bearer test-session" }) }));
vi.mock("../LocalHubAccountPanel", () => ({ LocalHubAccountPanel: () => null }));
function snapshot() {
  const time = new Date().toISOString();
  return { capturedAt: time, freshnessSeconds: 150,
    hub: { hubId: "local-test-hub", observedAt: time, source: "local_hub_verified_receipt_database" },
    nodes: [{ nodeId: "pi1-test", role: "sovereign", status: "online", keyId: "test-key",
      lastIssuedAt: time, lastReceivedAt: time, lastVerifiedAt: time, receiptHash: "a".repeat(64),
      payload: { health: { cpuPct: 10 } } }] };
}
beforeEach(() => { auth.userId = "owner-a"; auth.isSignedIn = true; auth.apiSessionStatus = "ready"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("existing local fleet-page data", () => {
  it("shows retained NC2 observations separately from source health and current reporting", async () => {
    const data = snapshot();
    (data.nodes[0].payload as Record<string, unknown>).nucleusCompression = {
      status: "verified-lossless", profile: "nc2-lz77-v2-binary",
      netEnvelopeSavingsPercent: -34, observationBasis: "recomputed-from-retained-signed-payload",
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => data }));
    render(<LocalHubFleetView />);
    expect(await screen.findByText(/"verified-lossless"/)).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Pi 1 source compression" })).toBeTruthy();
    expect(screen.getByText(/Compression overhead can exceed savings/)).toBeTruthy();
  });
  it("reads only the local owner-scoped API with authenticated headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    render(<LocalHubFleetView />);
    expect(await screen.findByText("reporting")).toBeTruthy();
    expect(screen.getAllByText(/pi1-test/).length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith("/api-server/api/telemetry/hub-local/signed-fleet/mine", expect.objectContaining({
      headers: { Authorization: "Bearer test-session" },
    }));
    expect(fetchMock.mock.calls.every(([, init]) => !init.method)).toBe(true);
    expect(screen.getByText(/1 observed receipts/)).toBeTruthy();
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("Polling source");
  });
  it("empty owner scope does not claim hardware is off and never enrolls anything", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...snapshot(), nodes: [] }) }));
    render(<LocalHubFleetView title="Live Pi Health" />);
    expect(await screen.findByText(/No signed Pi records are visible/)).toBeTruthy();
    expect(screen.getByText(/Do not reinstall or re-enroll/)).toBeTruthy();
    expect(screen.getByTestId("telemetry-wave-empty")).toBeTruthy();
  });
  it("shows access denial rather than a fake empty healthy snapshot", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    render(<LocalHubFleetView />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("403"));
    expect(screen.queryByText(/No signed Pi records/)).toBeNull();
  });
  it("does not request telemetry before local sign-in", () => {
    auth.isSignedIn = false;
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    render(<LocalHubFleetView />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/sign-in is required/)).toBeTruthy();
  });
  it("embedded Hub panels request signed receipts without discovery or account controls", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    render(<LocalHubFleetView title="Hub-received Pi fleet" embedded />);
    expect(await screen.findByText("reporting")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Hub-received Pi fleet", level: 2 })).toBeTruthy();
    expect(screen.queryByText("Local discovery")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("refreshes the offline feed locally every ten seconds without duplicate observations", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    await act(async () => { render(<LocalHubFleetView />); });
    expect(screen.getByRole("log").children).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("log").children).toHaveLength(1);
    expect(screen.getByText(/1 observed receipts/)).toBeTruthy();
    expect(fetchMock.mock.calls.every(([url]) => String(url).startsWith("/api-server/api/telemetry/hub-local/"))).toBe(true);
  });
  it("times out a stalled local read and retries without overlapping requests", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    })).mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    await act(async () => { render(<LocalHubFleetView />); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(screen.getByRole("alert").textContent).toContain("timed out");
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("reporting")).toBeTruthy();
  });
  it("drops the prior account's nodes on account switch or logout", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => snapshot() })
      .mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<LocalHubFleetView />);
    await screen.findByText("reporting");
    auth.userId = "owner-b";
    view.rerender(<LocalHubFleetView />);
    await waitFor(() => expect(screen.queryByText(/pi1-test/)).toBeNull());
    expect(screen.queryByText(/1 observed receipts/)).toBeNull();
    expect(screen.getByTestId("telemetry-wave-empty")).toBeTruthy();
    auth.isSignedIn = false;
    view.rerender(<LocalHubFleetView />);
    expect(screen.queryByText(/pi1-test/)).toBeNull();
  });
});