import { pgTable, serial, text, integer, real, timestamp, jsonb } from "drizzle-orm/pg-core";

export const crmContacts = pgTable("crm_contacts", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  email: text("email"),
  phone: text("phone"),
  company: text("company"),
  title: text("title"),
  stage: text("stage").notNull().default("prospect"),
  omegaScore: real("omega_score").notNull().default(0.5),
  cmmcPosture: text("cmmc_posture").default("none"),
  tags: jsonb("tags").notNull().default([]),
  notes: text("notes"),
  crtaReceiptHash: text("crta_receipt_hash"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const crmDeals = pgTable("crm_deals", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  contactId: integer("contact_id").notNull().references(() => crmContacts.id),
  value: real("value").notNull().default(0),
  stage: text("stage").notNull().default("prospect"),
  omegaScore: real("omega_score").notNull().default(0.5),
  probability: real("probability").notNull().default(0.5),
  cmmcRequired: text("cmmc_required").default("none"),
  closeDate: text("close_date"),
  description: text("description"),
  crtaReceiptHash: text("crta_receipt_hash"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const crmActivities = pgTable("crm_activities", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id").references(() => crmContacts.id),
  dealId: integer("deal_id").references(() => crmDeals.id),
  type: text("type").notNull(),
  subject: text("subject").notNull(),
  body: text("body"),
  outcome: text("outcome"),
  crtaReceiptHash: text("crta_receipt_hash").notNull(),
  govRndCoSig: text("gov_rnd_co_sig").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const crmAuditLog = pgTable("crm_audit_log", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  actorLabel: text("actor_label").notNull().default("Guardian Posse CRM"),
  payload: jsonb("payload"),
  sha256Hash: text("sha256_hash").notNull(),
  prevHash: text("prev_hash"),
  chainPosition: integer("chain_position").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
