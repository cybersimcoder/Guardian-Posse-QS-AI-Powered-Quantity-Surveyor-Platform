import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@workspace/api-client-react", () => ({
  useListCrmContacts: () => ({ data: [{ id: 4, firstName: "Ada", lastName: "Lovelace", company: "Analytical Engines" }] }),
  useListCrmDeals: () => ({ data: [] }),
}));

import WorkOrderList from "../WorkOrderList";
import CommunicationHub from "../CommunicationHub";

const workOrder = {
  id: 91, contactId: 4, title: "Saved assessment", type: "assessment", priority: "high",
  status: "open", changeOrderCount: 0, createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const communication = {
  id: 28, workOrderId: 91, commType: "notification", direction: "outbound",
  subject: "Saved notification", body: "Previously saved communication.",
  generatedBy: "manual", sentBy: "Operator", sentTo: "Ada Lovelace",
  createdAt: "2026-01-01T00:00:00.000Z", acknowledgedAt: null,
};

function jsonResponse(data: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("authenticated CRM list reloads", () => {
  it("reloads persisted work orders with the session bearer", async () => {
    localStorage.setItem("gp_session_token", "work-order-session");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse([workOrder]));
    vi.stubGlobal("fetch", fetchMock);

    render(<WorkOrderList />);
    expect(await screen.findByText("Saved assessment")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/api/crm/work-orders" }),
      expect.objectContaining({ headers: expect.any(Headers), credentials: "same-origin" }),
    );
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("Authorization"))
      .toBe("Bearer work-order-session");
  });

  it("authenticates work-order creation and reloads the saved row", async () => {
    localStorage.setItem("gp_session_token", "work-order-session");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "POST" ? jsonResponse({ id: 91 }) : jsonResponse([workOrder]));
    vi.stubGlobal("fetch", fetchMock);

    render(<WorkOrderList />);
    await screen.findByText("Saved assessment");
    fireEvent.click(screen.getByRole("button", { name: "CREATE WORK ORDER" }));
    fireEvent.change(screen.getByLabelText(/contact/i), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: "A newly saved work order" } });
    fireEvent.click(screen.getAllByRole("button", { name: "CREATE WORK ORDER" }).at(-1)!);

    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true));
    const createCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(new Headers(createCall?.[1]?.headers).get("Authorization")).toBe("Bearer work-order-session");
    await waitFor(() => expect(fetchMock.mock.calls.filter(([, init]) => !init?.method).length).toBeGreaterThan(1));
    expect(await screen.findByText("Saved assessment")).toBeInTheDocument();
  });

  it("shows an error rather than an empty success when work-order loading fails", async () => {
    localStorage.setItem("gp_session_token", "work-order-session");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "Forbidden" }, 403)));

    render(<WorkOrderList />);
    expect(await screen.findByText(/failed to load work orders: forbidden/i)).toBeInTheDocument();
    expect(screen.queryByText("NO WORK ORDERS FOUND")).not.toBeInTheDocument();
  });

  it("does not interpret malformed work-order list JSON as an empty list", async () => {
    localStorage.setItem("gp_session_token", "work-order-session");
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError("invalid JSON"); },
    })));

    render(<WorkOrderList />);
    expect(await screen.findByText(/failed to load work orders: invalid json/i)).toBeInTheDocument();
    expect(screen.queryByText("NO WORK ORDERS FOUND")).not.toBeInTheDocument();
  });

  it("reloads persisted communications with the session bearer and authenticates acknowledgments", async () => {
    localStorage.setItem("gp_session_token", "communication-session");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).includes("/acknowledge")) return jsonResponse({});
      return jsonResponse([communication]);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CommunicationHub />);
    expect(await screen.findByText("Saved notification")).toBeInTheDocument();
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("Authorization"))
      .toBe("Bearer communication-session");

    fireEvent.click(screen.getByRole("button", { name: /mark acknowledged/i }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/acknowledge"))).toBe(true));
    const ackCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/acknowledge"));
    expect(new Headers(ackCall?.[1]?.headers).get("Authorization")).toBe("Bearer communication-session");
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/crm/communications")).length).toBeGreaterThan(1));
  });

  it("shows an error rather than an empty success when communications loading fails", async () => {
    localStorage.setItem("gp_session_token", "communication-session");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: "Unavailable" }, 503)));

    render(<CommunicationHub />);
    expect(await screen.findByText(/failed to load communications: unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText("NO COMMUNICATIONS FOUND")).not.toBeInTheDocument();
  });

  it("does not interpret malformed communication list JSON as an empty list", async () => {
    localStorage.setItem("gp_session_token", "communication-session");
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true, status: 200, json: async () => { throw new SyntaxError("invalid JSON"); },
    })));

    render(<CommunicationHub />);
    expect(await screen.findByText(/failed to load communications: invalid json/i)).toBeInTheDocument();
    expect(screen.queryByText("NO COMMUNICATIONS FOUND")).not.toBeInTheDocument();
  });
});