/**
 * PCM-XLII: Monitoring Review Receipt (MRR)
 * ────────────────────────────────────────────────────────────────────────────
 * ISO/IEC 42001 §9.1 requires a documented monitoring programme with a defined
 * review cadence. The enclave-monitor workflow runs continuously, but the human
 * reviews of its output were previously undocumented — existing only as informal
 * observations with no tamper-evident record.
 *
 * This module closes the gap: each scheduled monitoring review is bound into a
 * CRTA-chained receipt tag. The key innovation is that the monitoring review
 * receipt chain lives INSIDE the system's own evidence chain — the system has
 * a self-verifying record of having been reviewed at the required cadence.
 *
 * HONESTY BOUNDARY:
 *   - Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY). Without the key, reviews
 *     are recorded with `keyed: false` and tag is null.
 *   - This proves a human LOOKED AT the posture at a given time. It does not
 *     prove the review was thorough or that the reviewer had sufficient expertise.
 *   - `chainHeadSnapshot` is a sha256 of the latest enclave monitor output at
 *     review time — supplied by the caller, not re-derived here.
 *
 * Invention family: ISO 42001 compliance bridge (PCM-XLII, GP-NP-62).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import {
  monitoringReviewReceiptsTable,
  type MonitoringReviewReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_MRR_TAG = "0".repeat(64) as string;
const MRR_LOCK_KEY = 0x4d525220n; // "MRR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function mrrHmac(
  key: Buffer,
  payload: {
    reviewerId: string;
    chainHeadSnapshot: string;
    postureSummaryHash: string;
    nextReviewDue: string;
    issuedAt: string;
    prevMrrTag: string;
  },
): string {
  const msg = [
    payload.reviewerId,
    payload.chainHeadSnapshot,
    payload.postureSummaryHash,
    payload.nextReviewDue,
    payload.issuedAt,
    payload.prevMrrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

export function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface RecordMonitoringReviewInput {
  reviewerId: string;
  chainHeadSnapshot: string;
  postureSummary: Record<string, unknown>;
  nextReviewDue: string; // ISO date string YYYY-MM-DD
}

export interface MonitoringReviewReceiptResult {
  mrrSerial: number;
  reviewerId: string;
  chainHeadSnapshot: string;
  postureSummary: Record<string, unknown>;
  nextReviewDue: string;
  mrrTag: string | null;
  prevMrrTag: string;
  keyed: boolean;
  issuedAt: string;
}

async function headTag(tx: typeof db): Promise<{ tag: string; serial: number }> {
  const [row] = await (tx as any)
    .select({
      mrrTag: monitoringReviewReceiptsTable.mrrTag,
      mrrSerial: monitoringReviewReceiptsTable.mrrSerial,
    })
    .from(monitoringReviewReceiptsTable)
    .orderBy(desc(monitoringReviewReceiptsTable.id))
    .limit(1);
  return {
    tag: row?.mrrTag ?? GENESIS_MRR_TAG,
    serial: row?.mrrSerial ?? 0,
  };
}

// ── Write ─────────────────────────────────────────────────────────────────────
export async function recordMonitoringReview(
  input: RecordMonitoringReviewInput,
): Promise<MonitoringReviewReceiptResult | null> {
  try {
    const issuedAt = new Date().toISOString();
    const key = getKey();
    const postureSummaryHash = sha256(JSON.stringify(input.postureSummary));
    let result: MonitoringReviewReceiptResult | null = null;

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${MRR_LOCK_KEY}::bigint)`);
      const head = await headTag(tx as any);
      const prevMrrTag = head.tag;
      const mrrSerial = head.serial + 1;

      const mrrTag = key
        ? mrrHmac(key, {
            reviewerId: input.reviewerId,
            chainHeadSnapshot: input.chainHeadSnapshot,
            postureSummaryHash,
            nextReviewDue: input.nextReviewDue,
            issuedAt,
            prevMrrTag,
          })
        : null;

      await tx.insert(monitoringReviewReceiptsTable).values({
        mrrSerial,
        reviewerId: input.reviewerId,
        chainHeadSnapshot: input.chainHeadSnapshot,
        postureSummary: input.postureSummary,
        nextReviewDue: input.nextReviewDue,
        mrrTag,
        prevMrrTag,
        keyed: key !== null,
        issuedAt,
      });

      result = {
        mrrSerial,
        reviewerId: input.reviewerId,
        chainHeadSnapshot: input.chainHeadSnapshot,
        postureSummary: input.postureSummary,
        nextReviewDue: input.nextReviewDue,
        mrrTag,
        prevMrrTag,
        keyed: key !== null,
        issuedAt,
      };
    });

    return result;
  } catch (err) {
    console.error("[MRR] recordMonitoringReview failed:", err);
    return null;
  }
}

export async function getMonitoringReviewChain(
  limit = 50,
): Promise<MonitoringReviewReceipt[]> {
  try {
    return await db
      .select()
      .from(monitoringReviewReceiptsTable)
      .orderBy(desc(monitoringReviewReceiptsTable.id))
      .limit(limit);
  } catch {
    return [];
  }
}

export async function getMonitoringReviewStats(): Promise<{
  total: number;
  keyed: boolean;
  latestReviewAt: string | null;
  nextReviewDue: string | null;
}> {
  try {
    const [latest] = await db
      .select()
      .from(monitoringReviewReceiptsTable)
      .orderBy(desc(monitoringReviewReceiptsTable.id))
      .limit(1);
    const [countRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(monitoringReviewReceiptsTable);
    return {
      total: Number(countRow?.count ?? 0),
      keyed: latest?.keyed ?? false,
      latestReviewAt: latest?.issuedAt ?? null,
      nextReviewDue: latest?.nextReviewDue ?? null,
    };
  } catch {
    return { total: 0, keyed: false, latestReviewAt: null, nextReviewDue: null };
  }
}
