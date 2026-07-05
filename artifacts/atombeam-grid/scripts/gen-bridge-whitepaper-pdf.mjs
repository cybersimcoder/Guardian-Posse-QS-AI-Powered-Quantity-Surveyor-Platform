/**
 * Generate the print-optimized VeriGate Bridge white paper PDF from the source
 * markdown at public/bridge/VeriGate-Bridge-Integration-Whitepaper.md.
 *
 * Run from the artifact root:  node scripts/gen-bridge-whitepaper-pdf.mjs
 * Output: public/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf
 *
 * This is a focused markdown renderer (the subset the white paper actually uses:
 * h1/h2/h3, paragraphs, bold + inline code, bullet/numbered/checkbox lists,
 * pipe tables, fenced code blocks, blockquotes, and `---` rules). It renders a
 * light, ink-friendly copy directly — no browser required.
 *
 * SELF-MAINTAINING: this runs automatically as a build prestep (the artifact
 * `build` script calls `gen:exports` before `vite build`) and in the post-merge
 * setup script, so the committed PDF is refreshed without a manual step after any
 * edit to the markdown. Re-run manually with the command above if needed.
 */
import { readFileSync, createWriteStream, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARTIFACT = path.resolve(HERE, "..");
const SRC = path.join(ARTIFACT, "public/bridge/VeriGate-Bridge-Integration-Whitepaper.md");
const OUT = path.join(ARTIFACT, "public/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf");

// --- palette (print-optimized, light) ---
const INK = "#0f172a";
const SUB = "#334155";
const FAINT = "#94a3b8";
const LINE = "#e2e8f0";
const ACCENT = "#15803d";
const AMBER = "#b45309";
const CODEBG = "#f1f5f9";
const NOTEBG = "#f8fafc";

const md = readFileSync(SRC, "utf8");

const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 56, bottom: 58, left: 56, right: 56 },
  bufferPages: true,
  info: {
    Title: "VeriGate Bridge — Integration & On-Device Port White Paper (VG-BRIDGE-WP)",
    Author: "AtomBeam × Energration · Guardian Posse / Kojie.Works",
    Subject: "VeriGate Bridge integration white paper",
  },
});
const stream = createWriteStream(OUT);
doc.pipe(stream);

const L = doc.page.margins.left;
const R = doc.page.width - doc.page.margins.right;
const W = R - L;
const BOT = doc.page.height - doc.page.margins.bottom;

const FONT = "Helvetica";
const BOLD = "Helvetica-Bold";
const ITAL = "Helvetica-Oblique";

function ensure(space) {
  if (doc.y + space > BOT) doc.addPage();
}
function hr(y, color = LINE, w = 0.75) {
  doc.save().lineWidth(w).strokeColor(color).moveTo(L, y).lineTo(R, y).stroke().restore();
}

/* ---------- inline markdown: **bold** and `code` ---------- */
// Returns an array of {text, bold, code} runs.
function parseInline(s) {
  const runs = [];
  let i = 0;
  let buf = "";
  let bold = false;
  const flush = () => {
    if (buf) runs.push({ text: buf, bold, code: false });
    buf = "";
  };
  while (i < s.length) {
    if (s[i] === "*" && s[i + 1] === "*") {
      flush();
      bold = !bold;
      i += 2;
      continue;
    }
    if (s[i] === "`") {
      flush();
      const end = s.indexOf("`", i + 1);
      if (end > -1) {
        runs.push({ text: s.slice(i + 1, end), bold, code: true });
        i = end + 1;
        continue;
      }
    }
    buf += s[i];
    i += 1;
  }
  flush();
  // strip stray emphasis underscores/asterisks used for italics; keep words
  return runs.map((r) => ({ ...r, text: r.text.replace(/(?<!\w)[*_](\S[^*_]*\S|\S)[*_](?!\w)/g, "$1") }));
}

// Render inline runs as continuous flowing text starting at (x, doc.y).
// `width` is the wrapping column width measured from x.
function renderInline(runs, opts = {}) {
  const { x = L, width = W, size = 9.5, color = SUB, lineGap = 2.2 } = opts;
  if (!runs.length) return;
  const y = doc.y;
  runs.forEach((run, i) => {
    const last = i === runs.length - 1;
    if (run.code) {
      doc.font("Courier").fontSize(size - 0.5).fillColor("#0b3d2e");
    } else {
      doc.font(run.bold ? BOLD : FONT).fontSize(size).fillColor(color);
    }
    if (i === 0) doc.text(run.text, x, y, { width, continued: !last, lineGap });
    else doc.text(run.text, { width, continued: !last, lineGap });
  });
}

