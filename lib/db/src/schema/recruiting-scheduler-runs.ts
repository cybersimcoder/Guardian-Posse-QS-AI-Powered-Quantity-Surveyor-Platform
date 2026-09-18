import { date, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export type RecruitingBoardRunResult = {
  source: string;
  boardToken: string;
  status: "ok" | "failed";
  jobs: number;
  rowErrors: number;
  error?: string;
};

export const recruitingSchedulerRunsTable = pgTable("recruiting_scheduler_runs", {
  id: serial("id").primaryKey(),
  runId: text("run_id").notNull(),
  trigger: text("trigger").notNull(), // startup | schedule | manual
  businessDate: date("business_date", { mode: "string" }).notNull(),
  timeZone: text("time_zone").notNull(),
  status: text("status").notNull().default("running"), // running | completed | partial | failed
  jobs: integer("jobs").notNull().default(0),
  boardsOk: integer("boards_ok").notNull().default(0),
  boardsTotal: integer("boards_total").notNull().default(0),
  rowErrors: integer("row_errors").notNull().default(0),
  boardResults: jsonb("board_results").$type<RecruitingBoardRunResult[]>().notNull().default([]),
  error: text("error"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runIdUnique: uniqueIndex("recruiting_scheduler_runs_run_id_unique").on(table.runId),
}));

export const insertRecruitingSchedulerRunSchema = createInsertSchema(recruitingSchedulerRunsTable)
  .omit({ id: true, createdAt: true });
export type InsertRecruitingSchedulerRun = z.infer<typeof insertRecruitingSchedulerRunSchema>;
export type RecruitingSchedulerRun = typeof recruitingSchedulerRunsTable.$inferSelect;