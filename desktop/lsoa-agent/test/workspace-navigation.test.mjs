import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const readRenderer = (name) => readFileSync(new URL(`../src-renderer/${name}`, import.meta.url), "utf8");

test("training is absent from the default dashboard and only polled while Model lab is visible", () => {
  const html = readRenderer("index.html");
  const dashboard = html.slice(html.indexOf('id="dashboard-view"'), html.indexOf('id="governance-view"'));
  assert.match(dashboard, /Ask Jacob/);
  assert.match(dashboard, /Check my Hub connection/);
  assert.match(dashboard, /Chat receipts/);
  assert.doesNotMatch(dashboard, /training-start|governance-export|nucleus-run/);
  assert.match(html, /id="training-view" hidden/);

  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        hidden: true,
        attributes: new Map(),
        setAttribute(name, value) { this.attributes.set(name, value); },
        removeAttribute(name) { this.attributes.delete(name); },
        focus() { focused = id; },
      });
    }
    return elements.get(id);
  };
  const location = { hash: "" };
  let listener;
  let focused;
  let refreshes = 0;
  const timers = new Set();
  vm.runInNewContext(readRenderer("workspace.js"), {
    location,
    document: { getElementById: element },
    window: { addEventListener: (_event, callback) => { listener = callback; }, scrollTo() {} },
    setInterval(callback) { timers.add(callback); return callback; },
    clearInterval: (timer) => timers.delete(timer),
    refreshTraining: () => ++refreshes,
  });
  assert.equal(element("dashboard-view").hidden, false);
  assert.equal(element("training-view").hidden, true);
  assert.equal(refreshes, 0);
  location.hash = "#training";
  listener();
  assert.equal(element("dashboard-view").hidden, true);
  assert.equal(element("training-view").hidden, false);
  assert.equal(element("training-link").attributes.get("aria-current"), "page");
  assert.equal(focused, "lab-heading");
  assert.equal(refreshes, 1);
  assert.equal(timers.size, 1);
  location.hash = "#tools";
  listener();
  assert.equal(element("training-view").hidden, true);
  assert.equal(element("tools-extra").hidden, false);
  assert.equal(timers.size, 0);
  location.hash = "";
  listener();
  assert.equal(element("dashboard-view").hidden, false);
  assert.equal(element("home-link").attributes.get("aria-current"), "page");
  assert.equal(refreshes, 1);
});

test("spreadsheet workspace sits with the chat and governance controls sit under Governance", () => {
  const html = readRenderer("index.html");
  const at = (marker) => html.indexOf(marker);
  const dashboard = html.slice(at('id="dashboard-view"'), at('id="governance-view"'));
  const governance = html.slice(at('id="governance-view"'), at('id="tools-view"'));
  const tools = html.slice(at('id="tools-view"'), at('id="training-view"'));
  assert.match(dashboard, /id="chat-form"/);
  assert.match(dashboard, /id="sheet-select"/);
  assert.match(dashboard, /id="sheet-ask"/);
  assert.match(governance, /id="governance-heading"/);
  assert.match(governance, /id="connector-heading"/);
  assert.doesNotMatch(tools, /id="sheet-select"|id="governance-heading"|id="connector-heading"/);
});

test("Nucleus is under Governance, Mac-only areas are labelled, and the dashboard has a what-next guide", () => {
  const html = readRenderer("index.html");
  const at = (marker) => html.indexOf(marker);
  const governance = html.slice(at('id="governance-view"'), at('id="tools-view"'));
  const dashboard = html.slice(at('id="dashboard-view"'), at('id="governance-view"'));
  assert.match(governance, /id="nucleus-heading"/);
  assert.doesNotMatch(html.slice(at('id="tools-view"'), at('id="training-view"')), /id="nucleus-heading"/);
  assert.match(html, /LOCAL MODEL LAB · MAC ONLY/);
  assert.match(html, /OFFLINE RECRUITING · MAC ONLY/);
  assert.match(dashboard, /id="next-steps-heading"/);
  assert.doesNotMatch(html, /slack-dry-run/);
});
