import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import InstallerPiPage from "./InstallerPiPage";

const clerkAuth = vi.hoisted(() => ({
  getToken: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => ({
    getToken: clerkAuth.getToken,
    isLoaded: true,
    isSignedIn: true,
  }),
  useUser: () => ({
    user: { primaryEmailAddress: { emailAddress: "admin@gp" }, fullName: "Admin" },
    isSignedIn: true,
  })
}));

const mockPackages = [
  {
    id: "nucleus-sdk",
    label: "Nucleus SDK",
    Icon: () => <svg data-testid="mock-icon" />,
    files: [],
    patents: [],
    delivery: {
      targets: [
        {
          platform: "windows",
          architecture: "x86_64",
          format: "zip",
          readinessLabel: "NOT_CUSTOMER_READY: requires signature."
        }
      ]
    }
  }
];

const mockCandidates = {
  terminology: "Strict offline terminology notice.",
  candidates: [
    {
      candidateId: "cand-123",
      status: "approved-for-training",
      statement: "Approved for future pipeline inclusion. This does not train or alter a model.",
      manifestSha256: "sha256-mock"
    }
  ]
};

global.fetch = vi.fn((url: string | URL | Request) => {
  const urlStr = url.toString();
  if (urlStr.includes("/packages")) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(mockPackages)
    });
  }
  if (urlStr.includes("/candidates")) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve(mockCandidates)
    });
  }
  return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
}) as any;

describe("InstallerPiPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkAuth.getToken.mockResolvedValue("fake-token");
  });

  it("shows payload availability labels as unsigned", async () => {
    render(<InstallerPiPage />);
    await waitFor(() => {
      expect(screen.getByText(/windows \/ x86_64/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/UNSIGNED PAYLOAD — NOT_CUSTOMER_READY: requires signature\./i)).toBeInTheDocument();
  });

  it("shows honest training terminology and control center statements", async () => {
    render(<InstallerPiPage />);
    await waitFor(() => {
      expect(screen.getByText(/Strict offline terminology notice\./i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Approved for future pipeline inclusion\. This does not train or alter a model\./i)[0]).toBeInTheDocument();
  });
});
