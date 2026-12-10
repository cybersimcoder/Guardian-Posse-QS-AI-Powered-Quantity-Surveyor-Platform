import { randomUUID } from "node:crypto";
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import { configurationFromEnvironment, verifyAurExtension, sha256 } from "@workspace/governance-documents/aur-integrity";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { AUR_SNAPSHOT_MAX_BYTES } from "./auditTrailReceipt.js";
import { captureAurVerificationBundleInTransaction } from "./aurVerification.js";
import { ensureAurCustodySchema, protectedAurBaseline } from "./aurCustody.js";
import { readAuditArchiveFile, AuditArchiveError } from "./auditEvidenceFileStore.js";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const MONITOR_LOCK = 0x4155524dn;
export const AUR_MONITOR_INTERVAL_MS = 300000;
export function unavailableAurMonitor(code: string) {
  return { state: "unavailable", checkedAt: new Date().toISOString(), continuityValid: false,
    baselineCount: 0, currentCount: 0, addedCount: 0, wholeHistoryAuthenticated: false,
    issues: [code], independentCustodyVerified: false, recipientDeliveryVerified: false };
}
function alertView(row: any) {
  return { id: row.id, code: row.code, severity: row.severity, firstSeen: new Date(row.first_seen).toISOString(),
    lastSeen: new Date(row.last_seen).toISOString(), occurrences: row.occurrences, active: row.active,
    acknowledgedAt: row.acknowledged_at ? new Date(row.acknowledged_at).toISOString() : null,
    acknowledgedBy: row.acknowledged_by ?? null, acknowledgementNote: row.acknowledgement_note ?? null };
}
function severity(code: string) {
  return ["receipt-tail-removed", "protected-prefix-changed", "current-snapshot-invalid", "protected-baseline-invalid"].includes(code)
    ? "critical" : "warning";
}
/** Called under the monitor's cross-process transaction lock. Acknowledgement never clears an active fault. */
export async function persistAurMonitorReport(tx: Transaction, baselineKey: string, report: ReturnType<typeof unavailableAurMonitor>) {
  const codes = [...new Set(report.issues)];
  // An unavailable or failed comparison cannot establish recovery of an earlier fault.
  if (report.continuityValid) await tx.execute(sql`UPDATE gp_aur_monitor_alerts SET active=false,recovered_at=now()
    WHERE active AND baseline_key=${baselineKey}
      AND code NOT IN (SELECT jsonb_array_elements_text(${JSON.stringify(codes)}::jsonb))`);
  for (const code of codes) {
    const upserted = await tx.execute(sql`INSERT INTO gp_aur_monitor_alerts(id,baseline_key,code,severity)
      VALUES(${randomUUID()},${baselineKey},${code},${severity(code)})
      ON CONFLICT(baseline_key,code) WHERE active DO UPDATE
      SET last_seen=now(),occurrences=gp_aur_monitor_alerts.occurrences+1 RETURNING occurrences`);
    if (upserted.rows[0]?.occurrences === 1) process.emitWarning(JSON.stringify({
      event: "aur.monitor.attention", code, severity: severity(code), baselineDigest: baselineKey,
      recipientDeliveryVerified: false,
    }), { code: "GP_AUR_MONITOR_ATTENTION" });
  }
  await tx.execute(sql`INSERT INTO gp_aur_monitor_runs(baseline_key,report) VALUES(${baselineKey},${JSON.stringify(report)}::jsonb)`);
}
async function lock(tx: Transaction) {
  return (await tx.execute(sql`SELECT pg_try_advisory_xact_lock(${MONITOR_LOCK}) AS acquired`)).rows[0]?.acquired === true;
}
let persistenceFailureWarned = false;
export async function runAurMonitor() {
  let baselineKey = sha256("gp.aur.unconfigured-baseline");
  try {
    await ensureAurCustodySchema();
    await ensureAuditEvidenceSchema();
    const report = await db.transaction(async tx => {
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
      await tx.execute(sql`SET LOCAL statement_timeout = '15000ms'`);
      if (!await lock(tx)) return { ...unavailableAurMonitor("another-monitor-is-running"), state: "busy" };
      let result;
      try {
        const baseline = protectedAurBaseline();
        if (!baseline) result = unavailableAurMonitor("protected-baseline-not-configured");
        else {
          baselineKey = baseline.snapshotDigest;
          // The reference and digest come from protected configuration, never the mutable DB index.
          const retained = JSON.parse((await readAuditArchiveFile(baseline.ref, AUR_SNAPSHOT_MAX_BYTES)).toString("utf8"));
          const current = await captureAurVerificationBundleInTransaction(tx);
          result = { ...verifyAurExtension(current, retained, configurationFromEnvironment(process.env), baseline.snapshotDigest),
            checkedAt: new Date().toISOString() };
        }
      } catch {
        // A SQL error aborts this transaction; outer recovery records failure in a fresh transaction.
        result = unavailableAurMonitor("baseline-source-or-key-configuration-unavailable");
      }
      await persistAurMonitorReport(tx, baselineKey, result);
      return result;
    });
    persistenceFailureWarned = false;
    return report;
  } catch {
    try {
      return await db.transaction(async tx => {
        if (!await lock(tx)) return { ...unavailableAurMonitor("another-monitor-is-running"), state: "busy" };
        const result = unavailableAurMonitor("complete-verification-unavailable");
        await persistAurMonitorReport(tx, baselineKey, result);
        persistenceFailureWarned = false;
        return result;
      });
    } catch {
      if (!persistenceFailureWarned) process.emitWarning(
        "AUR verification and durable alert storage are unavailable; no successful observation or recipient delivery was recorded.",
        { code: "GP_AUR_MONITOR_PERSISTENCE_FAILED" });
      persistenceFailureWarned = true;
      throw new AuditArchiveError(503, "Verification and durable alert storage are unavailable. No successful observation was recorded.");
    }
  }
}
export async function aurMonitorState() {
  await ensureAurCustodySchema();
  const recent = await pool.query("SELECT baseline_key,report FROM gp_aur_monitor_runs ORDER BY id DESC LIMIT 1");
  const alerts = await pool.query("SELECT * FROM gp_aur_monitor_alerts ORDER BY active DESC,(acknowledged_at IS NULL) DESC,last_seen DESC,id DESC LIMIT 101");
  const lastRun = recent.rows[0]?.report ?? null;
  let baselineConfigured = false;
  let currentBaselineKey = sha256("gp.aur.unconfigured-baseline");
  try {
    const baseline = protectedAurBaseline(); baselineConfigured = !!baseline;
    if (baseline) currentBaselineKey = baseline.snapshotDigest;
  } catch { /* visible as not configured; never infer a baseline */ }
  const age = lastRun ? Date.now() - Date.parse(lastRun.checkedAt) : null;
  return { enabled: process.env.GP_AUR_MONITOR_ENABLED === "1", baselineConfigured,
    freshness: age === null ? "not-observed" : recent.rows[0]?.baseline_key !== currentBaselineKey ||
      age < 0 || age > 2 * AUR_MONITOR_INTERVAL_MS ? "stale" : "fresh",
    lastRun, alerts: alerts.rows.slice(0, 100).map(alertView), alertsTruncated: alerts.rows.length > 100,
    limitation: "Read-only comparison against separately configured protected pins. Private retention is not independently administered WORM storage. Acknowledgement is an account action, not proof of unique human identity or external alert delivery. Native operation, protected configuration, clock and one-year capacity require site qualification." };
}
export async function acknowledgeAurMonitorAlert(id: string, email: string, note: string) {
  await ensureAurCustodySchema();
  return db.transaction(tx => acknowledgeAurMonitorAlertInTransaction(tx, id, email, note));
}
export async function acknowledgeAurMonitorAlertInTransaction(tx: Transaction, id: string, email: string, note: string) {
  const updated = await tx.execute(sql`UPDATE gp_aur_monitor_alerts SET acknowledged_at=now(),
    acknowledged_by=${email.trim().toLowerCase()},acknowledgement_note=${note}
    WHERE id=${id} AND acknowledged_at IS NULL RETURNING *`);
  const row = updated.rows[0] ?? (await tx.execute(sql`SELECT * FROM gp_aur_monitor_alerts WHERE id=${id}`)).rows[0];
  if (!row) throw new AuditArchiveError(404, "Monitor alert not found.");
  return alertView(row);
}
import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";
let timer: ReturnType<typeof setInterval> | undefined;
export function startAurMonitorScheduler() {
  // Opt-in only; no implicit native activation, new key, external notification or host repair.
  if (process.env.GP_AUR_MONITOR_ENABLED !== "1" || timer) return;
  const run = () => runAurMonitor().catch(() => {
    if (!persistenceFailureWarned) process.emitWarning("AUR monitor could not start or retain its observation.",
      { code: "GP_AUR_MONITOR_UNAVAILABLE" });
    persistenceFailureWarned = true;
  });
  backgroundNow(run); timer = backgroundInterval(run, AUR_MONITOR_INTERVAL_MS); timer.unref();
}
