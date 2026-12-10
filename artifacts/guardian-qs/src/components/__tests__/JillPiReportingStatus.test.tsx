import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  auth: { isSignedIn: true, userId: "synthetic-a", authSource: "platform",
    apiSessionStatus: "ready", apiSessionIdentity: "platform:synthetic-a", apiSessionEpoch: 1 },
  fetch: vi.fn(), signedFailure: false, malformed: false, legacySeen: false, configured: false,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => s.auth }));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "/api-server",
  apiHeaders: () => ({ authorization: `Bearer ${s.auth.apiSessionIdentity}` }),
}));
import JillPiReportingStatus from "../JillPiReportingStatus";
import { isRecentSignedObservation } from "@/lib/jill-reporting";
import { preferredCloudReportingBase, APPROVED_PI_REPORTING_ORIGINS } from "@workspace/brand-tokens/cloud-reporting";

const capturedAt = "2026-12-02T23:00:00.000Z";
const snapshot = { capturedAt, freshnessSeconds: 150 };
const node = {
  nodeId: "synthetic-reported-node", keyId: "synthetic-key", role: "pentest", status: "online",
  lastReceivedAt: "2026-12-02T22:59:50.000Z", lastIssuedAt: "2026-12-02T22:59:45.000Z",
  receiptHash: "a".repeat(64),
};
function response(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }
function configuration() {
  return { capturedAt, source: "current-api-configuration", approvedOrigins: ["https://guardianposse.com", "https://gpjacob.com"],
    jacobProductionOrigin: "https://gpjacob.com", receiverAdmission: "NOT_VERIFIED",
    audit: { authority: "local", configured: s.configured, qualification: "NOT_VERIFIED", historicalUnsignedRewritten: false } };
}
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const loc = memoryLocation({ path: "/jacob" });
  const ui = () => <QueryClientProvider client={client}><Router hook={loc.hook}><JillPiReportingStatus /></Router></QueryClientProvider>;
  const r = render(ui());
  return { ...r, rerenderSession: () => r.rerender(ui()) };
}
beforeEach(() => {
  Object.assign(s.auth, { isSignedIn: true, userId: "synthetic-a", authSource: "platform",
    apiSessionStatus: "ready", apiSessionIdentity: "platform:synthetic-a", apiSessionEpoch: 1 });
  s.signedFailure = false; s.malformed = false; s.legacySeen = false; s.configured = false;
  s.fetch.mockReset().mockImplementation(async (url: string) => {
    if (url.endsWith("/reporting-status")) return response(s.malformed ? { unexpected: true } : configuration());
    if (url.endsWith("/signed-fleet/mine")) return response(s.signedFailure ? { error: "denied" } : { ...snapshot, nodes: [] }, s.signedFailure ? 403 : 200);
    if (url.endsWith("/sovereignpi-fleet")) return response({ generatedAt: capturedAt, fleet: s.legacySeen
      ? [{ receiptType: "synthetic-legacy-type", label: "Synthetic pentesting report", nodeId: "synthetic-legacy-node",
        lastSeen: capturedAt, stale: false, neverSeen: false }] : [] });
    throw new Error(`Unexpected fixture URL: ${url}`);
  });
  vi.stubGlobal("fetch", s.fetch);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Jill's real reporting sources, separate from sandbox guidance", () => {
  it("reads only the current authenticated API and never fans out credentials to approved domains", async () => {
    setup();
    await screen.findByTestId("text-signed-no-receipts");
    await screen.findByTestId("text-legacy-no-observations");
    expect(s.fetch).toHaveBeenCalledTimes(3);
    for (const [url, init] of s.fetch.mock.calls) {
      expect(url).toMatch(/^\/api-server\/api\//);
      expect(init).toMatchObject({ credentials: "include", cache: "no-store", redirect: "error" });
      expect(init.method).not.toBe("POST");
    }
    expect(screen.getByTestId("jill-pi-reporting-status").textContent).toContain("https://gpjacob.com");
    expect(screen.getByTestId("jill-pi-reporting-status").textContent).toContain("https://guardianposse.com");
    expect(screen.getByTestId("text-signed-no-receipts").textContent).toContain("another receiver");
  });
  it("keeps legacy operational observations separate from independently verified identity", async () => {
    s.legacySeen = true; setup();
    await screen.findByText("synthetic-legacy-node");
    expect(screen.getByTestId("list-legacy-reports").textContent).toContain("not verified device identity");
    expect(screen.queryByTestId("list-signed-nodes")).toBeNull();
  });
  it("keeps working independent sources visible when owner-scoped signed readback is denied", async () => {
    s.signedFailure = true; s.legacySeen = true; setup();
    expect((await screen.findByTestId("error-signed-reporting")).textContent).toContain("HTTP 403");
    await screen.findByText("synthetic-legacy-node");
    expect(screen.queryByTestId("text-signed-no-receipts")).toBeNull();
    expect(screen.getByTestId("jill-pi-reporting-status").textContent).toContain("https://gpjacob.com");
  });
  it("does not fetch operational data until the verified API session is ready", async () => {
    s.auth.apiSessionStatus = "pending"; setup();
    await act(async () => {});
    expect(s.fetch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("list-signed-nodes")).toBeNull();
  });
  it("rejects malformed configuration rather than rendering an invented approved domain list", async () => {
    s.malformed = true; setup();
    expect((await screen.findByTestId("error-reporting-configuration")).textContent).toContain("Reporting configuration could not be read.");
    await screen.findByTestId("text-signed-no-receipts");
  });
  it("treats a configured key as unqualified configuration, not successful governance authentication", async () => {
    s.configured = true; setup();
    await screen.findByText(/Configuration exists, but signing qualification is NOT_VERIFIED/);
    expect(screen.queryByTestId("notice-authentication-gap")).toBeNull();
  });
  it("clears account-specific snapshots at sign-out", async () => {
    const original = s.fetch.getMockImplementation()!;
    s.fetch.mockImplementation((url: string, init?: RequestInit) => url.endsWith("/signed-fleet/mine")
      ? Promise.resolve(response({ ...snapshot, nodes: [node] })) : original(url, init));
    const r = setup(); await screen.findByText(node.nodeId);
    s.auth.isSignedIn = false; s.auth.apiSessionStatus = "pending";
    r.rerenderSession();
    expect(screen.queryByText(node.nodeId)).toBeNull();
    expect(screen.queryByTestId("list-legacy-reports")).toBeNull();
  });
  it("does not show a late previous-account receipt after a verified principal changes", async () => {
    let resolveOld: (value: Response) => void = () => { throw new Error("Fixture not started"); };
    const original = s.fetch.getMockImplementation()!;
    s.fetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/signed-fleet/mine")) return s.auth.userId === "synthetic-a"
        ? new Promise<Response>((resolve) => { resolveOld = resolve; })
        : Promise.resolve(response({ ...snapshot, nodes: [{ ...node, nodeId: "synthetic-new-account" }] }));
      return original(url, init);
    });
    const r = setup();
    await waitFor(() => expect(s.fetch).toHaveBeenCalledTimes(3));
    Object.assign(s.auth, { userId: "synthetic-b", apiSessionIdentity: "platform:synthetic-b", apiSessionEpoch: 2 });
    r.rerenderSession();
    await screen.findByText("synthetic-new-account");
    await act(async () => { resolveOld(response({ ...snapshot, nodes: [{ ...node, nodeId: "synthetic-private-old-account" }] })); });
    expect(screen.queryByText("synthetic-private-old-account")).toBeNull();
    expect(screen.getByText("synthetic-new-account")).toBeTruthy();
  });
  it("removes a previously healthy-looking snapshot after a failed refresh", async () => {
    const original = s.fetch.getMockImplementation()!;
    s.fetch.mockImplementation((url: string, init?: RequestInit) => url.endsWith("/signed-fleet/mine") && !s.signedFailure
      ? Promise.resolve(response({ ...snapshot, nodes: [node] })) : original(url, init));
    setup(); await screen.findByText(node.nodeId);
    await waitFor(() => expect((screen.getByTestId("button-refresh-pi-reporting") as HTMLButtonElement).disabled).toBe(false));
    s.signedFailure = true; fireEvent.click(screen.getByTestId("button-refresh-pi-reporting"));
    await screen.findByTestId("error-signed-reporting");
    expect(screen.queryByText(node.nodeId)).toBeNull();
    expect(screen.queryByText("RECENT AT SNAPSHOT")).toBeNull();
  });
});

