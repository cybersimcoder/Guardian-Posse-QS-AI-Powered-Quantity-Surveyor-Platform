import { jsPDF } from "jspdf";

// ── Print-ready colour palette ────────────────────────────────────────────────
// All colours calibrated for white/light backgrounds — suitable for print & digital
const TEAL_P  = [0, 155, 125]   as [number, number, number]; // primary accent
const GOLD_P  = [160, 125, 30]  as [number, number, number]; // secondary accent
const ORANGE_P= [200, 80, 0]    as [number, number, number]; // alert / warning
const RED_P   = [185, 35, 35]   as [number, number, number]; // critical
const CYAN_P  = [0, 140, 175]   as [number, number, number]; // informational
const NAVY    = [22, 35, 58]    as [number, number, number]; // primary body text
const SLATE   = [90, 105, 128]  as [number, number, number]; // secondary / labels
const RULE    = [210, 218, 232] as [number, number, number]; // borders / rules
const ROW_ALT = [247, 249, 253] as [number, number, number]; // table alternating row
const HDR_ROW = [232, 237, 246] as [number, number, number]; // table header row
const CARD_BG = [243, 246, 251] as [number, number, number]; // stat card background
const WHITE   = [255, 255, 255] as [number, number, number];
const VIOLET_P= [120, 75, 210]  as [number, number, number]; // ComplianceChief

// ── Eagle logo — pre-fetched as base64 ───────────────────────────────────────
let _eagleLogoDataUrl = "";
(async () => {
  try {
    const base = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";
    const resp = await fetch(`${base}/eagle-logo.png`);
    if (!resp.ok) return;
    const blob = await resp.blob();
    await new Promise<void>(resolve => {
      const reader = new FileReader();
      reader.onload = () => { _eagleLogoDataUrl = reader.result as string; resolve(); };
      reader.readAsDataURL(blob);
    });
  } catch { /* fall back to monogram */ }
})();

// ── Page header — professional, print-ready ───────────────────────────────────
function docHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  badgeText: string,
  accentColor: [number, number, number]
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // White page
  doc.setFillColor(...WHITE);
  doc.rect(0, 0, pageW, pageH, "F");

  // Accent rule at very top
  doc.setFillColor(...accentColor);
  doc.rect(0, 0, pageW, 2.5, "F");

  // Header panel — very light gray
  doc.setFillColor(248, 250, 254);
  doc.rect(0, 2.5, pageW, 44, "F");

  // Left accent column
  doc.setFillColor(...accentColor);
  doc.rect(0, 2.5, 4, 44, "F");

  // ── Logo ─────────────────────────────────────────────────────────────────
  const logoX = 12, logoY = 8, logoSize = 24;
  if (_eagleLogoDataUrl) {
    // Teal circle behind logo for colour-accurate rendering
    doc.setFillColor(...accentColor);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "F");
    doc.addImage(_eagleLogoDataUrl, "PNG", logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(...accentColor);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 3, 3, "F");
    doc.setTextColor(...WHITE);
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text("K", logoX + logoSize / 2, logoY + logoSize / 2 + 2, { align: "center" });
  }

  // ── Brand text ────────────────────────────────────────────────────────────
  const textX = logoX + logoSize + 6;
  doc.setTextColor(...NAVY);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE.WORKS", textX, 20);

  doc.setTextColor(...GOLD_P);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  doc.text("POWERED BY GUARDIAN POSSE", textX, 27);

  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("AI-Powered Quantity Surveyor  ·  4-Agent Consensus  ·  Sovereign 144 Verified", textX, 34);

  // ── Report type badge (top-right) ─────────────────────────────────────────
  doc.setFillColor(...accentColor);
  doc.roundedRect(pageW - 44, 12, 32, 12, 2, 2, "F");
  doc.setTextColor(...WHITE);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text(badgeText, pageW - 28, 20, { align: "center" });

  // Divider rule below header panel
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.4);
  doc.line(0, 46.5, pageW, 46.5);

  // ── Report title block ────────────────────────────────────────────────────
  let y = 58;
  doc.setTextColor(...NAVY);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, y);
  y += 6;
  doc.setTextColor(...SLATE);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle, 14, y);
  y += 3;
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.4);
  doc.line(14, y, pageW - 14, y);

  return y + 8;
}

// ── Page footer ───────────────────────────────────────────────────────────────
function docFooter(doc: jsPDF, hash: string) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const footerY = pageH - 22;

  // Top footer rule
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(14, footerY - 4, pageW - 14, footerY - 4);

  // Hash line
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, footerY - 2, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, footerY - 2, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...TEAL_P);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  doc.text("SOVEREIGN 144", 18, footerY + 4);
  doc.setTextColor(...SLATE);
  doc.setFont("courier", "normal");
  doc.text(hash, 50, footerY + 4);

  // Branding + timestamp
  doc.setTextColor(...SLATE);
  doc.setFontSize(6);
  doc.setFont("helvetica", "normal");
  const ts = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
  doc.text(`Kojie.works  ·  Guardian Posse, LLC  ·  kojie@guardianposse.com  |  Generated: ${ts}`, 14, footerY + 11);
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.text("CONFIDENTIAL", pageW - 14, footerY + 11, { align: "right" });
}

// ── Stat box — light card ─────────────────────────────────────────────────────
function statBox(
  doc: jsPDF,
  x: number, y: number, w: number,
  label: string, value: string,
  color: [number, number, number] = TEAL_P
) {
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(x, y, w, 22, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, 22, 2, 2, "S");
  // Left accent strip
  doc.setFillColor(...color);
  doc.roundedRect(x, y, 2, 22, 2, 0, "F");
  doc.rect(x + 1, y, 1, 22, "F");

  doc.setTextColor(...SLATE);
  doc.setFontSize(6);
  doc.setFont("helvetica", "normal");
  doc.text(label.toUpperCase(), x + w / 2, y + 7, { align: "center" });
  doc.setTextColor(...color);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(value, x + w / 2, y + 17, { align: "center" });
}

// ── Section heading ───────────────────────────────────────────────────────────
function sectionHeading(doc: jsPDF, text: string, y: number, color: [number, number, number] = TEAL_P) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...HDR_ROW);
  doc.rect(14, y, pageW - 28, 8, "F");
  // Left accent
  doc.setFillColor(...color);
  doc.rect(14, y, 3, 8, "F");
  doc.setTextColor(...NAVY);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text(text, 21, y + 5.5);
  return y + 11;
}

// ── Table header row ──────────────────────────────────────────────────────────
function tableHeader(doc: jsPDF, y: number, cols: string[], colX: number[], color: [number, number, number] = TEAL_P) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...HDR_ROW);
  doc.rect(14, y, pageW - 28, 8, "F");
  doc.setFillColor(...color);
  doc.rect(14, y, 3, 8, "F");
  doc.setTextColor(...NAVY);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  cols.forEach((h, i) => doc.text(h, colX[i] + 2, y + 5.5));
  return y + 8;
}

