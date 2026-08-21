/**
 * gen-meza-13-16-drawings.mjs
 *
 * Generates USPTO-format patent drawings for GP-MEZA-13 through GP-MEZA-16
 * (Nucleus Codec Sovereignty chain).
 *
 * Output: patent-filing/applications/gp-meza-{13..16}-*-drawings.pdf
 *         3 drawing sheets per patent, 12 sheets total.
 *
 * Requirements:
 *   - Black-and-white line art only (37 CFR 1.84)
 *   - ≥9pt text throughout
 *   - Component reference numerals matching §3.1 of each specification
 *   - Title block per sheet: docket, figure label, sheet N of M, applicant
 *
 * Usage:  node scripts/gen-meza-13-16-drawings.mjs
 */

import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "..", "patent-filing", "applications");

/* ─── Layout constants ──────────────────────────────────────────────────────── */
const PW = 612;          // Letter width  (pts)
const PH = 792;          // Letter height (pts)
const ML = 72;           // Left margin
const MR = 72;           // Right margin
const MT = 54;           // Top margin
const MB = 90;           // Bottom margin (title block lives here)
const CW = PW - ML - MR; // Content width
const CH = PH - MT - MB; // Content height
const TITLE_H = 72;      // Height reserved for title block

const FONT_REG  = "Helvetica";
const FONT_BOLD = "Helvetica-Bold";

/* ─── Helper: draw a title block at the bottom of the page ─────────────────── */
function drawTitleBlock(doc, docket, figLabel, sheetN, sheetTotal, applicant) {
  const by = PH - MB;    // top of title block
  const bh = MB - 10;    // block height
  // Outer border
  doc.lineWidth(1).rect(ML, by, CW, bh).stroke();
  // Divider at 60%
  const div = ML + CW * 0.6;
  doc.moveTo(div, by).lineTo(div, by + bh).stroke();
  // Applicant / docket left column
  doc.font(FONT_BOLD).fontSize(9);
  doc.text("APPLICANT", ML + 4, by + 4, { lineBreak: false });
  doc.font(FONT_REG).fontSize(9);
  doc.text(applicant, ML + 4, by + 15, { width: div - ML - 8 });
  doc.font(FONT_BOLD).fontSize(9);
  doc.text("ATTORNEY DOCKET NO.", ML + 4, by + 36, { lineBreak: false });
  doc.font(FONT_REG).fontSize(9);
  doc.text(docket, ML + 4, by + 47, { lineBreak: false });
  // Figure / sheet right column
  doc.font(FONT_BOLD).fontSize(11);
  doc.text(figLabel, div + 4, by + 10, { width: CW - CW * 0.6 - 8, align: "center" });
  doc.font(FONT_REG).fontSize(9);
  doc.text(`SHEET ${sheetN} OF ${sheetTotal}`, div + 4, by + 40,
    { width: CW - CW * 0.6 - 8, align: "center" });
}

/* ─── Helper: box + label ───────────────────────────────────────────────────── */
function box(doc, x, y, w, h, label, refNum, opts = {}) {
  doc.lineWidth(opts.thick ? 1.5 : 0.75);
  doc.rect(x, y, w, h).stroke();
  const fontSize = opts.fontSize || 9;
  doc.font(FONT_BOLD).fontSize(fontSize);
  // Center label
  doc.text(label, x + 2, y + h / 2 - fontSize * 0.7, {
    width: w - 4,
    align: "center",
    lineBreak: true,
  });
  if (refNum) {
    doc.font(FONT_REG).fontSize(8);
    doc.text(refNum, x + w - 14, y + 2, { lineBreak: false });
  }
}

/* ─── Helper: diamond (decision) ───────────────────────────────────────────── */
function diamond(doc, cx, cy, hw, hh, label, refNum) {
  doc.lineWidth(0.75);
  doc.moveTo(cx, cy - hh)
     .lineTo(cx + hw, cy)
     .lineTo(cx, cy + hh)
     .lineTo(cx - hw, cy)
     .closePath()
     .stroke();
  const fontSize = 8;
  doc.font(FONT_BOLD).fontSize(fontSize);
  doc.text(label, cx - hw + 4, cy - fontSize * 0.7, {
    width: hw * 2 - 8,
    align: "center",
  });
  if (refNum) {
    doc.font(FONT_REG).fontSize(8);
    doc.text(refNum, cx + hw - 14, cy - hh + 2, { lineBreak: false });
  }
}

/* ─── Helper: arrow ─────────────────────────────────────────────────────────── */
function arrow(doc, x1, y1, x2, y2, label = "") {
  doc.lineWidth(0.75).moveTo(x1, y1).lineTo(x2, y2).stroke();
  // Arrowhead
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const aLen = 6;
  doc.lineWidth(0.75)
     .moveTo(x2, y2)
     .lineTo(x2 - aLen * Math.cos(angle - 0.4), y2 - aLen * Math.sin(angle - 0.4))
     .stroke();
  doc.moveTo(x2, y2)
     .lineTo(x2 - aLen * Math.cos(angle + 0.4), y2 - aLen * Math.sin(angle + 0.4))
     .stroke();
  if (label) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    doc.font(FONT_REG).fontSize(8).text(label, mx - 30, my - 10, {
      width: 60,
      align: "center",
    });
  }
}

