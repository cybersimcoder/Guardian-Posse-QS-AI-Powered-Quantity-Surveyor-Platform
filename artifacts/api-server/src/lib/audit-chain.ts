/**
 * HASH-CHAINED AUDIT STREAM (AU-3.3 sequence integrity)
 * ─────────────────────────────────────────────────────────────────────────────
 * The base audit envelope (audit-integrity.ts) authenticates a record's CONTENT
 * and origin, but a verifier cannot tell whether a row was deleted, reordered,
 * or a genuine row was copied and re-inserted — there is no link between rows.
 *
 * This module adds that link for an OPT-IN stream of security-significant events:
 * each appended record binds the MAC of the previous record in the same stream
 * (its `prevMac`), so any deletion/reorder/splice breaks the chain at the point
 * of tampering. The first record anchors to GENESIS_PREV_MAC.
 *
 * HONESTY BOUNDARY:
 *   * Sequence integrity holds ONLY for rows written through `appendChainedAudit`
 *     for a given stream. Legacy / non-chained rows are reported as unchained by
 *     the verifier — never silently treated as part of the chain.
 *   * Writes to one stream are serialized both in-process and with a
 *     transaction-scoped PostgreSQL advisory lock, so multiple API instances
 *     cannot read the same predecessor and fork the chain.
 *   * Like the base envelope, it is dormant until AUDIT_SIGNING_KEY is
 *     provisioned: without a key the rows are written unsigned and the verifier
 *     honestly reports the stream as unverifiable rather than faking a chain.
 */

import { db, auditLogsTable } from "@workspace/db";
import { sql, and, gt, asc, desc } from "drizzle-orm";
import {
  signAuditRecord,
  verifyAuditChain,
  GENESIS_PREV_MAC,
  type AuditIntegrity,
  type SignableAuditRecord,
  type ChainedAuditEntry,
  type ChainVerification,
} from "./audit-integrity.js";
import { auditPqcRequired } from "./auditPqcOverlay.js";

export interface ChainedAuditInput {
  /** Logical stream name — chains are per-stream (e.g. "enclave-security"). */
  stream: string;
  eventType: string;
  userEmail?: string | null;
  ipAddress?: string | null;
  method?: string | null;
  path?: string | null;
  statusCode?: number | null;
  latencyMs?: number;
  userAgent?: string | null;
  /** Free-form structured payload. `chain` and `integrity` keys are reserved. */
  metadata?: Record<string, unknown>;
  /**
   * Optional per-stream key. This does not alter the global audit key authority
   * and is intended for isolated streams whose own contract already requires a
   * secret, such as a governance proof run.
   */
  signingKey?: string;
}

// Per-stream in-process serialization so concurrent appends cannot interleave
// and fork the chain head. Keyed by stream name; each append awaits the prior.
const streamLocks = new Map<string, Promise<unknown>>();

function readMac(metadata: unknown): string | null {
  const md = metadata as Record<string, unknown> | null;
  const integrity = md?.integrity as AuditIntegrity | undefined;
  return integrity?.mac ?? null;
}

async function headMac(stream: string, database: Pick<typeof db, "select"> = db): Promise<string> {
  const [row] = await database
    .select()
    .from(auditLogsTable)
    .where(sql`${auditLogsTable.metadata} -> 'chain' ->> 'stream' = ${stream}`)
    .orderBy(desc(auditLogsTable.id))
    .limit(1);
  return row ? (readMac(row.metadata) ?? GENESIS_PREV_MAC) : GENESIS_PREV_MAC;
}

/**
 * Append a record to a hash-chained stream. Returns the new row id, or null on
 * failure (never throws — a log write must not break the caller's action).
 */
export async function appendChainedAudit(
  input: ChainedAuditInput,
): Promise<number | null> {
  const run = async (): Promise<number | null> => {
    try {
      return await db.transaction(async tx => (await appendChainedAuditInTransaction(tx, input)).id);
    } catch (err: any) {
      console.error(
        `[audit-chain] CRITICAL: failed to append to stream "${input.stream}" event ${input.eventType} — ${err?.message}`,
      );
      if (auditPqcRequired()) throw err;
      return null;
    }
  };

  // Chain this append after any in-flight append for the same stream.
  const prior = streamLocks.get(input.stream) ?? Promise.resolve();
  const next = prior.then(run, run);
  streamLocks.set(
    input.stream,
    next.catch(() => undefined),
  );
  return next;
}

