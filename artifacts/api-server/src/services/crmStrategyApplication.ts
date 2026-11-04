import { z } from "zod/v4";
import { db, crmContacts, crmStrategySources, crmStrategyApplications } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { crmLeadStrategyInput, crmStrategySourceEntryInput, type CrmLeadStrategy } from "./crmLeadStrategy.js";
import { crmReviewVersion } from "./crmReviewIntegrity.js";
import { CrmJourneyError } from "./crmJourneyRelationships.js";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";

export const STRATEGY_FIELDS = [
  "priority", "priorityRationale", "relationshipType", "engagementStrategy",
  "followUpPlan", "companyCoordinationNotes", "verificationFlags", "source",
] as const;
const newContactInput = z.object({
  firstName: z.string().trim().min(1).max(200), lastName: z.string().trim().max(200),
  email: z.string().trim().email().max(320).nullable(),
  company: z.string().trim().max(1000), title: z.string().trim().max(1000),
}).strict();
export const crmStrategyApplyInput = z.object({
  idempotencyKey: z.uuid(), entryId: z.string().min(1).max(100),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/), proposalVersion: z.string().regex(/^[a-f0-9]{64}$/),
  identityConfirmed: z.literal(true),
  fields: z.array(z.enum(STRATEGY_FIELDS)).min(1).max(8).refine(f => new Set(f).size === f.length),
  contactId: z.number().int().positive().max(2147483647).optional(),
  expectedContactVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  newContact: newContactInput.optional(),
}).strict().refine(v => v.newContact ? !v.contactId && !v.expectedContactVersion : !!v.contactId && !!v.expectedContactVersion,
  "Choose either an existing contact with its current version or an explicitly confirmed new contact.");
const EMPTY: CrmLeadStrategy = {
  priority: "unrated", priorityRationale: "", relationshipType: "unclassified",
  engagementStrategy: "", followUpPlan: "", companyCoordinationNotes: "", verificationFlags: [], source: "",
};
export async function applyCrmStrategy(input: z.infer<typeof crmStrategyApplyInput>, actor: string) {
  const requestHash = crmReviewVersion(input);
  return db.transaction(async tx => {
    // Serialize both lost-response retries and competing operators on a source row.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('crm-strategy-request'), hashtext(${input.idempotencyKey}))`);
    const [retry] = await tx.select().from(crmStrategyApplications).where(eq(crmStrategyApplications.id, input.idempotencyKey));
    if (retry) {
      if (retry.actor !== actor || retry.requestHash !== requestHash) throw new CrmJourneyError(409, "This request key was already used for a different approval.");
      return { ...(retry.result as object), replayed: true };
    }
    const key = `eteba-2026:${input.entryId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('crm-strategy-entry'), hashtext(${key}))`);
    const [prior] = await tx.select().from(crmStrategyApplications).where(eq(crmStrategyApplications.sourceEntryKey, key));
    if (prior) throw new CrmJourneyError(409, "This source entry was already applied. Refresh the review; edit further changes on the contact.");
    const [source] = await tx.select().from(crmStrategySources).where(eq(crmStrategySources.id, "eteba-2026")).for("share");
    if (!source) throw new CrmJourneyError(404, "Source is unavailable in this environment.");
    const entry = z.array(crmStrategySourceEntryInput).parse(source.entries).find(e => e.id === input.entryId);
    if (!entry) throw new CrmJourneyError(404, "Source entry not found.");
    if (entry.disposition !== "included") throw new CrmJourneyError(409, "Campaign exclusions cannot be applied or used to delete contacts.");
    if (source.sourceSha256 !== input.sourceSha256 || crmReviewVersion(entry) !== input.proposalVersion)
      throw new CrmJourneyError(409, "Source proposal changed. Refresh and review it again.");
    let contact;
    let before: unknown = null;
    if (input.newContact) {
      const email = input.newContact.email?.toLowerCase() ?? null;
      if (email) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('crm-lead-contact-link'), hashtext(${email}))`);
        const matches = await tx.select({ id: crmContacts.id }).from(crmContacts)
          .where(sql`lower(trim(${crmContacts.email})) = ${email}`).limit(1);
        if (matches.length) throw new CrmJourneyError(409, "A contact already uses this email. Review and select the existing contact instead.");
      }
      // New-contact creation is separately confirmed. Never infer qualification.
      [contact] = await tx.insert(crmContacts).values({
        ...input.newContact, email, stage: "prospect", leadStrategy: null,
      }).returning();
      await appendCrmAuditLogInTransaction(tx, "contact.created", "contact", contact.id, { sourceEntryKey: key, explicitCreation: true }, actor);
    } else {
      [contact] = await tx.select().from(crmContacts).where(eq(crmContacts.id, input.contactId!)).for("update");
      if (!contact) throw new CrmJourneyError(404, "Contact not found.");
      if (crmReviewVersion(contact) !== input.expectedContactVersion) throw new CrmJourneyError(409, "Contact changed since review. Refresh before choosing fields again.");
      before = contact.leadStrategy;
    }
    const current = contact.leadStrategy == null ? EMPTY : crmLeadStrategyInput.parse(contact.leadStrategy);
    const merged = crmLeadStrategyInput.parse({ ...current, ...Object.fromEntries(input.fields.map(f => [f, entry.proposedStrategy[f]])) });
    const [saved] = await tx.update(crmContacts).set({
      leadStrategy: merged, updatedAt: new Date(),
      crtaReceiptHash: `sha256:${crmReviewVersion({ applicationId: input.idempotencyKey, contactId: contact.id, fields: input.fields, after: merged })}`,
    })
      .where(eq(crmContacts.id, contact.id)).returning();
    const result = { applicationId: input.idempotencyKey, contact: saved, fields: input.fields, createdContact: !!input.newContact, replayed: false };
    await appendCrmAuditLogInTransaction(tx, "strategy.applied", "contact", saved.id, {
      sourceEntryKey: key, sourceSha256: source.sourceSha256, proposalVersion: input.proposalVersion,
      fields: input.fields, before, after: merged, applicationId: input.idempotencyKey,
    }, actor);
    await tx.insert(crmStrategyApplications).values({
      id: input.idempotencyKey, sourceEntryKey: key, requestHash, actor, contactId: saved.id, result,
    });
    return result;
  });
}
