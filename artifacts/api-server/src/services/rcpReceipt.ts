/**
 * PCM-LXXX: Cross-Protocol Bridge Receipt (RCP)
 * ────────────────────────────────────────────────────────────────────────────
 * rtosPCM FAM-U — Formal bridge receipt binding the chain heads of FAM-T
 * (STC state-transition CRTA, WEC wear-epoch CRTA) and FAM-U (RHA hardware
 * anchor) into a single bridgeHash, formally closing the composition:
 *
 *   rtosPCM Codec Core (FAM-S)
 *     → rtosPCM CRTA (FAM-T, state-transition + wear-epoch chains)
 *     → rtosPCM VeriGate (FAM-U, hardware anchor + freshness + integrity seal)
 *     → Cross-Protocol Bridge (FAM-U RCP, this receipt)
 *
 * bridgeHash = sha256(stcChainHead ∥ wecChainHead ∥ rhaChainHead)
 * RCP-n = HMAC(key,
 *   stcChainHead ∥ wecChainHead ∥ rhaChainHead ∥ bridgeHash
 *   ∥ protocolManifest ∥ issuedAt ∥ prevRcpTag)
 *
 * RCP.1: FAM-T binding — replacing stcChainHead or wecChainHead diverges bridgeHash
 * RCP.2: FAM-U binding — replacing rhaChainHead diverges bridgeHash
 * RCP.3: manifest binding — protocolManifest describes the bridged protocols
 *
 * Maps EU AI Act Art. 9 risk management integration, NIST AI RMF GOVERN-1.4
 * cross-system traceability, and ISO 42001 §6.1.2 integrated risk assessment.
 *
 * Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { rcpReceiptsTable, type RcpReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RCP_TAG = "0".repeat(64);
const RCP_LOCK_KEY = 0x52435000n; // "RCP\0"

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeBridgeHash(stcChainHead: string, wecChainHead: string, rhaChainHead: string): string {
  return createHash("sha256")
    .update([stcChainHead, wecChainHead, rhaChainHead].join("\x00"))
    .digest("hex");
}

function rcpHmac(
  key: Buffer,
  payload: {
    stcChainHead: string;
    wecChainHead: string;
    rhaChainHead: string;
    bridgeHash: string;
    protocolManifest: string;
    issuedAt: string;
    prevRcpTag: string;
  },
): string {
  const msg = [
    payload.stcChainHead, payload.wecChainHead, payload.rhaChainHead,
    payload.bridgeHash, payload.protocolManifest, payload.issuedAt, payload.prevRcpTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRcpReceipt(input: {
  stcChainHead: string;
  wecChainHead: string;
  rhaChainHead: string;
  protocolManifest: Record<string, string>;
}): Promise<RcpReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const bridgeHash = computeBridgeHash(input.stcChainHead, input.wecChainHead, input.rhaChainHead);
  const protocolManifest = JSON.stringify(input.protocolManifest);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RCP_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rcpReceiptsTable)
      .orderBy(desc(rcpReceiptsTable.rcpSerial))
      .limit(1);

    const prevRcpTag = prev[0]?.rcpTag ?? GENESIS_RCP_TAG;
    const nextSerial = (prev[0]?.rcpSerial ?? 0) + 1;

    const rcpTag = key
      ? rcpHmac(key, { ...input, bridgeHash, protocolManifest, issuedAt, prevRcpTag })
      : null;

    const [row] = await tx
      .insert(rcpReceiptsTable)
      .values({
        rcpSerial: nextSerial,
        stcChainHead: input.stcChainHead,
        wecChainHead: input.wecChainHead,
        rhaChainHead: input.rhaChainHead,
        bridgeHash,
        protocolManifest,
        rcpTag,
        prevRcpTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRcpChain(limit = 50): Promise<RcpReceipt[]> {
  return db.select().from(rcpReceiptsTable).orderBy(desc(rcpReceiptsTable.rcpSerial)).limit(limit);
}
