import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  list: vi.fn(), preview: vi.fn(), generate: vi.fn(), review: vi.fn(), resolve: vi.fn(), handoff: vi.fn(), navigate: vi.fn(),
  ctx: { contactId: 1 as number | null, dealId: null as number | null },
  search: "", auth: { status: "ready", subject: "u1", token: "t", error: null, retryAt: null } as any,
}));
vi.mock("wouter", () => ({ useSearch: () => h.search, useLocation: () => ["/sales-ai", h.navigate] }));
vi.mock("@/lib/gp-auth", () => ({ useGpAuthState: () => h.auth }));
vi.mock("@/components/ContactJourney", () => ({
  useJourneyContext: () => ({ ...h.ctx, setCtx: vi.fn() }),
  useJourneyContacts: () => ({ data: [{ id: 1, firstName: "Ada", lastName: "B" }, { id: 2, firstName: "Cy", lastName: "D" }], isLoading: false, isError: false }),
  useContactDeals: () => ({ data: [], isLoading: false, isError: false }),
  authScope: (a: any) => `clerk:${a.subject}`,
}));
vi.mock("@workspace/api-client-react", () => ({
  useListCrmSalesAiRuns: (p: any, o: any) => h.list(p, o),
  getListCrmSalesAiRunsQueryKey: (p: any) => ["/api/crm/sales-ai/runs", p],
  usePreviewCrmSalesAiRun: () => ({ mutateAsync: h.preview, isPending: false }),
  useGenerateCrmSalesAiRun: () => ({ mutateAsync: h.generate, isPending: false }),
  useReviewCrmSalesAiRun: () => ({ mutateAsync: h.review, isPending: false }),
  useResolveCrmSalesAiRun: () => ({ mutateAsync: h.resolve, isPending: false }),
  getCrmSalesAiHandoff: (...args: any[]) => h.handoff(...args),
}));
vi.mock("@/lib/journey", () => ({ relationshipError: () => null }));

import GovernedSalesAi, { parseOutput } from "./GovernedSalesAi";

const HA = "a".repeat(64), HB = "b".repeat(64);
const mk = (o: any = {}) => ({ id: 7, contactId: 1, dealId: null, status: "preview", sourceJson: '{"c":1}', requestJson: '{"messages":["exact"]}', inputHash: HA, outputJson: null, outputHash: null, model: "gpt-x", provider: "openai", createdAt: new Date().toISOString(), approvedAt: null, approvedBy: null, completedAt: null, reviewedAt: null, reviewedBy: null, checksumValid: true, error: null, ...o });
const hist = (data: any[]) => h.list.mockReturnValue({ data, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() });
const ui = () => render(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.clearAllMocks(); h.search = ""; h.ctx = { contactId: 1, dealId: null }; h.auth = { status: "ready", subject: "u1", token: "t" };
  h.navigate.mockImplementation((u: string) => { h.search = u.split("?")[1] ?? ""; });
});

