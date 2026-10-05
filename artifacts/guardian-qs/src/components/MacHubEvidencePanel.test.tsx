import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MacHubEvidencePanel } from "./MacHubEvidencePanel";

const auth = vi.hoisted(() => ({
  userId: "local-user", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready",
  getApiToken: vi.fn(async () => "test-token-only"),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const capturedAt = new Date().toISOString();
const observation = {
  capturedAt,
  nucleus: { state: "available", totalNodes: 3, truncated: false, nodes: [{
    role: "encoder", active: true, heartbeatStatus: "recent", lastHeartbeatAt: capturedAt,
    sessionsTotal: 2, blocksTotal: 10,
    latestReceipt: { type: "compression", eventTs: capturedAt, verification: "verified",
      failedBlocksCount: 0, chainValid: true, compressionRatio: 2 },
  }] },
  inference: { state: "available", total: 1, events: [{
    createdAt: capturedAt, kind: "rag", flagged: false, durationMs: 10, tokenCount: 20,
  }] },
};
const clients: QueryClient[] = [];
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><MacHubEvidencePanel /></QueryClientProvider>);
}
describe("Mac-local governance evidence viewing", () => {
  beforeEach(() => { auth.isSignedIn = true; auth.apiSessionStatus = "ready"; });
  afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals(); });
  it("reads the local, sanitized cross-owner source without falling back to an owner-scoped or cloud endpoint", async () => {
    const fetcher = vi.fn(async () => json(observation));
    vi.stubGlobal("fetch", fetcher);
    mount();
    expect(await screen.findByText("3 recorded nodes", { exact: false })).toBeTruthy();
    expect(screen.getByText("1 stored audit entries", { exact: false })).toBeTruthy();
    expect(screen.getByTestId("mac-hub-evidence-state").textContent).toContain("Recent API observation");
    expect(fetcher).toHaveBeenCalledWith("/api/platform/hub-evidence",
      expect.objectContaining({
        method: "GET", credentials: "omit", cache: "no-store",
        headers: { Authorization: "Bearer test-token-only" },
      }));
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("labels a denied local read and does not display invented fleet data", async () => {
    const fetcher = vi.fn(async () => json({ error: "forbidden" }, 403));
    vi.stubGlobal("fetch", fetcher);
    mount();
    expect(await screen.findByTestId("mac-hub-evidence-error")).toBeTruthy();
    expect(screen.getByTestId("mac-hub-evidence-state").textContent).toContain("NOT live");
    expect(screen.queryByTestId("mac-evidence-nucleus")).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("does not query any source before the verified local session is ready", async () => {
    auth.isSignedIn = false;
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    mount();
    await waitFor(() => expect(screen.getByTestId("mac-hub-evidence-state").textContent).toContain("Verified local account required"));
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("shows verified compression and payload inventory without implying activation or certification", async () => {
    const data = {
      ...observation,
      nucleus: { ...observation.nucleus, nodes: [{
        ...observation.nucleus.nodes[0],
        latestReceipt: { type: "ENCODER-CRTA", eventTs: capturedAt, verification: "verified",
          failedBlocksCount: 2, chainValid: true, compressionRatio: 2 },
      }] },
      inference: { state: "available", total: 1, events: [{
        createdAt: capturedAt, kind: "rag", flagged: true, durationMs: 20, tokenCount: 12,
      }] },
      productInventory: { state: "available", truncated: false, products: [{
        id: "test-product", title: "Test product", payloadState: "built-payload-present", payloadModifiedAt: capturedAt,
      }] },
    };
    vi.stubGlobal("fetch", vi.fn(async () => json(data)));
    mount();
    expect(await screen.findByText(/50.0% derived payload savings/)).toBeTruthy();
    expect(screen.getByText(/failed blocks: 2/)).toBeTruthy();
    expect(screen.getByText(/1 flagged entries/)).toBeTruthy();
    expect(screen.getByText(/no compliance percentage or certification is inferred/)).toBeTruthy();
    expect(screen.getByTestId("mac-evidence-products").textContent).toContain("activation unverified");
    expect(screen.getByTestId("mac-evidence-products").textContent).toContain("not a complete installed-software inventory");
  });
});
