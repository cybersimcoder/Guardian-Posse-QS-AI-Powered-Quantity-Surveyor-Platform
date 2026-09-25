import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import type { GovernanceReport } from "./aiEscapeSimulation.js";
import type { AiGovGateChainResult } from "./aiGovGateReceipt.js";

export type AiEscapeSealStatus = "sealed" | "failed";

export interface AiEscapeRunRecord {
  runId: string;
  submittedBy: string;
  startedAt: string;
  completedAt: string;
  report: GovernanceReport;
  reportSha256: string;
  sealStatus: AiEscapeSealStatus;
  sealFailure: string | null;
  sealReceipt: Pick<AiGovGateChainResult, "merkleRoot" | "aigpTag" | "issuedAt"> | null;
}

export interface NewAiEscapeRunRecord extends AiEscapeRunRecord {}

let ensureTablePromise: Promise<void> | null = null;

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => entry === undefined ? "null" : canonicalJson(entry)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined && typeof entry !== "function" && typeof entry !== "symbol")
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function digestAiEscapeReport(report: GovernanceReport): string {
  return createHash("sha256").update(canonicalJson(report)).digest("hex");
}

async function ensureTable(): Promise<void> {
  if (!ensureTablePromise) {
    ensureTablePromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ai_escape_pentest_runs (
          run_id text PRIMARY KEY,
          submitted_by text NOT NULL,
          started_at timestamptz NOT NULL,
          completed_at timestamptz NOT NULL,
          report jsonb NOT NULL,
          report_sha256 char(64) NOT NULL,
          seal_status text NOT NULL CHECK (seal_status IN ('sealed', 'failed')),
          seal_failure text,
          seal_receipt jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await pool.query(`
        CREATE OR REPLACE FUNCTION reject_ai_escape_run_mutation() RETURNS trigger AS $$
        BEGIN
          RAISE EXCEPTION 'ai_escape_pentest_runs is append-only';
        END;
        $$ LANGUAGE plpgsql
      `);
      await pool.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_trigger
            WHERE tgname = 'ai_escape_pentest_runs_append_only'
          ) THEN
            CREATE TRIGGER ai_escape_pentest_runs_append_only
            BEFORE UPDATE OR DELETE ON ai_escape_pentest_runs
            FOR EACH ROW EXECUTE FUNCTION reject_ai_escape_run_mutation();
          END IF;
        END;
        $$
      `);
    })().catch((error) => {
      ensureTablePromise = null;
      throw error;
    });
  }
  await ensureTablePromise;
}

function decodeRecord(row: Record<string, unknown>): AiEscapeRunRecord {
  const report = (typeof row.report === "string" ? JSON.parse(row.report) : row.report) as GovernanceReport;
  const reportSha256 = String(row.report_sha256).trim();
  if (!report || report.runId !== row.run_id || digestAiEscapeReport(report) !== reportSha256) {
    throw new Error(`Persisted AI escape simulation report integrity check failed for run ${String(row.run_id)}.`);
  }
  const receipt = row.seal_receipt
    ? (typeof row.seal_receipt === "string" ? JSON.parse(row.seal_receipt) : row.seal_receipt) as AiEscapeRunRecord["sealReceipt"]
    : null;
  return {
    runId: String(row.run_id),
    submittedBy: String(row.submitted_by),
    startedAt: new Date(String(row.started_at)).toISOString(),
    completedAt: new Date(String(row.completed_at)).toISOString(),
    report,
    reportSha256,
    sealStatus: row.seal_status as AiEscapeSealStatus,
    sealFailure: row.seal_failure == null ? null : String(row.seal_failure),
    sealReceipt: receipt,
  };
}

export async function appendAiEscapeRun(record: NewAiEscapeRunRecord): Promise<void> {
  if (record.report.runId !== record.runId) {
    throw new Error("AI escape run ID does not match the report run ID.");
  }
  const expectedDigest = digestAiEscapeReport(record.report);
  if (record.reportSha256 !== expectedDigest) {
    throw new Error("AI escape report digest does not match the report.");
  }
  await ensureTable();
  await pool.query(
    `INSERT INTO ai_escape_pentest_runs
      (run_id, submitted_by, started_at, completed_at, report, report_sha256,
       seal_status, seal_failure, seal_receipt)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9::jsonb)`,
    [
      record.runId,
      record.submittedBy,
      record.startedAt,
      record.completedAt,
      JSON.stringify(record.report),
      record.reportSha256,
      record.sealStatus,
      record.sealFailure,
      record.sealReceipt ? JSON.stringify(record.sealReceipt) : null,
    ],
  );
}

export async function getLatestAiEscapeRun(): Promise<AiEscapeRunRecord | null> {
  await ensureTable();
  const result = await pool.query(
    `SELECT run_id, submitted_by, started_at, completed_at, report, report_sha256,
            seal_status, seal_failure, seal_receipt
       FROM ai_escape_pentest_runs
      ORDER BY completed_at DESC, created_at DESC, run_id DESC
      LIMIT 1`,
  );
  return result.rows[0] ? decodeRecord(result.rows[0]) : null;
}