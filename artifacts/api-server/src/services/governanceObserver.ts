import { createHash, randomBytes, randomUUID } from "node:crypto";
// Keep the adapter structurally typed: this API workspace intentionally has a
// permissive pg module shim, while @workspace/db carries the real driver types.
export interface ObserverClient {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
  release(): void;
}
export interface ObserverPool {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
  connect(): Promise<ObserverClient>;
}

export const OBSERVER_SCOPE = "pi:receipt-metadata:read";
const ZERO = "0".repeat(64);
const MAX_CURSOR = 9223372036854775807n;
export const observerHash = (value: string) => createHash("sha256").update(value).digest("hex");
export function observerCanonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(observerCanonical).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map(k => `${JSON.stringify(k)}:${observerCanonical(object[k])}`).join(",")}}`;
}
export class ObserverError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export function observerCursor(value: string): bigint {
  if (!/^(0|[1-9][0-9]{0,18})$/.test(value) || BigInt(value) > MAX_CURSOR) {
    throw new ObserverError(400, "invalid_observer_cursor");
  }
  return BigInt(value);
}
export type ObserverGrant = {
  id: string; owner_id: string; node_id: string; public_node_id: string;
  scope: string; expires_at: Date; revoked_at: Date | null; created_at: Date;
};
const publicGrant = (g: ObserverGrant) => ({
  id: g.id, sourceNodeId: g.public_node_id, scope: OBSERVER_SCOPE,
  expiresAt: g.expires_at.toISOString(), revokedAt: g.revoked_at?.toISOString() ?? null,
  createdAt: g.created_at.toISOString(),
});
const grantColumns = "id,owner_id,node_id,public_node_id,scope,expires_at,revoked_at,created_at";
export async function observerTransaction<T>(pool: ObserverPool, work: (client: ObserverClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout='5s'");
    await client.query("SET LOCAL lock_timeout='2s'");
    await client.query("SET LOCAL idle_in_transaction_session_timeout='10s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally { client.release(); }
}
export async function observerGrant(client: ObserverClient, token: string): Promise<ObserverGrant> {
  if (!/^gpo_[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(token)) throw new ObserverError(401, "observer_delegation_required");
  const grants = await client.query<ObserverGrant>(
    `SELECT ${grantColumns} FROM observer_delegations
     WHERE token_hash=$1 AND scope=$2 AND revoked_at IS NULL AND expires_at>NOW() FOR SHARE`,
    [observerHash(token), OBSERVER_SCOPE]);
  if (!grants.rows[0]) throw new ObserverError(401, "observer_delegation_required");
  return grants.rows[0];
}

export class GovernanceObserverService {
  constructor(private pool: ObserverPool) {}

  private async transaction<T>(work: (client: ObserverClient) => Promise<T>): Promise<T> {
    return observerTransaction(this.pool, work);
  }

  async issue(owner: string, sourceNodeId: string, expiresInSeconds: number) {
    return this.transaction(async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`observer-grants:${owner}`]);
      const node = await client.query<{ node_id: string }>(
        `SELECT DISTINCT node_id FROM pi_telemetry_node_keys
         WHERE owner_id=$1 AND public_node_id=$2 LIMIT 2`, [owner, sourceNodeId]);
      if (node.rows.length !== 1) throw new ObserverError(404, "owned_observer_source_not_found");
      const count = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM observer_delegations WHERE owner_id=$1 AND revoked_at IS NULL AND expires_at>NOW()", [owner]);
      if (Number(count.rows[0].count) >= 20) throw new ObserverError(429, "observer_delegation_limit");
      const id = randomUUID();
      const token = `gpo_${id}.${randomBytes(32).toString("base64url")}`;
      const grant = await client.query<ObserverGrant>(
        `INSERT INTO observer_delegations(id,owner_id,node_id,public_node_id,token_hash,scope,expires_at)
         VALUES($1,$2,$3,$4,$5,$6,NOW()+($7::int*INTERVAL '1 second')) RETURNING ${grantColumns}`,
        [id, owner, node.rows[0].node_id, sourceNodeId, observerHash(token), OBSERVER_SCOPE, expiresInSeconds]);
      return { ...publicGrant(grant.rows[0]), token };
    });
  }

  async list(owner: string) {
    const result = await this.pool.query<ObserverGrant>(
      `SELECT ${grantColumns} FROM observer_delegations WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 101`, [owner]);
    return { delegations: result.rows.slice(0, 100).map(publicGrant), hasMore: result.rows.length > 100 };
  }

  async revoke(owner: string, id: string) {
    const result = await this.pool.query(
      `UPDATE observer_delegations SET revoked_at=COALESCE(revoked_at,NOW()) WHERE owner_id=$1 AND id=$2 RETURNING id`,
      [owner, id]);
    if (!result.rowCount) throw new ObserverError(404, "observer_delegation_not_found");
  }

  async feed(token: string, afterText: string, throughText: string | undefined, limit: number) {
    const after = observerCursor(afterText);
    const throughRequested = throughText === undefined ? undefined : observerCursor(throughText);
    if (!/^gpo_[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new ObserverError(401, "observer_delegation_required");
    }
    return this.transaction(async client => {
      // Revocation serializes against this admitted read, not just a process cache.
      const grant = await observerGrant(client, token);
      const binding = [grant.owner_id, grant.node_id];
      const streamId = observerHash(observerCanonical(binding));
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`observer-stream:${streamId}`]);
      await client.query(
        "INSERT INTO observer_stream_heads(owner_id,node_id,hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [...binding, ZERO]);
      const headResult = await client.query<{ sequence: string; hash: string }>(
        "SELECT sequence::text,hash FROM observer_stream_heads WHERE owner_id=$1 AND node_id=$2 FOR UPDATE", binding);
      let sequence = BigInt(headResult.rows[0].sequence), priorHash = headResult.rows[0].hash;
      if (sequence > 0n) {
        const tail = await client.query<{ canonical_entry: string; hash: string }>(
          "SELECT canonical_entry,hash FROM observer_receipt_exports WHERE owner_id=$1 AND node_id=$2 AND sequence=$3",
          [...binding, sequence.toString()]);
        if (!tail.rows[0] || tail.rows[0].hash !== priorHash ||
            observerHash(tail.rows[0].canonical_entry) !== priorHash) {
          throw new ObserverError(409, "observer_export_integrity_mismatch");
        }
      } else if (priorHash !== ZERO) throw new ObserverError(409, "observer_export_integrity_mismatch");

      if (throughRequested === undefined) {
        // NOT EXISTS, not "source ID > watermark": a lower source serial ID may
        // commit after a higher ID. Stream locking gives committed export order.
        const candidates = await client.query<{
          id: string; epoch_seq: string; receipt_hash: string | null; prev_receipt_hash: string | null;
          issued_at: string | null; received_at: Date; crypto_status: string; accepted: boolean;
          receipt_version: number | null; public_key_id: string | null; signature_present: boolean;
        }>(`SELECT p.id::text,p.epoch_seq::text,p.receipt_hash,p.prev_receipt_hash,
           p.issued_at,p.received_at,p.crypto_status,p.accepted,p.receipt_version,
           COALESCE(k.public_key_id,p.key_id) AS public_key_id,
           (p.signature IS NOT NULL AND p.signature<>'') AS signature_present
           FROM pi_telemetry_packets p
           LEFT JOIN pi_telemetry_node_keys k ON k.key_id=p.key_id AND k.owner_id=p.owner_id AND k.node_id=p.node_id
           WHERE p.owner_id=$1 AND p.node_id=$2 AND NOT EXISTS (
             SELECT 1 FROM observer_receipt_exports e
             WHERE e.owner_id=p.owner_id AND e.node_id=p.node_id AND e.source_row_id=p.id)
           ORDER BY p.id LIMIT 100`, binding);
        for (const candidate of candidates.rows) {
          sequence += 1n;
          if (sequence > MAX_CURSOR) throw new ObserverError(409, "observer_cursor_exhausted");
          const entry = observerCanonical({
            schema: "gp-observer-pi-metadata-entry-v1", streamId, sequence: sequence.toString(),
            previousHash: priorHash, sourceRowId: candidate.id, sourceNodeId: grant.public_node_id,
            metadata: {
              epochSequence: candidate.epoch_seq, receiptHash: candidate.receipt_hash,
              previousReceiptHash: candidate.prev_receipt_hash, issuedAt: candidate.issued_at,
              receivedAt: candidate.received_at.toISOString(), formatVersion: candidate.receipt_version,
              keyId: candidate.public_key_id, signaturePresent: candidate.signature_present,
              sourceRecordedCryptoStatus: candidate.crypto_status, sourceAccepted: candidate.accepted,
              payloadExcluded: true, independentVerification: "NOT_POSSIBLE_METADATA_ONLY",
            },
          });
          if (Buffer.byteLength(entry) > 8192) throw new ObserverError(503, "observer_metadata_limit");
          const hash = observerHash(entry);
          await client.query(
            `INSERT INTO observer_receipt_exports(owner_id,node_id,sequence,source_row_id,canonical_entry,hash)
             VALUES($1,$2,$3,$4,$5,$6)`, [...binding, sequence.toString(), candidate.id, entry, hash]);
          priorHash = hash;
        }
        await client.query(
          "UPDATE observer_stream_heads SET sequence=$3,hash=$4 WHERE owner_id=$1 AND node_id=$2",
          [...binding, sequence.toString(), priorHash]);
      }
      const through = throughRequested ?? sequence;
      if (after > through || through > sequence) throw new ObserverError(409, "observer_cursor_out_of_range");
      let pagePrevious = ZERO;
      if (after > 0n) {
        const predecessor = await client.query<{ hash: string }>(
          "SELECT hash FROM observer_receipt_exports WHERE owner_id=$1 AND node_id=$2 AND sequence=$3",
          [...binding, after.toString()]);
        if (!predecessor.rows[0]) throw new ObserverError(409, "observer_export_gap");
        pagePrevious = predecessor.rows[0].hash;
      }
      const rows = await client.query<{ sequence: string; canonical_entry: string; hash: string }>(
        `SELECT sequence::text,canonical_entry,hash FROM observer_receipt_exports
         WHERE owner_id=$1 AND node_id=$2 AND sequence>$3 AND sequence<=$4 ORDER BY observer_receipt_exports.sequence LIMIT $5`,
        [...binding, after.toString(), through.toString(), limit]);
      let next = after;
      const entries = rows.rows.map(row => {
        next += 1n;
        const entry = JSON.parse(row.canonical_entry);
        if (row.sequence !== next.toString() || entry.sequence !== row.sequence ||
            entry.streamId !== streamId || entry.previousHash !== pagePrevious ||
            observerHash(row.canonical_entry) !== row.hash ||
            observerCanonical(entry) !== row.canonical_entry) {
          throw new ObserverError(409, "observer_export_integrity_mismatch");
        }
        pagePrevious = row.hash;
        return { canonicalEntry: row.canonical_entry, hash: row.hash };
      });
      if (!entries.length && after < through) throw new ObserverError(409, "observer_export_gap");
      const backlog = await client.query(
        `SELECT 1 FROM pi_telemetry_packets p WHERE p.owner_id=$1 AND p.node_id=$2 AND NOT EXISTS (
         SELECT 1 FROM observer_receipt_exports e WHERE e.owner_id=p.owner_id AND e.node_id=p.node_id AND e.source_row_id=p.id) LIMIT 1`,
        binding);
      return {
        schema: "gp-observer-pi-metadata-feed-v1", streamId,
        after: afterText, nextCursor: next.toString(), through: through.toString(),
        hasMore: next < through, captureBacklog: Boolean(backlog.rowCount), entries,
        limitations: [
          "Owner-scoped retained source rows only; no claim about deleted or uninstrumented activity.",
          "Metadata snapshots are captured once; later source-row mutations are not a change feed.",
          "Payloads, source signing preimages, signatures and public keys are excluded.",
          "Export checksums are unsigned; source-recorded verification is not independent verification.",
          "Legacy unowned VeriGate receipts are excluded. No live observer or corrective execution is activated.",
        ],
      };
    });
  }
}
