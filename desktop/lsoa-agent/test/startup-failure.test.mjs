import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
test("a real startup storage failure reports a recovery step, quits, and preserves existing bytes", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "jacob-startup-"));
  const unavailableHome = path.join(directory, "existing-file");
  writeFileSync(unavailableHome, "synthetic existing bytes");
  const alerts = [];
  let resolveQuit;
  const quit = new Promise(resolve => { resolveQuit = resolve; });
  const fakeElectron = {
    app: { getPath: () => unavailableHome, whenReady: () => Promise.resolve(),
      requestSingleInstanceLock: () => true, on() {}, quit: () => resolveQuit() },
    dialog: { showErrorBox: (...args) => alerts.push(args) },
    safeStorage: { isEncryptionAvailable: () => true },
    ipcMain: { handle() { assert.fail("IPC must not register after failed initial storage setup"); } },
    BrowserWindow: class { constructor() { assert.fail("A failed startup must not open an operational window"); } },
  };
  const originalLoad = Module._load;
  const main = require.resolve("../dist/main.js");
  let timeout;
  try {
    Module._load = function(id, ...args) {
      return id === "electron" ? fakeElectron : originalLoad.call(this, id, ...args);
    };
    delete require.cache[main];
    require(main);
    await Promise.race([quit, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error("Startup recovery did not complete")), 3000);
    })]);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0][0], "Jacob needs a startup check");
    assert.match(alerts[0][1], /QuickStart/);
    assert.match(alerts[0][1], /Keep your existing configuration and evidence/);
    assert.doesNotMatch(alerts[0].join(" "), new RegExp(unavailableHome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(readFileSync(unavailableHome, "utf8"), "synthetic existing bytes");
  } finally {
    clearTimeout(timeout);
    Module._load = originalLoad;
    delete require.cache[main];
    rmSync(directory, { recursive: true, force: true });
  }
});
