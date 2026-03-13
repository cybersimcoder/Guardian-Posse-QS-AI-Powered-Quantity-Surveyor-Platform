import { jsPDF } from "jspdf";

// ── Shared brand colours ─────────────────────────────────────────────────────
const TEAL = [0, 255, 200] as [number, number, number];
const CYAN = [0, 228, 255] as [number, number, number];
const GOLD = [212, 168, 67] as [number, number, number];
const ORANGE = [255, 107, 0] as [number, number, number];
const DARK = [10, 15, 28] as [number, number, number];
const MID = [20, 30, 55] as [number, number, number];
const CARD = [15, 22, 42] as [number, number, number];
const LIGHT = [160, 175, 200] as [number, number, number];
const WHITE = [255, 255, 255] as [number, number, number];
const RED = [255, 80, 80] as [number, number, number];

// ── Eagle logo — pre-fetched as base64 at module load so PDF generation stays synchronous ──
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
  } catch { /* fall back to text "K" */ }
})();

// ── Page header — KOJIE AI · Powered by Guardian Posse ───────────────────────
function docHeader(doc: jsPDF, title: string, subtitle: string, badgeText: string, badgeColor: [number, number, number]) {
  const pageW = doc.internal.pageSize.getWidth();

  // Dark background fill
  doc.setFillColor(...DARK);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), "F");

  // Header bar
  doc.setFillColor(...MID);
  doc.rect(0, 0, pageW, 48, "F");

  // Accent gradient strip at top
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, pageW, 2, "F");

  // Teal separator line at bottom of header
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.6);
  doc.line(0, 48, pageW, 48);

  // ── Eagle logo ───────────────────────────────────────────────────────────
  const logoX = 12, logoY = 8, logoSize = 28;
  if (_eagleLogoDataUrl) {
    // Dark rounded background behind logo
    doc.setFillColor(8, 12, 24);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 4, 4, "F");
    doc.setDrawColor(...TEAL);
    doc.setLineWidth(0.4);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 4, 4, "S");
    doc.addImage(_eagleLogoDataUrl, "PNG", logoX, logoY, logoSize, logoSize);
  } else {
    // Fallback: teal "K" box
    doc.setFillColor(...TEAL);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 4, 4, "F");
    doc.setTextColor(...DARK);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("K", logoX + logoSize / 2, logoY + logoSize / 2 + 2, { align: "center" });
  }

  // ── Brand text ───────────────────────────────────────────────────────────
  const textX = logoX + logoSize + 5;

  // "KOJIE AI" main brand
  doc.setTextColor(...TEAL);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE AI", textX, 22);

  // "POWERED BY GUARDIAN POSSE" sub-brand
  doc.setTextColor(...GOLD);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  doc.text("POWERED BY GUARDIAN POSSE", textX, 29);

  // Tagline
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("AI-Powered Quantity Surveyor  ·  4-Agent Consensus  ·  Sovereign 144 Verified", textX, 36);

  // Thin gold rule below tagline
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.2);
  doc.line(textX, 39, textX + 110, 39);

  // ── Report type badge (top-right) ────────────────────────────────────────
  doc.setFillColor(...badgeColor);
  doc.roundedRect(pageW - 52, 12, 40, 12, 3, 3, "F");
  doc.setTextColor(...DARK);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.text(badgeText, pageW - 32, 20, { align: "center" });

  // ── Report title block ───────────────────────────────────────────────────
  let y = 62;
  doc.setTextColor(...TEAL);
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, y);
  y += 7;
  doc.setTextColor(...LIGHT);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle, 14, y);
  y += 3;
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.25);
  doc.line(14, y, pageW - 14, y);

  return y + 10;
}

// ── Page footer — Kojie AI branding ──────────────────────────────────────────
function docFooter(doc: jsPDF, hash: string) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const footerY = pageH - 22;

  // Hash bar
  doc.setFillColor(0, 40, 35);
  doc.roundedRect(14, footerY - 14, pageW - 28, 16, 3, 3, "F");
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.25);
  doc.roundedRect(14, footerY - 14, pageW - 28, 16, 3, 3, "S");
  doc.setTextColor(...TEAL);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  doc.text("SOVEREIGN 144 HASH", 18, footerY - 7);
  doc.setTextColor(...WHITE);
  doc.setFont("courier", "normal");
  doc.text(hash, 62, footerY - 7);

  // Footer rule
  doc.setDrawColor(...MID);
  doc.setLineWidth(0.3);
  doc.line(14, footerY + 3, pageW - 14, footerY + 3);

  // Footer text — Kojie AI branding
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const ts = new Date().toLocaleString("en-AU", { dateStyle: "long", timeStyle: "short" });
  doc.text(`Kojie AI · Powered by Guardian Posse  |  ${ts}`, 14, footerY + 9);
  doc.setTextColor(...GOLD);
  doc.setFont("helvetica", "bold");
  doc.text("KOJIE AI", pageW - 14, footerY + 9, { align: "right" });
}

