import { jsPDF } from "jspdf";

const EFFECTIVE_DATE = "12 March 2026";
const VERSION = "v3.1.0";

const dark = [10, 15, 28] as [number, number, number];
const mid = [20, 30, 55] as [number, number, number];
const teal = [0, 255, 200] as [number, number, number];
const white = [255, 255, 255] as [number, number, number];
const light = [160, 175, 200] as [number, number, number];
const muted = [100, 115, 140] as [number, number, number];

const TAB_TITLES: Record<string, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  "acceptable-use": "Acceptable Use Policy",
  dpa: "Data Processing Agreement",
};

function addHeader(doc: jsPDF, title: string, page: number) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...dark);
  doc.rect(0, 0, w, doc.internal.pageSize.getHeight(), "F");
  doc.setFillColor(...mid);
  doc.rect(0, 0, w, 36, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.5);
  doc.line(0, 36, w, 36);

  doc.setFillColor(...teal);
  doc.roundedRect(10, 8, 20, 20, 3, 3, "F");
  doc.setTextColor(...dark);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("GQ", 20, 21, { align: "center" });

  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("GUARDIAN POSSE QS", 36, 18);
  doc.setTextColor(...light);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text(`${title}  ·  ${VERSION}  ·  Effective ${EFFECTIVE_DATE}`, 36, 26);

  if (page > 1) {
    doc.setTextColor(...muted);
    doc.setFontSize(7);
    doc.text(`Page ${page}`, w - 12, 22, { align: "right" });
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
  doc.text("Guardian Posse Pty Ltd  ·  guardianposse.com  ·  legal@guardianposse.com", 10, h - 9);
  doc.text(`${VERSION}  ·  ${EFFECTIVE_DATE}`, w - 10, h - 9, { align: "right" });
}

