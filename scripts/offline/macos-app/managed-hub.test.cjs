"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { inspectManagedHub } = require("./managed-hub.cjs");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const missing = () => { const e = new Error("missing"); e.stderr = "Could not find service"; throw e; };
function fixture(overrides = {}) {
  return {
    platform: "darwin", uid: 501, home: "/Users/operator",
    exists: () => true, read: () => "GUARDIAN_PORT=5180\nOTHER_VALUE=not-read-as-code",
    execute: (_tool, args) => args[0] === "print" ? "state = running" :
      args[1] === "Label" ? "com.guardianposse.hub" : "/Users/operator/GuardianPosseHub-fresh",
    ...overrides,
  };
}
test("managed service uses the real Hub UI port without spawning anything", () => {
  assert.deepEqual(inspectManagedHub(fixture()), { mode: "managed", loaded: true, url: "http://localhost:5180" });
});
test("an installed but unloaded Hub remains managed; GUI cannot replace it", () => {
  const options = fixture(); const original = options.execute;
  options.execute = (tool, args) => args[0] === "print" ? missing() : original(tool, args);
  assert.equal(inspectManagedHub(options).mode, "managed");
  assert.equal(inspectManagedHub(options).loaded, false);
});
test("query failure is unknown, not permission to spawn a competing supervisor", () => {
  assert.equal(inspectManagedHub(fixture({ execute: () => { throw new Error("permission denied"); } })).mode, "unknown");
});
test("no registered or installed service preserves standalone behavior", () => {
  assert.equal(inspectManagedHub(fixture({ exists: () => false, execute: missing })).mode, "unmanaged");
});
test("malformed, duplicate and executable port values fail closed", () => {
  for (const read of [() => 'GUARDIAN_PORT=$(echo 5180)', () => "GUARDIAN_PORT=70000",
    () => "GUARDIAN_PORT=5180\nGUARDIAN_PORT=5181"]) {
    assert.equal(inspectManagedHub(fixture({ read })).mode, "unknown");
  }
});
test("a missing plist for a loaded service does not become standalone mode", () => {
  assert.equal(inspectManagedHub(fixture({ exists: () => false })).mode, "unknown");
});
test("other platforms retain their existing lifecycle without native commands", () => {
  assert.equal(inspectManagedHub(fixture({ platform: "win32", execute: () => { throw new Error("must not run"); } })).mode, "unmanaged");
});
async function runMain(supervised) {
  const calls = { spawn: [], kill: [], urls: [], errors: [], menus: [], ipc: new Map() };
  const app = Object.assign(new EventEmitter(), {
    isPackaged: false, name: "guardian-test", requestSingleInstanceLock: () => true,
    whenReady: () => Promise.resolve(), quit() { this.emit("before-quit"); }, exit() {},
  });
  class Window extends EventEmitter {
    constructor() { super(); this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler() {} }); }
    loadURL(url) { calls.urls.push(url); return Promise.resolve(); }
    isDestroyed() { return !!this.dead; } isVisible() { return true; }
    destroy() { this.dead = true; this.emit("closed"); }
  }
  const image = { resize() { return this; }, setTemplateImage() {} };
  const electron = {
    app, BrowserWindow: Window, Tray: class { setToolTip() {} setContextMenu() {} on() {} },
    Menu: { buildFromTemplate(items) { calls.menus.push(items); return items; }, setApplicationMenu() {} },
    shell: {}, nativeImage: { createFromPath: () => image },
    ipcMain: { on: (key, fn) => calls.ipc.set(key, fn), handle: (key, fn) => calls.ipc.set(key, fn) },
    dialog: { showErrorBox: (...args) => calls.errors.push(args) },
  };
  const request = { on() { return this; }, setTimeout() { return this; }, destroy() {} };
  const context = {
    require(name) {
      if (name === "electron") return electron;
      if (name === "./managed-hub.cjs") return { inspectManagedHub: () => supervised };
      if (name === "http") return { get(_url, done) { queueMicrotask(done); return request; } };
      if (name === "child_process") return { spawn: (...args) => { calls.spawn.push(args); throw new Error("Unexpected competing process"); }, execFile() {} };
      return require(name);
    },
    process: { platform: "darwin", env: { NODE_ENV: "test" }, pid: 999, kill: (...args) => calls.kill.push(args) },
    __dirname, module: { exports: {} }, console, URL, URLSearchParams, setTimeout, clearTimeout,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "main.js"), "utf8"), context);
  await new Promise(resolve => setImmediate(resolve));
  return { app, calls };
}
test("actual Electron lifecycle attaches to managed Hub, blocks local model mutations and leaves Hub alive on quit", async () => {
  const { app, calls } = await runMain({ mode: "managed", loaded: true, url: "http://localhost:5180" });
  assert.deepEqual(calls.urls, ["http://localhost:5180/jacob"]);
  calls.ipc.get("model-switcher-pull")(null, "test-model");
  app.quit();
  assert.equal(calls.spawn.length, 0);
  assert.equal(calls.kill.length, 0);
  assert.ok(calls.menus.flatMap(items => items).some(item => item.label === "Change Local Model…" && item.enabled === false));
});
test("actual Electron lifecycle never substitutes a server on supervisor inspection failure", async () => {
  const { app, calls } = await runMain({ mode: "unknown", reason: "Fixture inspection failure" });
  assert.equal(calls.urls.length, 0); assert.equal(calls.spawn.length, 0);
  assert.equal(calls.errors[0][0], "Hub startup inspection failed");
  app.quit(); assert.equal(calls.kill.length, 0);
});