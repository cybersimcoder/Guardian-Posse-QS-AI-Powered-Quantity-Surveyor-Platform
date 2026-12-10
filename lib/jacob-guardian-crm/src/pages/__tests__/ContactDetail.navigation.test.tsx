import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route, Switch } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import ContactDetail from "../ContactDetail";
import ContactList from "../ContactList";

// Exercise actual routing, generated hooks and cache keys, not setup's route stubs.
vi.unmock("wouter");

const contact = (id: number) => ({
  id, firstName: id === 1 ? "Alice" : "Bob", lastName: "Example",
  company: "Test Company", title: "Engineer", email: null, phone: null,
  stage: "prospect", omegaScore: 20, cmmcPosture: "none", tags: [],
  notes: null, crtaReceiptHash: null,
});
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

function setup(initial = "/guardian-crm/contacts/1", status = 200, relatedFailure = false, realList = false) {
  const requests = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    const match = url.pathname.match(/\/contacts\/(\d+)$/);
    if (match) return json(status === 200 ? contact(Number(match[1])) : { error: "Unavailable" }, status);
    if (url.pathname.endsWith("/contacts")) return json([contact(1), contact(2)]);
    if (relatedFailure) return json({ error: "Unavailable" }, 500);
    return json([]);
  });
  vi.stubGlobal("fetch", requests);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  // A stale empty-key entry must never masquerade as a contact record.
  client.setQueryData([], []);
  const location = memoryLocation({ path: initial });
  render(
    <QueryClientProvider client={client}>
      <Router base="/guardian-crm" hook={location.hook}>
        <Switch>
          <Route path="/contacts/:id"><ContactDetail /></Route>
          <Route path="/contacts">{realList ? <ContactList /> : "Contact registry destination"}</Route>
        </Switch>
      </Router>
    </QueryClientProvider>,
  );
  return { requests, client, navigate: location.navigate };
}

describe("contact drill-down", () => {
  it("opens the profile when a contact name is clicked in the registry", async () => {
    setup("/guardian-crm/contacts", 200, false, true);
    const link = await screen.findByRole("link", { name: /Alice Example/ });
    expect(link).toHaveAttribute("href", "/guardian-crm/contacts/1");
    fireEvent.click(link);
    expect(await screen.findByRole("heading", { name: "Alice Example" })).toBeInTheDocument();
  });

  it("loads distinct contact, deal and activity responses and switches contact IDs", async () => {
    const { client, requests, navigate } = setup();
    expect(await screen.findByRole("heading", { name: "Alice Example" })).toBeInTheDocument();
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(3));
    expect(screen.getByText("NO AUDIT EVENTS DETECTED")).toBeInTheDocument();
    expect(new Set(client.getQueryCache().getAll().map(query => query.queryHash)).size).toBeGreaterThanOrEqual(4);
    act(() => navigate("/guardian-crm/contacts/2"));
    expect(await screen.findByRole("heading", { name: "Bob Example" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Alice Example" })).not.toBeInTheDocument();
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(6));
  });

  it.each([401, 500])("shows a retryable error instead of endless loading for HTTP %s", async status => {
    const { requests } = setup(undefined, status);
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load this contact");
    expect(screen.queryByText("DECRYPTING IDENTITY RECORD...")).not.toBeInTheDocument();
    const before = requests.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(requests.mock.calls.length).toBeGreaterThan(before));
    fireEvent.click(screen.getByRole("link", { name: "Back to contacts" }));
    expect(await screen.findByText("Contact registry destination")).toBeInTheDocument();
  });

  it("shows missing contacts distinctly", async () => {
    setup(undefined, 404);
    expect(await screen.findByRole("alert")).toHaveTextContent("Contact not found");
  });

  it("rejects invalid links without API calls", async () => {
    const { requests } = setup("/guardian-crm/contacts/not-an-id");
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid contact link");
    expect(requests).not.toHaveBeenCalled();
  });

  it("keeps the profile visible and labels failed related reads", async () => {
    setup(undefined, 200, true);
    expect(await screen.findByRole("heading", { name: "Alice Example" })).toBeInTheDocument();
    expect(await screen.findByText("Unable to load linked opportunities.")).toBeInTheDocument();
    expect(await screen.findByText("Unable to load contact activity.")).toBeInTheDocument();
    expect(screen.queryByText("NO AUDIT EVENTS DETECTED")).not.toBeInTheDocument();
  });
});
