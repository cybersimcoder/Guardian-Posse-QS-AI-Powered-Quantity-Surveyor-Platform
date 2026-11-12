/**
 * PCM-LIII: Audit Trail Receipt (AUR)
 * ────────────────────────────────────────────────────────────────────────────
 * Audit logs are the last line of accountability defense for AI systems — but
 * audit logs themselves are mutable. A determined insider can delete or alter
 * log records to hide unauthorized data access, silent model substitutions, or
 * configuration changes. The audit log cannot audit itself.
 *
 * AUR seals each significant audit event (eventType, actor, resourceId,
 * actionSummaryHash, outcome) into a CRTA chain at the moment the event occurs.
 * Any subsequent deletion or alteration of the sealed event causes the chain to
 * diverge from the anchored tag — "this audit log has not been tampered with"
 * is now a chain-verifiable claim that does not depend on the integrity of the
 * audit store itself.
 *
 * Chain construction:
 *   AUR-n = HMAC(key,
 *     eventType ∥ actor ∥ resourceId ∥ actionSummaryHash ∥ outcome ∥
 *     issuedAt ∥ prevAurTag)
 *
 * HONESTY BOUNDARY:
 *   - AUR proves that an event was DECLARED at a specific time. It does not
 *     independently verify that the event happened — it makes the declared event
 *     tamper-evident and attribution-bound.
 *   - actionSummaryHash must be sha256(JSON.stringify(actionDetails)) computed
 *     by the caller. AUR binds the hash; it does not see the action details.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI audit integrity (PCM-LIII, GP-NP-73).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  auditTrailReceiptsTable,
  type AuditTrailReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";

export const GENESIS_AUR_TAG = "0".repeat(64) as string;
const AUR_LOCK_KEY = 0x41555220n; // "AUR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function aurHmac(
  key: Buffer,
  payload: {
    eventType: string;
    actor: string;
    resourceId: string;
    actionSummaryHash: string;
    outcome: string;
    issuedAt: string;
    prevAurTag: string;
  },
): string {
  const msg = [
    payload.eventType,
    payload.actor,
    payload.resourceId,
    payload.actionSummaryHash,
    payload.outcome,
    payload.issuedAt,
    payload.prevAurTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type AuditEventType = "data_access" | "config_change" | "model_invocation" | "admin_action";
export type AuditOutcome = "success" | "failure" | "partial";

export async function recordAuditEvent(input: {
  eventType: AuditEventType;
  actor: string;
  resourceId: string;
  actionSummaryHash: string;
  outcome: AuditOutcome;
}): Promise<AuditTrailReceipt | null> {
  await ensureAuditEvidenceSchema();
  return db.transaction(tx => recordAuditEventInTransaction(tx, input));
}

/** Share the caller's transaction so a calculation and all its receipts commit atomically. */
export async function recordAuditEventInTransaction(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: { eventType: AuditEventType; actor: string; resourceId: string; actionSummaryHash: string; outcome: AuditOutcome },
): Promise<AuditTrailReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${AUR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(auditTrailReceiptsTable)
      .orderBy(desc(auditTrailReceiptsTable.aurSerial))
      .limit(1);

    const prevAurTag = prev[0]?.aurTag ?? GENESIS_AUR_TAG;
    const nextSerial = (prev[0]?.aurSerial ?? 0) + 1;

    const aurTag = key
      ? aurHmac(key, { ...input, issuedAt, prevAurTag })
      : null;

    const [row] = await tx
      .insert(auditTrailReceiptsTable)
      .values({
        aurSerial: nextSerial,
        ...input,
        aurTag,
        prevAurTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
}

export async function getAurChain(limit = 50): Promise<AuditTrailReceipt[]> {
  return db
    .select()
    .from(auditTrailReceiptsTable)
    .orderBy(desc(auditTrailReceiptsTable.aurSerial))
    .limit(limit);
}
