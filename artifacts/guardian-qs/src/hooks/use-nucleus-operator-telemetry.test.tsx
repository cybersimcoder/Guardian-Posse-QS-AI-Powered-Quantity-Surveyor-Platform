import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useNucleusOperatorTelemetry } from "./use-nucleus-operator-telemetry";
import { operatorSnapshot } from "@/lib/nucleus-operator.fixtures";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";

const auth = vi.hoisted(() => ({
  authSource: "platform", userId: "fixture-owner", isLoaded: true, isSignedIn: true,
  apiSessionStatus: "ready", getApiToken: async () => "fixture-only-not-a-real-credential",
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
const clients: QueryClient[] = [];
function wrapper({ children }: { children: ReactNode }) {
  const client = clients[clients.length - 1];
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
function mockSources(fieldResponse = () => json(operatorSnapshot())) {
  const fetcher = vi.fn(async (url: string, _options?: RequestInit) => {
    if (url === "/api/nucleus/field/telemetry-mine") return fieldResponse();
    if (url === "/api/nucleus/status") return json({
      ok: true, mode: "external", ts: new Date().toISOString(),
      encoder: { up: true, mode: "encoder" }, decoder: { up: true, mode: "decoder" },
    });
    if (url === "/api/lsoa/compression/status") return json({ error: "loopback only" }, 403);
    return json({ status: "error", timestamp: new Date().toISOString(), uptime_s: 1,
      services: { nucleus_encoder: { status: "error", latency_ms: -1 } },
      runtime: { platform: "linux", arch: "x64", scope: "api-host",
        hostIdentityVerified: false, controlEffectsVerified: false } }, 503);
  });
  vi.stubGlobal("fetch", fetcher); return fetcher;
}
describe("Nucleus operator source reads", () => {
  beforeEach(() => {
    clients.push(new QueryClient({ defaultOptions: { queries: { retry: false } } }));
    auth.isSignedIn = true; auth.userId = "fixture-owner"; auth.apiSessionStatus = "ready";
  });
  afterEach(() => { cleanup(); clients.splice(0).forEach((c) => c.clear()); vi.unstubAllGlobals(); });
  it("reads owner compression independently of a blocked local-only LSOA runtime", async () => {
    const fetcher = mockSources();
    const { result } = renderHook(() => useNucleusOperatorTelemetry(), { wrapper });
    await waitFor(() => expect(result.current.field.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.local.isError).toBe(true));
    await waitFor(() => expect(result.current.health.data?.runtime?.platform).toBe("linux"));
    expect(fetcher.mock.calls.every(([, opts]) => !opts?.method || opts.method === "GET")).toBe(true);
    expect(fetcher.mock.calls.every(([, opts]) => opts?.cache === "no-store")).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url.includes("telemetry-summary"))).toBe(false);
  });
  it("makes no requests without a verified session", () => {
    const fetcher = mockSources(); auth.apiSessionStatus = "error";
    const { result } = renderHook(() => useNucleusOperatorTelemetry(), { wrapper });
    expect(result.current.authState).toBe("session-error");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects a global operator export rather than substituting another scope", async () => {
    mockSources(() => json({ ...operatorSnapshot(), scope: "global_operator_only" }));
    const { result } = renderHook(() => useNucleusOperatorTelemetry(), { wrapper });
    await waitFor(() => expect(result.current.field.isError).toBe(true));
    expect(result.current.field.data).toBeUndefined();
  });
  it("does not retain another actor's owner data after an identity switch", async () => {
    let nextOwner = false;
    mockSources(() => nextOwner ? json({ ...operatorSnapshot(), nodes: [] }) : json(operatorSnapshot()));
    const { result, rerender } = renderHook(() => useNucleusOperatorTelemetry(), { wrapper });
    await waitFor(() => expect(result.current.field.data?.nodes.length).toBe(1));
    nextOwner = true; auth.userId = "other-fixture-owner"; rerender();
    expect(result.current.field.data).toBeUndefined();
    await waitFor(() => expect(result.current.field.data?.nodes.length).toBe(0));
  });
  it("rejects HTML and oversized responses", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("<html>Wrong route</html>", { headers: { "content-type": "text/html" } }))
      .mockResolvedValueOnce(json({ padding: "x".repeat(4 * 1024 * 1024) }));
    vi.stubGlobal("fetch", fetcher);
    await expect(readHubOperatorJSON("", "/nucleus/status", undefined, new AbortController().signal)).rejects.toThrow(/page instead/);
    await expect(readHubOperatorJSON("", "/nucleus/status", undefined, new AbortController().signal)).rejects.toThrow(/4 MiB/);
  });
  it("cancels token waiting without issuing a request", async () => {
    const fetcher = mockSources();
    const controller = new AbortController();
    const request = readHubOperatorJSON("", "/nucleus/status",
      () => new Promise<string | null>(() => {}), controller.signal);
    controller.abort();
    await expect(request).rejects.toThrow(/cancelled or timed out/);
    expect(fetcher).not.toHaveBeenCalled();
  });
});