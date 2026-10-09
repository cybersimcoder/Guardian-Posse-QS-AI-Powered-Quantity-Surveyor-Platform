// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DefenseTelemetry from "./DefenseTelemetry";

const auth = vi.hoisted(() => ({ useAuth: vi.fn() }));
const telemetry = vi.hoisted(() => ({ fetchReceiptAlerts: vi.fn(), fetchRelayTransport: vi.fn() }));
vi.mock("@clerk/react", () => ({ useAuth: auth.useAuth }));
vi.mock("./defenseTelemetryApi", async importOriginal => ({
  ...await importOriginal<typeof import("./defenseTelemetryApi")>(),
  fetchReceiptAlerts: telemetry.fetchReceiptAlerts,
  fetchRelayTransport: telemetry.fetchRelayTransport,
}));

function mount(mode: "all" | "alerts" | "relay" = "all") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const view = render(<QueryClientProvider client={client}><DefenseTelemetry view={mode} /></QueryClientProvider>);
  return { ...view, client };
}

beforeEach(() => {
  auth.useAuth.mockReturnValue({
    isLoaded: true, isSignedIn: true, userId: "owner-a", getToken: vi.fn().mockResolvedValue("test-token"),
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Defense Case telemetry", () => {
  it.each(["alerts", "relay"] as const)("reads and retries only the selected %s source", async mode => {
    const selected = mode === "alerts" ? telemetry.fetchReceiptAlerts : telemetry.fetchRelayTransport;
    const other = mode === "alerts" ? telemetry.fetchRelayTransport : telemetry.fetchReceiptAlerts;
    selected.mockRejectedValue(new Error("Source unavailable"));
    mount(mode);
    await screen.findByRole("alert");
    expect(selected).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(selected).toHaveBeenCalledTimes(2));
    expect(other).not.toHaveBeenCalled();
  });
  it("does not request protected sources before sign-in, and keeps the vectors unverified", () => {
    auth.useAuth.mockReturnValue({ isLoaded: true, isSignedIn: false, userId: null, getToken: vi.fn() });
    mount();
    expect(screen.getByText(/Sign in to read your receipt-monitor alerts/)).toBeTruthy();
    expect(telemetry.fetchReceiptAlerts).not.toHaveBeenCalled();
    expect(telemetry.fetchRelayTransport).not.toHaveBeenCalled();
    expect(screen.getAllByText("No correlated stop telemetry")).toHaveLength(5);
  });

  it("shows owner receipt-monitor alerts and shared relay check-in without claiming a blocked attack", async () => {
    const stamp = new Date().toISOString();
    telemetry.fetchReceiptAlerts.mockResolvedValue({
      source: "hub_verified_signed_receipts", capturedAt: stamp, evaluatedAt: stamp,
      freshnessSeconds: 150, total: 1, openTotal: 1, truncated: false,
      alerts: [{ id: 5, nodeId: "owner-node-01", status: "open", openedAt: stamp,
        lastVerifiedAt: stamp, recoveredAt: null, reason: "signed_receipt_stale" }],
    });
    telemetry.fetchRelayTransport.mockResolvedValue({
      online: true, registered: true, lastCheckin: stamp, fetchedAt: stamp,
    });
    mount();
    expect((await screen.findByTestId("defense-alerts-open")).textContent).toBe("1");
    expect(screen.getByText("owner-node-01")).toBeTruthy();
    expect(screen.getByText("signed_receipt_stale")).toBeTruthy();
    expect(screen.getByTestId("defense-relay-state").textContent).toBe("Recent check-in reported");
    expect(screen.getAllByText("No correlated stop telemetry")).toHaveLength(5);
    expect(screen.getByText(/not attack detections or enforcement receipts/i)).toBeTruthy();
    expect(screen.getByText(/not an owner-scoped GP acknowledgement/i)).toBeTruthy();
  });

  it("shows unknown rather than zero when evaluation is absent, and fails separately per source", async () => {
    const stamp = new Date().toISOString();
    telemetry.fetchReceiptAlerts.mockResolvedValue({
      source: "hub_verified_signed_receipts", capturedAt: stamp, evaluatedAt: null,
      freshnessSeconds: 150, total: 0, openTotal: 0, truncated: false, alerts: [],
    });
    telemetry.fetchRelayTransport.mockRejectedValue(new Error("Telemetry unavailable (HTTP 502)"));
    mount();
    expect((await screen.findByTestId("defense-alerts-open")).textContent).toBe("Unknown");
    expect(screen.getByRole("alert").textContent).toContain("HTTP 502");
    expect(screen.getByText(/This does not mean there were no attacks/)).toBeTruthy();
  });

  it("clears the previous owner's alert details on account switch", async () => {
    const stamp = new Date().toISOString();
    telemetry.fetchReceiptAlerts.mockResolvedValueOnce({
      source: "hub_verified_signed_receipts", capturedAt: stamp, evaluatedAt: stamp,
      freshnessSeconds: 150, total: 1, openTotal: 1, truncated: false,
      alerts: [{ id: 9, nodeId: "owner-a-only", status: "open", openedAt: stamp,
        lastVerifiedAt: null, recoveredAt: null, reason: "stale" }],
    });
    telemetry.fetchRelayTransport.mockResolvedValue({ online: false, registered: false, lastCheckin: null, fetchedAt: stamp });
    let resolveSecond!: (value: unknown) => void;
    telemetry.fetchReceiptAlerts.mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));
    const view = mount();
    expect(await screen.findByText("owner-a-only")).toBeTruthy();
    auth.useAuth.mockReturnValue({
      isLoaded: true, isSignedIn: true, userId: "owner-b", getToken: vi.fn().mockResolvedValue("other-token"),
    });
    view.rerender(<QueryClientProvider client={view.client}><DefenseTelemetry /></QueryClientProvider>);
    expect(screen.queryByText("owner-a-only")).toBeNull();
    resolveSecond({ source: "hub_verified_signed_receipts", capturedAt: stamp, evaluatedAt: stamp,
      freshnessSeconds: 150, total: 0, openTotal: 0, truncated: false, alerts: [] });
    expect(await screen.findByText(/No retained receipt-monitor alerts/)).toBeTruthy();
  });
});