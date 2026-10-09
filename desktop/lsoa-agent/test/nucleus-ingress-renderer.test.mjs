import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
test("native epoch-millisecond deadlines expire and malformed deadlines fail closed without timer loops", () => {
  const script = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");
  const start = script.indexOf("// ---- Native Nucleus ingress");
  const section = script.slice(start, script.indexOf("async function refreshNucleus", start));
  const nodes = new Map();
  const timers = [];
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, { textContent: "", className: "", value: "", disabled: false, addEventListener() {} });
    return nodes.get(id);
  };
  let now = 1_800_000_000_000;
  class Clock extends Date { static now() { return now; } }
  const context = vm.createContext({ $: get, lsoaAgent: {}, Date: Clock,
    document: { querySelectorAll: () => [], activeElement: null },
    escapeHtml: String, setTimeout: (_fn, ms) => { timers.push(ms); return timers.length; }, clearTimeout() {} });
  vm.runInContext(section, context);
  vm.runInContext(`nucleusConnected = true; nucleusStaged = {sourceId: "approved", sourceKind: "text",
    inputBytes: 12, sourceHash: "hash", expiresAt: ${now + 300000}}; renderNucleusStaged();`, context);
  assert.equal(get("nucleus-run").disabled, false);
  assert.equal(timers.at(-1), 300050);
  now += 300001;
  vm.runInContext("renderNucleusStaged()", context);
  assert.equal(get("nucleus-run").disabled, true);
  assert.match(get("nucleus-message").textContent, /expired/);
  vm.runInContext('nucleusStaged = {expiresAt: "invalid"}; renderNucleusStaged()', context);
  assert.equal(get("nucleus-run").disabled, true);
  assert.ok(timers.every(Number.isFinite));
});

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");

test("nucleus ingress UI exposes explicit approve flow and separate relay", () => {
  for (const id of ["nucleus-hub-url", "nucleus-gui-url", "nucleus-point-text", "nucleus-point-file", "nucleus-run", "nucleus-journal"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /Approve and send to local Hub/);
  assert.match(html, /separate from the cloud receipt relay/);
  for (const view of ["pcm", "governance", "verigate", "gp_rtos"]) assert.match(html, new RegExp(`data-nucleus-view="${view}"`));
  assert.doesNotMatch(html, /nucleus[^>]*type="file"/);
});

test("renderer guards optional APIs, never auto-sends, and reports unknown outcome", () => {
  assert.match(app, /typeof lsoaAgent\[name\] === "function"/);
  assert.match(app, /outcome is unknown/);
  assert.match(app, /expiresAt/);
  const runCalls = app.match(/runNucleusIngress/g) || [];
  assert.equal(runCalls.length, 1);
  assert.doesNotMatch(app, /fs\.watch|chokidar/);
});
