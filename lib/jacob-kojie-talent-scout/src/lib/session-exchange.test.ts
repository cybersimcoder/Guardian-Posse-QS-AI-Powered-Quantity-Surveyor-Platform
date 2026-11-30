import { afterEach, describe, expect, it, vi } from "vitest";
import { exchangeWorkspaceSession } from "./session-exchange";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("Hosted workspace session exchange", () => {
  it("uses the Clerk cookie and returns only a validated session", async () => {
    const data = { token: "signed-session", email: "test@example.org", isAdmin: false };
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => data });
    vi.stubGlobal("fetch", fetcher);
    expect(await exchangeWorkspaceSession("/api", new AbortController().signal)).toEqual(data);
    expect(fetcher).toHaveBeenCalledWith("/api/auth/clerk-exchange", expect.objectContaining({
      credentials: "include", signal: expect.any(AbortSignal),
    }));
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
  it.each([
    { token: "", email: "test@example.org", isAdmin: true },
    { token: "token", email: "", isAdmin: true },
    { token: "token", email: "test@example.org", isAdmin: "true" },
    null,
  ])("rejects invalid grants rather than promoting them: %j", async data => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => data }));
    await expect(exchangeWorkspaceSession("/api", new AbortController().signal)).rejects.toThrow(/invalid session/);
  });
  it.each(["headers", "body"])("ends a hung %s request even if transport ignores cancellation", async phase => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => phase === "headers"
      ? new Promise(() => {}) : Promise.resolve({ ok: true, json: () => new Promise(() => {}) })));
    const result = exchangeWorkspaceSession("/api", new AbortController().signal);
    const check = expect(result).rejects.toThrow(/did not respond/);
    await vi.advanceTimersByTimeAsync(15_001);
    await check;
    expect(vi.getTimerCount()).toBe(0);
  });
  it("cancels an old identity check immediately", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise(() => {})));
    const controller = new AbortController();
    const check = expect(exchangeWorkspaceSession("/api", controller.signal)).rejects.toThrow(/cancelled/);
    controller.abort();
    await check;
  });
  it("makes backend startup failure explicit and permits a fresh retry", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "new", email: "test@example.org", isAdmin: true }) });
    vi.stubGlobal("fetch", fetcher);
    await expect(exchangeWorkspaceSession("/api", new AbortController().signal)).rejects.toThrow(/backend is unavailable/);
    expect((await exchangeWorkspaceSession("/api", new AbortController().signal)).isAdmin).toBe(true);
  });
});
