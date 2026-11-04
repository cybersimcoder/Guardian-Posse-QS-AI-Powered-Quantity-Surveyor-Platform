import fs from "node:fs/promises";
import crypto from "node:crypto";
import vm from "node:vm";
import assert from "node:assert/strict";
import path from "node:path";

const root = path.resolve("docs/deployment-design");
const out = path.resolve("generated-artifacts/gp-enterprise-deployment");
const model = JSON.parse(await fs.readFile(path.join(root, "enterprise-cost-model.json"), "utf8"));
const r = model.rates;
const rows = model.scenarios.map(s => {
  const power = Math.round(s.averageWatts / 1000 * r.hoursPerMonth * r.electricityPerKwh);
  const seats = s.online ? r.enterpriseSeats * r.enterpriseSeatMonthlyAnnualCommitment : 0;
  const inference = s.online ? r.cloudInputMillionTokens * r.inputPricePerMillion + r.cloudOutputMillionTokens * r.outputPricePerMillion : 0;
  const zo = s.online ? r.zoProMonthly : 0;
  const hosting = s.online ? r.hostedApiEvidenceMonthlyAllowance : 0;
  const backup = s.online ? r.onlineBackupMonthlyAllowance : r.offlineBackupMediaMonthlyReserve;
  const support = s.supportHoursMonthly * r.engineeringPerHour;
  const monthly = power + seats + inference + zo + hosting + backup + support;
  const integration = s.integrationHours * r.engineeringPerHour;
  const setup = s.hardware + integration;
  return { ...s, power, seats, inference, zo, hosting, backup, support, monthly, integration, setup,
    annualOperating: monthly * 12, yearOne: setup + monthly * 12, yearThree: setup + monthly * 36 };
});
assert.equal(rows.length, 5);
assert.equal(rows[0].inference, 500);
assert.equal(rows[0].seats, 400);
assert(rows.every(s => Number.isInteger(s.yearOne) && s.yearOne > 0));
assert(rows.filter(s => !s.online).every(s => s.seats + s.inference + s.zo + s.hosting === 0));
assert.equal(Math.min(...rows.map(s => s.yearOne)), rows[0].yearOne);
await fs.mkdir(out, { recursive: true });
const dataSource = JSON.stringify(rows, null, 2) + "\n";
await fs.writeFile(path.join(out, "cost.chart.json"), dataSource);
console.table(rows.map(({ name, hardware, integration, monthly, yearOne, yearThree }) => ({ name, hardware, integration, monthly, yearOne, yearThree })));
if (process.argv.includes("--prepare")) process.exit(0);

