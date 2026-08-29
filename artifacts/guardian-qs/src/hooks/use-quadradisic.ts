import { useMutation, useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";

export interface QuadradisicRequest {
  requestId: string;
  actionType: "inference" | "compliance-analysis" | "decommissioning-analysis" | "evidence-synthesis";
  modelScope: string;
  target: string;
  inputDigest: string;
  selectedTier: "pi-arm" | "cuda" | "rocm" | "gaudi";
  resourceBudget: "ultra-edge" | "edge-server" | "workstation-gpu" | "hpc-node" | "hpc-cluster";
  policyVersion: "QGX-POLICY-2026-08";
}

export interface QuadradisicResponse {
  ok: true;
  actionId: string;
  requestId: string;
  authorized: boolean;
  replayed: boolean;
  proofNote: string;
  decision: {
    decision: "allowed" | "denied";
    logicalRequestDigest: string;
    tierAttestationDigest: string;
    decisionDigest: string;
    receiptDigest: string;
    quorum: number;
    requiredQuorum: number;
    issuedAt: string;
    freshUntil: string;
    votes: Array<{
      role: string;
      agentId: string;
      source: "server-policy";
      allowed: boolean;
      reason: string;
    }>;
  };
  receipt: {
    rowId: number;
    integrity: { keyed: boolean; valid: boolean | null; alg: string };
  } | null;
  chainVerification: { valid: boolean };
  offlineVerification: { valid: boolean; fresh: boolean; reason: string };
}

export interface GovernanceFeedResponse {
  quadradisicDecisions: Array<{
    recordedAt: string;
    authorized: boolean;
    quorum: number;
    requiredQuorum: number;
    keyed: boolean;
  }>;
}

export function useQuadradisicGovern() {
  return useMutation<QuadradisicResponse, Error, QuadradisicRequest>({
    mutationFn: async (data) => {
      const res = await fetch(`${getApiBase()}/api/quadradisic/govern`, {
        method: "POST",
        headers: apiHeaders(),
        credentials: "include",
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Governance request failed");
      return json;
    },
  });
}

export function useGovernanceFeed() {
  return useQuery<GovernanceFeedResponse>({
    queryKey: ["governance-feed"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/ai-governer/governance-feed`, {
        headers: apiHeaders(),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch feed");
      return res.json();
    },
    refetchInterval: 10000,
  });
}

export async function downloadQuadradisicReceipt(rowId: number): Promise<void> {
  const response = await fetch(`${getApiBase()}/api/quadradisic/receipt/${rowId}/export`, {
    headers: apiHeaders(),
    credentials: "include",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? "Receipt export failed");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `quadradisic-receipt-${rowId}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
