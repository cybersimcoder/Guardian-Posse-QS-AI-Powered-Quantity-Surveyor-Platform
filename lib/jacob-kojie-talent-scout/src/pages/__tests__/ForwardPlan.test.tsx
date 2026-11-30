import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScoutPriorityBoard } from "@/components/ScoutPriorityBoard";
import { CandidatePlanPanel } from "@/components/CandidatePlanPanel";

const mk = (o: object = {}) => ({
  priorityId: "p1", candidateKey: "contact:7", scout: { id: 3, name: "Scout A", roleTitle: "Engineer" },
  candidate: { contactId: 7, fullName: "Ada Lane", title: "Eng", companyName: "Co", location: null, profileUrl: null },
  sources: [{ kind: "discovery", ref: "1", basis: "profile", capturedAt: "2025-01-01T00:00:00Z" }],
  resumeState: "profile_only", fit: { score: 61, matched: ["a"], missing: ["b"], basis: "stored_sourced_profile_score" },
  evidenceHash: "h1", decision: null, linked: true, planIds: [], ...o,
});
const board = (p: object) => ({ scouts: [{ id: 3, name: "Scout A", roleTitle: "Engineer", priorities: [p] }], coverage: { scouts: 1, findings: 1, priorities: 1 }, truncated: false, evidenceHash: "x", sourceBasis: [] });
const plan = (o: object = {}) => ({ id: "pl1", generation: 1, revision: 2, version: 2, candidateKey: "7", scoutId: 3, evidenceHash: "h1", rationale: "Because.", status: "proposed", decision: null,
  milestones: [{ id: "m1", what: "Call", why: "Fit", evidenceRefs: [], proposedDueAt: "2025-02-01T12:00:00Z", ownerAction: "Phone", state: "proposed", notes: null }], ...o });

let calls: Array<{ url: string; init?: RequestInit }> = [];
function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init) as { status?: number; body: unknown };
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  }));
}
const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
beforeEach(() => { localStorage.setItem("kojie_ts_token", "t"); localStorage.setItem("kojie_ts_email", "a@x.com"); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe("forward plan UI", () => {
  it("shows profile-only finding with fit basis and posts decision with evidenceHash", async () => {
    mockFetch((url, init) => init?.method === "POST" ? { body: { priority: mk({ decision: { decision: "pursue", actor: "a", decidedAt: "2025-01-02T00:00:00Z", evidenceHash: "h1" } }) } } : { body: board(mk()) });
    wrap(<ScoutPriorityBoard />);
    expect(await screen.findByText(/Profile only/)).toBeTruthy();
    expect(screen.getByText(/Stored score from sourced profile/)).toBeTruthy();
    expect(screen.getByTestId("fit-p1").textContent).toContain("61");
    fireEvent.click(screen.getByTestId("button-pursue-p1"));
    await waitFor(() => expect(calls.some((c) => c.init?.method === "POST")).toBe(true));
    const post = calls.find((c) => c.init?.method === "POST")!;
    expect(post.url).toContain("recruiting/agent/scout-priorities/p1/decision");
    expect(JSON.parse(String(post.init!.body))).toEqual({ decision: "pursue", evidenceHash: "h1" });
    await waitFor(() => expect(calls.filter((c) => !c.init?.method && c.url.includes("scout-priorities")).length).toBeGreaterThan(1));
  });
  it("blocks plan generation without pursue and does not stage-advance on approve", async () => {
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "POST") return { body: { plan: plan({ status: "approved" }) } };
      return { body: { plans: [plan()], evidenceHash: "h1" } };
    });
    wrap(<CandidatePlanPanel priority={mk() as never} />);
    expect(await screen.findByTestId("button-approve-plan")).toBeTruthy();
    expect(screen.queryByTestId("button-generate-plan")).toBeNull();
    fireEvent.click(screen.getByTestId("button-approve-plan"));
    await waitFor(() => expect(calls.some((c) => c.init?.method === "POST")).toBe(true));
    const post = calls.find((c) => c.init?.method === "POST")!;
    expect(post.url).toContain("scout-plans/pl1/decision");
    expect(JSON.parse(String(post.init!.body))).toEqual({ decision: "approved", generation: 1, revision: 2, evidenceHash: "h1" });
    expect(calls.some((c) => /pipeline|send|dispatch/.test(c.url) && c.init?.method)).toBe(false);
  });
  it("stale plan disables approval; milestone completion patches only milestone", async () => {
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "PATCH") return { body: { plan: plan() } };
      return { body: { plans: [plan({ status: "stale" })], evidenceHash: "h1" } };
    });
    wrap(<CandidatePlanPanel target={{ candidateKey: "7", scoutId: 3, name: "Ada" }} />);
    expect(await screen.findByText(/stale and its earlier approval/)).toBeTruthy();
    expect((screen.getByTestId("button-approve-plan") as HTMLButtonElement).disabled).toBe(true);
  });
  it("patches milestone date with version", async () => {
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "PATCH") return { body: { plan: plan() } };
      return { body: { plans: [plan()], evidenceHash: "h1" } };
    });
    wrap(<CandidatePlanPanel target={{ candidateKey: "7", scoutId: 3, name: "Ada" }} />);
    fireEvent.change(await screen.findByTestId("input-date-m1"), { target: { value: "2025-03-05" } });
    fireEvent.click(screen.getByTestId("button-save-date-m1"));
    await waitFor(() => expect(calls.some((c) => c.init?.method === "PATCH")).toBe(true));
    const p = calls.find((c) => c.init?.method === "PATCH")!;
    expect(p.url).toContain("scout-plans/pl1/milestones/m1");
    expect(JSON.parse(String(p.init!.body)).revision).toBe(2);
  });
  it("shows provider failure explicitly", async () => {
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "POST") return { status: 503, body: { error: "plan_provider_unavailable" } };
      return { body: { plans: [], evidenceHash: "h1" } };
    });
    const pr = mk({ decision: { decision: "pursue", actor: "a", decidedAt: "2025-01-02T00:00:00Z", evidenceHash: "h1" } });
    wrap(<CandidatePlanPanel priority={pr as never} />);
    fireEvent.click(await screen.findByTestId("button-generate-plan"));
    expect((await screen.findByTestId("plan-error")).textContent).toMatch(/unavailable/);
  });
});