/* ---------- block parsing ---------- */
const lines = md.split("\n");
let idx = 0;
const peek = () => lines[idx];
const isTableSep = (s) => /^\s*\|?[\s:|-]+\|?\s*$/.test(s) && s.includes("-");

function renderTable(rows) {
  // rows: array of arrays of cell strings; first row is header
  const ncol = Math.max(...rows.map((r) => r.length));
  // weight: give the first column more room
  const weights = Array.from({ length: ncol }, (_, i) => (i === 0 ? 1.5 : 1));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const colW = weights.map((w) => (w / wsum) * W);
  const padX = 7;
  const padY = 5;

  const measRow = (cells) => {
    let h = 0;
    cells.forEach((cell, c) => {
      const runs = parseInline(cell);
      const plain = runs.map((r) => r.text).join("");
      doc.font(BOLD).fontSize(8.5);
      const hh = doc.heightOfString(plain || " ", { width: colW[c] - padX * 2, lineGap: 1.5 });
      h = Math.max(h, hh);
    });
    return h + padY * 2;
  };

  const drawRow = (cells, isHeader) => {
    const rh = measRow(cells);
    ensure(rh);
    const y = doc.y;
    if (isHeader) doc.save().rect(L, y, W, rh).fill("#0f172a").restore();
    let x = L;
    cells.forEach((cell, c) => {
      const runs = parseInline(cell);
      let cx = x + padX;
      let firstRun = true;
      runs.forEach((run) => {
        if (run.code) doc.font("Courier").fontSize(8);
        else doc.font(isHeader || run.bold ? BOLD : FONT).fontSize(8.5);
        doc.fillColor(isHeader ? "#ffffff" : run.code ? "#0b3d2e" : INK);
        doc.text(run.text, firstRun ? cx : doc.x, firstRun ? y + padY : doc.y, {
          width: x + colW[c] - padX - (firstRun ? cx : doc.x),
          continued: true,
          lineGap: 1.5,
        });
        firstRun = false;
      });
      doc.text("", { continued: false });
      x += colW[c];
    });
    doc.y = y + rh;
    // row separators
    hr(doc.y, LINE);
  };

  ensure(28);
  hr(doc.y, "#cbd5e1");
  rows.forEach((r, i) => drawRow(r, i === 0));
  doc.moveDown(0.7);
}

let firstH1 = true;

