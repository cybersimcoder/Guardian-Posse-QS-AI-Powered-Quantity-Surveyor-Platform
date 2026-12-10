// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CandidateCareerWorkspace } from "./CandidateCareerWorkspace";

vi.mock("@/lib/api", () => ({ uploadMyResume: vi.fn(), uploadScoutResume: vi.fn(), API_BASE: "/api/", getCandidateCrmLink: vi.fn(async () => null), bridgeCandidateToCrm: vi.fn(), getCandidateCrmHistory: vi.fn() }));
const kp = { trackedJobs: 0, applied: 1, interviews: 0, offers: 0, portalSubmissions: 4 };
const res = (id: number) => ({ key: `scout:${id}`, source: "scout", id, scoutId: 1, contactId: 9, filename: `r${id}.pdf`, skills: [], fitScore: null, createdAt: "", originalAvailable: false });
const mk = (id: number, score: number) => ({ resume: res(id), candidateKey: "c", candidateName: "Ada", versions: [res(1), res(2)], scannedJobs: 2, applications: [], kpis: kp,
  matches: [{ jobId: 1, title: "Low", companyName: null, location: null, status: "open", visibility: "owned", applyUrl: null, score: 10, matched: [], missing: [], application: null },
    { jobId: 2, title: "High", companyName: null, location: null, status: "open", visibility: "owned", applyUrl: null, score: score, matched: ["x"], missing: ["y"], application: null }] });

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const body = url.includes("/pocket-imports") ? { imports: [] } : url.includes("resumes/") ? (url.includes("scout%3A2") ? mk(2, 90) : mk(1, 70))
      : { candidates: [{ candidateKey: "c", contactId: 9, name: "Ada", email: null, resumes: [res(1), res(2)], kpis: kp }], personalResumes: [] };
    return new Response(JSON.stringify(body), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CandidateCareerWorkspace", () => {
  it("ranks best fit first and shows portal submissions separately", async () => {
    render(<QueryClientProvider client={new QueryClient()}><CandidateCareerWorkspace scoutId={1} initialResumeKey="scout:1" /></QueryClientProvider>);
    await waitFor(() => screen.getByTestId("match-2"));
    const items = screen.getAllByTestId(/^match-/);
    expect(items[0].getAttribute("data-testid")).toBe("match-2");
    expect(screen.getByText("Portal submissions")).toBeTruthy();
  });
  it("opens a tracker form without recording an application on a job-link click", async () => {
    render(<QueryClientProvider client={new QueryClient()}><CandidateCareerWorkspace scoutId={1} initialResumeKey="scout:1" /></QueryClientProvider>);
    await waitFor(() => screen.getByTestId("match-2"));
    fireEvent.click(screen.getAllByText("Track")[0]);
    expect(screen.getByText("Start tracking")).toBeTruthy();
  });
  it("scores the selected second resume independently", async () => {
    render(<QueryClientProvider client={new QueryClient()}><CandidateCareerWorkspace scoutId={1} initialResumeKey="scout:1" /></QueryClientProvider>);
    await waitFor(() => screen.getByTestId("match-2"));
    fireEvent.change(screen.getByLabelText("Resume version"), { target: { value: "scout:2" } });
    await waitFor(() => expect(screen.getByTestId("match-2").textContent).toContain("90%"));
    expect(screen.getByTestId("match-2").textContent).not.toContain("70%");
  });
});
