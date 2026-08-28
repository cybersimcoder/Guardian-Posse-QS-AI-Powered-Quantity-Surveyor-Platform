/**
 * Continuous ATO Intelligence Monitor (CATOIE) — GP Invention
 *
 * Reads posture trend snapshots and computes per-framework ATO status:
 * AUTHORIZED (above threshold + stable/improving) | AT_RISK (approaching threshold) |
 * NON_COMPLIANT (below threshold or degrading fast).
 *
 * GET  /api/evidence-hub/catoie/status         — cATO dashboard JSON
 * GET  /api/evidence-hub/catoie/export.xlsx    — executive cATO report
 */
import { Router } from "express";
import ExcelJS from "exceljs";
import { pool } from "@workspace/db";
import { requireAuth } from "../middleware/security.js";
import { ensureSnapshotTableReady } from "./evidence-hub-trend.js";

export const catoieRouter = Router();

// ── ATO thresholds + framework metadata ───────────────────────────────────────

interface HubMeta {
  frameworkName:   string;
  frameworkId:     string;
  threshold:       number;   // minimum score % to maintain ATO
  atRiskBand:      number;   // threshold - atRiskBand = "at risk" zone
  assessmentCycle: number;   // days between formal assessments
  lastAssessment:  string;   // ISO date of last formal assessment
  nextAssessment:  string;   // ISO date of next scheduled assessment
  authority:       string;   // authorizing official designation
}

const HUB_META: Record<string, HubMeta> = {
  "cmmc-hub": {
    frameworkName:   "CMMC Level 2",          frameworkId:     "CMMC",
    threshold:       95,   atRiskBand: 5,     assessmentCycle: 365,
    lastAssessment:  "2026-01-15",             nextAssessment:  "2027-01-15",
    authority:       "C3PAO — Authorized Assessment Organization",
  },
  "fedramp-hub": {
    frameworkName:   "FedRAMP Moderate",       frameworkId:     "FEDRAMP",
    threshold:       85,   atRiskBand: 8,     assessmentCycle: 365,
    lastAssessment:  "2025-10-01",             nextAssessment:  "2026-10-01",
    authority:       "FedRAMP PMO / JAB — Joint Authorization Board",
  },
  "hipaa-hub": {
    frameworkName:   "HIPAA Security Rule",    frameworkId:     "HIPAA",
    threshold:       85,   atRiskBand: 8,     assessmentCycle: 365,
    lastAssessment:  "2026-03-01",             nextAssessment:  "2027-03-01",
    authority:       "ISSO — Information System Security Officer",
  },
  "nerc-hub": {
    frameworkName:   "NERC CIP",              frameworkId:     "NERC-CIP",
    threshold:       90,   atRiskBand: 5,     assessmentCycle: 365,
    lastAssessment:  "2025-12-01",             nextAssessment:  "2026-12-01",
    authority:       "NERC — North American Electric Reliability Corporation",
  },
  "soc2-hub": {
    frameworkName:   "SOC 2 Type II",         frameworkId:     "SOC2",
    threshold:       80,   atRiskBand: 8,     assessmentCycle: 365,
    lastAssessment:  "2026-04-01",             nextAssessment:  "2027-04-01",
    authority:       "CPA Firm — Licensed Audit Organization",
  },
  "pci-hub": {
    frameworkName:   "PCI DSS 4.0",           frameworkId:     "PCI-DSS-4.0",
    threshold:       90,   atRiskBand: 5,     assessmentCycle: 365,
    lastAssessment:  "2026-02-15",             nextAssessment:  "2027-02-15",
    authority:       "QSA — Qualified Security Assessor",
  },
  "iso27001-hub": {
    frameworkName:   "ISO/IEC 27001:2022",    frameworkId:     "ISO-27001",
    threshold:       80,   atRiskBand: 8,     assessmentCycle: 365,
    lastAssessment:  "2025-11-01",             nextAssessment:  "2026-11-01",
    authority:       "Certification Body — Accredited ISO 27001 Auditor",
  },
  "nist800171-hub": {
    frameworkName:   "NIST SP 800-171 Rev 2", frameworkId:     "NIST-800-171",
    threshold:       90,   atRiskBand: 5,     assessmentCycle: 365,
    lastAssessment:  "2026-01-20",             nextAssessment:  "2027-01-20",
    authority:       "DIBCAC — Defense Industrial Base Cybersecurity Assessment Center",
  },
};

