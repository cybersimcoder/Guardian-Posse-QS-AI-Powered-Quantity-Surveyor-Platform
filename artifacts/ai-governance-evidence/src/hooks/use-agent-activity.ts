import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';

const basePath = '/api/agent-activity/v1';

export type ObservabilityLevel = 'GATEWAY_OBSERVED' | 'VENDOR_REPORTED' | 'IMPORT_REPORTED' | 'INTERNAL_OBSERVED' | 'NOT_PROVIDED';

// Full detail
export interface AgentActivityEventFull {
  id: number;
  project_id: number;
  tenant_id: string;
  source_id: string;
  event_id: string;
  run_id: string;
  action_id: string;
  correlation_id: string | null;
  occurred_at: string;
  received_at: string;
  vendor: string;
  product: string;
  initiating_user_id: string | null;
  initiating_agent_id: string | null;
  provider: string | null;
  model: string | null;
  model_version: string | null;
  action_type: string;
  purpose: string | null;
  classification: string | null;
  policy_decision: string | null;
  policy_metadata: Record<string, string> | null;
  approval_id: string | null;
  approval_metadata: Record<string, string> | null;
  target_ref: string | null;
  tool_ref: string | null;
  api_ref: string | null;
  document_ref: string | null;
  prompt_sha256: string | null;
  prompt_bytes: number | null;
  input_sha256: string | null;
  input_bytes: number | null;
  output_sha256: string | null;
  output_bytes: number | null;
  result_sha256: string | null;
  result_bytes: number | null;
  status: string | null;
  latency_ms: number | null;
  error_code: string | null;
  observability: ObservabilityLevel;
  predecessor_hash: string | null;
  coverage_limitations: string[];
  stream_sequence: number;
  chain_hash: string;
  canonical_digest: string;
}

// Brief detail for list
export interface AgentActivityEventBrief {
  event_id: string;
  run_id: string;
  action_id: string;
  occurred_at: string;
  received_at: string;
  source_id: string;
  vendor: string;
  product: string;
  initiating_agent_id: string | null;
  provider: string | null;
  model: string | null;
  model_version: string | null;
  action_type: string;
  status: string | null;
  observability: ObservabilityLevel;
  chain_hash: string;
}

export interface AgentActivityFilters {
  from?: string;
  to?: string;
  runId?: string;
  agentId?: string;
  vendor?: string;
  model?: string;
  actionType?: string;
  status?: string;
  observability?: string;
}

export interface CoverageHealthRoute {
  sourceId: string;
  route: string;
  status: 'INSTRUMENTED' | 'PARTIAL' | 'SCOPE_REQUIRED' | 'NOT_INSTRUMENTED' | 'NOT_OBSERVED';
  allTime: {
    invocationCount: number;
    scopedInvocationCount: number;
    eventCount: number;
    failedEventCount: number;
    lastInvocationAt: string | null;
    lastEventAt: string | null;
    lastErrorCode: string | null;
  };
  selectedRange: {
    eventCount: number;
    failedEventCount: number;
    lastEventAt: string | null;
    limitations: Record<string, number>;
  };
}

export interface CoverageHealthResponse {
  checkedAt: string;
  allTime: {
    chainVerification: {
      valid: boolean;
      invalidEventCount: number;
    };
  };
  selectedRange: {
    from: string | null;
    to: string | null;
    runs: {
      missingStart: number;
      missingTerminal: number;
    };
  };
  routes: CoverageHealthRoute[];
}

export interface LedgerResponse {
  events: AgentActivityEventBrief[];
  limit: number;
  offset: number;
}

export interface VerifyResponse {
  valid: boolean;
  eventCount: number;
  failures: string[];
}

export interface SourceKey {
  sourceId: string;
  vendor: string;
  product: string;
  ingestionMode: string;
  keyId: string;
  fingerprint: string;
  active: boolean;
  revokedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

async function fetchApi(path: string, options?: RequestInit) {
  const res = await fetch(`${getApiBase()}${basePath}${path}`, {
    ...options,
    headers: apiHeaders(options?.headers as Record<string, string>),
  });
  if (!res.ok) {
    let err = 'An error occurred';
    try {
      const data = await res.json();
      err = data.error || err;
    } catch {}
    throw new Error(err);
  }
  return res.json();
}

export function useAgentActivityCoverageHealth(projectId: number, filters: AgentActivityFilters) {
  return useQuery<CoverageHealthResponse>({
    queryKey: ['agent-activity', 'coverage-health', projectId, filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(filters)) {
        if (v) params.append(k, v);
      }
      return fetchApi(`/projects/${projectId}/coverage-health?${params.toString()}`);
    },
    enabled: !!projectId,
  });
}

export function useAgentActivityLedger(projectId: number, filters: AgentActivityFilters) {
  return useQuery<LedgerResponse>({
    queryKey: ['agent-activity', 'events', projectId, filters],
    queryFn: async () => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(filters)) {
        if (v) params.append(k, v);
      }
      return fetchApi(`/projects/${projectId}/events?${params.toString()}`);
    },
    enabled: !!projectId,
  });
}

export function useAgentActivityEvent(projectId: number, eventId: string | null) {
  return useQuery<AgentActivityEventFull>({
    queryKey: ['agent-activity', 'event', projectId, eventId],
    queryFn: () => fetchApi(`/projects/${projectId}/events/${eventId}`),
    enabled: !!projectId && !!eventId,
  });
}

export function useAgentActivityVerify(projectId: number) {
  return useQuery<VerifyResponse>({
    queryKey: ['agent-activity', 'verify', projectId],
    queryFn: () => fetchApi(`/projects/${projectId}/verify`),
    enabled: !!projectId,
    refetchInterval: 30000,
  });
}

export function useAgentActivitySourceKeys(projectId: number) {
  return useQuery<{ sources: SourceKey[] }>({
    queryKey: ['agent-activity', 'sources', projectId],
    queryFn: () => fetchApi(`/projects/${projectId}/sources`),
    enabled: !!projectId,
  });
}

export function useAgentActivityEnrollSourceKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; sourceId: string; publicKeyPem: string; vendor: string; product: string }) => {
      const payload = {
        sourceId: data.sourceId,
        vendor: data.vendor,
        product: data.product,
        ingestionMode: 'GATEWAY',
        keyId: `key-${Date.now()}`,
        publicKeyPem: data.publicKeyPem,
      };
      return fetchApi(`/projects/${data.projectId}/sources`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['agent-activity', 'sources', variables.projectId] });
    }
  });
}

export function useAgentActivityRevokeSourceKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; sourceId: string; keyId: string }) => {
      return fetchApi(`/projects/${data.projectId}/sources/${data.sourceId}/keys/${data.keyId}/revoke`, {
        method: 'POST'
      });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['agent-activity', 'sources', variables.projectId] });
    }
  });
}

export function useAgentActivityExport() {
  return useMutation({
    mutationFn: async (data: { projectId: number; filters: AgentActivityFilters }) => {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(data.filters)) {
        if (v) params.append(k, v);
      }
      const res = await fetch(`${getApiBase()}${basePath}/projects/${data.projectId}/export?${params.toString()}`, {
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
      a.download = `ai-activity-ledger-${data.projectId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }
  });
}
