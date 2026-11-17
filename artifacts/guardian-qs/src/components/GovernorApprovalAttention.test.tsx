import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({
  userId: "actor-a", canApprove: true, terminal: false, apiStatus: "ready", expiry: Date.now() + 600000,
  decisions: vi.fn(), signedIn: true, failPoll: false,
  list: vi.fn(), delay: null as Promise<void> | null,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  authSource: "clerk", userId: state.userId, userEmail: "fixture@invalid.test", apiSessionEpoch: 1,
  isSignedIn: state.signedIn, apiSessionStatus: state.apiStatus, getApiToken: async () => "fixture-transport",
}) }));
vi.mock("@workspace/api-client-react", () => ({
  listProjects: async () => [{ id: 1, name: "Fixture project" }],
  listGuardianGovernorProposals: async (...args: any[]) => {
    state.list(...args);
    if (state.failPoll) throw Error("unavailable");
    const response = { ok: true, canApprove: state.canApprove,
    proposals: state.terminal || state.userId !== "actor-a" ? [] : [{
      projectId: 1, proposalId: "probe-1", leaseId: "lease-1", state: "pending", approvalRequired: true,
      approvalGranted: false, agentId: "configured-agent", toolId: "nucleus.nc2.roundtrip",
      action: "verify", payload: { sampleId: "gp-nc2-public-probe-v1" }, policyVersion: 3, payloadHash: "a".repeat(64),
      policyDigest: "b".repeat(64), leaseExpiresAt: new Date(state.expiry).toISOString(),
    }] };
    await state.delay;
    return response;
  },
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
  state.signedIn = true; state.failPoll = false; state.list.mockClear(); state.delay = null;
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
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
  it("shows optional metadata-only reminders and deduplicates refreshes and dismissal", async () => {
    state.expiry = Date.now() + 90000;
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    const reminder = await screen.findByRole("status", { name: "Approval expiry reminders" });
    expect(reminder.textContent).toContain("probe-1 in project 1");
    expect(reminder.textContent).not.toContain("gp-nc2-public-probe-v1");
    expect(reminder.textContent).not.toContain("configured-agent");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss reminder" }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(state.list).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it.each(["poll failure", "role revocation", "denial or execution"])("clears a reminder on %s", async reason => {
    state.expiry = Date.now() + 90000;
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    if (reason === "poll failure") state.failPoll = true;
    else if (reason === "role revocation") state.canApprove = false;
    else state.terminal = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull());
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it.each(["identity change", "sign-out", "API session loss"])("clears reminders and opt-in on %s", async reason => {
    state.expiry = Date.now() + 90000;
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    if (reason === "identity change") state.userId = "actor-b";
    else if (reason === "sign-out") state.signedIn = false;
    else state.apiStatus = "error";
    view.rerender(view.ui());
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    state.userId = "actor-a"; state.signedIn = true; state.apiStatus = "ready";
    view.rerender(view.ui());
    const toggle = screen.getByRole("button", { name: /approval attention|Needs your approval/i });
    if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
    expect((screen.getByRole("checkbox", { name: /Remind me before/ }) as HTMLInputElement).checked).toBe(false);
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it("ignores an old account's delayed poll after switching accounts", async () => {
    state.expiry = Date.now() + 90000;
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    let finish!: () => void;
    state.delay = new Promise<void>(resolve => { finish = resolve; });
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(state.list).toHaveBeenCalledTimes(2));
    state.delay = null; state.userId = "actor-b";
    view.rerender(view.ui());
    await act(async () => { finish(); });
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Approval attention" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    await screen.findByText("No active request awaiting approval in this project.");
    expect(screen.queryByText(/Approval request probe-1/)).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it("preserves opt-in through successful routine token refresh into the final two minutes", async () => {
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    state.expiry = start + 600000;
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    // The real provider uses loading -> ready when its 45-second token cache
    // expires. The verified account/session identity does not change.
    vi.setSystemTime(start + 46000);
    state.apiStatus = "loading";
    view.rerender(view.ui());
    const checkbox = screen.getByRole("checkbox", { name: /Remind me before/ }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    state.apiStatus = "ready";
    view.rerender(view.ui());
    expect(checkbox.checked).toBe(true);
    vi.setSystemTime(start + 480001);
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    expect(await screen.findByRole("status", { name: "Approval expiry reminders" })).toBeTruthy();
    expect(checkbox.checked).toBe(true);
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it.each([false, true])("restores only undismissed reminders after renewal in the expiry window; dismissed=%s", async dismissed => {
    state.expiry = Date.now() + 90000;
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    if (dismissed) fireEvent.click(screen.getByRole("button", { name: "Dismiss reminder" }));
    state.apiStatus = "loading";
    view.rerender(view.ui());
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    state.apiStatus = "ready";
    view.rerender(view.ui());
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(state.list.mock.calls.length).toBeGreaterThanOrEqual(2));
    if (dismissed) {
      expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    } else {
      expect(await screen.findByRole("status", { name: "Approval expiry reminders" })).toBeTruthy();
      expect(screen.getAllByRole("button", { name: "Dismiss reminder" })).toHaveLength(1);
    }
    expect(state.decisions).not.toHaveBeenCalled();
  });
});
