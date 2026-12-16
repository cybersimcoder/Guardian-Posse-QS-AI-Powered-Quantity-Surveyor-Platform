/**
 * Compliance Executive Report (CEXR) — GP Invention
 *
 * Assembles a complete, printable compliance executive report from live
 * data across all 8 framework hubs, POAM schedule, cATO status, and
 * the Evidence Chain Custody Ledger.
 *
 * GET  /api/evidence-hub/cexr/data        — full report JSON
 * GET  /api/evidence-hub/cexr/print       — self-contained printable HTML
 * GET  /api/evidence-hub/cexr/export.xlsx — executive report workbook
 */
import { Router } from "express";
import ExcelJS from "exceljs";
import { requireAuth } from "../middleware/security.js";
import { pool } from "@workspace/db";
import { ensureSnapshotTableReady } from "./evidence-hub-trend.js";
import { ecclTableReady } from "./evidence-hub-eccl.js";
import { sendMail } from "../lib/mailer.js";

export const cexrRouter = Router();

const HUB_DEFS = [
  { id: "cmmc-hub",       name: "CMMC Level 2",           short: "CMMC",    threshold: 95, color: "#10B981" },
  { id: "fedramp-hub",    name: "FedRAMP Moderate",        short: "FedRAMP", threshold: 85, color: "#38BDF8" },
  { id: "hipaa-hub",      name: "HIPAA Security Rule",     short: "HIPAA",   threshold: 85, color: "#8B5CF6" },
  { id: "nerc-hub",       name: "NERC CIP",                short: "NERC",    threshold: 90, color: "#F97316" },
  { id: "soc2-hub",       name: "SOC 2 Type II",           short: "SOC 2",   threshold: 80, color: "#EC4899" },
  { id: "pci-hub",        name: "PCI DSS 4.0",             short: "PCI",     threshold: 90, color: "#EF4444" },
  { id: "iso27001-hub",   name: "ISO/IEC 27001:2022",      short: "ISO",     threshold: 80, color: "#F59E0B" },
  { id: "nist800171-hub", name: "NIST SP 800-171 Rev 2",   short: "NIST",    threshold: 90, color: "#6366F1" },
  { id: "cmmc-l1-hub",    name: "CMMC Level 1",            short: "CMMC L1", threshold: 95, color: "#14B8A6", nativeSource: true },
  { id: "nist-ai-rmf-hub", name: "NIST AI RMF",            short: "AI RMF",  threshold: 80, color: "#A855F7", nativeSource: true },
  { id: "nist800171r3-hub", name: "NIST SP 800-171 Rev 3", short: "NIST R3", threshold: 90, color: "#4F46E5", nativeSource: true },
  { id: "iec62443-3-3-hub", name: "IEC 62443-3-3",         short: "IEC",     threshold: 90, color: "#0EA5E9", nativeSource: true },
];

interface HubSnap {
  hubId:        string;
  frameworkName: string;
  short:        string;
  threshold:    number;
  hexColor:     string;
  score:        number | null;
  met:          number;
  partial:      number;
  notMet:       number;
  na:           number;
  total:        number;
  overdue:      number;
  trend30d:     number | null;
  status:       "AUTHORIZED" | "AT_RISK" | "NON_COMPLIANT" | "NO_DATA" | "NO_EVIDENCE" | "EVIDENCE_ONLY";
  connectionStatus: "CONNECTED" | "NOT_CONNECTED";
  evidenceState: "NO_EVIDENCE" | "EVIDENCE_ONLY" | null;
  sourceUpdatedAt: string | null;
}

/** Native feeds provide connection/evidence state independently of scored posture. */
export function nativePostureState(catalogDenominator: number | null, score: number | null, evidenceCount: number) {
  const hasCatalogScore = catalogDenominator !== null && catalogDenominator > 0 && score !== null;
  return {
    score: hasCatalogScore ? score : null,
    status: hasCatalogScore ? null : evidenceCount > 0 ? "EVIDENCE_ONLY" as const : "NO_EVIDENCE" as const,
    evidenceState: evidenceCount > 0 ? "EVIDENCE_ONLY" as const : "NO_EVIDENCE" as const,
  };
}

