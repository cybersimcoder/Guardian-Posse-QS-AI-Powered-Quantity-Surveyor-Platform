import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { observerBinding, observerBoundToHub } = require("../dist/observer-binding.js");
const { pairRemoteObserver, remoteObserverApi, revokeRemoteObserver, REMOTE_OBSERVER_SUFFIX } = require("../dist/remote-observer.js");

const main = fs.readFileSync(new URL("../src-main/main.ts", import.meta.url), "utf8");
const bridge = main.slice(main.indexOf("let observerPairingBusy ="), main.indexOf("async function enrollSpiderClaw("));
function harness(overrides = {}) {
  const requests = [], saved = [], approvals = [];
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
    observerBinding, observerBoundToHub, pairRemoteObserver, remoteObserverApi, revokeRemoteObserver, REMOTE_OBSERVER_SUFFIX,
    confirmControl: async message => { approvals.push(message); },
    hubConfigGeneration: { snapshot: () => 1, isCurrent: () => current },
    readConfig: async () => ({ ...config }),
    writeConfigValue: async (key, value) => { saved.push([key, value]); },
    writeConfigValues: async (values, expected) => {
      if (expected && (!config.hubEnabled || config.hubUrl !== expected.hubUrl ||
          config.spiderClawObservationReadToken !== expected.spiderClawObservationReadToken ||
          config.spiderClawObservationReadBinding !== expected.spiderClawObservationReadBinding)) {
        throw Error("Reader settings changed");
      }
      assert.deepEqual(JSON.parse(JSON.stringify(expected)), config);
      saved.push(...Object.entries(values));
    },
    normalizeHubApiUrl: value => value,
    isAllowedHubUrl: value => value.startsWith("https:") || value.startsWith("http://127.0.0.1") || value.startsWith("http://localhost"),
    fetch: invoke,
    session: { fromPartition: () => ({ fetch: invoke, clearStorageData: async () => saved.push(["logout"]) }) },
  });
  vm.runInContext(ts.transpileModule(bridge, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  context.saveRemoteReader = async (token, hubId, api) => saved.push({ token, hubId, api });
  return { context, config, requests, saved, approvals, windows, stale: () => { current = false; }, reply: fn => { reply = fn; } };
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
const fleetFixture = (overrides = {}) => {
  const now = new Date().toISOString();
  return { capturedAt: now, freshnessSeconds: 150, nodes: [{
    nodeId: "pi2-synthetic", keyId: "public-key-fixture", role: "pentest-pi", status: "online",
    lastIssuedAt: now, lastReceivedAt: now, lastVerifiedAt: now,
    receiptHash: "a".repeat(64), epochSeq: 17,
    payload: { health: { cpuTempC: 48, memoryPercent: 35, diskPercent: 101, uptime: 0,
      privateAddress: "SECRET-FIXTURE", rawLog: "SECRET-FIXTURE" } },
    ownerId: "SECRET-FIXTURE", ip_address: "SECRET-FIXTURE", ...overrides,
  }] };
};
test("desktop reads the owner-scoped signed fleet with bounded health and no private source metadata", async () => {
  const h = harness();
  h.reply(async url => ({ status: 200, ok: true, json: async () =>
    url.includes("/signed-fleet/") ? fleetFixture() : { nodes: [] } }));
  const result = await h.context.readPiRoster();
  assert.equal(result.fleet.kind, "ok");
  assert.equal(result.fleet.nodes[0].status, "reporting");
  assert.equal(result.fleet.nodes[0].health.cpuTempC, 48);
  assert.equal(result.fleet.nodes[0].health.uptime, 0);
  assert.equal(result.fleet.nodes[0].health.diskPercent, undefined);
  assert.doesNotMatch(JSON.stringify(result), /SECRET-FIXTURE|ownerId|ip_address|rawLog/);
  assert.ok(h.requests.some(r => r.url === "https://hub.example/api/telemetry/signed-fleet/mine"));
  assert.ok(h.requests.every(r => r.redirect === "error"));
});
test("fresh arrivals cannot make delayed, incomplete or revoked signed evidence appear live", async () => {
  for (const [overrides, expected] of [
    [{ lastIssuedAt: "2020-01-01T00:00:00Z" }, "stale"],
    [{ lastReceivedAt: "2020-01-01T00:00:00Z" }, "stale"],
    [{ lastVerifiedAt: null }, "unknown"],
    [{ receiptHash: "not-a-hash" }, "unknown"],
    [{ status: "revoked" }, "revoked"],
    [{ status: "enrolled", lastVerifiedAt: null }, "waiting"],
    [{ lastIssuedAt: "2099-01-01T00:00:00Z" }, "stale"],
  ]) {
    const h = harness();
    h.reply(async url => ({ status: 200, ok: true, json: async () =>
      url.includes("/signed-fleet/") ? fleetFixture(overrides) : { nodes: [] } }));
    const result = await h.context.readPiRoster();
    assert.equal(result.fleet.nodes[0].status, expected);
  }
});
test("the local fleet must provide local-Hub custody and never falls back to a cloud or global fleet", async () => {
  const h = harness({ hubUrl: "http://127.0.0.1:18080/api" });
  let localProof = false;
  h.reply(async url => ({ status: 200, ok: true, json: async () => url.includes("/signed-fleet/")
    ? { ...fleetFixture(), ...(localProof ? { evidenceClass: "hub_accepted_signed_telemetry",
      hub: { source: "local_hub_verified_receipt_database" } } : {}) } : { nodes: [] } }));
  assert.equal((await h.context.readPiRoster()).fleet.kind, "unavailable");
  localProof = true;
  assert.equal((await h.context.readPiRoster()).fleet.kind, "ok");
  assert.ok(h.requests.some(r => r.url.endsWith("/telemetry/hub-local/signed-fleet/mine")));
  assert.ok(h.requests.every(r => r.url.startsWith("http://127.0.0.1:18080/") && !r.url.endsWith("/global")));
});
test("signed fleet and ordinary presence fail independently and malformed signed data is not an empty fleet", async () => {
  const h = harness();
  h.reply(async url => url.includes("/signed-fleet/")
    ? { status: 200, ok: true, json: async () => fleetFixture() } : { status: 500, ok: false });
  const partial = await h.context.readPiRoster();
  assert.equal(partial.kind, "ok");
  assert.equal(partial.presenceKind, "unavailable");
  assert.equal(partial.fleet.nodes.length, 1);
  for (const body of [{ nodes: [] }, { ...fleetFixture(), nodes: [null] }, { ...fleetFixture(), freshnessSeconds: -1 }]) {
    h.reply(async url => ({ status: 200, ok: true, json: async () => url.includes("/signed-fleet/") ? body : { nodes: [] } }));
    assert.equal((await h.context.readPiRoster()).fleet.kind, "unavailable");
  }
});
test("signing out discards signed fleet reads started under the previous session", async () => {
  const h = harness();
  let finish;
  h.reply(async url => url.includes("/signed-fleet/") ? new Promise(resolve => { finish = resolve; })
    : { status: 200, ok: true, json: async () => ({ nodes: [] }) });
  const pending = h.context.readPiRoster();
  await new Promise(resolve => setImmediate(resolve));
  await h.context.signOutPis();
  finish({ status: 200, ok: true, json: async () => fleetFixture() });
  assert.equal((await pending).kind, "sign-in-needed");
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
  assert.deepEqual(h.saved, [
    ["SPIDERCLAW_OBSERVATION_READ_TOKEN", "A".repeat(43)],
    ["SPIDERCLAW_OBSERVATION_READ_BINDING", observerBinding(h.config.hubUrl, "A".repeat(43))],
    ["SPIDERCLAW_REMOTE_OBSERVATION_HUB_ID", ""],
  ]);
  assert.equal(h.requests[0].headers["X-SpiderClaw-Pairing"], "jacob");
});
test("a refused local disconnect preserves the retained reader for recovery review", async () => {
  const api = "http://127.0.0.1:18080/api";
  const token = "B".repeat(43);
  const h = harness({ hubUrl: api, spiderClawObservationReadToken: token,
    spiderClawObservationReadBinding: observerBinding(api, token) });
  h.reply(async () => ({ status: 401 }));
  assert.equal((await h.context.pairSpiderClawReader(true)).kind, "pairing-review-required");
  assert.deepEqual(h.saved, []);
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

test("explicit remote approval names the destination and returns no credential through IPC", async () => {
  const h = harness();
  h.reply(async url => Response.json(url.endsWith("/challenge") ? {
    challenge: "A".repeat(43), api: h.config.hubUrl, hubId: "fixture-hub", expiresAt: new Date(Date.now() + 119000).toISOString(),
  } : { credential: "C".repeat(43), credentialType: "remote-observation-reader-v1", api: h.config.hubUrl,
    hubId: "fixture-hub", expiresAt: new Date(Date.now() + 3599000).toISOString() }, { status: 201 }));
  const result = await h.context.remoteSpiderClawReader();
  assert.equal(result.kind, "connected");
  assert.doesNotMatch(JSON.stringify(result), /credential|token|CCCC/);
  assert.equal(h.approvals.length, 1);
  assert.match(h.approvals[0], /https:\/\/hub.example\/api/);
  assert.match(h.approvals[0], /No commands, pentesting, customer documents or CUI/);
  assert.deepEqual(h.saved, [{ token: "C".repeat(43), hubId: "fixture-hub", api: h.config.hubUrl }]);
  assert.equal(h.requests.length, 2);
});

test("remote approval does not adopt unbound saved keys or perform network requests after cancellation", async () => {
  const h = harness({ spiderClawObservationReadToken: "R".repeat(43) });
  assert.equal((await h.context.remoteSpiderClawReader()).kind, "pairing-review-required");
  assert.equal(h.requests.length, 0);
  assert.equal(h.saved.length, 0);
  const cancelled = harness();
  cancelled.context.confirmControl = async () => { throw Error("cancelled"); };
  assert.equal((await cancelled.context.remoteSpiderClawReader()).kind, "unavailable");
  assert.equal(cancelled.requests.length, 0);
});

test("settings changes discard remote pairing and revoke its newly issued orphan credential", async () => {
  const h = harness();
  h.reply(async url => {
    if (url.endsWith("/reader")) return new Response(null, { status: 204 });
    if (url.endsWith("/redeem")) h.stale();
    return Response.json(url.endsWith("/challenge") ? {
      challenge: "A".repeat(43), api: h.config.hubUrl, hubId: "fixture-hub", expiresAt: new Date(Date.now() + 119000).toISOString(),
    } : { credential: "C".repeat(43), credentialType: "remote-observation-reader-v1", api: h.config.hubUrl,
      hubId: "fixture-hub", expiresAt: new Date(Date.now() + 3599000).toISOString() }, { status: 201 });
  });
  // Cleanup uses independent fetch, not the browser's cookie-session fetch.
  h.context.revokeRemoteObserver = async (api, credential) => {
    assert.equal(api, h.config.hubUrl); assert.equal(credential, "C".repeat(43));
    h.saved.push(["orphan-revoked"]); return true;
  };
  assert.equal((await h.context.remoteSpiderClawReader()).kind, "settings-changed");
  assert.deepEqual(h.saved, [["orphan-revoked"]]);
});

test("lost initial response preserves an empty account and never deletes or adopts the Hub reader", async () => {
  const h = harness({ hubUrl: "http://127.0.0.1:18080/api" });
  h.reply(async () => { throw Error("first response lost after Hub issued reader"); });
  assert.equal((await h.context.pairSpiderClawReader(false)).kind, "unavailable");
  h.reply(async () => ({ status: 409 }));
  assert.equal((await h.context.pairSpiderClawReader(false)).kind, "already-paired");
  assert.deepEqual(h.saved, []);
  assert.equal((await h.context.pairSpiderClawReader(true)).kind, "disconnected");
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests.every(r => r.method === "POST" && !r.headers.Authorization), true);
});
