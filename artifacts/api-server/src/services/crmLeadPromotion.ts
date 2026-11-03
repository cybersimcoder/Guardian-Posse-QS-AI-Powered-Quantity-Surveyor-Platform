import { db, leadsTable, crmContacts, crmActivities } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";
import { createHash } from "node:crypto";
import { CrmJourneyError } from "./crmJourneyRelationships.js";

function receiptHash(action: string, payload: object) {
  return `sha256:${createHash("sha256").update(JSON.stringify({
    action, payload, timestamp: new Date().toISOString(), issuer: "GP-CRM-v1",
  })).digest("hex")}`;
}

/** Explicit lead conversion; source rows and existing contact history are retained. */
export async function promoteCrmLead(id: number, actor: string) {
  return db.transaction(async tx => {
    const [lead] = await tx.select().from(leadsTable).where(eq(leadsTable.id, id)).for("update");
    if (!lead) throw new CrmJourneyError(404, "Lead not found.");
    if (lead.crmContactId) {
      const [contact] = await tx.select().from(crmContacts).where(eq(crmContacts.id, lead.crmContactId));
      if (!contact) throw new CrmJourneyError(409, "The linked contact is unavailable; review this lead before relinking.");
      return { contact, alreadyExisted: true, status: 200 as const };
    }
    const email = lead.email?.trim().toLowerCase();
    if (email) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('crm-lead-contact-link'), hashtext(${email}))`);
    const matches = email ? await tx.select().from(crmContacts)
      .where(sql`lower(trim(${crmContacts.email})) = ${email}`).limit(2).for("update") : [];
    if (matches.length > 1) throw new CrmJourneyError(409, "Multiple contacts match this email. Review the duplicate contacts before linking this lead.");
    let contact = matches[0];
    const alreadyExisted = Boolean(contact);
    if (!contact) {
      const [firstName = "Unknown", ...last] = (lead.name ?? "").trim().split(/\s+/).filter(Boolean);
      const fields = {
        firstName, lastName: last.join(" "), email: lead.email, company: lead.company,
        stage: "qualified", notes: [
          `Lead source: ${lead.source}`, lead.role ? `Role: ${lead.role}` : "",
          lead.howFound ? `How found: ${lead.howFound}` : "", lead.message ? `Message:\n${lead.message}` : "",
        ].filter(Boolean).join("\n"), omegaScore: 0.5, tags: [],
      };
      [contact] = await tx.insert(crmContacts).values({ ...fields, crtaReceiptHash: receiptHash("contact.created", fields) }).returning();
      await appendCrmAuditLogInTransaction(tx, "contact.created", "contact", contact.id, { leadId: id }, actor);
    } else if (contact.stage === "prospect") {
      [contact] = await tx.update(crmContacts).set({ stage: "qualified", updatedAt: new Date() })
        .where(eq(crmContacts.id, contact.id)).returning();
      await appendCrmAuditLogInTransaction(tx, "contact.updated", "contact", contact.id, {
        leadId: id, changes: { stage: { before: "prospect", after: "qualified" } },
      }, actor);
    }
    await tx.update(leadsTable).set({
      crmContactId: contact.id, isQualified: true,
      // Conversion must not erase a more advanced legacy follow-up status.
      followupStage: ["new", "contacted"].includes(lead.followupStage) ? "qualified" : lead.followupStage,
    }).where(eq(leadsTable.id, id));
    const event = { contactId: contact.id, type: "note", subject: "Lead linked to contact", body: `Lead #${id} · Source: ${lead.source}` };
    // No independent co-signature was obtained for this metadata linkage.
    await tx.insert(crmActivities).values({ ...event, crtaReceiptHash: receiptHash("activity.logged", event), govRndCoSig: "" });
    await appendCrmAuditLogInTransaction(tx, "lead.promoted", "lead", id, {
      contactId: contact.id, alreadyExisted,
    }, actor);
    return { contact, alreadyExisted, status: alreadyExisted ? 200 as const : 201 as const };
  });
}
