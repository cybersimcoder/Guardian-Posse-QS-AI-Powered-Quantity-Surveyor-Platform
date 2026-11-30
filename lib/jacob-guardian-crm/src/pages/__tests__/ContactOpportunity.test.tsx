import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import ContactOpportunityButton, { EditOpportunityButton } from "@/components/ContactOpportunityButton";
vi.unmock("wouter");
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function setup(stage = "qualified", editing = false) {
  let fail = false;
  const saved = vi.fn();
  const api = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => new Response(
    JSON.stringify(fail ? { error: "Unavailable" } : { ...JSON.parse(String(init?.body)), id: 17, contactId: 3 }),
    { status: fail ? 500 : 201, headers: { "Content-Type": "application/json" } },
  ));
  vi.stubGlobal("fetch", api);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const location = memoryLocation({ path: "/guardian-crm/contacts/3" });
  render(<QueryClientProvider client={queryClient}><Router base="/guardian-crm" hook={location.hook}>
    {editing ? <EditOpportunityButton deal={{
      id: 17, contactId: 3, title: "Existing opportunity", value: 10000, stage: "negotiation",
      probability: 60, closeDate: "2026-12-31", description: "Retained scope", contactName: "Alice Example", omegaScore: 0.7,
    } as Parameters<typeof EditOpportunityButton>[0]["deal"]} />
      : <ContactOpportunityButton contactId={3} contactName="Alice Example" contactStage={stage} onSaved={saved} />}
  </Router></QueryClientProvider>);
  return { api, saved, fail: (value: boolean) => { fail = value; } };
}
function fill() {
  fireEvent.change(screen.getByLabelText("Opportunity name"), { target: { value: "Utility pilot" } });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "25000" } });
  fireEvent.change(screen.getByLabelText("Probability (%)"), { target: { value: "35" } });
  fireEvent.change(screen.getByLabelText("Expected close date"), { target: { value: "2026-12-31" } });
  fireEvent.change(screen.getByLabelText("Opportunity stage"), { target: { value: "proposal" } });
  fireEvent.change(screen.getByLabelText("Opportunity details"), { target: { value: "Reviewed scope" } });
}
describe("qualified contact opportunity action", () => {
  it("edits existing opportunity details without changing contact, owner or governed stage", async () => {
    const state = setup("qualified", true);
    fireEvent.click(screen.getByRole("button", { name: "Edit opportunity" }));
    expect(screen.getByLabelText("Opportunity name")).toHaveValue("Existing opportunity");
    expect(screen.getByLabelText("Probability (%)")).toHaveValue(60);
    expect(screen.queryByLabelText("Opportunity stage")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "18000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save opportunity" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Opportunity saved.");
    expect(String(state.api.mock.calls[0][0])).toBe("/api/crm/deals/17");
    expect(state.api.mock.calls[0][1]?.method).toBe("PATCH");
    expect(JSON.parse(String(state.api.mock.calls[0][1]?.body))).toEqual({
      title: "Existing opportunity", value: 18000, probability: 60, closeDate: "2026-12-31", description: "Retained scope",
    });
  });
  it("requires qualification before opening an opportunity", () => {
    const state = setup("prospect");
    expect(screen.getByRole("button", { name: "OPPORTUNITY" })).toBeDisabled();
    expect(screen.getByText(/Set the contact stage to Qualified/)).toBeInTheDocument();
    expect(state.api).not.toHaveBeenCalled();
  });
  it("sends a real opportunity contract with percentage probability and links the saved deal", async () => {
    const state = setup();
    fireEvent.click(screen.getByRole("button", { name: "OPPORTUNITY" }));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Save opportunity" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(String(state.api.mock.calls[0][0])).toBe("/api/crm/contacts/3/opportunities");
    expect(JSON.parse(String(state.api.mock.calls[0][1]?.body))).toEqual({
      title: "Utility pilot", value: 25000, stage: "proposal", probability: 35,
      closeDate: "2026-12-31", description: "Reviewed scope",
    });
    expect(state.saved).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Open opportunity" })).toHaveAttribute("href", "/guardian-crm/deals/17");
  });
  it("cancels without creating or changing historical records", () => {
    const state = setup();
    fireEvent.click(screen.getByRole("button", { name: "OPPORTUNITY" })); fill();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(state.api).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "OPPORTUNITY" }));
    expect(screen.getByLabelText("Opportunity name")).toHaveValue("");
  });
  it("retains the opportunity draft after failure and saves on retry", async () => {
    const state = setup(); state.fail(true);
    fireEvent.click(screen.getByRole("button", { name: "OPPORTUNITY" })); fill();
    fireEvent.click(screen.getByRole("button", { name: "Save opportunity" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your draft is retained");
    expect(screen.getByLabelText("Amount (USD)")).toHaveValue(25000);
    expect(state.saved).not.toHaveBeenCalled();
    state.fail(false);
    fireEvent.click(screen.getByRole("button", { name: "Save opportunity" }));
    expect(await screen.findByRole("link", { name: "Open opportunity" })).toBeInTheDocument();
  });
});
