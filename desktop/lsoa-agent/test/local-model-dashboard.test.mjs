import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8");
const digest = "a".repeat(64);
const ready = () => ({
  hubConnected: false, evidenceCount: 0, evidenceValid: true,
  ollama: { reachable: true, modelAvailable: true, state: "ready", model: "llama3.2",
    modelDigest: digest, expectedDigest: digest, modelFingerprintSentence: "test model fingerprint",
    endpoint: "http://127.0.0.1:11434", models: ["llama3.2"], candidates: [{ name: "llama3.2", digest }] },
});
function harness(overrides = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const w = dom.window;
  const config = { model: "llama3.2", modelDisplayName: "Llama 3.2", ollamaBaseUrl: "http://127.0.0.1:11434",
    configPath: "local-config", sessionIdHint: "test-session", regulationPackVersion: "test",
    regulationPackHash: digest, hubUrl: "", hubEnabled: false };
  let current = ready(), reads = 0;
  const selections = [];
  w.setInterval = () => 0;
  w.lsoaAgent = {
    getConfig: async () => config,
    getStatus: async () => { reads++; return current; },
    getEvidence: async () => [],
    getAppInfo: async () => ({ version: "test", platform: "darwin" }),
    selectLocalModel: async (name, selectedDigest) => {
      selections.push({ name, digest: selectedDigest });
      current = ready();
      return { actionId: "test-action" };
    },
    ...overrides,
  };
  w.eval(script);
  return { w, el: id => w.document.getElementById(id),
    setStatus: value => { current = value; }, reads: () => reads, selections,
    tick: () => new Promise(resolve => setImmediate(resolve)),
    close: () => dom.window.close() };
}

test("dashboard puts model selection, readiness and recovery together before all work tools", async t => {
  const h = harness(); t.after(h.close);
  const panel = h.el("local-model-panel");
  const status = h.w.document.querySelector(".status-grid");
  assert.ok(panel.compareDocumentPosition(status) & h.w.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(panel.closest(".side-column"), null);
  for (const id of ["ollama-dot", "ollama-status", "ollama-detail", "config-model",
    "local-model-picker", "local-model-approve", "local-model-refresh"]) {
    assert.ok(panel.contains(h.el(id)));
    assert.equal(h.w.document.querySelectorAll(`[id="${id}"]`).length, 1);
    assert.equal(h.el(id).closest("details"), null);
  }
  await h.tick();
});

test("verified model remains green when evidence fails or metadata cannot load", async t => {
  const h = harness({
    getEvidence: async () => { throw new Error("Receipts temporarily unavailable"); },
    getAppInfo: async () => { throw new Error("Metadata unavailable"); },
  }); t.after(h.close);
  await h.tick();
  assert.ok(h.el("ollama-dot").classList.contains("online"));
  assert.match(h.el("ollama-status").textContent, /Llama 3.2.*manifest verified/);
  assert.equal(h.el("local-model-picker").value, "llama3.2");
  assert.equal(h.el("evidence-status").textContent, "Evidence unavailable");
  assert.equal(h.el("app-version").textContent, "Unavailable");
  assert.deepEqual(h.selections, []);
});

test("a slow evidence read does not delay model readiness or rechecking", async t => {
  const h = harness({ getEvidence: () => new Promise(() => {}) }); t.after(h.close);
  await h.tick();
  assert.ok(h.el("ollama-dot").classList.contains("online"));
  assert.equal(h.reads(), 1);
  h.el("local-model-refresh").click();
  await h.tick();
  assert.equal(h.reads(), 2);
  assert.ok(h.el("ollama-dot").classList.contains("online"));
});

test("actual runtime failure and failed status reads turn green off with a visible reason", async t => {
  const h = harness(); t.after(h.close);
  await h.tick();
  h.setStatus({ ...ready(), ollama: { ...ready().ollama, reachable: false, modelAvailable: false,
    state: "runtime-unavailable", error: "Start the local Ollama runtime.", candidates: [] } });
  h.el("local-model-refresh").click();
  await h.tick();
  assert.ok(!h.el("ollama-dot").classList.contains("online"));
  assert.equal(h.el("ollama-status").textContent, "Ollama unavailable");
  assert.match(h.el("ollama-detail").textContent, /Start the local Ollama/);
  h.w.lsoaAgent.getStatus = async () => { throw new Error("Native status unavailable"); };
  h.el("local-model-refresh").click();
  await h.tick();
  assert.equal(h.el("ollama-status").textContent, "Status unavailable");
  assert.ok(!h.el("ollama-dot").classList.contains("online"));
});

test("selection-required state offers approval next to its status and never auto-selects a model", async t => {
  const h = harness({ getStatus: undefined }); t.after(h.close);
  h.w.lsoaAgent.getStatus = async () => ({ ...ready(), ollama: { ...ready().ollama,
    modelAvailable: false, state: "selection-required" } });
  h.el("local-model-refresh").click();
  await h.tick();
  assert.equal(h.el("ollama-status").textContent, "Model selection required");
  assert.ok(!h.el("ollama-dot").classList.contains("online"));
  assert.deepEqual(h.selections, []);
  h.el("local-model-picker").value = "llama3.2";
  h.el("local-model-picker").dispatchEvent(new h.w.Event("change"));
  assert.equal(h.el("local-model-approve").disabled, false);
  h.w.lsoaAgent.getStatus = async () => ready();
  h.el("local-model-approve").click();
  await h.tick();
  assert.deepEqual(h.selections, [{ name: "llama3.2", digest }]);
  assert.ok(h.el("ollama-dot").classList.contains("online"));
});

test("a late failed status read cannot overwrite a newer healthy check", async t => {
  const h = harness(); t.after(h.close);
  await h.tick();
  let reject;
  h.w.lsoaAgent.getStatus = () => new Promise((_resolve, fail) => { reject = fail; });
  h.el("local-model-refresh").click();
  h.w.lsoaAgent.getStatus = async () => ready();
  h.el("local-model-refresh").click();
  await h.tick();
  reject(new Error("Old read failed"));
  await h.tick();
  assert.ok(h.el("ollama-dot").classList.contains("online"));
  assert.match(h.el("ollama-status").textContent, /manifest verified/);
});
