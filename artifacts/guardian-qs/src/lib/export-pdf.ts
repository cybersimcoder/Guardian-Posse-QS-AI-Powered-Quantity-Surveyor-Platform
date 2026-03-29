import { jsPDF } from "jspdf";

export interface ClaimPDFData {
  claimNumber: number;
  periodStart: string;
  periodEnd: string;
  value: number;
  status: string;
  hash: string | null;
  projectName?: string;
  projectAddress?: string;
}

// ── Print-ready colour palette (matches export-reports.ts) ───────────────────
const TEAL_P   = [0, 155, 125]   as [number, number, number];
const GOLD_P   = [160, 125, 30]  as [number, number, number];
const ORANGE_P = [200, 80, 0]    as [number, number, number];
const NAVY     = [22, 35, 58]    as [number, number, number];
const SLATE    = [90, 105, 128]  as [number, number, number];
const RULE     = [210, 218, 232] as [number, number, number];
const CARD_BG  = [243, 246, 251] as [number, number, number];
const HDR_ROW  = [232, 237, 246] as [number, number, number];
const ROW_ALT  = [247, 249, 253] as [number, number, number];
const WHITE    = [255, 255, 255] as [number, number, number];

// ── Eagle logo pre-fetched at module load ────────────────────────────────────
let _claimLogoDataUrl = "";
(async () => {
  try {
    const base = (import.meta as any).env?.BASE_URL?.replace(/\/$/, "") ?? "";
    const resp = await fetch(`${base}/eagle-logo.png`);
    if (!resp.ok) return;
    const blob = await resp.blob();
    await new Promise<void>(resolve => {
      const reader = new FileReader();
      reader.onload = () => { _claimLogoDataUrl = reader.result as string; resolve(); };
      reader.readAsDataURL(blob);
    });
  } catch { /* fall back to monogram */ }
})();

