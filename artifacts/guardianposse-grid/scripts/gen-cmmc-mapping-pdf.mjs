/**
 * Generate VG-CMMC-001 — "VeriGate CMMC 2.0 / NIST SP 800-171 Evidence Mapping"
 * as a professional PDF from docs/testbed/verigate-cmmc-mapping.md.
 *
 * Run from the artifact root:  node scripts/gen-cmmc-mapping-pdf.mjs
 * Output: public/testbed/nucleus-cmmc-mapping.pdf
 *
 * Runs automatically in gen:exports (build prestep).
 */
import { readFileSync, createWriteStream, mkdirSync } from "node:fs";
import { createRequire }  from "node:module";
import { fileURLToPath }  from "node:url";
import path               from "node:path";

const require  = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

const HERE     = path.dirname(fileURLToPath(import.meta.url));
const ARTIFACT = path.resolve(HERE, "..");
const SRC      = path.join(ARTIFACT, "docs/testbed/verigate-cmmc-mapping.md");
const OUTDIR   = path.join(ARTIFACT, "public/testbed");
const OUT      = path.join(OUTDIR, "nucleus-cmmc-mapping.pdf");

mkdirSync(OUTDIR, { recursive: true });

// ── Palette ──────────────────────────────────────────────────────────────────
const INK    = "#0f172a";
const SUB    = "#1e3a5f";
const FAINT  = "#64748b";
const LINE   = "#e2e8f0";
const ACCENT = "#0891b2"; // cyan-600 — VeriGate brand
const CODEBG = "#f0f9ff";
const NOTEBG = "#f8fafc";

const md = readFileSync(SRC, "utf8");

const doc = new PDFDocument({
  size:    "LETTER",
  margins: { top: 56, bottom: 58, left: 56, right: 56 },
  bufferPages: true,
  info: {
    Title:    "VG-CMMC-001 · VeriGate CMMC 2.0 / NIST SP 800-171 Evidence Mapping",
    Author:   "Guardian Posse, LLC · gpcybersecurity.com",
    Subject:  "Self-assessment mapping of VeriGate and Guardian Posse Nucleus against CMMC 2.0 Level 2",
    Keywords: "VeriGate, CMMC, NIST 800-171, Guardian Posse, Nucleus, formal proofs, Isabelle, Z3, SMT",
  },
});

const stream = createWriteStream(OUT);
doc.pipe(stream);

const L   = doc.page.margins.left;
const R   = doc.page.width  - doc.page.margins.right;
const W   = R - L;
const BOT = doc.page.height - doc.page.margins.bottom;

const FONT = "Helvetica";
const BOLD = "Helvetica-Bold";

function ensure(space) {
  if (doc.y + space > BOT) doc.addPage();
}
function hr(y, color = LINE, w = 0.75) {
  doc.save().lineWidth(w).strokeColor(color).moveTo(L, y).lineTo(R, y).stroke().restore();
}

// ── Inline markdown: **bold** and `code` ─────────────────────────────────────
function parseInline(s) {
  const runs = [];
  let i = 0; let buf = ""; let bold = false;
  const flush = () => { if (buf) runs.push({ text: buf, bold, code: false }); buf = ""; };
  while (i < s.length) {
    if (s[i] === "*" && s[i + 1] === "*") { flush(); bold = !bold; i += 2; continue; }
    if (s[i] === "`") {
      flush();
      const end = s.indexOf("`", i + 1);
      if (end > -1) { runs.push({ text: s.slice(i + 1, end), bold, code: true }); i = end + 1; continue; }
    }
    buf += s[i]; i += 1;
  }
  flush();
  return runs.map(r => ({ ...r, text: r.text.replace(/(?<!\w)[*_](\S[^*_]*\S|\S)[*_](?!\w)/g, "$1") }));
}

function renderInline(runs, opts = {}) {
  const { x = L, width = W, size = 9.5, color = SUB, lineGap = 2.2 } = opts;
  if (!runs.length) return;
  const y = doc.y;
  runs.forEach((run, i) => {
    const last = i === runs.length - 1;
    if (run.code)  doc.font("Courier").fontSize(size - 0.5).fillColor("#0c4a6e");
    else           doc.font(run.bold ? BOLD : FONT).fontSize(size).fillColor(color);
    if (i === 0)   doc.text(run.text, x, y, { width, continued: !last, lineGap });
    else           doc.text(run.text,        { width, continued: !last, lineGap });
  });
}

