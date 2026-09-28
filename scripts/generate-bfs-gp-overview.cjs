// Generate a public, one-page portfolio map. Keep claims aligned with /products.
const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");

const out = path.join(__dirname, "../deliverables/BFS-Guardian-Posse-Capability-Map.pdf");
const doc = new PDFDocument({
  size: "LETTER",
  layout: "landscape",
  margins: { top: 0, bottom: 0, left: 0, right: 0 },
  info: {
    Title: "Brown Federal Services × Guardian Posse | Capability Map",
    Author: "Guardian Posse",
    Subject: "Public overview of offerings and illustrative on-site topology",
  },
});
doc.pipe(fs.createWriteStream(out));

const C = {
  navy: "#0B1730", navy2: "#152747", ink: "#15263D", muted: "#4D6076",
  pale: "#F4F7FB", line: "#D9E3ED", white: "#FFFFFF",
  cyan: "#007E9F", teal: "#087D71", gold: "#94611A", violet: "#674F9C",
  cyanBg: "#E8F7FA", tealBg: "#E9F7F3", goldBg: "#FFF5E6", violetBg: "#F2EDFA",
};
const regular = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
const bold = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
doc.registerFont("regular", regular);
doc.registerFont("bold", bold);

function txt(text, x, y, w, size, color = C.ink, weight = "regular", extra = {}) {
  doc.font(weight).fontSize(size).fillColor(color).text(text, x, y, {
    width: w, lineBreak: false, ellipsis: false, ...extra,
  });
}
function rect(x, y, w, h, fill, radius = 0, stroke = null) {
  doc.save();
  if (radius) doc.roundedRect(x, y, w, h, radius);
  else doc.rect(x, y, w, h);
  if (stroke) doc.fillAndStroke(fill, stroke);
  else doc.fill(fill);
  doc.restore();
}
function line(x1, y1, x2, y2, color = C.line, width = 1) {
  doc.save().strokeColor(color).lineWidth(width).moveTo(x1, y1).lineTo(x2, y2).stroke().restore();
}
function section(no, title, y, note) {
  rect(34, y, 27, 22, C.navy, 5);
  txt(no, 34, y + 4, 27, 9, C.white, "bold", { align: "center" });
  txt(title, 70, y + 2, 380, 13, C.ink, "bold");
  if (note) txt(note, 493, y + 6, 265, 7.3, C.muted, "regular", { align: "right" });
}

// Header
rect(0, 0, 792, 121, C.navy);
rect(34, 22, 137, 19, C.navy2, 5);
txt("PUBLIC CAPABILITY MAP", 44, 27, 120, 8.2, "#85DEF0", "bold");
txt("Brown Federal Services", 34, 48, 345, 19, C.white, "bold");
txt("×", 351, 46, 24, 22, "#67D9DC", "bold", { align: "center" });
txt("Guardian Posse", 382, 48, 320, 19, C.white, "bold");
txt("Federal programs, nuclear work and critical infrastructure — from site activity to reviewable evidence.", 34, 84, 720, 10, "#D4E2F0");

section("01", "What the team can bring", 139, "Product families · see catalogue for current availability");

