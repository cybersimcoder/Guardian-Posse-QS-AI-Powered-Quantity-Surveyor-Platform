/**
 * PCM-LXI: Explainability Audit Receipt (EAR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 13 requires AI transparency; NIST MEASURE 2.9 requires explainability
 * evaluation. Both are routinely satisfied with a one-time narrative claim —
 * "we evaluated explainability using SHAP with a fidelity score of 0.92." But
 * the explanation method can be retroactively substituted after a bad result
 * (SHAP failed, switch to LIME post-hoc), the fidelity score can be bumped, and
 * the evaluation dataset can be cherry-picked. None of these manipulations are
 * detectable with a mutable record.
 *
 * EAR seals explainability evaluation results (explanationMethod, evalDatasetHash,
 * topFeaturesHash, fidelityScore, auditedBy) into a CRTA chain at submission.
 * Method substitution changes the method field and produces a divergent tag.
 * Score inflation changes the fidelity field and produces a divergent tag.
 * Dataset substitution changes the evalDatasetHash and produces a divergent tag.
 *
 * Chain construction:
 *   EAR-n = HMAC(key,
 *     modelId ∥ explanationMethod ∥ evalDatasetHash ∥ topFeaturesHash ∥
 *     fidelityScore ∥ auditedBy ∥ issuedAt ∥ prevEarTag)
 *
 * HONESTY BOUNDARY:
 *   - EAR records DECLARED explainability results at submission time. It does
 *     not re-run the explanation method or verify the dataset independently.
 *   - topFeaturesHash must be sha256(JSON.stringify(orderedFeatureList)),
 *     computed by the caller. Selective feature omission changes this hash.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI explainability governance (PCM-LXI, GP-NP-81).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  explainabilityAuditReceiptsTable,
  type ExplainabilityAuditReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_EAR_TAG = "0".repeat(64) as string;
const EAR_LOCK_KEY = 0x45415220n; // "EAR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function earHmac(
  key: Buffer,
  payload: {
    modelId: string;
    explanationMethod: string;
    evalDatasetHash: string;
    topFeaturesHash: string;
    fidelityScore: string;
    auditedBy: string;
    issuedAt: string;
    prevEarTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.explanationMethod,
    payload.evalDatasetHash,
    payload.topFeaturesHash,
    payload.fidelityScore,
    payload.auditedBy,
    payload.issuedAt,
    payload.prevEarTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordExplainabilityAudit(input: {
  modelId: string;
  explanationMethod: string;
  evalDatasetHash: string;
  topFeaturesHash: string;
  fidelityScore: string;
  auditedBy: string;
}): Promise<ExplainabilityAuditReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${EAR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(explainabilityAuditReceiptsTable)
      .orderBy(desc(explainabilityAuditReceiptsTable.earSerial))
      .limit(1);

    const prevEarTag = prev[0]?.earTag ?? GENESIS_EAR_TAG;
    const nextSerial = (prev[0]?.earSerial ?? 0) + 1;

    const earTag = key
      ? earHmac(key, { ...input, issuedAt, prevEarTag })
      : null;

    const [row] = await tx
      .insert(explainabilityAuditReceiptsTable)
      .values({
        earSerial: nextSerial,
        ...input,
        earTag,
        prevEarTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getEarChain(limit = 50): Promise<ExplainabilityAuditReceipt[]> {
  return db
    .select()
    .from(explainabilityAuditReceiptsTable)
    .orderBy(desc(explainabilityAuditReceiptsTable.earSerial))
    .limit(limit);
}
