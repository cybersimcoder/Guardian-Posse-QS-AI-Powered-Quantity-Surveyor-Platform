import { Router } from "express";
import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { crmContacts, crmDeals, crmActivities, crmAuditLog } from "@workspace/db";
import { eq, and, ilike, or, desc, sql } from "drizzle-orm";

export const crmRouter = Router();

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

async function appendAuditLog(action: string, entityType: string, entityId: number, payload: object): Promise<void> {
  const lastEntry = await db
    .select({ sha256Hash: crmAuditLog.sha256Hash, chainPosition: crmAuditLog.chainPosition })
    .from(crmAuditLog)
    .orderBy(desc(crmAuditLog.chainPosition))
    .limit(1);

  const prevHash = lastEntry[0]?.sha256Hash ?? null;
  const chainPosition = (lastEntry[0]?.chainPosition ?? -1) + 1;
  const data = JSON.stringify({ action, entityType, entityId, payload, prevHash, chainPosition });
  const sha256Hash = `sha256:${sha256(data)}`;

  await db.insert(crmAuditLog).values({
    action,
    entityType,
    entityId,
    actorLabel: "Guardian Posse CRM",
    payload,
    sha256Hash,
    prevHash,
    chainPosition,
  });
}

// ── Contacts ─────────────────────────────────────────────────────────────────

crmRouter.get("/contacts", async (req, res) => {
  try {
    const { stage, search } = req.query as Record<string, string>;
    const conditions: ReturnType<typeof eq>[] = [];
    if (stage) conditions.push(eq(crmContacts.stage, stage));
    if (search) {
      conditions.push(
        or(
          ilike(crmContacts.firstName, `%${search}%`),
          ilike(crmContacts.lastName, `%${search}%`),
          ilike(crmContacts.company, `%${search}%`),
          ilike(crmContacts.email, `%${search}%`)
        ) as ReturnType<typeof eq>
      );
    }
    const rows = conditions.length > 0
      ? await db.select().from(crmContacts).where(and(...conditions)).orderBy(desc(crmContacts.updatedAt))
      : await db.select().from(crmContacts).orderBy(desc(crmContacts.updatedAt));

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
  try {
    const { firstName, lastName, email, phone, company, title, stage, cmmcPosture, tags, notes } = req.body;
    const omegaScore = computeOmegaScore({ stage: stage ?? "prospect", cmmcPosture });
    const { hash } = await mintCrtaReceipt("contact.created", { firstName, lastName, company });

    const [contact] = await db.insert(crmContacts).values({
      firstName,
      lastName,
      email: email ?? null,
      phone: phone ?? null,
      company: company ?? null,
      title: title ?? null,
      stage: stage ?? "prospect",
      omegaScore,
      cmmcPosture: cmmcPosture ?? "none",
      tags: tags ?? [],
      notes: notes ?? null,
      crtaReceiptHash: hash,
    }).returning();

    await appendAuditLog("contact.created", "contact", contact.id, { firstName, lastName });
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
  try {
    const id = parseInt(req.params.id);
    const updates = req.body;
    if (updates.stage || updates.cmmcPosture) {
      const existing = await db.select().from(crmContacts).where(eq(crmContacts.id, id));
      if (!existing[0]) return res.status(404).json({ error: "Not found" });
      updates.omegaScore = computeOmegaScore({
        stage: updates.stage ?? existing[0].stage,
        cmmcPosture: updates.cmmcPosture ?? existing[0].cmmcPosture,
      });
    }
    const { hash } = await mintCrtaReceipt("contact.updated", { id, ...updates });
    updates.crtaReceiptHash = hash;
    updates.updatedAt = new Date();

    const [updated] = await db.update(crmContacts).set(updates).where(eq(crmContacts.id, id)).returning();
    if (!updated) return res.status(404).json({ error: "Contact not found" });
    await appendAuditLog("contact.updated", "contact", id, updates);
    res.json({ ...updated, tags: (updated.tags as string[]) ?? [] });
  } catch (err) {
    console.error("[CRM] PATCH /contacts/:id error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.delete("/contacts/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(crmContacts).where(eq(crmContacts.id, id));
    await appendAuditLog("contact.deleted", "contact", id, {});
    res.status(204).send();
  } catch (err) {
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

crmRouter.post("/deals", async (req, res) => {
  try {
    const { title, contactId, value, stage, probability, cmmcRequired, closeDate, description } = req.body;
    const omegaScore = computeOmegaScore({ stage: stage ?? "prospect" });
    const { hash } = await mintCrtaReceipt("deal.created", { title, contactId, value });

    const [deal] = await db.insert(crmDeals).values({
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

    const contact = await db.select().from(crmContacts).where(eq(crmContacts.id, contactId)).limit(1);
    await appendAuditLog("deal.created", "deal", deal.id, { title, value });
    res.status(201).json({ ...deal, contactName: contact[0] ? `${contact[0].firstName} ${contact[0].lastName}` : null });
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

crmRouter.patch("/deals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const updates = req.body;
    if (updates.stage) {
      updates.omegaScore = computeOmegaScore({ stage: updates.stage });
    }
    const { hash } = await mintCrtaReceipt("deal.updated", { id, ...updates });
    updates.crtaReceiptHash = hash;
    updates.updatedAt = new Date();

    const [updated] = await db.update(crmDeals).set(updates).where(eq(crmDeals.id, id)).returning();
    if (!updated) return res.status(404).json({ error: "Deal not found" });
    const [contact] = await db.select().from(crmContacts).where(eq(crmContacts.id, updated.contactId));
    await appendAuditLog("deal.updated", "deal", id, updates);
    res.json({ ...updated, contactName: contact ? `${contact.firstName} ${contact.lastName}` : null });
  } catch (err) {
    console.error("[CRM] PATCH /deals/:id error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.delete("/deals/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(crmDeals).where(eq(crmDeals.id, id));
    await appendAuditLog("deal.deleted", "deal", id, {});
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Activities ────────────────────────────────────────────────────────────────

crmRouter.get("/activities", async (req, res) => {
  try {
    const { contactId, dealId, limit } = req.query as Record<string, string>;
    const conditions: ReturnType<typeof eq>[] = [];
    if (contactId) conditions.push(eq(crmActivities.contactId, parseInt(contactId)));
    if (dealId) conditions.push(eq(crmActivities.dealId, parseInt(dealId)));

    const query = db.select().from(crmActivities).orderBy(desc(crmActivities.createdAt));
    const rows = conditions.length > 0
      ? await query.where(and(...conditions)).limit(limit ? parseInt(limit) : 50)
      : await query.limit(limit ? parseInt(limit) : 50);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

crmRouter.post("/activities", async (req, res) => {
  try {
    const { contactId, dealId, type, subject, body, outcome } = req.body;
    const { hash, govCoSig } = await mintCrtaReceipt("activity.logged", { contactId, dealId, type, subject });

    const [activity] = await db.insert(crmActivities).values({
      contactId: contactId ?? null,
      dealId: dealId ?? null,
      type,
      subject,
      body: body ?? null,
      outcome: outcome ?? null,
      crtaReceiptHash: hash,
      govRndCoSig: govCoSig,
    }).returning();

    await appendAuditLog("activity.logged", "activity", activity.id, { type, subject });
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

// ── Audit Trail ───────────────────────────────────────────────────────────────

crmRouter.get("/audit-trail", async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
    const entries = await db.select().from(crmAuditLog).orderBy(desc(crmAuditLog.chainPosition)).limit(limit);
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});
