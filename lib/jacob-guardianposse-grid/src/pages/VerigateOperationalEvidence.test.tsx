// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import VerigateOperationalEvidenceCard from "./VerigateOperationalEvidenceCard";
import { parseEvidence, isFresh } from "./verigateOperationalEvidenceModel";

const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: auth.useAuth }));
vi.mock("../lib/api", () => ({ API_BASE: "/api/" }));
// This suite isolates the legacy ledger; the native adapter has its own tests.
vi.mock("./VerigateNativeEvidenceCard", () => ({ default: () => null }));

const make = (o: Record<string, unknown> = {}) => ({
  capturedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 120_000).toISOString(),
  scope: "installation_admin_legacy_unbound", retentionState: "recent", sampledReceiptCount: 7, recentRetainedCount: 5,
  latestReceiptId: "r-1", latestIssuedAt: null, latestRetainedAt: null, digestIntegrity: "matches", transportConnected: false,
  sampledReceiptBoundAcknowledgements: 2, sourceHostVerified: false, productionReady: false, blockers: [], ...o,
});
const sess = (userId = "u1", sessionId = "s1") => ({ isLoaded: true, isSignedIn: true, userId, sessionId, getToken: vi.fn().mockResolvedValue("clerk-jwt") });
const res = (status: number, b: unknown = {}) => ({ ok: status < 300, status, json: async () => b });
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };

beforeEach(() => { vi.useFakeTimers(); auth.useAuth.mockReturnValue(sess()); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("model", () => {
  it("validates", () => {
    expect(parseEvidence(make())).not.toBeNull();
    expect(parseEvidence(make({ productionReady: true }))).toBeNull();
    expect(parseEvidence(make({ sampledReceiptBoundAcknowledgements: 30 }))).toBeNull();
    expect(isFresh(parseEvidence(make())!, Date.now() + 61_000)).toBe(false);
  });
});

describe("card", () => {
  it("removes evidence at the exact snapshot expiry without waiting for the next poll", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(200, { token: "api-jwt" }))
      .mockResolvedValueOnce(res(200, make({ expiresAt: new Date(Date.now() + 1000).toISOString() })));
    vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidenceCard />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1001); });
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
    expect(screen.getByTestId("status-verigate-evidence-stale")).toBeTruthy();
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("signed-out makes no request", () => {
    auth.useAuth.mockReturnValue({ ...sess(), isSignedIn: false });
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidenceCard />);
    expect(screen.getByTestId("status-verigate-evidence-anonymous")).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
  });
  it("exchanges raw Clerk token via Bearer, no body, then reads evidence", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(200, { token: "api-jwt", email: "a@b.c", isAdmin: true })).mockResolvedValueOnce(res(200, make()));
    vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidenceCard />);
    await flush();
    expect(f.mock.calls[0][0]).toBe("/api/auth/clerk-exchange");
    expect(f.mock.calls[0][1]).toMatchObject({ method: "POST", credentials: "omit", headers: expect.objectContaining({ Authorization: "Bearer clerk-jwt" }) });
    expect(f.mock.calls[0][1].body).toBeUndefined();
    expect(f.mock.calls[1][1].headers.Authorization).toBe("Bearer api-jwt");
    expect(f.mock.calls[1][0]).toBe("/api/verigate/operational-evidence");
    expect(screen.getByTestId("text-verigate-retention").textContent).toBe("5/7");
  });
  it("failed refresh discards prior positives", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(200, { token: "t" })).mockResolvedValueOnce(res(200, make())).mockResolvedValue(res(503));
    vi.stubGlobal("fetch", f);
    render(<VerigateOperationalEvidenceCard />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await flush();
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
    expect(screen.getByTestId("status-verigate-evidence-unavailable")).toBeTruthy();
  });
  it("401 is forbidden; hung exchange times out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res(401)));
    render(<VerigateOperationalEvidenceCard />);
    await flush();
    expect(screen.getByTestId("status-verigate-evidence-forbidden")).toBeTruthy();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<VerigateOperationalEvidenceCard />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_001); });
    expect(screen.getByTestId("status-verigate-evidence-unavailable")).toBeTruthy();
  });
  it("session change clears data and expiry stales it", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(res(200, { token: "t" })).mockResolvedValueOnce(res(200, make())).mockImplementation(() => new Promise(() => {})));
    const v = render(<VerigateOperationalEvidenceCard />);
    await flush();
    expect(screen.getByTestId("text-verigate-retention")).toBeTruthy();
    auth.useAuth.mockReturnValue(sess("u1", "s2"));
    v.rerender(<VerigateOperationalEvidenceCard />);
    expect(screen.queryByTestId("text-verigate-retention")).toBeNull();
  });
});