/* ─── Helper: labeled terminal (rounded rect) ──────────────────────────────── */
function terminal(doc, x, y, w, h, label) {
  doc.lineWidth(1.5).roundedRect(x, y, w, h, h / 2).stroke();
  doc.font(FONT_BOLD).fontSize(9);
  doc.text(label, x + 2, y + h / 2 - 6, { width: w - 4, align: "center" });
}

/* ─── Helper: new page setup ───────────────────────────────────────────────── */
function newPage(doc) {
  doc.addPage({ size: "LETTER", margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  doc.lineWidth(1).rect(ML - 8, MT - 8, CW + 16, CH + 8).stroke();  // outer border
}

/* ══════════════════════════════════════════════════════════════════════════════
   GP-MEZA-13 — Nucleus Compression Mode Selection Gate
   ══════════════════════════════════════════════════════════════════════════════ */
function genMEZA13() {
  const docket = "GP-MEZA-13";
  const applicant = "Guardian Posse, LLC";
  const outFile = path.join(OUT_DIR, "gp-meza-13-nucleus-mode-selection-gate-drawings.pdf");
  const doc = new PDFDocument({ autoFirstPage: false });
  doc.pipe(fs.createWriteStream(outFile));

  /* ── FIG. 1 — System Architecture Block Diagram ─── */
  newPage(doc);
  {
    const OY = MT + 10;
    const BW = 160, BH = 30, GAP = 14;

    // Title
    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 1 — NUCLEUS COMPRESSION MODE SELECTION GATE", ML, OY, { width: CW, align: "center" });

    const cx = ML + CW / 2;
    let y = OY + 28;

    // Input
    terminal(doc, cx - 90, y, 180, 24, "Compression Session Request (CSR)");
    arrow(doc, cx, y + 24, cx, y + 24 + GAP);
    y += 24 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Predecessor Context\nVerifier (PCV)", "102");
    arrow(doc, cx, y + BH, cx, y + BH + GAP, "");
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Permitted Mode Registry\n(PMR)", "104");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Constraint Evaluator\n(CE)", "106");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Mode Resolution Engine\n(MRE)", "108");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "NCMSR-CR Issuer\n(Mode Selection Receipt)", "110", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Stream-Header Embedding\nInterface (SHEI)", "112");
    y += BH + GAP;

    // Disposition branches
    const DY = y;
    const labels = ["SELECTED", "FALLBACK_\nSELECTED", "MODE_\nUNAVAILABLE", "PREDECESSOR_\nINVALID", "CONTEXT_\nMISMATCH"];
    const nx = 5;
    const dw = CW / nx;
    labels.forEach((lbl, i) => {
      const dx = ML + dw * i + 4;
      doc.lineWidth(0.75).rect(dx, DY, dw - 8, 32).stroke();
      doc.font(FONT_REG).fontSize(7.5).text(lbl, dx + 2, DY + 8, { width: dw - 12, align: "center" });
    });
    // Label
    doc.font(FONT_BOLD).fontSize(9).text("Disposition States", ML, DY + 34, { width: CW, align: "center" });
  }
  drawTitleBlock(doc, docket, "FIG. 1", 1, 3, applicant);

  /* ── FIG. 2 — Method Flowchart ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 180, BH = 26, GAP = 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 2 — MODE SELECTION GATE: METHOD FLOWCHART", ML, y, { width: CW, align: "center" });
    y += 24;

    terminal(doc, cx - 80, y, 160, 22, "START: Receive CSR (Step 1)");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 2: Validate CSR structure\nand session namespace", "S202");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 85, 22, "Predecessor\nDigest Valid?", "D210");
    // NO branch
    arrow(doc, cx + 85, y + 22, cx + 120, y + 22, "NO →");
    doc.font(FONT_REG).fontSize(8).text("PREDECESSOR_INVALID", cx + 88, y + 14, { width: 90 });
    // YES branch
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 3: Query Permitted Mode\nRegistry for candidates", "S220");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 85, 22, "Constraint\nEvaluation OK?", "D230");
    arrow(doc, cx + 85, y + 22, cx + 130, y + 22, "NO →");
    doc.font(FONT_REG).fontSize(8).text("MODE_UNAVAILABLE /\nFALLBACK_SELECTED", cx + 100, y + 10, { width: 100 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 4: Mode Resolution Engine\nselects mode or fallback", "S240");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 5: Issue NCMSR-CR\n(seal with session namespace)", "S250", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 6: Embed NCMSR-CR digest\nin stream header", "S260");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    terminal(doc, cx - 80, y, 160, 22, "END: Notify caller — SELECTED");
  }
  drawTitleBlock(doc, docket, "FIG. 2", 2, 3, applicant);

  /* ── FIG. 3 — Sequence Diagram ─── */
  newPage(doc);
  {
    let y = MT + 10;
    const lanesX = [ML + 60, ML + CW / 2, ML + CW - 60];
    const labels13 = ["GP-MEZA-13\n(Mode Selection\nGate)", "Downstream\nCaller", "GP-MEZA-14\n(Field\nSequencer)"];

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 3 — TYPED HANDOFF: GP-MEZA-13 → GP-MEZA-14", ML, y, { width: CW, align: "center" });
    y += 20;

    // Lifeline headers
    labels13.forEach((lbl, i) => {
      box(doc, lanesX[i] - 55, y, 110, 40, lbl, "", { fontSize: 8 });
    });
    y += 40;

    // Lifelines
    const LEND = y + 300;
    lanesX.forEach(lx => {
      doc.lineWidth(0.5).dash(4, { space: 4 }).moveTo(lx, y).lineTo(lx, LEND).stroke();
      doc.undash();
    });

    let sy = y + 20;

    // Message 1: CSR arrives at 13
    arrow(doc, lanesX[1], sy, lanesX[0], sy, "");
    doc.font(FONT_REG).fontSize(8).text("CSR + predecessor digest", lanesX[0] + 8, sy - 10, { width: 110 });
    sy += 30;

    // 13 issues NCMSR-CR
    doc.font(FONT_BOLD).fontSize(8).text("NCMSR-CR issued", lanesX[0] - 55, sy - 10, { width: 110, align: "center" });
    doc.lineWidth(0.75).circle(lanesX[0], sy, 5).stroke();
    sy += 20;

    // NCMSR-CR to caller
    arrow(doc, lanesX[0], sy, lanesX[1], sy, "");
    doc.font(FONT_REG).fontSize(8).text("NCMSR-CR (mode + digest)", lanesX[0] + 10, sy - 10, { width: 110 });
    sy += 30;

    // Caller passes to GP-MEZA-14
    arrow(doc, lanesX[1], sy, lanesX[2], sy, "");
    doc.font(FONT_REG).fontSize(8).text("NCMSR-CR (required context)", lanesX[1] + 10, sy - 10, { width: 110 });
    sy += 30;

    // GP-MEZA-14 proceeds
    doc.font(FONT_BOLD).fontSize(8).text("Field sequencing\ninitiated", lanesX[2] - 55, sy - 10, { width: 110, align: "center" });
    doc.lineWidth(0.75).circle(lanesX[2], sy, 5).stroke();
    sy += 40;

    // Rejection path note
    doc.font(FONT_BOLD).fontSize(8).text("NOTE: If GP-MEZA-13 returns PREDECESSOR_INVALID or\nMODE_UNAVAILABLE, GP-MEZA-14 is not initiated.",
      ML, sy, { width: CW });
    sy += 30;

    // PREDECESSOR_INVALID block path
    arrow(doc, lanesX[0], sy, lanesX[1], sy, "");
    doc.font(FONT_REG).fontSize(8).text("PREDECESSOR_INVALID disposition", lanesX[0] + 8, sy - 10, { width: 130 });
    sy += 20;
    doc.font(FONT_REG).fontSize(8).text("⟶ GP-MEZA-14 initiation BLOCKED", lanesX[1] + 10, sy - 6, { width: 130 });
  }
  drawTitleBlock(doc, docket, "FIG. 3", 3, 3, applicant);

  doc.end();
  console.log("✅  Generated:", outFile);
}

