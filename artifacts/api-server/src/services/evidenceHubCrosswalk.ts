/**
 * GP Evidence Crosswalk — maps each GP receipt primitive to the framework
 * controls it satisfies across all 8 compliance frameworks.
 *
 * A QSA can use this to quickly identify "one artifact, many frameworks"
 * opportunities and reduce redundant evidence collection effort.
 */
import ExcelJS from "exceljs";

// ── Framework IDs ─────────────────────────────────────────────────────────────

export const FRAMEWORKS = [
  { id: "CMMC",        label: "CMMC Level 2",          version: "NIST SP 800-171 Rev 2" },
  { id: "FEDRAMP",     label: "FedRAMP Moderate",       version: "NIST SP 800-53 Rev 5"  },
  { id: "HIPAA",       label: "HIPAA Security Rule",    version: "45 CFR §164"            },
  { id: "NERC-CIP",    label: "NERC CIP",               version: "CIP-002 through CIP-014"},
  { id: "SOC2",        label: "SOC 2 Type II",          version: "2017 Trust Services"    },
  { id: "PCI-DSS-4.0", label: "PCI DSS 4.0",            version: "12 Requirements"        },
  { id: "ISO-27001",   label: "ISO/IEC 27001:2022",     version: "Annex A"                },
  { id: "NIST-800-171",label: "NIST SP 800-171 Rev 2",  version: "14 Families"            },
] as const;

type FwId = typeof FRAMEWORKS[number]["id"];

// ── Crosswalk rows ────────────────────────────────────────────────────────────

export interface CrosswalkRow {
  gpArtifact: string;
  gpReceipt:  string;
  category:   string;
  description: string;
  satisfies:  Partial<Record<FwId, string[]>>;
}

