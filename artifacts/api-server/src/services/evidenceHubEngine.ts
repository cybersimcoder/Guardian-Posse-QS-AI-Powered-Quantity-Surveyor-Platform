/**
 * evidenceHubEngine.ts — Shared POAM & Evidence Collection Excel builder
 *
 * Used by every framework hub route (FedRAMP, HIPAA, NERC CIP, SOC 2,
 * PCI DSS, ISO 27001, NIST 800-171, etc.) to produce standardised
 * Guardian Posse Excel artefacts that auditors can open, filter, annotate,
 * and hand to assessors without explanation.
 *
 * Exports:
 *   buildPoamWorkbook(opts)           → ExcelJS.Workbook  (POAM register)
 *   buildEvidenceWorkbook(opts)       → ExcelJS.Workbook  (evidence collection)
 *   buildConsolidatedWorkbook(opts)   → ExcelJS.Workbook  (all-framework summary)
 *   derivePoamItems(controls, notes)  → PoamItem[]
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
  overdue: boolean;
  daysOverdue: number;           // positive = past due, 0 = not overdue
}

// ── POAM schedule persistence ─────────────────────────────────────────────────

/**
 * buildPoamSchedule — returns a complete schedule mapping (controlId → ISO date).
 * If a control already has an entry, the stored date is preserved (overdue tracking).
 * If a control is new, a default due date is computed: today + 90 (PARTIAL) / 180 (NOT_MET).
 * Call this once at POAM init time; persist the result to poam-schedule.json.
 */
export function buildPoamSchedule(
  controls: HubControl[],
  existing: Record<string, string>,
): Record<string, string> {
  const today   = new Date();
  const result  = { ...existing };
  for (const c of controls) {
    if (c.status !== "PARTIAL" && c.status !== "NOT_MET") continue;
    if (result[c.id]) continue;          // already persisted → keep original date
    const daysOut = c.status === "NOT_MET" ? 180 : 90;
    result[c.id]  = new Date(today.getTime() + daysOut * 86_400_000).toISOString().slice(0, 10);
  }
  return result;
}

// ── POAM item derivation ──────────────────────────────────────────────────────

export function derivePoamItems(
  controls: HubControl[],
  notes: Record<string, string[]>,
  schedule: Record<string, string> = {},
): PoamItem[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let counter = 1;

  return controls
    .filter(c => c.status === "PARTIAL" || c.status === "NOT_MET")
    .map(c => {
      // Use persisted schedule date if available, else compute default
      let scheduledCompletion: string;
      if (schedule[c.id]) {
        scheduledCompletion = schedule[c.id]!;
      } else {
        const daysOut = c.status === "NOT_MET" ? 180 : 90;
        scheduledCompletion = new Date(today.getTime() + daysOut * 86_400_000)
          .toISOString().slice(0, 10);
      }

      const dueDate    = new Date(scheduledCompletion);
      dueDate.setHours(0, 0, 0, 0);
      const diffMs     = today.getTime() - dueDate.getTime();
      const overdue    = diffMs > 0;
      const daysOverdue = overdue ? Math.ceil(diffMs / 86_400_000) : 0;

      const item: PoamItem = {
        poamId: `GP-POAM-${String(counter++).padStart(3, "0")}`,
        controlId: c.id,
        family: c.family,
        familyFull: c.familyFull,
        title: c.title,
        status: c.status as "PARTIAL" | "NOT_MET",
        weakness: c.status === "NOT_MET"
          ? `${c.id} — Not Implemented. ${c.description} No implementation evidence currently available.`
          : `${c.id} — Partially Implemented. ${c.description} Current implementation does not fully satisfy all requirements.`,
        countermeasure: c.mechanism
          ? `Planned remediation: ${c.mechanism}. ISSO to validate completion and collect evidence artifact.`
          : "Corrective action plan to be developed by ISSO within 30 days of this POA&M generation.",
        pointOfContact: "ISSO",
        resources: "Internal engineering effort + ISSO review time",
        scheduledCompletion,
        milestones: c.status === "NOT_MET"
          ? "M1: Gap assessment & root cause (Day 30) | M2: Implementation & configuration (Day 120) | M3: Evidence collection & validation (Day 150) | M4: ISSO sign-off & POAM closure (Day 180)"
          : "M1: Complete partial implementation (Day 30) | M2: Evidence collection (Day 60) | M3: ISSO review & sign-off (Day 75) | M4: POAM closure (Day 90)",
        notes: notes[c.id] ?? [],
        gpReceipt: c.gpReceipt,
        artifact: c.artifact,
        overdue,
        daysOverdue,
      };
      return item;
    });
}

// ── Styling helpers ───────────────────────────────────────────────────────────

const COLOR = {
  headerBg:  "1A2233",
  headerFg:  "FFFFFF",
  gpGold:    "C9A227",
  subHdrBg:  "253550",
  met:       "D1FAE5",
  metFg:     "065F46",
  partial:   "FEF3C7",
  partFg:    "92400E",
  notMet:    "FEE2E2",
  notFg:     "991B1B",
  na:        "F3F4F6",
  naFg:      "6B7280",
  rowAlt:    "F8FAFC",
  summaryBg: "EFF6FF",
  instrBg:   "F0FDF4",
  instrFg:   "14532D",
  lgndBg:    "FFF7ED",
  lgndFg:    "7C2D12",
  secHdr:    "E2E8F0",
  secHdrFg:  "0F172A",
};

