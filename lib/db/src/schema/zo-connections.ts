import { pgTable, text, timestamp, integer, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
export const zoConnectionsTable = pgTable("zo_connections", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id"),
  secretHash: text("secret_hash").notNull().unique(),
  scope: text("scope").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
  expiresAt: timestamp("expires_at",{withTimezone:true}).notNull(),
  approvedAt: timestamp("approved_at",{withTimezone:true}),
  revokedAt: timestamp("revoked_at",{withTimezone:true}),
  lastCheckedAt: timestamp("last_checked_at",{withTimezone:true}),
  checkCount: integer("check_count").notNull().default(0),
}, t => [
  index("zo_connections_owner_idx").on(t.ownerId,t.createdAt),
  check("zo_connections_scope_check",sql`${t.scope}='zo:synthetic-connection-check:read'`),
  check("zo_connections_owner_approval_check",sql`(${t.ownerId} IS NULL AND ${t.approvedAt} IS NULL) OR (${t.ownerId} IS NOT NULL AND ${t.approvedAt} IS NOT NULL)`),
]);
export const insertZoConnectionSchema = createInsertSchema(zoConnectionsTable);
export type InsertZoConnection = z.infer<typeof insertZoConnectionSchema>;
export type ZoConnection = typeof zoConnectionsTable.$inferSelect;
