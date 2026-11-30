import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

const main = fs.readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
const bridge = main.slice(main.indexOf("async function pairSpiderClawReader("), main.indexOf("async function enrollSpiderClaw("));
function harness(overrides = {}) {
  const requests = [], saved = [];
  let current = true;
  const config = { hubEnabled: true, hubUrl: "https://hub.example/api", ...overrides };
  let reply = async () => ({ status: 200, ok: true, json: async () => ({ nodes: [] }) });
  const invoke = async (url, options) => { requests.push({ url: String(url), ...options }); return reply(url, options); };
  const windows = [];
  class BrowserWindow {
    constructor(options) {
      this.options = options; this.webContents = { setWindowOpenHandler() {}, on() {} };
      windows.push(this);
    }
    on() {} isDestroyed() { return false; } focus() {} show() {} close() {} destroy() {}
    async loadURL(url) { this.url = url; }
  }
  const context = vm.createContext({
    URL, AbortSignal, crypto, BrowserWindow, mainWindow: undefined,
    hubConfigGeneration: { snapshot: () => 1, isCurrent: () => current },
    readConfig: async () => ({ ...config }),
    writeConfigValue: async (key, value) => { saved.push([key, value]); },
    normalizeHubApiUrl: value => value,
    isAllowedHubUrl: value => value.startsWith("https:") || value.startsWith("http://127.0.0.1") || value.startsWith("http://localhost"),
    fetch: invoke,
    session: { fromPartition: () => ({ fetch: invoke, clearStorageData: async () => saved.push(["logout"]) }) },
  });
  vm.runInContext(ts.transpileModule(bridge, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  return { context, config, requests, saved, windows, stale: () => { current = false; }, reply: fn => { reply = fn; } };
}
test("roster uses the selected Hub, excludes the Hub row and returns no owner/IP metadata", async () => {
  const h = harness();
  h.reply(async () => ({ status: 200, ok: true, json: async () => ({ nodes: [
    { node_id: "hub", role: "hub" }, null,
    { node_id: "pi1", role: "sovereign", label: "Pi One", status: "online", last_seen: new Date().toISOString(), owner_id: "private", ip_address: "private" },
    { node_id: "pi2", status: "online", last_seen: "invalid" },
  ] }) }));
  const result = await h.context.readPiRoster();
  assert.equal(result.kind, "ok");
  assert.equal(result.pis.length, 2);
  assert.equal(result.pis[0].status, "reporting");
  assert.equal(result.pis[1].status, "waiting");
  assert.equal(h.requests[0].url, "https://hub.example/api/telemetry/nodes");
  assert.doesNotMatch(JSON.stringify(result), /private|ip_address|owner_id/);
});
test("roster requires actual authorization and does not invent nodes on failure", async () => {
  const h = harness();
  h.reply(async () => ({ status: 403 }));
  assert.equal((await h.context.readPiRoster()).kind, "sign-in-needed");
  h.reply(async () => { throw Error("fixture offline"); });
  assert.equal((await h.context.readPiRoster()).kind, "unavailable");
});
test("settings drift discards a completed roster response", async () => {
  const h = harness();
  h.reply(async () => { h.stale(); return { status: 200, ok: true, json: async () => ({ nodes: [] }) }; });
  assert.equal((await h.context.readPiRoster()).kind, "hub-not-connected");
});
test("setup requests a Pi 2 ticket for its generated node and verifies response binding and expiry", async () => {
  const h = harness();
  h.reply(async (_url, options) => ({ status: 201, json: async () => ({
    nodeId: JSON.parse(options.body).nodeId, enrollmentToken: "A".repeat(60), expiresAt: new Date(Date.now() + 60000).toISOString(),
  }) }));
  const result = await h.context.createPiSetupCode();
  assert.equal(result.kind, "ready");
  assert.match(result.nodeId, /^pi-[a-f0-9]{8}$/);
  assert.equal(h.requests[0].url.endsWith("/api/telemetry/pi2/bootstrap-tokens"), true);
  h.reply(async () => ({ status: 201, json: async () => ({ nodeId: "other", enrollmentToken: "A".repeat(60), expiresAt: "2000-01-01" }) }));
  assert.equal((await h.context.createPiSetupCode()).kind, "unavailable");
});
test("reader pairing stays loopback-only and persists only the observation-reader credential", async () => {
  const cloud = harness();
  assert.equal((await cloud.context.pairSpiderClawReader(false)).kind, "hub-not-local");
  assert.equal(cloud.requests.length, 0);
  const h = harness({ hubUrl: "http://127.0.0.1:18080/api" });
  h.reply(async () => ({ status: 201, json: async () => ({ credential: "A".repeat(43), credentialType: "observation-reader", expiresAt: new Date(Date.now() + 60000).toISOString() }) }));
  assert.equal((await h.context.pairSpiderClawReader(false)).kind, "connected");
  assert.deepEqual(h.saved, [["SPIDERCLAW_OBSERVATION_READ_TOKEN", "A".repeat(43)]]);
  assert.equal(h.requests[0].headers["X-SpiderClaw-Pairing"], "jacob");
});
test("hosted sign-in has a sandboxed separate cookie partition and no preload", async () => {
  const h = harness();
  assert.equal((await h.context.openPiSignIn()).kind, "opened");
  const options = h.windows[0].options.webPreferences;
  assert.equal(options.partition, "persist:jacob-hub-signin");
  assert.equal(options.nodeIntegration, false);
  assert.equal(options.sandbox, true);
  assert.equal(options.contextIsolation, true);
  assert.equal(options.preload, undefined);
  assert.equal(h.windows[0].url, "https://hub.example/");
});
test("pairing cannot persist a reader credential after settings change during response decoding", async () => {
  const h = harness({ hubUrl: "http://127.0.0.1:18080/api" });
  h.reply(async () => ({ status: 201, json: async () => {
    h.stale();
    return { credential: "A".repeat(43), credentialType: "observation-reader" };
  } }));
  assert.equal((await h.context.pairSpiderClawReader(false)).kind, "settings-changed");
  assert.deepEqual(h.saved, []);
});
test("an older Hub without finite reader expiry cannot be presented as a compatible paired feed", async () => {
  const h = harness({ hubUrl: "http://127.0.0.1:18080/api" });
  h.reply(async () => ({ status: 201, json: async () => ({ credential: "A".repeat(43), credentialType: "observation-reader" }) }));
  assert.equal((await h.context.pairSpiderClawReader(false)).kind, "hub-not-ready");
  assert.deepEqual(h.saved, []);
});
