import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Switch, useLocation, useSearch } from "wouter";
vi.unmock("wouter");
function Probe() { const [l] = useLocation(); const q = useSearch(); return <output data-testid="probe-url">{q ? `${l}?${q}` : l}</output>; }
const url = () => screen.getByTestId("probe-url").textContent;
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClerkAuthMode, getGpSessionToken } from "@/lib/gp-auth";
import { setCrmSessionTokenProvider } from "@workspace/api-client-react";
setCrmSessionTokenProvider(getGpSessionToken);
import { Layout, navJourneyContext } from "@/components/layout/Layout";
import MeetingLog from "../MeetingLog";
import ContactList from "../ContactList";
import ContactDetail from "../ContactDetail";
import { Toaster } from "@/components/ui/toaster";

const contacts = [
  { id: 10, firstName: "Ana", lastName: "Okafor", company: "Halden Grid", stage: "negotiation" },
  { id: 11, firstName: "Ben", lastName: "Ruiz", company: "Corvid Labs", stage: "prospect" },
];
const deals = [
  { id: 5, contactId: 10, title: "Halden substation retrofit", value: 182400, stage: "closed_won", probability: 100, closeDate: null },
  { id: 6, contactId: 10, title: "Halden phase two", value: 64250, stage: "proposal", probability: 40, closeDate: null },
];
let meetings: any[] = [];
let posted: any[] = [];
let rejectSave: boolean;

const json = (data: unknown, status = 200) => ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), body: {}, json: async () => data, text: async () => JSON.stringify(data) });

function api() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), window.location.origin);
    if (url.pathname === "/api/crm/meetings" && init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      posted.push(body);
      if (rejectSave) return json({ error: "Fixture write unavailable." }, 503);
      const d = deals.find(x => x.id === body.dealId);
      if (body.dealId && (!d || d.contactId !== body.contactId)) return json({ error: "Opportunity does not belong to contact." }, 400);
      const m = { id: 900 + posted.length, ...body };
      meetings.push(m);
      return json(m, 201);
    }
    if (url.pathname === "/api/crm/meetings") {
      const c = Number(url.searchParams.get("contactId")) || null;
      const dl = Number(url.searchParams.get("dealId")) || null;
      return json(meetings.filter(m => (!c || m.contactId === c) && (!dl || m.dealId === dl)));
    }
    if (url.pathname === "/api/crm/contacts") return json(contacts);
    if (url.pathname === "/api/crm/contacts/10") return json({
      ...contacts[0], cmmcPosture: "none", omegaScore: 0.5, crtaReceiptHash: "fixture-receipt", tags: [],
    });
    if (url.pathname === "/api/crm/activities") return json([]);
    if (url.pathname === "/api/crm/deals") {
      const c = Number(url.searchParams.get("contactId"));
      return json(deals.filter(d => d.contactId === c));
    }
    return json({});
  });
}

