import { useAuth } from "@/lib/authContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

export function useGetProjects() {
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";
  const query = useQuery({
    // Identity/session scoped so an account switch never reuses another user's list.
    queryKey: ["fabric-projects", auth.userId ?? null, auth.authSource ?? null, auth.apiSessionEpoch ?? null],
    enabled: ready,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/projects`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch projects");
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.some(p => !p || !Number.isSafeInteger(p.id) || p.id <= 0)) {
        throw new Error("Project list unavailable: unexpected server response");
      }
      return rows;
    },
  });
  // Disabled queries and failed refetches can retain previous successful data.
  return { ...query, data: ready && query.isSuccess ? query.data : undefined };
}

export function useGetFabricStatus(projectId: number | null) {
  const auth = useAuth();
  return useQuery({
    queryKey: ["fabric-status", projectId, auth.userId ?? null, auth.authSource ?? null, auth.apiSessionEpoch ?? null],
    staleTime: 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/projects/${projectId}/status`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch fabric status");
      return res.json();
    },
    enabled: !!projectId && auth.isSignedIn && auth.apiSessionStatus === "ready",
  });
}

export function useEnrolPartnerKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; partnerId: string; keyId: string; publicKeyPem: string; expiresAt?: string; pilotId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/partners/keys`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to enrol partner key");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
    },
  });
}

export function useDiscoverPartner() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, partnerId, pilotId }: { projectId: number; partnerId: string; pilotId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/projects/${projectId}/connections/${partnerId}/discover`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ pilotId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Discovery failed");
      }
      const data = await res.json();
      if (data.state === "INCOMPATIBLE" || data.state === "DEGRADED") {
        throw new Error(data.error || `Discovery resulted in ${data.state} state`);
      }
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
    },
  });
}

export function usePinConnection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, partnerId, pilotId, manifestDigest, keyFingerprint }: { projectId: number; partnerId: string; pilotId: string; manifestDigest: string; keyFingerprint: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/projects/${projectId}/connections/${partnerId}/pin`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ pilotId, manifestDigest, keyFingerprint }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to pin connection");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
    },
  });
}

export function useCreateDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { projectId: number; pilotId: string; recipient: string; purpose: string; classification: "PUBLIC" | "INTERNAL" | "CUI"; payload: { sha256: string; byteCount: number; reference: string }; manifestDigest: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/drafts`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create draft");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useApproveEnvelope() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId }: { projectId: number; messageId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/${messageId}/approve`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to approve envelope");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useAttachSignature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId, signature }: { projectId: number; messageId: string; signature: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/${messageId}/signature`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ signature }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to attach signature");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useQueueEnvelope() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId }: { projectId: number; messageId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/${messageId}/queue`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to queue envelope");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useDispatchEnvelope() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId }: { projectId: number; messageId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/${messageId}/dispatch`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to dispatch envelope");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function usePollAck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId }: { projectId: number; messageId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/outbox/${messageId}/poll-ack`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to poll acknowledgement");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useCreateAckDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId, disposition, reason }: { projectId: number; messageId: string; disposition: "RECEIVED" | "REJECTED" | "ACCEPTED_FOR_REVIEW"; reason?: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/inbox/${messageId}/ack-draft`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ disposition, reason }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create acknowledgement draft");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useAttachAckSignature() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId, signature }: { projectId: number; messageId: string; signature: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/inbox/${messageId}/ack-signature`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify({ signature }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to attach acknowledgement signature");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useProjectEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, messageId }: { projectId: number; messageId: string }) => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/inbox/${messageId}/project-evidence`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to project evidence");
      }
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["fabric-status", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["fabric-audit", variables.projectId] });
    },
  });
}

export function useGetFabricAudit(projectId: number | null) {
  const auth = useAuth();
  return useQuery({
    queryKey: ["fabric-audit", projectId, auth.userId ?? null, auth.authSource ?? null, auth.apiSessionEpoch ?? null],
    staleTime: 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/guardian-fabric/v1/projects/${projectId}/audit`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch fabric audit");
      return res.json();
    },
    enabled: !!projectId && auth.isSignedIn && auth.apiSessionStatus === "ready",
  });
}
