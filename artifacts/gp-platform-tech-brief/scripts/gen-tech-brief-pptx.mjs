// GP Platform Technical Briefing — Complete 20-Slide PPTX Generator
// Run: node artifacts/gp-platform-tech-brief/scripts/gen-tech-brief-pptx.mjs

import PptxGenJS from "pptxgenjs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "../../../.local/outputs");
mkdirSync(OUT_DIR, { recursive: true });

// ── Brand tokens ─────────────────────────────────────────────────────────────
const BG      = "0F2537";
const CYAN    = "7DD3FC";
const GREEN   = "A7F3D0";
const GOLD    = "FBbF24";
const RED     = "F87171";
const WHITE   = "FFFFFF";
const MUTED   = "94B4C8";
const CARD    = "0A1E30";

const MONO = "Courier New";
const SANS = "Arial";
const TOTAL = 20;

// ── Create presentation ───────────────────────────────────────────────────────
const pres = new PptxGenJS();
pres.layout  = "LAYOUT_WIDE"; // 13.33 × 7.5
pres.title   = "GP Platform Technical Briefing";
pres.author  = "Guardian Posse LLC";
pres.company = "Guardian Posse LLC";
pres.subject = "Sovereign Stack — Codec · Infrastructure · Comms & Legal · Medical";

// ── Helpers ───────────────────────────────────────────────────────────────────
function newSlide() {
  const s = pres.addSlide();
  s.background = { color: BG };
  return s;
}

/** Blueprint outer + inner border */
function addFrame(s, accentHex = CYAN) {
  s.addShape(pres.ShapeType.rect, {
    x: 0.27, y: 0.18, w: 12.79, h: 7.14,
    fill: { type: "none" }, line: { color: accentHex, width: 1.5 }
  });
  s.addShape(pres.ShapeType.rect, {
    x: 0.4, y: 0.27, w: 12.53, h: 6.96,
    fill: { type: "none" }, line: { color: accentHex, width: 0.5, dashType: "dash" }
  });
}

/** Elevation label (top centre) */
function addElevation(s, label, accentHex = CYAN) {
  s.addText(`| ─────────  ${label}  ───────── |`, {
    x: 2.0, y: 0.3, w: 9.33, h: 0.22,
    fontSize: 7, color: accentHex, fontFace: MONO, align: "center"
  });
}

/** Approval title block (bottom right) */
function addTitleBlock(s, sheet, accentHex = CYAN) {
  s.addShape(pres.ShapeType.rect, {
    x: 11.1, y: 6.45, w: 1.96, h: 0.72,
    fill: { type: "none" }, line: { color: accentHex, width: 0.5 }
  });
  s.addShape(pres.ShapeType.line, {
    x: 11.1, y: 6.81, w: 1.96, h: 0,
    line: { color: accentHex, width: 0.5 }
  });
  s.addText("APPR: _________", {
    x: 11.15, y: 6.48, w: 1.86, h: 0.28,
    fontSize: 6, color: MUTED, fontFace: MONO, valign: "middle"
  });
  s.addText("SCALE: NTS", {
    x: 11.15, y: 6.85, w: 1.86, h: 0.25,
    fontSize: 6, color: MUTED, fontFace: MONO, valign: "middle"
  });
  // folio line
  s.addText("DRAWN BY: Guardian Posse™", {
    x: 1.33, y: 7.05, w: 3.0, h: 0.2,
    fontSize: 6, color: "445566", fontFace: MONO, align: "left"
  });
  s.addText("DATE: 2026", {
    x: 5.5, y: 7.05, w: 2.0, h: 0.2,
    fontSize: 6, color: "445566", fontFace: MONO, align: "center"
  });
  s.addText(`SHEET: ${String(sheet).padStart(2,"0")}/${String(TOTAL).padStart(2,"0")}`, {
    x: 8.8, y: 7.05, w: 2.0, h: 0.2,
    fontSize: 6, color: "445566", fontFace: MONO, align: "right"
  });
}

function divider(s, y, accentHex = CYAN) {
  s.addShape(pres.ShapeType.line, {
    x: 1.33, y, w: 10.67, h: 0,
    line: { color: accentHex, width: 0.4 }
  });
}

function bullet(s, text, x, y, w, accentHex = CYAN, bright = false) {
  s.addShape(pres.ShapeType.rect, {
    x, y: y + 0.04, w: 0.04, h: 0.16,
    fill: { color: accentHex }, line: { color: accentHex }
  });
  s.addText(text, {
    x: x + 0.14, y, w: w - 0.14, h: 0.24,
    fontSize: 9.5, color: bright ? WHITE : "C8DCF0", fontFace: SANS, valign: "middle"
  });
}

function cardBox(s, x, y, w, h, accentHex = CYAN) {
  s.addShape(pres.ShapeType.rect, {
    x, y, w, h,
    fill: { color: CARD }, line: { color: accentHex, width: 0.6 }
  });
}

function sectionLabel(s, label, x, y, accentHex = CYAN) {
  s.addText(label, {
    x, y, w: 4.5, h: 0.18,
    fontSize: 6.5, bold: true, color: accentHex, fontFace: MONO,
    charSpacing: 3
  });
}

function heading(s, text, x, y, w, h, fontSize = 30, color = WHITE) {
  s.addText(text, {
    x, y, w, h,
    fontSize, bold: true, color, fontFace: SANS, align: "left",
    autoFit: true
  });
}

function subheading(s, text, x, y, w, accentHex = CYAN) {
  s.addText(text, {
    x, y, w, h: 0.32,
    fontSize: 13, bold: true, color: accentHex, fontFace: SANS
  });
}

