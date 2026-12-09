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
 *
 * Each named entry is also put in Contacts (the list the Meetings and
 * Opportunity forms choose from), using the same matching rules as the
 * Convention Tracker sync: an existing contact is linked, a new person is
 * created as a prospect, and an ambiguous match is left for review.
 */
import { db, leadsTable } from "@workspace/db";
import { conventionInteractions, conventionTrips } from "@workspace/db/schema";
import { and, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";
import { resolveConventionContact, syncConventionContact } from "./conventionCrmContact.js";

export const CONVENTION_LEAD_SOURCE = "convention";
const IMPORT_LOCK = "crm-convention-lead-import";

type Entry = typeof conventionInteractions.$inferSelect & { tripName: string | null };

export type ConventionLeadSummary = {
  total: number;          // convention entries found
  added: number;          // new leads created
  alreadyInLeads: number; // a lead with that email already existed (left unchanged)
  missingEmail: number;   // no email, so no lead could be created
  contactsToAdd: number;  // people who will be (or were) newly added to Contacts
  contactsToLink: number; // existing contacts that will be (or were) linked
  contactsNeedReview: number; // ambiguous matches left for a person to resolve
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
  const existing = new Map<string, { id: number; crmContactId: number | null }>();
  for (const row of await tx.select({ id: leadsTable.id, email: leadsTable.email, crmContactId: leadsTable.crmContactId }).from(leadsTable)) {
    const email = normalizedEmail(row.email);
    if (email) existing.set(email, row);
  }
  const summary: ConventionLeadSummary = {
    total: entries.length, added: 0, alreadyInLeads: 0, missingEmail: 0,
    contactsToAdd: 0, contactsToLink: 0, contactsNeedReview: 0,
  };
  const addedIds: number[] = [];
  for (const entry of entries) {
    // 1. Contacts: what the meeting and opportunity dropdowns list.
    let contactId: number | null = null;
    if (write) {
      const synced = await syncConventionContact(tx, entry, entry.tripName ?? "Convention", actor);
      contactId = synced.contactId ?? null;
      if (synced.status === "created") summary.contactsToAdd++;
      else if (synced.status === "updated") summary.contactsToLink++;
      else if (synced.status === "needs_review") summary.contactsNeedReview++;
    } else {
      const resolved = await resolveConventionContact(tx, entry);
      if (resolved.status === "needs_review") summary.contactsNeedReview++;
      else if (resolved.status === "matched") summary.contactsToLink++;
      else if (resolved.status === "unlinked" && entry.attendeeName?.trim()) summary.contactsToAdd++;
    }

    // 2. Leads.
    const email = normalizedEmail(entry.attendeeEmail);
    if (!email) { summary.missingEmail++; continue; }
    const lead = existing.get(email);
    if (lead) {
      summary.alreadyInLeads++;
      // Link an unlinked lead to its contact; stage, value and notes stay untouched.
      if (write && contactId && lead.crmContactId == null) {
        await tx.update(leadsTable).set({ crmContactId: contactId })
          .where(and(eq(leadsTable.id, lead.id), isNull(leadsTable.crmContactId)));
        lead.crmContactId = contactId;
      }
      continue;
    }
    existing.set(email, { id: -1, crmContactId: contactId });
    summary.added++;
    if (!write) continue;
    const [inserted] = await tx.insert(leadsTable).values({
      email: entry.attendeeEmail!.trim(),
      name: entry.attendeeName?.trim() || null,
      company: entry.attendeeOrg?.trim() || null,
      role: entry.attendeeRole?.trim() || null,
      message: conventionLeadMessage(entry),
      source: CONVENTION_LEAD_SOURCE,
      howFound: entry.tripName ?? "Convention",
      createdAt: entry.ts,
      crmContactId: contactId,
    }).onConflictDoNothing().returning({ id: leadsTable.id });
    if (inserted) addedIds.push(inserted.id);
    else { summary.added--; summary.alreadyInLeads++; }
  }
  if (write && addedIds.length) {
    await appendCrmAuditLogInTransaction(tx, "lead.imported", "lead", addedIds[0], {
      from: "convention", leadIds: addedIds, summary,
    }, actor);
  }
  return summary;
}
