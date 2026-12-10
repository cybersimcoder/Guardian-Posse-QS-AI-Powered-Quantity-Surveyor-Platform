import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/pis.js", import.meta.url), "utf8");
const router = fs.readFileSync(new URL("../src-renderer/workspace.js", import.meta.url), "utf8");
const now = new Date().toISOString();
const node = (status = "reporting") => ({
  nodeId: "pi2-synthetic", role: "pentest-pi", keyId: "public-key-reference",
  status, lastIssuedAt: now, lastReceivedAt: now, lastVerifiedAt: now,
  receiptHash: "a".repeat(64), epochSeq: 0, health: { cpuTempC: 46, uptime: 0 },
});
function harness(overrides = {}, route = false) {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://desktop.invalid/#pis" });
  const w = dom.window, el = id => w.document.getElementById(id);
  let result = { kind: "ok", host: "selected-hub.invalid", local: false, pis: [],
    checkedAt: now, fleet: { kind: "ok", capturedAt: now, freshnessSeconds: 150, nodes: [node()] } };
  let reads = 0;
  const intervals = [];
  w.setInterval = fn => { intervals.push(fn); return intervals.length; };
  w.clearInterval = () => {};
  w.scrollTo = () => {};
  w.fetch = () => { assert.fail("Fleet view must use the native authorized Hub reader"); };
  w.lsoaAgent = { getPiRoster: async () => { reads++; return result; },
    signOutPis: async () => {}, ...overrides };
  w.eval(script);
  if (route) w.eval(router);
  return { w, el, intervals, reads: () => reads, set: value => { result = value; },
    tick: () => new Promise(resolve => setImmediate(resolve)), close: () => dom.window.close(),
    refresh: () => w.refreshPis(), text: () => el("pis-fleet-list").textContent };
}

test("Pi fleet navigation loads the real renderer and polls only through the existing native bridge", async t => {
  const h = harness({}, true); t.after(h.close);
  await h.tick();
  assert.equal(h.el("pis-link").textContent, "Pi fleet");
  assert.equal(h.el("pis-view").hidden, false);
  assert.equal(h.reads(), 1);
  assert.match(h.text(), /Fresh signed report/);
  assert.match(h.text(), /CPU temperature \(°C\): 46/);
  assert.match(h.text(), /Reported uptime \(source units\): 0/);
  assert.match(h.text(), /Receipt sequence: 0/);
  assert.match(h.text(), /not a current measurement/);
  assert.match(h.el("pis-checked").textContent, /Last checked/);
  h.intervals[0](); await h.tick();
  h.el("pis-refresh").click(); await h.tick();
  assert.equal(h.reads(), 3);
});
test("signed fleet states remain distinct from unsigned presence and no command controls are added", async t => {
  const h = harness(); t.after(h.close);
  h.set({ kind: "ok", host: "selected-hub.invalid", pis: [
    { nodeId: "legacy-pi", label: "Legacy presence only", status: "reporting", lastSeenAt: Date.now() },
  ], fleet: { kind: "ok", freshnessSeconds: 150, nodes: [
    node(), node("stale"), node("waiting"), node("revoked"), node("unknown"),
  ] } });
  await h.refresh();
  assert.match(h.el("pis-fleet-summary").textContent, /1 fresh · 1 stale · 1 waiting · 1 revoked · 1 incomplete/);
  assert.match(h.el("pis-count").textContent, /1 of 1 reporting/);
  assert.match(h.text(), /Stale signed report/);
  assert.match(h.text(), /Key revoked/);
  assert.equal(h.el("pis-fleet-list").querySelector("button,input"), null);
  assert.match(h.el("pis-view").textContent, /not independent desktop verification/);
});
test("partial source failures retain only the successful lane and authorization loss clears both", async t => {
  const h = harness(); t.after(h.close);
  await h.refresh();
  h.set({ kind: "ok", host: "selected-hub.invalid", pis: [], presenceKind: "unavailable",
    fleet: { kind: "ok", nodes: [node()], freshnessSeconds: 150 } });
  await h.refresh();
  assert.match(h.el("pis-count").textContent, /Presence unavailable/);
  assert.match(h.text(), /Fresh signed report/);
  h.set({ kind: "ok", host: "selected-hub.invalid", pis: [], fleet: { kind: "sign-in-needed" } });
  await h.refresh();
  assert.equal(h.text(), "");
  assert.match(h.el("pis-fleet-summary").textContent, /needs an authorized account session/);
  assert.equal(h.el("pis-signin").hidden, false);
  h.set({ kind: "sign-in-needed", host: "selected-hub.invalid" });
  await h.refresh();
  assert.equal(h.text(), "");
  assert.equal(h.el("pis-list").children.length, 0);
  assert.match(h.el("pis-checked").textContent, /previous live statuses have been cleared/);
});
test("empty signed fleet, malformed reads and older desktop bridges never fabricate live nodes", async t => {
  const h = harness(); t.after(h.close);
  h.set({ kind: "ok", pis: [], fleet: { kind: "ok", nodes: [], freshnessSeconds: 150 } });
  await h.refresh();
  assert.match(h.el("pis-fleet-summary").textContent, /No signed enrollments returned/);
  h.set({ kind: "ok", pis: [], fleet: undefined });
  await h.refresh();
  assert.match(h.el("pis-fleet-summary").textContent, /unavailable on this Hub or desktop version/);
  h.set({ kind: "ok" });
  await h.refresh();
  assert.match(h.el("pis-fleet-summary").textContent, /Signed fleet unavailable/);
  const old = harness({ getPiRoster: undefined }); t.after(old.close);
  assert.equal(old.el("pis-refresh").disabled, true);
  assert.match(old.el("pis-fleet-summary").textContent, /no devices are simulated/);
});
test("overlapping polls coalesce and an old request cannot restore fleet data after sign-out", async t => {
  let finish, calls = 0;
  const h = harness({ getPiRoster: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  t.after(h.close);
  const pending = h.refresh();
  await h.refresh();
  assert.equal(calls, 1);
  const oldFinish = finish;
  h.w.lsoaAgent.getPiRoster = async () => ({ kind: "sign-in-needed", host: "selected-hub.invalid" });
  h.el("pis-signout").click(); await h.tick();
  oldFinish({ kind: "ok", pis: [], fleet: { kind: "ok", nodes: [node()], freshnessSeconds: 150 } });
  await pending;
  assert.equal(h.text(), "");
  assert.match(h.el("pis-fleet-summary").textContent, /unavailable/);
});
