/**
 * Generate USPTO-compliant black-and-white patent DRAWING PDFs for every packet
 * in patent-filing/.
 *
 * Run from this artifact root:  node scripts/gen-patent-drawings.mjs
 * (or: pnpm --filter @workspace/guardianposse-grid run gen:patent-drawings)
 *
 * INPUT   patent-filing/drawings/specs/NN-slug.mjs   (one declarative spec per patent)
 * OUTPUT  patent-filing/applications/NN-slug-drawings.pdf
 *
 * The tooling lives here only because pdfkit is already a dependency of this
 * artifact (it backs gen-bridge-whitepaper-pdf.mjs). The drawing CONTENT lives
 * under patent-filing/drawings/specs so it stays with the patent packets.
 *
 * Compliance target — 37 CFR 1.84 (utility drawings):
 *   - Letter sheet (8.5 x 11 in = 612 x 792 pt); margins top/left >= 2.5cm,
 *     right >= 1.5cm, bottom >= 1.0cm. We use a conservative sight area.
 *   - Solid black lines on a white background; no color, no gray, no shading.
 *   - Reference characters / legend text rendered at >= 1/8 inch (9 pt).
 *   - Figures numbered consecutively as "FIG. N".
 *   - Identifying header (inventor + docket + sheet count) kept inside the top
 *     margin, which 37 CFR 1.84(c) permits.
 *
 * HONESTY: these are line-art figures only. Box/step text is taken from the
 * packet's own specification (Brief Description + Detailed Description). No
 * figure asserts that anything is "built", "certified", or "tested".
 */
