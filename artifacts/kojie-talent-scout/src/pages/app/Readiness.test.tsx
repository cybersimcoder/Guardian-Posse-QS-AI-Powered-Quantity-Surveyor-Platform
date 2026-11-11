import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Readiness from "./Readiness";

const h = vi.hoisted(() => ({ isAdmin: true, get: vi.fn(), verify: vi.fn() }));
vi.mock("@/components/layout/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ email: "a@x.test", isAdmin: h.isAdmin }) }));
vi.mock("@/lib/api", () => ({ getRecruiterReadiness: () => h.get(), verifyRecruiterMailboxAccess: () => h.verify() }));

function base(over: any = {}) {
  return {
    scope: "preview", observedAt: "2025-01-01T00:00:00Z", summaryState: "blocked",
    checks: [{ id: "smtp", title: "SMTP", status: "blocked", detail: "Missing config", nextStep: "Configure mailbox", evidenceSource: "preview probe", checkedAt: null }],
    cleanup: { approvedScouts: 1, archivedScouts: 1, missingScouts: 0, remainingScouts: 0, approvedJobs: 0, closedJobs: 0, missingJobs: 0, remainingJobs: 0, activeOperatorScouts: 0 },
    mailbox: { configured: true, authenticationStatus: "not_verified", lastCheckedAt: null },
    limitations: ["Delivery is not verified"], ...over,
  };
}
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><Readiness /></QueryClientProvider>);
  return qc;
}
afterEach(() => { cleanup(); h.isAdmin = true; h.get.mockReset(); h.verify.mockReset(); });

describe("Readiness", () => {
  it("shows blocked preview configuration and limitations", async () => {
    h.get.mockResolvedValue(base());
    mount();
    expect((await screen.findByTestId("readiness-scope")).textContent).toMatch(/Preview/);
    expect(screen.getByTestId("readiness-summary-state").textContent).toContain("Blocked");
    expect(screen.getByTestId("check-status-smtp").textContent).toContain("Blocked");
    expect(screen.getByText("Delivery is not verified")).toBeTruthy();
    expect(screen.getByTestId("readiness-scope-note")).toBeTruthy();
  });
  it("labels published scope", async () => {
    h.get.mockResolvedValue(base({ scope: "published", summaryState: "observations_current" }));
    mount();
    expect((await screen.findByTestId("readiness-scope")).textContent).toMatch(/published/i);
    expect(screen.queryByTestId("readiness-scope-note")).toBeNull();
  });
  it("denies non-admins without fetching", () => {
    h.isAdmin = false;
    mount();
    expect(screen.getByTestId("readiness-denied")).toBeTruthy();
    expect(h.get).not.toHaveBeenCalled();
  });
  it("shows error with retry", async () => {
    h.get.mockRejectedValue(new Error("boom"));
    mount();
    expect((await screen.findByTestId("readiness-error")).textContent).toContain("boom");
  });
  it("refreshes after a failed mailbox check", async () => {
    h.get.mockResolvedValue(base());
    h.verify.mockRejectedValue(new Error("Auth rejected"));
    mount();
    fireEvent.click(await screen.findByTestId("button-mailbox-check"));
    expect((await screen.findByTestId("mailbox-check-error")).textContent).toContain("Auth rejected");
    await waitFor(() => expect(h.get.mock.calls.length).toBeGreaterThan(1));
    expect(h.verify).toHaveBeenCalledTimes(1);
  });
  it("disables authentication when credentials are absent and makes no check request", async () => {
    h.get.mockResolvedValue(base({ mailbox: { configured: false, authenticationStatus: "not_configured", lastCheckedAt: null } }));
    mount();
    const button = await screen.findByTestId("button-mailbox-check");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(h.verify).not.toHaveBeenCalled();
  });
  it("hides the previous snapshot when a background refresh fails", async () => {
    h.get.mockResolvedValueOnce(base()).mockRejectedValue(new Error("refresh unavailable"));
    const qc = mount();
    await screen.findByTestId("readiness-summary");
    await act(async () => { await qc.refetchQueries({ queryKey: ["recruiter", "readiness", "a@x.test"] }); });
    expect((await screen.findByTestId("readiness-error")).textContent).toContain("refresh unavailable");
    expect(screen.queryByTestId("readiness-summary")).toBeNull();
  });
  it("shows the successful observation and refreshes its persisted result", async () => {
    const verified = base({ mailbox: { configured: true, authenticationStatus: "verified", lastCheckedAt: "2026-10-13T17:00:00Z" } });
    h.get.mockResolvedValueOnce(base()).mockResolvedValue(verified);
    h.verify.mockResolvedValue(verified);
    mount();
    fireEvent.click(await screen.findByTestId("button-mailbox-check"));
    await waitFor(() => expect(screen.getByTestId("mailbox-status").textContent).toContain("Authentication verified"));
    await waitFor(() => expect(h.get.mock.calls.length).toBeGreaterThan(1));
  });
});