/* ══════════════════════════════════════════════════════════════════════════════
   GP-MEZA-14 — Evidence-Priority Field Sequencer
   ══════════════════════════════════════════════════════════════════════════════ */
function genMEZA14() {
  const docket = "GP-MEZA-14";
  const applicant = "Guardian Posse, LLC";
  const outFile = path.join(OUT_DIR, "gp-meza-14-nucleus-field-sequencer-drawings.pdf");
  const doc = new PDFDocument({ autoFirstPage: false });
  doc.pipe(fs.createWriteStream(outFile));

  /* ── FIG. 1 — System Architecture Block Diagram ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 170, BH = 28, GAP = 12;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 1 — EVIDENCE-PRIORITY FIELD SEQUENCER: SYSTEM ARCHITECTURE", ML, y, { width: CW, align: "center" });
    y += 24;

    // Inputs row
    const leftX = ML + 20;
    box(doc, leftX, y, 130, BH, "Priority Manifest\nIntake (PMI)", "202");
    box(doc, cx - 65, y, 130, BH, "NCMSR-CR Context\nVerifier (NCV)", "204", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    arrow(doc, leftX + 65, y + BH, leftX + 65, y + BH + 30);
    // Merge
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Field Queue\n(Priority-Ordered)", "206");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Window Slot Allocator\n(WSA)", "208");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    // NCLR-CR issuer side branch
    box(doc, ML + 20, y, 120, BH, "NCLR-CR Issuer\n(per-field loss)", "210", { thick: true });
    arrow(doc, ML + 80, y - GAP, ML + 80, y);

    box(doc, cx - BW / 2, y, BW, BH, "Field Scheduler\n(FS)", "212");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "NCFSR-CR Assembler\n(Sequence Receipt)", "214", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    // Outputs
    box(doc, ML + 10, y, 120, BH, "→ Nucleus Encoder\n(encoded stream)", "");
    box(doc, cx - 60, y, 120, BH, "→ GP-MEZA-16\n(NCFSR-CR + NCLR-CRs)", "");
    arrow(doc, cx, y - GAP, cx + 60, y);

    // Disposition labels
    y += BH + GAP;
    const disps = ["CONTEXT_INVALID", "MANIFEST_VERSION_\nMISMATCH", "BUDGET_EXCEEDED", "COMPLETE"];
    const dw = CW / disps.length;
    disps.forEach((d, i) => {
      const dx = ML + dw * i + 2;
      doc.lineWidth(0.75).rect(dx, y, dw - 4, 30).stroke();
      doc.font(FONT_REG).fontSize(7.5).text(d, dx + 2, y + 8, { width: dw - 8, align: "center" });
    });
    doc.font(FONT_BOLD).fontSize(9).text("Disposition States", ML, y + 32, { width: CW, align: "center" });
  }
  drawTitleBlock(doc, docket, "FIG. 1", 1, 3, applicant);

  /* ── FIG. 2 — Method Flowchart ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 185, BH = 26, GAP = 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 2 — FIELD SEQUENCER: METHOD FLOWCHART", ML, y, { width: CW, align: "center" });
    y += 24;

    terminal(doc, cx - 85, y, 170, 22, "START: Receive Priority Manifest (Step 1)");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    diamond(doc, cx, y + 22, 88, 22, "NCMSR-CR\nValid?", "D210");
    arrow(doc, cx + 88, y + 22, cx + 140, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → CONTEXT_INVALID", cx + 108, y + 14, { width: 90 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 2: Parse manifest; build priority-ordered\nField Queue (MUST_INCLUDE → MAY_INCLUDE → MAY_EXCLUDE)", "S220");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 88, 22, "MUST_INCLUDE\nfields fit?", "D230");
    arrow(doc, cx + 88, y + 22, cx + 140, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → BUDGET_EXCEEDED", cx + 108, y + 14, { width: 90 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 3: Allocate window slots; schedule\nMAY_INCLUDE fields up to budget", "S240");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 4: Issue per-field NCLR-CR\nfor each excluded MAY_EXCLUDE field", "S250", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Step 5: Assemble NCFSR-CR\n(ordered field list + loss receipt set)", "S260", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    terminal(doc, cx - 85, y, 170, 22, "END: Forward NCFSR-CR + NCLR-CRs → GP-MEZA-16");
  }
  drawTitleBlock(doc, docket, "FIG. 2", 2, 3, applicant);

  /* ── FIG. 3 — Chain Data-Flow Diagram ─── */
  newPage(doc);
  {
    let y = MT + 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 3 — NUCLEUS CODEC SOVEREIGNTY CHAIN: TYPED HANDOFFS", ML, y, { width: CW, align: "center" });
    y += 28;

    // Four patent boxes across the page
    const bw = 100, bh = 50, gap = 30;
    const totalW = bw * 4 + gap * 3;
    const startX = ML + (CW - totalW) / 2;

    const patents = [
      { label: "GP-MEZA-13\nMode Selection\nGate", x: startX },
      { label: "GP-MEZA-14\nField\nSequencer", x: startX + bw + gap },
      { label: "GP-MEZA-15\nCodebook\nRecovery Gate", x: startX + (bw + gap) * 2 },
      { label: "GP-MEZA-16\nQuorum\nAcceptance Gate", x: startX + (bw + gap) * 3 },
    ];

    patents.forEach(p => {
      box(doc, p.x, y, bw, bh, p.label, "", { fontSize: 8 });
    });

    const midY = y + bh / 2;

    // Arrows between patents with receipt labels
    const arrows = [
      { from: 0, to: 1, label: "NCMSR-CR" },
      { from: 1, to: 2, skip: true },
      { from: 1, to: 3, label: "NCFSR-CR\n+ NCLR-CRs" },
    ];

    // 13 → 14
    arrow(doc, patents[0].x + bw, midY, patents[1].x, midY, "");
    doc.font(FONT_BOLD).fontSize(8).text("NCMSR-CR", patents[0].x + bw + 2, midY - 14, { width: gap - 2 });

    // 14 → 16 (skip over 15, arc below)
    const arcY = y + bh + 40;
    const x14end = patents[1].x + bw;
    const x16start = patents[3].x;
    doc.lineWidth(0.75)
       .moveTo(x14end, y + bh)
       .lineTo(x14end, arcY)
       .lineTo(x16start, arcY)
       .lineTo(x16start, y + bh)
       .stroke();
    // arrowhead
    doc.lineWidth(0.75)
       .moveTo(x16start, y + bh)
       .lineTo(x16start - 4, y + bh + 6)
       .stroke();
    doc.moveTo(x16start, y + bh)
       .lineTo(x16start + 4, y + bh + 6)
       .stroke();
    doc.font(FONT_BOLD).fontSize(8)
       .text("NCFSR-CR + NCLR-CRs", x14end + 4, arcY + 2, { width: x16start - x14end - 8, align: "center" });

    // 15 recovery loop back to 13 (arc above)
    const arcY2 = y - 35;
    const x15left = patents[2].x;
    const x13right = patents[0].x + bw;
    doc.lineWidth(0.75)
       .moveTo(x15left, y)
       .lineTo(x15left, arcY2)
       .lineTo(x13right, arcY2)
       .lineTo(x13right, y)
       .stroke();
    doc.font(FONT_BOLD).fontSize(8)
       .text("NCDR-CR (recovery predecessor)", x13right + 4, arcY2 + 2,
         { width: x15left - x13right - 8, align: "center" });

    y += bh + 80;

    // Legend
    doc.font(FONT_BOLD).fontSize(9).text("Receipt Legend:", ML, y);
    y += 14;
    const legend = [
      "NCMSR-CR — Nucleus Codec Mode Selection Receipt",
      "NCFSR-CR — Nucleus Compression Field Sequence Receipt",
      "NCLR-CR  — Nucleus Compression Loss Receipt (per excluded field)",
      "NCDR-CR  — Nucleus Codebook Divergence Recovery Receipt",
      "NCQA-CR  — Nucleus Quorum Acceptance Receipt (issued by GP-MEZA-16)",
    ];
    legend.forEach(l => {
      doc.font(FONT_REG).fontSize(8.5).text(l, ML + 10, y);
      y += 12;
    });
  }
  drawTitleBlock(doc, docket, "FIG. 3", 3, 3, applicant);

  doc.end();
  console.log("✅  Generated:", outFile);
}

