import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/jacob.js", import.meta.url), "utf8");
function harness() {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const { window: w } = dom;
  let now = Date.now(), reply, status, pending, disconnects = 0;
  const calls = [], intervals = [];
  w.Date.now = () => now;
  w.setInterval = (fn, ms) => { intervals.push({ fn, ms }); };
  w.jacobFindings = {
    identity: async () => ({ publicKey: "fixture-public-key", fingerprint: "f".repeat(64), scope: "process-local" }),
    receive: async input => { calls.push(input); if (pending) return pending; if (reply instanceof Error) throw reply; return reply; },
    networkStatus: async () => { if (status instanceof Error) throw status; return status; },
    disconnect: async () => { disconnects++; },
  };
  w.eval(script);
  const el = id => w.document.getElementById(id);
  const tick = async () => { await new Promise(resolve => setImmediate(resolve)); };
  return { w, el, calls, intervals, tick, disconnects: () => disconnects,
    now: () => now, advance: ms => { now += ms; }, reply: v => { reply = v; }, status: v => { status = v; },
    pending: v => { pending = v; }, close: () => dom.window.close() };
}
const payload = now => ({ schema: "spiderclaw-jacob-network-summary/1", workspaceScope: "a".repeat(64),
  expiresAt: new Date(now + 120000).toISOString(),
  summary: { source: "local-hub-retained-network-observation", hubId: "fixture-hub", deviceScope: "Hub only",
    observedAt: new Date(now).toISOString(), verification: "retained-bytes-verified; source-unsigned",
    recordId: "fixture-record", sourceDigest: "b".repeat(64),
    findings: { defaultRoute: "observed", defaultInterface: "en0", wiredInterfacesObserved: null },
    gaps: ["Source signature not provided.", "No physical hardware acceptance."] } });
async function receive(h) {
  h.el("jacob-network-mode").checked = true;
  h.el("jacob-api").value = "http://127.0.0.1:8080/api";
  h.el("jacob-network-scope").value = "a".repeat(64);
  h.el("jacob-handoff").value = "fixture-code";
  h.el("jacob-approved").checked = true;
  h.el("jacob-receive").click(); await h.tick();
}
test("network receive renders provenance, scope, facts, inference boundary and unverified gaps as text", async () => {
  const h = harness();
  try {
    assert.match(h.el("jacob-network-state").textContent, /Disconnected/);
    h.reply({ network: payload(h.now()) }); await receive(h);
    assert.equal(h.calls[0].networkScope, "a".repeat(64));
    assert.equal(h.calls[0].approved, true);
    const text = h.el("jacob-network-report").textContent;
    for (const pattern of [/fixture-hub/, /Workspace:/, /Observed:/, /source-unsigned/, /Recorded facts/,
      /Wired interfaces observed: unknown/, /did not collect packets/, /Evidence gaps/]) assert.match(text, pattern);
    assert.equal(h.el("jacob-approved").checked, false);
    h.advance(120001); h.intervals.find(t => t.ms === 1000).fn();
    assert.match(h.el("jacob-network-report").textContent, /STALE/);
  } finally { h.close(); }
});
test("status failure removes the current report instead of keeping a reassuring summary", async () => {
  const h = harness();
  try {
    h.reply({ network: payload(h.now()) }); await receive(h);
    h.status(new Error("consent revoked"));
    h.el("jacob-network-refresh").click(); await h.tick();
    assert.equal(h.el("jacob-network-report").hidden, true);
    assert.equal(h.el("jacob-network-evidence").textContent, "");
    assert.match(h.el("jacob-network-state").textContent, /Disconnected or unverified/);
  } finally { h.close(); }
});
test("workspace edits and explicit disconnect clear state and rotate local consent", async () => {
  const h = harness();
  try {
    h.reply({ network: payload(h.now()) }); await receive(h);
    h.el("jacob-network-scope").dispatchEvent(new h.w.Event("input")); await h.tick();
    assert.equal(h.disconnects(), 1);
    assert.equal(h.el("jacob-network-report").hidden, true);
    assert.equal(h.el("jacob-key").textContent, "");
    assert.equal(h.el("jacob-approved").checked, false);
  } finally { h.close(); }
});
test("a receive response arriving after disconnect cannot restore the report", async () => {
  const h = harness();
  try {
    let release;
    h.pending(new Promise(resolve => { release = resolve; }));
    await receive(h);
    h.el("jacob-disconnect").click(); await h.tick();
    release({ network: payload(h.now()) }); await h.tick();
    assert.equal(h.el("jacob-network-report").hidden, true);
    assert.match(h.el("jacob-network-state").textContent, /Disconnected/);
  } finally { h.close(); }
});
test("Pi 1 and Pi 2 remain independent and network failures do not manufacture inventory", async () => {
  const h = harness();
  try {
    h.reply({ inventory: { source: "local-hub-verified-pi-telemetry", hubId: "fixture-hub", capturedAt: new Date().toISOString(),
      observations: [{ label: "Pi 1 Sovereign", nodeId: "pi1-sovereign", identity: "not-verified", observation: null },
        { label: "Pi 2 Pen Testing", nodeId: "pi2-pentesting", identity: "enrolled-no-verified-receipt", observation: null }] },
      workspaceScope: "a".repeat(64) });
    await receive(h);
    assert.match(h.el("jacob-inventory").textContent, /Pi 1 Sovereign.*pi1-sovereign/);
    assert.match(h.el("jacob-inventory").textContent, /Pi 2 Pen Testing.*pi2-pentesting/);
    assert.equal(h.el("jacob-network-report").hidden, true);
    h.reply(new Error("tampered"));
    await receive(h);
    assert.equal(h.el("jacob-inventory").hidden, true);
    assert.match(h.el("jacob-result").textContent, /tampered/);
  } finally { h.close(); }
});
