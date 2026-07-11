/**
 * PCM-L: Prompt Integrity Receipt (PIR)
 * ────────────────────────────────────────────────────────────────────────────
 * System prompt injection is one of the most overlooked AI governance gaps:
 * the system prompt can be silently swapped at runtime without any record in
 * the compliance chain. A model that passes all red-team tests with prompt V1
 * may behave entirely differently with a substituted prompt V2.
 *
 * PIR seals the approved system prompt's SHA-256 hash + version + purpose into
 * a CRTA-chained receipt at the point of human approval. If the runtime prompt
 * hash does not match the latest PIR's promptHash, the discrepancy is detectable
 * — "the approved prompt is the running prompt" becomes a tamper-evident claim.
 *
 * Chain construction:
 *   PIR-n = HMAC(key,
 *     promptVersion ∥ promptHash ∥ purpose ∥ approvedBy ∥ issuedAt ∥ prevPirTag)
 *
 * HONESTY BOUNDARY:
 *   - PIR proves that an APPROVER signed off on a specific prompt hash at a
 *     specific time. It does not prevent a different prompt from being used at
 *     runtime — it makes such substitution detectable by a verifier.
 *   - The caller must compute promptHash = sha256(systemPromptText) before
 *     submitting. PIR binds the hash; it never sees the prompt text itself.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI prompt governance (PCM-L, GP-NP-70).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  promptIntegrityReceiptsTable,
  type PromptIntegrityReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_PIR_TAG = "0".repeat(64) as string;
const PIR_LOCK_KEY = 0x50495220n; // "PIR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function pirHmac(
  key: Buffer,
  payload: {
    promptVersion: string;
    promptHash: string;
    purpose: string;
    approvedBy: string;
    issuedAt: string;
    prevPirTag: string;
  },
): string {
  const msg = [
    payload.promptVersion,
    payload.promptHash,
    payload.purpose,
    payload.approvedBy,
    payload.issuedAt,
    payload.prevPirTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordPromptApproval(input: {
  promptVersion: string;
  promptHash: string;
  purpose: string;
  approvedBy: string;
}): Promise<PromptIntegrityReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${PIR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(promptIntegrityReceiptsTable)
      .orderBy(desc(promptIntegrityReceiptsTable.pirSerial))
      .limit(1);

    const prevPirTag = prev[0]?.pirTag ?? GENESIS_PIR_TAG;
    const nextSerial = (prev[0]?.pirSerial ?? 0) + 1;

    const pirTag = key
      ? pirHmac(key, { ...input, issuedAt, prevPirTag })
      : null;

    const [row] = await tx
      .insert(promptIntegrityReceiptsTable)
      .values({
        pirSerial: nextSerial,
        ...input,
        pirTag,
        prevPirTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getPirChain(limit = 50): Promise<PromptIntegrityReceipt[]> {
  return db
    .select()
    .from(promptIntegrityReceiptsTable)
    .orderBy(desc(promptIntegrityReceiptsTable.pirSerial))
    .limit(limit);
}

export async function getLatestPromptReceipt(): Promise<PromptIntegrityReceipt | null> {
  const rows = await db
    .select()
    .from(promptIntegrityReceiptsTable)
    .orderBy(desc(promptIntegrityReceiptsTable.pirSerial))
    .limit(1);
  return rows[0] ?? null;
}