while (idx < lines.length) {
  let line = lines[idx];

  // blank line
  if (line.trim() === "") {
    idx += 1;
    continue;
  }

  // horizontal rule
  if (/^---+\s*$/.test(line.trim())) {
    doc.moveDown(0.3);
    hr(doc.y + 2, "#cbd5e1", 1);
    doc.moveDown(0.6);
    idx += 1;
    continue;
  }

  // fenced code block
  if (line.trim().startsWith("```")) {
    idx += 1;
    const code = [];
    while (idx < lines.length && !lines[idx].trim().startsWith("```")) {
      code.push(lines[idx]);
      idx += 1;
    }
    idx += 1; // skip closing fence
    doc.font("Courier").fontSize(8);
    const body = code.join("\n");
    const h = doc.heightOfString(body, { width: W - 20, lineGap: 1.5 }) + 14;
    ensure(h + 6);
    const y = doc.y;
    doc.save().roundedRect(L, y, W, h, 4).fillAndStroke(CODEBG, LINE).restore();
    doc.fillColor("#0b3d2e").text(body, L + 10, y + 7, { width: W - 20, lineGap: 1.5 });
    doc.y = y + h;
    doc.moveDown(0.6);
    continue;
  }

  // table
  if (line.includes("|") && idx + 1 < lines.length && isTableSep(lines[idx + 1])) {
    const parseRow = (s) =>
      s.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
    const rows = [parseRow(line)];
    idx += 2; // skip header + separator
    while (idx < lines.length && lines[idx].includes("|") && lines[idx].trim() !== "") {
      rows.push(parseRow(lines[idx]));
      idx += 1;
    }
    renderTable(rows);
    continue;
  }

  // headings
  const hMatch = line.match(/^(#{1,3})\s+(.*)$/);
  if (hMatch) {
    const level = hMatch[1].length;
    const text = hMatch[2].trim();
    if (level === 1) {
      // masthead title
      if (firstH1) {
        doc.font(BOLD).fontSize(8).fillColor(ACCENT)
          .text("ATOMBEAM × ENERGRATION · GUARDIAN POSSE / KOJIE.WORKS", L, doc.y);
        doc.moveDown(0.5);
      }
      ensure(60);
      doc.font(BOLD).fontSize(firstH1 ? 25 : 18).fillColor(INK).text(text, { width: W, lineGap: 1 });
      doc.moveDown(0.4);
      firstH1 = false;
    } else if (level === 2) {
      doc.moveDown(0.5);
      ensure(40);
      doc.font(BOLD).fontSize(13.5).fillColor(INK).text(text, { width: W });
      doc.moveDown(0.15);
      hr(doc.y, ACCENT, 1);
      doc.moveDown(0.5);
    } else {
      doc.moveDown(0.3);
      ensure(28);
      doc.font(BOLD).fontSize(10.5).fillColor(ACCENT).text(text, { width: W });
      doc.moveDown(0.3);
    }
    idx += 1;
    continue;
  }

  // blockquote (may span multiple lines)
  if (line.trim().startsWith(">")) {
    const quote = [];
    while (idx < lines.length && lines[idx].trim().startsWith(">")) {
      quote.push(lines[idx].replace(/^\s*>\s?/, ""));
      idx += 1;
    }
    const text = quote.join(" ").replace(/\s+/g, " ").trim();
    const runs = parseInline(text);
    const plain = runs.map((r) => r.text).join("");
    doc.font(FONT).fontSize(9);
    const h = doc.heightOfString(plain, { width: W - 26, lineGap: 2.2 }) + 16;
    ensure(h + 6);
    const y = doc.y;
    doc.save().roundedRect(L, y, W, h, 4).fillAndStroke(NOTEBG, LINE).restore();
    doc.save().rect(L, y, 3, h).fill(AMBER).restore();
    doc.y = y + 8;
    renderInline(runs, { x: L + 16, width: W - 16, size: 9, color: SUB, lineGap: 2.2 });
    doc.y = Math.max(doc.y, y + h);
    doc.moveDown(0.6);
    continue;
  }

  // metadata lines right under the title (**Document:** ... etc.) → meta box
  if (/^\*\*(Document|What this is|Who it's for):\*\*/.test(line.trim())) {
    // collect consecutive **Key:** value lines
    const metaRows = [];
    while (idx < lines.length && /^\*\*[^*]+:\*\*/.test(lines[idx].trim())) {
      const m = lines[idx].trim().match(/^\*\*([^*]+):\*\*\s*(.*)$/);
      if (m) metaRows.push([m[1].toUpperCase(), m[2]]);
      idx += 1;
    }
    // render as stacked labeled lines (values are long → not a grid)
    ensure(metaRows.length * 16 + 10);
    const y0 = doc.y;
    doc.save().roundedRect(L, y0, W, metaRows.length * 16 + 12, 5).lineWidth(0.75).strokeColor(LINE).stroke().restore();
    let yy = y0 + 8;
    metaRows.forEach(([k, v]) => {
      doc.font(BOLD).fontSize(7).fillColor(FAINT).text(k, L + 12, yy, { width: 90, continued: false });
      doc.font(FONT).fontSize(9).fillColor(INK).text(v, L + 110, yy, { width: W - 122 });
      yy = Math.max(yy + 16, doc.y + 2);
    });
    doc.y = Math.max(yy, y0 + metaRows.length * 16 + 12);
    doc.moveDown(0.7);
    continue;
  }

  // unordered / checkbox list
  const ulMatch = line.match(/^(\s*)-\s+(.*)$/);
  if (ulMatch) {
    while (idx < lines.length) {
      const m = lines[idx].match(/^(\s*)-\s+(.*)$/);
      if (!m) break;
      const indentLvl = Math.floor(m[1].length / 2);
      let content = m[2];
      let bullet = "•";
      let bulletColor = ACCENT;
      const cb = content.match(/^\[([ xX])\]\s+(.*)$/);
      if (cb) {
        const done = cb[1].toLowerCase() === "x";
        bullet = done ? "\u2713" : "\u2610"; // check or ballot box
        bulletColor = done ? ACCENT : FAINT;
        content = cb[2];
      }
      // gather wrapped continuation lines (indented, not a new list item)
      idx += 1;
      while (
        idx < lines.length &&
        lines[idx].trim() !== "" &&
        !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
        !/^#{1,3}\s/.test(lines[idx]) &&
        !lines[idx].trim().startsWith(">") &&
        !lines[idx].includes("|")
      ) {
        content += " " + lines[idx].trim();
        idx += 1;
      }
      const runs = parseInline(content);
      const bx = L + 6 + indentLvl * 14;
      const tx = bx + 14;
      const plain = runs.map((r) => r.text).join("");
      doc.font(FONT).fontSize(9.5);
      const h = doc.heightOfString(plain, { width: R - tx, lineGap: 2.2 });
      ensure(h + 4);
      const y = doc.y;
      doc.font(BOLD).fontSize(9.5).fillColor(bulletColor).text(bullet, bx, y, { width: 12 });
      doc.y = y;
      renderInline(runs, { x: tx, width: R - tx, size: 9.5, color: SUB, lineGap: 2.2 });
      doc.moveDown(0.25);
    }
    doc.moveDown(0.35);
    continue;
  }

  // ordered list
  const olMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
  if (olMatch) {
    while (idx < lines.length) {
      const m = lines[idx].match(/^(\s*)(\d+)\.\s+(.*)$/);
      if (!m) break;
      const num = m[2];
      let content = m[3];
      idx += 1;
      while (
        idx < lines.length &&
        lines[idx].trim() !== "" &&
        !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
        !/^#{1,3}\s/.test(lines[idx]) &&
        !lines[idx].trim().startsWith(">") &&
        !lines[idx].includes("|")
      ) {
        content += " " + lines[idx].trim();
        idx += 1;
      }
      const runs = parseInline(content);
      const bx = L + 4;
      const tx = bx + 20;
      const plain = runs.map((r) => r.text).join("");
      doc.font(FONT).fontSize(9.5);
      const h = doc.heightOfString(plain, { width: R - tx, lineGap: 2.2 });
      ensure(h + 4);
      const y = doc.y;
      doc.font(BOLD).fontSize(9.5).fillColor(ACCENT).text(num + ".", bx, y, { width: 18 });
      doc.y = y;
      renderInline(runs, { x: tx, width: R - tx, size: 9.5, color: SUB, lineGap: 2.2 });
      doc.moveDown(0.25);
    }
    doc.moveDown(0.35);
    continue;
  }

  // paragraph (gather until blank / block start)
  const para = [line];
  idx += 1;
  while (
    idx < lines.length &&
    lines[idx].trim() !== "" &&
    !/^#{1,3}\s/.test(lines[idx]) &&
    !/^---+\s*$/.test(lines[idx].trim()) &&
    !lines[idx].trim().startsWith(">") &&
    !lines[idx].trim().startsWith("```") &&
    !/^(\s*)([-]|\d+\.)\s+/.test(lines[idx]) &&
    !lines[idx].includes("|")
  ) {
    para.push(lines[idx]);
    idx += 1;
  }
  const text = para.join(" ").replace(/\s+/g, " ").trim();
  const runs = parseInline(text);
  const plain = runs.map((r) => r.text).join("");
  doc.font(FONT).fontSize(9.5);
  const h = doc.heightOfString(plain, { width: W, lineGap: 2.2 });
  ensure(h);
  renderInline(runs, { x: L, width: W, size: 9.5, color: SUB, lineGap: 2.2 });
  doc.moveDown(0.55);
}

/* ---------- footers ---------- */
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i);
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const fy = doc.page.height - 42;
  doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(L, fy).lineTo(R, fy).stroke().restore();
  doc.font(FONT).fontSize(7.5).fillColor(FAINT)
    .text("VeriGate Bridge · VG-BRIDGE-WP · rev. A · plan + status; labels change only when wiring is real", L, fy + 6, {
      width: W * 0.78,
      lineBreak: false,
    });
  doc.font(FONT).fontSize(7.5).fillColor(FAINT)
    .text(`Page ${i + 1} of ${range.count}`, R - 120, fy + 6, { width: 120, align: "right", lineBreak: false });
  doc.page.margins.bottom = savedBottom;
}

doc.end();
await new Promise((res) => stream.on("finish", res));
console.log("WROTE " + OUT);

// Emit a sha256 sidecar of the markdown source so the drift-check-exports
// script can detect when the markdown is edited without regenerating the PDF.
const SIDECAR_OUT = path.join(ARTIFACT, "src/data/whitepaperSource.generated.json");
const mdHash = createHash("sha256").update(md, "utf8").digest("hex");
const sidecar = {
  markdownSha256: mdHash,
  generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
};
writeFileSync(SIDECAR_OUT, JSON.stringify(sidecar, null, 2) + "\n", "utf8");
console.log("WROTE sidecar: markdownSha256=" + mdHash);