export const CROSSWALK: CrosswalkRow[] = [
  {
    gpArtifact:  "CRTA Timestamp Anchor",
    gpReceipt:   "CRTA-CR",
    category:    "Audit & Accountability",
    description: "Cryptographic receipt anchoring every logged event to a Merkle-chain timestamp; provides tamper-evident evidence of when an action occurred and by whom.",
    satisfies: {
      "CMMC":         ["AU.2.041","AU.2.042","AU.3.045","AU.3.046","AU.5.055"],
      "FEDRAMP":      ["AU-2","AU-3","AU-9","AU-12","AU-14"],
      "HIPAA":        ["§164.308(a)(1)(ii)(D)","§164.312(b)","§164.312(c)(1)"],
      "NERC-CIP":     ["CIP-007-6 R4","CIP-007-6 R5"],
      "SOC2":         ["CC7.1","CC7.2","CC7.3"],
      "PCI-DSS-4.0":  ["R10.1","R10.2","R10.3","R10.5"],
      "ISO-27001":    ["A.8.15","A.8.17","A.8.16"],
      "NIST-800-171": ["3.3.1","3.3.2","3.13.1"],
    },
  },
  {
    gpArtifact:  "Access Control List Receipt",
    gpReceipt:   "ACL-CR",
    category:    "Access Control",
    description: "Cryptographic receipt issued at every access-decision boundary (requireAuth, requireAdmin, requireActionToken). Binds user identity, resource, action, and outcome to a verifiable chain entry.",
    satisfies: {
      "CMMC":         ["AC.1.001","AC.1.002","AC.2.006","AC.2.007","AC.3.014"],
      "FEDRAMP":      ["AC-2","AC-3","AC-6","AC-7","AC-11"],
      "HIPAA":        ["§164.308(a)(3)(ii)(A)","§164.308(a)(4)","§164.312(a)(1)","§164.312(a)(2)(i)"],
      "NERC-CIP":     ["CIP-004-6 R4","CIP-005-7 R1","CIP-007-6 R5"],
      "SOC2":         ["CC6.1","CC6.2","CC6.3","CC6.6"],
      "PCI-DSS-4.0":  ["R7.1","R7.2","R7.3","R8.2","R8.3"],
      "ISO-27001":    ["A.5.15","A.5.17","A.5.18","A.8.2","A.8.5"],
      "NIST-800-171": ["3.1.1","3.1.2","3.1.3","3.5.1","3.5.2"],
    },
  },
  {
    gpArtifact:  "SpiderClaw V2 VeriGate Cross Receipt",
    gpReceipt:   "SC2VG-CR",
    category:    "Network & Transmission Security",
    description: "End-to-end mTLS relay receipt from SpiderClaw V2. Proves that every remote session traversed the enforced relay with a session-bound identity claim and mutual certificate authentication.",
    satisfies: {
      "CMMC":         ["AC.2.013","SC.3.177","SC.3.185","SC.3.187","IA.3.083"],
      "FEDRAMP":      ["AC-17","SC-8","SC-28","IA-3","IA-8"],
      "HIPAA":        ["§164.312(a)(2)(iv)","§164.312(e)(1)","§164.312(e)(2)(ii)"],
      "NERC-CIP":     ["CIP-005-7 R1","CIP-005-7 R2","CIP-007-6 R3"],
      "SOC2":         ["CC6.6","CC6.7","CC6.8"],
      "PCI-DSS-4.0":  ["R4.1","R4.2","R6.4"],
      "ISO-27001":    ["A.8.20","A.8.22","A.8.23","A.8.24"],
      "NIST-800-171": ["3.1.12","3.13.8","3.13.15","3.5.3"],
    },
  },
  {
    gpArtifact:  "VeriGate Gate-A Receipt",
    gpReceipt:   "VGA-CR",
    category:    "Information Flow & Boundary Protection",
    description: "Policy-enforcement receipt at every information-flow decision point (inter-service calls, cross-boundary data transfers). Validates direction, classification, and authorization at each gate.",
    satisfies: {
      "CMMC":         ["AC.1.003","AC.2.006","SC.1.001","SC.3.177"],
      "FEDRAMP":      ["AC-4","SC-7","SI-4","CA-3","CA-9"],
      "HIPAA":        ["§164.308(a)(4)(ii)(B)","§164.312(e)(1)"],
      "NERC-CIP":     ["CIP-005-7 R1","CIP-007-6 R1"],
      "SOC2":         ["CC6.4","CC6.6","CC6.7","CC8.1"],
      "PCI-DSS-4.0":  ["R1.2","R1.3","R1.4","R4.1"],
      "ISO-27001":    ["A.8.20","A.8.21","A.8.22"],
      "NIST-800-171": ["3.1.3","3.13.1","3.13.2","3.13.5"],
    },
  },
  {
    gpArtifact:  "Model Impact Assessment Receipt",
    gpReceipt:   "MIA-CR",
    category:    "AI Governance & System Use Notification",
    description: "Per-inference receipt recording AI model inputs (hashed), decision logic, output classification, and human-in-the-loop override signal. Satisfies AI governance and informed-consent requirements.",
    satisfies: {
      "CMMC":         ["CA.2.158","AC.1.002"],
      "FEDRAMP":      ["PL-1","PL-4","SA-4","AC-8"],
      "HIPAA":        ["§164.308(a)(8)","§164.312(b)"],
      "NERC-CIP":     ["CIP-003-8 R2"],
      "SOC2":         ["CC1.1","CC1.2","CC2.1","CC2.2"],
      "PCI-DSS-4.0":  ["R12.3","R12.4"],
      "ISO-27001":    ["A.5.36","A.5.37","A.8.16"],
      "NIST-800-171": ["3.12.1","3.12.2","3.12.4"],
    },
  },
  {
    gpArtifact:  "ATO Authorization Receipt",
    gpReceipt:   "ATOA-CR",
    category:    "Authorization to Operate",
    description: "Sealed ATO / cATO receipt from the FAM-ATO chain. Encodes the authorizing official designation, assessment package reference, authorization boundary, and ongoing ConMon commitment.",
    satisfies: {
      "CMMC":         ["CA.2.158","CA.2.159","CA.3.161","CA.3.162"],
      "FEDRAMP":      ["CA-2","CA-5","CA-6","CA-7","RA-3","SA-4"],
      "HIPAA":        ["§164.308(a)(1)(i)","§164.308(a)(8)"],
      "NERC-CIP":     ["CIP-010-4 R3","CIP-003-8 R4"],
      "SOC2":         ["CC2.3","CC3.1","CC3.2","CC4.1","CC4.2"],
      "PCI-DSS-4.0":  ["R12.4","R12.5","R12.6"],
      "ISO-27001":    ["A.5.35","A.5.36","A.5.37","A.6.1"],
      "NIST-800-171": ["3.12.1","3.12.2","3.12.3","3.12.4"],
    },
  },
  {
    gpArtifact:  "OT Compliance Database Receipt",
    gpReceipt:   "OICDB-CR",
    category:    "Continuous Monitoring & OT Security",
    description: "Continuous-monitoring cycle receipt from OTComply. Records posture scan results, delta computation against prior baseline, and remediation queue state. Generated on each ConMon cycle.",
    satisfies: {
      "CMMC":         ["CA.2.158","CA.3.161","SI.2.214","SI.3.219"],
      "FEDRAMP":      ["CA-7","SI-2","SI-3","SI-4","RA-5"],
      "HIPAA":        ["§164.308(a)(1)(ii)(D)","§164.308(a)(8)"],
      "NERC-CIP":     ["CIP-007-6 R2","CIP-007-6 R3","CIP-010-4 R1","CIP-010-4 R2"],
      "SOC2":         ["CC7.1","CC7.2","CC7.4","CC7.5"],
      "PCI-DSS-4.0":  ["R11.3","R11.4","R11.5","R12.4"],
      "ISO-27001":    ["A.8.8","A.8.9","A.8.16","A.5.29"],
      "NIST-800-171": ["3.11.1","3.11.2","3.11.3","3.14.1","3.14.2"],
    },
  },
  {
    gpArtifact:  "Event Correlation Chain Receipt",
    gpReceipt:   "EVCC-CR",
    category:    "Incident Response & Event Correlation",
    description: "Incident-response chain receipt binding correlated events, IR ticket state, containment action log, and chain-of-custody signature. Proves that every detected event was tracked to closure.",
    satisfies: {
      "CMMC":         ["IR.2.092","IR.2.093","IR.3.098","IR.5.106"],
      "FEDRAMP":      ["IR-4","IR-5","IR-6","IR-8","AU-6"],
      "HIPAA":        ["§164.308(a)(6)(i)","§164.308(a)(6)(ii)"],
      "NERC-CIP":     ["CIP-008-6 R1","CIP-008-6 R2","CIP-008-6 R3"],
      "SOC2":         ["CC7.3","CC7.4","CC7.5","CC8.1"],
      "PCI-DSS-4.0":  ["R10.7","R12.10","R12.11"],
      "ISO-27001":    ["A.5.24","A.5.25","A.5.26","A.5.27","A.5.28"],
      "NIST-800-171": ["3.6.1","3.6.2","3.6.3","3.3.1"],
    },
  },
  {
    gpArtifact:  "Identification & Authentication Receipt",
    gpReceipt:   "IAR-CR",
    category:    "Identity & Authentication",
    description: "Per-session identity receipt from the Clerk authentication layer. Records MFA factor used, session duration, device fingerprint, and token expiry. Issued on each successful authentication event.",
    satisfies: {
      "CMMC":         ["IA.1.076","IA.1.077","IA.2.078","IA.2.079","IA.3.083"],
      "FEDRAMP":      ["IA-2","IA-3","IA-5","IA-8","IA-11"],
      "HIPAA":        ["§164.308(a)(5)(ii)(C)","§164.312(a)(2)(i)","§164.312(d)"],
      "NERC-CIP":     ["CIP-005-7 R1","CIP-007-6 R5"],
      "SOC2":         ["CC6.1","CC6.2"],
      "PCI-DSS-4.0":  ["R8.2","R8.3","R8.4","R8.5","R8.6"],
      "ISO-27001":    ["A.5.14","A.5.16","A.5.17","A.8.5"],
      "NIST-800-171": ["3.5.1","3.5.2","3.5.3","3.5.4","3.5.5","3.5.6"],
    },
  },
  {
    gpArtifact:  "Configuration Baseline Seal",
    gpReceipt:   "CRTA-CR (CM)",
    category:    "Configuration Management",
    description: "CM-Vault baseline seal. Cryptographically binds the approved system configuration snapshot to a CRTA chain entry. Any deviation from baseline triggers an ECO change-order gate before re-sealing.",
    satisfies: {
      "CMMC":         ["CM.2.061","CM.2.062","CM.3.068","CM.3.069"],
      "FEDRAMP":      ["CM-2","CM-3","CM-6","CM-7","CM-8"],
      "HIPAA":        ["§164.308(a)(1)(ii)(B)","§164.310(a)(2)(i)"],
      "NERC-CIP":     ["CIP-010-4 R1","CIP-010-4 R2","CIP-010-4 R3"],
      "SOC2":         ["CC6.1","CC7.1","CC8.1"],
      "PCI-DSS-4.0":  ["R2.2","R2.3","R6.3","R6.5"],
      "ISO-27001":    ["A.8.8","A.8.9","A.8.32","A.5.10"],
      "NIST-800-171": ["3.4.1","3.4.2","3.4.3","3.4.4","3.4.5","3.4.6"],
    },
  },
];

