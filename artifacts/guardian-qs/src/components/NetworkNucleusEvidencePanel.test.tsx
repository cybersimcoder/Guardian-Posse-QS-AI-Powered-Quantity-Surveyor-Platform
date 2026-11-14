import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NetworkNucleusEvidencePanel } from "./NetworkNucleusEvidencePanel";

const tok = vi.hoisted(() => ({ v: "owner-token" }));
const session = vi.hoisted(() => ({ source: "platform" as "platform" | "clerk" }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ authSource: session.source, userId: "fixture-owner", isSignedIn: true,
    isLoaded: true, apiSessionStatus: "ready", userEmail: "fixture@local.invalid",
    reconnectApiSession: async () => {}, getApiToken: async () => "fixture-token" }),
}));
vi.mock("@/lib/api", () => ({
  getStoredToken: () => tok.v,
  getApiBase: () => "",
  apiHeaders: () => ({ "Content-Type": "application/json", Authorization: `Bearer ${tok.v}` }),
}));
const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
const rec = (o = {}) => ({
  id: "r1", observedAt: new Date().toISOString(), source: "mac-hub", codecProfile: "NC2-LZ77 v2",
  inputBytes: 100, codecBytes: 120, retainedBytes: 150, savedBytes: -20, savingsPercent: -20,
  inputSha256: "a", compressedSha256: "b", artifactSha256: "c", exactBytesVerified: true,
  custody: "local keyed", sourceSignature: "unsigned", pcmAcceptance: "not accepted", measurementScope: "bounded", ...o,
});
function mount(mode: "evidence" | "setup") {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={c}><NetworkNucleusEvidencePanel mode={mode} /></QueryClientProvider>);
}
afterEach(() => { tok.v = "owner-token"; session.source = "platform"; cleanup(); vi.unstubAllGlobals(); });

describe("NetworkNucleusEvidencePanel", () => {
  it("shows unavailable and empty states", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ available: false, reason: "Native Hub required", records: [] })));
    mount("evidence");
    expect(await screen.findByTestId("state-unavailable")).toBeTruthy();
    expect(screen.getByTestId("state-empty")).toBeTruthy();
  });
  it("shows retained records with negative savings and owner headers, omitting cookies", async () => {
    const f = vi.fn(async () => json({ available: true, reason: "", records: [rec()] }));
    vi.stubGlobal("fetch", f);
    mount("evidence");
    expect((await screen.findByTestId("text-savings-r1")).textContent).toContain("Negative payload savings");
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer owner-token");
  });
  it("sends confirmReadOnly true and refreshes", async () => {
    let n = 0;
    const f = vi.fn(async (_u: string, init?: RequestInit) => {
      if (init?.method === "POST") return json(rec());
      n++;
      return json({ available: true, reason: "", records: n > 1 ? [rec({ id: "r2", savedBytes: 5, savingsPercent: 5 })] : [] });
    });
    vi.stubGlobal("fetch", f);
    mount("setup");
    const btn = await screen.findByTestId("button-collect");
    fireEvent.click(btn);
    expect(f.mock.calls.filter(call => call[1]?.method === "POST")).toHaveLength(0);
    fireEvent.click(await screen.findByRole("button", { name: "Allow once" }));
    await waitFor(() => expect(screen.getByTestId("row-network-nucleus-r2")).toBeTruthy());
    const post = f.mock.calls.find(c => c[1]?.method === "POST")!;
    expect(JSON.parse(post[1]!.body as string)).toEqual({ confirmReadOnly: true });
  });
  it("does not show prior records after a session switch", async () => {
    const f = vi.fn(async (_u: string, init?: RequestInit) => {
      const a = new Headers(init?.headers).get("authorization");
      return a === "Bearer owner-token"
        ? json({ available: true, reason: "", records: [rec()] })
        : json({ available: true, reason: "", records: [] });
    });
    vi.stubGlobal("fetch", f);
    const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = () => <QueryClientProvider client={c}><NetworkNucleusEvidencePanel mode="evidence" /></QueryClientProvider>;
    const { rerender } = render(ui());
    await screen.findByTestId("row-network-nucleus-r1");
    tok.v = "other-token";
    rerender(ui());
    await waitFor(() => expect(screen.queryByTestId("row-network-nucleus-r1")).toBeNull());
  });
  it("renders 2-decimal signed percent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ available: true, reason: "", records: [rec({ savingsPercent: -20.456 })] })));
    mount("evidence");
    expect((await screen.findByTestId("text-savings-r1")).textContent).toContain("-20.46%");
  });
  it("links a fresh capture to selected retained context without reopening history", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const f = vi.fn(async (_url: string, options?: RequestInit) => options?.method === "POST"
      ? json(rec({ id: "new", previousRecordId: id }))
      : json({ available: true, reason: "", records: [rec({ id })] }));
    vi.stubGlobal("fetch", f); mount("setup");
    fireEvent.click(await screen.findByTestId(`button-restart-${id}`));
    fireEvent.click(await screen.findByRole("button", { name: "Allow once" }));
    await waitFor(() => expect(f.mock.calls.some(call => call[1]?.method === "POST")).toBe(true));
    expect(JSON.parse(f.mock.calls.find(call => call[1]?.method === "POST")![1]!.body as string))
      .toEqual({ confirmReadOnly: true, previousRecordId: id });
  });
  it("cancelling compact confirmation sends no capture request", async () => {
    const f = vi.fn(async () => json({ available: true, reason: "", records: [] }));
    vi.stubGlobal("fetch", f); mount("setup");
    fireEvent.click(await screen.findByTestId("button-collect"));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel capture" }));
    expect(f.mock.calls.some(call => (call as unknown as [string, RequestInit])[1]?.method === "POST")).toBe(false);
  });
});
