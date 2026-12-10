// Guardian Posse LLC — Executive Briefing PPTX Generator
// Generates a standalone PPTX from slide content.
// Run: node artifacts/guardianposse-grid/scripts/gen-exec-deck.mjs

import PptxGenJS from "pptxgenjs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "../../../.local/outputs");
mkdirSync(OUT_DIR, { recursive: true });

// ── Brand tokens ────────────────────────────────────────────────────────────
const BG       = "06192D";
const GOLD     = "E2B33C";
const BLUE     = "4F7FFF";
const PURPLE   = "7C6BF0";
const CARD     = "0A2240";
const WHITE    = "FFFFFF";
const MUTED    = "99AABB";
const RED_SOFT = "FF8F8F";

const FONT = "Inter";

// ── Shared helpers ───────────────────────────────────────────────────────────
function slide(pres, layout = "LAYOUT_WIDE") {
  const s = pres.addSlide();
  s.background = { color: BG };
  return s;
}

function addLogo(s) {
  s.addShape(pres.ShapeType.roundRect, { x: 0.3, y: 0.18, w: 0.28, h: 0.28, rectRadius: 0.05, fill: { color: GOLD }, line: { color: GOLD } });
  s.addText("GP", { x: 0.3, y: 0.18, w: 0.28, h: 0.28, fontSize: 8, bold: true, color: BG, align: "center", valign: "middle" });
  s.addText("Guardian Posse LLC", { x: 0.65, y: 0.18, w: 2.5, h: 0.28, fontSize: 10, bold: true, color: WHITE, fontFace: FONT });
}

function addFolio(s, n, total) {
  s.addText("CONFIDENTIAL — GUARDIAN POSSE LLC — 2026", { x: 0.3, y: 6.9, w: 5.5, h: 0.22, fontSize: 7, color: "445566", fontFace: FONT, align: "left" });
  s.addText(`${String(n).padStart(2,"0")} / ${String(total).padStart(2,"0")}`, { x: 8.5, y: 6.9, w: 1.2, h: 0.22, fontSize: 7, color: "445566", fontFace: FONT, align: "right" });
}

function pill(s, label, x, y, color = GOLD) {
  s.addText(label, {
    x, y, w: "auto", h: 0.22,
    fontSize: 7, bold: true, color, fontFace: FONT,
    align: "center", valign: "middle",
    fill: { color: BG },
    line: { color, width: 0.75 },
    shape: pres.ShapeType.roundRect,
    rectRadius: 0.06,
  });
}

function card(s, x, y, w, h, borderColor = GOLD) {
  s.addShape(pres.ShapeType.rect, { x, y, w, h, fill: { color: CARD }, line: { color: borderColor, width: 0.5 } });
}

function bigStat(s, value, label, x, y, w, h, valueColor = GOLD, borderColor = GOLD) {
  card(s, x, y, w, h, borderColor);
  s.addText(value, { x, y: y + 0.12, w, h: h * 0.5, fontSize: 32, bold: true, color: valueColor, fontFace: FONT, align: "center" });
  s.addText(label, { x, y: y + h * 0.55, w, h: h * 0.38, fontSize: 9, color: MUTED, fontFace: FONT, align: "center", valign: "middle" });
}

function bullet(s, text, x, y, w, accentColor = GOLD) {
  s.addShape(pres.ShapeType.rect, { x, y: y + 0.04, w: 0.05, h: 0.14, fill: { color: accentColor }, line: { color: accentColor } });
  s.addText(text, { x: x + 0.12, y, w: w - 0.12, h: 0.22, fontSize: 9.5, color: "DDEEEE", fontFace: FONT, valign: "middle" });
}

function rowCard(s, title, desc, x, y, w, accentColor = GOLD) {
  s.addShape(pres.ShapeType.rect, { x, y, w, h: 0.68, fill: { color: CARD }, line: { color: "112233", width: 0.3 } });
  s.addShape(pres.ShapeType.rect, { x, y, w: 0.05, h: 0.68, fill: { color: accentColor }, line: { color: accentColor } });
  s.addText(title, { x: x + 0.1, y: y + 0.05, w: w - 0.2, h: 0.25, fontSize: 10, bold: true, color: WHITE, fontFace: FONT });
  s.addText(desc,  { x: x + 0.1, y: y + 0.3,  w: w - 0.2, h: 0.33, fontSize: 8.5, color: MUTED, fontFace: FONT });
}

// ── Create presentation ───────────────────────────────────────────────────────
const pres = new PptxGenJS();
pres.layout = "LAYOUT_WIDE"; // 13.33 × 7.5
pres.title = "Guardian Posse LLC — Executive Briefing 2026";
pres.author = "Guardian Posse LLC";
pres.company = "Guardian Posse LLC";
pres.subject = "Hardware-Rooted AI Governance — Nucleus · PCM^RTOS · VeriGate V3";

const TOTAL = 18;

// ── Slide 1: Title ────────────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);
  s.addText("July 2026", { x: 10.5, y: 0.18, w: 2.5, h: 0.22, fontSize: 9, color: "445566", fontFace: FONT, align: "right" });

  s.addText("EXECUTIVE BRIEFING — CONFIDENTIAL", {
    x: 3.2, y: 1.3, w: 6.9, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });

  s.addText("Hardware-Rooted\nAI Governance", {
    x: 1.5, y: 1.8, w: 9.8, h: 2.4,
    fontSize: 56, bold: true, color: WHITE, fontFace: FONT, align: "center",
    lineSpacingMultiple: 1.0,
    paraSpaceBefore: 0,
  });
  // "AI Governance" in gold — approximate via second text
  s.addText("AI Governance", {
    x: 1.5, y: 2.9, w: 9.8, h: 1.2,
    fontSize: 56, bold: true, color: GOLD, fontFace: FONT, align: "center",
  });

  s.addText("Nucleus · PCM^RTOS · VeriGate V3 · Compliance Portal\nFrom silicon decision to court-admissible record — at kernel speed.", {
    x: 2.0, y: 4.3, w: 9.0, h: 0.7,
    fontSize: 13, color: MUTED, fontFace: FONT, align: "center",
    lineSpacingMultiple: 1.4,
  });

  // Credential pills
  const pills = ["504 Patents Filed", "CMMC L2 Ready", "FIPS 140-3", "NIST AI RMF"];
  pills.forEach((p, i) => {
    const colors = [GOLD, BLUE, BLUE, PURPLE];
    s.addText(p, {
      x: 1.2 + i * 2.5, y: 5.2, w: 2.3, h: 0.26,
      fontSize: 8, bold: true, color: colors[i], fontFace: FONT, align: "center",
      fill: { color: BG }, line: { color: colors[i], width: 0.5 },
      shape: pres.ShapeType.roundRect, rectRadius: 0.06,
    });
  });

  addFolio(s, 1, TOTAL);
}

