/**
 * PCM-XLI: Human Oversight Receipt (HOR)
 * ────────────────────────────────────────────────────────────────────────────
 * EU AI Act Art. 22 requires that flagged AI outputs be reviewed by a human
 * before delivery to a client. The Legal AI engine already emits
 * `humanOversightRequired=true` for low-confidence / abstained / caveated runs.
 *
 * This module closes the remaining gap: when a reviewer explicitly approves,
 * rejects, or escalates a flagged run, that decision is bound into a
 * CRTA-chained receipt tag — making the oversight decision as tamper-evident
 * as the AI run itself.
 *
 * HONESTY BOUNDARY:
 *   - Tag is HMAC-SHA256(COMPLIANCE_RECEIPT_KEY, payload). Dormant-until-keyed:
 *     without the env var, decisions are recorded with `keyed: false` and the
 *     tag is null. The absence is on the record, never silently implied.
 *   - This does NOT prevent a reviewer from approving a bad run — it proves
 *     that a human made a recorded, attributable decision after seeing the run.
 *   - Chain is single-writer within a process; cross-process serialization uses
 *     a Postgres advisory lock identical to the legal verify ledger.
 *
 * Invention family: EU AI Act compliance bridge (PCM-XLI, GP-NP-61).
 */

import { createHmac, randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import {
  humanOversightReceiptsTable,
  type HumanOversightReceipt,
} from "@workspace/db/schema";
import { desc, eq, sql } from "drizzle-orm";

export const GENESIS_HOR_TAG = "0".repeat(64) as string;
const HOR_LOCK_KEY = 0x484f5220n; // "HOR " in hex

// ── Key access ───────────────────────────────────────────────────────────────
function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function horHmac(
  key: Buffer,
  payload: {
    runId: string;
    reviewerId: string;
    decision: string;
    basis: string;
    issuedAt: string;
    prevHorTag: string;
  },
): string {
  const msg = [
    payload.runId,
    payload.reviewerId,
    payload.decision,
    payload.basis,
    payload.issuedAt,
    payload.prevHorTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── Types ─────────────────────────────────────────────────────────────────────
export type OversightDecision = "approved" | "rejected" | "escalated";

export interface RecordOversightInput {
  runId: string;
  reviewerId: string;
  decision: OversightDecision;
  basis: string;
}

export interface OversightReceiptResult {
  horSerial: number;
  runId: string;
  reviewerId: string;
  decision: OversightDecision;
  basis: string;
  horTag: string | null;
  prevHorTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── Head reader ───────────────────────────────────────────────────────────────
async function headTag(tx: typeof db): Promise<{ tag: string; serial: number }> {
  const [row] = await (tx as any)
    .select({
      horTag: humanOversightReceiptsTable.horTag,
      horSerial: humanOversightReceiptsTable.horSerial,
    })
    .from(humanOversightReceiptsTable)
    .orderBy(desc(humanOversightReceiptsTable.id))
    .limit(1);
  return {
    tag: row?.horTag ?? GENESIS_HOR_TAG,
    serial: row?.horSerial ?? 0,
  };
}

// ── Write ─────────────────────────────────────────────────────────────────────
/**
 * Record an oversight decision and bind it into the HOR CRTA chain.
 * Returns the receipt on success, null on failure (never throws).
 */
export async function recordOversightDecision(
  input: RecordOversightInput,
): Promise<OversightReceiptResult | null> {
  try {
    const issuedAt = new Date().toISOString();
    const key = getKey();
    let result: OversightReceiptResult | null = null;

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${HOR_LOCK_KEY}::bigint)`);
      const head = await headTag(tx as any);
      const prevHorTag = head.tag;
      const horSerial = head.serial + 1;

      const horTag = key
        ? horHmac(key, {
            runId: input.runId,
            reviewerId: input.reviewerId,
            decision: input.decision,
            basis: input.basis,
            issuedAt,
            prevHorTag,
          })
        : null;

      await tx.insert(humanOversightReceiptsTable).values({
        horSerial,
        runId: input.runId,
        reviewerId: input.reviewerId,
        decision: input.decision,
        basis: input.basis,
        horTag,
        prevHorTag,
        keyed: key !== null,
        issuedAt,
      });

      result = {
        horSerial,
        runId: input.runId,
        reviewerId: input.reviewerId,
        decision: input.decision as OversightDecision,
        basis: input.basis,
        horTag,
        prevHorTag,
        keyed: key !== null,
        issuedAt,
      };
    });

    return result;
  } catch (err) {
    console.error("[HOR] recordOversightDecision failed:", err);
    return null;
  }
}

// ── Read ──────────────────────────────────────────────────────────────────────
export async function getOversightDecision(
  runId: string,
): Promise<HumanOversightReceipt | null> {
  try {
    const [row] = await db
      .select()
      .from(humanOversightReceiptsTable)
      .where(eq(humanOversightReceiptsTable.runId, runId))
      .limit(1);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getOversightChain(
  limit = 50,
): Promise<HumanOversightReceipt[]> {
  try {
    return await db
      .select()
      .from(humanOversightReceiptsTable)
      .orderBy(desc(humanOversightReceiptsTable.id))
      .limit(limit);
  } catch {
    return [];
  }
}

export async function getOversightChainStats(): Promise<{
  total: number;
  keyed: boolean;
  genesisTag: string;
}> {
  try {
    const rows = await db
      .select({ count: sql<number>`count(*)`, keyed: humanOversightReceiptsTable.keyed })
      .from(humanOversightReceiptsTable)
      .limit(1);
    const total = Number(rows[0]?.count ?? 0);
    const keyed = rows[0]?.keyed ?? false;
    return { total, keyed, genesisTag: GENESIS_HOR_TAG };
  } catch {
    return { total: 0, keyed: false, genesisTag: GENESIS_HOR_TAG };
  }
}
