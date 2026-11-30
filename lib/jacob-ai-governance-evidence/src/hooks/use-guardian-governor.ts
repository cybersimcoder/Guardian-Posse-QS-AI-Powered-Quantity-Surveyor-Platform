import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import type { GuardianGovernorApproval, GuardianGovernorProposal } from '@workspace/api-client-react';

const basePath = '/api/guardian-governor';

export interface GuardianAgent {
  id: number;
  projectId: number;
  agentId: string;
  metadata: Record<string, any> | null;
  status: 'active' | 'revoked';
  revokedAt: string | null;
  createdAt: string;
}

export interface GuardianTool {
  id: number;
  projectId: number;
  toolId: string;
  actionScopes: string[];
  status: 'active' | 'revoked';
  revokedAt: string | null;
  createdAt: string;
}

export interface GuardianPolicy {
  id: number;
  projectId: number;
  version: number;
  digest: string;
  document: {
    allowedAgentIds: string[];
    allowedToolActions: Record<string, string[]>;
    riskByAction: Record<string, 'low' | 'medium' | 'high' | 'critical'>;
    approvalRequired: Record<string, boolean>;
    maxPayloadBytes: number;
    engineeringMathRules?: unknown[];
    taskResourceRules?: {
      agentId: string; toolId: 'echo.record'; action: 'record'; taskId: string; resourceIds: string[];
    }[];
  };
  enabled: boolean;
  createdAt: string;
}

export type GuardianProposal = GuardianGovernorProposal;
export type GuardianApproval = GuardianGovernorApproval;

async function fetchApi(path: string, options?: RequestInit) {
  const headers = apiHeaders(options?.headers as Record<string, string>);
  if (!headers.Authorization) throw new Error('Connect your verified API session before loading Governor records.');
  const res = await fetch(`${getApiBase()}${basePath}${path}`, {
    ...options,
    credentials: 'omit', cache: 'no-store', headers,
  });
  if (!res.ok) {
    let err = 'An error occurred';
    try {
      const data = await res.json();
      err = data.error || err;
    } catch {}
    throw new Error(`${err} (HTTP ${res.status})`);
  }
  return res.json();
}

// Agents
export function useGuardianAgents(projectId: number) {
  const scope = useSessionScope();
  return useQuery<{ ok: boolean; agents: GuardianAgent[] }>({
    queryKey: ['guardian-governor', 'agents', projectId, scope],
    queryFn: ({ signal }) => fetchApi(`/agents?projectId=${projectId}`, { signal }),
    enabled: !!projectId && scope !== 'anonymous',
    staleTime: 0,
    refetchInterval: 15000,
  });
}

export function useCreateGuardianAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; agentId: string; metadata?: Record<string, any> }) => {
      return fetchApi(`/agents`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'agents', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useRevokeGuardianAgent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; agentId: string }) => {
      return fetchApi(`/agents/${encodeURIComponent(data.agentId)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ projectId: data.projectId }),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'agents', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

// Tools
export function useGuardianTools(projectId: number) {
  const scope = useSessionScope();
  return useQuery<{ ok: boolean; tools: GuardianTool[] }>({
    queryKey: ['guardian-governor', 'tools', projectId, scope],
    queryFn: ({ signal }) => fetchApi(`/tools?projectId=${projectId}`, { signal }),
    enabled: !!projectId && scope !== 'anonymous',
    staleTime: 0,
    refetchInterval: 15000,
  });
}

export function useCreateGuardianTool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; toolId: string; actionScopes: string[] }) => {
      return fetchApi(`/tools`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'tools', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useRevokeGuardianTool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; toolId: string }) => {
      return fetchApi(`/tools/${encodeURIComponent(data.toolId)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ projectId: data.projectId }),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'tools', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

// Policies
export function useGuardianPolicies(projectId: number) {
  const scope = useSessionScope();
  return useQuery<{ ok: boolean; policies: GuardianPolicy[] }>({
    queryKey: ['guardian-governor', 'policies', projectId, scope],
    queryFn: ({ signal }) => fetchApi(`/policies?projectId=${projectId}`, { signal }),
    enabled: !!projectId && scope !== 'anonymous',
    staleTime: 0,
    refetchInterval: 15000,
  });
}

export function useCreateGuardianPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      projectId: number;
      document: Omit<GuardianPolicy['document'], 'enabled'>;
    }) => {
      return fetchApi(`/policies`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'policies', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useActivateGuardianPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; version: number }) => {
      return fetchApi(`/policies/${data.version}/activate`, {
        method: 'POST',
        body: JSON.stringify({ projectId: data.projectId }),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'policies', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

// Propose & Execute
export function useProposeAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; proposalId: string; agentId: string; toolId: string; action: string; payload: any }) => {
      return fetchApi(`/proposals`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useApproveAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; proposalId: string; approverEmail?: string }) => {
      return fetchApi(`/approvals`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useExecuteAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; proposalId: string; leaseId: string; payload: any }) => {
      return fetchApi(`/execute`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSettled: (_, __, variables) => {
      queryClient.invalidateQueries({ queryKey: ['guardian-governor', 'proposals', variables.projectId] });
    },
  });
}

export function useExportGuardianEvidence() {
  return useMutation({
    mutationFn: async (data: { projectId: number }) => {
      const res = await fetch(`${getApiBase()}${basePath}/evidence?projectId=${data.projectId}`, {
        headers: apiHeaders(),
      });
      if (!res.ok) {
        let err = 'Export failed';
        try {
          const body = await res.json();
          err = body.error || err;
        } catch {}
        throw new Error(err);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `guardian-governor-evidence-${data.projectId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }
  });
}

export function useGuardianProposals(projectId: number) {
  const scope = useSessionScope();
  return useQuery<{ ok: boolean; proposals: GuardianProposal[] }>({
    queryKey: ['guardian-governor', 'proposals', projectId, scope],
    queryFn: ({ signal }) => fetchApi(`/proposals?projectId=${projectId}`, { signal }),
    enabled: !!projectId && scope !== 'anonymous',
    staleTime: 0,
    refetchInterval: 10000,
  });
}
