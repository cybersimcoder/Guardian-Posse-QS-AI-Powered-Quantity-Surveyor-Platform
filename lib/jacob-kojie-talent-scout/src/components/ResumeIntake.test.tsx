// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeIntake } from "./ResumeIntake";

vi.mock("@/lib/api", () => ({ uploadMyResume: vi.fn(), uploadScoutResume: vi.fn(), API_BASE: "/api/" }));
vi.mock("@/components/CandidateCareerWorkspace", () => ({ CandidateCareerWorkspace: () => null }));
const calls: string[] = [];
const baseline = { resumeCount: 2, candidateCount: 1, unlinkedResumes: [{ resumeKey: "recruiter:5", filename: "x.pdf", reason: "no contact" }],
  contactsWithoutResume: [], legacyHistory: [{ id: 1, source: "pipeline", candidateKey: "c", jobTitle: "RCT", status: "applied", resumeKey: null, recordedAt: null }], portalApplications: [], note: "Read-only." };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); calls.length = 0; });

describe("ResumeIntake", () => {
  it("shows honest history and links only on explicit choice", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const body = url.includes("baseline") ? baseline : url.includes("/candidate") ? { ok: true }
        : { candidates: [{ candidateKey: "c", contactId: 9, name: "Ada", email: null, resumes: [], kpis: {} }], personalResumes: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    render(<QueryClientProvider client={new QueryClient()}><ResumeIntake /></QueryClientProvider>);
    await waitFor(() => screen.getByTestId("unlinked-recruiter:5"));
    expect(screen.getByTestId("baseline-history").textContent).toContain("needs review");
    expect((screen.getByTestId("button-link-recruiter:5") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Candidate for x.pdf"), { target: { value: "9" } });
    fireEvent.click(screen.getByTestId("button-link-recruiter:5"));
    await waitFor(() => expect(calls.some((c) => c.startsWith("POST") && c.includes("recruiter%3A5/candidate"))).toBe(true));
  });
});

describe("ResumeIntake received applicants and historical association", () => {
  const rec = (id: number, canImport: boolean) => ({ id, jobTitle: "Health Physicist", status: "emailed", resumeFilename: "h.pdf", candidateName: "Bo", candidateEmail: "bo@x.com", recordedAt: "2024-03-01T00:00:00Z", canImport, resumeKey: null });
  it("imports with the exact explicit contact and refuses missing evidence", async () => {
    const posts: { url: string; body: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") { posts.push({ url, body: init.body as string }); return new Response(JSON.stringify({ resumeKey: "k", contactId: 9, applicationId: 1 }), { status: 200 }); }
      const body = url.includes("baseline")
        ? { ...baseline, unlinkedResumes: [], legacyHistory: [{ id: 7, source: "pipeline", candidateKey: "c", jobTitle: "RCT", status: "applied", resumeKey: null, recordedAt: null }], receivedApplications: [rec(1, true), rec(2, false)] }
        : { candidates: [{ candidateKey: "c", contactId: 9, name: "Ada", email: null, resumes: [{ key: "scout:4", filename: "ada.pdf" }], kpis: {} }], personalResumes: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    render(<QueryClientProvider client={new QueryClient()}><ResumeIntake /></QueryClientProvider>);
    await waitFor(() => screen.getByTestId("received-1"));
    expect(screen.queryByTestId("button-import-2")).toBeNull();
    expect(screen.getByTestId("received-blocked-2").textContent).toContain("not used");
    fireEvent.change(screen.getByLabelText("Candidate for application 1"), { target: { value: "9" } });
    fireEvent.click(screen.getByTestId("button-import-1"));
    await waitFor(() => expect(posts.length).toBe(1));
    expect(posts[0].url).toContain("received-applications/1/intake");
    expect(JSON.parse(posts[0].body)).toEqual({ contactId: 9 });

    fireEvent.change(screen.getByLabelText("Resume version for RCT"), { target: { value: "scout:4" } });
    fireEvent.click(screen.getByTestId("button-assoc-7"));
    expect(screen.getByRole("alertdialog").textContent).toContain("does not prove");
    fireEvent.click(screen.getByTestId("button-confirm-assoc-7"));
    await waitFor(() => expect(posts.length).toBe(2));
    expect(posts[1].url).toContain("baseline/pipeline/7/resume");
    expect(JSON.parse(posts[1].body)).toEqual({ resumeKey: "scout:4" });
  });
});
