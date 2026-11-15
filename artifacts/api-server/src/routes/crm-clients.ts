import { Router } from "express";
import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  db,
  pool,
  crmActivities,
  crmCommunications,
  crmContacts,
  crmDeals,
  crmInvoices,
  crmMeetings,
} from "@workspace/db";
import { getUserEmail } from "../middleware/security.js";
import { appendCrmAuditLogInTransaction } from "../services/crmAuditLog.js";

export const crmClientsRouter = Router();

const invoiceTableReady = CLOUD_PILOT_BUILD || (process.env.NODE_ENV === "test" && process.env.EPHEMERAL_DATABASE_TESTS !== "1")
  ? Promise.resolve()
  : pool.query(`
  CREATE TABLE IF NOT EXISTS crm_invoices (
    id SERIAL PRIMARY KEY,
    contact_id INTEGER NOT NULL REFERENCES crm_contacts(id),
    deal_id INTEGER REFERENCES crm_deals(id),
    invoice_number TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'draft',
    issued_at TIMESTAMP NOT NULL DEFAULT NOW(),
    due_at TIMESTAMP,
    paid_at TIMESTAMP,
    notes TEXT,
    crta_receipt_hash TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS crm_invoices_contact_idx ON crm_invoices(contact_id);
  CREATE INDEX IF NOT EXISTS crm_invoices_status_idx ON crm_invoices(status);
`);

// Attach a rejection handler immediately: the route still awaits the original
// promise and fails explicitly, but missing CRM tables must not crash telemetry.
void invoiceTableReady.catch((error: { code?: string }) => {
  console.error("[crm-clients] invoice schema unavailable", {
    code: error.code ?? "schema_initialization_failed",
  });
});

const INVOICE_STATUSES = ["draft", "sent", "partially_paid", "paid", "overdue", "void"] as const;

function receipt(action: string, payload: object): string {
  return `sha256:${createHash("sha256")
    .update(JSON.stringify({ action, payload, timestamp: new Date().toISOString(), issuer: "GP-CRM-CLIENTS-v1" }))
    .digest("hex")}`;
}

function summary(
  deals: Array<{ value: number | null }>,
  invoices: Array<{ amount: number | null; paidAmount: number | null; status: string }>,
  interactionDates: Date[],
) {
  const activeInvoices = invoices.filter(invoice => invoice.status !== "void");
  const contractedValue = deals.reduce((sum, deal) => sum + Number(deal.value ?? 0), 0);
  const invoicedValue = activeInvoices.reduce((sum, invoice) => sum + Number(invoice.amount ?? 0), 0);
  const paidValue = activeInvoices.reduce(
    (sum, invoice) => sum + Math.min(Number(invoice.amount ?? 0), Math.max(0, Number(invoice.paidAmount ?? 0))),
    0,
  );
  return {
    contractedValue,
    invoicedValue,
    paidValue,
    outstandingValue: Math.max(0, invoicedValue - paidValue),
    overdueInvoices: activeInvoices.filter(invoice => invoice.status === "overdue").length,
    interactionCount: interactionDates.length,
    lastInteractionAt: interactionDates.length
      ? new Date(Math.max(...interactionDates.map(date => date.getTime())))
      : null,
  };
}

function contactIdPredicate(column: unknown, ids: number[]) {
  return sql`${column} = ANY(ARRAY[${sql.join(ids.map(id => sql`${id}`), sql`, `)}]::int[])`;
}

