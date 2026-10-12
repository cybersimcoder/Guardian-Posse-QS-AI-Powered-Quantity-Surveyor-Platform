import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HubGovernanceTelemetry } from "./HubGovernanceTelemetry";

const hook = vi.fn();
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ authSource: "t", userId: "u1", isSignedIn: true }) }));
vi.mock("@/hooks/use-hub-governance-telemetry", () => ({ useHubGovernanceTelemetry: (id?: number) => hook(id) }));

const q = (o: object = {}) => ({ isError: false, error: null, isPending: false, isFetching: false, dataUpdatedAt: Date.now(), data: undefined, ...o });
const base = (o: object = {}) => ({ projects: q({ data: [{ id: 3, name: "Alpha" }] }), health: q(), governance: q(),
  enabled: true, apiBase: "", authState: "ready", refresh: vi.fn(), ...o });

describe("HubGovernanceTelemetry", () => {
  it("exports the authenticated receipt snapshot without inventing a signed certificate", () => {
    const evidence = { exportFormat: "guardian-governor-v1", projectId: 3, proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64), disclaimer: "recorded evidence" };
    hook.mockReturnValue(base({ governance: q({ data: { evidence, chain: { status: "empty", checked: 0 } } }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    const link = screen.getByRole("link", { name: "Download CRTA receipt snapshot (not a signed certificate)" });
    const payload = JSON.parse(decodeURIComponent(link.getAttribute("href")!.split(",")[1]));
    expect(payload.exportKind).toBe("evidence-snapshot-not-issued-certificate");
    expect(payload.evidence).toEqual(evidence);
    expect(payload.projectId).toBe(3);
  });
  it.each([
    { isError: true },
    { fetchStatus: "paused" },
    { dataUpdatedAt: 0 },
    { dataUpdatedAt: Date.now() - 120000 },
    { dataUpdatedAt: Date.now() + 120000 },
  ])("does not export failed, paused or non-current receipts: %j", state => {
    const evidence = { exportFormat: "guardian-governor-v1", projectId: 3, proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64), disclaimer: "recorded evidence" };
    hook.mockReturnValue(base({ governance: q({ data: { evidence }, ...state }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    expect(screen.queryByRole("link", { name: /Download CRTA receipt snapshot/ })).toBeNull();
  });
  beforeEach(() => { hook.mockReset(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  it("distinguishes an online API and database from failed native loopback probes", () => {
    hook.mockReturnValue(base({ health: q({ data: {
      status: "error", services: {
        postgres: { status: "ok", latency_ms: 5 },
        nucleus_encoder: { status: "error", latency_ms: -1 },
        guardian_qs: { status: "error", latency_ms: -1 },
      }, uptime_s: 10, timestamp: new Date().toISOString(),
    } }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.getByTestId("api-response-status").textContent).toMatch(/API response received.*Database probe: ok/);
    expect(screen.getByTestId("probe-scope-explanation").textContent).toMatch(/not a check of the published website/);
    expect(screen.getByTestId("probe-nucleus_encoder").textContent).toMatch(/error/);
  });
  it("hides data when signed out", () => {
    hook.mockReturnValue(base({ authState: "signed-out", projects: q({ data: [{ id: 3, name: "Alpha" }] }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.getByTestId("state-auth")).toBeTruthy();
    expect(screen.queryByText(/Alpha/)).toBeNull();
  });
  it("shows manual input when projects fail", () => {
    hook.mockReturnValue(base({ projects: q({ isError: true, error: new Error("x") }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.getByTestId("input-project-id")).toBeTruthy();
  });
  it("shows authenticated empty evidence honestly", () => {
    const evidence = { exportFormat: "guardian-governor-v1", projectId: 3, proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64), disclaimer: "d" };
    hook.mockReturnValue(base({ governance: q({ data: { evidence, chain: { status: "empty", checked: 0, reason: "r" } } }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    expect(screen.getByTestId("state-no-receipts")).toBeTruthy();
  });
  it("marks retained data as not live and shows runtime false flags", () => {
    const health = { status: "ok", services: { db: { status: "ok", latency_ms: 4 } }, uptime_s: 5, timestamp: "2024-01-01T00:00:00Z",
      runtime: { platform: "linux", arch: "x64", scope: "api-host", hostIdentityVerified: false, controlEffectsVerified: false } };
    hook.mockReturnValue(base({ health: q({ data: health, isError: true, error: new Error("boom") }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.getByTestId("status-probes").textContent).toMatch(/NOT live/);
    expect(screen.getByTestId("text-runtime").textContent).toMatch(/Host identity verified: false/);
  });
  it("shows recorded execution receipts without claiming host protection", () => {
    const evidence = { projectId: 3, proposals: [], approvals: [], receipts: [{
      id: 1, sequence: 1, eventType: "execution", outcome: "executed",
      createdAt: new Date().toISOString(), receiptHash: "a".repeat(64),
    }], chainHead: "a".repeat(64), disclaimer: "Hash chain only" };
    hook.mockReturnValue(base({ governance: q({ data: { evidence, chain: { status: "consistent", checked: 1 } } }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    expect(screen.getByTestId("stat-executed").textContent).toBe("1");
    expect(screen.getByTestId("row-receipt-1").textContent).toMatch(/executed/);
    expect(screen.getByTestId("text-chain").textContent).toMatch(/not native protection/);
  });
  it("loads a selected project and invokes refresh without mutations", () => {
    const state = base(); hook.mockReturnValue(state);
    render(<HubGovernanceTelemetry />);
    fireEvent.change(screen.getByTestId("select-project"), { target: { value: "3" } });
    expect(hook).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByTestId("button-refresh"));
    expect(state.refresh).toHaveBeenCalledOnce();
  });
  it("ages data out even without another successful poll", () => {
    vi.useFakeTimers();
    hook.mockReturnValue(base({ health: q({ data: { status: "ok", services: {}, uptime_s: 0, timestamp: new Date().toISOString() },
      dataUpdatedAt: Date.now() }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.getByTestId("status-probes").textContent).toMatch(/recent read/);
    act(() => { vi.advanceTimersByTime(65000); });
    expect(screen.getByTestId("status-probes").textContent).toMatch(/STALE - NOT live/);
  });
  it("hides retained data on a session error", () => {
    hook.mockReturnValue(base({ authState: "session-error", projects: q({ data: [{ id: 3, name: "Alpha" }] }) }));
    render(<HubGovernanceTelemetry />);
    expect(screen.queryByTestId("panel-probes")).toBeNull();
    expect(screen.queryByText(/Alpha/)).toBeNull();
  });
  it("offers a hash-only automatic verification report without any execute or approve controls", () => {
    const evidence = { exportFormat: "guardian-governor-v1", projectId: 3, proposals: [], approvals: [],
      receipts: [], chainHead: "0".repeat(64), disclaimer: "d" };
    const assurance = { format: "gp.hub.governance-assurance.v1", status: "empty", receiptsChecked: 0,
      checkedAt: new Date().toISOString(), evidenceSha256: "b".repeat(64), coverage: "governor-v1-evidence-only" };
    hook.mockReturnValue(base({ governance: q({ data: { evidence, chain: { status: "empty", checked: 0 }, assurance } }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    expect(screen.getByTestId("assurance-digest").textContent).toContain("b".repeat(64));
    const link = screen.getByRole("link", { name: "Download hash-only verification report" });
    expect(link.getAttribute("download")).toBe("governance-check-3.json");
    const exported = JSON.parse(decodeURIComponent(link.getAttribute("href")!.split(",")[1]));
    expect(exported.evidenceSha256).toBe(assurance.evidenceSha256);
    expect(screen.queryByRole("button", { name: /^execute|^approve/i })).toBeNull();
    expect(screen.getByTestId("automatic-assurance").textContent).toContain("system changes require human approval");
  });
  it("hides verification digest and download after an evidence read fails", () => {
    hook.mockReturnValue(base({ governance: q({ isError: true, data: { evidence: {
      projectId: 3, proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64),
    }, chain: { status: "empty" }, assurance: { status: "consistent", evidenceSha256: "b".repeat(64) } } }) }));
    render(<HubGovernanceTelemetry initialProjectId={3} />);
    expect(screen.queryByTestId("assurance-digest")).toBeNull();
    expect(screen.queryByRole("link", { name: "Download hash-only verification report" })).toBeNull();
    expect(screen.getByTestId("automatic-assurance").textContent).toContain("Current verification unavailable");
  });
});
