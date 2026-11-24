import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const catalog = require("@workspace/cyber-overwatch").CATALOG;

function createRendererHarness(agent, options = {}) {
  const nodes = new Map();
  const timers = { intervals: [], timeouts: [] };
  let nextTimer = 1;
  const currentTime = () => options.now?.() ?? Date.now();
  class HarnessDate extends Date {
    static now() {
      return currentTime();
    }
  }
  class MockElement {
    constructor(id) {
      this.id = id;
      this.textContent = "";
      this.innerHTML = "";
      this.value = "";
      this.disabled = false;
      this.dataset = {};
      this.className = "";
      this.listeners = new Map();
      this.classList = { add() {}, remove() {} };
    }

    addEventListener(name, callback) {
      this.listeners.set(name, callback);
    }

    querySelector() {
      return null;
    }

    querySelectorAll() {
      return [];
    }

    focus() {}
    replaceChildren() {}
  }
  const document = {
    activeElement: null,
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new MockElement(id));
      return nodes.get(id);
    },
    querySelectorAll() {
      return [];
    },
  };
  const context = vm.createContext({
    document,
    lsoaAgent: agent,
    setInterval: (callback, milliseconds) => {
      const timer = { id: nextTimer++, callback, milliseconds };
      timers.intervals.push(timer);
      return timer.id;
    },
    setTimeout: (callback, milliseconds) => {
      const timer = { id: nextTimer++, callback, milliseconds, cleared: false };
      timers.timeouts.push(timer);
      return timer.id;
    },
    clearTimeout: (id) => {
      const timer = timers.timeouts.find((entry) => entry.id === id);
      if (timer) timer.cleared = true;
    },
    Date: HarnessDate,
    Option: class {},
    URL,
    Blob,
    console,
  });
  vm.runInContext(fs.readFileSync(new URL("../src-renderer/app.js", import.meta.url), "utf8"), context);
  return { nodes, document, timers };
}

function createMinimalAgent(overrides = {}) {
  let config = {
    model: "local-model",
    ollamaBaseUrl: "http://127.0.0.1:11434",
    configPath: "~/.lsoa/config.env",
    sessionIdHint: "session…",
    regulationPackVersion: "v1",
    regulationPackHash: "abc123",
    hubUrl: "",
    hubEnabled: false,
    approvedModel: null,
  };
  let watchEnabled = false;
  const watchStatus = () => ({
    enabled: watchEnabled,
    status: watchEnabled ? "waiting" : "disabled",
    stale: false,
    lastRunAt: null,
    baselineEstablished: false,
    observations: [],
    changes: [],
    reason: watchEnabled ? "First sample establishes a baseline only." : "Passive monitoring is off.",
  });
  const agent = {
    getConfig: async () => config,
    getStatus: async () => ({
      ollama: { reachable: false, modelAvailable: false, models: [], error: "offline" },
      hubConnected: false,
      localOnly: true,
      hubLastError: "",
      evidenceCount: 0,
      evidenceValid: true,
    }),
    getEvidence: async () => [],
    getAppInfo: async () => ({ version: "0.1.0", platform: "linux" }),
    getTrainingStatus: async () => ({ selected: {}, phase: "idle", message: "", progress: {}, plan: null }),
    getOverwatchCatalog: async () => catalog,
    getOverwatchWatchStatus: async () => watchStatus(),
    scanOverwatch: async () => ({ observations: [] }),
    runOverwatchSkill: async () => ({ skillId: "host.processes", status: "observed" }),
    setOverwatchWatch: async (enabled) => {
      watchEnabled = enabled;
      return watchStatus();
    },
    refreshOverwatchPeerCatalog: async () => ({
      parity: true,
      localHash: "a".repeat(64),
      peerHash: "a".repeat(64),
      fetchedAt: new Date().toISOString(),
      note: "checksum comparison only",
    }),
    disconnectHub: async () => {
      config = { ...config, hubEnabled: false, hubUrl: "" };
      return { ok: true };
    },
    ...overrides,
  };
  return {
    agent,
    setConfig(next) {
      config = next;
    },
  };
}

