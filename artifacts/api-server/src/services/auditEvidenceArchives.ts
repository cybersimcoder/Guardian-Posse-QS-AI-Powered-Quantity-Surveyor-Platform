import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { canonicalEvidenceJson } from "./evidencePackageIntegrity.js";
import { appendChainedAudit } from "../lib/audit-chain.js";
import { captureAuditSources, auditOwnerScope, AUDIT_ARCHIVE_LIMITATIONS } from "./auditEvidenceSources.js";
import { auditArchiveMode, auditArchiveTargetMode, auditArchiveDestination, storeAuditArchiveFile, readAuditArchiveFile, AuditArchiveError,
  type AuditArchiveMode } from "./auditEvidenceFileStore.js";
export { AuditArchiveError };

interface ArchiveRow {
  id: string; owner_email: string; sha256: string; bytes: number; storage_mode: AuditArchiveMode;
  object_path: string; object_generation: string | null; source_count: number;
  status: "retained-bounded-snapshot" | "retained-with-gaps"; audit_event_id: number | null; created_at: Date | string;
}
let ready: Promise<void> | undefined;
export async function ensureAuditArchiveTable(): Promise<void> {
  if (!ready) ready = pool.query(`CREATE TABLE IF NOT EXISTS gp_audit_evidence_archives (
    id TEXT PRIMARY KEY,owner_email TEXT NOT NULL,sha256 TEXT NOT NULL,bytes INTEGER NOT NULL,
    storage_mode TEXT NOT NULL,object_path TEXT NOT NULL,object_generation TEXT,source_count INTEGER NOT NULL,
    status TEXT NOT NULL,audit_event_id INTEGER,created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  ); CREATE INDEX IF NOT EXISTS gp_audit_archive_owner_created_idx ON gp_audit_evidence_archives(owner_email,created_at);`)
    .then(() => undefined).catch(e => { ready = undefined; throw e; });
  await ready;
}
const ownerEmail = (owner: string) => {
  const value = owner.trim().toLowerCase();
  if (!value || value.length > 320) throw new AuditArchiveError(401, "Verified account identity is required.");
  return value;
};
function publicRecord(row: ArchiveRow) {
  return { id: row.id, createdAt: new Date(row.created_at).toISOString(), sha256: row.sha256, bytes: row.bytes,
    storageMode: row.storage_mode, sourceCount: row.source_count, status: row.status, auditEventRecorded: Number.isSafeInteger(row.audit_event_id) };
}
export async function auditEvidenceOverview(owner: string) {
  const email = ownerEmail(owner), mode = auditArchiveTargetMode(), capturedAt = new Date().toISOString();
  // Missing archive configuration must not hide independently readable DB sources.
  // Actual archive writes still call auditArchiveMode and fail closed.
  let archiveConfigured = false;
  try { auditArchiveMode(); archiveConfigured = true; } catch { /* report a gap, never substitute storage */ }
  const sources = await captureAuditSources(email, capturedAt);
  return { scope: "authenticated-account" as const, storageMode: mode, archiveDestination: auditArchiveDestination(mode),
    capturedAt, sources: [{
      id: "archive-storage", label: "Archive destination configuration", destination: auditArchiveDestination(mode),
      status: archiveConfigured ? "available" as const : "unavailable" as const, count: null, truncated: false,
      limitation: archiveConfigured
        ? "Destination configuration is present. This is not a storage write/readback or retention acceptance check."
        : "Archive destination configuration is unavailable or not permitted on this host. Snapshot creation is blocked; no alternate storage was selected.",
    }, ...sources.map(({ records: _records, ...source }) => source)], limitations: AUDIT_ARCHIVE_LIMITATIONS };
}
export async function listAuditArchives(owner: string) {
  await ensureAuditArchiveTable();
  const rows = await pool.query<ArchiveRow>("SELECT * FROM gp_audit_evidence_archives WHERE owner_email=$1 ORDER BY created_at DESC,id DESC LIMIT 101", [ownerEmail(owner)]);
  return { archives: rows.rows.slice(0, 100).map(publicRecord), truncated: rows.rows.length > 100 };
}
export async function createAuditArchive(owner: string) {
  const email = ownerEmail(owner), scope = auditOwnerScope(email), id = randomUUID(), createdAt = new Date().toISOString();
  await ensureAuditArchiveTable();
  const sources = await captureAuditSources(email, createdAt);
  if (!sources.some(s => s.status === "available")) throw new AuditArchiveError(503, "All evidence sources are unavailable. No archive save was attempted.");
  const status = sources.some(s => s.status !== "available" || s.truncated) ? "retained-with-gaps" : "retained-bounded-snapshot";
  const payload = {
    schema: "gp-audit-evidence-archive/v1", archiveId: id, generatedAt: createdAt,
    scope: { type: "authenticated-account", ownerScopeId: scope },
    status, signature: null, receiptChainsVerified: false, limitations: AUDIT_ARCHIVE_LIMITATIONS,
    sources,
  };
  const ref = await storeAuditArchiveFile(scope, id, Buffer.from(canonicalEvidenceJson(payload), "utf8"));
  const result = await pool.query<ArchiveRow>(`INSERT INTO gp_audit_evidence_archives
    (id,owner_email,sha256,bytes,storage_mode,object_path,object_generation,source_count,status,created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
  [id, email, ref.sha256, ref.bytes, ref.mode, ref.objectPath, ref.generation, sources.filter(s => s.status === "available").length, status, createdAt]);
  const row = result.rows[0]!;
  // A failed audit append must not disguise an already retained archive as absent.
  try {
    const eventId = await appendChainedAudit({ stream: `audit-evidence:${scope}`, eventType: "audit_archive_retained",
      userEmail: email, method: "POST", path: "/api/audit-evidence/archives", statusCode: 201,
      metadata: { archiveId: id, sha256: ref.sha256, bytes: ref.bytes, storageMode: ref.mode, scope: "authenticated-account" } });
    if (eventId !== null) {
      await pool.query("UPDATE gp_audit_evidence_archives SET audit_event_id=$3 WHERE id=$1 AND owner_email=$2", [id, email, eventId]);
      row.audit_event_id = eventId;
    }
  } catch { /* File/index retained; response explicitly reports the missing completion audit event. */ }
  return publicRecord(row);
}
export async function readOwnedAuditArchive(owner: string, id: string) {
  const email = ownerEmail(owner);
  await ensureAuditArchiveTable();
  const result = await pool.query<ArchiveRow>("SELECT * FROM gp_audit_evidence_archives WHERE owner_email=$1 AND id=$2", [email, id]);
  const row = result.rows[0];
  if (!row) throw new AuditArchiveError(404, "Archive not found in this account.");
  const bytes = await readAuditArchiveFile({ mode: row.storage_mode, objectPath: row.object_path, generation: row.object_generation,
    ownerScope: auditOwnerScope(email), id: row.id, bytes: row.bytes, sha256: row.sha256 });
  return { record: publicRecord(row), bytes };
}
