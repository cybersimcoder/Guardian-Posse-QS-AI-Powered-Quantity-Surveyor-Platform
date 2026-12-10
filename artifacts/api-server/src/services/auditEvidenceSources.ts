import { pool } from "@workspace/db";
import { canonicalEvidenceJson, evidenceSha256, verifyOwnedEvidenceSnapshot } from "./evidencePackageIntegrity.js";

export interface AuditSource {
  id: string; label: string; destination: string;
  status: "available" | "unavailable" | "not-collected";
  count: number | null; truncated: boolean; limitation: string;
}
export interface AuditSourceCapture extends AuditSource { records: unknown[]; }
const LIMIT = 1000;
export const AUDIT_ARCHIVE_LIMITATIONS = [
  "Authenticated account only. No cross-tenant, local/cloud identity join, automatic copying, or installation-wide completeness is inferred.",
  "Bounded historical capture: at most 1,000 audit observations, 1,000 API operation logs, 1,000 AUR receipts, 20 radiological demo runs, 20 native Hub batches and 20 native coverage manifests, 5 canonical snapshots, 1,000 air-file references and 50 clock observations. Oversized snapshots are referenced, not partially copied.",
  "Audit-log rows are projections: arbitrary metadata, IP addresses, user agents, raw request content and runtime log files are not included. Original audit records remain in PostgreSQL.",
  "AUR records are preserved as stored, including keyed/unkeyed labels. Owner-filtering is a partial chain selection, not a verified complete receipt chain.",
  "Full-file SHA-256 verifies retained archive bytes against the saved index. It is not a signature, trusted timestamp, WORM storage, external anchor or audit opinion.",
  "Native Hub logs contain only explicitly approved installation-bound operational projections, never raw lines. Received metadata and matching stored checksums are not signatures or native restart qualification. Remote Pi/hosted stdout, other receipt families, source XLSX bytes and restore acceptance remain gaps.",
];

const specs = [
  { id: "native-hub-coverage", label: "Native Hub collection attempts and gaps", destination: "PostgreSQL · gp_native_log_collections",
    limitation: "Latest 20 owner-bound attempts: approved-source failures, unapproved sources and quota stops. Remote Pi/hosted log files and physical restart qualification are not collected. Checksums bind retained metadata only.",
    sql: `SELECT id,digest,evidence,created_at FROM gp_native_log_collections
      WHERE owner_email=lower($1) AND created_at <= $2 ORDER BY created_at DESC,id DESC LIMIT 21` },
  { id: "native-hub-logs", label: "Approved native Hub log coverage", destination: "PostgreSQL · gp_native_log_batches",
    limitation: "Latest 20 owner-bound batches, at most 100 redacted records/64 KiB source bytes each. Exact source identity, offsets, remaining bytes and rotation gaps are retained. Status is received, not signed/verified native history. Remote Pi files, unapproved/missing sources, unread rotations and physical restart/readback remain unqualified.",
    sql: `SELECT id,installation_id,source,digest,evidence,created_at FROM gp_native_log_batches
      WHERE owner_email=lower($1) AND created_at <= $2 ORDER BY created_at DESC,id DESC LIMIT 21` },
  { id: "radiological-demo", label: "Radiological-engineering demonstration evidence", destination: "PostgreSQL · gp_radiological_evidence_runs",
    limitation: "Latest 20 account-owned synthetic calculation records including inputs, outputs and step references. Stored record checksums are not signatures; use Recheck stored run for live source matching.",
    sql: `SELECT id,digest,run,created_at FROM gp_radiological_evidence_runs
      WHERE owner_email=lower($1) AND created_at <= $2 ORDER BY created_at DESC,id DESC LIMIT 21` },
  { id: "runtime-logs", label: "Collected API operational logs", destination: "PostgreSQL · qs_audit_logs (api_request)",
    limitation: "Latest 1,000 account-attributed API terminal observations: request ID, route, method, response status and latency. Completed, interrupted and historical records are labeled separately. No bodies, credentials, raw server stdout or remote Mac/Pi files are collected. Journal admissions without terminal observations and undelivered entries are not included; this export cannot establish complete collection.",
    sql: `SELECT id,event_type,method,split_part(split_part(path,'?',1),'#',1) AS path,status_code,latency_ms,
      metadata->>'requestId' AS request_id,metadata->>'collection' AS collection,
      metadata->'audit'->>'terminalAt' AS observed_at,created_at FROM qs_audit_logs
      WHERE lower(user_email)=lower($1) AND event_type='api_request' AND created_at <= $2
      ORDER BY id DESC LIMIT 1001` },
  { id: "clock-observations", label: "Retained API-host clock observations", destination: "PostgreSQL · gp_audit_clock_observations",
    limitation: "Latest 50 owner-retained OS-daemon observations. Hash-only historical metadata, not clock attestation, source approval or live Mac/Pi synchronization.",
    sql: `SELECT id,digest,observation,audit_event_id,created_at FROM gp_audit_clock_observations
      WHERE owner_email=lower($1) AND created_at <= $2 ORDER BY sequence DESC LIMIT 51` },
  { id: "audit-log", label: "Owner-attributed audit observations", destination: "PostgreSQL · qs_audit_logs",
    limitation: "Latest 1,000 account-attributed row projections as of capture time. Metadata and source HMAC verification are excluded.",
    sql: `SELECT id,event_type,method,split_part(split_part(path,'?',1),'#',1) AS path,status_code,created_at
      FROM qs_audit_logs WHERE lower(user_email)=lower($1) AND created_at <= $2
      ORDER BY created_at DESC,id DESC LIMIT 1001` },
  { id: "aur-receipts", label: "Audit-trail receipts (AUR)", destination: "PostgreSQL · audit_trail_receipts",
    limitation: "Latest 1,000 receipts whose actor matches this account. These are source records, not independently verified HMAC/signature evidence.",
    sql: `SELECT id,aur_serial,event_type,actor,resource_id,action_summary_hash,outcome,aur_tag,prev_aur_tag,keyed,issued_at,created_at
      FROM audit_trail_receipts WHERE lower(actor)=lower($1) AND created_at <= $2
      ORDER BY created_at DESC,id DESC LIMIT 1001` },
  { id: "canonical-snapshots", label: "Canonical evidence-package snapshots", destination: "PostgreSQL · gp_evidence_package_snapshots",
    limitation: "Latest 5 owner snapshots. Entire JSON contents are retained when each is at most 1 MB; larger contents are omitted with their source reference/digest. Canonical digest checks are not signatures.",
    sql: `SELECT snapshot_id,package_domain,snapshot_digest,created_at,
      octet_length(package_json::text) AS content_bytes,
      CASE WHEN octet_length(package_json::text)<=1000000 THEN package_json ELSE NULL END AS package_json
      FROM gp_evidence_package_snapshots WHERE lower(owner_email)=lower($1) AND created_at <= $2
      ORDER BY created_at DESC,snapshot_id DESC LIMIT 6` },
  { id: "air-originals", label: "Project air-monitoring originals (references)", destination: "Private hosted objects or local Hub air-monitoring files · qs_air_monitoring_uploads index",
    limitation: "References for projects owned by this account. Original workbook bytes and saved calculation contents are not copied into this archive.",
    sql: `SELECT a.id,a.project_id,a.sha256,a.bytes,a.storage_mode,a.state,a.created_at
      FROM qs_air_monitoring_uploads a JOIN qs_projects p ON p.id=a.project_id
      WHERE lower(p.owner_email)=lower($1) AND a.created_at <= $2 AND a.state='retained'
      ORDER BY a.created_at DESC,a.id DESC LIMIT 1001` },
] as const;