/* ══════════════════════════════════════════════════════════════════════════════
   GP-MEZA-15 — Nucleus Codebook Divergence Detection Gate
   ══════════════════════════════════════════════════════════════════════════════ */
function genMEZA15() {
  const docket = "GP-MEZA-15";
  const applicant = "Guardian Posse, LLC";
  const outFile = path.join(OUT_DIR, "gp-meza-15-nucleus-codebook-recovery-gate-drawings.pdf");
  const doc = new PDFDocument({ autoFirstPage: false });
  doc.pipe(fs.createWriteStream(outFile));

  /* ── FIG. 1 — System Architecture Block Diagram ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 165, BH = 28, GAP = 12;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 1 — CODEBOOK DIVERGENCE DETECTION GATE: SYSTEM ARCHITECTURE", ML, y, { width: CW, align: "center" });
    y += 24;

    // Pre-session trigger
    terminal(doc, cx - 80, y, 160, 22, "Pre-Session Trigger (PST)");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    // Hash Commitment Exchange — two-column
    const hceY = y;
    const hceH = 80;
    doc.lineWidth(1).rect(ML + 10, y, CW - 20, hceH).stroke();
    doc.font(FONT_BOLD).fontSize(9).text("Hash Commitment Exchange (HCE) — 302", ML + 12, y + 3);
    box(doc, ML + 15, y + 18, 130, BH, "Encoder-Side Commit\nGenerator (ESCG)", "304");
    box(doc, ML + CW - 155, y + 18, 130, BH, "Decoder-Side Commit\nGenerator (DSCG)", "306");
    box(doc, cx - 65, y + 18 + BH + 5, 130, 22, "Commitment Comparator (CC)", "308");
    // arrows inside HCE
    arrow(doc, ML + 15 + 65, y + 18 + BH, cx - 65 + 65, y + 18 + BH + 5);
    arrow(doc, ML + CW - 155 + 65, y + 18 + BH, cx + 65, y + 18 + BH + 5);
    y += hceH + GAP;

    // Branch based on comparator result
    doc.font(FONT_BOLD).fontSize(9).text("SYNCHRONIZED path ↓", cx - 60, y, { width: 120, align: "center" });
    arrow(doc, cx - 60, y + 14, cx - 60, y + 14 + GAP);
    doc.font(FONT_BOLD).fontSize(9).text("DIVERGED path ↓", cx + 30, y, { width: 100, align: "center" });
    arrow(doc, cx + 80, y + 14, cx + 80, y + 14 + GAP);
    y += 14 + GAP;

    // Two paths side by side
    box(doc, ML + 10, y, 120, BH, "NCSC-CR Issuer\n(Sync Certificate)", "310", { thick: true });
    box(doc, cx + 10, y, 130, BH, "Recovery Path Registry\n(RPR)", "312");
    arrow(doc, cx + 75, y + BH, cx + 75, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx + 10, y, 130, BH, "Recovery Executor\n(RE)", "314");
    arrow(doc, cx + 75, y + BH, cx + 75, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx + 10, y, 130, BH, "Post-Recovery Verifier\n(PRV)", "316");
    arrow(doc, cx + 75, y + BH, cx + 75, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx + 10, y, 130, BH, "NCDR-CR Issuer\n(Recovery Receipt)", "318", { thick: true });

    // Disposition row
    y += BH + GAP;
    const disps = ["SYNCHRONIZED", "DIVERGED", "RECOVERY_PATH_\nREJECTED", "RECOVERY_\nFAILED"];
    const dw = CW / disps.length;
    disps.forEach((d, i) => {
      const dx = ML + dw * i + 2;
      doc.lineWidth(0.75).rect(dx, y, dw - 4, 30).stroke();
      doc.font(FONT_REG).fontSize(7.5).text(d, dx + 2, y + 6, { width: dw - 8, align: "center" });
    });
  }
  drawTitleBlock(doc, docket, "FIG. 1", 1, 3, applicant);

  /* ── FIG. 2 — Two-Phase Flowchart ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 185, BH = 26, GAP = 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 2 — CODEBOOK DIVERGENCE GATE: TWO-PHASE FLOWCHART", ML, y, { width: CW, align: "center" });
    y += 22;

    // Phase 1 header
    doc.font(FONT_BOLD).fontSize(9).text("PHASE 1 — COMMITMENT EXCHANGE", ML, y);
    doc.lineWidth(0.5).moveTo(ML, y + 11).lineTo(ML + CW, y + 11).stroke();
    y += 16;

    terminal(doc, cx - 90, y, 180, 22, "START: Pre-session trigger fires");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Generate SHA-256 hash commitment:\nEncoder-side (ESCG) and Decoder-side (DSCG)", "S302");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 85, 22, "Commitments\nMatch?", "D310");
    arrow(doc, cx + 85, y + 22, cx + 130, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → DIVERGED", cx + 108, y + 14, { width: 80 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Issue NCSC-CR (synchronized certificate)\nfor this session namespace", "S320", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;
    terminal(doc, cx - 80, y, 160, 22, "END Phase 1: Disposition = SYNCHRONIZED");
    y += 40;

    // Phase 2 header
    doc.font(FONT_BOLD).fontSize(9).text("PHASE 2 — DIVERGENCE RECOVERY", ML, y);
    doc.lineWidth(0.5).moveTo(ML, y + 11).lineTo(ML + CW, y + 11).stroke();
    y += 16;

    box(doc, cx - BW / 2, y, BW, BH, "Look up Recovery Path Registry\nfor authorized recovery strategy", "S330");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 85, 22, "Path\nAuthorized?", "D340");
    arrow(doc, cx + 85, y + 22, cx + 130, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → RECOVERY_PATH_REJECTED", cx + 108, y + 10, { width: 90 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Execute Recovery Executor;\nre-sync codebook state", "S350");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 88, 22, "Post-Recovery\nVerification OK?", "D360");
    arrow(doc, cx + 88, y + 22, cx + 130, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → RECOVERY_FAILED", cx + 108, y + 14, { width: 90 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Issue NCDR-CR\n(Divergence Recovery Receipt)", "S370", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;
    terminal(doc, cx - 80, y, 160, 22, "END Phase 2: Disposition = DIVERGED (recovered)");
  }
  drawTitleBlock(doc, docket, "FIG. 2", 2, 3, applicant);

  /* ── FIG. 3 — Sequence: NCDR-CR Handoff to GP-MEZA-13 ─── */
  newPage(doc);
  {
    let y = MT + 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 3 — NCDR-CR HANDOFF TO GP-MEZA-13 AFTER RECOVERY", ML, y, { width: CW, align: "center" });
    y += 22;

    const lanesX = [ML + 60, ML + CW / 2, ML + CW - 60];
    const laneLabels = [
      "GP-MEZA-15\n(Codebook\nRecovery Gate)",
      "Session\nNamespace\nRegistry",
      "GP-MEZA-13\n(Mode Selection\nGate)"
    ];
    laneLabels.forEach((lbl, i) => {
      box(doc, lanesX[i] - 55, y, 110, 42, lbl, "", { fontSize: 8 });
    });
    y += 42;

    const LEND = y + 330;
    lanesX.forEach(lx => {
      doc.lineWidth(0.5).dash(4, { space: 4 }).moveTo(lx, y).lineTo(lx, LEND).stroke();
      doc.undash();
    });

    let sy = y + 20;

    // MEZA-15 detects divergence
    doc.font(FONT_BOLD).fontSize(8).text("Divergence detected\n(DIVERGED state)", lanesX[0] - 55, sy - 14, { width: 110, align: "center" });
    doc.lineWidth(0.75).circle(lanesX[0], sy, 5).stroke();
    sy += 20;

    // Executes recovery
    arrow(doc, lanesX[0], sy, lanesX[0], sy + 20, "");
    doc.font(FONT_REG).fontSize(8).text("Recovery execution\n(RPR + RE + PRV)", lanesX[0] - 55, sy + 2, { width: 110, align: "center" });
    sy += 25;

    // Issues NCDR-CR
    doc.font(FONT_BOLD).fontSize(8).text("NCDR-CR issued", lanesX[0] - 55, sy, { width: 110, align: "center" });
    doc.lineWidth(0.75).circle(lanesX[0], sy + 10, 5).stroke();
    sy += 22;

    // MEZA-15 writes NCDR-CR to Session Namespace Registry
    arrow(doc, lanesX[0], sy, lanesX[1], sy, "");
    doc.font(FONT_REG).fontSize(8).text("Write NCDR-CR digest to session\nnamespace registry", lanesX[0] + 8, sy - 16, { width: 120 });
    sy += 35;

    // Next session at MEZA-13
    arrow(doc, lanesX[1], sy, lanesX[2], sy, "");
    doc.font(FONT_REG).fontSize(8).text("NCDR-CR digest as predecessor\n(replaces NCMSR-CR predecessor)", lanesX[1] + 8, sy - 16, { width: 120 });
    sy += 35;

    doc.font(FONT_BOLD).fontSize(8).text("GP-MEZA-13 accepts NCDR-CR\nas valid predecessor for new\nencoding session", lanesX[2] - 55, sy, { width: 110, align: "center" });
    doc.lineWidth(0.75).circle(lanesX[2], sy + 20, 5).stroke();
    sy += 45;

    // Important note
    doc.font(FONT_BOLD).fontSize(9)
       .text("NOTE: NCDR-CR predecessor linkage re-establishes chain continuity after codebook\nresynchronization without discarding the session namespace history.",
         ML, sy, { width: CW });
  }
  drawTitleBlock(doc, docket, "FIG. 3", 3, 3, applicant);

  doc.end();
  console.log("✅  Generated:", outFile);
}

