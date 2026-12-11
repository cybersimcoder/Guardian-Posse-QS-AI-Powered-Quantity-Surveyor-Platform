import { pool } from "@workspace/db";

/** Additive only: never infer owners for historical platforms. */
export async function ensureSpiderclawCommandSchema(): Promise<void> {
  await pool.query(`
    DO $$ BEGIN
      IF to_regclass('public.zc_platforms') IS NOT NULL THEN
        ALTER TABLE zc_platforms ADD COLUMN IF NOT EXISTS owner_email text;
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS jacob_evidence_answers (
      id serial PRIMARY KEY,
      owner_email text NOT NULL,
      track text NOT NULL,
      topic_id text NOT NULL,
      question_fingerprint text NOT NULL,
      source_ids text[] NOT NULL,
      review_status text NOT NULL DEFAULT 'needs_human_review',
      provider_mode text NOT NULL DEFAULT 'hosted',
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS jacob_evidence_answers_owner_idx
      ON jacob_evidence_answers(owner_email, id);
  `);
}
