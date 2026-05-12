import { jsPDF } from "jspdf";

const EFFECTIVE_DATE = "12 March 2026";
const VERSION = "v3.2.0";

const dark = [10, 15, 28] as [number, number, number];
const mid = [20, 30, 55] as [number, number, number];
const teal = [0, 255, 200] as [number, number, number];
const gold = [212, 168, 67] as [number, number, number];
const light = [160, 175, 200] as [number, number, number];
const muted = [100, 115, 140] as [number, number, number];

const TAB_TITLES: Record<string, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  "acceptable-use": "Acceptable Use Policy",
  dpa: "Data Processing Agreement",
};

// Eagle logo pre-fetched at module load
let _legalLogoDataUrl = "";
(async () => {
  try {
    const base = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";
    const resp = await fetch(`${base}/eagle-logo.png`);
    if (!resp.ok) return;
    const blob = await resp.blob();
    await new Promise<void>(resolve => {
      const reader = new FileReader();
      reader.onload = () => { _legalLogoDataUrl = reader.result as string; resolve(); };
      reader.readAsDataURL(blob);
    });
  } catch { /* fall back to text */ }
})();

function addHeader(doc: jsPDF, title: string, page: number) {
  const w = doc.internal.pageSize.getWidth();

  // Background
  doc.setFillColor(...dark);
  doc.rect(0, 0, w, doc.internal.pageSize.getHeight(), "F");

  // Header bar
  doc.setFillColor(...mid);
  doc.rect(0, 0, w, 42, "F");

  // Teal accent stripe at top
  doc.setFillColor(...teal);
  doc.rect(0, 0, w, 2, "F");

  // Teal separator
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.5);
  doc.line(0, 42, w, 42);

  // Eagle logo
  const logoX = 10, logoY = 6, logoSize = 24;
  if (_legalLogoDataUrl) {
    doc.setFillColor(8, 12, 24);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "F");
    doc.setDrawColor(...teal);
    doc.setLineWidth(0.3);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "S");
    doc.addImage(_legalLogoDataUrl, "PNG", logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(...teal);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 3, 3, "F");
    doc.setTextColor(...dark);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("K", logoX + logoSize / 2, logoY + logoSize / 2 + 2, { align: "center" });
  }

  // Brand text
  const textX = logoX + logoSize + 5;
  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE", textX, 17);

  doc.setTextColor(...gold);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  doc.text("POWERED BY GUARDIAN POSSE", textX, 23);

  doc.setTextColor(...light);
  doc.setFontSize(6);
  doc.setFont("helvetica", "normal");
  doc.text(`${title}  ·  ${VERSION}  ·  Effective ${EFFECTIVE_DATE}`, textX, 30);

  doc.setTextColor(...muted);
  doc.setFontSize(5.5);
  doc.text("WCOC Elk Creek Generating Station Decommissioning  ·  Guardian Posse Federal", textX, 36);

  if (page > 1) {
    doc.setTextColor(...muted);
    doc.setFontSize(7);
    doc.text(`Page ${page}`, w - 12, 24, { align: "right" });
  }
}

function addFooter(doc: jsPDF) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...mid);
  doc.setLineWidth(0.3);
  doc.line(10, h - 16, w - 10, h - 16);
  doc.setTextColor(...muted);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Verified AI Systems · Guardian QS  ·  kojie@kojie.works  ·  Kansas Law / KDHE K.A.R. 28-35 / 10 CFR 20.1402", 10, h - 9);
  doc.setTextColor(...gold);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE", w - 10, h - 9, { align: "right" });
}

function addSection(doc: jsPDF, y: number, title: string, lines: string[], pageW: number, currentTab?: string): number {
  if (y > 240) {
    addFooter(doc);
    doc.addPage();
    addHeader(doc, TAB_TITLES[currentTab ?? "privacy"] ?? title, doc.getNumberOfPages());
    y = 50;
  }
  doc.setFillColor(20, 30, 50);
  doc.roundedRect(10, y, pageW - 20, 9, 2, 2, "F");
  doc.setTextColor(...teal);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, y + 6.5);
  y += 14;

  doc.setTextColor(...light);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  for (const line of lines) {
    if (y > 255) {
      addFooter(doc);
      doc.addPage();
      addHeader(doc, "", doc.getNumberOfPages());
      y = 50;
    }
    const isItem = line.startsWith("• ");
    if (isItem) {
      doc.setTextColor(...muted);
      const wrapped = doc.splitTextToSize(line, pageW - 32);
      doc.text(wrapped, 18, y);
      y += wrapped.length * 5.5;
    } else {
      doc.setTextColor(...light);
      const wrapped = doc.splitTextToSize(line, pageW - 20);
      doc.text(wrapped, 10, y);
      y += wrapped.length * 5.5 + 1;
    }
  }
  return y + 6;
}

