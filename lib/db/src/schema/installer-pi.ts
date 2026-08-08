import { pgTable, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

// InstallerPi session — one per "boot" of the enclave installer
export const installerPiSessions = pgTable("installer_pi_sessions", {
  id:           text("id").primaryKey(),
  status:       text("status").notNull().default("idle"),   // idle | running | complete | failed
  phase:        text("phase").notNull().default("IDLE"),    // IDLE|FETCHING|VERIFYING|ENCODING|SIGNING|DEPLOYING|COMPLETE
  phaseIndex:   integer("phase_index").notNull().default(0),
  targetNodes:  jsonb("target_nodes").$type<string[]>().notNull().default([]),
  log:          jsonb("log").$type<Array<{ ts: string; level: string; msg: string }>>().notNull().default([]),
  startedAt:    timestamp("started_at"),
  completedAt:  timestamp("completed_at"),
  createdAt:    timestamp("created_at").notNull().defaultNow(),
});

// CRTA-style package receipt for each verified + signed package
export const installerPiReceipts = pgTable("installer_pi_receipts", {
  id:           text("id").primaryKey(),
  sessionId:    text("session_id").notNull(),
  packageId:    text("package_id").notNull(),  // nucleus-sdk | platform-hub | gpos-stack
  packageLabel: text("package_label").notNull(),
  sha256:       text("sha256").notNull(),
  nucleusId:    text("nucleus_id").notNull(),  // NUC-<cuid> nucleus encode receipt
  crtaRoot:     text("crta_root").notNull(),   // merkle root over package files
  sizeBytes:    integer("size_bytes").notNull(),
  fileCount:    integer("file_count").notNull(),
  signedAt:     timestamp("signed_at").notNull().defaultNow(),
  deployedTo:   jsonb("deployed_to").$type<string[]>().notNull().default([]),
});
