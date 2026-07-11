/**
 * PCM-LI: Data Retention Receipt (DRR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 10 requires AI training data governance; GDPR Art. 5(1)(e) requires
 * data to be kept no longer than necessary. Both regulations require EVIDENCE
 * that purges happened — but currently, when training data or inference logs
 * are deleted, the deletion is either unrecorded or exists only in a mutable
 * database row that can be altered or backdated.
 *
 * DRR creates a tamper-evident CRTA chain of every significant data purge event.
 * Each DRR-n binds: what dataset, how many records, why they were purged, who
 * executed the purge, and when — chain-linked so that a verifier can prove
 * "this purge was recorded at time T, and nothing in the record has been
 * altered since."
 *
 * Chain construction:
 *   DRR-n = HMAC(key,
 *     datasetId ∥ purgeType ∥ recordCount ∥ purgeReason ∥ executedBy ∥
 *     issuedAt ∥ prevDrrTag)
 *
 * HONESTY BOUNDARY:
 *   - DRR records WHAT THE CALLER DECLARES was purged. It does not verify the
 *     purge actually occurred — it makes the declared purge event tamper-evident.
 *     A false purge declaration is perjury, not a DRR bypass.
 *   - recordCount is caller-supplied. DRR binds it; it does not re-count.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI data lifecycle governance (PCM-LI, GP-NP-71).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  dataRetentionReceiptsTable,
  type DataRetentionReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_DRR_TAG = "0".repeat(64) as string;
const DRR_LOCK_KEY = 0x44525220n; // "DRR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function drrHmac(
  key: Buffer,
  payload: {
    datasetId: string;
    purgeType: string;
    recordCount: string;
    purgeReason: string;
    executedBy: string;
    issuedAt: string;
    prevDrrTag: string;
  },
): string {
  const msg = [
    payload.datasetId,
    payload.purgeType,
    payload.recordCount,
    payload.purgeReason,
    payload.executedBy,
    payload.issuedAt,
    payload.prevDrrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type PurgeType = "scheduled" | "user_request" | "legal_hold_lifted" | "retention_expired";

export async function recordDataPurge(input: {
  datasetId: string;
  purgeType: PurgeType;
  recordCount: string;
  purgeReason: string;
  executedBy: string;
}): Promise<DataRetentionReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${DRR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(dataRetentionReceiptsTable)
      .orderBy(desc(dataRetentionReceiptsTable.drrSerial))
      .limit(1);

    const prevDrrTag = prev[0]?.drrTag ?? GENESIS_DRR_TAG;
    const nextSerial = (prev[0]?.drrSerial ?? 0) + 1;

    const drrTag = key
      ? drrHmac(key, { ...input, issuedAt, prevDrrTag })
      : null;

    const [row] = await tx
      .insert(dataRetentionReceiptsTable)
      .values({
        drrSerial: nextSerial,
        ...input,
        drrTag,
        prevDrrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getDrrChain(limit = 50): Promise<DataRetentionReceipt[]> {
  return db
    .select()
    .from(dataRetentionReceiptsTable)
    .orderBy(desc(dataRetentionReceiptsTable.drrSerial))
    .limit(limit);
}
