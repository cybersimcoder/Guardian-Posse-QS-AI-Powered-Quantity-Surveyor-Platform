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
