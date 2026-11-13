import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({
  userId: "actor-a", canApprove: true, terminal: false, apiStatus: "ready", expiry: Date.now() + 600000,
  decisions: vi.fn(),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  authSource: "clerk", userId: state.userId, userEmail: "fixture@invalid.test", apiSessionEpoch: 1,
  isSignedIn: true, apiSessionStatus: state.apiStatus, getApiToken: async () => "fixture-transport",
}) }));
vi.mock("@workspace/api-client-react", () => ({
  listProjects: async () => [{ id: 1, name: "Fixture project" }],
  listGuardianGovernorProposals: async () => ({ ok: true, canApprove: state.canApprove,
    proposals: state.terminal || state.userId !== "actor-a" ? [] : [{
      projectId: 1, proposalId: "probe-1", state: "pending", approvalRequired: true,
      approvalGranted: false, agentId: "configured-agent", toolId: "nucleus.nc2.roundtrip",
      action: "verify", payload: { sampleId: "gp-nc2-public-probe-v1" }, policyVersion: 3, payloadHash: "a".repeat(64),
      policyDigest: "b".repeat(64), leaseExpiresAt: new Date(state.expiry).toISOString(),
    }] }),
  decideGuardianGovernorProposal: async (input: any, options: any) => {
    state.decisions(input, options); state.terminal = true;
    return { ok: true, decision: input.decision, proposalId: input.proposalId, receiptId: 42 };
  },
}));
import { GovernorApprovalAttention } from "./GovernorApprovalAttention";
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><GovernorApprovalAttention /></QueryClientProvider>;
  return { ...render(ui()), ui };
}
beforeEach(() => {
  state.userId = "actor-a"; state.canApprove = true; state.terminal = false; state.apiStatus = "ready";
  state.expiry = Date.now() + 600000; state.decisions.mockClear();
});
afterEach(cleanup);
describe("compact receipt-backed approval attention", () => {
  it("does not misreport an unavailable API connection as an empty approval queue", () => {
    state.apiStatus = "error";
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Approval attention" }));
    expect(screen.getByText("Connect your API session before reading or reviewing approvals.")).toBeTruthy();
    expect(screen.queryByText("No active request awaiting approval in this project.")).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it.each(["Allow once", "Deny"])("records %s against the reviewed exact action, not an email form", async label => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Review proposed action" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: label }));
    await screen.findByText(/Primary receipt #42/);
    expect(state.decisions).toHaveBeenCalledTimes(1);
    expect(state.decisions.mock.calls[0][0]).toEqual({ projectId: 1, proposalId: "probe-1",
      decision: label === "Deny" ? "deny" : "approve", expectedPayloadHash: "a".repeat(64),
      expectedPolicyDigest: "b".repeat(64) });
    expect(state.decisions.mock.calls[0][1].credentials).toBe("omit");
  });
  it("keeps decisions unavailable to a wrong-role reader", async () => {
    state.canApprove = false; mount();
    fireEvent.click(await screen.findByRole("button", { name: /Awaiting authorized approver/ }));
    await screen.findByText(/An authorized approver must sign in/);
    expect(screen.queryByRole("button", { name: "Review proposed action" })).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it("hides an old account's open review immediately on identity change", async () => {
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Review proposed action" }));
    state.userId = "actor-b"; view.rerender(view.ui());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("configured-agent")).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
});
