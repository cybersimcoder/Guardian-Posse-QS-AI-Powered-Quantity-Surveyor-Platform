import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Router, Switch } from "wouter";
import ContactDetail from "../ContactDetail";
import ContactList from "../ContactList";

vi.unmock("wouter");
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function setup(initial = "/guardian-crm/contacts/1") {
  const contact = {
    id: 1, firstName: "Alice", lastName: "Example", email: "alice@example.test", phone: "555-0100",
    company: "Example Utility", title: "Engineer", stage: "prospect", cmmcPosture: "l2",
    assignedTo: null as string | null,
    omegaScore: 0.5, notes: "Retained convention history", tags: ["Convention contact", "Review, carefully"],
    crtaReceiptHash: null,
  };
  const patches: Record<string, any>[] = [];
  let failSave = false, failRead = false;
  const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.endsWith("/contact-assignees")) return json(["alice-admin@example.test", "bob-admin@example.test"]);
    if (init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      patches.push(body);
      if (failSave) return json({ error: "Unavailable" }, 500);
      for (const [key, value] of Object.entries(body))
        (contact as any)[key] = value === "" && !["firstName", "lastName"].includes(key) ? null : value;
      return json({ ...contact });
    }
    if (url.pathname.endsWith("/contacts/1")) return json({ ...contact });
    if (url.pathname.endsWith("/contacts")) {
      if (failRead) return json({ error: "Unavailable" }, 500);
      const matches = (!url.searchParams.get("stage") || url.searchParams.get("stage") === contact.stage)
        && (!url.searchParams.get("company") || contact.company.includes(url.searchParams.get("company")!))
        && (!url.searchParams.get("tag") || contact.tags.some(tag => tag.includes(url.searchParams.get("tag")!)));
      return json(matches ? [{ ...contact }] : []);
    }
    return json([]);
  });
  vi.stubGlobal("fetch", api);
  window.history.replaceState(null, "", initial);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const tree = () => <QueryClientProvider client={client}>
    <Router base="/guardian-crm">
      <Switch>
        <Route path="/contacts/:id"><ContactDetail /></Route>
        <Route path="/contacts"><ContactList /></Route>
      </Switch>
    </Router>
  </QueryClientProvider>;
  const view = render(tree());
  return { contact, patches, api, client, view, tree,
    failSave: (value: boolean) => { failSave = value; }, failRead: (value: boolean) => { failRead = value; } };
}

