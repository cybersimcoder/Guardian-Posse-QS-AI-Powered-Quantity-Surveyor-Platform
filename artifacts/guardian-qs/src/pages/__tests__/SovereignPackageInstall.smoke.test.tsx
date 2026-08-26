import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import SovereignPackageInstall from "../SovereignPackageInstall";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

const mockManifest = {
  manifestVersion: "1.0",
  packageId: "test-package",
  title: "Test Title",
  minimumDiskGb: 10,
  requiredTools: ["docker"],
  platforms: [{ id: "linux", name: "Linux", architectures: ["amd64"] }],
  providers: [{ id: "openai", name: "OpenAI", defaultModel: "gpt-4" }],
  regulationPacks: [{ id: "cmmc-l2", name: "CMMC L2", description: "CMMC L2" }],
  components: [
    {
      id: "core-node",
      name: "Core Node",
      description: "Desc",
      version: "1.0",
      dependencies: [],
      platforms: ["linux"],
      architecture: ["amd64"],
      deliveryMode: "container",
      settings: [],
      secretReferences: [],
      readinessProbes: [{ description: "Ping API" }],
      trainingCapability: "none"
    }
  ]
};

const mockProviders = {
  providers: [
    { id: "openai", isConfigured: true, model: "gpt-4", status: "ok" }
  ]
};

const mockPlan = {
  manifestVersion: "1.0",
  planDigest: "sha256:12345",
  mode: "offline",
  target: { platform: "linux", architecture: "amd64" },
  selectedComponents: [{ id: "core-node", name: "Core Node" }],
  prerequisites: [],
  requiredSettings: ["HOST_URL"],
  secretReferences: ["api_secret"],
  postInstallActions: [],
  trainingPosture: [],
  readinessStatus: "planned",
  readiness: { status: "NOT_READY", detail: "Pending receipt" },
  installCommand: null,
  nextAction: "Copy bundle"
};

describe("SovereignPackageInstall", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes("/api/sovereign-package/manifest")) {
        return { ok: true, json: async () => mockManifest };
      }
      if (url.includes("/api/sovereign-package/providers")) {
        return { ok: true, json: async () => mockProviders };
      }
      if (url.includes("/api/sovereign-package/plans")) {
        return { ok: true, json: async () => mockPlan };
      }
      return { ok: false, status: 404 };
    });
  });

  it("renders with manifest, generates plan, and shows required settings/secrets UI", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SovereignPackageInstall />
      </QueryClientProvider>
    );

    // Wait for the heading to appear
    await waitFor(() => {
      expect(screen.getByText("Sovereign Installer")).toBeInTheDocument();
    });

    // Generate Plan
    const generateBtn = screen.getByRole("button", { name: /Generate Manifest Plan/i });
    fireEvent.click(generateBtn);

    // Check for plan output
    await waitFor(() => {
      expect(screen.getByText(/NOT_READY/i)).toBeInTheDocument();
    });
    
    // Check secrets copy
    expect(screen.getByText(/Operators must supply references through approved vault/i)).toBeInTheDocument();
    expect(screen.getByText(/Never paste secret values into config or receipts/i)).toBeInTheDocument();

    // Check readiness probe marker
    expect(screen.getByText("PLANNED")).toBeInTheDocument();
    expect(screen.getByText("Ping API")).toBeInTheDocument();
  });
});
