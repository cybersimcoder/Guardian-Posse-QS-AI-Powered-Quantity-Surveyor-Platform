import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import {
  createGenerationCounter,
  createOverwatchService,
  fetchPeerCatalog,
  OVERWATCH_LIMITS,
} from "../dist/overwatch.js";

const require = createRequire(import.meta.url);
const cyberOverwatch = require("@workspace/cyber-overwatch");

function processObservation(processes, status = "observed") {
  return { skillId: "host.processes", platform: "linux", status, processes };
}

function listenerObservation(listeners = [], status = "observed") {
  return { skillId: "host.listeners", platform: "linux", status, listeners };
}

function makeService(executeSkill, extra = {}) {
  return createOverwatchService({
    api: cyberOverwatch,
    platform: "linux",
    executeSkill,
    ...extra,
  });
}

test("shared catalog is integrity checked and peer parity uses its canonical SHA-256 checksum", async () => {
  const service = makeService(async () => ({}));
  const catalog = service.getCatalog();
  assert.equal(catalog.schemaVersion, "gp-overwatch-catalog/v1");
  assert.equal(catalog.checksum, cyberOverwatch.checksumCatalog(catalog));
  assert.equal(cyberOverwatch.verifyCatalogIntegrity(catalog), true);

  const parity = service.comparePeerCatalog(catalog);
  assert.equal(parity.parity, true);
  assert.equal(parity.localHash, parity.peerHash);
  assert.match(parity.note, /not.*signature/i);

  const tampered = { ...catalog, checksum: `${"0".repeat(64)}` };
  assert.throws(() => service.comparePeerCatalog(tampered), /checksum/i);
});

test("only exact shared read-only host IDs reach an executor; execution skills have no callable path", async () => {
  const calls = [];
  const service = makeService(async (id) => {
    calls.push(id);
    return processObservation([]);
  });
  await assert.rejects(service.executeReadOnlySkill("defense.stop-process"), /fixed host read-only/);
  await assert.rejects(service.executeReadOnlySkill("host.processes; rm -rf /"), /fixed host read-only/);
  assert.deepEqual(calls, []);

  const result = await service.executeReadOnlySkill("host.processes");
  assert.equal(result.status, "observed");
  assert.deepEqual(calls, ["host.processes"]);
});

test("process inventory overflow and invalid rows are partial and excluded from monitor deltas", async () => {
  const overflowing = makeService(async () => processObservation(Array.from({ length: 200 }, (_, index) => ({
    pid: index + 1,
    parentPid: 1,
    uid: 501,
    command: `process-${index + 1}`,
    platform: "linux",
  }))));
  const overflowResult = await overflowing.executeReadOnlySkill("host.processes");
  assert.equal(overflowResult.status, "partial");
  assert.equal(overflowResult.processes.length, 160);
  assert.match(overflowResult.reason, /200 rows/);

  const listenerOverflow = makeService(async () => ({
    ...listenerObservation(Array.from({ length: 200 }, (_, index) => ({
      protocol: "tcp",
      state: "LISTEN",
      host: "127.0.0.1",
      port: index + 1,
      pid: null,
      process: null,
    }))),
  }));
  const listenerOverflowResult = await listenerOverflow.executeReadOnlySkill("host.listeners");
  assert.equal(listenerOverflowResult.status, "partial");
  assert.equal(listenerOverflowResult.listeners.length, 160);
  assert.match(listenerOverflowResult.reason, /200 rows/);

  const invalid = makeService(async () => processObservation([
    { pid: 1, parentPid: 0, uid: 501, command: "valid", platform: "linux" },
    { pid: "bad", parentPid: 0, uid: 501, command: "invalid", platform: "linux" },
  ]));
  const invalidResult = await invalid.executeReadOnlySkill("host.processes");
  assert.equal(invalidResult.status, "partial");
  assert.equal(invalidResult.processes.length, 1);
  assert.match(invalidResult.reason, /1 invalid process row/);

  let sample = 0;
  let tick;
  const service = makeService(async (id) => {
    if (id === "host.processes") {
      if (sample === 0) return processObservation([
        { pid: 10, parentPid: 1, uid: 501, command: "base", platform: "linux" },
      ]);
      if (sample === 1) return processObservation([
        { pid: 10, parentPid: 1, uid: 501, command: "base", platform: "linux" },
        { pid: "bad", parentPid: 1, uid: 501, command: "discarded", platform: "linux" },
        { pid: 11, parentPid: 1, uid: 501, command: "new", platform: "linux" },
      ]);
      return processObservation([
        { pid: 10, parentPid: 1, uid: 501, command: "base", platform: "linux" },
        { pid: 11, parentPid: 1, uid: 501, command: "new", platform: "linux" },
      ]);
    }
    if (id === "host.listeners") return listenerObservation([]);
    throw new Error("Linux posture should be reported unsupported.");
  }, {
    setIntervalFn(callback) {
      tick = callback;
      return 8;
    },
    clearIntervalFn() {},
  });
  service.startWatch();
  await new Promise(setImmediate);
  sample = 1;
  tick();
  await new Promise(setImmediate);
  assert.equal(service.getWatchStatus().observations.find((item) => item.skillId === "host.processes").status, "partial");
  assert.deepEqual(service.getWatchStatus().changes, []);
  sample = 2;
  tick();
  await new Promise(setImmediate);
  assert.deepEqual(service.getWatchStatus().changes.map((change) => change.type), ["new-process"]);
  service.stopWatch();
});

