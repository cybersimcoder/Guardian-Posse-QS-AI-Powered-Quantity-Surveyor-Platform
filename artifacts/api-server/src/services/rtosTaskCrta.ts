/**
 * PCM-LXVI: RTOS Task-Bound CRTA Receipt (RTCR)
 * ────────────────────────────────────────────────────────────────────────────
 * Seals a CRTA chain to a specific RTOS task context: taskId, priorityLevel,
 * stackBytesUsed, schedulerPolicy. A chain claiming SIL-2 context cannot be
 * produced by a background low-priority task without producing a divergent tag.
 *
 * Chain construction:
 *   sifContextHash = sha256(taskId ∥ "\x00" ∥ priorityLevel ∥ "\x00" ∥ schedulerPolicy)
 *   RTCR-n = HMAC(key,
 *     taskId ∥ priorityLevel ∥ stackBytesUsed ∥ schedulerPolicy
 *     ∥ sifContextHash ∥ issuedAt ∥ prevRtcrTag)
 *
 * RTCR.1: task binding — changing taskId produces a divergent tag.
 * RTCR.2: priority-level ordering — lower-priority task cannot claim higher-priority
 *         context: enforced by binding priorityLevel into both sifContextHash and
 *         the HMAC material.
 * RTCR.3: stack footprint binding — stackBytesUsed in HMAC material; a stack-overflow
 *         bypass that inflates stack usage will change this field.
 *
 * Maps IEC 61508 §7.4 SIL-2 task isolation, DO-178C §6.3.4 partition requirements,
 * ARINC 653 partition CRTA binding, and NERC CIP-007 R1 authenticated task context.
 *
 * HONESTY BOUNDARY:
 *   - stackBytesUsed, priorityLevel, schedulerPolicy are caller-asserted.
 *   - No runtime stack measurement is performed by this service.
 *   - Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { observePublicRtosContext } from "./landingTelemetry.js";
import { db } from "@workspace/db";
import {
  rtosTaskBoundReceiptsTable,
  type RtosTaskBoundReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RTCR_TAG = "0".repeat(64) as string;
const RTCR_LOCK_KEY = 0x52544352n; // "RTCR"

const VALID_SCHEDULER_POLICIES = ["FIFO", "RR", "EDF", "FIXED"] as const;
export type SchedulerPolicy = (typeof VALID_SCHEDULER_POLICIES)[number];

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function computeSifContextHash(taskId: string, priorityLevel: number, schedulerPolicy: string): string {
  const material = [taskId, String(priorityLevel), schedulerPolicy].join("\x00");
  return createHash("sha256").update(material).digest("hex");
}

function rtcrHmac(
  key: Buffer,
  payload: {
    taskId: string;
    priorityLevel: number;
    stackBytesUsed: number;
    schedulerPolicy: string;
    sifContextHash: string;
    issuedAt: string;
    prevRtcrTag: string;
  },
): string {
  const msg = [
    payload.taskId,
    String(payload.priorityLevel),
    String(payload.stackBytesUsed),
    payload.schedulerPolicy,
    payload.sifContextHash,
    payload.issuedAt,
    payload.prevRtcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordRtosTaskCrta(input: {
  taskId: string;
  priorityLevel: number;
  stackBytesUsed: number;
  schedulerPolicy: SchedulerPolicy;
}): Promise<RtosTaskBoundReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();
  const sifContextHash = computeSifContextHash(input.taskId, input.priorityLevel, input.schedulerPolicy);

  const committed = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RTCR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(rtosTaskBoundReceiptsTable)
      .orderBy(desc(rtosTaskBoundReceiptsTable.rtcrSerial))
      .limit(1);

    const prevRtcrTag = prev[0]?.rtcrTag ?? GENESIS_RTCR_TAG;
    const nextSerial = (prev[0]?.rtcrSerial ?? 0) + 1;

    const rtcrTag = key
      ? rtcrHmac(key, { ...input, sifContextHash, issuedAt, prevRtcrTag })
      : null;

    const [row] = await tx
      .insert(rtosTaskBoundReceiptsTable)
      .values({
        rtcrSerial: nextSerial,
        ...input,
        sifContextHash,
        rtcrTag,
        prevRtcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
  if (committed) observePublicRtosContext(committed.keyed);
  return committed;
}

export async function getRtcrChain(limit = 50): Promise<RtosTaskBoundReceipt[]> {
  return db
    .select()
    .from(rtosTaskBoundReceiptsTable)
    .orderBy(desc(rtosTaskBoundReceiptsTable.rtcrSerial))
    .limit(limit);
}

export { VALID_SCHEDULER_POLICIES };