crmClientsRouter.get("/clients", async (_req, res) => {
  try {
    await invoiceTableReady;
    const contacts = await db.select().from(crmContacts)
      .where(eq(crmContacts.stage, "closed_won"))
      .orderBy(desc(crmContacts.updatedAt));
    if (contacts.length === 0) {
      return res.json({
        summary: {
          clientCount: 0,
          contractedValue: 0,
          invoicedValue: 0,
          paidValue: 0,
          outstandingValue: 0,
          overdueInvoices: 0,
          interactionCount: 0,
        },
        clients: [],
      });
    }

    const ids = contacts.map(contact => contact.id);
    const [deals, activities, meetings, communications, invoices] = await Promise.all([
      db.select().from(crmDeals).where(contactIdPredicate(crmDeals.contactId, ids)),
      db.select().from(crmActivities).where(contactIdPredicate(crmActivities.contactId, ids)),
      db.select().from(crmMeetings).where(contactIdPredicate(crmMeetings.contactId, ids)),
      db.select().from(crmCommunications).where(contactIdPredicate(crmCommunications.contactId, ids)),
      db.select().from(crmInvoices).where(contactIdPredicate(crmInvoices.contactId, ids)),
    ]);

    const clients = contacts.map(contact => {
      const contactDeals = deals.filter(deal => deal.contactId === contact.id);
      const contactActivities = activities.filter(item => item.contactId === contact.id);
      const contactMeetings = meetings.filter(item => item.contactId === contact.id);
      const contactCommunications = communications.filter(item => item.contactId === contact.id);
      const contactInvoices = invoices.filter(item => item.contactId === contact.id);
      const dates = [
        ...contactActivities.map(item => item.createdAt),
        ...contactMeetings.map(item => item.heldAt),
        ...contactCommunications.map(item => item.createdAt),
      ];
      return {
        id: contact.id,
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        phone: contact.phone,
        company: contact.company,
        title: contact.title,
        stage: contact.stage,
        cmmcPosture: contact.cmmcPosture,
        omegaScore: contact.omegaScore,
        crtaReceiptHash: contact.crtaReceiptHash,
        dealCount: contactDeals.length,
        invoiceCount: contactInvoices.filter(item => item.status !== "void").length,
        ...summary(contactDeals, contactInvoices, dates),
      };
    });

    const totals = clients.reduce((total, client) => ({
      contractedValue: total.contractedValue + client.contractedValue,
      invoicedValue: total.invoicedValue + client.invoicedValue,
      paidValue: total.paidValue + client.paidValue,
      outstandingValue: total.outstandingValue + client.outstandingValue,
      overdueInvoices: total.overdueInvoices + client.overdueInvoices,
      interactionCount: total.interactionCount + client.interactionCount,
    }), {
      contractedValue: 0,
      invoicedValue: 0,
      paidValue: 0,
      outstandingValue: 0,
      overdueInvoices: 0,
      interactionCount: 0,
    });

    return res.json({ summary: { clientCount: clients.length, ...totals }, clients });
  } catch (error) {
    console.error("[CRM clients] list failed:", error);
    return res.status(500).json({ error: "Could not load the client portfolio" });
  }
});

crmClientsRouter.get("/clients/:id", async (req, res) => {
  try {
    await invoiceTableReady;
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid client id" });
    const [contact] = await db.select().from(crmContacts)
      .where(and(eq(crmContacts.id, id), eq(crmContacts.stage, "closed_won")));
    if (!contact) return res.status(404).json({ error: "Closed-won client not found" });

    const [deals, activities, meetings, communications, invoices] = await Promise.all([
      db.select().from(crmDeals).where(eq(crmDeals.contactId, id)).orderBy(desc(crmDeals.updatedAt)),
      db.select().from(crmActivities).where(eq(crmActivities.contactId, id)).orderBy(desc(crmActivities.createdAt)),
      db.select().from(crmMeetings).where(eq(crmMeetings.contactId, id)).orderBy(desc(crmMeetings.heldAt)),
      db.select().from(crmCommunications).where(eq(crmCommunications.contactId, id)).orderBy(desc(crmCommunications.createdAt)),
      db.select().from(crmInvoices).where(eq(crmInvoices.contactId, id)).orderBy(desc(crmInvoices.issuedAt)),
    ]);
    const dates = [
      ...activities.map(item => item.createdAt),
      ...meetings.map(item => item.heldAt),
      ...communications.map(item => item.createdAt),
    ];
    return res.json({
      contact: { ...contact, tags: (contact.tags as string[]) ?? [] },
      deals,
      activities,
      meetings,
      communications,
      invoices,
      summary: summary(deals, invoices, dates),
    });
  } catch (error) {
    console.error("[CRM clients] detail failed:", error);
    return res.status(500).json({ error: "Could not load the client breakdown" });
  }
});

