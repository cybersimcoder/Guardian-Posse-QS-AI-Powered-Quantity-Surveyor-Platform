import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/hub-dashboard.js", import.meta.url), "utf8");

function harness(open = async () => ({ url: "http://localhost:18081/lsoa-dashboard" })) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const w = dom.window;
  const calls = [];
  w.lsoaAgent = { openHubDashboard: async value => { calls.push(value); return open(value); } };
  w.eval(script);
  const el = id => w.document.getElementById(id);
  const input = el("hub-dashboard-url");
  const button = el("hub-dashboard-open");
  return { w, input, button, calls, message: el("hub-dashboard-message"),
    edit(value) { input.value = value; input.dispatchEvent(new w.Event("input")); },
    tick: () => new Promise(resolve => setImmediate(resolve)),
    close: () => dom.window.close() };
}

test("dashboard is under Guardian Hub; startup and config refresh never open or connect", t => {
  const h = harness(); t.after(h.close);
  assert.ok(h.button.closest(".hub-panel"));
  assert.equal(h.button.disabled, true);
  h.w.hubDashboard.applyConfig({ hubUrl: "http://localhost:18080/api" });
  assert.equal(h.input.value, "");
  h.w.hubDashboard.applyConfig({ hubDashboardUrl: "http://localhost:18081/lsoa-dashboard" });
  assert.equal(h.button.disabled, false);
  assert.equal(h.input.value, "http://localhost:18081/lsoa-dashboard");
  assert.deepEqual(h.calls, []);
  assert.match(html, /src="\.\/hub-dashboard\.js"/);
  assert.match(fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8"),
    /globalThis\.hubDashboard\?\.applyConfig\(config\)/);
});

test("a click opens via the bridge, saves normalized address and leaves API input untouched", async t => {
  const h = harness(); t.after(h.close);
  h.w.document.getElementById("hub-url").value = "http://localhost:18080/api";
  h.edit("http://localhost:18081/");
  h.button.click();
  assert.equal(h.button.disabled, true);
  await h.tick();
  assert.deepEqual(h.calls, ["http://localhost:18081/"]);
  assert.equal(h.input.value, "http://localhost:18081/lsoa-dashboard");
  assert.equal(h.w.document.getElementById("hub-url").value, "http://localhost:18080/api");
  assert.match(h.message.textContent, /no Hub session connection or sync was started/);
  assert.equal(h.button.disabled, false);
});

test("background refresh and pending opens preserve an edited web address", async t => {
  let finish;
  const h = harness(() => new Promise(resolve => { finish = resolve; })); t.after(h.close);
  h.edit("http://localhost:18081");
  h.w.hubDashboard.applyConfig({ hubDashboardUrl: "https://old.example/lsoa-dashboard" });
  assert.equal(h.input.value, "http://localhost:18081");
  h.button.click();
  h.button.click();
  h.edit("http://localhost:18082/");
  finish({ url: "http://localhost:18081/lsoa-dashboard" });
  await h.tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.input.value, "http://localhost:18082/");
  h.w.hubDashboard.applyConfig({ hubDashboardUrl: "http://localhost:18081/lsoa-dashboard" });
  assert.equal(h.input.value, "http://localhost:18082/");
});

test("browser errors are visible and the address remains editable for retry", async t => {
  const h = harness(async () => { throw new Error("Browser unavailable"); }); t.after(h.close);
  h.edit("http://localhost:18081/");
  h.button.click();
  await h.tick();
  assert.match(h.message.textContent, /Browser unavailable/);
  assert.match(h.message.className, /error/);
  assert.equal(h.input.value, "http://localhost:18081/");
  assert.equal(h.button.disabled, false);
  h.edit("  ");
  assert.equal(h.button.disabled, true);
});
