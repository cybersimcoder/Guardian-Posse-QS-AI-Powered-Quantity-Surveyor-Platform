// Behavioral tests for the Mac App Store client's trust boundary.
// Runs the real mas-client/main.cjs and preload.cjs against a fake Electron
// module, then drives IPC calls, navigations and redirects as Electron would.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

const CLIENT_DIR = path.join(__dirname, "mas-client");
const FIRST_RUN_URL = pathToFileURL(path.join(CLIENT_DIR, "first-run.html")).toString();
const connection = require("./mas-client/connection.cjs");

function withFakeElectron(fake, load) {
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (request === "electron") return fake;
    return original.call(this, request, ...rest);
  };
  try { return load(); } finally { Module._load = original; }
}

/** Boot main.cjs with a fake Electron. Returns handles for driving it. */
async function bootClient({ saved } = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "mas-behavior-"));
  if (saved) connection.saveConfirmedConnection(userData, saved, { confirmed: true });
  const ipc = new Map();
  const opened = [];
  const windows = [];
  let ready;
  class FakeWebContents {
    constructor() {
      this.handlers = new Map();
      this.mainFrame = { url: "" };
      this.loaded = [];
    }
    on(name, fn) { this.handlers.set(name, fn); }
    setWindowOpenHandler(fn) { this.windowOpen = fn; }
    emit(name, ...args) {
      const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      this.handlers.get(name)?.(event, ...args);
      return event;
    }
  }
  class FakeBrowserWindow {
    constructor(options) {
      this.options = options;
      this.webContents = new FakeWebContents();
      windows.push(this);
    }
    on() {}
    loadFile(file, { search } = {}) {
      this.webContents.mainFrame = { url: `${pathToFileURL(file)}?${search ?? ""}` };
      this.webContents.loaded.push(this.webContents.mainFrame.url);
    }
    loadURL(url) {
      this.webContents.mainFrame = { url };
      this.webContents.loaded.push(url);
    }
  }
  const fake = {
    app: {
      name: "Guardian Posse Jacob",
      getPath: (name) => { assert.equal(name, "userData"); return userData; },
      whenReady: () => new Promise((resolve) => { ready = resolve; }),
      on() {},
      quit() {},
    },
    BrowserWindow: FakeBrowserWindow,
    Menu: { buildFromTemplate: (t) => t, setApplicationMenu() {} },
    ipcMain: { handle: (channel, fn) => ipc.set(channel, fn) },
    shell: { openExternal: (url) => { opened.push(url); } },
  };
  const mainPath = require.resolve("./mas-client/main.cjs");
  delete require.cache[mainPath];
  withFakeElectron(fake, () => require(mainPath));
  ready();
  await new Promise((resolve) => setImmediate(resolve));
  const win = windows[0];
  const call = (channel, choice, { frame = win.webContents.mainFrame, sender = win.webContents } = {}) =>
    ipc.get(channel)({ sender, senderFrame: frame }, choice);
  const cleanup = () => fs.rmSync(userData, { recursive: true, force: true });
  return { win, call, opened, userData, cleanup };
}

test("first-run page in the top frame can review and confirm; the choice is saved and opened", async () => {
  const c = await bootClient();
  try {
    assert.ok(c.win.webContents.mainFrame.url.startsWith(FIRST_RUN_URL));
    assert.deepEqual(await c.call("mas-client:review", { kind: "local", url: "http://localhost:5173" }), { ok: true, kind: "local", url: "http://localhost:5173/" });
    assert.equal(connection.loadConfirmedConnection(c.userData), null, "review alone must not save");
    const result = await c.call("mas-client:confirm", { kind: "local", url: "http://localhost:5173" });
    assert.equal(result.ok, true);
    assert.equal(connection.loadConfirmedConnection(c.userData).url, "http://localhost:5173/");
    assert.equal(c.win.webContents.mainFrame.url, "http://localhost:5173/");
  } finally { c.cleanup(); }
});

