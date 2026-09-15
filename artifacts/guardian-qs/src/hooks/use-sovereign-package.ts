import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const API = getApiBase();

export type ManifestComponent = { 
  id: string; 
  name: string; 
  description: string; 
  version: string;
  optional?: boolean;
  dependencies: string[]; 
  platforms: string[];
  architecture: string[];
  deliveryMode: string;
  settings: string[];
  secretReferences: string[];
  readinessProbes: Array<Record<string, unknown>>;
  trainingCapability: { supported: boolean; detail: string };
};

export type ManifestPlatform = { id: string; name: string; architectures: string[] };
export type ManifestProvider = { id: string; name: string; defaultModel: string };
export type ManifestRegulation = { id: string; name: string; description: string; version?: string; status?: string; source?: string; supersession?: string };
export type ManifestDiscipline = {
  id: string;
  name: string;
  description: string;
  regulationPackIds: string[];
  guidance: Array<{ id: string; title: string; publisher: string; version: string; status: string }>;
  exclusions: string[];
  recommendedModelId: string;
};
export type ManifestModel = {
  id: string;
  name: string;
  runtime: string;
  modelRef: string;
  license: string;
  source: string;
  sourceKind: string;
  allowlisted: boolean;
  expectedSizeGb: number;
  architecture: string;
  integrityScope: string;
  training: { context: boolean; lora: boolean; hardware: string[]; detail: string };
};

export type Manifest = {
  manifestVersion: string;
  packageId: string;
  title: string;
  minimumDiskGb: number;
  requiredTools: string[];
  supportMatrix?: Record<string, {
    sharedRuntimeComponentIds: string[];
    nativeServiceComponentIds?: string[];
    nativePackageComponentIds?: string[];
    separateDesktopComponentIds: string[];
    stagedComponentIds?: string[];
    unsupportedComponentIds: string[];
    detail: string;
  }>;
  platforms: ManifestPlatform[];
  providers: ManifestProvider[];
  regulationPacks: ManifestRegulation[];
  disciplines?: ManifestDiscipline[];
  models?: ManifestModel[];
  components: ManifestComponent[];
};

export type ComponentSupportMode = "shared-runtime" | "native-service" | "native-package" | "separate-desktop" | "staged" | "unsupported";
export type ComponentSupport = { supported: boolean; mode: ComponentSupportMode; detail: string };

export function resolveComponentDependencyClosure(manifest: Manifest, requestedIds: string[]): string[] {
  const byId = new Map(manifest.components.map(component => [component.id, component]));
  const resolved = new Set<string>();
  const visiting = new Set<string>();

  const include = (id: string) => {
    if (resolved.has(id)) return;
    if (visiting.has(id)) throw new Error(`Circular component dependency detected at ${id}`);
    const component = byId.get(id);
    if (!component) throw new Error(`Unknown component dependency: ${id}`);
    visiting.add(id);
    for (const dependencyId of component.dependencies) include(dependencyId);
    visiting.delete(id);
    resolved.add(id);
  };

  for (const id of requestedIds) include(id);
  return manifest.components.filter(component => resolved.has(component.id)).map(component => component.id);
}

