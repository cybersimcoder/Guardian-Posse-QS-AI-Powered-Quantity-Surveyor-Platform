import { apiHeaders, getApiBase } from "@/lib/api";
import { sha256Hex } from "@/lib/air-project-api";
import type {
  AuditEvidenceArchive, AuditEvidenceArchiveList, AuditEvidenceOverview, AuditEvidenceVerification,
} from "@workspace/api-client-react";
export type { AuditEvidenceArchive, AuditEvidenceArchiveList, AuditEvidenceOverview, AuditEvidenceVerification };

export const AUDIT_ARCHIVE_CAP = 100;
const root = () => `${getApiBase()}/api/audit-evidence`;
const headers = () => { const h = apiHeaders(); delete h["Content-Type"]; return h; };

export class AuditApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function fail(r: Response, what: string): Promise<never> {
  let detail = "";
  try { const b = await r.json(); detail = typeof b?.error === "string" ? b.error : typeof b?.message === "string" ? b.message : ""; } catch { /* non-JSON */ }
  const auth = r.status === 401 || r.status === 403 ? " Sign in again with the account that owns these records." : "";
  throw new AuditApiError(`${what} failed (HTTP ${r.status})${detail ? `: ${detail}` : ""}.${auth}`, r.status);
}
async function get<T>(path: string, what: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${root()}${path}`, { headers: headers(), credentials: "include", signal });
  if (!r.ok) await fail(r, what);
  return r.json() as Promise<T>;
}

export const auditKeys = {
  all: ["audit-evidence"] as const,
  overview: (identity: string) => ["audit-evidence", identity, "overview"] as const,
  archives: (identity: string) => ["audit-evidence", identity, "archives"] as const,
};

export const getAuditOverview = (signal?: AbortSignal) => get<AuditEvidenceOverview>("", "Loading audit sources", signal);
export type { NativeHubLogState, NativeHubLogApproval, NativeHubLogCollection } from "@workspace/api-client-react";
import type { NativeHubLogState, NativeHubLogApproval, NativeHubLogCollection } from "@workspace/api-client-react";
export const getNativeHubLogs = (signal?: AbortSignal) => get<NativeHubLogState>("/native-logs", "Loading native log coverage", signal);
async function nativePost<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${root()}/native-logs/${path}`, { method: "POST", credentials: "include",
    headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) await fail(r, "Native log operation");
  return r.json() as Promise<T>;
}
export const approveNativeHubLog = (input: NativeHubLogApproval) => nativePost<NativeHubLogState>("approval", input);
export const collectNativeHubLogs = () => nativePost<NativeHubLogCollection>("collect", {});
export const listAuditArchives = (signal?: AbortSignal) => get<AuditEvidenceArchiveList>("/archives", "Loading archive history", signal);
export const verifyAuditArchive = (id: string) => get<AuditEvidenceVerification>(`/archives/${encodeURIComponent(id)}/verify`, "Verifying stored bytes");

/** Only resolves on HTTP 201 with an archive body. Anything else means "save not confirmed". */
export async function createAuditArchive(): Promise<AuditEvidenceArchive> {
  const r = await fetch(`${root()}/archives`, { method: "POST", headers: headers(), credentials: "include" });
  if (r.status !== 201) {
    if (r.ok) throw new AuditApiError(`Unexpected HTTP ${r.status}; save not confirmed.`, r.status);
    await fail(r, "Creating archive");
  }
  const body = await r.json() as AuditEvidenceArchive;
  if (!body || typeof body.id !== "string" || typeof body.sha256 !== "string") throw new AuditApiError("Server response did not include an archive record; save not confirmed.", r.status);
  return body;
}