// ── Slide 2: The Problem ────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("THE PROBLEM", {
    x: 0.5, y: 0.8, w: 3, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });

  s.addText("AI is deployed.\nAccountability is not.", {
    x: 0.4, y: 1.2, w: 5.2, h: 1.8,
    fontSize: 34, bold: true, color: WHITE, fontFace: FONT,
    lineSpacingMultiple: 1.1,
  });

  s.addText("Every unverified AI decision in critical infrastructure is an unresolved liability — legal, operational, and national security.", {
    x: 0.4, y: 3.2, w: 5.4, h: 0.9,
    fontSize: 11, color: MUTED, fontFace: FONT,
    lineSpacingMultiple: 1.4,
  });

  bigStat(s, "$4.88M",   "Average data breach cost\n(IBM 2024)",                 6.2, 0.9, 3.2, 1.4, RED_SOFT, "FF5F5F");
  bigStat(s, "$500B+",   "DOE nuclear decommissioning backlog —\nzero verified receipts", 6.2, 2.5, 3.2, 1.4, GOLD, GOLD);
  bigStat(s, "$500K",    "Average CMMC readiness cost\nper DIB contractor",      6.2, 4.1, 3.2, 1.4, BLUE, BLUE);

  addFolio(s, 2, TOTAL);
}

// ── Slide 3: Four Pillars ──────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("THE PLATFORM", {
    x: 4.7, y: 0.6, w: 3.9, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Guardian Posse — Four Pillars", { x: 0.5, y: 1.1, w: 12.3, h: 0.6, fontSize: 30, bold: true, color: WHITE, fontFace: FONT, align: "center" });
  s.addText("One integrated governance stack. Every layer owned by Guardian Posse LLC.", { x: 1, y: 1.75, w: 11.3, h: 0.3, fontSize: 11, color: MUTED, fontFace: FONT, align: "center" });

  const pillars = [
    { n:"01", title:"Nucleus", sub:"504-Patent Portfolio", desc:"Every invention Guardian Posse has filed — AI governance, codec, RTOS, cross-domain sovereignty.", color: GOLD },
    { n:"02", title:"PCM^RTOS", sub:"Governance Kernel", desc:"Cryptographic receipt stamped on every AI decision before it leaves the chip — at kernel interrupt speed.", color: BLUE },
    { n:"03", title:"VeriGate V3", sub:"5-Family Verification", desc:"Independent re-derivation of AI output identity. Fails closed. Never trusts a self-reported receipt.", color: PURPLE },
    { n:"04", title:"Compliance", sub:"gpcybersecurity.com", desc:"CMMC L2 · NIST AI RMF · EU AI Act · 10 CFR 73.54. Machine-readable audit packages, portal-delivered.", color: GOLD },
  ];

  pillars.forEach((p, i) => {
    const x = 0.3 + i * 3.2;
    s.addShape(pres.ShapeType.rect, { x, y: 2.25, w: 3.05, h: 4.4, fill: { color: CARD }, line: { color: p.color, width: 0.75 } });
    s.addText(p.n,    { x, y: 2.35, w: 3.05, h: 0.25, fontSize: 8, bold: true, color: p.color, fontFace: FONT, align: "center" });
    s.addText(p.title,{ x, y: 2.7,  w: 3.05, h: 0.5,  fontSize: 22, bold: true, color: WHITE, fontFace: FONT, align: "center" });
    s.addText(p.sub,  { x, y: 3.3,  w: 3.05, h: 0.3,  fontSize: 10, bold: true, color: p.color, fontFace: FONT, align: "center" });
    s.addText(p.desc, { x: x + 0.15, y: 3.75, w: 2.75, h: 2.6, fontSize: 9.5, color: MUTED, fontFace: FONT, align: "left", lineSpacingMultiple: 1.4 });
  });

  addFolio(s, 3, TOTAL);
}