/** Join an existing transaction: the event and its dependent receipts commit or roll back together. */
export type AuditTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function appendChainedAuditInTransaction(
  tx: AuditTransaction, input: ChainedAuditInput,
): Promise<{ id: number; integrity: AuditIntegrity }> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.stream}, 0))`);
  const prevMac = await headMac(input.stream, tx);
  const baseMetadata = { ...(input.metadata ?? {}), chain: { stream: input.stream, schemaVersion: 1 } };
  const record = {
    eventType: input.eventType, userEmail: input.userEmail ?? null, ipAddress: input.ipAddress ?? null,
    method: input.method ?? null, path: input.path ?? null,
    statusCode: input.statusCode === undefined ? 200 : input.statusCode,
    metadata: baseMetadata,
  };
  const integrity = await signAuditRecord(record, input.signingKey, { prevMac });
  const [row] = await tx.insert(auditLogsTable).values({
    ...record, latencyMs: input.latencyMs ?? 0, userAgent: input.userAgent ?? null,
    metadata: { ...baseMetadata, integrity } as Record<string, unknown>,
  }).returning({ id: auditLogsTable.id });
  if (!row) throw new Error("Chained audit event was not stored");
  return { id: row.id, integrity };
}

/**
 * Lightweight current-state snapshot of a chained stream: the head id/MAC, the
 * total chained row count, and the ordered list of per-record MACs. Used by the
 * external head-anchor (tail-truncation detection) without re-verifying links.
 * Paginates to exhaustion like loadAndVerifyChain so the count is the true count.
 */
export interface ChainState {
  stream: string;
  headId: number | null;
  headMac: string | null;
  count: number;
  /** Per-record MACs in append order (oldest first); nulls for unsigned rows. */
  macs: (string | null)[];
  /** True when a safety cap stopped a full read (count/macs are then partial). */
  truncated: boolean;
}

export async function chainState(
  stream: string,
  batchSize = 2000,
  hardMax = 200_000,
): Promise<ChainState> {
  const macs: (string | null)[] = [];
  let lastId = 0;
  let headId: number | null = null;
  let truncated = false;
  for (;;) {
    const rows = await db
      .select()
      .from(auditLogsTable)
      .where(
        and(
          sql`${auditLogsTable.metadata} -> 'chain' ->> 'stream' = ${stream}`,
          gt(auditLogsTable.id, lastId),
        ),
      )
      .orderBy(asc(auditLogsTable.id))
      .limit(batchSize);
    if (rows.length === 0) break;
    for (const row of rows) macs.push(readMac(row.metadata));
    lastId = rows[rows.length - 1].id;
    headId = lastId;
    if (rows.length < batchSize) break;
    if (macs.length >= hardMax) {
      truncated = true;
      break;
    }
  }
  return {
    stream,
    headId,
    headMac: macs.length ? macs[macs.length - 1] : null,
    count: macs.length,
    macs,
    truncated,
  };
}

/** Map a stored audit row to a ChainedAuditEntry for verification. */
function rowToEntry(row: typeof auditLogsTable.$inferSelect): ChainedAuditEntry {
  const metadata = (row.metadata as Record<string, unknown> | null) ?? null;
  const integrity = (metadata?.integrity as AuditIntegrity | undefined) ?? {
    alg: "HMAC-SHA256",
    keyId: "none",
    mac: null,
    keyed: false,
    reason: "no integrity envelope on record",
  };
  const record: SignableAuditRecord = {
    eventType: row.eventType,
    userEmail: row.userEmail,
    ipAddress: row.ipAddress,
    method: row.method,
    path: row.path,
    statusCode: row.statusCode,
    metadata,
  };
  return { id: row.id, record, integrity };
}

export interface ChainStreamVerification extends ChainVerification {
  /** Entry ids examined, in append order. */
  ids: (number | string)[];
  /**
   * True when the hard safety cap was reached and NOT every row in the stream
   * could be loaded. When truncated, the verdict is forced to NOT-valid — a
   * partial window can never be reported as "intact end to end".
   */
  truncated: boolean;
  /**
   * Honest scope note: even a fully-loaded, valid chain cannot by itself detect
   * removal of the most RECENT records (tail truncation) without an external
   * anchor/checkpoint of the latest known head. Stated so it is never implied.
   */
  scope: string;
}

const TAIL_SCOPE_NOTE =
  "verified rows are append-ordered; without an external head anchor this cannot " +
  "detect removal of the most recent records (tail truncation)";

/**
 * Downgrade a base verdict when the stream could not be fully loaded. A partial
 * window must never be reported as end-to-end intact — this is the honesty fix
 * for a bounded read. Pure + exported so it is unit-testable without a DB.
 */
export function applyTruncationHonesty(
  base: ChainVerification,
  truncated: boolean,
): ChainVerification {
  if (!truncated) return base;
  return {
    valid: false,
    count: base.count,
    brokenAt: base.brokenAt,
    reason:
      "stream exceeds the verification cap — only a partial window was checked; " +
      "verdict is INDETERMINATE, not end-to-end intact",
  };
}

/**
 * Load a chained stream from the DB in append order (oldest first) and verify
 * its integrity over the WHOLE stream by paginating until exhaustion. A hard
 * safety cap bounds memory; if it is hit the result is reported as `truncated`
 * and the verdict is forced to not-valid (never a misleading "intact" verdict).
 *
 * @param stream    logical stream name
 * @param batchSize rows per page
 * @param hardMax   safety ceiling on total rows loaded
 */
export async function loadAndVerifyChain(
  stream: string,
  batchSize = 2000,
  hardMax = 200_000,
  options: { explicitKey?: string } = {},
): Promise<ChainStreamVerification> {
  const entries: ChainedAuditEntry[] = [];
  let lastId = 0;
  let truncated = false;
  for (;;) {
    const rows = await db
      .select()
      .from(auditLogsTable)
      .where(
        and(
          sql`${auditLogsTable.metadata} -> 'chain' ->> 'stream' = ${stream}`,
          gt(auditLogsTable.id, lastId),
        ),
      )
      .orderBy(asc(auditLogsTable.id))
      .limit(batchSize);
    if (rows.length === 0) break;
    for (const row of rows) entries.push(rowToEntry(row));
    lastId = rows[rows.length - 1].id;
    if (rows.length < batchSize) break;
    if (entries.length >= hardMax) {
      truncated = true;
      break;
    }
  }
  const base = applyTruncationHonesty(
    await verifyAuditChain(entries, options.explicitKey),
    truncated,
  );
  return {
    ...base,
    ids: entries.map((e) => e.id),
    truncated,
    scope: TAIL_SCOPE_NOTE,
  };
}
