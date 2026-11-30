import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  searchVault: vi.fn(),
  getVaultResume: vi.fn(),
  matchVaultResumeJobs: vi.fn(),
  removeVaultApplicationResume: vi.fn(),
  updateVaultResumeMetadata: vi.fn(),
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/lib/api", () => api);
// Intake and career history have their own provider-backed behavioural suites.
// This suite isolates the Vault's job suggestions and retained-copy removal.
vi.mock("@/components/ResumeIntake", () => ({ ResumeIntake: () => null }));
vi.mock("@/components/CandidateCareerWorkspace", () => ({ CandidateCareerWorkspace: () => null }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("Resume Vault candidate job suggestions", () => {
  it("reflects a saved display alias immediately and after reopening without renaming the candidate", async () => {
    let filename = "original.pdf";
    const result = () => ({
      key: "scout:17", source: "scout", id: 17,
      candidateName: "Taylor Candidate", filename, email: null, phone: null,
      skills: [], context: "Recruiter upload", scoutId: null, fitScore: null,
      createdAt: new Date().toISOString(), snippet: null,
    });
    api.searchVault.mockImplementation(async () => ({ query: "", total: 1, results: [result()] }));
    api.getVaultResume.mockImplementation(async () => ({ record: {
      ...result(), mimeType: "application/pdf", rawText: null,
      parsed: { fullName: "Taylor Candidate" }, vaultNotes: "Private note",
    } }));
    api.matchVaultResumeJobs.mockResolvedValue({
      available: true, scannedJobs: 0, truncated: false, matches: [],
    });
    api.updateVaultResumeMetadata.mockImplementation(async () => {
      filename = "Engineering shortlist.pdf";
      return { metadata: { filename, notes: "Private note" } };
    });
    const { default: Page } = await import("../app/ResumeVault");
    const { unmount } = render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: /original\.pdf/ }));
    expect(await screen.findByRole("heading", { name: "original.pdf" })).toBeTruthy();
    fireEvent.change(await screen.findByTestId("input-vault-name"), { target: { value: "Engineering shortlist.pdf" } });
    fireEvent.click(screen.getByTestId("button-vault-save"));
    await waitFor(() => expect(screen.getByRole("heading", { name: filename })).toBeTruthy());
    expect(screen.getByRole("button", { name: /Engineering shortlist\.pdf.*Taylor Candidate/ })).toBeTruthy();
    expect(api.updateVaultResumeMetadata).toHaveBeenCalledWith("scout", 17, { filename });
    fireEvent.click(screen.getByRole("button", { name: "Close resume details" }));
    unmount();
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: /Engineering shortlist\.pdf/ }));
    expect(await screen.findByRole("heading", { name: filename })).toBeTruthy();
    expect((screen.getByTestId("input-vault-notes") as HTMLTextAreaElement).value).toBe("Private note");
  });

  it("shows scored, explained open-job matches in the selected resume drawer without applying", async () => {
    api.searchVault.mockResolvedValue({
      query: "",
      total: 1,
      results: [{
        key: "scout:17",
        source: "scout",
        id: 17,
        candidateName: "Taylor Candidate",
        email: null,
        phone: null,
        filename: "taylor.pdf",
        skills: ["Nuclear"],
        context: "Candidate for Nuclear Engineer",
        scoutId: 3,
        fitScore: 80,
        createdAt: new Date().toISOString(),
        snippet: null,
      }],
    });
    api.getVaultResume.mockResolvedValue({
      record: {
        source: "scout",
        id: 17,
        filename: "taylor.pdf",
        mimeType: "application/pdf",
        parsed: {
          fullName: "Taylor Candidate",
          firstName: null,
          lastName: null,
          email: null,
          phone: null,
          linkedinUrl: null,
          location: null,
          currentTitle: "Nuclear Engineer",
          currentCompany: null,
          totalYears: null,
          summary: null,
          skills: ["Nuclear"],
          experience: [],
          education: [],
          certifications: [],
        },
        extractedText: "Nuclear engineer with decommissioning experience.",
        fitScore: 80,
        fitBreakdown: null,
        scoutId: 3,
        context: "Candidate for Nuclear Engineer",
        createdAt: new Date().toISOString(),
      },
    });
    api.matchVaultResumeJobs.mockResolvedValue({
      available: true,
      scannedJobs: 2,
      truncated: false,
      matches: [{
        jobId: 5,
        title: "Nuclear Decommissioning Engineer",
        companyName: "Example Employer",
        location: "Remote",
        status: "open",
        visibility: "public",
        applyUrl: "https://jobs.example.test/nuclear-engineer",
        score: 67,
        matched: ["nuclear", "decommissioning"],
        missing: ["radwaste"],
      }],
    });

    const { default: ResumeVaultPage } = await import("../app/ResumeVault");
    render(<ResumeVaultPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Taylor Candidate/ }));

    expect(await screen.findByText("Open jobs matching this resume")).toBeTruthy();
    expect(await screen.findByText("Nuclear Decommissioning Engineer")).toBeTruthy();
    expect(screen.getByText("67%")).toBeTruthy();
    expect(screen.getByText("Matched: nuclear, decommissioning")).toBeTruthy();
    expect(screen.getByText("Not found: radwaste")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Posting/ }).getAttribute("href"))
      .toBe("https://jobs.example.test/nuclear-engineer");
    await waitFor(() => expect(api.matchVaultResumeJobs).toHaveBeenCalledWith("scout", 17));
  });

  it("keeps removal available after matching fails and refetches application retention state", async () => {
    const application = {
      key: "application:42",
      source: "application",
      id: 42,
      candidateName: "Taylor Candidate",
      email: "taylor@example.test",
      phone: null,
      filename: "taylor.pdf",
      skills: [],
      context: "Applied: Nuclear Engineer",
      scoutId: null,
      fitScore: null,
      createdAt: new Date().toISOString(),
      snippet: null,
    };
    api.searchVault.mockResolvedValue({ query: "", total: 1, results: [application] });
    api.getVaultResume
      .mockResolvedValueOnce({
        record: {
          source: "application",
          id: 42,
          filename: "taylor.pdf",
          mimeType: null,
          parsed: null,
          extractedText: null,
          fitScore: null,
          fitBreakdown: null,
          scoutId: null,
          context: "Applied: Nuclear Engineer",
          candidateName: "Taylor Candidate",
          email: "taylor@example.test",
          applyUrl: null,
          jobTitle: "Nuclear Engineer",
          companyName: null,
          notes: null,
          status: "queued",
          hasRetainedResume: true,
          createdAt: new Date().toISOString(),
        },
      })
      .mockResolvedValueOnce({
        record: {
          source: "application",
          id: 42,
          filename: "taylor.pdf",
          mimeType: null,
          parsed: null,
          extractedText: null,
          fitScore: null,
          fitBreakdown: null,
          scoutId: null,
          context: "Applied: Nuclear Engineer",
          candidateName: "Taylor Candidate",
          email: "taylor@example.test",
          applyUrl: null,
          jobTitle: "Nuclear Engineer",
          companyName: null,
          notes: null,
          status: "queued",
          hasRetainedResume: false,
          createdAt: new Date().toISOString(),
        },
      });
    api.matchVaultResumeJobs.mockRejectedValue(new Error("Scoring failed"));
    api.removeVaultApplicationResume.mockResolvedValue({ ok: true });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { default: ResumeVaultPage } = await import("../app/ResumeVault");
    render(<ResumeVaultPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Taylor Candidate/ }));

    expect(await screen.findByText("Scoring failed")).toBeTruthy();
    const removeButton = await screen.findByRole("button", { name: "Remove retained copy" });
    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(api.removeVaultApplicationResume).toHaveBeenCalledWith(42);
      expect(api.getVaultResume).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText("Find this candidate's document in your Resume Vault")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove retained copy" })).toBeNull();
  });
});