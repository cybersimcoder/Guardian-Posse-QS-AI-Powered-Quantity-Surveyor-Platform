/**
 * PCM-CVII: Inference CRTA Bridge (ICB)
 *
 * Records a tamper-evident CRTA receipt for every AI inference call:
 * model version + input hash + output hash + latency sealed into an HMAC chain.
 * Optionally signed with ML-DSA-65 via the QSR tier (PCM-CVI).
 *
 * Chain construction:
 *   icrRoot = sha256(modelId ∥ modelVersion ∥ inputHash ∥ outputHash ∥ latencyMs ∥ runId ∥ issuedAt)
 *   icrTag  = HMAC(ICB_RECEIPT_KEY, icrRoot ∥ purpose ∥ prevIcrTag)
 *
 * Dormant-until-keyed: ICB_RECEIPT_KEY (≥32 chars)
 * Advisory lock: 0x49434220n ('I','C','B',' ')
 * Patent: GP-#127 (preparing)
 */

import crypto from "node:crypto";
import { db } from "@workspace/db";
import { aiInferenceReceiptsTable } from "@workspace/db/schema";
import { desc, sql, eq, gte } from "drizzle-orm";

const ICB_LOCK_KEY = 0x49434220n;
const GENESIS_ICR_TAG = "GENESIS_ICR_TAG_PCM_CVII_2026";

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function hmac(key: string, data: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

export interface InferenceInput {
  runId: string;
  modelId: string;
  modelVersion: string;
  inputHash: string;       // sha256 of the prompt/input (caller computes)
  outputHash: string;      // sha256 of the model response (caller computes)
  latencyMs: number;
  purpose?: string;        // e.g. "legal-qa", "risk-eval", "inference-chain"
  callerAgent?: string;
}

export interface InferenceReceipt {
  id: number;
  icrSerial: number;
  runId: string;
  modelId: string;
  modelVersion: string;
  inputHash: string;
  outputHash: string;
  latencyMs: number;
  purpose: string;
  callerAgent: string;
  icrRoot: string;
  icrTag: string | null;
  prevIcrTag: string;
  qsrReceiptId: number | null;
  keyed: boolean;
  issuedAt: string;
  createdAt: Date;
}

export async function recordInference(input: InferenceInput): Promise<InferenceReceipt | null> {
  const client = await db.$client.connect();
  try {
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(ICB_LOCK_KEY)]);

    const prevRows = await db
      .select({ icrTag: aiInferenceReceiptsTable.icrTag })
      .from(aiInferenceReceiptsTable)
      .orderBy(desc(aiInferenceReceiptsTable.icrSerial))
      .limit(1);
    const prevIcrTag = prevRows[0]?.icrTag ?? GENESIS_ICR_TAG;

    const countResult = await client.query("SELECT COUNT(*) FROM ai_inference_receipts");
    const icrSerial = parseInt(countResult.rows[0].count as string, 10) + 1;

    const issuedAt = new Date().toISOString();
    const purpose = input.purpose ?? "inference";
    const callerAgent = input.callerAgent ?? "system";

    // Compute deterministic root (model + io binding)
    const icrRoot = sha256(
      [input.modelId, input.modelVersion, input.inputHash, input.outputHash,
       String(input.latencyMs), input.runId, issuedAt].join("|")
    );

    // HMAC chain (dormant-until-keyed)
    const key = process.env.ICB_RECEIPT_KEY;
    let icrTag: string | null = null;
    let keyed = false;
    if (key && key.length >= 32) {
      icrTag = hmac(key, [icrRoot, purpose, prevIcrTag].join("|"));
      keyed = true;
    }

    const [row] = await db
      .insert(aiInferenceReceiptsTable)
      .values({
        icrSerial,
        runId: input.runId,
        modelId: input.modelId,
        modelVersion: input.modelVersion,
        inputHash: input.inputHash,
        outputHash: input.outputHash,
        latencyMs: input.latencyMs,
        purpose,
        callerAgent,
        icrRoot,
        icrTag,
        prevIcrTag,
        qsrReceiptId: null,
        keyed,
        issuedAt,
      })
      .returning();

    return row as InferenceReceipt;
  } finally {
    client.release();
  }
}

export async function getInferenceChain(limit = 50): Promise<InferenceReceipt[]> {
  return db
    .select()
    .from(aiInferenceReceiptsTable)
    .orderBy(desc(aiInferenceReceiptsTable.icrSerial))
    .limit(limit) as Promise<InferenceReceipt[]>;
}

export async function getInferenceStats() {
  const [totalRow]  = await db.select({ c: sql<number>`count(*)` }).from(aiInferenceReceiptsTable);
  const [keyedRow]  = await db.select({ c: sql<number>`count(*)` }).from(aiInferenceReceiptsTable).where(eq(aiInferenceReceiptsTable.keyed, true));
  const since24h    = new Date(Date.now() - 86_400_000).toISOString();
  const [recentRow] = await db.select({ c: sql<number>`count(*)` }).from(aiInferenceReceiptsTable).where(gte(aiInferenceReceiptsTable.issuedAt, since24h));
  return {
    total:   Number(totalRow?.c ?? 0),
    keyed:   Number(keyedRow?.c ?? 0),
    last24h: Number(recentRow?.c ?? 0),
    hasKey:  !!(process.env.ICB_RECEIPT_KEY && process.env.ICB_RECEIPT_KEY.length >= 32),
  };
}
