import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { JSDOM } from "jsdom";

const read = name => fs.readFileSync(new URL(`../src-renderer/${name}`, import.meta.url), "utf8");
const html = read("index.html"), script = read("app.js");
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(overrides = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only" }), w = dom.window;
  w.setInterval = () => 0;
  w.lsoaAgent = {
    getConfig: async () => ({ model: "existing-model", regulationPackHash: "a".repeat(64) }),
    getStatus: async () => ({ ollama: { models: [] }, evidenceValid: false }),
    getEvidence: async () => [],
    getAppInfo: async () => ({ version: "fixture", platform: "linux" }),
    ...overrides,
  };
  w.chatFiles = { setBusy() {} };
  w.eval(script);
  return { w, get: id => w.document.getElementById(id), close: () => w.close() };
}

test("Export JSON clicks a real anchor with the returned evidence, then releases its URL", async t => {
  const evidence = { schema: "synthetic-export", receipts: [{ actionId: "fixture" }] };
  const h = harness({ exportEvidence: async () => evidence });
  t.after(h.close);
  const blobs = [], urls = [], downloads = [];
  h.w.URL.createObjectURL = blob => { blobs.push(blob); return "blob:fixture-export"; };
  h.w.URL.revokeObjectURL = url => urls.push(url);
  h.w.HTMLAnchorElement.prototype.click = function() {
    downloads.push({ href: this.href, download: this.download });
  };
  h.get("export-btn").click();
  await tick();
  assert.equal(blobs.length, 1);
  assert.equal(blobs[0].type, "application/json");
  const text = await new Promise((resolve, reject) => {
    const reader = new h.w.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(blobs[0]);
  });
  assert.deepEqual(JSON.parse(text), evidence);
  assert.equal(downloads[0].href, "blob:fixture-export");
  assert.match(downloads[0].download, /^lsoa-local-evidence-\d{4}-\d{2}-\d{2}\.json$/);
  assert.deepEqual(urls, ["blob:fixture-export"]);
  assert.doesNotMatch(h.get("verification-message").textContent, /failed|createElement/);
});

test("export denial keeps its useful message but removes Electron's transport wrapper", async t => {
  const h = harness({ exportEvidence: async () => {
    throw Error("Error invoking remote method 'agent:evidence:export': Error: Native approval denied");
  } });
  t.after(h.close);
  h.get("export-btn").click();
  await tick();
  assert.equal(h.get("verification-message").textContent, "Native approval denied");
  assert.match(h.get("verification-message").className, /bad/);
});

test("both SpiderClaw shortcuts share a single open and recover together from failure", async t => {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  let calls = 0, rejectOpen;
  dom.window.lsoaAgent = { openSpiderClawDashboard: () => {
    calls++;
    return new Promise((_, reject) => { rejectOpen = reject; });
  } };
  dom.window.eval(read("spiderclaw-shortcuts.js"));
  const buttons = [...dom.window.document.querySelectorAll("[data-spiderclaw-open]")];
  assert.equal(buttons.length, 2);
  assert.equal(calls, 0, "Opening Jacob must not open or read SpiderClaw automatically");
  assert.ok(buttons.every(b => !b.hidden && !b.disabled));
  buttons[1].click();
  assert.ok(buttons.every(b => b.disabled));
  buttons[0].click();
  assert.equal(calls, 1);
  rejectOpen(Error("synthetic private native details"));
  await tick();
  assert.ok(buttons.every(b => !b.disabled));
  const output = dom.window.document.getElementById("spiderclaw-open-status").textContent;
  assert.match(output, /No observation was read/);
  assert.doesNotMatch(output, /private native/);
  assert.match(html, /src="\.\/spiderclaw-shortcuts\.js"/);
});

test("builds without the optional bridge hide and disable both shortcuts", t => {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  dom.window.eval(read("spiderclaw-shortcuts.js"));
  assert.ok([...dom.window.document.querySelectorAll("[data-spiderclaw-open]")].every(b => b.hidden && b.disabled));
});

