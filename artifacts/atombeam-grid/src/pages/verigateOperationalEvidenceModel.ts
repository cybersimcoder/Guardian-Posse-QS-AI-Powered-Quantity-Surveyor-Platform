import type { VerigateOperationalEvidence } from "@workspace/api-client-react";

export const POLL_MS = 30_000;
export const MAX_AGE_MS = 60_000;
export const REQUEST_TIMEOUT_MS = 10_000;
export const CLOCK_SKEW_MS = 5_000;

const KEYS = ["capturedAt","expiresAt","scope","retentionState","sampledReceiptCount","recentRetainedCount","latestReceiptId","latestIssuedAt","latestRetainedAt","digestIntegrity","transportConnected","sampledReceiptBoundAcknowledgements","sourceHostVerified","productionReady","blockers"];
const RETENTION = ["recent", "stale", "empty", "invalid"];
const DIGEST = ["matches", "mismatch", "unavailable"];

const ts = (v: unknown): number | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)) return null;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 25;
const tsOrNull = (v: unknown) => v === null || ts(v) !== null;

export function parseEvidence(raw: unknown, now = Date.now()): VerigateOperationalEvidence | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!KEYS.every(k => k in o) || Object.keys(o).some(k => !KEYS.includes(k))) return null;
  const cap = ts(o.capturedAt), exp = ts(o.expiresAt);
  if (cap === null || exp === null || exp <= cap || cap > now + CLOCK_SKEW_MS) return null;
  if (o.scope !== "installation_admin_legacy_unbound") return null;
  if (!RETENTION.includes(o.retentionState as string) || !DIGEST.includes(o.digestIntegrity as string)) return null;
  if (!count(o.sampledReceiptCount) || !count(o.recentRetainedCount) || !count(o.sampledReceiptBoundAcknowledgements)) return null;
  if ((o.recentRetainedCount as number) > (o.sampledReceiptCount as number)) return null;
  if ((o.sampledReceiptBoundAcknowledgements as number) > (o.sampledReceiptCount as number)) return null;
  if (o.retentionState === "empty" && o.recentRetainedCount !== 0) return null;
  if (o.retentionState === "recent" && (o.recentRetainedCount as number) < 1) return null;
  if (o.latestReceiptId !== null && (typeof o.latestReceiptId !== "string" || !o.latestReceiptId || o.latestReceiptId.length > 200)) return null;
  if (!tsOrNull(o.latestIssuedAt) || !tsOrNull(o.latestRetainedAt)) return null;
  if (typeof o.transportConnected !== "boolean") return null;
  if (o.sourceHostVerified !== false || o.productionReady !== false) return null;
  if (!Array.isArray(o.blockers) || o.blockers.length > 50 || !o.blockers.every(b => typeof b === "string" && b.length <= 500)) return null;
  return o as unknown as VerigateOperationalEvidence;
}

/** Current only inside min(expiresAt, capturedAt + 60s). */
export function evidenceDeadline(d: VerigateOperationalEvidence): number {
  return Math.min(Date.parse(d.expiresAt), Date.parse(d.capturedAt) + MAX_AGE_MS);
}
export function isFresh(d: VerigateOperationalEvidence, now = Date.now()): boolean {
  if (Date.parse(d.capturedAt) > now + CLOCK_SKEW_MS) return false;
  return now < evidenceDeadline(d);
}

export type EvidenceStatus = "anonymous" | "loading" | "ready" | "stale" | "forbidden" | "unavailable" | "invalid";
export interface EvidenceState { status: EvidenceStatus; data: VerigateOperationalEvidence | null }
export type { VerigateOperationalEvidence };
