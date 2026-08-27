import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(root, "deliverables", "HiveMind_Water_Wastewater_OT_Defense.pdf");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });

const page = { width: 612, height: 792 };
const margin = 38;
const contentWidth = page.width - margin * 2;
const navy = "#081D36";
const navy2 = "#10385B";
const ink = "#17304A";
const slate = "#5E7183";
const pale = "#F3F7FA";
const line = "#D7E3EA";
const teal = "#00A99D";
const cyan = "#008CC2";
const gold = "#D49B2A";
const red = "#B94B4B";
const white = "#FFFFFF";
const fonts = {
  regular: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  bold: "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  mono: "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
};
const gpLogo = path.join(root, ".agents/outputs/source-handout/page-1-image-3.png");
const bfsLogo = path.join(root, ".agents/outputs/source-handout/page-1-image-4.png");

const doc = new PDFDocument({
  size: [page.width, page.height],
  margins: { top: 0, bottom: 0, left: 0, right: 0 },
  info: {
    Title: "HiveMind Water & Wastewater OT Defense",
    Author: "Guardian Posse and Brown Federal Services",
    Subject: "Governed cybersecurity and evidence architecture for water and wastewater operations",
  },
});
doc.pipe(fs.createWriteStream(outputPath));
doc.registerFont("regular", fonts.regular);
doc.registerFont("bold", fonts.bold);
doc.registerFont("mono", fonts.mono);

function fill(color: string) {
  doc.fillColor(color);
}
function stroke(color: string) {
  doc.strokeColor(color);
}
function font(name: "regular" | "bold" | "mono", size: number) {
  doc.font(name).fontSize(size);
}
function text(value: string, x: number, y: number, width: number, options: PDFKit.Mixins.TextOptions = {}) {
  doc.text(value, x, y, { width, ...options });
}
function rr(x: number, y: number, w: number, h: number, radius = 12, color?: string, border?: string) {
  if (color) fill(color);
  if (border) stroke(border);
  doc.roundedRect(x, y, w, h, radius);
  if (color && border) doc.fillAndStroke();
  else if (color) doc.fill();
  else if (border) doc.stroke();
}
function lineTo(x1: number, y1: number, x2: number, y2: number, color = line, width = 1) {
  stroke(color);
  doc.lineWidth(width).moveTo(x1, y1).lineTo(x2, y2).stroke();
}
function dot(x: number, y: number, r: number, color: string) {
  fill(color);
  doc.circle(x, y, r).fill();
}
function pill(label: string, x: number, y: number, color = teal, bg = "#E5F5F3") {
  font("bold", 7.6);
  const w = doc.widthOfString(label) + 18;
  rr(x, y, w, 20, 10, bg);
  fill(color);
  text(label, x + 9, y + 6, w - 18, { characterSpacing: 0.6 });
  return w;
}
function heading(kicker: string, title: string, y: number, dark = false) {
  const titleColor = dark ? white : ink;
  const kickerColor = dark ? "#73E2D3" : teal;
  font("bold", 8);
  fill(kickerColor);
  text(kicker.toUpperCase(), margin, y, contentWidth, { characterSpacing: 1.4 });
  font("bold", 22);
  fill(titleColor);
  text(title, margin, y + 17, contentWidth, { lineGap: 2 });
}
function paragraph(value: string, x: number, y: number, width: number, size = 10, color = slate, opts: PDFKit.Mixins.TextOptions = {}) {
  font("regular", size);
  fill(color);
  text(value, x, y, width, { lineGap: 3, ...opts });
}
function card(x: number, y: number, w: number, h: number, accent = teal, bg = white) {
  rr(x, y, w, h, 12, bg, line);
  doc.rect(x, y, w, 4).fill(accent);
}
function brandMark(x: number, y: number, scale = 1, dark = false) {
  const c = dark ? "#75E9DD" : teal;
  stroke(c);
  doc.lineWidth(1.4 * scale);
  doc.circle(x, y, 13 * scale).stroke();
  doc.circle(x, y, 5 * scale).stroke();
  lineTo(x - 19 * scale, y, x - 7 * scale, y, c, 1.2 * scale);
  lineTo(x + 7 * scale, y, x + 19 * scale, y, c, 1.2 * scale);
  lineTo(x, y - 19 * scale, x, y - 7 * scale, c, 1.2 * scale);
  lineTo(x, y + 7 * scale, x, y + 19 * scale, c, 1.2 * scale);
  dot(x, y, 2.3 * scale, gold);
}
function footer(pageNumber: number, dark = false) {
  const y = page.height - 25;
  lineTo(margin, y - 9, page.width - margin, y - 9, dark ? "#FFFFFF33" : line, 0.7);
  font("regular", 7.3);
  fill(dark ? "#D9E8EF" : slate);
  text("GUARDIAN POSSE  ·  HIVEMIND GOVERNANCE BRIEF  ·  AUGUST 2026", margin, y, 400);
  text(String(pageNumber).padStart(2, "0"), page.width - margin - 20, y, 20, { align: "right" });
}
function topBar(dark = false) {
  const bar = dark ? navy : white;
  fill(bar);
  doc.rect(0, 0, page.width, 28).fill();
  if (!dark) lineTo(margin, 27, page.width - margin, 27, line, 0.7);
  if (fs.existsSync(gpLogo)) doc.image(gpLogo, margin, 6, { fit: [18, 18] });
  font("bold", 8);
  fill(dark ? white : navy);
  text("GUARDIAN POSSE", margin + 25, 9, 145, { characterSpacing: 1.2 });
  brandMark(300, 14, 0.42, dark);
  font("bold", 7.2);
  fill(dark ? "#75E9DD" : teal);
  text("HIVEMIND", 313, 9, 95, { characterSpacing: 1.3 });
  if (fs.existsSync(bfsLogo)) doc.image(bfsLogo, page.width - margin - 18, 6, { fit: [18, 18] });
  font("bold", 7);
  fill(dark ? white : navy);
  text("BROWN FEDERAL SERVICES", page.width - margin - 140, 10, 118, { align: "right", characterSpacing: 0.65 });
}
function newPage(dark = false) {
  doc.addPage();
  if (dark) {
    fill(navy);
    doc.rect(0, 0, page.width, page.height).fill();
  }
  topBar(dark);
}
function bullet(value: string, x: number, y: number, width: number, color = slate, size = 9.2) {
  dot(x + 3, y + 6, 2.2, teal);
  paragraph(value, x + 13, y, width - 13, size, color);
}

