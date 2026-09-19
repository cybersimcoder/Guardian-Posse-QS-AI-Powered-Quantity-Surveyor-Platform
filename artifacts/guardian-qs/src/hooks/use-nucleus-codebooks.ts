import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

export interface CodebookRecord {
  artifactDigest: string;
  codebookId: string;
  algorithm: string;
  state: "candidate" | "approved_evaluation" | "active_evaluation" | "retired" | "revoked";
  trainingMode: "synthetic-baseline" | "approved-local-corpus";
  sourceDigest: string;
  sourceManifestDigest: string | null;
  sourceFileCount: number;
  sourceBytes: number;
  approvalId: string | null;
  signerFingerprint: string;
  createdAt: string;
  createdBy: string;
  approvedAt: string | null;
  approvedBy: string | null;
  activatedAt: string | null;
  activatedBy: string | null;
  retiredAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
}

export interface NucleusStatus {
  schema: string;
  product: {
    name: string;
    productionProfile: string;
    codebookProfile: string;
  };
  readiness: {
    productionLossless: string;
    codebookMode: "not_configured" | "candidate" | "approved_evaluation" | "active_evaluation" | "revoked";
    productionPromotionAllowed: boolean;
    reason?: string;
  };
  trust: {
    signatureAlgorithm: string;
    trustedPublicKeyConfigured: boolean;
    trustedSignerFingerprint: string | null;
    signedPayloadContract: string;
  };
  activeCodebook: CodebookRecord | null;
  codebooks: CodebookRecord[];
  policy: {
    codebooksAreEncryptionKeys: boolean;
    aiCanAuthorizeLifecycleChanges: boolean;
    activationRequiresNamedSuperAdmin: boolean;
    codebookModeIsProductionCertified: boolean;
  };
}

const API_BASE = getApiBase();
const QUERY_KEY = ["nucleus", "codebooks", "status"];

export function useNucleusStatus() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/nucleus/codebooks/status`, {
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch Nucleus status");
      return res.json() as Promise<NucleusStatus>;
    },
    refetchInterval: 5000,
  });
}

export function useSubmitCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { artifact: unknown; signature: string }) => {
      const res = await fetch(`${API_BASE}/api/nucleus/codebooks/candidates`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useApproveCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (digest: string) => {
      const res = await fetch(`${API_BASE}/api/nucleus/codebooks/${digest}/approve`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useActivateCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (digest: string) => {
      const res = await fetch(`${API_BASE}/api/nucleus/codebooks/${digest}/activate`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useRevokeCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ digest, reason }: { digest: string; reason: string }) => {
      const res = await fetch(`${API_BASE}/api/nucleus/codebooks/${digest}/revoke`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}