function statBox(doc: jsPDF, x: number, y: number, w: number, label: string, value: string, color: [number, number, number] = TEAL) {
  doc.setFillColor(...CARD);
  doc.roundedRect(x, y, w, 22, 3, 3, "F");
  doc.setDrawColor(...color);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, y, w, 22, 3, 3, "S");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text(label.toUpperCase(), x + w / 2, y + 7, { align: "center" });
  doc.setTextColor(...color);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(value, x + w / 2, y + 17, { align: "center" });
}

function sectionHeading(doc: jsPDF, text: string, y: number) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(25, 38, 70);
  doc.rect(14, y, pageW - 28, 8, "F");
  doc.setTextColor(...CYAN);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text(text, 18, y + 5.5);
  return y + 12;
}

// ─────────────────────────────────────────────────────────────────────────────
// WEEKLY PROGRESS REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportWeeklyPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const since = new Date(data.periodStart).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const until = new Date(data.periodEnd).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

  let y = docHeader(
    doc,
    "WEEKLY PROGRESS REPORT",
    `Smith-East Lab · KUMC · Collins Federal Services  |  Period: ${since} — ${until}`,
    "7-DAY",
    TEAL
  );

  // Facility info strip
  doc.setFillColor(15, 25, 45);
  doc.roundedRect(14, y - 4, pageW - 28, 10, 2, 2, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Facility: Smith-East Lab (SEL)  |  3901 Rainbow Blvd, Kansas City, KS 66160  |  32,600 sqft · 4 Levels · 1 Building  |  Isotopes: C-14 & H-3", 18, y + 2);
  y += 12;

  // MARSSIM survey stats
  const m = data.marssim ?? {};
  const bw4 = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw4, "Survey Units Scanned", `${m.surveyUnitsScanned ?? 0}/${m.totalSurveyUnits ?? 10}`, TEAL);
  statBox(doc, 14 + bw4 + 3, y, bw4, "Scan Coverage", `${m.scanCoverage ?? 0}%`, CYAN);
  statBox(doc, 14 + (bw4 + 3) * 2, y, bw4, "LSC Samples Collected", String(m.lscSamplesCollected ?? 0), GOLD);
  statBox(doc, 14 + (bw4 + 3) * 3, y, bw4, "DCGL Exceedances", String(m.dcglExceedances ?? 0), (m.dcglExceedances ?? 0) > 0 ? ORANGE : TEAL);
  y += 30;

  // DCGL reference quick table
  y = sectionHeading(doc, "ISOTOPE DCGL REFERENCE  (THIS WEEK)", y);
  const isotopes = m.isotopes ?? [
    { name: "C-14", dcglW: 5000, unit: "dpm/100cm²", method: "Gas proportional / LSC", scannable: true },
    { name: "H-3", dcglW: 15000, unit: "dpm/100cm²", method: "LSC ONLY — not scannable", scannable: false },
  ];
  const isoColX = [14, 45, 85, 130, 168];
  doc.setFillColor(30, 45, 75);
  doc.rect(14, y, pageW - 28, 7, "F");
  doc.setTextColor(...TEAL);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  ["Isotope", "DCGL_W", "Unit", "Method", "Scannable"].forEach((h, i) => doc.text(h, isoColX[i] + 1, y + 5));
  y += 7;
  isotopes.forEach((iso: any, ri: number) => {
    doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 30, ri % 2 === 0 ? 40 : 55);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...WHITE);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "normal");
    doc.text(iso.name, isoColX[0] + 1, y + 5);
    doc.setTextColor(...TEAL);
    doc.text(iso.dcglW.toLocaleString(), isoColX[1] + 1, y + 5);
    doc.setTextColor(...WHITE);
    doc.text(iso.unit, isoColX[2] + 1, y + 5);
    doc.text(iso.method, isoColX[3] + 1, y + 5);
    doc.setTextColor(iso.scannable ? TEAL[0] : ORANGE[0], iso.scannable ? TEAL[1] : ORANGE[1], iso.scannable ? TEAL[2] : ORANGE[2]);
    doc.text(iso.scannable ? "YES" : "NO — LSC ONLY", isoColX[4] + 1, y + 5);
    y += 7;
  });
  y += 6;

  // Areas cleared vs pending
  y = sectionHeading(doc, "CLEARANCE STATUS THIS WEEK", y);
  const halfW = (pageW - 28 - 4) / 2;
  doc.setFillColor(0, 40, 30);
  doc.roundedRect(14, y, halfW, 18, 3, 3, "F");
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, halfW, 18, 3, 3, "S");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Areas Cleared This Week", 14 + halfW / 2, y + 6, { align: "center" });
  doc.setTextColor(...TEAL);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(String(m.areasCleared ?? 0), 14 + halfW / 2, y + 14, { align: "center" });

  doc.setFillColor(40, 20, 5);
  doc.roundedRect(14 + halfW + 4, y, halfW, 18, 3, 3, "F");
  doc.setDrawColor(...ORANGE);
  doc.roundedRect(14 + halfW + 4, y, halfW, 18, 3, 3, "S");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Areas Pending Survey", 14 + halfW + 4 + halfW / 2, y + 6, { align: "center" });
  doc.setTextColor(...ORANGE);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(String(m.areasPending ?? 0), 14 + halfW + 4 + halfW / 2, y + 14, { align: "center" });
  y += 26;

  // Photo summary
  const bw = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw, "Photos Uploaded", String(data.photos?.uploaded ?? 0), GOLD);
  statBox(doc, 14 + bw + 3, y, bw, "AI Analysed", String(data.photos?.analysed ?? 0), CYAN);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Measurements Total", String(data.measurements?.total ?? 0), TEAL);
  statBox(doc, 14 + (bw + 3) * 3, y, bw, "BOQ Completion", `${data.boq?.avgCompletion ?? 0}%`, GOLD);
  y += 30;

  // Measurements by category (if any)
  if (Object.keys(data.measurements?.byCategory ?? {}).length > 0) {
    y = sectionHeading(doc, "MEASUREMENTS BY CATEGORY (THIS WEEK)", y);
    const headers = ["Category", "Count", "Avg Confidence"];
    const colX = [14, 104, 150];
    doc.setFillColor(30, 45, 75);
    doc.rect(14, y, pageW - 28, 8, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "bold");
    headers.forEach((h, i) => doc.text(h, colX[i] + 2, y + 5.5));
    y += 8;
    let rowIdx = 0;
    for (const [cat, vals] of Object.entries(data.measurements.byCategory) as any) {
      if (rowIdx % 2 === 0) { doc.setFillColor(15, 22, 40); doc.rect(14, y, pageW - 28, 8, "F"); }
      doc.setTextColor(...WHITE);
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.text(cat, colX[0] + 2, y + 5.5);
      doc.text(String(vals.count), colX[1] + 2, y + 5.5);
      doc.setTextColor(vals.avgConfidence >= 80 ? TEAL[0] : vals.avgConfidence >= 60 ? GOLD[0] : RED[0],
        vals.avgConfidence >= 80 ? TEAL[1] : vals.avgConfidence >= 60 ? GOLD[1] : RED[1],
        vals.avgConfidence >= 80 ? TEAL[2] : vals.avgConfidence >= 60 ? GOLD[2] : RED[2]);
      doc.text(`${Math.round(vals.avgConfidence)}%`, colX[2] + 2, y + 5.5);
      y += 8; rowIdx++;
      if (y > 235) break;
    }
    y += 4;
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
  const since = new Date(data.periodStart).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const until = new Date(data.periodEnd).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

  let y = docHeader(
    doc,
    "MONTHLY QS REPORT",
    `Smith-East Lab · KUMC · Collins Federal Services  |  Period: ${since} — ${until}`,
    "30-DAY",
    GOLD
  );

  // Facility strip
  doc.setFillColor(20, 25, 15);
  doc.roundedRect(14, y - 4, pageW - 28, 10, 2, 2, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const regs = (data.regulatory ?? ["NUREG-1575", "NUREG-1757 Vol.2", "KDHE K.A.R. 28-35", "10 CFR Part 20"]).join("  ·  ");
  doc.text(`Regulatory: ${regs}  |  Contract Value: $${(data.contractValue ?? 326000).toLocaleString()}  |  Remaining: $${(data.contractRemaining ?? 326000).toLocaleString()}`, 18, y + 2);
  y += 12;

  const s = data.summary;
  const bw = (pageW - 28 - 12) / 5;

  statBox(doc, 14, y, bw, "Projects", String(s.projects), TEAL);
  statBox(doc, 14 + (bw + 3) * 1, y, bw, "Measurements", String(s.totalMeasurements), CYAN);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "Photos", String(s.totalPhotos), GOLD);
  statBox(doc, 14 + (bw + 3) * 3, y, bw, "Claims", String(s.progressClaims), TEAL);
  statBox(doc, 14 + (bw + 3) * 4, y, bw, "Claim Value", `$${(s.totalClaimValue / 1000).toFixed(0)}k`, GOLD);
  y += 30;

  // Per-project breakdown
  y = sectionHeading(doc, "PER-PROJECT BREAKDOWN", y);

  const cols = ["Project", "Client", "Measurements", "Completion", "Claims", "Claim Value"];
  const cx = [14, 52, 102, 126, 152, 168];

  doc.setFillColor(30, 45, 75);
  doc.rect(14, y, pageW - 28, 8, "F");
  doc.setTextColor(...TEAL);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  cols.forEach((c, i) => doc.text(c, cx[i] + 1, y + 5.5));
  y += 8;

  (data.perProject ?? []).forEach((p: any, idx: number) => {
    if (idx % 2 === 0) {
      doc.setFillColor(15, 22, 40);
      doc.rect(14, y, pageW - 28, 8, "F");
    }
    doc.setTextColor(...WHITE);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    const name = p.name.length > 22 ? p.name.substring(0, 22) + "…" : p.name;
    const client = (p.clientName ?? "—").length > 18 ? (p.clientName ?? "—").substring(0, 18) + "…" : (p.clientName ?? "—");
    doc.text(name, cx[0] + 1, y + 5.5);
    doc.text(client, cx[1] + 1, y + 5.5);
    doc.text(String(p.measurements), cx[2] + 1, y + 5.5);
    doc.setTextColor(...TEAL);
    doc.text(`${p.avgCompletion}%`, cx[3] + 1, y + 5.5);
    doc.setTextColor(...WHITE);
    doc.text(String(p.claims), cx[4] + 1, y + 5.5);
    doc.setTextColor(...GOLD);
    doc.text(`$${(p.totalClaimValue).toLocaleString("en-AU", { maximumFractionDigits: 0 })}`, cx[5] + 1, y + 5.5);
    y += 8;
    if (y > 235) return;
  });

  if (!data.perProject?.length) {
    doc.setFillColor(...CARD);
    doc.roundedRect(14, y, pageW - 28, 14, 3, 3, "F");
    doc.setTextColor(...LIGHT);
    doc.setFontSize(8);
    doc.text("No project data for this period.", 14 + (pageW - 28) / 2, y + 9, { align: "center" });
    y += 20;
  } else {
    y += 4;
  }

  // Payment tranche summary
  if (data.paymentTranches?.length && y < 185) {
    y = sectionHeading(doc, "PAYMENT TRANCHE LEDGER", y);
    const trCx2 = [14, 24, 100, 145, 163, 178];
    doc.setFillColor(30, 45, 25);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...GOLD);
    doc.setFontSize(5.5);
    doc.setFont("helvetica", "bold");
    ["#", "Milestone", "Value", "% of Contract", "Tranche %", "Status"].forEach((h, i) => doc.text(h, trCx2[i] + 1, y + 5));
    y += 7;
    data.paymentTranches.forEach((tr: any, ri: number) => {
      if (y > 225) return;
      doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 28, ri % 2 === 0 ? 10 : 15);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...LIGHT);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text(String(tr.tranche ?? ri + 1), trCx2[0] + 1, y + 5);
      doc.text((tr.milestone ?? "—").substring(0, 42), trCx2[1] + 1, y + 5);
      doc.setTextColor(...GOLD);
      doc.text(`$${(tr.value ?? 0).toLocaleString()}`, trCx2[2] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text(`${tr.pct ?? 0}%`, trCx2[3] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text(`${tr.pct ?? 0}%`, trCx2[4] + 1, y + 5);
      doc.setTextColor(...CYAN);
      doc.text("Pending", trCx2[5] + 1, y + 5);
      y += 7;
    });
    y += 6;
  }

  // MARSSIM phase summary
  if (data.marssim?.phases?.length && y < 190) {
    y = sectionHeading(doc, "MARSSIM PHASE SCHEDULE", y);
    const phCx = [14, 22, 90, 130];
    doc.setFillColor(30, 45, 75);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    ["Ph", "Description", "Weeks", "Status"].forEach((h, i) => doc.text(h, phCx[i] + 1, y + 5));
    y += 7;
    data.marssim.phases.forEach((ph: any, ri: number) => {
      if (y > 228) return;
      doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 30, ri % 2 === 0 ? 40 : 55);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...LIGHT);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text(String(ph.id ?? ri + 1), phCx[0] + 1, y + 5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...WHITE);
      doc.text((ph.name ?? "").substring(0, 48), phCx[1] + 1, y + 5);
      doc.setTextColor(...GOLD);
      doc.text(`Wk ${ph.weeks ?? "—"}`, phCx[2] + 1, y + 5);
      doc.setTextColor(...CYAN);
      doc.text("Scheduled", phCx[3] + 1, y + 5);
      y += 7;
    });
    y += 5;
  }

  // Verification rate
  y = sectionHeading(doc, "VERIFICATION SUMMARY", y < 220 ? y : 220);
  const verRate = s.totalMeasurements > 0 ? Math.round((s.verifiedMeasurements / s.totalMeasurements) * 100) : 0;
  const anaRate = s.totalPhotos > 0 ? Math.round((s.analysedPhotos / s.totalPhotos) * 100) : 0;

  doc.setFillColor(...CARD);
  doc.roundedRect(14, y, (pageW - 28 - 4) / 2, 22, 3, 3, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(7);
  doc.text("Measurement Verification Rate", 14 + (pageW - 28 - 4) / 4, y + 7, { align: "center" });
  const bw2 = (pageW - 28 - 4) / 2 - 10;
  doc.setFillColor(...MID);
  doc.roundedRect(19, y + 12, bw2, 5, 2, 2, "F");
  doc.setFillColor(...TEAL);
  doc.roundedRect(19, y + 12, (verRate / 100) * bw2, 5, 2, 2, "F");
  doc.setTextColor(...TEAL);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`${verRate}%`, 19 + bw2 + 4, y + 16.5);

  const x2 = 14 + (pageW - 28 - 4) / 2 + 4;
  doc.setFillColor(...CARD);
  doc.roundedRect(x2, y, (pageW - 28 - 4) / 2, 22, 3, 3, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("Photo Analysis Rate", x2 + (pageW - 28 - 4) / 4, y + 7, { align: "center" });
  doc.setFillColor(...MID);
  doc.roundedRect(x2 + 5, y + 12, bw2, 5, 2, 2, "F");
  doc.setFillColor(...GOLD);
  doc.roundedRect(x2 + 5, y + 12, (anaRate / 100) * bw2, 5, 2, 2, "F");
  doc.setTextColor(...GOLD);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`${anaRate}%`, x2 + 5 + bw2 + 4, y + 16.5);

  docFooter(doc, data.sovereignHash);
  doc.save(`Monthly_QS_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportMonthlyCSV(data: any) {
  const rows = [
    ["Project", "Client", "Measurements", "Verified", "Flagged", "BOQ Items", "Avg Completion %", "Claims", "Claim Value AUD"],
    ...(data.perProject ?? []).map((p: any) => [
      p.name, p.clientName ?? "", p.measurements, p.verified, p.flagged,
      p.boqItems, p.avgCompletion, p.claims, p.totalClaimValue,
    ]),
  ];
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  download(csv, `Monthly_QS_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
}

