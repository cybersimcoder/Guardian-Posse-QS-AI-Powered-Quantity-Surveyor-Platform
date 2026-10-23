import { getToken } from '@/lib/auth';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const getHeaders = () => {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

export const apiFetch = async (path: string, options: RequestInit = {}) => {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { ...getHeaders(), ...options.headers }
  });
  if (!res.ok) {
    let msg = 'API error';
    try {
      const err = await res.json();
      msg = err.error || msg;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
};

export const useFrameworks = () => useQuery({
  queryKey: ['nuclear', 'frameworks'],
  queryFn: () => apiFetch('/compliance-foundation/frameworks')
});

export const usePilots = (projectId: number) => useQuery({
  queryKey: ['nuclear', 'pilots', projectId],
  queryFn: () => apiFetch(`/compliance-foundation/pilots/${projectId}`),
  enabled: !!projectId
});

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
  queryFn: () => apiFetch('/nuclear-evidence-broker/sources')
});

export const usePendingProposals = (projectId: number | null) => useQuery({
  queryKey: ['nuclear', 'broker', 'proposals', projectId],
  queryFn: () => apiFetch(`/nuclear-evidence-broker/projects/${projectId}/proposals`),
  enabled: !!projectId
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
