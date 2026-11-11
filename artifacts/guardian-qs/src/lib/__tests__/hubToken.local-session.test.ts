import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mode = vi.hoisted(() => ({ local: true, error: null as string | null }));
vi.mock("../hub-auth-mode", () => ({ hubAuth: mode }));
vi.mock("../api", () => ({ getApiBase: () => "" }));
import { exchangeHubToken, getHubToken, hubFetch } from "../hubToken";

beforeEach(() => {
  localStorage.clear();
  mode.local = true;
  mode.error = null;
});
afterEach(() => vi.unstubAllGlobals());
describe("Hub tool authentication stays in its own identity scope", () => {
  it("uses the native account token rather than a retained hosted token", async () => {
    localStorage.setItem("platform_token", "synthetic-local");
    localStorage.setItem("gp_token", "synthetic-hosted");
    const fetcher = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await hubFetch("/api/hub-provision/status", {}, "unrelated-clerk-id");
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get("Authorization")).toBe("Bearer synthetic-local");
  });
  it("does not fall back to a hosted token when native login is missing", () => {
    localStorage.setItem("gp_token", "synthetic-hosted");
    expect(getHubToken()).toBeNull();
  });
  it.each([401, 403])("does not exchange a local user for Clerk authority on HTTP %i", async status => {
    localStorage.setItem("platform_token", "synthetic-local");
    const fetcher = vi.fn(async () => new Response(null, { status }));
    vi.stubGlobal("fetch", fetcher);
    expect((await hubFetch("/api/hub-provision/status", {}, "local-user-id")).status).toBe(status);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await exchangeHubToken("local-user-id")).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("preserves hosted token selection for hosted tools", () => {
    mode.local = false;
    localStorage.setItem("platform_token", "synthetic-local");
    localStorage.setItem("gp_token", "synthetic-hosted");
    expect(getHubToken()).toBe("synthetic-hosted");
  });
  it("does not expose a retained token when login configuration is invalid", () => {
    mode.error = "Invalid login configuration";
    localStorage.setItem("gp_token", "synthetic-hosted");
    expect(getHubToken()).toBeNull();
  });
});
