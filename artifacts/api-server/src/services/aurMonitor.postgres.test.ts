import { describe, expect, it } from "vitest";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { persistAurMonitorReport, acknowledgeAurMonitorAlertInTransaction, unavailableAurMonitor } from "./aurMonitor.js";
describe.runIf(!!process.env.DATABASE_URL && process.env.REPLIT_DEPLOYMENT !== "1")("durable monitor incidents in disposable PostgreSQL tables", () => {
  it("coalesces failures, preserves first acknowledgement, records recovery and reopens recurrence without hiding old baselines", async () => {
    await db.transaction(async tx => {
      await tx.execute(sql`CREATE TEMP TABLE gp_aur_monitor_runs(id BIGSERIAL PRIMARY KEY,baseline_key TEXT,report JSONB) ON COMMIT DROP`);
      await tx.execute(sql`CREATE TEMP TABLE gp_aur_monitor_alerts(id UUID PRIMARY KEY,baseline_key TEXT,code TEXT,severity TEXT,
        first_seen TIMESTAMPTZ DEFAULT now(),last_seen TIMESTAMPTZ DEFAULT now(),occurrences INTEGER DEFAULT 1,
        active BOOLEAN DEFAULT true,recovered_at TIMESTAMPTZ,acknowledged_at TIMESTAMPTZ,acknowledged_by TEXT,acknowledgement_note TEXT) ON COMMIT DROP`);
      await tx.execute(sql`CREATE UNIQUE INDEX aur_monitor_fixture_active_idx ON gp_aur_monitor_alerts(baseline_key,code) WHERE active`);
      const report = unavailableAurMonitor("receipt-tail-removed");
      await persistAurMonitorReport(tx, "a".repeat(64), report);
      await persistAurMonitorReport(tx, "a".repeat(64), report);
      const first = (await tx.execute(sql`SELECT * FROM gp_aur_monitor_alerts`)).rows[0];
      expect(first.occurrences).toBe(2); expect(first.severity).toBe("critical");
      const acknowledged = await acknowledgeAurMonitorAlertInTransaction(tx, String(first.id), "reviewer@example.invalid", "Investigating the retained evidence.");
      expect(acknowledged.active).toBe(true);
      await acknowledgeAurMonitorAlertInTransaction(tx, String(first.id), "other@example.invalid", "Must not replace the first acknowledgement.");
      await persistAurMonitorReport(tx, "a".repeat(64), report);
      const unchanged = (await tx.execute(sql`SELECT * FROM gp_aur_monitor_alerts`)).rows[0];
      expect(unchanged.occurrences).toBe(3); expect(unchanged.acknowledged_by).toBe("reviewer@example.invalid");
      await persistAurMonitorReport(tx, "a".repeat(64), unavailableAurMonitor("baseline-source-or-key-configuration-unavailable"));
      expect((await tx.execute(sql`SELECT active FROM gp_aur_monitor_alerts WHERE id=${first.id}`)).rows[0].active).toBe(true);
      const healthy = { ...report, state: "continuity-verified", continuityValid: true, issues: [] };
      await persistAurMonitorReport(tx, "b".repeat(64), healthy);
      expect((await tx.execute(sql`SELECT active FROM gp_aur_monitor_alerts WHERE id=${first.id}`)).rows[0].active).toBe(true);
      await persistAurMonitorReport(tx, "a".repeat(64), healthy);
      expect((await tx.execute(sql`SELECT active FROM gp_aur_monitor_alerts WHERE id=${first.id}`)).rows[0].active).toBe(false);
      await persistAurMonitorReport(tx, "a".repeat(64), report);
      const reopened = (await tx.execute(sql`SELECT * FROM gp_aur_monitor_alerts WHERE active`)).rows;
      expect(reopened.length).toBe(1); expect(reopened[0].id).not.toBe(first.id);
      expect(reopened[0].acknowledged_at).toBeNull();
    });
  });
});
