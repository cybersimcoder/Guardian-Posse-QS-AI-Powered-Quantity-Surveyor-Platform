import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GP_SESSION_TOKEN_KEY,
  getGpAuthState,
  getGpSessionToken,
  isGpTokenValidForSubject,
  setClerkAuthMode,
  setClerkIdentityLoaded,
} from "../gp-auth";

function jwt(subject: string, expiresAt = Math.floor(Date.now() / 1000) + 3600) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "none" })}.${encode({ source: "clerk", clerkUserId: subject, exp: expiresAt })}.signature`;
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  setClerkAuthMode(false);
});

describe("CRM canonical API session", () => {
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
});