export function getComponentSupport(
  manifest: Manifest,
  component: Pick<ManifestComponent, "id" | "name" | "platforms" | "architecture" | "deliveryMode">,
  platform: string,
  architecture: string,
): ComponentSupport {
  const matrix = manifest.supportMatrix?.[`${platform}/${architecture}`];
  if (matrix?.unsupportedComponentIds.includes(component.id)) {
    return {
      supported: false,
      mode: "unsupported",
      detail: `${component.name} has no verified ${platform}/${architecture} delivery and readiness path.`,
    };
  }
  if (matrix?.sharedRuntimeComponentIds.includes(component.id)) {
    return { supported: true, mode: "shared-runtime", detail: "Identity-bound shared runtime" };
  }
  if (matrix?.nativeServiceComponentIds?.includes(component.id)) {
    return { supported: true, mode: "native-service", detail: "Verified native service package; activation and pairing remain separate." };
  }
  if (matrix?.nativePackageComponentIds?.includes(component.id)) {
    return { supported: true, mode: "native-package", detail: "Verified native package with component-owned activation and readiness checks." };
  }
  if (matrix?.separateDesktopComponentIds.includes(component.id)) {
    return { supported: true, mode: "separate-desktop", detail: "Verified separate desktop package" };
  }
  if (matrix?.stagedComponentIds?.includes(component.id)) {
    return { supported: true, mode: "staged", detail: "Verified package; separate host activation required" };
  }
  const declared = component.platforms.includes(platform) && component.architecture.includes(architecture);
  if (declared) {
    const mode: ComponentSupportMode = component.deliveryMode === "desktop-archive"
      ? "separate-desktop"
      : component.deliveryMode === "native-service"
        ? "native-service"
      : component.deliveryMode === "native-package"
        ? "native-package"
      : component.deliveryMode === "package-archive"
        ? "staged"
        : "shared-runtime";
    return { supported: true, mode, detail: "Supported for this target" };
  }
  return { supported: false, mode: "unsupported", detail: `Unavailable on ${platform}/${architecture}` };
}

export type ModelPreparation = {
  id: string;
  disciplineId: string;
  modelId: string;
  mode: "online" | "offline";
  trainingMode: "context" | "lora";
  status: "PLANNED" | "PREFLIGHT_FAILED" | "READY_TO_EXECUTE" | "RUNNING" | "CUSTOMIZED" | "TRAINED" | "ACTIVE" | "ROLLED_BACK" | "FAILED";
  stage: string;
  request: Record<string, any>;
  preflight: Record<string, any>;
  receipt: Record<string, any> | null;
  command?: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};
export type ModelTarget = {
  id: string;
  name: string;
  keyFingerprint: string;
  status: "ACTIVE";
  enrolledAt: string;
};

async function parsedError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  return new Error(typeof data.error === "string" ? data.error : fallback);
}

function useVerifiedHeaders() {
  const { getApiToken } = useAuth();
  return async (extra?: Record<string, string>) => {
    const headers = apiHeaders(extra);
    if (headers.Authorization) return headers;
    const token = await getApiToken?.();
    return token
      ? { ...headers, Authorization: `Bearer ${token}` }
      : headers;
  };
}

export type ProviderConfig = {
  id: string;
  isConfigured: boolean;
  model: string;
  baseUrl?: string;
  maskedKey?: string;
  lastTested?: string;
  status: "ok" | "error" | "untested";
};

export type PlanResponse = {
  manifestVersion: string;
  planDigest: string;
  mode: string;
  target: { platform: string; architecture: string };
  selectedComponents: { id: string; name: string }[];
  prerequisites: string[];
  requiredSettings: string[];
  secretReferences: string[];
  postInstallActions: string[];
  trainingPosture: Array<{ componentId: string; supported: boolean; detail: string }>;
  readinessStatus: "planned";
  readiness: {
    status: "NOT_READY";
    detail: string;
  };
  criticalDemonstration: {
    schema: string;
    demoVersion: string;
    evidenceClass: string;
    targetReadinessEstablished: false;
    independentCertification: false;
    reportHash: string;
    passed: boolean;
    receipts: Array<{
      candidateId: "GP-MEZA-01" | "GP-MEZA-02" | "GP-MEZA-03" | "GP-MEZA-04";
      decision: string;
      reasons: string[];
      receiptHash: string;
    }>;
  };
  installCommand: string | null;
  nextAction?: string;
  networking?: NetworkingPlan;
};

export type NetworkingMode = "none" | "discovery" | "configure";
export type NetworkingRequest = {
  mode: NetworkingMode;
  target?: string;
  operatorAcknowledged?: boolean;
  rollbackAcknowledged?: boolean;
};
export type NetworkingPlan = NetworkingRequest & {
  pairing?: { status?: string; detail?: string };
  readiness?: { status?: string; detail?: string };
  detail?: string;
};

