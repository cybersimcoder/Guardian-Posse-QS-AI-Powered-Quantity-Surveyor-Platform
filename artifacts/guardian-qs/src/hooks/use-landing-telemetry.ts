import {
  customFetch,
  getGetLandingTelemetryQueryKey,
  getGetLandingTelemetryUrl,
  useGetLandingTelemetry,
  type LandingTelemetry,
} from "@workspace/api-client-react";
import { getApiBase } from "@/lib/api";

export const LANDING_TELEMETRY_POLL_MS = 5000;
/** A snapshot older than this (relative to the last successful poll) is not presented as current. */
export const LANDING_TELEMETRY_STALE_MS = LANDING_TELEMETRY_POLL_MS * 3;

export type LinkState = "connecting" | "current" | "aging" | "offline";

/**
 * Polls the public landing telemetry endpoint every 5 s (HTTP refresh, not a stream).
 * The URL is prefixed with the app's API base so native (/guardian-qs → /api-server)
 * and sandbox (root) routing both resolve through customFetch.
 */
export function useLandingTelemetry() {
  return useGetLandingTelemetry({
    query: {
      queryKey: getGetLandingTelemetryQueryKey(),
      refetchInterval: LANDING_TELEMETRY_POLL_MS,
      retry: 1,
      queryFn: ({ signal }) =>
        customFetch<LandingTelemetry>(`${getApiBase()}${getGetLandingTelemetryUrl()}`, { signal, method: "GET" }),
    },
  });
}

/** Allowed clock skew before a server snapshot timestamp counts as "in the future". */
export const LANDING_TELEMETRY_SKEW_MS = 30_000;

export function deriveLinkState(args: {
  hasData: boolean;
  isError: boolean;
  dataUpdatedAt: number;
  now: number;
  /** Server snapshot timestamp; when present, it must itself be fresh. */
  generatedAt?: string | null;
}): LinkState {
  if (args.isError) return "offline";
  if (!args.hasData) return "connecting";
  if (args.now - args.dataUpdatedAt > LANDING_TELEMETRY_STALE_MS) return "aging";
  if (args.generatedAt !== undefined) {
    const t = args.generatedAt ? Date.parse(args.generatedAt) : NaN;
    if (Number.isNaN(t)) return "aging";
    if (t - args.now > LANDING_TELEMETRY_SKEW_MS) return "aging";
    if (args.now - t > LANDING_TELEMETRY_STALE_MS) return "aging";
  }
  return "current";
}
