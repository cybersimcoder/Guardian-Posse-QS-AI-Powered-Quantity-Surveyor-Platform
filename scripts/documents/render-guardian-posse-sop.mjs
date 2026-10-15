import fs from "node:fs";
import path from "node:path";
import PDFDocument from "../../artifacts/api-server/node_modules/pdfkit/js/pdfkit.js";

const source = path.resolve("docs/sop/how-to-run-guardian-posse.md");
const output = path.resolve("generated-artifacts/how-to-run-guardian-posse.pdf");
fs.mkdirSync(path.dirname(output), { recursive: true });
const doc = new PDFDocument({
  size: "LETTER", margins: { top: 48, bottom: 54, left: 48, right: 48 },
  bufferPages: true,
  info: { Title: "How to Run Guardian Posse Software", Author: "Guardian Posse", Subject: "Full local Hub installation and operating SOP" },
});
const stream = fs.createWriteStream(output);
doc.pipe(stream);
let code = false;
for (const line of fs.readFileSync(source, "utf8").split(/\r?\n/)) {
  if (line.startsWith("```")) { code = !code; doc.moveDown(0.3); continue; }
  if (line === "---") { doc.addPage(); continue; }
  if (!line.trim()) { doc.moveDown(0.35); continue; }
  const heading = line.match(/^(#{1,2}) (.+)$/);
  if (heading) {
    if (doc.y > doc.page.height - 135) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(heading[1].length === 1 ? 18 : 13).fillColor("#142a42")
      .text(heading[2], { lineGap: 3 }).moveDown(0.45);
  } else {
    doc.font(code ? "Courier" : "Helvetica").fontSize(code ? 8 : 10).fillColor(code ? "#263d54" : "#252b31")
      .text(line, { lineGap: code ? 2 : 3 });
  }
}
const pages = doc.bufferedPageRange();
for (let i = 0; i < pages.count; i++) {
  doc.switchToPage(i);
  doc.save();
  doc.font("Helvetica").fontSize(8).fillColor("#596878");
  // Footer stays outside the flow area without triggering an overflow page.
  const bottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.text(`Guardian Posse | Installation SOP | 14 October 2026 | ${i + 1} / ${pages.count}`,
    48, doc.page.height - 32, { width: doc.page.width - 96, align: "center", lineBreak: false });
  doc.page.margins.bottom = bottom;
  doc.restore();
}
doc.end();
await new Promise((resolve, reject) => { stream.on("finish", resolve); stream.on("error", reject); });
console.log(`Created ${path.relative(process.cwd(), output)} (${pages.count} pages)`);
