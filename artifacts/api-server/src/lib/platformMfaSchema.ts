import { pool } from "@workspace/db";

export const PLATFORM_MFA_SCHEMA_SQL = `
ALTER TABLE platform_users
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enrolled_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS mfa_last_used_step BIGINT,
  ADD COLUMN IF NOT EXISTS mfa_recovery_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS mfa_failed_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mfa_locked_until TIMESTAMP;
`;

export const PLATFORM_MFA_SCHEMA_CHECK_SQL = `
SELECT
  to_regclass('platform_users') IS NOT NULL AS users_table,
  NOT EXISTS (
    SELECT 1 FROM (VALUES
      ('mfa_enabled'),
      ('mfa_secret_encrypted'),
      ('mfa_enrolled_at'),
      ('mfa_last_used_step'),
      ('mfa_recovery_hashes'),
      ('mfa_failed_attempts'),
      ('mfa_locked_until')
    ) AS expected(column_name)
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = to_regclass('platform_users')
        AND attname = expected.column_name
        AND NOT attisdropped
    )
  ) AS mfa_columns_ready
`;

type QueryablePool = {
  query?: (sqlText: string) => Promise<{ rows?: Record<string, unknown>[] }>;
  connect?: () => Promise<{
    query: (sqlText: string) => Promise<{ rows?: Record<string, unknown>[] }>;
    release: () => void;
  }>;
};

const verifiedByPool = new WeakMap<object, Promise<void>>();

function isReady(row: Record<string, unknown> | undefined): boolean {
  if (!row) return false;
  return row.users_table === true && row.mfa_columns_ready === true;
}

/**
 * Ensures the 7 offline-MFA columns exist on existing Hub `platform_users`
 * databases without taking locks on already-migrated databases.
 * Safely no-ops when called with mocked unit-test pools that lack `query`/`connect`.
 */
export async function ensurePlatformMfaSchema(database?: QueryablePool): Promise<void> {
  if (!database && (process.env.VITEST || process.env.NODE_ENV === "test")) {
    return;
  }
  const target = database ?? (pool as unknown as QueryablePool);
  if (!target || typeof target.query !== "function" || typeof target.connect !== "function") {
    return;
  }

  const existing = verifiedByPool.get(target);
  if (existing) {
    return existing;
  }

  const pending = (async () => {
    const check = await target.query!(PLATFORM_MFA_SCHEMA_CHECK_SQL);
    const row = check.rows?.[0];
    if (!row || row.users_table !== true || isReady(row)) {
      return;
    }

    const client = await target.connect!();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '10s'");
      await client.query("SET LOCAL statement_timeout = '30s'");
      await client.query("SELECT pg_advisory_xact_lock(170239, 1)");
      const recheck = await client.query(PLATFORM_MFA_SCHEMA_CHECK_SQL);
      if (recheck.rows?.[0]?.users_table === true && !isReady(recheck.rows?.[0])) {
        await client.query(PLATFORM_MFA_SCHEMA_SQL);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  })();

  verifiedByPool.set(target, pending);
  try {
    await pending;
  } catch (error) {
    if (verifiedByPool.get(target) === pending) {
      verifiedByPool.delete(target);
    }
    throw error;
  }
}
