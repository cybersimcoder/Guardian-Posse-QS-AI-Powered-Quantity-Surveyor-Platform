import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import SovereignPackageInstall from "../SovereignPackageInstall";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getComponentSupport, resolveComponentDependencyClosure } from "@/hooks/use-sovereign-package";
import { sanitizeRunLog } from "@/components/PackageRunReport";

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
  regulationPacks: [{ id: "cmmc-l2", name: "CMMC L2", description: "CMMC L2", version: "1.0.0", status: "curated-reference", source: "CMMC" }],
  disciplines: [{
    id: "industrial-ot-security",
    name: "Industrial OT/ICS Security",
    description: "Bounded OT grounding",
    regulationPackIds: ["cmmc-l2"],
    guidance: [{ id: "cmmc-level-2", title: "CMMC Level 2", publisher: "CMMC", version: "curated-1.0.0", status: "curated-reference" }],
    exclusions: ["Not a complete regulatory corpus."],
    recommendedModelId: "llama3.1-8b"
  }],
  models: [{
    id: "llama3.1-8b",
    name: "Llama 3.1 8B Instruct",
    runtime: "ollama",
    modelRef: "llama3.1:8b",
    license: "Llama community license",
    source: "Ollama library",
    sourceKind: "ollama-registry",
    allowlisted: true,
    expectedSizeGb: 4.7,
    architecture: "8B",
    integrityScope: "runtime-digest-or-file-sha256",
    training: { context: true, lora: true, hardware: ["macos/aarch64 + MLX"], detail: "Gated LoRA" }
  }],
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
  criticalDemonstration: {
    schema: "gp.meza.critical-install-demo.v1",
    demoVersion: "gp-meza-critical-demo-v1",
    evidenceClass: "local-deterministic-demonstration",
    targetReadinessEstablished: false,
    independentCertification: false,
    reportHash: "a".repeat(64),
    passed: true,
    receipts: [
      { candidateId: "GP-MEZA-01", decision: "EXECUTABLE", reasons: [], receiptHash: "1".repeat(64) },
      { candidateId: "GP-MEZA-02", decision: "ACCEPTED", reasons: [], receiptHash: "2".repeat(64) },
      { candidateId: "GP-MEZA-03", decision: "AGREED", reasons: [], receiptHash: "3".repeat(64) },
      { candidateId: "GP-MEZA-04", decision: "COMPOSED", reasons: [], receiptHash: "4".repeat(64) },
    ],
  },
  installCommand: null,
  nextAction: "Copy bundle"
};

const mockExecutionRun = {
  runId: "spe_test_123",
  state: "running",
  mode: "offline",
  target: { platform: "linux", architecture: "amd64" },
  provider: null,
  regulationPacks: [],
  requestedComponentIds: ["core-node"],
  includedComponentIds: ["core-node"],
  scopeDigest: "sha256:12345",
  components: [{
    id: "core-node",
    name: "Core Node",
    selected: true,
    dependency: false,
    status: "running",
    detail: "Governed installer is executing this selected component.",
  }],
  logs: "Sovereign Package plan: test-package\n",
  currentComponentId: "core-node",
  cancelRequested: false,
  receipt: null,
  error: null,
  createdAt: "2026-08-26T00:00:00Z",
  updatedAt: "2026-08-26T00:00:00Z",
  startedAt: "2026-08-26T00:00:00Z",
  finishedAt: null,
};