test("Jacob keeps service health separate from receipt delivery and expires old observations", async () => {
  const fixture = createMinimalAgent({
    checkConfiguredHub: async () => ({
      status: "unknown", checkedAt: new Date().toISOString(),
      signals: { dns: "passed", connection: "passed", tls: "passed", health: "unknown" },
    }),
    getEvidence: async () => [
      { seq: 1, relayStatus: "queued", instruction: "<unsafe>", chainHash: "a".repeat(64) },
      { seq: 2, relayStatus: "delivered", instruction: "test", chainHash: "b".repeat(64) },
    ],
  });
  fixture.setConfig({ ...(await fixture.agent.getConfig()), hubEnabled: true, hubUrl: "https://hub.example.test/api" });
  const { nodes, timers } = createRendererHarness(fixture.agent);
  await new Promise(setImmediate);
  await nodes.get("overwatch-hub-health").listeners.get("click")();
  const output = nodes.get("overwatch-hub-health-result");
  assert.match(output.textContent, /Hub health wasn’t verified.*TLS: passed.*Health response: inconclusive/);
  assert.match(output.textContent, /not a signed receipt/);
  assert.match(nodes.get("evidence-list").innerHTML, /Waiting for Hub acknowledgement/);
  assert.match(nodes.get("evidence-list").innerHTML, /Hub acknowledged receipt metadata/);
  assert.match(nodes.get("evidence-list").innerHTML, /Technical details/);
  assert.doesNotMatch(nodes.get("evidence-list").innerHTML, /<unsafe>/);
  timers.timeouts.find((entry) => entry.milliseconds === 60_000).callback();
  assert.match(output.textContent, /result is stale/);
});

test("Action Deck does not claim a receipt on a missing or failed native confirmation", async () => {
  const unavailable = createRendererHarness(createMinimalAgent().agent);
  assert.match(unavailable.nodes.get("slack-dry-run-status").textContent, /native governance runtime is required/);
  assert.equal(unavailable.nodes.get("slack-dry-run").listeners.has("click"), false);
  let fail = false;
  const { nodes } = createRendererHarness(createMinimalAgent({
    recordSlackDryRun: async (...args) => {
      assert.deepEqual(args, []);
      if (fail) throw Error("denied");
      return { actionId: "local-action", recordedAt: "2026-11-21T12:00:00Z", chainHash: "a".repeat(64) };
    },
  }).agent);
  const record = nodes.get("slack-dry-run").listeners.get("click");
  await record();
  assert.match(nodes.get("slack-dry-run-status").textContent, /recorded on this device.*No Slack message was sent/);
  assert.match(nodes.get("slack-dry-run-reference").textContent, /local-action/);
  fail = true;
  await record();
  assert.equal(nodes.get("slack-dry-run-receipt").hidden, true);
  assert.match(nodes.get("slack-dry-run-status").textContent, /No completed dry-run receipt was confirmed/);
});

test("mock renderer displays shared catalog, opt-in monitor state, and observed results without Electron GUI", async () => {
  let watchEnabled = false;
  const observation = {
    skillId: "host.processes",
    platform: "linux",
    status: "observed",
    processes: [{ pid: 101, parentPid: 1, uid: 1000, command: "local-agent", platform: "linux" }],
  };
  const readiness = {
    status: "NOT_READY",
    dimensions: {
      signedNodeIdentity: { status: "missing" },
      freshness: { status: "missing" },
      hostAcceptance: { status: "missing" },
    },
  };
  const watchStatus = () => ({
    enabled: watchEnabled,
    status: watchEnabled ? "waiting" : "disabled",
    stale: false,
    lastRunAt: null,
    baselineEstablished: false,
    observations: [],
    changes: [],
    reason: watchEnabled ? "First sample establishes a baseline only." : "Passive monitoring is off.",
  });
  const agent = {
    getConfig: async () => ({
      model: "local-model",
      ollamaBaseUrl: "http://127.0.0.1:11434",
      configPath: "~/.lsoa/config.env",
      sessionIdHint: "session…",
      regulationPackVersion: "v1",
      regulationPackHash: "abc123",
      hubUrl: "",
      hubEnabled: false,
      approvedModel: null,
    }),
    getStatus: async () => ({
      ollama: { reachable: false, modelAvailable: false, models: [], error: "offline" },
      hubConnected: false,
      localOnly: true,
      hubLastError: "",
      evidenceCount: 0,
      evidenceValid: true,
    }),
    getEvidence: async () => [],
    getAppInfo: async () => ({ version: "0.1.0", platform: "linux" }),
    getTrainingStatus: async () => ({ selected: {}, phase: "idle", message: "", progress: {}, plan: null }),
    getOverwatchCatalog: async () => catalog,
    getOverwatchWatchStatus: async () => watchStatus(),
    scanOverwatch: async () => ({
      catalog,
      catalogHash: catalog.checksum,
      observations: [observation],
      readiness,
      listenerConflicts: {
        status: "uncertain",
        conflicts: [],
        hostSafety: "not_assumed",
      },
      observedAt: new Date().toISOString(),
    }),
    setOverwatchWatch: async (enabled) => {
      watchEnabled = enabled;
      return watchStatus();
    },
  };

  const { nodes } = createRendererHarness(agent);
  await new Promise(setImmediate);
  assert.match(nodes.get("overwatch-catalog").innerHTML, /host\.processes/);
  assert.match(nodes.get("overwatch-catalog").innerHTML, /defense\.stop-process/);
  assert.match(nodes.get("overwatch-catalog").innerHTML, /no executor available/);
  assert.equal(nodes.get("overwatch-watch-enable").disabled, false);
  assert.equal(nodes.get("overwatch-peer-refresh").disabled, true);

  await nodes.get("overwatch-scan").listeners.get("click")();
  assert.match(nodes.get("overwatch-observations").innerHTML, /host\.processes/);
  assert.match(nodes.get("overwatch-observations").innerHTML, /local-agent \(PID 101\)/);
  assert.match(nodes.get("overwatch-readiness").textContent, /NOT_READY/);
  assert.match(nodes.get("overwatch-listener-comparison").textContent, /host safety not_assumed/);

  await nodes.get("overwatch-watch-enable").listeners.get("click")();
  await new Promise(setImmediate);
  assert.equal(watchEnabled, true);
  assert.match(nodes.get("overwatch-state").textContent, /watch on/);
  assert.match(nodes.get("overwatch-message").textContent, /First sample is baseline only/);
});