test("generation tokens reject delayed work after settings change away and back", async () => {
  const generation = createGenerationCounter();
  let release;
  const pending = (async () => {
    const captured = generation.snapshot();
    await new Promise((resolve) => { release = resolve; });
    return generation.isCurrent(captured);
  })();
  generation.advance();
  generation.advance();
  release();
  assert.equal(await pending, false);
  assert.equal(generation.isCurrent(generation.snapshot()), true);
});

test("a local host scan keeps response readiness NOT_READY and listener status does not assume host safety", async () => {
  const service = makeService(async (id) => {
    if (id === "host.processes") return processObservation([]);
    if (id === "host.listeners") return listenerObservation([]);
    throw new Error("Linux posture should not execute.");
  });
  const snapshot = await service.scanLocal();
  assert.equal(snapshot.readiness.status, "NOT_READY");
  assert.equal(snapshot.readiness.ready, false);
  assert.equal(snapshot.readiness.dimensions.signedNodeIdentity.status, "missing");
  assert.equal(snapshot.readiness.dimensions.freshness.status, "missing");
  assert.equal(snapshot.readiness.dimensions.containment.status, "unsupported");
  assert.equal(snapshot.listenerConflicts.hostSafety, "not_assumed");
  assert.match(snapshot.readiness.note, /not signed node identity/i);
});

test("periodic monitoring pins its first sample, reports bounded deltas, and clears the baseline on disable", async () => {
  const tickCallbacks = new Map();
  const cleared = [];
  const updates = [];
  let nextTimer = 1;
  let currentProcesses = [{ pid: 10, parentPid: 1, uid: 501, command: "base", platform: "linux" }];
  let currentListeners = [{
    protocol: "tcp", state: "LISTEN", host: "127.0.0.1", port: 8080, pid: 10, process: "base",
  }];
  const service = makeService(async (id) => {
    if (id === "host.processes") return processObservation(currentProcesses);
    if (id === "host.listeners") return listenerObservation(currentListeners);
    throw new Error("Linux posture should be reported unsupported, not executed.");
  }, {
    setIntervalFn(callback, milliseconds) {
      assert.equal(milliseconds, OVERWATCH_LIMITS.watchIntervalMs);
      const token = nextTimer++;
      tickCallbacks.set(token, callback);
      return token;
    },
    clearIntervalFn(token) {
      cleared.push(token);
      tickCallbacks.delete(token);
    },
    onWatchStatus: (status) => updates.push(status),
  });

  const started = service.startWatch();
  assert.equal(started.enabled, true);
  assert.equal(started.baselineEstablished, false);
  await new Promise(setImmediate);
  assert.equal(service.getWatchStatus().baselineEstablished, true);
  assert.deepEqual(service.getWatchStatus().changes, []);
  assert.match(service.getWatchStatus().reason, /baseline/i);

  currentProcesses = [
    ...currentProcesses,
    { pid: 21, parentPid: 1, uid: 501, command: "new-worker", platform: "linux" },
  ];
  currentListeners = [
    ...currentListeners,
    { protocol: "tcp", state: "LISTEN", host: "0.0.0.0", port: 9090, pid: 21, process: "new-worker" },
  ];
  [...tickCallbacks.values()][0]();
  await new Promise(setImmediate);
  const changed = service.getWatchStatus();
  assert.equal(changed.status, "partial");
  assert.deepEqual(changed.changes.map((change) => change.type), ["new-process", "new-listener"]);
  assert.match(changed.reason, /not attack classifications/i);
  assert.equal("healthy" in changed, false);
  assert.equal("secure" in changed, false);

  const stopped = service.stopWatch();
  assert.equal(stopped.enabled, false);
  assert.equal(stopped.baselineEstablished, false);
  assert.deepEqual(stopped.observations, []);
  assert.deepEqual(stopped.changes, []);
  assert.deepEqual(cleared, [1]);
  assert.ok(updates.length >= 3);
});

