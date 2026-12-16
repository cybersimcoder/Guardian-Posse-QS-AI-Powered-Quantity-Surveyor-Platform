import { Router } from "express";
import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { pushCeaEvidence } from "./compliance-evidence-audit.js";
import { db } from "@workspace/db";
import { crmContacts, crmDeals, crmActivities, crmAuditLog, crmWorkOrders, crmChangeOrders, crmCommunications, crmMeetings } from "@workspace/db";
import { eq, and, ilike, or, desc, sql } from "drizzle-orm";
import { crmClientsRouter } from "./crm-clients.js";
import { offlineRecruitingRouter } from "./crm-offline-recruiting.js";
import { crmCalendlyRouter } from "./crm-calendly.js";
import { crmContactImportRouter } from "./crm-contact-import.js";
import { crmStrategyReviewRouter } from "./crm-strategy-review.js";
import { crmFollowUpsRouter } from "./crm-follow-ups.js";
import { crmSalesAiRouter } from "./crm-sales-ai.js";
import { crmLeadStrategyInput } from "../services/crmLeadStrategy.js";
import { ObjectStorageService, ObjectNotFoundError } from "../lib/objectStorage";
import { ensureCanCharge, chargeCredits, QuotaExceededError } from "../lib/hunterQuota.js";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";
import { getUserEmail, requireAuth } from "../middleware/security.js";
import { emitPersistedOutcome } from "../services/governedOutcomeEmitter.js";
import { authorizeCrmDealMutation } from "../services/crmDealAuthorization.js";
import { verifyCrmAuditChain } from "../lib/crmAuditIntegrity.js";
import { crmContactUpdateInput, crmContactSearchInput, crmContactSearchWhere } from "../services/crmContactInput.js";
import { crmActivityInput, crmActivityQuery } from "../services/crmActivityInput.js";
import { CRM_CONTACT_ASSIGNEES, crmContactAssigneeInput } from "../services/crmContactAssignees.js";
import { crmOpportunityInput, opportunityEligibleStages } from "../services/crmOpportunityInput.js";
import { normalizeCrmTags, crmTagsInput } from "../services/crmTags.js";
import { CrmJourneyError, crmJourneyId, resolveMeetingRelationship } from "../services/crmJourneyRelationships.js";
import {
  appendCrmAuditLog as appendAuditLog,
  appendCrmAuditLogInTransaction as appendAuditLogInTransaction,
} from "../services/crmAuditLog.js";

export const crmRouter = Router();
// CRM resources use the existing shared-workspace model. Authenticate the
// entire CRM surface without assigning or backfilling ownership on legacy rows.
crmRouter.use(requireAuth);
crmRouter.use(crmStrategyReviewRouter);
crmRouter.use(crmFollowUpsRouter);
crmRouter.use(crmSalesAiRouter);
crmRouter.use(crmContactImportRouter);
crmRouter.use("/calendly", crmCalendlyRouter);
crmRouter.use("/offline-recruiting", offlineRecruitingRouter);
crmRouter.use(crmClientsRouter);

// ── Runtime column bootstrap for deal-close sealing ──────────────────────────
if (!CLOUD_PILOT_BUILD && (process.env.NODE_ENV !== "test" || process.env.EPHEMERAL_DATABASE_TESTS === "1")) {
  pool.query(`
  ALTER TABLE crm_deals
    ADD COLUMN IF NOT EXISTS owner_email TEXT,
    ADD COLUMN IF NOT EXISTS close_crta_tag TEXT,
    ADD COLUMN IF NOT EXISTS cea_close_ref  TEXT
  `).catch(() => { /* table may not exist yet */ });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function computeOmegaScore(params: {
  stage: string;
  cmmcPosture?: string | null;
  activityCount?: number;
}): number {
  const stageWeight: Record<string, number> = {
    prospect: 0.2,
    qualified: 0.4,
    proposal: 0.6,
    negotiation: 0.8,
    closed_won: 1.0,
    closed_lost: 0.0,
  };
  const cmmcWeight: Record<string, number> = {
    none: 0.5,
    l1: 0.7,
    l2: 0.85,
    l3: 1.0,
  };
  const N = params.activityCount ? Math.min(1, (params.activityCount + 1) / 10) : 0.5;
  const PhiW = stageWeight[params.stage] ?? 0.5;
  const R = 0.9;
  const PsiB = cmmcWeight[params.cmmcPosture ?? "none"] ?? 0.5;
  const deltaA = 0.95;
  return Math.min(1.0, N * PhiW * R * PsiB * deltaA);
}

function sha256(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

async function mintCrtaReceipt(action: string, payload: object): Promise<{ hash: string; govCoSig: string }> {
  const timestamp = new Date().toISOString();
  const data = JSON.stringify({ action, payload, timestamp, issuer: "GP-CRM-v1" });
  const hash = sha256(data);
  const govCoSig = `GOV^RND|GP-#1236|${hash.slice(0, 16)}|co-signed`;
  return { hash: `sha256:${hash}`, govCoSig };
}

// ── Contacts ─────────────────────────────────────────────────────────────────

crmRouter.get("/contact-assignees", (_req, res) => {
  res.json(CRM_CONTACT_ASSIGNEES);
});

crmRouter.get("/tags", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const result = await db.execute(sql`
      SELECT DISTINCT btrim(tag.value) AS value FROM crm_contacts
      CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(tags) = 'array' THEN tags ELSE '[]'::jsonb END
      ) AS tag(value)
      WHERE length(btrim(tag.value)) BETWEEN 1 AND 200
      ORDER BY value
    `);
    const tags = normalizeCrmTags(result.rows.map(row => String(row.value)));
    return res.json(tags.sort((a, b) => a.localeCompare(b)));
  } catch {
    return res.status(503).json({ error: "Saved tags could not be loaded. Existing tags have not been changed." });
  }
});

crmRouter.post("/contacts/:id/opportunities", async (req, res) => {
  const contactId = Number(req.params.id);
  if (!Number.isSafeInteger(contactId) || contactId <= 0 || contactId > 2147483647)
    return res.status(400).json({ error: "Invalid contact ID." });
  const input = crmOpportunityInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Enter a title, nonnegative amount, open sales stage, probability from 0 to 100, and a valid expected close date." });
  const actor = getUserEmail(req);
  if (!actor) return res.status(401).json({ error: "Sign in before creating an opportunity." });
  try {
    const result = await db.transaction(async tx => {
      const [contact] = await tx.select().from(crmContacts).where(eq(crmContacts.id, contactId)).for("share");
      if (!contact) return { error: "Contact not found.", status: 404 } as const;
      if (!opportunityEligibleStages.has(contact.stage))
        return { error: "Qualify this contact before creating an opportunity.", status: 409 } as const;
      const fields = { ...input.data, contactId };
      const receipt = await mintCrtaReceipt("deal.created", fields);
      const [deal] = await tx.insert(crmDeals).values({
        ...fields, ownerEmail: actor, omegaScore: computeOmegaScore({ stage: fields.stage }),
        crtaReceiptHash: receipt.hash,
      }).returning();
      await appendAuditLogInTransaction(tx, "deal.created", "deal", deal.id, fields, actor);
      const activityFields = {
        contactId, dealId: deal.id, type: "note", subject: `Opportunity created: ${deal.title}`,
        body: `Stage: ${deal.stage}\nAmount: ${deal.value}\nProbability: ${deal.probability}%\nExpected close: ${deal.closeDate}`,
      };
      const activityReceipt = await mintCrtaReceipt("activity.logged", activityFields);
      const [activity] = await tx.insert(crmActivities).values({
        ...activityFields, crtaReceiptHash: activityReceipt.hash, govRndCoSig: activityReceipt.govCoSig,
      }).returning();
      await appendAuditLogInTransaction(tx, "activity.logged", "activity", activity.id, {
        contactId, dealId: deal.id, type: activity.type, subject: activity.subject,
      }, actor);
      return { opportunity: { ...deal, contactName: `${contact.firstName} ${contact.lastName}` }, status: 201 } as const;
    });
    if (result.status !== 201) return res.status(result.status).json({ error: result.error });
    return res.status(201).json(result.opportunity);
  } catch {
    console.error("[CRM] opportunity transaction failed");
    return res.status(500).json({ error: "The opportunity could not be saved." });
  }
});

