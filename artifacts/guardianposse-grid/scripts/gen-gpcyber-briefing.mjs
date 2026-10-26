// GPCybersecurity.com — Executive Briefing PPTX Generator
// Run: node artifacts/guardianposse-grid/scripts/gen-gpcyber-briefing.mjs

import PptxGenJS from "pptxgenjs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { mkdirSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "../../../.local/outputs");
mkdirSync(OUT_DIR, { recursive: true });

// ── Brand tokens ─────────────────────────────────────────────────────────────
const BG      = "06192D";
const NAVY    = "1A3A5C";
const GOLD    = "E2B33C";
const BLUE    = "4F7FFF";
const PURPLE  = "7C6BF0";
const CARD    = "0A2240";
const WHITE   = "FFFFFF";
const MUTED   = "99AABB";
const RED_S   = "FF8F8F";
const GREEN   = "4ADE80";

const FONT = "Inter";
const TOTAL = 20;

// ── Create presentation ───────────────────────────────────────────────────────
const pres = new PptxGenJS();
pres.layout   = "LAYOUT_WIDE"; // 13.33 × 7.5
pres.title    = "GPCybersecurity.com — Executive Briefing 2026";
pres.author   = "Kojie Collins / Guardian Posse LLC";
pres.company  = "GPCybersecurity.com";
pres.subject  = "Defense-Grade Cybersecurity Intelligence · CMMC-Ready · AI Chain-of-Custody";

// ── Shared helpers ─────────────────────────────────────────────────────────────
function newSlide() {
  const s = pres.addSlide();
  s.background = { color: BG };
  return s;
}

function addLogo(s) {
  s.addShape(pres.ShapeType.roundRect, {
    x: 0.3, y: 0.18, w: 0.28, h: 0.28,
    rectRadius: 0.05, fill: { color: GOLD }, line: { color: GOLD }
  });
  s.addText("GPC", {
    x: 0.3, y: 0.18, w: 0.28, h: 0.28,
    fontSize: 6, bold: true, color: BG, align: "center", valign: "middle", fontFace: "Calibri"
  });
  s.addText("GPCybersecurity.com", {
    x: 0.65, y: 0.18, w: 2.8, h: 0.28,
    fontSize: 10, bold: true, color: WHITE, fontFace: FONT
  });
}

function addFolio(s, n) {
  s.addText("CONFIDENTIAL — GPCYBERSECURITY.COM — 2026", {
    x: 0.3, y: 6.9, w: 5.5, h: 0.22,
    fontSize: 7, color: "445566", fontFace: FONT, align: "left"
  });
  s.addText(`${String(n).padStart(2,"0")} / ${String(TOTAL).padStart(2,"0")}`, {
    x: 8.5, y: 6.9, w: 1.2, h: 0.22,
    fontSize: 7, color: "445566", fontFace: FONT, align: "right"
  });
}

function sectionBadge(s, label, x, y, w, color = GOLD) {
  s.addText(label, {
    x, y, w, h: 0.26,
    fontSize: 8, bold: true, color, fontFace: FONT, align: "center",
    fill: { color: BG }, line: { color, width: 0.5 },
    shape: pres.ShapeType.roundRect, rectRadius: 0.06
  });
}

function card(s, x, y, w, h, borderColor = GOLD) {
  s.addShape(pres.ShapeType.rect, {
    x, y, w, h,
    fill: { color: CARD }, line: { color: borderColor, width: 0.5 }
  });
}

function bigStat(s, value, label, x, y, w, h, valueColor = GOLD, borderColor = GOLD) {
  card(s, x, y, w, h, borderColor);
  s.addText(value, {
    x, y: y + 0.1, w, h: h * 0.5,
    fontSize: 32, bold: true, color: valueColor, fontFace: FONT, align: "center"
  });
  s.addText(label, {
    x, y: y + h * 0.55, w, h: h * 0.4,
    fontSize: 9, color: MUTED, fontFace: FONT, align: "center", valign: "middle"
  });
}

function bullet(s, text, x, y, w, accentColor = GOLD) {
  s.addShape(pres.ShapeType.rect, {
    x, y: y + 0.04, w: 0.05, h: 0.14,
    fill: { color: accentColor }, line: { color: accentColor }
  });
  s.addText(text, {
    x: x + 0.12, y, w: w - 0.12, h: 0.22,
    fontSize: 9.5, color: "CCDDEE", fontFace: FONT, valign: "middle"
  });
}

function check(s, text, x, y, w, pass = true) {
  s.addText(pass ? "✓" : "✗", {
    x, y, w: 0.22, h: 0.22,
    fontSize: 10, bold: true, color: pass ? GREEN : RED_S, fontFace: FONT, align: "center"
  });
  s.addText(text, {
    x: x + 0.25, y, w: w - 0.25, h: 0.22,
    fontSize: 9.5, color: pass ? "CCDDEE" : MUTED, fontFace: FONT, valign: "middle"
  });
}

