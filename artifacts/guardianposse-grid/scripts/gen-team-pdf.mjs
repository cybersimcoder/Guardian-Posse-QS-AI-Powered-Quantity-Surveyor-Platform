/**
 * Generate the print-optimized Team Capability Matrix PDF from src/data/team.ts.
 *
 * Run from the artifact root:  node scripts/gen-team-pdf.mjs
 * Output: <workspace>/attached_assets/Energration_Team_Capability_Matrix_ENR-TCM-001.pdf
 *
 * The on-page document uses a dark/volt theme (oklch colors) that PDF rasterizers
 * choke on, so this renders a light, ink-friendly copy directly from the data —
 * no browser required. Re-run after editing team.ts to keep the file in sync.
 */
import { readFileSync, writeFileSync, createWriteStream } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";
import esbuild from "esbuild";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARTIFACT = path.resolve(HERE, "..");
const WS = path.resolve(ARTIFACT, "..", "..");
const SRC = path.join(ARTIFACT, "src/data/team.ts");
const OUT = path.join(WS, "attached_assets/Energration_Team_Capability_Matrix_ENR-TCM-001.pdf");

// --- transpile the TS data module (no runtime deps) to ESM and import it ---
const ts = readFileSync(SRC, "utf8");
const js = esbuild.transformSync(ts, { loader: "ts", format: "esm" }).code;
const tmp = path.join(tmpdir(), `_team_${Date.now()}.mjs`);
writeFileSync(tmp, js);
const { TEAM, ARKTOS_TEAM, INCOMING, memberAverage, memberCapabilityCount } = await import(
  "file://" + tmp
);

// --- palette (print-optimized, light) ---
const INK = "#0f172a";
const SUB = "#475569";
const FAINT = "#94a3b8";
const LINE = "#e2e8f0";
const ACCENT = "#15803d";
const AMBER = "#b45309";
const LEVEL_COLOR = { 1: "#64748b", 2: "#0369a1", 3: "#15803d", 4: "#7c3aed" };
const LEVEL_LABEL = { 1: "Working", 2: "Proficient", 3: "Advanced", 4: "Expert" };

const doc = new PDFDocument({
  size: "LETTER",
  margins: { top: 54, bottom: 56, left: 54, right: 54 },
  bufferPages: true,
  info: {
    Title: "Energration Team Capability Matrix — ENR-TCM-001",
    Author: "Energration",
    Subject: "Team Capability Matrix",
  },
});
const stream = createWriteStream(OUT);
doc.pipe(stream);

const L = doc.page.margins.left;
const R = doc.page.width - doc.page.margins.right;
const W = R - L;
const BOT = doc.page.height - doc.page.margins.bottom;

function ensure(space) {
  if (doc.y + space > BOT) doc.addPage();
}
function hr(y, color = LINE) {
  doc.save().lineWidth(0.75).strokeColor(color).moveTo(L, y).lineTo(R, y).stroke().restore();
}
function pill(x, y, text, color) {
  doc.font("Helvetica-Bold").fontSize(7.5);
  const tw = doc.widthOfString(text);
  const w = tw + 12, h = 14;
  doc.save().roundedRect(x, y, w, h, 4).lineWidth(0.75).strokeColor(color).stroke();
  doc.fillColor(color).text(text, x + 6, y + 3.4);
  doc.restore();
  return w;
}

