/**
 * PCM-XLVII: Incident Closure Receipt (ICR)
 * ────────────────────────────────────────────────────────────────────────────
 * NIST AI RMF GOVERN 2.5 requires defined incident response roles. The IR
 * Playbook (AI-IR-PLAYBOOK-001) defines 6 phases, and AAR (PCM-XLIII) can now
 * formally assign the Incident Response Lead. But there is still no tamper-
 * evident record of an incident actually being worked through its phases.
 *
 * ICR provides a CRTA chain spanning the full AI incident lifecycle:
 *   detected → contained → remediated → closed
 *
 * Each phase transition is a new ICR-n receipt, chain-linked to the previous.
 * A verifier can prove: which phases were completed, by whom, in what order,
 * for which incident — without access to internal systems.
 *
 * HONESTY BOUNDARY:
 *   - ICR records phase transitions as they are reported. It does NOT verify
 *     that the containment or remediation was effective — only that someone
 *     with a known email address claimed the transition happened at a given time.
 *   - A critical-severity incident with only a "detected" phase in the chain is
 *     evidence of an open incident, not a closed one — the chain tells the truth.
 *   - Dormant-until-keyed.
 *
 * Invention family: AI incident evidence bridge (PCM-XLVII, GP-NP-67).
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import {
  incidentClosureReceiptsTable,
  type IncidentClosureReceipt,
} from "@workspace/db/schema";
import { desc, eq, sql } from "drizzle-orm";

export const GENESIS_ICR_TAG = "0".repeat(64) as string;
const ICR_LOCK_KEY = 0x49435220n; // "ICR " in hex

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function icrHmac(
  key: Buffer,
  payload: {
    incidentId: string;
    phase: string;
    actorEmail: string;
    severity: string;
    issuedAt: string;
    prevIcrTag: string;
  },
): string {
  const msg = [
    payload.incidentId,
    payload.phase,
    payload.actorEmail,
    payload.severity,
    payload.issuedAt,
    payload.prevIcrTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export type IncidentPhase = "detected" | "contained" | "remediated" | "closed";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export async function recordIncidentPhase(input: {
  incidentId: string;
  phase: IncidentPhase;
  actorEmail: string;
  severity: IncidentSeverity;
  notes?: string;
}): Promise<IncidentClosureReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ICR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(incidentClosureReceiptsTable)
      .orderBy(desc(incidentClosureReceiptsTable.icrSerial))
      .limit(1);

    const prevIcrTag = prev[0]?.icrTag ?? GENESIS_ICR_TAG;
    const nextSerial = (prev[0]?.icrSerial ?? 0) + 1;

    const icrTag = key
      ? icrHmac(key, {
          incidentId: input.incidentId,
          phase: input.phase,
          actorEmail: input.actorEmail,
          severity: input.severity,
          issuedAt,
          prevIcrTag,
        })
      : null;

    const [row] = await tx
      .insert(incidentClosureReceiptsTable)
      .values({
        icrSerial: nextSerial,
        incidentId: input.incidentId,
        phase: input.phase,
        actorEmail: input.actorEmail,
        severity: input.severity,
        notes: input.notes ?? null,
        icrTag,
        prevIcrTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getIncidentChain(incidentId: string): Promise<IncidentClosureReceipt[]> {
  return db
    .select()
    .from(incidentClosureReceiptsTable)
    .where(eq(incidentClosureReceiptsTable.incidentId, incidentId))
    .orderBy(desc(incidentClosureReceiptsTable.icrSerial));
}

export async function getOpenIncidents(): Promise<
  { incidentId: string; latestPhase: string; severity: string; icrSerial: number }[]
> {
  const rows = await db
    .select()
    .from(incidentClosureReceiptsTable)
    .orderBy(desc(incidentClosureReceiptsTable.icrSerial));

  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (!latest.has(row.incidentId)) latest.set(row.incidentId, row);
  }

  return Array.from(latest.values())
    .filter((r) => r.phase !== "closed")
    .map((r) => ({
      incidentId: r.incidentId,
      latestPhase: r.phase,
      severity: r.severity,
      icrSerial: r.icrSerial,
    }));
}
