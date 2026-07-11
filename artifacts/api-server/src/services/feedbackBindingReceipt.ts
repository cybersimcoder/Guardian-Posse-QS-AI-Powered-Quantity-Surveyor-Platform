/**
 * PCM-LV: Feedback Binding Receipt (FBR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 14 requires human oversight of AI systems, which necessarily includes
 * the ability to provide, record, and act on feedback. But feedback systems are
 * themselves vulnerable to post-hoc curation: negative ratings can be suppressed,
 * positive ratings inflated, or entire feedback records deleted to present a
 * falsely optimistic picture of AI system performance.
 *
 * FBR seals each feedback submission (runId, feedbackType, rating,
 * feedbackSummaryHash, submittedBy) into a CRTA chain at the moment it is
 * submitted. Any retroactive deletion, rating change, or selective suppression
 * produces a divergent chain — "the feedback record has not been curated
 * post-hoc" is now chain-verifiable.
 *
 * Chain construction:
 *   FBR-n = HMAC(key,
 *     runId ∥ feedbackType ∥ rating ∥ feedbackSummaryHash ∥
 *     submittedBy ∥ issuedAt ∥ prevFbrTag)
 *
 * HONESTY BOUNDARY:
 *   - FBR proves that feedback WAS SUBMITTED at a specific time. It does not
 *     verify that the feedback is accurate or acted upon — it makes the
 *     submission tamper-evident and attribution-bound.
 *   - feedbackSummaryHash must be sha256(JSON.stringify(feedbackDetails))
 *     computed by the caller. FBR binds the hash; not the feedback text.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI human oversight (PCM-LV, GP-NP-75).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  feedbackBindingReceiptsTable,
  type FeedbackBindingReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_FBR_TAG = "0".repeat(64) as string;
const FBR_LOCK_KEY = 0x46425220n; // "FBR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function fbrHmac(
  key: Buffer,
  payload: {
    runId: string;
    feedbackType: string;
    rating: string;
    feedbackSummaryHash: string;
    submittedBy: string;
    issuedAt: string;
    prevFbrTag: string;
  },
): string {
  const msg = [
    payload.runId,
    payload.feedbackType,
    payload.rating,
    payload.feedbackSummaryHash,
    payload.submittedBy,
    payload.issuedAt,
    payload.prevFbrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type FeedbackType = "operator" | "user" | "automated";

export async function recordFeedback(input: {
  runId: string;
  feedbackType: FeedbackType;
  rating: string;
  feedbackSummaryHash: string;
  submittedBy: string;
}): Promise<FeedbackBindingReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FBR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(feedbackBindingReceiptsTable)
      .orderBy(desc(feedbackBindingReceiptsTable.fbrSerial))
      .limit(1);

    const prevFbrTag = prev[0]?.fbrTag ?? GENESIS_FBR_TAG;
    const nextSerial = (prev[0]?.fbrSerial ?? 0) + 1;

    const fbrTag = key
      ? fbrHmac(key, { ...input, issuedAt, prevFbrTag })
      : null;

    const [row] = await tx
      .insert(feedbackBindingReceiptsTable)
      .values({
        fbrSerial: nextSerial,
        ...input,
        fbrTag,
        prevFbrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getFbrChain(limit = 50): Promise<FeedbackBindingReceipt[]> {
  return db
    .select()
    .from(feedbackBindingReceiptsTable)
    .orderBy(desc(feedbackBindingReceiptsTable.fbrSerial))
    .limit(limit);
}
