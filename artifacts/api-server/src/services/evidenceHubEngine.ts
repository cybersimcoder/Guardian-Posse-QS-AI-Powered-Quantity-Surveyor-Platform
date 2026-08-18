/**
 * evidenceHubEngine.ts — Shared POAM & Evidence Collection Excel builder
 *
 * Used by every framework hub route (FedRAMP, HIPAA, NERC CIP, SOC 2, etc.)
 * to produce standardised Guardian Posse Excel artefacts.
 *
 * Exports:
 *   buildPoamWorkbook(opts)      → ExcelJS.Workbook  (POAM register)
 *   buildEvidenceWorkbook(opts)  → ExcelJS.Workbook  (full evidence collection)
 *   derivePoamItems(controls, notes) → PoamItem[]
 */

import ExcelJS from "exceljs";

// ── Shared types ──────────────────────────────────────────────────────────────

export interface HubControl {
  id: string;
  family: string;
  familyFull: string;
  title: string;
  description: string;
  status: "MET" | "PARTIAL" | "NOT_MET" | "N/A";
  mechanism: string;
  gpReceipt: string;
  artifact: string;
}

export interface PoamItem {
  poamId: string;
  controlId: string;
  family: string;
  familyFull: string;
  title: string;
  status: "PARTIAL" | "NOT_MET";
  weakness: string;
  countermeasure: string;
  pointOfContact: string;
  resources: string;
  scheduledCompletion: string;   // ISO date
  milestones: string;
  notes: string[];
  gpReceipt: string;
  artifact: string;
}

// ── POAM item derivation ──────────────────────────────────────────────────────

export function derivePoamItems(
  controls: HubControl[],
  notes: Record<string, string[]>,
): PoamItem[] {
  const today = new Date();
  let counter = 1;

  return controls
    .filter(c => c.status === "PARTIAL" || c.status === "NOT_MET")
    .map(c => {
      const daysOut = c.status === "NOT_MET" ? 180 : 90;
      const due = new Date(today.getTime() + daysOut * 86_400_000);

      const item: PoamItem = {
        poamId: `GP-POAM-${String(counter++).padStart(3, "0")}`,
        controlId: c.id,
        family: c.family,
        familyFull: c.familyFull,
        title: c.title,
        status: c.status as "PARTIAL" | "NOT_MET",
        weakness: c.status === "NOT_MET"
          ? `Control ${c.id} is not implemented. ${c.description}`
          : `Control ${c.id} is partially implemented. ${c.description}`,
        countermeasure: c.mechanism
          ? `Planned action: ${c.mechanism}.`
          : "Corrective action to be determined by ISSO.",
        pointOfContact: "ISSO",
        resources: "Internal engineering effort",
        scheduledCompletion: due.toISOString().slice(0, 10),
        milestones: c.status === "NOT_MET"
          ? "M1: Gap assessment (30d) | M2: Implementation (120d) | M3: Validation (180d)"
          : "M1: Complete implementation (45d) | M2: Evidence collection (75d) | M3: Close POAM (90d)",
        notes: notes[c.id] ?? [],
        gpReceipt: c.gpReceipt,
        artifact: c.artifact,
      };
      return item;
    });
}

// ── Styling helpers ───────────────────────────────────────────────────────────

const COLOR = {
  headerBg: "1A2233",
  headerFg: "FFFFFF",
  gpGold:   "C9A227",
  met:      "D1FAE5",
  metFg:    "065F46",
  partial:  "FEF3C7",
  partFg:   "92400E",
  notMet:   "FEE2E2",
  notFg:    "991B1B",
  na:       "F3F4F6",
  naFg:     "6B7280",
  rowAlt:   "F8FAFC",
};