// ── Slide 4: Nucleus ───────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("NUCLEUS", {
    x: 0.4, y: 0.75, w: 2, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("504 Filed Inventions.\nOne Portfolio.", { x: 0.4, y: 1.15, w: 5.0, h: 1.5, fontSize: 34, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1 });
  s.addText("AI Governance", { x: 0.4, y: 2.0, w: 5.0, h: 0.55, fontSize: 34, bold: true, color: GOLD, fontFace: FONT });
  s.addText("28 initial applications filed July 7, 2026 with the USPTO.\nPortfolio expands with every new governance composition.", { x: 0.4, y: 2.8, w: 5.0, h: 0.7, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  const rows = [
    { label: "AI Governance & Model Lifecycle",   count: "68 inventions" },
    { label: "Video Codec Governance",             count: "52 inventions" },
    { label: "RTOS Compliance & Kernel Speed",     count: "44 inventions" },
    { label: "Drone / UAS Domain Sovereignty",     count: "32 inventions" },
    { label: "Maritime Operations Governance",     count: "28 inventions" },
    { label: "ISR Intelligence & Cross-Domain",    count: "36 inventions" },
    { label: "Post-Quantum & Zero-Knowledge",      count: "48 inventions" },
    { label: "Federated & Human Oversight",        count: "40 inventions" },
    { label: "Legal AI & Compliance Bridge",       count: "24 inventions" },
    { label: "Supply Chain & Lifecycle Evidence",  count: "132 inventions" },
  ];

  rows.forEach((r, i) => {
    const y = 0.72 + i * 0.6;
    s.addShape(pres.ShapeType.rect, { x: 5.7, y, w: 7.0, h: 0.52, fill: { color: "0D1E35" }, line: { color: "1A3050", width: 0.3 } });
    s.addShape(pres.ShapeType.rect, { x: 5.7, y, w: 0.05, h: 0.52, fill: { color: GOLD }, line: { color: GOLD } });
    s.addText(r.label, { x: 5.85, y: y + 0.07, w: 5.4, h: 0.35, fontSize: 9.5, color: "CCDDEE", fontFace: FONT });
    s.addText(r.count, { x: 11.3, y: y + 0.07, w: 1.3, h: 0.35, fontSize: 9.5, bold: true, color: GOLD, fontFace: FONT, align: "right" });
  });

  addFolio(s, 4, TOTAL);
}

// ── Slide 5: PCM^RTOS ─────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("PCM^RTOS", {
    x: 0.4, y: 0.75, w: 2.3, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Governance at Kernel Speed", { x: 0.4, y: 1.1, w: 9, h: 0.55, fontSize: 30, bold: true, color: WHITE, fontFace: FONT });
  s.addText("A receipt is stamped on every AI decision before it leaves the chip — at kernel interrupt speed.", { x: 0.4, y: 1.7, w: 8.5, h: 0.35, fontSize: 11, color: MUTED, fontFace: FONT });

  const steps = [
    { n:"01", title:"Inference fires",       desc:"The AI model produces an output inside the RTOS task scheduler." },
    { n:"02", title:"PCM^RTOS intercepts",   desc:"The governance kernel captures the output before any network transmission." },
    { n:"03", title:"CRTA chain stamp",      desc:"HMAC-SHA-256 over {codebookId, version, bits, sequence, prevTag} — one unique tag per decision." },
    { n:"04", title:"Receipt bound to chain",desc:"Every tag links to the prior one — tamper-evident, ordered, gap-free (Gap A proven)." },
    { n:"05", title:"Output + receipt transmitted", desc:"The inference result and its cryptographic proof travel together — inseparable." },
  ];

  steps.forEach((step, i) => {
    const y = 2.25 + i * 0.84;
    s.addShape(pres.ShapeType.rect, { x: 0.4, y, w: 8.0, h: 0.74, fill: { color: CARD }, line: { color: "1A3050", width: 0.3 } });
    s.addText(step.n,    { x: 0.55, y: y + 0.08, w: 0.5, h: 0.28, fontSize: 8, bold: true, color: BLUE, fontFace: FONT });
    s.addText(step.title,{ x: 1.1,  y: y + 0.04, w: 4.5, h: 0.3,  fontSize: 11, bold: true, color: WHITE, fontFace: FONT });
    s.addText(step.desc, { x: 1.1,  y: y + 0.34, w: 7.1, h: 0.32, fontSize: 9,  color: MUTED, fontFace: FONT });
  });

  // RTOS support panel
  s.addShape(pres.ShapeType.rect, { x: 8.8, y: 2.2, w: 4.2, h: 4.5, fill: { color: CARD }, line: { color: BLUE, width: 0.75 } });
  s.addText("RTOS SUPPORT", { x: 9.0, y: 2.35, w: 3.8, h: 0.3, fontSize: 9, bold: true, color: BLUE, fontFace: FONT });

  ["FreeRTOS", "VxWorks", "QNX", "SafeRTOS", "Embedded Linux"].forEach((r, i) => {
    const y = 2.8 + i * 0.56;
    s.addShape(pres.ShapeType.rect, { x: 8.95, y, w: 3.85, h: 0.44, fill: { color: "0D1E35" }, line: { color: "2244AA", width: 0.3 } });
    s.addText(r, { x: 9.15, y: y + 0.08, w: 3.5, h: 0.28, fontSize: 10, color: WHITE, fontFace: FONT });
  });

  s.addShape(pres.ShapeType.rect, { x: 8.95, y: 5.65, w: 3.85, h: 0.85, fill: { color: "0D2010" }, line: { color: GOLD, width: 0.5 } });
  s.addText("110", { x: 9.0, y: 5.72, w: 3.7, h: 0.35, fontSize: 24, bold: true, color: GOLD, fontFace: FONT, align: "center" });
  s.addText("Formal property proofs — live in\nPCM Integration Testbed", { x: 9.0, y: 6.07, w: 3.7, h: 0.35, fontSize: 8, color: MUTED, fontFace: FONT, align: "center" });

  addFolio(s, 5, TOTAL);
}

// ── Slide 6: Governance CODEC ─────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("GOVERNANCE CODEC", {
    x: 0.4, y: 0.75, w: 3.5, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Compression with\nChain of Custody", { x: 0.4, y: 1.1, w: 5.5, h: 1.6, fontSize: 32, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1 });
  s.addText("Chain of Custody", { x: 0.4, y: 2.1, w: 5.5, h: 0.7, fontSize: 32, bold: true, color: GOLD, fontFace: FONT });
  s.addText("Guardian Posse's governance codec is not a file format. It is a governance primitive — every compressed frame carries an unforgeable receipt.", { x: 0.4, y: 2.95, w: 5.3, h: 0.7, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  const checks = [
    "Lossless allowlist — no silent quality degradation",
    "Codebook-version binding — codec identity locked to receipt",
    "Hash-agile to CNSA 2.0 SHA-384/512 (PCM-XL / HACR)",
    "Zero OS modification required on target RTOS",
  ];
  checks.forEach((c, i) => bullet(s, c, 0.4, 3.85 + i * 0.42, 5.3, GOLD));

  // Stats panel
  s.addShape(pres.ShapeType.rect, { x: 6.2, y: 0.7, w: 6.8, h: 1.8, fill: { color: CARD }, line: { color: GOLD, width: 0.75 } });
  s.addText("90%+", { x: 6.2, y: 0.8, w: 6.8, h: 1.1, fontSize: 54, bold: true, color: GOLD, fontFace: FONT, align: "center" });
  s.addText("Bandwidth reduction on AI telemetry streams", { x: 6.3, y: 1.85, w: 6.6, h: 0.3, fontSize: 10, color: MUTED, fontFace: FONT, align: "center" });

  bigStat(s, "0ms",   "Added latency to\ninference path",              6.2, 2.7, 3.25, 1.5, BLUE, BLUE);
  bigStat(s, "100%",  "Re-derivable —\nno trust required",             9.75, 2.7, 3.25, 1.5, PURPLE, PURPLE);

  s.addShape(pres.ShapeType.rect, { x: 6.2, y: 4.4, w: 6.8, h: 1.8, fill: { color: CARD }, line: { color: "223344", width: 0.3 } });
  s.addText('WHAT "LOSSLESS ALLOWLIST" MEANS', { x: 6.4, y: 4.52, w: 6.4, h: 0.26, fontSize: 8.5, bold: true, color: GOLD, fontFace: FONT });
  s.addText("Only pre-approved compression operations are permitted. Any deviation causes an immediate governance failure — not silent degradation. The allowlist is itself receipted in Nucleus.", { x: 6.4, y: 4.85, w: 6.4, h: 1.2, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  addFolio(s, 6, TOTAL);
}

// ── Slide 7: CODEC Energy Impact ──────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("DATA CENTER IMPACT", {
    x: 4.3, y: 0.6, w: 4.7, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("The Codec Cuts the Largest Bill in AI", { x: 0.4, y: 1.05, w: 12.3, h: 0.55, fontSize: 28, bold: true, color: WHITE, fontFace: FONT, align: "center" });
  s.addText("90% less data moved = 90% less storage, cooling, and transmission cost — at source.", { x: 1, y: 1.65, w: 11.3, h: 0.3, fontSize: 11, color: MUTED, fontFace: FONT, align: "center" });

  bigStat(s, "176 TWh",  "US Data Center Energy 2023\n~$17.6B/year at $0.10/kWh avg",   0.3, 2.15, 3.9, 1.8, GOLD, GOLD);
  bigStat(s, "10–50×",   "AI Inference Cooling Multiplier\nvs. standard server workloads",  4.4, 2.15, 3.9, 1.8, RED_SOFT, "FF5F5F");
  bigStat(s, "73B gal",  "US DC Water Use — 2028 Projected\nUp from 17.4B gallons in 2023", 8.5, 2.15, 4.5, 1.8, BLUE, BLUE);

  // Main explainer
  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 4.2, w: 8.5, h: 2.15, fill: { color: "0A1A10" }, line: { color: GOLD, width: 0.5 } });
  s.addText("What 90% Compression Means in Dollars", { x: 0.5, y: 4.35, w: 8.1, h: 0.3, fontSize: 11, bold: true, color: GOLD, fontFace: FONT });
  s.addText("A single 1 GW hyperscale facility spends ~$100M/year on energy. AI inference loads inflate that further. Guardian Posse's governance codec cuts transmitted data by 90% at source — before storage, cooling, and network costs accumulate. The codec is the highest-leverage energy intervention in the AI stack.", { x: 0.5, y: 4.7, w: 8.1, h: 1.5, fontSize: 10, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.45 });

  bigStat(s, "1.56", "Industry Avg PUE 2024\nEvery watt compute = 0.56 extra watts overhead.", 9.1, 4.2, 3.9, 2.15, PURPLE, PURPLE);

  addFolio(s, 7, TOTAL);
}