test("Nucleus view guidance and disabled states follow connection failure without sending", async t => {
  let available = true, sends = 0;
  const h = harness({
    getNucleusIngressStatus: async () => {
      if (!available) throw Error("Error invoking remote method 'status': Error: Local Hub unavailable");
      return { connected: true, journal: { records: [] } };
    },
    runNucleusIngress: async () => { sends++; },
  });
  t.after(h.close);
  await tick();
  const buttons = () => [...h.w.document.querySelectorAll("[data-nucleus-view]")];
  assert.ok(buttons().every(b => !b.disabled));
  assert.match(h.get("nucleus-view-note").textContent, /connected local Hub/);
  available = false;
  await h.w.eval("refreshNucleus()");
  assert.ok(buttons().every(b => b.disabled));
  assert.match(h.get("nucleus-view-note").textContent, /only after you connect/);
  assert.equal(h.get("nucleus-message").textContent, "Local Hub unavailable");
  assert.equal(sends, 0);
  assert.match(html, /not image\/PDF diagrams/);
  assert.match(html, /does not populate an inventory or SSP automatically/);
});

test("dashboard reads only on click, expires observations and clears old signals on unavailable reads", async t => {
  const dom = new JSDOM(read("spiderclaw-dashboard.html"), { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  let reads = 0, expire, result = {
    kind: "observation", checkedAt: new Date().toISOString(), status: "observed",
    signals: { dns: "passed", connection: "passed", tls: "not-applicable", health: "passed" },
  };
  dom.window.setTimeout = (fn, ms) => { assert.ok(ms > 0 && ms <= 60000); expire = fn; return 1; };
  dom.window.clearTimeout = () => {};
  dom.window.spiderClawDashboard = { readLatest: async () => { reads++; return result; } };
  dom.window.eval(read("spiderclaw-dashboard.js"));
  const get = id => dom.window.document.getElementById(id);
  assert.equal(reads, 0);
  get("read-latest").click();
  await tick();
  assert.equal(reads, 1);
  assert.equal(get("signal-health").textContent, "Passed");
  assert.match(get("observation-detail").textContent, /not a signed receipt/);
  expire();
  assert.equal(get("observation-state").textContent, "Observation expired");
  assert.equal(get("signal-health").textContent, "—");
  for (const [kind, label] of [["not-configured", "Feed not connected"], ["access-denied", "Read access denied"],
    ["no-recent-check", "No recent check"], ["unavailable", "Feed unavailable"]]) {
    result = { kind };
    get("read-latest").click();
    await tick();
    assert.equal(get("observation-state").textContent, label);
    assert.equal(get("signal-health").textContent, "—");
    assert.equal(get("read-latest").disabled, false);
  }
});

test("dashboard without a native bridge stays disconnected and cannot read", t => {
  const dom = new JSDOM(read("spiderclaw-dashboard.html"), { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  dom.window.eval(read("spiderclaw-dashboard.js"));
  assert.equal(dom.window.document.getElementById("read-latest").disabled, true);
  assert.equal(dom.window.document.getElementById("observation-state").textContent, "Not connected");
});

test("manual unsigned workflow clears partial signing credentials; tagged releases still refuse them",
  { skip: process.platform === "win32" ? "POSIX bash workflow check runs on macOS/Linux" : false }, () => {
  const workflow = fs.readFileSync(new URL("../../../.github/workflows/release-lsoa-agent.yml", import.meta.url), "utf8");
  const body = workflow.slice(workflow.indexOf("          set -euo pipefail", workflow.indexOf("id: package")),
    workflow.indexOf("      - name: Verify packaged source parity"));
  const run = body.split("\n").map(line => line.startsWith("          ") ? line.slice(10) : line).join("\n");
  // Synthetic fixture only: never read signing environment values.
  const base = { PATH: "/usr/bin:/bin", CSC_LINK: "synthetic-partial", APPLE_ID: "synthetic-partial",
    ALLOW_UNSIGNED: "true", GITHUB_REF: "refs/heads/fixture", GITHUB_OUTPUT: "/dev/null" };
  const probe = "pnpm() { test -z \"${CSC_LINK+x}${CSC_KEY_PASSWORD+x}${APPLE_ID+x}${APPLE_APP_SPECIFIC_PASSWORD+x}${APPLE_TEAM_ID+x}\" && test \"$CSC_IDENTITY_AUTO_DISCOVERY\" = false; }\n";
  const unsigned = spawnSync("bash", ["-c", probe + run], { env: base, encoding: "utf8" });
  assert.equal(unsigned.status, 0, unsigned.stderr);
  const tagged = spawnSync("bash", ["-c", probe + run], { env: { ...base, GITHUB_REF: "refs/tags/lsoa-v-fixture" }, encoding: "utf8" });
  assert.notEqual(tagged.status, 0);
  assert.match(tagged.stdout, /Refusing tagged publication/);
});
