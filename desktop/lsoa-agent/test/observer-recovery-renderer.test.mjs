import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("native recovery panel restores review, submits exact fields and makes denial and completion visible", async () => {
  const html = readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
  const source = readFileSync(new URL("../src-renderer/spiderclaw-connect.js", import.meta.url), "utf8");
  const elements = new Map();
  for (const [, id] of html.matchAll(/id="([^"]+)"/g)) {
    elements.set(id, { value: "", textContent: "", disabled: false, handlers: {},
      addEventListener(name, fn) { this.handlers[name] = fn; } });
  }
  const calls = [];
  const review = { kind: "approval-required", command: "node APPROVAL_REQUEST",
    request: { hubId: "original-hub", api: "http://127.0.0.1:8080/api", oldHash: "old-fingerprint", newHash: "new-fingerprint" } };
  let next = { kind: "approval-required" };
  const context = vm.createContext({ document: { getElementById: id => {
    assert.ok(elements.has(id), `missing control ${id}`); return elements.get(id);
  } }, window: { lsoaAgent: {
    getSpiderClawRecovery: async () => review,
    prepareSpiderClawRecovery: async input => { calls.push(JSON.parse(JSON.stringify(input))); return review; },
    finishSpiderClawRecovery: async () => next,
  } } });
  vm.runInContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  const el = id => elements.get(id);
  assert.equal(el("spiderclaw-recovery").open, true);
  assert.equal(el("spiderclaw-recovery-command").textContent, review.command);
  assert.match(el("spiderclaw-recovery-review").textContent, /old-fingerprint/);
  el("spiderclaw-original-api").value = " http://127.0.0.1:8080/api ";
  el("spiderclaw-original-id").value = " original-hub ";
  await el("spiderclaw-recovery-prepare").handlers.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [{ api: review.request.api, hubId: review.request.hubId }]);
  await el("spiderclaw-recovery-finish").handlers.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(el("spiderclaw-recovery-review").textContent, /missing, denied, expired/);
  next = { kind: "connected", expiresAt: "2026-12-05T00:00:00Z" };
  await el("spiderclaw-recovery-finish").handlers.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(el("spiderclaw-recovery-review").textContent, /2026-12-05T00:00:00Z/);
  assert.equal(el("spiderclaw-recovery-finish").disabled, false);
  assert.equal(el("spiderclaw-connect").disabled, false);
  el("spiderclaw-initial-issuance").value = ' {"issuanceId":"operator-record"} ';
  await el("spiderclaw-recovery-prepare").handlers.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls[1], { api: review.request.api, hubId: review.request.hubId,
    initialIssuance: '{"issuanceId":"operator-record"}' });
});
