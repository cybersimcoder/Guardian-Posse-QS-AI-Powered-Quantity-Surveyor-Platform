import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGetLandingTelemetryUrl } from "@workspace/api-client-react";
import { z } from "zod";
import { getApiBase } from "@/lib/api";
import { deriveLinkState, LANDING_TELEMETRY_POLL_MS, LANDING_TELEMETRY_STALE_MS } from "./use-landing-telemetry";

const timestamp = z.string().refine(value => Number.isFinite(Date.parse(value)));
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
// Read only fields used here. In particular, do not retain event IDs, free-text
// labels, receipt material, response-review records or unknown/private fields.
const publicSnapshot = z.object({
  schemaVersion: z.literal("gp.public-telemetry.v1"),
  generatedAt: timestamp,
  startedAt: timestamp,
  windowSeconds: z.number().positive().max(3600),
  environment: z.enum(["Sandbox API host", "Platform API host"]),
  scope: z.string().max(2000),
  runtime: z.object({ uptimeSeconds: count }),
  sources: z.array(z.object({
    id: z.enum(["cybersecurity", "governance", "rtos"]),
    count,
    state: z.enum(["active", "stale", "awaiting_events"]),
    lastObservedAt: timestamp.nullable(),
  })).max(3),
  events: z.array(z.object({
    kind: z.enum(["cybersecurity", "governance", "rtos"]),
    occurredAt: timestamp,
    decision: z.string().max(100),
  })).max(20),
});

export interface JillCloudSnapshot {
  generatedAt: string;
  observationStartedAt: string;
  windowSeconds: number;
  environment: "Sandbox API host" | "Platform API host";
  collectionScope: "durable" | "process" | "unreported";
  uptimeSeconds: number;
  observationCount: number;
  sourceState: "active" | "stale" | "awaiting_events";
  lastObservedAt: string | null;
  responses: { observedAt: string; status: number }[];
}

export function projectJillCloudTelemetry(input: unknown): JillCloudSnapshot {
  const parsed = publicSnapshot.parse(input);
  if (new Set(parsed.sources.map(source => source.id)).size !== parsed.sources.length)
    throw new Error("Duplicate public observation source");
  const source = parsed.sources.find(item => item.id === "cybersecurity");
  if (!source) throw new Error("API response source unavailable");
  const responses = parsed.events.filter(event => event.kind === "cybersecurity").map(event => {
    if (!/^HTTP [2-5]\d{2}$/.test(event.decision)) throw new Error("Invalid HTTP observation");
    return { observedAt: event.occurredAt, status: Number(event.decision.slice(5)) };
  });
  if (responses.length > source.count || (source.count > 0 && !source.lastObservedAt))
    throw new Error("Inconsistent public observation window");
  return {
    generatedAt: parsed.generatedAt, observationStartedAt: parsed.startedAt,
    windowSeconds: parsed.windowSeconds, environment: parsed.environment,
    collectionScope: parsed.scope.startsWith("Approved metadata from the shared durable 15-minute publication window.")
      ? "durable" : parsed.scope.startsWith("Live metadata-only observations from this API process since startup;")
        ? "process" : "unreported",
    uptimeSeconds: parsed.runtime.uptimeSeconds, observationCount: source.count,
    sourceState: source.state, lastObservedAt: source.lastObservedAt, responses,
  };
}

export const JILL_SOURCE_FRESH_MS = 150_000;
export type JillCloudState = "loading" | "failed" | "stale" | "empty" | "current";

async function readPublicSnapshot(endpoint: string, signal: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  else signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 10_000);
  try {
    // Deliberately bypass authenticated transport: this source is public metadata
    // only. No bearer, cookies, account selectors, local Hub or cross-domain calls.
    const response = await fetch(endpoint, {
      method: "GET", credentials: "omit", cache: "no-store", redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Public observation source unavailable");
    return projectJillCloudTelemetry(await response.json());
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export function useJillCloudTelemetry() {
  const endpoint = `${getApiBase()}${getGetLandingTelemetryUrl()}`;
  const query = useQuery({
    queryKey: ["jill-public-cloud-observations", endpoint],
    queryFn: ({ signal }) => readPublicSnapshot(endpoint, signal),
    refetchInterval: LANDING_TELEMETRY_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: LANDING_TELEMETRY_POLL_MS,
    gcTime: 60_000,
    retry: false,
  });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const snapshot = query.isError ? null : query.data ?? null;
  const linkState = deriveLinkState({
    hasData: !!snapshot, isError: query.isError, dataUpdatedAt: query.dataUpdatedAt,
    now, generatedAt: snapshot?.generatedAt,
  });
  const sourceAge = snapshot?.lastObservedAt ? now - Date.parse(snapshot.lastObservedAt) : null;
  const sourceStale = snapshot?.sourceState === "stale" ||
    (sourceAge !== null && (sourceAge > JILL_SOURCE_FRESH_MS || sourceAge < -30_000));
  const state: JillCloudState = query.isError ? "failed" : !snapshot ? "loading"
    : linkState === "aging" || sourceStale ? "stale"
      : snapshot.observationCount === 0 ? "empty" : "current";
  return {
    snapshot, state, now, endpoint, isRefreshing: query.isFetching,
    staleReason: state === "stale" ? linkState === "aging" ? "snapshot" as const : "source" as const : null,
    pollSeconds: LANDING_TELEMETRY_POLL_MS / 1000,
    freshnessSeconds: LANDING_TELEMETRY_STALE_MS / 1000,
    sourceFreshnessSeconds: JILL_SOURCE_FRESH_MS / 1000,
    refresh: () => { void query.refetch(); },
  };
}
