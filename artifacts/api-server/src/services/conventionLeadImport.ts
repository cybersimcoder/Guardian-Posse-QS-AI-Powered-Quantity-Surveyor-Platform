/**
 * Move Convention Tracker entries into the Lead Pipeline.
 *
 * Each convention entry with an email becomes one lead (source "convention").
 * The convention entries themselves, their receipt chain and any linked
 * contacts are kept unchanged: this copies, it never deletes history.
 *
 * Safe to run more than once:
 *   - a lead that already exists for the same email is left exactly as it is
 *     (its stage, value and notes are never overwritten);
 *   - entries without an email are reported, not invented into a lead.
 */
import { db, leadsTable } from "@workspace/db";
import { conventionInteractions, conventionTrips } from "@workspace/db/schema";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";

export const CONVENTION_LEAD_SOURCE = "convention";
const IMPORT_LOCK = "crm-convention-lead-import";

type Entry = typeof conventionInteractions.$inferSelect & { tripName: string | null };

export type ConventionLeadSummary = {
  total: number;          // convention entries found
  added: number;          // new leads created
  alreadyInLeads: number; // a lead with that email already existed (left unchanged)
  missingEmail: number;   // no email, so no lead could be created
};

function normalizedEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase();
  return email ? email : null;
}

/** Plain-text summary of what was recorded at the convention. */
export function conventionLeadMessage(entry: Entry): string {
  return [
    `Moved from Convention Tracker${entry.tripName ? ` (${entry.tripName})` : ""}.`,
    entry.attendeePhone ? `Phone: ${entry.attendeePhone}` : "",
    entry.interestAreas ? `Interests: ${entry.interestAreas}` : "",
    entry.demoPageShown ? `Demo shown: ${entry.demoPageShown}` : "",
    entry.governorClassification ? `Booth rating: ${entry.governorClassification}${entry.governorScore != null ? ` (${entry.governorScore}/100)` : ""}` : "",
    entry.notes ? `Notes:\n${entry.notes}` : "",
  ].filter(Boolean).join("\n");
}

async function readEntries(tx: any): Promise<Entry[]> {
  return tx.select({ ...getTableColumns(conventionInteractions), tripName: conventionTrips.name })
    .from(conventionInteractions)
    .leftJoin(conventionTrips, eq(conventionTrips.id, conventionInteractions.tripId))
    .orderBy(conventionInteractions.ts);
}

/** Count what a move would do, without changing anything. */
export async function previewConventionLeads(): Promise<ConventionLeadSummary> {
  return db.transaction(async tx => summarize(tx, false, ""));
}

/** Copy every convention entry with an email into Leads. */
export async function importConventionLeads(actor: string): Promise<ConventionLeadSummary> {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${IMPORT_LOCK}))`);
    return summarize(tx, true, actor);
  });
}

export async function summarize(tx: any, write: boolean, actor: string): Promise<ConventionLeadSummary> {
  const entries = await readEntries(tx);
  const existing = new Set<string>(
    (await tx.select({ email: leadsTable.email }).from(leadsTable))
      .map((row: { email: string }) => normalizedEmail(row.email))
      .filter(Boolean),
  );
  const summary: ConventionLeadSummary = { total: entries.length, added: 0, alreadyInLeads: 0, missingEmail: 0 };
  const addedIds: number[] = [];
  for (const entry of entries) {
    const email = normalizedEmail(entry.attendeeEmail);
    if (!email) { summary.missingEmail++; continue; }
    if (existing.has(email)) { summary.alreadyInLeads++; continue; }
    existing.add(email);
    summary.added++;
    if (!write) continue;
    const [lead] = await tx.insert(leadsTable).values({
      email: entry.attendeeEmail!.trim(),
      name: entry.attendeeName?.trim() || null,
      company: entry.attendeeOrg?.trim() || null,
      role: entry.attendeeRole?.trim() || null,
      message: conventionLeadMessage(entry),
      source: CONVENTION_LEAD_SOURCE,
      howFound: entry.tripName ?? "Convention",
      createdAt: entry.ts,
    }).onConflictDoNothing().returning({ id: leadsTable.id });
    if (lead) addedIds.push(lead.id);
    else { summary.added--; summary.alreadyInLeads++; }
  }
  if (write && addedIds.length) {
    await appendCrmAuditLogInTransaction(tx, "lead.imported", "lead", addedIds[0], {
      from: "convention", leadIds: addedIds, summary,
    }, actor);
  }
  return summary;
}
