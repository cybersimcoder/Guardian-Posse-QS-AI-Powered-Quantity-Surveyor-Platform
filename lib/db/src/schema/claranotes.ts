import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";

export const cnCases = pgTable("cn_cases", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const cnOutputs = pgTable("cn_outputs", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id")
    .notNull()
    .references(() => cnCases.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  type: text("type").notNull(), // clinical_note | prior_auth | appeal | summary
  status: text("status").notNull().default("draft"), // draft | approved | exported
  content: text("content").notNull(),
  aiModel: text("ai_model"),
  approvedAt: timestamp("approved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const cnAuditLog = pgTable("cn_audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  caseId: integer("case_id"),
  outputId: integer("output_id"),
  action: text("action").notNull(),
  metadata: text("metadata"), // JSON string
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const cnUsage = pgTable("cn_usage", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  periodMonth: text("period_month").notNull(), // YYYY-MM
  aiRequestsUsed: integer("ai_requests_used").notNull().default(0),
  tier: text("tier").notNull().default("free"), // free | pro
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
