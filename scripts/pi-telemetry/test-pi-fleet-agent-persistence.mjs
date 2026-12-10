import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./pi-fleet-agent.mjs", import.meta.url));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-fleet-persistence-"));
process.env.NODE_ENV = "test";
const root = path.join(temp, "state");
const configFile = path.join(temp, "agent.json");
const spool = path.join(root, "spool");
const hostDirectory = path.join(temp, "passive");
const hostReport = path.join(hostDirectory, "measurements.json");
const preloadFile = path.join(temp, "mock-fetch.mjs");
const nodeId = "pi-persistence-test";
const keyId = `${nodeId}-ed25519`;
// Independent, bounded fixture decoder. This runs in a synthetic test process;
// it is not evidence of a physical Pi or Mac Hub round trip.
function restoreTelemetry(payload) {
  const wire = payload.nucleusTelemetry;
  if (!wire) return payload;
  const input = Buffer.from(wire.packed, "base64");
  if (!Number.isSafeInteger(wire.originalBytes) || wire.originalBytes < 1 || wire.originalBytes > 262144)
    throw Error("fixture output bound");
  const out = Buffer.alloc(wire.originalBytes);
  let i = 0, n = 0;
  if (wire.strategy === "raw-passthrough") {
    if (input.length !== out.length) throw Error("fixture raw length");
    input.copy(out); n = input.length;
  } else if (wire.strategy === "packed") {
    while (i < input.length) {
      if (n >= out.length) throw Error("fixture output bound");
      if (input[i] !== 254) { out[n++] = input[i++]; continue; }
      if (i + 2 >= input.length) throw Error("fixture truncated token");
      const offset = (input[i + 1] << 8) | input[i + 2]; i += 3;
      if (!offset) { out[n++] = 254; continue; }
      const length = input[i++];
      if (!Number.isInteger(length) || length < 3 || offset > n || n + length > out.length) throw Error("fixture reference");
      for (let k = 0; k < length; k++) { out[n] = out[n - offset]; n++; }
    }
  } else throw Error("fixture strategy");
  if (n !== out.length || crypto.createHash("sha256").update(out).digest("hex") !== wire.originalSha256)
    throw Error("fixture restoration mismatch");
  return JSON.parse(out.toString("utf8"));
}
const { privateKey } = crypto.generateKeyPairSync("ed25519");
const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });
fs.mkdirSync(root, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(root, "identity-ed25519.pem"), privateKeyPem, { mode: 0o600 });
fs.mkdirSync(spool, { mode: 0o700 });
fs.mkdirSync(hostDirectory, { mode: 0o700 });
fs.writeFileSync(hostReport, JSON.stringify({
  schemaVersion: 1, source: "local_host_diagnostics", observedAt: new Date().toISOString(),
  host: {
    uptimeSeconds: 3600, memory: { totalBytes: 4096, freeBytes: 1024 },
    rootFilesystem: { totalBytes: 8192, availableBytes: 4096 },
    thermalZone0: { valueC: 40 },
    interfaces: { trafficSource: "local_kernel_interface_counters_since_boot",
      names: [{ name: "eth0", rxBytes: 1000, txBytes: 2000 }] },
  },
  neighbourObservation: { entries: [{ ip: "192.0.2.1" }] },
}) + "\n", { mode: 0o600 });
const surveyDir = path.join(root, "marssim-survey");
fs.mkdirSync(surveyDir, { mode: 0o700 });
const surveyHash = "c".repeat(64);
fs.writeFileSync(path.join(surveyDir, "measurements.json"), JSON.stringify({
  schemaVersion: 1, surveyUnitId: "SU-1", nuclide: "Cs-137", unit: "dpm/100cm2",
  source: { method: "operator_imported_json", sha256: surveyHash },
  instrument: {
    manufacturer: "Field Meter", model: "Model A", serial: "SER-1",
    calibrationRecordId: "CAL-1", calibratedAt: "2026-09-01T00:00:00Z",
    calibrationValidUntil: "2026-10-01T00:00:00Z",
  },
  readings: [
    ...[10, 11, 12].map(value => ({ kind: "reference", value, recordedAt: "2026-09-28T12:00:00Z" })),
    ...[13, 14, 15].map(value => ({ kind: "survey", value, recordedAt: "2026-09-28T12:01:00Z" })),
  ],
}) + "\n", { mode: 0o600 });

