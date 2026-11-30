import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClerkAuthMode } from "@/lib/gp-auth";
import CalendlySchedule from "../CalendlySchedule";

const page = (over: Record<string, unknown> = {}) => ({
  meetings: [], nextPageToken: null, fetchedAt: "2025-06-01T12:00:00.000Z",
  from: "2025-05-01T00:00:00.000Z", to: "2025-08-30T00:00:00.000Z", status: "active",
  schedulingUrl: "https://calendly.com/gp-ops", timezone: "UTC", ...over,
});
const meeting = (over: Record<string, unknown> = {}) => ({
  uri: "https://api.calendly.com/scheduled_events/A1", title: "Grid Intro Call",
  startTime: "2020-01-02T15:00:00.000Z", endTime: "2020-01-02T15:30:00.000Z", status: "active",
  location: "Zoom", joinUrl: "https://zoom.us/j/1", cancellationReason: null,
  invitees: [{ name: "Mara Okafor", email: "mara@kestrel.io", status: "active", rescheduled: true }],
  inviteesTruncated: true, ...over,
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const urls = (m: ReturnType<typeof vi.fn>) => m.mock.calls.map(c => new URL(String(c[0]), window.location.origin));

beforeEach(() => { localStorage.clear(); setClerkAuthMode(false); localStorage.setItem("gp_session_token", "cal-session"); });
afterEach(() => { localStorage.clear(); setClerkAuthMode(false); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("CalendlySchedule", () => {
  it("renders bookings, invitees, truncation and read-only links with auth", async () => {
    const f = vi.fn(async () => ok(page({ meetings: [meeting()] })));
    vi.stubGlobal("fetch", f);
    render(<CalendlySchedule />);
    expect(await screen.findByText("Grid Intro Call")).toBeInTheDocument();
    expect(screen.getByText(/ATTENDANCE UNCONFIRMED/)).toBeInTheDocument();
    expect(screen.getByTestId("text-calendly-invitees-truncated")).toHaveTextContent("first 100");
    expect(screen.getByText(/rescheduled/)).toBeInTheDocument();
    expect(screen.getByTestId("link-calendly-scheduling")).toHaveAttribute("href", "https://calendly.com/gp-ops");
    expect(screen.queryByText(/api.calendly.com/)).toBeNull();
    expect(screen.getByTestId("text-calendly-disclaimer")).toHaveTextContent(/never synced/);
    expect(new Headers((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers).get("authorization")).toBe("Bearer cal-session");
    expect(urls(f)[0].pathname).toMatch(/\/api\/crm\/calendly\/meetings$/);
  });

  it("queries canceled view and paginates keeping filters", async () => {
    const f = vi.fn(async (u: string) => {
      const q = new URL(u, window.location.origin).searchParams;
      if (q.get("pageToken") === "p2") return ok(page({ status: "canceled", meetings: [meeting({ uri: "u2", title: "Second Page", status: "canceled" })] }));
      return ok(page({ status: q.get("status"), nextPageToken: "p2", meetings: [meeting({ status: q.get("status"), title: `First ${q.get("status")}`, cancellationReason: "Budget freeze" })] }));
    });
    vi.stubGlobal("fetch", f);
    render(<CalendlySchedule />);
    await screen.findByText("First active");
    fireEvent.change(screen.getByTestId("input-calendly-from"), { target: { value: "2025-03-01" } });
    fireEvent.change(screen.getByTestId("input-calendly-to"), { target: { value: "2025-04-01" } });
    fireEvent.click(screen.getByTestId("button-calendly-apply-range"));
    fireEvent.click(screen.getByTestId("button-calendly-status-canceled"));
    await screen.findByText("First canceled");
    expect(screen.getByText(/Budget freeze/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("button-calendly-next"));
    await screen.findByText("Second Page");
    const last = urls(f).at(-1)!.searchParams;
    expect(last.get("status")).toBe("canceled");
    expect(last.get("pageToken")).toBe("p2");
    expect(last.get("from")).toBe(new Date("2025-03-01T00:00:00").toISOString());
    fireEvent.click(screen.getByTestId("button-calendly-prev"));
    await screen.findByText("First canceled");
    const back = urls(f).at(-1)!.searchParams;
    expect(back.get("pageToken")).toBeNull();
    expect(back.get("status")).toBe("canceled");
  });

  it("pins server-returned default range on next, previous and refresh", async () => {
    const f = vi.fn(async (u: string) => {
      const q = new URL(u, window.location.origin).searchParams;
      return ok(page({ nextPageToken: "opaque-2", meetings: [meeting({ title: q.get("pageToken") ? "Page Two" : "Page One" })] }));
    });
    vi.stubGlobal("fetch", f);
    render(<CalendlySchedule />);
    await screen.findByText("Page One");
    await new Promise(r => setTimeout(r, 20));
    expect(f).toHaveBeenCalledTimes(1);
    expect(urls(f)[0].searchParams.get("from")).toBeNull();
    fireEvent.click(screen.getByTestId("button-calendly-next"));
    await screen.findByText("Page Two");
    let q = urls(f).at(-1)!.searchParams;
    expect(q.get("pageToken")).toBe("opaque-2");
    expect(q.get("from")).toBe("2025-05-01T00:00:00.000Z");
    expect(q.get("to")).toBe("2025-08-30T00:00:00.000Z");
    fireEvent.click(screen.getByTestId("button-calendly-prev"));
    await screen.findByText("Page One");
    q = urls(f).at(-1)!.searchParams;
    expect(q.get("pageToken")).toBeNull();
    expect(q.get("from")).toBe("2025-05-01T00:00:00.000Z");
    expect(q.get("to")).toBe("2025-08-30T00:00:00.000Z");
    fireEvent.click(screen.getByTestId("button-calendly-refresh"));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(4));
    expect(urls(f).at(-1)!.searchParams.get("from")).toBe("2025-05-01T00:00:00.000Z");
  });

  it("rejects ranges over 366 days", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok(page())));
    render(<CalendlySchedule />);
    await screen.findByTestId("status-calendly-empty");
    fireEvent.change(screen.getByTestId("input-calendly-from"), { target: { value: "2024-01-01" } });
    fireEvent.change(screen.getByTestId("input-calendly-to"), { target: { value: "2025-06-01" } });
    fireEvent.click(screen.getByTestId("button-calendly-apply-range"));
    expect(screen.getByTestId("text-calendly-range-error")).toHaveTextContent("366");
  });

  it("shows errors with retry and does not fetch when signed out", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({ error: "Calendly connector offline" }) })));
    render(<CalendlySchedule />);
    expect(await screen.findByTestId("status-calendly-error")).toHaveTextContent("Calendly connector offline");
    expect(screen.queryByTestId("status-calendly-empty")).toBeNull();
  });

  it("refreshes every 60 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const f = vi.fn(async () => ok(page()));
    vi.stubGlobal("fetch", f);
    render(<CalendlySchedule />);
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    await act(async () => { vi.advanceTimersByTime(60_000); });
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });

  it("shows sign-in state without calling the API when no session", async () => {
    localStorage.clear();
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    render(<CalendlySchedule />);
    await waitFor(() => expect(screen.getByTestId("status-calendly-auth")).toBeInTheDocument());
    expect(f).not.toHaveBeenCalled();
  });
});