function renderAt(path: string, ui: React.ReactNode) {
  window.history.replaceState(null, "", path);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={qc}>
      {ui}<Probe />
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

beforeEach(() => {
  localStorage.clear();
  setClerkAuthMode(false);
  localStorage.setItem("gp_session_token", "journey-session");
  meetings = [
    { id: 1, contactId: 10, dealId: 5, title: "Retrofit closeout", meetingType: "closeout", heldAt: "2025-04-02T15:00:00Z", contactName: "Ana Okafor" },
    { id: 2, contactId: 11, dealId: null, title: "Corvid intro", meetingType: "discovery", heldAt: "2025-04-03T15:00:00Z", contactName: "Ben Ruiz" },
  ];
  posted = [];
  rejectSave = false;
  vi.stubGlobal("fetch", api());
});
afterEach(() => { cleanup(); localStorage.clear(); setClerkAuthMode(false); vi.unstubAllGlobals(); });

describe("meeting capture from Contacts", () => {
  it("uses the existing form, retains a failed draft, then reads the saved record after remount", async () => {
    renderAt("/contacts", <>
      <Switch>
        <Route path="/contacts" component={ContactList} />
        <Route path="/meetings" component={MeetingLog} />
      </Switch>
      <Toaster />
    </>);
    const create = screen.getByTestId("button-new-contact");
    const log = screen.getByRole("link", { name: "Log Meeting" });
    expect(create.nextElementSibling).toBe(log);
    fireEvent.click(log);
    const dialog = within(await screen.findByRole("dialog", { name: "Log Meeting" }));
    expect(dialog.getByText(/does not create a calendar booking/)).toBeInTheDocument();
    await dialog.findByRole("option", { name: /Ana Okafor/ });
    fireEvent.change(dialog.getByLabelText("Contact"), { target: { value: "10" } });
    fireEvent.change(dialog.getByLabelText(/Meeting Title/), { target: { value: "Fixture site review" } });
    fireEvent.change(dialog.getByLabelText("Notes"), { target: { value: "Retain this draft." } });
    rejectSave = true;
    fireEvent.click(dialog.getByRole("button", { name: /LOG MEETING/ }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(/Meeting not saved/);
    expect(dialog.getByLabelText("Notes")).toHaveValue("Retain this draft.");
    expect(dialog.getByLabelText("Contact")).toHaveValue("10");
    expect(meetings).toHaveLength(2);

    rejectSave = false;
    fireEvent.click(dialog.getByRole("button", { name: /LOG MEETING/ }));
    expect(await screen.findByText("Meeting saved")).toBeInTheDocument();
    expect(posted[1]).toMatchObject({ contactId: 10, dealId: null, notes: "Retain this draft." });
    expect(url()).toBe("/meetings/902");

    cleanup();
    const logPage = renderAt("/meetings", <MeetingLog />);
    expect(await screen.findByRole("link", { name: "Fixture site review" })).toHaveAttribute("href", "/meetings/902");
    fireEvent.click(screen.getByRole("tab", { name: /Calendar Bookings/ }));
    expect(screen.queryByRole("link", { name: "Fixture site review" })).not.toBeInTheDocument();
    logPage.unmount();

    renderAt("/contacts/10", <Route path="/contacts/:id" component={ContactDetail} />);
    const history = within(await screen.findByRole("region", { name: "Saved meeting history" }));
    expect(await history.findByRole("link", { name: "Fixture site review" })).toHaveAttribute("href", "/meetings/902");
    expect(screen.getByRole("link", { name: "Log Meeting" })).toHaveAttribute("href", "/meetings?contactId=10&log=1");
  });

  it("opens a contextual shortcut directly and clears the open flag on cancel", async () => {
    renderAt("/meetings?contactId=10&dealId=5&log=1", <MeetingLog />);
    const dialog = within(await screen.findByRole("dialog", { name: "Log Meeting" }));
    expect(dialog.getByLabelText("Contact")).toHaveValue("10");
    await waitFor(() => expect(dialog.getByTestId("text-meeting-deal")).toHaveTextContent("Halden substation retrofit"));
    fireEvent.click(dialog.getByRole("button", { name: "CANCEL" }));
    await waitFor(() => expect(url()).toBe("/meetings?contactId=10&dealId=5"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("MeetingLog contact/opportunity context", () => {
  it("filters to the URL contact and opportunity and shows per-deal status", async () => {
    renderAt("/meetings?contactId=10&dealId=5", <MeetingLog />);
    expect(await screen.findByTestId("row-meeting-1")).toBeInTheDocument();
    expect(screen.queryByTestId("row-meeting-2")).not.toBeInTheDocument();

    expect(await screen.findByTestId("text-journey-contact-stage")).toHaveTextContent("Negotiation");
    const won = await screen.findByTestId("button-journey-deal-5");
    expect(won).toHaveTextContent(/won/i);
    expect(screen.getByTestId("button-journey-deal-6")).not.toHaveTextContent(/won|lost/i);
  });

  it("creates a meeting with both prefilled IDs and refreshes the journey panel", async () => {
    renderAt("/meetings?contactId=10&dealId=5", <MeetingLog />);
    await screen.findByTestId("row-meeting-1");
    await screen.findByTestId("button-journey-deal-5");
    fireEvent.click(screen.getAllByRole("button", { name: /LOG MEETING/ })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Contact")).toHaveValue("10");
    await waitFor(() => expect(within(dialog).getByTestId("text-meeting-deal")).toHaveTextContent("Halden substation retrofit"));
    fireEvent.change(within(dialog).getByLabelText(/Meeting Title/), { target: { value: "Warranty review" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /LOG MEETING/ }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ contactId: 10, dealId: 5, title: "Warranty review" });
    await waitFor(() => expect(url()).toBe("/meetings/901"));
  });

  it("drops the opportunity when the contact is changed in the form", async () => {
    renderAt("/meetings?contactId=10&dealId=5", <MeetingLog />);
    await screen.findByTestId("row-meeting-1");
    fireEvent.click(screen.getAllByRole("button", { name: /LOG MEETING/ })[0]);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByLabelText("Contact").querySelectorAll("option").length).toBeGreaterThan(1));
    fireEvent.change(within(dialog).getByLabelText("Contact"), { target: { value: "11" } });
    expect(within(dialog).queryByTestId("text-meeting-deal")).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("field-meeting-deal")).toHaveTextContent(/dropped/);
    fireEvent.change(within(dialog).getByLabelText(/Meeting Title/), { target: { value: "Corvid follow-up" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /LOG MEETING/ }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ contactId: 11, dealId: null });
  });

  it("blocks a mismatched contact/opportunity pair before submission", async () => {
    renderAt("/meetings?contactId=11&dealId=5", <MeetingLog />);
    expect(await screen.findByTestId("status-journey-mismatch")).toHaveTextContent(/not linked/);
    fireEvent.click(screen.getAllByRole("button", { name: /LOG MEETING/ })[0]);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Meeting Title/), { target: { value: "Bad pair" } });
    await waitFor(() => expect(within(dialog).getByTestId("field-meeting-deal")).toHaveTextContent(/not linked/));
    fireEvent.click(within(dialog).getByRole("button", { name: /LOG MEETING/ }));
    await new Promise(r => setTimeout(r, 30));
    expect(posted).toHaveLength(0);
  });

  it("clearing context removes contactId/dealId from the URL", async () => {
    renderAt("/meetings?contactId=10&dealId=5", <MeetingLog />);
    fireEvent.click(await screen.findByTestId("button-journey-clear"));
    await waitFor(() => expect(url()).toBe("/meetings"));
    expect(await screen.findByTestId("row-meeting-2")).toBeInTheDocument();
  });
});

describe("sidebar menu preserves journey context", () => {
  it("carries contactId/dealId through real menu links", async () => {
    renderAt("/meetings?contactId=10&dealId=5", <Layout><div /></Layout>);
    const nav = screen.getAllByRole("navigation", { name: "CRM workflow" })[0];
    const sales = within(nav).getByRole("link", { name: /Sales AI/ });
    expect(sales).toHaveAttribute("href", "/sales-ai?contactId=10&dealId=5");
    expect(within(nav).getByRole("link", { name: /Lead Pipeline/ })).toHaveAttribute("href", "/leads?contactId=10&dealId=5");
    expect(within(nav).getByRole("link", { name: /^Contacts/ })).toHaveAttribute("href", "/contacts");
    fireEvent.click(sales);
    await waitFor(() => expect(url()).toBe("/sales-ai?contactId=10&dealId=5"));
  });

  it("infers contactId from a contact detail route", () => {
    expect(navJourneyContext("/contacts/42", "")).toEqual({ contactId: 42, dealId: null });
    expect(navJourneyContext("/contacts", "")).toEqual({ contactId: null, dealId: null });
    expect(navJourneyContext("/deals/3", "contactId=7&dealId=3")).toEqual({ contactId: 7, dealId: 3 });
  });
});

describe("opportunity detail hands context to the sidebar", () => {
  it("syncs verified deal contact into the URL and real menu links", async () => {
    const { default: DealDetail } = await import("../DealDetail");
    const base = api();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(String(input), window.location.origin);
      if (u.pathname === "/api/crm/deals/5") return json({ ...deals[0], contactName: "Ana Okafor", omegaScore: 0.5, crtaReceiptHash: "h", cmmcRequired: "none", createdAt: "2025-01-01", updatedAt: "2025-01-02", description: null });
      if (u.pathname === "/api/crm/activities") return json([]);
      return base(input, init);
    }));
    renderAt("/deals/5", <Layout><DealDetail /></Layout>);
    await waitFor(() => expect(url()).toBe("/deals/5?contactId=10&dealId=5"));
    const nav = screen.getAllByRole("navigation", { name: "CRM workflow" })[0];
    const meetingsLink = within(nav).getByRole("link", { name: /^Meetings/ });
    expect(meetingsLink).toHaveAttribute("href", "/meetings?contactId=10&dealId=5");
    expect(screen.getByRole("link", { name: "Log Meeting" })).toHaveAttribute("href", "/meetings?contactId=10&dealId=5&log=1");
    fireEvent.click(meetingsLink);
    await waitFor(() => expect(url()).toBe("/meetings?contactId=10&dealId=5"));
  });
});
