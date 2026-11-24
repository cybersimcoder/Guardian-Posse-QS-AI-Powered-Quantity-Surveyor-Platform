import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import PiTelemetry from "../PiTelemetry";

const control = vi.hoisted(() => ({ sendPacket: true }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  authSource: "clerk", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId: "wave-test-owner",
}) }));
vi.mock("@/components/GlobalFleetPanel", () => ({ GlobalFleetPanel: () => null }));
vi.mock("@/components/HubEdgeActivity", () => ({ HubEdgeActivity: () => null }));
vi.mock("@/components/ClusterAdminReport", () => ({ ClusterAdminReport: () => null }));
vi.mock("@/components/GridPiBridge", () => ({ GridPiBridge: () => null }));
vi.mock("@/lib/telemetryStream", () => ({
  consumeTelemetryStream: async ({ onConnected, onMessage, signal }: {
    onConnected: () => void; onMessage: (msg: Record<string, unknown>) => void; signal: AbortSignal;
  }) => {
    onConnected();
    if (control.sendPacket) onMessage({ type: "packet", id: 42, nodeId: "pi-wave", epochSeq: 7,
      receivedAt: new Date().toISOString(), payload: {} });
    await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  },
}));
beforeEach(() => {
  control.sendPacket = true;
  window.history.replaceState({}, "", "/pi-telemetry?tab=stream");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ nodes: [], packets: [] }), { status: 200 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("Pi telemetry stream waveform wiring", () => {
  it("plots an actual streamed packet and keeps its receipt card", async () => {
    render(<PiTelemetry />);
    expect(await screen.findByText(/1 observed receipts/)).toBeTruthy();
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("receiving samples");
    expect(screen.getByText("pi-wave")).toBeTruthy();
  });
  it("does not call a connection with no packets live telemetry", async () => {
    control.sendPacket = false;
    render(<PiTelemetry />);
    expect(await screen.findByTestId("telemetry-wave-empty")).toBeTruthy();
    expect(screen.getByTestId("telemetry-wave-status").textContent).toContain("waiting for recent samples");
    expect(screen.queryByText("● LIVE")).toBeNull();
    expect(screen.queryByText(/Install the field agent on Pi #1/)).toBeNull();
  });
});
