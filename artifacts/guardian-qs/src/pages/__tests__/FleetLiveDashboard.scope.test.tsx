import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FleetLiveDashboard from "../FleetLiveDashboard";
const auth = vi.hoisted(() => ({ authSource: "clerk", isSignedIn: true, userId: "test-owner" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));
class Stream {
  static instances: Stream[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor(url: string) { this.url = url; Stream.instances.push(this); }
}
beforeEach(() => {
  Stream.instances = [];
  auth.isSignedIn = true; auth.userId = "test-owner"; auth.authSource = "clerk";
  window.history.replaceState({}, "", "/fleet-live");
  vi.stubGlobal("EventSource", Stream);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ alerts: [] }) }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("cloud Fleet Live scope and routing", () => {
  it("never opens an unscoped stream", () => {
    render(<FleetLiveDashboard />);
    expect(Stream.instances).toHaveLength(0);
    expect(screen.getByText(/Select a workspace/)).toBeTruthy();
  });
  it("uses the /api path and explicit workspace; switches close the prior stream", () => {
    render(<FleetLiveDashboard />);
    fireEvent.change(screen.getByLabelText(/Workspace ID/), { target: { value: "workspace-a" } });
    fireEvent.click(screen.getByText("Read workspace fleet"));
    expect(Stream.instances[0].url).toBe("/api/hcc/fleet/stream?wlId=workspace-a");
    fireEvent.change(screen.getByLabelText(/Workspace ID/), { target: { value: "workspace-b" } });
    fireEvent.click(screen.getByText("Read workspace fleet"));
    expect(Stream.instances[0].close).toHaveBeenCalled();
    expect(Stream.instances[1].url).toBe("/api/hcc/fleet/stream?wlId=workspace-b");
  });
  it("shows stream failures as unknown rather than a nonexistent Pi", () => {
    window.history.replaceState({}, "", "/fleet-live?wlId=test-workspace");
    render(<FleetLiveDashboard />);
    act(() => Stream.instances[0].onerror?.());
    expect(screen.getAllByRole("alert").some(alert => alert.textContent?.includes("Fleet stream unavailable"))).toBe(true);
    expect(screen.getByText("Fleet telemetry unavailable")).toBeTruthy();
    expect(screen.queryByText(/No Pi nodes are visible/)).toBeNull();
  });
  it("cancels reconnection on unmount", () => {
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/fleet-live?wlId=test-workspace");
    const view = render(<FleetLiveDashboard />);
    act(() => Stream.instances[0].onerror?.());
    view.unmount();
    act(() => vi.advanceTimersByTime(6_000));
    expect(Stream.instances).toHaveLength(1);
  });
  it("does not show old workspace nodes after a switch", () => {
    window.history.replaceState({}, "", "/fleet-live?wlId=workspace-a");
    render(<FleetLiveDashboard />);
    act(() => Stream.instances[0].onmessage?.({ data: JSON.stringify({
      type: "fleet", nodes: [{ node_id: "old-node", health: "online", health_score: 100 }], total: 1, online: 1,
    }) }));
    expect(screen.getByText("old-node")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Workspace ID/), { target: { value: "workspace-b" } });
    fireEvent.click(screen.getByText("Read workspace fleet"));
    expect(screen.queryByText("old-node")).toBeNull();
    act(() => Stream.instances[0].onmessage?.({ data: JSON.stringify({ type: "fleet", nodes: [{ node_id: "leaked-node", health: "online" }] }) }));
    expect(screen.queryByText("leaked-node")).toBeNull();
  });
});