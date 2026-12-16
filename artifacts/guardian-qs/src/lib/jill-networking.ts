import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./authContext";
import { spiderclawRequest } from "./spiderclaw-request";
import type { JillNetworkPlan, JillNetworkResult, JillNetworkTopic } from "@workspace/api-client-react";

export type { JillNetworkPlan, JillNetworkResult, JillNetworkEvidence } from "@workspace/api-client-react";
export type NetworkTopic = JillNetworkTopic;
export interface JillGovernanceReadback {
  id: number;
  bindingValid: boolean;
  governance: "AUTHENTICATED" | "UNVERIFIED" | "UNAVAILABLE";
  receiverAdmission: "NOT_VERIFIED";
}
export interface JillNetworkActivity {
  id: number;
  created_at: string;
  route: string;
  source_kind: string;
  outcome: string;
  model: string;
  event_id: string | null;
  receipt_hash: string | null;
  prompt_hash: string;
  response_hash: string;
}

/** Same account and tools; agent appearance never supplies authority. */
export function useJillSpiderclawChannel(runningOnHub: boolean) {
  const auth = useAuth();
  const qc = useQueryClient();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId;
  const scope = JSON.stringify([auth.authSource, auth.userId, auth.apiSessionIdentity, auth.apiSessionEpoch,
    auth.isSignedIn, auth.apiSessionStatus === "error", runningOnHub]);
  const current = useRef(scope);
  current.current = scope;
  const [topic, setTopicValue] = useState<NetworkTopic>("layer2");
  const [mode, setModeValue] = useState<"reference" | "local-model">("reference");
  const [question, setQuestionValue] = useState("");
  const [consent, setConsent] = useState(false);
  const setTopic = useCallback((value: NetworkTopic) => { setTopicValue(value); setConsent(false); }, []);
  const setMode = useCallback((value: "reference" | "local-model") => { setModeValue(value); setConsent(false); }, []);
  const setQuestion = useCallback((value: string) => { setQuestionValue(value); setConsent(false); }, []);
  const [exchange, setExchange] = useState<{ scope: string; result: JillNetworkResult } | null>(null);
  const [failure, setFailure] = useState<{ scope: string; message: string } | null>(null);
  const [pendingScope, setPendingScope] = useState<string | null>(null);
  const [readback, setReadback] = useState<{ scope: string; id: number; data?: JillGovernanceReadback; error?: string } | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const activeVerification = useRef<AbortController | null>(null);

  useEffect(() => {
    setQuestion("");
    setConsent(false);
    setExchange(null);
    setFailure(null);
    setPendingScope(null);
    setReadback(null); setVerifying(null);
    return () => {
      const controller = activeRequest.current;
      activeRequest.current = null;
      controller?.abort();
      activeVerification.current?.abort();
      activeVerification.current = null;
    };
  }, [scope]);

  const catalog = useQuery({
    queryKey: ["jill-network-catalog", scope],
    enabled: ready,
    queryFn: ({ signal }) => spiderclawRequest<{ plans: JillNetworkPlan[] }>("/jill/networking/catalog", { signal }),
    staleTime: 300_000,
    retry: false,
  });
  const historyKey = ["jill-spiderclaw-channel", scope];
  const history = useQuery({
    queryKey: historyKey,
    enabled: ready,
    queryFn: ({ signal }) => spiderclawRequest<{ rows: JillNetworkActivity[] }>(
      "/agent/inference-audit?route=sc-jill%2Fnetworking%2F&limit=30", { signal, cache: "no-store" }),
    refetchInterval: 30_000,
    retry: false,
  });
  const plans = ready ? catalog.data?.plans ?? [] : [];
  const plan = plans.find((item) => item.id === topic) ?? null;
  const canSend = ready && !!plan && pendingScope !== scope
    && ((runningOnHub && mode === "reference") || (consent && question.trim().length > 0 && question.length <= 2000));

  const send = useCallback(async () => {
    if (!canSend || !plan || activeRequest.current) return;
    const issuedScope = scope;
    setFailure(null);
    setPendingScope(issuedScope);
    setExchange(null);
    setReadback(null);
    const controller = new AbortController();
    activeRequest.current = controller;
    try {
      const result = await spiderclawRequest<JillNetworkResult>(runningOnHub
        ? "/jill/networking/guidance" : "/jill/networking/cloud-guidance", {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(runningOnHub ? {
          topic, mode,
          ...(mode === "local-model" ? { question: question.trim(), approvedNonCui: consent } : {}),
        } : { topic, question: question.trim(), approvedNonCui: consent }),
      });
      if (current.current !== issuedScope) return;
      setExchange({ scope: issuedScope, result });
      window.dispatchEvent(new Event("spiderclaw-audit-updated"));
    } catch (error) {
      if (current.current === issuedScope && !controller.signal.aborted)
        setFailure({ scope: issuedScope, message: error instanceof Error ? error.message : "Guidance request failed." });
    } finally {
      if (current.current === issuedScope) {
        setPendingScope(null);
        void qc.invalidateQueries({ queryKey: ["jill-spiderclaw-channel", issuedScope] });
      }
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }, [canSend, plan, scope, runningOnHub, topic, mode, question, consent, pendingScope, qc]);

  const visibleResult = exchange?.scope === scope ? exchange.result : null;
  const recordId = visibleResult?.evidence?.id;
  const verifyGovernance = async () => {
    if (!ready || !Number.isSafeInteger(recordId) || recordId! < 1 || activeVerification.current) return;
    const id = recordId!, issuedScope = scope;
    const controller = new AbortController(); activeVerification.current = controller;
    setReadback(null); setVerifying(`${scope}:${id}`);
    try {
      const data = await spiderclawRequest<JillGovernanceReadback>(`/agent/inference-audit?verifyId=${id}`, {
        signal: controller.signal, cache: "no-store", redirect: "error",
      });
      if (data.id !== id || typeof data.bindingValid !== "boolean" ||
          !["AUTHENTICATED", "UNVERIFIED", "UNAVAILABLE"].includes(data.governance) ||
          data.receiverAdmission !== "NOT_VERIFIED" || (data.governance === "AUTHENTICATED" && !data.bindingValid))
        throw new Error("Invalid governance readback; no verification is claimed.");
      if (current.current === issuedScope && !controller.signal.aborted) setReadback({ scope: issuedScope, id, data });
    } catch (error) {
      if (current.current === issuedScope && !controller.signal.aborted) setReadback({
        scope: issuedScope, id, error: error instanceof Error ? error.message : "Governance verification unavailable.",
      });
    } finally {
      if (current.current === issuedScope) setVerifying(null);
      if (activeVerification.current === controller) activeVerification.current = null;
    }
  };
  return {
    ready, runningOnHub, plans, plan, topic, setTopic, mode, setMode, question, setQuestion, consent, setConsent,
    canSend, busy: pendingScope === scope, send,
    result: visibleResult,
    verifyGovernance,
    verifying: verifying === `${scope}:${recordId}`,
    governanceReadback: readback?.scope === scope && readback.id === recordId ? readback : null,
    sendError: failure?.scope === scope ? failure.message : null,
    catalogLoading: catalog.isLoading, catalogError: ready && catalog.error ? "Networking guidance could not be loaded. No device state is inferred." : null,
    retryCatalog: () => catalog.refetch(),
    history: ready ? history.data?.rows ?? [] : [],
    historyLoading: ready && history.isLoading,
    historyError: ready && history.error ? "Activity readback failed. Retry to read your retained metadata." : null,
    refreshHistory: () => ready ? history.refetch() : Promise.resolve(),
  };
}
