import type { QueryClient } from "@tanstack/react-query";
import { API_BASE } from "../lib/api";

export interface GovernanceEvent {
  sourceClass: string;
  stage: string;
  trust: string;
  recordId: string;
  nodeId?: string;
  scopedNodeId?: string;
  publicNodeId?: string;
  /** Verified packet's public key identifier; not the source-reported keyId. */
  publicKeyId?: string;
  keyId?: string;
  receiptHash?: string;
  projectId?: string;
  proposalId?: string;
  campaignId?: string;
  recordedAt: string;
  reportedAt?: string;
  roleReported?: string;
  outcome?: string | null;
  action?: string | null;
  agentId?: string | null;
  toolId?: string | null;
  policyDigest?: string | null;
  policyVersion?: string | number | null;
  payloadHash?: string | null;
  predecessorHash?: string | null;
  requirementRefs?: string[];
  regulationRefs?: string[];
  referenceStatus?: "source_reported_unvalidated";
  mappingStatus: "unmapped";
}

export interface GovernanceGap {
  sourceClass: string;
  transportStatus: string;
  provenanceStatus: string;
  detail: string;
}

export interface GovernanceChain {
  capturedAt: string;
  freshnessSeconds: number;
  events: GovernanceEvent[];
  gaps: GovernanceGap[];
}

const validDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const optionalText = (value: unknown) => value === undefined || typeof value === "string";
const optionalNullableText = (value: unknown) => value == null || typeof value === "string";
const optionalPolicyVersion = (value: unknown) =>
  optionalNullableText(value) || (typeof value === "number" && Number.isFinite(value) && Number.isInteger(value));
const optionalRefs = (value: unknown) => value === undefined ||
  (Array.isArray(value) && value.every((item: unknown) => typeof item === "string"));

/** An invalid or mismatched API response must not be represented as an empty ledger. */
export function parseGovernanceChain(value: unknown): GovernanceChain {
  if (!value || typeof value !== "object") throw new Error("Invalid governance chain response");
  const body = value as Record<string, unknown>;
  if (!validDate(body.capturedAt) || typeof body.freshnessSeconds !== "number" ||
    !Number.isFinite(body.freshnessSeconds) || body.freshnessSeconds <= 0 ||
    !Array.isArray(body.events) || !Array.isArray(body.gaps) ||
    !body.events.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const event = item as Record<string, unknown>;
      return ["sourceClass", "stage", "trust", "recordId"].every(field => typeof event[field] === "string") &&
        validDate(event.recordedAt) && (event.reportedAt === undefined || validDate(event.reportedAt)) &&
        ["nodeId", "scopedNodeId", "publicNodeId", "publicKeyId", "keyId", "receiptHash", "projectId", "proposalId", "campaignId", "roleReported"].every(field => optionalText(event[field])) &&
        ["outcome", "action", "agentId", "toolId", "policyDigest", "payloadHash", "predecessorHash"].every(field => optionalNullableText(event[field])) &&
        optionalPolicyVersion(event.policyVersion) &&
        optionalRefs(event.requirementRefs) && optionalRefs(event.regulationRefs) &&
        (event.referenceStatus === undefined || event.referenceStatus === "source_reported_unvalidated") &&
        event.mappingStatus === "unmapped";
    }) ||
    !body.gaps.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const gap = item as Record<string, unknown>;
      return ["sourceClass", "transportStatus", "provenanceStatus", "detail"].every(field => typeof gap[field] === "string");
    })) throw new Error("Invalid governance chain response");
  return body as unknown as GovernanceChain;
}

export async function fetchGovernanceChain(getToken: () => Promise<string | null>): Promise<GovernanceChain> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}telemetry/governance-chain/mine`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Governance evidence unavailable (HTTP ${response.status})`);
  return parseGovernanceChain(await response.json());
}

export function snapshotFreshness(chain: GovernanceChain, now: number): "current" | "stale" | "unknown" {
  const age = now - Date.parse(chain.capturedAt);
  return !Number.isFinite(age) || age < 0 ? "unknown" :
    age <= chain.freshnessSeconds * 1000 ? "current" : "stale";
}

/** Only the two signed-source trust contracts count. A Governor hash-chain receipt is not a signature. */
export function hasQualifiedSignedEvidence(events: GovernanceEvent[]): boolean {
  return events.some(event =>
    (event.sourceClass === "pi_crypto_receipt" && event.trust === "accepted_crypto_verified") ||
    (event.sourceClass === "pi2_signed_evidence" && event.trust === "verified_signed_owner_bound_evidence"));
}

export type ChainIdentifier = "nodeId" | "scopedNodeId" | "publicNodeId" | "campaignId" | "proposalId";

export const governanceQueryKey = (ownerSubject: string) => ["governance-chain-mine", ownerSubject] as const;

/** Called on each authenticated mount/change: clears even caches left by an unmounted prior session. */
export function clearOtherGovernanceOwners(client: QueryClient, ownerSubject: string | null): void {
  client.removeQueries({
    predicate: query => query.queryKey[0] === "governance-chain-mine" &&
      (!ownerSubject || query.queryKey[1] !== ownerSubject),
  });
}

export function isHistoricalCampaignAuthorization(event: GovernanceEvent): boolean {
  return event.sourceClass === "pi2_campaign_authorization" && ["stopped", "expired"].includes(event.stage.toLowerCase());
}

/** Exact equality within one source only. Matching times, names, or IDs across sources establish no linkage. */
export function filterGovernanceEvents(
  events: GovernanceEvent[], sourceClass: string, field: ChainIdentifier, identifier: string,
): GovernanceEvent[] {
  const exact = identifier.trim();
  if (!sourceClass) return exact ? [] : events;
  return events.filter(event => event.sourceClass === sourceClass && (!exact || event[field] === exact));
}