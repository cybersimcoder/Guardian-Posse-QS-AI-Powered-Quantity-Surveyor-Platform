import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RecruitingNav } from "./RecruitingNav";

const identity = vi.hoisted(() => ({ signedIn: true, email: "synthetic-a@example.test", token: "synthetic-a" }));
vi.mock("@/lib/auth", () => ({ useSession: () => identity.signedIn ? identity : null }));
vi.mock("@/lib/recruitingApi", () => ({ API_BASE: "", recruitingHeaders: (extra: object) => ({ ...extra }), getRecruitingSessionId: () => "synthetic-guest" }));
const counts = { scope: "personal", pendingModeration: 0, approvedJobs: 4, activeScouts: 3, inboxPending: 1, inboxSent: 2, inboxReplies: 3 };
const response = (data: unknown = counts, status = 200) => ({ ok: status < 400, status, json: async () => ({ capturedAt: new Date().toISOString(), ...data as object }) });
beforeEach(() => { identity.signedIn = true; identity.email = "synthetic-a@example.test"; identity.token = "synthetic-a"; });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("recruiting count integrity", () => {
  it("distinguishes unavailable counts from genuine zero counts and supports retry", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue(response({ ...counts, approvedJobs: 0, activeScouts: 0, inboxPending: 0, inboxSent: 0, inboxReplies: 0 }));
    vi.stubGlobal("fetch", fetcher);
    render(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("counts unavailable"));
    expect(screen.getAllByRole("link").every(link => !link.textContent?.includes("0"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Retry counts" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("refresh every"));
    expect(screen.getAllByRole("link").every(link => link.textContent?.startsWith("0"))).toBe(true);
  });

  it("does not treat malformed successful responses as zero data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ ...counts, approvedJobs: "4" })));
    render(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("counts unavailable"));
  });

  it.each([500, 401, 403])("labels stale results or clears them after a %i refresh", async status => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response()).mockResolvedValue(response({}, status)));
    await act(async () => { render(<RecruitingNav />); });
    expect(screen.getByRole("status").textContent).toContain("Personal recruiting counts");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    if (status === 500) {
      expect(screen.getByRole("status").textContent).toContain("Last known");
      expect(screen.getByRole("link", { name: "4 My live jobs" })).toBeTruthy();
    } else {
      expect(screen.getByRole("status").textContent).toContain("counts unavailable");
      expect(screen.queryByRole("link", { name: "4 My live jobs" })).toBeNull();
    }
  });

  it("ignores late responses from a previous account lifecycle", async () => {
    let finish: (value: ReturnType<typeof response>) => void = () => {};
    const first = new Promise(resolve => { finish = resolve; });
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(first).mockResolvedValue(response({ ...counts, approvedJobs: 9 })));
    const view = render(<RecruitingNav />);
    identity.email = "synthetic-b@example.test"; identity.token = "synthetic-b";
    view.rerender(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("link", { name: "9 My live jobs" })).toBeTruthy());
    await act(async () => { finish(response()); });
    expect(screen.queryByRole("link", { name: "4 My live jobs" })).toBeNull();
  });

  it("keeps the public aggregate contract separate from personal counts", async () => {
    const fetcher = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetcher);
    render(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("link", { name: "4 My live jobs" })).toBeTruthy());
    expect(fetcher.mock.calls[0][0]).toContain("/my-funnel");
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer synthetic-a");
    const categories = [
      ["0 My pending jobs", "pendingModeration"], ["4 My live jobs", "approvedJobs"],
      ["3 My active scouts", "activeScouts"], ["1 My drafts", "inboxPending"],
      ["2 My sent messages", "inboxSent"], ["3 My inbound replies", "inboxReplies"],
    ];
    for (const [name, view] of categories) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toMatch(new RegExp(`/app/my-funnel/${view}$`));
    }
    fireEvent.click(screen.getByRole("button", { name: "Platform-wide" }));
    expect(screen.queryByRole("link", { name: "4 My live jobs" })).toBeNull();
    await waitFor(() => expect(screen.getByRole("link", { name: "4 Public board" })).toBeTruthy());
    expect(fetcher.mock.calls.at(-1)?.[0]).toContain("/nav-stats");
    expect(screen.getByRole("status").textContent).toContain("Platform-wide");
    expect(screen.getByRole("link", { name: "4 Public board" }).getAttribute("href")).toMatch(/\/jobs$/);
    expect(screen.getByRole("link", { name: "6 Draft Reviews" }).getAttribute("href")).toMatch(/\/app\/reviews\?section=email$/);
  });

  it("rejects stale server snapshots rather than displaying them as current", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ ...counts, capturedAt: "2000-01-01T00:00:00Z" })));
    render(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("counts unavailable"));
    expect(screen.queryByRole("link", { name: "4 My live jobs" })).toBeNull();
  });

  it("never requests personal data for guests or restores it after logout", async () => {
    let finish: (value: ReturnType<typeof response>) => void = () => {};
    const fetcher = vi.fn().mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue(response({ ...counts, approvedJobs: 8 }));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<RecruitingNav />);
    identity.signedIn = false;
    view.rerender(<RecruitingNav />);
    await waitFor(() => expect(screen.getByRole("link", { name: "8 Public board" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "My funnel" })).toBeNull();
    expect(fetcher.mock.calls.at(-1)?.[0]).toContain("/nav-stats");
    await act(async () => { finish(response()); });
    expect(screen.queryByRole("link", { name: "4 My live jobs" })).toBeNull();
    expect(screen.getByRole("link", { name: "8 Public board" })).toBeTruthy();
  });

  it("shows an unavailable state when a personal request times out", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(Error("timeout")));
    })));
    await act(async () => { render(<RecruitingNav />); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(screen.getByRole("status").textContent).toContain("Personal counts unavailable");
    expect(screen.queryByRole("link", { name: "0 My live jobs" })).toBeNull();
  });
});
