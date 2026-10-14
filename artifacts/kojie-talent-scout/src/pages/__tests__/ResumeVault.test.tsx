import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  searchVault: vi.fn(),
  getVaultResume: vi.fn(),
  matchVaultResumeJobs: vi.fn(),
  removeVaultApplicationResume: vi.fn(),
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