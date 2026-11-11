import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const auth = vi.hoisted(() => ({ local: true }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { get local() { return auth.local; }, error: null } }));
import { NativeBridgeResults } from "./NativeBridgeResults";

const job = (jobId: string, phase: string, extra = {}) => ({ jobId, action: "nc2.roundtrip", phase, timestamp: "2025-01-01T00:00:00Z",
  inputSha256: "a".repeat(64), inputBytes: 10, encodedBytes: 4, encodedSha256: "b".repeat(64), ticketHash: "c".repeat(64),
  receiptHash: "d".repeat(64), signatureVerified: false, processTerminationVerified: null, reason: null, ...extra });
const body = (jobs: unknown[], status = "available") => ({ schema: "gp.rtos.hub.live-results.v1", identityDomain: "platform",
  capturedAt: "2025-01-01T00:00:05Z", status, productionReady: false, reason: null,
  bridges: status === "available" ? [{ projectId: 7, nodeId: "n1", state: "available", reason: null, jobs, capturedAt: "2025-01-01T00:00:05Z" }] : [] });
const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });

beforeEach(() => { auth.local = true; localStorage.setItem("platform_token", "tok"); });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("NativeBridgeResults", () => {
  it("hosted: says unavailable and never fetches", () => {
    auth.local = false; const f = vi.fn(); vi.stubGlobal("fetch", f);
    render(<NativeBridgeResults />);
    expect(screen.getByTestId("native-bridge-hosted").textContent).toMatch(/unavailable/);
    expect(f).not.toHaveBeenCalled();
  });
  it("sends bearer only, credentials omit; distinguishes outcomes", async () => {
    const f = vi.fn().mockResolvedValue(ok(body([
      job("j1", "completed", { signatureVerified: true, processTerminationVerified: true }),
      job("j2", "expired"), job("j3", "interrupted")])));
    vi.stubGlobal("fetch", f);
    render(<NativeBridgeResults />);
    await screen.findByTestId("native-job-j1");
    expect(f.mock.calls[0][0]).toBe("/api/platform/hub-governor/native-results");
    expect(f.mock.calls[0][1].credentials).toBe("omit");
    expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
    expect(screen.getByTestId("native-job-j1").textContent).toMatch(/Signed completion/);
    expect(screen.getByTestId("native-job-j2").textContent).toMatch(/Expired/);
    expect(screen.getByTestId("native-job-j3").textContent).toMatch(/unknown stop/);
    expect(screen.getByTestId("native-bridge-not-ready")).toBeTruthy();
  });
  it("shows truncation, null denial bytes and approval-vs-result distinction", async () => {
    const b = body([job("d1", "denied", { inputSha256: null, inputBytes: null, receiptHash: null }),
      job("q1", "queued", { receiptHash: null, signatureVerified: true })]);
    (b.bridges[0] as any).truncated = true; (b.bridges[0] as any).totalJobs = 250;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(b)));
    render(<NativeBridgeResults />);
    await screen.findByTestId("native-job-d1");
    expect(screen.getByTestId("native-job-d1").textContent).toMatch(/n\/a\/4/);
    expect(screen.getByTestId("native-job-d1").textContent).not.toMatch(/\b0\/4/);
    expect(screen.getByTestId("native-job-q1").textContent).toMatch(/not a signed execution result/);
    expect(screen.getByTestId("native-bridge-truncated-7-n1").textContent).toMatch(/2 of 250/);
  });
  it("unconfigured shows unavailable, no counts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(body([], "unconfigured"))));
    render(<NativeBridgeResults />);
    expect((await screen.findByTestId("native-bridge-unconfigured")).textContent).toMatch(/unavailable/);
  });
  it("transient error keeps data visibly stale; 401 clears it", async () => {
    const f = vi.fn().mockResolvedValueOnce(ok(body([job("j1", "queued")])))
      .mockResolvedValueOnce(new Response("x", { status: 503 }))
      .mockResolvedValueOnce(new Response("x", { status: 401 }));
    vi.stubGlobal("fetch", f);
    render(<NativeBridgeResults />);
    await screen.findByTestId("native-job-j1");
    fireEvent.click(screen.getByTestId("native-bridge-refresh"));
    await waitFor(() => expect(screen.getByTestId("native-bridge-freshness").textContent).toMatch(/STALE/));
    expect(screen.getByTestId("native-job-j1")).toBeTruthy();
    fireEvent.click(screen.getByTestId("native-bridge-retry"));
    await waitFor(() => expect(screen.queryByTestId("native-job-j1")).toBeNull());
    expect(screen.getByTestId("native-bridge-error").textContent).toMatch(/401/);
  });
  it("polls every 5s while visible only; clears on token change", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const f = vi.fn().mockImplementation(async () => ok(body([job("j1", "queued")])));
    vi.stubGlobal("fetch", f);
    render(<NativeBridgeResults />);
    await screen.findByTestId("native-job-j1");
    const n = f.mock.calls.length;
    await act(async () => { vi.advanceTimersByTime(5100); });
    expect(f.mock.calls.length).toBeGreaterThan(n);
    const m = f.mock.calls.length;
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    await act(async () => { vi.advanceTimersByTime(10200); });
    expect(f.mock.calls.length).toBe(m);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    localStorage.removeItem("platform_token");
    await act(async () => { window.dispatchEvent(new Event("storage")); });
    await waitFor(() => expect(screen.queryByTestId("native-job-j1")).toBeNull());
    expect(screen.getByTestId("native-bridge-signed-out")).toBeTruthy();
  });
});
