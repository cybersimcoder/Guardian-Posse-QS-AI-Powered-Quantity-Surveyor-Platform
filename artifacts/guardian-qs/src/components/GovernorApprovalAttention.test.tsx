import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({
  userId: "actor-a", canApprove: true, terminal: false, apiStatus: "ready", expiry: Date.now() + 600000,
   decisions: vi.fn(), summary: vi.fn(), details: vi.fn(), secondPage: false, changedPayload: false,
   token: vi.fn(async () => "fixture-transport"),
  signedIn: true, failPoll: false,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  authSource: "clerk", userId: state.userId, userEmail: "fixture@invalid.test", apiSessionEpoch: 1,
   isSignedIn: state.signedIn, apiSessionStatus: state.apiStatus, getApiToken: state.token,
}) }));
vi.mock("@workspace/api-client-react", () => ({
  listGuardianGovernorAttention: async (params: any, options: any) => {
    const deferred = state.summary(params, options);
    if (state.failPoll) throw Error("unavailable");
    if (deferred) return deferred;
    return { ok: true, canApprove: state.canApprove, nextCursor: state.secondPage && !params.after ? 1 : null,
      items: state.terminal || state.userId !== "actor-a" ? [] : [{
        id: params.after ? 2 : 1, projectId: params.after ? 2 : 1, projectName: params.after ? "Second project" : "Fixture project",
        proposalId: "probe-1", agentId: "configured-agent", toolId: "nucleus.nc2.roundtrip", action: "verify",
        policyVersion: 3, payloadHash: "a".repeat(64), policyDigest: "b".repeat(64),
        leaseId: "lease-1", leaseExpiresAt: new Date(state.expiry).toISOString(),
      }] };
  },
  listGuardianGovernorProposals: async (params: any) => {
    state.details(params);
    return { ok: true, canApprove: state.canApprove,
    proposals: state.terminal || state.userId !== "actor-a" ? [] : [{
      projectId: params.projectId, proposalId: "probe-1", state: "pending", approvalRequired: true,
      approvalGranted: false, agentId: "configured-agent", toolId: "nucleus.nc2.roundtrip",
      action: "verify", payload: { sampleId: "gp-nc2-public-probe-v1" }, policyVersion: 3, payloadHash: (state.changedPayload ? "c" : "a").repeat(64),
      policyDigest: "b".repeat(64), leaseId: "lease-1", leaseExpiresAt: new Date(state.expiry).toISOString(),
    }] };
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
  return { ...render(ui()), ui, client };
}
beforeEach(() => {
  state.userId = "actor-a"; state.canApprove = true; state.terminal = false; state.apiStatus = "ready";
  state.expiry = Date.now() + 600000; state.decisions.mockClear(); state.summary.mockClear(); state.details.mockClear();
  state.secondPage = false; state.changedPayload = false; state.signedIn = true; state.failPoll = false;
  state.token.mockReset(); state.token.mockResolvedValue("fixture-transport");
  state.summary.mockReset();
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
    expect(await screen.findByRole("dialog")).toBeTruthy();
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
    await screen.findByRole("dialog");
    state.userId = "actor-b"; view.rerender(view.ui());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("configured-agent")).toBeNull();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it("paginates across projects and fetches only the explicitly selected project's payload", async () => {
    state.secondPage = true;
    mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    expect(state.details).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await screen.findByText("Second project · project 2");
    fireEvent.click(screen.getByRole("button", { name: "Review proposed action" }));
    await screen.findByRole("dialog");
    expect(state.details).toHaveBeenCalledWith({ projectId: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Allow once" }));
    await screen.findByText(/Primary receipt #42/);
    expect(state.decisions.mock.calls[0][0].projectId).toBe(2);
    expect(state.summary.mock.calls[0][1]).toMatchObject({ credentials: "omit", cache: "no-store" });
  });
  it("removes decision controls when refreshed approval authority is revoked", async () => {
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("button", { name: "Review proposed action" }));
    await screen.findByRole("dialog");
    state.canApprove = false;
    await view.client.invalidateQueries({ queryKey: ["approval-attention-summary"] });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it("does not review an expired request or a changed exact payload", async () => {
    state.expiry = Date.now() - 1;
    const view = mount();
    fireEvent.click(screen.getByRole("button", { name: "Approval attention" }));
    await screen.findByText("No active request awaiting approval on this page.");
    expect(screen.queryByRole("button", { name: "Review proposed action" })).toBeNull();
    state.expiry = Date.now() + 600000; state.changedPayload = true;
    await view.client.invalidateQueries({ queryKey: ["approval-attention-summary"] });
    fireEvent.click(await screen.findByRole("button", { name: "Review proposed action" }));
    await screen.findByText(/Request or access changed/);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("hides review and cached rows when the hosted API session stops being ready", async () => {
    const view = mount();
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    fireEvent.click(screen.getByRole("button", { name: "Review proposed action" }));
    await screen.findByRole("dialog");
    state.apiStatus = "error"; view.rerender(view.ui());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Fixture project · project 1")).toBeNull();
  });
  it("drops a late summary from an account that has signed out", async () => {
    let resolve!: (value: any) => void;
    state.summary.mockReturnValueOnce(new Promise(r => { resolve = r; }));
    const view = mount();
    await waitFor(() => expect(state.summary).toHaveBeenCalledTimes(1));
    state.userId = "actor-b"; view.rerender(view.ui());
    await waitFor(() => expect(state.summary).toHaveBeenCalledTimes(2));
    await act(async () => resolve({ ok: true, canApprove: true, nextCursor: null,
      items: [{ id: 99, projectId: 99, projectName: "Old private project", leaseExpiresAt: new Date(state.expiry).toISOString() }] }));
    fireEvent.click(screen.getByRole("button", { name: "Approval attention" }));
    expect(screen.queryByText(/Old private project/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Needs your approval/ })).toBeNull();
  });
  it("refreshes at a finite interval and stops when unmounted", async () => {
    vi.useFakeTimers();
    const view = mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(state.summary).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(14900); });
    expect(state.summary).toHaveBeenCalledTimes(2);
    view.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(state.summary).toHaveBeenCalledTimes(2);
  });
  it("times out a stalled token exchange instead of waiting forever", async () => {
    vi.useFakeTimers();
    state.token.mockReturnValue(new Promise(() => {}));
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Approval attention" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15001); });
    expect(screen.getByRole("alert").textContent).toMatch(/Could not read project approvals/);
    expect(state.summary).not.toHaveBeenCalled();
  });
  async function optInToReminder() {
    fireEvent.click(await screen.findByRole("button", { name: /Needs your approval/ }));
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me before/ }));
  }
  it.each([false, true])("preserves only undismissed metadata reminders through renewal; dismissed=%s", async dismissed => {
    state.expiry = Date.now() + 90000;
    const view = mount();
    await optInToReminder();
    const reminder = await screen.findByRole("status", { name: "Approval expiry reminders" });
    expect(reminder.textContent).toContain("probe-1 in project 1");
    expect(reminder.textContent).not.toMatch(/gp-nc2-public-probe-v1|configured-agent/);
    expect(state.details).not.toHaveBeenCalled();
    if (dismissed) fireEvent.click(screen.getByRole("button", { name: "Dismiss reminder" }));
    state.apiStatus = "loading"; view.rerender(view.ui());
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", { name: /Remind me before/ });
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
    state.apiStatus = "ready"; view.rerender(view.ui());
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(state.summary.mock.calls.length).toBeGreaterThanOrEqual(2));
    if (dismissed) expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    else expect(await screen.findByRole("status", { name: "Approval expiry reminders" })).toBeTruthy();
    expect(state.decisions).not.toHaveBeenCalled();
  });
  it.each(["poll failure", "role revocation", "terminal state"])("clears an expiry reminder on %s", async reason => {
    state.expiry = Date.now() + 90000;
    mount();
    await optInToReminder();
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    if (reason === "poll failure") state.failPoll = true;
    else if (reason === "role revocation") state.canApprove = false;
    else state.terminal = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh approval status" }));
    await waitFor(() => expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull());
  });
  it.each(["identity change", "sign-out", "API session loss"])("clears reminders and opt-in on %s", async reason => {
    state.expiry = Date.now() + 90000;
    const view = mount();
    await optInToReminder();
    await screen.findByRole("status", { name: "Approval expiry reminders" });
    if (reason === "identity change") state.userId = "actor-b";
    else if (reason === "sign-out") state.signedIn = false;
    else state.apiStatus = "error";
    view.rerender(view.ui());
    expect(screen.queryByRole("status", { name: "Approval expiry reminders" })).toBeNull();
    state.userId = "actor-a"; state.signedIn = true; state.apiStatus = "ready"; view.rerender(view.ui());
    const toggle = screen.getByRole("button", { name: /approval attention|Needs your approval/i });
    if (toggle.getAttribute("aria-expanded") !== "true") fireEvent.click(toggle);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Remind me before/ }).checked).toBe(false);
  });
  it("uses the open summary page for reminders without fetching proposal payloads", async () => {
    state.secondPage = true; state.expiry = Date.now() + 90000;
    mount();
    await optInToReminder();
    expect(await screen.findByText(/probe-1 in project 1 expires/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByText(/probe-1 in project 2 expires/)).toBeTruthy();
    expect(screen.queryByText(/probe-1 in project 1 expires/)).toBeNull();
    expect(state.details).not.toHaveBeenCalled();
  });
});