describe("GovernedSalesAi", () => {
  it("requires acknowledgement and a stale attempt before closing without generation", async () => {
    h.search = "aiRun=7";
    hist([mk({ status: "running", approvedAt: new Date().toISOString() })]);
    const view = ui();
    expect(screen.getByTestId("button-ai-resolve")).toBeDisabled();
    hist([mk({ status: "running", approvedAt: new Date(Date.now() - 180000).toISOString() })]);
    view.rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    expect(screen.getByTestId("button-ai-resolve")).toBeDisabled();
    fireEvent.click(screen.getByTestId("checkbox-ai-acknowledge-interruption"));
    h.resolve.mockResolvedValueOnce(mk({ status: "interrupted", error: "Provider outcome and charges remain unknown." }));
    fireEvent.click(screen.getByTestId("button-ai-resolve"));
    await flush();
    expect(h.resolve).toHaveBeenCalledWith({ id: 7, data: { inputHash: HA, attestOutcomeUnknown: true } });
    expect(screen.getByTestId("status-ai-interrupted")).toHaveTextContent("unknown");
    expect(h.generate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("button-ai-generate")).toBeNull();
  });

  it("allows a late completion to replace the locally interrupted view", async () => {
    h.search = "aiRun=7";
    hist([mk({ status: "running", approvedAt: new Date(Date.now() - 180000).toISOString() })]);
    h.resolve.mockResolvedValueOnce(mk({ status: "interrupted" }));
    const view = ui();
    fireEvent.click(screen.getByTestId("checkbox-ai-acknowledge-interruption"));
    fireEvent.click(screen.getByTestId("button-ai-resolve"));
    await flush();
    hist([mk({ status: "completed", outputJson: '{"summary":"Late retained result"}', outputHash: HB })]);
    view.rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    expect(screen.getByTestId("text-ai-output-parsed")).toHaveTextContent("Late retained result");
    expect(screen.queryByTestId("status-ai-interrupted")).toBeNull();
  });
  it("holds without auth and never queries or mutates on render", () => {
    h.auth = { status: "loading", subject: null }; hist([]);
    ui();
    expect(screen.getByTestId("status-ai-hold")).toBeInTheDocument();
    expect(h.list.mock.calls[0][1].query.enabled).toBe(false);
    expect(h.preview).not.toHaveBeenCalled(); expect(h.generate).not.toHaveBeenCalled();
  });

  it("preview before consent: shows exact request, checkboxes unchecked, generate disabled", async () => {
    hist([]); h.preview.mockResolvedValue(mk());
    const { rerender } = ui();
    fireEvent.click(screen.getByTestId("button-ai-preview"));
    await flush();
    expect(h.preview).toHaveBeenCalledWith({ data: { contactId: 1 } });
    rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    expect(screen.getByTestId("text-ai-request-json").textContent).toContain("exact");
    expect((screen.getByTestId("checkbox-ai-approve-external") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("button-ai-generate") as HTMLButtonElement).disabled).toBe(true);
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("exact approval sends hash + both attestations only after both boxes", async () => {
    h.search = "aiRun=7"; hist([mk()]); h.generate.mockResolvedValue(mk({ status: "completed", outputJson: '{"summary":"S","questions":["Q1"]}', outputHash: HB }));
    ui();
    fireEvent.click(screen.getByTestId("checkbox-ai-approve-external"));
    expect((screen.getByTestId("button-ai-generate") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-ai-no-restricted"));
    fireEvent.click(screen.getByTestId("button-ai-generate"));
    await flush();
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(h.generate).toHaveBeenCalledWith({ id: 7, data: { inputHash: HA, approveExternalProcessing: true, confirmNoRestrictedData: true } });
    expect(screen.getByTestId("text-ai-output-parsed").textContent).toContain("Q1");
  });

  it("human review requires separate attestation and exact output hash", async () => {
    h.search = "aiRun=7"; hist([mk({ status: "completed", outputJson: "not json", outputHash: HB })]);
    h.review.mockResolvedValue(mk({ status: "completed", outputJson: "not json", outputHash: HB, reviewedAt: new Date().toISOString(), reviewedBy: "u1" }));
    ui();
    expect((screen.getByTestId("button-ai-review") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-ai-attest-review"));
    fireEvent.click(screen.getByTestId("button-ai-review"));
    await flush();
    expect(h.review).toHaveBeenCalledWith({ id: 7, data: { outputHash: HB, attestReviewed: true } });
    expect(screen.getByTestId("badge-ai-reviewed").textContent).toContain("NOT COMPLIANCE APPROVED");
  });

  it("409 stale shows new-preview guidance without retry", async () => {
    h.search = "aiRun=7"; hist([mk()]); h.generate.mockRejectedValue(Object.assign(new Error("stale"), { status: 409 }));
    ui();
    fireEvent.click(screen.getByTestId("checkbox-ai-approve-external"));
    fireEvent.click(screen.getByTestId("checkbox-ai-no-restricted"));
    fireEvent.click(screen.getByTestId("button-ai-generate"));
    await flush();
    expect(screen.getByTestId("status-ai-error").textContent).toMatch(/new preview/i);
    expect(h.generate).toHaveBeenCalledTimes(1);
  });

  it("expired preview blocks generation; failed run shows error", () => {
    h.search = "aiRun=7"; hist([mk({ createdAt: new Date(Date.now() - 11 * 60_000).toISOString() })]);
    const { unmount } = ui();
    expect(screen.getByTestId("status-ai-expired")).toBeInTheDocument();
    unmount();
    hist([mk({ status: "failed", error: "provider timeout" })]);
    ui();
    expect(screen.getByTestId("status-ai-failed").textContent).toContain("provider timeout");
  });

  it("ignores late results after contact switch", async () => {
    hist([]);
    let resolve!: (v: any) => void;
    h.preview.mockReturnValue(new Promise(r => { resolve = r; }));
    const { rerender } = ui();
    fireEvent.click(screen.getByTestId("button-ai-preview"));
    h.ctx = { contactId: 2, dealId: null };
    rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    await act(async () => { resolve(mk()); await Promise.resolve(); });
    expect(h.navigate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("text-ai-request-json")).toBeNull();
  });

  it("restores a selected run from history with checksum mismatch and no auto-execution", () => {
    h.search = "aiRun=9";
    hist([mk({ id: 9, status: "completed", outputJson: '{"summary":"Kept"}', outputHash: HB, checksumValid: false, approvedBy: "u1", approvedAt: new Date().toISOString() })]);
    ui();
    expect(screen.getByTestId("badge-ai-checksum-mismatch")).toBeInTheDocument();
    expect(screen.getByTestId("text-ai-output-json").textContent).toContain("Kept");
    expect(screen.queryByTestId("button-ai-review")).toBeNull();
    expect(h.generate).not.toHaveBeenCalled(); expect(h.review).not.toHaveBeenCalled();
  });

  it("running history polls reads only", () => {
    h.search = "aiRun=7"; hist([mk({ status: "running" })]);
    ui();
    expect(screen.getByTestId("status-ai-running")).toBeInTheDocument();
    const ri = h.list.mock.calls[0][1].query.refetchInterval;
    expect(ri({ state: { data: [mk({ status: "running" })] } })).toBe(5000);
    expect(h.generate).not.toHaveBeenCalled();
  });
  it("lets refreshed server history advance a local preview after a lost generation response", async () => {
    hist([]);
    h.preview.mockResolvedValue(mk());
    const view = ui();
    fireEvent.click(screen.getByTestId("button-ai-preview"));
    await flush();
    expect(screen.getByTestId("status-ai-run").textContent).toBe("preview");
    hist([mk({ status: "running" })]);
    view.rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    expect(screen.getByTestId("status-ai-running")).toBeInTheDocument();
    expect(screen.queryByTestId("button-ai-generate")).toBeNull();
    expect(h.generate).not.toHaveBeenCalled();
  });
  it("blocks corrupted previews and displays the full returned email and limitations as a draft", () => {
    h.search = "aiRun=7";
    hist([mk({ checksumValid: false })]);
    const view = ui();
    fireEvent.click(screen.getByTestId("checkbox-ai-approve-external"));
    fireEvent.click(screen.getByTestId("checkbox-ai-no-restricted"));
    expect((screen.getByTestId("button-ai-generate") as HTMLButtonElement).disabled).toBe(true);
    hist([mk({ status: "completed", outputHash: HB, outputJson: JSON.stringify({
      summary: "Recorded facts.", draftEmail: "A real generated draft, not sent.",
      limitations: ["Customer need is unverified."],
    }) })]);
    view.rerender(<QueryClientProvider client={new QueryClient()}><GovernedSalesAi /></QueryClientProvider>);
    expect(screen.getByTestId("text-ai-draft-email").textContent).toContain("not sent");
    expect(screen.getByTestId("text-ai-output-parsed").textContent).toContain("Customer need is unverified");
  });

  it("parseOutput is defensive", () => {
    expect(parseOutput("{bad")).toBeNull();
    expect(parseOutput("[1]")).toBeNull();
    expect(parseOutput('{"talkingPoints":["a",{"x":1}]}')!.lists[0].items).toEqual(["a", '{"x":1}']);
  });
});