import { readdirSync, createWriteStream, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../..");
const SPECS_DIR = path.resolve(ROOT, "patent-filing/drawings/specs");
const OUT_DIR = path.resolve(ROOT, "patent-filing/applications");

// --- page geometry (letter, 37 CFR 1.84 margins) ---
const PAGE_W = 612;
const PAGE_H = 792;
const M = { top: 72, left: 72, right: 43, bottom: 36 };
const SIGHT = {
  x: M.left,
  y: M.top,
  w: PAGE_W - M.left - M.right,
  h: PAGE_H - M.top - M.bottom,
};
const FIG_LABEL_H = 50; // reserved at the bottom of the sight for "FIG. N" + caption
const AREA = { x: SIGHT.x, y: SIGHT.y, w: SIGHT.w, h: SIGHT.h - FIG_LABEL_H };

const BLACK = "#000000";

// 37 CFR 1.84(p)(3): numbers, letters, and reference characters must be at least
// 1/8 inch (0.32 cm) high — i.e. >= 9 pt. Enforce this floor on EVERY text path so
// no spec value (or renderer default) can emit illegible, examiner-objectionable
// lettering. clampPt() is the single choke point for that guarantee.
const MIN_PT = 9;
const clampPt = (pt) => Math.max(MIN_PT, Number(pt) || MIN_PT);

// Embed DejaVu Sans (a system Unicode TTF) so math/Greek glyphs used by the
// specs render correctly: -> != <= >= Φ Ω Ψ − ‖ ⊕ etc. Built-in PDF Helvetica
// (WinAnsi) cannot draw these. Fall back to Helvetica if the TTF is absent.
const DEJAVU = {
  reg: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  bold: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  obl: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
};
const HAS_DEJAVU = existsSync(DEJAVU.reg);
let FONT = "Helvetica";
let BOLD = "Helvetica-Bold";
let ITAL = "Helvetica-Oblique";
if (HAS_DEJAVU) {
  FONT = "Body";
  BOLD = "BodyBold";
  ITAL = "BodyItal";
}

function registerFonts(doc) {
  if (!HAS_DEJAVU) return;
  doc.registerFont("Body", DEJAVU.reg);
  doc.registerFont("BodyBold", existsSync(DEJAVU.bold) ? DEJAVU.bold : DEJAVU.reg);
  doc.registerFont("BodyItal", existsSync(DEJAVU.obl) ? DEJAVU.obl : DEJAVU.reg);
}

// --- normalized (0..100) -> point mappers (origin = top-left of figure area) ---
const NX = (x) => AREA.x + (x / 100) * AREA.w;
const NY = (y) => AREA.y + (y / 100) * AREA.h;
const NW = (w) => (w / 100) * AREA.w;
const NH = (h) => (h / 100) * AREA.h;

function applyDash(doc, op) {
  if (op && op.dash) doc.dash(3, { space: 2.5 });
}

function arrowHead(doc, x, y, angle, size = 6) {
  doc
    .save()
    .fillColor(BLACK)
    .moveTo(x, y)
    .lineTo(x - size * Math.cos(angle - Math.PI / 7), y - size * Math.sin(angle - Math.PI / 7))
    .lineTo(x - size * Math.cos(angle + Math.PI / 7), y - size * Math.sin(angle + Math.PI / 7))
    .closePath()
    .fill()
    .restore();
}

// point on the border of an axis-aligned box (center cx,cy; half-extents hw,hh)
// along the direction toward (tx,ty)
function borderPoint(cx, cy, hw, hh, tx, ty) {
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return [cx + dx * scale, cy + dy * scale];
}

function wrappedCentered(doc, text, x, y, w, h, size = 9, bold = false) {
  doc.save().fillColor(BLACK).font(bold ? BOLD : FONT).fontSize(clampPt(size));
  const pad = 5;
  const tw = w - pad * 2;
  const th = doc.heightOfString(text, { width: tw, align: "center" });
  const ty = y + Math.max(2, (h - th) / 2);
  doc.text(text, x + pad, ty, { width: tw, align: "center", lineGap: 1 });
  doc.restore();
}

function drawCylinder(doc, x, y, w, h) {
  const ry = Math.min(h * 0.16, 8);
  doc.save().lineWidth(1.1).strokeColor(BLACK);
  // body sides
  doc.moveTo(x, y + ry).lineTo(x, y + h - ry).stroke();
  doc.moveTo(x + w, y + ry).lineTo(x + w, y + h - ry).stroke();
  // bottom arc
  doc.moveTo(x, y + h - ry);
  doc.bezierCurveTo(x, y + h - ry + ry * 1.34, x + w, y + h - ry + ry * 1.34, x + w, y + h - ry).stroke();
  // top ellipse
  doc.ellipse(x + w / 2, y + ry, w / 2, ry).stroke();
  doc.restore();
}

function drawNode(doc, n) {
  const cx = NX(n.x);
  const cy = NY(n.y);
  const w = NW(n.w);
  const h = NH(n.h);
  const x = cx - w / 2;
  const y = cy - h / 2;
  const shape = n.shape || "rect";
  // Primary inventive element: draw outer double-border first (3 pt gap)
  if (n.primary) {
    doc.save().lineWidth(1.0).strokeColor(BLACK);
    if (shape === "rect" || shape === "roundrect")
      doc.rect(x - 4, y - 4, w + 8, h + 8).stroke();
    doc.restore();
  }
  // Bold nodes use a heavier stroke so the inventive element stands out clearly
  const lw = n.bold ? 2.5 : (n.lw || 1.1);
  doc.save().lineWidth(lw).strokeColor(BLACK);
  if (shape === "rect") doc.rect(x, y, w, h).stroke();
  else if (shape === "roundrect") doc.roundedRect(x, y, w, h, 6).stroke();
  else if (shape === "diamond")
    doc.moveTo(cx, y).lineTo(x + w, cy).lineTo(cx, y + h).lineTo(x, cy).closePath().stroke();
  else if (shape === "ellipse") doc.ellipse(cx, cy, w / 2, h / 2).stroke();
  else if (shape === "cylinder") {
    doc.restore();
    drawCylinder(doc, x, y, w, h);
    doc.save();
  } else doc.rect(x, y, w, h).stroke();
  doc.restore();
  if (n.text) wrappedCentered(doc, n.text, x, y, w, h, n.size || 9, n.bold);
}

function drawEdge(doc, byId, e) {
  const a = byId[e.from];
  const b = byId[e.to];
  if (!a || !b) throw new Error(`edge references unknown node: ${e.from} -> ${e.to}`);
  const ax = NX(a.x);
  const ay = NY(a.y);
  const bx = NX(b.x);
  const by = NY(b.y);
  const ahw = NW(a.w) / 2;
  const ahh = NH(a.h) / 2;
  const bhw = NW(b.w) / 2;
  const bhh = NH(b.h) / 2;

  const via = (e.points || []).map(([px, py]) => [NX(px), NY(py)]);
  const firstTarget = via.length ? via[0] : [bx, by];
  const lastTarget = via.length ? via[via.length - 1] : [ax, ay];
  const p1 = borderPoint(ax, ay, ahw, ahh, firstTarget[0], firstTarget[1]);
  const p2 = borderPoint(bx, by, bhw, bhh, lastTarget[0], lastTarget[1]);

  const pts = [p1, ...via, p2];
  doc.save().lineWidth(e.lw || 1).strokeColor(BLACK);
  applyDash(doc, e);
  doc.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) doc.lineTo(pts[i][0], pts[i][1]);
  doc.stroke();
  doc.restore();

  const head = e.arrow || "end";
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const first = pts[0];
  const second = pts[1];
  if (head === "end" || head === "both")
    arrowHead(doc, last[0], last[1], Math.atan2(last[1] - prev[1], last[0] - prev[0]));
  if (head === "both")
    arrowHead(doc, first[0], first[1], Math.atan2(first[1] - second[1], first[0] - second[0]));

  if (e.label) {
    const mid = pts[Math.floor(pts.length / 2)];
    const mPrev = pts[Math.floor(pts.length / 2) - 1] || pts[0];
    const lx = (mid[0] + mPrev[0]) / 2;
    const ly = (mid[1] + mPrev[1]) / 2;
    doc.save().font(BOLD).fontSize(clampPt(8.5)).fillColor(BLACK);
    const lh = doc.currentLineHeight();
    const lw = doc.widthOfString(e.label) + 6;
    doc.fillColor("#ffffff").rect(lx - lw / 2, ly - lh / 2, lw, lh).fill();
    doc.fillColor(BLACK).text(e.label, lx - lw / 2, ly - lh / 2 + 1, { width: lw, align: "center" });
    doc.restore();
  }
}

