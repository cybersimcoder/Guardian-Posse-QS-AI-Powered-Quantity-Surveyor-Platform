import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';

function cuiApiBase(): string {
  const dedicated = import.meta.env.VITE_CUI_ENCLAVE_URL?.trim();
  return dedicated ? dedicated.replace(/\/$/, '') : getApiBase();
}

async function parseResponse(res: Response, fallback: string) {
  if (res.ok) return res.json();
  const body = await res.json().catch(() => null) as { error?: string; code?: string } | null;
  throw new Error(body?.code ?? body?.error ?? fallback);
}

async function post(path: string, body?: unknown) {
  const res = await fetch(`${cuiApiBase()}${path}`, {
    method: 'POST',
    headers: apiHeaders(),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return parseResponse(res, 'CUI enclave operation failed');
}

export function useCuiStatus() {
  return useQuery({
    queryKey: ['cui-status'],
    queryFn: async () => {
      const res = await fetch(`${cuiApiBase()}/api/cui-exchange/status`, { headers: apiHeaders() });
      return parseResponse(res, 'CUI enclave unavailable');
    },
    refetchInterval: 15000,
  });
}

export function useCuiPosture() {
  return useQuery({
    queryKey: ['cui-enclave-posture'],
    queryFn: async () => {
      const res = await fetch(`${cuiApiBase()}/api/enclave/status`, { headers: apiHeaders() });
      return parseResponse(res, 'Enclave posture unavailable');
    },
    refetchInterval: 15000,
  });
}

export function useCuiDocuments() {
  return useQuery({
    queryKey: ['cui-documents'],
    queryFn: async () => {
      const res = await fetch(`${cuiApiBase()}/api/cui-exchange/documents`, { headers: apiHeaders() });
      return parseResponse(res, 'Failed to fetch documents');
    },
  });
}

export function useCuiTransfers() {
  return useQuery({
    queryKey: ['cui-transfers'],
    queryFn: async () => {
      const res = await fetch(`${cuiApiBase()}/api/cui-exchange/transfers`, { headers: apiHeaders() });
      return parseResponse(res, 'Failed to fetch transfers');
    },
  });
}

export function useCuiRecipients() {
  return useQuery({
    queryKey: ['cui-recipients'],
    queryFn: async () => {
      const res = await fetch(`${cuiApiBase()}/api/cui-exchange/recipients`, { headers: apiHeaders() });
      return parseResponse(res, 'Failed to fetch recipients');
    },
  });
}

export function useIngestDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { filename: string; mimeType: string; content: string; purpose: string }) => {
      return post('/api/cui-exchange/documents', payload);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-documents'] })
  });
}

export function useApproveAnalysis() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return post(`/api/cui-exchange/documents/${id}/approve-analysis`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-documents'] })
  });
}

export function useMapDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return post(`/api/cui-exchange/documents/${id}/map`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-documents'] })
  });
}

export function useReviewDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, decision, rationale }: { id: string; decision: 'accepted'|'rejected'; rationale: string }) => {
      return post(`/api/cui-exchange/documents/${id}/review`, { decision, rationale });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-documents'] })
  });
}

export function useSealDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return post(`/api/cui-exchange/documents/${id}/seal`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-documents'] })
  });
}

export function useTransferDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, recipientId, purpose }: { id: string; recipientId: string; purpose: string }) => {
      return post(`/api/cui-exchange/documents/${id}/transfer`, { recipientId, purpose });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cui-documents'] });
      qc.invalidateQueries({ queryKey: ['cui-transfers'] });
    }
  });
}

export function useRevokeTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return post(`/api/cui-exchange/transfers/${id}/revoke`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cui-documents'] });
      qc.invalidateQueries({ queryKey: ['cui-transfers'] });
    }
  });
}

export function useRotateKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      return post('/api/cui-exchange/rotate-key');
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cui-status'] })
  });
}

export function useAcknowledgeTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => post(`/api/cui-exchange/transfers/${id}/ack`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cui-documents'] });
      qc.invalidateQueries({ queryKey: ['cui-transfers'] });
      qc.invalidateQueries({ queryKey: ['cui-status'] });
    },
  });
}

export async function exportEvidence(id: string, filename: string) {
  const res = await fetch(`${cuiApiBase()}/api/cui-exchange/documents/${id}/evidence-export`, {
    headers: apiHeaders()
  });
  const data = await parseResponse(res, 'Failed to export evidence');
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}-evidence.json`;
  a.click();
  URL.revokeObjectURL(url);
}
