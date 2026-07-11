/**
 * PCM-LVII: Supply Chain Receipt (SCR)
 * ────────────────────────────────────────────────────────────────────────────
 * AI supply chain integrity is a growing governance blind spot. The base model
 * used in production may differ from the one evaluated during risk assessment —
 * a vendor swap, an undisclosed fine-tuning pass, or a silent SBOM change can
 * go entirely undetected in current compliance frameworks. There is no tamper-
 * evident record that the model in production has the supply chain that was
 * certified.
 *
 * SCR seals AI model supply chain provenance (baseModelId, trainingDataSource-
 * Hash, fineTunerProvider, sbomHash, certifiedBy) into a CRTA chain at the
 * moment of certification. Any post-certification supply chain change — base
 * model swap, undisclosed fine-tuner, SBOM alteration — causes the chain to
 * diverge from the certified anchor.
 *
 * Chain construction:
 *   SCR-n = HMAC(key,
 *     modelId ∥ baseModelId ∥ trainingDataSourceHash ∥ fineTunerProvider ∥
 *     sbomHash ∥ certifiedBy ∥ issuedAt ∥ prevScrTag)
 *
 * HONESTY BOUNDARY:
 *   - SCR records DECLARED provenance at certification time. It does not
 *     introspect the model binary or verify the SBOM independently.
 *   - All hashes must be computed by the caller before submission.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI supply chain governance (PCM-LVII, GP-NP-77).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  supplyChainReceiptsTable,
  type SupplyChainReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_SCR_TAG = "0".repeat(64) as string;
const SCR_LOCK_KEY = 0x53435220n; // "SCR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function scrHmac(
  key: Buffer,
  payload: {
    modelId: string;
    baseModelId: string;
    trainingDataSourceHash: string;
    fineTunerProvider: string;
    sbomHash: string;
    certifiedBy: string;
    issuedAt: string;
    prevScrTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.baseModelId,
    payload.trainingDataSourceHash,
    payload.fineTunerProvider,
    payload.sbomHash,
    payload.certifiedBy,
    payload.issuedAt,
    payload.prevScrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordSupplyChainCertification(input: {
  modelId: string;
  baseModelId: string;
  trainingDataSourceHash: string;
  fineTunerProvider: string;
  sbomHash: string;
  certifiedBy: string;
}): Promise<SupplyChainReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(supplyChainReceiptsTable)
      .orderBy(desc(supplyChainReceiptsTable.scrSerial))
      .limit(1);

    const prevScrTag = prev[0]?.scrTag ?? GENESIS_SCR_TAG;
    const nextSerial = (prev[0]?.scrSerial ?? 0) + 1;

    const scrTag = key
      ? scrHmac(key, { ...input, issuedAt, prevScrTag })
      : null;

    const [row] = await tx
      .insert(supplyChainReceiptsTable)
      .values({
        scrSerial: nextSerial,
        ...input,
        scrTag,
        prevScrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getScrChain(limit = 50): Promise<SupplyChainReceipt[]> {
  return db
    .select()
    .from(supplyChainReceiptsTable)
    .orderBy(desc(supplyChainReceiptsTable.scrSerial))
    .limit(limit);
}

export async function getLatestSupplyChain(modelId: string): Promise<SupplyChainReceipt | null> {
  const rows = await db
    .select()
    .from(supplyChainReceiptsTable)
    .orderBy(desc(supplyChainReceiptsTable.scrSerial))
    .limit(50);
  return rows.find((r) => r.modelId === modelId) ?? null;
}
