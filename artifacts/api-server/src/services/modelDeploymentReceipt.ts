/**
 * PCM-XLIX: Model Deployment Receipt (MDR)
 * ────────────────────────────────────────────────────────────────────────────
 * When an AI model is deployed to production, nothing in the compliance chain
 * currently proves that the model you certified is the model that actually ran.
 * The deployment configuration (model ID, version, endpoint, system prompt,
 * inference parameters) can drift silently — a lower-capability model, a
 * misconfigured temperature, or a substituted endpoint would all look valid to
 * downstream logging.
 *
 * MDR seals the full deployment configuration into a CRTA-chained receipt at
 * the moment of go-live. Any post-certification parameter drift causes the
 * chain to diverge from the certified anchor — "you are running the certified
 * config" is now a tamper-evident, chain-verifiable claim.
 *
 * Chain construction:
 *   MDR-n = HMAC(key,
 *     modelId ∥ modelVersion ∥ endpointUrl ∥ systemPromptHash ∥
 *     temperature ∥ maxTokens ∥ deployedBy ∥ issuedAt ∥ prevMdrTag)
 *
 * HONESTY BOUNDARY:
 *   - MDR records WHAT THE CALLER DECLARES at deployment time. It does not
 *     introspect the running model or verify the endpoint — it seals the
 *     declared config. If the declared config is wrong, the receipt is wrong.
 *   - systemPromptHash must be computed by the caller (sha256 of the prompt
 *     text before submission). MDR binds the hash, not the prompt text.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI deployment trustworthiness (PCM-XLIX, GP-NP-69).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  modelDeploymentReceiptsTable,
  type ModelDeploymentReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_MDR_TAG = "0".repeat(64) as string;
const MDR_LOCK_KEY = 0x4d445220n; // "MDR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function mdrHmac(
  key: Buffer,
  payload: {
    modelId: string;
    modelVersion: string;
    endpointUrl: string;
    systemPromptHash: string;
    temperature: string;
    maxTokens: string;
    deployedBy: string;
    issuedAt: string;
    prevMdrTag: string;
  },
): string {
  const msg = [
    payload.modelId,
    payload.modelVersion,
    payload.endpointUrl,
    payload.systemPromptHash,
    payload.temperature,
    payload.maxTokens,
    payload.deployedBy,
    payload.issuedAt,
    payload.prevMdrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordModelDeployment(input: {
  modelId: string;
  modelVersion: string;
  endpointUrl: string;
  systemPromptHash: string;
  temperature: string;
  maxTokens: string;
  deployedBy: string;
}): Promise<ModelDeploymentReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${MDR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(modelDeploymentReceiptsTable)
      .orderBy(desc(modelDeploymentReceiptsTable.mdrSerial))
      .limit(1);

    const prevMdrTag = prev[0]?.mdrTag ?? GENESIS_MDR_TAG;
    const nextSerial = (prev[0]?.mdrSerial ?? 0) + 1;

    const mdrTag = key
      ? mdrHmac(key, { ...input, issuedAt, prevMdrTag })
      : null;

    const [row] = await tx
      .insert(modelDeploymentReceiptsTable)
      .values({
        mdrSerial: nextSerial,
        ...input,
        mdrTag,
        prevMdrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getMdrChain(limit = 50): Promise<ModelDeploymentReceipt[]> {
  return db
    .select()
    .from(modelDeploymentReceiptsTable)
    .orderBy(desc(modelDeploymentReceiptsTable.mdrSerial))
    .limit(limit);
}

export async function getLatestDeployment(): Promise<ModelDeploymentReceipt | null> {
  const rows = await db
    .select()
    .from(modelDeploymentReceiptsTable)
    .orderBy(desc(modelDeploymentReceiptsTable.mdrSerial))
    .limit(1);
  return rows[0] ?? null;
}
