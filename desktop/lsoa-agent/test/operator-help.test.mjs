import test from "node:test";
import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
test("native Help opens only the shipped local guide and reports missing media without cloud fallback", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-native-guide "));
  const original = Module._load;
  const previous = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  let active, opened = [], alerts = [];
  class Menu {
    items = [];
    static getApplicationMenu() { return null; }
    static buildFromTemplate(template) { const menu = new Menu(); menu.items = template.map(item => ({ label: "", ...item })); return menu; }
    static setApplicationMenu(menu) { active = menu; }
    append(item) { this.items.push(item); }
  }
  const mock = { app: { isPackaged: true }, Menu, MenuItem: class { constructor(options) { Object.assign(this, options); } },
    shell: { openPath: async file => { opened.push(file); return ""; } },
    dialog: { showErrorBox: (...args) => alerts.push(args) } };
  Module._load = function(id, ...rest) { return id === "electron" ? mock : original.call(this, id, ...rest); };
  const modulePath = require.resolve("../dist/operator-help.js");
  try {
    Object.defineProperty(process, "resourcesPath", { value: tmp, configurable: true });
    delete require.cache[modulePath];
    require(modulePath).installOperatorHelp();
    const click = active.items.find(item => item.role === "help").submenu.items[0].click;
    await click();
    assert.equal(alerts.length, 1);
    assert.deepEqual(opened, []);
    const guide = path.join(tmp, "operator/QuickStart.html");
    fs.mkdirSync(path.dirname(guide));
    fs.writeFileSync(guide, "<title>GP-OPS-001</title>");
    await click();
    assert.deepEqual(opened, [guide]);
    assert.equal(alerts.length, 1);
  } finally {
    Module._load = original;
    delete require.cache[modulePath];
    if (previous) Object.defineProperty(process, "resourcesPath", previous);
    else delete process.resourcesPath;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
