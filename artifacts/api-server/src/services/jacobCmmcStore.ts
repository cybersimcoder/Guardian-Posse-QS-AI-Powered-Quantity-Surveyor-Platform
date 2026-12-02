import { pool } from "@workspace/db";
import { boundaryError, emptyBoundary, type BoundaryState } from "./jacobCmmcBoundary.js";

let initialized: Promise<void> | null = null;
async function ensureStore() {
  if (!initialized) initialized = (async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout = '5000'");
      await client.query("SET LOCAL lock_timeout = '2000'");
      // Serialize schema creation across API processes, not only this module.
      await client.query("SELECT pg_advisory_xact_lock(719283440)");
      await client.query(`CREATE TABLE IF NOT EXISTS jacob_cmmc_boundaries (
        project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
        account_scope TEXT NOT NULL, state JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (project_id, account_scope))`);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  })().catch(error => { initialized = null; throw error; });
  return initialized;
}

/** Existing project ownership plus a separate verified account namespace.
 * An administrator or an identically named identity from another auth system
 * does not acquire this account's private state. No shared RAG ownership joins. */
export async function transactBoundary<T>(
  projectId: number, email: string, accountScope: string, change: (state: BoundaryState) => { state: BoundaryState; result: T },
): Promise<T> {
  await ensureStore();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5000'");
    await client.query("SET LOCAL lock_timeout = '2000'");
    const owner = await client.query("SELECT id FROM qs_projects WHERE id=$1 AND lower(owner_email)=$2 FOR SHARE", [projectId, email]);
    if (!owner.rowCount) boundaryError("project_access_denied", 403);
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`jacob-cmmc:${projectId}:${accountScope}`]);
    const existing = await client.query<{ state: BoundaryState }>(
      "SELECT state FROM jacob_cmmc_boundaries WHERE project_id=$1 AND account_scope=$2 FOR UPDATE", [projectId, accountScope]);
    const state = existing.rows[0]?.state ?? emptyBoundary();
    const changed = change(state);
    if (changed.state.revision !== state.revision) await client.query(
      `INSERT INTO jacob_cmmc_boundaries(project_id,account_scope,state) VALUES($1,$2,$3::jsonb)
       ON CONFLICT(project_id,account_scope) DO UPDATE SET state=EXCLUDED.state, updated_at=NOW()`,
      [projectId, accountScope, JSON.stringify(changed.state)]);
    await client.query("COMMIT");
    return changed.result;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