crmClientsRouter.post("/invoices", async (req, res) => {
  try {
    await invoiceTableReady;
    const { contactId, dealId, invoiceNumber, description, amount, dueAt, notes } = req.body ?? {};
    const parsedContactId = Number(contactId);
    const parsedAmount = Number(amount);
    if (!Number.isInteger(parsedContactId) || typeof description !== "string" || !description.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ error: "contactId, description, and a non-negative amount are required" });
    }
    const [contact] = await db.select({ id: crmContacts.id }).from(crmContacts)
      .where(and(eq(crmContacts.id, parsedContactId), eq(crmContacts.stage, "closed_won")));
    if (!contact) return res.status(404).json({ error: "Invoices can only be recorded for a closed-won client" });

    const parsedDealId = dealId === undefined || dealId === null || dealId === "" ? null : Number(dealId);
    if (parsedDealId !== null) {
      if (!Number.isInteger(parsedDealId)) return res.status(400).json({ error: "Invalid deal id" });
      const [deal] = await db.select({ id: crmDeals.id }).from(crmDeals)
        .where(and(eq(crmDeals.id, parsedDealId), eq(crmDeals.contactId, parsedContactId)));
      if (!deal) return res.status(400).json({ error: "The deal must belong to the selected client" });
    }

    const number = typeof invoiceNumber === "string" && invoiceNumber.trim()
      ? invoiceNumber.trim().slice(0, 80)
      : `GP-INV-${Date.now().toString(36).toUpperCase()}`;
    const hash = receipt("invoice.created", {
      contactId: parsedContactId,
      dealId: parsedDealId,
      invoiceNumber: number,
      amount: parsedAmount,
    });
    const actor = getUserEmail(req) ?? "unknown";
    const invoice = await db.transaction(async tx => {
      const [created] = await tx.insert(crmInvoices).values({
        contactId: parsedContactId,
        dealId: parsedDealId,
        invoiceNumber: number,
        description: description.trim().slice(0, 500),
        amount: parsedAmount,
        paidAmount: 0,
        currency: "USD",
        status: "draft",
        dueAt: dueAt ? new Date(dueAt) : null,
        notes: typeof notes === "string" && notes.trim() ? notes.trim().slice(0, 2000) : null,
        crtaReceiptHash: hash,
      }).returning();
      await appendCrmAuditLogInTransaction(
        tx,
        "invoice.created",
        "invoice",
        created.id,
        { contactId: parsedContactId, invoiceNumber: number, amount: parsedAmount },
        actor,
      );
      return created;
    });
    return res.status(201).json(invoice);
  } catch (error) {
    console.error("[CRM clients] invoice create failed:", error);
    return res.status(500).json({ error: "Could not record the invoice" });
  }
});

crmClientsRouter.patch("/invoices/:id", async (req, res) => {
  try {
    await invoiceTableReady;
    const id = Number.parseInt(req.params.id, 10);
    const status = req.body?.status as typeof INVOICE_STATUSES[number] | undefined;
    if (!Number.isInteger(id) || !status || !INVOICE_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Valid invoice id and status are required" });
    }
    const [existing] = await db.select().from(crmInvoices).where(eq(crmInvoices.id, id));
    if (!existing) return res.status(404).json({ error: "Invoice not found" });
    const paidAmount = req.body?.paidAmount === undefined ? Number(existing.paidAmount) : Number(req.body.paidAmount);
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > Number(existing.amount)) {
      return res.status(400).json({ error: "paidAmount must be between 0 and the invoice amount" });
    }
    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(crmInvoices).set({
        status,
        paidAmount,
        dueAt: req.body?.dueAt === undefined ? existing.dueAt : req.body.dueAt ? new Date(req.body.dueAt) : null,
        paidAt: status === "paid" ? new Date() : null,
        notes: req.body?.notes === undefined ? existing.notes : String(req.body.notes).slice(0, 2000),
        crtaReceiptHash: receipt("invoice.updated", { id, status, paidAmount }),
        updatedAt: new Date(),
      }).where(eq(crmInvoices.id, id)).returning();
      if (row) {
        await appendCrmAuditLogInTransaction(
          tx,
          "invoice.updated",
          "invoice",
          id,
          { status, paidAmount },
          getUserEmail(req) ?? "unknown",
        );
      }
      return row;
    });
    return res.json(updated);
  } catch (error) {
    console.error("[CRM clients] invoice update failed:", error);
    return res.status(500).json({ error: "Could not update the invoice" });
  }
});