const validation = JSON.parse(await fs.readFile(path.join(out, "chart-validation.json"), "utf8"));
const builderSource = await fs.readFile(path.join(root, "year-one-cost.chart.js"), "utf8");
const sha = value => crypto.createHash("sha256").update(value).digest("hex");
assert.equal(sha(dataSource), validation.sourceHashes.dataSha256, "Chart data changed after validation");
assert.equal(sha(builderSource), validation.sourceHashes.builderSha256, "Builder changed after validation");
const runtime = validation.runtime;
assert(runtime.url.startsWith("https://") && runtime.integrity && runtime.sha256);
const fetched = await fetch(runtime.url);
assert(fetched.ok, `Pinned runtime HTTP ${fetched.status}`);
assert.equal(sha(Buffer.from(await fetched.arrayBuffer())), runtime.sha256, "Pinned runtime bytes differ");
const build = vm.runInNewContext(`(${builderSource})`);
const actual = build(rows);
const totals = rows.map((s, i) => actual.series.reduce((n, part) => n + part.data[i], 0));
assert.deepEqual(totals, rows.map(s => s.yearOne));
console.log("Chart headline verified from returned series; lowest subtotal:", Math.min(...totals));
const escape = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = n => "$" + n.toLocaleString("en-US");
const costRows = rows.map(s => `<tr><th scope="row">${escape(s.name)}</th><td>${money(s.hardware)}</td><td>${money(s.integration)}</td><td>${money(s.monthly)}</td><td><strong>${money(s.yearOne)}</strong></td><td>${money(s.yearThree)}</td></tr>`).join("\n");
const operating = [
  ["Enterprise access", "seats"], ["Cloud model usage", "inference"], ["Zo Pro", "zo"],
  ["GP API / evidence hosting allowance", "hosting"], ["Backup / transfer-media reserve", "backup"],
  ["Human support / operations allowance", "support"], ["Estimated electricity", "power"], ["Monthly subtotal", "monthly"]
].map(([label, key]) => `<tr><th scope="row">${escape(label)}</th>${rows.map(s => `<td>${money(s[key])}</td>`).join("")}</tr>`).join("\n");
const sources = [...model.sources, { id: "S11", label: "Hermes Agent MIT license", url: "https://raw.githubusercontent.com/NousResearch/hermes-agent/main/LICENSE", basis: "Agent core license; does not include model weights, paid inference, enterprise indemnity or commercial support." }]
  .map(s => `<li id="${s.id}"><b>${escape(s.id)} · </b>${s.url ? `<a href="${escape(s.url)}" target="_blank" rel="noreferrer">${escape(s.label)}</a>` : escape(s.label)}
  <p>${escape(s.basis)}${s.path ? ` Repository reference: <code>${escape(s.path)}</code>.` : ""}</p></li>`).join("\n");
const assumptions = rows.map(s => `<li><strong>${escape(s.name)}:</strong> ${escape(s.hardwareBasis)}
  Integration: ${s.integrationHours} hours; ongoing operations: ${s.supportHoursMonthly} hours/month; modeled average system draw ${s.averageWatts} W.</li>`).join("\n");
let html = await fs.readFile(path.join(root, "report-template.html"), "utf8");
const builder = builderSource.trim().replace(/[;\s]+$/, "");
const script = `
const data = JSON.parse(document.getElementById("chart-data").textContent);
const buildYearOne = (${builder});
let handle, theme;
function applyTheme() {
  let mode;
  try { mode = window.parent.replitPreviewColorScheme; } catch {}
  if (mode !== "light" && mode !== "dark") mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = mode;
  theme = mode === "dark" ? "AttaDark" : "AttaLight";
  if (handle) handle.setTheme(theme);
}
applyTheme();
window.addEventListener("replit:simple-html-preview:theme-change", applyTheme);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
const runtime = document.createElement("script");
runtime.src = ${JSON.stringify(runtime.url)}; runtime.integrity = ${JSON.stringify(runtime.integrity)}; runtime.crossOrigin = "anonymous";
runtime.onload = async function() {
  try {
    handle = await AttaChartPreview.render({el: document.getElementById("cost-chart"), data, builder: buildYearOne, theme});
    applyTheme(); document.getElementById("chart-fallback").hidden = true;
  } catch(error) { document.getElementById("chart-fallback").textContent = "Chart unavailable. Exact costs remain in the accessible table below."; }
};
runtime.onerror = function() { document.getElementById("chart-fallback").textContent = "Chart runtime unavailable offline. Architecture and exact cost tables remain available."; };
document.head.appendChild(runtime);`;
for (const [token, value] of Object.entries({
  COST_ROWS: costRows, OPERATING_ROWS: operating, SOURCE_ROWS: sources, ASSUMPTIONS: assumptions,
  EXCLUSIONS: model.exclusions.map(s => `<li>${escape(s)}</li>`).join(""),
  CHART_DATA: dataSource.replace(/</g, "\\u003c"), CHART_SCRIPT: script
})) html = html.replace(`{{${token}}}`, value);
assert(!/\{\{[A-Z_]+\}\}/.test(html));
assert(Buffer.byteLength(html, "utf8") <= 5_242_880);
await fs.writeFile(path.join(out, "guardian-posse-deployment-brief.html"), html);
console.log("Report written:", Buffer.byteLength(html, "utf8"), "bytes");
