import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ apply: vi.fn(), review: vi.fn(), list: vi.fn(), anchors: vi.fn(), preview: vi.fn(), create: vi.fn(), update: vi.fn(), contacts: vi.fn() }));
vi.mock("wouter", () => ({
  Link: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a>,
  useSearchParams: () => [new URLSearchParams((globalThis as any).__qs ?? ""), vi.fn()],
}));
vi.mock("@workspace/api-client-react", () => ({
  useGetCrmStrategyImportReview: () => h.review(),
  getGetCrmStrategyImportReviewQueryKey: () => ["/api/crm/strategy-import-review/x"],
  useApplyCrmLeadStrategy: () => ({ mutate: h.apply, isPending: false }),
  useListCrmFollowUps: (p: any) => h.list(p),
  getListCrmFollowUpsQueryKey: (p: any) => ["/api/crm/follow-ups", p],
  useListCrmFollowUpAnchors: () => h.anchors(),
  getListCrmFollowUpAnchorsQueryKey: (p: any) => ["/api/crm/follow-ups/anchors", p],
  usePreviewCrmFollowUp: () => ({ mutate: h.preview, isPending: false }),
  useCreateCrmFollowUp: () => ({ mutate: h.create, isPending: false }),
  useUpdateCrmFollowUp: () => ({ mutate: h.update, isPending: false }),
  useListCrmContacts: () => h.contacts(),
  getListCrmContactsQueryKey: (p: any) => ["/api/crm/contacts", p],
}));

import StrategyImportReview from "@/pages/StrategyImportReview";
import FollowUps from "@/pages/FollowUps";

const strat = { priority: "A", priorityRationale: "r", relationshipType: "buyer", engagementStrategy: "e", followUpPlan: "Call in a week", companyCoordinationNotes: "", verificationFlags: [], source: "eteba" };
const contact = (id: number, extra: any = {}) => ({ id, firstName: "F" + id, lastName: "L", stage: "qualified", omegaScore: 0, tags: [], createdAt: "", updatedAt: "", email: `c${id}@x.io`, company: "Co", strategyVersion: `v${id}`, leadStrategy: null, ...extra });
const row = (id: string, extra: any = {}) => ({ id, rank: 1, name: "Ada Byron", company: "Co", title: "CTO", email: "ada@co.io", disposition: "included", exclusionReason: "", proposedStrategy: strat, matchStatus: "ambiguous", candidates: [contact(1), contact(2)], proposalVersion: "pv1", appliedContactId: null, ...extra });
const review = (rows: any[]) => ({ data: { sourceId: "s", sourceName: "S", sourceSha256: "sha", preparedAt: "2024-01-01T00:00:00Z", mode: "review_only", summary: { total: 1, A: 1, B: 0, C: 0, excluded: 0, matched: 0, suggested: 0, ambiguous: 1, unmatched: 0 }, rows, contacts: [contact(1), contact(2), contact(3)] }, isLoading: false, isError: false, refetch: vi.fn() });
const wrap = (n: any) => { const qc = new QueryClient(); const inv = vi.spyOn(qc, "invalidateQueries"); render(<QueryClientProvider client={qc}>{n}</QueryClientProvider>); return inv; };
beforeEach(() => { vi.clearAllMocks(); (globalThis as any).__qs = ""; });

function openApproval(id = "a") {
  fireEvent.click(screen.getByTestId(`button-toggle-review-${id}`));
  fireEvent.click(screen.getByTestId(`button-open-approval-${id}`));
}

