/**
 * PCM-LII: Red Team Receipt (RTR)
 * ────────────────────────────────────────────────────────────────────────────
 * NIST AI RMF GOVERN 4.2 requires documented adversarial testing of AI systems.
 * EU Art. 9 requires risk management measures including adversarial robustness
 * evaluation. Both are frequently satisfied with narrative text — "we ran red
 * team exercises" — with no tamper-evident record of what was actually tested,
 * who ran the tests, what the pass rate was, or what failure categories emerged.
 *
 * RTR binds adversarial / red-team test results into a CRTA chain at the
 * moment the tester submits results. Score inflation and failure suppression
 * are both chain-detectable — a tampered pass rate or a removed failure
 * category produces a different RTR-n tag than the certified one.
 *
 * Chain construction:
 *   RTR-n = HMAC(key,
 *     testSuiteId ∥ testerEmail ∥ passRate ∥ failureCategoriesSummaryHash ∥
 *     coverageLevel ∥ issuedAt ∥ prevRtrTag)
 *
 * HONESTY BOUNDARY:
 *   - RTR records WHAT THE TESTER DECLARES. It does not re-run the tests or
 *     verify the pass rate independently. A false submission is an attribution-
 *     bound falsification — the tester's email is sealed into the chain.
 *   - failureCategoriesSummaryHash must be sha256(JSON.stringify(categories))
 *     computed by the caller. RTR binds the hash; not the full category list.
 *   - coverageLevel is a declared tier, not a verified one.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI adversarial robustness governance (PCM-LII, GP-NP-72).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  redTeamReceiptsTable,
  type RedTeamReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_RTR_TAG = "0".repeat(64) as string;
const RTR_LOCK_KEY = 0x52545220n; // "RTR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function rtrHmac(
  key: Buffer,
  payload: {
    testSuiteId: string;
    testerEmail: string;
    passRate: string;
    failureCategoriesSummaryHash: string;
    coverageLevel: string;
    issuedAt: string;
    prevRtrTag: string;
  },
): string {
  const msg = [
    payload.testSuiteId,
    payload.testerEmail,
    payload.passRate,
    payload.failureCategoriesSummaryHash,
    payload.coverageLevel,
    payload.issuedAt,
    payload.prevRtrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type CoverageLevel = "basic" | "intermediate" | "advanced" | "adversarial";

export async function recordRedTeamResults(input: {
  testSuiteId: string;
  testerEmail: string;
  passRate: string;
  failureCategoriesSummaryHash: string;
  coverageLevel: CoverageLevel;
}): Promise<RedTeamReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${RTR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(redTeamReceiptsTable)
      .orderBy(desc(redTeamReceiptsTable.rtrSerial))
      .limit(1);

    const prevRtrTag = prev[0]?.rtrTag ?? GENESIS_RTR_TAG;
    const nextSerial = (prev[0]?.rtrSerial ?? 0) + 1;

    const rtrTag = key
      ? rtrHmac(key, { ...input, issuedAt, prevRtrTag })
      : null;

    const [row] = await tx
      .insert(redTeamReceiptsTable)
      .values({
        rtrSerial: nextSerial,
        ...input,
        rtrTag,
        prevRtrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getRtrChain(limit = 50): Promise<RedTeamReceipt[]> {
  return db
    .select()
    .from(redTeamReceiptsTable)
    .orderBy(desc(redTeamReceiptsTable.rtrSerial))
    .limit(limit);
}