function drawOp(doc, op) {
  doc.save().lineWidth(op.lw || 1).strokeColor(BLACK).fillColor(BLACK);
  switch (op.op) {
    case "line":
      applyDash(doc, op);
      doc.moveTo(NX(op.x1), NY(op.y1)).lineTo(NX(op.x2), NY(op.y2)).stroke();
      break;
    case "arrow": {
      const x1 = NX(op.x1);
      const y1 = NY(op.y1);
      const x2 = NX(op.x2);
      const y2 = NY(op.y2);
      applyDash(doc, op);
      doc.moveTo(x1, y1).lineTo(x2, y2).stroke();
      arrowHead(doc, x2, y2, Math.atan2(y2 - y1, x2 - x1));
      break;
    }
    case "rect": {
      const x = NX(op.x);
      const y = NY(op.y);
      const w = NW(op.w);
      const h = NH(op.h);
      (op.round ? doc.roundedRect(x, y, w, h, 5) : doc.rect(x, y, w, h)).stroke();
      if (op.text) wrappedCentered(doc, op.text, x, y, w, h, op.size || 9, op.bold);
      break;
    }
    case "ellipse":
      doc.ellipse(NX(op.cx), NY(op.cy), NW(op.rx), NH(op.ry)).stroke();
      break;
    case "diamond": {
      const cx = NX(op.x);
      const cy = NY(op.y);
      const w = NW(op.w);
      const h = NH(op.h);
      doc.moveTo(cx, cy - h / 2).lineTo(cx + w / 2, cy).lineTo(cx, cy + h / 2).lineTo(cx - w / 2, cy).closePath().stroke();
      if (op.text) wrappedCentered(doc, op.text, cx - w / 2, cy - h / 2, w, h, clampPt(op.size || 8.5), op.bold);
      break;
    }
    case "text":
      doc
        .font(op.bold ? BOLD : op.ital ? ITAL : FONT)
        .fontSize(clampPt(op.size || 9))
        .fillColor(BLACK)
        .text(op.text, NX(op.x), NY(op.y), { width: op.w ? NW(op.w) : 320, align: op.align || "left", lineGap: 1 });
      break;
    case "polyline": {
      const p = op.pts.map(([a, b]) => [NX(a), NY(b)]);
      applyDash(doc, op);
      doc.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) doc.lineTo(p[i][0], p[i][1]);
      if (op.close) doc.closePath();
      doc.stroke();
      break;
    }
    case "curve": {
      const p = op.pts.map(([a, b]) => [NX(a), NY(b)]);
      doc.moveTo(p[0][0], p[0][1]);
      for (let i = 0; i < p.length - 1; i++) {
        const xc = (p[i][0] + p[i + 1][0]) / 2;
        const yc = (p[i][1] + p[i + 1][1]) / 2;
        doc.quadraticCurveTo(p[i][0], p[i][1], xc, yc);
      }
      doc.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
      doc.stroke();
      break;
    }
    default:
      throw new Error(`unknown draw op: ${op.op}`);
  }
  doc.restore();
}

