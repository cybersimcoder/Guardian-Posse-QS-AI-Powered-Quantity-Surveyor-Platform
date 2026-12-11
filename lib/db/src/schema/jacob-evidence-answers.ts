import { pgTable, serial, text, timestamp, index } from "drizzle-orm/pg-core";

export const jacobEvidenceAnswersTable = pgTable(
  "jacob_evidence_answers",
  {
    id: serial("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    track: text("track").notNull(),
    topicId: text("topic_id").notNull(),
    questionFingerprint: text("question_fingerprint").notNull(),
    sourceIds: text("source_ids").array().notNull(),
    reviewStatus: text("review_status").notNull().default("needs_human_review"),
    providerMode: text("provider_mode").notNull().default("hosted"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("jacob_evidence_answers_owner_idx").on(table.ownerEmail, table.id),
  ],
);

export type JacobEvidenceAnswerRow = typeof jacobEvidenceAnswersTable.$inferSelect;
