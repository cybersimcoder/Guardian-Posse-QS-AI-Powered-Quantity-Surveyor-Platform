import { crmContacts } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";

type Attendee = {
  id: string; attendeeName?: string | null; attendeeOrg?: string | null;
  attendeeRole?: string | null; attendeeEmail?: string | null;
  attendeePhone?: string | null; notes?: string | null; interestAreas?: string | null;
};
type Contact = typeof crmContacts.$inferSelect;
const normalized = (value?: string | null) =>
  (value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export const CONVENTION_CRM_LOCK = 1129467209; // Same lock as CRM CSV imports.

export function matchConventionContact(input: Attendee, contacts: Contact[]) {
  const name = normalized(input.attendeeName);
  if (!name) return { status: "skipped" as const };
  const names = contacts.filter(c =>
    normalized(`${c.firstName} ${c.lastName}`) === name &&
    normalized(c.company) === normalized(input.attendeeOrg));
  const emails = input.attendeeEmail?.trim()
    ? contacts.filter(c => normalized(c.email) === normalized(input.attendeeEmail)) : [];
  if (names.length > 1 || emails.length > 1 ||
      (names[0] && emails[0] && names[0].id !== emails[0].id) ||
      (names[0]?.email && input.attendeeEmail?.trim() &&
       normalized(names[0].email) !== normalized(input.attendeeEmail)) ||
      (emails[0] && (normalized(`${emails[0].firstName} ${emails[0].lastName}`) !== name ||
        (normalized(emails[0].company) && normalized(input.attendeeOrg) &&
         normalized(emails[0].company) !== normalized(input.attendeeOrg)))))
    return { status: "needs_review" as const };
  return { status: "matched" as const, contact: names[0] ?? emails[0] };
}

/** Called inside the interaction transaction; no deletes or historical rewrites. */
export async function syncConventionContact(tx: any, input: Attendee, tripName: string, actor: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${CONVENTION_CRM_LOCK})`);
  const contacts: Contact[] = await tx.select().from(crmContacts);
  const match = matchConventionContact(input, contacts);
  if (match.status !== "matched") return { status: match.status, contactId: null };
  const existing = match.contact;
  const marker = `[Convention interaction: ${input.id}]`;
  if (existing?.notes?.includes(marker))
    return { status: "unchanged", contactId: existing.id };
  const sourceNote = [marker, `Event: ${tripName}`, input.attendeeName,
    input.attendeeOrg && `Organization: ${input.attendeeOrg}`,
    input.attendeeRole && `Role: ${input.attendeeRole}`,
    input.attendeeEmail && `Email: ${input.attendeeEmail}`,
    input.attendeePhone && `Phone: ${input.attendeePhone}`,
    input.interestAreas && `Interests: ${input.interestAreas}`, input.notes].filter(Boolean).join("\n");
  const fields = {
    company: existing?.company || input.attendeeOrg?.trim() || null,
    title: existing?.title || input.attendeeRole?.trim() || null,
    email: existing?.email || input.attendeeEmail?.trim() || null,
    phone: existing?.phone || input.attendeePhone?.trim() || null,
    notes: [existing?.notes, sourceNote].filter(Boolean).join("\n\n"),
    updatedAt: new Date(),
  };
  let contactId = existing?.id;
  if (existing) {
    await tx.update(crmContacts).set(fields).where(eq(crmContacts.id, existing.id));
  } else {
    const [firstName, ...surname] = input.attendeeName!.trim().split(/\s+/);
    const [created] = await tx.insert(crmContacts).values({
      ...fields, firstName, lastName: surname.join(" "), stage: "prospect",
      tags: ["Convention contact"], crtaReceiptHash: null,
    }).returning({ id: crmContacts.id });
    contactId = created.id;
  }
  await appendCrmAuditLogInTransaction(tx, "contact.convention-synced", "contact", contactId!,
    { interactionId: input.id, operation: existing ? "updated" : "created" }, actor);
  return { status: existing ? "updated" : "created", contactId };
}
