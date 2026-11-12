import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";

// No cascading deletes: a removed CRM contact must not silently rebind history
// or delete a convention event. Missing targets are surfaced for review.
export const conventionContactLinks = pgTable("convention_contact_links", {
  interactionId: text("interaction_id").primaryKey(),
  contactId: integer("contact_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Convention Trip Tracker ────────────────────────────────────────────────────
// Tracks field conventions, trade-show booths, and demo events.
// Every interaction logged at a booth gets Nucleus-encoded + SpiderClaw-scored
// and chained into a verifiable CRTA receipt sequence.
// NOTE: `id` is always supplied by the route layer (createId from @paralleldrive/cuid2).

export const conventionTrips = pgTable("convention_trips", {
  id:             text("id").primaryKey(),
  name:           text("name").notNull(),
  venue:          text("venue").notNull(),
  city:           text("city").notNull(),
  startDate:      text("start_date").notNull(),   // ISO 8601 date
  endDate:        text("end_date").notNull(),
  boothNumber:    text("booth_number"),
  description:    text("description"),
  /** upcoming | active | complete */
  status:         text("status").notNull().default("upcoming"),
  crtaReceiptHash: text("crta_receipt_hash"),
  createdAt:      timestamp("created_at").defaultNow().notNull(),
  updatedAt:      timestamp("updated_at").defaultNow().notNull(),
});

export const conventionInteractions = pgTable("convention_interactions", {
  id:                     text("id").primaryKey(),
  tripId:                 text("trip_id").notNull(),
  /** demo | lead | meeting | contact | keynote */
  interactionType:        text("interaction_type").notNull(),
  attendeeName:           text("attendee_name"),
  attendeeOrg:            text("attendee_org"),
  attendeeRole:           text("attendee_role"),
  attendeeEmail:          text("attendee_email"),
  attendeePhone:          text("attendee_phone"),
  /** comma-separated: power_efficiency,water,air_quality,compliance,pi_fleet,verigate */
  interestAreas:          text("interest_areas"),
  demoPageShown:          text("demo_page_shown"),
  notes:                  text("notes"),
  /** 0-100 SpiderClaw AI Governor score */
  governorScore:          integer("governor_score"),
  /** hot | warm | cold | partner | agency */
  governorClassification: text("governor_classification"),
  nucleusReceiptId:       text("nucleus_receipt_id"),
  nucleusPayloadHash:     text("nucleus_payload_hash"),
  crtaReceiptHash:        text("crta_receipt_hash"),
  chainPosition:          integer("chain_position"),
  ts:                     timestamp("ts").defaultNow().notNull(),
  createdAt:              timestamp("created_at").defaultNow().notNull(),
});

export type ConventionTrip         = typeof conventionTrips.$inferSelect;
export type NewConventionTrip      = typeof conventionTrips.$inferInsert;
export type ConventionInteraction  = typeof conventionInteractions.$inferSelect;
export type NewConventionInteraction = typeof conventionInteractions.$inferInsert;
