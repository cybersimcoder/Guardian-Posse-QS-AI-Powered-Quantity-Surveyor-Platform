import { promises as fs } from "node:fs";
import { pool } from "@workspace/db";
import { airStorageMode, ensureAirUploadTable, localRoot, localPath, cloudFile, type AirStorageMode } from "./airMonitoringUploads.js";

interface Candidate {
  id: string; project_id: number; storage_mode: AirStorageMode; state: string;
  staging_path: string | null; object_path: string | null; object_generation: string | null;
  draft: unknown; cleanup_object_identity: string | null;
}
export class AirCleanupError extends Error {
  constructor(public code: string) { super(code); }
}
export interface AirCleanupOptions { projectId: number; apply?: boolean; olderThanHours?: number; limit?: number; }
interface CleanupResult { id: string; outcome: "skipped" | "cleaned" | "failed" | "would-clean" | "protected"; code?: string; }
function options(input: AirCleanupOptions) {
  const hours = input.olderThanHours ?? 24, limit = input.limit ?? 50;
  if (!Number.isSafeInteger(input.projectId) || input.projectId < 1 ||
    !Number.isSafeInteger(hours) || hours < 24 || hours > 87600 ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new AirCleanupError("invalid_cleanup_scope");
  return { ...input, hours, limit, mode: airStorageMode() };
}
const eligible = `project_id=$1 AND storage_mode=$2 AND state IN ('pending','cleanup-pending')
  AND created_at < NOW()-($3::integer * INTERVAL '1 hour')`;
function safeCandidate(row: Candidate) {
  if (!/^[a-f0-9-]{36}$/.test(row.id) || row.object_path !== null || row.object_generation !== null || row.draft !== null)
    throw new AirCleanupError("retained_metadata_present");
  if (row.storage_mode === "hosted-private" &&
    !/^\/objects\/air-monitoring\/staging\/[a-f0-9-]{36}$/.test(row.staging_path ?? ""))
    throw new AirCleanupError("invalid_staging_namespace");
}
async function identity(row: Candidate): Promise<string> {
  safeCandidate(row);
  if (row.storage_mode === "hub-local") {
    try {
      const root = await fs.lstat(localRoot());
      if (!root.isDirectory() || root.isSymbolicLink()) throw new AirCleanupError("unsafe_local_directory");
      const stat = await fs.lstat(localPath(row.id));
      if (!stat.isFile() || stat.isSymbolicLink()) throw new AirCleanupError("unsafe_local_file");
      return `file:${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}`;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return "absent";
      throw error;
    }
  }
  try {
    const [meta] = await cloudFile(row.staging_path!).getMetadata();
    if (!/^\d+$/.test(String(meta.generation ?? ""))) throw new AirCleanupError("missing_staging_generation");
    return `generation:${meta.generation}`;
  } catch (error) {
    if (Number((error as { code?: unknown }).code) === 404) return "absent";
    throw error;
  }
}
async function assertUnshared(row: Candidate, client: { query: typeof pool.query }) {
  if (!row.staging_path) return;
  const shared = await client.query("SELECT id FROM qs_air_monitoring_uploads WHERE staging_path=$1 AND id<>$2 LIMIT 1", [row.staging_path, row.id]);
  if (shared.rows.length) throw new AirCleanupError("shared_staging_reference");
}
async function removePinned(row: Candidate): Promise<void> {
  const actual = await identity(row);
  if (actual === "absent") return; // A previous deletion may have completed before a lost commit.
  if (actual !== row.cleanup_object_identity) throw new AirCleanupError("staging_changed_after_claim");
  if (row.storage_mode === "hub-local") await fs.unlink(localPath(row.id));
  else {
    const generation = actual.slice("generation:".length);
    // No wildcard/prefix deletion, no retained namespace, no unpinned overwrite.
    await cloudFile(row.staging_path!, generation).delete({ ifGenerationMatch: Number(generation) });
  }
}
async function cleanOne(projectId: number, mode: AirStorageMode, hours: number, id: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let result = await client.query<Candidate>(`SELECT * FROM qs_air_monitoring_uploads WHERE ${eligible} AND id=$4 FOR UPDATE SKIP LOCKED`,
      [projectId, mode, hours, id]);
    let row = result.rows[0];
    if (!row) { await client.query("COMMIT"); return { id, outcome: "skipped" as const }; }
    safeCandidate(row); await assertUnshared(row, client);
    if (row.state === "pending") {
      const pinned = await identity(row);
      await client.query(`UPDATE qs_air_monitoring_uploads SET state='cleanup-pending',cleanup_started_at=NOW(),
        cleanup_object_identity=$3,cleanup_error_code=NULL WHERE project_id=$1 AND id=$2 AND state='pending'`, [projectId, id, pinned]);
    }
    // The irreversible effect follows a durable, retryable intent. This state
    // prevents completion/writes even if the cleaner exits between transactions.
    await client.query("COMMIT");
    await client.query("BEGIN");
    result = await client.query<Candidate>(`SELECT * FROM qs_air_monitoring_uploads
      WHERE project_id=$1 AND id=$2 AND storage_mode=$3 AND state='cleanup-pending' FOR UPDATE SKIP LOCKED`, [projectId, id, mode]);
    row = result.rows[0];
    if (!row) { await client.query("COMMIT"); return { id, outcome: "skipped" as const }; }
    safeCandidate(row); await assertUnshared(row, client);
    if (!row.cleanup_object_identity) throw new AirCleanupError("missing_durable_cleanup_identity");
    await removePinned(row);
    await client.query(`UPDATE qs_air_monitoring_uploads SET state='expired-cleaned',cleanup_completed_at=NOW(),
      cleanup_error_code=NULL,cleanup_attempts=cleanup_attempts+1 WHERE project_id=$1 AND id=$2 AND state='cleanup-pending'`, [projectId, id]);
    await client.query("COMMIT");
    return { id, outcome: "cleaned" as const };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    const code = error instanceof AirCleanupError ? error.code : "cleanup_io_or_database_failure";
    // Persist a bounded error code, never credentials, signed URLs or raw errors.
    await client.query(`UPDATE qs_air_monitoring_uploads SET cleanup_error_code=$3,cleanup_attempts=cleanup_attempts+1
      WHERE project_id=$1 AND id=$2 AND storage_mode=$4 AND state IN ('pending','cleanup-pending')`, [projectId, id, code, mode]).catch(() => {});
    return { id, outcome: "failed" as const, code };
  } finally { client.release(); }
}

