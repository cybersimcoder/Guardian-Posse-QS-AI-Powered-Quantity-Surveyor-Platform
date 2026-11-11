import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");
const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const js = fs.readFileSync(new URL("../src-renderer/spreadsheet.js", import.meta.url), "utf8");
const fresh = () => ({
  connected: true, fileName: "<script>company.xlsx</script>", fileHash: "a".repeat(64),
  loadedAt: "2026-10-09T00:00:00.000Z", watchEnabled: false, stale: false,
  sheets: [{ name: "Operations", rowCount: 3, columnCount: 2, preview: [
    { address: "A1", value: "Name" }, { address: "B1", value: "Amount" },
    { address: "A2", value: "<img src=x onerror=alert(1)>" }, { address: "B2", value: "10" },
  ] }], changes: [],
});
const empty = () => ({ connected: false, watchEnabled: false, stale: false, sheets: [], changes: [] });
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(t, overrides = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  let status = empty(), asked;
  const timers = [];
  dom.window.setInterval = fn => { timers.push(fn); return timers.length; };
  dom.window.clearInterval = () => {};
  const agent = {
    getSpreadsheetStatus: async () => status,
    selectSpreadsheet: async () => { status = fresh(); return status; },
    clearSpreadsheet: async () => { status = empty(); return status; },
    setSpreadsheetWatch: async enabled => { status.watchEnabled = enabled; return status; },
    askSpreadsheet: async input => {
      asked = input;
      return { answer: "<script>answer</script>", mode: "deterministic", fileHash: status.fileHash,
        sources: [{ sheet: "Operations", address: "B2", value: "10" }], coverage: "All data rows", needsReview: true };
    },
    ...overrides,
  };
  dom.window.lsoaAgent = agent;
  dom.window.eval(js);
  t.after(() => dom.window.close());
  const document = dom.window.document;
  return { dom, document, agent, timers, get asked() { return asked; },
    click: id => document.getElementById(id).click(),
    submit: () => document.getElementById("sheet-form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })),
    setStatus: value => { status = value; },
  };
}
test("select, source preview, sum without a freeform question, and clear use real bridge calls", async t => {
  const h = harness(t);
  await tick(); h.click("sheet-select"); await tick();
  assert.equal(h.document.getElementById("sheet-state").textContent, "Loaded");
  assert.equal(h.document.getElementById("sheet-sheet").value, "Operations");
  assert.match(h.document.getElementById("sheet-preview-wrap").textContent, /B2/);
  const op = h.document.getElementById("sheet-op"); op.value = "sum";
  op.dispatchEvent(new h.dom.window.Event("change"));
  assert.equal(h.document.getElementById("sheet-question").required, false);
  h.document.getElementById("sheet-column").value = "B";
  h.submit(); await tick();
  assert.equal(h.asked.operation, "sum"); assert.equal(h.asked.column, "B");
  assert.match(h.document.getElementById("sheet-answer").textContent, /Operations!B2: 10/);
  h.click("sheet-clear"); await tick();
  assert.equal(h.document.getElementById("sheet-state").textContent, "No workbook");
  assert.equal(h.document.getElementById("sheet-answer").textContent, "");
});
test("untrusted file names, cells and answers never become markup", async t => {
  const h = harness(t); await tick(); h.click("sheet-select"); await tick();
  assert.equal(h.document.querySelector("#sheet-meta script"), null);
  assert.equal(h.document.querySelector("#sheet-preview-wrap img"), null);
  h.document.getElementById("sheet-question").value = "Question";
  h.submit(); await tick();
  assert.equal(h.document.querySelector("#sheet-answer script"), null);
  assert.match(h.document.getElementById("sheet-answer").textContent, /<script>answer<\/script>/);
});
test("monitor status blocks stale questions and polling failures are explicit", async t => {
  const h = harness(t); await tick(); h.click("sheet-select"); await tick();
  h.click("sheet-watch"); await tick();
  assert.match(h.document.getElementById("sheet-state").textContent, /watching/);
  h.setStatus({ ...fresh(), stale: true, changes: [{ at: "now", message: "File changed" }] });
  await h.timers[0](); await tick();
  assert.equal(h.document.getElementById("sheet-ask").disabled, true);
  assert.equal(h.document.getElementById("sheet-stale").hidden, false);
  assert.match(h.document.getElementById("sheet-changes").textContent, /File changed/);
  h.agent.getSpreadsheetStatus = async () => { throw new Error("IPC unavailable"); };
  await h.timers[0](); await tick();
  assert.match(h.document.getElementById("sheet-message").textContent, /not a fresh observation/);
});
test("clear stays available during a question; a late response cannot restore deleted data", async t => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const h = harness(t, { askSpreadsheet: () => pending });
  await tick(); h.click("sheet-select"); await tick();
  h.document.getElementById("sheet-question").value = "Question";
  h.submit(); await tick();
  assert.equal(h.document.getElementById("sheet-clear").disabled, false);
  h.click("sheet-clear"); await tick();
  finish({ answer: "old answer", sources: [], coverage: "old", mode: "old" }); await tick();
  assert.equal(h.document.getElementById("sheet-answer").textContent, "");
  assert.equal(h.document.getElementById("sheet-state").textContent, "No workbook");
});
test("native HTML loads bridge script and all required controls exist; no web storage or eval", () => {
  assert.match(html, /script src="\.\/spreadsheet\.js"/);
  for (const id of [...js.matchAll(/g\("([^"]+)"\)/g)].map(match => match[1])) {
    if (id !== "sheet-ready-note") assert(html.includes(`id="${id}"`), id);
  }
  assert.doesNotMatch(js, /innerHTML|localStorage|sessionStorage|eval\(/);
});