// initials helper mirroring the web app (strips "(nickname)")
function initials(m) {
  if (m.initials) return m.initials;
  return m.name
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// ---------------- masthead ----------------
doc.font("Helvetica-Bold").fontSize(8).fillColor(ACCENT)
  .text("ENERGRATION · DELIVERY INFRASTRUCTURE", L, doc.y);
doc.moveDown(0.5);
doc.font("Helvetica-Bold").fontSize(30).fillColor(INK).text("Team Capability Matrix", { lineGap: 1 });
doc.moveDown(0.3);
doc.font("Helvetica").fontSize(11).fillColor(SUB)
  .text("Who does the work, what they can do, and the basis behind every rating.", { width: W * 0.92 });
doc.moveDown(0.9);

const metaY = doc.y;
const cols = [
  ["DOCUMENT NO.", "ENR-TCM-001"],
  ["REVISION", "rev. A"],
  ["ISSUED", "2026"],
  ["MEMBERS", String(TEAM.length + (ARKTOS_TEAM ? ARKTOS_TEAM.length : 0))],
];
const cw = W / cols.length;
doc.save().roundedRect(L, metaY, W, 40, 5).lineWidth(0.75).strokeColor(LINE).stroke().restore();
cols.forEach((c, i) => {
  const x = L + i * cw;
  if (i > 0) doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(x, metaY + 7).lineTo(x, metaY + 33).stroke().restore();
  doc.font("Helvetica").fontSize(6.5).fillColor(FAINT).text(c[0], x + 12, metaY + 9, { width: cw - 16 });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text(c[1], x + 12, metaY + 20, { width: cw - 16 });
});
doc.y = metaY + 40;
doc.moveDown(1);

doc.font("Helvetica-Bold").fontSize(7).fillColor(FAINT).text("PROFICIENCY SCALE", L, doc.y);
doc.moveDown(0.4);
let lx = L;
const ly = doc.y;
[1, 2, 3, 4].forEach((lv) => {
  lx += pill(lx, ly, `L${lv} · ${LEVEL_LABEL[lv].toUpperCase()}`, LEVEL_COLOR[lv]) + 8;
});
doc.y = ly + 14;
doc.moveDown(0.9);

const noteY = doc.y;
const noteText =
  "How to read this. Proficiency levels are a self-assessment, not a certification or a third-party rating. " +
  "Each dossier is labelled by provenance: résumé-backed entries are grounded in a verifiable career record, while " +
  "self-reported entries reflect a member's stated specialization — and may list real credentials — while full record " +
  "verification is still pending. Every capability lists the basis for its level so claims can be checked, not just asserted.";
doc.font("Helvetica").fontSize(8.5).fillColor(SUB);
const noteH = doc.heightOfString(noteText, { width: W - 24, lineGap: 1.5 }) + 16;
doc.save().roundedRect(L, noteY, W, noteH, 4).fillAndStroke("#f8fafc", LINE).restore();
doc.save().rect(L, noteY, 3, noteH).fill(AMBER).restore();
doc.fillColor(SUB).text(noteText, L + 14, noteY + 8, { width: W - 24, lineGap: 1.5 });
doc.y = noteY + noteH;
doc.moveDown(0.6);

// ---------------- dossiers ----------------
function provenance(m) {
  if (m.basis === "resume") return { text: "RÉSUMÉ-BACKED RECORD", color: ACCENT };
  const has = (m.certifications && m.certifications.length) || (m.education && m.education.length);
  return has
    ? { text: "SELF-REPORTED · CREDENTIALS LISTED", color: AMBER }
    : { text: "SELF-REPORTED · RECORD PENDING", color: AMBER };
}
function metaLine(m) {
  const bits = [];
  if (m.location) bits.push(m.location);
  if (m.clearance) bits.push(m.clearance);
  if (m.yearsExperience) bits.push(`${m.yearsExperience}+ yrs experience`);
  if (m.yearsManagement) bits.push(`${m.yearsManagement}-yr management`);
  if (m.yearsMilitary) bits.push(`${m.yearsMilitary}-yr veteran`);
  return bits.join("  ·  ");
}

function renderDossier(m, idx) {
  ensure(160);
  if (idx > 0) doc.moveDown(0.4);
  const topY = doc.y;

  const pv = provenance(m);
  doc.font("Helvetica-Bold").fontSize(17).fillColor(INK).text(`${initials(m)} · ${m.name}`, L, topY);
  const pvW = doc.font("Helvetica-Bold").fontSize(7.5).widthOfString(pv.text) + 12;
  pill(R - pvW, topY + 3, pv.text, pv.color);

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(ACCENT).text(m.role, L, doc.y + 1, { width: W });
  const ml = metaLine(m);
  if (ml) doc.font("Helvetica").fontSize(8).fillColor(FAINT).text(ml, { width: W });
  doc.moveDown(0.45);

  doc.font("Helvetica").fontSize(9).fillColor(SUB).text(m.summary, { width: W, lineGap: 1.5 });
  doc.moveDown(0.35);
  doc.font("Helvetica-Oblique").fontSize(8).fillColor(FAINT)
    .text(`${memberCapabilityCount(m)} rated capabilities · average level ${memberAverage(m).toFixed(1)} / 4`, { width: W });
  doc.moveDown(0.5);

  if (m.highlights && m.highlights.length) {
    m.highlights.forEach((h) => {
      ensure(26);
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(9).fillColor(ACCENT);
      const mw = Math.max(46, doc.widthOfString(h.metric) + 6);
      doc.text(h.metric, L, y, { width: mw });
      doc.font("Helvetica").fontSize(8.5).fillColor(SUB).text(h.detail, L + mw + 4, y, { width: W - mw - 4, lineGap: 1 });
      doc.y = Math.max(doc.y, y);
      doc.moveDown(0.15);
    });
    doc.moveDown(0.35);
  }

  m.domains.forEach((d) => {
    ensure(40);
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text(d.name, L, doc.y, { width: W });
    doc.moveDown(0.2);
    hr(doc.y);
    doc.moveDown(0.35);
    d.capabilities.forEach((c) => {
      ensure(34);
      const y = doc.y;
      pill(L, y, `L${c.level}`, LEVEL_COLOR[c.level]);
      const tx = L + 34;
      doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(c.name, tx, y + 0.5, { width: W - 34 });
      doc.font("Helvetica").fontSize(8).fillColor(SUB).text(c.evidence, tx, doc.y, { width: W - 34, lineGap: 1.2 });
      doc.moveDown(0.45);
    });
    doc.moveDown(0.25);
  });

  if ((m.certifications && m.certifications.length) || (m.education && m.education.length)) {
    ensure(50);
    if (m.certifications && m.certifications.length) {
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT).text("CERTIFICATIONS", L, doc.y);
      doc.moveDown(0.25);
      m.certifications.forEach((cert) => {
        ensure(14);
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text(cert.name, L, doc.y, { width: W });
      });
      doc.moveDown(0.4);
    }
    if (m.education && m.education.length) {
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT).text("EDUCATION", L, doc.y);
      doc.moveDown(0.25);
      m.education.forEach((e) => {
        ensure(14);
        const line = [e.degree, e.field].filter(Boolean).join(", ") + " — " + e.institution;
        doc.font("Helvetica").fontSize(8.5).fillColor(SUB).text(line, L, doc.y, { width: W });
      });
      doc.moveDown(0.4);
    }
  }

  if (m.coreSkills && m.coreSkills.length) {
    ensure(24);
    doc.font("Helvetica").fontSize(8).fillColor(FAINT)
      .text("Core skills:  " + m.coreSkills.join("  ·  "), L, doc.y, { width: W, lineGap: 1 });
    doc.moveDown(0.4);
  }

  if (m.recognition && m.recognition.length) {
    ensure(24);
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT).text("RECOGNITION", L, doc.y);
    doc.moveDown(0.25);
    m.recognition.forEach((r) => {
      ensure(14);
      doc.font("Helvetica").fontSize(8.5).fillColor(SUB).text("• " + r, L, doc.y, { width: W, lineGap: 1.2 });
    });
    doc.moveDown(0.4);
  }

  doc.moveDown(0.2);
  hr(doc.y, "#cbd5e1");
  doc.moveDown(0.4);
}