// ── Table ─────────────────────────────────────────────────────────────────────
const isTableSep = s => /^\s*\|?[\s:|-]+\|?\s*$/.test(s) && s.includes("-");

function renderTable(rows) {
  const ncol   = Math.max(...rows.map(r => r.length));
  const weights = Array.from({ length: ncol }, (_, i) => i === 0 ? 1.6 : 1);
  const wsum   = weights.reduce((a, b) => a + b, 0);
  const colW   = weights.map(w => (w / wsum) * W);
  const padX = 7; const padY = 5;

  const measRow = cells => {
    let h = 0;
    cells.forEach((cell, c) => {
      const plain = parseInline(cell).map(r => r.text).join("");
      doc.font(BOLD).fontSize(8.5);
      h = Math.max(h, doc.heightOfString(plain || " ", { width: colW[c] - padX * 2, lineGap: 1.5 }));
    });
    return h + padY * 2;
  };

  const drawRow = (cells, isHeader) => {
    const rh = measRow(cells);
    ensure(rh);
    const y = doc.y;
    if (isHeader) doc.save().rect(L, y, W, rh).fill("#0c4a6e").restore();
    else if (!isHeader && rows.indexOf(cells) % 2 === 0)
      doc.save().rect(L, y, W, rh).fill("#f8fafc").restore();
    let x = L;
    cells.forEach((cell, c) => {
      const runs = parseInline(cell);
      let firstRun = true;
      let cx = x + padX;
      runs.forEach(run => {
        if (run.code) doc.font("Courier").fontSize(8);
        else doc.font(isHeader || run.bold ? BOLD : FONT).fontSize(8.5);
        doc.fillColor(isHeader ? "#ffffff" : run.code ? "#0c4a6e" : INK);
        doc.text(run.text, firstRun ? cx : doc.x, firstRun ? y + padY : doc.y, {
          width: x + colW[c] - padX - (firstRun ? cx : doc.x),
          continued: true, lineGap: 1.5,
        });
        firstRun = false;
      });
      doc.text("", { continued: false });
      x += colW[c];
    });
    doc.y = y + rh;
    hr(doc.y, LINE);
  };

  ensure(28);
  hr(doc.y, "#cbd5e1");
  rows.forEach((r, i) => drawRow(r, i === 0));
  doc.moveDown(0.7);
}

// ── Cover page ────────────────────────────────────────────────────────────────
const COVER_BAR_H = 148;
doc.save().rect(0, 0, doc.page.width, COVER_BAR_H).fill("#0c1a2e").restore();

doc.font(BOLD).fontSize(7.5).fillColor("#67e8f9")
   .text("GUARDIAN POSSE · VERIGATE FIELD TOOLKIT", L, 28, { width: W, align: "center" });
doc.font(FONT).fontSize(7.5).fillColor("#94a3b8")
   .text("VG-CMMC-001  ·  Rev. B  ·  Issued 2026  ·  Self-Assessment · Not a Certification", L, 42, { width: W, align: "center" });

doc.font(BOLD).fontSize(24).fillColor("#ffffff")
   .text("CMMC 2.0 / NIST SP 800-171", L, 66, { width: W, align: "center" });
doc.font(BOLD).fontSize(18).fillColor("#67e8f9")
   .text("Evidence Mapping — Guardian Posse Nucleus", L, 100, { width: W, align: "center" });

doc.y = COVER_BAR_H + 20;

// Proof highlight chips
doc.font(FONT).fontSize(10).fillColor(SUB)
   .text("Core algorithmic properties formally verified — Isabelle/HOL proofs + Z3 SMT machine-checks", { width: W, align: "center" });
doc.moveDown(0.5);

const chips = ["Isabelle/HOL  —  VTS Bounded · Monotone · Severity-gated", "Z3 SMT  —  Trust Monoid 7/7 · Bundle CB1–CB3 6/6", "Sorry-free  ·  Machine-checkable on any Isabelle install"];
chips.forEach((label, i) => {
  const chipH = 22; const chipW = (W - 12) / chips.length;
  const cx0 = L + i * chipW + (i > 0 ? 6 : 0);
  const color = i === 0 ? "#0c4a6e" : i === 1 ? "#1e3a5f" : "#374151";
  doc.save().roundedRect(cx0, doc.y, chipW - 6, chipH, 4).fill(color).restore();
  doc.font(BOLD).fontSize(7.5).fillColor("#e2e8f0")
     .text(label, cx0 + 6, doc.y + 5, { width: chipW - 18, lineBreak: false });
  if (i < chips.length - 1) doc.y = doc.y;
});
doc.moveDown(2.5);
hr(doc.y, ACCENT, 1.5);
doc.moveDown(1.2);

