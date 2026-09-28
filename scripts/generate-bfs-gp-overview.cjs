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

section("01", "What the team can bring", 132, "Plain-language product guide");

const cards = [
  {
    x: 34, accent: C.cyan, bg: C.cyanBg, tag: "PROJECT WORK", title: "Plan & engineer",
    products: [
      ["Guardian QS", "Tracks nuclear project work, calculations and evidence for human review."],
      ["Forward Plan Engine", "Helps teams spot schedule and cost risks before plans slip."],
      ["Kojie Nuclear Calculator Suite", "Offers engineering calculators and paid report workflows."],
    ],
  },
  {
    x: 279, accent: C.teal, bg: C.tealBg, tag: "ON-SITE", title: "Collect & check",
    products: [
      ["SpiderClaw Standalone", "Runs on customer-owned Linux to collect evidence signals."],
      ["Pen Testing Pi — Pi 2", "Supports authorized, scope-bound OT and ICS assessments."],
      ["GP_RTOS POSIX proof*", "A Linux kit for testing task-governance ideas, not a native RTOS."],
      ["VeriGate evaluation*", "Checks synthetic data and records whether it passed or failed."],
    ],
  },
  {
    x: 524, accent: C.violet, bg: C.violetBg, tag: "GOVERNANCE & DELIVERY", title: "Review & deliver",
    products: [
      ["AI Governance Evidence", "Records review and supporting evidence for AI decisions."],
      ["PCM4 Nucleus Edge", "Provides lossless data handling with controlled codebook trials."],
      ["Guardian CRM", "Organizes federal opportunities and business-development records."],
      ["Sovereign WL Composer", "Helps configure selected GP offerings under a customer brand."],
    ],
  },
];
for (const c of cards) {
  rect(c.x, 165, 234, 254, C.white, 9, C.line);
  rect(c.x, 165, 234, 5, c.accent, 2);
  rect(c.x + 12, 176, c.tag.length > 18 ? 150 : 93, 17, c.bg, 4);
  txt(c.tag, c.x + 17, 181, 150, 7.2, c.accent, "bold");
  txt(c.title, c.x + 12, 197, 207, 12, C.ink, "bold");
  line(c.x + 12, 218, c.x + 222, 218);
  c.products.forEach(([name, explanation], i) => {
    const y = 228 + i * 47;
    rect(c.x + 12, y + 3, 4, 4, c.accent, 2);
    txt(name, c.x + 22, y, 198, 8.2, C.ink, "bold");
    txt(explanation, c.x + 22, y + 13, 196, 7.3, C.muted, "regular", {
      lineBreak: true, height: 32, lineGap: 0,
    });
  });
}

section("02", "How the pieces fit", 429, "Illustrative on-site topology · not a bundled deployment");
rect(34, 462, 724, 73, C.pale, 10);
const nodes = [
  { x: 47, w: 123, accent: C.gold, num: "1", title: "Site & teams", a: "BFS customer context", b: "Field and program data" },
  { x: 191, w: 132, accent: C.teal, num: "2", title: "Local systems", a: "Mac Hub · Linux Edge", b: "Pis / local tools" },
  { x: 344, w: 132, accent: C.cyan, num: "3", title: "GP workflows", a: "Project / engineering", b: "Governed evidence" },
  { x: 497, w: 112, accent: C.violet, num: "4", title: "Human review", a: "Verify & approve", b: "Before reliance" },
  { x: 630, w: 115, accent: C.gold, num: "5", title: "Outputs", a: "Reports / exports", b: "Reviewable records" },
];
for (let i = 0; i < nodes.length; i++) {
  const n = nodes[i];
  rect(n.x, 470, n.w, 57, C.white, 8, C.line);
  rect(n.x + 8, 477, 14, 14, n.accent, 4);
  txt(n.num, n.x + 8, 480, 14, 7.3, C.white, "bold", { align: "center" });
  txt(n.title, n.x + 27, 478, n.w - 33, 8.1, C.ink, "bold");
  txt(n.a, n.x + 8, 497, n.w - 16, 7.1, C.muted);
  txt(n.b, n.x + 8, 508, n.w - 16, 7.1, C.muted);
  if (i < nodes.length - 1) {
    const next = nodes[i + 1];
    line(n.x + n.w + 2, 499, next.x - 5, 499, "#97ABB9", 1.5);
    doc.save().fillColor("#97ABB9").moveTo(next.x - 5, 495).lineTo(next.x, 499).lineTo(next.x - 5, 503).fill().restore();
  }
}

// Boundaries and roles
rect(34, 543, 724, 30, C.navy2, 8);
txt("BFS", 47, 551, 38, 9, "#80E5D7", "bold");
txt("customer programs, domain context & training", 85, 552, 283, 8, C.white);
line(390, 549, 390, 566, "#56708E");
txt("GP", 408, 551, 27, 9, "#86D9F0", "bold");
txt("software, local tools & evidence workflows", 439, 552, 296, 8, C.white);
txt("* Evaluation/proof only. Availability, integration and licensing are separately scoped.", 34, 582, 720, 7.4, C.muted);
txt("Illustrative topology; no automatic compliance or certification implied.  |  Full portfolio: Guardian Posse /products", 34, 594, 724, 7.2, C.muted);
doc.end();