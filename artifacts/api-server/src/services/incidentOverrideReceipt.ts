/**
 * PCM-LXII: Incident Override Receipt (IOR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU Art. 14 requires meaningful human oversight of high-risk AI systems.
 * NIST GOVERN 5.2 requires documented human review of AI decisions. Both are
 * undermined when override records are mutable — an inconvenient human override
 * can be quietly deleted, an AI auto-approve can be backdated as a human
 * decision, and the override reason can be retroactively softened to justify
 * the original AI recommendation.
 *
 * IOR seals human override decisions (aiRecommendation, humanDecision,
 * overrideReason, overriddenBy) into a CRTA chain at the moment of override.
 * Override erasure (deleting the row) breaks the chain sequence. Auto-approve
 * impersonation (wrong email) produces a divergent tag. Reason falsification
 * changes the overrideReason and produces a divergent tag.
 *
 * Chain construction:
 *   IOR-n = HMAC(key,
 *     incidentId ∥ aiRecommendation ∥ humanDecision ∥ overrideReason ∥
 *     overriddenBy ∥ issuedAt ∥ prevIorTag)
 *
 * HONESTY BOUNDARY:
 *   - IOR records DECLARED override decisions at the moment of action. It does
 *     not verify that the human actually reviewed the AI output independently.
 *   - The chain seals the attribution (overriddenBy) — impersonation changes
 *     the tag. It does not verify identity via MFA (that is a Clerk concern).
 *   - Dormant-until-keyed.
 *
 * Invention family: AI human oversight governance (PCM-LXII, GP-NP-82).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  incidentOverrideReceiptsTable,
  type IncidentOverrideReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_IOR_TAG = "0".repeat(64) as string;
const IOR_LOCK_KEY = 0x494f5220n; // "IOR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function iorHmac(
  key: Buffer,
  payload: {
    incidentId: string;
    aiRecommendation: string;
    humanDecision: string;
    overrideReason: string;
    overriddenBy: string;
    issuedAt: string;
    prevIorTag: string;
  },
): string {
  const msg = [
    payload.incidentId,
    payload.aiRecommendation,
    payload.humanDecision,
    payload.overrideReason,
    payload.overriddenBy,
    payload.issuedAt,
    payload.prevIorTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordOverride(input: {
  incidentId: string;
  aiRecommendation: string;
  humanDecision: string;
  overrideReason: string;
  overriddenBy: string;
}): Promise<IncidentOverrideReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${IOR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(incidentOverrideReceiptsTable)
      .orderBy(desc(incidentOverrideReceiptsTable.iorSerial))
      .limit(1);

    const prevIorTag = prev[0]?.iorTag ?? GENESIS_IOR_TAG;
    const nextSerial = (prev[0]?.iorSerial ?? 0) + 1;

    const iorTag = key
      ? iorHmac(key, { ...input, issuedAt, prevIorTag })
      : null;

    const [row] = await tx
      .insert(incidentOverrideReceiptsTable)
      .values({
        iorSerial: nextSerial,
        ...input,
        iorTag,
        prevIorTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getIorChain(limit = 50): Promise<IncidentOverrideReceipt[]> {
  return db
    .select()
    .from(incidentOverrideReceiptsTable)
    .orderBy(desc(incidentOverrideReceiptsTable.iorSerial))
    .limit(limit);
}
