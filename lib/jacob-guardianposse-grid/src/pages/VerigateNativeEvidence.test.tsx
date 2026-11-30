// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import VerigateNativeEvidenceCard from "./VerigateNativeEvidenceCard";
import { parseNativeEvidence, nativeEvidenceFresh } from "./verigateNativeEvidenceModel";
const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: auth.useAuth }));
vi.mock("../lib/api", () => ({ API_BASE: "/api/" }));
const session = (id = "owner-a") => ({ isLoaded: true, isSignedIn: true, userId: id,
  sessionId: `session:${id}`, getToken: vi.fn().mockResolvedValue("clerk-token") });
const response = (status: number, body: unknown = {}) => ({ ok: status === 200, status, json: async () => body });
const snapshot = () => ({
  schema: "gp.verigate.native-evidence.v1", scope: "authenticated_owner",
  capturedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString(),
  productionAccepted: false, boundary: "No hardware acceptance or calibration inferred.",
  sources: [
    { source: "pi_telemetry", state: "available", receipts: [{
      receiptId: "1", nodeId: "pi-1", credentialId: "key-1", sequence: 1,
      issuedAt: new Date().toISOString(), retainedAt: new Date().toISOString(),
      signature: "verified", chainBinding: "genesis", credentialState: "active", recent: true,
    }] },
    { source: "nucleus_field", state: "unavailable", receipts: [] },
  ],
});
const flush = async () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
beforeEach(() => { vi.useFakeTimers(); auth.useAuth.mockReturnValue(session()); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("native evidence view and freshness", () => {
  it("does not fetch while signed out", () => {
    auth.useAuth.mockReturnValue({ ...session(), isSignedIn: false });
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<VerigateNativeEvidenceCard />);
    expect(screen.getByTestId("status-verigate-native-anonymous")).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("exchanges the authenticated session and shows separate source outcomes", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(200, { token: "api-session" }))
      .mockResolvedValueOnce(response(200, snapshot()));
    vi.stubGlobal("fetch", fetcher);
    render(<VerigateNativeEvidenceCard />); await flush();
    expect(fetcher.mock.calls[1][0]).toBe("/api/verigate/native-evidence");
    expect(fetcher.mock.calls[1][1].headers.Authorization).toBe("Bearer api-session");
    expect(screen.getByTestId("native-source-pi_telemetry").textContent).toContain("verified");
    expect(screen.getByTestId("native-source-nucleus_field").textContent).toContain("unavailable");
    expect(screen.getByTestId("text-verigate-native-boundary").textContent).toContain("No hardware acceptance");
  });
  it("clears positives on refresh failure and does not mix identities", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(200, { token: "api-session" }))
      .mockResolvedValueOnce(response(200, snapshot())).mockResolvedValue(response(503));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<VerigateNativeEvidenceCard />); await flush();
    expect(screen.getByTestId("native-source-pi_telemetry")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); }); await flush();
    expect(screen.queryByTestId("native-source-pi_telemetry")).toBeNull();
    expect(screen.getByTestId("status-verigate-native-unavailable")).toBeTruthy();
    auth.useAuth.mockReturnValue(session("owner-b"));
    view.rerender(<VerigateNativeEvidenceCard />);
    expect(screen.queryByTestId("native-source-pi_telemetry")).toBeNull();
  });
  it("expires exactly at the response deadline", async () => {
    const data = snapshot(); data.expiresAt = new Date(Date.now() + 1000).toISOString();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(200, { token: "api-session" }))
      .mockResolvedValueOnce(response(200, data)));
    render(<VerigateNativeEvidenceCard />); await flush();
    expect(screen.getByTestId("native-source-pi_telemetry")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1001); });
    expect(screen.queryByTestId("native-source-pi_telemetry")).toBeNull();
    expect(screen.getByTestId("status-verigate-native-stale")).toBeTruthy();
  });
  it("rejects malformed outcomes and never accepts a production promotion", () => {
    const d = snapshot();
    expect(parseNativeEvidence(d)).not.toBeNull();
    expect(parseNativeEvidence({ ...d, productionAccepted: true })).toBeNull();
    expect(parseNativeEvidence({ ...d, sources: [d.sources[0], d.sources[0]] })).toBeNull();
    d.sources[0].receipts[0].signature = "guessed";
    expect(parseNativeEvidence(d)).toBeNull();
  });
  it("expires a recent observation at its time window, not just snapshot expiry", () => {
    const d = snapshot();
    d.sources[0].receipts[0].issuedAt = new Date(Date.now() - 149000).toISOString();
    const parsed = parseNativeEvidence(d)!;
    expect(nativeEvidenceFresh(parsed)).toBe(true);
    vi.advanceTimersByTime(1001);
    expect(nativeEvidenceFresh(parsed)).toBe(false);
  });
});
