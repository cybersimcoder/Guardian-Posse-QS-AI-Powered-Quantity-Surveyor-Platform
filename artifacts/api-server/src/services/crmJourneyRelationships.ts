import { db, crmContacts, crmDeals } from "@workspace/db";
import { eq } from "drizzle-orm";

export class CrmJourneyError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export function crmJourneyId(value: unknown): number {
  if (!["number", "string"].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) ||
    !Number.isSafeInteger(Number(value)) || Number(value) > 2147483647)
    throw new CrmJourneyError(400, "Invalid CRM record ID.");
  return Number(value);
}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Relationship IDs are checked against stored records, never trusted URL labels. */
export async function resolveMeetingRelationship(tx: Transaction, input: { contactId?: unknown; dealId?: unknown }) {
  let contactId = input.contactId == null ? null : crmJourneyId(input.contactId);
  const dealId = input.dealId == null ? null : crmJourneyId(input.dealId);
  if (dealId !== null) {
    const [deal] = await tx.select({ contactId: crmDeals.contactId }).from(crmDeals).where(eq(crmDeals.id, dealId)).for("share");
    if (!deal) throw new CrmJourneyError(404, "Opportunity not found.");
    if (contactId !== null && contactId !== deal.contactId)
      throw new CrmJourneyError(409, "This opportunity belongs to a different contact.");
    contactId = deal.contactId;
  }
  if (contactId !== null) {
    const [contact] = await tx.select({ id: crmContacts.id }).from(crmContacts).where(eq(crmContacts.id, contactId)).for("share");
    if (!contact) throw new CrmJourneyError(404, "Contact not found.");
  }
  return { contactId, dealId };
}