/* ══════════════════════════════════════════════════════════════════════════════
   GP-MEZA-16 — Multi-Node Nucleus Compression Acceptance Gate
   ══════════════════════════════════════════════════════════════════════════════ */
function genMEZA16() {
  const docket = "GP-MEZA-16";
  const applicant = "Guardian Posse, LLC";
  const outFile = path.join(OUT_DIR, "gp-meza-16-nucleus-quorum-acceptance-gate-drawings.pdf");
  const doc = new PDFDocument({ autoFirstPage: false });
  doc.pipe(fs.createWriteStream(outFile));

  /* ── FIG. 1 — System Architecture Block Diagram ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 165, BH = 28, GAP = 11;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 1 — MULTI-NODE QUORUM ACCEPTANCE GATE: SYSTEM ARCHITECTURE", ML, y, { width: CW, align: "center" });
    y += 24;

    terminal(doc, cx - 90, y, 180, 22, "Verification Request Intake (VRI)");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Receipt Set Pre-Checker\n(RSPC) — validates NCMSR-CR + NCFSR-CR", "402", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Node Distributor\n(ND)", "404");
    y += BH + GAP;

    // Five verification nodes in a row
    const nw = 80, nh = 36, ngap = 6;
    const totalNW = nw * 5 + ngap * 4;
    const nStartX = ML + (CW - totalNW) / 2;
    const nodeY = y;
    for (let i = 0; i < 5; i++) {
      const nx = nStartX + i * (nw + ngap);
      box(doc, nx, nodeY, nw, nh, `Node ${i + 1}\n(5-check)`, `${410 + i * 2}`);
      // Arrow from distributor
      arrow(doc, cx, nodeY - GAP + nh / 2, nx + nw / 2, nodeY, "");
    }
    y = nodeY + nh + GAP;

    // NCNVR-CR issuers under each node
    doc.font(FONT_REG).fontSize(8).text("NCNVR-CR Issuers (one per verification node)", ML, y, { width: CW, align: "center" });
    y += 14;

    box(doc, cx - BW / 2, y, BW, BH, "Collector\n(early-termination quorum evaluation)", "420");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "NCQA-CR Assembler\n(Quorum Acceptance Receipt)", "422", { thick: true });

    // Disposition row
    y += BH + GAP;
    const disps = ["INTAKE_REJECTED", "RECEIPT_SET_\nINCOMPLETE", "QUORUM_\nACCEPTED", "QUORUM_\nFAILED"];
    const dw = CW / disps.length;
    disps.forEach((d, i) => {
      const dx = ML + dw * i + 2;
      doc.lineWidth(0.75).rect(dx, y, dw - 4, 30).stroke();
      doc.font(FONT_REG).fontSize(7.5).text(d, dx + 2, y + 6, { width: dw - 8, align: "center" });
    });
  }
  drawTitleBlock(doc, docket, "FIG. 1", 1, 3, applicant);

  /* ── FIG. 2 — Method Flowchart with Parallel Swim Lanes ─── */
  newPage(doc);
  {
    const cx = ML + CW / 2;
    let y = MT + 10;
    const BW = 180, BH = 26, GAP = 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 2 — QUORUM ACCEPTANCE GATE: METHOD FLOWCHART", ML, y, { width: CW, align: "center" });
    y += 22;

    terminal(doc, cx - 85, y, 170, 22, "START: Receive Verification Request");
    arrow(doc, cx, y + 22, cx, y + 22 + GAP);
    y += 22 + GAP;

    diamond(doc, cx, y + 22, 85, 22, "Receipt Set\nComplete?", "D402");
    arrow(doc, cx + 85, y + 22, cx + 140, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → RECEIPT_SET_INCOMPLETE", cx + 108, y + 14, { width: 95 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Distribute receipt set to N verification nodes\n(Node Distributor)", "S410");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    // Swim lane for parallel per-node verification
    const slH = 55;
    doc.lineWidth(0.5).rect(ML, y, CW, slH).stroke();
    doc.font(FONT_BOLD).fontSize(8).text("PARALLEL: Per-Node Verification (for each Node i)", ML + 4, y + 3);
    const nodeChecks = ["(1) NCMSR-CR\ndigest", "(2) NCFSR-CR\nfield count", "(3) NCLR-CR\nset completeness", "(4) Codec\nparameter match", "(5) Chain\ncontinuity"];
    const nw2 = CW / nodeChecks.length;
    nodeChecks.forEach((c, i) => {
      const nx = ML + nw2 * i + 2;
      doc.lineWidth(0.5).rect(nx, y + 18, nw2 - 4, 30).stroke();
      doc.font(FONT_REG).fontSize(7).text(c, nx + 2, y + 22, { width: nw2 - 8, align: "center" });
    });
    doc.font(FONT_REG).fontSize(8).text("→ Each node issues NCNVR-CR (NODE_APPROVED or NODE_REJECTED)", ML + 4, y + slH - 10);
    y += slH + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Collector: evaluate quorum threshold;\nearly-terminate on guaranteed fail", "S420");
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;

    diamond(doc, cx, y + 22, 80, 22, "Quorum\nThreshold Met?", "D430");
    arrow(doc, cx + 80, y + 22, cx + 130, y + 22);
    doc.font(FONT_REG).fontSize(8).text("NO → QUORUM_FAILED", cx + 108, y + 14, { width: 80 });
    arrow(doc, cx, y + 44, cx, y + 44 + GAP, "YES");
    y += 44 + GAP;

    box(doc, cx - BW / 2, y, BW, BH, "Assemble NCQA-CR: quorum count,\nNCNVR-CR digests, chain digest set", "S440", { thick: true });
    arrow(doc, cx, y + BH, cx, y + BH + GAP);
    y += BH + GAP;
    terminal(doc, cx - 85, y, 170, 22, "END: NCQA-CR issued — QUORUM_ACCEPTED");
  }
  drawTitleBlock(doc, docket, "FIG. 2", 2, 3, applicant);

  /* ── FIG. 3 — Complete Sovereignty Chain Architecture ─── */
  newPage(doc);
  {
    let y = MT + 10;

    doc.font(FONT_BOLD).fontSize(11)
       .text("FIG. 3 — COMPLETE NUCLEUS CODEC SOVEREIGNTY CHAIN ARCHITECTURE", ML, y, { width: CW, align: "center" });
    y += 28;

    // Main chain: 13 → 14 → 16 in a horizontal row
    const bw = 100, bh = 52, gap = 30;
    const totalW = bw * 3 + gap * 2;
    const startX = ML + (CW - totalW) / 2;

    const mainRow = [
      { label: "GP-MEZA-13\nMode Selection\nGate", x: startX,                num: "13" },
      { label: "GP-MEZA-14\nField\nSequencer",      x: startX + bw + gap,   num: "14" },
      { label: "GP-MEZA-16\nQuorum\nAcceptance Gate", x: startX + (bw+gap)*2, num: "16" },
    ];
    mainRow.forEach(p => {
      box(doc, p.x, y, bw, bh, p.label, "", { fontSize: 8 });
    });

    const midY = y + bh / 2;

    // 13 → 14
    arrow(doc, mainRow[0].x + bw, midY, mainRow[1].x, midY, "");
    doc.font(FONT_BOLD).fontSize(8).text("NCMSR-CR", mainRow[0].x + bw + 2, midY - 12, { width: gap - 2, align: "center" });

    // 14 → 16
    arrow(doc, mainRow[1].x + bw, midY, mainRow[2].x, midY, "");
    doc.font(FONT_BOLD).fontSize(8).text("NCFSR-CR\n+ NCLR-CRs", mainRow[1].x + bw + 2, midY - 16, { width: gap - 2, align: "center" });

    // GP-MEZA-15 below
    const m15Y = y + bh + 55;
    const m15X = startX + bw + gap;
    box(doc, m15X, m15Y, bw, bh, "GP-MEZA-15\nCodebook\nRecovery Gate", "", { fontSize: 8 });

    // Arrow: 14 down to 15 (lateral connection showing divergence trigger)
    arrow(doc, m15X + bw / 2, y + bh, m15X + bw / 2, m15Y, "");
    doc.font(FONT_REG).fontSize(7.5).text("divergence\ntrigger", m15X + bw + 2, y + bh + 15, { width: 50 });

    // Arrow: 15 back to 13 (NCDR-CR loop)
    const loopY = m15Y + bh + 20;
    doc.lineWidth(0.75)
       .moveTo(m15X, m15Y + bh)
       .lineTo(m15X, loopY)
       .lineTo(startX + bw / 2, loopY)
       .lineTo(startX + bw / 2, y + bh)
       .stroke();
    doc.lineWidth(0.75)
       .moveTo(startX + bw / 2, y + bh)
       .lineTo(startX + bw / 2 - 4, y + bh + 6)
       .stroke();
    doc.moveTo(startX + bw / 2, y + bh)
       .lineTo(startX + bw / 2 + 4, y + bh + 6)
       .stroke();
    doc.font(FONT_BOLD).fontSize(8)
       .text("NCDR-CR (recovery predecessor)", startX + bw / 2 + 4, loopY + 2, { width: 130 });

    // NCQA-CR terminal output from 16
    const qaX = mainRow[2].x + bw + 10;
    const qaY = midY - 11;
    arrow(doc, mainRow[2].x + bw, midY, qaX + 50, midY, "");
    doc.font(FONT_BOLD).fontSize(9).text("NCQA-CR", qaX, qaY, { lineBreak: false });
    doc.font(FONT_REG).fontSize(8).text("\n(terminal receipt\nfor governed payload)", qaX, qaY + 12, { width: 70 });

    // Chain summary table
    y = m15Y + bh + 55;
    doc.font(FONT_BOLD).fontSize(9).text("Nucleus Codec Sovereignty Chain — Receipt Flow Summary", ML, y);
    y += 14;
    const rows = [
      ["GP-MEZA-13", "Mode Selection Gate",          "NCMSR-CR",       "Session mode + constraint binding"],
      ["GP-MEZA-14", "Evidence-Priority Sequencer",  "NCFSR-CR + NCLR-CRs", "Field schedule + loss disclosure"],
      ["GP-MEZA-15", "Codebook Divergence Gate",     "NCSC-CR / NCDR-CR",   "Sync certificate / recovery receipt"],
      ["GP-MEZA-16", "Quorum Acceptance Gate",       "NCQA-CR",        "Quorum acceptance for governed payload"],
    ];
    const colW = [70, 130, 110, CW - 70 - 130 - 110];
    const rowH = 20;
    // Header
    const hdr = ["Patent", "Gate Name", "Receipt Issued", "Attestation Scope"];
    hdr.forEach((h, i) => {
      const hx = ML + colW.slice(0, i).reduce((a, b) => a + b, 0);
      doc.lineWidth(0.75).rect(hx, y, colW[i], rowH).stroke();
      doc.font(FONT_BOLD).fontSize(8).text(h, hx + 2, y + 6, { width: colW[i] - 4 });
    });
    y += rowH;
    rows.forEach(row => {
      row.forEach((cell, i) => {
        const rx = ML + colW.slice(0, i).reduce((a, b) => a + b, 0);
        doc.lineWidth(0.75).rect(rx, y, colW[i], rowH).stroke();
        doc.font(FONT_REG).fontSize(7.5).text(cell, rx + 2, y + 5, { width: colW[i] - 4 });
      });
      y += rowH;
    });
  }
  drawTitleBlock(doc, docket, "FIG. 3", 3, 3, applicant);

  doc.end();
  console.log("✅  Generated:", outFile);
}

/* ─── Main ──────────────────────────────────────────────────────────────────── */
console.log("Generating Nucleus Sovereignty chain drawings (GP-MEZA-13 through 16)…");
genMEZA13();
genMEZA14();
genMEZA15();
genMEZA16();
console.log("Done. 4 PDFs, 3 sheets each (12 drawing sheets total).");
