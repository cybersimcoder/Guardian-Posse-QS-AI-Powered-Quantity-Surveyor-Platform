import { render as rtlRender, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClerkAuthMode, getGpSessionToken } from "@/lib/gp-auth";
import { setCrmSessionTokenProvider } from "@workspace/api-client-react";
setCrmSessionTokenProvider(getGpSessionToken);
import MeetingLog from "../MeetingLog";
const render = (ui: React.ReactNode) => rtlRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

afterEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  vi.unstubAllGlobals();
});

beforeEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  localStorage.setItem("gp_session_token", "meeting-list-session");
});

describe("MeetingLog authenticated records", () => {
  it("loads persisted meetings and contacts using the CRM session", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input.toString(), window.location.origin);
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        body: {},
        json: async () => url.pathname.endsWith("/meetings") ? [{
          id: 17,
          title: "Renewal Planning",
          meetingType: "review",
          heldAt: "2025-05-20T14:00:00.000Z",
          contactName: "Alex Rivera",
          contactCompany: "Northstar",
        }] : [{ id: 1, firstName: "Alex", lastName: "Rivera", company: "Northstar" }],
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<MeetingLog />);

    expect(await screen.findByTestId("row-meeting-17")).toBeInTheDocument();
    expect(screen.getByText("Renewal Planning")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => new URL(String(u), window.location.origin).pathname === "/api/crm/meetings")).toHaveLength(1);
    for (const [, request] of fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit]>) {
      expect(new Headers(request?.headers).get("authorization")).toBe("Bearer meeting-list-session");
    }
  });

  it("surfaces a failed meeting request instead of displaying an empty-list state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status: 401,
      headers: new Headers({ "content-type": "application/json" }),
      body: {},
      json: async () => ({ error: "Unauthorized" }),
    })));

    render(<MeetingLog />);

    expect(await screen.findByTestId("status-meetings-load-error")).toHaveTextContent("Unauthorized");
    expect(screen.queryByText("NO MEETINGS FOUND")).not.toBeInTheDocument();
  });
});