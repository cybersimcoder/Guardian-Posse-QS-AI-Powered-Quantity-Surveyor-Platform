/**
 * PCM-LX: Consent & Fairness Receipt (CFR)
 * ────────────────────────────────────────────────────────────────────────────
 * GDPR Art. 6 requires a documented lawful basis for processing personal data.
 * EU Art. 10 requires data governance for AI training data. Both are undermined
 * by retroactive consent scope expansion — organizations routinely re-purpose
 * data collected under "inference only" consent for model training, or quietly
 * broaden the purpose hash after data collection without re-obtaining consent.
 *
 * CFR seals each consent record (dataSubjectId, consentScope, consentBasis,
 * purposeHash, expiryHash) into a CRTA chain at the moment consent is recorded.
 * Retroactive scope expansion ("inference_only" → "training") and falsified
 * consent bases both produce a divergent chain — "we have the consent we claim
 * to have, for the scope we claim" is now tamper-evident.
 *
 * Chain construction:
 *   CFR-n = HMAC(key,
 *     dataSubjectId ∥ consentScope ∥ consentBasis ∥ purposeHash ∥
 *     expiryHash ∥ recordedBy ∥ issuedAt ∥ prevCfrTag)
 *
 * HONESTY BOUNDARY:
 *   - CFR records DECLARED consent at the moment of recording. It does not
 *     verify that a data subject actually consented — it makes the declared
 *     consent event tamper-evident and attribution-bound.
 *   - dataSubjectId should be pseudonymous (hashed) to avoid PII in the chain.
 *   - purposeHash and expiryHash must be sha256 of their respective policy
 *     documents, computed by the caller. CFR binds the hashes.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI consent governance (PCM-LX, GP-NP-80).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  consentFairnessReceiptsTable,
  type ConsentFairnessReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_CFR_TAG = "0".repeat(64) as string;
const CFR_LOCK_KEY = 0x43465220n; // "CFR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function cfrHmac(
  key: Buffer,
  payload: {
    dataSubjectId: string;
    consentScope: string;
    consentBasis: string;
    purposeHash: string;
    expiryHash: string;
    recordedBy: string;
    issuedAt: string;
    prevCfrTag: string;
  },
): string {
  const msg = [
    payload.dataSubjectId,
    payload.consentScope,
    payload.consentBasis,
    payload.purposeHash,
    payload.expiryHash,
    payload.recordedBy,
    payload.issuedAt,
    payload.prevCfrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type ConsentScope = "inference_only" | "training" | "evaluation" | "all";
export type ConsentBasis = "consent" | "legitimate_interest" | "contract" | "legal_obligation";

export async function recordConsent(input: {
  dataSubjectId: string;
  consentScope: ConsentScope;
  consentBasis: ConsentBasis;
  purposeHash: string;
  expiryHash: string;
  recordedBy: string;
}): Promise<ConsentFairnessReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${CFR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(consentFairnessReceiptsTable)
      .orderBy(desc(consentFairnessReceiptsTable.cfrSerial))
      .limit(1);

    const prevCfrTag = prev[0]?.cfrTag ?? GENESIS_CFR_TAG;
    const nextSerial = (prev[0]?.cfrSerial ?? 0) + 1;

    const cfrTag = key
      ? cfrHmac(key, { ...input, issuedAt, prevCfrTag })
      : null;

    const [row] = await tx
      .insert(consentFairnessReceiptsTable)
      .values({
        cfrSerial: nextSerial,
        ...input,
        cfrTag,
        prevCfrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getCfrChain(limit = 50): Promise<ConsentFairnessReceipt[]> {
  return db
    .select()
    .from(consentFairnessReceiptsTable)
    .orderBy(desc(consentFairnessReceiptsTable.cfrSerial))
    .limit(limit);
}
