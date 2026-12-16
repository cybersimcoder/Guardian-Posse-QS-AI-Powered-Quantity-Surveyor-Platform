import { describe, expect, it, vi, afterEach } from "vitest";
import { exchangeApiSession } from "./apiSessionExchange";
afterEach(() => vi.useRealTimers());
const args = () => ({
  identity: "verified-session-a", getIdentity: () => "verified-session-a",
  expectedUserId: "user_fixture", expectedSessionId: "sess_fixture",
  getToken: async () => "fixture-provider-token", url: "/api/auth/clerk-exchange",
});
describe("verified API session recovery", () => {
  it("never starts a late API request after the provider deadline expired", async () => {
    vi.useFakeTimers();
    let resolve!: (token: string) => void;
    const send = vi.fn();
    const result = exchangeApiSession({ ...args(), timeoutMs: 10, fetcher: send,
      getToken: () => new Promise<string>(done => { resolve = done; }) });
    const assertion = expect(result).rejects.toMatchObject({ code: "api_unavailable" });
    await vi.advanceTimersByTimeAsync(11); await assertion;
    resolve("late-fixture-provider-token"); await Promise.resolve(); await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
  });
  it("exchanges the selected bearer with same-origin transport and matching identity", async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      token: "fixture-api-token", clerkUserId: "user_fixture", clerkSessionId: "sess_fixture",
    })));
    expect(await exchangeApiSession({ ...args(), fetcher: send })).toBe("fixture-api-token");
    expect(send).toHaveBeenCalledWith("/api/auth/clerk-exchange", expect.objectContaining({
      credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { Authorization: "Bearer fixture-provider-token" },
    }));
  });
  it.each([[401, "session_expired"], [403, "access_denied"], [503, "api_unavailable"]])(
    "distinguishes HTTP %s without leaking provider details", async (status, code) => {
      await expect(exchangeApiSession({ ...args(), fetcher: vi.fn().mockResolvedValue(
        new Response("provider details must not be displayed", { status: Number(status) })) }))
        .rejects.toMatchObject({ code });
    });
  it("does not invent an API session when the provider has no identity token", async () => {
    const send = vi.fn();
    await expect(exchangeApiSession({ ...args(), getToken: async () => null, fetcher: send }))
      .rejects.toMatchObject({ code: "sign_in_required" });
    expect(send).not.toHaveBeenCalled();
  });
  it("rejects a late response after account switching or sign-out", async () => {
    let identity: string | null = "verified-session-a";
    const send = vi.fn(async () => {
      identity = null;
      return new Response(JSON.stringify({ token: "must-not-be-published" }));
    });
    await expect(exchangeApiSession({ ...args(), getIdentity: () => identity, fetcher: send }))
      .rejects.toMatchObject({ code: "identity_changed" });
  });
  it("bounds a stuck provider as well as a stuck API response", async () => {
    vi.useFakeTimers();
    const result = exchangeApiSession({ ...args(), getToken: () => new Promise(() => {}), timeoutMs: 10 });
    const assertion = expect(result).rejects.toMatchObject({ code: "api_unavailable" });
    await vi.advanceTimersByTimeAsync(11);
    await assertion;
  });
  it("rejects a successful HTTP response without a real transport token", async () => {
    await expect(exchangeApiSession({ ...args(),
      fetcher: vi.fn().mockResolvedValue(new Response('{"token":42}')) }))
      .rejects.toMatchObject({ code: "invalid_response" });
  });
  it.each([
    { clerkUserId: "other_user", clerkSessionId: "sess_fixture" },
    { clerkUserId: "user_fixture", clerkSessionId: "other_session" },
    {},
  ])("rejects mismatched or missing response identity: %j", async subject => {
    await expect(exchangeApiSession({ ...args(), fetcher: vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: "not-published", ...subject }))) }))
      .rejects.toMatchObject({ code: "identity_changed" });
  });
  it("does not send the bearer to a foreign exchange origin", async () => {
    const send = vi.fn();
    await expect(exchangeApiSession({ ...args(), url: "https://untrusted.example.test/api/auth/clerk-exchange",
      fetcher: send })).rejects.toMatchObject({ code: "access_denied" });
    expect(send).not.toHaveBeenCalled();
  });
});