function renderFigure(doc, spec, fig, index, total) {
  // ── Header (inside top margin — 37 CFR 1.84(c)) ──────────────────────────
  // Row 1: inventor · docket  |  Sheet N of M
  doc.font(FONT).fontSize(clampPt(8)).fillColor(BLACK);
  doc.text(
    `${spec.inventor || "Inventor: James Michael Collins"}  ·  ${spec.docket || ""}`.trim(),
    M.left, 28, { width: SIGHT.w * 0.66, align: "left" }
  );
  doc.text(`Sheet ${index + 1} of ${total}`, M.left, 28, { width: SIGHT.w, align: "right" });

  // Row 2: patent short title (helps auditor identify the packet on every sheet)
  if (spec.shortTitle) {
    const st = spec.shortTitle.length > 90
      ? spec.shortTitle.slice(0, 87) + "…"
      : spec.shortTitle;
    doc.font(BOLD).fontSize(clampPt(9)).fillColor(BLACK);
    doc.text(st, M.left, 42, { width: SIGHT.w, align: "center" });
  }

  // ── Figure content ────────────────────────────────────────────────────────
  const byId = {};
  for (const n of fig.nodes || []) byId[n.id] = n;
  for (const e of fig.edges || []) drawEdge(doc, byId, e);
  for (const n of fig.nodes || []) drawNode(doc, n);
  for (const op of fig.draw || []) drawOp(doc, op);

  // ── Footer: "FIG. N" + optional figure caption ───────────────────────────
  const figLabelY = AREA.y + AREA.h + 8;
  doc.font(BOLD).fontSize(13).fillColor(BLACK)
     .text(`FIG. ${fig.n}`, SIGHT.x, figLabelY, { width: AREA.w, align: "center" });

  // Figure caption (short description of what this sheet proves/shows)
  if (fig.caption) {
    doc.font(FONT).fontSize(clampPt(9)).fillColor(BLACK)
       .text(fig.caption, SIGHT.x, figLabelY + 18, { width: AREA.w, align: "center" });
  }
}

function renderSpec(spec) {
  return new Promise((resolve, reject) => {
    const out = path.join(OUT_DIR, `${spec.slug}-drawings.pdf`);
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: M.top, bottom: M.bottom, left: M.left, right: M.right },
      bufferPages: true,
      info: {
        Title: `${spec.title} — Drawings`,
        Author: spec.inventor || "James Michael Collins",
        Subject: "Patent application drawings (37 CFR 1.84 black-and-white line art)",
      },
    });
    const stream = createWriteStream(out);
    doc.pipe(stream);
    registerFonts(doc);
    const total = spec.figures.length;
    spec.figures.forEach((fig, i) => {
      if (i > 0) doc.addPage();
      renderFigure(doc, spec, fig, i, total);
    });
    doc.end();
    stream.on("finish", () => resolve({ out, sheets: total }));
    stream.on("error", reject);
  });
}

async function main() {
  if (!existsSync(SPECS_DIR)) {
    console.error(`No specs directory at ${SPECS_DIR}`);
    process.exit(1);
  }
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  // Optional slug filter (argv[2]) so a single packet can be regenerated in
  // isolation, e.g. `node scripts/gen-patent-drawings.mjs 07-lcra`. This avoids
  // concurrent processes racing on every PDF when packets are built in parallel.
  const only = process.argv[2];
  const files = readdirSync(SPECS_DIR)
    .filter((f) => f.endsWith(".mjs"))
    .filter((f) => !only || f.replace(/\.mjs$/, "") === only)
    .sort();
  if (!files.length) {
    console.error(`No spec files (*.mjs) in ${SPECS_DIR}`);
    process.exit(1);
  }
  let ok = 0;
  for (const f of files) {
    const mod = await import(pathToFileURL(path.join(SPECS_DIR, f)).href);
    const spec = mod.default;
    if (!spec || !Array.isArray(spec.figures) || !spec.slug) {
      console.error(`  SKIP ${f}: missing default export { slug, title, figures }`);
      continue;
    }
    const { out, sheets } = await renderSpec(spec);
    console.log(`  OK   ${spec.slug}: ${sheets} sheet(s) -> ${path.relative(ROOT, out)}`);
    ok++;
  }
  console.log(`\nGenerated ${ok} drawing PDF(s) from ${files.length} spec file(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