test("remote Hub content cannot change the saved connection", async () => {
  const c = await bootClient({ saved: { kind: "local", url: "http://localhost:5173" } });
  try {
    assert.equal(c.win.webContents.mainFrame.url, "http://localhost:5173/");
    for (const channel of ["mas-client:review", "mas-client:confirm"]) {
      const result = await c.call(channel, { kind: "hosted" });
      assert.equal(result.ok, false, channel);
    }
    assert.equal(connection.loadConfirmedConnection(c.userData).url, "http://localhost:5173/");
    assert.equal(c.win.webContents.mainFrame.url, "http://localhost:5173/");
  } finally { c.cleanup(); }
});

test("subframes, other web contents and spoofed documents cannot confirm, even on the setup screen", async () => {
  const c = await bootClient();
  try {
    const attempts = [
      { frame: { url: FIRST_RUN_URL } }, // a subframe that is not the main frame
      { sender: {} }, // a different web contents
      { frame: { url: "https://evil.example/mas-client/first-run.html" } }, // a remote subframe
    ];
    for (const options of attempts) {
      const result = await c.call("mas-client:confirm", { kind: "hosted" }, options);
      assert.equal(result.ok, false);
    }
    // A top frame that has navigated to remote content is also refused.
    c.win.webContents.mainFrame = { url: "https://evil.example/mas-client/first-run.html" };
    assert.equal((await c.call("mas-client:confirm", { kind: "hosted" })).ok, false);
    assert.equal(connection.loadConfirmedConnection(c.userData), null);
  } finally { c.cleanup(); }
});

test("off-origin redirects and navigations are stopped and opened in the browser", async () => {
  const c = await bootClient({ saved: { kind: "local", url: "http://localhost:5173" } });
  try {
    const redirect = c.win.webContents.emit("will-redirect", "https://evil.example/landing", false, true);
    assert.equal(redirect.defaultPrevented, true);
    const navigate = c.win.webContents.emit("will-navigate", "https://evil.example/other");
    assert.equal(navigate.defaultPrevented, true);
    const fileNav = c.win.webContents.emit("will-navigate", "file:///etc/passwd");
    assert.equal(fileNav.defaultPrevented, true);
    assert.deepEqual(c.opened, ["https://evil.example/landing", "https://evil.example/other"]);

    assert.equal(c.win.webContents.emit("will-redirect", "http://localhost:5173/sign-in", false, true).defaultPrevented, false);
    assert.equal(c.win.webContents.emit("will-navigate", "http://localhost:5173/projects").defaultPrevented, false);
    assert.deepEqual(c.win.webContents.windowOpen({ url: "https://evil.example/x" }), { action: "deny" });
    assert.equal(c.opened.at(-1), "https://evil.example/x");
  } finally { c.cleanup(); }
});

// Hosted sign-in. The brand lists the exact extra origins hosted sign-in uses
// (Google's sign-in pages and the auth service's OAuth callback). They are
// allowed in the app ONLY while the hosted service is the confirmed site.
const BRAND = require("./mas-client/brand.cjs").activeBrand();

test("the packaged brand lists the hosted sign-in origins", () => {
  assert.deepEqual([...BRAND.signInOrigins], ["https://accounts.google.com", "https://clerk-shared-gateway.replit.com"]);
});

test("hosted sign-in stays in the app through the listed origins and returns to the hosted site", async () => {
  const c = await bootClient({ saved: { kind: "hosted" } });
  try {
    assert.equal(c.win.webContents.mainFrame.url, connection.HOSTED_URL);
    // Recorded hosted Google sign-in chain (production auth configuration).
    const chain = [
      ["will-navigate", "https://guardianposse.com/api/__clerk/v1/client/sign_ins?_clerk_js_version=5"],
      ["will-redirect", "https://accounts.google.com/o/oauth2/auth?client_id=x&redirect_uri=https%3A%2F%2Fclerk-shared-gateway.replit.com%2Fv1%2Foauth_callback"],
      ["will-navigate", "https://accounts.google.com/signin/v2/challenge/pwd"],
      ["will-redirect", "https://clerk-shared-gateway.replit.com/v1/oauth_callback?code=x&state=y"],
      ["will-redirect", "https://guardianposse.com/api/__clerk/v1/oauth_callback?code=x&state=y"],
      ["will-redirect", "https://guardianposse.com/guardianposse-grid/sso-callback"],
    ];
    for (const [event, url] of chain) {
      const args = event === "will-redirect" ? [url, false, true] : [url];
      assert.equal(c.win.webContents.emit(event, ...args).defaultPrevented, false, url);
    }
    assert.deepEqual(c.opened, [], "no sign-in step may leave the app");
    // A popup-style sign-in window is folded into the app window instead.
    assert.deepEqual(c.win.webContents.windowOpen({ url: "https://accounts.google.com/o/oauth2/auth?x=1" }), { action: "deny" });
    assert.equal(c.win.webContents.mainFrame.url, "https://accounts.google.com/o/oauth2/auth?x=1");
    assert.deepEqual(c.opened, []);
  } finally { c.cleanup(); }
});