function hdrCell(ws: ExcelJS.Worksheet, row: number, col: number, value: string, bg = COLOR.headerBg): ExcelJS.Cell {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font = { bold: true, color: { argb: `FF${COLOR.headerFg}` }, size: 10, name: "Calibri" };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${bg}` } };
  cell.border = { bottom: { style: "thin", color: { argb: "FF334155" } } };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  return cell;
}

function statusFill(status: string): ExcelJS.Fill {
  if (status === "MET")      return { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.met}` } };
  if (status === "PARTIAL")  return { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.partial}` } };
  if (status === "NOT_MET")  return { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.notMet}` } };
  return { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.na}` } };
}
function statusFg(status: string): string {
  if (status === "MET")     return COLOR.metFg;
  if (status === "PARTIAL") return COLOR.partFg;
  if (status === "NOT_MET") return COLOR.notFg;
  return COLOR.naFg;
}

// ── POAM workbook ─────────────────────────────────────────────────────────────

export function buildPoamWorkbook(opts: {
  frameworkName: string;
  frameworkId: string;
  controls: HubControl[];
  notes: Record<string, string[]>;
  orgName?: string;
}): ExcelJS.Workbook {
  const { frameworkName, frameworkId, controls, notes, orgName = "Guardian Posse Platform" } = opts;
  const items = derivePoamItems(controls, notes);
  const today = new Date().toISOString().slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse — Provable Compliance";
  wb.created = new Date();

  // ── Sheet 1: POAM register ──
  const ws = wb.addWorksheet("POA&M Register", {
    views: [{ state: "frozen", ySplit: 6 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  // Title block
  ws.mergeCells("A1:N1");
  const t1 = ws.getCell("A1");
  t1.value = `GUARDIAN POSSE — ${frameworkName.toUpperCase()} — PLAN OF ACTION & MILESTONES (POA&M)`;
  t1.font = { bold: true, size: 13, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
  t1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:N2");
  const t2 = ws.getCell("A2");
  t2.value = `Organization: ${orgName}   |   Framework: ${frameworkId}   |   Generated: ${today}   |   Open POA&M Items: ${items.length}`;
  t2.font = { size: 10, color: { argb: `FF${COLOR.headerFg}` }, name: "Calibri" };
  t2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF253550" } };
  t2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 20;

  ws.mergeCells("A3:N3");
  ws.getRow(3).height = 6;

  // Summary row
  const met     = controls.filter(c => c.status === "MET").length;
  const partial = controls.filter(c => c.status === "PARTIAL").length;
  const notMet  = controls.filter(c => c.status === "NOT_MET").length;
  const na      = controls.filter(c => c.status === "N/A").length;
  const score   = controls.length > 0 ? Math.round((met / (controls.length - na)) * 100) : 0;

  ws.mergeCells("A4:N4");
  const t4 = ws.getCell("A4");
  t4.value = `POSTURE SUMMARY — Total Controls: ${controls.length}   |   MET: ${met}   |   PARTIAL: ${partial}   |   NOT MET: ${notMet}   |   N/A: ${na}   |   Compliance Score: ${score}%`;
  t4.font = { size: 10, bold: true, color: { argb: "FF0F172A" }, name: "Calibri" };
  t4.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  t4.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(4).height = 18;

  ws.mergeCells("A5:N5");
  ws.getRow(5).height = 6;

  // Column headers (row 6)
  const headers = [
    "POA&M ID", "Control ID", "Family", "Control Title",
    "Status", "Weakness / Gap", "Planned Countermeasure",
    "Point of Contact", "Resources Required", "Sched. Completion",
    "Milestones", "Notes", "GP Receipt", "Evidence Artifact",
  ];
  headers.forEach((h, i) => hdrCell(ws, 6, i + 1, h));
  ws.getRow(6).height = 30;

  // Column widths
  const widths = [16, 14, 16, 26, 10, 42, 42, 16, 20, 16, 48, 40, 14, 42];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // Data rows
  items.forEach((item, idx) => {
    const r = ws.addRow([
      item.poamId,
      item.controlId,
      item.family,
      item.title,
      item.status,
      item.weakness,
      item.countermeasure,
      item.pointOfContact,
      item.resources,
      item.scheduledCompletion,
      item.milestones,
      item.notes.join(" | ") || "—",
      item.gpReceipt,
      item.artifact,
    ]);
    r.height = 40;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell((cell, col) => {
      cell.font = { size: 9, name: "Calibri" };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      if (col === 5) {
        cell.fill = statusFill(item.status);
        cell.font = { size: 9, bold: true, color: { argb: `FF${statusFg(item.status)}` }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
      }
    });
  });

  if (items.length === 0) {
    const r = ws.addRow(["No open POA&M items — all tracked controls are MET or N/A"]);
    ws.mergeCells(`A7:N7`);
    r.getCell(1).font = { italic: true, color: { argb: "FF6B7280" }, size: 10 };
    r.getCell(1).alignment = { horizontal: "center" };
  }

  // ── Sheet 2: Domain summary ──
  const ws2 = wb.addWorksheet("Domain Summary");
  ws2.views = [{ state: "frozen", ySplit: 3 }];

  ws2.mergeCells("A1:G1");
  const s1 = ws2.getCell("A1");
  s1.value = `${frameworkName} — Domain Summary`;
  s1.font = { bold: true, size: 12, color: { argb: `FF${COLOR.gpGold}` } };
  s1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  s1.alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 24;
  ws2.mergeCells("A2:G2");
  ws2.getRow(2).height = 6;

  ["Family ID", "Family Name", "Total", "MET", "PARTIAL", "NOT MET", "Score %"].forEach((h, i) => {
    hdrCell(ws2, 3, i + 1, h);
  });
  ws2.getRow(3).height = 24;
  [10, 32, 8, 8, 10, 10, 10].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });

  const families = [...new Set(controls.map(c => c.family))];
  families.forEach((f, idx) => {
    const fc = controls.filter(c => c.family === f);
    const fmet  = fc.filter(c => c.status === "MET").length;
    const fpart = fc.filter(c => c.status === "PARTIAL").length;
    const fnot  = fc.filter(c => c.status === "NOT_MET").length;
    const fna   = fc.filter(c => c.status === "N/A").length;
    const fscore = fc.length - fna > 0 ? Math.round((fmet / (fc.length - fna)) * 100) : 100;
    const r = ws2.addRow([f, fc[0].familyFull, fc.length, fmet, fpart, fnot, `${fscore}%`]);
    r.height = 18;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell(cell => {
      cell.font = { size: 9 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle" };
    });
    const scoreCell = r.getCell(7);
    if (fscore === 100) scoreCell.fill = statusFill("MET");
    else if (fscore >= 80) scoreCell.fill = statusFill("PARTIAL");
    else scoreCell.fill = statusFill("NOT_MET");
    scoreCell.font = { size: 9, bold: true };
  });

  return wb;
}

// ── Evidence collection workbook ──────────────────────────────────────────────

export function buildEvidenceWorkbook(opts: {
  frameworkName: string;
  controls: HubControl[];
  orgName?: string;
}): ExcelJS.Workbook {
  const { frameworkName, controls, orgName = "Guardian Posse Platform" } = opts;
  const today = new Date().toISOString().slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Guardian Posse — Provable Compliance";
  wb.created = new Date();

  const ws = wb.addWorksheet("Evidence Collection", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  ws.mergeCells("A1:I1");
  const t1 = ws.getCell("A1");
  t1.value = `GUARDIAN POSSE — ${frameworkName.toUpperCase()} — EVIDENCE COLLECTION REGISTER`;
  t1.font = { bold: true, size: 13, color: { argb: `FF${COLOR.gpGold}` } };
  t1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:I2");
  const t2 = ws.getCell("A2");
  t2.value = `Organization: ${orgName}   |   Framework: ${frameworkName}   |   Generated: ${today}   |   Controls: ${controls.length}`;
  t2.font = { size: 10, color: { argb: `FF${COLOR.headerFg}` } };
  t2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF253550" } };
  t2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 20;

  ws.mergeCells("A3:I3");
  ws.getRow(3).height = 6;

  ["Control ID", "Control Title", "Family", "Status", "Implementation Mechanism",
    "GP Receipt Primitive", "Evidence Artifact / Reference", "Assessment Status", "Assessor Notes"].forEach((h, i) => {
    hdrCell(ws, 4, i + 1, h);
  });
  ws.getRow(4).height = 30;

  [14, 28, 22, 12, 48, 16, 48, 16, 36].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  controls.forEach((c, idx) => {
    const r = ws.addRow([
      c.id,
      c.title,
      `${c.family} — ${c.familyFull}`,
      c.status,
      c.mechanism,
      c.gpReceipt,
      c.artifact,
      c.status === "MET" ? "ASSESSED" : c.status === "N/A" ? "INHERITED" : "PENDING",
      "",
    ]);
    r.height = 36;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell((cell, col) => {
      cell.font = { size: 9, name: "Calibri" };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      if (col === 4) {
        cell.fill = statusFill(c.status);
        cell.font = { size: 9, bold: true, color: { argb: `FF${statusFg(c.status)}` } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
  });

  return wb;
}
