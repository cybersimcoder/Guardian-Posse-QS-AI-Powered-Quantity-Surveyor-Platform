import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/latest-logs.js", import.meta.url), "utf8");
const fixture = (overrides = {}) => ({
  seq: 1, actionId: "11111111-1111-4111-8111-111111111111", skillId: "local.chat",
  phase: "completed", timestamp: "2026-12-04T12:00:00Z", inputHash: "a".repeat(64),
  resultHash: "b".repeat(64), chainHash: "c".repeat(64), ...overrides,
});

function harness(bridge = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const w = dom.window;
  const el = id => w.document.getElementById(id);
  const dialog = el("latest-logs-dialog");
  const calls = [];
  let state = { events: [] }, clock = Date.parse("2026-12-04T13:00:00Z");
  const OriginalDate = w.Date;
  w.Date = class extends OriginalDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
  };
  dialog.showModal = () => { dialog.open = true; el("latest-logs-close").focus(); };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new w.Event("close")); };
  w.fetch = () => { assert.fail("Log viewing must not contact a provider or external server"); };
  w.lsoaAgent = {
    getSkillGovernance: async () => { calls.push("read"); return state; },
    verifySkillLedger: async () => { calls.push("verify"); return { valid: true, eventCount: state.events.length, pending: [] }; },
    ...bridge,
  };
  w.eval(script);
  const tick = () => new Promise(resolve => setImmediate(resolve));
  return {
    w, el, dialog, calls, tick, close: () => dom.window.close(),
    state: value => { state = value; }, clock: value => { clock = value; },
    async open() { el("latest-logs-open").click(); await tick(); },
    async refresh() { el("latest-logs-refresh").click(); await tick(); },
    filter(value) { el("latest-logs-filter").value = value; el("latest-logs-filter").dispatchEvent(new w.Event("change")); },
    text: () => el("latest-logs-list").textContent,
  };
}

test("Latest logs opens a native dialog on demand and filters readable records without running actions", async t => {
  const h = harness(); t.after(h.close);
  assert.deepEqual(h.calls, []);
  assert.equal(h.dialog.parentElement.tagName, "BODY", "dialog must not be hidden by workspace panel routing");
  h.state({ events: [
    fixture({ phase: "admitted", timestamp: "2026-12-04T11:00:00Z" }),
    fixture({ seq: 2 }),
    fixture({ seq: 3, skillId: "host.listeners", phase: "denied", timestamp: "2026-12-04T12:01:00+00:00" }),
    fixture({ seq: 4, skillId: "spreadsheet.question", phase: "failed", timestamp: "2026-12-04T12:02:00Z" }),
  ] });
  await h.open();
  assert.equal(h.dialog.open, true);
  assert.equal(h.el("latest-logs-list").querySelectorAll("article").length, 4);
  assert.match(h.text(), /Local AI answer — Completed/);
  assert.match(h.text(), /read-only network listener check — Denied/i);
  assert.match(h.text(), /entry alone does not confirm completion/);
  assert.match(h.text(), /partial effects/);
  assert.equal(h.el("latest-logs-list").firstChild.dataset.phase, "failed");
  const loadedAt = h.el("latest-logs-status").textContent.split("Loaded at ")[1];
  h.clock(Date.parse("2026-12-04T15:00:00Z"));
  h.filter("inference");
  assert.equal(h.el("latest-logs-list").querySelectorAll("article").length, 3);
  assert.equal(h.el("latest-logs-status").textContent.split("Loaded at ")[1], loadedAt, "filtering must not imply a fresh read");
  h.filter("actions");
  assert.equal(h.el("latest-logs-list").querySelectorAll("article").length, 1);
  assert.deepEqual(h.calls, ["read"]);
  h.el("latest-logs-close").click();
  assert.equal(h.dialog.open, false);
  assert.equal(h.w.document.activeElement, h.el("latest-logs-open"));
});

test("refresh and reopening fetch current records and empty filters do not claim absent historical activity", async t => {
  const h = harness(); t.after(h.close);
  await h.open();
  assert.match(h.text(), /does not prove that no AI activity occurred elsewhere/);
  h.state({ events: [fixture()] });
  await h.refresh();
  assert.match(h.text(), /Local AI answer/);
  h.filter("actions");
  assert.match(h.text(), /Older matching activity may exist/);
  h.el("latest-logs-close").click();
  h.state({ events: [fixture({ skillId: "agent.heartbeat" })] });
  await h.open();
  assert.match(h.text(), /Desktop heartbeat operation/);
  assert.deepEqual(h.calls, ["read", "read", "read"]);
});