function pillRow(s, labels, colors, y) {
  const baseX = 0.3;
  const colW = 12.73 / labels.length;
  labels.forEach((label, i) => {
    s.addText(label, {
      x: baseX + i * colW, y, w: colW - 0.1, h: 0.28,
      fontSize: 8, bold: true, color: colors[i], fontFace: FONT, align: "center",
      fill: { color: BG }, line: { color: colors[i], width: 0.5 },
      shape: pres.ShapeType.roundRect, rectRadius: 0.06
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 1 — Title
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  s.addText("July 2026", {
    x: 10.5, y: 0.18, w: 2.5, h: 0.22,
    fontSize: 9, color: "445566", fontFace: FONT, align: "right"
  });

  // Accent bar
  s.addShape(pres.ShapeType.rect, {
    x: 0, y: 1.0, w: 13.33, h: 0.04,
    fill: { color: GOLD }, line: { color: GOLD }
  });

  sectionBadge(s, "EXECUTIVE BRIEFING — CONFIDENTIAL", 3.2, 1.18, 6.9, GOLD);

  s.addText("GPCybersecurity.com", {
    x: 0.5, y: 1.65, w: 12.3, h: 1.1,
    fontSize: 52, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("Defense-Grade Cybersecurity Intelligence.", {
    x: 0.5, y: 2.75, w: 12.3, h: 0.65,
    fontSize: 28, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });
  s.addText("CMMC-Ready.  AI Chain-of-Custody.  Verified at Silicon.", {
    x: 1.0, y: 3.45, w: 11.3, h: 0.45,
    fontSize: 16, color: MUTED, fontFace: FONT, align: "center"
  });

  // Divider
  s.addShape(pres.ShapeType.line, {
    x: 2.5, y: 4.05, w: 8.33, h: 0,
    line: { color: "1A3A5C", width: 1 }
  });

  s.addText("Threat Intelligence  ·  CMMC L2 Assessment  ·  OT/ICS Security  ·  AI Governance", {
    x: 1.0, y: 4.2, w: 11.3, h: 0.32,
    fontSize: 11, color: MUTED, fontFace: FONT, align: "center"
  });

  pillRow(s,
    ["CMMC L2 Ready", "NIST AI RMF", "FIPS 140-3", "SDVOSB Eligible"],
    [GOLD, BLUE, BLUE, PURPLE],
    4.75
  );

  addFolio(s, 1);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 2 — The Problem
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "THE PROBLEM", 0.5, 0.8, 2.8, GOLD);

  s.addText("Threats are automated.\nDefenses are not.", {
    x: 0.4, y: 1.15, w: 5.4, h: 1.9,
    fontSize: 34, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("Every undetected intrusion in a DIB network is an unresolved contract liability — legal, operational, national security.", {
    x: 0.4, y: 3.2, w: 5.4, h: 0.9,
    fontSize: 11.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.45
  });

  bigStat(s, "$4.88M",  "Average data breach cost\n(IBM 2024)",                     6.2, 0.85, 3.2, 1.6, RED_S,  "FF5F5F");
  bigStat(s, "$500K",   "Average CMMC readiness cost\nper DIB contractor",           6.2, 2.65, 3.2, 1.6, GOLD,   GOLD);
  bigStat(s, "300%",    "Increase in OT/ICS attacks on\ndefense supply chain 2022–25", 6.2, 4.45, 3.2, 1.6, BLUE, BLUE);

  // Urgency callout
  s.addShape(pres.ShapeType.rect, {
    x: 9.7, y: 0.85, w: 3.3, h: 5.2,
    fill: { color: "0D1020" }, line: { color: "112233", width: 0.3 }
  });
  s.addShape(pres.ShapeType.rect, {
    x: 9.7, y: 0.85, w: 0.06, h: 5.2,
    fill: { color: RED_S }, line: { color: RED_S }
  });
  s.addText("UNRESOLVED\nLIABILITIES", {
    x: 9.85, y: 1.0, w: 3.0, h: 0.6,
    fontSize: 10, bold: true, color: RED_S, fontFace: FONT, align: "center"
  });
  [
    "Unverified AI decisions in OT networks",
    "Self-reported CMMC compliance that fails audit",
    "No chain-of-custody on safety-critical AI outputs",
    "Zero court-admissible records from AI inference",
    "Nation-state intrusions going undetected for 200+ days",
    "CMMC L2 deadline passed — contracts at risk",
  ].forEach((txt, i) => {
    s.addText(`• ${txt}`, {
      x: 9.85, y: 1.75 + i * 0.62, w: 3.05, h: 0.55,
      fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  addFolio(s, 2);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 3 — Why Now
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "WHY NOW", 0.5, 0.8, 2.0, RED_S);

  s.addText("The CMMC 2.0 enforcement window is open.", {
    x: 0.4, y: 1.15, w: 12.3, h: 0.65,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT
  });
  s.addText("Every major federal mandate is converging on the same requirement: verified AI chain-of-custody.", {
    x: 0.4, y: 1.85, w: 12.3, h: 0.35,
    fontSize: 12, color: MUTED, fontFace: FONT
  });

  const mandates = [
    {
      label: "CMMC L2 MANDATE",
      color: GOLD,
      headline: "CMMC L2 certification now required",
      body: "All DIB contractors handling CUI must demonstrate CMMC Level 2 compliance or lose contract eligibility. The enforcement window is open. Self-attestation is no longer sufficient for most CUI-handling contracts."
    },
    {
      label: "HEGSETH DIRECTIVE",
      color: BLUE,
      headline: "OT/AI chain-of-custody is federal law",
      body: "Secretary Hegseth accelerated OT/ICS cybersecurity compliance timelines across the DIB. OT/AI integration on defense platforms now requires verified chain-of-custody — not self-reported compliance. First directive to specifically name AI chain-of-custody."
    },
    {
      label: "REGULATORY CONVERGENCE",
      color: PURPLE,
      headline: "NIS 2 · EU AI Act · 10 CFR 73.54",
      body: "Three major frameworks converging on the same audit standard: tamper-evident, machine-readable, cryptographically-bound records for every AI decision. gpcybersecurity.com satisfies all three with a single deployment."
    }
  ];

  mandates.forEach((m, i) => {
    const x = 0.3 + i * 4.35;
    s.addShape(pres.ShapeType.rect, {
      x, y: 2.4, w: 4.2, h: 4.3,
      fill: { color: CARD }, line: { color: m.color, width: 0.75 }
    });
    s.addText(m.label, {
      x, y: 2.55, w: 4.2, h: 0.25,
      fontSize: 7.5, bold: true, color: m.color, fontFace: FONT, align: "center"
    });
    s.addText(m.headline, {
      x: x + 0.15, y: 2.9, w: 3.9, h: 0.7,
      fontSize: 13, bold: true, color: WHITE, fontFace: FONT, align: "center"
    });
    s.addShape(pres.ShapeType.line, {
      x: x + 0.3, y: 3.7, w: 3.6, h: 0,
      line: { color: m.color, width: 0.5 }
    });
    s.addText(m.body, {
      x: x + 0.15, y: 3.85, w: 3.9, h: 2.7,
      fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.45
    });
  });

  s.addShape(pres.ShapeType.rect, {
    x: 0.3, y: 6.5, w: 12.73, h: 0.22,
    fill: { color: "0D1820" }, line: { color: GOLD, width: 0.3 }
  });
  s.addText("gpcybersecurity.com is the only portal purpose-built to satisfy all three mandates with a single deployment.", {
    x: 0.5, y: 6.52, w: 12.33, h: 0.18,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });

  addFolio(s, 3);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 4 — Our Services — Four Lines
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "OUR SERVICES", 4.9, 0.7, 3.5, BLUE);

  s.addText("Four Service Lines. One Integrated Stack.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.6,
    fontSize: 30, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("Every service line shares a common cryptographic backbone — AI decisions are receipted from silicon to portal.", {
    x: 1.0, y: 1.75, w: 11.3, h: 0.3,
    fontSize: 11, color: MUTED, fontFace: FONT, align: "center"
  });

  const services = [
    {
      n: "01", title: "Threat Intelligence", color: GOLD,
      sub: "Adversary tracking · IOC feeds · Weekly briefs",
      desc: "Nation-state TTP monitoring across DIB verticals. OSINT fusion with classified feed correlation. Automated IOC dissemination to SIEM/SOAR stacks. Sector-specific reports, operator-delivered weekly.",
    },
    {
      n: "02", title: "CMMC L2 Assessment", color: BLUE,
      sub: "Gap analysis · SSP · C3PAO readiness",
      desc: "110-practice gap analysis against your current SSP. POA&M generation with prioritized remediation roadmap. C3PAO-ready audit packages — downloadable, cryptographically signed. Continuous monitoring.",
    },
    {
      n: "03", title: "OT/ICS Cybersecurity", color: PURPLE,
      sub: "Purdue L0–L4 · AI chain-of-custody · SCADA",
      desc: "Dual-firewall boundary enforcement across all Purdue model layers. AI decision chain-of-custody stamped before any OT command executes. Compatible with VxWorks, QNX, FreeRTOS, bare-metal SCADA.",
    },
    {
      n: "04", title: "AI Governance", color: GOLD,
      sub: "VeriGate V3 · NIST AI RMF · Receipt chain",
      desc: "Five-family verification across every AI inference. Independent re-derivation — fails closed. NIST AI RMF compliance bundle auto-generated per run. Court-admissible evidence package, portal-delivered.",
    },
  ];

  services.forEach((svc, i) => {
    const x = 0.3 + i * 3.27;
    s.addShape(pres.ShapeType.rect, {
      x, y: 2.25, w: 3.1, h: 4.5,
      fill: { color: CARD }, line: { color: svc.color, width: 0.75 }
    });
    s.addText(svc.n, {
      x, y: 2.38, w: 3.1, h: 0.25,
      fontSize: 8, bold: true, color: svc.color, fontFace: FONT, align: "center"
    });
    s.addText(svc.title, {
      x, y: 2.72, w: 3.1, h: 0.55,
      fontSize: 17, bold: true, color: WHITE, fontFace: FONT, align: "center"
    });
    s.addText(svc.sub, {
      x, y: 3.32, w: 3.1, h: 0.3,
      fontSize: 8, bold: true, color: svc.color, fontFace: FONT, align: "center"
    });
    s.addShape(pres.ShapeType.line, {
      x: x + 0.2, y: 3.7, w: 2.7, h: 0,
      line: { color: svc.color, width: 0.3 }
    });
    s.addText(svc.desc, {
      x: x + 0.12, y: 3.85, w: 2.86, h: 2.8,
      fontSize: 9, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.45
    });
  });

  addFolio(s, 4);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 5 — Threat Intelligence
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "THREAT INTELLIGENCE", 0.4, 0.8, 4.0, GOLD);

  s.addText("Continuous Adversary Tracking.\nSector-Specific. Operator-Delivered.", {
    x: 0.4, y: 1.15, w: 6.5, h: 1.6,
    fontSize: 26, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("Led by Kojie Collins — cybersecurity architect with 20+ years in defense intelligence, OT/ICS security, and threat research.", {
    x: 0.4, y: 2.85, w: 6.2, h: 0.6,
    fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  const capabilities = [
    "Nation-state TTP monitoring across DIB verticals",
    "OSINT fusion with classified feed correlation",
    "Automated IOC dissemination to SIEM/SOAR stacks",
    "Weekly threat briefs — sector-specific, operator-reviewed",
    "Quarterly adversary capability reports",
    "Incident-linked attribution with chain-of-custody receipts",
  ];
  capabilities.forEach((c, i) => bullet(s, c, 0.4, 3.62 + i * 0.42, 6.2, GOLD));

  // Right panel — intelligence types
  s.addShape(pres.ShapeType.rect, {
    x: 7.0, y: 0.75, w: 6.0, h: 5.9,
    fill: { color: "0D1020" }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("INTELLIGENCE TYPES", {
    x: 7.15, y: 0.9, w: 5.7, h: 0.28,
    fontSize: 9, bold: true, color: GOLD, fontFace: FONT
  });

  const intel = [
    { label: "STRATINT", desc: "Strategic — long-horizon adversary capability trends, nation-state campaign mapping" },
    { label: "TECHINT",  desc: "Technical — malware signatures, TTP catalogues, CVE correlation against DIB systems" },
    { label: "OSINT",    desc: "Open-source fusion — dark web, paste sites, public breach data, supply-chain leaks" },
    { label: "HUMINT",   desc: "Human — cleared network contacts, sector-specific source validation (not named publicly)" },
    { label: "SIGINT",   desc: "Signals — anomaly detection on OT protocol streams, AI inference timing deviation alerts" },
  ];
  intel.forEach((it, i) => {
    const y = 1.35 + i * 0.98;
    s.addShape(pres.ShapeType.rect, {
      x: 7.1, y, w: 5.8, h: 0.85,
      fill: { color: CARD }, line: { color: "1A3050", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 7.1, y, w: 0.06, h: 0.85,
      fill: { color: GOLD }, line: { color: GOLD }
    });
    s.addText(it.label, {
      x: 7.22, y: y + 0.06, w: 1.4, h: 0.25,
      fontSize: 8.5, bold: true, color: GOLD, fontFace: FONT
    });
    s.addText(it.desc, {
      x: 7.22, y: y + 0.33, w: 5.5, h: 0.44,
      fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  addFolio(s, 5);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 6 — CMMC L2 Readiness
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "CMMC L2 READINESS", 0.4, 0.8, 3.6, BLUE);

  s.addText("110 Practices.\nOne Portal. Zero Guesswork.", {
    x: 0.4, y: 1.15, w: 6.0, h: 1.7,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("gpcybersecurity.com maps every CMMC L2 control to a machine-readable, cryptographically-signed evidence package.", {
    x: 0.4, y: 2.95, w: 6.0, h: 0.6,
    fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  const features = [
    "Automated gap analysis against your current SSP",
    "POA&M generation with prioritized remediation roadmap",
    "C3PAO-ready audit packages — downloadable, cryptographically signed",
    "Continuous monitoring to prevent regression between assessments",
    "Role-based portal access: ISSO, ISSM, C3PAO assessor, legal counsel",
  ];
  features.forEach((f, i) => bullet(s, f, 0.4, 3.72 + i * 0.42, 6.2, BLUE));

  // Right: domains panel
  s.addShape(pres.ShapeType.rect, {
    x: 6.8, y: 0.75, w: 6.2, h: 6.0,
    fill: { color: "080E1A" }, line: { color: BLUE, width: 0.75 }
  });
  s.addText("CMMC L2 — 14 DOMAINS COVERED", {
    x: 7.0, y: 0.9, w: 5.8, h: 0.28,
    fontSize: 9, bold: true, color: BLUE, fontFace: FONT
  });

  const domains = [
    ["AC", "Access Control",           "22 practices"],
    ["AT", "Awareness & Training",      "3 practices"],
    ["AU", "Audit & Accountability",    "9 practices"],
    ["CA", "Assessment",                "9 practices"],
    ["CM", "Configuration Management", "9 practices"],
    ["IA", "Identification & Auth",     "11 practices"],
    ["IR", "Incident Response",         "3 practices"],
    ["MA", "Maintenance",               "6 practices"],
    ["MP", "Media Protection",          "9 practices"],
    ["PS", "Personnel Security",        "2 practices"],
    ["PE", "Physical Protection",       "6 practices"],
    ["RE", "Recovery",                  "4 practices"],
    ["RM", "Risk Management",           "3 practices"],
    ["SC/SI", "Sys & Comms Protection", "14 practices"],
  ];
  const col1 = domains.slice(0, 7);
  const col2 = domains.slice(7);
  [[col1, 7.0], [col2, 9.9]].forEach(([col, cx]) => {
    col.forEach(([code, name, count], i) => {
      const y = 1.35 + i * 0.68;
      s.addShape(pres.ShapeType.rect, {
        x: cx, y, w: 2.72, h: 0.56,
        fill: { color: CARD }, line: { color: "1A2A44", width: 0.3 }
      });
      s.addText(code, {
        x: cx + 0.08, y: y + 0.06, w: 0.55, h: 0.22,
        fontSize: 7.5, bold: true, color: BLUE, fontFace: FONT
      });
      s.addText(name, {
        x: cx + 0.66, y: y + 0.06, w: 1.8, h: 0.22,
        fontSize: 8, color: WHITE, fontFace: FONT
      });
      s.addText(count, {
        x: cx + 0.08, y: y + 0.3, w: 2.5, h: 0.18,
        fontSize: 7.5, color: MUTED, fontFace: FONT
      });
    });
  });

  addFolio(s, 6);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 7 — OT/ICS Cybersecurity
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "OT/ICS CYBERSECURITY", 0.4, 0.8, 4.0, PURPLE);

  s.addText("Purdue L0–L4 Zone Isolation.\nVerified at the Packet Level.", {
    x: 0.4, y: 1.15, w: 6.2, h: 1.6,
    fontSize: 26, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("Every OT command issued by an AI system carries a cryptographic receipt traceable to silicon.", {
    x: 0.4, y: 2.85, w: 6.2, h: 0.55,
    fontSize: 11, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  const ot = [
    "Dual-firewall boundary enforcement between IT and OT networks",
    "AI decision chain-of-custody stamped before any OT command executes",
    "Hegseth directive compliance — OT/AI requires verified chain-of-custody",
    "Compatible with VxWorks, QNX, FreeRTOS, and bare-metal SCADA stacks",
    "Anomaly detection on OT protocol streams (Modbus, DNP3, IEC 61850)",
    "10 CFR 73.54 nuclear safety-critical AI compliance path included",
  ];
  ot.forEach((o, i) => bullet(s, o, 0.4, 3.55 + i * 0.42, 6.2, PURPLE));

  // Purdue model graphic (text-only representation)
  s.addShape(pres.ShapeType.rect, {
    x: 6.9, y: 0.75, w: 6.1, h: 6.0,
    fill: { color: "070D18" }, line: { color: PURPLE, width: 0.75 }
  });
  s.addText("PURDUE MODEL — ZONE ISOLATION", {
    x: 7.1, y: 0.9, w: 5.7, h: 0.28,
    fontSize: 9, bold: true, color: PURPLE, fontFace: FONT
  });

  const zones = [
    { level:"L4", label:"Enterprise Network",   detail:"IT systems, ERP, corporate email",                color: "4F7FFF" },
    { level:"",   label:"🔒 FIREWALL BOUNDARY 1", detail:"IT / DMZ separation",                           color: RED_S,   iswall: true },
    { level:"L3", label:"Operations / DMZ",      detail:"Historian, MES, engineering workstations",        color: "7C6BF0" },
    { level:"L2", label:"Supervisory Control",   detail:"SCADA, HMI, control room systems",               color: GOLD },
    { level:"",   label:"🔒 FIREWALL BOUNDARY 2", detail:"Supervisory / control separation",              color: RED_S,   iswall: true },
    { level:"L1", label:"Control Network",       detail:"PLCs, DCS, safety instrumented systems",          color: GOLD },
    { level:"L0", label:"Field Devices",         detail:"Sensors, actuators — AI inference occurs here",  color: GREEN },
  ];

  zones.forEach((z, i) => {
    const y = 1.35 + i * 0.75;
    const isWall = z.iswall;
    s.addShape(pres.ShapeType.rect, {
      x: 7.05, y, w: 5.8, h: isWall ? 0.36 : 0.62,
      fill: { color: isWall ? "180808" : CARD },
      line: { color: z.color, width: isWall ? 1.0 : 0.3 }
    });
    if (!isWall) {
      s.addText(z.level, {
        x: 7.1, y: y + 0.08, w: 0.45, h: 0.25,
        fontSize: 9, bold: true, color: z.color, fontFace: FONT, align: "center"
      });
      s.addText(z.label, {
        x: 7.6, y: y + 0.05, w: 5.0, h: 0.25,
        fontSize: 10, bold: true, color: WHITE, fontFace: FONT
      });
      s.addText(z.detail, {
        x: 7.6, y: y + 0.33, w: 5.0, h: 0.2,
        fontSize: 8.5, color: MUTED, fontFace: FONT
      });
    } else {
      s.addText(z.label + "   " + z.detail, {
        x: 7.1, y: y + 0.07, w: 5.7, h: 0.22,
        fontSize: 8.5, bold: true, color: RED_S, fontFace: FONT, align: "center"
      });
    }
  });

  addFolio(s, 7);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 8 — AI Governance — VeriGate V3
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "AI GOVERNANCE — VERIGATE V3", 0.4, 0.8, 5.0, PURPLE);

  s.addText("Five Evidence Families.\nIndependent Re-derivation. Fails Closed.", {
    x: 0.4, y: 1.15, w: 5.5, h: 1.6,
    fontSize: 24, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("VeriGate never trusts a self-reported receipt. It independently re-derives AI output identity from every inference — no device, operator, or vendor needs to be trusted.", {
    x: 0.4, y: 2.85, w: 5.5, h: 0.8,
    fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  // Fail-closed box
  s.addShape(pres.ShapeType.rect, {
    x: 0.4, y: 3.8, w: 5.5, h: 1.6,
    fill: { color: "12082A" }, line: { color: PURPLE, width: 0.75 }
  });
  s.addText("FAIL-CLOSED GUARANTEE", {
    x: 0.55, y: 3.95, w: 5.2, h: 0.28,
    fontSize: 9, bold: true, color: PURPLE, fontFace: FONT
  });
  s.addText("Any broken link in the chain produces a hard FAIL — not a warning, not a flag. The system stops. This is non-negotiable in critical infrastructure. If VeriGate cannot re-derive, the output is rejected.", {
    x: 0.55, y: 4.3, w: 5.2, h: 1.0,
    fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  // Five families panel
  s.addText("FIVE EVIDENCE FAMILIES", {
    x: 6.2, y: 0.72, w: 6.8, h: 0.3,
    fontSize: 9.5, bold: true, color: PURPLE, fontFace: FONT
  });

  const families = [
    { id:"A", label:"Codec Lossless Allowlist",      desc:"Only pre-approved compression operations permitted. Silent codec substitution causes immediate governance failure." },
    { id:"B", label:"GOP Merkle Commitment",          desc:"Merkle tree over group-of-pictures — detects any inserted, dropped, or reordered frame in the inference session." },
    { id:"C", label:"Temporal pHash Chain",           desc:"Perceptual hash chain across frames — detects visual substitution even when raw bytes appear valid." },
    { id:"D", label:"Frame Sequence Gap Detection",   desc:"Proves session boundaries are gap-free. Every gap is a provable forensic event logged with full chain provenance." },
    { id:"E", label:"CRTA Iterative Frame-Tag Chain", desc:"HMAC chain over every frame's codebook binding. Primary tamper-evidence spine. Re-derivable by any auditor." },
  ];

  families.forEach((f, i) => {
    const y = 1.12 + i * 1.1;
    s.addShape(pres.ShapeType.rect, {
      x: 6.2, y, w: 6.8, h: 0.98,
      fill: { color: CARD }, line: { color: "1A1030", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 6.2, y, w: 0.06, h: 0.98,
      fill: { color: PURPLE }, line: { color: PURPLE }
    });
    s.addText(`  ${f.id}`, {
      x: 6.25, y: y + 0.08, w: 0.7, h: 0.22,
      fontSize: 11, bold: true, color: PURPLE, fontFace: FONT
    });
    s.addText(f.label, {
      x: 7.0, y: y + 0.06, w: 5.8, h: 0.28,
      fontSize: 10.5, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(f.desc, {
      x: 6.3, y: y + 0.4, w: 6.6, h: 0.5,
      fontSize: 9, color: MUTED, fontFace: FONT
    });
  });

  addFolio(s, 8);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 9 — The Compliance Portal
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "THE COMPLIANCE PORTAL", 4.5, 0.7, 4.3, GOLD);

  s.addText("gpcybersecurity.com", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.85,
    fontSize: 44, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });
  s.addText("One destination for every compliance obligation.", {
    x: 1.0, y: 1.98, w: 11.3, h: 0.35,
    fontSize: 14, color: MUTED, fontFace: FONT, align: "center"
  });

  // Frameworks row
  const frameworks = [
    { label:"CMMC L2",       sub:"110 practices · CUI scope · C3PAO-ready",           color: GOLD },
    { label:"NIST AI RMF",   sub:"Govern · Map · Measure · Manage",                    color: BLUE },
    { label:"EU AI Act",     sub:"High-risk AI · Tamper-evident audit logs",           color: PURPLE },
    { label:"10 CFR 73.54",  sub:"Nuclear cyber · Safety-critical AI chain",           color: GOLD },
  ];
  frameworks.forEach((f, i) => {
    const x = 0.3 + i * 3.27;
    s.addShape(pres.ShapeType.rect, {
      x, y: 2.5, w: 3.1, h: 1.1,
      fill: { color: CARD }, line: { color: f.color, width: 0.75 }
    });
    s.addText(f.label, {
      x, y: 2.62, w: 3.1, h: 0.35,
      fontSize: 14, bold: true, color: f.color, fontFace: FONT, align: "center"
    });
    s.addText(f.sub, {
      x, y: 3.02, w: 3.1, h: 0.5,
      fontSize: 8, color: MUTED, fontFace: FONT, align: "center"
    });
  });

  // Features
  const features = [
    { title:"Machine-Readable Audit Packages",  desc:"Every evidence bundle cryptographically signed and formatted for C3PAO, NRC, or legal counsel.",     color: GOLD },
    { title:"POA&M & SSP Generation",           desc:"Auto-generated Plan of Action & Milestones with prioritized remediation steps and owner assignment.", color: BLUE },
    { title:"Continuous Monitoring",            desc:"Real-time drift detection — alerts on compliance regression between formal assessments.",             color: PURPLE },
    { title:"Role-Based Portal Access",         desc:"ISSO, ISSM, C3PAO assessor, legal counsel — each sees exactly what they need, nothing more.",        color: GOLD },
  ];
  features.forEach((f, i) => {
    const x = 0.3 + i * 3.27;
    s.addShape(pres.ShapeType.rect, {
      x, y: 3.85, w: 3.1, h: 2.8,
      fill: { color: CARD }, line: { color: "112233", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x, y: 3.85, w: 3.1, h: 0.06,
      fill: { color: f.color }, line: { color: f.color }
    });
    s.addText(f.title, {
      x: x + 0.12, y: 3.98, w: 2.86, h: 0.45,
      fontSize: 10, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(f.desc, {
      x: x + 0.12, y: 4.48, w: 2.86, h: 2.1,
      fontSize: 9, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
    });
  });

  // Tagline
  s.addShape(pres.ShapeType.rect, {
    x: 0.3, y: 6.78, w: 12.73, h: 0.22,
    fill: { color: "0D1820" }, line: { color: GOLD, width: 0.3 }
  });
  s.addText("The governance layer IS the compliance evidence — not a report written after the fact.", {
    x: 0.5, y: 6.8, w: 12.33, h: 0.18,
    fontSize: 8, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });

  addFolio(s, 9);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 10 — How It Works — The Receipt Chain
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "HOW IT WORKS", 5.0, 0.7, 3.3, BLUE);

  s.addText("From Silicon Decision to Court-Admissible Record — at Kernel Speed.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 22, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });

  const steps = [
    {
      n:"①", title:"AI Inference Fires",
      desc:"The AI model produces an output inside the RTOS task scheduler at kernel interrupt priority.",
      color: GOLD
    },
    {
      n:"②", title:"PCM^RTOS Stamps a Receipt",
      desc:"The governance kernel captures the output before any network transmission and computes HMAC over {codebookId, version, bits, sequence, prevTag}.",
      color: BLUE
    },
    {
      n:"③", title:"VeriGate Re-derives Independently",
      desc:"VeriGate independently re-derives the receipt from raw inference inputs — comparing against the kernel-stamped receipt. No trust required.",
      color: PURPLE
    },
    {
      n:"④", title:"Compliance Portal Bundles Evidence",
      desc:"The signed receipt chain is packaged with ABA, NIST AI RMF, EU AI Act, and 10 CFR 73.54 compliance metadata.",
      color: BLUE
    },
    {
      n:"⑤", title:"Portal-Delivered Audit Package",
      desc:"Regulator-ready, downloadable, attorney-privileged on request. No retrofitting. No separate audit layer. No trust assumptions.",
      color: GOLD
    },
  ];

  steps.forEach((step, i) => {
    const y = 1.9 + i * 1.0;
    s.addShape(pres.ShapeType.rect, {
      x: 0.4, y, w: 9.0, h: 0.86,
      fill: { color: CARD }, line: { color: "1A2A44", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 0.4, y, w: 0.06, h: 0.86,
      fill: { color: step.color }, line: { color: step.color }
    });
    s.addText(step.n, {
      x: 0.55, y: y + 0.1, w: 0.55, h: 0.35,
      fontSize: 16, bold: true, color: step.color, fontFace: FONT
    });
    s.addText(step.title, {
      x: 1.18, y: y + 0.06, w: 7.0, h: 0.3,
      fontSize: 11, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(step.desc, {
      x: 1.18, y: y + 0.38, w: 8.1, h: 0.38,
      fontSize: 9, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  // Side callouts
  const callouts = [
    { label:"No trust\nassumptions",   color: GOLD },
    { label:"Kernel-speed\nstamp",     color: BLUE },
    { label:"Court-admissible\nrecord", color: PURPLE },
  ];
  callouts.forEach((c, i) => {
    s.addShape(pres.ShapeType.rect, {
      x: 9.7, y: 1.9 + i * 1.72, w: 3.3, h: 1.55,
      fill: { color: "0D1820" }, line: { color: c.color, width: 0.75 }
    });
    s.addText(c.label, {
      x: 9.75, y: 2.2 + i * 1.72, w: 3.2, h: 0.9,
      fontSize: 18, bold: true, color: c.color, fontFace: FONT, align: "center", valign: "middle"
    });
  });

  addFolio(s, 10);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 11 — Federal Mandates — The Convergence
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "FEDERAL MANDATES", 4.8, 0.7, 3.7, BLUE);

  s.addText("Every Major Framework Points at the Same Requirement.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 24, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("gpcybersecurity.com satisfies all five with a single deployment.", {
    x: 1.0, y: 1.7, w: 11.3, h: 0.3,
    fontSize: 11.5, color: MUTED, fontFace: FONT, align: "center"
  });

  const mandates = [
    {
      label: "CMMC L2", color: GOLD,
      req: "110 practices, mandatory for CUI-handling DIB",
      how: "gpcybersecurity.com portal delivers signed evidence package for all 110 practices across 14 domains."
    },
    {
      label: "NIST AI RMF", color: BLUE,
      req: "Govern, Map, Measure, Manage — AI risk lifecycle",
      how: "VeriGate V3 receipts + NIST AI RMF compliance bundle auto-generated per inference run."
    },
    {
      label: "EU AI Act", color: PURPLE,
      req: "High-risk AI systems require tamper-evident audit logs",
      how: "PCM^RTOS kernel receipts are tamper-evident by construction — chain breaks are forensic events."
    },
    {
      label: "10 CFR 73.54", color: GOLD,
      req: "Nuclear cyber rule — chain-of-custody for safety-critical AI",
      how: "VeriGate-backed FSS receipts with full Nucleus chain provenance. Court-admissible, re-derivable."
    },
    {
      label: "Hegseth Order", color: RED_S,
      req: "OT/AI integration requires verified chain-of-custody, not self-reported",
      how: "SpiderClaw on-prem agent delivers kernel-speed receipts to OT networks without cloud dependency."
    },
  ];

  mandates.forEach((m, i) => {
    const y = 2.2 + i * 0.9;
    s.addShape(pres.ShapeType.rect, {
      x: 0.4, y, w: 12.5, h: 0.78,
      fill: { color: CARD }, line: { color: "112233", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 0.4, y, w: 0.06, h: 0.78,
      fill: { color: m.color }, line: { color: m.color }
    });
    s.addText(m.label, {
      x: 0.55, y: y + 0.08, w: 2.0, h: 0.25,
      fontSize: 10, bold: true, color: m.color, fontFace: FONT
    });
    s.addText(`→  ${m.req}`, {
      x: 2.65, y: y + 0.06, w: 5.0, h: 0.28,
      fontSize: 9.5, color: WHITE, fontFace: FONT
    });
    s.addText(m.how, {
      x: 7.75, y: y + 0.06, w: 4.9, h: 0.55,
      fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
    s.addText("✓ COVERED", {
      x: 0.55, y: y + 0.42, w: 1.8, h: 0.22,
      fontSize: 7.5, bold: true, color: GREEN, fontFace: FONT
    });
  });

  addFolio(s, 11);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 12 — Nuclear Decommissioning
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "NUCLEAR DECOMMISSIONING", 0.4, 0.8, 4.8, GOLD);

  s.addText("The $500B+ Backlog Has\nZero Verified Receipts.", {
    x: 0.4, y: 1.15, w: 5.8, h: 1.6,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.1
  });
  s.addText("Unverified AI decisions in nuclear environments are not a compliance gap — they are a federal liability.", {
    x: 0.4, y: 2.85, w: 5.8, h: 0.6,
    fontSize: 11, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  const bullets_ = [
    "DOE legacy sites carry >$500B in decommissioning liability",
    "Every safety-critical AI decision requires a verifiable chain under 10 CFR 73.54",
    "FSS (Final Status Survey) verification requires traceable, court-admissible records",
    "GPCybersecurity delivers VeriGate-backed FSS receipts with full Nucleus chain provenance",
    "SpiderClaw agent deploys on air-gapped nuclear networks — no cloud dependency",
  ];
  bullets_.forEach((b, i) => bullet(s, b, 0.4, 3.62 + i * 0.42, 5.8, GOLD));

  bigStat(s, "$500B+",  "DOE nuclear decommissioning\nbacklog liability",               6.6, 0.9, 3.3, 1.8, GOLD,  GOLD);
  bigStat(s, "10 CFR",  "73.54 — Nuclear cyber rule\nchain-of-custody requirement",     6.6, 2.9, 3.3, 1.6, BLUE,  BLUE);
  bigStat(s, "100%",    "FSS receipts re-derivable\nby NRC auditor",                    6.6, 4.7, 3.3, 1.6, GREEN, GREEN);

  s.addShape(pres.ShapeType.rect, {
    x: 10.1, y: 0.9, w: 2.9, h: 5.4,
    fill: { color: "0D1820" }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("WHAT WE\nDELIVER", {
    x: 10.15, y: 1.05, w: 2.8, h: 0.55,
    fontSize: 9, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });
  [
    "VeriGate-backed FSS receipts",
    "Nucleus chain provenance log",
    "10 CFR 73.54 evidence package",
    "NRC-ready audit bundle",
    "Air-gapped SpiderClaw agent",
    "Court-admissible format",
  ].forEach((item, i) => {
    s.addText(`→  ${item}`, {
      x: 10.18, y: 1.75 + i * 0.68, w: 2.75, h: 0.55,
      fontSize: 8, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  addFolio(s, 12);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 13 — Sector Coverage
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "SECTOR COVERAGE", 5.0, 0.7, 3.3, BLUE);

  s.addText("Five Verticals. One Governance Standard.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("The same cryptographic receipt chain adapts to each sector's regulatory language.", {
    x: 1.0, y: 1.7, w: 11.3, h: 0.3,
    fontSize: 11, color: MUTED, fontFace: FONT, align: "center"
  });

  const sectors = [
    {
      name: "Defense Industrial Base",
      icon: "⚡", color: GOLD,
      tags: "CMMC L2 · CUI handling · OT/ICS · AI chain-of-custody",
      lines: [
        "CMMC L2 certification portal — all 110 practices covered",
        "OT/AI chain-of-custody for defense platform systems",
        "Hegseth directive compliance out of the box",
        "SpiderClaw on-prem agent for air-gapped DIB facilities",
      ]
    },
    {
      name: "Nuclear & Energy",
      icon: "☢", color: BLUE,
      tags: "10 CFR 73.54 · NRC · DOE decommissioning",
      lines: [
        "VeriGate-backed FSS receipts with Nucleus provenance",
        "Safety-critical AI chain under 10 CFR 73.54",
        "DOE decommissioning evidence — court-admissible",
        "Air-gapped deployment, no cloud dependency required",
      ]
    },
    {
      name: "Broadcast & Law Enforcement",
      icon: "📡", color: PURPLE,
      tags: "VeriGate · Body-cam chain · Evidentiary integrity",
      lines: [
        "VeriGate frame anchoring for live broadcast pipelines",
        "Body-cam video chain-of-custody — court-admissible",
        "Temporal pHash chain for evidentiary integrity",
        "Law enforcement AI decision audit trail",
      ]
    },
    {
      name: "Legal & Financial",
      icon: "⚖", color: GOLD,
      tags: "ABA ethics · AI decision receipts · Litigation",
      lines: [
        "AI-assisted legal decision receipts for litigation",
        "ABA ethics compliance — attorney-privileged audit packages",
        "Financial AI model governance (SEC, FINRA alignment)",
        "Bias audit readiness for AI-assisted hiring/lending",
      ]
    },
    {
      name: "Healthcare & Life Sciences",
      icon: "🏥", color: GREEN,
      tags: "HIPAA · FDA SaMD · Clinical AI audit trails",
      lines: [
        "HIPAA-aligned AI audit trails — minimum necessary standard",
        "FDA SaMD governance — Software as a Medical Device",
        "Clinical decision AI receipt chain — malpractice-grade evidence",
        "IRB-compliant trial AI monitoring",
      ]
    },
  ];

  sectors.forEach((sec, i) => {
    const col = i < 3 ? i : i - 3;
    const row = i < 3 ? 0 : 1;
    const w   = i < 3 ? 4.1 : 6.2;
    const x   = i < 3 ? 0.3 + col * 4.35 : 0.3 + col * 6.57;
    const y   = 2.2 + row * 2.7;
    const h   = 2.4;

    s.addShape(pres.ShapeType.rect, {
      x, y, w, h,
      fill: { color: CARD }, line: { color: sec.color, width: 0.5 }
    });
    s.addText(sec.name, {
      x: x + 0.12, y: y + 0.1, w: w - 0.24, h: 0.3,
      fontSize: 11, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(sec.tags, {
      x: x + 0.12, y: y + 0.44, w: w - 0.24, h: 0.22,
      fontSize: 7.5, bold: true, color: sec.color, fontFace: FONT
    });
    sec.lines.forEach((line, j) => {
      s.addText(`• ${line}`, {
        x: x + 0.12, y: y + 0.74 + j * 0.4, w: w - 0.24, h: 0.36,
        fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
      });
    });
  });

  addFolio(s, 13);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 14 — Competitive Position
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "COMPETITIVE POSITION", 4.5, 0.7, 4.3, BLUE);

  s.addText("Everyone Else Adds Compliance After Deployment.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 24, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("We start at the silicon.", {
    x: 0.4, y: 1.68, w: 12.3, h: 0.4,
    fontSize: 20, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });

  const headers = ["Capability", "GPCyber", "CrowdStrike", "Tenable", "Palantir", "SentinelOne"];
  const colW = [4.0, 1.7, 1.7, 1.7, 1.7, 1.7];
  const colX = [0.3, 4.4, 6.1, 7.8, 9.5, 11.2];
  const colColors = [MUTED, GOLD, MUTED, MUTED, MUTED, MUTED];

  // Header row
  headers.forEach((h, i) => {
    s.addShape(pres.ShapeType.rect, {
      x: colX[i], y: 2.25, w: colW[i], h: 0.4,
      fill: { color: i === 1 ? "0A1A30" : "08101E" },
      line: { color: i === 1 ? GOLD : "1A2A44", width: i === 1 ? 0.75 : 0.3 }
    });
    s.addText(h, {
      x: colX[i], y: 2.25, w: colW[i], h: 0.4,
      fontSize: 9, bold: true, color: i === 1 ? GOLD : MUTED,
      fontFace: FONT, align: "center", valign: "middle"
    });
  });

  const rows = [
    ["AI chain-of-custody at silicon",    true,  false, false, false, false],
    ["Kernel-speed receipt stamp",         true,  false, false, false, false],
    ["Independent re-derivation",          true,  false, false, false, false],
    ["CMMC L2 compliance portal",         true,  false, true,  false, false],
    ["OT/ICS + AI integrated",            true,  false, false, true,  false],
    ["VeriGate 5-family verification",     true,  false, false, false, false],
    ["Patent-backed IP portfolio",         true,  false, false, false, false],
    ["Air-gapped on-prem deployment",      true,  false, false, true,  false],
    ["Court-admissible evidence packages", true,  false, false, false, false],
  ];

  rows.forEach((row, ri) => {
    const y = 2.78 + ri * 0.48;
    const bg = ri % 2 === 0 ? "0A1520" : "080E18";
    colX.forEach((cx, ci) => {
      s.addShape(pres.ShapeType.rect, {
        x: cx, y, w: colW[ci], h: 0.44,
        fill: { color: ci === 1 ? "0A1A30" : bg },
        line: { color: ci === 1 ? GOLD : "1A2A44", width: ci === 1 ? 0.5 : 0.2 }
      });
      if (ci === 0) {
        s.addText(row[0], {
          x: cx + 0.1, y, w: colW[0] - 0.15, h: 0.44,
          fontSize: 9.5, color: "CCDDEE", fontFace: FONT, valign: "middle"
        });
      } else {
        const val = row[ci];
        s.addText(val ? "✓" : "✗", {
          x: cx, y, w: colW[ci], h: 0.44,
          fontSize: 12, bold: true, color: val ? GREEN : "334455",
          fontFace: FONT, align: "center", valign: "middle"
        });
      }
    });
  });

  addFolio(s, 14);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 15 — IP Portfolio
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "IP PORTFOLIO", 5.2, 0.7, 2.9, GOLD);

  s.addText("600+ Inventions Filed.", {
    x: 0.4, y: 1.1, w: 8.0, h: 0.65,
    fontSize: 36, bold: true, color: WHITE, fontFace: FONT
  });
  s.addText("The Cybersecurity Stack Is Fully Patented.", {
    x: 0.4, y: 1.78, w: 8.0, h: 0.5,
    fontSize: 28, bold: true, color: GOLD, fontFace: FONT
  });
  s.addText("All applications filed July 7, 2026 with the USPTO. No competitor holds equivalent IP depth across AI governance, OT security, and cryptographic receipt architecture.", {
    x: 0.4, y: 2.4, w: 7.8, h: 0.7,
    fontSize: 10.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.4
  });

  const families = [
    { id:"FAM-ZC", name:"ZeroClaw",               desc:"Zero-trust cybersecurity chain — C2P/ZCR/TIA/RoE/ZTA/GPC receipts",     color: GOLD },
    { id:"FAM-SW", name:"SpiderClaw",              desc:"On-prem AI deployment agent with full audit chain — SCSL/SCAW/SCWV/SCGN", color: BLUE },
    { id:"FAM-OT", name:"OT-AI Command Provenance",desc:"AICP/AIBP/AIRS/AIPH command receipt chain for OT/ICS systems",           color: PURPLE },
    { id:"FAM-WG", name:"Watchdog Gov Oracle",     desc:"Real-time drift detection — WDGR/WDFI/WDRC/WDAG governance receipts",    color: GOLD },
    { id:"FAM-CM", name:"Config Mgmt Evidence",    desc:"CFG/CHG/DFT/CAB configuration audit chain (CMMC CA/CM domains)",         color: BLUE },
    { id:"FAM-IR", name:"Incident Response Evid.", desc:"INC/CTN/EVD/RCA evidence chain — CMMC IR domain, court-admissible",     color: PURPLE },
    { id:"FAM-PI", name:"Physics-Informed AI",     desc:"PFAI/CLAW/PIAI/PDAI — physics-anchored AI decision receipts",            color: GOLD },
    { id:"FAM-QD", name:"AIGoverner^RTOS",         desc:"TSOV/ISRI/MSOV/TPRF — quadradisic governance for real-time systems",     color: BLUE },
  ];

  families.forEach((f, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 0.4 + col * 7.1;
    const y = 3.3 + row * 0.8;
    s.addShape(pres.ShapeType.rect, {
      x, y, w: 6.8, h: 0.68,
      fill: { color: CARD }, line: { color: "112233", width: 0.3 }
    });
    s.addShape(pres.ShapeType.rect, {
      x, y, w: 0.06, h: 0.68,
      fill: { color: f.color }, line: { color: f.color }
    });
    s.addText(f.id, {
      x: x + 0.12, y: y + 0.06, w: 1.7, h: 0.22,
      fontSize: 8.5, bold: true, color: f.color, fontFace: FONT
    });
    s.addText(f.name, {
      x: x + 1.9, y: y + 0.06, w: 4.7, h: 0.22,
      fontSize: 9, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(f.desc, {
      x: x + 0.12, y: y + 0.34, w: 6.55, h: 0.26,
      fontSize: 8.5, color: MUTED, fontFace: FONT
    });
  });

  // Side stats
  s.addShape(pres.ShapeType.rect, {
    x: 8.5, y: 0.75, w: 4.5, h: 2.4,
    fill: { color: "0A1820" }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("600+", {
    x: 8.5, y: 0.85, w: 4.5, h: 1.2,
    fontSize: 60, bold: true, color: GOLD, fontFace: FONT, align: "center"
  });
  s.addText("inventions filed · July 2026", {
    x: 8.55, y: 1.95, w: 4.4, h: 0.3,
    fontSize: 9.5, color: MUTED, fontFace: FONT, align: "center"
  });

  addFolio(s, 15);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 16 — The Team
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "THE TEAM", 5.5, 0.7, 2.3, BLUE);

  s.addText("Built by Defense Intelligence Practitioners.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 26, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });

  const members = [
    {
      name: "Kojie Collins",
      role: "Founder & Cybersecurity Architect",
      color: GOLD,
      detail: [
        "20+ years defense intelligence, OT/ICS security, threat research",
        "Architect of gpcybersecurity.com compliance portal and threat intelligence practice",
        "Domain expertise: CMMC, NIST AI RMF, 10 CFR 73.54, OT/ICS protocol security",
        "Active CISO-network relationships across DIB, nuclear, and federal sectors",
        "gpcyber.com · gpcybersecurity.com",
      ]
    },
    {
      name: "Guardian Posse LLC",
      role: "IP & Platform Governance",
      color: BLUE,
      detail: [
        "600+ patent applications filed July 2026 covering the full governance stack",
        "Nucleus patent portfolio — AI governance, codec, RTOS, cross-domain sovereignty",
        "PCM^RTOS governance kernel — cryptographic receipts at kernel interrupt speed",
        "VeriGate V3 — independent re-derivation, five evidence families, fails closed",
        "Compliance portal infrastructure — CMMC L2, NIST AI RMF, EU AI Act, 10 CFR 73.54",
      ]
    },
    {
      name: "KAIROS (Chris Grauel / Ark-Tos)",
      role: "Threat Architecture",
      color: PURPLE,
      detail: [
        "Adversary modeling and cyber kill chain analysis",
        "Red team doctrine and offensive security architecture",
        "Threat intelligence framework design and validation",
        "Formal methods integration for cyber assurance cases",
        "gpcybersecurity.com threat architecture advisory",
      ]
    },
  ];

  members.forEach((m, i) => {
    const x = 0.3 + i * 4.35;
    s.addShape(pres.ShapeType.rect, {
      x, y: 1.85, w: 4.2, h: 4.9,
      fill: { color: CARD }, line: { color: m.color, width: 0.75 }
    });
    s.addShape(pres.ShapeType.rect, {
      x, y: 1.85, w: 4.2, h: 0.06,
      fill: { color: m.color }, line: { color: m.color }
    });
    s.addText(m.name, {
      x: x + 0.15, y: 2.0, w: 3.9, h: 0.45,
      fontSize: 14, bold: true, color: WHITE, fontFace: FONT
    });
    s.addText(m.role, {
      x: x + 0.15, y: 2.5, w: 3.9, h: 0.28,
      fontSize: 9, bold: true, color: m.color, fontFace: FONT
    });
    s.addShape(pres.ShapeType.line, {
      x: x + 0.2, y: 2.88, w: 3.8, h: 0,
      line: { color: m.color, width: 0.3 }
    });
    m.detail.forEach((d, j) => {
      s.addText(`• ${d}`, {
        x: x + 0.15, y: 3.0 + j * 0.55, w: 3.9, h: 0.5,
        fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
      });
    });
  });

  s.addShape(pres.ShapeType.rect, {
    x: 0.3, y: 6.85, w: 12.73, h: 0.28,
    fill: { color: "0D1820" }, line: { color: "1A2A44", width: 0.3 }
  });
  s.addText("Advisors: Active CISO networks across DIB, nuclear, broadcast, legal, and federal sectors.", {
    x: 0.5, y: 6.87, w: 12.33, h: 0.22,
    fontSize: 8, color: MUTED, fontFace: FONT, align: "center"
  });

  addFolio(s, 16);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 17 — Engagement Model
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "ENGAGEMENT MODEL", 4.8, 0.7, 3.7, GOLD);

  s.addText("Three Ways to Engage.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("Every tier delivers portal access to gpcybersecurity.com and cryptographically signed audit packages.", {
    x: 1.0, y: 1.7, w: 11.3, h: 0.3,
    fontSize: 11, color: MUTED, fontFace: FONT, align: "center"
  });

  const tiers = [
    {
      n: "①", label: "Assessment Sprint",
      price: "$50K",
      duration: "30-day fixed engagement",
      color: GOLD,
      includes: [
        "CMMC L2 full 110-practice gap analysis",
        "SSP review and delta identification",
        "POA&M with prioritized remediation roadmap",
        "C3PAO-ready assessment documentation",
        "30-day portal access included",
        "Kickoff + readout sessions with ISSO/ISSM",
      ]
    },
    {
      n: "②", label: "Managed Compliance",
      price: "Custom",
      duration: "Annual subscription",
      color: BLUE,
      includes: [
        "Continuous monitoring — real-time drift alerts",
        "Quarterly compliance audits and reporting",
        "Full portal access — all roles, all frameworks",
        "Monthly threat intelligence briefs",
        "Incident response evidence chain support",
        "Dedicated compliance advisor (12mo engagement)",
      ]
    },
    {
      n: "③", label: "Platform License",
      price: "Enterprise",
      duration: "On-prem or air-gapped",
      color: PURPLE,
      includes: [
        "VeriGate + Nucleus deployed on your infrastructure",
        "SpiderClaw on-prem agent — no cloud dependency",
        "PCM^RTOS kernel integration support",
        "Full IP license for internal deployment",
        "Source-available compliance for cleared facilities",
        "SLA-backed uptime + dedicated engineering support",
      ]
    },
  ];

  tiers.forEach((t, i) => {
    const x = 0.3 + i * 4.35;
    s.addShape(pres.ShapeType.rect, {
      x, y: 2.2, w: 4.2, h: 4.6,
      fill: { color: CARD }, line: { color: t.color, width: 1.0 }
    });
    s.addText(t.n, {
      x, y: 2.32, w: 4.2, h: 0.3,
      fontSize: 12, bold: true, color: t.color, fontFace: FONT, align: "center"
    });
    s.addText(t.label, {
      x, y: 2.66, w: 4.2, h: 0.4,
      fontSize: 16, bold: true, color: WHITE, fontFace: FONT, align: "center"
    });
    s.addText(t.price, {
      x, y: 3.1, w: 4.2, h: 0.55,
      fontSize: 28, bold: true, color: t.color, fontFace: FONT, align: "center"
    });
    s.addText(t.duration, {
      x, y: 3.68, w: 4.2, h: 0.24,
      fontSize: 9, color: MUTED, fontFace: FONT, align: "center"
    });
    s.addShape(pres.ShapeType.line, {
      x: x + 0.2, y: 4.0, w: 3.8, h: 0,
      line: { color: t.color, width: 0.3 }
    });
    t.includes.forEach((item, j) => {
      s.addText(`• ${item}`, {
        x: x + 0.15, y: 4.12 + j * 0.38, w: 3.9, h: 0.34,
        fontSize: 8.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
      });
    });
  });

  addFolio(s, 17);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 18 — Traction & Roadmap
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "TRACTION & ROADMAP", 4.8, 0.7, 3.7, BLUE);

  s.addText("What's Live. What's Next.", {
    x: 0.4, y: 1.1, w: 12.3, h: 0.55,
    fontSize: 28, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });

  // Current state
  s.addShape(pres.ShapeType.rect, {
    x: 0.3, y: 1.85, w: 6.1, h: 4.8,
    fill: { color: CARD }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("NOW — LIVE", {
    x: 0.45, y: 2.0, w: 5.8, h: 0.3,
    fontSize: 9, bold: true, color: GOLD, fontFace: FONT
  });
  [
    ["gpcybersecurity.com compliance portal", "Live — CMMC, NIST, EU AI Act, 10 CFR 73.54"],
    ["VeriGate V3", "Production-ready — 5-family verification active"],
    ["600+ patents filed", "USPTO applications submitted July 2026"],
    ["CMMC L2 evidence hub", "110 practices mapped, machine-readable packages"],
    ["ZeroClaw zero-trust chain", "Live in guardianposse-grid — C2P/ZCR/TIA/RoE/ZTA/GPC"],
    ["PCM^RTOS governance kernel", "Integration testbed live — 110 formal property proofs"],
  ].forEach(([title, desc], i) => {
    const y = 2.45 + i * 0.68;
    s.addText(`✓ ${title}`, {
      x: 0.5, y, w: 5.7, h: 0.26,
      fontSize: 9.5, bold: true, color: GREEN, fontFace: FONT
    });
    s.addText(desc, {
      x: 0.5, y: y + 0.26, w: 5.7, h: 0.3,
      fontSize: 8.5, color: MUTED, fontFace: FONT
    });
  });

  // Roadmap
  s.addShape(pres.ShapeType.rect, {
    x: 6.7, y: 1.85, w: 6.3, h: 4.8,
    fill: { color: "070D18" }, line: { color: BLUE, width: 0.75 }
  });
  s.addText("ROADMAP", {
    x: 6.85, y: 2.0, w: 5.9, h: 0.3,
    fontSize: 9, bold: true, color: BLUE, fontFace: FONT
  });

  const milestones = [
    { q:"Q3 2026", label:"SpiderClaw On-Prem Agent GA", color: GOLD },
    { q:"Q4 2026", label:"C3PAO partnership signed — first DIB assessments begin", color: BLUE },
    { q:"Q1 2027", label:"Nuclear sector pilot — 10 CFR 73.54 DOE partnership", color: PURPLE },
    { q:"Q2 2027", label:"Broadcast / law enforcement vertical launch", color: GOLD },
    { q:"Q3 2027", label:"Healthcare SaMD governance module (FDA alignment)", color: BLUE },
    { q:"Q4 2027", label:"International expansion — NIS 2 & EU AI Act markets", color: PURPLE },
  ];
  milestones.forEach((m, i) => {
    const y = 2.45 + i * 0.72;
    s.addShape(pres.ShapeType.rect, {
      x: 6.85, y, w: 5.95, h: 0.6,
      fill: { color: CARD }, line: { color: "1A2A44", width: 0.2 }
    });
    s.addShape(pres.ShapeType.rect, {
      x: 6.85, y, w: 0.06, h: 0.6,
      fill: { color: m.color }, line: { color: m.color }
    });
    s.addText(m.q, {
      x: 6.97, y: y + 0.06, w: 1.3, h: 0.22,
      fontSize: 8, bold: true, color: m.color, fontFace: FONT
    });
    s.addText(m.label, {
      x: 8.35, y: y + 0.06, w: 4.3, h: 0.44,
      fontSize: 9, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  addFolio(s, 18);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 19 — The Ask
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);
  sectionBadge(s, "THE ASK", 5.7, 0.7, 2.0, GOLD);

  s.addText("We Are Raising to Scale\nthe Mission-Critical Stack.", {
    x: 0.4, y: 1.1, w: 12.3, h: 1.25,
    fontSize: 32, bold: true, color: WHITE, fontFace: FONT, align: "center", lineSpacingMultiple: 1.1
  });

  // Use of funds
  s.addShape(pres.ShapeType.rect, {
    x: 0.3, y: 2.6, w: 7.5, h: 4.2,
    fill: { color: CARD }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("USE OF FUNDS", {
    x: 0.45, y: 2.75, w: 7.2, h: 0.28,
    fontSize: 9, bold: true, color: GOLD, fontFace: FONT
  });

  const uses = [
    ["40%  TEAM",         "Staff CMMC assessment practice — 3 C3PAO-trained assessors, 2 threat intelligence analysts, 1 OT/ICS engineer"],
    ["30%  GO-TO-MARKET", "C3PAO partnership program, DIB sector outreach, nuclear vertical pilot, sales engineering"],
    ["20%  R&D",          "SpiderClaw on-prem agent GA, VeriGate V4 planning, NIS 2 / EU AI Act compliance modules"],
    ["10%  OPS",          "Portal infrastructure, SLA commitments, security audit, legal and IP maintenance"],
  ];
  uses.forEach(([label, desc], i) => {
    const y = 3.18 + i * 0.85;
    s.addShape(pres.ShapeType.rect, {
      x: 0.4, y, w: 7.3, h: 0.72,
      fill: { color: "0A1520" }, line: { color: "1A2A44", width: 0.2 }
    });
    s.addText(label, {
      x: 0.55, y: y + 0.07, w: 2.0, h: 0.25,
      fontSize: 9.5, bold: true, color: GOLD, fontFace: FONT
    });
    s.addText(desc, {
      x: 2.65, y: y + 0.05, w: 5.0, h: 0.6,
      fontSize: 9, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  // Right panel
  s.addShape(pres.ShapeType.rect, {
    x: 8.1, y: 2.6, w: 4.9, h: 4.2,
    fill: { color: "070D18" }, line: { color: BLUE, width: 0.75 }
  });
  s.addText("MILESTONES\nFUNDS UNLOCK", {
    x: 8.25, y: 2.75, w: 4.6, h: 0.55,
    fontSize: 9, bold: true, color: BLUE, fontFace: FONT
  });
  [
    "First 3 CMMC L2 assessments closed",
    "SpiderClaw on-prem agent GA",
    "Nuclear sector DOE pilot signed",
    "C3PAO partnership formalized",
    "ARR $[Y]M by end of 2027",
  ].forEach((item, i) => {
    s.addText(`→  ${item}`, {
      x: 8.25, y: 3.42 + i * 0.65, w: 4.6, h: 0.55,
      fontSize: 9.5, color: MUTED, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  addFolio(s, 19);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SLIDE 20 — Contact & Next Steps
// ═══════════════════════════════════════════════════════════════════════════════
{
  const s = newSlide();
  addLogo(s);

  // Full-bleed accent bar
  s.addShape(pres.ShapeType.rect, {
    x: 0, y: 1.0, w: 13.33, h: 0.04,
    fill: { color: GOLD }, line: { color: GOLD }
  });

  s.addText("GPCybersecurity.com", {
    x: 0.4, y: 1.25, w: 12.3, h: 1.0,
    fontSize: 48, bold: true, color: WHITE, fontFace: FONT, align: "center"
  });
  s.addText("Defense-Grade. Cryptographically Verified. Court-Admissible.", {
    x: 1.0, y: 2.3, w: 11.3, h: 0.38,
    fontSize: 14, color: MUTED, fontFace: FONT, align: "center"
  });

  s.addShape(pres.ShapeType.line, {
    x: 2.5, y: 2.78, w: 8.33, h: 0,
    line: { color: "1A3A5C", width: 1 }
  });

  // Contact
  s.addShape(pres.ShapeType.rect, {
    x: 0.9, y: 3.05, w: 5.3, h: 2.9,
    fill: { color: CARD }, line: { color: GOLD, width: 0.75 }
  });
  s.addText("CONTACT", {
    x: 1.05, y: 3.22, w: 5.0, h: 0.28,
    fontSize: 9, bold: true, color: GOLD, fontFace: FONT
  });
  [
    ["Founder",  "Kojie Collins"],
    ["Portal",   "gpcybersecurity.com"],
    ["Advisory", "gpcyber.com"],
    ["Entity",   "Guardian Posse LLC"],
  ].forEach(([label, val], i) => {
    s.addText(label, {
      x: 1.05, y: 3.62 + i * 0.52, w: 1.4, h: 0.3,
      fontSize: 9, bold: true, color: MUTED, fontFace: FONT
    });
    s.addText(val, {
      x: 2.55, y: 3.62 + i * 0.52, w: 3.5, h: 0.3,
      fontSize: 10, color: WHITE, fontFace: FONT
    });
  });

  // Next steps
  s.addShape(pres.ShapeType.rect, {
    x: 7.1, y: 3.05, w: 5.9, h: 2.9,
    fill: { color: "070D18" }, line: { color: BLUE, width: 0.75 }
  });
  s.addText("IMMEDIATE NEXT STEPS", {
    x: 7.25, y: 3.22, w: 5.6, h: 0.28,
    fontSize: 9, bold: true, color: BLUE, fontFace: FONT
  });
  [
    "Schedule a 45-minute technical briefing",
    "Request a live VeriGate demonstration",
    "Start your CMMC L2 gap assessment",
  ].forEach((step, i) => {
    s.addText(`→  ${step}`, {
      x: 7.25, y: 3.65 + i * 0.72, w: 5.6, h: 0.6,
      fontSize: 10.5, color: WHITE, fontFace: FONT, lineSpacingMultiple: 1.3
    });
  });

  // Badge row
  pillRow(s,
    ["CMMC L2 Ready", "NIST AI RMF", "FIPS 140-3", "SDVOSB Eligible"],
    [GOLD, BLUE, BLUE, PURPLE],
    6.2
  );

  s.addText("CONFIDENTIAL — GPCYBERSECURITY.COM — GUARDIAN POSSE LLC — 2026", {
    x: 0.3, y: 6.9, w: 12.73, h: 0.22,
    fontSize: 7, color: "445566", fontFace: FONT, align: "center"
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Write file
// ═══════════════════════════════════════════════════════════════════════════════
const outPath = join(OUT_DIR, "GPCybersecurity-Executive-Briefing-2026.pptx");
await pres.writeFile({ fileName: outPath });
console.log(`✓ Written: ${outPath}`);
