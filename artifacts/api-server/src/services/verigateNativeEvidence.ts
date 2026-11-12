/**
 * Read-only VeriGate adapter for existing native signed streams. No new keys,
 * enrollment, raw-data relay, or promotion of the legacy evaluation ledger.
 */
import { createPublicKey } from "node:crypto";
import { pool } from "@workspace/db";
import type { VerigateNativeEvidence, VerigateNativeReceipt, VerigateNativeSource } from "@workspace/api-zod";
import { verifySignedTelemetryReceipt } from "./pi-telemetry-evidence.js";
import { verifyNucleusFieldReceipt } from "../lib/nucleusFieldReceiptVerification.js";

type Row = Record<string, unknown>;
type Query = (sql: string, values: unknown[]) => Promise<{ rows: Row[] }>;
const text = (v: unknown) => typeof v === "string" ? v : "";
const iso = (v: unknown): string | null => {
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.toISOString() : null;
  return typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null;
};
const recent = (issued: string | null, retained: string | null, now: number) =>
  [issued, retained].every(t => t !== null && now - Date.parse(t) >= 0 && now - Date.parse(t) <= 150_000);

/** All joins use stored owner/internal identity; wire IDs only reconstruct signatures. */
export const PI_NATIVE_QUERY = `
 SELECT p.*, k.public_node_id, k.public_key_id, k.public_key_pem,
        k.algorithm AS key_algorithm, k.status AS key_status, k.revoked_at,
        k.owner_id AS credential_owner_id, k.node_id AS credential_node_id
 FROM pi_telemetry_packets p
 LEFT JOIN pi_telemetry_node_keys k
   ON k.key_id=p.key_id AND k.node_id=p.node_id AND k.owner_id=p.owner_id
 WHERE p.owner_id=$1 AND p.accepted=TRUE AND p.crypto_status='verified'
 ORDER BY p.received_at DESC, p.id DESC LIMIT 5`;
export const NUCLEUS_NATIVE_QUERY = `
 SELECT r.receipt_id, r.node_id, r.credential_id, r.sequence, r.event_ts, r.created_at,
        n.active AS node_active, c.active AS credential_active,
        n.current_credential_id
 FROM nucleus_field_receipts r
 JOIN nucleus_field_nodes n ON n.node_id=r.node_id
 LEFT JOIN nucleus_field_credentials c ON c.credential_id=r.credential_id AND c.node_id=r.node_id
 WHERE n.owner_id=$1 ORDER BY r.created_at DESC, r.receipt_id DESC LIMIT 5`;

/** Recompute, do not trust the ingest-time "verified" flag or stored hash alone. */
export function verifyNativePiRow(row: Row, ownerId: string): "verified" | "failed" | "unknown" {
  if (row.owner_id !== ownerId || row.credential_owner_id !== ownerId ||
      row.credential_node_id !== row.node_id) return "failed";
  if (!row.public_key_pem) return "unknown";
  try {
    const key = createPublicKey(text(row.public_key_pem));
    if (key.asymmetricKeyType !== "ed25519" || row.key_algorithm !== "Ed25519" ||
        !/^[A-Za-z0-9+/]{86}==$/.test(text(row.signature))) return "failed";
    if (!row.payload || Array.isArray(row.payload) || typeof row.payload !== "object") return "failed";
    const result = verifySignedTelemetryReceipt({
      formatVersion: Number(row.receipt_version),
      nodeId: text(row.public_node_id ?? row.node_id),
      keyId: text(row.public_key_id ?? row.key_id),
      algorithm: "Ed25519",
      epochSeq: Number(row.epoch_seq),
      issuedAt: iso(row.issued_at) ?? "",
      payload: row.payload as Record<string, unknown>,
      prevReceiptHash: text(row.prev_receipt_hash),
      signature: text(row.signature),
    }, text(row.public_key_pem));
    return result.ok && result.receiptHash === row.receipt_hash ? "verified" : "failed";
  } catch { return "failed"; }
}