const cards = [
  {
    x: 34, accent: C.cyan, bg: C.cyanBg, tag: "PROJECT WORK", title: "Plan & execute",
    desc: "Project controls and engineering workflows",
    products: ["Guardian QS", "Forward Plan Engine", "Kojie Nuclear Calculator Suite"],
  },
  {
    x: 219, accent: C.teal, bg: C.tealBg, tag: "ON-SITE", title: "Collect & operate",
    desc: "Local tools for customer-owned systems",
    products: ["SpiderClaw Standalone", "Pen Testing Pi — Pi 2", "GP_RTOS POSIX proof*"],
  },
  {
    x: 404, accent: C.violet, bg: C.violetBg, tag: "ASSURANCE", title: "Review & evidence",
    desc: "Governed decisions and inspection trails",
    products: ["AI Governance Evidence", "VeriGate evaluation*", "PCM4 Nucleus Edge"],
  },
  {
    x: 589, accent: C.gold, bg: C.goldBg, tag: "DELIVERY", title: "Coordinate & adapt",
    desc: "Federal engagement and branded delivery",
    products: ["Guardian CRM", "Sovereign WL Composer", "BFS program context & training"],
  },
];
for (const c of cards) {
  rect(c.x, 177, 169, 179, C.white, 9, C.line);
  rect(c.x, 177, 169, 5, c.accent, 2);
  rect(c.x + 12, 191, 83, 17, c.bg, 4);
  txt(c.tag, c.x + 17, 196, 74, 7.2, c.accent, "bold");
  txt(c.title, c.x + 12, 218, 146, 12.3, C.ink, "bold");
  txt(c.desc, c.x + 12, 239, 146, 8.1, C.muted);
  line(c.x + 12, 268, c.x + 157, 268);
  c.products.forEach((p, i) => {
    rect(c.x + 12, 282 + i * 22, 4, 4, c.accent, 2);
    txt(p, c.x + 22, 278 + i * 22, 137, 8.1, C.ink, "bold");
  });
}

section("02", "How the pieces fit", 378, "Illustrative on-site topology · not a bundled deployment");
rect(34, 414, 724, 103, C.pale, 10);
const nodes = [
  { x: 47, w: 123, accent: C.gold, num: "1", title: "Site & teams", a: "BFS customer context", b: "Field and program data" },
  { x: 191, w: 132, accent: C.teal, num: "2", title: "Local systems", a: "Mac Hub · Linux Edge", b: "Pis / local tools" },
  { x: 344, w: 132, accent: C.cyan, num: "3", title: "GP workflows", a: "Project / engineering", b: "Governed evidence" },
  { x: 497, w: 112, accent: C.violet, num: "4", title: "Human review", a: "Verify & approve", b: "Before reliance" },
  { x: 630, w: 115, accent: C.gold, num: "5", title: "Outputs", a: "Reports / exports", b: "Audit-ready records" },
];
for (let i = 0; i < nodes.length; i++) {
  const n = nodes[i];
  rect(n.x, 426, n.w, 80, C.white, 8, C.line);
  rect(n.x + 9, 435, 16, 16, n.accent, 4);
  txt(n.num, n.x + 9, 438, 16, 8, C.white, "bold", { align: "center" });
  txt(n.title, n.x + 9, 457, n.w - 18, 9.1, C.ink, "bold");
  txt(n.a, n.x + 9, 476, n.w - 18, 7.4, C.muted);
  txt(n.b, n.x + 9, 489, n.w - 18, 7.4, C.muted);
  if (i < nodes.length - 1) {
    const next = nodes[i + 1];
    const mid = n.x + n.w + (next.x - n.x - n.w) / 2;
    line(n.x + n.w + 2, 466, next.x - 5, 466, "#97ABB9", 1.5);
    doc.save().fillColor("#97ABB9").moveTo(next.x - 5, 462).lineTo(next.x, 466).lineTo(next.x - 5, 470).fill().restore();
  }
}

// Boundaries and roles
rect(34, 530, 724, 47, C.navy2, 8);
txt("BFS", 47, 539, 38, 9.6, "#80E5D7", "bold");
txt("customer programs, domain context & adoption", 85, 540, 283, 8.3, C.white);
line(390, 538, 390, 569, "#56708E");
txt("GP", 408, 539, 27, 9.6, "#86D9F0", "bold");
txt("software, local tools & evidence workflows", 439, 540, 296, 8.3, C.white);
txt("* Evaluation/proof scope only. Product availability, integration and licensing are separately scoped.", 34, 588, 720, 7.6, C.muted);
txt("Architecture is illustrative; no automatic compliance or certification is implied.  |  Full portfolio: Guardian Posse /products", 34, 599, 724, 7.3, C.muted);
doc.end();