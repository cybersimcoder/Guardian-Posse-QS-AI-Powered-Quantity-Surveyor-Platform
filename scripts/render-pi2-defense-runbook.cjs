// Reproducible PDF export; reads the reviewed Markdown, never executes test steps.
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const requireApi = createRequire(path.resolve("artifacts/api-server/package.json"));
const PDFDocument = requireApi("pdfkit");
const source = process.argv[2] || "docs/security/gp-grid-pi2-defense-study-runbook.md";
const destination = process.argv[3] || "deliverables/gp-grid-pi2-defense-study-runbook.pdf";
const title = process.argv[4] || "GP Grid Pi2 Defense Study — Penetration-Test Runbook";
fs.mkdirSync(path.dirname(destination), { recursive: true });
const pdf = new PDFDocument({ size: "A4", margin: 48, bufferPages: true,
  info: { Title: title,
    Author: "Guardian Posse", Subject: "Preparation only; live execution requires scoped approval" } });
const output = fs.createWriteStream(destination);
pdf.pipe(output);
let code = false;
for (const line of fs.readFileSync(source, "utf8").split("\n")) {
  if (line.startsWith("```")) { code = !code; pdf.moveDown(0.4); continue; }
  // Keep table content; only separator rows consist of pipes, colons and dashes.
  if (/^\|[-:\s|]+\|$/.test(line) && line.includes("-")) continue;
  if (!line.trim()) { pdf.moveDown(0.35); continue; }
  const heading = line.match(/^(#{1,3}) (.*)$/);
  const content = (heading ? heading[2] : line).replace(/\*\*/g, "").replace(/`/g, "");
  const fontSize = heading ? [19, 14, 11][heading[1].length - 1] : code ? 8.5 : 9.5;
  if (heading && pdf.y > pdf.page.height - 130) pdf.addPage();
  pdf.font(heading ? "Helvetica-Bold" : code ? "Courier" : "Helvetica")
    .fontSize(fontSize).fillColor(heading ? "#123751" : "#17242D");
  // Tables become stacked row text rather than unreadably narrow columns.
  pdf.text(content.startsWith("|") ? content.slice(1, -1).trim().replace(/\s*\|\s*/g, "  /  ") : content,
    { lineGap: 2, paragraphGap: heading ? 6 : 3 });
}
const pages = pdf.bufferedPageRange();
for (let i = pages.start; i < pages.start + pages.count; i++) {
  pdf.switchToPage(i);
  // Footer sits outside body flow. Without this, PDFKit creates overflow pages.
  const bodyBottomMargin = pdf.page.margins.bottom;
  pdf.page.margins.bottom = 0;
  pdf.font("Helvetica").fontSize(8).fillColor("#586675");
  pdf.text(`GP Grid / Pi2 — PREPARATION ONLY | ${i + 1} / ${pages.count}`,
    48, pdf.page.height - 34, { width: pdf.page.width - 96, lineBreak: false });
  pdf.page.margins.bottom = bodyBottomMargin;
}
pdf.end();
output.on("finish", () => console.log(`Created ${destination} (${pages.count} pages)`));