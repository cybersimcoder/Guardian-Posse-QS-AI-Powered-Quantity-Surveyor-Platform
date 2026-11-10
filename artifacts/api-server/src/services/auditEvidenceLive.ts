import { pool } from "@workspace/db";
import { verifyAuditChain, type ChainedAuditEntry } from "../lib/audit-integrity.js";
import { AuditArchiveError } from "./auditEvidenceFileStore.js";
import type { AuditActivityPage, AuditReceiptPage, AuditChainList, AuditOwnedChainVerification } from "@workspace/api-zod";

const owner = (value: string) => {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 320) throw new AuditArchiveError(401, "Verified account required.");
  return email;
};
function cursor(value?: number) {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) throw new AuditArchiveError(400, "Invalid page cursor.");
  return value ?? null;
}
export async function listOwnerAuditActivity(email: string, beforeId?: number): Promise<AuditActivityPage> {
  const result = await pool.query(`SELECT id,event_type,created_at,method,split_part(split_part(path,'?',1),'#',1) AS path,status_code,
    metadata->'chain'->>'stream' AS chain_stream,
    CASE WHEN metadata->'integrity'->>'keyed'='true' THEN 'recorded-keyed-not-verified'
      WHEN metadata ? 'integrity' THEN 'unkeyed-or-unverified' ELSE 'no-envelope' END AS integrity_state
    FROM qs_audit_logs WHERE lower(user_email)=$1 AND ($2::integer IS NULL OR id<$2)
    ORDER BY id DESC LIMIT 101`, [owner(email), cursor(beforeId)]);
  const rows = result.rows.slice(0, 100);
  return { scope: "authenticated-account; projections exclude metadata/IP/request content", nextBeforeId: result.rows.length > 100 ? rows.at(-1)!.id : null,
    events: rows.map(r => ({ id: r.id, eventType: r.event_type, createdAt: new Date(r.created_at).toISOString(),
      method: r.method, path: r.path, statusCode: r.status_code, chainStream: r.chain_stream, integrityState: r.integrity_state })) };
}
export async function listOwnerAuditReceipts(email: string, beforeId?: number): Promise<AuditReceiptPage> {
  try {
  const result = await pool.query(`SELECT id,aur_serial,event_type,resource_id,issued_at,keyed,aur_tag,prev_aur_tag,action_summary_hash,outcome
    FROM audit_trail_receipts WHERE lower(actor)=$1 AND ($2::integer IS NULL OR id<$2) ORDER BY id DESC LIMIT 101`, [owner(email), cursor(beforeId)]);
  const rows = result.rows.slice(0, 100);
  return { nextBeforeId: result.rows.length > 100 ? rows.at(-1)!.id : null,
    limitation: "Stored actor-filtered AUR records. Keyed is a source label, not a verification result; this subset is not a verified complete AUR chain. Audit HMAC streams are verified separately.",
    receipts: rows.map(r => ({ id: r.id, serial: r.aur_serial, eventType: r.event_type, resourceId: r.resource_id,
      issuedAt: r.issued_at, keyed: r.keyed, tag: r.aur_tag, previousTag: r.prev_aur_tag, actionHash: r.action_summary_hash, outcome: r.outcome })) };
  } catch (error) {
    if ((error as { code?: string }).code === "42P01")
      throw new AuditArchiveError(503, "The AUR receipt source is not installed in this database. No AUR records or verified AUR chain are available from that source; audit HMAC streams remain separate.");
    throw error;
  }
}
export async function listOwnerAuditChains(email: string): Promise<AuditChainList> {
  const result = await pool.query(`WITH owned AS (
      SELECT metadata->'chain'->>'stream' AS stream,count(*)::integer AS count,max(id) AS latest_id
      FROM qs_audit_logs WHERE lower(user_email)=$1 AND metadata->'chain'->>'stream' IS NOT NULL
      GROUP BY metadata->'chain'->>'stream' ORDER BY max(id) DESC LIMIT 51
    ) SELECT owned.*,NOT EXISTS (
      SELECT 1 FROM qs_audit_logs a WHERE a.metadata->'chain'->>'stream'=owned.stream
      AND lower(COALESCE(a.user_email,''))<>$1) AS verification_available FROM owned ORDER BY latest_id DESC`, [owner(email)]);
  return { truncated: result.rows.length > 50, chains: result.rows.slice(0, 50).map(r => ({
    stream: r.stream, count: r.count, latestId: r.latest_id, verificationAvailable: r.verification_available,
  })) };
}
export async function verifyOwnerAuditChain(email: string, stream: string): Promise<AuditOwnedChainVerification> {
  const normalized = owner(email);
  if (!stream || stream.length > 128 || /[\x00-\x1f]/.test(stream)) throw new AuditArchiveError(400, "Invalid stream.");
  const client = await pool.connect();
  const scope = "Complete account-exclusive stream as of a repeatable-read snapshot, capped at 5,000 rows/4 MB. No external head anchor: tail deletion is not detectable. HMAC authentication is not a public digital signature or clock attestation.";
  const response = (verdict: AuditOwnedChainVerification["verdict"], count: number, reason: string, truncated = false) =>
    ({ stream, verdict, valid: verdict === "verified", count, reason, truncated, scope, checkedAt: new Date().toISOString() });
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SET LOCAL statement_timeout = '5000ms'");
    const ownership = await client.query(`SELECT count(*) FILTER (WHERE lower(user_email)=$2)::integer AS owned,
      count(*) FILTER (WHERE lower(COALESCE(user_email,''))<>$2)::integer AS foreign_count,
      COALESCE(sum(octet_length(metadata::text)),0)::bigint AS metadata_bytes
      FROM qs_audit_logs WHERE metadata->'chain'->>'stream'=$1`, [stream, normalized]);
    const totals = ownership.rows[0];
    // Scope-check before reading any raw source envelope. No filter-and-verify of a partial cross-tenant chain.
    if (!totals?.owned || totals.foreign_count > 0) throw new AuditArchiveError(404, "Stream is not an account-exclusive verification scope.");
    if (totals.owned > 5000 || Number(totals.metadata_bytes) > 4_000_000) {
      await client.query("COMMIT"); return response("indeterminate", 0, "Verification safety cap exceeded; no partial chain was promoted to verified.", true);
    }
    const loaded = await client.query(`SELECT id,event_type,user_email,ip_address,method,path,status_code,metadata
      FROM qs_audit_logs WHERE metadata->'chain'->>'stream'=$1 AND lower(user_email)=$2 ORDER BY id ASC`, [stream, normalized]);
    await client.query("COMMIT");
    if (loaded.rows.length !== totals.owned) return response("indeterminate", loaded.rows.length, "Scope snapshot count mismatch.");
    const entries: ChainedAuditEntry[] = loaded.rows.map(r => ({ id: r.id,
      record: { eventType: r.event_type, userEmail: r.user_email, ipAddress: r.ip_address, method: r.method,
        path: r.path, statusCode: r.status_code, metadata: r.metadata },
      integrity: r.metadata?.integrity ?? { alg: "HMAC-SHA256", keyId: "none", mac: null, keyed: false, reason: "no integrity envelope" },
    }));
    if (entries.some(e => !e.integrity.keyed || !e.integrity.mac))
      return response("not-verifiable", entries.length, "One or more source envelopes are unsigned/unkeyed or absent; no authenticated complete chain was established.");
    const result = await verifyAuditChain(entries);
    const unavailable = /unavailable|not configured|no .*key|unknown.*key|not found|unresolv|unable|missing.*key/i.test(result.reason);
    return response(result.valid && result.count > 0 ? "verified" : unavailable ? "not-verifiable" : "failed", result.count, result.reason);
  } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
  finally { client.release(); }
}