function addSection(doc: jsPDF, y: number, title: string, lines: string[], pageW: number): number {
  if (y > 240) {
    addFooter(doc);
    doc.addPage();
    addHeader(doc, TAB_TITLES["privacy"], doc.getNumberOfPages());
    y = 46;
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
      y = 46;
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

  let y = 46;

  // Cover intro block
  doc.setFillColor(0, 30, 25);
  doc.roundedRect(10, y, pageW - 20, 22, 3, 3, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.3);
  doc.roundedRect(10, y, pageW - 20, 22, 3, 3, "S");
  doc.setTextColor(...teal);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, pageW / 2, y + 9, { align: "center" });
  doc.setTextColor(...muted);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.text(`Effective Date: ${EFFECTIVE_DATE}  ·  Version: ${VERSION}  ·  guardianposse.com/legal`, pageW / 2, y + 17, { align: "center" });
  y += 28;

  if (tab === "privacy") {
    y = addSection(doc, y, "1. Who We Are", [
      "Guardian Posse QS is operated by Guardian Posse Pty Ltd. We operate under Australian Privacy Principles (APPs), GDPR for European users, and CCPA for California residents.",
    ], pageW);
    y = addSection(doc, y, "2. Data We Collect", [
      "• Construction Photos — images uploaded for AI quantity surveying, including EXIF metadata",
      "• Radiation Survey Data (Sensitive) — MARSSIM measurements, WRS results, DCGL values",
      "• Bill of Quantities — unit rates, planned/approved quantities, progress claim values",
      "• Account & Project Metadata — project names, addresses, user roles, activity logs",
      "• AI Interaction Logs — agent responses, consensus calculations, Sovereign 144 hashes",
      "• Device & Usage Data — browser type, anonymised IP (after 90 days), feature usage",
    ], pageW);
    y = addSection(doc, y, "3. Vision AI Processing", [
      "Photos are processed by our 4-Agent Consensus Engine using: xAI Grok Vision (SecuritySentinel), OpenAI GPT-4o (AiOracle), Google Gemini 2.5 Flash (DataWizard), Anthropic Claude 3.5 (ComplianceChief).",
      "All model providers operate under enterprise APIs that prohibit training on customer data. Images are processed in-memory and not stored by sub-processors.",
    ], pageW);
    y = addSection(doc, y, "4. Sovereign 144 Verification", [
      "A SHA-256 hash is generated for every verified measurement. This hash is one-directional (cannot reconstruct source data), tamper-evident, and stored in our audit database.",
      "Hashes may optionally be recorded on Ethereum mainnet for immutable verification.",
    ], pageW);
    y = addSection(doc, y, "5. Your Rights", [
      "• Access: Export all your data (JSON/PDF) within 30 days of request",
      "• Correction: Fix any inaccurate personal or project data",
      "• Deletion: Delete account; regulatory retention periods apply to financial/MARSSIM data",
      "• Portability: Receive data in machine-readable format (JSON/CSV)",
      "• Objection: Request human review of AI results used in contractual claims",
      "Contact: privacy@guardianposse.com",
    ], pageW);
    y = addSection(doc, y, "6. Retention Schedule", [
      "• Construction Photos: 36 months (configurable)",
      "• MARSSIM Survey Data: 7 years minimum (regulatory obligation)",
      "• Progress Claims & BOQ: 7 years (tax and contract law)",
      "• Sovereign 144 Hashes: Indefinite (audit trail)",
      "• Account Data: Account lifetime + 12 months",
    ], pageW);
  } else if (tab === "terms") {
    y = addSection(doc, y, "1. Platform Description", [
      "Guardian Posse QS is an AI-assisted quantity surveying tool providing construction photo analysis, MARSSIM radiation survey management, BOQ comparison, and Sovereign 144 verification.",
      "IMPORTANT: AI measurements are estimates. They do not replace licensed QS certification for contractual submissions.",
    ], pageW);
    y = addSection(doc, y, "2. Your Responsibilities", [
      "• Ensure you have rights to upload all photos (site permission, photographer rights)",
      "• Verify AI quantities before submitting progress claims to principals",
      "• Obtain independent RPS review of MARSSIM results before regulatory submission",
      "• Maintain security of your account credentials",
      "• Comply with all applicable construction contracts and workplace laws",
    ], pageW);
    y = addSection(doc, y, "3. Intellectual Property", [
      "You retain all IP rights in your photos, BOQ data, and measurement results.",
      "The Guardian Posse QS software, AI models, consensus algorithms, and Sovereign 144 system are proprietary to Guardian Posse Pty Ltd.",
    ], pageW);
    y = addSection(doc, y, "4. Liability", [
      "Guardian Posse's liability is limited to fees paid in the 12 months preceding a claim.",
      "We exclude liability for errors in unverified AI measurements submitted in progress claims, regulatory non-compliance from unreviewed MARSSIM outputs, and indirect or consequential damages.",
    ], pageW);
    y = addSection(doc, y, "5. Governing Law", [
      "These Terms are governed by the laws of New South Wales, Australia. Disputes are resolved by binding arbitration in Sydney, NSW.",
    ], pageW);
  } else if (tab === "acceptable-use") {
    y = addSection(doc, y, "Permitted Uses", [
      "• Uploading genuine construction site photographs for AI QS analysis",
      "• Managing MARSSIM radiation surveys per applicable regulatory frameworks",
      "• Generating progress claims and BOQ reports for legitimate construction contracts",
      "• Sharing project data with authorised project team members and certifiers",
    ], pageW);
    y = addSection(doc, y, "Prohibited Uses", [
      "• Uploading photos of incomplete work to generate false progress claims",
      "• Manipulating AI inputs to inflate measurement results",
      "• Uploading photos without site permission or worker consent",
      "• Reverse-engineering or reselling the platform or AI models",
      "• Generating false regulatory MARSSIM submissions",
    ], pageW);
    y = addSection(doc, y, "MARSSIM Obligations", [
      "All MARSSIM outputs must be reviewed by a qualified Radiation Protection Surveyor (RPS) before submission to NRC, EPA, DOE, or DoD.",
      "All radiation measurements must be entered by qualified personnel using calibrated, certified instruments.",
    ], pageW);
  } else if (tab === "dpa") {
    y = addSection(doc, y, "Data Controller / Processor", [
      "You are the Data Controller. Guardian Posse is the Data Processor. Vision AI providers are Sub-processors under written Sub-processing Agreements.",
    ], pageW);
    y = addSection(doc, y, "Technical Safeguards", [
      "• AES-256 encryption at rest, TLS 1.3 in transit",
      "• Tenant isolation via PostgreSQL Row Level Security",
      "• FIPS 140-2 Level 3 HSM for encryption key management",
      "• 72-hour breach notification per GDPR Article 33",
      "• Immutable audit logs retained for 3 years",
    ], pageW);
    y = addSection(doc, y, "Sub-processors", [
      "• Google Cloud Platform — Infrastructure, object storage, Cloud KMS (AU/US)",
      "• Google Gemini 2.5 Flash — DataWizard AI vision (US, no training)",
      "• OpenAI — AiOracle GPT-4o vision (US, no training)",
      "• Anthropic — ComplianceChief Claude vision (US, no training)",
      "• xAI — SecuritySentinel Grok vision (US, no training)",
    ], pageW);
  }

  addFooter(doc);
  doc.save(`GuardianPosse_QS_${title.replace(/\s+/g, "_")}_${VERSION}.pdf`);
}