async function piSource(ownerId: string, query: Query, now: number): Promise<VerigateNativeSource> {
  try {
    const result = await query(PI_NATIVE_QUERY, [ownerId]);
    const receipts = await Promise.all(result.rows.map(async row => {
      const sequence = Number(row.epoch_seq);
      if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error("invalid_sequence");
      const signature = verifyNativePiRow(row, ownerId);
      let chainBinding: VerigateNativeReceipt["chainBinding"] = "unknown";
      if (signature === "verified") {
        // Native enrollment can start at a retained counter greater than one.
        // Preserve its existing GENESIS policy rather than inventing a reset.
        if (row.prev_receipt_hash === "GENESIS") chainBinding = "genesis";
        else if (sequence === 1) chainBinding = "mismatch";
        else {
          try {
            const previous = await query(`
              SELECT p.*, k.public_node_id, k.public_key_id, k.public_key_pem,
                k.algorithm AS key_algorithm, k.owner_id AS credential_owner_id,
                k.node_id AS credential_node_id
              FROM pi_telemetry_packets p
              LEFT JOIN pi_telemetry_node_keys k
                ON k.key_id=p.key_id AND k.node_id=p.node_id AND k.owner_id=p.owner_id
              WHERE p.owner_id=$1 AND p.node_id=$2 AND p.epoch_seq=$3
                AND p.accepted=TRUE AND p.crypto_status='verified' LIMIT 1`,
              [ownerId, row.node_id, sequence - 1]);
            const pred = previous.rows[0];
            chainBinding = !pred ? "gap" : verifyNativePiRow(pred, ownerId) !== "verified" ||
              pred.receipt_hash !== row.prev_receipt_hash ? "mismatch" : "predecessor_matches";
          } catch { chainBinding = "unknown"; }
        }
      }
      const issuedAt = iso(row.issued_at), retainedAt = iso(row.received_at);
      return {
        receiptId: String(row.id), nodeId: text(row.public_node_id ?? row.node_id),
        credentialId: text(row.public_key_id ?? row.key_id), sequence, issuedAt, retainedAt,
        signature, chainBinding,
        credentialState: !row.public_key_pem ? "unknown" as const :
          row.key_status === "active" && row.revoked_at == null ? "active" as const : "inactive" as const,
        recent: recent(issuedAt, retainedAt, now),
      };
    }));
    return { source: "pi_telemetry", state: "available", receipts };
  } catch { return { source: "pi_telemetry", state: "unavailable", receipts: [] }; }
}

async function nucleusSource(ownerId: string, query: Query, now: number): Promise<VerigateNativeSource> {
  try {
    const result = await query(NUCLEUS_NATIVE_QUERY, [ownerId]);
    const receipts = await Promise.all(result.rows.map(async row => {
      const sequence = Number(row.sequence);
      if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error("invalid_sequence");
      const verified = await verifyNucleusFieldReceipt(text(row.receipt_id), { ownerId, query });
      const issuedAt = iso(row.event_ts), retainedAt = iso(row.created_at);
      return {
        receiptId: text(row.receipt_id), nodeId: text(row.node_id),
        credentialId: text(row.credential_id), sequence, issuedAt, retainedAt,
        // Existing verifier checks both the node signature and the Hub HMAC tag.
        // A failed combined check cannot be represented as a successful signature.
        signature: verified.status,
        chainBinding: verified.status === "verified"
          ? sequence === 1 ? "genesis" as const : "predecessor_matches" as const
          : verified.status === "failed" ? "mismatch" as const : "unknown" as const,
        credentialState: row.credential_active == null ? "unknown" as const :
          row.node_active === true && row.credential_active === true &&
          row.current_credential_id === row.credential_id ? "active" as const : "inactive" as const,
        recent: recent(issuedAt, retainedAt, now),
      };
    }));
    return { source: "nucleus_field", state: "available", receipts };
  } catch { return { source: "nucleus_field", state: "unavailable", receipts: [] }; }
}

export async function readVerigateNativeEvidence(
  ownerId: string,
  query: Query = (sql, values) => pool.query({ text: sql, values, query_timeout: 1200 }),
  now = Date.now(),
): Promise<VerigateNativeEvidence> {
  if (!ownerId) throw new Error("owner_required");
  const sources = await Promise.all([piSource(ownerId, query, now), nucleusSource(ownerId, query, now)]);
  return {
    schema: "gp.verigate.native-evidence.v1", scope: "authenticated_owner",
    capturedAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
    sources, productionAccepted: false,
    boundary: "Existing enrolled credentials and retained native receipts only. Chain binding checks the immediate predecessor, not the complete history. Recent means issued and retained within 150 seconds, not physical host identity. Nucleus verification also requires the retained Hub HMAC chain key. No raw payload, decoder verdict, calibration, hardware acceptance, release acceptance, or compliance determination is inferred. The legacy evaluation ledger is unchanged.",
  };
}
