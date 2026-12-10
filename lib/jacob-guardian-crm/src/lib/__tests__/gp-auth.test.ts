import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GP_SESSION_TOKEN_KEY,
  getGpAuthState,
  getGpSessionToken,
  isGpTokenValidForSubject,
  isConfirmedClerkActorChange,
  setClerkAuthMode,
  setClerkIdentityLoaded,
  retryClerkSession,
  CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS,
} from "../gp-auth";
import { CRM_SESSION_EXCHANGE_TIMEOUT_MS } from "../crm-session-exchange";

function jwt(subject: string, expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "none" })}.${encode({ source: "clerk", clerkUserId: subject, exp: expiresAt })}.signature`;
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  setClerkAuthMode(false);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("CRM canonical API session", () => {
  it("keeps a 30-day session usable for contacts without overflowing browser timers", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-04T00:00:00.000Z"));
    const browserMax = 2_147_483_647;
    const nativeTimer = globalThis.setTimeout;
    const timers = vi.spyOn(globalThis, "setTimeout").mockImplementation((handler, delay, ...args) =>
      Reflect.apply(nativeTimer, globalThis, [handler, Number(delay) > browserMax ? 1 : delay, ...args]));
    const lifetime = 30 * 86_400;
    const token = jwt("user_live_sales", Math.floor(Date.now() / 1000) + lifetime);
    const fetchMock = vi.fn(async () => ({
      ok: true, json: async () => ({ token: jwt("user_live_sales", Math.floor(Date.now() / 1000) + lifetime) }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_live_sales");
    await vi.advanceTimersByTimeAsync(100);
    expect(getGpSessionToken()).toBe(token);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(timers.mock.calls.every(([, delay]) => Number(delay) <= browserMax)).toBe(true);
    await vi.advanceTimersByTimeAsync(browserMax - 100);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(lifetime * 1000 - 30_000 - browserMax);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getGpAuthState().status).toBe("ready");
    expect(getGpSessionToken()).not.toBeNull();
  });

  it("clears actor caches only on confirmed account changes, not transient SDK loading", () => {
    expect(isConfirmedClerkActorChange(false, "actor-a", null)).toBe(false);
    expect(isConfirmedClerkActorChange(true, "actor-a", "actor-a")).toBe(false);
    expect(isConfirmedClerkActorChange(true, undefined, "actor-a")).toBe(false);
    expect(isConfirmedClerkActorChange(true, "actor-a", "actor-b")).toBe(true);
    expect(isConfirmedClerkActorChange(true, "actor-a", null)).toBe(true);
  });
  it("migrates the legacy key to the shared canonical session key", () => {
    const legacy = jwt("user_legacy");
    localStorage.setItem("gp_token", legacy);

    expect(getGpSessionToken()).toBe(legacy);
    expect(localStorage.getItem(GP_SESSION_TOKEN_KEY)).toBe(legacy);
    expect(localStorage.getItem("gp_token")).toBeNull();
  });

  it("requires an unexpired JWT bound to the active Clerk subject", () => {
    const valid = jwt("user_alice");
    expect(isGpTokenValidForSubject(valid, "user_alice")).toBe(true);
    expect(isGpTokenValidForSubject(valid, "user_bob")).toBe(false);
    expect(isGpTokenValidForSubject(jwt("user_alice", Math.floor(Date.now() / 1000) - 1), "user_alice")).toBe(false);
  });

  it("holds the previous actor's token while Clerk is loading and exchanges only the verified cookie", async () => {
    const priorActorToken = jwt("user_prior");
    const activeActorToken = jwt("user_active");
    localStorage.setItem("gp_session_token", priorActorToken);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
      ok: true,
      json: async () => ({ token: activeActorToken }),
      requestInit: init,
    }));
    vi.stubGlobal("fetch", fetchMock);

    setClerkAuthMode(true);
    setClerkIdentityLoaded(false, "user_active");
    expect(getGpSessionToken()).toBeNull();
    expect(getGpAuthState().status).toBe("loading");

    setClerkIdentityLoaded(true, "user_active");
    await vi.waitFor(() => expect(getGpSessionToken()).toBe(activeActorToken));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, request] = fetchMock.mock.calls[0] as unknown as [RequestInfo | URL, RequestInit];
    expect(request.method).toBe("POST");
    expect(request.credentials).toBe("same-origin");
    expect(request.body).toBeUndefined();
    expect(request.headers).toBeUndefined();
    expect(localStorage.getItem("gp_token")).toBeNull();
  });

  it("clears the actor token on Clerk sign-out", async () => {
    const token = jwt("user_active");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ token }) })));
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_active");
    await vi.waitFor(() => expect(getGpSessionToken()).toBe(token));

    setClerkIdentityLoaded(true, null);
    expect(getGpSessionToken()).toBeNull();
    expect(localStorage.getItem(GP_SESSION_TOKEN_KEY)).toBeNull();
    expect(getGpAuthState().status).toBe("signed-out");
  });

  it("authenticates the exchange with the SDK session but exposes only the subject-bound API token", async () => {
    const token = jwt("user_active");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ token }) }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_active", async () => "synthetic-clerk-session");
    await vi.waitFor(() => expect(getGpSessionToken()).toBe(token));
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST", credentials: "same-origin", headers: { Authorization: "Bearer synthetic-clerk-session" },
    });
    expect(getGpSessionToken()).not.toBe("synthetic-clerk-session");
  });

  it("finishes stalled requests with a bounded error and recovers through explicit retry", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_active");
    await vi.advanceTimersByTimeAsync(CRM_SESSION_EXCHANGE_TIMEOUT_MS * 3 + 3000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getGpAuthState().status).toBe("error");
    expect(getGpAuthState().error).toMatch(/timed out/i);
    expect(getGpSessionToken()).toBeNull();
    await vi.advanceTimersByTimeAsync(4001);
    const token = jwt("user_active");
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => ({ token }) }));
    retryClerkSession();
    await vi.advanceTimersByTimeAsync(0);
    expect(getGpSessionToken()).toBe(token);
  });

  it("bounds pending SDK credentials and discards them when the actor changes", async () => {
    vi.useFakeTimers();
    let resolveCredential!: (value: string) => void;
    const pending = new Promise<string>(resolve => { resolveCredential = resolve; });
    const token = jwt("user_new");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ token }) }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_prior", () => pending);
    setClerkIdentityLoaded(true, "user_new", async () => "new-synthetic-session");
    await vi.advanceTimersByTimeAsync(0);
    resolveCredential("prior-synthetic-session");
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getGpSessionToken()).toBe(token);
  });

  it("bounds response parsing as well as the network request", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: () => new Promise(() => {}) })));
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_active");
    await vi.advanceTimersByTimeAsync(CRM_SESSION_EXCHANGE_TIMEOUT_MS * 3 + 3000);
    expect(getGpAuthState().status).toBe("error");
    expect(getGpSessionToken()).toBeNull();
  });

  it("does not wait forever for the sign-in SDK credential", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    setClerkIdentityLoaded(true, "user_active", () => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(CRM_SESSION_EXCHANGE_TIMEOUT_MS * 3 + 3000);
    expect(getGpAuthState().status).toBe("error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("bounds initial identity loading without trusting a stored previous-actor token", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.setItem(GP_SESSION_TOKEN_KEY, jwt("previous_actor"));
    setClerkAuthMode(true);
    await vi.advanceTimersByTimeAsync(CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS + 1);
    expect(getGpAuthState().status).toBe("error");
    expect(getGpAuthState().error).toMatch(/sign-in service.*loading/i);
    expect(getGpSessionToken()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    setClerkIdentityLoaded(false, null);
    expect(getGpAuthState().status).toBe("error");
    retryClerkSession();
    expect(getGpAuthState().status).toBe("loading");
    await vi.advanceTimersByTimeAsync(CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS + 1);
    expect(getGpAuthState().status).toBe("error");
  });

  it("does not reset the identity deadline on repeated SDK loading notifications, and recovers when identity arrives", async () => {
    vi.useFakeTimers();
    const token = jwt("loaded_actor");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ token }) }));
    vi.stubGlobal("fetch", fetchMock);
    setClerkAuthMode(true);
    await vi.advanceTimersByTimeAsync(CRM_IDENTITY_BOOTSTRAP_TIMEOUT_MS - 1000);
    setClerkIdentityLoaded(false, null);
    await vi.advanceTimersByTimeAsync(1001);
    expect(getGpAuthState().status).toBe("error");
    setClerkIdentityLoaded(true, "loaded_actor", async () => "synthetic-credential");
    await vi.advanceTimersByTimeAsync(0);
    expect(getGpSessionToken()).toBe(token);
    expect(getGpAuthState().status).toBe("ready");
  });
});