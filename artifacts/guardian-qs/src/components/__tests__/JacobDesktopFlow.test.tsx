// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const state = vi.hoisted(() => ({ auth: {} as Record<string, unknown>, local: false, packs: vi.fn() }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/api", () => ({ apiHeaders: () => ({ Authorization: `Bearer fixture-${state.auth.userId}` }) }));
vi.mock("@/lib/hubUrl", () => ({ isOfflineHub: () => state.local }));
vi.mock("@/lib/spiderclaw-request", () => ({ spiderclawRequest: (...args: unknown[]) => state.packs(...args) }));
vi.mock("@workspace/api-client-react", () => ({
  getGetNativeHubLogEvidenceQueryKey: () => ["/api/audit-evidence/native-logs"],
  useGetNativeHubLogEvidence: (options: any) => useQuery({
    ...options.query,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const response = await fetch("/api/audit-evidence/native-logs", { ...options.request, signal });
      if (!response.ok) throw new Error("Request denied");
      return response.json();
    },
  }),
}));
import { JacobDesktopFlow } from "../JacobDesktopFlow";

const body = (collectionAvailable = false, approved = false, quotaUsed = 0) => ({
  collectionAvailable, sources: [{ source: "api-server.log", approved }], quotaUsed, quotaLimit: 100,
});
const reply = (value: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(value), { status }));
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const loc = memoryLocation({ path: "/jacob" });
  const ui = () => <QueryClientProvider client={qc}><Router hook={loc.hook}><JacobDesktopFlow /></Router></QueryClientProvider>;
  const view = render(ui());
  return { qc, rerender: () => view.rerender(ui()) };
}
beforeEach(() => {
  Object.assign(state.auth, { isSignedIn: true, apiSessionStatus: "ready", userId: "one",
    userEmail: "one@fixture.test", authSource: "clerk", apiSessionEpoch: 1 });
  state.local = false;
  state.packs.mockReset();
  vi.stubGlobal("fetch", vi.fn(() => reply(body())));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Jacob desktop readiness", () => {
  it("does not query evidence or skills before sign-in", () => {
    state.auth.isSignedIn = false;
    mount();
    expect(screen.getByText("Sign in to check your collection status.")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    expect(state.packs).not.toHaveBeenCalled();
  });
  it("does not infer a live desktop from hosted collection history", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply(body(false, false, 7))));
    mount();
    expect(await screen.findByText("Open the installed desktop to collect local evidence.")).toBeTruthy();
    expect(screen.getByText(/7 retained batches across your installation history/)).toBeTruthy();
    expect(state.packs).not.toHaveBeenCalled();
    expect((fetch as any).mock.calls[0][0]).toBe("/api/audit-evidence/native-logs");
  });
  it("shows source approval and actual current packs without execution claims", async () => {
    state.local = true;
    state.auth.authSource = "platform";
    vi.stubGlobal("fetch", vi.fn(() => reply(body(true, true, 2))));
    state.packs.mockResolvedValue({ packs: [
      { id: "e", name: "Evidence collection", status: "current" },
      { id: "i", name: "Evidence intelligence", status: "current" },
      { id: "s", name: "Older pack", status: "stale" },
    ] });
    mount();
    expect(await screen.findByText(/2 current packs: Evidence collection, Evidence intelligence/)).toBeTruthy();
    expect(screen.getByText(/1 source approval recorded/)).toBeTruthy();
    expect(screen.getByText(/not proof that a model can execute it/)).toBeTruthy();
    expect(state.packs.mock.calls[0][0]).toBe("/skill-packs");
    expect((fetch as any).mock.calls.every(([, options]: any[]) => !options.method || options.method === "GET")).toBe(true);
  });
  it("requires source approval and does not auto-ingest missing packs", async () => {
    state.local = true; state.auth.authSource = "platform";
    vi.stubGlobal("fetch", vi.fn(() => reply(body(true))));
    state.packs.mockResolvedValue({ packs: [] });
    mount();
    expect(await screen.findByText(/No current skill packs reported/)).toBeTruthy();
    expect(screen.getByText(/Approve a source before collecting/)).toBeTruthy();
    expect(state.packs).toHaveBeenCalledTimes(1);
  });
  it("keeps skill visibility independent of an unavailable evidence source", async () => {
    state.local = true; state.auth.authSource = "platform";
    vi.stubGlobal("fetch", vi.fn(() => reply({}, 503)));
    state.packs.mockResolvedValue({ packs: [{ id: "e", name: "Evidence review", status: "current" }] });
    mount();
    expect(await screen.findByText(/1 current pack: Evidence review/)).toBeTruthy();
    expect(await screen.findByText(/Status unavailable/)).toBeTruthy();
  });
  it("reports invalid or denied status instead of inventing ready state", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ collectionAvailable: true })));
    mount();
    expect(await screen.findByText(/Status unavailable/)).toBeTruthy();
    expect(screen.queryByText(/retained batches across/)).toBeNull();
    expect(state.packs).not.toHaveBeenCalled();
  });
  it("hides retained status after a denied refresh", async () => {
    let denied = false;
    vi.stubGlobal("fetch", vi.fn(() => denied ? reply({}, 403) : reply(body(true, true, 11))));
    const { qc } = mount();
    await screen.findByText(/11 retained batches/);
    denied = true;
    await act(async () => { await qc.invalidateQueries(); });
    expect(await screen.findByText(/Status unavailable/)).toBeTruthy();
    expect(screen.queryByText(/11 retained batches/)).toBeNull();
  });
  it("does not display a previous account's late response", async () => {
    let resolve: (value: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn()
      .mockImplementationOnce(() => new Promise<Response>(r => { resolve = r; }))
      .mockImplementation(() => reply(body(false, false, 3))));
    const { rerender } = mount();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    Object.assign(state.auth, { userId: "two", userEmail: "two@fixture.test", apiSessionEpoch: 2 });
    rerender();
    await screen.findByText(/3 retained batches/);
    await act(async () => { resolve(new Response(JSON.stringify(body(true, true, 99)))); });
    expect(screen.queryByText(/99 retained batches/)).toBeNull();
  });
});
