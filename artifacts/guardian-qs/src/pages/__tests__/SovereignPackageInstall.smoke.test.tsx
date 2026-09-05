import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import SovereignPackageInstall from "../SovereignPackageInstall";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getComponentSupport, resolveComponentDependencyClosure } from "@/hooks/use-sovereign-package";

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

    const generateBtn = screen.getByRole("button", { name: /Review Execution Scope/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByText(/Scope validated — not installed/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Exact Execution Scope")).toBeInTheDocument();
    expect(screen.getByText(/Optional components not listed above will not be installed or staged/i)).toBeInTheDocument();
    expect(screen.getByText(/Raw secret values are rejected/i)).toBeInTheDocument();
    expect(screen.getByTestId("gp-meza-critical-evidence")).toHaveTextContent("4 / 4 pass");
    expect(screen.getByTestId("gp-meza-critical-evidence")).toHaveTextContent("local-deterministic-demonstration");
    expect(screen.getByTestId("gp-meza-critical-evidence")).toHaveTextContent("does not establish target readiness");
    expect(screen.getByRole("button", { name: /Execute Selected Package/i })).toBeInTheDocument();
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

  it("starts a governed run with the reviewed scope and a reference instead of a secret value", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SovereignPackageInstall />
      </QueryClientProvider>
    );

    await screen.findByText("Sovereign Installer");
    fireEvent.click(await screen.findByRole("button", { name: /Review Execution Scope/i }));
    await screen.findByText(/Scope validated — not installed/i);
    fireEvent.change(screen.getByPlaceholderText(/vault:\/\/customer\/api_secret/i), {
      target: { value: "vault://customer/prod/api-secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Execute Selected Package/i }));

    await screen.findByText("Installation Run");
    expect(screen.getAllByText(/running/i).length).toBeGreaterThanOrEqual(2);
    const request = mockFetch.mock.calls.find(([url, init]) =>
      String(url).endsWith("/api/sovereign-package/executions") && init?.method === "POST");
    expect(request).toBeDefined();
    const body = JSON.parse(String(request?.[1]?.body));
    expect(body.selectedComponentIds).toEqual(["core-node"]);
    expect(body.secretReferences).toEqual({ api_secret: "vault://customer/prod/api-secret" });
    expect(body.planDigest).toBe(mockPlan.planDigest);
    expect(body.networking).toEqual({ mode: "none" });
  });

  it("requires governed acknowledgements and sends the bounded networking contract", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SovereignPackageInstall />
      </QueryClientProvider>
    );

    await screen.findByText("Sovereign Installer");
    fireEvent.click(screen.getByTestId("button-networking-configure"));
    expect(screen.getByTestId("button-review-execution-scope")).toBeDisabled();
    fireEvent.change(screen.getByTestId("input-networking-target"), { target: { value: "edge-gateway-07" } });
    fireEvent.click(screen.getByTestId("input-operator-approved"));
    fireEvent.click(screen.getByTestId("input-rollback-acknowledged"));
    expect(screen.getByTestId("button-review-execution-scope")).toBeEnabled();
    fireEvent.click(screen.getByTestId("button-review-execution-scope"));
    await screen.findByText(/Scope validated — not installed/i);

    const request = mockFetch.mock.calls.find(([url, init]) =>
      String(url).includes("/api/sovereign-package/plans") && init?.method === "POST");
    expect(JSON.parse(String(request?.[1]?.body)).networking).toEqual({
      mode: "configure",
      target: "edge-gateway-07",
      operatorAcknowledged: true,
      rollbackAcknowledged: true,
    });
    expect(screen.getByTestId("panel-plan-networking")).toHaveTextContent("Readiness: not established");
  });

  it("distinguishes context customization from actual LoRA training", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SovereignPackageInstall />
      </QueryClientProvider>
    );

    expect(await screen.findByText("Acquire, prepare, verify, then activate")).toBeInTheDocument();
    expect(screen.getAllByText("Context / Modelfile").length).toBeGreaterThan(0);
    expect(screen.getByText("NOT TRAINED WEIGHTS")).toBeInTheDocument();
    expect(screen.getByText("MLX LoRA")).toBeInTheDocument();
    expect(screen.getByText("ACTUAL ADAPTER TRAINING")).toBeInTheDocument();
    expect(screen.getByText(/Not included: Not a complete regulatory corpus/i)).toBeInTheDocument();
  });
});
