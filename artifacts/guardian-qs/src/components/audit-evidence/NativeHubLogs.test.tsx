import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer synthetic" }) }));
import { NativeHubLogs } from "./NativeHubLogs";
let state: any, posts: Array<{ url: string; body: any }>, fail: boolean;
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
beforeEach(() => {
  fail = false; posts = [];
  state = { collectionAvailable: true, installationId: "synthetic-installation", directory: "/native/logs",
    quotaUsed: 0, quotaLimit: 100, sources: [{ source: "api-server", approved: false }],
    batches: [], truncated: false, latestCollection: null, gaps: ["Physical restart not qualified. Remote Pi not collected."] };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return response(state);
    const body = JSON.parse(init.body as string);
    posts.push({ url, body });
    if (fail) return response({ error: "Owner authorization denied" }, 403);
    if (url.endsWith("/approval")) { state.sources[0].approved = body.approved; return response(state); }
    state.quotaUsed = 1;
    state.batches = [{ id: "b1", source: "api-server", installation_id: "synthetic-installation",
      status: "received", checksumVerified: true, signatureVerified: false, evidence: { identity: "1:2:3", startOffset: 0, endOffset: 12, remainingBytes: 0 } }];
    state.latestCollection = { results: [{ source: "api-server", status: "received" }], nativeRestartQualified: false };
    return response({ results: state.latestCollection.results });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><NativeHubLogs identity="synthetic-owner" /></QueryClientProvider>);
}
describe("explicit native log evidence controls", () => {
  it("requires reviewed consent, sends exact contract, collects and persists visible readback after remount", async () => {
    const first = mount();
    await screen.findByText("api-server.log");
    expect(screen.getByText("Collect approved logs once").closest("button")!.disabled).toBe(true);
    fireEvent.click(screen.getByText("Review approval"));
    expect(posts).toHaveLength(0);
    expect(screen.getByTestId("native-log-approval-confirm").textContent).toContain("/native/logs");
    fireEvent.click(screen.getByText("Approve this source"));
    await waitFor(() => expect(screen.queryByText("approved for this installation")).not.toBeNull());
    expect(posts[0]).toEqual({ url: "/api/audit-evidence/native-logs/approval", body: { source: "api-server", approved: true } });
    fireEvent.click(screen.getByText("Collect approved logs once"));
    await screen.findByText(/checksum readback matches/);
    expect(posts[1]).toEqual({ url: "/api/audit-evidence/native-logs/collect", body: {} });
    first.unmount(); mount();
    await screen.findByText(/checksum readback matches/);
    expect(screen.getByText(/signature not verified/)).toBeTruthy();
    fireEvent.click(screen.getByText("Revoke"));
    await waitFor(() => expect(screen.queryByText("not approved")).not.toBeNull());
    expect(posts[2].body).toEqual({ source: "api-server", approved: false });
    expect(screen.getByText(/checksum readback matches/)).toBeTruthy();
  });
  it("disables collection on hosted/unbound hosts without hiding real gaps", async () => {
    state.collectionAvailable = false; state.installationId = null; state.directory = null;
    mount(); await screen.findByText(/Collection disabled here/);
    expect(screen.getByText("Review approval").closest("button")!.disabled).toBe(true);
    expect(screen.getByText(/Physical restart not qualified/)).toBeTruthy();
  });
  it("keeps authorization failure explicit and does not optimistically mark consent", async () => {
    fail = true; mount(); await screen.findByText("Review approval");
    fireEvent.click(screen.getByText("Review approval")); fireEvent.click(screen.getByText("Approve this source"));
    await screen.findByText(/Not confirmed:.*403/);
    expect(screen.getByText("not approved")).toBeTruthy();
    expect(state.batches).toHaveLength(0);
  });
});
