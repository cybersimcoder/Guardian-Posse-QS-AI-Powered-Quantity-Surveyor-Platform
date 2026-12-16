import { getToken } from '@/lib/auth';
import { useQuery as useActorQuery, useMutation, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useSessionScope } from '@/lib/cyberSourcesApi';

/** Retained nuclear evidence is never reused across signed-in principals. */
function useQuery<T = any>(options: UseQueryOptions<T>) {
  const scope = useSessionScope();
  return useActorQuery({ ...options, queryKey: [...options.queryKey, scope],
    enabled: scope !== 'anonymous' && options.enabled !== false });
}

const getHeaders = () => {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

export const apiFetch = async (path: string, options: RequestInit = {}) => {
  let res: Response;
  const deadline = AbortSignal.timeout(45_000);
  try {
    res = await fetch(`/api${path}`, {
      ...options,
      signal: options.signal ? AbortSignal.any([options.signal, deadline]) : deadline,
      headers: { ...getHeaders(), ...options.headers }
    });
  } catch (error) {
    if (deadline.aborted) throw new Error('The evidence request timed out. No readiness result is available. Retry or check source connectivity.');
    throw error;
  }
  if (!res.ok) {
    let msg = `Evidence request failed (HTTP ${res.status})`;
    try {
      const err = await res.json();
      msg = err.error || msg;
    } catch {}
    if (res.status === 401) msg = 'Your API session is unavailable or expired. Sign in again before loading evidence.';
    throw new Error(msg);
  }
  return res.json();
};

export const useFrameworks = () => useQuery({
  queryKey: ['nuclear', 'frameworks'],
  retry: false,
  queryFn: () => apiFetch('/compliance-foundation/frameworks')
});

export const usePilots = (projectId: number) => {
  const scope = useSessionScope();
  return useQuery({
  queryKey: ['nuclear', 'pilots', projectId, scope],
  retry: false,
  queryFn: () => apiFetch(`/compliance-foundation/pilots/${projectId}`),
  enabled: scope !== 'anonymous' && !!projectId,
  refetchInterval: 30_000,
}); };

export const useCreatePilot = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; systemName: string; systemBoundary: string }) =>
      apiFetch('/compliance-foundation/pilots', {
        method: 'POST',
        body: JSON.stringify(data)
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilots', variables.projectId] });
    }
  });
};

export const usePilotStatus = (pilotId: number | null, frameworkVersionIds: number[] = []) => useQuery({
  queryKey: ['nuclear', 'pilot-status', pilotId, [...frameworkVersionIds].sort((a, b) => a - b).join(',')],
  retry: false,
  queryFn: () => apiFetch(`/compliance-foundation/pilots/${pilotId}/status${frameworkVersionIds.length
    ? `?frameworkVersionIds=${[...frameworkVersionIds].sort((a, b) => a - b).join(',')}` : ''}`),
  enabled: !!pilotId
});

export const useExportPilot = () => {
  return useMutation({
    mutationFn: (pilotId: number) => apiFetch(`/compliance-foundation/pilots/${pilotId}/export`)
  });
};

