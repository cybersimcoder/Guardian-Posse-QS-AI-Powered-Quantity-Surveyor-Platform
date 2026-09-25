import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./pi-fleet-agent.mjs", import.meta.url));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-fleet-persistence-"));
process.env.NODE_ENV = "test";
const root = path.join(temp, "state");
const configFile = path.join(temp, "agent.json");
const spool = path.join(root, "spool");
const preloadFile = path.join(temp, "mock-fetch.mjs");
const nodeId = "pi-persistence-test";
const keyId = `${nodeId}-ed25519`;
const { privateKey } = crypto.generateKeyPairSync("ed25519");
const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });
fs.mkdirSync(root, { recursive: true, mode: 0o700 });
fs.writeFileSync(path.join(root, "identity-ed25519.pem"), privateKeyPem, { mode: 0o600 });
fs.mkdirSync(spool, { mode: 0o700 });

const env = { ...process.env, NODE_ENV: "test", PI_FLEET_ROOT: root, PI_FLEET_CONFIG: configFile };
fs.writeFileSync(configFile, JSON.stringify({
  apiBaseUrl: "https://hub.example",
  nodeId,
  keyId,
  role: "sovereign",
  label: "Persistence test Pi",
  enrolled: true,
}) + "\n", { mode: 0o600 });
fs.chmodSync(configFile, 0o600);

fs.writeFileSync(preloadFile, `
import fs from "node:fs";
import crypto from "node:crypto";
const testAgent = await import(${JSON.stringify(script)});
testAgent.enableTestOwnerOverride();
function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
}
globalThis.fetch = async (_url, options) => {
  const bytes = String(options.body);
  fs.writeFileSync(process.env.PI_FLEET_TEST_CAPTURE, bytes);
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
  return new Response(JSON.stringify({
    ok: true,
    receipt: {
      accepted: true, nodeId: receipt.nodeId, epochSeq: receipt.epochSeq,
      verification: {
        status: "verified", method: "Ed25519", keyId: receipt.keyId,
        receiptHash: hash, verifiedAt: new Date().toISOString(),
      },
    },
  }), { status: 200, headers: { "content-type": "application/json" } });
};
`, { mode: 0o600 });

function childSend(label, offline = false) {
  const capture = path.join(temp, `${label}.request.json`);
  return spawnSync(process.execPath, [
    "--import", preloadFile,
    "--input-type=module", "-e",
    `const { sendOnce } = await import(${JSON.stringify(script)}); await sendOnce();`,
  ], {
    env: {
      ...env,
      PI_FLEET_TEST_OFFLINE: String(offline),
      PI_FLEET_TEST_CAPTURE: capture,
    },
    encoding: "utf8",
    timeout: 20_000,
  });
}
function capture(label) {
  return fs.readFileSync(path.join(temp, `${label}.request.json`), "utf8");
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}
try {
  // A network loss persists the receipt before attempting HTTP. A fresh process
  // after simulated restart must submit the exact same bytes.
  const offline = childSend("offline", true);
  assert.notEqual(offline.status, 0, `a dropped connection must be reported: ${offline.stderr}`);
  const queuedFile = path.join(spool, "00000000000000000001.json");
  const persistedBytes = fs.readFileSync(queuedFile, "utf8");
  assert.equal(persistedBytes, capture("offline"));
  const identityBefore = fs.readFileSync(path.join(root, "identity-ed25519.pem"), "utf8");
  const configBeforeRestart = fs.readFileSync(configFile, "utf8");
  assert.equal(fs.existsSync(path.join(root, "chain.json")), false);

  const reconnected = childSend("reconnected");
  assert.equal(reconnected.status, 0, reconnected.stderr);
  assert.equal(capture("reconnected"), persistedBytes, "reconnect must replay byte-for-byte identical receipt JSON");
  assert.equal(fs.existsSync(queuedFile), false, "confirmed receipt should leave the spool");
  assert.equal(fs.readFileSync(path.join(root, "identity-ed25519.pem"), "utf8"), identityBefore);
  assert.equal(fs.readFileSync(configFile, "utf8"), configBeforeRestart);
  const firstState = JSON.parse(fs.readFileSync(path.join(root, "chain.json"), "utf8"));
  assert.equal(firstState.epochSeq, 1);

  const nextHeartbeat = childSend("next-heartbeat");
  assert.equal(nextHeartbeat.status, 0, nextHeartbeat.stderr);
  const secondReceipt = JSON.parse(capture("next-heartbeat"));
  assert.equal(secondReceipt.epochSeq, 2);
  assert.equal(secondReceipt.prevReceiptHash, firstState.receiptHash);

  // Unsafe queued files fail closed and are never removed or normalized.
  const malformedQueue = path.join(spool, "00000000000000000003.json");
  fs.writeFileSync(malformedQueue, "{}\n", { mode: 0o400 });
  const unsafeRetry = childSend();
  assert.notEqual(unsafeRetry.status, 0);
  assert.equal(fs.readFileSync(malformedQueue, "utf8"), "{}\n");
  assert.equal(fs.statSync(malformedQueue).mode & 0o777, 0o400);

  // Capacity is bounded but never enforced by discarding the oldest receipt.
  fs.unlinkSync(malformedQueue);
  for (let sequence = 3; sequence <= 514; sequence += 1) {
    const file = path.join(spool, `${String(sequence).padStart(20, "0")}.json`);
    fs.writeFileSync(file, "pending\n", { mode: 0o600 });
  }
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
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

console.log("Pi fleet persistence and retry tests passed");