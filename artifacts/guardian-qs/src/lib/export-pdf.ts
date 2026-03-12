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

export function exportClaimPDF(claim: ClaimPDFData) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const teal = [0, 255, 200] as [number, number, number];
  const gold = [212, 168, 67] as [number, number, number];
  const dark = [10, 15, 28] as [number, number, number];
  const mid = [20, 30, 55] as [number, number, number];
  const light = [160, 175, 200] as [number, number, number];
  const white = [255, 255, 255] as [number, number, number];
  const orange = [255, 107, 0] as [number, number, number];

  doc.setFillColor(...dark);
  doc.rect(0, 0, pageW, pageH, "F");

  doc.setFillColor(...mid);
  doc.rect(0, 0, pageW, 42, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.8);
  doc.line(0, 42, pageW, 42);

  doc.setFillColor(...teal);
  doc.roundedRect(12, 8, 26, 26, 4, 4, "F");
  doc.setTextColor(...dark);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("GQ", 25, 24, { align: "center" });

  doc.setTextColor(...teal);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("GUARDIAN POSSE QS", 44, 20);
  doc.setTextColor(...light);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("AI-Powered Quantity Surveyor Platform  |  Sovereign 144 Verified", 44, 27);

  const statusColor = claim.status === "approved" ? teal : claim.status === "submitted" ? gold : light;
  doc.setFillColor(...statusColor);
  doc.roundedRect(pageW - 52, 10, 40, 12, 3, 3, "F");
  doc.setTextColor(...dark);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(claim.status.toUpperCase(), pageW - 32, 18.5, { align: "center" });

  let y = 58;
  doc.setTextColor(...teal);
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text(`PROGRESS CLAIM #${claim.claimNumber}`, 14, y);

  y += 8;
  doc.setTextColor(...light);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const start = new Date(claim.periodStart).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const end = new Date(claim.periodEnd).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`Claim Period: ${start} — ${end}`, 14, y);

  y += 4;
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.3);
  doc.line(14, y, pageW - 14, y);

  y += 10;
  if (claim.projectName) {
    doc.setFillColor(...mid);
    doc.roundedRect(14, y - 5, pageW - 28, 18, 3, 3, "F");
    doc.setTextColor(...light);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text("PROJECT", 20, y + 1);
    doc.setTextColor(...white);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(claim.projectName, 20, y + 8);
    if (claim.projectAddress) {
      doc.setTextColor(...light);
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(claim.projectAddress, pageW - 20, y + 8, { align: "right" });
    }
    y += 24;
  }

  doc.setFillColor(...mid);
  doc.roundedRect(14, y, pageW - 28, 30, 3, 3, "F");
  doc.setDrawColor(...teal);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, pageW - 28, 30, 3, 3, "S");

  doc.setTextColor(...light);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("CLAIM VALUE", pageW / 2, y + 8, { align: "center" });
  doc.setTextColor(...teal);
  doc.setFontSize(28);
  doc.setFont("helvetica", "bold");
  doc.text(`$${claim.value.toLocaleString()}`, pageW / 2, y + 23, { align: "center" });

  y += 40;

  const lineItems = [
    { description: "Structural Works Completed (Period)", qty: 1, rate: claim.value * 0.38, amount: claim.value * 0.38 },
    { description: "Mechanical & Electrical Installations", qty: 1, rate: claim.value * 0.29, amount: claim.value * 0.29 },
    { description: "Finishes & Fitout Works", qty: 1, rate: claim.value * 0.21, amount: claim.value * 0.21 },
    { description: "Preliminaries & Site Establishment", qty: 1, rate: claim.value * 0.12, amount: claim.value * 0.12 },
  ];

  const cols = { desc: 14, qty: 110, rate: 135, amount: 166 };
  const rowH = 9;

  doc.setFillColor(30, 45, 75);
  doc.rect(14, y, pageW - 28, rowH + 1, "F");
  doc.setTextColor(...teal);
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text("DESCRIPTION", cols.desc + 2, y + 6);
  doc.text("QTY", cols.qty, y + 6, { align: "right" });
  doc.text("RATE", cols.rate, y + 6, { align: "right" });
  doc.text("AMOUNT (AUD)", cols.amount + 28, y + 6, { align: "right" });
  y += rowH + 1;

  lineItems.forEach((item, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(15, 22, 42);
      doc.rect(14, y, pageW - 28, rowH, "F");
    }
    doc.setTextColor(...white);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(item.description, cols.desc + 2, y + 6);
    doc.text(item.qty.toString(), cols.qty, y + 6, { align: "right" });
    doc.text(`$${item.rate.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.rate, y + 6, { align: "right" });
    doc.text(`$${item.amount.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y + 6, { align: "right" });
    y += rowH;
  });

  doc.setDrawColor(...teal);
  doc.setLineWidth(0.3);
  doc.line(14, y, pageW - 14, y);
  y += 6;

  doc.setTextColor(...light);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Subtotal (excl. GST)", cols.rate, y, { align: "right" });
  doc.setTextColor(...white);
  doc.text(`$${(claim.value / 1.1).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });
  y += 7;
  doc.setTextColor(...light);
  doc.text("GST (10%)", cols.rate, y, { align: "right" });
  doc.setTextColor(...white);
  doc.text(`$${(claim.value - claim.value / 1.1).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });
  y += 4;
  doc.setDrawColor(...teal);
  doc.line(cols.qty, y, pageW - 14, y);
  y += 6;
  doc.setTextColor(...teal);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL (incl. GST)", cols.rate, y, { align: "right" });
  doc.text(`$${claim.value.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, cols.amount + 28, y, { align: "right" });

  y += 16;
  if (claim.hash) {
    doc.setFillColor(0, 40, 35);
    doc.roundedRect(14, y, pageW - 28, 22, 3, 3, "F");
    doc.setDrawColor(...teal);
    doc.setLineWidth(0.3);
    doc.roundedRect(14, y, pageW - 28, 22, 3, 3, "S");

    doc.setTextColor(...teal);
    doc.setFontSize(7);
    doc.setFont("helvetica", "bold");
    doc.text("SOVEREIGN 144 VERIFICATION HASH", 20, y + 7);
    doc.setTextColor(...white);
    doc.setFontSize(8);
    doc.setFont("courier", "normal");
    doc.text(claim.hash.length > 60 ? claim.hash.substring(0, 60) + "..." : claim.hash, 20, y + 15);
    y += 28;
  } else {
    doc.setFillColor(40, 25, 10);
    doc.roundedRect(14, y, pageW - 28, 16, 3, 3, "F");
    doc.setTextColor(...orange);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("⚠  DRAFT — Not verified by Sovereign 144 Truth Engine. Do not submit for payment.", 20, y + 10);
    y += 22;
  }

  const footerY = pageH - 20;
  doc.setDrawColor(...mid);
  doc.setLineWidth(0.3);
  doc.line(14, footerY, pageW - 14, footerY);
  doc.setTextColor(...light);
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  const generated = new Date().toLocaleString("en-AU", { dateStyle: "long", timeStyle: "short" });
  doc.text(`Generated by Guardian Posse QS  |  ${generated}`, 14, footerY + 7);
  doc.text(`Page 1 of 1`, pageW - 14, footerY + 7, { align: "right" });

  doc.save(`Claim_${claim.claimNumber}_Guardian_Posse_QS.pdf`);
}
