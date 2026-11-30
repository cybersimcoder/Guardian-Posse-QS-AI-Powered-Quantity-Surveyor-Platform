import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (name) => readFileSync(new URL(`../src-renderer/${name}`, import.meta.url), "utf8");

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

function dom() {
  const els = new Map();
  const make = (id) => {
    const listeners = {};
    return {
      id, hidden: false, disabled: false, textContent: "", className: "", children: [], listeners,
      addEventListener(type, fn) { listeners[type] = fn; },
      setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {},
      replaceChildren() { this.children = []; },
      append(...nodes) { this.children.push(...nodes); },
    };
  };
  return {
    els,
    getElementById: (id) => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); },
    createElement: () => make("x"),
  };
}

test("Pis tab sits next to Governance, has no input fields, and uses Jacob's header", () => {
  const html = read("index.html");
  const view = html.slice(html.indexOf('id="pis-view"'), html.indexOf('id="tools-view"'));
  assert.match(html, /<a id="governance-link"[\s\S]*<a id="pis-link" href="#pis">Pis<\/a>/);
  assert.match(view, /Add a Pi/);
  assert.doesNotMatch(view, /<input|<textarea|<select/);
  assert.match(html, /id="pis-view" hidden/);
  assert.match(html, /pis\.js[\s\S]*workspace\.js/);
});

test("roster shows plain-language states and never exposes the setup code in the page text", async () => {
  const document = dom();
  const now = Date.now();
  const calls = [];
  const window = {
    lsoaAgent: {
      getPiRoster: async () => ({ kind: "ok", host: "guardianposse.com", local: false, pis: [
        { nodeId: "pi2-pentesting", label: "Pentesting Pi", status: "reporting", lastSeenAt: now - 12_000 },
        { nodeId: "pi-abc", label: "New Pi", status: "waiting", lastSeenAt: null },
      ] }),
      createPiSetupCode: async () => { calls.push("code"); return { kind: "ready", code: "A".repeat(60), nodeId: "pi-abc", expiresAt: now + 1_800_000, host: "guardianposse.com", local: false }; },
    },
  };
  const written = [];
  vm.runInNewContext(read("pis.js"), { window, document, navigator: { clipboard: { writeText: async (t) => written.push(t) } },
    setInterval: () => 1, clearInterval() {}, Date });
  await window.refreshPis();
  assert.equal(document.getElementById("pis-count").textContent, "1 of 2 reporting");
  assert.match(document.getElementById("pis-note").textContent, /Cloud needed for Pi telemetry/);
  assert.equal(document.getElementById("pis-list").children.length, 2);
  document.getElementById("pis-get-code").listeners.click();
  await flush();
  assert.deepEqual(calls, ["code"]);
  assert.equal(written.length, 1);
  assert.equal(written[0], "A".repeat(60));
  assert.doesNotMatch(document.getElementById("pis-command").textContent, /AAAA/);
  assert.equal(document.getElementById("pis-step-paste").hidden, false);
});

test("problems read as plain sentences, not status codes", async () => {
  const document = dom();
  const window = { lsoaAgent: { getPiRoster: async () => ({ kind: "sign-in-needed", host: "guardianposse.com", local: false }), createPiSetupCode: async () => ({ kind: "unavailable", host: "127.0.0.1:8080", local: true }) } };
  vm.runInNewContext(read("pis.js"), { window, document, navigator: {}, setInterval: () => 1, clearInterval() {}, Date });
  await window.refreshPis();
  assert.equal(document.getElementById("pis-signin").hidden, false);
  assert.match(document.getElementById("pis-note").textContent, /Sign in to the cloud \(guardianposse\.com\)/);
  document.getElementById("pis-get-code").listeners.click();
  await flush();
  const message = document.getElementById("pis-error").textContent;
  assert.match(message, /couldn’t reach your Hub on this computer/);
  assert.doesNotMatch(message, /\b(401|403|HTTP)\b/);
  assert.equal(document.getElementById("pis-signin").hidden, false);
});