// Page 1 — executive cover.
fill(navy);
doc.rect(0, 0, page.width, page.height).fill();
// Subtle orbital field.
for (const radius of [62, 88, 116, 147, 181, 220]) {
  stroke(radius % 2 ? "#1E587455" : "#00A99D25");
  doc.lineWidth(1);
  doc.circle(510, 125, radius).stroke();
}
for (let i = 0; i < 12; i++) {
  const a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
  dot(510 + Math.cos(a) * 138, 125 + Math.sin(a) * 138, 3, i % 3 === 0 ? gold : "#63D8D0");
}
if (fs.existsSync(gpLogo)) doc.image(gpLogo, margin, 48, { fit: [58, 58] });
font("bold", 9);
fill("#DCEBF2");
text("GUARDIAN POSSE", margin + 72, 57, 170, { characterSpacing: 2 });
font("regular", 8);
fill("#78DCD2");
text("A GOVERNED WATCH FOR CRITICAL INFRASTRUCTURE", margin + 72, 73, 265, { characterSpacing: 0.7 });
brandMark(455, 73, 1.1, true);
font("bold", 8);
fill("#75E9DD");
text("HIVEMIND", 475, 67, 90, { characterSpacing: 1.6 });
font("regular", 7);
fill("#DCEBF2");
text("12 AGENTS  ·  ONE SHARED CONTEXT  ·  NO UNWITNESSED DECISION", 347, 84, 225, { align: "right", characterSpacing: 0.3 });

font("bold", 31);
fill(white);
text("Water &\nWastewater OT Defense", margin, 173, 420, { lineGap: 1 });
font("regular", 14.5);
fill("#C6D9E4");
text("The attack path is only half the problem.\nThe other half is proving what happened next.", margin, 297, 400, { lineGap: 5 });
pill("EXECUTIVE BRIEF  ·  AUGUST 2026", margin, 374, "#BFEDEA", "#16445D");
if (fs.existsSync(bfsLogo)) doc.image(bfsLogo, 540, 119, { fit: [28, 28] });
font("bold", 6.4);
fill("#DCEBF2");
text("BROWN FEDERAL\nSERVICES", 454, 123, 78, { align: "right", characterSpacing: 0.55, lineGap: 1 });