export function exportLegalPDF(tab: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const title = TAB_TITLES[tab] || "Legal Document";

  addHeader(doc, title, 1);

  let y = 50;

  // Cover intro block
  doc.setFillColor(0, 30, 25);
  doc.roundedRect(10, y, pageW - 20, 28, 3, 3, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.3);
  doc.roundedRect(10, y, pageW - 20, 28, 3, 3, "S");
  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, pageW / 2, y + 10, { align: "center" });
  doc.setTextColor(...gold);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text("WCOC Elk Creek Generating Station Decommissioning  ·  Guardian Posse Federal / Andrew Petrov", pageW / 2, y + 17, { align: "center" });
  doc.setTextColor(...muted);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text(`Effective Date: ${EFFECTIVE_DATE}  ·  Version: ${VERSION}  ·  Governing Law: State of Kansas`, pageW / 2, y + 23, { align: "center" });
  y += 34;

  if (tab === "privacy") {
    y = addSection(doc, y, "1. Who We Are", [
      "Kojie is operated by Guardian Posse LLC, deployed for Guardian Posse Federal for the WCOC Elk Creek Generating Station nuclear decommissioning project at 1 Elk Creek Plant Road, Burlington, KS 66839.",
      "This platform operates under Kansas law, federal NRC regulations (10 CFR Part 20), and Kansas Department of Health and Environment (KDHE) K.A.R. 28-35 radiation protection regulations.",
    ], pageW, tab);
    y = addSection(doc, y, "2. Data We Collect", [
      "• Site Investigation Photos (ECGS- prefix survey units across 84 units, 5 buildings) — AI quantity surveying & progress documentation",
      "• Radiation Survey Data (SENSITIVE) — C-14, H-3, Co-60, Cs-137. DCGL_W: C-14 18,000 · H-3 350,000 (LSC only) · Co-60 8,200 · Cs-137 28,000 dpm/100cm².",
      "• Hot-Zone Records — Aux Bldg Rm 3017 (Floor 3) and Rm 2007 (Floor 2) Class 1 designations; Containment & SFP work zones",
      "• Progress Claims & BOQ — $487.5M lump-sum contract, 5-tranche milestone schedule (T1–T5)",
      "• 4-Agent Consensus Logs — SecuritySentinel/Grok, AiOracle/GPT-4o, DataWizard/Gemini, ComplianceChief/Claude",
      "• Sovereign 144 Hashes — SHA-256 audit trail for all verified measurements",
      "• Device & Usage Data — Browser type, anonymised IP (after 90 days), feature usage",
    ], pageW, tab);
    y = addSection(doc, y, "3. AI Analysis Processing", [
      "Site photos and survey data are processed by the 4-Agent Consensus Engine. All model providers (Google, OpenAI, Anthropic, xAI) operate under enterprise APIs prohibiting training on customer data.",
      "All AI processing occurs within the United States. Data is transmitted over TLS 1.3, processed in-memory, and not stored by sub-processors.",
    ], pageW, tab);
    y = addSection(doc, y, "4. Sovereign 144 Verification", [
      "A SHA-256 hash is generated for every verified measurement. This hash is one-directional (cannot reconstruct source data), tamper-evident, and retained for the full 10-year NRC decommissioning record period.",
    ], pageW, tab);
    y = addSection(doc, y, "5. Data Rights", [
      "• Full Export: All Elk Creek Generating Station project data, survey records, BOQ, and AI logs available in JSON/PDF",
      "• Correction: Request correction of any inaccurate project, survey, or financial data",
      "• AI Decision Review: Request human review of any 4-Agent Consensus result used in a progress claim",
      "• Audit Trail Access: Full Sovereign 144 audit trail available to WCOC and Guardian Posse Federal",
      "Contact: kojie@kojie.works or your Guardian Posse Federal project representative",
    ], pageW, tab);
    y = addSection(doc, y, "6. Retention Schedule", [
      "• Site Investigation Photos (ECGS): 10 years post-project — 10 CFR 50.75(g) NRC decommissioning records",
      "• MARSSIM Survey Data (C-14, H-3, Co-60, Cs-137): 10 years minimum — 10 CFR 50.75(g) / NUREG-1757",
      "• Progress Claims & BOQ ($487.5M): 7 years — Kansas contract law",
      "• Sovereign 144 Hashes: Indefinite — NRC decommissioning audit requirements",
      "• AI Consensus Logs: 10 years — NRC decommissioning record requirements",
      "• Account & Access Data: Project lifetime + 24 months",
    ], pageW, tab);
  } else if (tab === "terms") {
    y = addSection(doc, y, "1. Platform Description & Critical Limitations", [
      "Kojie manages MARSSIM radiation surveys for C-14, H-3, Co-60, and Cs-137 across the Elk Creek Generating Station decommissioning (1,200 MWe PWR, ~520 acres, 5 major structures, 84 survey units), quantity surveying, and progress claims for the $487.5M Guardian Posse Federal / WCOC contract.",
      "CRITICAL: All MARSSIM statistical outputs (Wilcoxon Rank Sum, survey unit pass/fail) and BOQ assessments are decision-support tools. Andrew Petrov / Guardian Posse Federal must independently certify all data before submission to NRC Region IV (10 CFR 50.82, 10 CFR 20.1402) and KDHE (K.A.R. 28-35).",
    ], pageW, tab);
    y = addSection(doc, y, "2. H-3 Measurement Requirement", [
      "H-3 (Tritium) is NOT detectable by direct scanning. ALL H-3 measurements must use LSC (liquid scintillation counting) exclusively.",
      "Entering H-3 scan data as if it were LSC is a prohibited use and constitutes a regulatory violation under K.A.R. 28-35.",
    ], pageW, tab);
    y = addSection(doc, y, "3. User Responsibilities", [
      "• All C-14 and H-3 measurements entered by qualified personnel using KDHE-approved calibrated instruments",
      "• Verify MARSSIM results and DCGL compliance before KDHE/NRC submission",
      "• Certify AI-generated quantity assessments before submitting progress claims to WCOC",
      "• Restrict platform access to personnel authorised under the WCOC decommissioning contract",
      "• Report any security breach immediately to Guardian Posse LLC",
    ], pageW, tab);
    y = addSection(doc, y, "4. 5-Tranche Payment Schedule", [
      "• T1: $73.13M (15%) — Mobilisation, ISFSI fuel transfer, historical site assessment complete",
      "• T2: $121.88M (25%) — Containment & Aux Bldg Class 1 survey units characterised and remediation in progress",
      "• T3: $146.25M (30%) — All-building scanning, LSC sampling, RVI segmentation & packaging complete",
      "• T4: $97.50M (20%) — MARSSIM Final Status Survey & statistical evaluation across 84 survey units",
      "• T5: $48.74M (10%) — NRC license termination approval (10 CFR 50.82) for unrestricted release",
      "All amounts USD. Payment terms governed by Kansas law per the Guardian Posse Federal / WCOC contract.",
    ], pageW, tab);
    y = addSection(doc, y, "5. Intellectual Property", [
      "WCOC retains all IP rights in Elk Creek Generating Station decommissioning data. Guardian Posse Federal retains rights to survey methodologies.",
      "The Kojie platform, 4-Agent Consensus Engine, and Sovereign 144 system are proprietary to Guardian Posse LLC.",
    ], pageW, tab);
    y = addSection(doc, y, "6. Liability & Governing Law", [
      "Guardian Posse's liability is limited to platform fees paid in the 12 months preceding any claim.",
      "We exclude liability for unverified AI data submitted to KDHE/NRC, incorrect H-3 measurements from non-LSC methods, and indirect or consequential damages.",
      "Governing law: State of Kansas. Disputes: Wyandotte County, Kansas courts.",
    ], pageW, tab);
  } else if (tab === "acceptable-use") {
    y = addSection(doc, y, "Permitted Uses — WCOC Elk Creek Generating Station ONLY", [
      "• Elk Creek Generating Station site photos and survey documentation for AI quantity surveying and decommissioning progress",
      "• MARSSIM radiation surveys for C-14, H-3, Co-60, and Cs-137 across all 84 survey units (5 major structures)",
      "• LSC measurements for H-3 (the ONLY valid H-3 method); direct beta scan/smear for C-14; gamma scan/spec for Co-60 and Cs-137",
      "• Progress claims against the $487.5M Guardian Posse Federal / WCOC contract (T1–T5 schedule)",
      "• 4-Agent Consensus analysis for survey unit pass/fail determination",
      "• MARSSIM Final Status Survey reports for Guardian Posse Federal regulatory submission",
    ], pageW, tab);
    y = addSection(doc, y, "Prohibited Uses — Strict Violations", [
      "ISOTOPE / METHOD VIOLATIONS:",
      "• Entering H-3 direct scan data — H-3 is NOT scannable. All H-3 must be LSC measurements only.",
      "• Entering data for isotopes other than C-14 or H-3 — DCGLs are calibrated for these two only",
      "• Applying C-14 DCGL_W (18,000 dpm/100cm²) to H-3 or H-3 DCGL_W (350,000 dpm/100cm²) to C-14",
      "REGULATORY VIOLATIONS:",
      "• Submitting Kojie MARSSIM outputs to KDHE or NRC without Guardian Posse Federal RPS certification",
      "• Using platform for any facility other than Elk Creek Generating Station at 1 Elk Creek Plant Road, Burlington, KS 66839",
      "FRAUDULENT CLAIMS:",
      "• Uploading documentation of incomplete work to generate false progress claims against WCOC",
      "• Manipulating AI inputs to inflate quantity measurements or claim values",
    ], pageW, tab);
    y = addSection(doc, y, "KDHE / NRC Regulatory Obligations", [
      "All MARSSIM outputs must be reviewed and certified by Andrew Petrov / Guardian Posse Federal as the licensed RPS before submission to KDHE (K.A.R. 28-35) or NRC (10 CFR 20.1402).",
      "Survey designs must comply with NUREG-1575 (MARSSIM Rev. 1) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance).",
      "Hot-room Class 1 designations for Room 3017 (Floor 3) and Room 2007 (Floor 2) are KDHE-approved classifications. Do not reclassify without KDHE approval.",
      "DCGL_W values represent NRC-approved unrestricted release criteria for this facility and may not be substituted.",
    ], pageW, tab);
  } else if (tab === "dpa") {
    y = addSection(doc, y, "Data Controller / Processor Relationship", [
      "WCOC is the ultimate Data Owner and NRC licensee. Guardian Posse Federal is the Data Controller (Consultant).",
      "Guardian Posse LLC (Kojie) is the Data Processor — processing Elk Creek Generating Station data per contractual instructions from Guardian Posse Federal.",
      "Vision AI providers (Google, OpenAI, Anthropic, xAI) are Sub-processors under written agreements prohibiting training on customer data.",
    ], pageW, tab);
    y = addSection(doc, y, "Technical & Organizational Security Measures", [
      "• AES-256 encryption at rest for all photos, MARSSIM data (C-14/H-3), BOQ records, and AI analysis results",
      "• TLS 1.3 minimum in transit — HSTS enforced on all web endpoints",
      "• FIPS 140-2 Level 3 compliant HSM for encryption key management",
      "• Role-based access control (RBAC) limited to WCOC decommissioning contract personnel",
      "• PostgreSQL Row Level Security (RLS) — Elk Creek Generating Station data is architecturally isolated",
      "• Security incidents reported to Guardian Posse Federal and WCOC within 24 hours",
      "• Immutable audit logs retained for full 10-year NRC decommissioning record period",
    ], pageW, tab);
    y = addSection(doc, y, "AI Sub-processors (All US-Based)", [
      "• Google Cloud Platform — Infrastructure, object storage, key management (US — Kansas/Iowa region)",
      "• Google Gemini 2.5 Flash — DataWizard: statistical analysis & consensus (US, no training)",
      "• OpenAI GPT-4o — AiOracle: photo analysis & estimation (US, no training)",
      "• Anthropic Claude 3.5 — ComplianceChief: MARSSIM standards validation (US, no training)",
      "• xAI Grok — SecuritySentinel: image integrity & chain of custody (US, no training)",
      "• Neon PostgreSQL — Relational database for project, survey & claims data (US us-east-1)",
    ], pageW, tab);
    y = addSection(doc, y, "Regulatory Data Commitments", [
      "NRC 10 CFR 20.1402: MARSSIM final status survey data is structured to support unrestricted release criteria. All C-14 and H-3 survey unit records are maintained in audit-ready format for NRC license termination review.",
      "KDHE K.A.R. 28-35: All survey unit records, measurement logs, and decommissioning documentation maintained per Kansas state regulatory requirements.",
      "NUREG-1575 / NUREG-1757: MARSSIM statistical evaluations follow NUREG-1575 (MARSSIM Rev. 1) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance). H-3 follows LSC-only protocols for non-scannable isotopes.",
    ], pageW, tab);
  }

  addFooter(doc);
  doc.save(`KojieAI_${title.replace(/\s+/g, "_")}_${VERSION}.pdf`);
}
