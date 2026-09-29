import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";

export type HubEvidence = {
  capturedAt: string;
  nucleus: {
    state: "available" | "unavailable";
    totalNodes: number | null;
    truncated: boolean;
    nodes: Array<{
      role: "encoder" | "decoder" | "other";
      active: boolean;
      heartbeatStatus: "recent" | "stale" | "never";
      lastHeartbeatAt: string | null;
      sessionsTotal: number | null;
      blocksTotal: number | null;
      latestReceipt: null | {
        type: string;
        eventTs: string;
        verification: "verified" | "failed" | "unknown";
        failedBlocksCount: number | null;
        chainValid: boolean | null;
        compressionRatio: number | null;
      };
    }>;
  };
  inference: {
    state: "available" | "unavailable";
    total: number | null;
    events: Array<{
      createdAt: string;
      kind: "rag" | "relay-chat" | "command-proposer" | "briefing" | "other";
      flagged: boolean;
      durationMs: number | null;
      tokenCount: number | null;
    }>;
  };
};

export type EvidenceStatus = "loading" | "ready" | "error" | "signin" | "limited" | "offline";

function validPayload(value: unknown): value is HubEvidence {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<HubEvidence>;
  return typeof v.capturedAt === "string"
    && !!v.nucleus && ["available", "unavailable"].includes(v.nucleus.state)
    && Array.isArray(v.nucleus.nodes)
    && typeof v.nucleus.truncated === "boolean"
    && !!v.inference && ["available", "unavailable"].includes(v.inference.state)
    && Array.isArray(v.inference.events);
}

export function useLocalHubEvidence() {
  const [data, setData] = useState<HubEvidence | null>(null);
  const [status, setStatus] = useState<EvidenceStatus>(LOCAL_HUB_MODE ? "loading" : "offline");
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!LOCAL_HUB_MODE) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const token = localStorage.getItem("platform_token");
    if (!token) {
      setData(null);
      setStatus("signin");
      setCheckedAt(null);
      return;
    }
    setStatus(current => current === "ready" ? current : "loading");
    try {
      const response = await fetch(`${API_BASE}platform/hub-evidence`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (controller.signal.aborted || localStorage.getItem("platform_token") !== token) return;
      if (response.status === 401) {
        localStorage.removeItem("platform_token");
        localStorage.removeItem("platform_user");
        setData(null);
        setCheckedAt(null);
        setStatus("signin");
        return;
      }
      if (response.status === 403) {
        setData(null);
        setCheckedAt(null);
        setStatus("limited");
        return;
      }
      if (!response.ok) throw new Error("unavailable");
      const body: unknown = await response.json();
      if (!validPayload(body)) throw new Error("invalid response");
      if (controller.signal.aborted || localStorage.getItem("platform_token") !== token) return;
      setData(body);
      setCheckedAt(Date.now());
      setStatus("ready");
    } catch {
      if (controller.signal.aborted || localStorage.getItem("platform_token") !== token) return;
      setData(null);
      setCheckedAt(null);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!LOCAL_HUB_MODE) return;
    void refresh();
    const interval = window.setInterval(() => { void refresh(); }, 30_000);
    return () => { window.clearInterval(interval); request.current?.abort(); };
  }, [refresh]);

  return { data, status, checkedAt, refresh };
}