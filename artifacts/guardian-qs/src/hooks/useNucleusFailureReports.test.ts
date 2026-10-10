import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNucleusFailureReports } from "./useNucleusFailureReports";
import { localFailure } from "@/lib/nucleusFailureReports";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
const auth = { isSignedIn: true, userId: "fixture-a", authSource: "platform", getApiToken: async () => "fixture-token" };
const observation = {
  attemptId: "12345678-1234-4234-8234-123456789abc", source: "native-host-telemetry" as const,
  codec: "field" as const, operation: "encode" as const, stage: "transport" as const,
  errorCode: "TRANSPORT_UNAVAILABLE" as const, httpStatus: null, durationMs: 123,
  inputBytes: null, payloadBytes: null, inputSha256: null, payloadSha256: null,
};
const retained = { ...localFailure(observation), retention: "RETAINED", recordedAt: "2026-10-07T12:00:00Z" };
const reply = (body: any, ok = true) => ({ ok, json: async () => body });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("automatic failure report lifecycle", () => {
  it("bounds a stuck session lookup without silently discarding the failure", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useNucleusFailureReports({
      ...auth, getApiToken: () => new Promise<string>(() => {}),
    }));
    act(() => result.current.record(observation));
    expect(result.current.reports[0]?.retention).toBe("PENDING");
    await act(async () => { await vi.advanceTimersByTimeAsync(8001); });
    expect(result.current.reports[0]?.retention).toBe("UNCONFIRMED");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("creates and retains an actual browser failure and reloads it across a page remount", async () => {
    let saved = false;
    const fetcher = vi.fn(async (_url: unknown, init: any) => {
      if (init.method === "POST") { saved = true; expect(JSON.parse(init.body)).toEqual(observation); return reply(retained); }
      return reply({ reports: saved ? [retained] : [] });
    });
    vi.stubGlobal("fetch", fetcher);
    const first = renderHook(() => useNucleusFailureReports(auth));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    act(() => first.result.current.record(observation));
    await waitFor(() => expect(first.result.current.reports[0]?.retention).toBe("RETAINED"));
    first.unmount();
    const next = renderHook(() => useNucleusFailureReports(auth));
    await waitFor(() => expect(next.result.current.reports[0]?.retention).toBe("RETAINED"));
  });
  it("leaves a downloadable unconfirmed report when API retention fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: any) =>
      reply(init.method === "GET" ? { reports: [] } : {}, init.method === "GET")));
    const { result } = renderHook(() => useNucleusFailureReports(auth));
    act(() => result.current.record(observation));
    await waitFor(() => expect(result.current.reports[0]?.retention).toBe("UNCONFIRMED"));
    expect(result.current.reports[0]?.document.observation.inputBytes).toBeNull();
  });
  it("clears another actor's reports and ignores their late storage reply", async () => {
    let finish!: (value: any) => void;
    vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: any) => init.method === "POST"
      ? new Promise(resolve => { finish = resolve; }) : reply({ reports: [] })));
    const { result, rerender } = renderHook(a => useNucleusFailureReports(a), { initialProps: auth });
    act(() => result.current.record(observation));
    await waitFor(() => expect(finish).toBeDefined());
    rerender({ ...auth, userId: "fixture-b" });
    act(() => finish(reply(retained)));
    await waitFor(() => expect(result.current.reports).toHaveLength(0));
  });
});
