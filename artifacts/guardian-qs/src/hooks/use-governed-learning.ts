import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
export type LearningCandidate = {
  candidateId: string;
  ownerScope: string;
  sourceClass: string;
  sourceType: string;
  sourceId: string;
  evidenceStatus:
    | "hash-recorded"
    | "receipt-recorded"
    | "cryptographically-verified"
    | "curated-reference"
    | "unavailable";
  evidenceRefs: string[];
  dataHash: string | null;
  configHash: string | null;
  modelHash: string | null;
  sourceDigest: string;
  disposition:
    | "awaiting-review"
    | "approved-for-preparation"
    | "rejected"
    | "not-evidence-of-correctness";
  reviewRecord: any | null;
};

export type PosturePack = {
  packId: string;
  candidateId: string;
  targetId: string;
  targetFingerprint: string;
  candidateDigest: string;
  sourceDigest: string;
  receiptState: "STAGED";
  readiness: "NOT_OBSERVED" | "OBSERVED_READY";
  linkedPreparationId: string | null;
  canonicalStagedBytesHash: string;
  createdAt?: string;
};

export type CompressionTrial = {
  trialId: string;
  packId: string;
  algorithm: string;
  codecFingerprint: string;
  originalBytes: number;
  compressedBytes: number;
  bytesSaved: number;
  strategy: string;
  originalSha256: string;
  compressedSha256: string;
  roundTrip: "passed" | "failed";
  trialReceipt: {
    trialCompressedSha256: string;
    byteForByteRoundTrip: true;
    deliveryStatus: "NOT_DELIVERED";
    claimScope: string;
  } | null;
  createdAt?: string;
};

export type BundleCensus = {
  state: "observed" | "unavailable";
  observedAt: string | null;
  reason?: string;
  report?: {
    total: { bytes: number; files: number };
    categories: Record<string, { bytes: number; files: number }>;
    targets: Array<{ path: string; bytes: number; files: number }>;
    largestContributors: Array<{ path: string; bytes: number }>;
  };
};

const API = getApiBase();

export function useCandidates() {
  return useQuery({
    queryKey: ["governed-learning", "candidates"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/governed-learning/candidates`, {
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load candidates");
      const data = await res.json();
      return (data.candidates || []) as LearningCandidate[];
    },
  });
}

export function useReviewCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      disposition,
    }: {
      id: string;
      disposition: "approved-for-preparation" | "rejected";
    }) => {
      const res = await fetch(
        `${API}/api/governed-learning/candidates/${id}/review`,
        {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({ disposition }),
        }
      );
      if (!res.ok) throw new Error("Failed to review candidate");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["governed-learning", "candidates"] });
    },
  });
}

export function usePosturePacks() {
  return useQuery({
    queryKey: ["governed-learning", "posture-packs"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/governed-learning/posture-packs`, {
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load posture packs");
      const data = await res.json();
      return (data.packs || []) as PosturePack[];
    },
  });
}

export function useCreatePosturePack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { candidateId: string; targetId: string }) => {
      const res = await fetch(`${API}/api/governed-learning/posture-packs`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create posture pack");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["governed-learning", "posture-packs"] });
    },
  });
}

export function useCompressionTrials() {
  return useQuery({
    queryKey: ["governed-learning", "compression-trials"],
    queryFn: async () => {
      const res = await fetch(
        `${API}/api/governed-learning/compression-trials`,
        { headers: apiHeaders() }
      );
      if (!res.ok) throw new Error("Failed to load compression trials");
      const data = await res.json();
      return (data.trials || []) as CompressionTrial[];
    },
  });
}

export function useCreateCompressionTrial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (packId: string) => {
      const res = await fetch(
        `${API}/api/governed-learning/posture-packs/${packId}/compression-trials`,
        {
          method: "POST",
          headers: apiHeaders(),
        }
      );
      if (!res.ok) throw new Error("Failed to start compression trial");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["governed-learning", "compression-trials"],
      });
    },
  });
}

export function useBundleCensus() {
  return useQuery({
    queryKey: ["governed-learning", "bundle-census"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/governed-learning/bundle-census`, {
        headers: apiHeaders(),
      });
      if (!res.ok) {
        if (res.status === 404) return { state: "unavailable" } as BundleCensus;
        throw new Error("Failed to load bundle census");
      }
      return (await res.json()) as BundleCensus;
    },
  });
}
