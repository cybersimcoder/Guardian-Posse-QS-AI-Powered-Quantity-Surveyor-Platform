import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClerkAuthMode } from "@/lib/gp-auth";
import MeetingDetail from "../MeetingDetail";

afterEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  vi.unstubAllGlobals();
});

beforeEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  localStorage.setItem("gp_session_token", "meeting-detail-session");
});

describe("MeetingDetail authenticated persistence", () => {
  it("saves edited notes and reloads the persisted meeting record", async () => {
    let meeting = {
      id: 1,
      title: "Planning Session",
      meetingType: "meeting",
      heldAt: "2025-05-20T14:00:00.000Z",
      notes: "Original notes",
      outcome: "Pending",
      followUpRequired: false,
      crtaReceiptHash: null,
      createdAt: "2025-05-20T14:00:00.000Z",
      updatedAt: "2025-05-20T14:00:00.000Z",
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input.toString(), window.location.origin);
      if (url.pathname.endsWith("/minutes-status")) {
        return {
          ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), body: {},
          json: async () => ({ exists: false }),
        };
      }
      if (init?.method === "PATCH") {
        meeting = { ...meeting, ...JSON.parse(String(init.body)), updatedAt: "2025-05-21T14:00:00.000Z" };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        body: {},
        json: async () => meeting,
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MeetingDetail />);

    expect(await screen.findByRole("heading", { name: "Planning Session" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /edit/i })[0]);
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "Persisted notes" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>;
    await waitFor(() => expect(calls.filter(([, request]) => request?.method === "PATCH")).toHaveLength(1));
    const patchCall = calls.find(([, request]) => request?.method === "PATCH");
    expect(patchCall).toBeDefined();
    expect(new Headers(patchCall?.[1]?.headers).get("authorization")).toBe("Bearer meeting-detail-session");
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({ notes: "Persisted notes" });
    expect(await screen.findByText("Persisted notes")).toBeInTheDocument();
    expect(calls.filter(([url]) => String(url).includes("/api/crm/meetings/1")).length).toBeGreaterThan(1);
  });
});