/**
 * Assessment Readiness Checklist (ARC) — GP Invention
 *
 * Per-framework pre-assessment preparation tool. For each control family,
 * shows: evidence on hand, evidence gaps, anticipated assessor questions,
 * and a readiness confidence score. Designed to eliminate surprises at
 * formal assessment time.
 *
 * GET /api/evidence-hub/arc/frameworks              — list with readiness scores
 * GET /api/evidence-hub/arc/:frameworkId            — full checklist JSON
 * GET /api/evidence-hub/arc/:frameworkId/export.xlsx — downloadable checklist
 */
import { Router } from "express";
import ExcelJS from "exceljs";
import { requireAuth } from "../middleware/security.js";

export const arcRouter = Router();

const HUB_DEFS: Record<string, { name: string; endpoint: string; controlsKey: string; controlsPath: string; threshold: number }> = {
  FEDRAMP:       { name: "FedRAMP Moderate",        endpoint: "fedramp-hub",    controlsKey: "controls",  controlsPath: "/controls", threshold: 85 },
  CMMC:          { name: "CMMC Level 2",             endpoint: "cmmc-hub",       controlsKey: "practices", controlsPath: "/evidence", threshold: 95 },
  HIPAA:         { name: "HIPAA Security Rule",      endpoint: "hipaa-hub",      controlsKey: "controls",  controlsPath: "/controls", threshold: 85 },
  "NERC-CIP":    { name: "NERC CIP",                 endpoint: "nerc-hub",       controlsKey: "controls",  controlsPath: "/controls", threshold: 90 },
  SOC2:          { name: "SOC 2 Type II",            endpoint: "soc2-hub",       controlsKey: "controls",  controlsPath: "/controls", threshold: 80 },
  "PCI-DSS-4.0": { name: "PCI DSS 4.0",             endpoint: "pci-hub",        controlsKey: "controls",  controlsPath: "/controls", threshold: 90 },
  "ISO-27001":   { name: "ISO/IEC 27001:2022",       endpoint: "iso27001-hub",   controlsKey: "controls",  controlsPath: "/controls", threshold: 80 },
  "NIST-800-171":{ name: "NIST SP 800-171 Rev 2",   endpoint: "nist800171-hub", controlsKey: "controls",  controlsPath: "/controls", threshold: 90 },
};

// Anticipated assessor questions per control family (authoritative, concise)
const ASSESSOR_QUESTIONS: Record<string, string[]> = {
  AC: [
    "Show your access control policy. When was it last reviewed and approved?",
    "Demonstrate how privileged accounts are separated from standard user accounts.",
    "How are remote access sessions logged and monitored?",
  ],
  AU: [
    "Display a sample audit log entry. What fields are captured?",
    "How long are audit logs retained? Where are they stored?",
    "How are audit log integrity and tampering detected?",
  ],
  IA: [
    "Demonstrate MFA enrollment for a privileged account.",
    "How are service accounts and API keys rotated?",
    "Show identity provisioning and de-provisioning workflow.",
  ],
  CM: [
    "Show the system baseline configuration. How are deviations detected?",
    "Walk through a change management event from request to approval to deployment.",
    "How are software patches applied and tracked?",
  ],
  SC: [
    "Show encryption-in-transit configuration. Is TLS 1.2+ enforced?",
    "How is network segmentation enforced? Provide a topology diagram.",
    "Demonstrate API boundary protection (rate limiting, SSRF guard).",
  ],
  IR: [
    "Walk through the incident response procedure from detection to resolution.",
    "When was your last tabletop exercise? What were the findings?",
    "How are incident artifacts preserved for forensic analysis?",
  ],
  SI: [
    "Show vulnerability scanning output. How are findings prioritized?",
    "Demonstrate input validation on a key endpoint.",
    "How is malicious code protection deployed and updated?",
  ],
  CA: [
    "Show your current POA&M. Walk through an open item.",
    "When was the last assessment? Who conducted it?",
    "How is continuous monitoring implemented?",
  ],
  RA: [
    "Show the most recent risk assessment. What methodology was used?",
    "How are vulnerabilities mapped to business risk?",
    "Demonstrate the vulnerability management process end-to-end.",
  ],
  // HIPAA-specific
  TECH: [
    "Show access control technical safeguard configuration.",
    "How is ePHI encrypted at rest and in transit?",
    "Demonstrate audit controls capturing ePHI access events.",
  ],
  ADM: [
    "Show the Security Management Process documentation.",
    "How is workforce security training tracked?",
    "Show the Business Associate Agreement log.",
  ],
  // NERC CIP
  "CIP-007": [
    "Show the ports and services documentation for each BES Cyber System.",
    "Demonstrate security patch management for CIP-007 assets.",
    "Show the security event monitoring configuration.",
  ],
  "CIP-005": [
    "Provide the Electronic Security Perimeter diagram.",
    "Demonstrate interactive remote access controls (MFA, encryption).",
    "Show the access control list for the ESP.",
  ],
  // SOC 2
  CC6: [
    "Demonstrate logical access provisioning and de-provisioning.",
    "Show encryption of data at rest and in transit.",
    "How are authentication failures detected and responded to?",
  ],
  CC7: [
    "Show the system monitoring configuration.",
    "How are security events detected, analyzed, and responded to?",
    "Demonstrate the change management process for production systems.",
  ],
  // PCI DSS
  R8: [
    "Show unique ID assignment for all users accessing system components.",
    "Demonstrate MFA for all access to the CDE.",
    "Show password/passphrase policy configuration.",
  ],
  R10: [
    "Show audit trail configuration for all CDE access.",
    "Demonstrate log retention (12 months, 3 months immediately available).",
    "Show daily log review procedure.",
  ],
  // ISO 27001
  "A.8": [
    "Show the information asset inventory. How is it maintained?",
    "Demonstrate access rights review process.",
    "Show privileged access management controls.",
  ],
  "A.5": [
    "Show the Information Security Policy. When was it last approved?",
    "How is policy compliance monitored and enforced?",
    "Show management direction on information security (meeting minutes/sign-offs).",
  ],
};

