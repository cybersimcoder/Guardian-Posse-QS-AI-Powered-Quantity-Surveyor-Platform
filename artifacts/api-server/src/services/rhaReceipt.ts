/**
 * PCM-LXXVII: Hardware Anchor Receipt (RHA)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-U — VeriGate-compatible anchor commitment derived from the
 * physical state of a PCM cell. Distinct from software-hash VeriGate anchors:
 * the anchor root is a physical resistance state, not a software payload.
 *
 * cellStateHash = sha256(anchorCellAddr ∥ cellState ∥ wearEpoch)
 * verigateAnchorTag = sha256(cellStateHash ∥ issuedAt)
 * RHA-n = HMAC(key,
 *   anchorCellAddr ∥ cellStateHash ∥ wearEpoch ∥ verigateAnchorTag
 *   ∥ issuedAt ∥ prevRhaTag)
 *
 * RHA.1: cell binding — different cellAddr or cellState produces different cellStateHash
 * RHA.2: epoch binding — wearEpoch ties the anchor to a specific wear moment
 * RHA.3: VeriGate compat — verigateAnchorTag is structurally a sha256 commitment
 *
 * Maps NERC CIP-007 R1 authenticated hardware state and IEC 62443 §3.3.4
 * hardware root-of-trust anchoring for PCM-based industrial control systems.
 *
 * HONESTY BOUNDARY:
 *   cellState and wearEpoch are caller-asserted. No physical PCM hardware access.
 *   Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { rhaReceiptsTable, type RhaReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RHA_TAG = "0".repeat(64);
const RHA_LOCK_KEY = 0x52484100n; // "RHA\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeCellStateHash(cellAddr: string, cellState: number, wearEpoch: number): string {
  return createHash("sha256")
    .update([cellAddr, String(cellState), String(wearEpoch)].join("\x00"))
    .digest("hex");
}

function computeVerigateAnchorTag(cellStateHash: string, issuedAt: string): string {
  return createHash("sha256")
    .update([cellStateHash, issuedAt].join("\x00"))
    .digest("hex");
}

function rhaHmac(
  key: Buffer,
  payload: {
    anchorCellAddr: string;
    cellStateHash: string;
    wearEpoch: number;
    verigateAnchorTag: string;
    issuedAt: string;
    prevRhaTag: string;
  },
): string {
  const msg = [
    payload.anchorCellAddr, payload.cellStateHash, String(payload.wearEpoch),
    payload.verigateAnchorTag, payload.issuedAt, payload.prevRhaTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRhaReceipt(input: {
  anchorCellAddr: string;
  cellState: number;
  wearEpoch: number;
}): Promise<RhaReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const cellStateHash = computeCellStateHash(input.anchorCellAddr, input.cellState, input.wearEpoch);
  const verigateAnchorTag = computeVerigateAnchorTag(cellStateHash, issuedAt);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RHA_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rhaReceiptsTable)
      .orderBy(desc(rhaReceiptsTable.rhaSerial))
      .limit(1);

    const prevRhaTag = prev[0]?.rhaTag ?? GENESIS_RHA_TAG;
    const nextSerial = (prev[0]?.rhaSerial ?? 0) + 1;

    const rhaTag = key
      ? rhaHmac(key, { ...input, cellStateHash, verigateAnchorTag, issuedAt, prevRhaTag })
      : null;

    const [row] = await tx
      .insert(rhaReceiptsTable)
      .values({
        rhaSerial: nextSerial,
        ...input,
        cellStateHash,
        verigateAnchorTag,
        rhaTag,
        prevRhaTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRhaChain(limit = 50): Promise<RhaReceipt[]> {
  return db.select().from(rhaReceiptsTable).orderBy(desc(rhaReceiptsTable.rhaSerial)).limit(limit);
}
