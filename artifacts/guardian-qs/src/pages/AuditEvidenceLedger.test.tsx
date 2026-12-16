import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = { userId: "user-a", userEmail: "a@example.com", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready" };
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer t" }) }));

import AuditEvidence from "./AuditEvidence";
import { chainVerified } from "@/lib/audit-evidence-api";

const obs = { status: "unknown", scope: "api-host", platform: "linux", observedAt: "2025-01-01T00:00:00Z", source: null, approvedSource: null, sourceApproved: null, provider: "timedatectl", offsetMs: null, lastReferenceAt: null, synchronizationEnabled: null, clockSynchronized: null, controlId: "AU.L2-3.3.7", signatureVerified: false, limitations: [] };
let chainResult: Record<string, unknown> = {};
let retainStatus = 201;
const ev = (id: number) => ({ id, eventType: "login", createdAt: "2025-01-01T00:00:00Z", method: "GET", path: "/x", statusCode: 200, chainStream: null, integrityState: "chained" });
function respond(b: unknown, status = 200) { return new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } }); }

beforeEach(() => {
  auth.userId = "user-a"; retainStatus = 201;
  chainResult = { stream: "s1", verdict: "verified", valid: true, count: 0, truncated: false, reason: "empty", checkedAt: "2025-01-01T00:00:00Z", scope: "owner" };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/api/audit-evidence")) return respond({ scope: "authenticated-account", storageMode: "hub-local", archiveDestination: "/d", capturedAt: "2025-01-01T00:00:00Z", sources: [], limitations: [] });
    if (url.endsWith("/archives")) return respond({ archives: [], truncated: false });
    if (url.includes("/activity?beforeId=900")) return respond({ scope: "account", events: [ev(899)], nextBeforeId: null });
    if (url.endsWith("/activity")) return respond({ scope: "account", events: [ev(1000)], nextBeforeId: 900 });
    if (url.includes("/receipts")) return respond({ receipts: [{ id: 5, serial: 7, eventType: "x", resourceId: "r", issuedAt: "2025-01-01T00:00:00Z", keyed: true, tag: "t".repeat(64), previousTag: "p".repeat(64), actionHash: "h".repeat(64), outcome: "ok" }], nextBeforeId: null, limitation: "filtered" });
    if (url.includes("/chains/verify")) return respond(chainResult);
    if (url.endsWith("/chains")) return respond({ chains: [{ stream: "s1", count: 3, latestId: 9, verificationAvailable: true }, { stream: "shared", count: 3, latestId: 9, verificationAvailable: false }], truncated: false });
    if (url.endsWith("/clock/observations") && init?.method === "POST") return retainStatus === 201 ? respond({ id: "c1", digest: "d".repeat(64), observation: obs, auditEventRecorded: false }, 201) : respond({ error: "x" }, retainStatus);
    if (url.endsWith("/clock")) return respond({ current: obs, latestRetained: null, historyAvailable: true });
    return respond({}, 404);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const mount = (qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => ({ qc, ...render(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>) });

describe("ledger, chains and clock", () => {
  it("paginates activity with Older and Newest", async () => {
    mount();
    await screen.findByTestId("row-activity-1000");
    fireEvent.click(screen.getByTestId("button-activity-older"));
    await screen.findByTestId("row-activity-899");
    fireEvent.click(screen.getByTestId("button-activity-newest"));
    await screen.findByTestId("row-activity-1000");
  });
  it("renders receipt hashes and keyed is not a verified signature", async () => {
    mount();
    expect((await screen.findByTestId("text-action-hash-5")).textContent).toBe("h".repeat(64));
    expect(screen.getByTestId("text-keyed-5").textContent).toContain("signature not verified");
  });
  it("does not treat empty, failed or truncated chains as success", async () => {
    expect(chainVerified({ ...chainResult, count: 3, truncated: true } as never)).toBe(false);
    expect(chainVerified({ ...chainResult, count: 3, verdict: "failed", valid: false } as never)).toBe(false);
    expect(chainVerified({ ...chainResult, count: 3 } as never)).toBe(true);
    mount();
    expect(await screen.findByTestId("text-chain-unavailable-shared")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-verify-chain-s1"));
    expect((await screen.findByTestId("text-chain-verdict-s1")).textContent).toContain("Not verified");
  });
  it("shows unknown clock and unspecified source without synchronized claim, retains gap", async () => {
    mount();
    expect((await screen.findByTestId("text-current-offset")).textContent).toContain("not zero");
    expect(screen.getByTestId("text-current-approved").textContent).toContain("unspecified");
    expect(screen.getByTestId("status-current-clock").textContent).not.toMatch(/MET|synchronized \(/);
    fireEvent.click(screen.getByTestId("button-retain-clock"));
    expect(await screen.findByTestId("text-clock-gap-retained")).toBeTruthy();
    expect(screen.getByTestId("text-clock-audit-missing")).toBeTruthy();
  });
  it("reports save not confirmed on retain failure", async () => {
    retainStatus = 503; mount(); await screen.findByTestId("panel-clock-current");
    fireEvent.click(await screen.findByTestId("button-retain-clock"));
    expect((await screen.findByTestId("status-clock-unconfirmed")).textContent).toContain("Save not confirmed");
  });
  it("clears ledger data on actor change", async () => {
    const { qc, rerender } = mount();
    await screen.findByTestId("row-activity-1000");
    auth.userId = "user-b";
    rerender(<QueryClientProvider client={qc}><AuditEvidence /></QueryClientProvider>);
    await waitFor(() => expect(qc.getQueryData(["audit-evidence", "user-a", "activity", "newest"])).toBeUndefined());
  });
});
