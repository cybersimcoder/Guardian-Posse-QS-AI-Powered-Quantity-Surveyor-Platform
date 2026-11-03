import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import ContactDetail from "../ContactDetail";

vi.unmock("wouter");
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function setup(count = 0) {
  const rows = Array.from({ length: count }, (_, index) => ({
    id: index + 1, contactId: 1, type: "note", subject: `Retained event ${index + 1}`,
    body: "Historical fixture", outcome: "", createdAt: new Date().toISOString(), crtaReceiptHash: "fixture", govRndCoSig: "fixture",
  }));
  const writes: any[] = [];
  let fail = false, readFail = false;
  const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const contact = url.pathname.match(/\/contacts\/(\d+)$/);
    if (contact) return json({
      id: Number(contact[1]), firstName: contact[1] === "1" ? "Alice" : "Bob", lastName: "Example",
      company: "Utility Fixture", title: "Engineer", stage: "prospect", omegaScore: 0.5, cmmcPosture: "none", tags: [],
    });
    if (url.pathname.endsWith("/activities")) {
      if (init?.method === "POST") {
        const data = JSON.parse(String(init.body)); writes.push(data);
        if (fail) return json({ error: "Unavailable" }, 500);
        const saved = { ...data, id: rows.length + 1, createdAt: new Date().toISOString(), crtaReceiptHash: "fixture", govRndCoSig: "fixture" };
        rows.unshift(saved); return json(saved, 201);
      }
      if (readFail) return json({ error: "Unavailable" }, 500);
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 50);
      return json(rows.filter(row => row.contactId === Number(url.searchParams.get("contactId"))).slice(offset, offset + limit));
    }
    return json([]);
  });
  vi.stubGlobal("fetch", api);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const location = memoryLocation({ path: "/guardian-crm/contacts/1" });
  const tree = () => <QueryClientProvider client={client}>
    <Router base="/guardian-crm" hook={location.hook}><Route path="/contacts/:id"><ContactDetail /></Route></Router>
  </QueryClientProvider>;
  const view = render(tree());
  return { rows, writes, api, view, tree, client, location, fail: (value: boolean) => { fail = value; },
    readFail: (value: boolean) => { readFail = value; } };
}
describe("persistent contact event logging", () => {
  it("saves event type, details and outcome for this contact and retains them after a fresh mount", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "LOG EVENT" }));
    fireEvent.change(screen.getByLabelText("Event type"), { target: { value: "call" } });
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Utility demo discussion" } });
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "Discussed pilot scope." } });
    fireEvent.change(screen.getByLabelText("Outcome / next steps"), { target: { value: "Arrange reviewed proposal." } });
    fireEvent.click(screen.getByRole("button", { name: "Save event" }));
    expect(await screen.findByRole("heading", { name: "Utility demo discussion" })).toBeInTheDocument();
    expect(state.writes).toEqual([{ contactId: 1, type: "call", subject: "Utility demo discussion",
      body: "Discussed pilot scope.", outcome: "Arrange reviewed proposal." }]);
    state.view.unmount(); state.client.clear();
    render(state.tree());
    expect(await screen.findByText("Discussed pilot scope.")).toBeInTheDocument();
    expect(screen.getByText(/Arrange reviewed proposal/)).toBeInTheDocument();
  });
  it("cancels without creating an event", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "LOG EVENT" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Discarded draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(state.writes).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "LOG EVENT" }));
    expect(screen.getByLabelText("Subject")).toHaveValue("");
  });
  it("retains failed drafts for retry without claiming the save succeeded", async () => {
    const state = setup(); state.fail(true);
    fireEvent.click(await screen.findByRole("button", { name: "LOG EVENT" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Retry event" } });
    fireEvent.click(screen.getByRole("button", { name: "Save event" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not confirm the save");
    expect(screen.getByLabelText("Subject")).toHaveValue("Retry event");
    expect(screen.queryByText("Event saved.")).not.toBeInTheDocument();
    state.fail(false);
    fireEvent.click(screen.getByRole("button", { name: "Save event" }));
    expect(await screen.findByRole("heading", { name: "Retry event" })).toBeInTheDocument();
  });
  it("retrieves older events and resets to the latest page after logging; scopes the next contact", async () => {
    const state = setup(51);
    await screen.findByRole("heading", { name: "Retained event 1" });
    fireEvent.click(screen.getByRole("button", { name: "Older events" }));
    expect(await screen.findByRole("heading", { name: "Retained event 51" })).toBeInTheDocument();
    expect(screen.getByText("History page 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "LOG EVENT" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Newest event" } });
    fireEvent.click(screen.getByRole("button", { name: "Save event" }));
    expect(await screen.findByRole("heading", { name: "Newest event" })).toBeInTheDocument();
    expect(screen.getByText("History page 1")).toBeInTheDocument();
    act(() => state.location.navigate("/guardian-crm/contacts/2"));
    await screen.findByRole("heading", { name: "Bob Example" });
    await waitFor(() => expect(screen.queryByText("Newest event")).not.toBeInTheDocument());
    expect(screen.getByText("NO AUDIT EVENTS DETECTED")).toBeInTheDocument();
  });
  it("shows history read failures explicitly and can retry", async () => {
    const state = setup(1);
    await screen.findByText("Retained event 1");
    state.readFail(true);
    await act(async () => { await state.client.invalidateQueries({ queryKey: ["/api/crm/activities"] }); });
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load contact activity");
    state.readFail(false);
    fireEvent.click(screen.getByRole("button", { name: "Retry event history" }));
    expect(await screen.findByText("Retained event 1")).toBeInTheDocument();
  });
});