export function exportClaimPDF(claim: ClaimPDFData) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // White background throughout
  doc.setFillColor(...WHITE);
  doc.rect(0, 0, pageW, pageH, "F");

  // Accent rule at very top
  doc.setFillColor(...TEAL_P);
  doc.rect(0, 0, pageW, 2.5, "F");

  // Header panel — very light gray
  doc.setFillColor(248, 250, 254);
  doc.rect(0, 2.5, pageW, 44, "F");

  // Left accent column
  doc.setFillColor(...TEAL_P);
  doc.rect(0, 2.5, 4, 44, "F");

  // Divider under header panel
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.4);
  doc.line(0, 46.5, pageW, 46.5);

  // ── Eagle logo ──────────────────────────────────────────────────────────────
  const logoX = 12, logoY = 8, logoSize = 24;
  if (_claimLogoDataUrl) {
    doc.setFillColor(...TEAL_P);
    doc.roundedRect(logoX - 1, logoY - 1, logoSize + 2, logoSize + 2, 3, 3, "F");
    doc.addImage(_claimLogoDataUrl, "PNG", logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(...TEAL_P);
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

  // ── Status badge (top-right) ─────────────────────────────────────────────
  const statusColor =
    claim.status === "approved" ? TEAL_P :
    claim.status === "submitted" ? GOLD_P :
    SLATE;
  doc.setFillColor(...statusColor);
  doc.roundedRect(pageW - 44, 12, 32, 12, 2, 2, "F");
  doc.setTextColor(...WHITE);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.text(claim.status.toUpperCase(), pageW - 28, 20, { align: "center" });

  // ── Document title ──────────────────────────────────────────────────────
  let y = 58;
  doc.setTextColor(...NAVY);
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text(`Progress Claim No. ${claim.claimNumber}`, 14, y);

  y += 6;
  doc.setTextColor(...SLATE);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  const start = new Date(claim.periodStart).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  const end   = new Date(claim.periodEnd).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`Claim Period: ${start} — ${end}`, 14, y);

  y += 3;
  doc.setDrawColor(...TEAL_P);
  doc.setLineWidth(0.4);
  doc.line(14, y, pageW - 14, y);
  y += 8;

  // ── Project info panel ────────────────────────────────────────────────────
  if (claim.projectName) {
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(14, y - 2, pageW - 28, 18, 2, 2, "F");
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.roundedRect(14, y - 2, pageW - 28, 18, 2, 2, "S");
    doc.setFillColor(...TEAL_P);
    doc.rect(14, y - 2, 3, 18, "F");

    doc.setTextColor(...SLATE);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "normal");
    doc.text("PROJECT", 21, y + 3);
    doc.setTextColor(...NAVY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(claim.projectName, 21, y + 10);
    if (claim.projectAddress) {
      doc.setTextColor(...SLATE);
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.text(claim.projectAddress, pageW - 18, y + 10, { align: "right" });
    }
    y += 24;
  }

  // ── Claim value hero panel ────────────────────────────────────────────────
  doc.setFillColor(...CARD_BG);
  doc.roundedRect(14, y, pageW - 28, 30, 2, 2, "F");
  doc.setDrawColor(...TEAL_P);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, pageW - 28, 30, 2, 2, "S");
  doc.setFillColor(...TEAL_P);
  doc.rect(14, y, 3, 30, "F");

  doc.setTextColor(...SLATE);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("CLAIM VALUE", pageW / 2, y + 9, { align: "center" });
  doc.setTextColor(...TEAL_P);
  doc.setFontSize(26);
  doc.setFont("helvetica", "bold");
  doc.text(`$${claim.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, pageW / 2, y + 23, { align: "center" });
  y += 38;

  // ── Line items table ─────────────────────────────────────────────────────
  const lineItems = [
    { description: "Radiological Survey Works — Class 1 Areas (Period)", qty: 1, rate: claim.value * 0.38, amount: claim.value * 0.38 },
    { description: "H-3 LSC Sample Collection & Laboratory Dispatch", qty: 1, rate: claim.value * 0.29, amount: claim.value * 0.29 },
    { description: "MARSSIM Data Reduction & Statistical Analysis", qty: 1, rate: claim.value * 0.21, amount: claim.value * 0.21 },
    { description: "Project Management, Documentation & Reporting", qty: 1, rate: claim.value * 0.12, amount: claim.value * 0.12 },
  ];

  const cols = { desc: 14, qty: 110, rate: 135, amount: 166 };
  const rowH = 9;

  // Table header
  doc.setFillColor(...HDR_ROW);
  doc.rect(14, y, pageW - 28, rowH + 1, "F");
  doc.setFillColor(...TEAL_P);
  doc.rect(14, y, 3, rowH + 1, "F");
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.line(14, y + rowH + 1, 14 + pageW - 28, y + rowH + 1);
  doc.setTextColor(...NAVY);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "bold");
  doc.text("DESCRIPTION", cols.desc + 5, y + 6.5);
  doc.text("QTY", cols.qty, y + 6.5, { align: "right" });
  doc.text("RATE (USD)", cols.rate, y + 6.5, { align: "right" });
  doc.text("AMOUNT (USD)", cols.amount + 28, y + 6.5, { align: "right" });
  y += rowH + 1;

  lineItems.forEach((item, idx) => {
    if (idx % 2 !== 0) {
      doc.setFillColor(...ROW_ALT);
      doc.rect(14, y, pageW - 28, rowH, "F");
    }
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.1);
    doc.line(14, y + rowH, 14 + pageW - 28, y + rowH);

    doc.setTextColor(...NAVY);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.text(item.description, cols.desc + 5, y + 6);
    doc.text(item.qty.toString(), cols.qty, y + 6, { align: "right" });
    doc.setTextColor(...SLATE);
    doc.text(`$${item.rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.rate, y + 6, { align: "right" });
    doc.setTextColor(...NAVY);
    doc.setFont("helvetica", "bold");
    doc.text(`$${item.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y + 6, { align: "right" });
    y += rowH;
  });

  // Totals
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.35);
  doc.line(cols.qty - 5, y + 3, pageW - 14, y + 3);
  y += 8;

  doc.setTextColor(...SLATE);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.text("Subtotal (excl. GST)", cols.rate, y, { align: "right" });
  doc.setTextColor(...NAVY);
  doc.text(`$${(claim.value / 1.1).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });

  y += 7;
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "normal");
  doc.text("GST (10%)", cols.rate, y, { align: "right" });
  doc.setTextColor(...NAVY);
  doc.text(`$${(claim.value - claim.value / 1.1).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });

  y += 4;
  doc.setDrawColor(...TEAL_P);
  doc.setLineWidth(0.4);
  doc.line(cols.qty - 5, y, pageW - 14, y);
  y += 7;

  doc.setTextColor(...TEAL_P);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL DUE (incl. GST)", cols.rate, y, { align: "right" });
  doc.text(`$${claim.value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });

  y += 14;

  // ── Sovereign 144 hash / draft notice ─────────────────────────────────────
  if (claim.hash) {
    doc.setFillColor(...CARD_BG);
    doc.roundedRect(14, y, pageW - 28, 22, 2, 2, "F");
    doc.setDrawColor(...TEAL_P);
    doc.setLineWidth(0.25);
    doc.roundedRect(14, y, pageW - 28, 22, 2, 2, "S");
    doc.setFillColor(...TEAL_P);
    doc.rect(14, y, 3, 22, "F");

    doc.setTextColor(...TEAL_P);
    doc.setFontSize(6.5);
    doc.setFont("helvetica", "bold");
    doc.text("SOVEREIGN 144 VERIFICATION", 20, y + 7);
    doc.setTextColor(...NAVY);
    doc.setFontSize(7.5);
    doc.setFont("courier", "normal");
    doc.text(claim.hash.length > 62 ? claim.hash.substring(0, 62) + "…" : claim.hash, 20, y + 15);
    y += 28;
  } else {
    doc.setFillColor(255, 248, 240);
    doc.roundedRect(14, y, pageW - 28, 16, 2, 2, "F");
    doc.setDrawColor(...ORANGE_P);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, y, pageW - 28, 16, 2, 2, "S");
    doc.setFillColor(...ORANGE_P);
    doc.rect(14, y, 3, 16, "F");
    doc.setTextColor(...ORANGE_P);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.text("DRAFT — Not yet verified by Sovereign 144. Do not submit for payment approval.", 20, y + 10);
    y += 22;
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  const footerY = pageH - 20;
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(14, footerY - 4, pageW - 14, footerY - 4);

  doc.setTextColor(...SLATE);
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const generated = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
  doc.text(`Kojie.works  ·  Guardian Posse, LLC  ·  kojie@kojie.works  |  Generated: ${generated}`, 14, footerY + 2);
  doc.setTextColor(...NAVY);
  doc.setFont("helvetica", "bold");
  doc.text("CONFIDENTIAL", pageW - 14, footerY + 2, { align: "right" });

  doc.save(`Progress_Claim_${claim.claimNumber}_Collins_Federal_Services.pdf`);
}
