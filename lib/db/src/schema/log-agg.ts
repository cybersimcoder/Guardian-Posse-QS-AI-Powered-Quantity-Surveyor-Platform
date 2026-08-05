import { pgTable, serial, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";

// ── FAM-LAG: Log Aggregation, Search & Sift Suite — GP-#1854–#1883 ────────────
// 30 sovereign log intelligence mechanisms across nuclear, OT, CMMC, FedRAMP,
// NERC CIP, IEC 62443, and NRC 10 CFR 73 verticals.
// Each row is bound into a CRTA chain for tamper-evident compliance evidence.
//
// GP-#1855 · LGES-CR — Log Event Schema: typed events + CRTA binding
// GP-#1857 · LGMR-CR — Log Merkle Root: batch Merkle chain
// GP-#1858 · LGSB-CR — Log Sovereignty Bundle: offline Pi archive
export const logAggEventsTable = pgTable("log_agg_events", {
  id:           serial("id").primaryKey(),
  nodeId:       text("node_id").notNull(),         // originating Pi node / host
  source:       text("source").notNull(),           // "pi-fleet" | "siem" | "desktop" | "manual" | "ot-device"
  eventType:    text("event_type").notNull(),       // "rejected-packet" | "auth-failure" | "anomaly" | "policy-violation" | etc.
  severity:     text("severity").notNull().default("info"), // "info" | "warn" | "error" | "critical"
  effect:       text("effect").array().notNull().default([]),  // semantic effect tags ["network","auth","config"…]
  message:      text("message").notNull(),
  metadata:     jsonb("metadata").default({}),       // raw payload, OT tags, SCADA point IDs, etc.
  batchId:      text("batch_id"),                   // GP-#1856 LGBD-CR dedup batch key
  crtaHash:     text("crta_hash"),                  // GP-#1855 LGES-CR chain hash
  prevCrtaHash: text("prev_crta_hash"),             // GP-#1855 prev chain head
  ts:           text("ts").notNull(),               // ISO 8601 source timestamp
  createdAt:    timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("log_agg_events_node_id_idx").on(t.nodeId),
  index("log_agg_events_ts_idx").on(t.ts),
  index("log_agg_events_created_at_idx").on(t.createdAt),
  index("log_agg_events_event_type_idx").on(t.eventType),
  index("log_agg_events_severity_idx").on(t.severity),
  index("log_agg_events_batch_id_idx").on(t.batchId),
]);

export type LogAggEvent = typeof logAggEventsTable.$inferSelect;

// GP-#1878 · LGAL-CR — Log Alert Engine: threshold-triggered CRTA receipts
export const logAggAlertsTable = pgTable("log_agg_alerts", {
  id:        serial("id").primaryKey(),
  name:      text("name").notNull(),
  eventType: text("event_type"),              // null = match all types
  severity:  text("severity"),               // null = match all severities
  effect:    text("effect"),                  // null = match all effects
  nodeId:    text("node_id"),                 // null = match all nodes
  threshold: text("threshold").notNull().default("1"), // count threshold
  windowMin: text("window_min").notNull().default("5"), // rolling window in minutes
  action:    text("action").notNull(),        // "log" | "webhook" | "siem"
  webhookUrl: text("webhook_url"),
  lastFiredAt: text("last_fired_at"),
  crtaHash:  text("crta_hash"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("log_agg_alerts_event_type_idx").on(t.eventType),
]);

export type LogAggAlert = typeof logAggAlertsTable.$inferSelect;
