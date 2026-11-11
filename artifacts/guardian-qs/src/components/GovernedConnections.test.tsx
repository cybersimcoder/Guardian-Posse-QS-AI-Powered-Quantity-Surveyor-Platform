import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GovernedConnections } from "./GovernedConnections";

const state = vi.hoisted(() => ({
  signedIn: true, runtimeScope: "native-hub", runtimeError: false,
  sourceTime: new Date().toISOString(), verigate: "ready", failBook: false, failCouncil: false,
  read: vi.fn(), project: vi.fn(), refresh: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: state.signedIn, userId: "operator", authSource: "platform", apiSessionStatus: "ready", getApiToken: vi.fn() }),
}));
vi.mock("@/lib/hub-operator-read", () => ({
  readHubOperatorJSON: (...args: unknown[]) => state.read(...args),
}));
const q = <T,>(data: T) => ({ data, isError: false, isPending: false, dataUpdatedAt: Date.now() - 100, fetchStatus: "idle" });
vi.mock("@/hooks/use-nucleus-operator-telemetry", () => ({
  useNucleusOperatorTelemetry: () => ({
    runtimeScope: state.runtimeScope, health: q({}),
    nucleus: { ...q({ ts: state.sourceTime, encoder: { up: true }, decoder: { up: true } }), isError: state.runtimeError },
    refresh: state.refresh,
  }),
}));
vi.mock("@/hooks/use-hub-governance-telemetry", () => ({
  useHubGovernanceTelemetry: (id: number | undefined) => {
    state.project(id);
    return { projects: q([{ id: 7, name: "Owned project" }]), governance: q({ evidence: { receipts: [] } }), refresh: state.refresh };
  },
}));
vi.mock("@/hooks/use-verigate-operational-evidence", () => ({
  useVerigateOperationalEvidence: () => ({ status: state.verigate, data: null, refresh: state.refresh }),
}));
let client: QueryClient;
beforeEach(() => {
  Object.assign(state, { signedIn: true, runtimeScope: "native-hub", runtimeError: false,
    sourceTime: new Date().toISOString(), verigate: "ready", failBook: false, failCouncil: false });
  state.read.mockReset(); state.project.mockClear(); state.refresh.mockClear();
  state.read.mockImplementation(async (_base: string, path: string) => {
    if (path === "/nucleus/codebooks/status") {
      if (state.failBook) throw Error("403");
      return { readiness: { codebookMode: "active_evaluation" }, trust: { trustedPublicKeyConfigured: true },
        activeCodebook: { codebookId: "evaluation-book", artifactDigest: "a".repeat(64), state: "active_evaluation" } };
    }
    if (state.failCouncil) throw Error("unavailable");
    return { bridges: ["GPCR", "STA", "SVC", "SCM"].map(family => ({ family, status: "connected", count: 1 })) };
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});
afterEach(() => { cleanup(); client.clear(); });
function show() { render(<QueryClientProvider client={client}><GovernedConnections /></QueryClientProvider>); }
describe("governed connection readbacks", () => {
  it("reads real source paths without promoting independent positives to end-to-end verification", async () => {
    show();
    await screen.findByText(/evaluation-book: active_evaluation/);
    expect(screen.getByTestId("connection-read-0").textContent).toContain("reports up");
    expect(screen.getByTestId("connection-read-2").textContent).toContain("exact restoration is not established");
    expect(screen.getByTestId("connection-read-3").textContent).toContain("not linked to the selected project");
    expect(screen.getByTestId("connection-read-4").textContent).toContain("Select an owned project");
    expect(screen.getByRole("status").textContent).toContain("NOT VERIFIED");
    expect(state.read.mock.calls.map(call => call[1])).toEqual(expect.arrayContaining(["/nucleus/codebooks/status", "/gpcr/bridge-status"]));
    expect(screen.getAllByRole("link", { name: /^Open / })).toHaveLength(6);
    expect(screen.getByText(/Engineering crosswalk only/).textContent).toContain("approved requirement baseline");
  });
  it("uses the selected owned project for the existing Governor evidence hook", async () => {
    show();
    fireEvent.change(screen.getByRole("combobox", { name: "Governor project scope" }), { target: { value: "7" } });
    await waitFor(() => expect(state.project).toHaveBeenLastCalledWith(7));
    expect(screen.getByTestId("connection-read-4").textContent).toContain("Project 7: 0 recorded receipts");
    expect(screen.getByRole("status").textContent).toContain("NOT VERIFIED");
  });
  it("does not claim installed encoder/decoder observations on a hosted API", () => {
    state.runtimeScope = "api-host"; show();
    expect(screen.getByTestId("connection-read-0").textContent).toContain("not observed");
    expect(screen.getByTestId("connection-read-2").textContent).toContain("no exact-byte result inferred");
  });
  it("discards aged native status instead of treating a recent query as a current source", () => {
    state.sourceTime = new Date(Date.now() - 61000).toISOString(); show();
    expect(screen.getByTestId("connection-read-0").textContent).toContain("unavailable");
  });
  it("isolates source denial and never equates missing samples with successful verification", async () => {
    state.failBook = true; state.verigate = "forbidden"; show();
    await waitFor(() => expect(state.read).toHaveBeenCalledTimes(2));
    await screen.findByText(/GPCR: connected/);
    expect(screen.getByTestId("connection-read-1").textContent).toContain("unavailable or not authorized");
    expect(screen.getByTestId("connection-read-3").textContent).toContain("forbidden");
    fireEvent.click(screen.getByRole("button", { name: "Refresh tool check-ins" }));
    expect(state.refresh).toHaveBeenCalledTimes(3);
  });
  it("does not request or display tool evidence while signed out", () => {
    state.signedIn = false; show();
    expect(screen.getByRole("status").textContent).toContain("verified session is required");
    expect(screen.queryByTestId("connection-read-0")).toBeNull();
    expect(state.read).not.toHaveBeenCalled();
  });
});
