import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/layout/AppLayout", () => ({ AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/MoodBoardDialog", () => ({ MoodBoardDialog: () => null }));
vi.mock("wouter", async (orig) => ({ ...(await orig<typeof import("wouter")>()), useSearch: () => "", Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));

import PipelinePage from "@/pages/app/Pipeline";
import MorningBriefPage from "@/pages/app/MorningBrief";
import { setSession } from "@/lib/auth";

const jwt = (id: string) => `h.${btoa(JSON.stringify({ email: "a@x.com", source: "clerk", clerkUserId: id }))}.s`;
const row = (name: string, contactId: number) => ({ id: contactId, contactId, stage: "new", contactName: name, sequenceId: null, lastActivityAt: new Date().toISOString() });
let pending: Array<() => void> = [];

beforeEach(() => {
  localStorage.setItem("kojie_ts_token", jwt("user_1")); localStorage.setItem("kojie_ts_email", "a@x.com");
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    const actor = localStorage.getItem("kojie_ts_token")!.includes(btoa(JSON.stringify({ email: "a@x.com", source: "clerk", clerkUserId: "user_2" }))) ? 2 : 1;
    const respond = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => body });
    if (url.includes("/pipeline")) return respond([row(actor === 1 ? "Old Owner Candidate" : "New Owner Candidate", actor)]);
    if (url.includes("/contacts")) return respond([]);
    if (url.includes("scheduler-runs")) return respond({ runs: [] });
    if (url.includes("scout-priorities")) return respond({ scouts: [], coverage: { scouts: 0, findings: 0, priorities: 0 }, truncated: false, evidenceHash: "x", sourceBasis: [] });
    if (url.includes("schedule")) return respond({ schedule: { owner_email: "a", enabled: false, local_time: "08:00", time_zone: "UTC" }, latest: null });
    if (url.includes("daily-brief")) return respond({ businessDate: "2025-01-01", generatedAt: "2025-01-01T00:00:00Z", counts: { tracked: 0, overdue: 0, replies: 0, drafts: 0 }, proposals: [], proposalsLimited: false, truncated: false });
    if (url.includes("timeline")) return respond({ events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: false });
    void init; return respond({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); pending = []; });
const wrap = (ui: React.ReactNode) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;

describe("same-route actor switch", () => {
  it("Pipeline: old table and plan dialog vanish immediately; new actor data appears", async () => {
    render(wrap(<PipelinePage />));
    await screen.findByText("Old Owner Candidate");
    fireEvent.click(screen.getByTestId("button-plan-1"));
    expect(await screen.findByRole("dialog", { name: /Forward plan for Old Owner Candidate/ })).toBeTruthy();
    act(() => { setSession({ token: jwt("user_2"), email: "a@x.com", isAdmin: false }); });
    expect(screen.queryByText("Old Owner Candidate")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    await screen.findByText("New Owner Candidate");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("Morning Brief: old table cleared on switch", async () => {
    render(wrap(<MorningBriefPage />));
    await screen.findByText("Old Owner Candidate");
    act(() => { setSession({ token: jwt("user_2"), email: "a@x.com", isAdmin: false }); });
    expect(screen.queryByText("Old Owner Candidate")).toBeNull();
    await waitFor(() => expect(screen.getByText("New Owner Candidate")).toBeTruthy());
  });
});