// ─────────────────────────────────────────────────────────────────────────────
// DEFICIENCY REPORT
// ─────────────────────────────────────────────────────────────────────────────
export function exportDeficiencyPDF(data: any) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  let y = docHeader(
    doc,
    "DCGL DEFICIENCY & EXCEEDANCE REPORT",
    `Smith-East Lab · KUMC · MARSSIM Survey  |  Isotopes: C-14 & H-3  |  KDHE K.A.R. 28-35`,
    "ALERT",
    ORANGE
  );

  // Facility strip
  doc.setFillColor(40, 15, 5);
  doc.roundedRect(14, y - 4, pageW - 28, 10, 2, 2, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text("Regulatory: NUREG-1575 (MARSSIM) · NUREG-1757 Vol.2 · KDHE K.A.R. 28-35 · 10 CFR Part 20  |  KDHE 24-hour notification rule applies to confirmed DCGL exceedances", 18, y + 2);
  y += 12;

  // Severity stat boxes
  const bw = (pageW - 28 - 6) / 3;
  statBox(doc, 14, y, bw, "CRITICAL  (<50% conf)", String(data.severityBreakdown?.critical ?? 0), RED);
  statBox(doc, 14 + bw + 3, y, bw, "HIGH  (50–70% conf)", String(data.severityBreakdown?.high ?? 0), ORANGE);
  statBox(doc, 14 + (bw + 3) * 2, y, bw, "MODERATE  (≥70% conf)", String(data.severityBreakdown?.moderate ?? 0), GOLD);
  y += 30;

  // DCGL threshold reference
  y = sectionHeading(doc, "DCGL THRESHOLD REFERENCE", y);
  const thresholds = data.dcglThresholds ?? [
    { name: "C-14", dcglW: 5000, unit: "dpm/100cm²", method: "Gas proportional / LSC", scannable: true },
    { name: "H-3", dcglW: 15000, unit: "dpm/100cm²", method: "LSC ONLY — not scannable", scannable: false },
  ];
  const thColX = [14, 45, 85, 128, 170];
  doc.setFillColor(50, 20, 10);
  doc.rect(14, y, pageW - 28, 7, "F");
  doc.setTextColor(...ORANGE);
  doc.setFontSize(6);
  doc.setFont("helvetica", "bold");
  ["Isotope", "DCGL_W", "Unit", "Detection Method", "Scan"].forEach((h, i) => doc.text(h, thColX[i] + 1, y + 5));
  y += 7;
  thresholds.forEach((iso: any, ri: number) => {
    doc.setFillColor(ri % 2 === 0 ? 28 : 22, ri % 2 === 0 ? 12 : 10, ri % 2 === 0 ? 5 : 3);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...WHITE);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "normal");
    doc.text(iso.name, thColX[0] + 1, y + 5);
    doc.setTextColor(...ORANGE);
    doc.text(iso.dcglW?.toLocaleString() ?? "—", thColX[1] + 1, y + 5);
    doc.setTextColor(...WHITE);
    doc.text(iso.unit ?? "dpm/100cm²", thColX[2] + 1, y + 5);
    doc.text(iso.method ?? "—", thColX[3] + 1, y + 5);
    doc.setTextColor(iso.scannable ? TEAL[0] : RED[0], iso.scannable ? TEAL[1] : RED[1], iso.scannable ? TEAL[2] : RED[2]);
    doc.text(iso.scannable ? "YES" : "NO", thColX[4] + 1, y + 5);
    y += 7;
  });
  y += 5;

  // Alert banner
  if ((data.totalFlagged ?? 0) > 0) {
    doc.setFillColor(60, 20, 5);
    doc.roundedRect(14, y, pageW - 28, 14, 3, 3, "F");
    doc.setDrawColor(...ORANGE);
    doc.setLineWidth(0.4);
    doc.roundedRect(14, y, pageW - 28, 14, 3, 3, "S");
    doc.setTextColor(...ORANGE);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text(`WARNING: ${data.totalFlagged} DCGL exceedance(s) across ${data.affectedProjects} project(s). KDHE notification may be required within 24 hours.`, 20, y + 9);
    y += 20;
  } else {
    doc.setFillColor(0, 40, 30);
    doc.roundedRect(14, y, pageW - 28, 14, 3, 3, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("✓ No DCGL exceedances detected. All survey measurements within regulatory thresholds.", 20, y + 9);
    y += 20;
  }

  // DCGL exceedance table
  y = sectionHeading(doc, "DCGL EXCEEDANCE LOG", y);

  if (!data.dcglFlags?.length) {
    doc.setFillColor(...CARD);
    doc.roundedRect(14, y, pageW - 28, 16, 3, 3, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("✓ No exceedances in current dataset. Survey proceeding within DCGL thresholds.", 14 + (pageW - 28) / 2, y + 10, { align: "center" });
    y += 24;
  } else {
    const cols = ["Survey Unit", "Class", "Isotope", "Measured", "DCGL_W", "Factor", "Location", "Action"];
    const cx = [14, 36, 55, 70, 88, 105, 122, 158];
    doc.setFillColor(50, 20, 10);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...ORANGE);
    doc.setFontSize(5.5);
    doc.setFont("helvetica", "bold");
    cols.forEach((c, i) => doc.text(c, cx[i] + 1, y + 5));
    y += 7;

    for (const item of (data.dcglFlags ?? []).slice(0, 18)) {
      doc.setFillColor(28, 12, 5);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...WHITE);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text((item.surveyUnit ?? "—").substring(0, 12), cx[0] + 1, y + 5);
      doc.text((item.surveyClass ?? "—").substring(0, 8), cx[1] + 1, y + 5);
      doc.setTextColor(item.isotope === "H-3" ? GOLD[0] : CYAN[0], item.isotope === "H-3" ? GOLD[1] : CYAN[1], item.isotope === "H-3" ? GOLD[2] : CYAN[2]);
      doc.text(item.isotope ?? "—", cx[2] + 1, y + 5);
      doc.setTextColor(...WHITE);
      doc.text(String(item.measuredDpm ?? item.measuredValue ?? "—"), cx[3] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text(String(item.dcglW ?? "—"), cx[4] + 1, y + 5);
      doc.setTextColor(...RED);
      doc.text(`${item.exceedanceFactor}x`, cx[5] + 1, y + 5);
      doc.setTextColor(...WHITE);
      doc.text((item.location ?? "—").substring(0, 18), cx[6] + 1, y + 5);
      doc.setTextColor(...ORANGE);
      doc.text((item.actionRequired ?? "—").substring(0, 22), cx[7] + 1, y + 5);
      y += 7;
      if (y > 228) break;
    }
    if ((data.dcglFlags ?? []).length > 18) {
      doc.setTextColor(...LIGHT);
      doc.setFontSize(6.5);
      doc.text(`… and ${(data.dcglFlags ?? []).length - 18} more. Export raw data for full dataset.`, 14, y + 5);
      y += 10;
    }
    y += 4;
  }

  // Agent findings
  if (data.agentFindings?.length) {
    y = sectionHeading(doc, "4-AGENT COMPLIANCE ASSESSMENT", y);
    const agentColors: Record<string, [number, number, number]> = {
      SecuritySentinel: ORANGE, AiOracle: CYAN, DataWizard: TEAL, ComplianceChief: [160, 100, 255],
    };
    for (const af of data.agentFindings) {
      if (y > 230) break;
      doc.setFillColor(...CARD);
      doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "F");
      const col = agentColors[af.agent] ?? TEAL;
      doc.setDrawColor(...col);
      doc.setLineWidth(0.25);
      doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "S");
      doc.setTextColor(...col);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text(af.agent, 18, y + 5.5);
      doc.setTextColor(...LIGHT);
      doc.setFont("helvetica", "normal");
      const wrapped = doc.splitTextToSize(af.finding, pageW - 48);
      doc.text(wrapped[0] ?? "", 18, y + 11);
      y += 17;
    }
  }

  docFooter(doc, data.sovereignHash);
  doc.save(`DCGL_Deficiency_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ─────────────────────────────────────────────────────────────────────────────
// RAW DATA EXPORT (CSV + JSON)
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
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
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
    "MARSSIM SURVEY STATUS REPORT",
    `${data.facility ?? "Smith-East Lab"}  ·  ${data.client ?? "KUMC"}  ·  ${data.consultant ?? "Collins Federal Services"}`,
    "NUCLEAR",
    ORANGE
  );

  // Facility info strip
  doc.setFillColor(15, 25, 45);
  doc.roundedRect(14, y - 4, pageW - 28, 10, 2, 2, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const bs = data.buildingStats ?? { totalSqft: 32600, levels: 4, buildings: 1 };
  doc.text(`${data.address ?? "3901 Rainbow Blvd, Kansas City, KS 66160"}  |  ${bs.totalSqft?.toLocaleString()} sqft · ${bs.levels} Levels · ${bs.buildings} Building  |  Contract: $${(data.contractValue ?? 326000).toLocaleString()}`, 18, y + 2);
  y += 12;

  // Survey unit summary stat boxes
  const su = data.surveyUnitSummary ?? {};
  const bw4 = (pageW - 28 - 9) / 4;
  statBox(doc, 14, y, bw4, "Units Cleared", String(su.cleared ?? 0), TEAL);
  statBox(doc, 14 + bw4 + 3, y, bw4, "In Progress", String(su.inProgress ?? 0), CYAN);
  statBox(doc, 14 + (bw4 + 3) * 2, y, bw4, "Exceedances", String(su.exceedances ?? 0), (su.exceedances ?? 0) > 0 ? RED : TEAL);
  statBox(doc, 14 + (bw4 + 3) * 3, y, bw4, "Overall Completion", `${su.overallCompletion ?? 0}%`, GOLD);
  y += 30;

  // Survey units table
  y = sectionHeading(doc, "SURVEY UNIT STATUS — BY CLASS", y);
  const suCols = ["Survey Unit", "Class", "Status", "Location", "Measurements", "Verified", "Completion %"];
  const suCx = [14, 38, 60, 82, 132, 152, 167];
  doc.setFillColor(30, 45, 75);
  doc.rect(14, y, pageW - 28, 7, "F");
  doc.setTextColor(...TEAL);
  doc.setFontSize(5.5);
  doc.setFont("helvetica", "bold");
  suCols.forEach((c, i) => doc.text(c, suCx[i] + 1, y + 5));
  y += 7;

  const statusColor = (s: string): [number, number, number] => {
    if (s === "Cleared") return TEAL;
    if (s === "Exceedance") return RED;
    if (s === "In Progress") return GOLD;
    return LIGHT;
  };

  (data.surveyUnits ?? []).slice(0, 20).forEach((u: any, ri: number) => {
    doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 30, ri % 2 === 0 ? 40 : 55);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...WHITE);
    doc.setFontSize(5.5);
    doc.setFont("helvetica", "normal");
    doc.text((u.unit ?? "—").substring(0, 14), suCx[0] + 1, y + 5);
    doc.text((u.class ?? "—").substring(0, 10), suCx[1] + 1, y + 5);
    const sc = statusColor(u.status ?? "Pending");
    doc.setTextColor(...sc);
    doc.text((u.status ?? "Pending").substring(0, 12), suCx[2] + 1, y + 5);
    doc.setTextColor(...WHITE);
    doc.text((u.location ?? "—").substring(0, 26), suCx[3] + 1, y + 5);
    doc.text(String(u.measurementsTaken ?? 0), suCx[4] + 1, y + 5);
    doc.setTextColor(...TEAL);
    doc.text(String(u.verified ?? 0), suCx[5] + 1, y + 5);
    doc.setTextColor(...GOLD);
    doc.text(`${u.completionPct ?? 0}%`, suCx[6] + 1, y + 5);
    y += 7;
    if (y > 215) return;
  });
  y += 6;

  // MARSSIM phase progress
  if (y < 190) {
    y = sectionHeading(doc, "MARSSIM 7-PHASE DECOMMISSIONING SCHEDULE", y);
    const phases = data.phases ?? [];
    const phaseCx = [14, 100, 145, 160];
    doc.setFillColor(30, 45, 75);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    ["Phase", "Description", "Weeks", "Status"].forEach((h, i) => doc.text(h, phaseCx[i] + 1, y + 5));
    y += 7;
    phases.slice(0, 7).forEach((ph: any, ri: number) => {
      if (y > 228) return;
      doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 30, ri % 2 === 0 ? 40 : 55);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...LIGHT);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.text(`Phase ${ph.id ?? ri + 1}`, phaseCx[0] + 1, y + 5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...WHITE);
      doc.text((ph.name ?? "").substring(0, 48), phaseCx[1] + 1, y + 5);
      doc.setTextColor(...GOLD);
      doc.text(`Wk ${ph.weeks ?? "—"}`, phaseCx[2] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text("Scheduled", phaseCx[3] + 1, y + 5);
      y += 7;
    });
    y += 5;
  }

  // Payment tranches
  if (y < 200) {
    y = sectionHeading(doc, "PAYMENT TRANCHE STATUS", y);
    const tranches = data.paymentTranches ?? [];
    const trCx = [14, 24, 90, 140, 165];
    doc.setFillColor(30, 45, 75);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...GOLD);
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    ["#", "Milestone", "Value", "%", "Status"].forEach((h, i) => doc.text(h, trCx[i] + 1, y + 5));
    y += 7;
    tranches.forEach((tr: any, ri: number) => {
      if (y > 228) return;
      doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 28, ri % 2 === 0 ? 35 : 42);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...LIGHT);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text(String(tr.tranche ?? ri + 1), trCx[0] + 1, y + 5);
      doc.text((tr.milestone ?? "—").substring(0, 38), trCx[1] + 1, y + 5);
      doc.setTextColor(...GOLD);
      doc.text(`$${(tr.value ?? 0).toLocaleString()}`, trCx[2] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text(`${tr.pct ?? 0}%`, trCx[3] + 1, y + 5);
      doc.setTextColor(...CYAN);
      doc.text("Pending", trCx[4] + 1, y + 5);
      y += 7;
    });
    y += 5;
  }

  // Isotope parameters
  if (y < 205) {
    y = sectionHeading(doc, "ISOTOPE PARAMETERS", y);
    const isotopes = data.isotopes ?? [];
    const iColX = [14, 35, 68, 110, 155, 175];
    doc.setFillColor(30, 45, 75);
    doc.rect(14, y, pageW - 28, 7, "F");
    doc.setTextColor(...TEAL);
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    ["Isotope", "DCGL_W", "Unit", "Method", "Scannable", "Notes"].forEach((h, i) => doc.text(h, iColX[i] + 1, y + 5));
    y += 7;
    isotopes.forEach((iso: any, ri: number) => {
      doc.setFillColor(ri % 2 === 0 ? 15 : 20, ri % 2 === 0 ? 22 : 30, ri % 2 === 0 ? 40 : 55);
      doc.rect(14, y, pageW - 28, 7, "F");
      doc.setTextColor(...WHITE);
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "normal");
      doc.text(iso.name ?? "—", iColX[0] + 1, y + 5);
      doc.setTextColor(...TEAL);
      doc.text((iso.dcglW ?? 0).toLocaleString(), iColX[1] + 1, y + 5);
      doc.setTextColor(...WHITE);
      doc.text(iso.unit ?? "dpm/100cm²", iColX[2] + 1, y + 5);
      doc.text((iso.method ?? "").substring(0, 22), iColX[3] + 1, y + 5);
      doc.setTextColor(iso.scannable ? TEAL[0] : ORANGE[0], iso.scannable ? TEAL[1] : ORANGE[1], iso.scannable ? TEAL[2] : ORANGE[2]);
      doc.text(iso.scannable ? "YES" : "LSC ONLY", iColX[4] + 1, y + 5);
      doc.setTextColor(...LIGHT);
      doc.text(iso.scannable ? "Direct scan applicable" : "Smear sample required", iColX[5] + 1, y + 5);
      y += 7;
    });
    y += 5;
  }

  // 4-agent assessment
  if (y < 210 && data.agentAssessment?.length) {
    y = sectionHeading(doc, "4-AGENT CONSENSUS ASSESSMENT", y);
    const agentColors: Record<string, [number, number, number]> = {
      SecuritySentinel: ORANGE, AiOracle: CYAN, DataWizard: TEAL, ComplianceChief: [160, 100, 255],
    };
    for (const aa of data.agentAssessment) {
      if (y > 225) break;
      doc.setFillColor(...CARD);
      doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "F");
      const col = agentColors[aa.agent] ?? TEAL;
      doc.setDrawColor(...col);
      doc.setLineWidth(0.25);
      doc.roundedRect(14, y, pageW - 28, 14, 2, 2, "S");
      doc.setTextColor(...col);
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.text(`${aa.agent}  [${aa.confidence ?? 90}% conf]`, 18, y + 5.5);
      doc.setTextColor(...LIGHT);
      doc.setFont("helvetica", "normal");
      const wrapped = doc.splitTextToSize(aa.finding ?? "", pageW - 50);
      doc.text(wrapped[0] ?? "", 18, y + 11);
      y += 17;
    }
  }

  // Regulatory references
  y = sectionHeading(doc, "REGULATORY FRAMEWORK", y < 225 ? y : 225);
  const regs = data.regulatory ?? ["NUREG-1575 (MARSSIM)", "NUREG-1757 Vol.2", "KDHE K.A.R. 28-35", "10 CFR Part 20"];
  doc.setFillColor(...CARD);
  doc.roundedRect(14, y, pageW - 28, 10, 2, 2, "F");
  doc.setTextColor(...LIGHT);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.text(regs.join("  ·  "), 18, y + 6.5);
  y += 14;

  docFooter(doc, data.sovereignHash);
  doc.save(`MARSSIM_Survey_Status_${new Date().toISOString().slice(0, 10)}.pdf`);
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