/**
 * Privileged host-maintenance entry, NOT a browser/user API. Dry-run by default.
 * It never scans directories, deletes database history, touches retained rows,
 * or removes final hosted objects, even when completion previously rolled back.
 */
export async function cleanupInterruptedAirUploads(input: AirCleanupOptions) {
  const opt = options(input);
  await ensureAirUploadTable();
  const candidates = await pool.query<Candidate>(`SELECT * FROM qs_air_monitoring_uploads WHERE ${eligible}
    ORDER BY created_at,id LIMIT $4`, [opt.projectId, opt.mode, opt.hours, opt.limit + 1]);
  const selected = candidates.rows.slice(0, opt.limit);
  const results: CleanupResult[] = [];
  for (const row of selected) {
    if (opt.apply) results.push(await cleanOne(opt.projectId, opt.mode, opt.hours, row.id));
    else {
      try { safeCandidate(row); results.push({ id: row.id, outcome: "would-clean" as const }); }
      catch (error) { results.push({ id: row.id, outcome: "protected" as const, code: (error as AirCleanupError).code }); }
    }
  }
  return { schema: "gp-air-cleanup/v1", mode: opt.apply ? "apply" : "dry-run", projectId: opt.projectId, storageMode: opt.mode,
    olderThanHours: opt.hours, truncated: candidates.rows.length > opt.limit, results,
    limitations: ["Privileged installation maintenance, not verified human approval or a signed receipt.",
      "Only expired pending reservations in this project/storage mode; retained records, reports and final hosted objects are excluded.",
      "Dry-run checks metadata eligibility only; apply rechecks locks, file identity/generation and shared references.",
      "No unindexed-object sweep, automatic scheduler, retention expiry or local/cloud copying is enabled."] };
}
