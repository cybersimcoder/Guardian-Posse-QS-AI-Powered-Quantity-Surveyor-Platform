import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { evidenceSession } from "@/lib/hubAgentEvidenceClient";
import { learningRequest, evidenceArray, type LearningSession } from "@/lib/governedLearningClient";
export const GovernedLearningSessionContext = createContext<LearningSession | null>(null);
function useSession() { return useContext(GovernedLearningSessionContext) ?? evidenceSession(false); }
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
  currentCandidateDisposition?: LearningCandidate["disposition"] | "unavailable";
  integrity?: "checksum-verified" | "unverifiable";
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

export function useCandidates() {
  const session = useSession();
  return useQuery({
    queryKey: ["governed-learning", session.key, "candidates"],
    retry: false, staleTime: 5000, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const data = await learningRequest(session, "/candidates", undefined, signal);
      return {
        candidates: evidenceArray<LearningCandidate>(data, "candidates"),
        sources: (data.sources ?? []) as Array<{ source: string; state: "available" | "unavailable" }>,
      };
    },
  });
}

export function useReviewCandidate() {
  const qc = useQueryClient();
  const session = useSession();
  return useMutation({
    mutationFn: async ({
      id,
      disposition,
      reason,
      expectedDisposition,
    }: {
      id: string;
      disposition: "approved-for-preparation" | "rejected";
      reason?: string;
      expectedDisposition?: LearningCandidate["disposition"];
    }) => {
      return learningRequest(session, `/candidates/${encodeURIComponent(id)}/review`, { disposition, reason, expectedDisposition });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["governed-learning", session.key] });
      qc.invalidateQueries({ queryKey: ["operational-convergence-summary", session.key] });
    },
  });
}

export function usePosturePacks() {
  const session = useSession();
  return useQuery({
    queryKey: ["governed-learning", session.key, "posture-packs"],
    retry: false, staleTime: 5000, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const data = await learningRequest(session, "/posture-packs", undefined, signal);
      return evidenceArray<PosturePack>(data, "packs");
    },
  });
}

export function useCreatePosturePack() {
  const qc = useQueryClient();
  const session = useSession();
  return useMutation({
    mutationFn: async (payload: { candidateId: string; targetId: string }) => {
      return learningRequest(session, "/posture-packs", payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["governed-learning", session.key] });
      qc.invalidateQueries({ queryKey: ["operational-convergence-summary", session.key] });
    },
  });
}

export function useCompressionTrials() {
  const session = useSession();
  return useQuery({
    queryKey: ["governed-learning", session.key, "compression-trials"],
    retry: false, staleTime: 5000, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const data = await learningRequest(session, "/compression-trials", undefined, signal);
      return evidenceArray<CompressionTrial>(data, "trials");
    },
  });
}

export function useCreateCompressionTrial() {
  const qc = useQueryClient();
  const session = useSession();
  return useMutation({
    mutationFn: async (packId: string) => {
      return learningRequest(session, `/posture-packs/${encodeURIComponent(packId)}/compression-trials`, {});
    },
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["governed-learning", session.key, "compression-trials"],
      });
      qc.invalidateQueries({ queryKey: ["operational-convergence-summary", session.key] });
    },
  });
}

export function useBundleCensus() {
  const session = useSession();
  return useQuery({
    queryKey: ["governed-learning", session.key, "bundle-census"],
    retry: false,
    queryFn: async ({ signal }) => {
      return (await learningRequest(session, "/bundle-census", undefined, signal)) as BundleCensus;
    },
  });
}

export function useLearningTargets() {
  const session = useSession();
  return useQuery({
    queryKey: ["governed-learning", session.key, "targets"],
    retry: false, staleTime: 5000, refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const result = await learningRequest(session, "/targets", undefined, signal);
      return {
        targets: evidenceArray<{ id: string; name: string; fingerprint: string; status: string }>(result, "targets"),
        permissions: result.permissions as { canReview: boolean; canStage: boolean },
        state: result.state as "available" | "unavailable", reason: result.reason as string | undefined,
      };
    },
  });
}