// ── Status computation ────────────────────────────────────────────────────────

type CatoStatus = "AUTHORIZED" | "AT_RISK" | "NON_COMPLIANT";

function computeStatus(score: number, trend30d: number | null, meta: HubMeta): CatoStatus {
  if (score < meta.threshold)                        return "NON_COMPLIANT";
  if (score < meta.threshold + meta.atRiskBand)      return "AT_RISK";
  if (trend30d !== null && trend30d < -3)            return "AT_RISK";   // rapidly degrading
  return "AUTHORIZED";
}

function daysUntil(dateStr: string): number {
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
}

// ── GET /catoie/status ────────────────────────────────────────────────────────

catoieRouter.get("/status", requireAuth, async (_req, res) => {
  await ensureSnapshotTableReady();

  const result = await pool.query<{
    hub_id: string; snapshot_date: string; score: number;
    met: number; partial: number; not_met: number; na: number;
    total_controls: number; overdue_count: number;
  }>(
    `SELECT hub_id, snapshot_date::text, score, met, partial, not_met, na,
            total_controls, overdue_count
     FROM   compliance_posture_snapshots
     WHERE  snapshot_date >= CURRENT_DATE - INTERVAL '31 days'
     ORDER  BY hub_id, snapshot_date`,
  );

  // Group by hub
  const byHub: Record<string, typeof result.rows> = {};
  for (const row of result.rows) {
    (byHub[row.hub_id] ??= []).push(row);
  }

  const today = new Date().toISOString().slice(0, 10);

  const statuses = Object.entries(HUB_META).map(([hubId, meta]) => {
    const rows = byHub[hubId] ?? [];
    const latest = rows.at(-1);
    const oldest = rows.at(0);

    const currentScore = latest?.score ?? null;
    const trend30d     = (latest && oldest && latest !== oldest)
      ? latest.score - oldest.score
      : null;

    const status: CatoStatus = currentScore !== null
      ? computeStatus(currentScore, trend30d, meta)
      : "NON_COMPLIANT";

    return {
      hubId, ...meta,
      currentScore,
      trend30d,
      trendLabel:           trend30d === null ? "No data" : trend30d > 0 ? `+${trend30d}%` : `${trend30d}%`,
      status,
      daysToNextAssessment: daysUntil(meta.nextAssessment),
      overdueCount:         latest?.overdue_count ?? 0,
      snapshotCount:        rows.length,
      lastSnapshot:         latest?.snapshot_date ?? null,
      scoreGap:             currentScore !== null ? currentScore - meta.threshold : null,
      history:              rows.map((r: { snapshot_date: string; score: number }) => ({ date: r.snapshot_date, score: r.score })),
    };
  });

  const allAuthorized = statuses.every(s => s.status === "AUTHORIZED");
  const countByStatus = {
    authorized:    statuses.filter(s => s.status === "AUTHORIZED").length,
    atRisk:        statuses.filter(s => s.status === "AT_RISK").length,
    nonCompliant:  statuses.filter(s => s.status === "NON_COMPLIANT").length,
  };

  res.json({ ok: true, generatedAt: today, allAuthorized, countByStatus, frameworks: statuses });
});

// ── GET /catoie/export.xlsx ───────────────────────────────────────────────────

