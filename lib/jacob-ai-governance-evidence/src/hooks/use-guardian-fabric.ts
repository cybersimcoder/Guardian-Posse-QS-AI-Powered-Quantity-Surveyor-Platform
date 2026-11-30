import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getApiBase, apiHeaders } from '@/lib/api';

const basePath = '/api/guardian-fabric/v1';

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

export function useFabricStatus(projectId: number) {
  return useQuery({
    queryKey: ['fabric', 'status', projectId],
    queryFn: () => fetchApi(`/projects/${projectId}/status`),
    enabled: !!projectId,
  });
}

export function useFabricAudit(projectId: number) {
  return useQuery({
    queryKey: ['fabric', 'audit', projectId],
    queryFn: () => fetchApi(`/projects/${projectId}/audit`),
    enabled: !!projectId,
  });
}

export function useFabricEnrollKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; partnerId: string; keyId: string; publicKeyPem: string; expiresAt?: string; pilotId: string }) =>
      fetchApi(`/partners/keys`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
    },
  });
}

export function useFabricRevokeKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; partnerId: string; keyId: string }) =>
      fetchApi(`/projects/${data.projectId}/partners/${data.partnerId}/keys/${data.keyId}/revoke`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
    },
  });
}

export function useFabricDiscover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; partnerId: string; pilotId: string }) =>
      fetchApi(`/projects/${data.projectId}/connections/${data.partnerId}/discover`, {
        method: 'POST',
        body: JSON.stringify({ pilotId: data.pilotId }),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
    },
  });
}

export function useFabricPin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; partnerId: string; pilotId: string; manifestDigest: string; keyFingerprint: string }) =>
      fetchApi(`/projects/${data.projectId}/connections/${data.partnerId}/pin`, {
        method: 'POST',
        body: JSON.stringify({ pilotId: data.pilotId, manifestDigest: data.manifestDigest, keyFingerprint: data.keyFingerprint }),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
    },
  });
}

export function useFabricCreateDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; pilotId: string; recipient: string; purpose: string; classification: 'PUBLIC' | 'INTERNAL' | 'CUI'; payload: { sha256: string; byteCount: number; reference: string }; manifestDigest: string }) =>
      fetchApi(`/outbox/drafts`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricApprove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/outbox/${data.messageId}/approve`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricSignature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string; signature: string }) =>
      fetchApi(`/outbox/${data.messageId}/signature`, {
        method: 'POST',
        body: JSON.stringify({ signature: data.signature }),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricQueue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/outbox/${data.messageId}/queue`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/outbox/${data.messageId}/dispatch`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricPollAck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/outbox/${data.messageId}/poll-ack`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricReplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/outbox/${data.messageId}/replay`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricAckDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string; disposition: 'RECEIVED' | 'REJECTED' | 'ACCEPTED_FOR_REVIEW'; reason?: string }) =>
      fetchApi(`/inbox/${data.messageId}/ack-draft`, {
        method: 'POST',
        body: JSON.stringify({ disposition: data.disposition, reason: data.reason }),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricAckSignature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string; signature: string }) =>
      fetchApi(`/inbox/${data.messageId}/ack-signature`, {
        method: 'POST',
        body: JSON.stringify({ signature: data.signature }),
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}

export function useFabricProjectEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { projectId: number; messageId: string }) =>
      fetchApi(`/inbox/${data.messageId}/project-evidence`, {
        method: 'POST',
      }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['fabric', 'status', variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ['fabric', 'audit', variables.projectId] });
    },
  });
}
