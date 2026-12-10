// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CandidateCrmBridge } from "./CandidateCrmBridge";
import * as api from "@/lib/api";

vi.mock("@/lib/api", () => ({ getCandidateCrmLink: vi.fn(), bridgeCandidateToCrm: vi.fn(), getCandidateCrmHistory: vi.fn() }));
const crm = { id: 5, sourceContactId: 9, crmContactId: 2, candidateName: "Ada", email: null, phone: null, company: null, title: null, lifecycleStage: "active", nextFollowUpAt: null, createdAt: "", updatedAt: "", sourceAvailable: true };
const ev = (id: number) => ({ id, kind: "note", title: `Event ${id}`, notes: null, occurredAt: null, recordedAt: "2024-01-01T00:00:00Z", sourceType: "x", sourceId: null, actorEmail: null, details: {} });
const m = api as any;
const ui = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CandidateCrmBridge contactId={9} candidateName="Ada" /></QueryClientProvider>);
beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

describe("CandidateCrmBridge", () => {
  it("requires both confirmations and keeps input on failure", async () => {
    m.getCandidateCrmLink.mockResolvedValue(null);
    m.bridgeCandidateToCrm.mockRejectedValueOnce(new Error("nope"));
    ui();
    fireEvent.click(await screen.findByTestId("button-open-crm-bridge"));
    const go = screen.getByTestId("button-confirm-crm-bridge") as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-confirm-live"));
    expect(go.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-share-history"));
    fireEvent.change(screen.getByTestId("input-crm-contact-id"), { target: { value: "42" } });
    fireEvent.click(go);
    await screen.findByTestId("error-crm-bridge");
    expect((screen.getByTestId("input-crm-contact-id") as HTMLInputElement).value).toBe("42");
    expect(m.bridgeCandidateToCrm).toHaveBeenCalledWith({ contactId: 9, confirmedLive: true, shareHistory: true, crmContactId: 42 });
  });
  it("shows existing link on reload and paginates history", async () => {
    m.getCandidateCrmLink.mockResolvedValue(crm);
    m.getCandidateCrmHistory.mockImplementation(async (_id: number, before?: number) => before
      ? { candidate: crm, events: [ev(1)], hasMore: false, limitations: [] }
      : { candidate: crm, events: [ev(3), ev(2)], hasMore: true, limitations: [] });
    ui();
    const a = await screen.findByTestId("link-crm-candidate");
    expect(a.getAttribute("href")).toBe("/guardian-crm/candidates/5");
    await screen.findByTestId("crm-event-2");
    fireEvent.click(screen.getByTestId("button-crm-load-older"));
    await screen.findByTestId("crm-event-1");
    expect(m.getCandidateCrmHistory).toHaveBeenLastCalledWith(5, 2);
    await waitFor(() => expect(screen.queryByTestId("button-crm-load-older")).toBeNull());
    expect(screen.queryByTestId("button-open-crm-bridge")).toBeNull();
  });
  it("surfaces link lookup failure instead of offering a duplicate bridge", async () => {
    m.getCandidateCrmLink.mockRejectedValue(new Error("down"));
    ui();
    await screen.findByTestId("error-crm-link");
    expect(screen.queryByTestId("button-open-crm-bridge")).toBeNull();
  });
  it("slides a bounded window, keeps paging, and can return to latest", async () => {
    m.getCandidateCrmLink.mockResolvedValue(crm);
    const page = (start: number) => Array.from({ length: 100 }, (_, i) => ev(start - i));
    m.getCandidateCrmHistory.mockImplementation(async (_id: number, before?: number) => {
      const start = before ? before - 1 : 1000;
      return { candidate: crm, events: page(start), hasMore: true, limitations: [] };
    });
    ui();
    await screen.findByTestId("crm-event-1000");
    for (let n = 1; n <= 4; n++) {
      fireEvent.click(await screen.findByTestId("button-crm-load-older"));
      await screen.findByTestId(`crm-event-${1000 - n * 100}`);
    }
    expect(screen.queryByTestId("text-crm-window")).toBeNull();
    fireEvent.click(screen.getByTestId("button-crm-load-older"));
    await screen.findByTestId("text-crm-window");
    expect(screen.getByTestId("button-crm-load-older")).toBeTruthy();
    expect(screen.getAllByTestId(/^crm-event-/).length).toBe(500);
    fireEvent.click(screen.getByTestId("button-crm-latest"));
    await screen.findByTestId("crm-event-1000");
    expect(screen.queryByTestId("text-crm-window")).toBeNull();
  });
});
