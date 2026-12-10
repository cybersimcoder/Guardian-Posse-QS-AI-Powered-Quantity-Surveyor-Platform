import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CandidateDetail from "./CandidateDetail";
import CandidateList from "./CandidateList";
import * as api from "@/lib/candidate-api";

vi.mock("wouter", () => ({ Link: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a>, useParams: () => ({ id: "5" }) }));
vi.mock("@/lib/gp-auth", () => ({ useGpAuthState: () => ({ status: "ready", subject: "u1", token: "t" }) }));
vi.mock("@/lib/candidate-api", () => ({ listCandidateRelationships: vi.fn(), getCandidateRelationship: vi.fn(), updateCandidateRelationship: vi.fn() }));
const m = api as any;
const c = { id: 5, sourceContactId: 9, crmContactId: 2, candidateName: "Ada", email: null, phone: null, company: null, title: null, lifecycleStage: "active", nextFollowUpAt: "2020-01-01T00:00:00Z", createdAt: "", updatedAt: "u1", sourceAvailable: true };
const ev = (id: number) => ({ id, kind: "note", title: `Event ${id}`, notes: null, occurredAt: null, recordedAt: "2024-01-01T00:00:00Z", sourceType: "x", sourceId: null, actorEmail: null, details: { jobTitle: "Welder" } });
const wrap = (n: any) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{n}</QueryClientProvider>);
beforeEach(() => vi.clearAllMocks());

describe("CRM candidates", () => {
  it("list: empty state and error are distinct", async () => {
    m.listCandidateRelationships.mockResolvedValueOnce({ candidates: [], hasMore: false, asOf: "" });
    wrap(<CandidateList />);
    await screen.findByTestId("text-no-candidates");
  });
  it("list: error is not an empty list", async () => {
    m.listCandidateRelationships.mockRejectedValue(new Error("boom"));
    wrap(<CandidateList />);
    await screen.findByTestId("error-candidates");
    expect(screen.queryByTestId("text-no-candidates")).toBeNull();
  });
  it("list: load more uses last id", async () => {
    m.listCandidateRelationships.mockImplementation(async (b?: number) => b ? { candidates: [{ ...c, id: 1 }], hasMore: false, asOf: "" } : { candidates: [c], hasMore: true, asOf: "" });
    wrap(<CandidateList />);
    fireEvent.click(await screen.findByTestId("button-load-more-candidates"));
    await screen.findByTestId("link-candidate-1");
    expect(m.listCandidateRelationships).toHaveBeenLastCalledWith(5);
  });
  it("detail: overdue, history, older, update and clear, error keeps note", async () => {
    m.getCandidateRelationship.mockImplementation(async (_i: number, b?: number) => b ? { candidate: c, events: [ev(1)], hasMore: false, limitations: [] } : { candidate: c, events: [ev(2)], hasMore: true, limitations: ["Baselines are observations."] });
    m.updateCandidateRelationship.mockRejectedValueOnce(new Error("fail")).mockResolvedValue(c);
    wrap(<CandidateDetail />);
    expect((await screen.findByTestId("text-follow-up")).textContent).toContain("overdue");
    fireEvent.click(await screen.findByTestId("button-load-older"));
    await screen.findByTestId("event-1");
    expect(m.getCandidateRelationship).toHaveBeenCalledWith(5, 2);
    fireEvent.change(screen.getByTestId("input-notes"), { target: { value: "called" } });
    fireEvent.click(screen.getByTestId("checkbox-clear-follow-up"));
    fireEvent.click(screen.getByTestId("button-save-update"));
    await screen.findByTestId("error-update");
    expect((screen.getByTestId("input-notes") as HTMLTextAreaElement).value).toBe("called");
    fireEvent.click(screen.getByTestId("button-save-update"));
    await vi.waitFor(() => expect(m.updateCandidateRelationship).toHaveBeenLastCalledWith(5, { notes: "called", nextFollowUpAt: null }));
  });
  it("detail: refresh keeps dirty form; pristine follows data; save sends only edits", async () => {
    let cur = c as any;
    m.getCandidateRelationship.mockImplementation(async () => ({ candidate: cur, events: [], hasMore: false, limitations: [] }));
    m.updateCandidateRelationship.mockResolvedValue(c);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><CandidateDetail /></QueryClientProvider>);
    await screen.findByTestId("input-notes");
    fireEvent.change(screen.getByTestId("input-notes"), { target: { value: "draft" } });
    cur = { ...c, updatedAt: "u2", lifecycleStage: "placed" };
    await qc.invalidateQueries({ queryKey: ["crm-candidates", "u1"] });
    await vi.waitFor(() => expect((screen.getByTestId("select-stage") as HTMLSelectElement).value).toBe("placed"));
    expect((screen.getByTestId("input-notes") as HTMLTextAreaElement).value).toBe("draft");
    fireEvent.click(screen.getByTestId("button-save-update"));
    await vi.waitFor(() => expect(m.updateCandidateRelationship).toHaveBeenCalledWith(5, { notes: "draft" }));
    await vi.waitFor(() => expect((screen.getByTestId("input-notes") as HTMLTextAreaElement).value).toBe(""));
  });
  it("detail: paging past ten pages retains newer history instead of silently dropping it", async () => {
    m.getCandidateRelationship.mockImplementation(async (_id: number, before?: number) => {
      const id = before ? before - 1 : 12;
      return { candidate:c, events:[ev(id)], hasMore:id > 1, limitations:[] };
    });
    wrap(<CandidateDetail />);
    await screen.findByTestId("event-12");
    for (let id = 11; id >= 1; id--) {
      fireEvent.click(screen.getByTestId("button-load-older"));
      await screen.findByTestId(`event-${id}`);
    }
    expect(screen.getByTestId("event-12")).toBeInTheDocument();
    expect(screen.getByTestId("event-1")).toBeInTheDocument();
    expect(screen.queryByTestId("button-load-older")).toBeNull();
  });
});
