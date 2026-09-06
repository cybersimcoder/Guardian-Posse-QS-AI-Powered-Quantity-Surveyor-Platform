import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

export function useGetProjects() {
  return useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/projects`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch projects");
      return res.json();
    },
  });
}

export function useGetPilots(projectId: number) {
  return useQuery({
    queryKey: ["pilots", projectId],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots/${projectId}`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch pilots");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreatePilot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; systemName: string; systemBoundary: string }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to create pilot");
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["pilots", variables.projectId] });
    },
  });
}

export function useGetPilotStatus(pilotId: number) {
  return useQuery({
    queryKey: ["pilot-status", pilotId],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots/${pilotId}/status`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch pilot status");
      return res.json();
    },
    enabled: !!pilotId,
  });
}

export function useGetFrameworks() {
  return useQuery({
    queryKey: ["compliance-frameworks"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/frameworks`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch frameworks");
      return res.json();
    },
  });
}

/** Source custody metadata only; this endpoint never returns publisher bytes. */
export function useCmmcL2SourceCustody() {
  return useQuery({
    queryKey: ["cmmc-l2-source-custody"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/cmmc-l2/source-custody`, { headers: apiHeaders(), credentials: "include" });
      if (!res.ok) throw new Error("Failed to load CMMC source custody");
      return res.json();
    },
  });
}

export function useImportCmmcL2Sources() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/cmmc-l2/import`, { method: "POST", headers: apiHeaders(), credentials: "include" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "CMMC import failed");
      return res.json();
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["cmmc-l2-source-custody"] }); queryClient.invalidateQueries({ queryKey: ["compliance-frameworks"] }); },
  });
}

export function useReverifyCmmcL2Sources() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/cmmc-l2/reverify`, { method: "POST", headers: apiHeaders(), credentials: "include" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "CMMC reverification failed");
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cmmc-l2-source-custody"] }),
  });
}

export function useGetFrameworkRequirements(frameworkKey: string) {
  return useQuery({
    queryKey: ["framework-requirements", frameworkKey],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/frameworks/${frameworkKey}/requirements`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch framework requirements");
      return res.json();
    },
    enabled: !!frameworkKey,
  });
}

export function useCreateApplicability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ pilotId, data }: { pilotId: number; data: { requirementId: number; decision: string; rationale: string } }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots/${pilotId}/applicability`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save applicability");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["pilot-status", variables.pilotId] });
    },
  });
}

export function useCreateVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ applicabilityId, data }: { applicabilityId: number; data: { outcome: string; findings: string; verificationMethod?: string; evidenceReferenceId?: number; validUntil?: string } }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/applicability/${applicabilityId}/verify`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save verification");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["pilot-status"] });
    },
  });
}

export function useReviewVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ verificationId, data }: { verificationId: number; data: { decision: string; rationale: string } }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/verifications/${verificationId}/review`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save review");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pilot-status"] });
    },
  });
}

export function useCreatePoam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ applicabilityId, data }: { applicabilityId: number; data: { ownerActorId: string; dueDate: string; description: string } }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/applicability/${applicabilityId}/poam`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create POAM");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pilot-status"] });
    },
  });
}

export function useClosePoam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ poamId, data }: { poamId: number; data: { closureEvidenceReferenceId: number } }) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/poam/${poamId}/close`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to close POAM");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pilot-status"] });
    },
  });
}

export function useExportPilot() {
  return useMutation({
    mutationFn: async (pilotId: number) => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots/${pilotId}/export`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to export pilot");
      return res.json();
    },
  });
}

export function useGetBrokerSources() {
  return useQuery({
    queryKey: ["broker-sources"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/nuclear-evidence-broker/sources`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch broker sources");
      return res.json();
    },
  });
}

export function useProposeEvidence() {
  return useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`${getApiBase()}/api/nuclear-evidence-broker/proposals`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to propose evidence");
      }
      return res.json();
    },
  });
}


export function useGetPilotEvidence(pilotId: number | null) {
  return useQuery({
    queryKey: ["pilot-evidence", pilotId],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/compliance-foundation/pilots/${pilotId}/evidence`, { headers: apiHeaders(), credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch evidence");
      return res.json();
    },
    enabled: !!pilotId,
  });
}
