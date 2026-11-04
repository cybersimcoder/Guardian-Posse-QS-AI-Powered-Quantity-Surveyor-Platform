import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ mutate: vi.fn(), list: vi.fn(), review: vi.fn() }));
vi.mock("wouter", () => ({
  Link: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a>,
  useSearchParams: () => [new URLSearchParams((globalThis as any).__qs ?? ""), vi.fn()],
}));
vi.mock("@/components/ContactImportDialog", () => ({ default: () => null }));
vi.mock("@/components/ContactAssigneeSelect", () => ({ default: () => null }));
vi.mock("@workspace/api-client-react", () => ({
  useUpdateCrmContact: () => ({ mutate: h.mutate, isPending: false }),
  useCreateCrmContact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useListCrmTags: () => ({ data: [] }),
  getListCrmTagsQueryKey: () => ["tags"],
  useListCrmContacts: () => h.list(),
  useGetCrmStrategyImportReview: () => h.review(),
  useApplyCrmLeadStrategy: () => ({ mutate: h.mutate, isPending: false }),
  getGetCrmContactQueryKey: (id: number) => ["contact", id],
  getListCrmContactsQueryKey: () => ["contacts"],
  getGetCrmStrategyImportReviewQueryKey: () => ["review"],
}));

import { LeadStrategyPanel } from "@/components/LeadStrategy";
import ContactList from "@/pages/ContactList";
import StrategyImportReview from "@/pages/StrategyImportReview";

const strat = { priority: "A", priorityRationale: "Budget owner", relationshipType: "buyer", engagementStrategy: "Brief", followUpPlan: "Call", companyCoordinationNotes: "", verificationFlags: ["confirm title"], source: "manual" };
const contact = (id: number, leadStrategy?: any) => ({ id, firstName: "F" + id, lastName: "L", stage: "qualified", omegaScore: 0.4, tags: [], createdAt: "", updatedAt: "", email: `c${id}@x.io`, leadStrategy });
const wrap = (n: any) => { const qc = new QueryClient(); const inv = vi.spyOn(qc, "invalidateQueries"); render(<QueryClientProvider client={qc}>{n}</QueryClientProvider>); return inv; };
beforeEach(() => { vi.clearAllMocks(); (globalThis as any).__qs = ""; });

describe("contact strategy", () => {
  it("null strategy shows unrated; save sends only leadStrategy and invalidates", () => {
    h.mutate.mockImplementation((_v, o) => o.onSuccess(contact(1, strat)));
    const inv = wrap(<LeadStrategyPanel contact={contact(1, null) as any} />);
    screen.getByTestId("text-strategy-empty");
    fireEvent.click(screen.getByTestId("button-edit-strategy"));
    fireEvent.change(screen.getByTestId("select-strategy-priority"), { target: { value: "B" } });
    fireEvent.change(screen.getByTestId("input-strategy-flags"), { target: { value: "a\n\n b " } });
    fireEvent.click(screen.getByTestId("button-save-strategy"));
    const arg = h.mutate.mock.calls[0][0];
    expect(Object.keys(arg.data)).toEqual(["leadStrategy"]);
    expect(arg.data.leadStrategy).toMatchObject({ priority: "B", verificationFlags: ["a", "b"] });
    expect(arg.data).not.toHaveProperty("stage");
    expect(inv.mock.calls.map(c => (c[0] as any).queryKey)).toEqual([["contact", 1], ["contacts"], ["review"]]);
  });
  it("clear sends explicit null after confirm; error keeps panel", () => {
    h.mutate.mockImplementation((_v, o) => o.onError(new Error("x")));
    wrap(<LeadStrategyPanel contact={contact(2, strat) as any} />);
    screen.getByTestId("text-strategy-saved");
    fireEvent.click(screen.getByTestId("button-clear-strategy"));
    fireEvent.click(screen.getByTestId("button-confirm-clear-strategy"));
    expect(h.mutate.mock.calls[0][0]).toEqual({ id: 2, data: { leadStrategy: null } });
    screen.getByTestId("error-strategy");
  });
  it("open editor never carries to another contact", () => {
    const qc = new QueryClient();
    const { rerender } = render(<QueryClientProvider client={qc}><LeadStrategyPanel contact={contact(1, strat) as any} /></QueryClientProvider>);
    fireEvent.click(screen.getByTestId("button-edit-strategy"));
    screen.getByTestId("form-strategy");
    rerender(<QueryClientProvider client={qc}><LeadStrategyPanel contact={contact(2, null) as any} /></QueryClientProvider>);
    expect(screen.queryByTestId("form-strategy")).toBeNull();
    screen.getByTestId("text-strategy-empty");
  });
  it("list shows priority and filters client-side, with review nav", () => {
    h.list.mockReturnValue({ data: [contact(1, strat), contact(2), contact(3, { ...strat, priority: "unrated" })], isLoading: false, isError: false, isFetching: false, refetch: vi.fn() });
    (globalThis as any).__qs = "priority=unrated";
    wrap(<ContactList />);
    expect(screen.queryByTestId("text-priority-1")).toBeNull();
    expect(screen.getByTestId("text-priority-2").textContent).toBe("Unrated");
    screen.getByTestId("text-priority-3");
    expect(screen.getByTestId("link-strategy-review").getAttribute("href")).toBe("/strategy-import-review");
  });
});

