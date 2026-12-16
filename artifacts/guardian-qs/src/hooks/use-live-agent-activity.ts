import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGetAgentActivityFeedUrl, type AgentActivityFeed } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { projectInferenceTrace } from "@/lib/inference-trace";

export type ActivityState = "loading" | "current" | "stale" | "unavailable" | "session-error";
const validDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";

/** Validate the metadata contract and retain only its declared fields. */
export function projectAgentActivity(value: unknown): AgentActivityFeed {
  if (!record(value) || !validDate(value.checkedAt) || !validDate(value.from) ||
    !text(value.scope) || typeof value.hasMore !== "boolean" ||
    !Array.isArray(value.entries) || value.entries.length > 100 ||
    !Array.isArray(value.sources) || value.sources.length !== 2 ||
    !Array.isArray(value.limitations) || !value.limitations.every(text)) {
    throw new Error("Activity response unavailable");
  }
  const sources = value.sources.map(source => {
    if (!record(source) || !["api-request", "inference"].includes(String(source.id)) ||
      !["available", "unavailable"].includes(String(source.state)) ||
      !text(source.label) || !text(source.detail)) throw new Error("Activity source unavailable");
    return { id: source.id, state: source.state, label: source.label, detail: source.detail };
  });
  if (new Set(sources.map(source => source.id)).size !== 2) throw new Error("Activity source duplicated");
  const entries = value.entries.map(entry => {
    if (!record(entry) || !text(entry.id) || !text(entry.title) || !text(entry.summary) ||
      !["api-request", "inference"].includes(String(entry.source)) ||
      !["Jacob", "Jill", "SpiderClaw"].includes(String(entry.agent)) ||
      !["response-recorded", "output-recorded", "denied", "failed", "unknown"].includes(String(entry.outcome)) ||
      !(entry.occurredAt === null || validDate(entry.occurredAt)) ||
      !(entry.recordedAt === null || validDate(entry.recordedAt)) ||
      !text(entry.evidenceRef) || entry.verification !== "not-checked" ||
      typeof entry.governanceLinked !== "boolean" ||
      !(entry.durationMs === null || typeof entry.durationMs === "number" &&
        Number.isSafeInteger(entry.durationMs) && entry.durationMs >= 0)) throw new Error("Activity entry unavailable");
    return {
      id: entry.id, source: entry.source, agent: entry.agent, title: entry.title, summary: entry.summary,
      occurredAt: entry.occurredAt, recordedAt: entry.recordedAt, outcome: entry.outcome,
      evidenceRef: entry.evidenceRef, verification: entry.verification,
      durationMs: entry.durationMs, governanceLinked: entry.governanceLinked,
      ...(projectInferenceTrace(entry.execution) ? { execution: projectInferenceTrace(entry.execution) } : {}),
    };
  });
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error("Activity entry duplicated");
  return { checkedAt: value.checkedAt, from: value.from, scope: value.scope, hasMore: value.hasMore,
    entries, sources, limitations: [...value.limitations] } as AgentActivityFeed;
}

export function useLiveAgentActivity() {
  const auth = useAuth();
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(Date.now);
  const identity = JSON.stringify([auth.authSource, auth.userId, auth.apiSessionIdentity, auth.apiSessionEpoch]);
  const canRead = auth.isLoaded && auth.isSignedIn && auth.apiSessionStatus === "ready";
  const url = `${getApiBase()}${getGetAgentActivityFeedUrl({ hours: 24, limit: 100 })}`;
  const query = useQuery({
    queryKey: ["live-agent-activity", identity, url],
    enabled: canRead && !paused,
    queryFn: async ({ signal }) => {
      if (!canRead || !auth.getApiToken) throw new Error("Activity session unavailable");
      // Only the application's own API may receive this verified transport.
      if (new URL(url, window.location.href).origin !== window.location.origin) throw new Error("Activity origin unavailable");
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 10_000);
      let rejectAborted: () => void = () => {};
      try {
        const cancelled = new Promise<never>((_, reject) => {
          rejectAborted = () => reject(new Error("Activity read cancelled"));
          controller.signal.addEventListener("abort", rejectAborted, { once: true });
        });
        const token = await Promise.race([auth.getApiToken(), cancelled]);
        if (!token || signal.aborted || controller.signal.aborted) throw new Error("Activity session unavailable");
        // Match the session exchange: same-origin gateway cookies may be needed
        // to reach Preview. They never replace this verified account's bearer.
        const response = await fetch(url, { method: "GET", headers: { Authorization: `Bearer ${token}` },
          credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
        if (!response.ok) throw new Error("Activity read unavailable");
        return projectAgentActivity(await response.json());
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        controller.signal.removeEventListener("abort", rejectAborted);
      }
    },
    refetchInterval: paused ? false : 5_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    retry: false, staleTime: 0, gcTime: 0,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  const feed = canRead && !query.isError ? query.data : undefined;
  const checkedAt = feed ? Date.parse(feed.checkedAt) : NaN;
  const state: ActivityState = !auth.isLoaded || auth.apiSessionStatus === "loading" ? "loading"
    : !canRead ? "session-error"
    : query.isError ? "unavailable"
    : !feed ? "loading"
    : feed.sources.every(source => source.state === "unavailable") ? "unavailable"
    : now - checkedAt > 30_000 || checkedAt - now > 30_000 ||
      feed.sources.some(source => source.state === "unavailable") ? "stale" : "current";
  return {
    feed, state, paused, isRefreshing: query.isFetching,
    onTogglePause: () => setPaused(value => !value),
    onRefresh: () => { if (canRead) void query.refetch(); },
    onReconnect: auth.reconnectApiSession ? () => { void auth.reconnectApiSession?.(); } : undefined,
  };
}