// ── Slide 8: VeriGate V3 ──────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("VERIGATE V3", {
    x: 0.4, y: 0.75, w: 2.6, h: 0.26,
    fontSize: 8, bold: true, color: PURPLE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: PURPLE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Fails Closed.\nRe-derives. Never trusts.", { x: 0.4, y: 1.1, w: 5.2, h: 1.5, fontSize: 30, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1 });
  s.addText("VeriGate independently re-derives AI output identity from every inference. No device, operator, or vendor needs to be trusted.", { x: 0.4, y: 2.75, w: 5.2, h: 0.6, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  s.addShape(pres.ShapeType.rect, { x: 0.4, y: 3.5, w: 5.3, h: 1.3, fill: { color: "12082A" }, line: { color: PURPLE, width: 0.5 } });
  s.addText("FAIL-CLOSED GUARANTEE", { x: 0.55, y: 3.6, w: 5.0, h: 0.3, fontSize: 9, bold: true, color: PURPLE, fontFace: FONT });
  s.addText("Any broken link in the chain produces a hard FAIL — not a warning, not a flag. The system stops. This is non-negotiable in critical infrastructure.", { x: 0.55, y: 3.95, w: 5.0, h: 0.8, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  s.addText("FIVE EVIDENCE FAMILIES", { x: 5.9, y: 0.72, w: 7.0, h: 0.3, fontSize: 9.5, bold: true, color: PURPLE, fontFace: FONT });

  const families = [
    { id:"A", label:"Codec Lossless Allowlist",       desc:"Confirms every compression operation was pre-approved. Silent codec substitution fails immediately." },
    { id:"B", label:"GOP Merkle Commitment",           desc:"Merkle tree over group-of-pictures — detects any inserted, dropped, or reordered frame." },
    { id:"C", label:"Temporal pHash Chain",            desc:"Perceptual hash chain across frames — detects visual substitution even when raw bytes appear valid." },
    { id:"D", label:"Frame Sequence Gap Detection",    desc:"Proves session boundaries are gap-free (Gap A). Every gap is a provable forensic event." },
    { id:"E", label:"CRTA Iterative Frame-Tag Chain",  desc:"HMAC chain over every frame's codebook binding. The primary tamper-evidence spine. Re-derivable by any auditor." },
  ];

  families.forEach((f, i) => {
    const y = 1.1 + i * 1.1;
    s.addShape(pres.ShapeType.rect, { x: 5.9, y, w: 7.1, h: 0.98, fill: { color: CARD }, line: { color: "1A1030", width: 0.3 } });
    s.addShape(pres.ShapeType.rect, { x: 5.9, y, w: 0.06, h: 0.98, fill: { color: PURPLE }, line: { color: PURPLE } });
    s.addText(`FAM-${f.id}`, { x: 6.05, y: y + 0.08, w: 0.8, h: 0.22, fontSize: 7.5, bold: true, color: PURPLE, fontFace: FONT });
    s.addText(f.label,  { x: 6.9, y: y + 0.04, w: 5.9, h: 0.3, fontSize: 10.5, bold: true, color: WHITE, fontFace: FONT });
    s.addText(f.desc,   { x: 6.05, y: y + 0.4,  w: 6.85, h: 0.52, fontSize: 9, color: MUTED, fontFace: FONT });
  });

  addFolio(s, 8, TOTAL);
}

// ── Slide 9: Full Stack ────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("GOVERNANCE STACK", {
    x: 4.5, y: 0.6, w: 4.3, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Silicon to Court Record — One Continuous Chain", { x: 0.4, y: 1.05, w: 12.3, h: 0.55, fontSize: 26, bold: true, color: WHITE, fontFace: FONT, align: "center" });
  s.addText("The Codec and VeriGate are not products bolted together. They are a single cryptographic proof path.", { x: 1.0, y: 1.65, w: 11.3, h: 0.3, fontSize: 11, color: MUTED, fontFace: FONT, align: "center" });

  const stages = [
    { label:"SENSOR /\nINFERENCE",    sub:"AI model fires on RTOS",                  color: GOLD },
    { label:"PCM^RTOS\nKERNEL",       sub:"Receipt stamped pre-transmission",          color: GOLD },
    { label:"GOVERNANCE\nCODEC",      sub:"Lossless compress + codebook bind",         color: BLUE },
    { label:"VERIGATE V3",            sub:"5-family independent re-derivation",        color: PURPLE },
    { label:"COMPLIANCE\nPORTAL",     sub:"CMMC · NIST · EU AI Act bundle",           color: GOLD },
  ];

  stages.forEach((stage, i) => {
    const x = 0.3 + i * 2.58;
    s.addShape(pres.ShapeType.rect, { x, y: 2.2, w: 2.3, h: 1.5, fill: { color: CARD }, line: { color: stage.color, width: 0.75 } });
    s.addText(stage.label, { x, y: 2.3, w: 2.3, h: 0.7, fontSize: 11, bold: true, color: stage.color, fontFace: FONT, align: "center", lineSpacingMultiple: 1.1 });
    s.addText(stage.sub,   { x, y: 3.0, w: 2.3, h: 0.55, fontSize: 8.5, color: MUTED, fontFace: FONT, align: "center", lineSpacingMultiple: 1.2 });
    if (i < 4) s.addText("→", { x: x + 2.3, y: 2.75, w: 0.28, h: 0.4, fontSize: 14, color: "445566", fontFace: FONT, align: "center" });
  });

  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 3.95, w: 6.3, h: 2.55, fill: { color: "0A1810" }, line: { color: GOLD, width: 0.5 } });
  s.addText("For Engineers", { x: 0.5, y: 4.05, w: 5.9, h: 0.3, fontSize: 10.5, bold: true, color: GOLD, fontFace: FONT });
  s.addText('The CRTA chain is HMAC-SHA-256 over {codebookId, version, bits, seq, prevTag}. Every link is deterministic. Any auditor with public parameters can re-derive from raw telemetry — without access to any Guardian Posse system. 110 formal-property proofs validate the chain algebra live in the browser.', { x: 0.5, y: 4.4, w: 5.9, h: 2.0, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  s.addShape(pres.ShapeType.rect, { x: 6.9, y: 3.95, w: 6.1, h: 2.55, fill: { color: "080E1A" }, line: { color: BLUE, width: 0.5 } });
  s.addText("For CEOs", { x: 7.1, y: 4.05, w: 5.7, h: 0.3, fontSize: 10.5, bold: true, color: BLUE, fontFace: FONT });
  s.addText("Every AI decision your system makes is stamped with a receipt the moment it fires — before any human sees it, before any network hop. That receipt is the compliance evidence. No retrofitting. No separate audit layer to maintain or pay for. The governance layer IS the compliance evidence.", { x: 7.1, y: 4.4, w: 5.7, h: 2.0, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  addFolio(s, 9, TOTAL);
}

// ── Slide 10: SDK Integration ─────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("SDK INTEGRATION", {
    x: 0.4, y: 0.75, w: 3.2, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Ship in Days, Not Months.", { x: 0.4, y: 1.1, w: 5.5, h: 0.7, fontSize: 32, bold: true, color: WHITE, fontFace: FONT });
  s.addText("Not Months.", { x: 0.4, y: 1.7, w: 5.5, h: 0.55, fontSize: 32, bold: true, color: GOLD, fontFace: FONT });
  s.addText("The Guardian Posse SDK drops into your existing RTOS build chain.\nNo OS modification. No new hardware.", { x: 0.4, y: 2.4, w: 5.4, h: 0.6, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  const platforms = ["FreeRTOS", "VxWorks", "QNX", "SafeRTOS", "Linux Embedded"];
  platforms.forEach((p, i) => {
    s.addText(p, {
      x: 0.4 + (i % 3) * 1.8, y: 3.1 + Math.floor(i / 3) * 0.36, w: 1.65, h: 0.28,
      fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
      fill: { color: BG }, line: { color: BLUE, width: 0.4 },
      shape: pres.ShapeType.roundRect, rectRadius: 0.05,
    });
  });

  const steps = [
    { n:"Step 1", title:"Add the GP SDK package",         code:"pnpm add @guardianposse/pcm-rtos-sdk",  desc:"Drop the SDK into your RTOS project. No kernel patches required." },
    { n:"Step 2", title:"Initialize with your config",    code:"initPcmRtos({ codebook, telemetryMode })", desc:"Bind your codebook version and telemetry configuration at boot." },
    { n:"Step 3", title:"All AI outputs auto-receipted",  code:"// No code changes to inference path",   desc:"PCM^RTOS intercepts at the kernel task boundary — transparent to application code." },
    { n:"Step 4", title:"VeriGate validates the chain",   code:"verigate.verify(receipt) // PASS | FAIL", desc:"Hard PASS or FAIL. No silent degradation. Chain mismatch stops transmission." },
  ];

  steps.forEach((step, i) => {
    const y = 0.72 + i * 1.55;
    s.addShape(pres.ShapeType.rect, { x: 5.9, y, w: 7.1, h: 1.4, fill: { color: CARD }, line: { color: "1A2A3A", width: 0.3 } });
    s.addText(step.n,    { x: 6.1, y: y + 0.08, w: 1.0, h: 0.24, fontSize: 7.5, bold: true, color: GOLD, fontFace: FONT });
    s.addText(step.title,{ x: 7.1, y: y + 0.05, w: 5.7, h: 0.28, fontSize: 11, bold: true, color: WHITE, fontFace: FONT });
    s.addShape(pres.ShapeType.rect, { x: 6.1, y: y + 0.38, w: 6.7, h: 0.34, fill: { color: "040C08" }, line: { color: "1A3020", width: 0.3 } });
    s.addText(step.code, { x: 6.2, y: y + 0.39, w: 6.5, h: 0.3, fontSize: 8.5, color: "7EFFA0", fontFace: "Courier New" });
    s.addText(step.desc, { x: 6.1, y: y + 0.8, w: 6.7, h: 0.5, fontSize: 9, color: MUTED, fontFace: FONT });
  });

  addFolio(s, 10, TOTAL);
}

// ── Slide 11: CMMC / Hegseth ──────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("FEDERAL SECURITY", {
    x: 0.4, y: 0.75, w: 3.3, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("CMMC Phase II Is in Force — Now", { x: 0.4, y: 1.1, w: 12.3, h: 0.55, fontSize: 28, bold: true, color: WHITE, fontFace: FONT });
  s.addText("DIB contractors handling CUI must demonstrate CMMC L2 compliance or lose contract eligibility.", { x: 0.4, y: 1.7, w: 12.0, h: 0.3, fontSize: 11, color: MUTED, fontFace: FONT });

  s.addShape(pres.ShapeType.rect, { x: 0.4, y: 2.15, w: 6.1, h: 2.0, fill: { color: "200810" }, line: { color: "FF5F5F", width: 0.5 } });
  s.addText("The Hegseth Directive — 2025", { x: 0.6, y: 2.28, w: 5.7, h: 0.3, fontSize: 10.5, bold: true, color: RED_SOFT, fontFace: FONT });
  s.addText("Secretary Hegseth accelerated OT/ICS cybersecurity compliance timelines across the DIB. OT/AI integration on defense platforms now requires verified chain-of-custody — not self-reported compliance. This is the first federal directive to specifically name AI chain-of-custody as a compliance requirement.", { x: 0.6, y: 2.62, w: 5.7, h: 1.4, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  s.addShape(pres.ShapeType.rect, { x: 0.4, y: 4.35, w: 6.1, h: 1.9, fill: { color: "0A1A08" }, line: { color: GOLD, width: 0.5 } });
  s.addText("110 CMMC L2 Practices — All Mapped", { x: 0.6, y: 4.48, w: 5.7, h: 0.3, fontSize: 10.5, bold: true, color: GOLD, fontFace: FONT });
  s.addText("Every CMMC Level 2 practice maps to a PCM^RTOS receipt. The audit package is machine-readable, re-derivable, and court-admissible — generated automatically by the governance kernel at runtime. Assessment still happens — but the evidence gathering is done.", { x: 0.6, y: 4.82, w: 5.7, h: 1.3, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  const cmmc = [
    "Access Control (AC) — kernel-level identity binding per inference",
    "Audit & Accountability (AU) — HMAC-keyed, tamper-evident log chain",
    "Configuration Management (CM) — codebook version receipts",
    "Incident Response (IR) — CRTA chain provides forensic replay",
    "Risk Assessment (RA) — 110 formal-property proofs on file",
    "System & Comms Protection (SC) — hash-agile CNSA 2.0 ready",
  ];
  cmmc.forEach((c, i) => bullet(s, c, 6.8, 2.2 + i * 0.65, 6.0, GOLD));

  s.addShape(pres.ShapeType.rect, { x: 6.8, y: 6.2, w: 6.0, h: 0.4, fill: { color: "081828" }, line: { color: BLUE, width: 0.4 } });
  s.addText("gpcybersecurity.com — the DIB compliance portal for all of the above.", { x: 7.0, y: 6.22, w: 5.6, h: 0.34, fontSize: 9.5, bold: true, color: BLUE, fontFace: FONT });

  addFolio(s, 11, TOTAL);
}

// ── Slide 12: Nuclear D&D ─────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("NUCLEAR DECOMMISSIONING", {
    x: 0.4, y: 0.75, w: 4.2, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("$500B+ Backlog.\nZero Verified\nReceipts.", { x: 0.4, y: 1.1, w: 5.2, h: 2.2, fontSize: 32, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1 });
  s.addText("$500B+", { x: 0.4, y: 1.1, w: 5.2, h: 0.65, fontSize: 32, bold: true, color: GOLD, fontFace: FONT });
  s.addText("The DOE nuclear decommissioning liability spans 75+ years. Every Final Status Survey package is a legal instrument — and today, none are cryptographically verified.", { x: 0.4, y: 3.5, w: 5.2, h: 0.7, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  s.addShape(pres.ShapeType.rect, { x: 0.4, y: 4.35, w: 5.3, h: 1.95, fill: { color: "0A1A08" }, line: { color: GOLD, width: 0.5 } });
  s.addText("THE COST OF AN UNVERIFIED FSS", { x: 0.6, y: 4.48, w: 4.9, h: 0.26, fontSize: 9, bold: true, color: GOLD, fontFace: FONT });
  s.addText("A single contested Final Status Survey can delay site release by years and add $50M–$200M in remediation cost. Guardian Posse receipts prevent that dispute from the moment the instrument fires.", { x: 0.6, y: 4.78, w: 4.9, h: 1.4, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });

  const nukes = [
    { title:"Self-Verifying FSS Package",            desc:"Every MARSSIM reading, ALARA dose event, and contamination scan receipted the moment it leaves the instrument — before any human touches the data." },
    { title:"Session Boundary Proof (Gap A)",         desc:"Cryptographic proof that no measurement session was interrupted, spliced, or replayed. Gap A is a formal property — not a claim, a mathematical proof." },
    { title:"Multi-Sensor Co-Location Proof (Gap B)", desc:"Proof that readings from multiple sensors at the same location are genuinely co-located — not assembled after the fact." },
    { title:"Auditor Re-Derivation",                  desc:"Any NRC auditor, DOE inspector, or independent reviewer can re-derive the complete chain from raw telemetry without trusting any Guardian Posse system." },
    { title:"10 CFR 73.54 Compliance Mapping",        desc:"Every governance receipt maps to a named 10 CFR 73.54 citation — the cyber protection rule now extended to AI-assisted inspection systems." },
  ];
  nukes.forEach((n, i) => rowCard(s, n.title, n.desc, 5.9, 0.72 + i * 1.3, 7.1, GOLD));

  addFolio(s, 12, TOTAL);
}

// ── Slide 13: Regulatory Mandates ─────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("AI GOVERNANCE MANDATES", {
    x: 4.0, y: 0.6, w: 5.3, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Every Regulator Wants the Same Thing", { x: 0.4, y: 1.05, w: 12.3, h: 0.55, fontSize: 27, bold: true, color: WHITE, fontFace: FONT, align: "center" });
  s.addText("A verifiable, re-derivable, tamper-evident chain of custody for every AI decision that affects a regulated outcome. Guardian Posse maps to each citation by name.", { x: 0.8, y: 1.65, w: 11.7, h: 0.4, fontSize: 11, color: MUTED, fontFace: FONT, align: "center" });

  const regs = [
    { reg:"CMMC L2", citation:"110 Practices",    detail:"Every practice mapped to a PCM^RTOS runtime receipt. Machine-readable audit package. Replaces $500K readiness engagement.", color: GOLD },
    { reg:"NIST AI RMF", citation:"MEASURE 2.5",  detail:"Runtime performance monitoring with receipted outputs — the RMF's highest technical bar. Satisfied automatically at runtime.", color: BLUE },
    { reg:"EU AI Act", citation:"Article 9",      detail:"Continuous human oversight with tamper-evident audit trails — satisfied by the CRTA chain. No separate audit tool required.", color: PURPLE },
    { reg:"10 CFR 73.54", citation:"Nuclear Cyber",detail:"Cyber protection rule for nuclear facilities, extended to AI-assisted inspection. Guardian Posse receipts satisfy at data origin.", color: GOLD },
    { reg:"EO on AI Safety", citation:"High-Stakes AI", detail:"Chain-of-custody for AI in critical infrastructure — Guardian Posse is the implementation the orders describe.", color: BLUE },
  ];

  regs.forEach((r, i) => {
    const x = 0.3 + i * 2.6;
    s.addShape(pres.ShapeType.rect, { x, y: 2.25, w: 2.45, h: 4.3, fill: { color: CARD }, line: { color: r.color, width: 0.75 } });
    s.addText(r.reg,      { x, y: 2.4,  w: 2.45, h: 0.45, fontSize: 18, bold: true, color: r.color, fontFace: FONT, align: "center" });
    s.addText(r.citation, { x, y: 2.95, w: 2.45, h: 0.3, fontSize: 9.5, bold: true, color: WHITE, fontFace: FONT, align: "center" });
    s.addText(r.detail,   { x: x+0.1, y: 3.35, w: 2.25, h: 3.0, fontSize: 9, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4 });
  });

  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 6.7, w: 12.7, h: 0.45, fill: { color: "080E20" }, line: { color: GOLD, width: 0.5 } });
  s.addText("The governance layer IS the compliance evidence — not a report written after the fact.", { x: 0.5, y: 6.73, w: 12.3, h: 0.38, fontSize: 11, bold: true, color: GOLD, fontFace: FONT, align: "center" });

  addFolio(s, 13, TOTAL);
}

// ── Slide 14: Defense Verticals ───────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("DEFENSE & FEDERAL", {
    x: 0.4, y: 0.75, w: 3.3, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Every Domain Has a Named PCM Family", { x: 0.4, y: 1.1, w: 12.3, h: 0.5, fontSize: 27, bold: true, color: WHITE, fontFace: FONT });
  s.addText("Nucleus covers the full federal mission stack — each domain with patent-protected governance receipts and VeriGate chain coverage.", { x: 0.4, y: 1.65, w: 12.0, h: 0.3, fontSize: 10.5, color: MUTED, fontFace: FONT });

  const left = [
    { domain:"ISR Intelligence",         fam:"FAM-ISR", detail:"Frame-level CRTA chain on every surveillance asset. Multi-sensor co-location proof. Operator testimony receipt bound to chain." },
    { domain:"Drone / UAS",              fam:"FAM-DRG", detail:"BVLOS chain receipts, swarm AI governance, vessel-launched drone authorization, exclusion zone enforcement." },
    { domain:"Maritime Operations",      fam:"FAM-MAR", detail:"AIS track integrity, maritime mesh relay, multinational relay bridge, chain-of-custody to coast guard record." },
  ];
  const right = [
    { domain:"Cross-Domain Sovereignty", fam:"FAM-XD",  detail:"Single receipt architecture spanning Drone, Maritime, ISR, and VR/Synthetic. Top-level patent root over all domain families." },
    { domain:"Special Access Programs",  fam:"Nucleus",  detail:"Dark mission receipts, operator testimony chains, data release authorization receipts — all cryptographically verified." },
    { domain:"Space & Orbital",          fam:"Nucleus",  detail:"Satellite relay node governance, orbital reconvergence receipts, chain-of-custody for orbital platform operations." },
  ];

  left.forEach((v, i) => rowCard(s, `${v.domain} — ${v.fam}`, v.detail, 0.3, 2.1 + i * 1.45, 6.4, GOLD));
  right.forEach((v, i) => rowCard(s, `${v.domain} — ${v.fam}`, v.detail, 6.9, 2.1 + i * 1.45, 6.1, BLUE));

  s.addShape(pres.ShapeType.rect, { x: 6.9, y: 6.45, w: 6.1, h: 0.75, fill: { color: "081828" }, line: { color: BLUE, width: 0.4 } });
  s.addText("$2.5B+ federal AI contract market growing 25%/year — Guardian Posse is the only RTOS-native governance vendor.", { x: 7.1, y: 6.5, w: 5.7, h: 0.6, fontSize: 9.5, bold: true, color: BLUE, fontFace: FONT, lineSpacingMultiple: 1.3 });

  addFolio(s, 14, TOTAL);
}

// ── Slide 15: Commercial Verticals ────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("COMMERCIAL & INDUSTRIAL", {
    x: 0.4, y: 0.75, w: 4.3, h: 0.26,
    fontSize: 8, bold: true, color: PURPLE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: PURPLE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Every Sector That Cannot Afford an Unverified AI Decision", { x: 0.4, y: 1.1, w: 12.3, h: 0.55, fontSize: 25, bold: true, color: WHITE, fontFace: FONT });
  s.addText("The same governance stack that protects DoD platforms protects civilian critical infrastructure — at kernel speed, with the same receipt.", { x: 0.4, y: 1.7, w: 12.0, h: 0.3, fontSize: 10.5, color: MUTED, fontFace: FONT });

  const leftV = [
    { v:"Energy Grid",        d:"DERMS/AMI governance, OT/ICS ISA 62443, power grid chain-of-custody from sensor to SCADA operator." },
    { v:"Water Infrastructure",d:"Nuclear water wells, water treatment chain, conservation receipts — EPA and NRC citation mapping." },
    { v:"Robotics",           d:"Humanoid robot governance, surgical robot receipt chain, prosthetics AI accountability — FDA 21 CFR Part 11 mapping." },
  ];
  const rightV = [
    { v:"Video & Media",      d:"VeriGate frame anchoring, live pipeline integrity, temporal pHash chain for broadcast and law enforcement evidence." },
    { v:"Transportation",     d:"Railroad chain governance, autonomous vehicle receipt, BVLOS drone delivery authorization." },
    { v:"Medical & Pharma",   d:"Medical device AI governance, surgical robot chain-of-custody, FDA 21 CFR Part 11 audit trail — tamper-evident from instrument to record." },
  ];

  leftV.forEach((item, i) => rowCard(s, item.v, item.d, 0.3, 2.2 + i * 1.45, 6.35, PURPLE));
  rightV.forEach((item, i) => rowCard(s, item.v, item.d, 6.9, 2.2 + i * 1.45, 6.1, GOLD));

  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 6.52, w: 12.7, h: 0.68, fill: { color: "120820" }, line: { color: PURPLE, width: 0.5 } });
  s.addText("One platform. One governance kernel. Every regulated sector. The receipt is always the same — only the regulatory citation changes.", { x: 0.5, y: 6.56, w: 12.3, h: 0.6, fontSize: 10, bold: true, color: PURPLE, fontFace: FONT, align: "center", lineSpacingMultiple: 1.25 });

  addFolio(s, 15, TOTAL);
}

// ── Slide 16: Legal Vertical ──────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("LEGAL VERTICAL", {
    x: 0.4, y: 0.75, w: 2.8, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("The Only AI Governance System\nBuilt to Survive Cross-Examination.", { x: 0.4, y: 1.1, w: 5.5, h: 1.8, fontSize: 26, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.15 });
  s.addText("Cross-Examination.", { x: 0.4, y: 2.3, w: 5.5, h: 0.6, fontSize: 26, bold: true, color: GOLD, fontFace: FONT });
  s.addText("Legal AI output without a tamper-evident chain is a liability instrument. Guardian Posse makes every LLM output court-ready from the moment it fires.", { x: 0.4, y: 3.1, w: 5.4, h: 0.65, fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  s.addShape(pres.ShapeType.rect, { x: 0.4, y: 3.9, w: 5.3, h: 1.55, fill: { color: "0A1808" }, line: { color: GOLD, width: 0.5 } });
  s.addText("ABA Ethics + Chain-of-Custody", { x: 0.6, y: 4.0, w: 4.9, h: 0.3, fontSize: 10, bold: true, color: GOLD, fontFace: FONT });
  s.addText("Every GP legal AI run produces an ABA ethics compliance bundle + NIST AI RMF + EU AI Act receipt — automatically, at run time.", { x: 0.6, y: 4.35, w: 4.9, h: 0.95, fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.35 });

  const legal = [
    { title:"Verified Legal AI",         desc:"Every LLM output carries a CRTA chain receipt before reaching counsel. SHA-256 anchored. Re-derivable by opposing party." },
    { title:"Operator Testimony Receipt",desc:"Cryptographic proof of who ran what query, with what model version, at what timestamp. Withstands deposition." },
    { title:"Court-Admissible Audit Package", desc:"Tamper-evident run log, input hash, model config receipt, and output chain — packaged for discovery production." },
    { title:"Law Enforcement VeriGate",  desc:"Chain of custody from body-worn camera through VeriGate V3 verification to courtroom exhibit — unbroken." },
    { title:"Verdict Confidence Binding",desc:"GP legal AI reports raw confidence, calibrated confidence, and chain-bound verdict flags. Receipt proves output is general law, not legal advice." },
  ];
  legal.forEach((item, i) => rowCard(s, item.title, item.desc, 5.9, 0.72 + i * 1.3, 7.1, GOLD));

  addFolio(s, 16, TOTAL);
}

// ── Slide 17: Competitive Position ───────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("COMPETITIVE POSITION", {
    x: 4.5, y: 0.6, w: 4.3, h: 0.26,
    fontSize: 8, bold: true, color: BLUE, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: BLUE, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Every Other Vendor Adds a Layer. Guardian Posse Is the Layer.", { x: 0.4, y: 1.05, w: 12.3, h: 0.6, fontSize: 25, bold: true, color: WHITE, fontFace: FONT, align: "center" });

  const negatives = [
    "Compliance layer added after deployment",
    "Self-reported receipts — vendor must be trusted",
    "Cloud-based post-processing of AI outputs",
    "Separate audit tool to maintain and license",
    "No RTOS-native implementation available",
    "No formal-property proofs of governance claims",
    "Average $500K in CMMC readiness costs remain",
  ];
  const positives = [
    "Governance kernel fires at chip — before any human sees the output",
    "Re-derivable by any auditor — zero vendor trust required",
    "RTOS-native, kernel-speed — no cloud dependency",
    "The governance layer IS the compliance evidence",
    "FreeRTOS · VxWorks · QNX · SafeRTOS · Linux embedded",
    "110 formal-property proofs — live in integration testbed",
    "504 patent-pending inventions protect every layer",
  ];

  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 1.85, w: 6.3, h: 4.6, fill: { color: "200810" }, line: { color: "FF5F5F", width: 0.5 } });
  s.addText("Industry Standard Approach", { x: 0.5, y: 1.97, w: 5.9, h: 0.3, fontSize: 10.5, bold: true, color: RED_SOFT, fontFace: FONT });
  negatives.forEach((line, i) => {
    s.addText("✕", { x: 0.55, y: 2.42 + i * 0.56, w: 0.3, h: 0.28, fontSize: 11, color: "FF5F5F", fontFace: FONT });
    s.addText(line, { x: 0.9,  y: 2.42 + i * 0.56, w: 5.5, h: 0.28, fontSize: 9.5, color: MUTED, fontFace: FONT });
  });

  s.addShape(pres.ShapeType.rect, { x: 6.9, y: 1.85, w: 6.1, h: 4.6, fill: { color: "0A1808" }, line: { color: GOLD, width: 0.75 } });
  s.addText("Guardian Posse Approach", { x: 7.1, y: 1.97, w: 5.7, h: 0.3, fontSize: 10.5, bold: true, color: GOLD, fontFace: FONT });
  positives.forEach((line, i) => {
    s.addText("+", { x: 7.15, y: 2.42 + i * 0.56, w: 0.3, h: 0.28, fontSize: 13, bold: true, color: GOLD, fontFace: FONT });
    s.addText(line, { x: 7.5,  y: 2.42 + i * 0.56, w: 5.3, h: 0.28, fontSize: 9.5, color: "DDEEDD", fontFace: FONT });
  });

  s.addShape(pres.ShapeType.rect, { x: 0.3, y: 6.6, w: 12.7, h: 0.55, fill: { color: "080E20" }, line: { color: BLUE, width: 0.4 } });
  s.addText("First-mover advantage across every regulated vertical. The moat is 504 filed patents deep.", { x: 0.5, y: 6.64, w: 12.3, h: 0.44, fontSize: 11, bold: true, color: BLUE, fontFace: FONT, align: "center" });

  addFolio(s, 17, TOTAL);
}

