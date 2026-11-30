// @vitest-environment jsdom
import React from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const auth = vi.hoisted(() => ({ isSignedIn: true, apiSessionStatus: "ready", userId: "a", authSource: "clerk", apiSessionEpoch: 1 }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));
import { useGetProjects } from "./use-guardian-fabric";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); auth.isSignedIn = true; auth.userId = "a"; auth.apiSessionEpoch = 1; });
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useGetProjects(), { wrapper: ({ children }: React.PropsWithChildren) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
}
describe("Fabric project admission", () => {
  it("withdraws retained project data after a failed refetch", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('[{"id":7,"name":"Private"}]'));
    vi.stubGlobal("fetch", fetcher);
    const { result } = mount();
    await waitFor(() => expect(result.current.data?.[0].id).toBe(7));
    fetcher.mockResolvedValue(new Response('{"error":"denied"}', { status: 403 }));
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
  it("hides retained projects immediately when the session is no longer ready", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('[{"id":7}]')));
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.data?.[0].id).toBe(7));
    auth.isSignedIn = false;
    rerender();
    expect(result.current.data).toBeUndefined();
  });
  it("rejects a malformed successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"projects":[]}')));
    const { result } = mount();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