function hdrCell(ws: ExcelJS.Worksheet, row: number, col: number, value: string, bg = COLOR.headerBg): ExcelJS.Cell {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font      = { bold: true, color: { argb: `FF${COLOR.headerFg}` }, size: 10, name: "Calibri" };
  cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${bg}` } };
  cell.border    = { bottom: { style: "thin", color: { argb: "FF334155" } } };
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

function sectionHeader(ws: ExcelJS.Worksheet, row: number, colSpan: number, text: string) {
  ws.mergeCells(row, 1, row, colSpan);
  const c = ws.getCell(row, 1);
  c.value     = text;
  c.font      = { bold: true, size: 10, color: { argb: `FF${COLOR.secHdrFg}` }, name: "Calibri" };
  c.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.secHdr}` } };
  c.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(row).height = 20;
}

// ── Instructions sheet ────────────────────────────────────────────────────────

function buildInstructionsSheet(
  wb: ExcelJS.Workbook,
  frameworkName: string,
  frameworkId: string,
) {
  const ws = wb.addWorksheet("📋 How to Use", {
    pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1 },
  });
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 72;

  // Title
  ws.mergeCells("A1:B1");
  const t = ws.getCell("A1");
  t.value     = `GUARDIAN POSSE — ${frameworkName.toUpperCase()} — WORKBOOK GUIDE`;
  t.font      = { bold: true, size: 14, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
  t.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 30;

  ws.mergeCells("A2:B2");
  const sub = ws.getCell("A2");
  sub.value     = `Framework: ${frameworkId}   |   Produced by Guardian Posse Provable Compliance Platform   |   guardianposse.com`;
  sub.font      = { size: 9, color: { argb: `FF${COLOR.headerFg}` }, name: "Calibri" };
  sub.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.subHdrBg}` } };
  sub.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 18;

  // Spacer
  ws.getRow(3).height = 8;

  // Intro
  ws.mergeCells("A4:B4");
  sectionHeader(ws, 4, 2, "ABOUT THIS WORKBOOK");
  ws.mergeCells("A5:B7");
  const intro = ws.getCell("A5");
  intro.value = `This workbook was generated by the Guardian Posse Compliance Platform and contains two data sheets:\n\n` +
    `  • POA&M Register — Plan of Action & Milestones listing every open compliance gap with structured remediation guidance.\n` +
    `  • Evidence Collection — Full control register showing implementation status, mechanism, GP Receipt primitives, and evidence artifacts.\n\n` +
    `  Fill in the highlighted "Assessor Notes" column in the Evidence Collection sheet as your team gathers evidence. Use the POA&M Register to track remediation progress for PARTIAL and NOT MET controls. Filter by Status or Family using the column header dropdowns.`;
  intro.font      = { size: 9, name: "Calibri", color: { argb: "FF374151" } };
  intro.alignment = { wrapText: true, vertical: "top", indent: 1 };
  intro.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.instrBg}` } };
  ws.getRow(5).height = 14;
  ws.getRow(6).height = 14;
  ws.getRow(7).height = 14;
  ws.getRow(8).height = 8;

  // POA&M columns guide
  sectionHeader(ws, 9, 2, "POA&M REGISTER — COLUMN GUIDE");
  const poamCols: [string, string][] = [
    ["POA&M ID",               "Unique identifier assigned by GP Platform (GP-POAM-001, etc.)."],
    ["Control ID",             "The control or requirement identifier from the framework standard (e.g., AC-2, CC6.1, §164.308(a)(1))."],
    ["Family",                 "Short family/domain code grouping related controls (e.g., AC, CC6, ADM)."],
    ["Control Title",          "Plain-English name of the control requirement."],
    ["Status",                 "PARTIAL = partially implemented (90-day remediation target). NOT MET = not implemented (180-day target)."],
    ["Weakness / Gap",         "Description of what is missing or incomplete. Fill in specifics about your environment if different."],
    ["Planned Countermeasure", "The corrective action planned to close the gap. Update with your specific remediation steps."],
    ["Point of Contact",       "Name or role responsible for remediation. UPDATE this column with actual names."],
    ["Resources Required",     "Budget, tools, or staff needed. Update with actual resource estimates."],
    ["Sched. Completion",      "Target date to close this POAM item. Adjust based on your project schedule."],
    ["Milestones",             "Intermediate checkpoints. Add your own milestone dates after each '|' separator."],
    ["Notes",                  "Timestamped notes added by your team. Use the Evidence Hub UI or add directly here."],
    ["GP Receipt",             "Guardian Posse cryptographic receipt primitive sealing this control's evidence chain."],
    ["Evidence Artifact",      "The specific document, log, config, or record that serves as evidence. UPDATE with actual file paths or document IDs."],
  ];
  poamCols.forEach(([col, desc], i) => {
    const r = ws.addRow([col, desc]);
    r.height = 18;
    const bg = i % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.getCell(1).font      = { bold: true, size: 9, name: "Calibri" };
    r.getCell(1).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
    r.getCell(1).alignment = { vertical: "middle", indent: 1 };
    r.getCell(2).font      = { size: 9, name: "Calibri" };
    r.getCell(2).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
    r.getCell(2).alignment = { vertical: "middle", wrapText: true, indent: 1 };
    r.getCell(1).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
    r.getCell(2).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
  });

  const spacerRowA = ws.addRow([]);
  spacerRowA.height = 8;

  // Evidence columns guide
  const evRow = ws.lastRow!.number + 1;
  sectionHeader(ws, evRow, 2, "EVIDENCE COLLECTION — COLUMN GUIDE");
  const evidCols: [string, string][] = [
    ["Control ID",                 "Framework control identifier."],
    ["Control Title",              "Plain-English control name."],
    ["Family",                     "Domain/family grouping."],
    ["Status",                     "MET = fully implemented | PARTIAL = partially implemented | NOT MET = not implemented | N/A = not applicable / inherited."],
    ["Implementation Mechanism",   "How GP Platform implements or supports this control. Supplement with your environment-specific details."],
    ["GP Receipt Primitive",       "CRTA chain receipt that anchors this control's evidence to an immutable audit record. See Legend sheet."],
    ["Evidence Artifact / Ref",    "The specific document, log file, config record, or system output that proves implementation. UPDATE with actual paths/IDs."],
    ["Assessment Status",          "ASSESSED = control verified by assessor | PENDING = awaiting evidence collection | INHERITED = from cloud operator or upstream provider."],
    ["Assessor Notes",             "FREE-FORM column for your team. Record who reviewed, when, what evidence was examined, and any findings. This column is blank in the download — fill it in."],
  ];
  evidCols.forEach(([col, desc], i) => {
    const r = ws.addRow([col, desc]);
    r.height = 18;
    const bg = i % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.getCell(1).font      = { bold: true, size: 9, name: "Calibri" };
    r.getCell(1).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
    r.getCell(1).alignment = { vertical: "middle", indent: 1 };
    r.getCell(2).font      = { size: 9, name: "Calibri" };
    r.getCell(2).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
    r.getCell(2).alignment = { vertical: "middle", wrapText: true, indent: 1 };
    r.getCell(1).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
    r.getCell(2).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
  });

  const spacerRowB = ws.addRow([]);
  spacerRowB.height = 8;

  // Color legend
  const clrRow = ws.lastRow!.number + 1;
  sectionHeader(ws, clrRow, 2, "STATUS COLOR LEGEND");

  const legendRows: [string, string, string][] = [
    ["MET",      COLOR.met,    `Control is fully implemented. Evidence artifact is available and CRTA-CR sealed.`],
    ["PARTIAL",  COLOR.partial,`Control is partially implemented. A POA&M item is open. 90-day remediation target.`],
    ["NOT MET",  COLOR.notMet, `Control is not implemented. A POA&M item is open. 180-day remediation target.`],
    ["N/A",      COLOR.na,     `Control is not applicable to this system, or responsibility is inherited from a cloud/upstream provider.`],
  ];
  legendRows.forEach(([label, bg, desc]) => {
    const r = ws.addRow([label, desc]);
    r.height = 20;
    r.getCell(1).font      = { bold: true, size: 9, color: { argb: `FF${statusFg(label.replace(" ", "_"))}` }, name: "Calibri" };
    r.getCell(1).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${bg}` } };
    r.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    r.getCell(2).font      = { size: 9, name: "Calibri" };
    r.getCell(2).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
    r.getCell(2).alignment = { vertical: "middle", wrapText: true, indent: 1 };
    r.getCell(1).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
    r.getCell(2).border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
  });
}

// ── Legend / GP Receipt glossary sheet ───────────────────────────────────────

function buildLegendSheet(wb: ExcelJS.Workbook) {
  const ws = wb.addWorksheet("🔑 GP Receipt Legend");
  ws.getColumn(1).width = 20;
  ws.getColumn(2).width = 36;
  ws.getColumn(3).width = 50;

  ws.mergeCells("A1:C1");
  const t = ws.getCell("A1");
  t.value     = "GUARDIAN POSSE — CRYPTOGRAPHIC RECEIPT PRIMITIVE GLOSSARY";
  t.font      = { bold: true, size: 13, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
  t.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:C2");
  const sub = ws.getCell("A2");
  sub.value     = "Every control's evidence is anchored to a CRTA Merkle chain receipt. Each receipt type below represents a specific evidence primitive.";
  sub.font      = { size: 9, color: { argb: `FF${COLOR.headerFg}` }, name: "Calibri" };
  sub.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.subHdrBg}` } };
  sub.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  ws.getRow(2).height = 20;

  ws.getRow(3).height = 8;

  ["Receipt Code", "Full Name", "What It Proves"].forEach((h, i) => {
    hdrCell(ws, 4, i + 1, h);
  });
  ws.getRow(4).height = 22;

  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 3 } };

  const receipts: [string, string, string][] = [
    ["CRTA-CR",   "Compliance Receipt & Trust Attestation",      "General-purpose compliance chain receipt. Seals policies, configuration records, and process documents to an immutable audit chain."],
    ["ACL-CR",    "Access Control Ledger Receipt",               "Seals access-control decisions: grants, modifications, revocations, and quarterly access reviews."],
    ["EVCC-CR",   "Evidence Chain Continuity Receipt",           "Seals audit log entries and evidence objects to prove they have not been altered or deleted since capture."],
    ["OICDB-CR",  "OT/IT Compliance Database Receipt",           "Seals continuous monitoring scan results, risk register entries, and vulnerability findings."],
    ["MIA-CR",    "Model Integrity Attestation Receipt",         "Seals AI/ML model training artifacts and training completion records."],
    ["IAR-CR",    "Integrity Attestation Receipt",               "Seals training completion records and workforce acknowledgement artifacts."],
    ["GGAV-CR",   "Governance & Governance Attestation Voucher", "Seals board resolutions, code-of-conduct acknowledgements, and governance charter documents."],
    ["VGA-CR",    "Verified Gateway Attestation Receipt",        "Seals boundary-enforcement events including CORS, SSRF guard, and ingress filtering decisions."],
    ["ACM-CR",    "Artifact Chain Manifest Receipt",             "Seals SBOM manifests and software composition analysis artifacts."],
    ["HTBF-CR",   "HAK5 Bash Bunny Field Receipt",               "Seals field-device penetration test session records and payload stage attestations."],
    ["HTBC-CR",   "HAK5 Bash Bunny Config Receipt",              "Seals DuckyScript payload configurations and template attestations."],
    ["HTBE-CR",   "HAK5 Bash Bunny Evidence Receipt",            "Seals loot captures and device-registry evidence from field engagements."],
    ["HTBG-CR",   "HAK5 Bash Bunny CMMC/NIST Gate Receipt",      "Seals automated CMMC and NIST tagging decisions made during field operations."],
  ];
  receipts.forEach(([code, name, desc], i) => {
    const r = ws.addRow([code, name, desc]);
    r.height = 22;
    const bg = i % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell((cell, col) => {
      cell.font      = { size: 9, name: "Calibri", bold: col === 1 };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle", wrapText: true, indent: col === 1 ? 0 : 1 };
      cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
    });
    r.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    r.getCell(1).font      = { bold: true, size: 9, name: "Calibri", color: { argb: `FF${COLOR.gpGold}` } };
  });

  ws.getRow(ws.lastRow!.number + 1).height = 8;

  // CRTA chain explanation
  const cRow = ws.lastRow!.number + 1;
  sectionHeader(ws, cRow, 3, "WHAT IS THE CRTA CHAIN?");
  ws.mergeCells(cRow + 1, 1, cRow + 4, 3);
  const explain = ws.getCell(cRow + 1, 1);
  explain.value = `The CRTA (Compliance Receipt & Trust Attestation) chain is Guardian Posse's cryptographic audit backbone. ` +
    `Each receipt is a SHA-256 Merkle node linked to the previous node, forming a tamper-evident hash chain. ` +
    `When an assessor queries GET /api/{hub}/controls, each control's gpReceipt field contains the receipt code whose corresponding ` +
    `chain entry can be verified offline using the GP Verifier CLI. This provides non-repudiable proof that ` +
    `evidence artifacts existed and were unmodified at the time of assessment — satisfying audit trail requirements ` +
    `across CMMC L2 AU family, NIST 800-53 AU-10, HIPAA §164.312(b), SOC 2 CC2.1, ISO 27001 A.8.15, and PCI DSS 10.x.`;
  explain.font      = { size: 9, name: "Calibri", color: { argb: "FF374151" } };
  explain.alignment = { wrapText: true, vertical: "top", indent: 1 };
  explain.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.lgndBg}` } };
  [cRow + 1, cRow + 2, cRow + 3, cRow + 4].forEach(n => { ws.getRow(n).height = 14; });
}

// ── POAM workbook ─────────────────────────────────────────────────────────────

export function buildPoamWorkbook(opts: {
  frameworkName: string;
  frameworkId: string;
  controls: HubControl[];
  notes: Record<string, string[]>;
  schedule?: Record<string, string>;
  orgName?: string;
}): ExcelJS.Workbook {
  const { frameworkName, frameworkId, controls, notes, schedule = {}, orgName = "Guardian Posse Platform" } = opts;
  const items = derivePoamItems(controls, notes, schedule);
  const today = new Date().toISOString().slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Provable Compliance";
  wb.created  = new Date();
  wb.modified = new Date();

  // ── Sheet 1: Instructions ──
  buildInstructionsSheet(wb, frameworkName, frameworkId);

  // ── Sheet 2: POAM register ──
  const ws = wb.addWorksheet("POA&M Register", {
    views: [{ state: "frozen", ySplit: 6 }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      printTitlesRow: "6:6",
    },
  });

  // Title block
  ws.mergeCells("A1:N1");
  const t1 = ws.getCell("A1");
  t1.value     = `GUARDIAN POSSE — ${frameworkName.toUpperCase()} — PLAN OF ACTION & MILESTONES (POA&M)`;
  t1.font      = { bold: true, size: 13, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
  t1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:N2");
  const t2 = ws.getCell("A2");
  t2.value     = `Organization: ${orgName}   |   Framework: ${frameworkId}   |   Generated: ${today}   |   Open POA&M Items: ${items.length}`;
  t2.font      = { size: 10, color: { argb: `FF${COLOR.headerFg}` }, name: "Calibri" };
  t2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.subHdrBg}` } };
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
  t4.value     = `POSTURE SUMMARY — Total Controls: ${controls.length}   |   ✅ MET: ${met}   |   ⚠️ PARTIAL: ${partial}   |   ❌ NOT MET: ${notMet}   |   ➖ N/A: ${na}   |   Compliance Score: ${score}%`;
  t4.font      = { size: 10, bold: true, color: { argb: "FF0F172A" }, name: "Calibri" };
  t4.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  t4.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(4).height = 18;

  ws.mergeCells("A5:N5");
  const t5 = ws.getCell("A5");
  t5.value     = "⬇ Filter by Status or Family using column header dropdowns. Update columns highlighted in YELLOW with your organization's specific details.";
  t5.font      = { size: 9, italic: true, color: { argb: "FF374151" }, name: "Calibri" };
  t5.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBEB" } };
  t5.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(5).height = 18;

  // Column headers (row 6)
  const headers = [
    "POA&M ID", "Control ID", "Family", "Control Title",
    "Status", "Weakness / Gap", "Planned Countermeasure",
    "Point of Contact ✏", "Resources Required ✏", "Sched. Completion ✏",
    "Milestones ✏", "Notes", "GP Receipt", "Evidence Artifact ✏",
  ];
  headers.forEach((h, i) => {
    const bg = ["Point of Contact ✏","Resources Required ✏","Sched. Completion ✏","Milestones ✏","Evidence Artifact ✏"].includes(h)
      ? "92400E" : COLOR.headerBg;
    hdrCell(ws, 6, i + 1, h, bg);
  });
  ws.getRow(6).height = 30;

  // AutoFilter
  ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: 14 } };

  // Column widths
  const widths = [16, 14, 16, 26, 10, 44, 44, 16, 20, 16, 52, 40, 14, 44];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // Data rows with family-change visual separator
  let lastFamily = "";
  const overdueCount = items.filter(i => i.overdue).length;
  items.forEach((item, idx) => {
    const familyChange = item.family !== lastFamily;
    lastFamily = item.family;

    if (familyChange && idx > 0) {
      const sep = ws.addRow([]);
      sep.height = 4;
      sep.eachCell(c => {
        c.fill   = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.secHdr}` } };
        c.border = { top: { style: "medium", color: { argb: "FF94A3B8" } } };
      });
    }

    const overdueLabel = item.overdue ? ` ⚠ OVERDUE ${item.daysOverdue}d` : "";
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
      item.scheduledCompletion + overdueLabel,
      item.milestones,
      item.notes.join(" | ") || "—",
      item.gpReceipt,
      item.artifact,
    ]);
    r.height = 52;
    // Overdue rows get a red wash; normal rows alternate white/alt
    const bg = item.overdue
      ? "FFFEF2F2"
      : idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell((cell, col) => {
      cell.font      = { size: 9, name: "Calibri" };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border    = { bottom: { style: item.overdue ? "thin" : "hair", color: { argb: item.overdue ? "FFFCA5A5" : "FFE2E8F0" } } };
      if (col === 5) {
        cell.fill      = statusFill(item.status);
        cell.font      = { size: 9, bold: true, color: { argb: `FF${statusFg(item.status)}` }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
      }
      // Scheduled completion column: bold red when overdue
      if (col === 10 && item.overdue) {
        cell.font = { size: 9, bold: true, color: { argb: "FFB91C1C" }, name: "Calibri" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
      }
      // Highlight editable columns (but don't overwrite overdue date cell)
      if ([8, 9, 11, 14].includes(col)) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: item.overdue ? "FFFEF2F2" : "FFFFFBEB" } };
      }
    });
  });

  // Overdue summary annotation row
  if (overdueCount > 0) {
    const sep2 = ws.addRow([]);
    sep2.height = 6;
    const warn = ws.addRow([`⚠ ${overdueCount} OVERDUE ITEM${overdueCount > 1 ? "S" : ""} — Scheduled completion date(s) have passed. Immediate ISSO review required.`]);
    ws.mergeCells(`A${warn.number}:N${warn.number}`);
    warn.height = 20;
    const wc = warn.getCell(1);
    wc.font      = { size: 10, bold: true, color: { argb: "FFB91C1C" }, name: "Calibri" };
    wc.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
    wc.alignment = { horizontal: "center", vertical: "middle" };
  }

  if (items.length === 0) {
    const r = ws.addRow(["✅ No open POA&M items — all tracked controls are MET or N/A"]);
    ws.mergeCells(`A${r.number}:N${r.number}`);
    r.getCell(1).font      = { italic: true, color: { argb: "FF059669" }, size: 11, bold: true };
    r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(1).fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.met}` } };
    r.height = 28;
  }

  // ── Sheet 3: Domain summary ──
  const ws2 = wb.addWorksheet("Domain Summary", {
    views: [{ state: "frozen", ySplit: 3 }],
  });

  ws2.mergeCells("A1:G1");
  const s1 = ws2.getCell("A1");
  s1.value     = `${frameworkName} — Domain / Family Summary`;
  s1.font      = { bold: true, size: 12, color: { argb: `FF${COLOR.gpGold}` } };
  s1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  s1.alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 24;
  ws2.mergeCells("A2:G2");
  ws2.getRow(2).height = 6;

  ["Family ID", "Family Name", "Total", "MET", "PARTIAL", "NOT MET", "Score %"].forEach((h, i) => {
    hdrCell(ws2, 3, i + 1, h);
  });
  ws2.getRow(3).height = 24;
  ws2.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 7 } };
  [10, 36, 8, 8, 10, 10, 10].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });

  const families = [...new Set(controls.map(c => c.family))];
  families.forEach((f, idx) => {
    const fc     = controls.filter(c => c.family === f);
    const fmet   = fc.filter(c => c.status === "MET").length;
    const fpart  = fc.filter(c => c.status === "PARTIAL").length;
    const fnot   = fc.filter(c => c.status === "NOT_MET").length;
    const fna    = fc.filter(c => c.status === "N/A").length;
    const fscore = fc.length - fna > 0 ? Math.round((fmet / (fc.length - fna)) * 100) : 100;
    const r = ws2.addRow([f, fc[0]?.familyFull ?? f, fc.length, fmet, fpart, fnot, `${fscore}%`]);
    r.height = 18;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell(cell => {
      cell.font      = { size: 9 };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle" };
    });
    const scoreCell = r.getCell(7);
    if (fscore === 100) scoreCell.fill = statusFill("MET");
    else if (fscore >= 80) scoreCell.fill = statusFill("PARTIAL");
    else scoreCell.fill = statusFill("NOT_MET");
    scoreCell.font = { size: 9, bold: true };
    scoreCell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // Totals row
  const totRow = ws2.addRow(["ALL", "Grand Total", controls.length, met, partial, notMet, `${score}%`]);
  totRow.height = 22;
  totRow.eachCell(cell => {
    cell.font      = { bold: true, size: 10, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.alignment = { vertical: "middle" };
    cell.border    = { top: { style: "thin", color: { argb: "FF94A3B8" } } };
  });

  // ── Sheet 4: GP Receipt Legend ──
  buildLegendSheet(wb);

  return wb;
}

// ── Evidence collection workbook ──────────────────────────────────────────────

export function buildEvidenceWorkbook(opts: {
  frameworkName: string;
  frameworkId?: string;
  controls: HubControl[];
  orgName?: string;
}): ExcelJS.Workbook {
  const { frameworkName, frameworkId = frameworkName, controls, orgName = "Guardian Posse Platform" } = opts;
  const today = new Date().toISOString().slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Provable Compliance";
  wb.created  = new Date();
  wb.modified = new Date();

  // ── Sheet 1: Instructions ──
  buildInstructionsSheet(wb, frameworkName, frameworkId);

  // ── Sheet 2: Evidence collection ──
  const ws = wb.addWorksheet("Evidence Collection", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      printTitlesRow: "4:4",
    },
  });

  ws.mergeCells("A1:I1");
  const t1 = ws.getCell("A1");
  t1.value     = `GUARDIAN POSSE — ${frameworkName.toUpperCase()} — EVIDENCE COLLECTION REGISTER`;
  t1.font      = { bold: true, size: 13, color: { argb: `FF${COLOR.gpGold}` } };
  t1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  t1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:I2");
  const t2 = ws.getCell("A2");
  t2.value     = `Organization: ${orgName}   |   Framework: ${frameworkId}   |   Generated: ${today}   |   Total Controls: ${controls.length}   |   Complete the highlighted "Assessor Notes" column (Col I) as evidence is gathered.`;
  t2.font      = { size: 9, color: { argb: `FF${COLOR.headerFg}` } };
  t2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.subHdrBg}` } };
  t2.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  ws.getRow(2).height = 20;

  // Posture summary bar
  const met     = controls.filter(c => c.status === "MET").length;
  const partial = controls.filter(c => c.status === "PARTIAL").length;
  const notMet  = controls.filter(c => c.status === "NOT_MET").length;
  const na      = controls.filter(c => c.status === "N/A").length;
  const score   = (controls.length - na) > 0 ? Math.round((met / (controls.length - na)) * 100) : 0;
  ws.mergeCells("A3:I3");
  const t3 = ws.getCell("A3");
  t3.value     = `POSTURE: ${score}% Compliant   |   ✅ MET: ${met}   |   ⚠️ PARTIAL: ${partial}   |   ❌ NOT MET: ${notMet}   |   ➖ N/A: ${na}   |   ⬇ Use column header dropdowns to filter`;
  t3.font      = { size: 9, bold: true, color: { argb: "FF0F172A" }, name: "Calibri" };
  t3.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  t3.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(3).height = 18;

  ["Control ID", "Control Title", "Family", "Status", "Implementation Mechanism",
    "GP Receipt Primitive", "Evidence Artifact / Reference", "Assessment Status", "Assessor Notes ✏"].forEach((h, i) => {
    const bg = h.includes("✏") ? "92400E" : COLOR.headerBg;
    hdrCell(ws, 4, i + 1, h, bg);
  });
  ws.getRow(4).height = 30;

  // AutoFilter
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 9 } };

  [14, 30, 24, 12, 50, 16, 50, 16, 38].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  let lastFamily = "";
  controls.forEach((c, idx) => {
    const familyChange = c.family !== lastFamily;
    lastFamily = c.family;

    if (familyChange && idx > 0) {
      const sep = ws.addRow([]);
      sep.height = 4;
      sep.eachCell(cell => {
        cell.fill   = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.secHdr}` } };
        cell.border = { top: { style: "medium", color: { argb: "FF94A3B8" } } };
      });
    }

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
    r.height = 40;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell((cell, col) => {
      cell.font      = { size: 9, name: "Calibri" };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      if (col === 4) {
        cell.fill      = statusFill(c.status);
        cell.font      = { size: 9, bold: true, color: { argb: `FF${statusFg(c.status)}` } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (col === 9) {
        cell.fill   = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBEB" } };
        cell.border = { bottom: { style: "thin", color: { argb: "FFFCD34D" } },
                        left:   { style: "thin", color: { argb: "FFFCD34D" } } };
      }
    });
  });

  // ── Sheet 3: Domain summary ──
  const ws2 = wb.addWorksheet("Domain Summary", {
    views: [{ state: "frozen", ySplit: 3 }],
  });
  ws2.mergeCells("A1:G1");
  const ds = ws2.getCell("A1");
  ds.value     = `${frameworkName} — Domain Summary`;
  ds.font      = { bold: true, size: 12, color: { argb: `FF${COLOR.gpGold}` } };
  ds.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  ds.alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 24;
  ws2.mergeCells("A2:G2");
  ws2.getRow(2).height = 6;
  ["Family ID", "Family Name", "Total", "MET", "PARTIAL", "NOT MET", "Score %"].forEach((h, i) => {
    hdrCell(ws2, 3, i + 1, h);
  });
  ws2.getRow(3).height = 24;
  ws2.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 7 } };
  [10, 36, 8, 8, 10, 10, 10].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });
  const families2 = [...new Set(controls.map(c => c.family))];
  families2.forEach((f, idx) => {
    const fc     = controls.filter(c => c.family === f);
    const fmet   = fc.filter(c => c.status === "MET").length;
    const fpart  = fc.filter(c => c.status === "PARTIAL").length;
    const fnot   = fc.filter(c => c.status === "NOT_MET").length;
    const fna    = fc.filter(c => c.status === "N/A").length;
    const fscore = fc.length - fna > 0 ? Math.round((fmet / (fc.length - fna)) * 100) : 100;
    const r = ws2.addRow([f, fc[0]?.familyFull ?? f, fc.length, fmet, fpart, fnot, `${fscore}%`]);
    r.height = 18;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell(cell => {
      cell.font = { size: 9 }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle" };
    });
    const sc = r.getCell(7);
    if (fscore === 100) sc.fill = statusFill("MET");
    else if (fscore >= 80) sc.fill = statusFill("PARTIAL");
    else sc.fill = statusFill("NOT_MET");
    sc.font = { size: 9, bold: true }; sc.alignment = { horizontal: "center", vertical: "middle" };
  });

  // ── Sheet 4: GP Receipt Legend ──
  buildLegendSheet(wb);

  return wb;
}