export type ExecutionComponentState = "queued" | "running" | "installed" | "skipped" | "failed" | "staged" | "unsupported";
export type ExecutionRunState = "queued" | "running" | "completed" | "failed" | "cancelled";
export type ExecutionComponent = {
  id: string;
  name: string;
  selected: boolean;
  dependency: boolean;
  status: ExecutionComponentState;
  detail: string;
  startedAt?: string | null;
  finishedAt?: string | null;
};
export type ExecutionRun = {
  runId: string;
  state: ExecutionRunState;
  mode: "online" | "offline";
  target: { platform: string; architecture: string };
  provider: string | null;
  regulationPacks: string[];
  requestedComponentIds: string[];
  includedComponentIds: string[];
  scopeDigest: string;
  components: ExecutionComponent[];
  logs: string;
  currentComponentId: string | null;
  cancelRequested: boolean;
  receipt: Record<string, any> | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  networking?: NetworkingPlan;
};

export function useSovereignManifest() {
  const verifiedHeaders = useVerifiedHeaders();
  return useQuery({
    queryKey: ["sovereign-package", "manifest"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/manifest`, { headers: await verifiedHeaders() });
      if (!res.ok) {
        throw await parsedError(res, "Failed to fetch manifest");
      }
      return res.json() as Promise<Manifest>;
    },
    retry: false
  });
}

export function useSovereignProviders() {
  const verifiedHeaders = useVerifiedHeaders();
  return useQuery({
    queryKey: ["sovereign-package", "providers"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/providers`, { headers: await verifiedHeaders() });
      if (!res.ok) {
        throw await parsedError(res, "Failed to fetch providers");
      }
      const data = await res.json();
      return (data.providers || []) as ProviderConfig[];
    },
    retry: false
  });
}

export function useUpdateProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ provider, data }: { provider: string; data: { apiKey?: string; model: string; baseUrl?: string } }) => {
      const res = await fetch(`${API}/api/sovereign-package/providers/${provider}`, {
        method: "PUT",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        throw new Error("Failed to update provider");
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sovereign-package", "providers"] });
    }
  });
}

export function useTestProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (provider: string) => {
      const res = await fetch(`${API}/api/sovereign-package/providers/${provider}/test`, {
        method: "POST",
        headers: apiHeaders()
      });
      if (!res.ok) {
        throw new Error("Failed to test provider");
      }
      const data = await res.json();
      if (data.success === false || data.reachable === false) {
        throw new Error(data.error || "Provider test failed or unreachable");
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sovereign-package", "providers"] });
    }
  });
}

export function useDeleteProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (provider: string) => {
      const res = await fetch(`${API}/api/sovereign-package/providers/${provider}`, {
        method: "DELETE",
        headers: apiHeaders()
      });
      if (!res.ok) {
        throw new Error("Failed to delete provider");
      }
      return res.status === 204 ? null : res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sovereign-package", "providers"] });
    }
  });
}

export function useGeneratePlan() {
  return useMutation({
    mutationFn: async (data: {
      mode: "online" | "offline";
      selectedComponentIds: string[];
      target: { platform: string; architecture: string };
      provider?: string;
      regulationPacks?: string[];
      networking: NetworkingRequest;
    }) => {
      const res = await fetch(`${API}/api/sovereign-package/plans`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        throw new Error("Failed to generate plan");
      }
      return res.json() as Promise<PlanResponse>;
    }
  });
}

export function useExecutionRuns() {
  return useQuery({
    queryKey: ["sovereign-package", "executions"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/executions`, { headers: apiHeaders() });
      if (!res.ok) throw await parsedError(res, "Failed to load package execution runs");
      const data = await res.json();
      return (data.runs ?? []) as ExecutionRun[];
    },
    retry: false,
    refetchOnMount: true,
  });
}

export function useExecutionRun(runId: string | null) {
  return useQuery({
    queryKey: ["sovereign-package", "execution", runId],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/executions/${runId}`, { headers: apiHeaders() });
      if (!res.ok) throw await parsedError(res, "Failed to load package execution");
      const data = await res.json();
      return data.run as ExecutionRun;
    },
    enabled: Boolean(runId),
    retry: false,
    refetchInterval: query => {
      const state = query.state.data?.state;
      return state === "queued" || state === "running" ? 1500 : false;
    },
  });
}