// Hero flow.
font("bold", 8);
fill("#75E9DD");
text("FROM LOCAL SIGNAL TO GOVERNED STATE", margin, 423, contentWidth, { characterSpacing: 1.2 });
const flowY = 461;
const flow = [
  ["LOCAL", "Plant / Pi watcher", "#63D8D0"],
  ["C2", "AI Governor", "#6AB8FF"],
  ["HIVE", "12-agent review", "#C6A359"],
  ["RECEIPT", "Portable evidence", "#F0C66B"],
];
flow.forEach(([label, sub, color], i) => {
  const x = margin + i * 137;
  if (i > 0) lineTo(x - 21, flowY + 18, x - 6, flowY + 18, "#73E9DD88", 1.5);
  rr(x, flowY, 112, 64, 9, "#123A58", "#2E6985");
  dot(x + 18, flowY + 18, 5, color);
  font("bold", 7.5);
  fill("#A9E8E1");
  text(label, x + 31, flowY + 12, 73, { characterSpacing: 0.7 });
  font("regular", 8.4);
  fill(white);
  text(sub, x + 14, flowY + 33, 86, { lineGap: 2 });
});
rr(margin, 565, contentWidth, 104, 12, "#0E2D49", "#2E5D78");
font("bold", 11);
fill(white);
text("The proposition", margin + 20, 584, 180);
paragraph("A water utility should not have to choose between local awareness and accountable command. HiveMind connects both: local agents watch the environment; AI Governor constrains the decision path; every approved state change leaves a receipt that an operator, auditor, or public authority can examine.", margin + 20, 604, contentWidth - 40, 10, "#C6D9E4");
footer(1, true);

// Page 2 — story.
newPage();
heading("01  ·  A SHIFT IN THE LIFE OF A PLANT", "The moment the story changes", 58);
paragraph("At 02:17, an engineering workstation begins presenting a new state. The first question is operational: is the plant still in the state the operator approved? The second is institutional: can the organization prove the answer without trusting a single screen, service, or model?", margin, 112, contentWidth, 10.6, ink);

const storyY = 190;
const storyW = contentWidth / 2 - 8;
card(margin, storyY, storyW, 286, cyan, pale);
font("bold", 8);
fill(cyan);
text("THE LOCAL WITNESS", margin + 18, storyY + 21, storyW - 36, { characterSpacing: 1.1 });
font("bold", 17);
fill(ink);
text("The Pi does not\nmake the decision.", margin + 18, storyY + 42, storyW - 36, { lineGap: 2 });
paragraph("It watches the local boundary: LAN presence, approved device paths, service health, and the signals the deployment has authorized it to see. The LSOA boundary is loopback-only for local AI; it does not quietly turn a remote model into a local one.", margin + 18, storyY + 103, storyW - 36, 8.4, slate, { lineGap: 2.2 });
bullet("Observes without inventing a clean state.", margin + 18, storyY + 197, storyW - 36, slate, 7.8);
bullet("Queues evidence when connectivity is limited.", margin + 18, storyY + 228, storyW - 36, slate, 7.8);
bullet("Seals actions and handoffs for later review.", margin + 18, storyY + 259, storyW - 36, slate, 7.8);

card(margin + storyW + 16, storyY, storyW, 286, teal, "#F7FBFA");
font("bold", 8);
fill(teal);
text("THE C2 OVERWATCH", margin + storyW + 34, storyY + 21, storyW - 36, { characterSpacing: 1.1 });
font("bold", 17);
fill(ink);
text("AI Governor makes\nconfidence earn its way.", margin + storyW + 34, storyY + 42, storyW - 36, { lineGap: 2 });
paragraph("The C2 layer does not accept a consensus label because it sounds plausible. Each agent decision passes through the declared TSOV, ISRI, MSOV, and TPRF policy pillars. A failed pillar stops the governed path; it does not disappear behind a majority vote.", margin + storyW + 34, storyY + 103, storyW - 36, 8.4, slate, { lineGap: 2.2 });
bullet("No partial council receipt.", margin + storyW + 34, storyY + 197, storyW - 36, slate, 7.8);
bullet("No silent pillar failure.", margin + storyW + 34, storyY + 228, storyW - 36, slate, 7.8);
bullet("No claim of certainty beyond the evidence.", margin + storyW + 34, storyY + 259, storyW - 36, slate, 7.8);

