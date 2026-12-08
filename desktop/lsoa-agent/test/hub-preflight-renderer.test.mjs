import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../src-renderer/index.html", import.meta.url), "utf8");
const script = fs.readFileSync(new URL("../src-renderer/hub-preflight.js", import.meta.url), "utf8");

function harness(run = async () => ({
  updateStatus: "candidate_guidance",
  checks: [
    { id: "local-runtime", label: "Local AI runtime", status: "pass", summary: "Ollama local ready" },
    { id: "hub-health", label: "Hub & VPN reachability", status: "pass", summary: "Reached /healthz (HTTP 200)." },
  ],
  sanitizedSummaryText: "GPJacob Desktop — Sanitized VPN & Hub Preflight Report",
})) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  const w = dom.window;
  const calls = [];
  const copied = [];
  w.lsoaAgent = {
    runHubPreflight: async (hubUrl) => { calls.push(hubUrl); return run(hubUrl); },
  };
  Object.defineProperty(w.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (text) => { copied.push(text); } },
  });
  w.eval(script);
  const el = (id) => w.document.getElementById(id);
  return {
    w,
    calls,
    copied,
    hubInput: el("hub-url"),
    runButton: el("hub-preflight-run"),
    copyButton: el("hub-preflight-copy"),
    status: el("hub-preflight-status"),
    results: el("hub-preflight-results"),
    tick: () => new Promise((resolve) => setImmediate(resolve)),
    close: () => dom.window.close(),
  };
}

test("preflight never auto-runs on load and enables when a Hub URL is entered or saved", (t) => {
  const h = harness();
  t.after(h.close);
  assert.ok(h.runButton.closest(".hub-panel"));
  assert.equal(h.runButton.disabled, true);
  assert.equal(h.copyButton.disabled, true);
  assert.deepEqual(h.calls, []);
  h.w.hubPreflight.applyConfig({ hubUrl: "https://guardianposse.ai/api" });
  assert.equal(h.runButton.disabled, false);
  assert.deepEqual(h.calls, []);
  assert.match(html, /src="\.\/hub-preflight\.js"/);
  assert.match(
    fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8"),
    /globalThis\.hubPreflight\?\.applyConfig\(config\)/,
  );
});

test("clicking Run VPN / Hub preflight displays checks and enables sanitized copy", async (t) => {
  const h = harness();
  t.after(h.close);
  h.hubInput.value = "https://guardianposse.ai/api";
  h.hubInput.dispatchEvent(new h.w.Event("input"));
  h.runButton.click();
  assert.equal(h.runButton.disabled, true);
  await h.tick();
  assert.deepEqual(h.calls, ["https://guardianposse.ai/api"]);
  assert.equal(h.results.querySelectorAll("li").length, 2);
  assert.match(h.status.textContent, /No update was downloaded or executed/);
  assert.equal(h.copyButton.disabled, false);
  h.copyButton.click();
  await h.tick();
  assert.deepEqual(h.copied, ["GPJacob Desktop — Sanitized VPN & Hub Preflight Report"]);
  assert.match(h.status.textContent, /Copied sanitized diagnostic report/);
});
