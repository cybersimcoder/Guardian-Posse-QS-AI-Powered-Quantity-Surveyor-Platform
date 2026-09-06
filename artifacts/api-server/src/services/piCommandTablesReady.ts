import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

let readiness: Promise<void> | undefined;

/** Lazily provisions the authoritative Pi command store in dependency order. */
export function ensurePiCommandTablesReady(): Promise<void> {
  if (readiness) return readiness;
  readiness = (async () => {
    try {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS fpe_pi_nodes (
        id SERIAL PRIMARY KEY,
        node_id TEXT NOT NULL UNIQUE,
        hostname TEXT,
        tier TEXT NOT NULL DEFAULT 'home',
        installed_pack_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        arcs_id TEXT,
        first_boot_at TIMESTAMP NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMP NOT NULL DEFAULT NOW(),
        ip_address TEXT,
        os_version TEXT,
        crta_receipt TEXT,
        orchestration_credential_hash TEXT,
        orchestration_credential_ciphertext TEXT,
        orchestration_credential_version INTEGER NOT NULL DEFAULT 1,
        last_command_sequence INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS fpe_pi_commands (
        id SERIAL PRIMARY KEY,
        command_id TEXT NOT NULL UNIQUE,
        node_id TEXT NOT NULL,
        sequence INTEGER NOT NULL,
        operation TEXT NOT NULL,
        parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'pending',
        requested_by TEXT NOT NULL,
        approval_reference TEXT NOT NULL,
        proposal_hash TEXT,
        command_hash TEXT NOT NULL,
        issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        delivered_at TIMESTAMPTZ,
        lease_token TEXT,
        lease_expires_at TIMESTAMPTZ,
        acknowledged_at TIMESTAMPTZ,
        result_summary TEXT,
        result_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(node_id,sequence)
      )`);
      await db.execute(sql`ALTER TABLE fpe_pi_nodes
        ADD COLUMN IF NOT EXISTS project_id INTEGER,
        ADD COLUMN IF NOT EXISTS project_scoped_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS project_scoped_by TEXT`);
      await db.execute(sql`DO $migration$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fpe_pi_nodes'::regclass
            AND conname='fpe_pi_nodes_project_id_fkey' AND confdeltype <> 'n') THEN
            ALTER TABLE fpe_pi_nodes DROP CONSTRAINT fpe_pi_nodes_project_id_fkey;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='fpe_pi_nodes'::regclass
            AND conname='fpe_pi_nodes_project_id_fkey') THEN
            ALTER TABLE fpe_pi_nodes ADD CONSTRAINT fpe_pi_nodes_project_id_fkey
              FOREIGN KEY(project_id) REFERENCES qs_projects(id) ON DELETE SET NULL;
          END IF;
        END $migration$`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS fpe_pi_nodes_last_seen_idx ON fpe_pi_nodes(last_seen_at)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS fpe_pi_nodes_tier_idx ON fpe_pi_nodes(tier)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS fpe_pi_nodes_project_idx ON fpe_pi_nodes(project_id)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS fpe_pi_commands_node_status_idx ON fpe_pi_commands(node_id,status)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS fpe_pi_commands_expiry_idx ON fpe_pi_commands(expires_at)`);
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS fpe_pi_commands_node_sequence_unique_idx ON fpe_pi_commands(node_id,sequence)`);
    } catch (error:any) {
      readiness = undefined;
      console.error("[pi-command-tables] readiness failed", { code:error?.code ?? "unknown", cause:error instanceof Error ? error.message : String(error) });
      throw error;
    }
  })();
  return readiness;
}