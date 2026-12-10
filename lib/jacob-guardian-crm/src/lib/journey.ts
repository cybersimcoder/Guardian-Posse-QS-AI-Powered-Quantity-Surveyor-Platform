// Contact journey context: the selected contact and optional opportunity live in
// the URL (?contactId=&dealId=) so they survive navigation and reload.

export interface JourneyContext { contactId: number | null; dealId: number | null }

function positiveInt(v: string | null): number | null {
  if (!v || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function parseJourneyContext(search: string): JourneyContext {
  const p = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const contactId = positiveInt(p.get("contactId"));
  // A deal without a contact is not a valid journey context.
  const dealId = contactId ? positiveInt(p.get("dealId")) : null;
  return { contactId, dealId };
}

export type JourneyRoute = "/leads" | "/meetings" | "/sales-ai" | "/brief";

export function journeyHref(path: JourneyRoute | string, ctx: Partial<JourneyContext>): string {
  const p = new URLSearchParams();
  if (ctx.contactId) {
    p.set("contactId", String(ctx.contactId));
    if (ctx.dealId) p.set("dealId", String(ctx.dealId));
  }
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}

export function logMeetingHref(ctx: Partial<JourneyContext> = {}): string {
  const href = journeyHref("/meetings", ctx);
  return `${href}${href.includes("?") ? "&" : "?"}log=1`;
}

/** Returns an error message when the deal does not belong to the contact. */
export function relationshipError(
  contactId: number | null, dealId: number | null,
  deals: { id: number; contactId: number }[] | undefined,
): string | null {
  if (!dealId) return null;
  if (!contactId) return "An opportunity requires a selected contact.";
  if (!deals) return null; // unknown yet
  const deal = deals.find(d => d.id === dealId);
  if (!deal) return `Opportunity #${dealId} is not linked to contact #${contactId}.`;
  if (deal.contactId !== contactId) return `Opportunity #${dealId} belongs to a different contact.`;
  return null;
}

export const CONTACT_STAGE_LABEL: Record<string, string> = {
  prospect: "Prospect", qualified: "Qualified", proposal: "Proposal",
  negotiation: "Negotiation", closed_won: "Closed Won", closed_lost: "Closed Lost",
};

/** Deal stage labels; won/lost are statuses of an individual opportunity. */
export function dealStatus(stage: string): "open" | "won" | "lost" {
  if (stage === "closed_won") return "won";
  if (stage === "closed_lost") return "lost";
  return "open";
}