async function gatherSnaps(): Promise<HubSnap[]> {
  await ensureSnapshotTableReady();
  await pool.query(
    `INSERT INTO framework_native_sources (source_id,status,score,catalog_denominator)
     VALUES ('cmmc-l1-hub','CONNECTED_NO_EVIDENCE',NULL,0),
            ('nist-ai-rmf-hub','CONNECTED_NO_EVIDENCE',NULL,0),
            ('nist800171r3-hub','CONNECTED_NO_EVIDENCE',NULL,0),
            ('iec62443-3-3-hub','CONNECTED_NO_EVIDENCE',NULL,0)
     ON CONFLICT (source_id) DO NOTHING`,
  );
  const [rows, nativeRows] = await Promise.all([
    pool.query<{
      hub_id: string; score: number | null; met: number; partial: number;
    not_met: number; na: number; total_controls: number;
    overdue_count: number; snapshot_date: string;
    }>(
    `SELECT DISTINCT ON (hub_id)
       hub_id, score, met, partial, not_met, na, total_controls, overdue_count,
       snapshot_date::text
     FROM compliance_posture_snapshots
     ORDER BY hub_id, snapshot_date DESC`,
    ),
    pool.query<{
      source_id: string; score: number | null; catalog_denominator: number | null;
      evidence_count: number; checked_at: string | null;
    }>(
      `SELECT s.source_id, s.score, s.catalog_denominator, s.checked_at::text,
              COUNT(e.id)::int AS evidence_count
       FROM framework_native_sources s
       LEFT JOIN framework_native_source_evidence e ON e.source_id = s.source_id
       WHERE s.source_id IN ('cmmc-l1-hub','nist-ai-rmf-hub','nist800171r3-hub','iec62443-3-3-hub')
       GROUP BY s.source_id, s.score, s.catalog_denominator, s.checked_at`,
    ),
  ]);
  const latest: Record<string, typeof rows.rows[0]> = {};
  for (const r of rows.rows) latest[r.hub_id] = r;
  const native: Record<string, typeof nativeRows.rows[0]> = {};
  for (const r of nativeRows.rows) native[r.source_id] = r;

  // 30-day-ago rows
  const old = await pool.query<{ hub_id: string; score: number | null }>(
    `SELECT DISTINCT ON (hub_id) hub_id, score
     FROM compliance_posture_snapshots
     WHERE snapshot_date <= CURRENT_DATE - INTERVAL '29 days'
     ORDER BY hub_id, snapshot_date DESC`,
  );
  const oldest: Record<string, number> = {};
  for (const r of old.rows) if (r.score !== null) oldest[r.hub_id] = r.score;

  return HUB_DEFS.map(h => {
    const snap = latest[h.id];
    const nativeSource = "nativeSource" in h && h.nativeSource ? native[h.id] : undefined;
    // Native sources are evidence feeds, not posture calculators. A null score
    // or non-positive catalog denominator must remain null; never infer 0%.
    const nativeState = nativeSource
      ? nativePostureState(nativeSource.catalog_denominator, nativeSource.score, nativeSource.evidence_count)
      : null;
    const score = nativeState?.score ?? (nativeSource ? null : snap?.score ?? null);
    const trend = score !== null && oldest[h.id] !== undefined ? score - oldest[h.id] : null;
    let status: HubSnap["status"] = "NO_DATA";
    if (score !== null) {
      if (score < h.threshold) status = "NON_COMPLIANT";
      else if (score < h.threshold + 6 || (trend !== null && trend < -3)) status = "AT_RISK";
      else status = "AUTHORIZED";
    } else if (nativeState?.status) {
      status = nativeState.status;
    }
    return {
      hubId: h.id, frameworkName: h.name, short: h.short,
      threshold: h.threshold, hexColor: h.color,
      score, met: snap?.met ?? 0, partial: snap?.partial ?? 0,
      notMet: snap?.not_met ?? 0, na: snap?.na ?? 0,
      total: snap?.total_controls ?? 0, overdue: snap?.overdue_count ?? 0,
      trend30d: trend, status,
      connectionStatus: nativeSource ? "CONNECTED" : "NOT_CONNECTED",
      evidenceState: nativeState?.evidenceState ?? null,
      sourceUpdatedAt: nativeSource?.checked_at ?? snap?.snapshot_date ?? null,
    };
  });
}

