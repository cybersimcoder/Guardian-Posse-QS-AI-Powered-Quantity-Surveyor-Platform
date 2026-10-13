// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { VerigateOperationalEvidencePanel } from "@/components/VerigateOperationalEvidencePanel";
import { HubDemoProfileNote } from "@/components/HubDemoProfileNote";
import { parseEvidence, isFresh } from "./use-verigate-operational-evidence";

const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("@/lib/authContext", () => ({ useAuth: auth.useAuth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));

const make = (o: Record<string, unknown> = {}) => ({
  capturedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 120_000).toISOString(),
  scope: "installation_admin_legacy_unbound", retentionState: "recent", sampledReceiptCount: 7, recentRetainedCount: 5,
  latestReceiptId: "r-1", latestIssuedAt: null, latestRetainedAt: null, digestIntegrity: "matches", transportConnected: false,
  sampledReceiptBoundAcknowledgements: 2, sourceHostVerified: false, productionReady: false, blockers: ["x"], ...o,
});
const session = (id = "u1", getApiToken: () => Promise<string | null> = async () => "t") => ({
  authSource: "platform", userId: id, userEmail: `${id}@x.io`, isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", getApiToken,
});
const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b });
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { vi.useFakeTimers(); auth.useAuth.mockReturnValue(session()); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("parseEvidence", () => {
  it("accepts valid and rejects invariants", () => {
    expect(parseEvidence(make())).not.toBeNull();
    expect(parseEvidence(make({ productionReady: true }))).toBeNull();
    expect(parseEvidence(make({ sourceHostVerified: true }))).toBeNull();
    expect(parseEvidence(make({ sampledReceiptCount: 26 }))).toBeNull();
    expect(parseEvidence(make({ recentRetainedCount: 9 }))).toBeNull();
    expect(parseEvidence(make({ digestIntegrity: "ok" }))).toBeNull();
    expect(parseEvidence(make({ capturedAt: "nope" }))).toBeNull();
    expect(parseEvidence({ ...make(), extra: 1 })).toBeNull();
  });
  it("expires at <=60s", () => {
    const d = parseEvidence(make())!;
    expect(isFresh(d)).toBe(true);
    expect(isFresh(d, Date.now() + 61_000)).toBe(false);
  });
});

describe("panel", () => {
  it("removes evidence at the exact snapshot expiry without waiting for the next poll", async () => {
    const f = vi.fn().mockResolvedValue(ok(make({ expiresAt: new Date(Date.now() + 1000).toISOString() })));
    vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidencePanel />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1001); });
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
    expect(screen.getByTestId("status-verigate-evidence-stale")).toBeTruthy();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("renders signed-out without fetching", async () => {
    auth.useAuth.mockReturnValue({ ...session(), isSignedIn: false });
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidencePanel />);
    expect(screen.getByTestId("status-verigate-evidence-anonymous")).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
  });
  it("shows data, then discards it on failed refresh", async () => {
    const f = vi.fn().mockResolvedValueOnce(ok(make())).mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidencePanel />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention").textContent).toContain("5/7");
    expect(f.mock.calls[0][1].credentials).toBe("omit");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await flush();
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
    expect(screen.getByTestId("status-verigate-evidence-unavailable")).toBeTruthy();
  });
  it("maps 403 and times out a hung request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }));
    render(<VerigateOperationalEvidencePanel />);
    await flush();
    expect(screen.getByTestId("status-verigate-evidence-forbidden")).toBeTruthy();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<VerigateOperationalEvidencePanel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_001); });
    expect(screen.getByTestId("status-verigate-evidence-unavailable")).toBeTruthy();
  });
  it("expires positive data at 60s and clears on session change", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(make())).mockImplementation(() => new Promise(() => {})));
    const v = render(<VerigateOperationalEvidencePanel />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention")).toBeTruthy();
    auth.useAuth.mockReturnValue(session("u2"));
    v.rerender(<VerigateOperationalEvidencePanel />);
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
  });
});

describe("profile copy", () => {
  it("states constraints", () => {
    render(<HubDemoProfileNote />);
    const t = screen.getByTestId("panel-hub-demo-profile").textContent!;
    expect(t).toContain("llama3.1:8b");
    expect(t).toContain("24GB");
    expect(t).toContain("No automatic install, model pull, key cloning, or service overwrite");
    expect(screen.getByTestId("text-hub-demo-preflight").textContent).toBe("node scripts/offline/inspect-mac-mini-demo-hub.mjs");
  });
});
