/** Production C2 Edge bridge identities contain public material and commitments only. */
import { boolean, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { projectsTable } from "./projects";

export const c2EdgeBridgeTicketsTable = pgTable("c2e_bridge_enrollment_tickets", {
  id: serial("id").primaryKey(), tokenHash: text("token_hash").notNull(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(), issuedBy: text("issued_by").notNull(), expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }), redeemedByFingerprint: text("redeemed_by_fingerprint"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ tokenUnique: uniqueIndex("c2e_bridge_ticket_token_unique").on(t.tokenHash), binding: index("c2e_bridge_ticket_binding_idx").on(t.projectId, t.nodeId, t.expiresAt) }));

export const c2EdgeBridgeNodesTable = pgTable("c2e_bridge_nodes", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(), protocolVersion: text("protocol_version").notNull(), capabilities: jsonb("capabilities").notNull(),
  softwareBuildSha256: text("software_build_sha256").notNull(), wireguardPublicKeyFingerprint: text("wireguard_public_key_fingerprint"),
  heartbeatIntervalSeconds: integer("heartbeat_interval_seconds").notNull(), publicKeyPem: text("public_key_pem").notNull(), keyFingerprint: text("key_fingerprint").notNull(),
  ledgerSourceId: text("ledger_source_id").notNull(), ledgerKeyId: text("ledger_key_id").notNull(), enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }), lastVerifiedHeartbeatAt: timestamp("last_verified_heartbeat_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ nodeUnique: uniqueIndex("c2e_bridge_node_unique").on(t.projectId, t.nodeId), nodeLookup: index("c2e_bridge_node_lookup_idx").on(t.nodeId) }));

export const c2EdgeBridgeNoncesTable = pgTable("c2e_bridge_nonces", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(), nonceSha256: text("nonce_sha256").notNull(), purpose: text("purpose").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(), usedAt: timestamp("used_at", { withTimezone: true }).notNull().defaultNow(),
}, t => ({ nonceUnique: uniqueIndex("c2e_bridge_nonce_unique").on(t.projectId, t.nodeId, t.purpose, t.nonceSha256) }));

/** Explicit, admin-controlled bridge authority. A declared capability alone is never authority. */
export const c2EdgePiBindingsTable = pgTable("c2e_pi_bindings", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete: "cascade" }),
  edgeNodeId: text("edge_node_id").notNull(), piNodeId: text("pi_node_id").notNull(), active: boolean("active").notNull().default(true),
  createdBy: text("created_by").notNull(), revokedAt: timestamp("revoked_at", { withTimezone:true }), createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(),
}, t => ({ bindingUnique: uniqueIndex("c2e_pi_binding_unique").on(t.projectId, t.edgeNodeId, t.piNodeId), edgeIndex:index("c2e_pi_binding_edge_idx").on(t.projectId,t.edgeNodeId) }));

export const c2EdgeDelegationsTable = pgTable("c2e_bridge_delegations", {
  id: serial("id").primaryKey(), projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete:"cascade" }),
  edgeNodeId: text("edge_node_id").notNull(), piNodeId: text("pi_node_id").notNull(), operations: jsonb("operations").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone:true }).notNull(), active: boolean("active").notNull().default(true),
  issuedBy:text("issued_by").notNull(), revokedAt:timestamp("revoked_at",{withTimezone:true}), createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
}, t => ({ delegationLookup:index("c2e_bridge_delegation_lookup_idx").on(t.projectId,t.edgeNodeId,t.piNodeId,t.expiresAt) }));

/** Links an idempotent relay request to the existing Pi command lifecycle; it never creates a second lifecycle. */
export const c2EdgeCommandRelaysTable = pgTable("c2e_bridge_command_relays", {
  id: serial("id").primaryKey(), projectId:integer("project_id").notNull().references(() => projectsTable.id,{onDelete:"cascade"}),
  edgeNodeId:text("edge_node_id").notNull(), piNodeId:text("pi_node_id").notNull(), relayId:text("relay_id").notNull(),
  nonceSha256:text("nonce_sha256").notNull(), commandId:text("command_id").notNull(), commandHash:text("command_hash").notNull(),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
}, t => ({ relayUnique:uniqueIndex("c2e_bridge_command_relay_unique").on(t.projectId,t.edgeNodeId,t.nonceSha256), relayIdUnique:uniqueIndex("c2e_bridge_command_relay_id_unique").on(t.projectId,t.edgeNodeId,t.relayId), commandIndex:index("c2e_bridge_command_relay_command_idx").on(t.commandId) }));

/** Content-free, signed component attestations.  Claims are deliberately a small
 * typed vocabulary; no telemetry, prompts, URLs, findings, or raw results live here. */
export const c2EdgeComponentReceiptsTable = pgTable("c2e_component_receipts", {
  id: serial("id").primaryKey(), receiptId: text("receipt_id").notNull(),
  projectId: integer("project_id").notNull().references(() => projectsTable.id, { onDelete:"cascade" }),
  nodeId: text("node_id").notNull(), component: text("component").notNull(), observedAt: timestamp("observed_at",{withTimezone:true}).notNull(),
  expiresAt: timestamp("expires_at",{withTimezone:true}).notNull(), nonceSha256:text("nonce_sha256").notNull(),
  claims: jsonb("claims").notNull(), signature:text("signature").notNull(), revokedAt:timestamp("revoked_at",{withTimezone:true}),
  createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
}, t => ({ receiptUnique:uniqueIndex("c2e_component_receipt_unique").on(t.projectId,t.nodeId,t.receiptId), nonceUnique:uniqueIndex("c2e_component_receipt_nonce_unique").on(t.projectId,t.nodeId,t.nonceSha256), activeLookup:index("c2e_component_receipt_active_idx").on(t.projectId,t.nodeId,t.component,t.expiresAt) }));