font("bold", 8);
fill(teal);
text("A GOVERNED LOOP, NOT A BLACK BOX", margin, 506, contentWidth, { characterSpacing: 1.2 });
const steps = [
  ["01", "OBSERVE", "Local and connected signals are collected within an approved scope."],
  ["02", "CHALLENGE", "Drift, missing evidence, or a policy failure blocks a clean state."],
  ["03", "AUTHORIZE", "An operator or approved control path decides what may proceed."],
  ["04", "RECEIPT", "The decision, inputs, hashes, and outcome are sealed for review."],
];
steps.forEach(([n, label, desc], i) => {
  const x = margin + i * 137;
  if (i) lineTo(x - 14, 542, x - 4, 542, line, 1.2);
  dot(x + 8, 542, 9, i === 1 ? gold : navy);
  font("bold", 7);
  fill(white);
  text(n, x + 2, 538, 12, { align: "center" });
  font("bold", 8);
  fill(ink);
  text(label, x, 563, 118, { characterSpacing: 0.7 });
  paragraph(desc, x, 580, 118, 8.4);
});
rr(margin, 674, contentWidth, 54, 9, navy);
font("bold", 9);
fill("#75E9DD");
text("THE HUMAN DECISION REMAINS VISIBLE", margin + 16, 688, contentWidth - 32);
paragraph("HiveMind can constrain, challenge, and document an AI-assisted path. It does not replace utility safety procedures, incident command, or the authority of the people responsible for the plant.", margin + 16, 704, contentWidth - 32, 8.6, "#DCEBF2");
footer(2);

// Page 3 — the 12 agents.
newPage();
heading("02  ·  THE HIVEMIND", "Twelve agents. One shared context.", 58);
paragraph("The HiveMind is not a collection of chat personas. It is a mutual-watch architecture: each agent owns a different view of the posture, and the council cannot present a complete receipt unless the declared contributors and governance pillars clear.", margin, 112, contentWidth, 10.3, ink);

const agents = [
  ["SSP", "System Security Plan", "Maps the boundary, controls, and responsibilities."],
  ["SAR", "Security Assessment Report", "Turns live findings into tamper-evident assessment evidence."],
  ["COMPLY", "Cross-Framework Compliance", "Maps one posture to NIST, CMMC, SOC 2, and 800-53."],
  ["CONTROLS", "Control Monitoring", "Tracks control drift, CVEs, policy edits, and changes."],
  ["IR", "Incident Response", "Preserves a non-repudiable response timeline."],
  ["CONFIG", "Configuration Management", "Seals baseline transitions before remediation."],
  ["POA&M", "Plan of Action & Milestones", "Refreshes risk and milestones from new findings."],
  ["SCANS", "Vulnerability Scans", "Maps scan results into control-linked receipts."],
  ["THREAT", "Threat Intelligence", "Propagates situational awareness across the council."],
  ["AUDIT", "Audit & Evidence", "Aggregates portable evidence for independent review."],
  ["DOCS", "Document Intelligence", "Keeps SSP, SAR, RAR, and POA&M synchronized."],
  ["RAR", "Risk Assessment Report", "Keeps risk and assessment views in lockstep."],
];
const gridTop = 183;
const colW = (contentWidth - 14) / 2;
const rowH = 70;
agents.forEach(([short, full, desc], i) => {
  const col = i % 2;
  const row = Math.floor(i / 2);
  const x = margin + col * (colW + 14);
  const y = gridTop + row * (rowH + 10);
  const accent = [cyan, "#7D6CE2", teal, "#4A9BC8", red, "#2CB7A5", gold, "#D45372", "#D8742D", "#C14FC1", "#6A9D32", "#26A579"][i];
  card(x, y, colW, rowH, accent, i % 3 === 0 ? pale : white);
  dot(x + 18, y + 19, 10, accent);
  font("bold", 7.1);
  fill(white);
  text(String(i + 1).padStart(2, "0"), x + 8, y + 16, 20, { align: "center" });
  font("bold", 9.2);
  fill(ink);
  text(full, x + 36, y + 11, colW - 48, { lineGap: 1 });
  paragraph(desc, x + 36, y + 34, colW - 48, 7.7, slate, { lineGap: 2 });
});

