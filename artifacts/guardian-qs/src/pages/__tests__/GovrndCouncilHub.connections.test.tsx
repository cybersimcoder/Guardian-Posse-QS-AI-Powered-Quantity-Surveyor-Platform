import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import GovrndCouncilHub from "../GovrndCouncilHub";

const state = vi.hoisted(() => ({
  base: "", signedIn: true, deniedAudit: false, invalidBridges: false, dispatchStatus: 403,
  fetch: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ getApiBase: () => state.base }));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ authSource: "platform", userId: "local-operator", userEmail: "operator@example.test",
    isLoaded: true, isSignedIn: state.signedIn, apiSessionStatus: "ready" }),
}));
vi.mock("@/lib/hubToken", () => ({ hubFetch: (...args: unknown[]) => state.fetch(...args) }));
vi.mock("@/components/ClusterAdminReport", () => ({ ClusterAdminReport: () => null }));
const decision = {
  id: 1, agent_id: "GGAC", verdict: "approve", council_epoch: null, layers_affected: [],
  ai_confidence: 0.9, sta_signal_id: null, scm_change_id: null, fcc_command_id: null,
  crta_hash: "recorded-not-independently-verified", dispatched_at: null, created_at: "2026-10-24T12:00:00Z",
};
beforeEach(() => {
  Object.assign(state, { base: "", signedIn: true, deniedAudit: false, invalidBridges: false, dispatchStatus: 403 });
  state.fetch.mockReset();
  state.fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
    const path = url.slice(url.indexOf("/api") + 4);
    if (init.method === "POST") return Response.json({ message: "recorded response" }, { status: state.dispatchStatus });
    if (path === "/gpcr/bridge-status") return Response.json({
      bridges: state.invalidBridges ? null : ["GPCR", "STA", "SVC", "SCM"].map(family => ({ family, status: "connected", count: 2 })),
    });
    if (path === "/gpcr/correlate") return Response.json({
      gov_decisions_7d: [], sta_gov_signals_7d: 0, svc_open_vulns: 0, scm_pending_changes: 0,
    });
    if (path === "/gpcr/decisions") return Response.json({ decisions: [decision] });
    if (path === "/gpcr/feedback") return Response.json({ feedback: [] });
    if (path === "/scm/change-orders?status=pending") return Response.json({ change_orders: [] });
    if (path === "/gpcr/audit") return Response.json({ audit: [] }, { status: state.deniedAudit ? 403 : 200 });
    throw Error(`Unexpected council path: ${url}`);
  });
});
afterEach(cleanup);
const posts = () => state.fetch.mock.calls.filter(call => call[1]?.method === "POST");
async function show() {
  render(<GovrndCouncilHub />);
  await screen.findByText("FAM-GPCR");
}
describe("Gov^rnd working connections", () => {
  it("loads all six actual API paths without dispatching or claiming operation verification", async () => {
    await show();
    expect(state.fetch.mock.calls.map(call => call[0])).toEqual(expect.arrayContaining([
      "/api/gpcr/bridge-status", "/api/gpcr/correlate", "/api/gpcr/decisions",
      "/api/gpcr/feedback", "/api/scm/change-orders?status=pending", "/api/gpcr/audit",
    ]));
    expect(posts()).toHaveLength(0);
    expect(screen.getByText(/database query succeeded/).textContent).toContain("not approved project requirements");
    for (const tab of ["Decisions", "SCM Gate", "Feedback", "Audit", "Overview"]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${tab}`) }));
    }
    expect(screen.getByText("FAM-GPCR")).toBeTruthy();
  });
  it("isolates an admin audit denial while retaining successful bridge reads", async () => {
    state.deniedAudit = true; await show();
    await screen.findByText(/audit: Request not confirmed \(HTTP 403\)/);
    expect(screen.getByText("FAM-SCM")).toBeTruthy();
  });
  it("discards malformed bridge payloads without crashing the other sources", async () => {
    state.invalidBridges = true; render(<GovrndCouncilHub />);
    await screen.findByText(/bridges: source unavailable or invalid/);
    expect(screen.getByText(/No connection or empty-ledger result is inferred/)).toBeTruthy();
  });
  it("surfaces a refused dispatch and never treats HTTP 403 as completion", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: /^Decisions/ }));
    fireEvent.click(screen.getByRole("button", { name: /Dispatch/ }));
    await screen.findByText(/Action not confirmed.*HTTP 403/);
    expect(posts()).toHaveLength(1);
    expect(posts()[0][0]).toBe("/api/gpcr/decisions/1/dispatch");
  });
  it("does not post a decision with missing rationale or invalid confidence", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: /Register Decision/i }));
    await screen.findByText(/confidence from 0 to 1 are required/);
    fireEvent.change(screen.getByPlaceholderText("rationale"), { target: { value: "Human-reviewed basis" } });
    fireEvent.change(screen.getByPlaceholderText("confidence 0–1"), { target: { value: "Infinity" } });
    fireEvent.click(screen.getByRole("button", { name: /Register Decision/i }));
    expect(posts()).toHaveLength(0);
  });
  it("submits a validated decision and refreshes the retained source records", async () => {
    state.dispatchStatus = 200; await show();
    fireEvent.change(screen.getByPlaceholderText("rationale"), { target: { value: "Human-reviewed basis" } });
    fireEvent.click(screen.getByRole("button", { name: /Register Decision/i }));
    await screen.findByText("recorded response");
    expect(JSON.parse(posts()[0][1].body)).toMatchObject({ rationale: "Human-reviewed basis", ai_confidence: 0.9 });
    await waitFor(() => expect(state.fetch.mock.calls.filter(call => call[1]?.method !== "POST")).toHaveLength(12));
  });
  it("keeps signed-out sessions from making any API calls", async () => {
    state.signedIn = false; render(<GovrndCouncilHub />);
    await screen.findByText(/bridges: source unavailable or invalid/);
    expect(state.fetch).not.toHaveBeenCalled();
  });
});