// ── Slide 18: Q&A ─────────────────────────────────────────────────────────
{
  const s = slide(pres);
  addLogo(s);

  s.addText("Q & A", {
    x: 5.5, y: 1.1, w: 2.3, h: 0.26,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color: GOLD, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06,
  });
  s.addText("Questions?", { x: 1.5, y: 1.6, w: 10.3, h: 1.2, fontSize: 52, bold: true, color: WHITE, fontFace: FONT, align: "center" });
  s.addText("Guardian Posse LLC — Hardware-rooted AI governance from silicon to court record.", { x: 1.5, y: 2.9, w: 10.3, h: 0.4, fontSize: 13, color: MUTED, fontFace: FONT, align: "center" });

  const contacts = [
    { label:"Direct", value:"kojie@guardianposse.com",     color: GOLD },
    { label:"Platform", value:"kojie.works",          color: BLUE },
    { label:"Compliance", value:"gpcybersecurity.com",color: PURPLE },
  ];
  contacts.forEach((c, i) => {
    const x = 2.0 + i * 3.4;
    s.addShape(pres.ShapeType.rect, { x, y: 3.5, w: 3.1, h: 1.0, fill: { color: CARD }, line: { color: c.color, width: 0.5 } });
    s.addText(c.label, { x, y: 3.6, w: 3.1, h: 0.3, fontSize: 9, bold: true, color: c.color, fontFace: FONT, align: "center" });
    s.addText(c.value, { x, y: 3.95, w: 3.1, h: 0.3, fontSize: 10, color: WHITE, fontFace: FONT, align: "center" });
  });

  const creds = [
    { label:"504 Patents Filed", color: GOLD },
    { label:"CMMC L2 Mapped",    color: BLUE },
    { label:"FIPS 140-3",        color: BLUE },
    { label:"NIST AI RMF",       color: PURPLE },
    { label:"EU AI Act Ready",   color: PURPLE },
    { label:"SDVOSB",            color: GOLD },
  ];
  creds.forEach((c, i) => {
    s.addText(c.label, {
      x: 1.0 + i * 1.9, y: 4.85, w: 1.75, h: 0.26,
      fontSize: 7.5, bold: true, color: c.color, fontFace: FONT, align: "center",
      fill: { color: BG }, line: { color: c.color, width: 0.4 },
      shape: pres.ShapeType.roundRect, rectRadius: 0.05,
    });
  });

  s.addText("GUARDIAN POSSE LLC — CONFIDENTIAL — 2026", { x: 2.5, y: 6.6, w: 8.3, h: 0.26, fontSize: 8, color: "334455", fontFace: FONT, align: "center" });

  addFolio(s, 18, TOTAL);
}

// ── Write file ─────────────────────────────────────────────────────────────
const outPath = join(OUT_DIR, "Guardian-Posse-Executive-Briefing-2026.pptx");
await pres.writeFile({ fileName: outPath });
console.log("PPTX written to:", outPath);