describe("strategy approval", () => {
  it("loading never writes; nothing preselected; requires identity + fields + confirmation", () => {
    h.review.mockReturnValue(review([row("a")]));
    wrap(<StrategyImportReview />);
    expect(h.apply).not.toHaveBeenCalled();
    openApproval();
    const btn = screen.getByTestId("button-apply-a") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("radio-existing-a"));
    expect((screen.getByTestId("select-apply-contact-a") as HTMLSelectElement).value).toBe("");
    fireEvent.change(screen.getByTestId("select-apply-contact-a"), { target: { value: "2" } });
    screen.getByTestId("warn-ambiguous-a");
    for (const f of ["priority", "followUpPlan", "source"]) expect((screen.getByTestId(`checkbox-field-${f}-a`) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId("checkbox-field-followUpPlan-a"));
    expect(btn.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    const body = h.apply.mock.calls[0][0].data;
    expect(body).toMatchObject({ entryId: "a", sourceSha256: "sha", proposalVersion: "pv1", identityConfirmed: true, fields: ["followUpPlan"], contactId: 2, expectedContactVersion: "v2" });
    expect(body).not.toHaveProperty("newContact");
    expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("uncertain failure retries identical key/body; form change mints new key; 409 shows conflict", () => {
    h.review.mockReturnValue(review([row("a")]));
    h.apply.mockImplementationOnce((_v, o) => o.onError(new Error("network")))
      .mockImplementationOnce((_v, o) => o.onError({ status: 503 }))
      .mockImplementationOnce((_v, o) => o.onError({ status: 409, data: { error: "stale contact" } }));
    wrap(<StrategyImportReview />);
    openApproval();
    fireEvent.click(screen.getByTestId("radio-new-a"));
    fireEvent.change(screen.getByTestId("input-new-email-a"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("checkbox-field-priority-a"));
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    fireEvent.click(screen.getByTestId("button-retry-apply-a"));
    const [b1, b2] = h.apply.mock.calls.map(c => c[0].data);
    expect(b2).toBe(b1);
    expect(b1.newContact).toEqual({ firstName: "Ada", lastName: "Byron", email: null, company: "Co", title: "CTO" });
    expect(b1).not.toHaveProperty("contactId");
    fireEvent.click(screen.getByTestId("checkbox-field-source-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    const b3 = h.apply.mock.calls[2][0].data;
    expect(b3.idempotencyKey).not.toBe(b1.idempotencyKey);
    expect(screen.getByTestId("error-apply-a").textContent).toContain("stale contact");
    screen.getByTestId("button-reload-review-a");
  });

  it("success invalidates review, contacts and journey caches; replay shown", () => {
    h.review.mockReturnValue(review([row("a")]));
    h.apply.mockImplementation((_v, o) => o.onSuccess({ applicationId: "x", contact: contact(1), fields: ["priority"], createdContact: false, replayed: true }));
    const inv = wrap(<StrategyImportReview />);
    openApproval();
    fireEvent.click(screen.getByTestId("radio-existing-a"));
    fireEvent.change(screen.getByTestId("select-apply-contact-a"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("checkbox-field-priority-a"));
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    expect(screen.getByTestId("result-apply-a").textContent).toContain("replayed");
    const pred = (inv.mock.calls[0][0] as any).predicate;
    for (const k of ["/api/crm/contacts", "/api/crm/contacts/1", "/api/crm/strategy-import-review/x", "/api/crm/meetings"]) expect(pred({ queryKey: [k] })).toBe(true);
  });

  it("excluded and already-applied rows cannot be approved", () => {
    h.review.mockReturnValue(review([row("x", { disposition: "excluded", exclusionReason: "No fit" }), row("d", { appliedContactId: 3 })]));
    wrap(<StrategyImportReview />);
    fireEvent.click(screen.getByTestId("button-toggle-review-x"));
    screen.getByTestId("text-apply-blocked-x");
    expect(screen.queryByTestId("button-open-approval-x")).toBeNull();
    screen.getByTestId("status-applied-d");
    fireEvent.click(screen.getByTestId("button-toggle-review-d"));
    expect(screen.getByTestId("link-applied-d").getAttribute("href")).toBe("/contacts/3");
    expect(screen.queryByTestId("button-open-approval-d")).toBeNull();
  });
});

const plan = { contactId: 1, title: "Follow up", notes: "", anchorType: "activity", anchorId: 7, anchorAt: "2024-03-01T15:00:00.000Z", confirmed: true, delayBusinessDays: 3, timezone: "America/New_York", localTime: "09:00", companyHold: null };
const fu = (id: number, effectiveStatus: string, extra: any = {}) => ({ id, contactId: 1, plan, dueAt: "2024-03-06T14:00:00.000Z", holdUntil: null, replyAt: null, replyNote: null, status: "open", createdAt: "", updatedAt: "", version: `ver${id}`, effectiveStatus, ...extra });
function queue(list: any[]) {
  h.list.mockReturnValue({ data: list, isLoading: false, isError: false, refetch: vi.fn(), isFetching: false });
  h.contacts.mockReturnValue({ data: [contact(1, { leadStrategy: strat }), contact(2)] });
  h.anchors.mockReturnValue({ data: [{ id: 7, type: "activity", label: "Email: intro", recordedAt: "2024-03-01T15:00:00.000Z" }], isLoading: false, isError: false });
}
function fillActivity(t: string) {
  fireEvent.click(screen.getByTestId(`${t}-radio-anchor-activity`));
  fireEvent.change(screen.getByTestId(`${t}-select-anchor`), { target: { value: "7" } });
  fireEvent.click(screen.getByTestId(`${t}-checkbox-occurred`));
}

describe("concurrency baselines", () => {
  function rr(qc: QueryClient, n: any, rerender?: any) { const el = <QueryClientProvider client={qc}>{n}</QueryClientProvider>; return rerender ? rerender(el) : render(el); }
  it("contact version change after selection blocks apply until explicit reload + reconfirm; body uses frozen-then-reloaded version", () => {
    const qc = new QueryClient();
    h.review.mockReturnValue(review([row("a")]));
    const { rerender } = rr(qc, <StrategyImportReview />);
    openApproval();
    fireEvent.click(screen.getByTestId("radio-existing-a"));
    fireEvent.change(screen.getByTestId("select-apply-contact-a"), { target: { value: "2" } });
    fireEvent.click(screen.getByTestId("checkbox-field-priority-a"));
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    const r = review([row("a")]); r.data.contacts = [contact(1), contact(2, { strategyVersion: "v2b" }), contact(3)];
    h.review.mockReturnValue(r);
    rr(qc, <StrategyImportReview />, rerender);
    screen.getByTestId("warn-drift-a");
    expect((screen.getByTestId("button-apply-a") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-reload-baseline-a"));
    expect((screen.getByTestId("checkbox-identity-a") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    expect(h.apply.mock.calls[0][0].data).toMatchObject({ contactId: 2, expectedContactVersion: "v2b" });
  });
  it("source/proposal change blocks apply; in-flight uncertain retry keeps exact original body", () => {
    const qc = new QueryClient();
    h.review.mockReturnValue(review([row("a")]));
    h.apply.mockImplementation((_v, o) => o.onError({ status: 503 }));
    const { rerender } = rr(qc, <StrategyImportReview />);
    openApproval();
    fireEvent.click(screen.getByTestId("radio-existing-a"));
    fireEvent.change(screen.getByTestId("select-apply-contact-a"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("checkbox-field-followUpPlan-a"));
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    const r = review([row("a", { proposalVersion: "pv2", proposedStrategy: { ...strat, followUpPlan: "New plan" } })]); r.data.sourceSha256 = "sha2";
    h.review.mockReturnValue(r);
    rr(qc, <StrategyImportReview />, rerender);
    screen.getByTestId("warn-drift-a");
    expect((screen.getByTestId("button-apply-a") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-retry-apply-a"));
    const [b1, b2] = h.apply.mock.calls.map(c => c[0].data);
    expect(b2).toBe(b1);
    expect(b1).toMatchObject({ sourceSha256: "sha", proposalVersion: "pv1" });
    fireEvent.click(screen.getByTestId("button-reload-baseline-a"));
    expect(screen.getByTestId("form-approve-a").textContent).toContain("New plan");
    fireEvent.click(screen.getByTestId("checkbox-identity-a"));
    fireEvent.click(screen.getByTestId("button-apply-a"));
    const b3 = h.apply.mock.calls[2][0].data;
    expect(b3).toMatchObject({ sourceSha256: "sha2", proposalVersion: "pv2" });
    expect(b3.idempotencyKey).not.toBe(b1.idempotencyKey);
  });
  it("reminder panels keep captured version after a queue poll and warn", () => {
    const qc = new QueryClient();
    queue([fu(2, "held_company"), fu(3, "due")]);
    h.update.mockImplementation(() => {});
    const { rerender } = rr(qc, <FollowUps />);
    fireEvent.click(screen.getByTestId("button-open-cancel-3"));
    fireEvent.click(screen.getByTestId("button-open-release-2"));
    queue([fu(2, "held_company", { version: "ver2b" }), fu(3, "due", { version: "ver3b" })]);
    rr(qc, <FollowUps />, rerender);
    screen.getByTestId("warn-stale-3");
    screen.getByTestId("warn-stale-2");
    fireEvent.click(screen.getByTestId("button-confirm-cancel-3"));
    expect(h.update.mock.calls[0][0]).toEqual({ id: 3, data: { action: "cancel", expectedVersion: "ver3" } });
    fireEvent.change(screen.getByTestId("input-reply-at-2"), { target: { value: "2024-03-05T10:00" } });
    fireEvent.change(screen.getByTestId("input-reply-note-2"), { target: { value: "ok" } });
    fireEvent.click(screen.getByTestId("checkbox-reply-confirmed-2"));
    fireEvent.click(screen.getByTestId("button-release-2"));
    expect(h.update.mock.calls[1][0].data.expectedVersion).toBe("ver2");
    fireEvent.click(screen.getByTestId("button-complete-3"));
    expect(h.update.mock.calls[2][0].data.expectedVersion).toBe("ver3b");
    fireEvent.click(screen.getByTestId("button-review-latest-2"));
    expect(screen.queryByTestId("warn-stale-2")).toBeNull();
  });
});

describe("follow-ups", () => {
  it("anchor list error offers retry", () => {
    queue([]);
    const refetch = vi.fn();
    h.anchors.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    (globalThis as any).__qs = "contactId=1";
    wrap(<FollowUps />);
    fireEvent.click(screen.getByTestId("button-new-followup"));
    fireEvent.click(screen.getByTestId("create-radio-anchor-activity"));
    fireEvent.click(screen.getByText("Retry"));
    expect(refetch).toHaveBeenCalled();
  });
  it("company hold requires lead, past outreach and explicit confirmation", () => {
    queue([]);
    (globalThis as any).__qs = "contactId=1";
    h.preview.mockImplementation((v, o) => o.onSuccess({ plan: v.data, dueAt: "2024-03-06T14:00:00.000Z", holdUntil: "2024-03-15T14:00:00.000Z", sourceVersion: "s", calendar: "weekdays_only", previewVersion: "pv" }));
    wrap(<FollowUps />);
    fireEvent.click(screen.getByTestId("button-new-followup"));
    fillActivity("create");
    fireEvent.click(screen.getByTestId("create-checkbox-hold"));
    const prev = screen.getByTestId("create-button-preview") as HTMLButtonElement;
    fireEvent.change(screen.getByTestId("create-select-lead"), { target: { value: "2" } });
    fireEvent.change(screen.getByTestId("create-input-lead-at"), { target: { value: "2024-02-20T10:00" } });
    expect(prev.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("create-checkbox-hold-confirm"));
    fireEvent.click(prev);
    expect(h.preview.mock.calls[0][0].data.companyHold).toMatchObject({ leadContactId: 2, confirmed: true });
    expect(screen.getByTestId("create-preview").textContent).toContain("Held until");
  });

  it("create: guidance only, preview required, edit invalidates preview, same key on uncertain retry", () => {
    queue([]);
    (globalThis as any).__qs = "contactId=1";
    h.preview.mockImplementation((v, o) => o.onSuccess({ plan: v.data, dueAt: "2024-03-06T14:00:00.000Z", holdUntil: null, sourceVersion: "s", calendar: "weekdays_only", previewVersion: "pv" }));
    h.create.mockImplementationOnce((_v, o) => o.onError({ status: 502 }));
    wrap(<FollowUps />);
    expect(h.list).toHaveBeenCalledWith({ contactId: 1 });
    screen.getByTestId("text-followups-empty");
    fireEvent.click(screen.getByTestId("button-new-followup"));
    expect(screen.getByTestId("create-guidance").textContent).toContain("Call in a week");
    expect(screen.getByTestId("create-calendar-note").textContent).toMatch(/Monday to Friday.*No holiday.*DST/);
    expect((screen.getByTestId("create-button-preview") as HTMLButtonElement).disabled).toBe(true);
    fillActivity("create");
    fireEvent.click(screen.getByTestId("create-button-preview"));
    screen.getByTestId("create-preview");
    fireEvent.change(screen.getByTestId("create-input-delay"), { target: { value: "5" } });
    expect(screen.queryByTestId("create-preview")).toBeNull();
    expect((screen.getByTestId("create-button-save") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("create-button-preview"));
    fireEvent.click(screen.getByTestId("create-button-save"));
    fireEvent.click(screen.getByTestId("button-retry-create"));
    const [b1, b2] = h.create.mock.calls.map(c => c[0].data);
    expect(b2).toBe(b1);
    expect(b1).toMatchObject({ contactId: 1, anchorType: "activity", anchorId: 7, confirmed: true, delayBusinessDays: 5, previewVersion: "pv", companyHold: null });
    expect(b1.anchorAt).toBe("2024-03-01T15:00:00.000Z");
  });

  it("blocked and held cannot complete; release needs attestation; cancel confirms; terminal in history", () => {
    queue([fu(1, "blocked_source_changed"), fu(2, "held_company", { holdUntil: "2024-03-15T14:00:00.000Z" }), fu(3, "due"), fu(4, "completed")]);
    h.update.mockImplementation((_v, o) => o.onSuccess({}));
    wrap(<FollowUps />);
    screen.getByTestId("text-blocked-1");
    expect((screen.getByTestId("button-complete-1") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("button-complete-2") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("button-complete-4")).toBeNull();
    fireEvent.click(screen.getByTestId("button-open-release-2"));
    const rel = screen.getByTestId("button-release-2") as HTMLButtonElement;
    fireEvent.change(screen.getByTestId("input-reply-at-2"), { target: { value: "2024-03-05T10:00" } });
    fireEvent.change(screen.getByTestId("input-reply-note-2"), { target: { value: "They replied" } });
    expect(rel.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-reply-confirmed-2"));
    fireEvent.click(rel);
    expect(h.update.mock.calls[0][0]).toMatchObject({ id: 2, data: { action: "release_hold", expectedVersion: "ver2", replyNote: "They replied", replyConfirmed: true } });
    fireEvent.click(screen.getByTestId("button-open-cancel-3"));
    fireEvent.click(screen.getByTestId("button-confirm-cancel-3"));
    expect(h.update.mock.calls[1][0]).toEqual({ id: 3, data: { action: "cancel", expectedVersion: "ver3" } });
    fireEvent.click(screen.getByTestId("button-complete-3"));
    expect(h.update.mock.calls[2][0]).toEqual({ id: 3, data: { action: "complete", expectedVersion: "ver3" } });
  });

  it("reanchor sends full plan with previewVersion; 409 shown", () => {
    queue([fu(1, "blocked_source_changed")]);
    h.preview.mockImplementation((v, o) => o.onSuccess({ plan: v.data, dueAt: "2024-03-06T14:00:00.000Z", holdUntil: null, sourceVersion: "s", calendar: "weekdays_only", previewVersion: "pv2" }));
    h.update.mockImplementation((_v, o) => o.onError({ status: 409 }));
    wrap(<FollowUps />);
    fireEvent.click(screen.getByTestId("button-open-reanchor-1"));
    expect((screen.getByTestId("reanchor-1-select-contact") as HTMLSelectElement).disabled).toBe(true);
    fillActivity("reanchor-1");
    fireEvent.click(screen.getByTestId("reanchor-1-button-preview"));
    fireEvent.click(screen.getByTestId("reanchor-1-button-save"));
    expect(h.update.mock.calls[0][0]).toMatchObject({ id: 1, data: { action: "reanchor", expectedVersion: "ver1", previewVersion: "pv2", plan: { contactId: 1, anchorId: 7, confirmed: true } } });
    expect(screen.getByTestId("error-followup-1").textContent).toContain("changed elsewhere");
  });

  it("queue error offers retry", () => {
    const refetch = vi.fn();
    h.list.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: { status: 500 }, refetch, isFetching: false });
    h.contacts.mockReturnValue({ data: [] });
    wrap(<FollowUps />);
    fireEvent.click(screen.getByTestId("button-retry-followups"));
    expect(refetch).toHaveBeenCalled();
  });
});