/** Downloads exact bytes and refuses them unless size and SHA-256 match the record. */
export async function readVerifiedArchive(rec: AuditEvidenceArchive): Promise<Blob> {
  const r = await fetch(`${root()}/archives/${encodeURIComponent(rec.id)}/download`, { headers: headers(), credentials: "include" });
  if (!r.ok) await fail(r, "Downloading archive");
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength !== rec.bytes) throw new Error(`Byte length mismatch: received ${bytes.byteLength.toLocaleString()}, record says ${rec.bytes.toLocaleString()}. File not offered.`);
  const hash = await sha256Hex(bytes);
  if (hash !== rec.sha256) throw new Error(`SHA-256 mismatch: received ${hash.slice(0, 12)}..., record says ${rec.sha256.slice(0, 12)}.... File not offered.`);
  return new Blob([bytes], { type: "application/json" });
}

// ── Account activity, AUR receipts, owned chain verification, API-host clock ──
import type {
  AuditActivityPage, AuditReceiptPage, AuditChainList, AuditOwnedChainVerification, AuditClockObservation, AuditRetainedClock, AuditClockState,
} from "@workspace/api-client-react";
export type { AuditActivityPage, AuditReceiptPage, AuditChainList, AuditOwnedChainVerification, AuditClockObservation, AuditRetainedClock, AuditClockState };

export const AUDIT_PAGE_SIZE = 100;
export const CMMC_MODEL_OVERVIEW_URL = "https://dodcio.defense.gov/Portals/0/Documents/CMMC/ModelOverviewv2.pdf";
export const CMMC_TIME_CONTROL = "AU.L2-3.3.7";

export const auditLedgerKeys = {
  activity: (identity: string, beforeId: number | null) => ["audit-evidence", identity, "activity", beforeId ?? "newest"] as const,
  receipts: (identity: string, beforeId: number | null) => ["audit-evidence", identity, "receipts", beforeId ?? "newest"] as const,
  chains: (identity: string) => ["audit-evidence", identity, "chains"] as const,
  clock: (identity: string) => ["audit-evidence", identity, "clock"] as const,
};
const cursor = (beforeId: number | null) => (beforeId == null ? "" : `?beforeId=${encodeURIComponent(String(beforeId))}`);

export const listAuditActivity = (beforeId: number | null, signal?: AbortSignal) => get<AuditActivityPage>(`/activity${cursor(beforeId)}`, "Loading account activity", signal);
export const listAuditReceipts = (beforeId: number | null, signal?: AbortSignal) => get<AuditReceiptPage>(`/receipts${cursor(beforeId)}`, "Loading AUR receipts", signal);
export const listAuditChains = (signal?: AbortSignal) => get<AuditChainList>("/chains", "Loading audit chain streams", signal);
export const verifyOwnedAuditChain = (stream: string, signal?: AbortSignal) => get<AuditOwnedChainVerification>(`/chains/verify?stream=${encodeURIComponent(stream)}`, "Verifying chain stream", signal);
export const getAuditClock = (signal?: AbortSignal) => get<AuditClockState>("/clock", "Reading API-host clock status", signal);

/** Chain success requires verdict verified, valid=true, non-empty and not truncated. */
export function chainVerified(v: AuditOwnedChainVerification | undefined | null): boolean {
  return !!v && v.verdict === "verified" && v.valid === true && v.count > 0 && !v.truncated;
}

/** Only resolves on HTTP 201 with a retained observation body. */
export async function retainAuditClock(signal?: AbortSignal): Promise<AuditRetainedClock> {
  const r = await fetch(`${root()}/clock/observations`, { method: "POST", headers: headers(), credentials: "include", signal });
  if (r.status !== 201) {
    if (r.ok) throw new AuditApiError(`Unexpected HTTP ${r.status}; save not confirmed.`, r.status);
    await fail(r, "Retaining clock observation");
  }
  const body = await r.json() as AuditRetainedClock;
  if (!body || typeof body.id !== "string" || typeof body.digest !== "string" || !body.observation) throw new AuditApiError("Server response did not include a retained observation; save not confirmed.", r.status);
  return body;
}
