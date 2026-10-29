import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./pi-fleet-agent.mjs", import.meta.url), "utf8");
const html = source.match(/const EVIDENCE_HTML = `([\s\S]*?)`;/)?.[1];
const script = html?.match(/<script>([\s\S]*?)<\/script>/)?.[1];
function harness(outcomes) {
  assert.ok(script);
  const element = () => ({
    textContent: "", disabled: false, children: [], events: {},
    replaceChildren() { this.children = []; },
    append(...children) { this.children.push(...children); },
    addEventListener(name, fn) { this.events[name] = fn; },
  });
  const banner = element(), evidence = element(), button = element();
  const timers = new Map(), windowEvents = {};
  let next = 1, requests = 0;
  vm.runInNewContext(script, {
    document: {
      querySelector(selector) { return { "#refresh-status": banner, "#evidence": evidence, "#refresh": button }[selector]; },
      createElement: element,
    },
    window: { addEventListener(name, fn) { windowEvents[name] = fn; } },
    setTimeout(fn, delay) { const id = next++; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    AbortController,
    fetch: async (_url, options) => {
      requests++;
      assert.equal(options.cache, "no-store");
      const outcome = outcomes.shift();
      if (outcome instanceof Error) throw outcome;
      return { ok: true, json: async () => outcome };
    },
  });
  return { banner, evidence, button, timers, windowEvents,
    get requests() { return requests; },
    async settle() { await new Promise(resolve => setImmediate(resolve)); },
    async poll() {
      const [id, timer] = [...timers].find(([, item]) => item.delay === 5000) ?? [];
      assert.ok(timer, "one bounded follow-up poll is scheduled");
      timers.delete(id); await timer.fn();
    },
  };
}
const snapshot = {
  capturedAt: "2026-10-29T20:00:00.000Z", nodeId: "pi1-sovereign",
  role: "sovereign", acceptanceInterpretation: "Reported only",
  reportedAcceptanceFresh: false, network: { status: "not_observed" },
  governance: { activeActionsAuthorized: false },
};
test("local GUI refreshes, explicitly marks a retained snapshot stale, then recovers", async () => {
  const h = harness([snapshot, Error("private-path-must-not-leak"),
    { ...snapshot, capturedAt: "2026-10-29T20:00:10.000Z" },
    { ...snapshot, capturedAt: "2026-10-29T20:01:00.000Z" }]);
  await h.settle();
  assert.match(h.banner.textContent, /Refreshes every 5 seconds/);
  const previous = h.evidence.children;
  await h.poll();
  assert.match(h.banner.textContent, /not current evidence/);
  assert.ok(!h.banner.textContent.includes("private-path"));
  assert.equal(h.evidence.children, previous);
  await h.poll();
  assert.match(h.banner.textContent, /20:00:10/);
  assert.notEqual(h.evidence.children, previous);
  assert.equal(h.requests, 3);
  h.windowEvents.pagehide();
  assert.equal(h.timers.size, 0);
  h.windowEvents.pageshow();
  await h.settle();
  assert.equal(h.requests, 4);
  assert.match(h.banner.textContent, /20:01:00/);
  h.windowEvents.pagehide();
});
test("first-read failure never invents a healthy snapshot and manual retry works", async () => {
  const h = harness([Error("unavailable"), snapshot]);
  await h.settle();
  assert.match(h.banner.textContent, /No current evidence/);
  assert.equal(h.evidence.children.length, 0);
  await h.button.events.click();
  assert.equal(h.requests, 2);
  assert.match(h.banner.textContent, /Local status read/);
  h.windowEvents.pagehide();
});
