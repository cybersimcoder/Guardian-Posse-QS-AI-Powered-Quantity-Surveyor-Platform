/**
 * PCM-LIII: Audit Trail Receipt (AUR)
 * ────────────────────────────────────────────────────────────────────────────
 * Audit logs are the last line of accountability defense for AI systems — but
 * audit logs themselves are mutable. A determined insider can delete or alter
 * log records to hide unauthorized data access, silent model substitutions, or
 * configuration changes. The audit log cannot audit itself.
 *
 * AUR seals each significant audit event (eventType, actor, resourceId,
 * actionSummaryHash, outcome) into a CRTA chain at the moment the event occurs.
 * Version 2 binds serial, key ID, predecessor commitment and explicit historical
 * snapshot boundaries. A separately retained snapshot pin is needed to detect
 * tail removal; the database's own head cannot independently anchor itself.
 *
 * Chain construction:
 *   AUR-n = HMAC(key,
 *     eventType ∥ actor ∥ resourceId ∥ actionSummaryHash ∥ outcome ∥
 *     issuedAt ∥ prevAurTag)
 *
 * HONESTY BOUNDARY:
 *   - AUR proves that an event was DECLARED at a specific time. It does not
 *     independently verify that the event happened — it makes the declared event
 *     tamper-evident and attribution-bound.
 *   - actionSummaryHash binds the caller's exact hash preimage. API operations
 *     retain canonical JSON preimages; unrelated declared hashes do not prove
 *     that a business action happened.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI audit integrity (PCM-LIII, GP-NP-73).
 */

import { db } from "@workspace/db";
import {
  auditTrailReceiptsTable,
  type AuditTrailReceipt,
} from "@workspace/db/schema";
import { and, asc, desc, eq, gt, or, sql } from "drizzle-orm";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { advanceHistory, authenticReceipt, configurationFromEnvironment, GENESIS_TAG,
  HISTORY_GENESIS, receiptCommitment, receiptMac, verifyAurBundle } from "@workspace/governance-documents/aur-integrity";

export const GENESIS_AUR_TAG = "0".repeat(64) as string;
const AUR_LOCK_KEY = 0x41555220n; // "AUR " in hex

export const AUR_SNAPSHOT_MAX_ROWS = 250000;
export const AUR_SNAPSHOT_MAX_BYTES = 64 * 1024 * 1024;

/** Full ordered read under the caller's transaction. A cap is an explicit failure, never a partial chain. */
export async function readAllAurReceipts(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
  const deadline = Date.now() + 30000;
  const total = await tx.execute(sql`SELECT count(*)::text AS count FROM audit_trail_receipts`);
  const totalCount = Number(total.rows[0]?.count);
  if (!Number.isSafeInteger(totalCount) || totalCount > AUR_SNAPSHOT_MAX_ROWS) throw new Error("AUR_SNAPSHOT_LIMIT");
  const rows: AuditTrailReceipt[] = [];
  let afterId = 0, bytes = 0;
  // IDs are append-order cursors; final serial ordering is checked by the verifier.
  for (;;) {
    if (Date.now() > deadline) throw new Error("AUR_SNAPSHOT_TIMEOUT");
    const page = await tx.select().from(auditTrailReceiptsTable).where(gt(auditTrailReceiptsTable.id, afterId))
      .orderBy(asc(auditTrailReceiptsTable.id)).limit(1000);
    for (const row of page) {
      bytes += Buffer.byteLength(JSON.stringify(row));
      if (rows.length >= AUR_SNAPSHOT_MAX_ROWS || bytes > AUR_SNAPSHOT_MAX_BYTES) throw new Error("AUR_SNAPSHOT_LIMIT");
      rows.push(row);
    }
    if (page.length < 1000) {
      if (rows.length !== totalCount) throw new Error("AUR_SNAPSHOT_COUNT_MISMATCH");
      return rows;
    }
    afterId = page.at(-1)!.id;
  }
}

export type AuditEventType = "data_access" | "config_change" | "model_invocation" | "admin_action";
export type AuditOutcome = "success" | "failure" | "partial";

export async function recordAuditEvent(input: {
  eventType: AuditEventType;
  actor: string;
  resourceId: string;
  actionSummaryHash: string;
  outcome: AuditOutcome;
}): Promise<AuditTrailReceipt | null> {
  await ensureAuditEvidenceSchema();
  return db.transaction(tx => recordAuditEventInTransaction(tx, input));
}

/** Share the caller's transaction so a calculation and all its receipts commit atomically. */
export async function recordAuditEventInTransaction(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: { eventType: AuditEventType; actor: string; resourceId: string; actionSummaryHash: string; outcome: AuditOutcome },
): Promise<AuditTrailReceipt | null> {
  const config = configurationFromEnvironment(process.env);
  const key = config.currentKey;
  const issuedAt = new Date().toISOString();
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(auditTrailReceiptsTable)
      .orderBy(desc(auditTrailReceiptsTable.aurSerial))
      .limit(1);

    const prevAurTag = prev[0]?.aurTag ?? GENESIS_AUR_TAG;
    const nextSerial = (prev[0]?.aurSerial ?? 0) + 1;
    if (key && prev[0]?.keyed && authenticReceipt(prev[0], config) !== "verified")
      throw new Error("AUR_PREDECESSOR_KEY_MISSING_OR_MISMATCH");
    if (key && !(prev[0]?.keyed && prev[0]?.formatVersion === 2 && prev[0]?.keyId === config.currentKeyId)) {
      const sameIdentity = config.currentKeyId === config.legacyKeyId
        ? or(eq(auditTrailReceiptsTable.keyId, config.currentKeyId), eq(auditTrailReceiptsTable.formatVersion, 1))
        : eq(auditTrailReceiptsTable.keyId, config.currentKeyId);
      const [historical] = await tx.select().from(auditTrailReceiptsTable)
        .where(and(eq(auditTrailReceiptsTable.keyed, true), sameIdentity))
        .orderBy(desc(auditTrailReceiptsTable.aurSerial)).limit(1);
      if (historical && authenticReceipt(historical, config) !== "verified")
        throw new Error("AUR_KEY_ID_REUSE_OR_HISTORY_MISMATCH");
    }
    let prefixSnapshotDigest: string | null = null;
    if (!prev[0] || (prev[0].formatVersion ?? 1) === 1 || (key && !prev[0].keyed)) {
      const history = await readAllAurReceipts(tx);
      const inspected = verifyAurBundle({ schema: "gp.aur.verification-bundle.v1", receipts: history, events: [],
        capture: { complete: true, totalCount: history.length } }, config);
      if (inspected.errors.length) throw new Error("AUR_HISTORICAL_SNAPSHOT_INVALID");
      prefixSnapshotDigest = history.reduce((digest, row) => advanceHistory(digest, row), HISTORY_GENESIS);
    }
    const payload = { aurSerial: nextSerial, ...input, issuedAt, prevAurTag, formatVersion: 2,
      keyId: key ? config.currentKeyId : null, keyed: !!key,
      previousCommitment: prev[0] ? receiptCommitment(prev[0]) : GENESIS_TAG, prefixSnapshotDigest };
    const aurTag = key ? receiptMac(payload, key) : null;

    const [row] = await tx
      .insert(auditTrailReceiptsTable)
      .values({
        ...payload, aurTag,
      })
      .returning();

    return row ?? null;
}

export async function getAurChain(limit = 50): Promise<AuditTrailReceipt[]> {
  await ensureAuditEvidenceSchema();
  return db
    .select()
    .from(auditTrailReceiptsTable)
    .orderBy(desc(auditTrailReceiptsTable.aurSerial))
    .limit(limit);
}
