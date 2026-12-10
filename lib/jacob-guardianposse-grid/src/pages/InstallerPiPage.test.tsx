import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render as testingRender, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { GridClerkContext } from "@/lib/GridClerkContext";
import { describe, it, expect, vi, beforeEach } from "vitest";
import InstallerPiPage from "./InstallerPiPage";

// These existing cases exercise hosted controls, explicitly inside the same
// availability context that the real hosted ClerkProvider branch supplies.
const render = (node: ReactNode) => testingRender(
  <GridClerkContext.Provider value={true}>{node}</GridClerkContext.Provider>,
);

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

const deliveryTarget: any = {
  platform: "windows",
  architecture: "x86_64",
  format: "zip",
  readinessLabel: "NOT_CUSTOMER_READY: requires signature."
};
const mockPackages = [
  {
    id: "nucleus-sdk",
    label: "Nucleus SDK",
    Icon: () => <svg data-testid="mock-icon" />,
    files: [],
    patents: [],
    delivery: {
      targets: [
        deliveryTarget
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
    cleanup();
    vi.clearAllMocks();
    delete (deliveryTarget as any).verification;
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

  it("shows signed customer release key and signature class", async () => {
    deliveryTarget.verification = {
      status: "signed-customer-release",
      customerReady: true,
      keyId: "release-key-2026",
      signatureClass: "Ed25519 release manifest",
    };
    render(<InstallerPiPage />);
    await waitFor(() => expect(screen.getByText(/SIGNED CUSTOMER RELEASE/i)).toBeInTheDocument());
    expect(screen.getByText(/release-key-2026/i)).toBeInTheDocument();
    expect(screen.getByText(/Ed25519 release manifest/i)).toBeInTheDocument();
  });

  it("shows actionable missing prerequisites for an unsigned release", async () => {
    deliveryTarget.verification = {
      status: "unsigned-developer-build",
      customerReady: false,
      missingPrerequisites: ["Windows Authenticode timestamp evidence is missing"],
    };
    render(<InstallerPiPage />);
    await waitFor(() => expect(screen.getByText(/Windows Authenticode timestamp evidence is missing/i)).toBeInTheDocument());
    expect(screen.getByText(/UNSIGNED DEVELOPER BUILD/i)).toBeInTheDocument();
  });

  it("labels the installer flow as a simulation and links to the signed fleet wizard route", () => {
    render(<InstallerPiPage />);
    expect(screen.getByText(/Simulation only — not a production installer/i)).toBeInTheDocument();
    expect(screen.getByText(/does not produce or validate release signatures/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Pi Fleet → Add a Pi \(signed enrollment wizard\)/i })).toHaveAttribute("href", "/pi-fleet");
    expect(screen.getByRole("button", { name: /Run Simulation/i })).toBeInTheDocument();
  });

  it("shows signed-in contact API failures to the user", async () => {
    global.fetch = vi.fn((url: string | URL | Request) => {
      const urlStr = url.toString();
      if (urlStr.includes("/installer-pi/contact")) {
        return Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({ error: "Contact service unavailable" }) });
      }
      if (urlStr.includes("/packages")) return Promise.resolve({ ok: true, json: () => Promise.resolve(mockPackages) });
      if (urlStr.includes("/candidates")) return Promise.resolve({ ok: true, json: () => Promise.resolve(mockCandidates) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }) as any;

    render(<InstallerPiPage />);
    fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Contact service unavailable");
  });

  it("shows simulation session API failures and does not create a session", async () => {
    global.fetch = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      const urlStr = url.toString();
      if (urlStr.includes("/installer-pi/contact")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: "simulation-token" }) });
      }
      if (urlStr.includes("/installer-pi/sessions") && init?.method === "POST") {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ error: "Simulation service unavailable" }) });
      }
      if (urlStr.includes("/packages")) return Promise.resolve({ ok: true, json: () => Promise.resolve(mockPackages) });
      if (urlStr.includes("/candidates")) return Promise.resolve({ ok: true, json: () => Promise.resolve(mockCandidates) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }) as any;

    render(<InstallerPiPage />);
    fireEvent.click(screen.getByRole("button", { name: /Run Simulation/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Simulation service unavailable");
    expect(screen.getByText(/Simulation standing by/i)).toBeInTheDocument();
  });
});
