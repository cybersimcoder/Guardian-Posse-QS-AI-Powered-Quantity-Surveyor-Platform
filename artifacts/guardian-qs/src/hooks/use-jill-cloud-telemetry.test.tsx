// @vitest-environment jsdom
import type { PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectJillCloudTelemetry, useJillCloudTelemetry } from "./use-jill-cloud-telemetry";

vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
const clients: QueryClient[] = [];
const request = vi.fn();
const iso = (offset = 0) => new Date(Date.now() + offset).toISOString();
export function cloudFixture() {
  return {
    schemaVersion: "gp.public-telemetry.v1", generatedAt: iso(), startedAt: iso(-90_000),
    windowSeconds: 900, environment: "Sandbox API host",
    scope: "Approved metadata from the shared durable 15-minute publication window. Runtime figures are from this API process.",
    runtime: { uptimeSeconds: 90, memoryMiB: 80, observedEvents: 999 },
    sources: [{ id: "cybersecurity", count: 9, state: "active", lastObservedAt: iso(-1000) }],
    events: [
      { kind: "cybersecurity", occurredAt: iso(-1000), decision: "HTTP 401", label: "PRIVATE-SENTINEL", id: "PRIVATE-SENTINEL" },
      { kind: "cybersecurity", occurredAt: iso(-2000), decision: "HTTP 200" },
      { kind: "governance", occurredAt: iso(-3000), decision: "DENIED", receipt: "PRIVATE-SENTINEL" },
    ],
    accountEmail: "PRIVATE-SENTINEL", privateIp: "PRIVATE-SENTINEL", macAddress: "PRIVATE-SENTINEL",
  };
}
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...renderHook(useJillCloudTelemetry, { wrapper }), client };
}
beforeEach(() => {
  request.mockReset().mockImplementation(async () => new Response(JSON.stringify(cloudFixture())));
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("bounded public cloud projection", () => {
  it("separates the window count from the limited response sample and removes all unused fields", () => {
    const value = projectJillCloudTelemetry(cloudFixture());
    expect(value.observationCount).toBe(9);
    expect(value.responses.map(response => response.status)).toEqual([401, 200]);
    expect(value.collectionScope).toBe("durable");
    expect(JSON.stringify(value)).not.toMatch(/PRIVATE-SENTINEL|accountEmail|privateIp|macAddress|receipt|memoryMiB|observedEvents/);
  });
  it("distinguishes process-only continuity from shared durable publication", () => {
    expect(projectJillCloudTelemetry({ ...cloudFixture(), scope: "Live metadata-only observations from this API process since startup; durable publication continuity is unavailable." }).collectionScope).toBe("process");
    expect(projectJillCloudTelemetry({ ...cloudFixture(), scope: "Future contract wording" }).collectionScope).toBe("unreported");
  });
  it.each([
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, schemaVersion: "wrong" }),
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, generatedAt: "invalid" }),
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, sources: [] }),
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, sources: [...value.sources, ...value.sources] }),
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, sources: [{ ...value.sources[0], count: 0 }] }),
    (value: ReturnType<typeof cloudFixture>) => ({ ...value, events: [{ ...value.events[0], decision: "ATTACK BLOCKED" }] }),
  ])("rejects malformed or contradictory observations %#", change => {
    expect(() => projectJillCloudTelemetry(change(cloudFixture()))).toThrow();
  });
});

describe("Jill cloud transport and freshness", () => {
  it("loads anonymous approved metadata without account/session transport or query selectors", async () => {
    const { result, client } = setup();
    expect(result.current.state).toBe("loading");
    await waitFor(() => expect(result.current.state).toBe("current"));
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0];
    expect(url).toBe("/api-server/api/public/landing-telemetry");
    expect(init).toMatchObject({ method: "GET", credentials: "omit", cache: "no-store", redirect: "error" });
    expect(init.headers).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(client.getQueryData(["jill-public-cloud-observations", url]))).not.toContain("PRIVATE-SENTINEL");
  });
  it("keeps a real empty window distinct from errors and loading", async () => {
    const value = cloudFixture();
    request.mockResolvedValue(new Response(JSON.stringify({ ...value, events: [],
      sources: [{ ...value.sources[0], count: 0, state: "awaiting_events", lastObservedAt: null }] })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("empty"));
    expect(result.current.snapshot?.observationCount).toBe(0);
  });
  it("marks a newly fetched old snapshot stale rather than resetting its freshness", async () => {
    request.mockResolvedValue(new Response(JSON.stringify({ ...cloudFixture(), generatedAt: iso(-60_000) })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("stale"));
    expect(result.current.staleReason).toBe("snapshot");
  });
  it("separates a fresh snapshot from stale source observations", async () => {
    const value = cloudFixture();
    request.mockResolvedValue(new Response(JSON.stringify({ ...value,
      sources: [{ ...value.sources[0], state: "stale", lastObservedAt: iso(-180_000) }] })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("stale"));
    expect(result.current.staleReason).toBe("source");
  });
  it("hides previous values after a failed refresh and recovers only after a successful read", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    request.mockImplementation(async () => new Response("PRIVATE-ERROR-BODY", { status: 503 }));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.snapshot).toBeNull();
    request.mockImplementation(async () => new Response(JSON.stringify(cloudFixture())));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.state).toBe("current"));
    expect(result.current.snapshot?.observationCount).toBe(9);
  });
  it("rejects malformed source responses without falling back to invented traffic", async () => {
    request.mockImplementation(async () => new Response(JSON.stringify({ rows: ["PRIVATE-SENTINEL"] })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.snapshot).toBeNull();
  });
  it("updates stale state when the client clock advances even without a new network response", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    now += 20_000;
    await waitFor(() => expect(result.current.state).toBe("stale"), { timeout: 2000 });
    expect(result.current.staleReason).toBe("snapshot");
  });
  it("polls at five-second intervals, never overlaps a pending read, and aborts on unmount", async () => {
    vi.useFakeTimers();
    request.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    const { unmount } = setup();
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(request).toHaveBeenCalledTimes(1);
    const signal = request.mock.calls[0][1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("stops a hung read after ten seconds", async () => {
    vi.useFakeTimers();
    request.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    const { result } = setup();
    const signal = request.mock.calls[0][1].signal;
    await act(async () => { await vi.advanceTimersByTimeAsync(10_050); });
    expect(signal.aborted).toBe(true);
    expect(result.current.state).toBe("failed");
  });
});