// ── Consolidated multi-framework workbook ─────────────────────────────────────

export function buildConsolidatedWorkbook(opts: {
  frameworks: Array<{
    frameworkName: string;
    frameworkId: string;
    controls: HubControl[];
    notes: Record<string, string[]>;
  }>;
  orgName?: string;
}): ExcelJS.Workbook {
  const { frameworks, orgName = "Guardian Posse Platform" } = opts;
  const today = new Date().toISOString().slice(0, 10);

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Provable Compliance";
  wb.created  = new Date();
  wb.modified = new Date();

  // ── Cover sheet ──
  const cover = wb.addWorksheet("📊 All Frameworks Summary", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  cover.mergeCells("A1:H1");
  const ct = cover.getCell("A1");
  ct.value     = "GUARDIAN POSSE — MULTI-FRAMEWORK COMPLIANCE SUMMARY";
  ct.font      = { bold: true, size: 16, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
  ct.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
  ct.alignment = { horizontal: "center", vertical: "middle" };
  cover.getRow(1).height = 36;

  cover.mergeCells("A2:H2");
  const cs = cover.getCell("A2");
  cs.value     = `Organization: ${orgName}   |   Generated: ${today}   |   Frameworks: ${frameworks.length}`;
  cs.font      = { size: 10, color: { argb: `FF${COLOR.headerFg}` }, name: "Calibri" };
  cs.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.subHdrBg}` } };
  cs.alignment = { horizontal: "center", vertical: "middle" };
  cover.getRow(2).height = 20;
  cover.getRow(3).height = 8;

  ["Framework", "Standard", "Total", "MET", "PARTIAL", "NOT MET", "N/A", "Score %"].forEach((h, i) => {
    hdrCell(cover, 4, i + 1, h);
  });
  cover.getRow(4).height = 24;
  cover.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 8 } };
  [32, 22, 10, 10, 12, 12, 8, 10].forEach((w, i) => { cover.getColumn(i + 1).width = w; });

  frameworks.forEach(({ frameworkName, frameworkId, controls }, idx) => {
    const fmet   = controls.filter(c => c.status === "MET").length;
    const fpart  = controls.filter(c => c.status === "PARTIAL").length;
    const fnot   = controls.filter(c => c.status === "NOT_MET").length;
    const fna    = controls.filter(c => c.status === "N/A").length;
    const fscore = controls.length - fna > 0 ? Math.round((fmet / (controls.length - fna)) * 100) : 100;
    const r = cover.addRow([frameworkName, frameworkId, controls.length, fmet, fpart, fnot, fna, `${fscore}%`]);
    r.height = 22;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
    r.eachCell(cell => {
      cell.font = { size: 10, name: "Calibri" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle" };
    });
    const sc = r.getCell(8);
    if (fscore === 100) sc.fill = statusFill("MET");
    else if (fscore >= 80) sc.fill = statusFill("PARTIAL");
    else sc.fill = statusFill("NOT_MET");
    sc.font = { size: 10, bold: true }; sc.alignment = { horizontal: "center", vertical: "middle" };
  });

  // Totals
  const allC = frameworks.flatMap(f => f.controls);
  const totMet = allC.filter(c => c.status === "MET").length;
  const totPart = allC.filter(c => c.status === "PARTIAL").length;
  const totNot = allC.filter(c => c.status === "NOT_MET").length;
  const totNa = allC.filter(c => c.status === "N/A").length;
  const totScore = allC.length - totNa > 0 ? Math.round((totMet / (allC.length - totNa)) * 100) : 0;
  const tot = cover.addRow(["GRAND TOTAL", "ALL FRAMEWORKS", allC.length, totMet, totPart, totNot, totNa, `${totScore}%`]);
  tot.height = 24;
  tot.eachCell(cell => {
    cell.font = { bold: true, size: 11, name: "Calibri" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.alignment = { vertical: "middle" };
    cell.border = { top: { style: "medium", color: { argb: "FF64748B" } } };
  });

  // ── Per-framework tabs (POAM items only) ──
  frameworks.forEach(({ frameworkName, frameworkId, controls, notes }) => {
    const items = derivePoamItems(controls, notes);
    const shortName = frameworkId.slice(0, 28);
    const ws = wb.addWorksheet(`⚠ ${shortName} POA&M`, {
      views: [{ state: "frozen", ySplit: 4 }],
    });

    ws.mergeCells("A1:N1");
    const wt = ws.getCell("A1");
    wt.value     = `${frameworkName} — Open POA&M Items (${items.length})`;
    wt.font      = { bold: true, size: 12, color: { argb: `FF${COLOR.gpGold}` }, name: "Calibri" };
    wt.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${COLOR.headerBg}` } };
    wt.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 24;

    ws.mergeCells("A2:N2");
    ws.getRow(2).height = 6;

    const hdrs = ["POA&M ID","Control ID","Family","Control Title","Status","Weakness / Gap","Planned Countermeasure","Point of Contact","Resources","Sched. Completion","Milestones","Notes","GP Receipt","Evidence Artifact"];
    hdrs.forEach((h, i) => hdrCell(ws, 3, i + 1, h));
    ws.getRow(3).height = 24;
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 14 } };
    [16,14,12,24,10,42,42,14,18,14,46,36,12,42].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

    items.forEach((item, idx) => {
      const r = ws.addRow([item.poamId,item.controlId,item.family,item.title,item.status,item.weakness,item.countermeasure,item.pointOfContact,item.resources,item.scheduledCompletion,item.milestones,item.notes.join(" | ")||"—",item.gpReceipt,item.artifact]);
      r.height = 44;
      const bg = idx % 2 === 0 ? "FFFFFFFF" : `FF${COLOR.rowAlt}`;
      r.eachCell((cell, col) => {
        cell.font = { size: 9, name: "Calibri" };
        cell.alignment = { vertical: "top", wrapText: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.border = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
        if (col === 5) { cell.fill = statusFill(item.status); cell.font = { size: 9, bold: true, color: { argb: `FF${statusFg(item.status)}` } }; cell.alignment = { horizontal: "center", vertical: "middle" }; }
      });
    });
    if (items.length === 0) {
      const r = ws.addRow(["✅ All controls MET or N/A — no open POA&M items for this framework"]);
      ws.mergeCells(`A${r.number}:N${r.number}`);
      r.getCell(1).font = { italic: true, color: { argb: "FF059669" }, size: 10 };
      r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
      r.height = 24;
    }
  });

  buildLegendSheet(wb);

  return wb;
}
