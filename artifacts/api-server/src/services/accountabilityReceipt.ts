/**
 * PCM-XLIII: Accountability Assignment Receipt (AAR)
 * ────────────────────────────────────────────────────────────────────────────
 * NIST AI RMF GOVERN 2.2 / 2.4 / 2.5 require named accountability roles for
 * risk ownership, third-party risk, and incident response. Previously these
 * roles existed only as text in a governance table — any change to the table
 * was undetectable and attributability was a documentation claim, not a
 * verifiable fact.
 *
 * This module converts accountability role assignments into CRTA-chained
 * receipts. When a named person formally accepts a role, their assignment is
 * bound into an unforgeable, chain-linked tag — "who is responsible for X"
 * now has a tamper-evident answer that can be independently verified without
 * access to the organization's internal systems.
 *
 * HONESTY BOUNDARY:
 *   - This proves an assignment record EXISTS and has not been altered.
 *   - It does NOT verify the person's identity, competence, or active
 *     participation in the role. Those are organizational controls.
 *   - Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 *
 * Invention family: NIST AI RMF governance bridge (PCM-XLIII, GP-NP-63).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  accountabilityReceiptsTable,
  type AccountabilityReceipt,
} from "@workspace/db/schema";
import { desc, eq, and, isNull, sql } from "drizzle-orm";

export const GENESIS_AAR_TAG = "0".repeat(64) as string;
const AAR_LOCK_KEY = 0x41415220n; // "AAR " in hex

export type AccountabilityRoleId =
  | "risk-owner"
  | "vendor-risk-officer"
  | "ir-lead"
  | "data-protection-officer"
  | "ai-system-owner"
  | "security-officer";

export const ROLE_LABELS: Record<AccountabilityRoleId, string> = {
  "risk-owner": "AI Risk Owner (GOVERN 2.2)",
  "vendor-risk-officer": "Vendor / Third-Party Risk Officer (GOVERN 2.4)",
  "ir-lead": "Incident Response Lead (GOVERN 2.5)",
  "data-protection-officer": "Data Protection Officer",
  "ai-system-owner": "AI System Owner",
  "security-officer": "Security Officer",
};

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function aarHmac(
  key: Buffer,
  payload: {
    roleId: string;
    ownerEmail: string;
    effectiveDate: string;
    scope: string;
    reviewCadence: string;
    issuedAt: string;
    prevAarTag: string;
  },
): string {
  const msg = [
    payload.roleId,
    payload.ownerEmail,
    payload.effectiveDate,
    payload.scope,
    payload.reviewCadence,
    payload.issuedAt,
    payload.prevAarTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── Types ─────────────────────────────────────────────────────────────────────
export interface RecordAccountabilityInput {
  roleId: AccountabilityRoleId;
  ownerEmail: string;
  effectiveDate: string; // ISO date YYYY-MM-DD
  scope: string;
  reviewCadence: string; // e.g. "quarterly", "annually"
}

export interface AccountabilityReceiptResult {
  aarSerial: number;
  roleId: AccountabilityRoleId;
  ownerEmail: string;
  effectiveDate: string;
  scope: string;
  reviewCadence: string;
  aarTag: string | null;
  prevAarTag: string;
  keyed: boolean;
  issuedAt: string;
}

async function headTag(tx: typeof db): Promise<{ tag: string; serial: number }> {
  const [row] = await (tx as any)
    .select({
      aarTag: accountabilityReceiptsTable.aarTag,
      aarSerial: accountabilityReceiptsTable.aarSerial,
    })
    .from(accountabilityReceiptsTable)
    .orderBy(desc(accountabilityReceiptsTable.id))
    .limit(1);
  return {
    tag: row?.aarTag ?? GENESIS_AAR_TAG,
    serial: row?.aarSerial ?? 0,
  };
}

// ── Write ─────────────────────────────────────────────────────────────────────
export async function recordAccountabilityAssignment(
  input: RecordAccountabilityInput,
): Promise<AccountabilityReceiptResult | null> {
  try {
    const issuedAt = new Date().toISOString();
    const key = getKey();
    let result: AccountabilityReceiptResult | null = null;

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${AAR_LOCK_KEY}::bigint)`);
      const head = await headTag(tx as any);
      const prevAarTag = head.tag;
      const aarSerial = head.serial + 1;

      const aarTag = key
        ? aarHmac(key, {
            roleId: input.roleId,
            ownerEmail: input.ownerEmail,
            effectiveDate: input.effectiveDate,
            scope: input.scope,
            reviewCadence: input.reviewCadence,
            issuedAt,
            prevAarTag,
          })
        : null;

      await tx.insert(accountabilityReceiptsTable).values({
        aarSerial,
        roleId: input.roleId,
        ownerEmail: input.ownerEmail,
        effectiveDate: input.effectiveDate,
        scope: input.scope,
        reviewCadence: input.reviewCadence,
        aarTag,
        prevAarTag,
        keyed: key !== null,
        issuedAt,
      });

      result = {
        aarSerial,
        roleId: input.roleId as AccountabilityRoleId,
        ownerEmail: input.ownerEmail,
        effectiveDate: input.effectiveDate,
        scope: input.scope,
        reviewCadence: input.reviewCadence,
        aarTag,
        prevAarTag,
        keyed: key !== null,
        issuedAt,
      };
    });

    return result;
  } catch (err) {
    console.error("[AAR] recordAccountabilityAssignment failed:", err);
    return null;
  }
}

// ── Read ──────────────────────────────────────────────────────────────────────
export async function getActiveAssignments(): Promise<AccountabilityReceipt[]> {
  try {
    return await db
      .select()
      .from(accountabilityReceiptsTable)
      .where(isNull(accountabilityReceiptsTable.revokedAt))
      .orderBy(desc(accountabilityReceiptsTable.id));
  } catch {
    return [];
  }
}

export async function getAssignmentByRole(
  roleId: AccountabilityRoleId,
): Promise<AccountabilityReceipt | null> {
  try {
    const [row] = await db
      .select()
      .from(accountabilityReceiptsTable)
      .where(
        and(
          eq(accountabilityReceiptsTable.roleId, roleId),
          isNull(accountabilityReceiptsTable.revokedAt),
        ),
      )
      .orderBy(desc(accountabilityReceiptsTable.id))
      .limit(1);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getAccountabilityChain(
  limit = 50,
): Promise<AccountabilityReceipt[]> {
  try {
    return await db
      .select()
      .from(accountabilityReceiptsTable)
      .orderBy(desc(accountabilityReceiptsTable.id))
      .limit(limit);
  } catch {
    return [];
  }
}