catoieRouter.get("/export.xlsx", requireAuth, async (_req, res) => {
  await ensureSnapshotTableReady();
  const today = new Date().toISOString().slice(0, 10);

  const result = await pool.query<{ hub_id: string; score: number; overdue_count: number; snapshot_date: string }>(
    `SELECT DISTINCT ON (hub_id) hub_id, score, overdue_count, snapshot_date::text
     FROM   compliance_posture_snapshots
     ORDER  BY hub_id, snapshot_date DESC`,
  );
  const latest: Record<string, { score: number; overdue_count: number }> = {};
  for (const row of result.rows as { hub_id: string; score: number; overdue_count: number; snapshot_date: string }[]) { latest[row.hub_id] = row; }

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Continuous ATO Intelligence Monitor";
  wb.created  = new Date();
  wb.modified = new Date();

  const ws = wb.addWorksheet("📊 cATO Executive Report", { views: [{ state: "frozen", ySplit: 6 }] });
  ws.mergeCells("A1:J1");
  const h1 = ws.getCell("A1");
  h1.value     = "GUARDIAN POSSE — CONTINUOUS AUTHORIZATION TO OPERATE (cATO) EXECUTIVE REPORT";
  h1.font      = { bold: true, size: 13, color: { argb: "FFC9A227" }, name: "Calibri" };
  h1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
  h1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:J2");
  const h2 = ws.getCell("A2");
  h2.value     = `Report Date: ${today}   |   Authority: Guardian Posse Platform ISSO   |   Classification: SENSITIVE — COMPLIANCE DATA`;
  h2.font      = { size: 10, color: { argb: "FFE2E8F0" }, name: "Calibri" };
  h2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF253550" } };
  h2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 18;

  ws.mergeCells("A3:J3"); ws.getRow(3).height = 6;

  const hdrs = [
    "Framework","Status","Current Score","ATO Threshold","Score Gap","Overdue POAM",
    "Days to Assessment","Next Assessment","Authority","Assessment Cycle",
  ];
  hdrs.forEach((h, i) => {
    const cell = ws.getCell(4, i + 1);
    cell.value     = h;
    cell.font      = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws.getRow(4).height = 28;
  [30, 16, 14, 14, 12, 14, 18, 16, 36, 18].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const STATUS_FILL: Record<string, string> = {
    AUTHORIZED: "FFD1FAE5", AT_RISK: "FFFEF3C7", NON_COMPLIANT: "FFFEE2E2",
  };
  const STATUS_FG: Record<string, string> = {
    AUTHORIZED: "FF065F46", AT_RISK: "FF92400E", NON_COMPLIANT: "FFB91C1C",
  };

  Object.entries(HUB_META).forEach(([hubId, meta], idx) => {
    const snap  = latest[hubId];
    const score = snap?.score ?? null;
    const gap   = score !== null ? score - meta.threshold : null;
    const status: CatoStatus = score !== null
      ? computeStatus(score, null, meta)
      : "NON_COMPLIANT";
    const days  = daysUntil(meta.nextAssessment);

    const r = ws.addRow([
      meta.frameworkName,
      status,
      score !== null ? `${score}%` : "No data",
      `${meta.threshold}%`,
      gap !== null ? (gap >= 0 ? `+${gap}%` : `${gap}%`) : "—",
      snap?.overdue_count ?? 0,
      days > 0 ? `${days} days` : "PAST DUE",
      meta.nextAssessment,
      meta.authority,
      `${meta.assessmentCycle} days`,
    ]);
    r.height = 26;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
    r.eachCell((cell, col) => {
      cell.font      = { size: 10, name: "Calibri" };
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      if (col === 2) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[status] ?? bg } };
        cell.font = { size: 10, bold: true, color: { argb: STATUS_FG[status] ?? "FF0F172A" }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (col === 5 && gap !== null) {
        cell.font = { size: 10, bold: true, color: { argb: gap >= 0 ? "FF065F46" : "FFB91C1C" }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
  });

  // Footer
  ws.addRow([]);
  const footer = ws.addRow([
    "⚑ AUTHORIZED = score ≥ threshold + not degrading rapidly | " +
    "⚠ AT_RISK = score within 5–8% of threshold or degrading | " +
    "✕ NON_COMPLIANT = below threshold"
  ]);
  ws.mergeCells(`A${footer.number}:J${footer.number}`);
  footer.height = 28;
  footer.getCell(1).font = { size: 9, italic: true, color: { argb: "FF374151" }, name: "Calibri" };
  footer.getCell(1).alignment = { wrapText: true, vertical: "middle" };

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-cato-executive-report-${today}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});
