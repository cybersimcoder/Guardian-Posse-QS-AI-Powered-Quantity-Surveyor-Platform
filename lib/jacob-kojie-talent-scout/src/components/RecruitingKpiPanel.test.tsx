import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ owner: "owner-a", fetcher: vi.fn() }));
vi.mock("@/lib/recruitingKpis", () => ({ fetchRecruitingKpis: state.fetcher }));
vi.mock("@/lib/recruiting-forward-plan", () => ({ ownerKey: () => state.owner }));
vi.mock("@/lib/auth", () => ({ useSession: () => ({}) }));
import { RecruitingKpiPanel } from "./RecruitingKpiPanel";

const snapshot = {
  capturedAt: "2026-10-05T12:00:00Z", since: "2026-09-05T12:00:00Z", days: 30,
  personnelTotal: 10, personnelAdditions: 3, positionsIdentified: 2, positionsPosted: 1,
  wins: 2, losses: 6, winPercent: 25, sourceState: "available", sourcesTruncated: false,
  sources: [{ source: "Test board", people: 4, wins: 1, closed: 2, score: 50 }],
};
afterEach(cleanup);
beforeEach(() => { state.owner = "owner-a"; state.fetcher.mockReset(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const ui = () => <QueryClientProvider client={client}><RecruitingKpiPanel /></QueryClientProvider>;
  return { ...render(ui()), ui, client };
}
describe("Recruiting KPI panel", () => {
  it("shows measured source rates, denominators, missing evidence and window controls", async () => {
    state.fetcher.mockResolvedValue(snapshot);
    mount();
    expect(await screen.findByText("Test board")).toBeTruthy();
    expect(screen.getByText("40.0%")).toBeTruthy();
    expect(screen.getByText("50.0%")).toBeTruthy();
    expect(screen.getByText(/2 \/ 25.0%/)).toBeTruthy();
    expect(screen.getByText(/cost & value needed/)).toBeTruthy();
    expect(screen.getAllByText(/not separately recorded/)).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("KPI activity window"), { target: { value: "7" } });
    await waitFor(() => expect(state.fetcher).toHaveBeenCalledWith(7, expect.any(AbortSignal)));
  });
  it("does not fabricate zero counts when reads fail", async () => {
    state.fetcher.mockRejectedValue(new Error("Read denied"));
    mount();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Test board")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Counts are unavailable, not zero");
  });
  it("hides the previous owner's records immediately on an identity switch", async () => {
    state.fetcher.mockResolvedValueOnce(snapshot).mockImplementation(() => new Promise(() => {}));
    const view = mount();
    await screen.findByText("Test board");
    state.owner = "owner-b";
    view.rerender(view.ui());
    expect(screen.queryByText("Test board")).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
  });
  it("marks retained results historical after a refresh failure", async () => {
    state.fetcher.mockResolvedValueOnce(snapshot).mockRejectedValue(new Error("Source down"));
    mount();
    await screen.findByText("Test board");
    fireEvent.click(screen.getByRole("button", { name: "Refresh KPIs" }));
    expect((await screen.findByRole("alert")).textContent).toContain("historical, not current");
  });
});