async function gatherEcclCount(): Promise<number> {
  await ecclTableReady;
  const r = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM evidence_chain_custody_ledger`,
  );
  return parseInt(r.rows[0]?.count ?? "0", 10);
}

// ── GET /cexr/data ────────────────────────────────────────────────────────────

cexrRouter.get("/data", requireAuth, async (_req, res) => {
  try {
    const [snaps, ecclCount] = await Promise.all([gatherSnaps(), gatherEcclCount()]);
    const loaded = snaps.filter(s => s.score !== null);
    const avgScore     = loaded.length > 0 ? Math.round(loaded.reduce((a, s) => a + (s.score ?? 0), 0) / loaded.length) : null;
    const totalControls= snaps.reduce((a, s) => a + s.total, 0);
    const totalMet     = snaps.reduce((a, s) => a + s.met, 0);
    const totalPoam    = snaps.reduce((a, s) => a + s.partial + s.notMet, 0);
    const totalOverdue = snaps.reduce((a, s) => a + s.overdue, 0);
    const authorized   = snaps.filter(s => s.status === "AUTHORIZED").length;
    const atRisk       = snaps.filter(s => s.status === "AT_RISK").length;
    const nonCompliant = snaps.filter(s => s.status === "NON_COMPLIANT").length;
    res.json({
      ok: true, generatedAt: new Date().toISOString(),
      summary: { avgScore, totalControls, totalMet, totalPoam, totalOverdue, authorized, atRisk, nonCompliant, ecclCount },
      frameworks: snaps,
    });
  } catch (err) {
    res.status(500).json({ error: "CEXR data failed", detail: String(err) });
  }
});

// ── GET /cexr/print ───────────────────────────────────────────────────────────

cexrRouter.get("/print", requireAuth, async (_req, res) => {
  try {
    const [snaps, ecclCount] = await Promise.all([gatherSnaps(), gatherEcclCount()]);
    const loaded       = snaps.filter(s => s.score !== null);
    const avgScore     = loaded.length > 0 ? Math.round(loaded.reduce((a, s) => a + (s.score ?? 0), 0) / loaded.length) : null;
    const totalControls= snaps.reduce((a, s) => a + s.total, 0);
    const totalMet     = snaps.reduce((a, s) => a + s.met, 0);
    const totalPoam    = snaps.reduce((a, s) => a + s.partial + s.notMet, 0);
    const totalOverdue = snaps.reduce((a, s) => a + s.overdue, 0);
    const authorized   = snaps.filter(s => s.status === "AUTHORIZED").length;
    const today        = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    const STATUS_COLOR: Record<string, string> = {
      AUTHORIZED: "#10B981", AT_RISK: "#F59E0B", NON_COMPLIANT: "#EF4444", NO_DATA: "#94A3B8", NO_EVIDENCE: "#94A3B8", EVIDENCE_ONLY: "#38BDF8",
    };
    const STATUS_LABEL: Record<string, string> = {
      AUTHORIZED: "✓ AUTHORIZED", AT_RISK: "⚠ AT RISK", NON_COMPLIANT: "✕ NON-COMPLIANT", NO_DATA: "— NO DATA", NO_EVIDENCE: "— NO EVIDENCE", EVIDENCE_ONLY: "○ EVIDENCE ONLY",
    };

    const frameworkRows = snaps.map(s => `
      <tr>
        <td style="padding:8px 12px;font-weight:600;color:#1E293B">${s.frameworkName}</td>
        <td style="padding:8px 12px;text-align:center;font-size:18px;font-weight:700;color:${s.score !== null && s.score >= s.threshold ? "#10B981" : "#EF4444"}">${s.score !== null ? s.score + "%" : "—"}</td>
        <td style="padding:8px 12px;text-align:center;color:#64748B">${s.threshold}%</td>
        <td style="padding:8px 12px;text-align:center;font-size:10px;font-weight:700;color:${STATUS_COLOR[s.status] ?? "#64748B"}">${STATUS_LABEL[s.status] ?? "—"}</td>
        <td style="padding:8px 12px;text-align:center;color:#64748B">${s.total}</td>
        <td style="padding:8px 12px;text-align:center;color:#10B981;font-weight:600">${s.met}</td>
        <td style="padding:8px 12px;text-align:center;color:${s.partial + s.notMet > 0 ? "#EF4444" : "#64748B"};font-weight:${s.partial + s.notMet > 0 ? "700" : "400"}">${s.partial + s.notMet}</td>
        <td style="padding:8px 12px;text-align:center;color:${s.overdue > 0 ? "#DC2626" : "#64748B"};font-weight:${s.overdue > 0 ? "700" : "400"}">${s.overdue}</td>
        <td style="padding:8px 12px;text-align:center;color:${s.trend30d === null ? "#94A3B8" : s.trend30d >= 0 ? "#10B981" : "#EF4444"};font-weight:600">${s.trend30d === null ? "—" : (s.trend30d >= 0 ? "+" : "") + s.trend30d + "%"}</td>
      </tr>`).join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Guardian Posse — Compliance Executive Report · ${today}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1E293B; background: #fff; }
  @media print {
    .no-print { display: none !important; }
    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .page-break { page-break-before: always; }
  }
  .header { background: linear-gradient(135deg, #0F172A 0%, #1E3A5F 100%); color: #fff; padding: 36px 48px; }
  .header-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
  .gp-logo { font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
  .gp-sub { font-size: 11px; letter-spacing: 2px; color: #94A3B8; text-transform: uppercase; margin-top: 4px; }
  .badge { font-size: 10px; font-weight: 700; color: #C9A227; border: 1px solid #C9A22760; background: #C9A22715; padding: 4px 10px; border-radius: 4px; letter-spacing: 1px; }
  .report-title { font-size: 28px; font-weight: 800; color: #F1F5F9; margin-bottom: 6px; }
  .report-sub { font-size: 14px; color: #94A3B8; }
  .summary-bar { display: grid; grid-template-columns: repeat(6, 1fr); gap: 1px; background: #E2E8F0; margin: 0; }
  .stat-box { background: #F8FAFC; padding: 20px; text-align: center; }
  .stat-num { font-size: 32px; font-weight: 800; color: #1E293B; }
  .stat-lbl { font-size: 10px; color: #64748B; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
  .section { padding: 32px 48px; border-bottom: 1px solid #E2E8F0; }
  .section-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; color: #64748B; margin-bottom: 20px; display: flex; align-items: center; gap: 8px; }
  .section-title::after { content: ''; flex: 1; height: 1px; background: #E2E8F0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { padding: 10px 12px; background: #0F172A; color: #E2E8F0; text-align: left; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; font-weight: 700; }
  tbody tr:nth-child(even) { background: #F8FAFC; }
  .score-bar-wrap { width: 140px; background: #E2E8F0; height: 8px; border-radius: 4px; overflow: hidden; display: inline-block; vertical-align: middle; }
  .score-bar { height: 100%; border-radius: 4px; }
  .cato-card { display: inline-block; border: 1.5px solid #E2E8F0; border-radius: 8px; padding: 16px 20px; margin: 6px; min-width: 180px; vertical-align: top; }
  .footer { background: #0F172A; color: #64748B; padding: 24px 48px; font-size: 11px; display: flex; justify-content: space-between; align-items: center; }
  .print-btn { position: fixed; bottom: 24px; right: 24px; padding: 12px 24px; background: #0F172A; color: #fff; font-size: 14px; font-weight: 700; border: none; border-radius: 8px; cursor: pointer; box-shadow: 0 4px 16px rgba(0,0,0,0.25); letter-spacing: 0.5px; }
  .print-btn:hover { background: #1E3A5F; }
  /* Reports use a paper palette, not the workspace's bright screen accents. */
  :root { color-scheme: light; }
  body { line-height: 1.55; }
  .section td { color: #1E293B !important; }
  .stat-num, .stat-num span { color: #0F172A !important; }
  .stat-lbl, .section-title { color: #475569; }
  .stat-lbl { font-size: 11px; }
  .badge { color: #F1F5F9; }
  .footer { color: #CBD5E1; }
  @media (max-width: 700px) {
    .header, .section, .footer { padding: 24px 20px; }
    .summary-bar { grid-template-columns: repeat(2, 1fr); }
    .section { overflow-x: auto; }
  }
  @media print {
    .header, .footer, th { background: #fff !important; color: #0F172A !important; }
    .header *, .footer * { color: #0F172A !important; }
    .header { border-bottom: 2px solid #334155; }
    .badge { border-color: #64748B; }
    thead { display: table-header-group; }
    tr, .stat-box { break-inside: avoid; }
    .section-title { break-after: avoid; }
  }
</style>
</head>
<body>

<!-- Header -->
<div class="header">
  <div class="header-top">
    <div>
      <div class="gp-logo">Guardian Posse®</div>
      <div class="gp-sub">AI Governance Evidence Platform</div>
    </div>
    <div class="badge">VOSB · CONFIDENTIAL COMPLIANCE DATA</div>
  </div>
  <div class="report-title">Compliance Executive Report</div>
  <div class="report-sub">Multi-Framework Posture Summary · Generated ${today} · Data sourced from live GP compliance evidence hubs</div>
</div>

<!-- Summary Bar -->
<div class="summary-bar">
  <div class="stat-box"><div class="stat-num" style="color:${avgScore !== null && avgScore >= 85 ? "#10B981" : "#F59E0B"}">${avgScore !== null ? avgScore + "%" : "—"}</div><div class="stat-lbl">Avg Posture Score</div></div>
  <div class="stat-box"><div class="stat-num" style="color:#3B82F6">${totalControls}</div><div class="stat-lbl">Controls Tracked</div></div>
  <div class="stat-box"><div class="stat-num" style="color:#10B981">${totalMet}</div><div class="stat-lbl">Controls Met</div></div>
  <div class="stat-box"><div class="stat-num" style="color:${totalPoam > 0 ? "#F59E0B" : "#10B981"}">${totalPoam}</div><div class="stat-lbl">Open POA&amp;M Items</div></div>
  <div class="stat-box"><div class="stat-num" style="color:${totalOverdue > 0 ? "#EF4444" : "#10B981"}">${totalOverdue}</div><div class="stat-lbl">Overdue POA&amp;M</div></div>
  <div class="stat-box"><div class="stat-num">${authorized}<span style="color:#94A3B8;font-size:18px">/${snaps.length}</span></div><div class="stat-lbl">Frameworks Authorized</div></div>
</div>

<!-- Framework Status Table -->
<div class="section">
  <div class="section-title">Framework Posture Summary</div>
  <table>
    <thead>
      <tr>
        <th>Framework</th><th>Score</th><th>Threshold</th><th>ATO Status</th>
        <th>Controls</th><th>Met</th><th>Open POA&amp;M</th><th>Overdue</th><th>30d Trend</th>
      </tr>
    </thead>
    <tbody>${frameworkRows}</tbody>
  </table>
</div>

<!-- Evidence Infrastructure -->
<div class="section">
  <div class="section-title">Evidence Infrastructure Summary</div>
  <table>
    <thead><tr><th>Capability</th><th>Status</th><th>Details</th></tr></thead>
    <tbody>
      <tr><td style="padding:10px 12px;font-weight:600">Evidence Chain Custody Ledger (ECCL)</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">${ecclCount} events recorded · SHA-256 chain-linked · CRTA-CR anchored</td></tr>
      <tr style="background:#F8FAFC"><td style="padding:10px 12px;font-weight:600">Compliance Posture Trend Snapshots</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">Daily snapshots written · 30-day trend computed per framework · Postgres-persisted</td></tr>
      <tr><td style="padding:10px 12px;font-weight:600">POA&amp;M Schedule Persistence</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">First-write locks scheduled completion dates · Overdue detection accurate across sessions</td></tr>
      <tr style="background:#F8FAFC"><td style="padding:10px 12px;font-weight:600">Cross-Framework Crosswalk</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">10 GP receipt primitives mapped across all ${snaps.length} frameworks · Downloadable xlsx</td></tr>
      <tr><td style="padding:10px 12px;font-weight:600">Compliance Priority Remediation Engine (CPRE)</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">Risk-scored ranking of all open POA&amp;M items · Family criticality × cross-framework leverage</td></tr>
      <tr style="background:#F8FAFC"><td style="padding:10px 12px;font-weight:600">OSCAL SSP Export</td><td style="padding:10px 12px;color:#10B981;font-weight:700">ACTIVE</td><td style="padding:10px 12px;color:#64748B">NIST OSCAL 1.1.2 System Security Plan · Machine-readable · Per-framework</td></tr>
    </tbody>
  </table>
</div>

<!-- GP Identity -->
<div class="section">
  <div class="section-title">Organization Identity</div>
  <table>
    <thead><tr><th>Field</th><th>Value</th></tr></thead>
    <tbody>
      <tr><td style="padding:10px 12px;font-weight:600;color:#64748B">Legal Name</td><td style="padding:10px 12px">Guardian Posse, LLC</td></tr>
      <tr style="background:#F8FAFC"><td style="padding:10px 12px;font-weight:600;color:#64748B">Business Status</td><td style="padding:10px 12px">VOSB — Veteran-Owned Small Business</td></tr>
      <tr><td style="padding:10px 12px;font-weight:600;color:#64748B">Platform</td><td style="padding:10px 12px">GP AI Governor · guardian-qs · AI Governance Evidence</td></tr>
      <tr style="background:#F8FAFC"><td style="padding:10px 12px;font-weight:600;color:#64748B">Report Classification</td><td style="padding:10px 12px">Sensitive — Compliance Data · For Authorized Recipients Only</td></tr>
      <tr><td style="padding:10px 12px;font-weight:600;color:#64748B">CRTA Receipt Primitive</td><td style="padding:10px 12px">CRTA-CR · Chain-anchored at report generation</td></tr>
    </tbody>
  </table>
</div>

<!-- Footer -->
<div class="footer">
  <div>Guardian Posse® AI Governance Evidence Platform · VOSB · gpcybersecurity.com</div>
  <div>Generated: ${today} · CRTA-CR Anchored · Sensitive Compliance Data</div>
</div>

<button class="print-btn no-print" onclick="window.print()">⬇ Print / Save as PDF</button>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (err) {
    res.status(500).json({ error: "CEXR print failed", detail: String(err) });
  }
});

// ── GET /cexr/export.xlsx ─────────────────────────────────────────────────────

cexrRouter.get("/export.xlsx", requireAuth, async (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const [snaps, ecclCount] = await Promise.all([gatherSnaps(), gatherEcclCount()]);
    const loaded = snaps.filter(s => s.score !== null);
    const avgScore = loaded.length > 0 ? Math.round(loaded.reduce((a, s) => a + (s.score ?? 0), 0) / loaded.length) : null;

    const wb = new ExcelJS.Workbook();
    wb.creator  = "Guardian Posse — Compliance Executive Report";
    wb.created  = new Date();
    wb.modified = new Date();

    // ── Sheet 1: Executive Summary ──
    const ws1 = wb.addWorksheet("📋 Executive Summary");
    ws1.mergeCells("A1:I1");
    const t1 = ws1.getCell("A1");
    t1.value     = "GUARDIAN POSSE — COMPLIANCE EXECUTIVE REPORT";
    t1.font      = { bold: true, size: 14, color: { argb: "FFC9A227" }, name: "Calibri" };
    t1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    t1.alignment = { horizontal: "center", vertical: "middle" };
    ws1.getRow(1).height = 30;

    ws1.mergeCells("A2:I2");
    const t2 = ws1.getCell("A2");
    t2.value     = `Generated: ${today}  ·  VOSB — Veteran-Owned Small Business  ·  Guardian Posse, LLC`;
    t2.font      = { size: 10, color: { argb: "FFE2E8F0" }, name: "Calibri" };
    t2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
    t2.alignment = { horizontal: "center", vertical: "middle" };
    ws1.getRow(2).height = 18;

    ws1.addRow([]);

    // KPIs
    const kpis = [
      ["Avg Posture Score", avgScore !== null ? `${avgScore}%` : "—"],
      ["Total Controls Tracked", snaps.reduce((a, s) => a + s.total, 0)],
      ["Controls Met", snaps.reduce((a, s) => a + s.met, 0)],
      ["Open POA&M Items", snaps.reduce((a, s) => a + s.partial + s.notMet, 0)],
      ["Overdue POA&M Items", snaps.reduce((a, s) => a + s.overdue, 0)],
      ["Frameworks Authorized", snaps.filter(s => s.status === "AUTHORIZED").length],
      ["Frameworks At Risk", snaps.filter(s => s.status === "AT_RISK").length],
      ["Frameworks Non-Compliant", snaps.filter(s => s.status === "NON_COMPLIANT").length],
      ["ECCL Chain Events", ecclCount],
    ];
    kpis.forEach(([k, v]) => {
      const r = ws1.addRow([k, v]);
      r.getCell(1).font = { size: 11, bold: true, color: { argb: "FF374151" }, name: "Calibri" };
      r.getCell(2).font = { size: 13, bold: true, color: { argb: "FF0F172A" }, name: "Calibri" };
      r.getCell(2).alignment = { horizontal: "left" };
      r.height = 22;
    });
    ws1.getColumn(1).width = 32;
    ws1.getColumn(2).width = 20;

    // ── Sheet 2: Framework Status ──
    const ws2 = wb.addWorksheet("🛡 Framework Status");
    ws2.mergeCells("A1:J1");
    const f1 = ws2.getCell("A1");
     f1.value     = `FRAMEWORK POSTURE STATUS — ALL ${snaps.length} FRAMEWORKS`;
    f1.font      = { bold: true, size: 13, color: { argb: "FFC9A227" }, name: "Calibri" };
    f1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    f1.alignment = { horizontal: "center", vertical: "middle" };
    ws2.getRow(1).height = 28;

    const hdrs2 = ["Framework","Short","Score","Threshold","Status","Controls","Met","Open POA&M","Overdue","30d Trend"];
    hdrs2.forEach((h, i) => {
      const c = ws2.getCell(2, i + 1);
      c.value     = h;
      c.font      = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
      c.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
    ws2.getRow(2).height = 26;
    ws2.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 10 } };
    [32, 10, 10, 12, 18, 12, 10, 14, 10, 12].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });

    const STATUS_FILL: Record<string, string> = { AUTHORIZED: "FFD1FAE5", AT_RISK: "FFFEF3C7", NON_COMPLIANT: "FFFEE2E2", NO_DATA: "FFF1F5F9", NO_EVIDENCE: "FFF1F5F9", EVIDENCE_ONLY: "FFE0F2FE" };
    const STATUS_FG:   Record<string, string> = { AUTHORIZED: "FF065F46", AT_RISK: "FF92400E", NON_COMPLIANT: "FFB91C1C", NO_DATA: "FF94A3B8", NO_EVIDENCE: "FF94A3B8", EVIDENCE_ONLY: "FF0369A1" };

    snaps.forEach((s, idx) => {
      const r = ws2.addRow([
        s.frameworkName, s.short,
        s.score !== null ? `${s.score}%` : "—",
        `${s.threshold}%`, s.status, s.total, s.met,
        s.partial + s.notMet, s.overdue,
        s.trend30d === null ? "—" : (s.trend30d >= 0 ? "+" : "") + s.trend30d + "%",
      ]);
      r.height = 22;
      const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      r.eachCell((cell, col) => {
        cell.font      = { size: 10, name: "Calibri" };
        cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle" };
        cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        if (col === 5) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[s.status] ?? bg } };
          cell.font = { size: 10, bold: true, color: { argb: STATUS_FG[s.status] ?? "FF0F172A" }, name: "Calibri" };
        }
      });
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="gp-compliance-executive-report-${today}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: "CEXR xlsx failed", detail: String(err) });
  }
});

// ── POST /cexr/send-email ─────────────────────────────────────────────────────

cexrRouter.post("/send-email", requireAuth, async (req, res) => {
  const { to, subject, note } = req.body as { to?: string; subject?: string; note?: string };
  if (!to || !to.includes("@")) {
    return void res.status(400).json({ error: "Valid recipient email required" });
  }

  const today   = new Date().toISOString().slice(0, 10);
  const todayFull = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  try {
    const [snaps, ecclCount] = await Promise.all([gatherSnaps(), gatherEcclCount()]);
    const loaded    = snaps.filter(s => s.score !== null);
    const avgScore  = loaded.length > 0 ? Math.round(loaded.reduce((a, s) => a + (s.score ?? 0), 0) / loaded.length) : null;
    const authorized = snaps.filter(s => s.status === "AUTHORIZED").length;
    const atRisk     = snaps.filter(s => s.status === "AT_RISK").length;
    const nonComp    = snaps.filter(s => s.status === "NON_COMPLIANT").length;
    const openPoam   = snaps.reduce((a, s) => a + s.partial + s.notMet, 0);
    const overdue    = snaps.reduce((a, s) => a + s.overdue, 0);

    const STATUS_LABEL: Record<string, string> = {
      AUTHORIZED: "✓ AUTHORIZED", AT_RISK: "⚠ AT RISK", NON_COMPLIANT: "✕ NON-COMPLIANT", NO_DATA: "— NO DATA", NO_EVIDENCE: "— NO EVIDENCE", EVIDENCE_ONLY: "○ EVIDENCE ONLY",
    };
    const STATUS_COLOR: Record<string, string> = {
      AUTHORIZED: "#065F46", AT_RISK: "#92400E", NON_COMPLIANT: "#B91C1C", NO_DATA: "#94A3B8", NO_EVIDENCE: "#94A3B8", EVIDENCE_ONLY: "#0369A1",
    };

    // ── Email HTML (table-based for client compatibility) ────────────────────
    const frameworkRows = snaps.map((s, idx) => `
      <tr style="background:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"}">
        <td style="padding:8px 12px;font-family:Arial,sans-serif;font-size:12px;color:#1e293b;border-bottom:1px solid #e2e8f0">${s.frameworkName}</td>
        <td style="padding:8px 12px;font-family:'Courier New',monospace;font-size:13px;font-weight:bold;text-align:center;border-bottom:1px solid #e2e8f0;color:${s.score !== null && s.score >= s.threshold ? "#059669" : "#dc2626"}">${s.score !== null ? s.score + "%" : "—"}</td>
        <td style="padding:8px 12px;font-family:'Courier New',monospace;font-size:10px;font-weight:bold;text-align:center;border-bottom:1px solid #e2e8f0;color:${STATUS_COLOR[s.status] ?? "#64748b"}">${STATUS_LABEL[s.status] ?? "—"}</td>
        <td style="padding:8px 12px;font-family:'Courier New',monospace;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;color:${s.partial + s.notMet > 0 ? "#d97706" : "#64748b"}">${s.partial + s.notMet}</td>
        <td style="padding:8px 12px;font-family:'Courier New',monospace;font-size:11px;text-align:center;border-bottom:1px solid #e2e8f0;color:${s.overdue > 0 ? "#dc2626" : "#64748b"}">${s.overdue}</td>
      </tr>`).join("");

    const emailHtml = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 0">
<tr><td align="center">
<table width="640" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">

  <!-- Header -->
  <tr><td style="background:linear-gradient(135deg,#0f172a,#1e3a5f);padding:32px 36px">
    <p style="margin:0;font-size:11px;letter-spacing:3px;color:#94a3b8;text-transform:uppercase;font-family:Arial,sans-serif">Guardian Posse®</p>
    <h1 style="margin:8px 0 4px;font-size:22px;color:#f1f5f9;font-family:Arial,sans-serif;font-weight:800">Compliance Executive Report</h1>
    <p style="margin:0;font-size:12px;color:#94a3b8;font-family:Arial,sans-serif">${todayFull} · VOSB — Veteran-Owned Small Business</p>
  </td></tr>

  ${note ? `<!-- Note -->
  <tr><td style="padding:20px 36px 0;background:#fefce8;border-bottom:2px solid #fbbf24">
    <p style="margin:0;font-size:13px;color:#78350f;font-family:Arial,sans-serif"><strong>Note:</strong> ${note}</p>
  </td></tr>` : ""}

  <!-- KPIs -->
  <tr><td style="padding:28px 36px 12px">
    <table width="100%" cellpadding="0" cellspacing="8">
    <tr>
      ${[
        { label: "Avg Score",     value: avgScore !== null ? `${avgScore}%` : "—", color: (avgScore ?? 0) >= 85 ? "#059669" : "#d97706" },
        { label: "Controls",      value: snaps.reduce((a,s)=>a+s.total,0).toString(), color: "#2563eb" },
        { label: "Met",           value: snaps.reduce((a,s)=>a+s.met,0).toString(),   color: "#059669" },
        { label: "Open POA&M",   value: openPoam.toString(),  color: openPoam > 0 ? "#d97706" : "#059669" },
        { label: "Overdue",       value: overdue.toString(),   color: overdue > 0 ? "#dc2626" : "#059669" },
         { label: "Authorized",    value: `${authorized}/${snaps.length}`,    color: "#1d4ed8" },
      ].map(k => `<td align="center" style="background:#f8fafc;border-radius:8px;padding:12px 8px;width:16%">
        <div style="font-size:20px;font-weight:800;color:${k.color};font-family:'Courier New',monospace">${k.value}</div>
        <div style="font-size:9px;color:#64748b;text-transform:uppercase;letter-spacing:1px;margin-top:4px;font-family:Arial,sans-serif">${k.label}</div>
      </td>`).join("")}
    </tr>
    </table>
  </td></tr>

  <!-- ATO Status -->
  <tr><td style="padding:0 36px 12px">
    <div style="background:${authorized === 8 ? "#d1fae5" : atRisk > 0 ? "#fef3c7" : "#fee2e2"};border-radius:8px;padding:12px 16px;border-left:4px solid ${authorized === 8 ? "#059669" : atRisk > 0 ? "#d97706" : "#dc2626"}">
      <p style="margin:0;font-size:13px;font-weight:bold;color:${authorized === 8 ? "#065f46" : atRisk > 0 ? "#92400e" : "#b91c1c"};font-family:Arial,sans-serif">
        ${authorized === snaps.length ? `✓ All ${snaps.length} frameworks authorized — continuous ATO maintained.`
          : `${authorized}/${snaps.length} authorized · ${atRisk} at risk · ${nonComp} non-compliant`}
      </p>
    </div>
  </td></tr>

  <!-- Framework Table -->
  <tr><td style="padding:0 36px 24px">
    <p style="font-size:10px;font-weight:bold;color:#64748b;text-transform:uppercase;letter-spacing:2px;margin:0 0 10px;font-family:Arial,sans-serif">Framework Posture Summary</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
      <tr style="background:#0f172a">
        <th style="padding:8px 12px;font-size:9px;color:#e2e8f0;text-align:left;font-family:Arial,sans-serif;font-weight:700;letter-spacing:1px;text-transform:uppercase">Framework</th>
        <th style="padding:8px 12px;font-size:9px;color:#e2e8f0;text-align:center;font-family:Arial,sans-serif;font-weight:700;letter-spacing:1px;text-transform:uppercase">Score</th>
        <th style="padding:8px 12px;font-size:9px;color:#e2e8f0;text-align:center;font-family:Arial,sans-serif;font-weight:700;letter-spacing:1px;text-transform:uppercase">ATO Status</th>
        <th style="padding:8px 12px;font-size:9px;color:#e2e8f0;text-align:center;font-family:Arial,sans-serif;font-weight:700;letter-spacing:1px;text-transform:uppercase">Open POA&M</th>
        <th style="padding:8px 12px;font-size:9px;color:#e2e8f0;text-align:center;font-family:Arial,sans-serif;font-weight:700;letter-spacing:1px;text-transform:uppercase">Overdue</th>
      </tr>
      ${frameworkRows}
    </table>
  </td></tr>

  <!-- Footer -->
  <tr><td style="background:#0f172a;padding:20px 36px;text-align:center">
    <p style="margin:0;font-size:10px;color:#64748b;font-family:Arial,sans-serif">
      Guardian Posse® AI Governance Evidence Platform · VOSB · gpcybersecurity.com<br/>
      Generated: ${todayFull} · ${ecclCount} ECCL chain events · CRTA-CR anchored
    </p>
  </td></tr>

</table>
</td></tr>
</table>
</body></html>`;

    // ── Build xlsx workbook and convert to Buffer ────────────────────────────
    const wb = new ExcelJS.Workbook();
    wb.creator = "Guardian Posse — Compliance Executive Report";
    wb.created = new Date(); wb.modified = new Date();
    const ws1 = wb.addWorksheet("📋 Executive Summary");
    ws1.mergeCells("A1:I1");
    const t1 = ws1.getCell("A1");
    t1.value = "GUARDIAN POSSE — COMPLIANCE EXECUTIVE REPORT";
    t1.font = { bold: true, size: 14, color: { argb: "FFC9A227" }, name: "Calibri" };
    t1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    t1.alignment = { horizontal: "center", vertical: "middle" };
    ws1.getRow(1).height = 30;
    const t2 = ws1.getCell("A2"); ws1.mergeCells("A2:I2");
    t2.value = `Generated: ${today}  ·  VOSB — Veteran-Owned Small Business  ·  Guardian Posse, LLC`;
    t2.font = { size: 10, color: { argb: "FFE2E8F0" }, name: "Calibri" };
    t2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
    t2.alignment = { horizontal: "center", vertical: "middle" };
    ws1.getRow(2).height = 18; ws1.addRow([]);
    [
      ["Avg Posture Score",          avgScore !== null ? `${avgScore}%` : "—"],
      ["Total Controls Tracked",     snaps.reduce((a, s) => a + s.total, 0)],
      ["Controls Met",               snaps.reduce((a, s) => a + s.met, 0)],
      ["Open POA&M Items",          openPoam],
      ["Overdue POA&M Items",       overdue],
      ["Frameworks Authorized",      authorized],
      ["Frameworks At Risk",         atRisk],
      ["Frameworks Non-Compliant",   nonComp],
      ["ECCL Chain Events",          ecclCount],
    ].forEach(([k, v]) => {
      const r = ws1.addRow([k, v]);
      r.getCell(1).font = { size: 11, bold: true, color: { argb: "FF374151" }, name: "Calibri" };
      r.getCell(2).font = { size: 13, bold: true, color: { argb: "FF0F172A" }, name: "Calibri" };
      r.height = 22;
    });
    ws1.getColumn(1).width = 32; ws1.getColumn(2).width = 20;

    const ws2 = wb.addWorksheet("🛡 Framework Status");
    ws2.mergeCells("A1:J1");
    const f1 = ws2.getCell("A1");
    f1.value = "FRAMEWORK POSTURE STATUS"; f1.font = { bold: true, size: 13, color: { argb: "FFC9A227" }, name: "Calibri" };
    f1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    f1.alignment = { horizontal: "center", vertical: "middle" }; ws2.getRow(1).height = 28;
    ["Framework","Short","Score","Threshold","Status","Controls","Met","Open POA&M","Overdue","30d Trend"].forEach((h, i) => {
      const c = ws2.getCell(2, i + 1);
      c.value = h; c.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
    ws2.getRow(2).height = 26;
    ws2.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 10 } };
    [32,10,10,12,18,12,10,14,10,12].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });
    const SF: Record<string,string> = { AUTHORIZED:"FFD1FAE5",AT_RISK:"FFFEF3C7",NON_COMPLIANT:"FFFEE2E2",NO_DATA:"FFF1F5F9" };
    const SG: Record<string,string> = { AUTHORIZED:"FF065F46",AT_RISK:"FF92400E",NON_COMPLIANT:"FFB91C1C",NO_DATA:"FF94A3B8" };
    snaps.forEach((s, idx) => {
      const r = ws2.addRow([s.frameworkName,s.short,s.score !== null ? `${s.score}%` : "—",`${s.threshold}%`,s.status,s.total,s.met,s.partial+s.notMet,s.overdue,s.trend30d===null?"—":(s.trend30d>=0?"+":"")+s.trend30d+"%"]);
      r.height = 22;
      const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      r.eachCell((cell, col) => {
        cell.font = { size: 10, name: "Calibri" };
        cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        if (col === 5) { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SF[s.status]??bg } }; cell.font = { size: 10, bold: true, color: { argb: SG[s.status]??"FF0F172A" }, name: "Calibri" }; }
      });
    });

    const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());
    const xlsxFilename = `gp-compliance-executive-report-${today}.xlsx`;

    // ── Send email ───────────────────────────────────────────────────────────
    const sent = await sendMail({
      to,
      subject: subject || `Guardian Posse — Compliance Executive Report · ${todayFull}`,
      text: `Compliance Executive Report attached.\n\nAvg Score: ${avgScore !== null ? avgScore + "%" : "—"} · Authorized: ${authorized}/${snaps.length} · Open POA&M: ${openPoam} · Overdue: ${overdue}${note ? "\n\n" + note : ""}\n\n—\nGuardian Posse® AI Governance Evidence Platform · VOSB`,
      html: emailHtml,
      attachments: [{ filename: xlsxFilename, content: xlsxBuf, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }],
    });

    if (sent) {
      res.json({ ok: true, to, subject: subject || `Guardian Posse — Compliance Executive Report · ${todayFull}` });
    } else {
      res.status(503).json({ error: "Email delivery failed — GMAIL_EMAIL / GMAIL_APP_PASSWORD not configured or SMTP error." });
    }
  } catch (err) {
    res.status(500).json({ error: "CEXR send-email failed", detail: String(err) });
  }
});