describe("shared browser reporting policy", () => {
  it("keeps explicitly selected Jacob cloud reporting independent of company defaults", () => {
    expect(APPROVED_PI_REPORTING_ORIGINS).toContain("https://gpjacob.com");
    expect(preferredCloudReportingBase("https://gpjacob.com")).toBe("https://gpjacob.com");
    expect(preferredCloudReportingBase("https://gpjacob.com/")).toBe("https://gpjacob.com");
    expect(preferredCloudReportingBase("https://kojie.works")).toBe("https://guardianposse.com");
  });
  it("does not remap native, customer, preview or lookalike destinations into a company receiver", () => {
    for (const origin of ["http://127.0.0.1:8080", "http://192.168.1.20:8080",
      "https://customer.example", "https://preview.replit.dev", "https://gpjacob.com.attacker.example",
      "https://www.gpjacob.com", "http://gpjacob.com", "https://gpjacob.com:8443", "https://gpjacob.com/api-server"])
      expect(preferredCloudReportingBase(origin)).toBe(origin);
  });
});

describe("signed receipt freshness uses issue and receive evidence", () => {
  it("accepts a complete recent receipt only at the captured snapshot", () => {
    expect(isRecentSignedObservation(node, snapshot)).toBe(true);
  });
  it.each([
    { lastIssuedAt: "2026-12-02T22:50:00Z" }, { lastReceivedAt: "2026-12-02T22:50:00Z" },
    { lastIssuedAt: "2026-12-02T23:01:00Z" }, { lastReceivedAt: "2026-12-02T23:01:00Z" },
    { lastIssuedAt: null }, { lastReceivedAt: null }, { receiptHash: null },
    { status: "revoked" }, { status: "stale" }, { status: "enrolled" },
  ])("does not promote delayed, future, missing or revoked evidence %#", (change) => {
    expect(isRecentSignedObservation({ ...node, ...change }, snapshot)).toBe(false);
  });
});
