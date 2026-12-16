import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { LocalPiGovernanceTelemetry } from "../LocalPiGovernanceTelemetry";

const auth = vi.hoisted(() => ({ userId: "owner-a" as string | undefined, isSignedIn: true, apiSessionStatus: "ready" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server", apiHeaders: () => ({ Authorization: "Bearer fixture-local-session" }) }));
function snapshot() {
  return { capturedAt: new Date().toISOString(), freshnessSeconds: 150,
    events: [{ sourceClass: "pi_crypto_receipt", recordId: "1", recordedAt: new Date().toISOString(),
      trust: "accepted_crypto_verified", publicNodeId: "pi1-test", receiptHash: "a".repeat(64) }],
    gaps: [{ sourceClass: "governor_receipt", detail: "Separate project identity unavailable" }] };
}
beforeEach(() => { auth.userId = "owner-a"; auth.isSignedIn = true; auth.apiSessionStatus = "ready"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("native Pi governance requests", () => {
  it("requests owner-scoped governance on mount and preserves Pi records when an optional source is missing", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    render(<LocalPiGovernanceTelemetry />);
    expect(await screen.findByText(/pi1-test/)).toBeTruthy();
    expect(screen.getByText(/Separate project identity unavailable/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api-server/api/telemetry/governance-chain/mine", expect.objectContaining({
      headers: { Authorization: "Bearer fixture-local-session" }, credentials: "include", cache: "no-store",
    }));
    expect(fetchMock.mock.calls.every(([, options]) => !options.method)).toBe(true);
  });
  it("renders Pi 1 staleness incidents, signed Nucleus receipts, and cyber findings alongside Pi receipts", async () => {
    const now = new Date().toISOString();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        capturedAt: now,
        freshnessSeconds: 150,
        events: [
          { sourceClass: "pi1_telemetry_incident", recordId: "inc-1", recordedAt: now, trust: "server_recorded_staleness_incident", publicNodeId: "pi1-sovereign" },
          { sourceClass: "pi1_nucleus_receipt", recordId: "nuc-1", recordedAt: now, trust: "ed25519_signed_nucleus_receipt", nodeId: "pi1-encoder", receiptHash: "b".repeat(64) },
          { sourceClass: "cyber_finding", recordId: "cf-1", recordedAt: now, trust: "project_owner_cyber_finding" },
        ],
        gaps: [],
      }),
    }));
    render(<LocalPiGovernanceTelemetry />);
    expect(await screen.findByText(/pi1_telemetry_incident/)).toBeTruthy();
    expect(screen.getByText(/pi1_nucleus_receipt/)).toBeTruthy();
    expect(screen.getByText(/· cyber_finding/)).toBeTruthy();
  });
  it("distinguishes denied or unavailable requests from an empty receipt history", async () => {
    for (const status of [401, 403, 404, 503]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status }));
      render(<LocalPiGovernanceTelemetry />);
      expect((await screen.findByRole("alert")).textContent).toContain(`HTTP ${status}`);
      expect(screen.queryByText(/No Pi governance records/)).toBeNull();
      cleanup();
    }
  });
  it("does not request before native session verification or without a stable user", () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    auth.apiSessionStatus = "loading";
    const view = render(<LocalPiGovernanceTelemetry />);
    expect(fetchMock).not.toHaveBeenCalled();
    auth.apiSessionStatus = "ready"; auth.userId = undefined;
    view.rerender(<LocalPiGovernanceTelemetry />);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("shows a bounded empty history without inventing Pi identities or authorizing enrollment", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...snapshot(), events: [] }) }));
    render(<LocalPiGovernanceTelemetry />);
    expect(await screen.findByText(/No Pi governance records/)).toBeTruthy();
    expect(screen.getByText(/does not prove the Pis are off or authorize re-enrollment/)).toBeTruthy();
  });
  it("rejects malformed response envelopes rather than displaying a false empty history", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ events: [] }) }));
    render(<LocalPiGovernanceTelemetry />);
    expect((await screen.findByRole("alert")).textContent).toContain("Invalid Pi governance response");
  });
  it("clears the old owner's records and ignores a late response after logout", async () => {
    let finish: (value: unknown) => void = () => {};
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => snapshot() })
      .mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<LocalPiGovernanceTelemetry />);
    await screen.findByText(/pi1-test/);
    auth.userId = "owner-b";
    view.rerender(<LocalPiGovernanceTelemetry />);
    await waitFor(() => expect(screen.queryByText(/pi1-test/)).toBeNull());
    auth.isSignedIn = false;
    view.rerender(<LocalPiGovernanceTelemetry />);
    await act(async () => { finish({ ok: true, json: async () => snapshot() }); });
    expect(screen.queryByText(/pi1-test/)).toBeNull();
  });
  it("polls every 30 seconds and stops after unmount", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot() });
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<LocalPiGovernanceTelemetry />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.unmount();
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
