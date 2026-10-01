import { integer, pgTable, text, timestamp, varchar, primaryKey, char } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

/**
 * Latest sanitized, read-only OTComply reachability metadata per durable
 * project/client binding. Provider response bodies and credentials are never
 * stored here.
 */
export const otcomplyReadObservationsTable = pgTable("otcomply_read_observations", {
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  clientId: varchar("client_id", { length: 128 }).notNull(),
  actorEmail: text("actor_email").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  healthHttpStatus: integer("health_http_status"),
  healthBodyKind: text("health_body_kind").notNull(),
  healthResponseBytes: integer("health_response_bytes"),
  documentsHttpStatus: integer("documents_http_status"),
  documentsAccess: text("documents_access").notNull(),
  documentsBodyKind: text("documents_body_kind").notNull(),
  documentsResponseBytes: integer("documents_response_bytes"),
  openapiHttpStatus: integer("openapi_http_status"),
  openapiBodyKind: text("openapi_body_kind").notNull(),
  openapiResponseBytes: integer("openapi_response_bytes"),
  observationDigest: char("observation_digest", { length: 64 }).notNull(),
}, table => ({
  projectClientPrimaryKey: primaryKey({ columns: [table.projectId, table.clientId] }),
}));