const row = (id: string, matchStatus: string, candidates: any[], extra: any = {}) => ({ id, rank: 1, name: "N" + id, company: "Co", title: "T", email: null, disposition: "included", exclusionReason: "", proposedStrategy: strat, matchStatus, candidates, ...extra });
const review = { sourceId: "s1", sourceName: "Src", sourceSha256: "abc123", preparedAt: "2024-01-01T00:00:00Z", mode: "review_only",
  summary: { total: 3, A: 3, B: 0, C: 0, excluded: 1, matched: 1, suggested: 0, ambiguous: 1, unmatched: 0 },
  rows: [row("m", "matched", [contact(1, { ...strat, priority: "C" })]), row("a", "ambiguous", [contact(2), contact(3)]), row("x", "unmatched", [], { disposition: "excluded", exclusionReason: "Competitor" })] };

describe("strategy import review", () => {
  it("shows matched/ambiguous/excluded read-only, checksum, conflicts and no mutating buttons", () => {
    h.review.mockReturnValue({ data: review, isLoading: false, isError: false, refetch: vi.fn() });
    wrap(<StrategyImportReview />);
    expect(screen.getByTestId("status-match-m").textContent).toBe("Exact email match");
    expect(screen.getByTestId("status-match-a").textContent).toBe("Ambiguous");
    screen.getByTestId("text-excluded-x");
    expect(screen.getByText(/checksum \(integrity only, not a signature\)/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-toggle-review-m"));
    screen.getByTestId("text-conflict-m-1");
    expect(screen.getByTestId("link-candidate-m-1").getAttribute("href")).toBe("/contacts/1");
    fireEvent.click(screen.getByTestId("button-toggle-review-x"));
    expect(screen.getByTestId("text-exclusion-reason-x").textContent).toContain("never deletes");
    for (const b of screen.getAllByRole("button")) expect(b.textContent).not.toMatch(/apply|create|send|import/i);
    fireEvent.change(screen.getByTestId("select-review-match"), { target: { value: "ambiguous" } });
    expect(within(document.body).queryByTestId("row-review-m")).toBeNull();
    screen.getByTestId("row-review-a");
    expect(h.mutate).not.toHaveBeenCalled();
  });
  it("conflict compares all fields: same priority/role but different follow-up", () => {
    const r = row("f", "matched", [contact(7, { ...strat, followUpPlan: "Email later" })]);
    h.review.mockReturnValue({ data: { ...review, rows: [r] }, isLoading: false, isError: false, refetch: vi.fn() });
    wrap(<StrategyImportReview />);
    expect(screen.getByTestId("row-review-f").textContent).toContain("no confirmed source email");
    fireEvent.click(screen.getByTestId("button-toggle-review-f"));
    expect(screen.getByTestId("text-conflict-f-7").textContent).toContain("followUpPlan");
    expect(screen.getByTestId("details-candidate-strategy-f-7").textContent).toContain("Email later");
  });
  it("identical saved strategy shows no conflict", () => {
    h.review.mockReturnValue({ data: { ...review, rows: [row("s", "matched", [contact(8, { ...strat })])] }, isLoading: false, isError: false, refetch: vi.fn() });
    wrap(<StrategyImportReview />);
    fireEvent.click(screen.getByTestId("button-toggle-review-s"));
    expect(screen.queryByTestId("text-conflict-s-8")).toBeNull();
  });
  it("401 error with retry", () => {
    const refetch = vi.fn();
    h.review.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: { status: 401 }, refetch });
    wrap(<StrategyImportReview />);
    expect(screen.getByTestId("error-review").textContent).toContain("not authorized");
    fireEvent.click(screen.getByTestId("button-retry-review"));
    expect(refetch).toHaveBeenCalled();
  });
});
