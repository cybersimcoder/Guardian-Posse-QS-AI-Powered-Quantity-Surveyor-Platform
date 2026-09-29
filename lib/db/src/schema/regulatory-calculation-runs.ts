import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Immutable, owner-scoped DCGL screening run. Canonical payloads are stored as
 * text so the exact hashed JSON representation survives PostgreSQL JSONB
 * normalization. This is deliberately separate from the legacy RCR chain.
 */
export const regulatoryCalculationRunsTable = pgTable("regulatory_calculation_runs", {
  runId: uuid("run_id").primaryKey(),
  actorEmail: text("actor_email").notNull(),
  idempotencyKey: uuid("idempotency_key").notNull(),
  calculationVersion: text("calculation_version").notNull(),
  status: text("status").notNull(),
  contextCanonical: text("context_canonical").notNull(),
  inputCanonical: text("input_canonical").notNull(),
  outputCanonical: text("output_canonical").notNull(),
  contextHash: text("context_hash").notNull(),
  inputHash: text("input_hash").notNull(),
  outputHash: text("output_hash").notNull(),
  requestHash: text("request_hash").notNull(),
  receiptDigest: text("receipt_digest").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
}, (table) => ({
  ownerIdempotencyUnique: uniqueIndex("regulatory_calculation_runs_owner_idempotency_uq")
    .on(table.actorEmail, table.idempotencyKey),
  ownerCreatedIndex: index("regulatory_calculation_runs_owner_created_idx")
    .on(table.actorEmail, table.createdAt),
}));