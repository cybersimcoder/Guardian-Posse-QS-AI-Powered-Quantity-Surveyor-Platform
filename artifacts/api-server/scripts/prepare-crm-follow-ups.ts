/** Additive development schema preparation only; no contacts or reminders created. */
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
try {
  if (process.env.NODE_ENV === "production") throw new Error("Use the approved development environment.");
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS crm_strategy_applications (
      id text PRIMARY KEY, source_entry_key text NOT NULL UNIQUE, request_hash text NOT NULL,
      actor text NOT NULL, contact_id integer NOT NULL REFERENCES crm_contacts(id),
      result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS crm_follow_ups (
      id serial PRIMARY KEY, request_key text NOT NULL UNIQUE, request_hash text NOT NULL,
      actor text NOT NULL, contact_id integer NOT NULL REFERENCES crm_contacts(id), plan jsonb NOT NULL,
      due_at timestamptz NOT NULL, source_version text NOT NULL, hold_until timestamptz,
      reply_at timestamptz, reply_note text, status text NOT NULL DEFAULT 'open',
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  });
  console.log("Development schema ready; no proposals applied, contacts created, reminders scheduled or messages sent.");
} catch (err) {
  console.error(err instanceof Error ? err.message : "Schema preparation failed.");
  process.exitCode = 1;
} finally { await pool.end(); }
