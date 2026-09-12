/**
 * Inference Audit Logger — FAM-MGV · Invention MGVA (GP-#1118)
 * Shared utility: any route can call logInference() to record a governed
 * AI inference. Table is created lazily on first write.
 */
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";

let tableReady = false;
export async function ensureInferenceAuditTable() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_inference_audit (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      user_label TEXT NOT NULL DEFAULT 'system',
      model TEXT NOT NULL,
      route TEXT NOT NULL,
      prompt_hash TEXT NOT NULL,
      response_hash TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      token_count INTEGER NOT NULL DEFAULT 0,
      flagged BOOLEAN DEFAULT FALSE,
      flag_reason TEXT
    );
  `);
  tableReady = true;
}

export interface InferenceLogOpts {
  userLabel?: string;
  model: string;
  route: string;
  prompt: string;
  response: string;
  durationMs: number;
  tokenCount?: number;
}

export async function logInference(opts: InferenceLogOpts): Promise<void> {
  try {
    await ensureInferenceAuditTable();
    const promptHash  = createHash("sha256").update(opts.prompt).digest("hex").slice(0, 16);
    const responseHash = createHash("sha256").update(opts.response).digest("hex").slice(0, 16);
    await pool.query(
      `INSERT INTO sc_inference_audit
         (user_label, model, route, prompt_hash, response_hash, duration_ms, token_count)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        opts.userLabel ?? "system",
        opts.model,
        opts.route,
        promptHash,
        responseHash,
        opts.durationMs,
        opts.tokenCount ?? 0,
      ]
    );
  } catch (e) {
    console.error("[inferenceAudit] log failed:", (e as Error).message);
  }
}