// ── Colors ────────────────────────────────────────────────────────────────────

const C = {
  headerBg:  "1A2233",
  headerFg:  "FFFFFF",
  gpGold:    "C9A227",
  subHdrBg:  "253550",
  cat:       "1E3A5F",
  catFg:     "E2E8F0",
  yes:       "D1FAE5",
  yesFg:     "065F46",
  none:      "F1F5F9",
  noneFg:    "94A3B8",
  rowA:      "FFFFFF",
  rowB:      "F8FAFC",
};

// ── Builder ───────────────────────────────────────────────────────────────────

export function buildCrosswalkWorkbook(orgName = "Guardian Posse Platform"): ExcelJS.Workbook {
  const today = new Date().toISOString().slice(0, 10);
  const wb    = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Provable Compliance";
  wb.created  = new Date();
  wb.modified = new Date();

  // ── Sheet 1: Cover ────────────────────────────────────────────────────────

  const cover = wb.addWorksheet("📋 Crosswalk Guide");
  cover.mergeCells("A1:K1");
  const ct = cover.getCell("A1");
  ct.value     = "GUARDIAN POSSE — MULTI-FRAMEWORK EVIDENCE CROSSWALK";
  ct.font      = { bold: true, size: 16, color: { argb: `FF${C.gpGold}` }, name: "Calibri" };
  ct.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.headerBg}` } };
  ct.alignment = { horizontal: "center", vertical: "middle" };
  cover.getRow(1).height = 36;

  cover.mergeCells("A2:K2");
  const cs = cover.getCell("A2");
  cs.value     = `Organization: ${orgName}   |   Generated: ${today}   |   GP Evidence Artifacts: ${CROSSWALK.length}   |   Frameworks: ${FRAMEWORKS.length}`;
  cs.font      = { size: 10, color: { argb: `FF${C.headerFg}` }, name: "Calibri" };
  cs.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.subHdrBg}` } };
  cs.alignment = { horizontal: "center", vertical: "middle" };
  cover.getRow(2).height = 20;

  cover.mergeCells("A3:K3");
  cover.getRow(3).height = 6;

  const guide = [
    ["Purpose",      "This crosswalk shows which GP evidence artifacts simultaneously satisfy controls across multiple compliance frameworks."],
    ["How to use",   "Find a GP Receipt in column C. The control IDs listed under each framework column are satisfied by that artifact."],
    ["Leverage",     "'One artifact, many frameworks' — a single CRTA-CR receipt anchors audit evidence for FedRAMP AU-2, HIPAA §164.312(b), PCI R10.1, and more simultaneously."],
    ["Evidence",     "Each listed control can be cross-referenced against the framework's dedicated POAM workbook for artifact-level detail."],
    ["Maintenance",  "Control mappings are reviewed quarterly. Contact ISSO to request a framework-specific evidence package."],
  ];

  guide.forEach(([key, val], i) => {
    const r = cover.addRow([key, val]);
    r.height = 28;
    r.getCell(1).font = { bold: true, size: 10, color: { argb: `FF${C.gpGold}` }, name: "Calibri" };
    r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.headerBg}` } };
    r.getCell(2).font = { size: 10, name: "Calibri" };
    r.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: i % 2 === 0 ? `FF${C.rowA}` : `FF${C.rowB}` } };
    r.getCell(2).alignment = { wrapText: true };
    cover.mergeCells(`B${r.number}:K${r.number}`);
  });

  cover.getColumn(1).width = 18;
  cover.getColumn(2).width = 90;

  // ── Sheet 2: Matrix (GP artifact × Framework → control IDs) ──────────────

  const ws = wb.addWorksheet("🔀 Crosswalk Matrix", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 5 }],
  });

  // Title
  ws.mergeCells(`A1:${String.fromCharCode(65 + 3 + FRAMEWORKS.length)}1`);
  const t1 = ws.getCell("A1");
  t1.value     = `GUARDIAN POSSE — MULTI-FRAMEWORK CONTROL CROSSWALK`;
  t1.font      = { bold: true, size: 13, color: { argb: `FF${C.gpGold}` }, name: "Calibri" };
  t1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.headerBg}` } };
  t1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells(`A2:${String.fromCharCode(65 + 3 + FRAMEWORKS.length)}2`);
  const t2 = ws.getCell("A2");
  t2.value     = `Organization: ${orgName}   |   Generated: ${today}   |   Cells show framework control IDs satisfied by each GP artifact`;
  t2.font      = { size: 10, color: { argb: `FF${C.headerFg}` }, name: "Calibri" };
  t2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.subHdrBg}` } };
  t2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 18;

  ws.mergeCells(`A3:${String.fromCharCode(65 + 3 + FRAMEWORKS.length)}3`);
  ws.getRow(3).height = 6;

  // Framework sub-headers (row 4)
  ["GP Artifact","Category","Receipt","Description", ...FRAMEWORKS.map(f => f.label)].forEach((h, i) => {
    const cell = ws.getCell(4, i + 1);
    cell.value     = h;
    cell.font      = { bold: true, size: 9, color: { argb: `FF${C.headerFg}` }, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: i < 4 ? `FF${C.cat}` : `FF${C.headerBg}` } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border    = { bottom: { style: "medium", color: { argb: "FF94A3B8" } } };
  });
  ws.getRow(4).height = 36;

  // Version sub-row (row 5)
  ["","","","", ...FRAMEWORKS.map(f => f.version)].forEach((v, i) => {
    if (!v) return;
    const cell = ws.getCell(5, i + 1);
    cell.value     = v;
    cell.font      = { italic: true, size: 8, color: { argb: `FF${C.catFg}` }, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.subHdrBg}` } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws.getRow(5).height = 22;
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 4 + FRAMEWORKS.length } };

  // Column widths
  [28, 22, 14, 44, ...FRAMEWORKS.map(() => 26)].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  // Data rows
  let lastCat = "";
  CROSSWALK.forEach((row, idx) => {
    const catChange = row.category !== lastCat;
    lastCat = row.category;

    if (catChange && idx > 0) {
      const sep = ws.addRow([]);
      sep.height = 3;
      sep.eachCell(c => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } }; });
    }

    const cells = [
      row.gpArtifact,
      row.category,
      row.gpReceipt,
      row.description,
      ...FRAMEWORKS.map(f => (row.satisfies[f.id] ?? []).join(", ")),
    ];

    const r = ws.addRow(cells);
    r.height = 56;
    const bg = idx % 2 === 0 ? `FF${C.rowA}` : `FF${C.rowB}`;

    r.eachCell((cell, col) => {
      cell.font      = { size: 9, name: "Calibri" };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };

      if (col <= 3) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.cat}` } };
        cell.font = { size: 9, bold: col <= 2, color: { argb: `FF${C.catFg}` }, name: "Calibri" };
      } else if (col === 4) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.font = { size: 9, italic: true, color: { argb: "FF374151" }, name: "Calibri" };
      } else {
        const hasControls = String(cell.value ?? "").length > 0;
        cell.fill = {
          type: "pattern", pattern: "solid",
          fgColor: { argb: hasControls ? `FF${C.yes}` : `FF${C.none}` },
        };
        cell.font = {
          size: 9, name: "Calibri",
          color: { argb: hasControls ? `FF${C.yesFg}` : `FF${C.noneFg}` },
        };
        cell.alignment = { vertical: "top", wrapText: true };
      }
    });
  });

  // ── Sheet 3: Leverage Summary (control count per artifact) ────────────────

  const ls = wb.addWorksheet("📊 Leverage Summary");
  ls.mergeCells("A1:D1");
  const lh = ls.getCell("A1");
  lh.value     = "EVIDENCE LEVERAGE SUMMARY — Controls Satisfied Per GP Artifact";
  lh.font      = { bold: true, size: 13, color: { argb: `FF${C.gpGold}` }, name: "Calibri" };
  lh.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.headerBg}` } };
  lh.alignment = { horizontal: "center", vertical: "middle" };
  ls.getRow(1).height = 28;

  ["GP Artifact","Receipt","Frameworks Covered","Total Controls Satisfied"].forEach((h, i) => {
    const cell = ls.getCell(2, i + 1);
    cell.value     = h;
    cell.font      = { bold: true, size: 9, color: { argb: `FF${C.headerFg}` }, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C.headerBg}` } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  ls.getRow(2).height = 24;
  ls.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 4 } };

  [...CROSSWALK]
    .map(row => ({
      ...row,
      fwCount:   Object.keys(row.satisfies).length,
      ctrlCount: Object.values(row.satisfies).flat().length,
    }))
    .sort((a, b) => b.ctrlCount - a.ctrlCount)
    .forEach((row, idx) => {
      const r = ls.addRow([row.gpArtifact, row.gpReceipt, row.fwCount, row.ctrlCount]);
      r.height = 22;
      const bg = idx % 2 === 0 ? `FF${C.rowA}` : `FF${C.rowB}`;
      r.eachCell(cell => {
        cell.font      = { size: 10, name: "Calibri" };
        cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.alignment = { vertical: "middle" };
      });
      r.getCell(3).font = { size: 10, bold: true, name: "Calibri", color: { argb: `FF${C.yesFg}` } };
      r.getCell(4).font = { size: 10, bold: true, name: "Calibri", color: { argb: `FF${C.yesFg}` } };
    });

  [30, 18, 20, 26].forEach((w, i) => { ls.getColumn(i + 1).width = w; });

  return wb;
}
