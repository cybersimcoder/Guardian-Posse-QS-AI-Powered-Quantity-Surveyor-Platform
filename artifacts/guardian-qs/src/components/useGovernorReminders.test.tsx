import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useGovernorReminders, REMINDER_FRESHNESS_MS } from "./useGovernorReminders";

const start = Date.parse("2026-11-14T12:00:00Z");
function proposal(overrides = {}) {
  return { projectId: 1, proposalId: "request-1", leaseId: "lease-1",
    leaseExpiresAt: new Date(start + 20000).toISOString(),
    state: "pending", approvalRequired: true, approvalGranted: false, ...overrides };
}
function setup(overrides = {}) {
  const client = new QueryClient();
  const initialProps = { account: "clerk:account-a", scope: "session-a:1",
    projectId: 1, enabled: true, verified: true, paused: false, updatedAt: start,
    proposals: [proposal()], ...overrides };
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...renderHook(props => useGovernorReminders(props), { initialProps, wrapper }), initialProps, wrapper };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(start); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("metadata-only, lease-scoped in-app reminders", () => {
  it("is opt-in and requires current server-verified approval permission", () => {
    const view = setup({ enabled: false });
    expect(view.result.current.reminders).toHaveLength(0);
    view.rerender({ ...view.initialProps, enabled: true, verified: false });
    expect(view.result.current.reminders).toHaveLength(0);
    view.rerender({ ...view.initialProps, enabled: true, verified: true });
    expect(view.result.current.reminders).toHaveLength(1);
  });
  it("wakes at the reminder window and expires without another poll", () => {
    const view = setup({ proposals: [proposal({ leaseExpiresAt: new Date(start + 130000).toISOString() })] });
    expect(view.result.current.reminders).toHaveLength(0);
    act(() => vi.advanceTimersByTime(10000));
    expect(view.result.current.reminders).toHaveLength(1);
    act(() => vi.advanceTimersByTime(120000));
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("removes an expired reminder exactly at its lease boundary", () => {
    const view = setup();
    expect(view.result.current.reminders).toHaveLength(1);
    act(() => vi.advanceTimersByTime(20000));
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("fails closed when polling stops and freshness expires", () => {
    const view = setup({ proposals: [proposal({ leaseExpiresAt: new Date(start + 90000).toISOString() })] });
    act(() => vi.advanceTimersByTime(REMINDER_FRESHNESS_MS));
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("does not repeat a dismissed lease on polls, toggles or remounts", () => {
    const view = setup();
    act(() => view.result.current.dismiss(view.result.current.reminders[0]));
    view.rerender({ ...view.initialProps, updatedAt: start + 1, proposals: [proposal()] });
    expect(view.result.current.reminders).toHaveLength(0);
    view.rerender({ ...view.initialProps, enabled: false });
    view.rerender(view.initialProps);
    expect(view.result.current.reminders).toHaveLength(0);
    view.unmount();
    const again = renderHook(() => useGovernorReminders(view.initialProps), { wrapper: view.wrapper });
    expect(again.result.current.reminders).toHaveLength(0);
  });
  it.each([
    { state: "denied" }, { state: "executed" }, { state: "expired" },
    { approvalGranted: true }, { approvalRequired: false },
    { leaseExpiresAt: "invalid" }, { leaseId: "" }, { projectId: 2 },
  ])("stops reminders for ineligible metadata %j", patch => {
    const view = setup();
    view.rerender({ ...view.initialProps, proposals: [proposal(patch)] });
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it.each(["poll failure", "role revoked", "sign-out"])("stops immediately after %s", () => {
    const view = setup();
    view.rerender({ ...view.initialProps, verified: false });
    expect(view.result.current.reminders).toHaveLength(0);
    view.rerender(view.initialProps);
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("isolates account, project, proposal and lease deduplication", () => {
    const view = setup();
    act(() => view.result.current.dismiss(view.result.current.reminders[0]));
    view.rerender({ ...view.initialProps, account: "clerk:account-b", scope: "session-b:1" });
    expect(view.result.current.reminders).toHaveLength(1);
    view.rerender({ ...view.initialProps, projectId: 2, scope: "session-a:2", proposals: [proposal({ projectId: 2 })] });
    expect(view.result.current.reminders).toHaveLength(1);
    view.rerender({ ...view.initialProps, proposals: [proposal({ proposalId: "request-2" })] });
    expect(view.result.current.reminders).toHaveLength(1);
    view.rerender({ ...view.initialProps, proposals: [proposal({ leaseId: "lease-2" })] });
    expect(view.result.current.reminders).toHaveLength(1);
  });
  it("clears previous account reminders before another account's response arrives", () => {
    const view = setup();
    view.rerender({ ...view.initialProps, account: "clerk:account-b", scope: "session-b:1",
      verified: false, proposals: [] });
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("never restores a reminder whose lease expired while renewal was paused", () => {
    const view = setup();
    view.rerender({ ...view.initialProps, enabled: false, verified: false, paused: true });
    expect(view.result.current.reminders).toHaveLength(0);
    act(() => vi.advanceTimersByTime(20000));
    view.rerender(view.initialProps);
    expect(view.result.current.reminders).toHaveLength(0);
  });
  it("clears paused display state when verification fails", () => {
    const view = setup();
    view.rerender({ ...view.initialProps, enabled: false, verified: false, paused: true });
    view.rerender({ ...view.initialProps, enabled: false, verified: false });
    view.rerender(view.initialProps);
    expect(view.result.current.reminders).toHaveLength(0);
  });
});
