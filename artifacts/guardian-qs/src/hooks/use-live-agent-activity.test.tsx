import type { PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectAgentActivity, useLiveAgentActivity } from "./use-live-agent-activity";

const state = vi.hoisted(() => ({ auth: {} as Record<string, unknown> }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
const request = vi.fn();
const token = vi.fn();
const clients: QueryClient[] = [];
const iso = (offset = 0) => new Date(Date.now() + offset).toISOString();
function activityFixture() {
  return {
    checkedAt: iso(), from: iso(-86_400_000), scope: "Your verified session on this API host", hasMore: false,
    entries: [{ id: "inference:1", source: "inference", agent: "Jacob", occurredAt: iso(), recordedAt: iso(),
      title: "Jacob: CMMC evidence assistance", summary: "A model response was retained as hash-only evidence.",
      outcome: "output-recorded", evidenceRef: "inference-audit:1", verification: "not-checked",
      durationMs: 20, governanceLinked: true }],
    sources: [
      { id: "api-request", label: "Agent requests", state: "available", detail: "Scoped request records." },
      { id: "inference", label: "Retained execution", state: "available", detail: "Scoped metadata." },
    ],
    limitations: ["This is a bounded read, not proof every action was captured."],
  };
}
beforeEach(() => {
  request.mockReset(); token.mockReset().mockResolvedValue("synthetic-session");
  state.auth = { authSource: "clerk", userId: "synthetic-a", apiSessionIdentity: "a:session", apiSessionEpoch: 1,
    isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", getApiToken: token };
  request.mockImplementation(async () => new Response(JSON.stringify(activityFixture()), { status: 200 }));
  vi.stubGlobal("fetch", request);
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.useRealTimers(); vi.unstubAllGlobals(); });
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...renderHook(useLiveAgentActivity, { wrapper }), client };
}
describe("account-scoped live agent activity", () => {
  it("uses the existing contract, verified bearer and same-origin path with no persisted cache", async () => {
    const { result, client } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    expect(request).toHaveBeenCalledWith("/api-server/api/log-agg/agent-activity?hours=24&limit=100",
      expect.objectContaining({ method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer synthetic-session" }, signal: expect.any(AbortSignal) }));
    expect(client.getQueryCache().getAll()[0].queryKey).not.toContain("synthetic-session");
  });
  it("keeps same-origin Preview access without replacing verified API authority", async () => {
    request.mockImplementation(async (_url, init: RequestInit) => {
      // Model the existing Preview transport boundary, independently of the
      // application API's account-bound bearer verification.
      if (init.credentials !== "same-origin") throw new TypeError("Preview access unavailable");
      if ((init.headers as Record<string, string>).Authorization !== "Bearer synthetic-session")
        return new Response("Unauthorized", { status: 401 });
      return new Response(JSON.stringify(activityFixture()), { status: 200 });
    });
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    expect(result.current.feed?.entries[0].id).toBe("inference:1");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1].redirect).toBe("error");
  });
  it("polls automatically, pauses interval reads and supports explicit refresh while paused", async () => {
    vi.useFakeTimers();
    const { result } = setup();
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(result.current.state).toBe("current");
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(request).toHaveBeenCalledTimes(2);
    act(() => result.current.onTogglePause());
    const count = request.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(request).toHaveBeenCalledTimes(count);
    act(() => result.current.onRefresh());
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(request).toHaveBeenCalledTimes(count + 1);
    act(() => result.current.onTogglePause());
    expect(result.current.paused).toBe(false);
  });
  it("hides prior values on a failed refresh and recovers with a new successful read", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    request.mockResolvedValueOnce(new Response("private failure", { status: 503 }));
    act(() => result.current.onRefresh());
    await waitFor(() => expect(result.current.state).toBe("unavailable"));
    expect(result.current.feed).toBeUndefined();
    act(() => result.current.onRefresh());
    await waitFor(() => expect(result.current.state).toBe("current"));
  });
  it("drops old account data immediately on identity changes, even while the new read is pending", async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    request.mockImplementationOnce((_, init) => new Promise((__, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("cancelled")));
    }));
    state.auth = { ...state.auth, userId: "synthetic-b", apiSessionIdentity: "b:session" };
    rerender();
    expect(result.current.feed).toBeUndefined();
    expect(result.current.state).toBe("loading");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });
  it.each(["loading", "error"])("never reads or displays cached records when API session is %s", async apiSessionStatus => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.state).toBe("current"));
    state.auth = { ...state.auth, apiSessionStatus };
    rerender();
    expect(result.current.feed).toBeUndefined();
    expect(result.current.state).toBe(apiSessionStatus === "loading" ? "loading" : "session-error");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("does not make an anonymous activity request or treat an unverified session as empty", () => {
    state.auth = { ...state.auth, isSignedIn: false };
    const { result } = setup();
    expect(result.current.state).toBe("session-error");
    expect(request).not.toHaveBeenCalled();
  });
  it("preserves partial source failures and old snapshot time instead of calling them current", async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ ...activityFixture(), checkedAt: iso(-60_000) })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("stale"));
    const feed = activityFixture(); feed.sources[1].state = "unavailable";
    request.mockResolvedValueOnce(new Response(JSON.stringify(feed)));
    act(() => result.current.onRefresh());
    await waitFor(() => expect(result.current.feed?.sources[1].state).toBe("unavailable"));
    expect(result.current.state).toBe("stale");
  });
  it("never treats two unreadable sources as a successfully empty history", async () => {
    const fixture = activityFixture();
    request.mockResolvedValueOnce(new Response(JSON.stringify({ ...fixture, entries: [],
      sources: fixture.sources.map(source => ({ ...source, state: "unavailable" })) })));
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("unavailable"));
  });
  it("does not issue requests when the verified token is missing", async () => {
    token.mockResolvedValue(null);
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toBe("unavailable"));
    expect(request).not.toHaveBeenCalled();
  });
  it("bounds even a stalled session-token lookup to ten seconds", async () => {
    vi.useFakeTimers();
    token.mockImplementationOnce(() => new Promise(() => {}));
    const { result } = setup();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_050); });
    expect(result.current.state).toBe("unavailable");
    expect(request).not.toHaveBeenCalled();
  });
  it("cancels its active request and polling on unmount", async () => {
    request.mockImplementationOnce((_, init) => new Promise((__, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("cancelled")));
    }));
    const { unmount } = setup();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    const signal = request.mock.calls[0][1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
describe("activity metadata validation", () => {
  it("drops undeclared payload fields, including possible prompts", () => {
    const fixture = activityFixture();
    const result = projectAgentActivity({ ...fixture, prompt: "DO_NOT_CACHE",
      entries: [{ ...fixture.entries[0], rawOutput: "DO_NOT_CACHE" }] });
    expect(JSON.stringify(result)).not.toContain("DO_NOT_CACHE");
  });
  it.each([
    {}, { ...activityFixture(), checkedAt: "invalid" }, { ...activityFixture(), sources: [] },
    { ...activityFixture(), entries: [{ ...activityFixture().entries[0], outcome: "executed" }] },
    { ...activityFixture(), sources: [activityFixture().sources[0], activityFixture().sources[0]] },
  ])("rejects malformed or overclaiming activity %#", value => {
    expect(() => projectAgentActivity(value)).toThrow();
  });
});
