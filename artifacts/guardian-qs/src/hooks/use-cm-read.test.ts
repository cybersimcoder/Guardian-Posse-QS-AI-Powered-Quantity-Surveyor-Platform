import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useCmRead } from "./use-cm-read";

const auth = vi.hoisted(() => ({
  authSource: "clerk", userId: "read-fixture", userEmail: "reader@example.invalid",
  apiSessionEpoch: 1, isLoaded: true, isSignedIn: true, apiSessionStatus: "ready",
  getApiToken: vi.fn(async (): Promise<string | null> => "synthetic-read-token"),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
beforeEach(() => { auth.apiSessionStatus = "ready"; auth.apiSessionEpoch = 1; auth.getApiToken.mockResolvedValue("synthetic-read-token"); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("uses the current bearer with same-origin transport for an authenticated read", async () => {
  const fetcher = vi.fn(async () => Response.json([])); vi.stubGlobal("fetch", fetcher);
  const { result } = renderHook(() => useCmRead());
  expect(await result.current.json("/records")).toEqual([]);
  expect(fetcher).toHaveBeenCalledWith("/records", expect.objectContaining({
    credentials: "same-origin", cache: "no-store", headers: { Authorization: "Bearer synthetic-read-token" },
  }));
});
it.each([401, 403, 500, 503])("does not interpret HTTP %s as records or an empty list", async status => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "synthetic failure" }, { status })));
  const { result } = renderHook(() => useCmRead());
  await expect(result.current.json("/records")).rejects.toThrow(`HTTP ${status}`);
});
it("rejects a malformed successful collection", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "wrong shape" })));
  const { result } = renderHook(() => useCmRead());
  await expect(result.current.json("/records")).rejects.toThrow("invalid record");
});
it("does not dispatch without a verified token or ready session", async () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  auth.getApiToken.mockResolvedValue(null);
  const { result, rerender } = renderHook(() => useCmRead());
  await expect(result.current.json("/records")).rejects.toThrow("token");
  auth.apiSessionStatus = "pending"; rerender();
  expect(result.current.enabled).toBe(false);
  await expect(result.current.json("/records")).rejects.toThrow("session");
  expect(fetcher).not.toHaveBeenCalled();
});
it("refuses a session changed while token acquisition was pending", async () => {
  let release!: (value: string) => void;
  auth.getApiToken.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const { result, rerender } = renderHook(() => useCmRead());
  const pending = result.current.json("/records");
  const oldScope = result.current.scope;
  auth.apiSessionEpoch++; rerender();
  expect(result.current.scope).not.toBe(oldScope);
  release("synthetic-old-token");
  await expect(pending).rejects.toThrow("session");
  expect(fetcher).not.toHaveBeenCalled();
});
it("refuses an old-account response after a session change", async () => {
  let release!: (value: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise(resolve => { release = resolve; })));
  const { result, rerender } = renderHook(() => useCmRead());
  const pending = result.current.json("/records");
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  auth.apiSessionEpoch++; rerender(); release(Response.json([{ private: "old fixture" }]));
  await expect(pending).rejects.toThrow("session");
});
it("requires Markdown rather than downloading an HTML login page", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("login", { headers: { "content-type": "text/html" } })));
  const { result } = renderHook(() => useCmRead());
  await expect(result.current.markdown("/export")).rejects.toThrow("Markdown");
});