test("only the exact listed sign-in origins are allowed; look-alikes and other schemes still leave or stop", async () => {
  const c = await bootClient({ saved: { kind: "hosted" } });
  try {
    for (const url of [
      "https://support.google.com/accounts/answer/1",
      "https://accounts.google.com.evil.example/o/oauth2/auth",
      "https://evil-accounts.google.com/",
      "https://accounts.google.com:8443/o/oauth2/auth",
      "https://clerk-shared-gateway.replit.com.evil.example/v1/oauth_callback",
    ]) {
      assert.equal(c.win.webContents.emit("will-navigate", url).defaultPrevented, true, url);
      assert.equal(c.opened.at(-1), url);
    }
    for (const url of ["http://accounts.google.com/o/oauth2/auth", "https://user:pw@accounts.google.com/"]) {
      assert.equal(c.win.webContents.emit("will-redirect", url, false, true).defaultPrevented, true, url);
    }
  } finally { c.cleanup(); }
});

test("sign-in origins are not allowed for a local Hub or before any site is confirmed", async () => {
  const local = await bootClient({ saved: { kind: "local", url: "http://localhost:5173" } });
  try {
    for (const origin of BRAND.signInOrigins) {
      const url = `${origin}/o/oauth2/auth`;
      assert.equal(local.win.webContents.emit("will-navigate", url).defaultPrevented, true, url);
      assert.equal(local.opened.at(-1), url);
    }
  } finally { local.cleanup(); }
  const setup = await bootClient();
  try {
    const url = "https://accounts.google.com/o/oauth2/auth";
    assert.equal(setup.win.webContents.emit("will-navigate", url).defaultPrevented, true);
    assert.equal(setup.opened.at(-1), url);
    assert.deepEqual(setup.win.webContents.windowOpen({ url }), { action: "deny" });
    assert.ok(setup.win.webContents.mainFrame.url.startsWith(FIRST_RUN_URL));
  } finally { setup.cleanup(); }
});

test("renderer stays isolated", async () => {
  const c = await bootClient();
  try {
    const prefs = c.win.options.webPreferences;
    assert.equal(prefs.contextIsolation, true);
    assert.equal(prefs.nodeIntegration, false);
    assert.equal(prefs.nodeIntegrationInSubFrames, false);
    assert.equal(prefs.sandbox, true);
  } finally { c.cleanup(); }
});

// ── Preload exposure ─────────────────────────────────────────────────────────

function runPreload(location, { top = true } = {}) {
  const exposed = {};
  const fake = {
    contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } },
    ipcRenderer: { invoke: async () => ({}) },
  };
  const windowObj = { location };
  windowObj.top = top ? windowObj : {};
  const previous = global.window;
  global.window = windowObj;
  try {
    const preloadPath = require.resolve("./mas-client/preload.cjs");
    delete require.cache[preloadPath];
    withFakeElectron(fake, () => require(preloadPath));
  } finally {
    if (previous === undefined) delete global.window; else global.window = previous;
  }
  return exposed;
}

test("the bridge is exposed only to the packaged first-run page", () => {
  const firstRun = new URL(FIRST_RUN_URL);
  assert.ok(runPreload(firstRun).gpClient);
  assert.equal(runPreload(new URL("https://guardianposse.com/guardianposse-grid/")).gpClient, undefined);
  assert.equal(runPreload(new URL("http://localhost:5173/mas-client/first-run.html")).gpClient, undefined);
  assert.equal(runPreload(firstRun, { top: false }).gpClient, undefined);
});
