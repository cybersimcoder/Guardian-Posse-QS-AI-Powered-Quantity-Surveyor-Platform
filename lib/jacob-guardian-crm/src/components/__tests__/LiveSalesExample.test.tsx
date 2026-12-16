import { render, screen, fireEvent } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";

const state: any = {};
const setCtx = vi.fn();
vi.mock("@/lib/gp-auth", () => ({ useGpAuthState: () => state.auth }));
vi.mock("@/components/ContactJourney", () => ({
  authScope: (a: any) => a.subject ?? "s",
  useJourneyContext: () => ({ contactId: state.contactId, dealId: state.dealId, setCtx }),
  useJourneyContacts: () => state.contacts,
  useContactDeals: () => state.deals,
  useContactMeetings: () => state.meetings,
}));

import LiveSalesExample from "../LiveSalesExample";

const q = (data: any, extra: any = {}) => ({ data, isLoading: false, isError: false, isFetching: false, dataUpdatedAt: 1, refetch: vi.fn(), ...extra });
const C1 = { id: 7, firstName: "Mara", lastName: "Okoye", company: null, title: null, stage: "qualified" };
const D1 = { id: 21, contactId: 7, title: "Load calc tool", value: 18400, probability: 35, stage: "proposal", closeDate: null };

beforeEach(() => {
  setCtx.mockReset();
  state.auth = { status: "ready", subject: "u1", token: "t" };
  state.contactId = null; state.dealId = null;
  state.contacts = q([C1, { ...C1, id: 8, firstName: "Ben" }]);
  state.deals = q(undefined); state.meetings = q(undefined);
});

describe("LiveSalesExample", () => {
  it("waits for auth", () => {
    state.auth = { status: "loading", subject: null };
    render(<LiveSalesExample />);
    expect(screen.getByTestId("status-example-auth")).toBeTruthy();
  });
  it("shows empty and error states without fabricating", () => {
    state.contacts = q([]);
    const { unmount } = render(<LiveSalesExample />);
    expect(screen.getByTestId("status-example-empty")).toBeTruthy();
    expect(screen.queryByTestId("text-example-draft")).toBeNull();
    unmount();
    state.contacts = q(undefined, { isError: true });
    render(<LiveSalesExample />);
    expect(screen.getByTestId("status-example-error")).toBeTruthy();
  });
  it("uses first real contact via shared bridge and shows count", () => {
    render(<LiveSalesExample />);
    expect(screen.getByTestId("text-example-contact-count").textContent).toContain("2 real contacts");
    fireEvent.click(screen.getByTestId("button-example-use-first"));
    expect(setCtx).toHaveBeenCalledWith({ contactId: 7 });
  });
  it("renders scoped facts, missing markers and labeled local draft", () => {
    state.contactId = 7; state.dealId = 21;
    state.deals = q([D1]); state.meetings = q([]);
    render(<LiveSalesExample />);
    expect(screen.getByTestId("text-example-deal").textContent).toContain("Load calc tool");
    expect(screen.getByTestId("text-example-company").textContent).toBe("not recorded");
    expect(screen.getByText(/NOT AI-GENERATED/)).toBeTruthy();
    const draft = screen.getByTestId("text-example-draft").textContent!;
    expect(draft).toContain("Custom Application Development");
    expect(draft).not.toMatch(/logged meeting/);
  });
  it("blocks draft on contact/opportunity mismatch", () => {
    state.contactId = 7; state.dealId = 99;
    state.deals = q([D1]); state.meetings = q([]);
    render(<LiveSalesExample />);
    expect(screen.getByTestId("status-example-mismatch")).toBeTruthy();
    expect(screen.queryByTestId("text-example-draft")).toBeNull();
  });
  it.each(["deals", "meetings"])("withholds drafts when the live %s source fails", source => {
    state.contactId = 7;
    state.deals = q([]);
    state.meetings = q([]);
    state[source] = q(undefined, { isError: true });
    render(<LiveSalesExample />);
    expect(screen.queryByTestId("text-example-draft")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("The live source could not be loaded");
    fireEvent.click(screen.getByTestId("button-example-refresh"));
    expect(state[source].refetch).toHaveBeenCalledTimes(1);
  });
  it("rebuilds draft on selection/account change and never writes", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    state.contactId = 7; state.deals = q([]); state.meetings = q([]);
    const { rerender } = render(<LiveSalesExample />);
    const first = screen.getByTestId("text-example-draft");
    state.contactId = 8; state.contacts = q([C1, { ...C1, id: 8, firstName: "Ben" }]);
    state.auth = { status: "ready", subject: "u2" };
    rerender(<LiveSalesExample />);
    const second = screen.getByTestId("text-example-draft");
    expect(second).not.toBe(first);
    expect(second.textContent).toContain("Hi Ben,");
    state.contactId = 404; rerender(<LiveSalesExample />);
    expect(screen.getByTestId("status-example-missing")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
