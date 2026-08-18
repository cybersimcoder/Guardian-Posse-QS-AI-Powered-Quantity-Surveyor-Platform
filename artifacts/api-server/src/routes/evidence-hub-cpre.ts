/**
 * Compliance Priority Remediation Engine (CPRE) — GP Invention
 *
 * Ranks every open POAM item across all 8 evidence hubs by a risk score
 * that combines: control-family criticality weight × cross-framework leverage
 * × status severity × days-since-opened penalty.
 *
 * GET  /api/evidence-hub/cpre/items           — ranked JSON list
 * GET  /api/evidence-hub/cpre/export.xlsx     — prioritized remediation workbook
 */
import { Router } from "express";
import ExcelJS from "exceljs";
import { requireAuth } from "../middleware/security.js";

export const cpreRouter = Router();

// ── Family criticality weights (higher = more critical) ───────────────────────

const FAMILY_WEIGHT: Record<string, number> = {
  IA: 1.65, AC: 1.55, AU: 1.40, SC: 1.35, CM: 1.25,
  SI: 1.20, IR: 1.15, CA: 1.10, RA: 1.05, MA: 1.00,
  // HIPAA
  TECH: 1.50, ADM: 1.20, PHY: 1.05, ORG: 1.00, POL: 0.95,
  // NERC CIP
  "CIP-007": 1.45, "CIP-005": 1.40, "CIP-004": 1.30, "CIP-010": 1.25,
  "CIP-003": 1.20, "CIP-008": 1.15, "CIP-009": 1.10,
  // SOC 2
  CC6: 1.50, CC7: 1.35, CC8: 1.25, CC9: 1.10, CC5: 1.05, CC4: 1.00,
  CC3: 0.95, CC2: 0.90, CC1: 0.85, A1: 0.90,
  // PCI DSS
  R8: 1.55, R10: 1.40, R7: 1.35, R6: 1.30, R4: 1.25,
  R11: 1.20, R12: 1.15, R1: 1.10, R3: 1.05, R2: 1.00,
  // ISO 27001
  "A.8": 1.45, "A.5": 1.35, "A.6": 1.20, "A.7": 1.00,
};

// ── Cross-framework leverage by family (how many frameworks share this concern) ─

const FAMILY_CROSS_FRAMEWORK: Record<string, number> = {
  IA: 8, AC: 8, AU: 7, SC: 7, CM: 7, IR: 6, SI: 6, CA: 5, RA: 5,
  "3.1": 8, "3.3": 7, "3.5": 8, "3.13": 7, "3.14": 6, "3.6": 6,
  TECH: 6, ADM: 5,
  "CIP-005": 6, "CIP-007": 6, "CIP-004": 5,
  CC6: 7, CC7: 6, R8: 7, R10: 6, "A.8": 7, "A.5": 5,
};

function familyWeight(family: string): number {
  return FAMILY_WEIGHT[family] ?? 1.0;
}

function crossFrameworkCount(family: string): number {
  return FAMILY_CROSS_FRAMEWORK[family] ?? 4;
}

function computeRiskScore(opts: {
  status: string;
  family: string;
  daysOpen?: number;
}): number {
  const base        = opts.status === "NOT_MET" ? 65 : 32;
  const fw          = familyWeight(opts.family);
  const cfFactor    = 1.0 + (crossFrameworkCount(opts.family) - 1) * 0.12;
  const agingBonus  = Math.min((opts.daysOpen ?? 0) * 0.4, 20);
  return Math.round(base * fw * cfFactor + agingBonus);
}

function effortEstimate(status: string, family: string): "LOW" | "MEDIUM" | "HIGH" {
  const w = familyWeight(family);
  if (status === "NOT_MET" && w >= 1.3) return "HIGH";
  if (status === "NOT_MET")             return "MEDIUM";
  if (w >= 1.3)                         return "MEDIUM";
  return "LOW";
}

// ── Hub definitions (endpoint → normalized controls fetch) ────────────────────

const HUB_DEFS = [
  { name: "CMMC Level 2",          id: "CMMC",        endpoint: "cmmc-hub",        controlsPath: "/evidence",  controlsKey: "practices" },
  { name: "FedRAMP Moderate",      id: "FEDRAMP",     endpoint: "fedramp-hub",     controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "HIPAA Security Rule",   id: "HIPAA",       endpoint: "hipaa-hub",       controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "NERC CIP",              id: "NERC-CIP",    endpoint: "nerc-hub",        controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "SOC 2 Type II",         id: "SOC2",        endpoint: "soc2-hub",        controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "PCI DSS 4.0",           id: "PCI-DSS-4.0", endpoint: "pci-hub",         controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "ISO/IEC 27001:2022",    id: "ISO-27001",   endpoint: "iso27001-hub",    controlsPath: "/controls",  controlsKey: "controls"  },
  { name: "NIST SP 800-171 Rev 2", id: "NIST-800-171",endpoint: "nist800171-hub",  controlsPath: "/controls",  controlsKey: "controls"  },
];

