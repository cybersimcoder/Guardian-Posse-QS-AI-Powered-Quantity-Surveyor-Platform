import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { AuthContext } from "@/lib/authContext";
import LiveRuntimeEvidence from "../LiveRuntimeEvidence";

const mk = (over: Record<string, unknown> = {}, email = "a@x.org") => ({
  schema: "gp.catalog-runtime-readiness.v1", ownerEmail: email, ownerSource: "platform",
  observedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
  authorityAvailable: true, codebookMode: "evaluation", acceptanceState: "eligible",
  installedRuntimeState: "historical_receipt", installedObservedAt: new Date(Date.now() - 3600_000).toISOString(),
  transportConnected: true, lastSuccessfulCheckin: new Date(Date.now() - 1000).toISOString(),
  receiptBoundAcknowledgements: 3, verigateEvidenceState: "historical_acknowledgements",
  sourceGaps: [], productionAccepted: false, ...over,
});
const res = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function ui(user: { id: string; email: string } | null, status: "ready" | "loading" | "error" = "ready") {
  return (
    <AuthContext.Provider value={{ authSource: "platform", userEmail: user?.email ?? "", userId: user?.id, signOut() {},
      isLoaded: true, isSignedIn: !!user, apiSessionStatus: user ? status : "error", getApiToken: async () => "tok" }}>
      <LiveRuntimeEvidence productId="pcm4-nucleus-edge" />
    </AuthContext.Provider>
  );
}
let f: ReturnType<typeof vi.fn>;
beforeEach(() => { f = vi.fn(); vi.stubGlobal("fetch", f); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("LiveRuntimeEvidence", () => {
  it("makes no requests while anonymous or session loading/error", () => {
    render(ui(null));
    expect(screen.getByTestId("evidence-state-anonymous")).toBeTruthy();
    cleanup();
    render(ui({ id: "1", email: "a@x.org" }, "loading"));
    expect(f).not.toHaveBeenCalled();
    cleanup();
    render(ui({ id: "1", email: "a@x.org" }, "error"));
    expect(f).not.toHaveBeenCalled();
  });
  it("shows distinct positive state and never claims production", async () => {
    f.mockImplementation(() => res(mk({ sourceGaps: ["relay"] })));
    render(ui({ id: "1", email: "a@x.org" }));
    await screen.findByTestId("evidence-ready");
    for (const id of ["baseline", "codebook", "installation", "transport", "verigate", "source-gaps"]) expect(screen.getByTestId(`evidence-${id}`)).toBeTruthy();
    expect(screen.getByTestId("evidence-not-accepted").textContent).toMatch(/Production accepted: no/);
    expect(f.mock.calls[0][1].credentials).toBe("omit");
    expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });
  it("revoked state renders as revoked", async () => {
    f.mockImplementation(() => res(mk({ acceptanceState: "revoked" })));
    render(ui({ id: "1", email: "a@x.org" }));
    expect((await screen.findByTestId("evidence-codebook")).textContent).toMatch(/revoked/);
  });
  it("replaces eligible state with revoked on a fresh response", async () => {
    f.mockImplementationOnce(() => res(mk()));
    f.mockImplementation(() => res(mk({ acceptanceState: "revoked" })));
    render(ui({ id: "1", email: "a@x.org" }));
    await screen.findByTestId("evidence-ready");
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(screen.getByTestId("evidence-codebook").textContent).toMatch(/revoked/));
  });
  it("discards previous positive results when refresh fails", async () => {
    f.mockImplementationOnce(() => res(mk()));
    f.mockImplementation(() => res({}, 500));
    render(ui({ id: "1", email: "a@x.org" }));
    await screen.findByTestId("evidence-ready");
    act(() => window.dispatchEvent(new Event("focus")));
    await screen.findByTestId("evidence-state-unavailable");
    expect(screen.queryByTestId("evidence-ready")).toBeNull();
  });
  it("expires visible evidence before the next poll", async () => {
    f.mockImplementation(() => res(mk({ expiresAt: new Date(Date.now() + 200).toISOString() })));
    render(ui({ id: "1", email: "a@x.org" }));
    await screen.findByTestId("evidence-ready");
    await screen.findByTestId("evidence-state-stale");
    expect(screen.queryByTestId("evidence-ready")).toBeNull();
  });
  it.each([
    ["stale", mk({ observedAt: new Date(Date.now() - 120_000).toISOString() }), 200, "stale"],
    ["future", mk({ observedAt: new Date(Date.now() + 600_000).toISOString(), expiresAt: new Date(Date.now() + 900_000).toISOString() }), 200, "stale"],
    ["malformed", mk({ productionAccepted: true }), 200, "invalid"],
    ["extra field", { ...mk(), extra: 1 }, 200, "invalid"],
    ["wrong owner", mk({}, "other@x.org"), 200, "invalid"],
    ["denied", {}, 403, "forbidden"],
    ["failed", {}, 500, "unavailable"],
  ])("%s is not shown as current", async (_n, body, status, state) => {
    f.mockImplementation(() => res(body, status as number));
    render(ui({ id: "1", email: "a@x.org" }));
    await screen.findByTestId(`evidence-state-${state}`);
    expect(screen.queryByTestId("evidence-ready")).toBeNull();
  });
  it("clears state on account change and ignores old responses", async () => {
    let first!: (r: Response) => void;
    f.mockImplementationOnce(() => new Promise<Response>(r => { first = r; }));
    f.mockImplementation(() => res(mk({ acceptanceState: "missing" }, "b@x.org")));
    const { rerender } = render(ui({ id: "1", email: "a@x.org" }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    rerender(ui({ id: "2", email: "b@x.org" }));
    await screen.findByTestId("evidence-ready");
    first(new Response(JSON.stringify(mk({ acceptanceState: "revoked" })), { status: 200 }));
    await new Promise(r => setTimeout(r, 20));
    await waitFor(() => expect(screen.getByTestId("evidence-codebook").textContent).toMatch(/missing/));
    rerender(ui(null));
    expect(screen.queryByTestId("evidence-ready")).toBeNull();
  });
});
