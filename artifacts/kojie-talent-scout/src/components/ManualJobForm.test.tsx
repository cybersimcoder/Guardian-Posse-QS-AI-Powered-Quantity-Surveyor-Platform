// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ManualJobForm } from "./CandidateCareerWorkspace";

vi.mock("@/lib/api", () => ({ uploadMyResume: vi.fn(), uploadScoutResume: vi.fn(), API_BASE: "/api/" }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ManualJobForm", () => {
  it("posts the manual body to the resume key", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ application: {} }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ManualJobForm resumeKey="recruiter:3" onDone={done} /></QueryClientProvider>);
    fireEvent.change(screen.getByTestId("input-manual-title"), { target: { value: " RCT " } });
    fireEvent.change(screen.getByTestId("input-manual-company"), { target: { value: "Dounreay" } });
    fireEvent.click(screen.getByTestId("button-save-manual-job"));
    await waitFor(() => expect(done).toHaveBeenCalled());
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("resumes/recruiter%3A3/applications");
    expect(JSON.parse(init.body as string)).toEqual({ jobTitle: "RCT", companyName: "Dounreay", status: "applied", notes: "", appliedAt: null });
  });
});