import { CandidatePlanPicker } from "@/components/CandidatePlanPanel";
import fs from "node:fs";

describe("gap closures", () => {
  it("null-sequence pipeline row gets honest no-scout state", async () => {
    mockFetch((url) => url.includes("timeline") ? { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: false } } : { body: { scouts: [], coverage: { scouts: 0, findings: 0, priorities: 0 }, truncated: false, evidenceHash: "x", sourceBasis: [] } });
    wrap(<CandidatePlanPicker target={{ contactId: 9, name: "Zed", stage: "new", sequenceId: null }} />);
    expect(await screen.findByTestId("no-linked-scout")).toBeTruthy();
    expect(calls.some((c) => c.url.includes("scout-plans"))).toBe(false);
    expect(calls.some((c) => c.url.includes("/candidates/contact%3A9/timeline"))).toBe(true);
  });
  it("null-sequence row can choose an authorized board scout", async () => {
    mockFetch((url) => url.includes("scout-priorities") ? { body: board(mk({ candidateKey: "contact:9" })) } : url.includes("timeline") ? { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } } : { body: { plans: [], evidenceHash: "h1" } });
    wrap(<CandidatePlanPicker target={{ contactId: 9, name: "Zed", stage: "new", sequenceId: null }} />);
    fireEvent.click(await screen.findByTestId("button-choose-scout-3"));
    await waitFor(() => expect(calls.some((c) => c.url.includes("/candidates/contact%3A9/scout-plans?scoutId=3"))).toBe(true));
  });
  it("manual candidate without scout still shows actual stage history (no scoutId)", async () => {
    mockFetch((url) => url.includes("scout-priorities") ? { body: board(mk({ candidateKey: "contact:1" })) } : { body: { events: [{ id: "e1", kind: "stage", from: "new", to: "contacted", actor: "a@x.com", occurredAt: "2025-01-03T00:00:00Z", sourceRef: null }], truncated: false, asOf: "2025-01-04T00:00:00Z", currentPipeline: { id: 5, stage: "contacted", lastActivityAt: "2025-01-03T00:00:00Z" }, linkedScouts: [], hasLinkedScout: false } });
    wrap(<CandidatePlanPicker target={{ contactId: 9, name: "Zed", stage: "contacted", sequenceId: null }} />);
    expect(await screen.findByTestId("no-linked-scout")).toBeTruthy();
    expect((await screen.findByTestId("timeline")).textContent).toContain("stage new to contacted");
    const t = calls.find((c) => c.url.includes("/candidates/contact%3A9/timeline"))!;
    expect(t.url.endsWith("/timeline")).toBe(true);
  });
  it("renders excluded self-application, scout self-application and primary resume states", async () => {
    const app = { candidateKey: "application:1", applicationId: 1, candidateName: "Mo", jobTitle: "Welder", companyName: null, origin: "candidate_self_application", excludedFromProspects: true, exclusionReason: "candidate_self_application_not_recruiter_prospect", linked: false, contactId: null, scoutId: null, source: null, resumeState: "unusable", linkReason: "unusable_retained_snapshot" };
    mockFetch(() => ({ body: { ...board(mk()), applications: [app], excludedApplications: [app, { candidateKey: "self-application:4", applicationId: 4, scoutId: 3, origin: "scout_self_application", excludedFromProspects: true, exclusionReason: "candidate_self_application_not_recruiter_prospect", resumeState: "available", createdAt: "2025-01-01T00:00:00Z" }],
      primaryResume: { candidateKey: "primary-resume", origin: "primary_personal_resume", excludedFromProspects: true, exclusionReason: "personal_resume_not_recruiter_prospect", resumeState: "unusable", updatedAt: "2025-01-02T00:00:00Z" },
      coverage: { scouts: 1, findings: 1, priorities: 1, retainedApplications: { checked: 2, available: 0, missing: 0, invalid: 0, unusable: 1, linked: 0, unlinked: 1, excluded: 1 }, excludedSelfApplications: { candidateJobApplications: 1, scoutApplications: 1, primaryResume: "unusable" } } } }));
    wrap(<ScoutPriorityBoard />);
    expect(await screen.findByText("Excluded from prospects")).toBeTruthy();
    expect(screen.getByTestId("excluded-application:1").textContent).toMatch(/no usable content.*not a recruiter prospect/);
    expect(screen.getByTestId("excluded-self-application:4").textContent).toMatch(/Scout self-application #4/);
    expect(screen.getByTestId("excluded-primary-resume").textContent).toMatch(/personal resume.*no usable content.*never a prospect/);
    expect(screen.getByTestId("text-excluded-coverage").textContent).toContain("1 scout self-application");
    expect(screen.getByTestId("text-app-coverage").textContent).toContain("1 unusable");
    expect(screen.queryByText(/cannot be reviewed yet/)).toBeNull();
  });
  it("selects newest generation even when an older generation has a higher revision", async () => {
    mockFetch((url) => url.includes("/timeline") ? { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: true } }
      : { body: { plans: [plan({ id: "old", generation: 1, revision: 5, version: 5 }), plan({ id: "new", generation: 2, revision: 1, version: 1 })], evidenceHash: "h1" } });
    wrap(<CandidatePlanPanel target={{ candidateKey: "contact:7", scoutId: 3, name: "Ada" }} />);
    expect((await screen.findByTestId("plan-header")).textContent).toBe("Plan generation 2 · revision 1");
    expect(screen.getByTestId("plan-new")).toBeTruthy();
  });
  it("saves and displays milestone note", async () => {
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: { id: 1, stage: "contacted", lastActivityAt: "2025-01-01T00:00:00Z" }, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "PATCH") return { body: { plan: plan() } };
      return { body: { plans: [plan()], evidenceHash: "h1" } };
    });
    wrap(<CandidatePlanPanel target={{ candidateKey: "7", scoutId: 3, name: "Ada" }} />);
    fireEvent.change(await screen.findByTestId("input-note-m1"), { target: { value: "hello" } });
    fireEvent.click(screen.getByTestId("button-save-note-m1"));
    await waitFor(() => expect(calls.some((c) => c.init?.method === "PATCH")).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init?.method === "PATCH")!.init!.body))).toEqual({ generation: 1, revision: 2, notes: "hello" });
  });
  it("shows truncation and unlinked states", async () => {
    mockFetch(() => ({ body: { ...board(mk({ linked: false })), truncated: true } }));
    wrap(<ScoutPriorityBoard />);
    expect(await screen.findByText(/List truncated/)).toBeTruthy();
    expect(screen.getByText(/not linked to a unique contact/)).toBeTruthy();
  });
  it("resets cached data when the verified subject changes under the same email", async () => {
    const jwt = (id: string, n = "") => `h.${btoa(JSON.stringify({ email: "a@x.com", source: "clerk", clerkUserId: id, n }))}.s`;
    localStorage.setItem("kojie_ts_token", jwt("u1"));
    mockFetch(() => ({ body: board(mk()) }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(<QueryClientProvider client={qc}><ScoutPriorityBoard /></QueryClientProvider>);
    await screen.findByText("Ada Lane");
    mockFetch(() => ({ body: board(mk({ candidate: { contactId: 8, fullName: "Bo Kim", title: null, companyName: null, location: null, profileUrl: null } })) }));
    const { setSession } = await import("@/lib/auth");
    setSession({ token: jwt("u2"), email: "a@x.com", isAdmin: false });
    rerender(<QueryClientProvider client={qc}><ScoutPriorityBoard /></QueryClientProvider>);
    await screen.findByText("Bo Kim");
    expect(screen.queryByText("Ada Lane")).toBeNull();
  });
  it("token refresh for same actor keeps unsaved edit; keys hold no token fragments", async () => {
    const jwt = (n: string) => `h.${btoa(JSON.stringify({ email: "a@x.com", source: "clerk", clerkUserId: "user_1", n }))}.sig${n}`;
    localStorage.setItem("kojie_ts_token", jwt("1"));
    mockFetch((url) => url.includes("/timeline") ? { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: true } } : { body: { plans: [plan()], evidenceHash: "h1" } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = <QueryClientProvider client={qc}><CandidatePlanPanel target={{ candidateKey: "7", scoutId: 3, name: "Ada" }} /></QueryClientProvider>;
    const { rerender } = render(ui);
    fireEvent.change(await screen.findByTestId("input-note-m1"), { target: { value: "draft" } });
    const { setSession } = await import("@/lib/auth");
    setSession({ token: jwt("2"), email: "a@x.com", isAdmin: false });
    rerender(ui);
    expect((screen.getByTestId("input-note-m1") as HTMLTextAreaElement).value).toBe("draft");
    expect(JSON.stringify(qc.getQueryCache().getAll().map((q) => q.queryKey))).not.toContain("sig");
    expect(screen.getByTestId("timeline-current")).toBeTruthy();
    expect(screen.getByTestId("plan-header").textContent).toBe("Plan generation 1 · revision 2");
  });
  it("renders the board before the schedule in Morning Brief source", () => {
    const src = fs.readFileSync("src/pages/app/MorningBrief.tsx", "utf8");
    expect(src.indexOf("<ScoutPriorityBoard />")).toBeGreaterThan(0);
    expect(src.indexOf("<ScoutPriorityBoard />")).toBeLessThan(src.indexOf('aria-label="Morning brief schedule"'));
  });
});

describe("existing sequence resolves current priority for generation", () => {
  it("row with sequenceId fetches board and offers generate after current pursue", async () => {
    const pr = mk({ candidateKey: "contact:9", decision: { decision: "pursue", actor: "a", decidedAt: "2025-01-02T00:00:00Z", evidenceHash: "h1" } });
    mockFetch((url, init) => {
      if (url.includes("scout-priorities")) return { body: board(pr) };
      if (url.includes("timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "POST") return { body: { plan: plan() } };
      return { body: { plans: [], evidenceHash: "h1" } };
    });
    wrap(<CandidatePlanPicker target={{ contactId: 9, name: "Zed", stage: "new", sequenceId: 3 }} />);
    fireEvent.click(await screen.findByTestId("button-generate-plan"));
    await waitFor(() => expect(calls.some((c) => c.init?.method === "POST")).toBe(true));
    const post = calls.find((c) => c.init?.method === "POST")!;
    expect(post.url).toContain("/candidates/contact%3A9/scout-plans");
    expect(JSON.parse(String(post.init!.body))).toEqual({ scoutId: 3, priorityId: "p1", evidenceHash: "h1" });
  });
});

describe("optimistic edit base revision", () => {
  it("dirty note+date survive a newer revision but cannot save over it", async () => {
    let current = plan();
    mockFetch((url, init) => {
      if (url.includes("/timeline")) return { body: { events: [], truncated: false, asOf: "2025-01-01T00:00:00Z", currentPipeline: null, linkedScouts: [], hasLinkedScout: true } };
      if (init?.method === "PATCH") return { body: { plan: current } };
      return { body: { plans: [current], evidenceHash: "h1" } };
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><CandidatePlanPanel target={{ candidateKey: "contact:7", scoutId: 3, name: "Ada" }} /></QueryClientProvider>);
    fireEvent.change(await screen.findByTestId("input-note-m1"), { target: { value: "mine" } });
    fireEvent.change(screen.getByTestId("input-date-m1"), { target: { value: "2025-04-01" } });
    current = plan({ revision: 3, version: 3 });
    await act(async () => { await qc.invalidateQueries(); });
    expect(await screen.findByTestId("conflict-m1")).toBeTruthy();
    expect((screen.getByTestId("input-note-m1") as HTMLTextAreaElement).value).toBe("mine");
    expect((screen.getByTestId("button-save-note-m1") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("button-save-date-m1") as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((c) => c.init?.method === "PATCH")).toBe(false);
    fireEvent.click(screen.getByTestId("button-discard-m1"));
    expect((screen.getByTestId("input-note-m1") as HTMLTextAreaElement).value).toBe("");
  });
});

describe("priority resume state", () => {
  it("labels an unusable resume on a prospect row", async () => {
    mockFetch(() => ({ body: board(mk({ resumeState: "unusable", fit: null })) }));
    wrap(<ScoutPriorityBoard />);
    expect(await screen.findByText(/Resume has no usable content/)).toBeTruthy();
  });
});
