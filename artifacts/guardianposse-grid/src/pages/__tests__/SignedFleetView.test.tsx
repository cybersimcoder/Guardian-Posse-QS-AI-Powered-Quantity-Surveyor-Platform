import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { SignedFleetView } from "../SignedFleetView";

afterEach(() => { cleanup(); vi.useRealTimers(); });

const capturedAt = "2026-01-01T00:00:00.000Z";
const fleet = {
  capturedAt, freshnessSeconds: 150,
  nodes: [{
    nodeId: "pi-sovereign", role: "sovereign", keyId: "key-17", lastVerifiedAt: capturedAt,
    lastReceivedAt: capturedAt, receiptHash: "verified-hash", epochSeq: 7,
    payload: { health: "nominal", cpuTempC: 47.2, homeId: "HOME-1" }, status: "online" as const,
  }],
};

describe("signed fleet display", () => {
  it("shows signed receipt, role, health, and elapsed stale status", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(capturedAt));
    const { unmount } = render(<SignedFleetView fleet={fleet} loading={false} error={null} onRetry={vi.fn()} />);
    expect(screen.getByTestId("status-node-pi-sovereign").textContent).toBe("online");
    expect(screen.getByTestId("text-role-pi-sovereign").textContent).toContain("sovereign");
    expect(screen.getByText("47.2")).toBeTruthy();
    expect(screen.getByText("HOME-1")).toBeTruthy();
    expect(screen.getByText(/Pi-reported, signature-bound claims/)).toBeTruthy();
    expect(screen.getByTestId("row-receipt-pi-sovereign").textContent).toContain("verified-hash");
    act(() => { vi.advanceTimersByTime(151_000); });
    expect(screen.getByTestId("status-node-pi-sovereign").textContent).toBe("stale");
    unmount();
  });
  it("shows unknown state and retry on fetch error, never a zero-node summary", () => {
    render(<SignedFleetView fleet={fleet} loading={false} error={new Error("HTTP 503")} onRetry={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("unknown");
    expect(screen.queryByTestId("status-fleet-summary")).toBeNull();
    expect(screen.getByTestId("button-retry-signed-fleet")).toBeTruthy();
  });
});