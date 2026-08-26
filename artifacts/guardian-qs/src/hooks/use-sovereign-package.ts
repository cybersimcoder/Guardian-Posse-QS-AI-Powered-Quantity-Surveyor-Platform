import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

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
export type ManifestRegulation = { id: string; name: string; description: string };

export type Manifest = {
  manifestVersion: string;
  packageId: string;
  title: string;
  minimumDiskGb: number;
  requiredTools: string[];
  platforms: ManifestPlatform[];
  providers: ManifestProvider[];
  regulationPacks: ManifestRegulation[];
  components: ManifestComponent[];
};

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
  installCommand: string | null;
  nextAction?: string;
};

export function useSovereignManifest() {
  return useQuery({
    queryKey: ["sovereign-package", "manifest"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/manifest`, { headers: apiHeaders() });
      if (!res.ok) {
        throw new Error("Failed to fetch manifest");
      }
      return res.json() as Promise<Manifest>;
    },
    retry: false
  });
}

export function useSovereignProviders() {
  return useQuery({
    queryKey: ["sovereign-package", "providers"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/sovereign-package/providers`, { headers: apiHeaders() });
      if (!res.ok) {
        throw new Error("Failed to fetch providers");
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
