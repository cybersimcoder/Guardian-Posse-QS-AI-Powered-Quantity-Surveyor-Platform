/**
 * Production DB index setup — runs once at startup, fully idempotent.
 *
 * Every pro-tool query does WHERE project_id = ? across 11 tables.
 * Postgres FK constraints do NOT auto-create indexes on the referencing column,
 * so without these every lookup is a full sequential scan.
 *
 * CREATE INDEX IF NOT EXISTS is additive-only — safe to run on every boot.
 */

import { pool } from "@workspace/db";

// Idempotent table DDL for new features that ship without a formal migration.
// CREATE TABLE IF NOT EXISTS is safe on every boot — additive only.
const TABLES: { name: string; ddl: string }[] = [
  {
    name: "qs_project_calc_pins",
    ddl: `CREATE TABLE IF NOT EXISTS qs_project_calc_pins (
      id          SERIAL PRIMARY KEY,
      project_id  INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      calc_path   TEXT    NOT NULL,
      label       TEXT,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      pinned_by   TEXT,
      pinned_at   TIMESTAMP NOT NULL DEFAULT NOW()
    )`,
  },
];

const INDEXES: { name: string; ddl: string }[] = [
  // Project calc pins: unique (project_id, calc_path); lookup by project
  { name: "qs_project_calc_pins_unique",       ddl: "CREATE UNIQUE INDEX IF NOT EXISTS qs_project_calc_pins_unique       ON qs_project_calc_pins (project_id, calc_path)" },
  { name: "qs_project_calc_pins_project_idx",  ddl: "CREATE INDEX IF NOT EXISTS qs_project_calc_pins_project_idx        ON qs_project_calc_pins (project_id, sort_order)" },
  // ── Pro tool tables ───────────────────────────────────────────────────────
  { name: "qs_boq_items_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_boq_items_project_id_idx        ON qs_boq_items       (project_id)" },
  { name: "qs_risk_register_project_id_idx",     ddl: "CREATE INDEX IF NOT EXISTS qs_risk_register_project_id_idx     ON qs_risk_register    (project_id)" },
  { name: "qs_loop_datasheets_project_id_idx",   ddl: "CREATE INDEX IF NOT EXISTS qs_loop_datasheets_project_id_idx   ON qs_loop_datasheets  (project_id)" },
  { name: "qs_tag_register_project_id_idx",      ddl: "CREATE INDEX IF NOT EXISTS qs_tag_register_project_id_idx      ON qs_tag_register     (project_id)" },
  { name: "qs_loop_performance_project_id_idx",  ddl: "CREATE INDEX IF NOT EXISTS qs_loop_performance_project_id_idx  ON qs_loop_performance (project_id)" },
  { name: "qs_motor_assets_project_id_idx",      ddl: "CREATE INDEX IF NOT EXISTS qs_motor_assets_project_id_idx      ON qs_motor_assets     (project_id)" },
  { name: "qs_oee_records_project_id_idx",       ddl: "CREATE INDEX IF NOT EXISTS qs_oee_records_project_id_idx       ON qs_oee_records      (project_id)" },
  // EVM: also index period_date for S-curve ordering
  { name: "qs_evm_snapshots_project_id_idx",     ddl: "CREATE INDEX IF NOT EXISTS qs_evm_snapshots_project_id_idx     ON qs_evm_snapshots    (project_id)" },
  { name: "qs_evm_snapshots_period_date_idx",    ddl: "CREATE INDEX IF NOT EXISTS qs_evm_snapshots_period_date_idx    ON qs_evm_snapshots    (project_id, period_date)" },
  { name: "qs_change_log_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_change_log_project_id_idx        ON qs_change_log       (project_id)" },
  { name: "qs_cyber_findings_project_id_idx",    ddl: "CREATE INDEX IF NOT EXISTS qs_cyber_findings_project_id_idx    ON qs_cyber_findings   (project_id)" },
  { name: "qs_compliance_checks_project_id_idx", ddl: "CREATE INDEX IF NOT EXISTS qs_compliance_checks_project_id_idx ON qs_compliance_checks(project_id)" },
  // Photos: project_id + analysis_status (used in photo intelligence filter)
  { name: "qs_photos_project_id_idx",            ddl: "CREATE INDEX IF NOT EXISTS qs_photos_project_id_idx            ON qs_photos           (project_id)" },
  { name: "qs_photos_analysis_status_idx",       ddl: "CREATE INDEX IF NOT EXISTS qs_photos_analysis_status_idx       ON qs_photos           (project_id, analysis_status)" },
  // Calendar events
  { name: "qs_calendar_events_project_id_idx",   ddl: "CREATE INDEX IF NOT EXISTS qs_calendar_events_project_id_idx   ON qs_calendar_events  (project_id, date)" },
  // Audit logs: time-range queries by user
  { name: "qs_audit_logs_created_at_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_created_at_idx        ON qs_audit_logs       (created_at DESC)" },
  { name: "qs_audit_logs_user_email_idx",        ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_user_email_idx        ON qs_audit_logs       (user_email, created_at DESC)" },
  // Compliance trail filters: per-project event lookup keyed by metadata.projectId,
  // ordered by createdAt DESC, restricted to compliance:* event types. Partial
  // index keeps it small since compliance events are a fraction of audit volume.
  { name: "qs_audit_logs_compliance_project_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_compliance_project_idx ON qs_audit_logs ((metadata->>'projectId'), created_at DESC) WHERE event_type LIKE 'compliance:%'" },
  // Event-type prefix scan for /compliance-events?type=compliance:wo etc.
  { name: "qs_audit_logs_event_type_created_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_event_type_created_idx ON qs_audit_logs (event_type, created_at DESC)" },
  // GIN over metadata.regulations array so the ?reg=<id> filter
  // (metadata->'regulations' ? '<id>') uses an index instead of a full scan.
  { name: "qs_audit_logs_metadata_regulations_gin_idx",
    ddl: "CREATE INDEX IF NOT EXISTS qs_audit_logs_metadata_regulations_gin_idx ON qs_audit_logs USING GIN ((metadata->'regulations'))" },
  // Leads + user sessions: lookup by email
  { name: "leads_email_idx",                     ddl: "CREATE INDEX IF NOT EXISTS leads_email_idx                      ON leads               (email)" },
  { name: "user_sessions_email_idx",             ddl: "CREATE INDEX IF NOT EXISTS user_sessions_email_idx              ON user_sessions        (email, created_at DESC)" },
  // Projects: lookup by owner
  { name: "qs_projects_owner_email_idx",         ddl: "CREATE INDEX IF NOT EXISTS qs_projects_owner_email_idx          ON qs_projects          (owner_email)" },
  { name: "qs_projects_client_name_idx",         ddl: "CREATE INDEX IF NOT EXISTS qs_projects_client_name_idx          ON qs_projects          (client_name)" },
  // Calc sessions: lookup by project (cross-platform Kojie Tools → Guardian QS bridge)
  { name: "calc_sessions_project_id_idx",        ddl: "CREATE INDEX IF NOT EXISTS calc_sessions_project_id_idx         ON calc_sessions        (project_id, created_at DESC)" },
  { name: "marssim_rwp_permits_project_id_idx",  ddl: "CREATE INDEX IF NOT EXISTS marssim_rwp_permits_project_id_idx   ON marssim_rwp_permits  (project_id, created_at DESC)" },
];

export async function createIndexes(): Promise<void> {
  const client = await pool.connect();
  try {
    for (const { name, ddl } of TABLES) {
      await client.query(ddl);
      console.log(`[DB] table ready: ${name}`);
    }
    for (const { name, ddl } of INDEXES) {
      await client.query(ddl);
      console.log(`[DB] index ready: ${name}`);
    }
  } catch (err: any) {
    // Non-fatal — log and continue. App still works; just without the index.
    console.warn("[DB] index creation warning:", err?.message);
  } finally {
    client.release();
  }
}
