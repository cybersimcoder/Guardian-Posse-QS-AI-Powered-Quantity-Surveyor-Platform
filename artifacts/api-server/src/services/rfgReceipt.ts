/**
 * PCM-LXXVIII: Freshness Gate Receipt (RFG)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-U — Uses the PCM wear counter as a monotonically increasing
 * hardware clock to assert freshness of a VeriGate anchor. An anchor is
 * "fresh" iff its wearEpoch is within freshnessBound write cycles of the
 * reference epoch established by the latest RHA receipt.
 *
 * RFG-n = HMAC(key,
 *   cellAddr ∥ wearEpoch ∥ referenceEpoch ∥ freshnessBound ∥ fresh
 *   ∥ issuedAt ∥ prevRfgTag)
 *
 * RFG.1: freshness predicate — (wearEpoch − referenceEpoch) ≤ freshnessBound ⇒ fresh
 * RFG.2: bound binding — changing freshnessBound changes HMAC tag
 * RFG.3: epoch monotonicity — PCM wear counter only increases (physics-enforced)
 *
 * Maps NERC CIP-007 R1 hardware lifecycle staleness detection and
 * IEC 62443 §3.3.4 hardware state freshness for PCM-anchored industrial systems.
 *
 * HONESTY BOUNDARY:
 *   wearEpoch and referenceEpoch are caller-asserted.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { rfgReceiptsTable, type RfgReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RFG_TAG = "0".repeat(64);
const RFG_LOCK_KEY = 0x52464700n; // "RFG\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function rfgHmac(
  key: Buffer,
  payload: {
    cellAddr: string;
    wearEpoch: number;
    referenceEpoch: number;
    freshnessBound: number;
    fresh: boolean;
    issuedAt: string;
    prevRfgTag: string;
  },
): string {
  const msg = [
    payload.cellAddr, String(payload.wearEpoch), String(payload.referenceEpoch),
    String(payload.freshnessBound), String(payload.fresh), payload.issuedAt, payload.prevRfgTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRfgReceipt(input: {
  cellAddr: string;
  wearEpoch: number;
  referenceEpoch: number;
  freshnessBound: number;
}): Promise<RfgReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const fresh = (input.wearEpoch - input.referenceEpoch) <= input.freshnessBound;

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RFG_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rfgReceiptsTable)
      .orderBy(desc(rfgReceiptsTable.rfgSerial))
      .limit(1);

    const prevRfgTag = prev[0]?.rfgTag ?? GENESIS_RFG_TAG;
    const nextSerial = (prev[0]?.rfgSerial ?? 0) + 1;

    const rfgTag = key
      ? rfgHmac(key, { ...input, fresh, issuedAt, prevRfgTag })
      : null;

    const [row] = await tx
      .insert(rfgReceiptsTable)
      .values({
        rfgSerial: nextSerial,
        ...input,
        fresh,
        rfgTag,
        prevRfgTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRfgChain(limit = 50): Promise<RfgReceipt[]> {
  return db.select().from(rfgReceiptsTable).orderBy(desc(rfgReceiptsTable.rfgSerial)).limit(limit);
}