rr(margin, 683, contentWidth, 56, 10, "#EAF7F5", "#B8E3DD");
brandMark(margin + 27, 711, 0.62);
font("bold", 10);
fill(ink);
text("When one agent learns, all learn.", margin + 49, 696, 240);
paragraph("A synchronization receipt binds the source agent, the full recipient set, and the timing of propagation before the next council cycle. Shared context becomes an auditable event, not an invisible assumption.", margin + 49, 713, contentWidth - 70, 8.5, slate);
footer(3);

// Page 4 — evidence and capabilities.
newPage();
heading("03  ·  VERIFIED CAPABILITIES", "Governance you can inspect", 58);
paragraph("The platform’s value is not a promise that every system is safe. It is a disciplined way to make the observed state, decision path, and limits legible to the people who must operate, govern, and review critical infrastructure.", margin, 112, contentWidth, 10.3, ink);

const capY = 180;
const capW = (contentWidth - 14) / 2;
const capabilities: Array<[string, string, string, string]> = [
  ["VERIGATE", "Portable evidence", "CRTA-sealed evidence chains, hash-linked artifacts, and public-key-verifiable packages designed for review outside the platform.", teal],
  ["SOVEREIGN PACKAGE", "Trusted deployment", "Manifest and target checks, selected-component receipts, blue/green activation, and rollback controls for governed releases.", cyan],
  ["LSOA + PI", "Local watch", "Loopback-only local model posture, inside-LAN awareness, offline queueing, and receipt-bound actions at the edge.", "#5E8BEA"],
  ["AI GOVERNOR", "C2 overwatch", "TSOV / ISRI / MSOV / TPRF pillars gate agent decisions; a full council receipt requires all declared contributors.", gold],
  ["NUCLEUS", "Bounded compression", "Guardian Posse-owned posture and evidence metadata can be trialed with exact-byte round-trip checks; the trial is not model certification.", "#9A63C8"],
  ["OT / PLC ASSURANCE", "Control context", "Exposure review, segmentation, approved baselines, drift signals, and change evidence around the live control environment.", red],
];
capabilities.forEach(([label, title, desc, accent], i) => {
  const col = i % 2;
  const row = Math.floor(i / 2);
  const x = margin + col * (capW + 14);
  const y = capY + row * 94;
  card(x, y, capW, 82, accent, white);
  font("bold", 7);
  fill(accent);
  text(label, x + 15, y + 15, capW - 30, { characterSpacing: 0.8 });
  font("bold", 11.2);
  fill(ink);
  text(title, x + 15, y + 29, capW - 30);
  paragraph(desc, x + 15, y + 48, capW - 30, 7.7, slate, { lineGap: 2 });
});

font("bold", 8);
fill(teal);
text("THE RECEIPT CHAIN", margin, 484, contentWidth, { characterSpacing: 1.2 });
const chainX = [margin + 18, margin + 130, margin + 242, margin + 354, margin + 466];
const chain = [
  ["INPUT", "scope"],
  ["AGENTS", "verdicts"],
  ["PILLARS", "gates"],
  ["COUNCIL", "Merkle root"],
  ["REVIEW", "portable"],
];
chain.forEach(([label, sub], i) => {
  if (i) lineTo(chainX[i - 1] + 18, 530, chainX[i] - 18, 530, "#79CFC7", 1.5);
  dot(chainX[i], 530, 18, i === 4 ? gold : navy);
  font("bold", 7);
  fill(white);
  text(String(i + 1).padStart(2, "0"), chainX[i] - 12, 526, 24, { align: "center" });
  font("bold", 7.7);
  fill(ink);
  text(label, chainX[i] - 43, 560, 86, { align: "center", characterSpacing: 0.6 });
  font("regular", 7.6);
  fill(slate);
  text(sub, chainX[i] - 43, 575, 86, { align: "center" });
});
rr(margin, 615, contentWidth, 81, 11, navy);
font("bold", 10);
fill("#75E9DD");
text("What “verified” means here", margin + 18, 631, 220);
paragraph("It means the declared artifact, hash, receipt relationship, or exact-byte round trip was checked within the stated boundary. It does not mean the platform independently certifies the plant, the model’s correctness, a regulatory outcome, or the future absence of attack.", margin + 18, 650, contentWidth - 36, 9, "#DCEBF2");
footer(4);

// Page 5 — deployment, boundary, and source.
newPage(true);
heading("04  ·  A PRACTICAL STARTING POINT", "Put the story on a change window.", 58, true);
paragraph("Begin with the exposure and remote-access path. Then establish a representative OT boundary, a local witness, and a governed C2 path. The objective is not to turn a utility into a science project; it is to make the next approved action easier to explain and harder to falsify.", margin, 112, contentWidth, 10.5, "#DCEBF2");