interface NormalizedControl {
  id: string;
  family: string;
  title: string;
  status: string;
  mechanism: string;
  gpReceipt: string;
  artifact: string;
  frameworkName: string;
  frameworkId: string;
}

async function fetchAllOpenControls(baseUrl: string, token: string): Promise<NormalizedControl[]> {
  const results = await Promise.all(HUB_DEFS.map(async hub => {
    try {
      const r = await fetch(`${baseUrl}/api/${hub.endpoint}${hub.controlsPath}`, {
        headers: { authorization: token },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return [];
      const data = await r.json() as Record<string, unknown>;
      const raw  = (data[hub.controlsKey] ?? []) as Record<string, unknown>[];
      return raw
        .filter(c => c["status"] === "PARTIAL" || c["status"] === "NOT_MET")
        .map(c => ({
          id:            String(c["id"] ?? c["practiceId"] ?? ""),
          family:        String(c["family"] ?? c["domain"] ?? ""),
          title:         String(c["title"] ?? ""),
          status:        String(c["status"] ?? ""),
          mechanism:     String(c["mechanism"] ?? c["requirement"] ?? ""),
          gpReceipt:     String(c["gpReceipt"] ?? "CRTA-CR"),
          artifact:      String(c["artifact"] ?? ""),
          frameworkName: hub.name,
          frameworkId:   hub.id,
        }));
    } catch {
      return [];
    }
  }));
  return results.flat();
}

export interface CpreItem extends NormalizedControl {
  rank:               number;
  riskScore:          number;
  effortEstimate:     "LOW" | "MEDIUM" | "HIGH";
  crossFrameworkCount: number;
  priorityLabel:      "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
}

function toPriority(score: number): CpreItem["priorityLabel"] {
  if (score >= 90) return "CRITICAL";
  if (score >= 65) return "HIGH";
  if (score >= 40) return "MEDIUM";
  return "LOW";
}

// ── GET /cpre/items ───────────────────────────────────────────────────────────

cpreRouter.get("/items", requireAuth, async (req, res) => {
  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");

  try {
    const open = await fetchAllOpenControls(baseUrl, token);
    const scored: CpreItem[] = open
      .map(c => {
        const rs = computeRiskScore({ status: c.status, family: c.family });
        const cf = crossFrameworkCount(c.family);
        return {
          ...c,
          rank:               0,
          riskScore:          rs,
          effortEstimate:     effortEstimate(c.status, c.family),
          crossFrameworkCount: cf,
          priorityLabel:      toPriority(rs),
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore)
      .map((item, i) => ({ ...item, rank: i + 1 }));

    const summary = {
      totalOpen:    scored.length,
      critical:     scored.filter(i => i.priorityLabel === "CRITICAL").length,
      high:         scored.filter(i => i.priorityLabel === "HIGH").length,
      medium:       scored.filter(i => i.priorityLabel === "MEDIUM").length,
      low:          scored.filter(i => i.priorityLabel === "LOW").length,
      highEffort:   scored.filter(i => i.effortEstimate === "HIGH").length,
      medEffort:    scored.filter(i => i.effortEstimate === "MEDIUM").length,
      lowEffort:    scored.filter(i => i.effortEstimate === "LOW").length,
      maxRiskScore: scored[0]?.riskScore ?? 0,
    };

    res.json({ ok: true, items: scored, summary });
  } catch (err) {
    res.status(500).json({ error: "CPRE analysis failed", detail: String(err) });
  }
});

// ── GET /cpre/export.xlsx ─────────────────────────────────────────────────────

cpreRouter.get("/export.xlsx", requireAuth, async (req, res) => {
  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");
  const today   = new Date().toISOString().slice(0, 10);

  try {
    const open = await fetchAllOpenControls(baseUrl, token);
    const scored: CpreItem[] = open
      .map(c => {
        const rs = computeRiskScore({ status: c.status, family: c.family });
        const cf = crossFrameworkCount(c.family);
        return {
          ...c, rank: 0,
          riskScore: rs, effortEstimate: effortEstimate(c.status, c.family),
          crossFrameworkCount: cf, priorityLabel: toPriority(rs),
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore)
      .map((item, i) => ({ ...item, rank: i + 1 }));

    const wb = new ExcelJS.Workbook();
    wb.creator  = "Guardian Posse — Compliance Priority Remediation Engine";
    wb.created  = new Date();
    wb.modified = new Date();

    const ws = wb.addWorksheet("🎯 Remediation Priority", { views: [{ state: "frozen", ySplit: 6 }] });
    ws.mergeCells("A1:K1");
    const h1 = ws.getCell("A1");
    h1.value     = "GUARDIAN POSSE — COMPLIANCE PRIORITY REMEDIATION ENGINE (CPRE)";
    h1.font      = { bold: true, size: 14, color: { argb: "FFC9A227" }, name: "Calibri" };
    h1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
    h1.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 28;

    ws.mergeCells("A2:K2");
    const h2 = ws.getCell("A2");
    h2.value     = `Generated: ${today}   |   Total Open: ${scored.length}   |   Sorted by Risk Score (Descending)`;
    h2.font      = { size: 10, color: { argb: "FFE2E8F0" }, name: "Calibri" };
    h2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF253550" } };
    h2.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(2).height = 18;

    const summary = { critical: 0, high: 0, medium: 0, low: 0 };
    scored.forEach(i => { summary[i.priorityLabel.toLowerCase() as keyof typeof summary]++; });

    ws.mergeCells("A3:K3");
    const h3 = ws.getCell("A3");
    h3.value     = `CRITICAL: ${summary.critical}   |   HIGH: ${summary.high}   |   MEDIUM: ${summary.medium}   |   LOW: ${summary.low}`;
    h3.font      = { bold: true, size: 10, color: { argb: "FF0F172A" }, name: "Calibri" };
    h3.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
    h3.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(3).height = 18;

    ws.mergeCells("A4:K4"); ws.getRow(4).height = 6;

    const headers = ["Rank","Priority","Risk Score","Effort","Framework","Control ID","Family","Title","Status","Cross-Framework Coverage","Planned Mechanism"];
    headers.forEach((h, i) => {
      const cell = ws.getCell(5, i + 1);
      cell.value     = h;
      cell.font      = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
    ws.getRow(5).height = 28;
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 11 } };
    [7, 11, 11, 10, 22, 14, 12, 32, 12, 22, 44].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

    const PRIORITY_FILL: Record<string, string> = {
      CRITICAL: "FFFEE2E2", HIGH: "FFFEF3C7", MEDIUM: "FFFFFBEB", LOW: "FFF0FDF4",
    };
    const PRIORITY_FG: Record<string, string> = {
      CRITICAL: "FFB91C1C", HIGH: "FF92400E", MEDIUM: "FF78350F", LOW: "FF065F46",
    };
    const EFFORT_FILL: Record<string, string> = { HIGH: "FFFEE2E2", MEDIUM: "FFFEF3C7", LOW: "FFF0FDF4" };

    scored.forEach((item, idx) => {
      const r = ws.addRow([
        item.rank, item.priorityLabel, item.riskScore, item.effortEstimate,
        item.frameworkName, item.id, item.family, item.title, item.status,
        `${item.crossFrameworkCount} / 8 frameworks`,
        item.mechanism || "—",
      ]);
      r.height = 40;
      const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      r.eachCell((cell, col) => {
        cell.font      = { size: 9, name: "Calibri" };
        cell.alignment = { vertical: "top", wrapText: true };
        cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
        if (col === 2) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PRIORITY_FILL[item.priorityLabel] ?? bg } };
          cell.font = { size: 9, bold: true, color: { argb: PRIORITY_FG[item.priorityLabel] ?? "FF0F172A" }, name: "Calibri" };
          cell.alignment = { horizontal: "center", vertical: "middle" };
        }
        if (col === 4) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: EFFORT_FILL[item.effortEstimate] ?? bg } };
          cell.alignment = { horizontal: "center", vertical: "middle" };
        }
        if (col === 3) {
          cell.font = { size: 11, bold: true, name: "Calibri", color: { argb: item.riskScore >= 90 ? "FFB91C1C" : item.riskScore >= 65 ? "FF92400E" : "FF374151" } };
          cell.alignment = { horizontal: "center", vertical: "middle" };
        }
      });
    });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="gp-cpre-remediation-${today}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: "CPRE export failed", detail: String(err) });
  }
});
