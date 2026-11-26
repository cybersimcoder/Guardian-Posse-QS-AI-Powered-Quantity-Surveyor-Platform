import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const script = await readFile(new URL("../src-renderer/spiderclaw-dashboard.js", import.meta.url), "utf8");

function mount(readLatest) {
  const elements = new Map();
  let expiry;
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, { textContent: "", hidden: true, disabled: true,
      addEventListener(_event, listener) { this.click = listener; } });
    return elements.get(id);
  };
  vm.runInNewContext(script, {
    document: { getElementById }, window: { spiderClawDashboard: readLatest ? { readLatest } : undefined },
    setTimeout: (fn) => { expiry = fn; }, clearTimeout: () => { expiry = undefined; },
  });
  return { get: getElementById, expire: () => expiry() };
}

test("without the desktop bridge, the dashboard is disconnected and cannot read", () => {
  const { get } = mount();
  assert.equal(get("observation-state").textContent, "Not connected");
  assert.equal(get("read-latest").disabled, true);
});

test("no automatic read; a result shows separate signals, then expiry clears them", async () => {
  let calls = 0;
  const { get, expire } = mount(async () => {
    calls++;
    return { kind: "observation", status: "unknown", checkedAt: new Date().toISOString(),
      signals: { dns: "passed", connection: "passed", tls: "not-applicable", health: "unknown" } };
  });
  assert.equal(calls, 0);
  await get("read-latest").click();
  assert.equal(calls, 1);
  assert.equal(get("observation-state").textContent, "Hub health is inconclusive");
  assert.equal(get("signal-tls").textContent, "Not applicable");
  assert.match(get("observation-detail").textContent, /not a signed receipt/);
  expire();
  assert.equal(get("observation-state").textContent, "Observation expired");
  assert.equal(get("signal-dns").textContent, "—");
});

test("denial and absent results stay distinct from a successful observation", async () => {
  const results = ["access-denied", "no-recent-check"];
  const { get } = mount(async () => ({ kind: results.shift() }));
  await get("read-latest").click();
  assert.equal(get("observation-state").textContent, "Read access denied");
  await get("read-latest").click();
  assert.equal(get("observation-state").textContent, "No recent check");
  assert.equal(get("signal-health").textContent, "—");
});