crmRouter.get("/contacts", async (req, res) => {
  const query = crmContactSearchInput.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: "Invalid contact search or filter." });
  try {
    const rows = await db.select().from(crmContacts).where(crmContactSearchWhere(query.data))
      .orderBy(desc(crmContacts.updatedAt), desc(crmContacts.id));

    res.json(rows.map(r => ({
      ...r,
      tags: (r.tags as string[]) ?? [],
    })));
  } catch (err) {
    console.error("[CRM] GET /contacts error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.post("/contacts", async (req, res) => {
  const tagInput = crmTagsInput.optional().safeParse(req.body.tags);
  if (!tagInput.success) return res.status(400).json({ error: "Choose up to 50 nonblank tags, each at most 200 characters." });
  const assignment = crmContactAssigneeInput.safeParse(req.body.assignedTo);
  if (!assignment.success) return res.status(400).json({ error: "Choose a configured admin or Unassigned." });
  const strategy = crmLeadStrategyInput.nullable().optional().safeParse(req.body.leadStrategy);
  if (!strategy.success) return res.status(400).json({ error: "Invalid lead strategy metadata." });
  try {
    const { firstName, lastName, email, phone, company, title, stage, cmmcPosture, tags, notes } = req.body;
    const omegaScore = computeOmegaScore({ stage: stage ?? "prospect", cmmcPosture });
    const { hash } = await mintCrtaReceipt("contact.created", { firstName, lastName, company });

    const actor = getUserEmail(req) ?? "unknown";
    const contact = await db.transaction(async tx => {
      const [created] = await tx.insert(crmContacts).values({
        firstName,
        lastName,
        email: email ?? null,
        phone: phone ?? null,
        company: company ?? null,
        title: title ?? null,
        assignedTo: assignment.data ?? null,
        stage: stage ?? "prospect",
        omegaScore,
        cmmcPosture: cmmcPosture ?? "none",
        tags: tagInput.data ?? [],
        notes: notes ?? null,
        leadStrategy: strategy.data ?? null,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(tx, "contact.created", "contact", created.id, {
        firstName, lastName, assignedTo: assignment.data ?? null,
      }, actor);
      return created;
    });
    res.status(201).json({ ...contact, tags: (contact.tags as string[]) ?? [] });
  } catch (err) {
    console.error("[CRM] POST /contacts error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.get("/contacts/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, id));
    if (!contact) return res.status(404).json({ error: "Contact not found" });
    res.json({ ...contact, tags: (contact.tags as string[]) ?? [] });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/contacts/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid contact ID." });
  const parsed = crmContactUpdateInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid contact changes. Check names, email, stage, posture, tags and field lengths. Only editable contact fields are accepted." });
  try {
    const updated = await db.transaction(async tx => {
      const [existing] = await tx.select().from(crmContacts).where(eq(crmContacts.id, id)).for("update");
      if (!existing) return null;
      const { hash } = await mintCrtaReceipt("contact.updated", { id, ...parsed.data });
      const updates = {
        ...parsed.data,
        omegaScore: parsed.data.stage !== undefined || parsed.data.cmmcPosture !== undefined ? computeOmegaScore({
          stage: parsed.data.stage ?? existing.stage,
          cmmcPosture: parsed.data.cmmcPosture ?? existing.cmmcPosture,
        }) : existing.omegaScore,
        crtaReceiptHash: hash,
        updatedAt: new Date(),
      };
      const [row] = await tx.update(crmContacts).set(updates).where(eq(crmContacts.id, id)).returning();
      if (row) await appendAuditLogInTransaction(tx, "contact.updated", "contact", id, updates, getUserEmail(req) ?? "unknown");
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Contact not found" });
    res.json({ ...updated, tags: (updated.tags as string[]) ?? [] });
  } catch (err) {
    console.error("[CRM] PATCH /contacts/:id transaction failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.delete("/contacts/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid contact ID." });
      return;
    }
    const deleted = await db.transaction(async tx => {
      const [row] = await tx.delete(crmContacts).where(eq(crmContacts.id, id)).returning({ id: crmContacts.id });
      if (row) await appendAuditLogInTransaction(tx, "contact.deleted", "contact", id, {}, getUserEmail(req) ?? "unknown");
      return row ?? null;
    });
    if (!deleted) {
      res.status(404).json({ error: "Contact not found." });
      return;
    }
    res.status(204).send();
  } catch (err) {
    const pgError = err as { code?: string; cause?: { code?: string } } | null;
    if ((pgError?.code ?? pgError?.cause?.code) === "23503") {
      res.status(409).json({ error: "Contact has retained CRM relationships or history. Archive the candidate relationship instead of deleting its identity." });
      return;
    }
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Deals ─────────────────────────────────────────────────────────────────────

crmRouter.get("/deals", async (req, res) => {
  try {
    const { stage, contactId } = req.query as Record<string, string>;
    const conditions: ReturnType<typeof eq>[] = [];
    if (stage) conditions.push(eq(crmDeals.stage, stage));
    if (contactId) conditions.push(eq(crmDeals.contactId, parseInt(contactId)));

    const deals = conditions.length > 0
      ? await db.select().from(crmDeals).where(and(...conditions)).orderBy(desc(crmDeals.updatedAt))
      : await db.select().from(crmDeals).orderBy(desc(crmDeals.updatedAt));

    // Attach contactName
    const contactIds = [...new Set(deals.map(d => d.contactId))];
    const contacts = contactIds.length > 0
      ? await db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName })
          .from(crmContacts)
          .where(sql`${crmContacts.id} = ANY(ARRAY[${sql.join(contactIds.map(id => sql`${id}`), sql`, `)}]::int[])`)
      : [];
    const contactMap = Object.fromEntries(contacts.map(c => [c.id, `${c.firstName} ${c.lastName}`]));

    res.json(deals.map(d => ({ ...d, contactName: contactMap[d.contactId] ?? null })));
  } catch (err) {
    console.error("[CRM] GET /deals error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.post("/deals", requireAuth, async (req, res) => {
  try {
    const { title, contactId, value, stage, probability, cmmcRequired, closeDate, description } = req.body;
    const omegaScore = computeOmegaScore({ stage: stage ?? "prospect" });
    const { hash } = await mintCrtaReceipt("deal.created", { title, contactId, value });

    const actor = getUserEmail(req) ?? "unknown";
    const { deal, contact } = await db.transaction(async tx => {
      const [created] = await tx.insert(crmDeals).values({
        ownerEmail: actor,
        title,
        contactId,
        value: value ?? 0,
        stage: stage ?? "prospect",
        omegaScore,
        probability: probability ?? 0.5,
        cmmcRequired: cmmcRequired ?? "none",
        closeDate: closeDate ?? null,
        description: description ?? null,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(tx, "deal.created", "deal", created.id, { title, value }, actor);
      const [linkedContact] = await tx.select().from(crmContacts).where(eq(crmContacts.id, contactId)).limit(1);
      return { deal: created, contact: linkedContact };
    });
    res.status(201).json({ ...deal, contactName: contact ? `${contact.firstName} ${contact.lastName}` : null });
  } catch (err) {
    console.error("[CRM] POST /deals error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.get("/deals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [deal] = await db.select().from(crmDeals).where(eq(crmDeals.id, id));
    if (!deal) return res.status(404).json({ error: "Deal not found" });
    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, deal.contactId));
    res.json({ ...deal, contactName: contact ? `${contact.firstName} ${contact.lastName}` : null });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/deals/:id", requireAuth, async (req, res) => {
  try {
    const id = parseInt(String(req.params.id));
    const updates = { ...(req.body ?? {}) };
    // Ownership is assigned from the authenticated principal at create time
    // and is not caller-editable through a deal mutation.
    delete updates.ownerEmail;
    const [existingDeal] = await db.select({
      id: crmDeals.id,
      ownerEmail: crmDeals.ownerEmail,
    }).from(crmDeals).where(eq(crmDeals.id, id)).limit(1);
    if (!existingDeal) return res.status(404).json({ error: "Deal not found" });
    const authorization = authorizeCrmDealMutation({
      actorEmail: (req as any).verifiedEmail,
      isAdmin: (req as any).verifiedIsAdmin === true,
      dealOwnerEmail: existingDeal.ownerEmail,
    });
    if (!authorization.allowed) {
      // Do not disclose the target deal's tenant or existence beyond the
      // authenticated authorization boundary.
      return res.status(403).json({ error: "Not authorized to mutate this deal" });
    }

    // #1018 — Prevent zero from overwriting a real contract value.
    // If the caller sends value:0 (or value:"0"), fetch the current row and
    // drop the incoming zero so an existing positive value is preserved.
    if (updates.value !== undefined) {
      const cv = Number(updates.value);
      if (!isFinite(cv) || cv <= 0) {
        const [existing] = await db
          .select({ value: crmDeals.value })
          .from(crmDeals)
          .where(eq(crmDeals.id, id));
        if (existing && Number(existing.value) > 0) {
          delete updates.value;
        }
        // If existing value is already 0, allow it through (no real value to protect).
      }
    }

    if (updates.stage) {
      updates.omegaScore = computeOmegaScore({ stage: updates.stage });
    }
    const { hash } = await mintCrtaReceipt("deal.updated", { id, ...updates });
    updates.crtaReceiptHash = hash;
    updates.updatedAt = new Date();

    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmDeals).set(updates).where(eq(crmDeals.id, id)).returning();
      if (row) await appendAuditLogInTransaction(tx, "deal.updated", "deal", id, updates, getUserEmail(req) ?? "unknown");
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Deal not found" });
    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, updated.contactId));

    // A persisted stage is an observed business outcome, not evidence that an
    // AI recommendation caused it. Emit only after the authenticated write.
    if (typeof updates.stage === "string") {
      const stage = updates.stage;
      const outcome = stage === "closed_won" ? "success"
        : stage === "closed_lost" ? "failure" : "unverified";
      const contextBucket = stage === "closed_won" ? "won"
        : stage === "closed_lost" ? "lost" : "advanced";
      await emitPersistedOutcome({
        tenantId: authorization.tenantId,
        actorId: (req as any).verifiedEmail,
        toolId: "guardian-crm",
        action: `opportunity.stage.${contextBucket}`,
        entityType: "opportunity",
        entityId: updated.id,
        relatedId: updated.contactId,
        outcome,
        contextBucket,
      });
    }

    // #1342 — Seal a closed_won deal with a CRTA receipt fed into CEA
    let closeCrtaTag: string | null = null;
    let ceaCloseRef: string | null  = null;
    if (updates.stage === "closed_won") {
      const closeTs  = Date.now().toString();
      closeCrtaTag   = createHash("sha256")
        .update(`crm:close:${id}:${updated.contactId ?? ""}:${closeTs}`)
        .digest("hex");
      ceaCloseRef = `crm-deal-${id}-close`;
      // Persist close seal onto the deal row (best-effort, non-blocking)
      pool.query(
        `UPDATE crm_deals SET close_crta_tag=$1, cea_close_ref=$2 WHERE id=$3`,
        [closeCrtaTag, ceaCloseRef, id],
      ).catch(() => {});
      // Feed into CEA evidence store
      try {
        pushCeaEvidence({
          receiptId:  ceaCloseRef,
          op:         "CRM-CLOSE-CR",
          crtaTag:    closeCrtaTag,
          issuedAt:   new Date().toISOString(),
          operatorId: String(id),
        });
      } catch { /* non-blocking */ }
      await appendAuditLog("deal.closed_won.sealed", "deal", id, { closeCrtaTag, ceaCloseRef }, getUserEmail(req) ?? "unknown");
    }

    res.json({
      ...updated,
      contactName:  contact ? `${contact.firstName} ${contact.lastName}` : null,
      ...(closeCrtaTag ? { closeCrtaTag, ceaCloseRef, sealCertification: "CRM-CLOSE-CR · GP business win cryptographically provable" } : {}),
    });
  } catch (err) {
    console.error("[CRM] PATCH /deals/:id error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.delete("/deals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.transaction(async tx => {
      const [deleted] = await tx.delete(crmDeals).where(eq(crmDeals.id, id)).returning({ id: crmDeals.id });
      if (deleted) await appendAuditLogInTransaction(tx, "deal.deleted", "deal", id, {}, getUserEmail(req) ?? "unknown");
    });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Activities ────────────────────────────────────────────────────────────────

crmRouter.get("/activities", async (req, res) => {
  const parsed = crmActivityQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Invalid event history filters or page." });
  try {
    const { contactId, dealId, limit = 50, offset = 0 } = parsed.data;
    const conditions: ReturnType<typeof eq>[] = [];
    if (contactId) conditions.push(eq(crmActivities.contactId, contactId));
    if (dealId) conditions.push(eq(crmActivities.dealId, dealId));

    const rows = await db.select().from(crmActivities).where(and(...conditions))
      .orderBy(desc(crmActivities.createdAt), desc(crmActivities.id)).limit(limit).offset(offset);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.post("/activities", async (req, res) => {
  const parsed = crmActivityInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Check the event type, subject (required, up to 300 characters), details and outcome. Only editable event fields are accepted." });
  try {
    const { contactId, dealId, type, subject, body, outcome } = parsed.data;

    const actor = getUserEmail(req) ?? "unknown";
    const activity = await db.transaction(async tx => {
      if (contactId) {
        const [contact] = await tx.select({ id: crmContacts.id }).from(crmContacts).where(eq(crmContacts.id, contactId));
        if (!contact) return { error: "Contact not found.", status: 404 } as const;
      }
      if (dealId) {
        const [deal] = await tx.select({ contactId: crmDeals.contactId }).from(crmDeals).where(eq(crmDeals.id, dealId));
        if (!deal) return { error: "Deal not found.", status: 404 } as const;
        if (contactId && deal.contactId !== contactId)
          return { error: "The deal belongs to a different contact.", status: 409 } as const;
      }
      const { hash, govCoSig } = await mintCrtaReceipt("activity.logged", {
        contactId: contactId ?? null, dealId: dealId ?? null, type, subject,
        body: body ?? null, outcome: outcome ?? null,
      });
      const [created] = await tx.insert(crmActivities).values({
        contactId: contactId ?? null,
        dealId: dealId ?? null,
        type,
        subject,
        body: body ?? null,
        outcome: outcome ?? null,
        crtaReceiptHash: hash,
        govRndCoSig: govCoSig,
      }).returning();
      await appendAuditLogInTransaction(tx, "activity.logged", "activity", created.id, {
        contactId: contactId ?? null, dealId: dealId ?? null, type, subject,
      }, actor);
      return created;
    });
    if ("error" in activity) return res.status(activity.status).json({ error: activity.error });
    res.status(201).json(activity);
  } catch (err) {
    console.error("[CRM] POST /activities error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Dashboard ─────────────────────────────────────────────────────────────────

crmRouter.get("/dashboard", async (req, res) => {
  try {
    const [contacts, deals, activities] = await Promise.all([
      db.select().from(crmContacts),
      db.select().from(crmDeals),
      db.select().from(crmActivities).orderBy(desc(crmActivities.createdAt)).limit(10),
    ]);

    const activeDeals = deals.filter(d => !["closed_won", "closed_lost"].includes(d.stage));
    const closedWon = deals.filter(d => d.stage === "closed_won");
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekStart = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const closedWonThisMonth = closedWon.filter(d => new Date(d.updatedAt) >= monthStart);
    const activitiesThisWeek = activities.filter(a => new Date(a.createdAt) >= weekStart);

    const pipelineValue = activeDeals.reduce((sum, d) => sum + (d.value ?? 0), 0);
    const weightedValue = activeDeals.reduce((sum, d) => sum + (d.value ?? 0) * (d.probability ?? 0), 0);
    const avgOmegaScore = contacts.length > 0
      ? contacts.reduce((sum, c) => sum + (c.omegaScore ?? 0), 0) / contacts.length
      : 0;

    const stageCounts: Record<string, number> = {};
    for (const c of contacts) {
      stageCounts[c.stage] = (stageCounts[c.stage] ?? 0) + 1;
    }

    res.json({
      totalContacts: contacts.length,
      activeDeals: activeDeals.length,
      pipelineValue,
      weightedValue,
      avgOmegaScore: Math.round(avgOmegaScore * 1000) / 1000,
      closedWonThisMonth: closedWonThisMonth.length,
      closedWonValue: closedWonThisMonth.reduce((sum, d) => sum + (d.value ?? 0), 0),
      activitiesThisWeek: activitiesThisWeek.length,
      recentActivities: activities.slice(0, 5),
      stageCounts,
    });
  } catch (err) {
    console.error("[CRM] GET /dashboard error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Pipeline ──────────────────────────────────────────────────────────────────

crmRouter.get("/pipeline", async (req, res) => {
  try {
    const STAGE_LABELS: Record<string, string> = {
      prospect: "Prospect",
      qualified: "Qualified",
      proposal: "Proposal",
      negotiation: "Negotiation",
      closed_won: "Closed Won",
      closed_lost: "Closed Lost",
    };
    const STAGES = ["prospect", "qualified", "proposal", "negotiation", "closed_won", "closed_lost"];

    const deals = await db.select().from(crmDeals).orderBy(desc(crmDeals.updatedAt));
    const contacts = await db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName })
      .from(crmContacts);
    const contactMap = Object.fromEntries(contacts.map(c => [c.id, `${c.firstName} ${c.lastName}`]));

    const dealsWithName = deals.map(d => ({ ...d, contactName: contactMap[d.contactId] ?? null }));

    const pipeline = STAGES.map(stage => {
      const stageDeals = dealsWithName.filter(d => d.stage === stage);
      const totalValue = stageDeals.reduce((s, d) => s + (d.value ?? 0), 0);
      const avgOmega = stageDeals.length > 0
        ? stageDeals.reduce((s, d) => s + (d.omegaScore ?? 0), 0) / stageDeals.length
        : 0;
      return {
        stage,
        label: STAGE_LABELS[stage] ?? stage,
        count: stageDeals.length,
        totalValue,
        avgOmegaScore: Math.round(avgOmega * 1000) / 1000,
        deals: stageDeals,
      };
    });

    res.json(pipeline);
  } catch (err) {
    console.error("[CRM] GET /pipeline error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Work Orders ───────────────────────────────────────────────────────────────

crmRouter.get("/work-orders", async (req, res) => {
  try {
    const { contactId, dealId, status, priority } = req.query as Record<string, string>;
    const conditions: ReturnType<typeof eq>[] = [];
    if (contactId) conditions.push(eq(crmWorkOrders.contactId, parseInt(contactId)));
    if (dealId)    conditions.push(eq(crmWorkOrders.dealId, parseInt(dealId)));
    if (status)    conditions.push(eq(crmWorkOrders.status, status));
    if (priority)  conditions.push(eq(crmWorkOrders.priority, priority));

    const rows = conditions.length > 0
      ? await db.select().from(crmWorkOrders).where(and(...conditions)).orderBy(desc(crmWorkOrders.updatedAt))
      : await db.select().from(crmWorkOrders).orderBy(desc(crmWorkOrders.updatedAt));

    // Attach contact + deal names
    const cIds = [...new Set(rows.map(r => r.contactId))];
    const dIds = [...new Set(rows.map(r => r.dealId).filter(Boolean) as number[])];
    const [contacts, deals] = await Promise.all([
      cIds.length ? db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName }).from(crmContacts).where(sql`${crmContacts.id} = ANY(ARRAY[${sql.join(cIds.map(id => sql`${id}`), sql`, `)}]::int[])`) : [],
      dIds.length ? db.select({ id: crmDeals.id, title: crmDeals.title }).from(crmDeals).where(sql`${crmDeals.id} = ANY(ARRAY[${sql.join(dIds.map(id => sql`${id}`), sql`, `)}]::int[])`) : [],
    ]);
    const cMap = Object.fromEntries(contacts.map(c => [c.id, `${c.firstName} ${c.lastName}`]));
    const dMap = Object.fromEntries(deals.map(d => [d.id, d.title]));
    res.json(rows.map(r => ({ ...r, contactName: cMap[r.contactId] ?? null, dealTitle: r.dealId ? dMap[r.dealId] ?? null : null })));
  } catch (err) {
    console.error("[CRM] GET /work-orders error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.post("/work-orders", async (req, res) => {
  try {
    const { contactId, dealId, title, description, type, priority, assignee, estimatedHours, dueDate } = req.body;
    if (!contactId || !title) return res.status(400).json({ error: "contactId and title required" });

    // Compute baseline hash from initial scope — WOCO-CR
    const baselineData = { contactId, dealId, title, description, type, priority, assignee, estimatedHours, dueDate };
    const timestamp = new Date().toISOString();
    const baselinePayload = JSON.stringify({ ...baselineData, timestamp, issuer: "GP-CRM-WOCO-v1" });
    const baselineHash = `sha256:${sha256(baselinePayload)}`;
    const { hash: crtaHash } = await mintCrtaReceipt("work_order.created", baselineData);

    const wo = await db.transaction(async tx => {
      const [created] = await tx.insert(crmWorkOrders).values({
        contactId,
        dealId: dealId ?? null,
        title,
        description: description ?? null,
        type: type ?? "implementation",
        priority: priority ?? "medium",
        status: "open",
        assignee: assignee ?? null,
        estimatedHours: estimatedHours ?? null,
        dueDate: dueDate ?? null,
        baselineHash,
        currentHash: baselineHash,
        changeOrderCount: 0,
        crtaReceiptHash: crtaHash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "work_order.created",
        "work_order",
        created.id,
        { title, contactId, baselineHash },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json(wo);
  } catch (err) {
    console.error("[CRM] POST /work-orders error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.get("/work-orders/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, id));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const [changeOrders, contact, deal] = await Promise.all([
      db.select().from(crmChangeOrders).where(eq(crmChangeOrders.workOrderId, id)).orderBy(crmChangeOrders.chainPosition),
      db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName, company: crmContacts.company }).from(crmContacts).where(eq(crmContacts.id, wo.contactId)),
      wo.dealId ? db.select({ id: crmDeals.id, title: crmDeals.title }).from(crmDeals).where(eq(crmDeals.id, wo.dealId)) : Promise.resolve([]),
    ]);

    res.json({
      ...wo,
      changeOrders,
      contactName: contact[0] ? `${contact[0].firstName} ${contact[0].lastName}` : null,
      contactCompany: (contact[0] as { company?: string | null } | undefined)?.company ?? null,
      dealTitle: (deal as { title: string }[])[0]?.title ?? null,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/work-orders/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const updates = { ...req.body, updatedAt: new Date() };
    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmWorkOrders).set(updates).where(eq(crmWorkOrders.id, id)).returning();
      if (row) {
        await appendAuditLogInTransaction(tx, "work_order.updated", "work_order", id, updates, getUserEmail(req) ?? "unknown");
      }
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Work order not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Change Orders ─────────────────────────────────────────────────────────────

crmRouter.post("/work-orders/:id/change-orders", async (req, res) => {
  try {
    const workOrderId = parseInt(req.params.id);
    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, workOrderId));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const { changeType, title, description, justification, impactAssessment, previousBaseline, newBaseline } = req.body;
    if (!title || !description) return res.status(400).json({ error: "title and description required" });

    // Sequence number = current change order count + 1
    const seqNum = (wo.changeOrderCount ?? 0) + 1;

    const co = await db.transaction(async tx => {
      const [created] = await tx.insert(crmChangeOrders).values({
        workOrderId,
        sequenceNumber: seqNum,
        changeType: changeType ?? "scope",
        title,
        description,
        justification: justification ?? null,
        impactAssessment: impactAssessment ?? null,
        previousBaseline: previousBaseline ?? { capturedHash: wo.currentHash },
        newBaseline: newBaseline ?? null,
        status: "proposed",
        prevReceiptHash: wo.currentHash,
        chainPosition: seqNum,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "change_order.proposed",
        "change_order",
        created.id,
        { workOrderId, title, changeType },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json(co);
  } catch (err) {
    console.error("[CRM] POST change-orders error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/change-orders/:coId/approve", async (req, res) => {
  try {
    const coId = parseInt(req.params.coId);
    const [co] = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.id, coId));
    if (!co) return res.status(404).json({ error: "Change order not found" });
    if (co.status !== "proposed" && co.status !== "under_review") {
      return res.status(409).json({ error: `Cannot approve a change order in status: ${co.status}` });
    }

    const { approvedBy } = req.body;
    const approvedAt = new Date();

    // Mint CHOR-CR — Change Order Receipt
    const { hash: crtaHash, govCoSig } = await mintCrtaReceipt("change_order.approved", {
      coId, workOrderId: co.workOrderId, changeType: co.changeType, approvedBy, prevHash: co.prevReceiptHash,
    });

    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmChangeOrders).set({
        status: "approved",
        approvedBy: approvedBy ?? "Guardian Posse",
        approvedAt,
        crtaReceiptHash: crtaHash,
        govCoSig,
        updatedAt: new Date(),
      }).where(eq(crmChangeOrders.id, coId)).returning();
      if (row) {
        await appendAuditLogInTransaction(
          tx,
          "change_order.approved",
          "change_order",
          coId,
          { workOrderId: co.workOrderId, approvedBy, crtaHash },
          getUserEmail(req) ?? "unknown",
        );
      }
      return row;
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/change-orders/:coId/reject", async (req, res) => {
  try {
    const coId = parseInt(req.params.coId);
    const [co] = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.id, coId));
    if (!co) return res.status(404).json({ error: "Change order not found" });

    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmChangeOrders).set({
        status: "rejected",
        updatedAt: new Date(),
      }).where(eq(crmChangeOrders.id, coId)).returning();
      if (row) {
        await appendAuditLogInTransaction(
          tx,
          "change_order.rejected",
          "change_order",
          coId,
          { workOrderId: co.workOrderId },
          getUserEmail(req) ?? "unknown",
        );
      }
      return row;
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.patch("/change-orders/:coId/implement", async (req, res) => {
  try {
    const coId = parseInt(req.params.coId);
    const [co] = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.id, coId));
    if (!co) return res.status(404).json({ error: "Change order not found" });
    if (co.status !== "approved") return res.status(409).json({ error: "Only approved change orders can be implemented" });

    const implementedAt = new Date();

    // Mint BSLN-CR — baseline propagation receipt; new currentHash chains from old
    const bslnPayload = JSON.stringify({ coId, workOrderId: co.workOrderId, prevHash: co.prevReceiptHash, implementedAt: implementedAt.toISOString(), issuer: "GP-CRM-BSLN-v1" });
    const newCurrentHash = `sha256:${sha256(bslnPayload)}`;
    const { hash: bslnCrta } = await mintCrtaReceipt("baseline.propagated", { coId, workOrderId: co.workOrderId, newCurrentHash });

    const { implementedCo, updatedWo } = await db.transaction(async tx => {
      const [implementedCo] = await tx.update(crmChangeOrders)
        .set({ status: "implemented", implementedAt, updatedAt: new Date() })
        .where(eq(crmChangeOrders.id, coId))
        .returning();
      const [wo] = await tx.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, co.workOrderId));
      const [updatedWo] = await tx.update(crmWorkOrders).set({
        currentHash: newCurrentHash,
        changeOrderCount: (wo?.changeOrderCount ?? 0) + 1,
        updatedAt: new Date(),
      }).where(eq(crmWorkOrders.id, co.workOrderId)).returning();
      if (implementedCo && updatedWo) {
        await appendAuditLogInTransaction(
          tx,
          "baseline.propagated",
          "work_order",
          co.workOrderId,
          { coId, newCurrentHash, bslnCrta },
          getUserEmail(req) ?? "unknown",
        );
      }
      return { implementedCo, updatedWo };
    });
    if (!implementedCo || !updatedWo) return res.status(404).json({ error: "Change order or work order not found" });
    res.json({ changeOrder: implementedCo, workOrder: updatedWo, bslnCrtaHash: newCurrentHash });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// Single-source-of-truth baseline view: baseline + full change chain
crmRouter.get("/work-orders/:id/baseline", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, id));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const changeOrders = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.workOrderId, id)).orderBy(crmChangeOrders.chainPosition);

    const implemented = changeOrders.filter(co => co.status === "implemented");
    const baselineDrift = implemented.length;
    const integrityChain = [
      { position: 0, label: "BASELINE (WOCO-CR)", hash: wo.baselineHash, status: "established" },
      ...implemented.map((co, i) => ({
        position: i + 1,
        label: `CO-${String(co.sequenceNumber).padStart(3, "0")} (BSLN-CR)`,
        changeType: co.changeType,
        title: co.title,
        hash: co.crtaReceiptHash,
        approvedBy: co.approvedBy,
        implementedAt: co.implementedAt,
        status: "implemented",
      })),
    ];

    res.json({
      workOrderId: id,
      title: wo.title,
      baselineHash: wo.baselineHash,
      currentHash: wo.currentHash,
      baselineDrift,
      isBaseline: baselineDrift === 0,
      integrityChain,
      pendingChangeOrders: changeOrders.filter(co => ["proposed", "under_review"].includes(co.status)).length,
      allChangeOrders: changeOrders,
      auditLabel: baselineDrift === 0
        ? "BASELINE — no changes applied"
        : `REVISION ${baselineDrift} — ${baselineDrift} change order${baselineDrift > 1 ? "s" : ""} incorporated`,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Meetings ──────────────────────────────────────────────────────────────────

const meetingObjectStorage = new ObjectStorageService();

/** List all meetings, joined with contact/deal names */
crmRouter.get("/meetings", async (req, res) => {
  try {
    const conditions = [
      req.query.contactId !== undefined ? eq(crmMeetings.contactId, crmJourneyId(req.query.contactId)) : undefined,
      req.query.dealId !== undefined ? eq(crmMeetings.dealId, crmJourneyId(req.query.dealId)) : undefined,
    ];
    const rows = await db.select().from(crmMeetings).where(and(...conditions)).orderBy(desc(crmMeetings.heldAt)).limit(500);
    const cIds = [...new Set(rows.map(r => r.contactId).filter(Boolean) as number[])];
    const dIds = [...new Set(rows.map(r => r.dealId).filter(Boolean) as number[])];
    const [contacts, deals] = await Promise.all([
      cIds.length ? db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName, company: crmContacts.company }).from(crmContacts)
        .where(sql`${crmContacts.id} = ANY(ARRAY[${sql.join(cIds.map(id => sql`${id}`), sql`, `)}]::int[])`) : [],
      dIds.length ? db.select({ id: crmDeals.id, title: crmDeals.title }).from(crmDeals)
        .where(sql`${crmDeals.id} = ANY(ARRAY[${sql.join(dIds.map(id => sql`${id}`), sql`, `)}]::int[])`) : [],
    ]);
    const cMap = Object.fromEntries(contacts.map(c => [c.id, c]));
    const dMap = Object.fromEntries(deals.map(d => [d.id, d.title]));
    res.json(rows.map(r => ({
      ...r,
      contactName: r.contactId ? `${cMap[r.contactId]?.firstName ?? ""} ${cMap[r.contactId]?.lastName ?? ""}`.trim() || null : null,
      contactCompany: r.contactId ? cMap[r.contactId]?.company ?? null : null,
      dealTitle: r.dealId ? dMap[r.dealId] ?? null : null,
    })));
  } catch (err) {
    if (err instanceof CrmJourneyError) return res.status(err.status).json({ error: err.message });
    console.error("[CRM] GET /meetings error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Create a meeting */
crmRouter.post("/meetings", async (req, res) => {
  try {
    const { title, meetingType, heldAt, durationMinutes, contactId, dealId, workOrderId,
            attendees, location, notes, outcome, followUpRequired } = req.body;
    if (!title || !heldAt) return res.status(400).json({ error: "title and heldAt required" });

    const row = await db.transaction(async tx => {
      const relationship = await resolveMeetingRelationship(tx, { contactId, dealId });
      const { hash } = await mintCrtaReceipt("meeting.created", { title, meetingType, heldAt, ...relationship });
      const [created] = await tx.insert(crmMeetings).values({
        title, meetingType: meetingType ?? "meeting",
        heldAt: new Date(heldAt),
        durationMinutes: durationMinutes ?? null,
        ...relationship,
        workOrderId: workOrderId ?? null,
        attendees: attendees ?? null,
        location: location ?? null,
        notes: notes ?? null,
        outcome: outcome ?? null,
        followUpRequired: followUpRequired ?? false,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "meeting.created",
        "meeting",
        created.id,
        { title, meetingType, heldAt, ...relationship },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json(row);
  } catch (err) {
    if (err instanceof CrmJourneyError) return res.status(err.status).json({ error: err.message });
    console.error("[CRM] POST /meetings error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Get single meeting with joined context */
crmRouter.get("/meetings/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [row] = await db.select().from(crmMeetings).where(eq(crmMeetings.id, id));
    if (!row) return res.status(404).json({ error: "Meeting not found" });

    const [contact, deal, workOrder] = await Promise.all([
      row.contactId ? db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName, company: crmContacts.company })
        .from(crmContacts).where(eq(crmContacts.id, row.contactId)).then(r => r[0]) : null,
      row.dealId ? db.select({ id: crmDeals.id, title: crmDeals.title }).from(crmDeals)
        .where(eq(crmDeals.id, row.dealId)).then(r => r[0]) : null,
      row.workOrderId ? db.select({ id: crmWorkOrders.id, title: crmWorkOrders.title }).from(crmWorkOrders)
        .where(eq(crmWorkOrders.id, row.workOrderId)).then(r => r[0]) : null,
    ]);

    res.json({
      ...row,
      contactName: contact ? `${contact.firstName} ${contact.lastName}`.trim() : null,
      contactCompany: contact?.company ?? null,
      dealTitle: deal?.title ?? null,
      workOrderTitle: workOrder?.title ?? null,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Update a meeting (notes, outcome, follow-up, transcript text, transcript file key) */
crmRouter.patch("/meetings/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const allowed = ["title","meetingType","heldAt","durationMinutes","attendees","location",
                     "notes","outcome","followUpRequired","transcriptText","transcriptFileKey","transcriptFilename"] as const;
    const updates: Record<string, unknown> = {};
    for (const k of allowed) {
      if (k in req.body) {
        updates[k] = req.body[k];
        if (k === "heldAt" && req.body[k]) updates[k] = new Date(req.body[k]);
      }
    }
    updates.updatedAt = new Date();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmMeetings).set(updates as any).where(eq(crmMeetings.id, id)).returning();
      if (row) {
        await appendAuditLogInTransaction(
          tx,
          "meeting.updated",
          "meeting",
          id,
          { fields: Object.keys(updates) },
          getUserEmail(req) ?? "unknown",
        );
      }
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Meeting not found" });
    res.json(updated);
  } catch (err) {
    console.error("[CRM] PATCH /meetings/:id error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Stream transcript file from object storage */
crmRouter.get("/meetings/:id/transcript-file", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [row] = await db.select().from(crmMeetings).where(eq(crmMeetings.id, id));
    if (!row) return res.status(404).json({ error: "Meeting not found" });
    if (!row.transcriptFileKey) return res.status(404).json({ error: "No transcript file on record" });

    const objectFile = await meetingObjectStorage.getObjectEntityFile(row.transcriptFileKey);
    const response = await meetingObjectStorage.downloadObject(objectFile);

    if (row.transcriptFilename) {
      res.setHeader("Content-Disposition", `attachment; filename="${row.transcriptFilename}"`);
    }
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    if (response.body) {
      Readable.fromWeb(response.body as import("stream/web").ReadableStream<Uint8Array>).pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    if (err instanceof ObjectNotFoundError) return res.status(404).json({ error: "Transcript file not found in storage" });
    console.error("[CRM] transcript-file error:", err);
    res.status(500).json({ error: "Failed to retrieve transcript file" });
  }
});

/** Delete a meeting */
crmRouter.delete("/meetings/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.transaction(async tx => {
      const [deleted] = await tx.delete(crmMeetings).where(eq(crmMeetings.id, id)).returning({ id: crmMeetings.id });
      if (deleted) {
        await appendAuditLogInTransaction(tx, "meeting.deleted", "meeting", id, {}, getUserEmail(req) ?? "unknown");
      }
    });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Client Communications ─────────────────────────────────────────────────────

/** All communications (cross-work-order view for the hub) */
crmRouter.get("/communications", async (req, res) => {
  try {
    const rows = await db.select().from(crmCommunications).orderBy(desc(crmCommunications.createdAt)).limit(200);
    // Attach work order titles and contact names
    const woIds = [...new Set(rows.map(r => r.workOrderId))];
    const cIds  = [...new Set(rows.map(r => r.contactId).filter(Boolean) as number[])];
    const [wos, contacts] = await Promise.all([
      woIds.length
        ? db.select({ id: crmWorkOrders.id, title: crmWorkOrders.title }).from(crmWorkOrders)
            .where(sql`${crmWorkOrders.id} = ANY(ARRAY[${sql.join(woIds.map(id => sql`${id}`), sql`, `)}]::int[])`)
        : [],
      cIds.length
        ? db.select({ id: crmContacts.id, firstName: crmContacts.firstName, lastName: crmContacts.lastName }).from(crmContacts)
            .where(sql`${crmContacts.id} = ANY(ARRAY[${sql.join(cIds.map(id => sql`${id}`), sql`, `)}]::int[])`)
        : [],
    ]);
    const woMap = Object.fromEntries(wos.map(w => [w.id, w.title]));
    const cMap  = Object.fromEntries(contacts.map(c => [c.id, `${c.firstName} ${c.lastName}`]));
    res.json(rows.map(r => ({
      ...r,
      workOrderTitle: woMap[r.workOrderId] ?? null,
      contactName: r.contactId ? cMap[r.contactId] ?? null : null,
    })));
  } catch (err) {
    console.error("[CRM] GET /communications error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Communications for a single work order */
crmRouter.get("/work-orders/:id/communications", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.select().from(crmCommunications)
      .where(eq(crmCommunications.workOrderId, id))
      .orderBy(desc(crmCommunications.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Log a manual client communication */
crmRouter.post("/work-orders/:id/communications", async (req, res) => {
  try {
    const workOrderId = parseInt(req.params.id);
    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, workOrderId));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const { changeOrderId, commType, direction, subject, body, sentTo, sentBy, effectiveDate } = req.body;
    if (!subject || !body) return res.status(400).json({ error: "subject and body required" });

    const refNum = `GP-CM-${workOrderId}-${Date.now().toString(36).toUpperCase()}`;
    const { hash } = await mintCrtaReceipt("communication.logged", { workOrderId, commType, subject, sentTo });

    const row = await db.transaction(async tx => {
      const [created] = await tx.insert(crmCommunications).values({
        workOrderId,
        changeOrderId: changeOrderId ?? null,
        contactId: wo.contactId,
        commType: commType ?? "email",
        direction: direction ?? "outbound",
        subject,
        body,
        documentType: commType ?? "email",
        generatedBy: "manual",
        sentTo: sentTo ?? null,
        sentBy: sentBy ?? "Guardian Posse",
        effectiveDate: effectiveDate ?? null,
        referenceNumber: refNum,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "communication.logged",
        "communication",
        created.id,
        { workOrderId, commType, subject },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json(row);
  } catch (err) {
    console.error("[CRM] POST /communications error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** AI-generated formal CM notification for a change order or work order status */
crmRouter.post("/change-orders/:coId/generate-notification", async (req, res) => {
  try {
    const coId = parseInt(req.params.coId);
    const [co] = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.id, coId));
    if (!co) return res.status(404).json({ error: "Change order not found" });

    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, co.workOrderId));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, wo.contactId));
    const notificationType = req.body.notificationType ?? (co.status === "implemented" ? "confirmation" : "notification");

    const systemPrompt = `You are the Configuration Management and HR Documentation Officer for Guardian Posse. 
Your task is to draft a formal, professional client communication document in the tone of an HR/CM professional.

Requirements:
- Tone: Formal, precise, HR-professional. Answer "what changed, when, and who authorized it" completely.
- Language: Clear, factual, no ambiguity. Use past/present tense correctly based on document type.
- Structure: Use proper memo format with date, subject, reference number, body paragraphs, and closing.
- DO NOT use casual language, promises outside scope, or uncertain language.
- Every claim must be traceable to the provided data.

Respond ONLY with valid JSON matching this exact schema:
{
  "documentType": "string (e.g. 'Change Order Notification Memorandum')",
  "subject": "string (formal subject line)",
  "body": "string (full formal memo body — multiple paragraphs, formal HR/CM language, \\n\\n between paragraphs)",
  "closingRemarks": "string (one professional closing sentence)",
  "distributionNote": "string (who should receive this document)",
  "recordKeepingNote": "string (one sentence about how this record is maintained)"
}`;

    const coStatus = co.status === "implemented" ? "has been implemented" : co.status === "approved" ? "has been approved and is pending implementation" : `is currently ${co.status}`;
    const userContent = `
Document Type Requested: ${notificationType === "confirmation" ? "Implementation Confirmation" : "Change Order Notification"}

WORK ORDER:
- Reference: WO-${wo.id} — ${wo.title}
- Type: ${wo.type} | Priority: ${wo.priority}
- Client: ${contact ? `${contact.firstName} ${contact.lastName}, ${contact.title ?? "—"}, ${contact.company ?? "—"}` : "Client on record"}
- Baseline Hash: ${wo.baselineHash?.slice(0, 20) ?? "—"}
- Current Hash: ${wo.currentHash?.slice(0, 20) ?? "—"}
- Baseline Drift: ${wo.changeOrderCount} change order(s) incorporated

CHANGE ORDER:
- Reference: CO-${String(co.sequenceNumber).padStart(3, "0")}
- Change Type: ${co.changeType}
- Title: ${co.title}
- Description: ${co.description}
- Justification: ${co.justification ?? "As discussed and agreed with client"}
- Impact Assessment: ${co.impactAssessment ?? "No material impact to overall timeline or budget unless otherwise noted"}
- Status: ${coStatus}
- Approved By: ${co.approvedBy ?? "Authorized Personnel"}
- Approved At: ${co.approvedAt ? new Date(co.approvedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "Pending"}
- Implemented At: ${co.implementedAt ? new Date(co.implementedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "Pending"}
- CHOR-CR Receipt: ${co.crtaReceiptHash?.slice(0, 20) ?? "—"}

Draft a formal ${notificationType === "confirmation" ? "Implementation Confirmation" : "Change Order Notification"} memorandum.`;

    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
    const aiRes = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model: "gpt-5.4-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userContent },
        ],
        temperature: 0.2,
        max_tokens: 1200,
      })),
      signal: AbortSignal.timeout(30_000),
    });
    const aiJson = (await aiRes.json()) as { choices?: { message?: { content?: string } }[] };
    const doc = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}") as {
      documentType?: string; subject?: string; body?: string;
      closingRemarks?: string; distributionNote?: string; recordKeepingNote?: string;
    };

    if (!doc.body) return res.status(502).json({ error: "AI generation failed" });

    // Assemble full body with closing and record note
    const fullBody = [
      doc.body,
      doc.closingRemarks ? `\n${doc.closingRemarks}` : "",
      "\n---\n",
      `Distribution: ${doc.distributionNote ?? "Client Representative, Guardian Posse Account Lead, CM Record"}`,
      `Record: ${doc.recordKeepingNote ?? "This communication is permanently logged in the Guardian Posse CRM audit chain."}`,
    ].filter(Boolean).join("\n");

    const refNum = `GP-CM-CO${String(co.sequenceNumber).padStart(3, "0")}-${notificationType.toUpperCase().slice(0, 4)}-${Date.now().toString(36).toUpperCase()}`;
    const { hash } = await mintCrtaReceipt("communication.generated", { coId, workOrderId: co.workOrderId, notificationType });

    const saved = await db.transaction(async tx => {
      const [created] = await tx.insert(crmCommunications).values({
        workOrderId: co.workOrderId,
        changeOrderId: coId,
        contactId: wo.contactId,
        commType: notificationType,
        direction: "outbound",
        subject: doc.subject ?? `${doc.documentType ?? "Change Order Notification"} — CO-${String(co.sequenceNumber).padStart(3, "0")}`,
        body: fullBody,
        documentType: doc.documentType ?? "Change Order Notification Memorandum",
        generatedBy: "ai",
        sentTo: contact ? `${contact.firstName} ${contact.lastName}` + (contact.email ? ` <${contact.email}>` : "") : null,
        sentBy: "Guardian Posse CM Office",
        effectiveDate: co.implementedAt
          ? new Date(co.implementedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
          : new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
        referenceNumber: refNum,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "communication.generated",
        "communication",
        created.id,
        { coId, notificationType, subject: created.subject },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json({ ...saved, _generated: true });
  } catch (err) {
    console.error("[CRM] generate-notification error:", err);
    res.status(502).json({ error: "Failed to generate notification" });
  }
});

/** Mark a communication as acknowledged by the client */
crmRouter.patch("/communications/:commId/acknowledge", async (req, res) => {
  try {
    const commId = parseInt(req.params.commId);
    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmCommunications)
        .set({ acknowledgedAt: new Date() })
        .where(eq(crmCommunications.id, commId))
        .returning();
      if (row) {
        await appendAuditLogInTransaction(
          tx,
          "communication.acknowledged",
          "communication",
          commId,
          {},
          getUserEmail(req) ?? "unknown",
        );
      }
      return row;
    });
    if (!updated) return res.status(404).json({ error: "Communication not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Generate a WO-level status update or baseline confirmation (no specific CO) */
crmRouter.post("/work-orders/:id/generate-notification", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [wo] = await db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, id));
    if (!wo) return res.status(404).json({ error: "Work order not found" });

    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, wo.contactId));
    const cos = await db.select().from(crmChangeOrders).where(eq(crmChangeOrders.workOrderId, id)).orderBy(crmChangeOrders.chainPosition);
    const notificationType = req.body.notificationType ?? "status_update";

    const systemPrompt = `You are the Configuration Management and HR Documentation Officer for Guardian Posse.
Draft a formal, professional client status communication in HR/CM memorandum style.
Respond ONLY with valid JSON: { "documentType": string, "subject": string, "body": string, "closingRemarks": string }`;

    const implemented = cos.filter(c => c.status === "implemented");
    const pending     = cos.filter(c => ["proposed","under_review","approved"].includes(c.status));

    const userContent = `
Document Type: ${notificationType === "status_update" ? "Work Order Status Update" : "Baseline Confirmation"}
Work Order: WO-${wo.id} — ${wo.title}
Type: ${wo.type} | Status: ${wo.status} | Priority: ${wo.priority}
Client: ${contact ? `${contact.firstName} ${contact.lastName}, ${contact.title ?? "—"}, ${contact.company ?? "—"}` : "Client on record"}
Assignee: ${wo.assignee ?? "Guardian Posse Team"}
Estimated Hours: ${wo.estimatedHours ?? "TBD"} | Actual Hours: ${wo.actualHours ?? "In progress"}
Due Date: ${wo.dueDate ?? "As agreed"}
Baseline Drift: ${wo.changeOrderCount} implemented change order(s)
Implemented Changes: ${implemented.map(c => `CO-${String(c.sequenceNumber).padStart(3,"0")} (${c.changeType}: ${c.title})`).join("; ") || "None — baseline unmodified"}
Pending Changes: ${pending.length > 0 ? pending.map(c => `CO-${String(c.sequenceNumber).padStart(3,"0")} (${c.status})`).join("; ") : "None"}

Draft a formal ${notificationType === "status_update" ? "status update memorandum" : "baseline confirmation memorandum"}.`;

    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
    const aiRes = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model: "gpt-5.4-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userContent },
        ],
        temperature: 0.2, max_tokens: 900,
      })),
      signal: AbortSignal.timeout(25_000),
    });
    const aiJson = (await aiRes.json()) as { choices?: { message?: { content?: string } }[] };
    const doc = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}") as { documentType?: string; subject?: string; body?: string; closingRemarks?: string };
    if (!doc.body) return res.status(502).json({ error: "AI generation failed" });

    const fullBody = [doc.body, doc.closingRemarks ? `\n${doc.closingRemarks}` : ""].filter(Boolean).join("\n");
    const refNum = `GP-CM-WO${id}-${notificationType.toUpperCase().slice(0, 4)}-${Date.now().toString(36).toUpperCase()}`;
    const { hash } = await mintCrtaReceipt("communication.generated", { workOrderId: id, notificationType });

    const saved = await db.transaction(async tx => {
      const [created] = await tx.insert(crmCommunications).values({
        workOrderId: id,
        contactId: wo.contactId,
        commType: notificationType,
        direction: "outbound",
        subject: doc.subject ?? `Status Update — WO-${id}`,
        body: fullBody,
        documentType: doc.documentType ?? "Status Update Memorandum",
        generatedBy: "ai",
        sentTo: contact ? `${contact.firstName} ${contact.lastName}` + (contact.email ? ` <${contact.email}>` : "") : null,
        sentBy: "Guardian Posse CM Office",
        effectiveDate: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
        referenceNumber: refNum,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "communication.generated",
        "communication",
        created.id,
        { workOrderId: id, notificationType },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });
    res.status(201).json({ ...saved, _generated: true });
  } catch (err) {
    console.error("[CRM] WO generate-notification error:", err);
    res.status(502).json({ error: "Failed to generate notification" });
  }
});

// ── Pre-Meeting Intelligence Brief ───────────────────────────────────────────

crmRouter.post("/contacts/:id/brief", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid contact id" });

  const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, id));
  if (!contact) return res.status(404).json({ error: "Contact not found" });

  // Fields accessed — CRMPL-CR data-access receipt
  const fieldsAccessed = ["firstName", "lastName", "email", "company", "title", "stage", "cmmcPosture", "notes", "tags"];

  // ── Derive company domain ─────────────────────────────────────────────────
  let companyDomain = "";
  if (contact.company) {
    const slug = contact.company.toLowerCase().replace(/[^a-z0-9]/g, "");
    companyDomain = `${slug}.com`;
  }

  // ── Parallel fetch: website scrape + Hunter.io enrichment ─────────────────
  const HUNTER_KEY = process.env.HUNTER_API_KEY ?? null;

  // ── Hunter quota pre-check ────────────────────────────────────────────────
  // Count how many Hunter calls this brief would make, then verify the owner
  // has enough credits. On exhaustion we degrade gracefully (skip Hunter) rather
  // than returning an error — the brief is still useful from website + CRM data.
  const briefOwner: string =
    ((req as any).verifiedEmail as string | undefined)?.toLowerCase() ?? "crm:system";

  const hunterCallCount = [
    !!(HUNTER_KEY && companyDomain),  // domain-search
    !!(HUNTER_KEY && contact.email),  // email-verifier
  ].filter(Boolean).length;

  let hunterQuotaSkipped = false;
  if (hunterCallCount > 0) {
    try {
      await ensureCanCharge(briefOwner, hunterCallCount);
    } catch (e) {
      if (e instanceof QuotaExceededError) {
        hunterQuotaSkipped = true;
        console.info("[CRM] brief: Hunter quota exhausted for owner %s — proceeding without Hunter data", briefOwner);
      } else {
        throw e;
      }
    }
  }

  let hunterCreditsRemaining: number | null = null;

  const [websiteResult, hunterDomainResult, hunterVerifyResult] = await Promise.allSettled([
    // 1. Company website scrape
    (async (): Promise<string> => {
      if (!companyDomain) return "";
      const r = await fetch(`https://${companyDomain}`, {
        signal: AbortSignal.timeout(6000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; GP-CRM-Intelligence/1.0)" },
      });
      if (!r.ok) return "";
      const html = await r.text();
      return html
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 3000);
    })(),

    // 2. Hunter.io domain search — email pattern + department breakdown + headcount
    (async () => {
      if (!HUNTER_KEY || !companyDomain || hunterQuotaSkipped) return null;
      // NOTE: never log this URL — it contains the api_key
      const params = new URLSearchParams({ domain: companyDomain, api_key: HUNTER_KEY, limit: "10" });
      const r = await fetch(`https://api.hunter.io/v2/domain-search?${params}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return null;
      const j: any = await r.json();
      const d = j?.data ?? {};
      return {
        organization: d.organization ?? null,
        pattern: d.pattern ?? null,
        total: d.meta?.total ?? d.total ?? null,
        department: d.department ?? null,
        emails: ((d.emails ?? []) as any[]).slice(0, 5).map((e: any) => ({
          firstName: e.first_name,
          lastName: e.last_name,
          position: e.position,
          email: e.value,
          confidence: e.confidence,
          linkedinUrl: e.linkedin ?? null,
        })),
      };
    })(),

    // 3. Hunter.io email verifier — is the contact's email deliverable?
    (async () => {
      if (!HUNTER_KEY || !contact.email || hunterQuotaSkipped) return null;
      const params = new URLSearchParams({ email: contact.email, api_key: HUNTER_KEY });
      const r = await fetch(`https://api.hunter.io/v2/email-verifier?${params}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return null;
      const j: any = await r.json();
      const d = j?.data ?? {};
      return {
        result: d.result ?? null,
        score: d.score ?? null,
        mxRecords: d.mx_records ?? null,
        smtpCheck: d.smtp_check ?? null,
        acceptAll: d.accept_all ?? null,
        disposable: d.disposable ?? null,
        webmail: d.webmail ?? null,
      };
    })(),

    // ── APOLLO STUB ─────────────────────────────────────────────────────────
    // When APOLLO_API_KEY is set, add two parallel calls here:
    //   • POST https://api.apollo.io/v1/people/match  { email, first_name, last_name, organization_name }
    //     → verified title, seniority, employment history, LinkedIn URL
    //   • POST https://api.apollo.io/v1/organizations/enrich  { domain }
    //     → headcount, funding stage, tech stack, revenue range, industry tags
    // Feed results into the AI prompt block below and into the response hunterData.
    // ───────────────────────────────────────────────────────────────────────
  ]);

  const websiteText = websiteResult.status === "fulfilled" ? websiteResult.value : "";
  const hunterDomain = hunterDomainResult.status === "fulfilled" ? hunterDomainResult.value : null;
  const hunterVerify = hunterVerifyResult.status === "fulfilled" ? hunterVerifyResult.value : null;

  // ── Charge credits for successful Hunter calls ────────────────────────────
  // Count only calls that actually returned data (null == API key missing,
  // quota-skipped, or upstream error — none of those cost a credit).
  if (!hunterQuotaSkipped && hunterCallCount > 0) {
    const creditsToCharge = [hunterDomain, hunterVerify].filter(v => v !== null).length;
    if (creditsToCharge > 0) {
      try {
        const snap = await chargeCredits(briefOwner, creditsToCharge);
        hunterCreditsRemaining = snap.unlimited ? -1 : snap.remaining;
      } catch (e) {
        // Quota exhausted by a concurrent request — non-fatal; data already fetched.
        if (e instanceof QuotaExceededError) {
          hunterCreditsRemaining = 0;
        } else {
          console.error("[CRM] brief: chargeCredits failed:", e);
        }
      }
    }
  }

  // ── Hunter intelligence summary for AI prompt ─────────────────────────────
  let hunterContext = "";
  if (hunterDomain) {
    const depts = hunterDomain.department
      ? Object.entries(hunterDomain.department as Record<string, number>)
          .filter(([, v]) => v > 0)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 6)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")
      : "unknown";
    hunterContext += `\nHunter.io Domain Intelligence (${companyDomain}):`;
    if (hunterDomain.organization) hunterContext += `\n  Organization: ${hunterDomain.organization}`;
    if (hunterDomain.pattern)      hunterContext += `\n  Email pattern: ${hunterDomain.pattern}`;
    if (hunterDomain.total != null) hunterContext += `\n  Employees found: ${hunterDomain.total}`;
    if (depts !== "unknown")        hunterContext += `\n  Departments: ${depts}`;
  }
  if (hunterVerify) {
    hunterContext += `\nEmail Verification (${contact.email}):`;
    if (hunterVerify.result) hunterContext += ` ${hunterVerify.result}`;
    if (hunterVerify.score != null) hunterContext += ` (confidence ${hunterVerify.score}%)`;
  }

  // ── Build AI prompt ───────────────────────────────────────────────────────
  const systemPrompt = `You are a senior enterprise intelligence analyst preparing a pre-meeting brief for a Guardian Posse AI Governance sales executive. Guardian Posse sells: cryptographic AI decision provenance, CMMC L2 compliance evidence, FedRAMP/NERC CIP/NIST AI RMF alignment, and pre-meeting intelligence tools.

Respond ONLY with a valid JSON object matching this exact schema:
{
  "executiveSummary": "string (2-3 sentences: who they are, why they matter now)",
  "companyOverview": "string (4-6 sentences: what the company does, size, sector, key markets)",
  "brandThemes": ["string", ...], // 4-6 themes that define their brand/values
  "regulatoryExposure": ["string", ...], // 3-5 specific regulations they face (CMMC, NERC, NRC, FISMA, etc.)
  "buyingTriggers": [
    { "trigger": "string", "urgency": "Critical|High|Medium", "rationale": "string" }
  ], // 3-4 most likely GP buying triggers
  "painPoints": ["string", ...], // 3-5 pain points GP solves for them
  "talkingPoints": [
    { "point": "string", "evidence": "string" }
  ], // 3-4 opening talking points with supporting GP evidence
  "gpFitScore": number, // 0-100 integer: how strong is the GP fit
  "gpFitRationale": "string", // 2-3 sentences explaining the score
  "openingQuestion": "string" // single powerful discovery question to open the meeting
}`;

  const userContent = `Contact: ${contact.firstName} ${contact.lastName}
Title: ${contact.title ?? "unknown"}
Company: ${contact.company ?? "unknown"}
Email: ${contact.email ?? "unknown"}
CRM Stage: ${contact.stage}
CMMC Posture: ${contact.cmmcPosture ?? "none"}
Notes: ${contact.notes ?? "none"}
Tags: ${(contact.tags as string[])?.join(", ") || "none"}
${hunterContext}
${websiteText ? `\nCompany website content (truncated):\n${websiteText}` : ""}

Generate the pre-meeting intelligence brief for this contact.`;

  let brief: object;
  try {
    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const openaiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
    const aiRes = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model: "gpt-5.4-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        temperature: 0.4,
        max_tokens: 1200,
      })),
      signal: AbortSignal.timeout(30_000),
    });
    const aiJson = (await aiRes.json()) as { choices?: { message?: { content?: string } }[] };
    brief = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}");
  } catch (err) {
    console.error("[CRM] brief AI error:", err);
    return res.status(502).json({ error: "AI generation failed" });
  }

  // Mint CRMPL-CR — CRM Privacy Leak Prevention Receipt
  const timestamp = new Date().toISOString();
  const crmplPayload = { contactId: id, companyDomain, fieldsAccessed, aiModel: "gpt-5.4-mini", timestamp };
  const { hash } = await mintCrtaReceipt("brief.generated", crmplPayload);
  const crmplReceipt = {
    tag: "CRMPL-CR",
    receiptHash: hash,
    contactId: id,
    companyDomain,
    fieldsAccessed,
    aiModel: "gpt-5.4-mini",
    generatedAt: timestamp,
    govCoSig: `GOV^RND|GP-#1245|${hash.slice(8, 24)}|data-privacy-attested`,
    description: "CRM Privacy Leak Prevention Receipt — records exactly which contact fields were accessed and which AI model processed them. No raw contact data leaves this receipt boundary.",
  };

  await appendAuditLog("brief.generated", "contact", id, {
    companyDomain,
    gpFitScore: (brief as Record<string, unknown>).gpFitScore,
    hunterSkipped: hunterQuotaSkipped,
    hunterCreditsRemaining: hunterCreditsRemaining ?? undefined,
  }, getUserEmail(req) ?? "unknown");

  // ── Hunter.io enrichment payload ─────────────────────────────────────────
  const hunterData = HUNTER_KEY
    ? {
        domain: hunterDomain ?? null,
        verify: hunterVerify ?? null,
        skipped: hunterQuotaSkipped,
        ...(hunterQuotaSkipped ? { reason: "hunter_credits_exhausted" } : {}),
        ...(hunterCreditsRemaining !== null ? { creditsRemaining: hunterCreditsRemaining } : {}),
      }
    : { skipped: true, reason: "HUNTER_API_KEY not configured" };

  res.json({ ok: true, contact: { id, firstName: contact.firstName, lastName: contact.lastName, company: contact.company, title: contact.title, stage: contact.stage }, brief, hunterData, crmplReceipt });
});

// ── Meeting Minutes Generator ─────────────────────────────────────────────────

/** Check whether minutes already exist for a given meeting */
crmRouter.get("/meetings/:id/minutes-status", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [row] = await db.select().from(crmMeetings).where(eq(crmMeetings.id, id));
    if (!row) return res.status(404).json({ error: "Meeting not found" });

    const prefix = `GP-MIN-MTG${id}-%`;
    const existing = await db
      .select({ id: crmCommunications.id, referenceNumber: crmCommunications.referenceNumber, subject: crmCommunications.subject, body: crmCommunications.body })
      .from(crmCommunications)
      .where(
        and(
          eq(crmCommunications.commType, "meeting_minutes"),
          sql`${crmCommunications.referenceNumber} LIKE ${prefix}`
        )
      )
      .orderBy(desc(crmCommunications.id))
      .limit(1);

    if (existing.length > 0) {
      return res.json({ exists: true, comm: existing[0] });
    }
    return res.json({ exists: false });
  } catch (err) {
    console.error("[CRM] minutes-status error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/** AI-generated formal meeting minutes — saved to crm_communications as meeting_minutes */
crmRouter.post("/meetings/:id/generate-minutes", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const force = req.query.force === "true";

    const [row] = await db.select().from(crmMeetings).where(eq(crmMeetings.id, id));
    if (!row) return res.status(404).json({ error: "Meeting not found" });

    // Load linked contact and work order for context
    const [contact, workOrder] = await Promise.all([
      row.contactId
        ? db.select().from(crmContacts).where(eq(crmContacts.id, row.contactId)).then(r => r[0])
        : null,
      row.workOrderId
        ? db.select().from(crmWorkOrders).where(eq(crmWorkOrders.id, row.workOrderId)).then(r => r[0])
        : null,
    ]);

    // Require a work order so there is somewhere to attach the communication
    if (!row.workOrderId || !workOrder) {
      return res.status(400).json({
        error: "Meeting must be linked to a Work Order before generating minutes. Update the meeting record first.",
      });
    }

    // Guard against duplicates unless the caller explicitly passes ?force=true
    const prefix = `GP-MIN-MTG${id}-%`;
    const existingComms = await db
      .select({ id: crmCommunications.id, referenceNumber: crmCommunications.referenceNumber, subject: crmCommunications.subject })
      .from(crmCommunications)
      .where(
        and(
          eq(crmCommunications.commType, "meeting_minutes"),
          sql`${crmCommunications.referenceNumber} LIKE ${prefix}`
        )
      )
      .orderBy(desc(crmCommunications.id))
      .limit(1);

    if (existingComms.length > 0 && !force) {
      return res.status(409).json({
        error: "Minutes already exist for this meeting. Pass ?force=true to regenerate.",
        existing: existingComms[0],
      });
    }

    const systemPrompt = `You are the official Minutes Secretary and HR/CM Documentation Officer for Guardian Posse.
Your task is to produce formal, post-meeting Minutes in the style of an official HR or configuration-management record.

Requirements:
- Tone: Formal, professional, precise. Minutes are a legal record — no casual language.
- Every section must be present even if the source data is sparse; mark absent data as "Not recorded".
- Structure the document with clearly labelled sections: Meeting Details, Attendees, Agenda Items Covered, Decisions Made, Action Items Assigned, Next Meeting / Follow-Up, and a Record-Keeping Notice.
- Use past tense throughout — the meeting has already occurred.
- Action items must be formatted as numbered lines: "1. [Owner] — [Action] — Due: [date or TBD]"

Respond ONLY with valid JSON matching this exact schema:
{
  "documentType": "string",
  "subject": "string (formal subject line, e.g. 'Meeting Minutes — Discovery Call — 2026-07-31')",
  "body": "string (full formal minutes body — all sections, \\n\\n between sections)",
  "distributionNote": "string",
  "recordKeepingNote": "string"
}`;

    const heldAt = new Date(row.heldAt).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const transcriptExcerpt = row.transcriptText ? row.transcriptText.slice(0, 2000) : null;

    const userContent = `MEETING RECORD:
- Title: ${row.title}
- Type: ${row.meetingType}
- Date/Time: ${heldAt}
- Duration: ${row.durationMinutes ? `${row.durationMinutes} minutes` : "Not recorded"}
- Location: ${row.location ?? "Not recorded"}
- Attendees: ${row.attendees ?? "Not recorded"}
- Contact: ${contact ? `${contact.firstName} ${contact.lastName}${contact.title ? `, ${contact.title}` : ""}${contact.company ? `, ${contact.company}` : ""}` : "Not linked"}
- Work Order: ${workOrder ? `WO-${workOrder.id} — ${workOrder.title}` : "Not linked"}
- Follow-Up Required: ${row.followUpRequired ? "Yes" : "No"}

MEETING NOTES:
${row.notes ?? "No notes recorded."}

OUTCOME & NEXT STEPS (as entered):
${row.outcome ?? "No outcome recorded."}
${transcriptExcerpt ? `\nTRANSCRIPT EXCERPT (first 2000 chars):\n${transcriptExcerpt}` : ""}

Produce formal Meeting Minutes from the above record.`;

    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
    const aiRes = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model: "gpt-5.4-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userContent },
        ],
        temperature: 0.2,
        max_tokens: 1500,
      })),
      signal: AbortSignal.timeout(30_000),
    });

    const aiJson = (await aiRes.json()) as { choices?: { message?: { content?: string } }[] };
    const doc = JSON.parse(aiJson.choices?.[0]?.message?.content ?? "{}") as {
      documentType?: string; subject?: string; body?: string;
      distributionNote?: string; recordKeepingNote?: string;
    };

    if (!doc.body) return res.status(502).json({ error: "AI generation failed — no body returned" });

    const fullBody = [
      doc.body,
      "\n---\n",
      `Distribution: ${doc.distributionNote ?? "Contact Representative, Guardian Posse Account Lead, CM Record"}`,
      `Record: ${doc.recordKeepingNote ?? "These minutes are permanently logged in the Guardian Posse CRM audit chain."}`,
    ].join("\n");

    const refNum = `GP-MIN-MTG${id}-${Date.now().toString(36).toUpperCase()}`;
    const { hash } = await mintCrtaReceipt("meeting_minutes.generated", { meetingId: id, workOrderId: row.workOrderId });

    const saved = await db.transaction(async tx => {
      if (force && existingComms.length > 0) {
        await tx
          .update(crmCommunications)
          .set({ commType: "meeting_minutes_archived" })
          .where(
            and(
              eq(crmCommunications.commType, "meeting_minutes"),
              sql`${crmCommunications.referenceNumber} LIKE ${prefix}`,
            ),
          );
      }
      const [created] = await tx.insert(crmCommunications).values({
        workOrderId: row.workOrderId!,
        contactId: row.contactId ?? null,
        commType: "meeting_minutes",
        direction: "outbound",
        subject: doc.subject ?? `Meeting Minutes — ${row.title} — ${heldAt}`,
        body: fullBody,
        documentType: doc.documentType ?? "Formal Meeting Minutes",
        generatedBy: "ai",
        sentTo: contact
          ? `${contact.firstName} ${contact.lastName}` + (contact.email ? ` <${contact.email}>` : "")
          : null,
        sentBy: "Guardian Posse CM Office",
        effectiveDate: new Date(row.heldAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
        referenceNumber: refNum,
        crtaReceiptHash: hash,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "meeting_minutes.generated",
        "communication",
        created.id,
        { meetingId: id, workOrderId: row.workOrderId, subject: created.subject },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });

    res.status(201).json({ ...saved, _generated: true });
  } catch (err) {
    console.error("[CRM] generate-minutes error:", err);
    res.status(502).json({ error: "Failed to generate meeting minutes" });
  }
});

// ── GP Compliance Scans per Contact ──────────────────────────────────────────

/** List all compliance scans for a contact (stored as activities with type="compliance-scan") */
crmRouter.get("/contacts/:id/compliance-scans", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid contact id" });

    const scans = await db
      .select()
      .from(crmActivities)
      .where(and(eq(crmActivities.contactId, id), eq(crmActivities.type, "compliance-scan")))
      .orderBy(desc(crmActivities.createdAt));

    res.json(scans);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** Run a GP compliance scan for a contact and store result as a CRM activity */
crmRouter.post("/contacts/:id/compliance-scan", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid contact id" });

    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, id));
    if (!contact) return res.status(404).json({ error: "Contact not found" });

    const { requestedBy, focusAreas } = req.body;
    const focus = focusAreas ?? ["data-protection", "access-control", "audit-logging", "encryption", "nrc-regulatory"];

    const prompt = `You are a CMMC / NIST 800-171 compliance expert from GPCybersecurity.com.
Perform a compliance gap assessment for this prospective client contact.

CONTACT: ${contact.firstName} ${contact.lastName}
COMPANY: ${contact.company ?? "Unknown"}
TITLE: ${contact.title ?? "Unknown"}
CMMC POSTURE: ${contact.cmmcPosture ?? "none"}
STAGE: ${contact.stage}
FOCUS AREAS: ${focus.join(", ")}
TAGS: ${Array.isArray(contact.tags) ? (contact.tags as string[]).join(", ") : ""}

Assess likely compliance gaps for this company against:
- CMMC 2.0 Level 1 & Level 2 (110 practices)
- NIST SP 800-171 Rev 2
- GP-CYBER-001 through GP-CYBER-010 standards

Return ONLY valid JSON:
{
  "findings": [
    {
      "standardId": "CMMC-AC.L1-3.1.1",
      "standardName": "Authorized Access Control",
      "status": "pass|warn|fail",
      "severity": "critical|high|medium|low|info",
      "finding": "What was likely found for this company profile",
      "recommendation": "Specific remediation step",
      "whyItMatters": "Risk or consequence"
    }
  ],
  "riskScore": 0-100,
  "passCount": 0,
  "failCount": 0,
  "warnCount": 0,
  "overallPosture": "critical|high|medium|low",
  "summary": "2-3 sentence executive summary of compliance posture for this contact's company"
}`;

    let findings: any[] = [];
    let summary = "";
    let riskScore = 50;
    let overallPosture = "medium";

    try {
      const endpoint = resolveOpenAICompatEndpoint();
      const requestUrl = `${endpoint.baseUrl}/chat/completions`;
      const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
      const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 40_000;
      const bodyObj = normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
        model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
        temperature: 0.2,
        max_tokens: 2500,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }, endpoint));

      let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(bodyObj) }, timeoutMs);

      if (!aiRes.ok && endpoint.isLocal && bodyObj.response_format) {
        const firstErr = await aiRes.text();
        if (aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr)) {
          aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(bodyObj)) }, timeoutMs);
        }
      }

      if (aiRes.ok) {
        const aiJson = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
        const parsed = extractJsonObject(aiJson.choices?.[0]?.message?.content ?? "{}") as any;
        findings = parsed.findings ?? [];
        riskScore = parsed.riskScore ?? 50;
        summary = parsed.summary ?? "";
        overallPosture = parsed.overallPosture ?? "medium";
      }
    } catch (aiErr: any) {
      console.warn("[CRM] compliance-scan AI error:", aiErr?.message);
      summary = `Scan attempted but AI assessment unavailable: ${aiErr?.message ?? "unknown error"}`;
    }

    const scanPayload = {
      source: "gpcybersecurity",
      riskScore,
      overallPosture,
      findings,
      passCount: findings.filter((f: any) => f.status === "pass").length,
      failCount: findings.filter((f: any) => f.status === "fail").length,
      warnCount: findings.filter((f: any) => f.status === "warn").length,
      requestedBy: requestedBy ?? "platform",
      focusAreas: focus,
      scannedAt: new Date().toISOString(),
    };

    const { hash, govCoSig } = await mintCrtaReceipt("compliance-scan.completed", {
      contactId: id,
      company: contact.company,
      riskScore,
    });

    const activity = await db.transaction(async tx => {
      const [created] = await tx.insert(crmActivities).values({
        contactId: id,
        type:     "compliance-scan",
        subject:  `GP Compliance Scan — ${contact.company ?? contact.firstName + " " + contact.lastName}`,
        body:     JSON.stringify(scanPayload),
        outcome:  `Risk Score: ${riskScore} · Posture: ${overallPosture.toUpperCase()} · ${scanPayload.passCount}P/${scanPayload.failCount}F/${scanPayload.warnCount}W`,
        crtaReceiptHash: hash,
        govRndCoSig:     govCoSig,
      }).returning();
      await appendAuditLogInTransaction(
        tx,
        "compliance-scan.completed",
        "activity",
        created.id,
        { contactId: id, company: contact.company, riskScore, overallPosture },
        getUserEmail(req) ?? "unknown",
      );
      return created;
    });

    res.json({ ok: true, activity, scan: scanPayload, summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── Audit Trail ───────────────────────────────────────────────────────────────

crmRouter.get("/audit-trail", async (req, res) => {
  try {
    const requestedLimit = req.query.limit ? Number.parseInt(req.query.limit as string, 10) : 50;
    const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 500)) : 50;
    const entries = await db
      .select()
      .from(crmAuditLog)
      .orderBy(desc(crmAuditLog.chainPosition), desc(crmAuditLog.id))
      .limit(limit);
    res.setHeader("X-CRM-Audit-Cryptographic-State", "unkeyed-sha256");
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.get("/audit-trail/verify", async (_req, res) => {
  try {
    const verificationLimit = 50_000;
    const entries = await db
      .select()
      .from(crmAuditLog)
      .orderBy(crmAuditLog.id)
      .limit(verificationLimit);
    const verification = verifyCrmAuditChain(entries, entries.length === verificationLimit);
    res.json({
      ...verification,
      cryptographicState: "unkeyed-sha256",
      note: "Legacy SHA-256 records are unkeyed and cannot be authenticated; original payload serialization cannot be safely reconstructed from JSONB.",
    });
  } catch (err) {
    console.error("[CRM] GET /audit-trail/verify error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
