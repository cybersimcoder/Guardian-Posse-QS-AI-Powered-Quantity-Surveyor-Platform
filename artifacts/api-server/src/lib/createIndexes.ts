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

const INDEXES: { name: string; ddl: string }[] = [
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
