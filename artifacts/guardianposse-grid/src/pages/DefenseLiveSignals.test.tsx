// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DefenseLiveSignals from "./DefenseLiveSignals";

const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));
const fleetApi = vi.hoisted(() => ({ fetchSignedFleet: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: auth.useAuth }));
vi.mock("./signedFleet", async importOriginal => ({
  ...await importOriginal<typeof import("./signedFleet")>(),
  fetchSignedFleet: fleetApi.fetchSignedFleet,
}));

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const view = render(<QueryClientProvider client={client}><DefenseLiveSignals /></QueryClientProvider>);
  return { ...view, client };
}

beforeEach(() => {
  auth.useAuth.mockReturnValue({
    isLoaded: true, isSignedIn: true, userId: "owner-a", getToken: vi.fn().mockResolvedValue("test-token"),
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("owner-scoped Defense Case live signals", () => {
  it("does not request or expose owner telemetry before sign-in", () => {
    auth.useAuth.mockReturnValue({
      isLoaded: true, isSignedIn: false, userId: null, getToken: vi.fn().mockResolvedValue(null),
    });
    mount();
    expect(screen.getByText("Sign in to view your fleet")).toBeTruthy();
    expect(fleetApi.fetchSignedFleet).not.toHaveBeenCalled();
    expect(screen.getByText(/awaiting cross-platform acknowledgement/i)).toBeTruthy();
  });

  it("shows only received signed-fleet facts, without treating them as incidents", async () => {
    const now = new Date();
    fleetApi.fetchSignedFleet.mockResolvedValue({
      freshnessSeconds: 120,
      capturedAt: now.toISOString(),
      nodes: [
        { nodeId: "node-01", role: "sovereign", keyId: "key-01", lastVerifiedAt: now.toISOString(),
          lastReceivedAt: now.toISOString(), receiptHash: "a".repeat(64), epochSeq: 4, payload: null, status: "online" },
        { nodeId: "node-02", role: "sovereign", keyId: "key-02", lastVerifiedAt: now.toISOString(),
          lastReceivedAt: now.toISOString(), receiptHash: "b".repeat(64), epochSeq: 2, payload: null, status: "stale" },
        { nodeId: "node-03", role: "sovereign", keyId: "key-03", lastVerifiedAt: null,
          lastReceivedAt: null, receiptHash: null, epochSeq: null, payload: null, status: "enrolled" },
      ],
    });
    mount();
    expect((await screen.findByTestId("text-defense-fresh-count")).textContent).toBe("1");
    expect(screen.getByTestId("text-defense-stale-count").textContent).toBe("1");
    expect(screen.getByTestId("text-defense-enrolled-count").textContent).toBe("1");
    expect(screen.getByText("node-01")).toBeTruthy();
    expect(screen.getByText(/not incident detection or a verified physical stop/i)).toBeTruthy();
    expect(fleetApi.fetchSignedFleet).toHaveBeenCalledTimes(1);
  });

  it("fails explicitly instead of displaying stale success when the owner API fails", async () => {
    fleetApi.fetchSignedFleet.mockRejectedValue(new Error("Signed fleet unavailable (HTTP 403)"));
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 403");
    expect(screen.queryByTestId("text-defense-fresh-count")).toBeNull();
  });

  it("does not retain the previous account's fleet after an identity switch", async () => {
    const stamp = new Date().toISOString();
    fleetApi.fetchSignedFleet.mockResolvedValueOnce({
      freshnessSeconds: 120, capturedAt: stamp,
      nodes: [{ nodeId: "owner-a-only", role: null, keyId: "key-a", lastVerifiedAt: stamp,
        lastReceivedAt: stamp, receiptHash: "a".repeat(64), epochSeq: 1, payload: null, status: "online" }],
    });
    let resolveSecond!: (value: unknown) => void;
    fleetApi.fetchSignedFleet.mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));
    const view = mount();
    expect(await screen.findByText("owner-a-only")).toBeTruthy();
    auth.useAuth.mockReturnValue({
      isLoaded: true, isSignedIn: true, userId: "owner-b", getToken: vi.fn().mockResolvedValue("other-token"),
    });
    view.rerender(<QueryClientProvider client={view.client}><DefenseLiveSignals /></QueryClientProvider>);
    expect(screen.queryByText("owner-a-only")).toBeNull();
    resolveSecond({ freshnessSeconds: 120, capturedAt: stamp, nodes: [] });
    expect(await screen.findByText(/No signed Pi nodes in this owner fleet/i)).toBeTruthy();
  });
});