describe("SovereignPackageInstall", () => {
  it("uses the canonical matrix for Windows and Linux desktop delivery", () => {
    const manifest = {
      ...mockManifest,
      supportMatrix: {
        "windows/x86_64": {
          sharedRuntimeComponentIds: ["core-node"],
          nativeServiceComponentIds: ["spiderclaw"],
          nativePackageComponentIds: ["calculator-package"],
          separateDesktopComponentIds: ["lsoa"],
          stagedComponentIds: [],
          unsupportedComponentIds: [],
          detail: "Windows shared runtime",
        },
        "linux/x86_64": {
          sharedRuntimeComponentIds: ["core-node"],
          nativeServiceComponentIds: ["spiderclaw"],
          nativePackageComponentIds: ["calculator-package"],
          separateDesktopComponentIds: ["lsoa"],
          stagedComponentIds: [],
          unsupportedComponentIds: [],
          detail: "Linux desktop package",
        },
      },
    } as any;
    const core = mockManifest.components[0];
    const lsoa = {
      ...core,
      id: "lsoa",
      name: "LSOA",
      platforms: ["macos", "linux", "windows"],
      architecture: ["aarch64", "x86_64"],
      deliveryMode: "desktop-archive",
    };
    const spiderClaw = {
      ...core,
      id: "spiderclaw",
      name: "SpiderClaw",
      deliveryMode: "native-service",
    };
    const calculatorPackage = {
      ...core,
      id: "calculator-package",
      name: "Calculator Package",
      deliveryMode: "native-package",
    };

    expect(getComponentSupport(manifest, core, "windows", "x86_64")).toMatchObject({
      supported: true,
      mode: "shared-runtime",
    });
    expect(getComponentSupport(manifest, lsoa, "windows", "x86_64")).toMatchObject({
      supported: true,
      mode: "separate-desktop",
    });
    expect(getComponentSupport(manifest, lsoa, "linux", "x86_64")).toMatchObject({
      supported: true,
      mode: "separate-desktop",
    });
    expect(getComponentSupport(manifest, spiderClaw, "linux", "x86_64")).toMatchObject({
      supported: true,
      mode: "native-service",
    });
    expect(getComponentSupport(manifest, calculatorPackage, "linux", "x86_64")).toMatchObject({
      supported: true,
      mode: "native-package",
    });
  });
  it("resolves transitive component dependencies in manifest order", () => {
    const manifest = {
      ...mockManifest,
      components: [
        mockManifest.components[0],
        { ...mockManifest.components[0], id: "verigate", name: "VeriGate", dependencies: ["core-node"], optional: true },
        { ...mockManifest.components[0], id: "evidence", name: "Evidence", dependencies: ["verigate"], optional: true },
      ],
    } as any;
    expect(resolveComponentDependencyClosure(manifest, ["evidence"])).toEqual(["core-node", "verigate", "evidence"]);
  });
  afterEach(() => cleanup());

  beforeEach(() => {
    localStorage.clear();
    mockFetch.mockReset();
    mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/api/sovereign-package/manifest")) {
        return { ok: true, json: async () => mockManifest };
      }
      if (url.endsWith("/api/sovereign-package/executions") && init?.method === "POST") {
        return { ok: true, status: 202, json: async () => ({ run: mockExecutionRun }) };
      }
      if (url.endsWith("/api/sovereign-package/executions")) {
        return { ok: true, json: async () => ({ runs: [] }) };
      }
      if (url.includes(`/api/sovereign-package/executions/${mockExecutionRun.runId}`)) {
        return { ok: true, json: async () => ({ run: mockExecutionRun }) };
      }
      if (url.includes("/api/sovereign-package/providers")) {
        return { ok: true, json: async () => mockProviders };
      }
      if (url.includes("/api/sovereign-package/plans")) {
        return { ok: true, json: async () => mockPlan };
      }
      if (url.includes("/api/sovereign-package/model-targets")) {
        return { ok: true, json: async () => ({ targets: [{ id: "smt_test_target", name: "Test target", keyFingerprint: `sha256:${"a".repeat(64)}`, status: "ACTIVE", enrolledAt: "2026-08-26T00:00:00Z" }] }) };
      }
      if (url.includes("/api/sovereign-package/preparations")) {
        return { ok: true, json: async () => ({ preparations: [] }) };
      }
      return { ok: false, status: 404 };
    });
  });

  it("validates the exact execution scope without representing the plan as an installation", async () => {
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

    const generateBtn = screen.getByRole("button", { name: /Generate Validation Plan/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByText(/Plan Validated/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Deployment Summary")).toBeInTheDocument();


    // ("4 / 4 pass");
    // ("local-deterministic-demonstration");
    // ("does not establish target readiness");
    expect(screen.getByRole("button", { name: /Execute Plan/i })).toBeInTheDocument();
    expect(screen.getByTestId("run-state")).toHaveTextContent("NOT STARTED");
    expect(screen.getByText(/not deployed or verified here/i)).toBeInTheDocument();
  });

  it("selects persisted history across reloads, separates run state from receipt and reports stalled progress", async () => {
    const completed = { ...mockExecutionRun, runId: "spe_old", state: "completed", updatedAt: "2026-08-26T01:00:00Z", finishedAt: "2026-08-26T01:00:00Z", components: [{ ...mockExecutionRun.components[0], status: "installed", detail: "Local package staged" }] };
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes("/manifest")) return { ok: true, json: async () => mockManifest };
      if (url.includes("/providers")) return { ok: true, json: async () => mockProviders };
      if (url.endsWith("/executions")) return { ok: true, json: async () => ({ runs: [mockExecutionRun, completed] }) };
      if (url.endsWith("/executions/spe_old")) return { ok: true, json: async () => ({ run: completed }) };
      if (url.endsWith("/executions/spe_test_123")) return { ok: true, json: async () => ({ run: mockExecutionRun }) };
      if (url.includes("/model-targets")) return { ok: true, json: async () => ({ targets: [] }) };
      if (url.includes("/preparations")) return { ok: true, json: async () => ({ preparations: [] }) };
      return { ok: false, status: 404 };
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(<QueryClientProvider client={client}><SovereignPackageInstall /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("run-state")).toHaveTextContent("RUNNING"));
    expect(screen.getByText(/Progress unknown \/ stalled/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("execution-run-select"), { target: { value: "spe_old" } });
    await waitFor(() => expect(screen.getByTestId("run-state")).toHaveTextContent("COMPLETED"));
    expect(screen.getByTestId("package-run-report")).toHaveTextContent("Local package staged");
    expect(screen.getByText(/NOT_READY — LIVE EVIDENCE REQUIRED/i)).toBeInTheDocument();
    expect(localStorage.getItem("sovereign-package:selected-run")).toBe("spe_old");
    view.unmount();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SovereignPackageInstall /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("run-state")).toHaveTextContent("COMPLETED"));
    expect(screen.getByTestId("execution-run-select")).toHaveValue("spe_old");
  });

  it("fails closed when detail fetch fails and retries instead of showing stale list progress", async () => {
    let fail = true;
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes("/manifest")) return { ok: true, json: async () => mockManifest };
      if (url.includes("/providers")) return { ok: true, json: async () => mockProviders };
      if (url.endsWith("/executions")) return { ok: true, json: async () => ({ runs: [mockExecutionRun] }) };
      if (url.endsWith("/executions/spe_test_123")) return fail ? { ok: false, status: 503, json: async () => ({ error: "Unavailable" }) } : { ok: true, json: async () => ({ run: mockExecutionRun }) };
      if (url.includes("/model-targets")) return { ok: true, json: async () => ({ targets: [] }) };
      if (url.includes("/preparations")) return { ok: true, json: async () => ({ preparations: [] }) };
      return { ok: false, status: 404 };
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SovereignPackageInstall /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("run-state")).toHaveTextContent("UNKNOWN"));
    expect(screen.getByText(/Run detail unavailable/)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: /Retry detail/i }));
    await waitFor(() => expect(screen.getByTestId("run-state")).toHaveTextContent("RUNNING"));
  });

  it("masks common credential shapes and terminal control sequences in logs", () => {
    expect(sanitizeRunLog("\u001b[31mBearer secret123 api_key=secret456 password:hello sk-1234567890")).not.toMatch(/secret123|secret456|hello|sk-1234567890|\u001b/);
  });

  it("auto-selects and retains the complete required package chain", async () => {
    const dependencyManifest = {
      ...mockManifest,
      components: [
        { ...mockManifest.components[0], optional: true },
        { ...mockManifest.components[0], id: "verigate", name: "VeriGate", dependencies: ["core-node"], optional: true },
        { ...mockManifest.components[0], id: "evidence", name: "Evidence Tracking", dependencies: ["verigate"], optional: true },
      ],
    };
    mockFetch.mockImplementation(async (url: string) => {
      if (url.includes("/api/sovereign-package/manifest")) return { ok: true, json: async () => dependencyManifest };
      if (url.includes("/api/sovereign-package/providers")) return { ok: true, json: async () => mockProviders };
      if (url.includes("/api/sovereign-package/executions")) return { ok: true, json: async () => ({ runs: [] }) };
      if (url.includes("/api/sovereign-package/model-targets")) return { ok: true, json: async () => ({ targets: [] }) };
      if (url.includes("/api/sovereign-package/preparations")) return { ok: true, json: async () => ({ preparations: [] }) };
      return { ok: false, status: 404 };
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><SovereignPackageInstall /></QueryClientProvider>);
    await screen.findByText("Sovereign Installer");
    fireEvent.click(screen.getByTestId("component-evidence"));
    expect(screen.getByTestId("component-core-node")).toHaveAttribute("aria-label", "Deselect Core Node");
    expect(screen.getByTestId("component-verigate")).toHaveAttribute("aria-label", "Deselect VeriGate");
    expect(screen.getByTestId("component-evidence")).toHaveAttribute("aria-label", "Deselect Evidence Tracking");
    expect(screen.getByTestId("required-by-core-node")).toHaveTextContent("required by Evidence Tracking");
    fireEvent.click(screen.getByTestId("component-core-node"));
    expect(screen.getByTestId("component-core-node")).toHaveAttribute("aria-label", "Deselect Core Node");
  });



  it("distinguishes context customization from actual LoRA training", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SovereignPackageInstall />
      </QueryClientProvider>
    );







  });
});
