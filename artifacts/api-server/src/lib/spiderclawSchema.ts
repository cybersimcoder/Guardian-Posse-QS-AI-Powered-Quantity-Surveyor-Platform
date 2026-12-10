import { pool } from "@workspace/db";

const initialized = new Map<string, Promise<void>>();

/** Same-process single flight plus a transaction-scoped, cross-process DDL lock.
 * IF NOT EXISTS alone does not serialize PostgreSQL's underlying type creation.
 * A failed initialization is retryable; a failed transaction never marks ready.
 */
export function ensureSpiderclawSchema(name: string, ddl: string): Promise<void> {
  const key = `gp:spiderclaw:schema:${name}`;
  const existing = initialized.get(key);
  if (existing) return existing;
  const pending = (async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [key]);
      await client.query(ddl);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally { client.release(); }
  })();
  initialized.set(key, pending);
  void pending.catch(() => { if (initialized.get(key) === pending) initialized.delete(key); });
  return pending;
}
