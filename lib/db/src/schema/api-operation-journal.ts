import { sql } from "drizzle-orm";
import { pgTable, text, integer, timestamp, index, check, jsonb } from "drizzle-orm/pg-core";

export interface ApiAuditActor {
  kind: "authenticated-account" | "installation-operator" | "anonymous" | "unverified-claim";
  subject: string | null;
  source: "platform-session" | "verified-account" | "none";
  humanIdentityEstablished: false;
}

export const apiOperationJournalTable = pgTable("gp_api_operation_journal", {
  requestId: text("request_id").primaryKey(),
  method: text("method").notNull(),
  path: text("path").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  userEmail: text("user_email"),
  actor: jsonb("actor").$type<ApiAuditActor>(),
  terminalAt: timestamp("terminal_at", { withTimezone: true }),
  completion: text("completion"),
  statusCode: integer("status_code"),
  latencyMs: integer("latency_ms"),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  auditEventId: integer("audit_event_id"),
}, t => [
  index("gp_api_journal_pending_idx").on(t.startedAt, t.requestId).where(sql`${t.deliveredAt} IS NULL`),
  check("gp_api_journal_terminal_shape", sql`(
    (${t.completion} IS NULL AND ${t.terminalAt} IS NULL AND ${t.statusCode} IS NULL AND ${t.latencyMs} IS NULL)
    OR (${t.terminalAt} IS NOT NULL AND ${t.latencyMs} >= 0 AND
      ((${t.completion} = 'completed' AND ${t.statusCode} BETWEEN 100 AND 599)
       OR (${t.completion} = 'interrupted' AND ${t.statusCode} IS NULL)))) IS TRUE`),
]);