TEAM.forEach((m, idx) => renderDossier(m, idx));

if (ARKTOS_TEAM && ARKTOS_TEAM.length) {
  ensure(60);
  doc.moveDown(0.4);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(ACCENT).text("NAMED PARTNER", L, doc.y);
  doc.moveDown(0.2);
  doc.font("Helvetica-Bold").fontSize(16).fillColor(INK).text("Ark-Tos Cybersecurity Team", L, doc.y, { width: W });
  doc.moveDown(0.15);
  doc.font("Helvetica").fontSize(9).fillColor(SUB).text(
    "A separate, named-partner team in the Guardian Posse network — KAIROS agentic AI, offensive cybersecurity and forensics, and federal strategy and capture management.",
    L,
    doc.y,
    { width: W, lineGap: 1.2 },
  );
  doc.moveDown(0.6);
  ARKTOS_TEAM.forEach((m, idx) => renderDossier(m, idx));
}

if (INCOMING && INCOMING.length) {
  ensure(60);
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FAINT).text("JOINING THE ROSTER", L, doc.y);
  doc.moveDown(0.4);
  INCOMING.forEach((m) => {
    ensure(30);
    const y = doc.y;
    doc.save().roundedRect(L, y, W, 26, 5).lineWidth(0.75).dash(3, { space: 2 }).strokeColor(FAINT).stroke().undash().restore();
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(m.name, L + 12, y + 5);
    doc.font("Helvetica").fontSize(8).fillColor(FAINT)
      .text(m.role || "Role to be announced — dossier coming soon.", L + 12, y + 15);
    doc.y = y + 26;
    doc.moveDown(0.3);
  });
}

// ---------------- footers ----------------
const range = doc.bufferedPageRange();
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i);
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0; // keep footer text from auto-adding pages
  const fy = doc.page.height - 40;
  doc.save().lineWidth(0.75).strokeColor(LINE).moveTo(L, fy).lineTo(R, fy).stroke().restore();
  doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
    .text("Energration · Team Capability Matrix · ENR-TCM-001 · rev. A", L, fy + 6, { width: W * 0.7, lineBreak: false });
  doc.font("Helvetica").fontSize(7.5).fillColor(FAINT)
    .text(`Page ${i + 1} of ${range.count}`, R - 120, fy + 6, { width: 120, align: "right", lineBreak: false });
  doc.page.margins.bottom = savedBottom;
}

doc.end();
await new Promise((res) => stream.on("finish", res));
console.log("WROTE " + OUT);