test("watch samples are atomic and nonoverlapping; disabling ignores the in-flight result", async () => {
  let unblock;
  let calls = 0;
  let tick;
  const service = makeService(async (id) => {
    calls += 1;
    if (id === "host.processes") {
      await new Promise((resolve) => { unblock = resolve; });
      return processObservation([{ pid: 44, parentPid: 1, uid: 1, command: "late", platform: "linux" }]);
    }
    if (id === "host.listeners") return listenerObservation([]);
    throw new Error("unsupported skill unexpectedly executed");
  }, {
    setIntervalFn(callback) {
      tick = callback;
      return 7;
    },
    clearIntervalFn() {},
  });

  service.startWatch();
  await Promise.resolve();
  assert.equal(calls, 1);
  await assert.rejects(service.scanLocal(), /already in progress/);
  tick();
  assert.equal(calls, 1, "a second timer tick cannot overlap an active sample");
  const stopped = service.stopWatch();
  assert.equal(stopped.baselineEstablished, false);
  unblock();
  await new Promise(setImmediate);
  assert.equal(service.getWatchStatus().enabled, false);
  assert.equal(service.getWatchStatus().baselineEstablished, false);
  assert.deepEqual(service.getWatchStatus().observations, []);
  assert.equal(calls, 1, "stop prevents later skills in the pending scan from executing");
});

test("failed checks and stale samples remain unknown, never healthy or secure", async () => {
  let clock = 100;
  const service = makeService(async () => {
    throw new Error("permission denied");
  }, {
    now: () => clock,
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  service.startWatch();
  await new Promise(setImmediate);
  let status = service.getWatchStatus();
  assert.equal(status.status, "unknown");
  assert.equal(status.baselineEstablished, false);
  assert.match(status.reason, /permission denied/i);
  assert.equal("healthy" in status, false);
  assert.equal("secure" in status, false);
  clock += OVERWATCH_LIMITS.watchStaleAfterMs + 1;
  status = service.getWatchStatus();
  assert.equal(status.status, "unknown");
  assert.equal(status.stale, true);
  service.stopWatch();
});

test("peer catalog refresh is bounded, nonredirecting, and rejects non-HTTPS targets", async () => {
  const service = makeService(async () => ({}));
  let requested;
  const result = await fetchPeerCatalog(
    "https://hub.example/api",
    (peer) => service.comparePeerCatalog(peer),
    async (url, init) => {
      requested = { url: String(url), init };
      return new Response(JSON.stringify(service.getCatalog()), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  );
  assert.equal(result.parity, true);
  assert.equal(requested.url, "https://hub.example/api/spiderclaw/native/overwatch/catalog");
  assert.equal(requested.init.redirect, "error");
  assert.equal(requested.init.method, "GET");

  await assert.rejects(fetchPeerCatalog("http://example.com/api", (peer) => service.comparePeerCatalog(peer)), /configured HTTPS Hub/);
  await assert.rejects(fetchPeerCatalog(
    "https://hub.example/api",
    (peer) => service.comparePeerCatalog(peer),
    async () => new Response("x".repeat(OVERWATCH_LIMITS.peerCatalogResponseLimitBytes + 1), { status: 200 }),
  ), /byte limit/);
});