export const useMakeApplicability = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, requirementId, decision, rationale }: { pilotId: number, requirementId: number, decision: string, rationale: string }) =>
      apiFetch(`/compliance-foundation/pilots/${pilotId}/applicability`, {
        method: 'POST',
        body: JSON.stringify({ requirementId, decision, rationale })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useImplementationStatement = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, applicabilityId, statement, ownerActorId }: { pilotId: number, applicabilityId: number, statement: string, ownerActorId: string }) =>
      apiFetch(`/compliance-foundation/applicability/${applicabilityId}/implementation`, {
        method: 'POST',
        body: JSON.stringify({ statement, ownerActorId })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useVerifyEvidence = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, applicabilityId, outcome, findings, verificationMethod, validUntil, evidenceReferenceId }: { pilotId: number, applicabilityId: number, outcome: string, findings: string, verificationMethod?: string, validUntil?: string, evidenceReferenceId?: number }) =>
      apiFetch(`/compliance-foundation/applicability/${applicabilityId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ outcome, findings, verificationMethod, validUntil, evidenceReferenceId })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useReviewVerification = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, verificationId, decision, rationale }: { pilotId: number, verificationId: number, decision: string, rationale: string }) =>
      apiFetch(`/compliance-foundation/verifications/${verificationId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, rationale })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useAddPoam = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, applicabilityId, ownerActorId, dueDate, description }: { pilotId: number, applicabilityId: number, ownerActorId: string, dueDate: string, description: string }) =>
      apiFetch(`/compliance-foundation/applicability/${applicabilityId}/poam`, {
        method: 'POST',
        body: JSON.stringify({ ownerActorId, dueDate, description })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useClosePoam = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pilotId, poamId, closureEvidenceReferenceId }: { pilotId: number, poamId: number, closureEvidenceReferenceId: number }) =>
      apiFetch(`/compliance-foundation/poam/${poamId}/close`, {
        method: 'POST',
        body: JSON.stringify({ closureEvidenceReferenceId })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useRefreshPilotStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, pilotId }: { projectId: number, pilotId: number }) =>
      apiFetch(`/nuclear-evidence-broker/projects/${projectId}/pilots/${pilotId}/refresh`, { method: 'POST' }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status', variables.pilotId] });
    }
  });
};

export const useBrokerSources = () => useQuery({
  queryKey: ['nuclear', 'broker', 'sources'],
  retry: false,
  queryFn: () => apiFetch('/nuclear-evidence-broker/sources')
});

export const usePendingProposals = (projectId: number | null) => useQuery({
  queryKey: ['nuclear', 'broker', 'proposals', projectId],
  queryFn: () => apiFetch(`/nuclear-evidence-broker/projects/${projectId}/proposals`),
  enabled: !!projectId,
  retry: false, refetchInterval: 30_000
});

export const useCollectionProjects = () => {
  const scope = useSessionScope();
  return useQuery({
  queryKey: ['nuclear', 'collection-projects', scope],
  queryFn: () => apiFetch('/projects'),
  enabled: scope !== 'anonymous',
  refetchInterval: 30_000,
  retry: false
}); };

export const useCollectionArtifacts = (projectId: number | null) => {
  const scope = useSessionScope();
  return useQuery({
  queryKey: ['nuclear', 'collection-artifacts', scope, projectId],
  queryFn: () => apiFetch(`/cmmc-hub/evidence/artifacts?projectId=${projectId}`),
  enabled: scope !== 'anonymous' && !!projectId, retry: false, staleTime: 0
}); };

export const useOwnProposals = (projectId: number | null) => useQuery({
  queryKey: ['nuclear', 'broker', 'own-proposals', projectId],
  queryFn: () => apiFetch(`/nuclear-evidence-broker/projects/${projectId}/proposals?view=mine`),
  enabled: !!projectId, retry: false, refetchInterval: 30_000
});

export const useQualifyCollection = () => useMutation({
  mutationFn: (data: Record<string, unknown>) => apiFetch('/nuclear-evidence-broker/qualify', {
    method: 'POST', body: JSON.stringify(data)
  })
});

export const useProposeEvidence = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) =>
      apiFetch('/nuclear-evidence-broker/proposals', {
        method: 'POST',
        body: JSON.stringify(data)
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'broker', 'proposals', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'broker', 'own-proposals', variables.projectId] });
    }
  });
};

export const useReviewProposal = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, decision, projectId }: { proposalId: string, decision: string, projectId: number }) =>
      apiFetch(`/nuclear-evidence-broker/proposals/${proposalId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision })
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'broker', 'proposals', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'broker', 'own-proposals', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'pilot-status'] });
    }
  });
};

export const useImportFrameworks = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch('/compliance-foundation/catalog/import-existing', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['nuclear', 'frameworks'] });
    }
  });
};