const env = { ...process.env, NODE_ENV: "test", PI_FLEET_ROOT: root,
  PI_FLEET_CONFIG: configFile, PI_FLEET_HOST_REPORT: hostReport };
fs.writeFileSync(configFile, JSON.stringify({
  apiBaseUrl: "https://hub.example",
  nodeId,
  keyId,
  role: "sovereign",
  label: "Persistence test Pi",
  enrolled: true,
  includeHostDiagnostics: true,
}) + "\n", { mode: 0o600 });
fs.chmodSync(configFile, 0o600);

fs.writeFileSync(preloadFile, `
import fs from "node:fs";
import crypto from "node:crypto";
const restoreTelemetry = ${restoreTelemetry.toString()};
const testAgent = await import(${JSON.stringify(script)});
testAgent.enableTestOwnerOverride();
if (process.env.PI_FLEET_TEST_CRASH_BEFORE_SPOOL_UNLINK === "true") {
  const unlinkSync = fs.unlinkSync;
  fs.unlinkSync = function (file, ...args) {
    if (String(file).startsWith(process.env.PI_FLEET_ROOT + "/spool/")) process.exit(86);
    return unlinkSync.call(this, file, ...args);
  };
}
if (process.env.PI_FLEET_TEST_KILL_AFTER_LOCK_CREATE) {
  const symlinkSync = fs.symlinkSync;
  fs.symlinkSync = function (target, file, ...args) {
    const result = symlinkSync.call(this, target, file, ...args);
    const name = String(file);
    const lockKind = name.endsWith("/sendOnce.lock") ? "send" :
      name.endsWith("/sendOnce.lock-recovery") ? "recovery" : "";
    if (lockKind === process.env.PI_FLEET_TEST_KILL_AFTER_LOCK_CREATE) {
      process.kill(process.pid, "SIGKILL");
    }
    return result;
  };
}
function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
}
globalThis.fetch = async (_url, options) => {
  const bytes = String(options.body);
  fs.writeFileSync(process.env.PI_FLEET_TEST_CAPTURE, bytes);
  if (process.env.PI_FLEET_TEST_DELAY_MS) {
    await new Promise(resolve => setTimeout(resolve, Number(process.env.PI_FLEET_TEST_DELAY_MS)));
  }
  if (process.env.PI_FLEET_TEST_OFFLINE === "true") {
    return new Response(JSON.stringify({ error: "temporarily unavailable" }), {
      status: 503, headers: { "content-type": "application/json" },
    });
  }
  const receipt = JSON.parse(bytes);
  const payload = canonicalJson({
    algorithm: receipt.algorithm, epochSeq: receipt.epochSeq,
    formatVersion: receipt.formatVersion, issuedAt: receipt.issuedAt,
    keyId: receipt.keyId, nodeId: receipt.nodeId, payload: receipt.payload,
    prevReceiptHash: receipt.prevReceiptHash,
  });
  const hash = crypto.createHash("sha256").update("GP-PI-RECEIPT-v1\\0").update(payload).digest("hex");
  const response = {
    ok: true,
    receipt: {
      accepted: true, nodeId: receipt.nodeId, epochSeq: receipt.epochSeq,
      verification: {
        status: "verified", method: "Ed25519", keyId: receipt.keyId,
        receiptHash: hash, verifiedAt: new Date().toISOString(),
      },
    },
  };
  if (receipt.payload.nucleusTelemetry) {
    restoreTelemetry(receipt.payload);
    const wire = receipt.payload.nucleusTelemetry;
    response.receipt.nucleusCompression = {
      status: "verified-lossless", profile: wire.profile, encoderNodeId: receipt.nodeId,
      originalSha256: wire.originalSha256, restoredSha256: wire.originalSha256,
      decoderPlatform: "darwin", decoderArch: "arm64",
    };
    const mode = process.env.PI_FLEET_TEST_COMPRESSION_REPLY;
    if (mode === "wrong-hash") response.receipt.nucleusCompression.restoredSha256 = "0".repeat(64);
    if (mode === "missing") delete response.receipt.nucleusCompression;
    if (mode === "wrong-host") response.receipt.nucleusCompression.decoderPlatform = "linux";
  }
  if (process.env.PI_FLEET_TEST_SERVER_MISMATCH === "true") {
    response.receipt.nodeId = "different-node";
  }
  return new Response(JSON.stringify(response), {
    status: 200, headers: { "content-type": "application/json" },
  });
};
`, { mode: 0o600 });

