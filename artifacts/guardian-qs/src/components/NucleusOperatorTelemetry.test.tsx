import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NucleusOperatorTelemetry } from "./NucleusOperatorTelemetry";
import { operatorSnapshot } from "@/lib/nucleus-operator.fixtures";

const hook = vi.hoisted(() => vi.fn());
const identity = vi.hoisted(() => ({ authSource: "platform", userId: "fixture-owner", isSignedIn: true }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => identity }));
vi.mock("@/hooks/use-nucleus-operator-telemetry", () => ({ useNucleusOperatorTelemetry: () => hook() }));
const now = Date.parse("2026-10-04T12:00:00Z");
const q = (o: object = {}) => ({ isError: false, error: null, isPending: false, isFetching: false,
  fetchStatus: "idle", dataUpdatedAt: now, data: undefined, ...o });
const base = (o: object = {}) => ({
  authState: "ready", field: q({ data: operatorSnapshot() }), nucleus: q(), local: q(), health: q(),
  refresh: vi.fn(), ...o,
});
describe("NucleusOperatorTelemetry", () => {
  it("labels cloud-local runtime as unavailable rather than down and empty field data as a missing handoff", () => {
    hook.mockReturnValue(base({ runtimeScope: "api-host", field: q({ data: { ...operatorSnapshot(), nodes: [] } }) }));
    render(<NucleusOperatorTelemetry />);
    expect(screen.getByText("encoder: native source required")).toBeTruthy();
    expect(screen.getByText("decoder: native source required")).toBeTruthy();
    expect(screen.getByText("field: no owned node records")).toBeTruthy();
    expect(screen.getByTestId("status-nucleus-local").textContent).toContain("not queried from cloud");
    expect(screen.queryByText("encoder reported down")).toBeNull();
  });
  it("shows the configured all-in-one profile without claiming power or mission acceptance", () => {
    hook.mockReturnValue(base({ health: q({ data: {
      deployment: { profile: "all-in-one", scope: "configuration-not-acceptance", piRequired: false,
        intelligenceMode: "offline", alwaysOn: "requested-native-verification-required",
        correctiveChanges: "exact-target-human-approval-required" },
    } }) }));
    render(<NucleusOperatorTelemetry />);
    expect(screen.getByTestId("text-hub-all-in-one").textContent).toMatch(/Pis optional/);
    expect(screen.getByTestId("text-hub-all-in-one").textContent).toMatch(/not production or mission acceptance/);
  });
  beforeEach(() => {
    hook.mockReset(); vi.useFakeTimers(); vi.setSystemTime(now); identity.userId = "fixture-owner";
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  it("always shows compression in compact Hub mode", () => {
    hook.mockReturnValue(base());
    render(<NucleusOperatorTelemetry compact />);
    expect(screen.getByTestId("metric-compression-factor").textContent).toBe("4.00x");
    expect(screen.getByTestId("metric-compression-savings").textContent).toBe("+75.0%");
    expect(screen.getByTestId("metric-compression-delivered").textContent).toBe("unavailable");
    expect(screen.getByTestId("status-compression-receipt").textContent).toBe("recent");
  });
  it("marks aged compression without another poll", () => {
    hook.mockReturnValue(base());
    render(<NucleusOperatorTelemetry compact />);
    act(() => { vi.advanceTimersByTime(65000); });
    expect(screen.getByTestId("status-compression-receipt").textContent).toBe("historical");
  });
  it("keeps expansion and failed receipt verification visible", () => {
    const snapshot = operatorSnapshot(); snapshot.nodes[0].latestReceipt!.compressionRatio = 0.5;
    snapshot.nodes[0].latestReceipt!.verification = "failed";
    hook.mockReturnValue(base({ field: q({ data: snapshot }) }));
    render(<NucleusOperatorTelemetry />);
    expect(screen.getByTestId("metric-compression-savings").textContent).toBe("-100.0%");
    expect(screen.getByTestId("row-nucleus-node-fixture-encoder").textContent).toMatch(/failed/);
    expect(screen.getByText(/neither is a byte-exact decode claim/)).toBeTruthy();
  });
  it("shows unavailable rather than a success for empty source data", () => {
    hook.mockReturnValue(base({ field: q({ data: { ...operatorSnapshot(), nodes: [] } }) }));
    render(<NucleusOperatorTelemetry />);
    expect(screen.getByTestId("metric-compression-factor").textContent).toBe("unavailable");
    expect(screen.getByTestId("state-field-none")).toBeTruthy();
  });
  it("hides retained data when session verification fails", () => {
    hook.mockReturnValue(base({ authState: "session-error" }));
    render(<NucleusOperatorTelemetry />);
    expect(screen.getByTestId("state-nucleus-auth")).toBeTruthy();
    expect(screen.queryByTestId("compression-readout")).toBeNull();
  });
  it("refreshes read sources without invoking a codec action", () => {
    const state = base(); hook.mockReturnValue(state);
    render(<NucleusOperatorTelemetry />);
    fireEvent.click(screen.getByTestId("button-nucleus-refresh"));
    expect(state.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByText("Encode")).toBeNull();
  });
  it("clears the selected node when verified identity changes", () => {
    const snapshot = operatorSnapshot();
    snapshot.nodes.push({ ...snapshot.nodes[0], nodeId: "fixture-second", nodeLabel: "Second fixture" });
    hook.mockReturnValue(base({ field: q({ data: snapshot }) }));
    const view = render(<NucleusOperatorTelemetry compact />);
    fireEvent.change(screen.getByTestId("select-compression-node"), { target: { value: "fixture-second" } });
    expect((screen.getByTestId("select-compression-node") as HTMLSelectElement).value).toBe("fixture-second");
    identity.userId = "different-fixture-owner"; view.rerender(<NucleusOperatorTelemetry compact />);
    expect((screen.getByTestId("select-compression-node") as HTMLSelectElement).value).toBe("fixture-encoder");
  });
});