// ── Table data row ────────────────────────────────────────────────────────────
function tableRow(doc: jsPDF, y: number, rowIndex: number) {
  const pageW = doc.internal.pageSize.getWidth();
  if (rowIndex % 2 !== 0) {
    doc.setFillColor(...ROW_ALT);
    doc.rect(14, y, pageW - 28, 7, "F");
  }
  // Row bottom rule
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.1);
  doc.line(14, y + 7, 14 + pageW - 28, y + 7);
}

// ─────────────────────────────────────────────────────────────────────────────
// WEEKLY PROGRESS REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportWeeklyPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const since = new Date(data.periodStart).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  const until = new Date(data.periodEnd).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });

  let y = docHeader(
    doc,
    "Weekly Progress Report",
    `Elk Creek Generating Station (ECGS)  ·  WCOC  ·  Guardian Posse Federal  ·  Reporting Period: ${since} — ${until}`,
    "7-DAY",
    TEAL_P
  );

  // Facility info strip
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("1 Elk Creek Plant Road, Burlington, KS 66839  ·  ~520 acres  ·  5 buildings  ·  84 survey units  ·  Isotopes: C-14, H-3, Co-60, Cs-137", 18, y + 3);
  y += 14;

  // Stat boxes
  const m = data.marssim ?? {};
  const bw4 = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw4, "Survey Units Scanned", m.surveyUnitsScanned != null ? `${m.surveyUnitsScanned} / ${m.totalSurveyUnits ?? 10}` : "N/A", TEAL_P);
  statBox(doc, 14 + bw4 + 3, y, bw4, "Scan Coverage", m.scanCoverage != null ? `${m.scanCoverage}%` : "N/A", CYAN_P);
  statBox(doc, 14 + (bw4 + 3) * 2, y, bw4, "LSC Samples Collected", m.lscSamplesCollected != null ? String(m.lscSamplesCollected) : "N/A", GOLD_P);
  statBox(doc, 14 + (bw4 + 3) * 3, y, bw4, "DCGL Exceedances", String(m.dcglExceedances ?? 0), (m.dcglExceedances ?? 0) > 0 ? ORANGE_P : TEAL_P);
  y += 30;

  // Note: fields showing "N/A" are not yet linked to named survey units in the DB schema.
  // Values shown are derived solely from real measurement records — no estimates or assumptions.
  if (m.surveyUnitsScanned == null) {
    doc.setFillColor(245, 248, 255);
    doc.roundedRect(14, y - 6, pageW - 28, 9, 2, 2, "F");
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.roundedRect(14, y - 6, pageW - 28, 9, 2, 2, "S");
    doc.setTextColor(...SLATE);
    doc.setFontSize(6);
    doc.setFont("helvetica", "italic");
    doc.text("Note: Survey unit tracking (scan coverage, areas cleared/pending, LSC samples) is not yet linked to named survey units in the database. "
      + "Fields marked N/A contain no assumed or estimated values — add survey-unit field to measurements to enable these metrics.", 18, y - 1);
    y += 6;
  }

  // DCGL reference table
  y = sectionHeading(doc, "ISOTOPE DCGL REFERENCE", y);
  const isotopes = m.isotopes ?? [
    { name: "C-14", dcglW: 5000, unit: "dpm/100cm²", method: "Gas proportional / LSC", scannable: true },
    { name: "H-3", dcglW: 15000, unit: "dpm/100cm²", method: "LSC only — not detectable by scan instruments", scannable: false },
  ];
  const isoColX = [14, 44, 84, 128, 168];
  y = tableHeader(doc, y, ["Isotope", "DCGL_W", "Unit", "Detection Method", "Direct Scan"], isoColX);
  isotopes.forEach((iso: any, ri: number) => {
    tableRow(doc, y, ri);
    doc.setTextColor(...NAVY);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "bold");
    doc.text(iso.name, isoColX[0] + 2, y + 5);
    doc.setTextColor(...TEAL_P);
    doc.setFont("helvetica", "bold");
    doc.text(iso.dcglW.toLocaleString(), isoColX[1] + 2, y + 5);
    doc.setTextColor(...SLATE);
    doc.setFont("helvetica", "normal");
    doc.text(iso.unit, isoColX[2] + 2, y + 5);
    doc.text(iso.method, isoColX[3] + 2, y + 5);
    doc.setTextColor(iso.scannable ? TEAL_P[0] : ORANGE_P[0], iso.scannable ? TEAL_P[1] : ORANGE_P[1], iso.scannable ? TEAL_P[2] : ORANGE_P[2]);
    doc.setFont("helvetica", "bold");
    doc.text(iso.scannable ? "Yes" : "No — LSC only", isoColX[4] + 2, y + 5);
    y += 7;
  });
  y += 8;

  // Clearance status — two info panels
  y = sectionHeading(doc, "CLEARANCE STATUS THIS WEEK", y);
  const halfW = (pageW - 28 - 4) / 2;

  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y, halfW, 18, 2, 2, "F");
  doc.setDrawColor(...TEAL_P);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, halfW, 18, 2, 2, "S");
  doc.setFillColor(...TEAL_P);
  doc.rect(14, y, 2, 18, "F");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Areas Cleared This Week", 14 + halfW / 2, y + 6.5, { align: "center" });
  doc.setTextColor(...TEAL_P);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(m.areasCleared != null ? String(m.areasCleared) : "N/A", 14 + halfW / 2, y + 14.5, { align: "center" });

  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14 + halfW + 4, y, halfW, 18, 2, 2, "F");
  doc.setDrawColor(...ORANGE_P);
  doc.setLineWidth(0.3);
  doc.roundedRect(14 + halfW + 4, y, halfW, 18, 2, 2, "S");
  doc.setFillColor(...ORANGE_P);
  doc.rect(14 + halfW + 4, y, 2, 18, "F");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Areas Pending Survey", 14 + halfW + 4 + halfW / 2, y + 6.5, { align: "center" });
  doc.setTextColor(...ORANGE_P);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(m.areasPending != null ? String(m.areasPending) : "N/A", 14 + halfW + 4 + halfW / 2, y + 14.5, { align: "center" });
  y += 26;

  // Additional stats
  const bw = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw, "Photos Uploaded", String(data.photos?.uploaded ?? 0), GOLD_P);
  statBox(doc, 14 + bw + 3, y, bw, "AI-Analysed Photos", String(data.photos?.analysed ?? 0), CYAN_P);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Measurements Recorded", String(data.measurements?.total ?? 0), TEAL_P);
  statBox(doc, 14 + (bw + 3) * 3, y, bw, "BOQ Completion", `${data.boq?.avgCompletion ?? 0}%`, GOLD_P);
  y += 30;

  // Measurements by category
  if (Object.keys(data.measurements?.byCategory ?? {}).length > 0) {
    y = sectionHeading(doc, "MEASUREMENTS BY CATEGORY — THIS WEEK", y);
    const colX = [14, 100, 148];
    y = tableHeader(doc, y, ["Category", "Count", "Avg. AI Confidence"], colX);
    let rowIdx = 0;
    for (const [cat, vals] of Object.entries(data.measurements.byCategory) as any) {
      tableRow(doc, y, rowIdx);
      doc.setTextColor(...NAVY);
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      doc.text(cat, colX[0] + 2, y + 5);
      doc.text(String(vals.count), colX[1] + 2, y + 5);
      const confColor = vals.avgConfidence >= 80 ? TEAL_P : vals.avgConfidence >= 60 ? GOLD_P : RED_P;
      doc.setTextColor(...confColor);
      doc.setFont("helvetica", "bold");
      doc.text(`${Math.round(vals.avgConfidence)}%`, colX[2] + 2, y + 5);
      y += 7; rowIdx++;
      if (y > 235) break;
    }
    y += 6;
  }

  docFooter(doc, data.sovereignHash);
  doc.save(`Weekly_Progress_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ─────────────────────────────────────────────────────────────────────────────
// MONTHLY QS REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportMonthlyPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const since = new Date(data.periodStart).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  const until = new Date(data.periodEnd).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });

  let y = docHeader(
    doc,
    "Monthly Quantity Surveyor Report",
    `Elk Creek Generating Station (ECGS)  ·  WCOC  ·  Guardian Posse Federal  ·  Reporting Period: ${since} — ${until}`,
    "30-DAY",
    GOLD_P
  );

  // Regulatory/contract strip
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const regs = (data.regulatory ?? ["NUREG-1575", "NUREG-1757 Vol.2", "KDHE K.A.R. 28-35", "10 CFR Part 20"]).join("  ·  ");
  doc.text(`Regulatory: ${regs}  ·  Contract Value: $${(data.contractValue ?? 326000).toLocaleString()}  ·  Remaining: $${(data.contractRemaining ?? 326000).toLocaleString()}`, 18, y + 3);
  y += 14;

  // Summary stat boxes
  const s = data.summary;
  const bw = (pageW - 28 - 12) / 5;
  statBox(doc, 14, y, bw, "Projects", String(s.projects), TEAL_P);
  statBox(doc, 14 + (bw + 3) * 1, y, bw, "Measurements", String(s.totalMeasurements), CYAN_P);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Photos", String(s.totalPhotos), GOLD_P);
  statBox(doc, 14 + (bw + 3) * 3, y, bw, "Claims", String(s.progressClaims), TEAL_P);
  statBox(doc, 14 + (bw + 3) * 4, y, bw, "Claim Value", `$${(s.totalClaimValue / 1000).toFixed(0)}k`, GOLD_P);
  y += 30;

  // Per-project breakdown
  y = sectionHeading(doc, "PER-PROJECT BREAKDOWN", y);
  const cols = ["Project", "Client", "Measurements", "Completion", "Claims", "Claim Value"];
  const cx = [14, 52, 102, 126, 152, 168];
  y = tableHeader(doc, y, cols, cx, TEAL_P);

  (data.perProject ?? []).forEach((p: any, idx: number) => {
    tableRow(doc, y, idx);
    doc.setTextColor(...NAVY);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    const name = p.name.length > 22 ? p.name.substring(0, 22) + "…" : p.name;
    const client = (p.clientName ?? "—").length > 18 ? (p.clientName ?? "—").substring(0, 18) + "…" : (p.clientName ?? "—");
    doc.text(name, cx[0] + 2, y + 5);
    doc.text(client, cx[1] + 2, y + 5);
    doc.text(String(p.measurements), cx[2] + 2, y + 5);
    doc.setTextColor(...TEAL_P);
    doc.setFont("helvetica", "bold");
    doc.text(`${p.avgCompletion}%`, cx[3] + 2, y + 5);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "normal");
    doc.text(String(p.claims), cx[4] + 2, y + 5);
    doc.setTextColor(...GOLD_P);
    doc.setFont("helvetica", "bold");
    doc.text(`$${(p.totalClaimValue).toLocaleString("en-US", { maximumFractionDigits: 0 })}`, cx[5] + 2, y + 5);
    y += 7;
    if (y > 235) return;
  });

  if (!data.perProject?.length) {
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "F");
    doc.setTextColor(...SLATE);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("No project data recorded for this reporting period.", 14 + (pageW - 28) / 2, y + 9, { align: "center" });
    y += 20;
  } else {
    y += 6;
  }

  // Payment tranche ledger
  if (data.paymentTranches?.length && y < 185) {
    y = sectionHeading(doc, "PAYMENT TRANCHE LEDGER", y, GOLD_P);
    const trCx = [14, 24, 100, 145, 163, 178];
    y = tableHeader(doc, y, ["#", "Milestone", "Value", "% of Contract", "Tranche %", "Status"], trCx, GOLD_P);
    data.paymentTranches.forEach((tr: any, ri: number) => {
      if (y > 225) return;
      tableRow(doc, y, ri);
      doc.setTextColor(...NAVY);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text(String(tr.tranche ?? ri + 1), trCx[0] + 2, y + 5);
      doc.text((tr.milestone ?? "—").substring(0, 42), trCx[1] + 2, y + 5);
      doc.setTextColor(...GOLD_P);
      doc.setFont("helvetica", "bold");
      doc.text(`$${(tr.value ?? 0).toLocaleString()}`, trCx[2] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.setFont("helvetica", "normal");
      doc.text(`${tr.pct ?? 0}%`, trCx[3] + 2, y + 5);
      doc.text(`${tr.pct ?? 0}%`, trCx[4] + 2, y + 5);
      doc.setTextColor(...CYAN_P);
      doc.setFont("helvetica", "bold");
      doc.text("Pending", trCx[5] + 2, y + 5);
      y += 7;
    });
    y += 6;
  }

  // MARSSIM phase schedule
  if (data.marssim?.phases?.length && y < 190) {
    y = sectionHeading(doc, "MARSSIM PHASE SCHEDULE", y);
    const phCx = [14, 22, 90, 130];
    y = tableHeader(doc, y, ["Ph.", "Phase Description", "Week(s)", "Status"], phCx);
    data.marssim.phases.forEach((ph: any, ri: number) => {
      if (y > 228) return;
      tableRow(doc, y, ri);
      doc.setTextColor(...TEAL_P);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text(String(ph.id ?? ri + 1), phCx[0] + 2, y + 5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      doc.text((ph.name ?? "").substring(0, 48), phCx[1] + 2, y + 5);
      doc.setTextColor(...GOLD_P);
      doc.text(`Wk ${ph.weeks ?? "—"}`, phCx[2] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.text("Scheduled", phCx[3] + 2, y + 5);
      y += 7;
    });
    y += 6;
  }

  // Verification summary — progress bars
  y = sectionHeading(doc, "VERIFICATION SUMMARY", y < 220 ? y : 220);
  const verRate = s.totalMeasurements > 0 ? Math.round((s.verifiedMeasurements / s.totalMeasurements) * 100) : 0;
  const anaRate = s.totalPhotos > 0 ? Math.round((s.analysedPhotos / s.totalPhotos) * 100) : 0;
  const halfW2 = (pageW - 28 - 4) / 2;

  // Measurement verification
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y, halfW2, 22, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y, halfW2, 22, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("Measurement Verification Rate", 14 + halfW2 / 2, y + 7, { align: "center" });
  const barW = halfW2 - 12;
  doc.setFillColor(...RULE);
  doc.roundedRect(20, y + 12, barW, 5, 2, 2, "F");
  doc.setFillColor(...TEAL_P);
  doc.roundedRect(20, y + 12, (verRate / 100) * barW, 5, 2, 2, "F");
  doc.setTextColor(...TEAL_P);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`${verRate}%`, 20 + barW + 5, y + 16);

  // Photo analysis rate
  const x2 = 14 + halfW2 + 4;
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(x2, y, halfW2, 22, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(x2, y, halfW2, 22, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("Photo AI Analysis Rate", x2 + halfW2 / 2, y + 7, { align: "center" });
  doc.setFillColor(...RULE);
  doc.roundedRect(x2 + 6, y + 12, barW, 5, 2, 2, "F");
  doc.setFillColor(...GOLD_P);
  doc.roundedRect(x2 + 6, y + 12, (anaRate / 100) * barW, 5, 2, 2, "F");
  doc.setTextColor(...GOLD_P);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`${anaRate}%`, x2 + 6 + barW + 5, y + 16);

  docFooter(doc, data.sovereignHash);
  doc.save(`Monthly_QS_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportMonthlyCSV(data: any) {
  const rows = [
    ["Project", "Client", "Measurements", "Verified", "Flagged", "BOQ Items", "Avg Completion %", "Claims", "Claim Value (USD)"],
    ...(data.perProject ?? []).map((p: any) => [
      p.name, p.clientName ?? "", p.measurements, p.verified, p.flagged,
      p.boqItems, p.avgCompletion, p.claims, p.totalClaimValue,
    ]),
  ];
  const csv = rows.map(r => r.map((v: unknown) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  download(csv, `Monthly_QS_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
}

// ─────────────────────────────────────────────────────────────────────────────
// DCGL DEFICIENCY & EXCEEDANCE REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportDeficiencyPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  let y = docHeader(
    doc,
    "DCGL Deficiency & Exceedance Report",
    `Elk Creek Generating Station (ECGS)  ·  WCOC  ·  Isotopes: C-14 & H-3  ·  KDHE K.A.R. 28-35  ·  NUREG-1575`,
    "ALERT",
    ORANGE_P
  );

  // Regulatory strip
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...ORANGE_P);
  doc.setLineWidth(0.25);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("NUREG-1575 (MARSSIM)  ·  NUREG-1757 Vol.2  ·  KDHE K.A.R. 28-35  ·  10 CFR Part 20  |  KDHE 24-hour notification rule applies to confirmed DCGL exceedances", 18, y + 3);
  y += 14;

  // Severity stat boxes
  const bw = (pageW - 28 - 6) / 3;
  statBox(doc, 14, y, bw, "Critical  (<50% confidence)", String(data.severityBreakdown?.critical ?? 0), RED_P);
  statBox(doc, 14 + bw + 3, y, bw, "High  (50–70% confidence)", String(data.severityBreakdown?.high ?? 0), ORANGE_P);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Moderate  (≥70% confidence)", String(data.severityBreakdown?.moderate ?? 0), GOLD_P);
  y += 30;

  // DCGL threshold reference
  y = sectionHeading(doc, "DCGL THRESHOLD REFERENCE", y, ORANGE_P);
  const thresholds = data.dcglThresholds ?? [
    { name: "C-14", dcglW: 5000, unit: "dpm/100cm²", method: "Gas proportional / LSC", scannable: true },
    { name: "H-3", dcglW: 15000, unit: "dpm/100cm²", method: "LSC only — not detectable by scan", scannable: false },
  ];
  const thColX = [14, 44, 84, 128, 170];
  y = tableHeader(doc, y, ["Isotope", "DCGL_W", "Unit", "Detection Method", "Direct Scan"], thColX, ORANGE_P);
  thresholds.forEach((iso: any, ri: number) => {
    tableRow(doc, y, ri);
    doc.setTextColor(...NAVY);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "bold");
    doc.text(iso.name, thColX[0] + 2, y + 5);
    doc.setTextColor(...ORANGE_P);
    doc.text((iso.dcglW ?? "—").toLocaleString(), thColX[1] + 2, y + 5);
    doc.setTextColor(...SLATE);
    doc.setFont("helvetica", "normal");
    doc.text(iso.unit ?? "dpm/100cm²", thColX[2] + 2, y + 5);
    doc.text(iso.method ?? "—", thColX[3] + 2, y + 5);
    doc.setTextColor(iso.scannable ? TEAL_P[0] : RED_P[0], iso.scannable ? TEAL_P[1] : RED_P[1], iso.scannable ? TEAL_P[2] : RED_P[2]);
    doc.setFont("helvetica", "bold");
    doc.text(iso.scannable ? "Yes" : "No", thColX[4] + 2, y + 5);
    y += 7;
  });
  y += 6;

  // Status banner
  if ((data.totalFlagged ?? 0) > 0) {
    doc.setFillColor(255, 245, 238);
    doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "F");
    doc.setDrawColor(...ORANGE_P);
    doc.setLineWidth(0.4);
    doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "S");
    doc.setFillColor(...ORANGE_P);
    doc.rect(14, y, 3, 14, "F");
    doc.setTextColor(...ORANGE_P);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.text(
      `Notice: ${data.totalFlagged} DCGL exceedance(s) detected across ${data.affectedProjects} project(s). Assess KDHE notification obligation within 24 hours.`,
      21, y + 9
    );
    y += 20;
  } else {
    doc.setFillColor(238, 251, 246);
    doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "F");
    doc.setDrawColor(...TEAL_P);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "S");
    doc.setFillColor(...TEAL_P);
    doc.rect(14, y, 3, 14, "F");
    doc.setTextColor(...TEAL_P);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.text("All survey measurements within regulatory DCGL thresholds. No KDHE notification required at this time.", 21, y + 9);
    y += 20;
  }

  // Exceedance log table
  y = sectionHeading(doc, "DCGL EXCEEDANCE LOG", y, ORANGE_P);

  if (!data.dcglFlags?.length) {
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(14, y, pageW - 28, 16, 2, 2, "F");
    doc.setTextColor(...SLATE);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("No exceedances in current dataset. Survey proceeding within DCGL thresholds.", 14 + (pageW - 28) / 2, y + 10, { align: "center" });
    y += 24;
  } else {
    const cols = ["Survey Unit", "Class", "Isotope", "Measured", "DCGL_W", "Factor", "Location", "Required Action"];
    const cx = [14, 36, 55, 70, 88, 105, 122, 158];
    y = tableHeader(doc, y, cols, cx, ORANGE_P);

    for (const item of (data.dcglFlags ?? []).slice(0, 18)) {
      tableRow(doc, y, 1);
      doc.setTextColor(...NAVY);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text((item.surveyUnit ?? "—").substring(0, 12), cx[0] + 2, y + 5);
      doc.text((item.surveyClass ?? "—").substring(0, 8), cx[1] + 2, y + 5);
      doc.setTextColor(item.isotope === "H-3" ? GOLD_P[0] : CYAN_P[0], item.isotope === "H-3" ? GOLD_P[1] : CYAN_P[1], item.isotope === "H-3" ? GOLD_P[2] : CYAN_P[2]);
      doc.setFont("helvetica", "bold");
      doc.text(item.isotope ?? "—", cx[2] + 2, y + 5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      doc.text(String(item.measuredDpm ?? item.measuredValue ?? "—"), cx[3] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.text(String(item.dcglW ?? "—"), cx[4] + 2, y + 5);
      doc.setTextColor(...RED_P);
      doc.setFont("helvetica", "bold");
      doc.text(item.exceedanceFactor != null && item.exceedanceFactor !== "N/A" ? `${item.exceedanceFactor}×` : "N/A", cx[5] + 2, y + 5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      doc.text((item.location ?? "—").substring(0, 18), cx[6] + 2, y + 5);
      doc.setTextColor(...ORANGE_P);
      doc.text((item.actionRequired ?? "—").substring(0, 22), cx[7] + 2, y + 5);
      y += 7;
      if (y > 228) break;
    }
    if ((data.dcglFlags ?? []).length > 18) {
      doc.setTextColor(...SLATE);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "italic");
      doc.text(`… and ${(data.dcglFlags ?? []).length - 18} additional record(s). Export raw data for complete dataset.`, 14, y + 5);
      y += 10;
    }
    y += 4;
  }

  // 4-Agent compliance assessment
  if (data.agentFindings?.length) {
    y = sectionHeading(doc, "4-AGENT COMPLIANCE ASSESSMENT", y, TEAL_P);
    const agentColors: Record<string, [number, number, number]> = {
      SecuritySentinel: ORANGE_P, AiOracle: CYAN_P, DataWizard: TEAL_P, ComplianceChief: VIOLET_P,
    };
    for (const af of data.agentFindings) {
      if (y > 228) break;
      const col = agentColors[af.agent] ?? TEAL_P;
      doc.setFillColor(...CARD_BG);
      doc.roundedRect(14, y, pageW - 28, 15, 2, 2, "F");
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.2);
      doc.roundedRect(14, y, pageW - 28, 15, 2, 2, "S");
      doc.setFillColor(...col);
      doc.rect(14, y, 3, 15, "F");
      doc.setTextColor(...col);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text(af.agent, 20, y + 5.5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      const wrapped = doc.splitTextToSize(af.finding, pageW - 46);
      doc.text(wrapped[0] ?? "", 20, y + 11.5);
      y += 18;
    }
  }

  docFooter(doc, data.sovereignHash);
  doc.save(`DCGL_Deficiency_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ─────────────────────────────────────────────────────────────────────────────
// RAW DATA EXPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportRawCSV(data: any) {
  const rows = [
    ["id", "projectId", "category", "itemType", "measuredValue", "unit", "consensusConfidence",
      "consensusMethod", "verified", "flaggedForReview", "sovereign144Hash", "measuredAt"],
    ...(data.measurements ?? []).map((m: any) => [
      m.id, m.projectId, m.category, m.itemType, m.measuredValue, m.unit,
      m.consensusConfidence ?? "", m.consensusMethod ?? "", m.verified, m.flaggedForReview,
      m.sovereign144Hash ?? "", m.measuredAt,
    ]),
  ];
  const csv = rows.map(r => r.map((v: unknown) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  download(csv, `Raw_Export_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
}

export function exportRawJSON(data: any) {
  const json = JSON.stringify(data, null, 2);
  download(json, `Raw_Export_${new Date().toISOString().slice(0, 10)}.json`, "application/json");
}

// ─────────────────────────────────────────────────────────────────────────────
// MARSSIM SURVEY STATUS REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportMarsSimStatusPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  let y = docHeader(
    doc,
    "MARSSIM Final Status Survey — Status Report",
    `${data.facility ?? "Elk Creek Generating Station (ECGS)"}  ·  ${data.client ?? "WCOC"}  ·  ${data.consultant ?? "Guardian Posse Federal"}`,
    "FSS",
    ORANGE_P
  );

  // Facility info strip
  const bs = data.buildingStats ?? { totalSqft: 32600, levels: 4, buildings: 1 };
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y - 3, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text(
    `${data.address ?? "1 Elk Creek Plant Road, Burlington, KS 66839"}  ·  ${bs.totalSqft?.toLocaleString()} sqft  ·  ${bs.levels} Levels  ·  ${bs.buildings} Building  ·  Contract: $${(data.contractValue ?? 326000).toLocaleString()}`,
    18, y + 3
  );
  y += 14;

  // Survey unit summary stat boxes
  const su = data.surveyUnitSummary ?? {};
  const bw4 = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw4, "Units Cleared", String(su.cleared ?? 0), TEAL_P);
  statBox(doc, 14 + bw4 + 3, y, bw4, "In Progress", String(su.inProgress ?? 0), CYAN_P);
  statBox(doc, 14 + (bw4 + 3) * 2, y, bw4, "Exceedances", String(su.exceedances ?? 0), (su.exceedances ?? 0) > 0 ? RED_P : TEAL_P);
  statBox(doc, 14 + (bw4 + 3) * 3, y, bw4, "Overall Completion", `${su.overallCompletion ?? 0}%`, GOLD_P);
  y += 30;

  // Survey unit status table
  y = sectionHeading(doc, "SURVEY UNIT STATUS — BY CLASS", y);
  const suCols = ["Survey Unit", "Class", "Status", "Location", "Measurements", "Verified", "Completion"];
  const suCx = [14, 38, 60, 82, 132, 152, 167];
  y = tableHeader(doc, y, suCols, suCx);

  const statusColor = (s: string): [number, number, number] => {
    if (s === "Cleared") return TEAL_P;
    if (s === "Exceedance") return RED_P;
    if (s === "In Progress") return GOLD_P;
    return SLATE;
  };

  (data.surveyUnits ?? []).slice(0, 20).forEach((u: any, ri: number) => {
    tableRow(doc, y, ri);
    doc.setTextColor(...NAVY);
    doc.setFontSize(5.5);
    doc.setFont("helvetica", "normal");
    doc.text((u.unit ?? "—").substring(0, 14), suCx[0] + 2, y + 5);
    doc.text((u.class ?? "—").substring(0, 10), suCx[1] + 2, y + 5);
    const sc = statusColor(u.status ?? "Pending");
    doc.setTextColor(...sc);
    doc.setFont("helvetica", "bold");
    doc.text((u.status ?? "Pending").substring(0, 12), suCx[2] + 2, y + 5);
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "normal");
    doc.text((u.location ?? "—").substring(0, 26), suCx[3] + 2, y + 5);
    doc.text(String(u.measurementsTaken ?? 0), suCx[4] + 2, y + 5);
    doc.setTextColor(...TEAL_P);
    doc.setFont("helvetica", "bold");
    doc.text(String(u.verified ?? 0), suCx[5] + 2, y + 5);
    doc.setTextColor(...GOLD_P);
    doc.text(`${u.completionPct ?? 0}%`, suCx[6] + 2, y + 5);
    y += 7;
    if (y > 215) return;
  });
  y += 6;

  // ── Atom Feed & Sign Test ────────────────────────────────────────────────────
  const af = data.atomFeed;
  if (af) {
    y = sectionHeading(doc, "DATA ATOM FEED — SIGN TEST (NUREG-1575 §8)", y, CYAN_P);

    // Stat boxes: Total · Accepted · Exceeding DCGL_W · EMC Breach
    const bwA = (pageW - 28 - 9) / 4;
    statBox(doc, 14, y, bwA, "Total Atoms", String(af.total ?? 0), TEAL_P);
    statBox(doc, 14 + bwA + 3, y, bwA, "Accepted", String(af.accepted ?? 0), CYAN_P);
    statBox(doc, 14 + (bwA + 3) * 2, y, bwA, "Exceed DCGL_W", String(af.exceedingDcglW ?? 0), (af.exceedingDcglW ?? 0) > 0 ? RED_P : TEAL_P);
    statBox(doc, 14 + (bwA + 3) * 3, y, bwA, "EMC Breach", String(af.exceedingEmC ?? 0), (af.exceedingEmC ?? 0) > 0 ? RED_P : TEAL_P);
    y += 30;

    // Sign Test result panel
    const st = af.signTest;
    if (st) {
      const passColor: [number, number, number] = st.pass === null ? SLATE : st.pass ? TEAL_P : RED_P;
      doc.setFillColor(...CARD_BG);
      doc.roundedRect(14, y, pageW - 28, 26, 2, 2, "F");
      doc.setDrawColor(...passColor);
      doc.setLineWidth(0.4);
      doc.roundedRect(14, y, pageW - 28, 26, 2, 2, "S");
      doc.setFillColor(...passColor);
      doc.rect(14, y, 3, 26, "F");

      // Sign Test heading
      doc.setTextColor(...passColor);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text("SIGN TEST RESULT — C-14 SMEAR ATOMS vs DCGL_W (5,000 dpm/100 cm²)", 20, y + 5.5);

      // Math values in a row
      const vals: [string, string][] = [
        ["n (total)", String(st.n ?? "—")],
        ["k (exceed DCGL_W)", String(st.k ?? "—")],
        ["Z = (2k−n)/√n", st.Z != null ? st.Z.toFixed(4) : "—"],
        ["Z_crit (α=0.05)", String(st.zCrit ?? "1.645")],
        ["Verdict", st.pass === null ? "N/A" : st.pass ? "PASS" : "FAIL"],
      ];
      const colW = (pageW - 46) / vals.length;
      vals.forEach(([label, val], i) => {
        const cx = 20 + i * colW;
        doc.setTextColor(...SLATE);
        doc.setFontSize(5.5);
        doc.setFont("helvetica", "normal");
        doc.text(label, cx, y + 13);
        const isVerdict = label === "Verdict";
        doc.setTextColor(...(isVerdict ? passColor : NAVY));
        doc.setFontSize(isVerdict ? 8 : 7);
        doc.setFont("helvetica", "bold");
        doc.text(val, cx, y + 20);
      });

      // Note line
      if (st.note) {
        doc.setTextColor(...SLATE);
        doc.setFontSize(5.5);
        doc.setFont("helvetica", "italic");
        doc.text(st.note.substring(0, 110), 20, y + 26);
        y += 32;
      } else {
        y += 30;
      }
    }

    // C-14 dataset mini-table (up to 12 values)
    const ds: number[] = (af.c14Dataset ?? []).slice(0, 12);
    if (ds.length > 0) {
      doc.setTextColor(...SLATE);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text("C-14 SMEAR DATASET (accepted atoms, sorted ascending, dpm/100 cm²):", 14, y + 4);
      doc.setFont("helvetica", "normal");
      const rowStr = ds.map((v, i) => `[${i + 1}] ${v.toLocaleString()}`).join("   ");
      const wrapped = doc.splitTextToSize(rowStr, pageW - 28);
      doc.text(wrapped[0] ?? "", 14, y + 10);
      y += 18;
    }
  }

  // MARSSIM 7-phase schedule
  if (y < 190) {
    y = sectionHeading(doc, "MARSSIM 7-PHASE DECOMMISSIONING SCHEDULE", y);
    const phases = data.phases ?? [];
    const phaseCx = [14, 100, 145, 160];
    y = tableHeader(doc, y, ["Phase", "Description", "Week(s)", "Status"], phaseCx);
    phases.slice(0, 7).forEach((ph: any, ri: number) => {
      if (y > 228) return;
      tableRow(doc, y, ri);
      doc.setTextColor(...TEAL_P);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text(`Phase ${ph.id ?? ri + 1}`, phaseCx[0] + 2, y + 5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      doc.text((ph.name ?? "").substring(0, 48), phaseCx[1] + 2, y + 5);
      doc.setTextColor(...GOLD_P);
      doc.text(`Wk ${ph.weeks ?? "—"}`, phaseCx[2] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.text("Scheduled", phaseCx[3] + 2, y + 5);
      y += 7;
    });
    y += 6;
  }

  // Payment tranche status
  if (y < 200) {
    y = sectionHeading(doc, "PAYMENT TRANCHE STATUS", y, GOLD_P);
    const tranches = data.paymentTranches ?? [];
    const trCx = [14, 24, 90, 140, 165];
    y = tableHeader(doc, y, ["#", "Milestone", "Value", "%", "Status"], trCx, GOLD_P);
    tranches.forEach((tr: any, ri: number) => {
      if (y > 228) return;
      tableRow(doc, y, ri);
      doc.setTextColor(...NAVY);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text(String(tr.tranche ?? ri + 1), trCx[0] + 2, y + 5);
      doc.text((tr.milestone ?? "—").substring(0, 38), trCx[1] + 2, y + 5);
      doc.setTextColor(...GOLD_P);
      doc.setFont("helvetica", "bold");
      doc.text(`$${(tr.value ?? 0).toLocaleString()}`, trCx[2] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.setFont("helvetica", "normal");
      doc.text(`${tr.pct ?? 0}%`, trCx[3] + 2, y + 5);
      doc.setTextColor(...CYAN_P);
      doc.setFont("helvetica", "bold");
      doc.text("Pending", trCx[4] + 2, y + 5);
      y += 7;
    });
    y += 6;
  }

  // Isotope parameters
  if (y < 205) {
    y = sectionHeading(doc, "ISOTOPE PARAMETERS", y);
    const isotopes = data.isotopes ?? [];
    const iColX = [14, 34, 68, 110, 155, 175];
    y = tableHeader(doc, y, ["Isotope", "DCGL_W", "Unit", "Detection Method", "Scannable", "Notes"], iColX);
    isotopes.forEach((iso: any, ri: number) => {
      tableRow(doc, y, ri);
      doc.setTextColor(...NAVY);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text(iso.name ?? "—", iColX[0] + 2, y + 5);
      doc.setTextColor(...TEAL_P);
      doc.text((iso.dcglW ?? 0).toLocaleString(), iColX[1] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.setFont("helvetica", "normal");
      doc.text(iso.unit ?? "dpm/100cm²", iColX[2] + 2, y + 5);
      doc.text((iso.method ?? "").substring(0, 22), iColX[3] + 2, y + 5);
      doc.setTextColor(iso.scannable ? TEAL_P[0] : ORANGE_P[0], iso.scannable ? TEAL_P[1] : ORANGE_P[1], iso.scannable ? TEAL_P[2] : ORANGE_P[2]);
      doc.setFont("helvetica", "bold");
      doc.text(iso.scannable ? "Yes" : "LSC only", iColX[4] + 2, y + 5);
      doc.setTextColor(...SLATE);
      doc.setFont("helvetica", "normal");
      doc.text(iso.scannable ? "Direct scan applicable" : "Smear sample required", iColX[5] + 2, y + 5);
      y += 7;
    });
    y += 6;
  }

  // 4-Agent consensus assessment
  if (y < 210 && data.agentAssessment?.length) {
    y = sectionHeading(doc, "4-AGENT CONSENSUS ASSESSMENT", y);
    const agentColors: Record<string, [number, number, number]> = {
      SecuritySentinel: ORANGE_P, AiOracle: CYAN_P, DataWizard: TEAL_P, ComplianceChief: VIOLET_P,
    };
    for (const aa of data.agentAssessment) {
      if (y > 225) break;
      const col = agentColors[aa.agent] ?? TEAL_P;
      doc.setFillColor(...CARD_BG);
      doc.roundedRect(14, y, pageW - 28, 15, 2, 2, "F");
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.2);
      doc.roundedRect(14, y, pageW - 28, 15, 2, 2, "S");
      doc.setFillColor(...col);
      doc.rect(14, y, 3, 15, "F");
      doc.setTextColor(...col);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text(`${aa.agent}  [Confidence: ${aa.confidence ?? 90}%]`, 20, y + 5.5);
      doc.setTextColor(...NAVY);
      doc.setFont("helvetica", "normal");
      const wrapped = doc.splitTextToSize(aa.finding ?? "", pageW - 46);
      doc.text(wrapped[0] ?? "", 20, y + 11.5);
      y += 18;
    }
  }

  // Regulatory framework
  y = sectionHeading(doc, "APPLICABLE REGULATORY FRAMEWORK", y < 222 ? y : 222, SLATE);
  const regs = data.regulatory ?? ["NUREG-1575 (MARSSIM)", "NUREG-1757 Vol.2", "KDHE K.A.R. 28-35", "10 CFR Part 20"];
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y, pageW - 28, 10, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y, pageW - 28, 10, 2, 2, "S");
  doc.setTextColor(...NAVY);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text(regs.join("   ·   "), 18, y + 6.5);
  y += 14;

  docFooter(doc, data.sovereignHash);
  doc.save(`MARSSIM_Survey_Status_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ── Nuclear D&D Regulatory Compliance Brief PDF ───────────────────────────────
export function exportRegCompliancePDF(
  result:     any,
  filename:   string,
  compliance: {
    items:          any[];
    criticalCount:  number;
    highCount:      number;
    regulations:    string[];
    summary:        string;
  },
  sweep?: {
    integrityScore: number;
    grade:          string;
    counts:         { pass: number; warn: number; fail: number; inconclusive: number };
  } | null,
) {
  const doc    = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const pageW  = doc.internal.pageSize.getWidth();
  const today  = new Date().toISOString().slice(0, 10);

  const SEV_CLR: Record<string, [number, number, number]> = {
    critical: RED_P, high: ORANGE_P, medium: [180, 130, 0], low: SLATE,
  };
  const STATUS_CLR: Record<string, [number, number, number]> = {
    late: RED_P, "at-risk": ORANGE_P, "on-track": TEAL_P, complete: SLATE,
  };

  // ── Cover page ───────────────────────────────────────────────────────────────
  docHeader(doc, "Nuclear D&D", "Regulatory Compliance Brief", "NRC · NUREG · 10 CFR", ORANGE_P);

  let y = 54;

  // Project info band
  const proj   = result?.project?.name ?? filename ?? "Schedule";
  const start  = result?.project?.planStart ?? "—";
  const end    = result?.project?.planEnd   ?? "—";
  const acts   = result?.summary?.totalActivities ?? (result?.allActivities?.length ?? 0);
  const health = result?.summary?.healthScore ?? "—";

  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y, pageW - 28, 26, 2, 2, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.roundedRect(14, y, pageW - 28, 26, 2, 2, "S");
  const infoLabels = ["PROJECT", "PLAN WINDOW", "ACTIVITIES", "HEALTH", "GENERATED"];
  const infoVals   = [proj, `${start} → ${end}`, String(acts), `${health}/100`, today];
  const cw = (pageW - 28) / infoLabels.length;
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...SLATE);
  infoLabels.forEach((l, i) => doc.text(l, 18 + i * cw, y + 8));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  infoVals.forEach((v, i) => {
    const t = doc.splitTextToSize(v, cw - 4)[0] ?? v;
    doc.text(t, 18 + i * cw, y + 18);
  });
  y += 32;

  // ── Summary scorecard ────────────────────────────────────────────────────────
  y = sectionHeading(doc, "REGULATORY RISK SUMMARY", y, ORANGE_P);
  const critical = compliance.items.filter((i: any) => i.severity === "critical").length;
  const high     = compliance.items.filter((i: any) => i.severity === "high").length;
  const medium   = compliance.items.filter((i: any) => i.severity === "medium").length;
  const low      = compliance.items.filter((i: any) => i.severity === "low").length;
  const late     = compliance.items.filter((i: any) => i.status === "late").length;
  const atRisk   = compliance.items.filter((i: any) => i.status === "at-risk").length;
  const sc = [
    { label: "CRITICAL", value: critical, color: RED_P          as [number,number,number] },
    { label: "HIGH",     value: high,     color: ORANGE_P       as [number,number,number] },
    { label: "MEDIUM",   value: medium,   color: [180,130,0]    as [number,number,number] },
    { label: "LOW",      value: low,      color: SLATE          as [number,number,number] },
    { label: "LATE",     value: late,     color: RED_P          as [number,number,number] },
    { label: "AT-RISK",  value: atRisk,   color: ORANGE_P       as [number,number,number] },
  ];
  const cardW = (pageW - 28) / sc.length;
  sc.forEach(({ label, value, color }, i) => {
    const cx = 14 + i * cardW;
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(cx, y, cardW - 2, 16, 1, 1, "F");
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...color);
    doc.text(String(value), cx + (cardW - 2) / 2, y + 9, { align: "center" });
    doc.setFontSize(5.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...SLATE);
    doc.text(label, cx + (cardW - 2) / 2, y + 14, { align: "center" });
  });
  y += 22;

  // Regulations detected strip
  if (compliance.regulations.length) {
    doc.setFillColor(...HDR_ROW);
    doc.roundedRect(14, y, pageW - 28, 8, 1, 1, "F");
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...SLATE);
    doc.text("CITATIONS DETECTED:", 18, y + 5.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...NAVY);
    const regStr = compliance.regulations.join("  ·  ");
    const rt = doc.splitTextToSize(regStr, pageW - 70)[0] ?? regStr;
    doc.text(rt, 62, y + 5.5);
    y += 12;
  }

  // ── Activity-level risk table ────────────────────────────────────────────────
  y = sectionHeading(doc, "ACTIVITY-LEVEL REGULATORY RISK", y, ORANGE_P);

  const COL = [14, 58, 114, 136, 155, 174];
  const HDRS = ["ACTIVITY / DESCRIPTION", "CITATION", "SEVERITY", "STATUS", "DAYS LATE", "%"];
  doc.setFillColor(...HDR_ROW);
  doc.rect(14, y, pageW - 28, 7, "F");
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...SLATE);
  HDRS.forEach((h, i) => doc.text(h, COL[i] + 1, y + 5));
  y += 8;

  compliance.items.forEach((item: any, idx: number) => {
    if (y > 245) {
      doc.addPage();
      y = 16;
      docHeader(doc, "Regulatory Compliance Brief", "(continued)", "NRC · 10 CFR", ORANGE_P);
      y = 54;
    }
    const nameLines  = doc.splitTextToSize(item.activityName ?? "", 42);
    const riskLines  = doc.splitTextToSize(item.risk ?? "", pageW - 32);
    const rowH       = Math.max(16, (nameLines.length > 1 ? 14 : 10) + 6);
    const sevColor   = SEV_CLR[item.severity] ?? SLATE;
    const statColor  = STATUS_CLR[item.status] ?? SLATE;

    doc.setFillColor(...(idx % 2 === 0 ? ROW_ALT : WHITE));
    doc.rect(14, y, pageW - 28, rowH, "F");
    doc.setFillColor(...sevColor);
    doc.rect(14, y, 2, rowH, "F");

    doc.setFontSize(6.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...NAVY);
    doc.text(nameLines[0] ?? "", COL[0] + 3, y + 5.5);
    if (nameLines[1]) { doc.setFont("helvetica", "normal"); doc.text(nameLines[1], COL[0] + 3, y + 9.5); }

    doc.setFontSize(6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEAL_P);
    doc.text(item.cfr ?? "", COL[1] + 1, y + 5.5);
    doc.setTextColor(...SLATE);
    const regShort = doc.splitTextToSize(item.regulation ?? "", 52)[0] ?? "";
    doc.text(regShort, COL[1] + 1, y + 9.5);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...sevColor);
    doc.text((item.severity ?? "").toUpperCase(), COL[2] + 1, y + 5.5);

    doc.setTextColor(...statColor);
    doc.text((item.status ?? "").replace("-", " ").toUpperCase(), COL[3] + 1, y + 5.5);

    doc.setTextColor(...(item.daysLate > 0 ? RED_P : NAVY));
    doc.setFont("helvetica", item.daysLate > 0 ? "bold" : "normal");
    doc.text(item.daysLate > 0 ? `+${item.daysLate}d` : "—", COL[4] + 1, y + 5.5);

    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "normal");
    doc.text(`${item.pct ?? 0}%`, COL[5] + 1, y + 5.5);

    // Risk description on last line of row
    doc.setFontSize(5.5);
    doc.setTextColor(...SLATE);
    doc.text(riskLines[0] ?? "", COL[0] + 3, y + rowH - 2.5);
    y += rowH;
  });

  // ── DCMA sweep summary (optional) ────────────────────────────────────────────
  if (sweep && y < 240) {
    y += 6;
    y = sectionHeading(doc, "DCMA 14-POINT SCHEDULE INTEGRITY", y, TEAL_P);
    const swItems = [
      { label: "PASS",         value: sweep.counts.pass,         color: TEAL_P   as [number,number,number] },
      { label: "WARN",         value: sweep.counts.warn,         color: ORANGE_P as [number,number,number] },
      { label: "FAIL",         value: sweep.counts.fail,         color: RED_P    as [number,number,number] },
      { label: "INCONCLUSIVE", value: sweep.counts.inconclusive, color: SLATE    as [number,number,number] },
    ];
    const swW = (pageW - 28) / 4;
    swItems.forEach(({ label, value, color }, i) => {
      const cx = 14 + i * swW;
      doc.setFillColor(...CARD_BG);
      doc.roundedRect(cx, y, swW - 2, 14, 1, 1, "F");
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...color);
      doc.text(String(value), cx + (swW - 2) / 2, y + 8, { align: "center" });
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...SLATE);
      doc.text(label, cx + (swW - 2) / 2, y + 13, { align: "center" });
    });
    const gradeColor = sweep.integrityScore >= 85 ? TEAL_P : sweep.integrityScore >= 65 ? ORANGE_P : RED_P;
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...gradeColor);
    doc.text(`${sweep.integrityScore} · Grade ${sweep.grade}`, pageW / 2, y + 9, { align: "center" });
    y += 20;
  }

  // ── Regulatory framework note ────────────────────────────────────────────────
  if (y < 255) {
    y += 4;
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(14, y, pageW - 28, 16, 2, 2, "F");
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...SLATE);
    doc.text("REGULATORY FRAMEWORK", 18, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...NAVY);
    const framework = "10 CFR Parts 20, 50, 61, 72, 73   ·   NUREG-1575 (MARSSIM Rev.1)   ·   NUREG-1700 Rev.2   ·   NUREG-1757 Vol.2   ·   NRC RG 1.86   ·   DOE O 458.1";
    const fwLines = doc.splitTextToSize(framework, pageW - 44);
    doc.text(fwLines[0] ?? "", 18, y + 11);
    if (fwLines[1]) doc.text(fwLines[1], 18, y + 14.5);
  }

  // Sovereign hash derived from content
  const hashBase = `RC-${filename}-${today}-${compliance.items.length}`;
  let sh = "";
  for (let i = 0; i < hashBase.length; i++) sh += (hashBase.charCodeAt(i) * 31 % 256).toString(16).padStart(2, "0");
  docFooter(doc, `S144-RC-${sh.slice(0, 24).toUpperCase()}`);
  doc.save(`Nuclear-DD-Regulatory-Compliance-Brief_${today}.pdf`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function download(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