describe("contact editor", () => {
  it("lists admins, persists assignment, prefills on reopen and clears with Unassigned", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    const dropdown = screen.getByLabelText("Assigned to");
    await waitFor(() => expect(dropdown).not.toBeDisabled());
    expect(screen.getByRole("option", { name: "alice-admin@example.test" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "bob-admin@example.test" })).toBeInTheDocument();
    fireEvent.change(dropdown, { target: { value: "alice-admin@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(state.patches).toEqual([{ assignedTo: "alice-admin@example.test" }]);
    expect(screen.getByText("alice-admin@example.test")).toBeInTheDocument();
    state.view.unmount(); state.client.clear(); render(state.tree());
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    await waitFor(() => expect(screen.getByLabelText("Assigned to")).not.toBeDisabled());
    expect(screen.getByLabelText("Assigned to")).toHaveValue("alice-admin@example.test");
    fireEvent.change(screen.getByLabelText("Assigned to"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(state.patches[1]).toEqual({ assignedTo: null });
    expect(state.contact.assignedTo).toBeNull();
  });
  it("prefills all fields, sends only changed values, updates the profile and survives remount", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    const editor = within(screen.getByRole("dialog"));
    expect(editor.getByLabelText("Phone")).toHaveValue("555-0100");
    expect(editor.getByRole("button", { name: "Remove tag Convention contact" })).toBeInTheDocument();
    expect(editor.getByRole("button", { name: "Remove tag Review, carefully" })).toBeInTheDocument();
    fireEvent.change(editor.getByLabelText("First name"), { target: { value: "Alicia" } });
    fireEvent.change(editor.getByLabelText("Phone"), { target: { value: "555-0199" } });
    fireEvent.click(editor.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("heading", { name: "Alicia Example" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(state.patches).toEqual([{ firstName: "Alicia", phone: "555-0199" }]);
    expect(state.contact.notes).toBe("Retained convention history");
    expect(state.contact.tags).toEqual(["Convention contact", "Review, carefully"]);
    state.view.unmount();
    render(state.tree());
    expect(await screen.findByRole("heading", { name: "Alicia Example" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    expect(within(screen.getByRole("dialog")).getByLabelText("Phone")).toHaveValue("555-0199");
  });
  it("cancels without writes and reopens with saved values rather than the discarded draft", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "discarded" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    expect(screen.getByLabelText("Phone")).toHaveValue("555-0100");
    expect(state.patches).toHaveLength(0);
  });
  it("clears optional fields and tags explicitly", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    for (const label of ["Email", "Phone", "Notes"])
      fireEvent.change(screen.getByLabelText(label), { target: { value: "" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByTestId("button-clear-tags"));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(state.patches).toEqual([{ email: "", phone: "", notes: "", tags: [] }]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Edit contact" }));
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });
  it("retains the draft after failure and saves on retry", async () => {
    const state = setup();
    state.failSave(true);
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Updated Utility" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your changes are still here");
    expect(screen.getByLabelText("Company")).toHaveValue("Updated Utility");
    state.failSave(false);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(state.contact.company).toBe("Updated Utility");
  });
  it("saves stage, posture, tags, notes and organization changes and refreshes the registry", async () => {
    const state = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit contact" }));
    for (const [label, value] of [
      ["Company", "Updated Utility"], ["Job title", "Director"], ["Email", "updated@example.test"],
      ["Stage", "qualified"], ["CMMC posture", "l1"],
      ["Notes", "Updated operator notes"],
    ]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const editor = within(screen.getByRole("dialog"));
    fireEvent.click(editor.getByTestId("button-clear-tags"));
    for (const tag of ["New tag", "Second tag"]) {
      fireEvent.change(editor.getByTestId("input-tag"), { target: { value: tag } });
      fireEvent.keyDown(editor.getByTestId("input-tag"), { key: "Enter" });
    }
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(state.patches[0]).toMatchObject({
      company: "Updated Utility", title: "Director", email: "updated@example.test",
      stage: "qualified", cmmcPosture: "l1", tags: ["New tag", "Second tag"], notes: "Updated operator notes",
    });
    fireEvent.click(screen.getByRole("link", { name: "Back to contacts" }));
    expect(await screen.findByText("Updated Utility")).toBeInTheDocument();
    expect(screen.getByText("Director")).toBeInTheDocument();
  });
});

describe("registry search filters", () => {
  it("combines filters in API requests, preserves them on remount and clears them", async () => {
    const state = setup("/guardian-crm/contacts?company=Utility&tag=Convention");
    expect(await screen.findByRole("link", { name: /Alice Example/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Company filter")).toHaveValue("Utility");
    fireEvent.change(screen.getByLabelText("Stage filter"), { target: { value: "qualified" } });
    fireEvent.change(screen.getByLabelText("CMMC filter"), { target: { value: "l2" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Alice Example" } });
    await waitFor(() => {
      const requested = state.api.mock.calls.map(([url]) => new URL(String(url), "http://localhost"));
      expect(requested.some(url => url.searchParams.get("stage") === "qualified" &&
        url.searchParams.get("cmmcPosture") === "l2" && url.searchParams.get("search") === "Alice Example" &&
        url.searchParams.get("company") === "Utility" && url.searchParams.get("tag") === "Convention")).toBe(true);
    });
    expect(await screen.findByText("0 contacts found")).toBeInTheDocument();
    state.view.unmount();
    render(state.tree());
    expect(screen.getByLabelText("Stage filter")).toHaveValue("qualified");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: /Alice Example/ })).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });
  it("shows read errors without pretending there are no matching contacts", async () => {
    const state = setup("/guardian-crm/contacts");
    await screen.findByRole("link", { name: /Alice Example/ });
    state.failRead(true);
    fireEvent.change(screen.getByLabelText("Company filter"), { target: { value: "Failed search" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load contacts");
    expect(screen.queryByText("0 contacts found")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Company filter")).toHaveValue("Failed search");
    state.failRead(false);
    fireEvent.click(screen.getByRole("button", { name: "Retry search" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});
