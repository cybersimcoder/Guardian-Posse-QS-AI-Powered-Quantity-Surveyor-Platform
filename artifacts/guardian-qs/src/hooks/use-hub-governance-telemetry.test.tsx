import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useHubGovernanceTelemetry } from "./use-hub-governance-telemetry";

const session = vi.hoisted(() => ({
  authSource: "clerk", userId: "test-owner", isLoaded: true, isSignedIn: true,
  apiSessionStatus: "ready", getApiToken: async () => "fixture-only-not-a-real-credential",
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => session }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
const clients: QueryClient[] = [];
const health = { status: "error", services: { nucleus: { status: "error", latency_ms: -1 } },
  uptime_s: 2, timestamp: "2026-10-04T12:00:00Z" };
const evidence = { exportFormat: "guardian-governor-v1", projectId: 7, proposals: [], approvals: [],
  receipts: [], chainHead: "0".repeat(64), disclaimer: "Hash-chain evidence only" };
function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}
function mockReads(governanceResponse = () => json(evidence)) {
  const fetcher = vi.fn(async (url: string, _options?: RequestInit) => {
    if (url === "/api/projects") return json([{ id: 7, name: "Owned test project" }]);
    if (url === "/api/hub/health" || url === "/api/hub/health?scope=api-host") return json(health, 503);
    return governanceResponse();
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
describe("authenticated Hub telemetry reads", () => {
  beforeEach(() => { session.authSource = "clerk"; session.userId = "test-owner"; session.isSignedIn = true; session.apiSessionStatus = "ready"; });
  it("uses only the separate local namespace for a verified platform account", async () => {
    session.authSource = "platform";
    session.userId = "00000000-0000-4000-8000-000000000001";
    const fetcher = vi.fn(async (url: string, _options?: RequestInit) => url === "/api/hub/health" ? json(health, 503) :
      url === "/api/platform/hub-governor/projects" ? json({
        identityDomain: "platform", ownerUserId: session.userId, projects: [],
      }) : json({ error: "not-owned" }, 404));
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.health.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.governance.isError).toBe(true));
    expect(result.current.authState).toBe("ready");
    expect(fetcher.mock.calls.every(([url]) => url === "/api/hub/health" || url.startsWith("/api/platform/hub-governor/"))).toBe(true);
    expect(fetcher.mock.calls[0][1]?.credentials).toBe("omit");
    expect(result.current.governance.data).toBeUndefined();
  });
  afterEach(() => {
    cleanup(); clients.splice(0).forEach((client) => client.clear()); vi.unstubAllGlobals();
  });
  it("reads authenticated real endpoints and retains a valid 503 service-health observation", async () => {
    const fetcher = mockReads();
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.governance.isSuccess).toBe(true));
    expect(result.current.governance.data?.chain.status).toBe("empty");
    expect(result.current.governance.data?.assurance.systemChanges).toBe("human-approval-required");
    expect(result.current.governance.data?.assurance.identityDomain).toBe("clerk");
    expect(result.current.governance.data?.assurance.nativeAcceptance).toBe("NOT_VERIFIED");
    await waitFor(() => expect(result.current.health.data?.status).toBe("error"));
    expect(fetcher.mock.calls.every(([, options]) => options?.credentials === "include")).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url === "/api/guardian-governor/evidence?projectId=7")).toBe(true);
    expect(fetcher.mock.calls.every(([, options]) => options?.cache === "no-store")).toBe(true);
  });
  it("makes no requests when signed out or when verified identity is missing", async () => {
    const fetcher = mockReads(); session.isSignedIn = false;
    const { result, rerender } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    expect(result.current.enabled).toBe(false);
    session.isSignedIn = true; session.userId = "";
    rerender();
    expect(result.current.authState).toBe("session-error");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("denies inaccessible project evidence without suppressing service reads", async () => {
    mockReads(() => json({ error: "forbidden" }, 403));
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.governance.isError).toBe(true));
    expect(result.current.governance.data).toBeUndefined();
    await waitFor(() => expect(result.current.health.isSuccess).toBe(true));
  });
  it("rejects a SPA response even if its HTTP status is 200", async () => {
    mockReads(() => new Response("<html>Wrong API route</html>", { headers: { "content-type": "text/html" } }));
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.governance.isError).toBe(true));
    expect(result.current.governance.error?.message).toMatch(/page instead/);
  });
  it("rejects cross-project evidence inside a successful HTTP response", async () => {
    mockReads(() => json({ ...evidence, projectId: 8 }));
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.governance.isError).toBe(true));
    expect(result.current.governance.error?.message).toMatch(/different project/);
  });
  it("rejects oversized exports rather than validating only part of the chain", async () => {
    mockReads(() => json({ ...evidence, padding: "x".repeat(4 * 1024 * 1024) }));
    const { result } = renderHook(() => useHubGovernanceTelemetry(7), { wrapper });
    await waitFor(() => expect(result.current.governance.isError).toBe(true));
    expect(result.current.governance.error?.message).toMatch(/4 MiB/);
  });
});