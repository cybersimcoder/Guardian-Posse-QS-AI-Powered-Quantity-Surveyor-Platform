import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm, access } from "node:fs/promises";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
async function loadDesktop(t, { lock = true } = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), "jacob-qa-native-"));
  const handlers = new Map(), windows = [], alerts = [], bridges = {};
  let quit = 0, loads = 0;
  class FakeMenu {
    static getApplicationMenu() { return null; }
    static buildFromTemplate() { return new FakeMenu(); }
    static setApplicationMenu() {}
    append() {}
    items = [];
  }
  class Window {
    options; destroyed = false; shown = false; focused = false;
    events = new Map();
    webContents = {
      mainFrame: { processId: 123, routingId: windows.length + 1, url: "" },
      isDestroyed: () => this.destroyed,
      events: new Map(),
      on(name, fn) { this.events.set(name, fn); },
      setWindowOpenHandler(fn) { this.popup = fn; },
    };
    constructor(options) { this.options = options; windows.push(this); }
    on(name, fn) { this.events.set(name, fn); }
    async loadFile(file) {
      this.webContents.mainFrame.url = pathToFileURL(file).href;
      loads++;
    }
    isDestroyed() { return this.destroyed; }
    isMinimized() { return false; }
    show() { this.shown = true; }
    focus() { this.focused = true; }
    destroy() { this.destroyed = true; this.events.get("closed")?.(); }
  }
  const adapter = {
    app: { getPath: () => home, requestSingleInstanceLock: () => lock, quit() { quit++; },
      whenReady: () => Promise.resolve(), on() {} },
    Menu: FakeMenu, MenuItem: class { constructor(options) { Object.assign(this, options); } },
    BrowserWindow: Window,
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    contextBridge: { exposeInMainWorld(key, value) { bridges[key] = value; } },
    ipcRenderer: { invoke() {} },
    dialog: { showErrorBox: (...args) => alerts.push(args), showMessageBox: async () => ({ response: 1 }) },
    safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "fixture-only",
      encryptString: value => Buffer.from(value), decryptString: value => value.toString() },
    session: { defaultSession: { webRequest: { onBeforeRequest() {} } } },
  };
  const originalLoad = Module._load;
  Module._load = function(id, ...args) { return id === "electron" ? adapter : originalLoad.call(this, id, ...args); };
  const main = require.resolve("../dist/main.js");
  t.after(async () => {
    Module._load = originalLoad;
    delete require.cache[main];
    for (const window of windows) window.destroy();
    await rm(home, { recursive: true, force: true });
  });
  for (const id of Object.keys(require.cache)) {
    if (id.startsWith(path.dirname(main) + path.sep)) delete require.cache[id];
  }
  require(main);
  if (lock) {
    for (let i = 0; i < 100 && !windows.length && !alerts.length; i++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.deepEqual(alerts, [], "Synthetic desktop startup must finish without a recovery alert");
    assert.equal(windows.length, 1);
  }
  const invoke = (channel, window = windows[0], ...args) =>
    handlers.get(channel)({ sender: window.webContents, senderFrame: window.webContents.mainFrame }, ...args);
  return { home, handlers, windows, alerts, bridges, invoke, quit: () => quit, loads: () => loads };
}

test("single-instance rejection displays recovery guidance, quits and never initializes local storage", async t => {
  const desktop = await loadDesktop(t, { lock: false });
  assert.equal(desktop.quit(), 1);
  assert.equal(desktop.alerts[0][0], "Jacob is already open");
  assert.match(desktop.alerts[0][1], /Keep your existing configuration and evidence/);
  assert.equal(desktop.windows.length, 0);
  assert.equal(desktop.handlers.size, 0);
  await assert.rejects(access(path.join(desktop.home, ".lsoa")), { code: "ENOENT" });
});

test("fresh configuration uses the new fallback without overwriting existing model or exposing the reader token", async t => {
  const desktop = await loadDesktop(t);
  const file = path.join(desktop.home, ".lsoa", "config.env");
  const original = await readFile(file, "utf8");
  assert.match(original, /^LSOA_MODEL=llama3\.1:8b$/m);
  const configured = original.replace("LSOA_MODEL=llama3.1:8b", "LSOA_MODEL=operator-existing-model")
    + `SPIDERCLAW_OBSERVATION_READ_TOKEN=${"a".repeat(43)}\n`;
  await writeFile(file, configured);
  const config = await desktop.invoke("agent:config");
  assert.equal(config.model, "operator-existing-model");
  assert.equal(config.spiderClawObservationReadToken, undefined);
  assert.doesNotMatch(JSON.stringify(config), /a{43}/);
  assert.equal(await readFile(file, "utf8"), configured);
});

test("dashboard IPC trusts exact packaged frames only and opens a single isolated read-only window", async t => {
  const desktop = await loadDesktop(t), main = desktop.windows[0];
  const open = desktop.handlers.get("agent:overwatch:spiderclaw-open");
  const read = desktop.handlers.get("agent:overwatch:spiderclaw-latest");
  const frame = main.webContents.mainFrame;
  for (const event of [
    { sender: { mainFrame: frame }, senderFrame: frame },
    { sender: main.webContents, senderFrame: { ...frame, routingId: frame.routingId + 10 } },
    { sender: main.webContents, senderFrame: { ...frame, url: "file:///untrusted.html" } },
    { sender: main.webContents, senderFrame: null },
  ]) {
    await assert.rejects(async () => open(event), /packaged main document/);
    await assert.rejects(async () => read(event), /packaged SpiderClaw dashboard/);
  }
  await assert.rejects(async () => desktop.invoke("agent:overwatch:spiderclaw-open", main, "untrusted"), /packaged main document/);
  await desktop.invoke("agent:overwatch:spiderclaw-open");
  const child = desktop.windows[1];
  assert.equal(child.options.parent, main);
  assert.equal(child.options.webPreferences.nodeIntegration, false);
  assert.equal(child.options.webPreferences.contextIsolation, true);
  assert.equal(child.options.webPreferences.sandbox, true);
  assert.equal(child.shown, true);
  assert.deepEqual(child.webContents.popup(), { action: "deny" });
  for (const kind of ["will-navigate", "will-redirect"]) {
    let denied = false;
    child.webContents.events.get(kind)({ preventDefault() { denied = true; } });
    assert.equal(denied, true);
  }
  await desktop.invoke("agent:overwatch:spiderclaw-open");
  assert.equal(desktop.windows.length, 2);
  assert.equal(child.focused, true);
  await assert.rejects(async () => desktop.invoke("agent:overwatch:spiderclaw-open", child), /packaged main document/);
  await assert.rejects(async () => desktop.invoke("agent:overwatch:spiderclaw-latest", child, "untrusted"), /packaged SpiderClaw dashboard/);
  assert.deepEqual(await desktop.invoke("agent:overwatch:spiderclaw-latest", child), { kind: "not-configured" });
  const preload = require.resolve("../dist/spiderclaw-dashboard-preload.js");
  delete require.cache[preload];
  require(preload);
  assert.deepEqual(Object.keys(desktop.bridges.spiderClawDashboard), ["readLatest"]);
  assert.equal(desktop.bridges.lsoaAgent, undefined);
  child.destroy();
  await desktop.invoke("agent:overwatch:spiderclaw-open");
  assert.equal(desktop.windows.length, 3, "A closed dashboard may be reopened");
});
