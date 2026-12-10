import type { QueryClient } from "@tanstack/react-query";
import { API_BASE } from "../lib/api";

export interface PcmCyberAction {
  recordId: string;
  eventType: "denied" | "stop";
  sourceClass: "pi2_command_lifecycle";
  campaignId: string;
  cmdId?: string | null;
  reportedNodeId?: string | null;
  reasonCode?: string | null;
  eventHash?: string | null;
  policyHash?: string | null;
  requestHash?: string | null;
  occurredAt: string;
  trust: "server_recorded_hash_chain";
  mappingStatus: "unlinked";
}

export type PcmCyberBucket = "blocked" | "quarantined" | "sandboxed";
export interface PcmCyberGap {
  bucket: PcmCyberBucket;
  sourceClass: string;
  status: string;
  detail: string;
}
export interface PcmCyberActions {
  capturedAt: string;
  freshnessSeconds: number;
  buckets: Record<PcmCyberBucket, PcmCyberAction[]>;
  gaps: PcmCyberGap[];
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const date = (value: unknown): value is string =>
  text(value) && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const optionalText = (value: unknown) => value == null || typeof value === "string";
const buckets: PcmCyberBucket[] = ["blocked", "quarantined", "sandboxed"];

/** Reject malformed or overstated evidence instead of presenting it as an empty ledger. */
export function parsePcmCyberActions(value: unknown): PcmCyberActions {
  if (!object(value) || !date(value.capturedAt) || value.freshnessSeconds !== 150 ||
    !object(value.buckets) || !Array.isArray(value.gaps)) {
    throw new Error("Invalid PCM cybersecurity action response");
  }
  for (const bucket of buckets) {
    const actions = value.buckets[bucket];
    if (!Array.isArray(actions) || !actions.every((item: unknown) => {
      if (!object(item)) return false;
      return text(item.recordId) &&
        (item.eventType === "denied" || item.eventType === "stop") &&
        item.sourceClass === "pi2_command_lifecycle" && text(item.campaignId) &&
        ["cmdId", "reportedNodeId", "reasonCode", "eventHash", "policyHash", "requestHash"].every(field => optionalText(item[field])) &&
        date(item.occurredAt) && item.trust === "server_recorded_hash_chain" &&
        item.mappingStatus === "unlinked";
    })) throw new Error("Invalid PCM cybersecurity action response");
    // The current feed has no evidence contract for containment outcomes.
    if (bucket !== "blocked" && actions.length > 0) throw new Error("Unsupported containment evidence in PCM cybersecurity action response");
  }
  if (!value.gaps.every((item: unknown) =>
    object(item) && buckets.includes(item.bucket as PcmCyberBucket) &&
    text(item.sourceClass) && text(item.status) && text(item.detail)
  )) throw new Error("Invalid PCM cybersecurity action response");
  return value as unknown as PcmCyberActions;
}

export async function fetchPcmCyberActions(getToken: () => Promise<string | null>, signal?: AbortSignal): Promise<PcmCyberActions> {
  const token = await getToken();
  if (!token) throw new Error("Sign in to read account-scoped actions");
  const response = await fetch(`${API_BASE}telemetry/pcm-cyber-actions/mine`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new Error(`Action evidence unavailable (HTTP ${response.status})`);
  return parsePcmCyberActions(await response.json());
}

export const pcmCyberActionsQueryKey = (userId: string) => ["pcm-cyber-actions-mine", userId] as const;

export function clearOtherPcmCyberOwners(client: QueryClient, userId: string | null): void {
  client.removeQueries({
    predicate: query => query.queryKey[0] === "pcm-cyber-actions-mine" &&
      (!userId || query.queryKey[1] !== userId),
  });
}

export function pcmCyberFreshness(snapshot: PcmCyberActions, now: number): "current" | "stale" | "unknown" {
  const age = now - Date.parse(snapshot.capturedAt);
  return !Number.isFinite(age) || age < 0 ? "unknown" :
    age <= snapshot.freshnessSeconds * 1000 ? "current" : "stale";
}