export function getAssessorQuestions(family: string): string[] {
  return ASSESSOR_QUESTIONS[family] ?? [
    `Provide documentation showing ${family} controls are implemented and tested.`,
    `Show evidence of management approval for ${family} policies.`,
    `Demonstrate continuous monitoring for ${family} control effectiveness.`,
  ];
}

export function confidenceLevel(pct: number): { level: "HIGH" | "MEDIUM" | "LOW"; label: string } {
  if (pct >= 90) return { level: "HIGH",   label: "HIGH — Ready for assessment" };
  if (pct >= 70) return { level: "MEDIUM", label: "MEDIUM — Minor gaps; address before assessment" };
  return          { level: "LOW",    label: "LOW — Significant gaps; remediation required" };
}

interface ArcControl {
  id:           string;
  family:       string;
  familyFull:   string;
  title:        string;
  status:       string;
  artifact:     string;
  gpReceipt:    string;
  mechanism:    string;
  readyForAssessor: boolean;
  evidenceGaps: string[];
}

async function fetchControls(fwId: string, baseUrl: string, token: string): Promise<ArcControl[]> {
  const def = HUB_DEFS[fwId];
  if (!def) return [];
  try {
    const r = await fetch(`${baseUrl}/api/${def.endpoint}${def.controlsPath}`, {
      headers: { authorization: token }, signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return [];
    const data = await r.json() as Record<string, unknown>;
    const raw  = ((data[def.controlsKey] ?? []) as Record<string, unknown>[]);
    return raw.map(c => {
      const status = String(c["status"] ?? "");
      const artifact = String(c["artifact"] ?? "");
      const ready = status === "MET";
      const gaps: string[] = [];
      if (status === "PARTIAL") gaps.push("Partial implementation — collect additional evidence to close gap.");
      if (status === "NOT_MET") gaps.push("Not implemented — POA&M item open; implementation required before assessment.");
      if (!artifact || artifact === "undefined") gaps.push("No artifact documented — add evidence artifact reference.");
      return {
        id:          String(c["id"] ?? c["practiceId"] ?? ""),
        family:      String(c["family"] ?? c["domain"] ?? ""),
        familyFull:  String(c["familyFull"] ?? c["domainFull"] ?? String(c["family"] ?? "")),
        title:       String(c["title"] ?? ""),
        status,
        artifact,
        gpReceipt:   String(c["gpReceipt"] ?? "CRTA-CR"),
        mechanism:   String(c["mechanism"] ?? c["requirement"] ?? ""),
        readyForAssessor: ready,
        evidenceGaps: gaps,
      };
    });
  } catch { return []; }
}

// ── GET /arc/frameworks ───────────────────────────────────────────────────────

arcRouter.get("/frameworks", requireAuth, (_req, res) => {
  res.json({
    ok: true,
    frameworks: Object.entries(HUB_DEFS).map(([id, d]) => ({
      frameworkId: id, name: d.name, threshold: d.threshold,
      checklistUrl: `/api/evidence-hub/arc/${id}`,
      exportUrl:    `/api/evidence-hub/arc/${id}/export.xlsx`,
    })),
  });
});

// ── GET /arc/:frameworkId ─────────────────────────────────────────────────────

arcRouter.get("/:frameworkId", requireAuth, async (req, res) => {
  const fwId = String(req.params["frameworkId"] ?? "").toUpperCase().replace(/_/g, "-");
  const def  = HUB_DEFS[fwId];
  if (!def) return void res.status(404).json({ error: "Unknown framework", supported: Object.keys(HUB_DEFS) });

  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");
  const controls = await fetchControls(fwId, baseUrl, token);

  const met     = controls.filter(c => c.status === "MET").length;
  const partial = controls.filter(c => c.status === "PARTIAL").length;
  const notMet  = controls.filter(c => c.status === "NOT_MET").length;
  const na      = controls.filter(c => c.status === "N/A").length;
  const total   = controls.length;
  const eligible = total - na;
  const score   = eligible > 0 ? Math.round((met / eligible) * 100) : 100;
  const readyPct= total > 0   ? Math.round((met / total) * 100) : 0;
  const confidence = confidenceLevel(readyPct);

  // Group by family
  const families: Record<string, ArcControl[]> = {};
  for (const c of controls) { (families[c.family] ??= []).push(c); }

  const familyChecklists = Object.entries(families).map(([family, ctrls]) => {
    const famMet     = ctrls.filter(c => c.status === "MET").length;
    const famTotal   = ctrls.filter(c => c.status !== "N/A").length;
    const famScore   = famTotal > 0 ? Math.round((famMet / famTotal) * 100) : 100;
    const questions  = getAssessorQuestions(family);
    const evidenceOnHand = ctrls.filter(c => c.status === "MET" && c.artifact).map(c => c.artifact);
    const gaps       = ctrls.filter(c => c.status !== "MET" && c.status !== "N/A").map(c => ({
      controlId: c.id, title: c.title, status: c.status, gaps: c.evidenceGaps,
    }));
    return {
      family, familyFull: ctrls[0]?.familyFull ?? family,
      total: famTotal, met: famMet, score: famScore,
      confidence: confidenceLevel(famScore),
      assessorQuestions: questions,
      evidenceOnHand:    evidenceOnHand.slice(0, 8),
      gaps,
    };
  });

  res.json({
    ok: true,
    frameworkId: fwId, frameworkName: def.name, threshold: def.threshold,
    generatedAt: new Date().toISOString(),
    summary: { total, met, partial, notMet, na, score, readyPct, confidence },
    families: familyChecklists,
  });
});

// ── GET /arc/:frameworkId/export.xlsx ─────────────────────────────────────────

arcRouter.get("/:frameworkId/export.xlsx", requireAuth, async (req, res) => {
  const fwId = String(req.params["frameworkId"] ?? "").toUpperCase().replace(/_/g, "-");
  const def  = HUB_DEFS[fwId];
  if (!def) return void res.status(404).json({ error: "Unknown framework" });

  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");
  const controls = await fetchControls(fwId, baseUrl, token);
  const today   = new Date().toISOString().slice(0, 10);

  const met     = controls.filter(c => c.status === "MET").length;
  const eligible = controls.filter(c => c.status !== "N/A").length;
  const score   = eligible > 0 ? Math.round((met / eligible) * 100) : 100;
  const confidence = confidenceLevel(score);

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Assessment Readiness Checklist";
  wb.created  = new Date();
  wb.modified = new Date();

  // ── Cover sheet ──
  const ws0 = wb.addWorksheet("📋 ARC Cover");
  ws0.mergeCells("A1:G1");
  const c0h = ws0.getCell("A1");
  c0h.value     = "GUARDIAN POSSE — ASSESSMENT READINESS CHECKLIST (ARC)";
  c0h.font      = { bold: true, size: 14, color: { argb: "FFC9A227" }, name: "Calibri" };
  c0h.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  c0h.alignment = { horizontal: "center", vertical: "middle" };
  ws0.getRow(1).height = 30;

  [
    ["Framework",          def.name],
    ["Assessment Date",    `${today} (target)`],
    ["Posture Score",      `${score}%`],
    ["ATO Threshold",      `${def.threshold}%`],
    ["Readiness Confidence", confidence.label],
    ["Controls Met",       `${met} / ${eligible} eligible`],
    ["Open POA&M Items",   controls.filter(c => c.status === "PARTIAL" || c.status === "NOT_MET").length],
    ["Not Applicable",     controls.filter(c => c.status === "N/A").length],
    ["Organization",       "Guardian Posse, LLC — VOSB"],
    ["CRTA Anchor",        "CRTA-CR — Chain-anchored at report generation"],
  ].forEach(([k, v]) => {
    const r = ws0.addRow([k, v]);
    r.getCell(1).font = { size: 11, bold: true, color: { argb: "FF374151" }, name: "Calibri" };
    r.getCell(2).font = { size: 11, name: "Calibri" };
    r.height = 22;
  });
  ws0.getColumn(1).width = 28; ws0.getColumn(2).width = 50;

  // ── Readiness checklist sheet ──
  const ws1 = wb.addWorksheet("✅ Readiness Checklist", { views: [{ state: "frozen", ySplit: 3 }] });
  ws1.mergeCells("A1:H1");
  const c1h = ws1.getCell("A1");
  c1h.value     = `${def.name} — Control Readiness Checklist · ${today}`;
  c1h.font      = { bold: true, size: 12, color: { argb: "FFC9A227" }, name: "Calibri" };
  c1h.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  c1h.alignment = { horizontal: "center", vertical: "middle" };
  ws1.getRow(1).height = 26;

  const hdrs1 = ["Control ID","Family","Title","Status","Ready?","GP Receipt","Evidence Artifact","Evidence Gaps"];
  hdrs1.forEach((h, i) => {
    const cell = ws1.getCell(2, i + 1);
    cell.value = h; cell.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws1.getRow(2).height = 26;
  ws1.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 8 } };
  [12, 12, 36, 14, 10, 12, 44, 44].forEach((w, i) => { ws1.getColumn(i + 1).width = w; });

  const READY_FILL: Record<string, string> = { YES: "FFD1FAE5", NO: "FFFEE2E2", NA: "FFF1F5F9" };
  const READY_FG:   Record<string, string> = { YES: "FF065F46", NO: "FFB91C1C", NA: "FF94A3B8" };

  controls.forEach((c, idx) => {
    const ready = c.status === "MET" ? "YES" : c.status === "N/A" ? "NA" : "NO";
    const r = ws1.addRow([
      c.id, c.family, c.title, c.status, ready, c.gpReceipt,
      c.artifact || "—",
      c.evidenceGaps.join(" | ") || "None — control is fully implemented",
    ]);
    r.height = 40;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
    r.eachCell((cell, col) => {
      cell.font = { size: 9, name: "Calibri" }; cell.alignment = { vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      if (col === 5) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: READY_FILL[ready] ?? bg } };
        cell.font = { size: 9, bold: true, color: { argb: READY_FG[ready] ?? "FF0F172A" }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
  });

  // ── Assessor Questions sheet ──
  const ws2 = wb.addWorksheet("❓ Assessor Questions");
  ws2.mergeCells("A1:D1");
  const c2h = ws2.getCell("A1");
  c2h.value     = `${def.name} — Anticipated Assessor Questions`;
  c2h.font      = { bold: true, size: 12, color: { argb: "FFC9A227" }, name: "Calibri" };
  c2h.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  c2h.alignment = { horizontal: "center", vertical: "middle" };
  ws2.getRow(1).height = 26;

  const hdrs2 = ["Family","Family Full Name","Assessor Question","Answer/Evidence Reference"];
  hdrs2.forEach((h, i) => {
    const cell = ws2.getCell(2, i + 1);
    cell.value = h; cell.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws2.getRow(2).height = 26;
  [12, 28, 56, 44].forEach((w, i) => { ws2.getColumn(i + 1).width = w; });

  const families = [...new Set(controls.map(c => c.family))];
  let qIdx = 0;
  families.forEach(family => {
    const ctrl = controls.find(c => c.family === family);
    const questions = getAssessorQuestions(family);
    questions.forEach(q => {
      const r = ws2.addRow([family, ctrl?.familyFull ?? family, q, "— Complete before assessment —"]);
      r.height = 36;
      const bg = qIdx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      r.eachCell(cell => {
        cell.font = { size: 9, name: "Calibri" }; cell.alignment = { vertical: "top", wrapText: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      });
      qIdx++;
    });
  });

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-arc-${fwId.toLowerCase()}-${today}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});
