import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Router } from "wouter";
import PersonalFunnel from "../app/PersonalFunnel";
import { personalFunnelViews } from "@/lib/personalFunnelViews";
import { RecruitingNav } from "@/components/RecruitingNav";

const identity = vi.hoisted(() => ({ signedIn: true, email: "a@example.invalid", token: "synthetic-a" }));
vi.mock("@/lib/auth", () => ({ useSession: () => identity.signedIn ? identity : null }));
vi.mock("@/components/layout/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/lib/recruitingApi", () => ({ recruitingHeaders: (extra: object) => extra, getRecruitingSessionId: () => "guest" }));
const row = (id: number) => ({
  id, kind: "message", title: `Message ${id}`, status: "draft", body: "<script>not executable</script>",
  scoutId: 3, contactId: 4, moderationStatus: null, sentAt: null, approvedBy: "human",
});
function snapshot(view: string, total = 2) {
  return { scope: "personal", view, total, capturedAt: new Date().toISOString(), records: Array.from({ length: total }, (_, i) => row(i + 1)) };
}
const response = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
const mount = (view = "inboxPending") => render(<Router base="/talent-scout"><PersonalFunnel view={view} /></Router>);
beforeEach(() => { identity.signedIn = true; identity.email = "a@example.invalid"; identity.token = "synthetic-a"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("personal recruiting drilldowns", () => {
  it.each(Object.keys(personalFunnelViews))("displays exactly the separate %s count and rows", async view => {
    const counts = { scope: "personal", capturedAt: new Date().toISOString(), pendingModeration: 1, approvedJobs: 2, activeScouts: 3, inboxPending: 4, inboxSent: 5, inboxReplies: 6 };
    const total = counts[view as keyof typeof counts] as number;
    const fetcher = vi.fn(async (url: string) => response(url.endsWith("/my-funnel") ? counts : snapshot(view, total)));
    vi.stubGlobal("fetch", fetcher);
    render(<Router base="/talent-scout"><RecruitingNav /><PersonalFunnel view={view} /></Router>);
    const label = personalFunnelViews[view as keyof typeof personalFunnelViews].label;
    await waitFor(() => expect(screen.getByRole("link", { name: `${total} ${label}` })).toBeTruthy());
    const list = await screen.findByRole("list", { name: "Matching personal records" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(total);
    expect(screen.getByText(new RegExp(`^${total} records`))).toBeTruthy();
    const request = fetcher.mock.calls.find(call => call[0].endsWith(`/my-funnel/${view}`));
    expect(request).toBeTruthy();
    // The scout workspace respects the artifact path; content is escaped, never injected.
    expect(within(list).getAllByText("<script>not executable</script>")).toHaveLength(total);
    expect(within(list).getAllByRole("link")[0].getAttribute("href")).toBe("/talent-scout/app/scouts/3");
  });

  it("distinguishes genuine empty records, failures, malformed totals and retry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({}, 503))
      .mockResolvedValueOnce(response({ ...snapshot("inboxPending"), total: 20 }))
      .mockResolvedValue(response(snapshot("inboxPending", 0))));
    mount();
    await screen.findByRole("alert");
    expect(screen.queryByText("No records match this personal count.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry records" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry records" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Retry records" }));
    await screen.findByText("No records match this personal count.");
  });

  it("never loads unknown views or guest records", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const view = mount("constructor");
    expect(screen.getByRole("alert").textContent).toContain("Choose");
    identity.signedIn = false;
    view.rerender(<Router><PersonalFunnel view="inboxPending" /></Router>);
    expect(screen.getByRole("alert").textContent).toContain("Sign in");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("drops old rows immediately on account changes and ignores late replies", async () => {
    let finish: (value: unknown) => void = () => {};
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue(response(snapshot("inboxPending", 1))));
    const view = mount();
    identity.email = "b@example.invalid"; identity.token = "synthetic-b";
    view.rerender(<Router><PersonalFunnel view="inboxPending" /></Router>);
    await screen.findByText(/^1 records/);
    await act(async () => { finish(response(snapshot("inboxPending", 2))); });
    expect(screen.queryByText("Message 2")).toBeNull();
    identity.signedIn = false;
    view.rerender(<Router><PersonalFunnel view="inboxPending" /></Router>);
    expect(screen.queryByText("Message 1")).toBeNull();
  });

  it.each([401, 403, 503])("removes rows on a %s refresh instead of presenting them as current", async status => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(snapshot("inboxPending")))
      .mockResolvedValue(response({}, status)));
    await act(async () => { mount(); });
    expect(screen.getByText("Message 1")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(screen.queryByText("Message 1")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("unavailable");
  });

  it("replaces the rows when the status view changes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => response(snapshot(url.split("/").at(-1)!, url.endsWith("inboxSent") ? 1 : 2))));
    const view = mount();
    await screen.findByText("Message 2");
    view.rerender(<Router><PersonalFunnel view="inboxSent" /></Router>);
    expect(screen.queryByText("Message 2")).toBeNull();
    await screen.findByText(/^1 records/);
  });
});