const deployY = 190;
const half = (contentWidth - 14) / 2;
card(margin, deployY, half, 230, cyan, "#103451");
font("bold", 8);
fill("#77D3F2");
text("CONNECTED OT PATH", margin + 18, deployY + 21, half - 36, { characterSpacing: 1.1 });
font("bold", 17);
fill(white);
text("Block exposure.\nConstrain traffic.", margin + 18, deployY + 43, half - 36, { lineGap: 2 });
paragraph("Secure gateways, segmentation, mediated remote access, and approved control paths reduce the route from an internet-facing asset to an operations outage.", margin + 18, deployY + 105, half - 36, 9, "#C6D9E4");
bullet("Review PLCs, HMIs, engineering workstations, and credentials.", margin + 18, deployY + 173, half - 36, "#C6D9E4", 7.8);
bullet("Baseline the representative environment before expansion.", margin + 18, deployY + 203, half - 36, "#C6D9E4", 7.8);

card(margin + half + 14, deployY, half, 230, teal, "#103451");
font("bold", 8);
fill("#75E9DD");
text("ISOLATED / RECOVERY PATH", margin + half + 32, deployY + 21, half - 36, { characterSpacing: 1.1 });
font("bold", 17);
fill(white);
text("Verify the defense\nbefore it arrives.", margin + half + 32, deployY + 43, half - 36, { lineGap: 2 });
paragraph("Move a reviewed package into the isolated environment, verify archive integrity and target architecture, activate the selected components, and record readiness.", margin + half + 32, deployY + 105, half - 36, 9, "#C6D9E4");
bullet("Readiness is observed only when explicit probes say ready.", margin + half + 32, deployY + 173, half - 36, "#C6D9E4", 7.8);
bullet("Installation is not proof that a GUI, model, or PLC is running.", margin + half + 32, deployY + 203, half - 36, "#C6D9E4", 7.8);

font("bold", 8);
fill("#75E9DD");
text("THE GOVERNED STATE", margin, 451, contentWidth, { characterSpacing: 1.2 });
const stateY = 490;
const states = [
  ["OBSERVED", "signal exists"],
  ["CHALLENGED", "drift / gap"],
  ["AUTHORIZED", "human or policy"],
  ["ACTED", "bounded change"],
  ["RECEIPTED", "reviewable proof"],
];
states.forEach(([label, sub], i) => {
  const x = margin + i * 112;
  if (i) lineTo(x - 12, stateY + 14, x - 3, stateY + 14, "#75E9DD99", 1.4);
  rr(x, stateY, 98, 48, 8, i === 4 ? "#765C23" : "#143D5A", i === 4 ? "#D4A32E" : "#2B6A85");
  font("bold", 7);
  fill(i === 4 ? "#FFF1B4" : "#A9E8E1");
  text(label, x + 9, stateY + 11, 80, { align: "center", characterSpacing: 0.4 });
  font("regular", 7.4);
  fill(white);
  text(sub, x + 7, stateY + 28, 84, { align: "center" });
});

rr(margin, 581, contentWidth, 94, 10, "#102E49", "#41677E");
font("bold", 10);
fill("#F0C66B");
text("Important boundary", margin + 18, 597, contentWidth - 36);
paragraph("This is a control and evidence architecture—not a guarantee of prevention, an FBI endorsement, or a substitute for Rockwell documentation, utility safety procedures, incident response, or regulatory judgment. Confirm the exact PLC model, firmware, topology, and operational constraints before any change.", margin + 18, 618, contentWidth - 36, 8.8, "#DCEBF2");
lineTo(margin, 706, page.width - margin, 706, "#FFFFFF44", 0.7);
font("bold", 7.4);
fill("#C6D9E4");
text("PRIMARY SOURCE", margin, 719, 90, { characterSpacing: 1 });
font("regular", 7.3);
fill("#C6D9E4");
text("FBI, “Malicious Cyber Actors Targeting Water and Wastewater Sector Internet-Facing Programmable Logic Controllers, Causing Operational Disruptions,” July 30, 2026. This brief paraphrases the alert for planning use.", margin + 95, 718, contentWidth - 95, { lineGap: 2 });
footer(5, true);

doc.end();
console.log(outputPath);