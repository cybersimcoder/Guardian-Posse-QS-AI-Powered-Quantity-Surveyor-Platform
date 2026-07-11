/**
 * PCM-LIV: Policy Change Receipt (PCR)
 * ────────────────────────────────────────────────────────────────────────────
 * AI safety policy is only as good as its enforcement continuity. Guardrail
 * thresholds, content filters, access control rules, and safety constraints
 * can be silently rolled back or shadowed by a malicious insider without
 * appearing in any compliance record. The policy-as-deployed may diverge from
 * the policy-as-certified without any chain-verifiable evidence.
 *
 * PCR seals every AI policy/guardrail configuration change (policyId, version,
 * changeType, policyConfigHash, changedBy, changeReason) into a CRTA chain at
 * the moment of change. A silent rollback (changeType=rollback), a disable
 * (changeType=disable), or a threshold modification all produce distinct chain
 * entries — "the certified policy is the enforced policy" is now chain-verifiable.
 *
 * Chain construction:
 *   PCR-n = HMAC(key,
 *     policyId ∥ policyVersion ∥ changeType ∥ policyConfigHash ∥
 *     changedBy ∥ changeReason ∥ issuedAt ∥ prevPcrTag)
 *
 * HONESTY BOUNDARY:
 *   - PCR proves a DECLARED policy change with declared config. It does not
 *     introspect the running policy engine — it makes the declared change
 *     tamper-evident. If the declared config is wrong, the receipt is wrong.
 *   - policyConfigHash must be sha256(JSON.stringify(newPolicyConfig)) computed
 *     by the caller. PCR binds the hash; not the config itself.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI policy governance (PCM-LIV, GP-NP-74).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  policyChangeReceiptsTable,
  type PolicyChangeReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_PCR_TAG = "0".repeat(64) as string;
const PCR_LOCK_KEY = 0x50435220n; // "PCR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function pcrHmac(
  key: Buffer,
  payload: {
    policyId: string;
    policyVersion: string;
    changeType: string;
    policyConfigHash: string;
    changedBy: string;
    changeReason: string;
    issuedAt: string;
    prevPcrTag: string;
  },
): string {
  const msg = [
    payload.policyId,
    payload.policyVersion,
    payload.changeType,
    payload.policyConfigHash,
    payload.changedBy,
    payload.changeReason,
    payload.issuedAt,
    payload.prevPcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type PolicyChangeType = "create" | "update" | "rollback" | "disable";

export async function recordPolicyChange(input: {
  policyId: string;
  policyVersion: string;
  changeType: PolicyChangeType;
  policyConfigHash: string;
  changedBy: string;
  changeReason: string;
}): Promise<PolicyChangeReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(policyChangeReceiptsTable)
      .orderBy(desc(policyChangeReceiptsTable.pcrSerial))
      .limit(1);

    const prevPcrTag = prev[0]?.pcrTag ?? GENESIS_PCR_TAG;
    const nextSerial = (prev[0]?.pcrSerial ?? 0) + 1;

    const pcrTag = key
      ? pcrHmac(key, { ...input, issuedAt, prevPcrTag })
      : null;

    const [row] = await tx
      .insert(policyChangeReceiptsTable)
      .values({
        pcrSerial: nextSerial,
        ...input,
        pcrTag,
        prevPcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getPcrChain(limit = 50): Promise<PolicyChangeReceipt[]> {
  return db
    .select()
    .from(policyChangeReceiptsTable)
    .orderBy(desc(policyChangeReceiptsTable.pcrSerial))
    .limit(limit);
}

export async function getLatestPolicy(policyId: string): Promise<PolicyChangeReceipt | null> {
  const rows = await db
    .select()
    .from(policyChangeReceiptsTable)
    .orderBy(desc(policyChangeReceiptsTable.pcrSerial))
    .limit(50);
  return rows.find((r) => r.policyId === policyId) ?? null;
}
