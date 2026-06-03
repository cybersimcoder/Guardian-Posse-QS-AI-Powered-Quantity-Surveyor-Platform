import { pgTable, serial, text, doublePrecision, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Durable ledger of VeriGate attestation receipts.
 *
 * The edge tier produces a content-addressable receipt for every payload; this
 * table is the persistent record the api-server keeps so receipts survive a
 * restart (the in-memory deep-check ring buffer does not) and so the Guardian
 * Posse evidence relay has something durable to push and re-derive against.
 *
 * `relayStatus` tracks the hand-off to gpcybersecurity.com:
 *   pending     — stored, not yet attempted
 *   local-only  — relay not configured (no registered GP session) → no-op
 *   relayed     — accepted by GP's ingest endpoint
 *   failed      — GP reachable but rejected / errored
 */
export const verigateReceiptsTable = pgTable("verigate_receipts", {
  id: serial("id").primaryKey(),
  receiptId: text("receipt_id").notNull().unique(),
  contractVersion: text("contract_version").notNull(),
  inputHash: text("input_hash").notNull(),
  codebookVersion: text("codebook_version").notNull(),
  verdict: text("verdict").notNull(),
  confidence: doublePrecision("confidence").notNull(),
  checksRun: jsonb("checks_run").notNull(),
  latencyMicros: doublePrecision("latency_micros").notNull().default(0),
  digest: text("digest").notNull(),
  issuedAt: text("issued_at").notNull(),
  relayStatus: text("relay_status").notNull().default("pending"),
  relayedAt: timestamp("relayed_at"),
  gpAck: jsonb("gp_ack"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertVerigateReceiptSchema = createInsertSchema(verigateReceiptsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertVerigateReceipt = z.infer<typeof insertVerigateReceiptSchema>;
export type VerigateReceipt = typeof verigateReceiptsTable.$inferSelect;
