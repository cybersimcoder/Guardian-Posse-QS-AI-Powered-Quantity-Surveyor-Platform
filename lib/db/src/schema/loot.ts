import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

// ── Loot Artifacts — persistent store for Pi2 field-node captures ─────────────
// Replaces the in-memory lootStore array in routes/loot.ts so artifacts survive
// Hub process restarts (software updates, redeploys, crashes).
export const lootArtifactsTable = pgTable("loot_artifacts", {
  id:              serial("id").primaryKey(),
  lootId:          text("loot_id").notNull().unique(),          // "LOOT-<ts>-<rand>"
  timestamp:       text("timestamp").notNull(),                  // device-reported capture time
  device:          text("device").notNull(),
  fileCount:       integer("file_count").notNull().default(0),
  nodeId:          text("node_id").notNull().default("pi2-unknown"),
  summary:         text("summary").notNull(),
  complianceFlags: text("compliance_flags").notNull().default("[]"), // JSON-encoded string[]
  cmmc:            text("cmmc").notNull().default("[]"),              // JSON-encoded string[]
  nist:            text("nist").notNull().default("[]"),              // JSON-encoded string[]
  crtaTag:         text("crta_tag").notNull(),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});

export type LootArtifactRow = typeof lootArtifactsTable.$inferSelect;