export function useCreateExecution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      mode: "online" | "offline";
      selectedComponentIds: string[];
      target: { platform: string; architecture: string };
      provider?: string;
      regulationPacks?: string[];
      networking: NetworkingRequest;
      secretReferences?: Record<string, string>;
      planDigest?: string;
    }) => {
      const res = await fetch(`${API}/api/sovereign-package/executions`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await parsedError(res, "Failed to start package execution");
      const response = await res.json();
      return response.run as ExecutionRun;
    },
    onSuccess: run => {
      qc.setQueryData(["sovereign-package", "execution", run.runId], run);
      qc.invalidateQueries({ queryKey: ["sovereign-package", "executions"] });
    },
  });
}

export function useCancelExecution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (runId: string) => {
      const res = await fetch(`${API}/api/sovereign-package/executions/${runId}/cancel`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) throw await parsedError(res, "Failed to cancel package execution");
      const response = await res.json();
      return response.run as ExecutionRun;
    },
    onSuccess: run => {
      qc.setQueryData(["sovereign-package", "execution", run.runId], run);
      qc.invalidateQueries({ queryKey: ["sovereign-package", "executions"] });
    },
  });
}

export function useModelPreparations() {
  return useQuery({
    queryKey: ["sovereign-package", "preparations"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/preparations`, { headers: apiHeaders() });
      if (!res.ok) throw await parsedError(res, "Failed to load model preparations");
      const data = await res.json();
      return (data.preparations ?? []) as ModelPreparation[];
    },
    retry: false,
    refetchInterval: query => query.state.data?.some(item => item.status === "RUNNING") ? 2500 : false,
  });
}

export function useModelTargets() {
  return useQuery({
    queryKey: ["sovereign-package", "model-targets"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/model-targets`, { headers: apiHeaders() });
      if (!res.ok) throw await parsedError(res, "Failed to load approved model targets");
      const data = await res.json();
      return (data.targets ?? []) as ModelTarget[];
    },
    retry: false,
  });
}

function preparationMutation<T>(path: (input: T) => string, method = "POST") {
  return function usePreparationMutation() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: async (input: T) => {
        const res = await fetch(`${API}/api/sovereign-package/${path(input)}`, {
          method,
          headers: { ...apiHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!res.ok) throw await parsedError(res, "Model preparation operation failed");
        return res.json();
      },
      onSuccess: () => qc.invalidateQueries({ queryKey: ["sovereign-package", "preparations"] }),
    });
  };
}

export const useCreateModelPreparation = preparationMutation<{
  disciplineId: string;
  modelId: string;
  mode: "online" | "offline";
  trainingMode: "context" | "lora";
  regulationPackIds: string[];
  guidanceIds: string[];
  target: { platform: string; architecture: string };
  targetId: string;
  modelSha256?: string;
  corpusApproval?: { approved: boolean; approvalId: string; corpusSha256: string; metadataSha256: string };
  evaluation?: { passed: boolean; reportId: string; score: number; metadataSha256: string };
}>(() => "preparations");

export const usePreparationPreflight = preparationMutation<{
  id: string;
  hardware: boolean;
  storage: boolean;
  runtime: boolean;
  networkMode: boolean;
}>(input => `preparations/${input.id}/preflight`);

export const useExecutePreparation = preparationMutation<{ id: string }>(input => `preparations/${input.id}/execute`);
export const useImportPreparationReceipt = preparationMutation<{ id: string; receipt: Record<string, any> }>(input => `preparations/${input.id}/receipt`);
export const useActivatePreparation = preparationMutation<{ id: string; operatorNote?: string }>(input => `preparations/${input.id}/activate`);
export const useRollbackPreparation = preparationMutation<{ id: string; operatorNote?: string }>(input => `preparations/${input.id}/rollback`);