test("ledger checking is explicit, scoped and invalidated by a fresh read", async t => {
  const h = harness(); t.after(h.close);
  h.state({ events: [fixture()] });
  await h.open();
  assert.deepEqual(h.calls, ["read"]);
  assert.match(h.el("latest-logs-verification").textContent, /No separate ledger check/);
  h.el("latest-logs-verify").click(); await h.tick();
  assert.match(h.el("latest-logs-verification").textContent, /PASSED.*1 events/);
  assert.match(h.el("latest-logs-verification").textContent, /not an external signature/);
  await h.refresh();
  assert.doesNotMatch(h.el("latest-logs-verification").textContent, /PASSED/);
  h.w.lsoaAgent.verifySkillLedger = async () => ({ valid: false, eventCount: 1 });
  h.el("latest-logs-verify").click(); await h.tick();
  assert.match(h.el("latest-logs-verification").textContent, /FAILED/);
  h.w.lsoaAgent.verifySkillLedger = async () => { throw new Error("private-fixture-error"); };
  h.el("latest-logs-verify").click(); await h.tick();
  assert.match(h.el("latest-logs-verification").textContent, /No verification pass is assumed/);
  assert.doesNotMatch(h.dialog.textContent, /private-fixture-error/);
});

test("missing, malformed and rejected sources fail visibly without showing stale records", async t => {
  const h = harness(); t.after(h.close);
  h.state({ events: [fixture()] });
  await h.open();
  h.w.lsoaAgent.getSkillGovernance = async () => { throw new Error("SECRET-FIXTURE-NOT-FOR-DISPLAY"); };
  await h.refresh();
  assert.match(h.el("latest-logs-status").textContent, /unavailable history, not an empty or clean history/);
  assert.equal(h.text(), "");
  assert.equal(h.el("latest-logs-verify").disabled, true);
  assert.doesNotMatch(h.dialog.textContent, /SECRET-FIXTURE/);
  for (const response of [{}, { events: [null] }, { events: "not-an-array" }]) {
    h.w.lsoaAgent.getSkillGovernance = async () => response;
    await h.refresh();
    assert.match(h.el("latest-logs-status").textContent, /could not be read or validated/);
  }
  delete h.w.lsoaAgent.getSkillGovernance;
  await h.refresh();
  assert.match(h.el("latest-logs-status").textContent, /could not be read or validated/);
});

test("late source and verification responses cannot populate a closed or newer view", async t => {
  let finishRead;
  const h = harness({ getSkillGovernance: () => new Promise(resolve => { finishRead = resolve; }) }); t.after(h.close);
  h.el("latest-logs-open").click();
  h.el("latest-logs-close").click();
  h.w.lsoaAgent.getSkillGovernance = async () => ({ events: [fixture({ skillId: "host.processes" })] });
  await h.open();
  finishRead({ events: [fixture()] }); await h.tick();
  assert.match(h.text(), /Read-only process check/);
  assert.doesNotMatch(h.text(), /Local AI answer/);
  let finishCheck;
  h.w.lsoaAgent.verifySkillLedger = () => new Promise(resolve => { finishCheck = resolve; });
  h.el("latest-logs-verify").click();
  await h.refresh();
  finishCheck({ valid: true, eventCount: 999 }); await h.tick();
  assert.doesNotMatch(h.el("latest-logs-verification").textContent, /999|PASSED/);
});

test("unknown timestamps and outcomes are explicit and private free text is never rendered", async t => {
  const h = harness(); t.after(h.close);
  const poison = '<img src=x onerror="window.leaked=true">SECRET-FIXTURE';
  h.state({ events: [
    fixture({ skillId: "__proto__", phase: "__proto__", timestamp: "2026-12-04T12:00:00",
      actionId: poison, inputHash: poison, resultHash: poison, chainHash: poison,
      prompt: poison, response: poison, meta: { reason: poison, path: poison } }),
    fixture({ seq: 2, timestamp: "2026-12-04T12:00:00+02:00" }),
  ] });
  await h.open();
  assert.match(h.text(), /Unrecognized governed action — Outcome unknown/);
  assert.match(h.text(), /missing a timezone/);
  assert.match(h.text(), /2026-12-04T12:00:00\+02:00/);
  assert.equal(h.el("latest-logs-list").firstChild.querySelector("time").dateTime, "2026-12-04T12:00:00+02:00");
  assert.doesNotMatch(h.text(), /SECRET-FIXTURE|onerror|__proto__/);
  assert.equal(h.el("latest-logs-list").querySelector("img,script"), null);
  assert.equal(h.w.leaked, undefined);
});

test("coverage is bounded and control changes never claim completed inference or training qualification", async t => {
  const h = harness({ verifySkillLedger: undefined }); t.after(h.close);
  h.state({ events: [
    ...Array.from({ length: 101 }, (_, i) => fixture({ seq: i + 1 })),
    fixture({ skillId: "governance.control", phase: "control", meta: { control: "paused", value: true } }),
    fixture({ skillId: "governance.control", phase: "control", meta: { control: "stop" } }),
    fixture({ skillId: "model.training" }),
  ] });
  await h.open();
  assert.equal(h.el("latest-logs-list").querySelectorAll("article").length, 100);
  assert.match(h.text(), /Governance was paused/);
  assert.match(h.text(), /not confirmation that an operation stopped/);
  assert.match(h.text(), /does not establish candidate quality/);
  assert.match(h.el("latest-logs-scope").textContent, /not unobserved provider activity or all Hub, Jill, SpiderClaw or Pi records/);
  assert.equal(h.el("latest-logs-verify").disabled, true);
  assert.match(h.el("latest-logs-verification").textContent, /unavailable in this build/);
  assert.deepEqual(h.calls, ["read"]);
});
