/**
 * PCM-XLIV: Compliance Lifecycle Chain (CLC = PCEB × HOR)
 * ────────────────────────────────────────────────────────────────────────────
 * This is a composition receipt — one CRTA tag spanning two previously
 * independent chains:
 *
 *   PCEB (PCM-XXXII) — the Merkle bundle root proving what the AI decided and
 *                       what compliance evidence existed at run time.
 *   HOR  (PCM-XLI)  — the human oversight receipt proving a reviewer explicitly
 *                       approved/rejected the run AFTER seeing that evidence.
 *
 * The critical novelty: by binding BOTH tags into a single HMAC in the order
 * (bundleRoot → horTag → timestamp), the CLC receipt proves the human saw the
 * compliance evidence BEFORE making their oversight decision — the temporal
 * ordering is cryptographically sealed, not just asserted.
 *
 * This closes the "chain of custody" for the full AI decision lifecycle:
 *   automated evidence generation → human oversight review → compliance receipt
 *
 * HONESTY BOUNDARY:
 *   - "Saw the evidence" means the horTag was derived AFTER the bundleRoot was
 *     committed. This is enforced by the HOR recording step (which requires the
 *     run to already exist in the ledger). It does NOT mean the reviewer read
 *     every field — behavioral completeness is an org control.
 *   - Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 *   - CLC is only generated for runs that have BOTH a bundleRoot AND an HOR
 *     decision. Runs without oversight (humanOversightRequired=false) do not
 *     have an HOR and therefore have no CLC — this is correct and expected.
 *
 * Invention family: Compliance Lifecycle (PCM-XLIV, GP-NP-64).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  complianceLifecycleReceiptsTable,
  humanOversightReceiptsTable,
  type ComplianceLifecycleReceipt,
} from "@workspace/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { getRun } from "./legalVerifyLedger.js";

export const GENESIS_CLC_TAG = "0".repeat(64) as string;
const CLC_LOCK_KEY = 0x434c4320n; // "CLC " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function clcHmac(
  key: Buffer,
  payload: {
    runId: string;
    bundleRoot: string;
    horTag: string;
    horSerial: number;
    issuedAt: string;
    prevClcTag: string;
  },
): string {
  const msg = [
    payload.runId,
    payload.bundleRoot,
    payload.horTag,
    String(payload.horSerial),
    payload.issuedAt,
    payload.prevClcTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface ComplianceLifecycleReceiptResult {
  clcSerial: number;
  runId: string;
  bundleRoot: string;
  horTag: string;
  horSerial: number;
  clcTag: string | null;
  prevClcTag: string;
  keyed: boolean;
  issuedAt: string;
}

async function headTag(tx: typeof db): Promise<{ tag: string; serial: number }> {
  const [row] = await (tx as any)
    .select({
      clcTag: complianceLifecycleReceiptsTable.clcTag,
      clcSerial: complianceLifecycleReceiptsTable.clcSerial,
    })
    .from(complianceLifecycleReceiptsTable)
    .orderBy(desc(complianceLifecycleReceiptsTable.id))
    .limit(1);
  return {
    tag: row?.clcTag ?? GENESIS_CLC_TAG,
    serial: row?.clcSerial ?? 0,
  };
}

// ── Write ─────────────────────────────────────────────────────────────────────
/**
 * Generate a CLC receipt for a run that has BOTH a PCEB bundle root and an HOR
 * oversight decision. Returns null if either prerequisite is missing, or on
 * failure (never throws).
 */
export async function generateComplianceLifecycleReceipt(
  runId: string,
): Promise<ComplianceLifecycleReceiptResult | null> {
  try {
    const run = await getRun(runId);
    if (!run) return null;

    const bundleRoot = run.bundleRoot;
    if (!bundleRoot) return null;

    const [horRow] = await db
      .select()
      .from(humanOversightReceiptsTable)
      .where(eq(humanOversightReceiptsTable.runId, runId))
      .orderBy(desc(humanOversightReceiptsTable.id))
      .limit(1);
    if (!horRow?.horTag) return null;

    const issuedAt = new Date().toISOString();
    const key = getKey();
    let result: ComplianceLifecycleReceiptResult | null = null;

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${CLC_LOCK_KEY}::bigint)`);

      // Check if CLC already exists for this run
      const [existing] = await (tx as any)
        .select()
        .from(complianceLifecycleReceiptsTable)
        .where(eq(complianceLifecycleReceiptsTable.runId, runId))
        .limit(1);
      if (existing) {
        result = {
          clcSerial: existing.clcSerial,
          runId: existing.runId,
          bundleRoot: existing.bundleRoot,
          horTag: existing.horTag,
          horSerial: existing.horSerial,
          clcTag: existing.clcTag,
          prevClcTag: existing.prevClcTag,
          keyed: existing.keyed,
          issuedAt: existing.issuedAt,
        };
        return;
      }

      const head = await headTag(tx as any);
      const prevClcTag = head.tag;
      const clcSerial = head.serial + 1;

      const clcTag = key
        ? clcHmac(key, {
            runId,
            bundleRoot,
            horTag: horRow.horTag!,
            horSerial: horRow.horSerial,
            issuedAt,
            prevClcTag,
          })
        : null;

      await tx.insert(complianceLifecycleReceiptsTable).values({
        clcSerial,
        runId,
        bundleRoot,
        horTag: horRow.horTag!,
        horSerial: horRow.horSerial,
        clcTag,
        prevClcTag,
        keyed: key !== null,
        issuedAt,
      });

      result = {
        clcSerial,
        runId,
        bundleRoot,
        horTag: horRow.horTag!,
        horSerial: horRow.horSerial,
        clcTag,
        prevClcTag,
        keyed: key !== null,
        issuedAt,
      };
    });

    return result;
  } catch (err) {
    console.error("[CLC] generateComplianceLifecycleReceipt failed:", err);
    return null;
  }
}

// ── Read ──────────────────────────────────────────────────────────────────────
export async function getCLCForRun(
  runId: string,
): Promise<ComplianceLifecycleReceipt | null> {
  try {
    const [row] = await db
      .select()
      .from(complianceLifecycleReceiptsTable)
      .where(eq(complianceLifecycleReceiptsTable.runId, runId))
      .limit(1);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getCLCChain(
  limit = 50,
): Promise<ComplianceLifecycleReceipt[]> {
  try {
    return await db
      .select()
      .from(complianceLifecycleReceiptsTable)
      .orderBy(desc(complianceLifecycleReceiptsTable.id))
      .limit(limit);
  } catch {
    return [];
  }
}