// ── Body ──────────────────────────────────────────────────────────────────────
const lines = md.split("\n");
let idx = 0;
let firstH1 = true;

while (idx < lines.length) {
  const line = lines[idx];

  if (line.trim() === "") { idx += 1; continue; }

  if (/^---+\s*$/.test(line.trim())) {
    doc.moveDown(0.3); hr(doc.y + 2, "#cbd5e1", 1); doc.moveDown(0.6);
    idx += 1; continue;
  }

  if (line.trim().startsWith("```")) {
    idx += 1;
    const code = [];
    while (idx < lines.length && !lines[idx].trim().startsWith("```")) { code.push(lines[idx]); idx += 1; }
    idx += 1;
    const body = code.join("\n");
    doc.font("Courier").fontSize(8);
    const h = doc.heightOfString(body, { width: W - 20, lineGap: 1.5 }) + 14;
    ensure(h + 6);
    const y = doc.y;
    doc.save().roundedRect(L, y, W, h, 4).fillAndStroke(CODEBG, "#bae6fd").restore();
    doc.fillColor("#0c4a6e").text(body, L + 10, y + 7, { width: W - 20, lineGap: 1.5 });
    doc.y = y + h; doc.moveDown(0.6);
    continue;
  }

  if (line.includes("|") && idx + 1 < lines.length && isTableSep(lines[idx + 1])) {
    const parseRow = s => s.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(c => c.trim());
    const rows = [parseRow(line)];
    idx += 2;
    while (idx < lines.length && lines[idx].includes("|") && lines[idx].trim() !== "") {
      rows.push(parseRow(lines[idx])); idx += 1;
    }
    renderTable(rows); continue;
  }

  const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
  if (hMatch) {
    const level = hMatch[1].length;
    const text  = hMatch[2].trim();
    if (level === 1) {
      if (firstH1) { firstH1 = false; idx += 1; continue; }
      ensure(50);
      doc.font(BOLD).fontSize(20).fillColor(INK).text(text, { width: W });
      doc.moveDown(0.3); hr(doc.y, ACCENT, 1.5); doc.moveDown(0.5);
    } else if (level === 2) {
      doc.moveDown(0.5); ensure(40);
      doc.font(BOLD).fontSize(13).fillColor(INK).text(text, { width: W });
      doc.moveDown(0.15); hr(doc.y, ACCENT, 1); doc.moveDown(0.5);
    } else if (level === 3) {
      doc.moveDown(0.4); ensure(28);
      doc.font(BOLD).fontSize(10.5).fillColor(ACCENT).text(text, { width: W });
      doc.moveDown(0.3);
    } else {
      doc.moveDown(0.3); ensure(22);
      doc.font(BOLD).fontSize(9.5).fillColor(SUB).text(text, { width: W });
      doc.moveDown(0.2);
    }
    idx += 1; continue;
  }

  if (line.trim().startsWith(">")) {
    const quote = [];
    while (idx < lines.length && lines[idx].trim().startsWith(">")) {
      quote.push(lines[idx].replace(/^\s*>\s?/, "")); idx += 1;
    }
    const text = quote.join(" ").replace(/\s+/g, " ").trim();
    const runs = parseInline(text);
    const plain = runs.map(r => r.text).join("");
    doc.font(FONT).fontSize(9);
    const h = doc.heightOfString(plain, { width: W - 26, lineGap: 2.2 }) + 16;
    ensure(h + 6);
    const y = doc.y;
    doc.save().roundedRect(L, y, W, h, 4).fillAndStroke(NOTEBG, LINE).restore();
    doc.save().rect(L, y, 3, h).fill(ACCENT).restore();
    doc.y = y + 8;
    renderInline(runs, { x: L + 16, width: W - 16, size: 9, color: SUB, lineGap: 2.2 });
    doc.y = Math.max(doc.y, y + h); doc.moveDown(0.6);
    continue;
  }

  const ulMatch = line.match(/^(\s*)-\s+(.*)$/);
  if (ulMatch) {
    while (idx < lines.length) {
      const m = lines[idx].match(/^(\s*)-\s+(.*)$/);
      if (!m) break;
      const indentLvl = Math.floor(m[1].length / 2);
      let content = m[2];
      idx += 1;
      while (
        idx < lines.length && lines[idx].trim() !== "" &&
        !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
        !/^#{1,4}\s/.test(lines[idx]) &&
        !lines[idx].trim().startsWith(">") && !lines[idx].includes("|")
      ) { content += " " + lines[idx].trim(); idx += 1; }
      const runs = parseInline(content);
      const bx = L + 6 + indentLvl * 14; const tx = bx + 14;
      const plain = runs.map(r => r.text).join("");
      doc.font(FONT).fontSize(9.5);
      const h = doc.heightOfString(plain, { width: R - tx, lineGap: 2.2 });
      ensure(h + 4);
      const y = doc.y;
      doc.font(BOLD).fontSize(9.5).fillColor(ACCENT).text("•", bx, y, { width: 12 });
      doc.y = y;
      renderInline(runs, { x: tx, width: R - tx, size: 9.5, color: SUB, lineGap: 2.2 });
      doc.moveDown(0.25);
    }
    doc.moveDown(0.35); continue;
  }

  const olMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
  if (olMatch) {
    while (idx < lines.length) {
      const m = lines[idx].match(/^(\s*)(\d+)\.\s+(.*)$/);
      if (!m) break;
      const num = m[2]; let content = m[3];
      idx += 1;
      while (
        idx < lines.length && lines[idx].trim() !== "" &&
        !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
        !/^#{1,4}\s/.test(lines[idx]) &&
        !lines[idx].trim().startsWith(">") && !lines[idx].includes("|")
      ) { content += " " + lines[idx].trim(); idx += 1; }
      const runs = parseInline(content);
      const bx = L + 4; const tx = bx + 20;
      const plain = runs.map(r => r.text).join("");
      doc.font(FONT).fontSize(9.5);
      const h = doc.heightOfString(plain, { width: R - tx, lineGap: 2.2 });
      ensure(h + 4);
      const y = doc.y;
      doc.font(BOLD).fontSize(9.5).fillColor(ACCENT).text(num + ".", bx, y, { width: 18 });
      doc.y = y;
      renderInline(runs, { x: tx, width: R - tx, size: 9.5, color: SUB, lineGap: 2.2 });
      doc.moveDown(0.25);
    }
    doc.moveDown(0.35); continue;
  }

  // paragraph
  const para = [line]; idx += 1;
  while (
    idx < lines.length && lines[idx].trim() !== "" &&
    !/^#{1,4}\s/.test(lines[idx]) &&
    !/^---+\s*$/.test(lines[idx].trim()) &&
    !lines[idx].trim().startsWith(">") &&
    !lines[idx].trim().startsWith("```") &&
    !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
    !lines[idx].includes("|")
  ) { para.push(lines[idx]); idx += 1; }
  const text = para.join(" ").replace(/\s+/g, " ").trim();
  const runs = parseInline(text);
  const plain = runs.map(r => r.text).join("");
  doc.font(FONT).fontSize(9.5);
  const h = doc.heightOfString(plain, { width: W, lineGap: 2.2 });
  ensure(h);
  renderInline(runs, { x: L, width: W, size: 9.5, color: SUB, lineGap: 2.2 });
  doc.moveDown(0.55);
}

// ── Page footers ──────────────────────────────────────────────────────────────
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i);
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const fy = doc.page.height - 40;
  hr(fy, LINE);
  doc.font(FONT).fontSize(7.5).fillColor(FAINT)
     .text("VG-CMMC-001 · VeriGate CMMC 2.0 / NIST SP 800-171 Evidence Mapping · Rev. B · Guardian Posse Nucleus · gpcybersecurity.com", L, fy + 7, {
       width: W * 0.78, lineBreak: false,
     });
  doc.font(FONT).fontSize(7.5).fillColor(FAINT)
     .text(`Page ${i + 1} of ${range.count}`, R - 120, fy + 7, { width: 120, align: "right", lineBreak: false });
  doc.page.margins.bottom = savedBottom;
}

doc.end();
await new Promise(res => stream.on("finish", res));
console.log("✓  WROTE " + OUT);