function stat(s, value, label, x, y, w, h, vColor = CYAN, bColor = CYAN) {
  cardBox(s, x, y, w, h, bColor);
  s.addText(value, {
    x, y: y + 0.08, w, h: h * 0.5,
    fontSize: 28, bold: true, color: vColor, fontFace: SANS, align: "center"
  });
  s.addText(label, {
    x, y: y + h * 0.56, w, h: h * 0.38,
    fontSize: 8.5, color: MUTED, fontFace: SANS, align: "center", valign: "middle"
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 01 — Title
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION A — TITLE", CYAN);

  // Blueprint corner marks
  s.addShape(pres.ShapeType.line, { x: 1.33, y: 0.9, w: 0.27, h: 0, line: { color: CYAN, width: 1 } });
  s.addShape(pres.ShapeType.line, { x: 1.33, y: 0.9, w: 0, h: 0.27, line: { color: CYAN, width: 1 } });

  // Part label
  s.addText("PROJECT NO. GP-TECH-BRIEF-001", {
    x: 1.33, y: 0.95, w: 5.0, h: 0.2,
    fontSize: 7, color: "7799BB", fontFace: MONO, charSpacing: 2
  });
  s.addText("STATUS: FOR OFFICIAL DISTRIBUTION  ·  REV 01", {
    x: 1.33, y: 1.17, w: 7.0, h: 0.2,
    fontSize: 7, color: "556677", fontFace: MONO, charSpacing: 1
  });

  divider(s, 1.45, CYAN);

  // Main title — three lines
  s.addText("GP PLATFORM", {
    x: 1.33, y: 1.6, w: 10.67, h: 1.05,
    fontSize: 72, bold: true, color: WHITE, fontFace: SANS, align: "left"
  });
  s.addText("TECHNICAL", {
    x: 1.33, y: 2.62, w: 10.67, h: 1.0,
    fontSize: 72, bold: true, color: WHITE, fontFace: SANS, align: "left"
  });
  s.addText("BRIEFING", {
    x: 1.33, y: 3.6, w: 8.0, h: 1.0,
    fontSize: 72, bold: true, color: CYAN, fontFace: SANS, align: "left"
  });

  divider(s, 4.72, CYAN);

  s.addText("Provable sovereignty across every vertical — one cryptographic root.", {
    x: 1.33, y: 4.82, w: 8.8, h: 0.36,
    fontSize: 13.5, color: "B0CDE8", fontFace: SANS, italic: true
  });

  s.addText("Guardian Posse LLC  ·  2026", {
    x: 1.33, y: 5.3, w: 4.0, h: 0.25,
    fontSize: 9, color: MUTED, fontFace: MONO
  });

  addTitleBlock(s, 1, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 02 — The Problem
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION B — DIAGNOSTIC", CYAN);

  s.addText("DIAGNOSTIC — CROSS-INDUSTRY GAP ANALYSIS", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.22,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });

  heading(s, "The Problem Every Vertical Shares.", 1.33, 0.85, 8.0, 0.95, 36);
  divider(s, 1.9, CYAN);

  // Left: two stat boxes
  stat(s, "05", "Critical gaps\nidentified across\nall regulated verticals", 1.33, 2.05, 2.6, 1.35, CYAN, CYAN);
  stat(s, "ZERO", "Tamper-evident\nreceipt chains\nacross verticals today", 1.33, 3.58, 2.6, 1.25, RED, RED);

  // Right: root cause + bullets
  s.addText("ROOT CAUSE", {
    x: 4.3, y: 2.05, w: 4.0, h: 0.2,
    fontSize: 6.5, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  s.addText("No cryptographic receipt chain binding action to audit record.", {
    x: 4.3, y: 2.28, w: 8.5, h: 0.46,
    fontSize: 14, bold: true, color: WHITE, fontFace: SANS
  });

  const problems = [
    "AI and OT systems produce zero tamper-evident evidence by default",
    "Compliance packages assembled manually — never chain-verified",
    "Audits depend on logs that can be altered or deleted",
    "No receipt linking sensor reading → regulatory control → court record",
    "Every vertical has actions that cannot be proved — only claimed",
  ];
  problems.forEach((p, i) => bullet(s, p, 4.3, 2.88 + i * 0.33, 8.7, CYAN));

  divider(s, 4.88, CYAN);
  s.addText("GP solves this with a single cryptographic root that receipts every action across every vertical.", {
    x: 1.33, y: 4.98, w: 10.67, h: 0.32,
    fontSize: 11.5, color: "B0CDE8", fontFace: SANS, italic: true
  });

  addTitleBlock(s, 2, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 03 — The GP Stack
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION C — GP STACK", CYAN);

  s.addText("ARCHITECTURE · SEVEN SOVEREIGN LAYERS", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "The GP Stack", 1.33, 0.82, 6.0, 0.62, 34);
  subheading(s, "Seven Sovereign Layers", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.85, CYAN);

  const layers = [
    ["GP_RTOS", "Hard-deadline scheduler — a missed deadline is a chain event", true],
    ["AI Governor™", "Every inference receives a CRTA receipt before delivery", true],
    ["Gov^rnd", "Governance ratchet — verifiable state machine, no retroactive edits", false],
    ["SpiderClaw", "Autonomous OT/IT scan — every finding chained and receipted", false],
    ["Nucleus", "4–12× lossless codec + compression-ratio CRTA receipt", false],
    ["PQC Enclave", "ML-KEM-768 + ML-DSA-65 — CNSA 2.0 hash agility", false],
    ["PCM^RTOS", "Pulse-control codec sovereignty from edge to data center", true],
  ];

  layers.forEach(([title, desc, bright], i) => {
    const x = 1.33;
    const y = 2.0 + i * 0.65;
    const accent = bright ? CYAN : "3A6A8A";
    s.addShape(pres.ShapeType.rect, {
      x, y, w: 10.67, h: 0.58,
      fill: { color: bright ? "0A1E30" : "081520" },
      line: { color: accent, width: bright ? 0.8 : 0.4 }
    });
    s.addShape(pres.ShapeType.rect, {
      x, y, w: 0.06, h: 0.58,
      fill: { color: accent }, line: { color: accent }
    });
    s.addText(title, {
      x: x + 0.15, y: y + 0.06, w: 2.3, h: 0.28,
      fontSize: 11, bold: true, color: bright ? CYAN : WHITE, fontFace: SANS
    });
    s.addText(desc, {
      x: x + 2.6, y: y + 0.1, w: 8.2, h: 0.38,
      fontSize: 9.5, color: bright ? "D4EEFB" : "8AAABB", fontFace: SANS, valign: "middle"
    });
  });

  addTitleBlock(s, 3, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 04 — Data Flow Pipeline
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION D — FIG. 01 — DATA FLOW PIPELINE", CYAN);

  s.addText("FIG. 01 — SIX-STEP PIPELINE", {
    x: 1.33, y: 0.6, w: 6.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Data Flow Pipeline", 1.33, 0.82, 7.0, 0.55, 32);
  subheading(s, "How a Receipt Is Born", 1.33, 1.38, 6.0, CYAN);
  divider(s, 1.75, CYAN);

  const steps = [
    ["01", "SENSOR INPUT", "Raw telemetry enters PCM^RTOS at hard deadline", true],
    ["02", "ENCODE", "Nucleus compresses and seals a compression-ratio CRTA receipt", false],
    ["03", "VERIGATE SEAL", "Tamper-evident chain anchor — no unreceipted data passes", false],
    ["04", "GOV^RND RATCHET", "State advances — no retroactive edits to governance record", false],
    ["05", "SPIDERCLAW MAP", "Finding mapped to CMMC / NERC CIP / NIST 800-82 automatically", false],
    ["06", "ATO PACK", "Sealed evidence pack ready for continuous ATO submission", true],
  ];

  steps.forEach(([num, title, desc, bright], i) => {
    const y = 1.9 + i * 0.72;
    const accent = bright ? CYAN : "3A6A8A";
    s.addShape(pres.ShapeType.rect, {
      x: 1.33, y, w: 10.67, h: 0.62,
      fill: { color: bright ? "071828" : "060F18" },
      line: { color: accent, width: bright ? 0.8 : 0.4 }
    });
    s.addText(num, {
      x: 1.33, y: y + 0.1, w: 0.55, h: 0.44,
      fontSize: 20, bold: true, color: accent, fontFace: MONO, align: "center"
    });
    s.addShape(pres.ShapeType.line, {
      x: 1.9, y: y + 0.08, w: 0, h: 0.46,
      line: { color: accent, width: 0.5 }
    });
    s.addText(title, {
      x: 2.05, y: y + 0.06, w: 2.6, h: 0.26,
      fontSize: 10, bold: true, color: bright ? CYAN : WHITE, fontFace: SANS
    });
    s.addText(desc, {
      x: 2.05, y: y + 0.33, w: 9.8, h: 0.25,
      fontSize: 8.5, color: "8AAABB", fontFace: SANS
    });
  });

  // Receipt strip
  s.addShape(pres.ShapeType.rect, {
    x: 1.33, y: 7.12, w: 10.67, h: 0,
    fill: { type: "none" }, line: { color: "0F2537", width: 0 }
  });

  addTitleBlock(s, 4, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 05 — Critical Infrastructure
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION E — FIG. 02 — CRITICAL INFRASTRUCTURE", CYAN);

  s.addText("FIG. 02 — VERTICAL · NUCLEAR · OT · NERC-CIP", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Critical Infrastructure", 1.33, 0.82, 7.0, 0.6, 32);
  subheading(s, "Nuclear · OT · NERC-CIP", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.82, CYAN);

  // Left: deployment tier
  const tier = [
    ["TIER 1 — Pi Field Node (Air-Gap)", "GP_RTOS · ARCS-CR · Offline queue"],
    ["TIER 2 — OT/IT Topology Scan", "SpiderClaw · NERC CIP mapping · receipt"],
    ["TIER 3 — NRC Audit Pack", "PCM^RTOS → VeriGate CRTA → NRC pack"],
  ];
  tier.forEach(([title, sub], i) => {
    const y = 2.0 + i * 1.2;
    cardBox(s, 1.33, y, 4.1, 1.05, CYAN);
    s.addText(title, { x: 1.5, y: y + 0.1, w: 3.8, h: 0.3, fontSize: 10, bold: true, color: WHITE, fontFace: SANS });
    s.addText(sub,   { x: 1.5, y: y + 0.42, w: 3.8, h: 0.5, fontSize: 8.5, color: MUTED, fontFace: SANS });
  });

  // Stats
  stat(s, "6", "Infrastructure\nFamilies", 1.33, 5.56, 1.96, 0.88, CYAN, CYAN);
  stat(s, "4",  "Nuclear\nFamilies",      3.47, 5.56, 1.96, 0.88, CYAN, "3A6A8A");

  // Right: bullets
  const pts = [
    "GP_RTOS Raspberry Pi air-gap nodes — $35 field deployable",
    "Every LINAC beam pulse and reactor parameter sealed before operator display",
    "ARCS self-certifying Pi nodes — install receipt chain from first boot",
    "DOE D&D schedule → NRC citation auto-mapper (20-pattern keyword engine)",
    "NERC-CIP topology changes are chain events — no silent re-routing",
    "Same receipt chain flows to NRC audit pack — zero manual curation",
  ];
  pts.forEach((p, i) => bullet(s, p, 5.75, 2.0 + i * 0.56, 7.3, CYAN, i === 0));

  addTitleBlock(s, 5, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 06 — Federal Compliance
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION F — FIG. 03 — FEDERAL COMPLIANCE", CYAN);

  s.addText("FIG. 03 — VERTICAL · CMMC · FEDRAMP · cATO", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Federal Compliance", 1.33, 0.82, 8.0, 0.6, 32);
  subheading(s, "CMMC · FedRAMP · cATO", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.82, CYAN);

  stat(s, "95.5%", "CMMC L2\nCoverage",   1.33, 2.0, 2.8, 1.0, CYAN, CYAN);
  stat(s, "110",   "Practices\nAuto-Mapped", 4.33, 2.0, 2.4, 1.0, CYAN, "3A6A8A");
  stat(s, "ZERO",  "Manual\nCuration",     6.93, 2.0, 2.4, 1.0, GREEN, GREEN);
  stat(s, "6",     "Compliance\nFamilies", 9.53, 2.0, 1.8, 1.0, CYAN, "3A6A8A");

  divider(s, 3.2, CYAN);

  const pts = [
    "SpiderClaw auto-maps 95.5% of CMMC L2 practices — no spreadsheet required",
    "cATO evidence generated in real-time — not assembled post-audit",
    "FedRAMP gaps are chained receipts, not spreadsheet rows",
    "Sealed ATO packs require zero manual curation — every item chain-proven",
    "OSCAL exports generated directly from the live receipt chain",
    "Gov^rnd locks each governance round — no retroactive amendment possible",
  ];
  pts.forEach((p, i) => bullet(s, p, 1.33, 3.35 + i * 0.42, 11.0, CYAN, i === 0));

  addTitleBlock(s, 6, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 07 — Threat Intelligence
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION G — FIG. 04 — THREAT INTELLIGENCE", CYAN);

  s.addText("FIG. 04 — VERTICAL · THREAT INTEL · AUTONOMOUS DETECTION", {
    x: 1.33, y: 0.6, w: 8.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Threat Intelligence", 1.33, 0.82, 7.0, 0.6, 32);
  subheading(s, "Autonomous Detection", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.82, CYAN);

  // Flow diagram
  const flowItems = [
    ["ZeroClaw\nTopology Scan", 1.4],
    ["KEV Feed\n+ C2 Chain", 4.7],
    ["VeriGate\nReceipt Chain", 8.0],
  ];
  flowItems.forEach(([label, x]) => {
    cardBox(s, x, 2.0, 2.6, 0.85, CYAN);
    s.addText(label, { x, y: 2.15, w: 2.6, h: 0.55, fontSize: 11, bold: true, color: WHITE, fontFace: SANS, align: "center" });
  });
  s.addShape(pres.ShapeType.line, { x: 4.05, y: 2.43, w: 0.62, h: 0, line: { color: CYAN, width: 1 } });
  s.addShape(pres.ShapeType.line, { x: 7.35, y: 2.43, w: 0.62, h: 0, line: { color: CYAN, width: 1 } });

  stat(s, "7",  "Threat\nFamilies", 1.33, 3.15, 1.8, 0.9, RED, RED);
  stat(s, "4",  "SC\nFamilies",     3.35, 3.15, 1.8, 0.9, CYAN, "3A6A8A");
  stat(s, "3",  "C2\nFamilies",     5.37, 3.15, 1.8, 0.9, CYAN, "3A6A8A");

  divider(s, 4.25, CYAN);

  const pts = [
    "Continuous OT/IT scan — every anomaly becomes a receipted chain event",
    "CISA KEV hits sealed and auto-mapped to CMMC/NERC-CIP controls",
    "C2 events chain-proven at dispatch — no unreceipted command",
    "Collusion Vulnerability Score maps adversarial relationship clusters",
    "8-gate AI Escape Simulation proves containment before deployment",
    "Pentest findings are VeriGate-sealed artifacts — not PDF attachments",
  ];
  pts.forEach((p, i) => bullet(s, p, 1.33, 4.4 + i * 0.37, 11.0, CYAN, i === 0));

  addTitleBlock(s, 7, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 08 — Legal & Trade
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION H — FIG. 05 — LEGAL & TRADE", CYAN);

  s.addText("FIG. 05 — VERTICAL · VERIGATE · OSCAL · LEGAL AI", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Legal & Trade", 1.33, 0.82, 7.0, 0.6, 32);
  subheading(s, "VeriGate · OSCAL · Legal AI", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.82, CYAN);

  const cards = [
    ["VeriGate V3", "CRTA chain-sealed outputs. Every legal document anchored. Re-derivable, not trusted."],
    ["OSCAL Export", "Compliance docs generated from live chain — not assembled from alterable logs."],
    ["Legal AI", "Every AI legal inference gets a per-run ABA + NIST + EU AI Act evidence bundle."],
    ["VCG Trade", "Trade governance receipts: every cargo event, every customs declaration, chained."],
  ];
  const cols = [1.33, 4.13, 6.93, 9.73];
  cards.forEach(([title, desc], i) => {
    cardBox(s, cols[i], 2.0, 2.6, 1.8, CYAN);
    s.addText(title, { x: cols[i] + 0.15, y: 2.12, w: 2.3, h: 0.35, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: cols[i] + 0.15, y: 2.52, w: 2.3, h: 1.2, fontSize: 8.5, color: "99BBCC", fontFace: SANS, valign: "top" });
  });

  divider(s, 4.05, CYAN);

  const pts = [
    "VeriGate V3 — every signed output is re-derivable, not merely trusted",
    "Legal AI caveats every AI output with an ABA/NIST/EU AI Act evidence bundle",
    "Chain-of-custody for trade documents: origin → customs → delivery receipted",
    "Offline verifier ships as a self-contained bundle — court-ready without internet",
    "ZKP selective-disclosure proofs let auditors verify without full document exposure",
    "OSCAL full documents generated from chain — zero manual assembly",
  ];
  pts.forEach((p, i) => bullet(s, p, 1.33, 4.2 + i * 0.37, 11.0, CYAN, i === 0));

  addTitleBlock(s, 8, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 09 — Sovereign Infrastructure
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION I — FIG. 06 — SOVEREIGN INFRASTRUCTURE", CYAN);

  s.addText("FIG. 06 — DEPLOYMENT TIERS · EDGE · Pi · DATA CENTER", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Infrastructure", 1.33, 0.82, 8.0, 0.6, 32);
  subheading(s, "Edge · Pi · Data Center", 1.33, 1.44, 6.0, CYAN);
  divider(s, 1.82, CYAN);

  const tiers = [
    ["TIER 1 — EDGE", "Raspberry Pi Field Node", "GP_RTOS · Air-gap · ARCS-CR install receipts", CYAN],
    ["TIER 2 — DESKTOP / SERVER", "Workstation / VM Node", "SpiderClaw · PQC Enclave · Nucleus codec", "3A6A8A"],
    ["TIER 3 — DATA CENTER", "Sovereign Rack", "Same GP_RTOS scheduler · ML-KEM-768 relay", CYAN],
  ];
  tiers.forEach(([tier, node, desc, accent], i) => {
    const y = 2.05 + i * 1.35;
    s.addShape(pres.ShapeType.rect, {
      x: 1.33, y, w: 4.8, h: 1.2,
      fill: { color: "060F18" }, line: { color: accent, width: 0.6 }
    });
    s.addText(tier, { x: 1.5, y: y + 0.1, w: 4.5, h: 0.22, fontSize: 7, bold: true, color: accent, fontFace: MONO, charSpacing: 2 });
    s.addText(node, { x: 1.5, y: y + 0.32, w: 4.5, h: 0.32, fontSize: 13, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc, { x: 1.5, y: y + 0.66, w: 4.5, h: 0.48, fontSize: 8.5, color: MUTED, fontFace: SANS });
  });

  stat(s, "10", "Infra\nFamilies",  1.33, 6.08, 1.56, 0.9, CYAN, CYAN);
  stat(s, "6",  "Mesh\nFamilies",   3.07, 6.08, 1.56, 0.9, CYAN, "3A6A8A");
  stat(s, "5",  "PQC\nFamilies",    4.83, 6.08, 1.56, 0.9, CYAN, "3A6A8A");

  const pts = [
    "Same scheduler binary from $35 Pi to federal data center — no code fork",
    "Install-time receipts — every node's birth is chain-proven",
    "Nucleus 4–12× compression with CRTA compression-ratio proof",
    "Air-gapped ML-KEM-768 key vault — post-quantum from first boot",
    "Offline-capable encrypted Sovereign Mesh — queue → flush on reconnect",
    "Hub-to-Pi white-label update protocol: poll/download/verify/apply/ack receipts",
  ];
  pts.forEach((p, i) => bullet(s, p, 6.5, 2.08 + i * 0.65, 6.8, CYAN, i === 0));

  addTitleBlock(s, 9, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 10 — Closing (Part 01)
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION J — SUMMARY · PART 01", CYAN);

  s.addText("SOVEREIGNTY PLATFORM — PART 01 SUMMARY", {
    x: 1.33, y: 0.6, w: 7.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });

  s.addText("One Root.", {
    x: 1.33, y: 0.9, w: 11.0, h: 1.05,
    fontSize: 70, bold: true, color: WHITE, fontFace: SANS
  });
  s.addText("890+ Inventions.", {
    x: 1.33, y: 1.9, w: 11.0, h: 1.05,
    fontSize: 70, bold: true, color: CYAN, fontFace: SANS
  });
  s.addText("Every Vertical.", {
    x: 1.33, y: 2.88, w: 11.0, h: 1.05,
    fontSize: 70, bold: true, color: WHITE, fontFace: SANS
  });

  divider(s, 4.06, CYAN);

  stat(s, "890+", "Total Inventions\nacross 6 domains", 1.33, 4.24, 3.1, 1.15, CYAN, CYAN);
  stat(s, "38",   "USPTO Filings\nsubmitted",           4.63, 4.24, 3.1, 1.15, CYAN, "3A6A8A");
  stat(s, "36",   "Patent Families\none crypto root",   7.93, 4.24, 3.1, 1.15, CYAN, "3A6A8A");

  // Contact bar
  s.addShape(pres.ShapeType.rect, {
    x: 1.33, y: 5.58, w: 10.67, h: 0.5,
    fill: { color: "060F18" }, line: { color: "2A4A6A", width: 0.5 }
  });
  s.addText("gpcybersecurity.com", {
    x: 1.5, y: 5.63, w: 3.5, h: 0.38,
    fontSize: 11, color: CYAN, fontFace: SANS, bold: true
  });
  s.addText("GUARDIAN POSSE™ · SOVEREIGNTY PLATFORM", {
    x: 5.5, y: 5.63, w: 4.5, h: 0.38,
    fontSize: 8.5, color: "556677", fontFace: MONO, align: "center"
  });
  s.addText("CLASSIFICATION: FOR OFFICIAL DISTRIBUTION", {
    x: 10.0, y: 5.63, w: 3.8, h: 0.38,
    fontSize: 7.5, color: "445566", fontFace: MONO, align: "right"
  });

  addTitleBlock(s, 10, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 11 — Sovereignty Menu Overview
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION K — SOVEREIGNTY MENU", CYAN);

  s.addText("PART 02 — SLIDES 11–20", {
    x: 1.33, y: 0.6, w: 4.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "The Sovereignty Menu", 1.33, 0.82, 9.0, 0.72, 36);
  subheading(s, "Four Pillars. Twenty-Nine Capabilities. One Chain.", 1.33, 1.55, 9.0, CYAN);
  divider(s, 1.98, CYAN);

  s.addText("SPEC: SOVEREIGNTY MENU  ·  STATUS: ACTIVE", {
    x: 8.5, y: 0.82, w: 4.6, h: 0.36,
    fontSize: 7, color: "556677", fontFace: MONO, align: "right"
  });

  // Four quadrant cards
  const quads = [
    { label: "CODEC STACK", color: CYAN,  items: ["Codebook Sovereignty","Codeword Encryption","Nucleus Codec Attestation","VeriGate Sovereign Bridge","Sovereign Platform Network","AI Intelligence Router"] },
    { label: "INFRASTRUCTURE", color: GREEN, items: ["GP_RTOS AI Stack","PCM⁴ Sovereignty Stack","Home Network Sovereignty","Quadradisic Compute","Grid Sovereignty Chain","AI Transparency Chain","Workstation Mesh","Financial Infrastructure","Composition Algebra Ext.","ZK Proof Attestation","Nucleus KISS Suite"] },
    { label: "COMMS & LEGAL", color: GOLD,  items: ["Sovereign Messenger","MINT Networking","Emergency Management","Sovereign Visibility","Drone Command Hub","VCG Trade Governance"] },
    { label: "MEDICAL", color: RED,   items: ["Medical Breakthroughs","Sensor Fusion Chain","Psychology Chain","CIED Chain","CGM Chain","BCI Chain"] },
  ];

  const qs = [[1.33,2.1],[7.1,2.1],[1.33,4.45],[7.1,4.45]];
  quads.forEach((q, i) => {
    const [qx, qy] = qs[i];
    const w = 5.57;
    const h = 2.2;
    s.addShape(pres.ShapeType.rect, {
      x: qx, y: qy, w, h,
      fill: { color: "050E16" }, line: { color: q.color, width: 0.8 }
    });
    s.addText(q.label, {
      x: qx + 0.14, y: qy + 0.1, w: w - 0.28, h: 0.24,
      fontSize: 7, bold: true, color: q.color, fontFace: MONO, charSpacing: 2
    });
    q.items.slice(0,8).forEach((item, j) => {
      s.addShape(pres.ShapeType.rect, {
        x: qx + 0.14, y: qy + 0.44 + j * 0.21, w: 0.06, h: 0.14,
        fill: { color: j === 0 ? q.color : "3A4A5A" }, line: { color: j === 0 ? q.color : "3A4A5A" }
      });
      s.addText(item, {
        x: qx + 0.26, y: qy + 0.42 + j * 0.21, w: w - 0.4, h: 0.22,
        fontSize: j === 0 ? 9.5 : 8.5, bold: j === 0,
        color: j === 0 ? WHITE : "8AAABB", fontFace: SANS
      });
    });
  });

  addTitleBlock(s, 11, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 12 — Codec Stack: Science of Sovereign Compression
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION L — CODEC STACK 1/2", CYAN);

  s.addText("CODEC STACK · PILLAR 1 OF 4", {
    x: 1.33, y: 0.6, w: 6.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "The Science of Sovereign Compression", 1.33, 0.82, 9.0, 0.68, 30);
  subheading(s, "Codebook · Codeword Encryption · Nucleus Attestation", 1.33, 1.52, 9.0, CYAN);
  s.addText("FIG. 07 — CODEC PIPELINE  ·  STATUS: ACTIVE", {
    x: 8.8, y: 0.82, w: 4.2, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.9, CYAN);

  // Left: 3 capability boxes
  const capabilities = [
    ["CBSDI-CR · CODEBOOK SOVEREIGNTY", "Codebook Sovereignty",
     "Corpus-bound domain inventory. Entropy-weighted K-means + spectral clustering builds a domain-optimised codebook. Merkle composition locks every codeword. Governance HMAC gates every revision."],
    ["CWSD-CR · CODEWORD ENCRYPTION", "Codeword Encryption",
     "K_codeword derives from CBSSD-CR. Every encode operation produces a VeriGate-anchored proof. Position-binding defeats substitution, replay, and reordering attacks."],
    ["NCASD-CR · NUCLEUS CODEC ATTESTATION", "Nucleus Codec Attestation",
     "Encoder only starts after binding both Codebook and Codeword Sovereignty declarations. Decode-time VeriGate re-derives. No unreceipted decode."],
  ];
  capabilities.forEach(([label, title, desc], i) => {
    const y = 2.05 + i * 1.5;
    s.addShape(pres.ShapeType.rect, {
      x: 1.33, y, w: 5.6, h: 1.35,
      fill: { color: "050E16" }, line: { color: CYAN, width: 0.6 }
    });
    s.addText(label, { x: 1.5, y: y + 0.1, w: 5.25, h: 0.2, fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: 1.5, y: y + 0.32, w: 5.25, h: 0.3, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: 1.5, y: y + 0.63, w: 5.25, h: 0.65, fontSize: 8.5, color: "8AAABB", fontFace: SANS, valign: "top" });
  });

  // Right: intent & bullets
  s.addShape(pres.ShapeType.rect, {
    x: 7.2, y: 2.05, w: 5.8, h: 4.5,
    fill: { color: "030C14" }, line: { color: "2A4A6A", width: 0.5 }
  });
  s.addText("CODEC SOVEREIGNTY INTENT", {
    x: 7.4, y: 2.2, w: 5.4, h: 0.22,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  const intents = [
    "The codebook is an evidence artefact, not a lookup table",
    "Every encoding operation is a chain event — ratio, key, and anchor receipted",
    "Decoding without re-deriving the VeriGate proof is rejected at runtime",
    "HMAC-gated revisions mean no silent codebook drift in production",
    "Three-layer binding (corpus → codeword → attestation) makes substitution impossible",
    "Court-provable: every bit of compressed data is re-derivable from the chain",
  ];
  intents.forEach((t, i) => bullet(s, t, 7.4, 2.55 + i * 0.56, 5.4, CYAN, i === 0));

  addTitleBlock(s, 12, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 13 — Codec Stack: Verification & Distribution
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION M — CODEC STACK 2/2", CYAN);

  s.addText("CODEC STACK · PILLAR 1 OF 4 — PART 2/2", {
    x: 1.33, y: 0.6, w: 6.5, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Verification & Distribution", 1.33, 0.82, 9.0, 0.68, 28);
  subheading(s, "VeriGate Bridge · Sovereign Platform Network · AI Intelligence Router", 1.33, 1.52, 10.67, CYAN);
  s.addText("FIG. 08 — DIST. PIPELINE  ·  STATUS: ACTIVE", {
    x: 9.0, y: 0.82, w: 4.0, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.9, CYAN);

  // Three cards side by side
  const cards13 = [
    ["VGBR-CR · VERIGATE SOVEREIGN BRIDGE", "VeriGate Sovereign Bridge",
     "Single Merkle-anchored audit trail. Re-derives rather than trusts. Every encode anchored to VeriGate proof. No unverified inference passes the gate."],
    ["SPNR-CR · SOVEREIGN PLATFORM NETWORK", "Sovereign Platform Network",
     "Cloudless receipt distribution. Per-node CRTA. ML-KEM-768 relay channel. Offline-capable with encrypted queue → flush on reconnect."],
    ["AIRR-CR · AI INTELLIGENCE ROUTER", "AI Intelligence Router",
     "Governance-gated model routing. Every model response receipted before delivery. Refuses unreceipted inference. Route, receipt, deliver."],
  ];
  cards13.forEach(([label, title, desc], i) => {
    const x = 1.33 + i * 3.9;
    s.addShape(pres.ShapeType.rect, {
      x, y: 2.05, w: 3.7, h: 2.4,
      fill: { color: "050E16" }, line: { color: CYAN, width: 0.7 }
    });
    s.addText(label, { x: x+0.14, y: 2.16, w: 3.44, h: 0.22, fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: x+0.14, y: 2.4, w: 3.44, h: 0.36, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: x+0.14, y: 2.8, w: 3.44, h: 1.5, fontSize: 8.5, color: "8AAABB", fontFace: SANS, valign: "top" });
  });

  divider(s, 4.6, CYAN);

  // Flow diagram
  const flow = ["Corpus", "Codebook-CR", "Codeword-CR", "Nucleus-CR", "VeriGate Bridge", "Platform Net", "AI Router-CR"];
  const fw = 10.67 / flow.length;
  flow.forEach((f, i) => {
    const x = 1.33 + i * fw;
    s.addShape(pres.ShapeType.rect, {
      x, y: 4.72, w: fw - 0.1, h: 0.4,
      fill: { color: "071828" }, line: { color: i === 0 || i === flow.length-1 ? CYAN : "2A4A6A", width: 0.5 }
    });
    s.addText(f, {
      x, y: 4.74, w: fw - 0.1, h: 0.36,
      fontSize: 8, bold: i === 0 || i === flow.length-1, color: i === 0 || i === flow.length-1 ? CYAN : "8AAABB",
      fontFace: SANS, align: "center"
    });
    if (i < flow.length - 1) {
      s.addShape(pres.ShapeType.line, {
        x: x + fw - 0.1, y: 4.92, w: 0.1, h: 0,
        line: { color: CYAN, width: 0.8 }
      });
    }
  });

  s.addText("From raw corpus to distributed inference: every bit compressed, every decision routed, every receipt chained.", {
    x: 1.33, y: 5.28, w: 10.67, h: 0.42,
    fontSize: 11, color: "B0CDE8", fontFace: SANS, italic: true
  });

  addTitleBlock(s, 13, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 14 — Infrastructure: Sovereign Compute
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, GREEN);
  addElevation(s, "ELEVATION N — INFRASTRUCTURE 1/3", GREEN);

  s.addText("INFRASTRUCTURE · PILLAR 2 OF 4 · PART 1/3 — SOVEREIGN COMPUTE", {
    x: 1.33, y: 0.6, w: 9.0, h: 0.2,
    fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Compute", 1.33, 0.82, 7.0, 0.62, 32, WHITE);
  subheading(s, "GP_RTOS AI Stack · PCM⁴ Sovereignty · Quadradisic Compute", 1.33, 1.46, 10.0, GREEN);
  s.addText("FIG. 09 — COMPUTE PIPELINE  ·  STATUS: ACTIVE", {
    x: 9.0, y: 0.82, w: 4.0, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, GREEN);

  const compute = [
    ["RTOS-CR · GP_RTOS AI STACK", "GP_RTOS AI Stack",
     "Boot scheduler → WCET → codebook → relay. OSCAL + CRTA export at every stage. A missed deadline is a chain event — not a silent skip.",
     ["Same scheduler binary from $35 Pi to federal data center", "WCET-CR → CODEBOOK-CR → RELAY-CR → OSCAL-CR boot chain", "Missed deadline sealed as chain event before operator alert"]],
    ["PCM4-CR · PCM⁴ SOVEREIGNTY STACK", "PCM⁴ Sovereignty Stack",
     "Four PCM disciplines unified on a single Raspberry Pi. Physics → crypto → compression → governance chain. One deployment covers four sovereign modes.",
     ["PCM Pulse Control · PCM Phase Control · PCM^RTOS Codec · PCM Cognitive", "Physics → codec → compression → evidence in one chain", "WCET-certified before any PCM mode is trusted"]],
    ["QDC-CR · QUADRADISIC COMPUTE", "Quadradisic Compute",
     "NEON SIMD Pi at 5 W. Four parallel codec lanes. Per-lane, per-cycle receipts. Battery / solar / emergency-power deployable.",
     ["Four codec lanes in parallel at 5 W — edge-power deployable", "Per-lane receipts: no lane can execute without a chain anchor", "Solar / battery deployable — sovereignty at the grid edge"]],
  ];

  compute.forEach(([label, title, desc, bullets], i) => {
    const y = 2.0 + i * 1.55;
    s.addShape(pres.ShapeType.rect, {
      x: 1.33, y, w: 10.67, h: 1.4,
      fill: { color: "050E16" }, line: { color: GREEN, width: 0.7 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 1.33, y, w: 0.06, h: 1.4,
      fill: { color: GREEN }, line: { color: GREEN }
    });
    s.addText(label, { x: 1.5, y: y + 0.1, w: 4.5, h: 0.2, fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: 1.5, y: y + 0.32, w: 4.5, h: 0.3, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: 1.5, y: y + 0.65, w: 4.5, h: 0.68, fontSize: 8, color: "8AAABB", fontFace: SANS });
    bullets.forEach((b, j) => {
      s.addShape(pres.ShapeType.rect, {
        x: 6.3, y: y + 0.2 + j * 0.36, w: 0.04, h: 0.14,
        fill: { color: GREEN }, line: { color: GREEN }
      });
      s.addText(b, {
        x: 6.44, y: y + 0.18 + j * 0.36, w: 5.4, h: 0.3,
        fontSize: 9, color: j === 0 ? WHITE : "8AAABB", fontFace: SANS, valign: "middle"
      });
    });
  });

  addTitleBlock(s, 14, GREEN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 15 — Infrastructure: Sovereign Networks & Grid
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, GREEN);
  addElevation(s, "ELEVATION O — INFRASTRUCTURE 2/3", GREEN);

  s.addText("INFRASTRUCTURE · PILLAR 2 OF 4 · PART 2/3 — SOVEREIGN NETWORKS", {
    x: 1.33, y: 0.6, w: 9.0, h: 0.2,
    fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Networks & Grid", 1.33, 0.82, 8.0, 0.62, 30, WHITE);
  subheading(s, "Home · Grid · Workstation Mesh · Financial Infrastructure", 1.33, 1.46, 10.0, GREEN);
  s.addText("FIG. 10 — NETWORKS  ·  STATUS: ACTIVE", {
    x: 9.5, y: 0.82, w: 3.5, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, GREEN);

  const networks = [
    ["HNS-CR · HOME NETWORK SOVEREIGNTY", "Home Network Sovereignty",
     "Sovereign routing and VeriGate-anchored traffic governance from the home gateway. Every device handshake receipted. No unreceipted inbound connection survives the gate."],
    ["GSC-CR · GRID SOVEREIGNTY CHAIN", "Grid Sovereignty Chain",
     "NERC CIP-aligned grid topology receipts. OT/IT convergence with a CRTA chain for every SCADA command. Autonomous anomaly detection that never fires without a receipt."],
    ["AIT-CR · AI TRANSPARENCY CHAIN", "AI Transparency Chain",
     "Every AI inference on the workstation or grid node is logged, receipted, and queryable live. Transparency is a live chain — not an audit report assembled after the fact."],
    ["FIR-CR · FINANCIAL INFRASTRUCTURE", "Financial Infrastructure",
     "Codec compresses financial data 40–65% with round-trip integrity. Risk gate posture receipts on every encode/decode. Compliance-ready for SEC, FINRA, FinCEN."],
  ];
  networks.forEach(([label, title, desc], i) => {
    const x = 1.33 + (i % 2) * 5.9;
    const y = 2.0 + Math.floor(i / 2) * 1.9;
    s.addShape(pres.ShapeType.rect, {
      x, y, w: 5.7, h: 1.75,
      fill: { color: "050E16" }, line: { color: GREEN, width: 0.6 }
    });
    s.addText(label, { x: x+0.14, y: y+0.1, w: 5.44, h: 0.2, fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: x+0.14, y: y+0.34, w: 5.44, h: 0.34, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: x+0.14, y: y+0.72, w: 5.44, h: 0.95, fontSize: 8.5, color: "8AAABB", fontFace: SANS, valign: "top" });
  });

  // WSM highlight
  s.addShape(pres.ShapeType.rect, {
    x: 1.33, y: 5.8, w: 10.67, h: 1.2,
    fill: { color: "050E16" }, line: { color: GREEN, width: 1.0 }
  });
  s.addText("WSM-CR · WORKSTATION MESH — Sovereign peer-to-peer mesh, every node a receipt issuer", {
    x: 1.5, y: 5.88, w: 10.4, h: 0.28,
    fontSize: 9.5, bold: true, color: WHITE, fontFace: SANS
  });
  const meshBullets = [
    "Same GP_RTOS scheduler across heterogeneous hardware — homogeneous governance",
    "SpiderClaw scan receipts every discovered device and connection on the mesh",
    "Per-node ML-KEM-768 keys — mesh is post-quantum encrypted end-to-end",
    "Financial and grid nodes share one network CRTA chain — all verticals receipted",
  ];
  meshBullets.forEach((b, i) => {
    s.addShape(pres.ShapeType.rect, { x: 1.5, y: 6.24 + i * 0.0, w: 0.04, h: 0.12, fill: { color: i===0 ? GREEN : "3A4A5A" }, line: { color: GREEN } });
    s.addText(b, { x: 1.64, y: 6.18 + i * 0.0, w: 10.2 / meshBullets.length, h: 0.2, fontSize: 7.5, color: i===0 ? WHITE : "8AAABB", fontFace: SANS });
  });
  // just place them side by side in 2 rows
  meshBullets.forEach((b, i) => {
    const bx = 1.5 + (i % 2) * 5.35;
    const by = 6.22 + Math.floor(i / 2) * 0.28;
    s.addShape(pres.ShapeType.rect, { x: bx, y: by+0.04, w: 0.04, h: 0.14, fill: { color: i===0 ? GREEN : "3A4A5A" }, line: { color: GREEN } });
    s.addText(b, { x: bx+0.14, y: by, w: 5.1, h: 0.24, fontSize: 7.5, color: i===0 ? WHITE : "8AAABB", fontFace: SANS });
  });

  addTitleBlock(s, 15, GREEN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 16 — Infrastructure: Sovereign Cryptographic Foundation
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, GREEN);
  addElevation(s, "ELEVATION P — INFRASTRUCTURE 3/3", GREEN);

  s.addText("INFRASTRUCTURE · PILLAR 2 OF 4 · PART 3/3 — CRYPTOGRAPHIC FOUNDATION", {
    x: 1.33, y: 0.6, w: 9.5, h: 0.2,
    fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Cryptographic Foundation", 1.33, 0.82, 9.0, 0.62, 28, WHITE);
  subheading(s, "Composition Algebra · ZK Proof Attestation · Nucleus KISS Suite", 1.33, 1.46, 10.0, GREEN);
  s.addText("FIG. 11 — CRYPTO FOUNDATION  ·  STATUS: ACTIVE", {
    x: 8.8, y: 0.82, w: 4.2, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, GREEN);

  // Left column: 3 capability boxes
  const cryptoCaps = [
    ["ACA-CR · COMPOSITION ALGEBRA EXTENSIONS", "Composition Algebra Ext.",
     "Trust Monoid over receipt composition. SMT-verified arithmetic core. Every composed proof is itself a receipted chain event."],
    ["ZKP-CR · ZK PROOF ATTESTATION SUITE", "ZK Proof Attestation",
     "9 ZKP systems: selective disclosure, compliance posture, audit proof. Court-admissible. Offline-verifiable. GP-NP-60."],
    ["KISS-CR · NUCLEUS KISS SOVEREIGNTY SUITE", "Nucleus KISS Suite",
     "Install + bundle + calibration + compression receipts + RTOS WCET + VeriGate gate + offline queue. GP-NP-61."],
  ];
  cryptoCaps.forEach(([label, title, desc], i) => {
    const y = 2.0 + i * 1.5;
    s.addShape(pres.ShapeType.rect, { x: 1.33, y, w: 5.6, h: 1.38, fill: { color: "050E16" }, line: { color: GREEN, width: 0.7 } });
    s.addText(label, { x: 1.5, y: y+0.1, w: 5.28, h: 0.2, fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: 1.5, y: y+0.34, w: 5.28, h: 0.32, fontSize: 12, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: 1.5, y: y+0.7, w: 5.28, h: 0.62, fontSize: 8.5, color: "8AAABB", fontFace: SANS, valign: "top" });
  });

  // Right column: key claims
  s.addShape(pres.ShapeType.rect, { x: 7.2, y: 2.0, w: 5.8, h: 4.55, fill: { color: "030C14" }, line: { color: "2A4A6A", width: 0.5 } });
  s.addText("CRYPTOGRAPHIC INTEGRITY CLAIMS", { x: 7.38, y: 2.12, w: 5.5, h: 0.22, fontSize: 6.5, bold: true, color: GREEN, fontFace: MONO, charSpacing: 2 });
  const claims = [
    "Trust Monoid — composition of receipts is itself a receipt",
    "SMT (Z3) machine-checks the arithmetic core — no manual proof trust",
    "9 ZKP systems: selective disclosure allows auditor proof without full exposure",
    "Offline-verifiable: ZKP bundle ships with every ATO pack",
    "KISS suite binds install, calibration, WCET, and offline queue in one chain",
    "Court-admissible: every proof re-derivable from public parameters",
    "ML-KEM-768 + ML-DSA-65 CNSA 2.0 compliance — hash-agile SHA-384/512",
  ];
  claims.forEach((c, i) => bullet(s, c, 7.38, 2.5 + i * 0.55, 5.5, GREEN, i === 0));

  addTitleBlock(s, 16, GREEN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 17 — Comms & Legal: Sovereign Communications
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, GOLD);
  addElevation(s, "ELEVATION Q — COMMS & LEGAL", GOLD);

  s.addText("COMMS & LEGAL · PILLAR 3 OF 4", {
    x: 1.33, y: 0.6, w: 5.0, h: 0.2,
    fontSize: 6.5, bold: true, color: GOLD, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Communications", 1.33, 0.82, 9.0, 0.62, 30, WHITE);
  subheading(s, "Messenger · MINT · Emergency · Visibility · Drone C2 · VCG Trade", 1.33, 1.46, 10.0, GOLD);
  s.addText("FIG. 12 — COMMS SOVEREIGNTY  ·  STATUS: ACTIVE", {
    x: 8.5, y: 0.82, w: 4.5, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, GOLD);

  // 3×2 grid of cards
  const comms = [
    ["SCSH-CR · C2 SERVICE", "Sovereign Messenger", "ML-KEM-768 C2 channel with per-message receipts. 6-channel architecture. Every message sealed before delivery."],
    ["MINT-CR · NETWORKING", "MINT Networking", "Post-quantum networking mesh. Every topology change is a chain event. Node-to-node session keys derived from ML-KEM-768."],
    ["ICS-CR · EMERGENCY MGMT", "Emergency Management", "ICS receipt chain. Every emergency declaration, resource dispatch, and status update is a chained, court-admissible record."],
    ["SVR-CR · VISIBILITY", "Sovereign Visibility", "Chain-proven situational awareness layer. No unreceipted sensor feeds reach the display. Visibility is a chain artefact."],
    ["DCHB-CR · DRONE C2", "Drone Command Hub", "Every drone command receipted before transmission. Autonomous mission receipts. No unreceipted C2 command reaches a UAV."],
    ["VCG-CR · TRADE GOV.", "VCG Trade Governance", "Trade document sovereignty: origin, customs, and delivery chained. Every cargo event a receipted, provable record."],
  ];
  const positions = [[1.33,2.0],[5.2,2.0],[9.07,2.0],[1.33,4.1],[5.2,4.1],[9.07,4.1]];
  comms.forEach(([label, title, desc], i) => {
    const [cx, cy] = positions[i];
    s.addShape(pres.ShapeType.rect, { x: cx, y: cy, w: 3.7, h: 1.85, fill: { color: "050E16" }, line: { color: GOLD, width: 0.6 } });
    s.addText(label, { x: cx+0.12, y: cy+0.1, w: 3.5, h: 0.22, fontSize: 6, bold: true, color: GOLD, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: cx+0.12, y: cy+0.34, w: 3.5, h: 0.3, fontSize: 11, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: cx+0.12, y: cy+0.67, w: 3.5, h: 1.1, fontSize: 8.5, color: "998877", fontFace: SANS, valign: "top" });
  });

  addTitleBlock(s, 17, GOLD);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 18 — Medical: Sovereign Healthcare Chains
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, RED);
  addElevation(s, "ELEVATION R — MEDICAL", RED);

  s.addText("MEDICAL · PILLAR 4 OF 4", {
    x: 1.33, y: 0.6, w: 5.0, h: 0.2,
    fontSize: 6.5, bold: true, color: RED, fontFace: MONO, charSpacing: 2
  });
  heading(s, "Sovereign Healthcare Chains", 1.33, 0.82, 9.0, 0.62, 30, WHITE);
  subheading(s, "CIED · CGM · BCI · Psychology · Sensor Fusion · Pharmacy", 1.33, 1.46, 10.0, RED);
  s.addText("FIG. 13 — MEDICAL SOVEREIGNTY  ·  STATUS: ACTIVE", {
    x: 8.5, y: 0.82, w: 4.5, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, RED);

  const medical = [
    ["FAM-CIED · GP-#1300+", "CIED Chain",
     "Cardiac Implantable Electronic Device Sovereignty. Pacemaker / ICD command receipted before delivery. Firmware update attestation. No unreceipted cardiac command."],
    ["FAM-CGM · GP-#1288+", "CGM Chain",
     "Closed-Loop Glucose/Insulin Sovereignty. Every insulin command receipted before delivery. Glycemic event log. FDA PMA bridge. Temporal binding."],
    ["FAM-BCI · GP-#1312+", "BCI Chain",
     "Brain-Computer Interface Sovereignty. Neural streaming receipted. Stimulation command receipt. AI inference receipt. Patient harm prevention gate."],
    ["FAM-PSY · GP-#1324+", "Psychology Chain",
     "DSM-5 → ICD-10 diagnostic derivation receipt. Clinician review gate. AI-assisted diagnostic flagged and receipted before clinician review."],
    ["FAM-SFX · GP-#1336+", "Sensor Fusion Chain",
     "Multi-modal sensor feeds receipted on ingestion, fused under Merkle composition tree. Single CRTA-anchored clinical intelligence API."],
    ["FAM-RX · GP-#1348+", "Pharmacy & Rx Chain",
     "Prescription sovereignty from prescriber to dispense. DEA schedule check, dispense receipt, patient confirmation chain. Every controlled substance dispensing is receipted."],
  ];
  const pos18 = [[1.33,2.0],[5.2,2.0],[9.07,2.0],[1.33,4.1],[5.2,4.1],[9.07,4.1]];
  medical.forEach(([label, title, desc], i) => {
    const [mx, my] = pos18[i];
    s.addShape(pres.ShapeType.rect, { x: mx, y: my, w: 3.7, h: 1.85, fill: { color: "050E16" }, line: { color: RED, width: 0.6 } });
    s.addText(label, { x: mx+0.12, y: my+0.1, w: 3.5, h: 0.22, fontSize: 6, bold: true, color: RED, fontFace: MONO, charSpacing: 2 });
    s.addText(title, { x: mx+0.12, y: my+0.34, w: 3.5, h: 0.3, fontSize: 11, bold: true, color: WHITE, fontFace: SANS });
    s.addText(desc,  { x: mx+0.12, y: my+0.67, w: 3.5, h: 1.1, fontSize: 8.5, color: "AA7777", fontFace: SANS, valign: "top" });
  });

  addTitleBlock(s, 18, RED);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 19 — One Receipt Chain — All Four Pillars
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION S — CRTA CHAIN ARCHITECTURE", CYAN);

  s.addText("CROSS-DOMAIN · ALL 4 PILLARS", {
    x: 1.33, y: 0.6, w: 5.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });
  heading(s, "One Receipt Chain. Every Domain.", 1.33, 0.82, 9.0, 0.62, 30, WHITE);
  subheading(s, "All 27+ receipts flow into a single CRTA Merkle root — PCM^RTOS", 1.33, 1.46, 10.0, CYAN);
  s.addText("FIG. 14 — CRTA ARCHITECTURE  ·  STATUS: ACTIVE", {
    x: 8.5, y: 0.82, w: 4.5, h: 0.28,
    fontSize: 7, color: "445566", fontFace: MONO, align: "right"
  });
  divider(s, 1.84, CYAN);

  // Four pillar columns
  const pillars = [
    { label: "CODEC STACK", color: CYAN,  receipts: ["CBSDI-CR","CWSD-CR","NCASD-CR","VGBR-CR","SPNR-CR","AIRR-CR"] },
    { label: "INFRASTRUCTURE", color: GREEN, receipts: ["RTOS-CR","PCM4-CR","QDC-CR","HNS-CR","GSC-CR","WSM-CR","ACA-CR","ZKP-CR","KISS-CR"] },
    { label: "COMMS & LEGAL", color: GOLD,  receipts: ["SCSH-CR","MINT-CR","ICS-CR","SVR-CR","DCHB-CR","VCG-CR"] },
    { label: "MEDICAL", color: RED,   receipts: ["CIED-CR","CGM-CR","BCI-CR","PSY-CR","SFX-CR","RX-CR"] },
  ];

  pillars.forEach((p, i) => {
    const px = 1.33 + i * 2.9;
    const pw = 2.72;
    s.addShape(pres.ShapeType.rect, { x: px, y: 2.0, w: pw, h: 3.2, fill: { color: "050E16" }, line: { color: p.color, width: 0.7 } });
    s.addText(p.label, { x: px+0.1, y: 2.08, w: pw-0.2, h: 0.24, fontSize: 7, bold: true, color: p.color, fontFace: MONO, align: "center", charSpacing: 1 });
    p.receipts.forEach((r, j) => {
      s.addShape(pres.ShapeType.rect, { x: px+0.14, y: 2.4 + j * 0.32, w: pw-0.28, h: 0.28, fill: { color: "071828" }, line: { color: "2A4A6A", width: 0.3 } });
      s.addText(r, { x: px+0.14, y: 2.4 + j * 0.32, w: pw-0.28, h: 0.28, fontSize: 8, color: "99CCDD", fontFace: MONO, align: "center", valign: "middle" });
    });
    // Down arrow
    s.addShape(pres.ShapeType.line, { x: px + pw/2, y: 5.25, w: 0, h: 0.4, line: { color: p.color, width: 1 } });
  });

  // Root block
  s.addShape(pres.ShapeType.rect, { x: 1.33, y: 5.7, w: 10.67, h: 1.1, fill: { color: "071828" }, line: { color: CYAN, width: 1.2 } });
  s.addText("PCM^RTOS — CRTA Merkle Anchor", {
    x: 1.5, y: 5.76, w: 3.5, h: 0.36,
    fontSize: 16, bold: true, color: CYAN, fontFace: SANS
  });
  s.addShape(pres.ShapeType.line, { x: 5.15, y: 5.78, w: 0, h: 0.94, line: { color: CYAN, width: 0.5 } });

  const rootStats = [
    ["TOTAL RECEIPTS", "27+", "across all 4 pillars"],
    ["CHAIN POLICY", "HMAC", "SHA-384 / SHA-512"],
    ["OFFLINE-CAPABLE", "YES", "queue → flush on reconnect"],
    ["COURT-ADMISSIBLE", "YES", "ZKP-verifiable, re-derivable"],
  ];
  rootStats.forEach((rs, i) => {
    const rx = 5.5 + i * 1.65;
    s.addText(rs[0], { x: rx, y: 5.78, w: 1.5, h: 0.2, fontSize: 6, color: "667788", fontFace: MONO, charSpacing: 1 });
    s.addText(rs[1], { x: rx, y: 6.0, w: 1.5, h: 0.36, fontSize: 20, bold: true, color: WHITE, fontFace: SANS });
    s.addText(rs[2], { x: rx, y: 6.38, w: 1.5, h: 0.22, fontSize: 7, color: MUTED, fontFace: SANS });
  });

  addTitleBlock(s, 19, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDE 20 — Sovereignty Menu Closing
// ─────────────────────────────────────────────────────────────────────────────
{
  const s = newSlide();
  addFrame(s, CYAN);
  addElevation(s, "ELEVATION T — SOVEREIGNTY SUMMARY", CYAN);

  s.addText("SOVEREIGNTY MENU — COMPLETE SPECIFICATION", {
    x: 1.33, y: 0.6, w: 8.0, h: 0.2,
    fontSize: 6.5, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2
  });

  // Blueprint annotation lines
  s.addShape(pres.ShapeType.line, { x: 0.95, y: 1.5, w: 0.38, h: 0, line: { color: CYAN, width: 0.8 } });
  s.addShape(pres.ShapeType.line, { x: 0.95, y: 1.5, w: 0, h: 1.0, line: { color: CYAN, width: 0.8 } });

  // Big closing statement
  s.addText("Every Domain.", {
    x: 1.33, y: 0.82, w: 11.0, h: 1.1,
    fontSize: 76, bold: true, color: WHITE, fontFace: SANS
  });
  s.addText("One Root.", {
    x: 1.33, y: 1.86, w: 11.0, h: 1.1,
    fontSize: 76, bold: true, color: CYAN, fontFace: SANS
  });
  s.addText("One Receipt.", {
    x: 1.33, y: 2.9, w: 11.0, h: 1.1,
    fontSize: 76, bold: true, color: WHITE, fontFace: SANS
  });

  divider(s, 4.15, CYAN);

  s.addShape(pres.ShapeType.line, { x: 1.33, y: 4.25, w: 0.27, h: 0, line: { color: CYAN, width: 1 } });
  s.addText("Four pillars. Twenty-nine sovereign capabilities. Every codec encode, every network packet, every AI inference, every medical command — receipted. Court-provable. Air-gap ready.", {
    x: 1.72, y: 4.18, w: 8.5, h: 0.6,
    fontSize: 11, color: "B0CDE8", fontFace: SANS, italic: true
  });

  // Domain score tiles
  const domains20 = [
    { label: "CODEC STACK",    color: CYAN,  count: "6",  unit: "capabilities" },
    { label: "INFRASTRUCTURE", color: GREEN, count: "11", unit: "capabilities" },
    { label: "COMMS & LEGAL",  color: GOLD,  count: "6",  unit: "capabilities" },
    { label: "MEDICAL",        color: RED,   count: "6",  unit: "capabilities" },
  ];
  domains20.forEach((d, i) => {
    const dx = 1.33 + i * 2.0;
    s.addShape(pres.ShapeType.rect, { x: dx, y: 4.92, w: 1.88, h: 0.88, fill: { color: "050E16" }, line: { color: d.color, width: 0.7 } });
    s.addText(d.label, { x: dx+0.1, y: 4.96, w: 1.7, h: 0.2, fontSize: 6, bold: true, color: d.color, fontFace: MONO, charSpacing: 2 });
    s.addText(d.count, { x: dx+0.1, y: 5.18, w: 1.7, h: 0.44, fontSize: 30, bold: true, color: WHITE, fontFace: SANS });
    s.addText(d.unit,  { x: dx+0.1, y: 5.62, w: 1.7, h: 0.16, fontSize: 7.5, color: "667788", fontFace: SANS });
  });
  // Total box
  s.addShape(pres.ShapeType.rect, { x: 9.35, y: 4.92, w: 2.65, h: 0.88, fill: { color: "071828" }, line: { color: CYAN, width: 1.0 } });
  s.addText("TOTAL CAPABILITIES", { x: 9.5, y: 4.96, w: 2.35, h: 0.2, fontSize: 6, bold: true, color: CYAN, fontFace: MONO, charSpacing: 2 });
  s.addText("29",    { x: 9.5, y: 5.18, w: 2.35, h: 0.44, fontSize: 30, bold: true, color: CYAN, fontFace: SANS });
  s.addText("across 4 sovereign pillars", { x: 9.5, y: 5.62, w: 2.35, h: 0.16, fontSize: 7.5, color: "8AAABB", fontFace: SANS });

  // Contact bar
  s.addShape(pres.ShapeType.rect, {
    x: 1.33, y: 5.95, w: 10.67, h: 0.42,
    fill: { color: "060F18" }, line: { color: "2A4A6A", width: 0.5 }
  });
  s.addText("gpcybersecurity.com", {
    x: 1.5, y: 5.99, w: 3.5, h: 0.34,
    fontSize: 11, color: CYAN, fontFace: SANS, bold: true
  });
  s.addText("GUARDIAN POSSE™ · SOVEREIGNTY PLATFORM", {
    x: 5.5, y: 5.99, w: 4.0, h: 0.34,
    fontSize: 8, color: "445566", fontFace: MONO, align: "center"
  });
  s.addText("CLASSIFICATION: FOR OFFICIAL DISTRIBUTION", {
    x: 9.8, y: 5.99, w: 3.8, h: 0.34,
    fontSize: 7.5, color: "445566", fontFace: MONO, align: "right"
  });

  addTitleBlock(s, 20, CYAN);
}

// ─────────────────────────────────────────────────────────────────────────────
// Write PPTX
// ─────────────────────────────────────────────────────────────────────────────
const outPath = join(OUT_DIR, "GP-Platform-Technical-Briefing.pptx");
await pres.writeFile({ fileName: outPath });
console.log(`✅ Exported 20-slide PPTX → ${outPath}`);