function childOptions(label, options = {}) {
  const capture = path.join(temp, `${label}.request.json`);
  return {
    capture,
    env: {
      ...env,
      PI_FLEET_TEST_OFFLINE: String(options.offline ?? false),
      PI_FLEET_TEST_CAPTURE: capture,
      PI_FLEET_TEST_DELAY_MS: String(options.delayMs ?? ""),
      PI_FLEET_TEST_CRASH_BEFORE_SPOOL_UNLINK: String(options.crashBeforeSpoolUnlink ?? false),
      PI_FLEET_TEST_SERVER_MISMATCH: String(options.serverMismatch ?? false),
      PI_FLEET_TEST_COMPRESSION_REPLY: String(options.compressionReply ?? ""),
      PI_FLEET_TEST_KILL_AFTER_LOCK_CREATE: String(options.killAfterLockCreate ?? ""),
    },
  };
}
function childSend(label, options = {}) {
  if (typeof options === "boolean") options = { offline: options };
  const child = childOptions(label, options);
  return spawnSync(process.execPath, [
    "--import", preloadFile,
    "--input-type=module", "-e",
    `const { sendOnce } = await import(${JSON.stringify(script)}); await sendOnce();`,
  ], { env: child.env, encoding: "utf8", timeout: 20_000 });
}
function startChild(label, options = {}) {
  const child = childOptions(label, options);
  const childProcess = spawn(process.execPath, [
    "--import", preloadFile,
    "--input-type=module", "-e",
    `const { sendOnce } = await import(${JSON.stringify(script)}); await sendOnce();`,
  ], { env: child.env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  childProcess.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
  childProcess.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
  return {
    capture: child.capture,
    process: childProcess,
    done: new Promise(resolve => childProcess.on("close", (status, signal) =>
      resolve({ status, signal, stdout, stderr }))),
  };
}
function capture(label) {
  return fs.readFileSync(path.join(temp, `${label}.request.json`), "utf8");
}
async function waitForFile(file) {
  const deadline = Date.now() + 5_000;
  while (!fs.existsSync(file) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(fs.existsSync(file), true, `timed out waiting for ${file}`);
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}
function receiptHash(receipt) {
  return crypto.createHash("sha256").update("GP-PI-RECEIPT-v1\0").update(canonicalJson({
    algorithm: receipt.algorithm,
    epochSeq: receipt.epochSeq,
    formatVersion: receipt.formatVersion,
    issuedAt: receipt.issuedAt,
    keyId: receipt.keyId,
    nodeId: receipt.nodeId,
    payload: receipt.payload,
    prevReceiptHash: receipt.prevReceiptHash,
  })).digest("hex");
}
try {
  // A live legacy PID without start-time metadata could be a reused PID. Fail
  // closed with operator guidance instead of waiting on an ambiguous lock.
  const ambiguousLock = path.join(root, "sendOnce.lock");
  fs.symlinkSync(JSON.stringify({ pid: process.pid, token: "ambiguous-legacy-owner" }), ambiguousLock);
  const ambiguousResult = childSend("ambiguous-lock-owner");
  assert.notEqual(ambiguousResult.status, 0);
  assert.match(ambiguousResult.stderr, /cannot safely recover .*inspect its owner/);
  assert.equal(fs.lstatSync(ambiguousLock).isSymbolicLink(), true);
  fs.unlinkSync(ambiguousLock);

  // Lock ownership is published atomically with creation. Kill immediately
  // after the path exists to exercise the formerly ownerless O_EXCL window.
  const killedWithSendLock = childSend("crash-after-send-lock-create", {
    killAfterLockCreate: "send",
  });
  assert.equal(killedWithSendLock.signal, "SIGKILL");
  assert.equal(fs.lstatSync(path.join(root, "sendOnce.lock")).isSymbolicLink(), true);
  const recoveredSendLock = childSend("recover-send-lock-create", { offline: true });
  assert.notEqual(recoveredSendLock.status, 0);
  assert.match(recoveredSendLock.stderr, /HTTP 503/);

  // Likewise kill a stale-lock reaper just after it publishes its recovery
  // claim. A subsequent invocation must reclaim that abandoned claim and finish.
  fs.symlinkSync(JSON.stringify({ pid: 2_000_000_000, token: "dead-send-owner" }),
    path.join(root, "sendOnce.lock"));
  const killedWithRecoveryLock = childSend("crash-after-recovery-lock-create", {
    killAfterLockCreate: "recovery",
  });
  assert.equal(killedWithRecoveryLock.signal, "SIGKILL");
  assert.equal(fs.lstatSync(path.join(root, "sendOnce.lock-recovery")).isSymbolicLink(), true);
  const recoveredRecoveryLock = childSend("recover-recovery-lock-create", { offline: true });
  assert.notEqual(recoveredRecoveryLock.status, 0);
  assert.match(recoveredRecoveryLock.stderr, /HTTP 503/);
  assert.equal(fs.existsSync(path.join(root, "sendOnce.lock-recovery")), false);

  // A network loss persists the receipt before attempting HTTP. A fresh process
  // after simulated restart must submit the exact same bytes.
  const offline = childSend("offline", true);
  assert.notEqual(offline.status, 0, `a dropped connection must be reported: ${offline.stderr}`);
  const queuedFile = path.join(spool, "00000000000000000001.json");
  const persistedBytes = fs.readFileSync(queuedFile, "utf8");
  assert.equal(persistedBytes, capture("offline"));
  const hostReceipt = JSON.parse(persistedBytes);
  const restoredOwnTelemetry = restoreTelemetry(hostReceipt.payload);
  assert.equal(restoredOwnTelemetry.hostDiagnostics.host.memory.totalBytes, 4096);
  assert.equal(restoredOwnTelemetry.hostDiagnostics.host.interfaces.names[0].rxBytes, 1000);
  assert.equal(restoredOwnTelemetry.hostDiagnostics.neighbourObservation, undefined);
  assert.equal(restoredOwnTelemetry.sourceNodeObservation.source, "agent-host-os-observation");
  assert.equal(hostReceipt.payload.nucleusTelemetry.encoder, "source-node");
  assert.equal(hostReceipt.payload.hostDiagnostics, undefined, "self-observations travel encoded, not duplicated raw");
  assert.equal(persistedBytes.includes("192.0.2.1"), false);
  assert.equal(hostReceipt.payload.calculatorMeasurements.source.sha256, surveyHash);
  const identityBefore = fs.readFileSync(path.join(root, "identity-ed25519.pem"), "utf8");
  const configBeforeRestart = fs.readFileSync(configFile, "utf8");
  assert.equal(fs.existsSync(path.join(root, "chain.json")), false);
  for (const compressionReply of ["wrong-hash", "missing", "wrong-host"]) {
    const rejected = childSend(`compression-${compressionReply}`, { compressionReply });
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /Mac Hub did not confirm exact restoration/);
    assert.equal(fs.readFileSync(queuedFile, "utf8"), persistedBytes);
    assert.equal(fs.existsSync(path.join(root, "chain.json")), false);
  }

  const reconnected = childSend("reconnected");
  assert.equal(reconnected.status, 0, reconnected.stderr);
  assert.equal(capture("reconnected"), persistedBytes, "reconnect must replay byte-for-byte identical receipt JSON");
  assert.equal(fs.existsSync(queuedFile), false, "confirmed receipt should leave the spool");
  assert.equal(fs.readFileSync(path.join(root, "identity-ed25519.pem"), "utf8"), identityBefore);
  assert.equal(fs.readFileSync(configFile, "utf8"), configBeforeRestart);
  const firstState = JSON.parse(fs.readFileSync(path.join(root, "chain.json"), "utf8"));
  assert.equal(firstState.epochSeq, 1);
  assert.equal(firstState.lastSurveyDigest, surveyHash);
  assert.equal(firstState.lastAcceptedHeartbeat.nucleusCompression.status, "verified-lossless");

  const nextHeartbeat = childSend("next-heartbeat");
  assert.equal(nextHeartbeat.status, 0, nextHeartbeat.stderr);
  const secondReceipt = JSON.parse(capture("next-heartbeat"));
  assert.equal(secondReceipt.payload.calculatorMeasurements, undefined, "an acknowledged survey import must not be repeatedly sent");
  assert.equal(secondReceipt.epochSeq, 2);
  assert.equal(secondReceipt.prevReceiptHash, firstState.receiptHash);

  // Concurrent processes serialize the entire sequence allocation, POST,
  // state acknowledgement, and spool cleanup under the shared lock.
  const concurrentFirst = startChild("concurrent-first", { delayMs: 300 });
  await waitForFile(concurrentFirst.capture);
  const concurrentSecond = startChild("concurrent-second");
  const [firstExit, secondExit] = await Promise.all([
    concurrentFirst.done, concurrentSecond.done,
  ]);
  assert.equal(firstExit.status, 0, firstExit.stderr);
  assert.equal(secondExit.status, 0, secondExit.stderr);
  const concurrentReceiptOne = JSON.parse(capture("concurrent-first"));
  const concurrentReceiptTwo = JSON.parse(capture("concurrent-second"));
  assert.equal(concurrentReceiptOne.epochSeq, 3);
  assert.equal(concurrentReceiptTwo.epochSeq, 4);
  assert.equal(concurrentReceiptOne.prevReceiptHash, receiptHash(secondReceipt));
  assert.equal(concurrentReceiptTwo.prevReceiptHash, receiptHash(concurrentReceiptOne));
  assert.equal(fs.readdirSync(spool).length, 0);

  // A crash after durable acknowledgement but before queue removal leaves the
  // exact bytes available for the server's idempotent receipt replay.
  const crashed = childSend("crash-after-state", { crashBeforeSpoolUnlink: true });
  assert.equal(crashed.status, 86, crashed.stderr);
  const crashQueue = path.join(spool, "00000000000000000005.json");
  const crashReceiptBytes = fs.readFileSync(crashQueue, "utf8");
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "chain.json"), "utf8")).epochSeq, 5);
  const replayAfterCrash = childSend("replay-after-state");
  assert.equal(replayAfterCrash.status, 0, replayAfterCrash.stderr);
  assert.equal(capture("replay-after-state"), crashReceiptBytes);
  assert.equal(fs.existsSync(crashQueue), false);

  // A success response for a different identity is not an acknowledgement:
  // leave its receipt queued and replay it unchanged on a valid response.
  const mismatch = childSend("server-mismatch", { serverMismatch: true });
  assert.notEqual(mismatch.status, 0);
  const mismatchQueue = path.join(spool, "00000000000000000006.json");
  const mismatchBytes = fs.readFileSync(mismatchQueue, "utf8");
  const mismatchRetry = childSend("server-mismatch-retry");
  assert.equal(mismatchRetry.status, 0, mismatchRetry.stderr);
  assert.equal(capture("server-mismatch-retry"), mismatchBytes);
  assert.equal(fs.existsSync(mismatchQueue), false);

  // Unsafe queued files fail closed and are never removed or normalized.
  const malformedQueue = path.join(spool, "00000000000000000007.json");
  fs.writeFileSync(malformedQueue, "{}\n", { mode: 0o400 });
  const unsafeRetry = childSend();
  assert.notEqual(unsafeRetry.status, 0);
  assert.equal(fs.readFileSync(malformedQueue, "utf8"), "{}\n");
  assert.equal(fs.statSync(malformedQueue).mode & 0o777, 0o400);

  // Capacity is bounded but never enforced by discarding the oldest receipt.
  fs.unlinkSync(malformedQueue);
  for (let sequence = 7; sequence <= 518; sequence += 1) {
    const file = path.join(spool, `${String(sequence).padStart(20, "0")}.json`);
    fs.writeFileSync(file, "pending\n", { mode: 0o600 });
  }
  process.env.PI_FLEET_ROOT = root;
  process.env.PI_FLEET_CONFIG = configFile;
  const capacityAgent = await import("./pi-fleet-agent.mjs?capacity-test");
  capacityAgent.enableTestOwnerOverride();
  const { assertSpoolCapacity, MAX_SPOOL_RECEIPTS, SpoolCapacityError } = capacityAgent;
  assert.equal(MAX_SPOOL_RECEIPTS, 512);
  assert.throws(() => assertSpoolCapacity(spool), error =>
    error instanceof SpoolCapacityError && /no heartbeat was discarded/.test(error.message));
  assert.equal(fs.readdirSync(spool).length, 512);

  const retryAgent = await import("./pi-fleet-agent.mjs?backoff-test");
  retryAgent.enableTestOwnerOverride();
  const {
    HEARTBEAT_INTERVAL_MS, MAX_RETRY_DELAY_MS, MIN_RETRY_DELAY_MS,
    retryDelayMs, runLoop,
  } = retryAgent;
  const networkError = Object.assign(new Error("offline"), { code: "ECONNREFUSED" });
  assert.equal(retryDelayMs(networkError, 1), MIN_RETRY_DELAY_MS);
  assert.equal(retryDelayMs(networkError, 2), MIN_RETRY_DELAY_MS * 2);
  assert.equal(retryDelayMs(networkError, 99), MAX_RETRY_DELAY_MS);
  assert.equal(retryDelayMs(new Error("bad config"), 1), HEARTBEAT_INTERVAL_MS);
  const observedDelays = [];
  let sends = 0;
  let stop = false;
  await runLoop({
    send: async () => {
      sends += 1;
      if (sends <= 2) throw networkError;
    },
    sleep: async delay => {
      observedDelays.push(delay);
      if (observedDelays.length === 3) stop = true;
    },
    log: () => {},
    shouldStop: () => stop,
  });
  assert.deepEqual(observedDelays, [MIN_RETRY_DELAY_MS, MIN_RETRY_DELAY_MS * 2, HEARTBEAT_INTERVAL_MS]);
  // Diagnostic state survives a separate process restart without altering keys
  // or the configured Hub. A rejected response is not a network outage.
  const rejected = Object.assign(new Error("private peer text must not be retained"), {
    name: "ApiResponseError", status: 401,
  });
  assert.equal(retryAgent.deliveryFailure(rejected).category, "authentication_rejected");
  assert.equal(retryAgent.deliveryFailure(networkError).category, "transport_unavailable");
  let failedOnce = false;
  await retryAgent.runLoop({
    send: async () => { throw rejected; },
    sleep: async () => { failedOnce = true; },
    shouldStop: () => failedOnce,
    log: () => {},
  });
  const retainedDelivery = spawnSync(process.execPath, ["--import", preloadFile,
    "--input-type=module", "-e",
    `const a = await import(${JSON.stringify(script)}); console.log(JSON.stringify(a.identityStatus()));`,
  ], { env, encoding: "utf8", timeout: 20_000 });
  assert.equal(retainedDelivery.status, 0, retainedDelivery.stderr);
  const statusAfterRestart = JSON.parse(retainedDelivery.stdout);
  assert.equal(statusAfterRestart.lastDeliveryObservation.category, "authentication_rejected");
  assert.equal(statusAfterRestart.lastDeliveryObservation.httpStatus, 401);
  assert.equal(statusAfterRestart.lastDeliveryObservation.outcome, "retry_scheduled");
  assert.equal(statusAfterRestart.configuredDestination, "https://hub.example/");
  assert.match(statusAfterRestart.installedAgentSha256, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(statusAfterRestart).includes("private peer text"), false);
  assert.equal(fs.readFileSync(path.join(root, "identity-ed25519.pem"), "utf8"), identityBefore);
  assert.equal(fs.readFileSync(configFile, "utf8"), configBeforeRestart);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

console.log("Pi fleet persistence and retry tests passed");