import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
const read = name => readFileSync(new URL(`../src-renderer/${name}`, import.meta.url), "utf8");
const flush = () => new Promise(resolve => setTimeout(resolve, 10));
function dom() {
  const elements = new Map();
  function make(id) {
    return {
      id, hidden: false, disabled: false, textContent: "", className: "", children: [], listeners: {},
      addEventListener(type, fn) { this.listeners[type] = fn; }, setAttribute() {}, removeAttribute() {},
      focus() {}, scrollIntoView() {}, replaceChildren() { this.children = []; },
      append(...children) { this.children.push(...children); },
    };
  }
  return {
    elements, createElement: () => make("child"),
    getElementById(id) { if (!elements.has(id)) elements.set(id, make(id)); return elements.get(id); },
  };
}
test("the Pis tab preserves the existing tools and describes Pi 2 setup prerequisites honestly", () => {
  const html = read("index.html");
  assert.match(html, /id="governance-link"[\s\S]*id="pis-link"/);
  assert.match(html, /id="pis-view" hidden/);
  assert.match(html, /pis\.js[\s\S]*workspace\.js/);
  assert.match(html, /does not install software, enroll Sovereign Pi 1 or C2 Edge/);
  for (const preserved of ["local-model-panel", "chat-files.js", "jacob.js", "spreadsheet.js", "connectors.js"]) {
    assert.ok(html.includes(preserved), preserved);
  }
  const view = html.slice(html.indexOf('id="pis-view"'), html.indexOf('<footer'));
  assert.doesNotMatch(view, /<input|<textarea|<select/);
});
test("roster status uses safe text, copies secrets only to the clipboard and keeps them out of the enrollment line", async () => {
  const document = dom(), copied = [];
  const code = "A".repeat(60);
  const window = { lsoaAgent: {
    getPiRoster: async () => ({ kind: "ok", host: "hub.example", local: false, pis: [
      { nodeId: "pi-one", label: "<b>Pi One</b>", status: "reporting", lastSeenAt: Date.now() },
    ] }),
    createPiSetupCode: async () => ({ kind: "ready", nodeId: "pi-new", code, expiresAt: Date.now() + 60000 }),
  } };
  vm.runInNewContext(read("pis.js"), {
    window, document, Date, setInterval: () => 1, clearInterval() {},
    navigator: { clipboard: { writeText: async value => copied.push(value) } },
  });
  await window.refreshPis();
  assert.equal(document.getElementById("pis-count").textContent, "1 of 1 reporting");
  document.getElementById("pis-get-code").listeners.click(); await flush();
  assert.deepEqual(copied, [code]);
  assert.match(document.getElementById("pis-command").textContent, /enroll --ticket-stdin/);
  assert.equal(document.getElementById("pis-node-id").textContent, "pi-new");
  for (const element of document.elements.values()) assert.equal(element.textContent.includes(code), false);
});
test("an authorization failure removes stale roster rows and disables a retained setup code", async () => {
  const document = dom();
  const window = { lsoaAgent: { getPiRoster: async () => ({ kind: "sign-in-needed", local: false, host: "hub.example" }) } };
  document.getElementById("pis-list").children = [{}];
  vm.runInNewContext(read("pis.js"), {
    window, document, Date, setInterval: () => 1, clearInterval() {},
    navigator: { clipboard: {} },
  });
  await window.refreshPis();
  assert.equal(document.getElementById("pis-list").children.length, 0);
  assert.equal(document.getElementById("pis-signin").hidden, false);
  assert.equal(document.getElementById("pis-copy-code").disabled, true);
});