test("late manual scans are rejected across watch stop and manual observations expire after 65 seconds", async () => {
  let now = 1_000_000;
  let resolveScan;
  const fixture = createMinimalAgent({
    scanOverwatch: () => new Promise((resolve) => { resolveScan = resolve; }),
  });
  const { nodes, timers } = createRendererHarness(fixture.agent, { now: () => now });
  await new Promise(setImmediate);

  const pendingScan = nodes.get("overwatch-scan").listeners.get("click")();
  assert.equal(typeof resolveScan, "function");
  nodes.get("overwatch-watch-enable").listeners.get("click")();
  await new Promise(setImmediate);
  nodes.get("overwatch-watch-disable").listeners.get("click")();
  await new Promise(setImmediate);

  resolveScan({
    observations: [{
      skillId: "host.processes",
      platform: "linux",
      status: "observed",
      processes: [{ pid: 101, parentPid: 1, uid: 1000, command: "late-result", platform: "linux" }],
    }],
  });
  await pendingScan;
  assert.doesNotMatch(nodes.get("overwatch-observations").innerHTML, /late-result/);

  fixture.agent.scanOverwatch = async () => ({
    observations: [{
      skillId: "host.processes",
      platform: "linux",
      status: "observed",
      processes: [{ pid: 202, parentPid: 1, uid: 1000, command: "expires", platform: "linux" }],
    }],
  });
  await nodes.get("overwatch-scan").listeners.get("click")();
  assert.match(nodes.get("overwatch-observations").innerHTML, /expires/);
  const expiry = timers.timeouts.filter((timer) => !timer.cleared).at(-1);
  assert.equal(expiry.milliseconds, 65_000);
  now += 65_000;
  expiry.callback();
  assert.doesNotMatch(nodes.get("overwatch-observations").innerHTML, /expires/);
  assert.match(nodes.get("overwatch-message").textContent, /expired after 65 seconds/);

  fixture.agent.scanOverwatch = async () => ({
    observedAt: new Date(now - 66_000).toISOString(),
    observations: [{
      skillId: "host.processes",
      platform: "linux",
      status: "observed",
      processes: [{ pid: 303, parentPid: 1, uid: 1000, command: "already-stale", platform: "linux" }],
    }],
  });
  await nodes.get("overwatch-scan").listeners.get("click")();
  assert.doesNotMatch(nodes.get("overwatch-observations").innerHTML, /already-stale/);
  assert.match(nodes.get("overwatch-message").textContent, /response is stale/);
});

test("pending peer parity is invalidated when Hub configuration changes", async () => {
  let resolvePeer;
  const fixture = createMinimalAgent({
    refreshOverwatchPeerCatalog: () => new Promise((resolve) => { resolvePeer = resolve; }),
  });
  fixture.setConfig({
    model: "local-model",
    ollamaBaseUrl: "http://127.0.0.1:11434",
    configPath: "~/.lsoa/config.env",
    sessionIdHint: "session…",
    regulationPackVersion: "v1",
    regulationPackHash: "abc123",
    hubUrl: "https://hub.example",
    hubEnabled: true,
    approvedModel: null,
  });
  const { nodes } = createRendererHarness(fixture.agent);
  await new Promise(setImmediate);

  const pendingPeer = nodes.get("overwatch-peer-refresh").listeners.get("click")();
  assert.equal(typeof resolvePeer, "function");
  await nodes.get("hub-disconnect").listeners.get("click")();
  resolvePeer({
    parity: true,
    localHash: "b".repeat(64),
    peerHash: "b".repeat(64),
    fetchedAt: new Date().toISOString(),
    note: "old request",
  });
  await pendingPeer;
  assert.match(nodes.get("overwatch-peer-result").textContent, /invalidated/);
  assert.doesNotMatch(nodes.get("overwatch-peer-result").textContent, /b{64}/);
});