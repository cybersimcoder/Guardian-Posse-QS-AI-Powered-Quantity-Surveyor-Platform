import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import PiTelemetry from "../PiTelemetry";

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId: "fixture-tab-owner" }),
}));
vi.mock("@/components/GlobalFleetPanel", () => ({ GlobalFleetPanel: () => <div data-testid="fixture-global-fleet">Operator fleet inventory</div> }));
vi.mock("@/components/HubEdgeActivity", () => ({ HubEdgeActivity: () => <div data-testid="fixture-hub-activity">Hub activity</div> }));
vi.mock("@/components/ClusterAdminReport", () => ({ ClusterAdminReport: () => null }));

beforeEach(() => {
  window.history.replaceState({}, "", "/pi-telemetry");
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("Pi telemetry tab navigation", () => {
  it("switches all four views without leaving the fleet inventory above unrelated content", () => {
    render(<PiTelemetry />);
    expect(screen.getByTestId("fixture-global-fleet")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Live Stream" }));
    expect(within(screen.getByRole("tabpanel")).getByRole("heading", { name: /Live Telemetry Stream/ })).toBeTruthy();
    expect(screen.queryByTestId("fixture-global-fleet")).toBeNull();
    expect(screen.queryByTestId("section-pi2-lifecycle")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Pi Enrollment" }));
    expect(screen.getByTestId("pi-enrollment-kit")).toBeTruthy();
    expect(screen.queryByTestId("fixture-hub-activity")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "FAM-PCT Patents" }));
    expect(screen.queryByTestId("pi-enrollment-kit")).toBeNull();
    expect(screen.getByRole("tabpanel").textContent).toContain("8 inventions");
    expect(screen.queryByTestId("fixture-global-fleet")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Network Topology" }));
    expect(screen.getByTestId("fixture-global-fleet")).toBeTruthy();
    expect(screen.getByRole("tabpanel").textContent).toContain("Configured Hub Telemetry Architecture");
    expect(screen.getByRole("tab", { name: "Network Topology" }).getAttribute("aria-selected")).toBe("true");
  });

  it("supports arrow keys, Home and End with focus following the selected view", () => {
    render(<PiTelemetry />);
    const topology = screen.getByRole("tab", { name: "Network Topology" });
    topology.focus();
    fireEvent.keyDown(topology, { key: "ArrowRight" });
    const stream = screen.getByRole("tab", { name: "Live Stream" });
    expect(document.activeElement).toBe(stream);
    expect(stream.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(stream, { key: "End" });
    const patents = screen.getByRole("tab", { name: "FAM-PCT Patents" });
    expect(document.activeElement).toBe(patents);
    fireEvent.keyDown(patents, { key: "ArrowRight" });
    expect(document.activeElement).toBe(topology);
    fireEvent.keyDown(topology, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(patents);
    fireEvent.keyDown(patents, { key: "Home" });
    expect(document.activeElement).toBe(topology);
  });

  it("opens a deep-linked tab directly without the topology sections", () => {
    window.history.replaceState({}, "", "/pi-telemetry?tab=install");
    render(<PiTelemetry />);
    expect(screen.getByTestId("pi-enrollment-kit")).toBeTruthy();
    expect(screen.queryByTestId("fixture-global-fleet")).toBeNull();
  });
});
