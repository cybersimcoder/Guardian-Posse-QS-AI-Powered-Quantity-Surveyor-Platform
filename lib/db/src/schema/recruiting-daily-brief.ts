import { date, integer, jsonb, pgTable, serial, text, timestamp, boolean, uniqueIndex } from "drizzle-orm/pg-core";

export const recruitingDailyBriefSchedulesTable = pgTable("recruiting_daily_brief_schedules", {
  id: serial("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  localTime: text("local_time").notNull().default("08:00"),
  timeZone: text("time_zone").notNull().default("America/New_York"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ ownerUnique: uniqueIndex("recruiting_daily_brief_schedules_owner_unique").on(t.ownerEmail) }));

export const recruitingDailyBriefsTable = pgTable("recruiting_daily_briefs", {
  id: serial("id").primaryKey(),
  ownerEmail: text("owner_email").notNull(),
  businessDate: date("business_date", { mode: "string" }).notNull(),
  status: text("status").notNull().default("running"),
  snapshot: jsonb("snapshot"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  generatedAt: timestamp("generated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ ownerDateUnique: uniqueIndex("recruiting_daily_briefs_owner_date_unique").on(t.ownerEmail, t.businessDate) }));