/** Queries fail independently. Failure is never represented as an empty successful source. */
export async function captureAuditSources(owner: string, asOf = new Date().toISOString()): Promise<AuditSourceCapture[]> {
  const captures = await Promise.all(specs.map(async spec => {
    try {
      const result = await pool.query<Record<string, unknown>>(spec.sql, [owner, asOf]);
      const cap = spec.id === "canonical-snapshots" ? 5 : spec.id === "clock-observations" ? 50 : spec.id === "radiological-demo" || spec.id.startsWith("native-hub-") ? 20 : LIMIT;
      let truncated = result.rows.length > cap;
      const records = result.rows.slice(0, cap).map(row => {
        if (spec.id.startsWith("native-hub-")) {
          // A native capture is always partial: the allowlist cannot establish all-process or remote-Pi coverage.
          truncated = true;
          return { ...row, status: "received", signatureVerified: false,
          checksumVerified: evidenceSha256(canonicalEvidenceJson(row.evidence)) === row.digest };
        }
        if (spec.id !== "canonical-snapshots") return row;
        if (!row.package_json) { truncated = true; return { ...row, contentOmitted: true, digestVerified: false }; }
        let checked: unknown;
        try {
          checked = verifyOwnedEvidenceSnapshot({ packageData: row.package_json as never, snapshotDigest: String(row.snapshot_digest) }, owner);
        } catch {
          checked = { valid: false, reason: "invalid-snapshot-shape", signatureVerified: false };
          truncated = true;
        }
        // Preserve an invalid historical snapshot unchanged, with an explicit failed check.
        return { ...row, contentOmitted: false, digestVerification: checked };
      });
      return { id: spec.id, label: spec.label, destination: spec.destination,
        status: spec.id.startsWith("native-hub-") && !records.length ? "not-collected" as const : "available" as const,
        count: records.length, truncated, limitation: spec.limitation, records };
    } catch {
      return { id: spec.id, label: spec.label, destination: spec.destination, status: "unavailable" as const,
        count: null, truncated: false, limitation: `${spec.limitation} Source query failed or its table is not installed; availability is unknown.`, records: [] };
    }
  }));
  return captures;
}
export function auditOwnerScope(owner: string): string { return evidenceSha256(owner.trim().toLowerCase()); }
