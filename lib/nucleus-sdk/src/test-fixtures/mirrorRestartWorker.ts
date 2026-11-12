/**
 * Isolated qualification fixture, never a native installer or production client.
 * All network calls are replaced before any publisher is created.
 */
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { NucleusClient } from "../nucleusClient.js";
import { canonicalFieldEvent } from "../fieldEventWire.js";
import { createFileSequenceStateStore } from "../credentials.js";
import { openTelemetryMirror } from "../telemetryMirrorFiles.js";
import { FileOfflineEventQueueStore } from "../offlineEventQueue.js";

type Payload = Record<string, unknown>;
type Receiver = { events: Record<string, Payload>; calls: { receiver: string; stream: string; payload: Payload }[] };
const [input, role, phase] = process.argv.slice(2);
const phases = ["outage", "both-offline", "recover", "lost-ack", "capacity", "write-failure", "crash", "locked"];
let networkCalls = 0;
globalThis.fetch = async () => { throw Error("Fixture network not configured"); };
async function main() {
  const root = realpathSync(input);
  assert.equal(dirname(root), realpathSync(tmpdir()));
  assert.ok(basename(root).startsWith("gp-mirror-qualified-"));
  assert.ok(["encoder", "decoder"].includes(role)); assert.ok(phases.includes(phase));
  assert.equal(readFileSync(join(root, "FIXTURE_ONLY"), "utf8"), "SYNTHETIC_NO_NATIVE_AUTHORITY");
  const privateKey = crypto.createPrivateKey(readFileSync(join(root, "fixture-signing.pem")));
  const publicKey = crypto.createPublicKey(privateKey);
  const fingerprint = crypto.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
  const identity = { nodeId: `fixture-${role}`, credentialId: `fixture-credential-${role}`, privateKey };
  const receiverPath = join(root, "receiver.json");
  const receiver: Receiver = JSON.parse(readFileSync(receiverPath, "utf8"));
  globalThis.fetch = async (url, init) => {
    networkCalls++;
    const target = String(url);
    const destination = target.startsWith("http://127.0.0.1:18080/api/nucleus/field/") ? "primary" :
      target.startsWith("https://hosted.invalid/api/nucleus/field/") ? "hosted" : null;
    assert.ok(destination, "No real network destination is permitted");
    const stream = target.endsWith("/heartbeat") ? "heartbeat" : "receipt";
    assert.equal(init?.method, "POST"); assert.equal(init?.redirect, "error");
    const payload: Payload = JSON.parse(String(init?.body));
    assert.equal(payload.nodeId, identity.nodeId); assert.equal(payload.credentialId, identity.credentialId);
    assert.ok(crypto.verify(null, Buffer.from(canonicalFieldEvent(stream, payload)), publicKey,
      Buffer.from(String(payload.signature), "base64")));
    assert.ok(!("data" in payload) && !("sessionKey" in payload) && !("privateKey" in payload));
    receiver.calls.push({ receiver: destination!, stream, payload });
    const save = () => writeFileSync(receiverPath, JSON.stringify(receiver), { mode: 0o600 });
    if (phase === "both-offline" || (destination === "hosted" && !["recover", "lost-ack"].includes(phase))) {
      save(); return new Response("synthetic outage", { status: 503 });
    }
    const key = `${destination}:${stream}:${payload.sequence}`;
    const prior = receiver.events[key];
    if (prior) assert.deepEqual(payload, prior, "A replay must preserve the exact signed envelope");
    else {
      const seen = receiver.calls.filter(call => call.receiver === destination && call.stream === stream &&
        receiver.events[`${destination}:${stream}:${call.payload.sequence}`]).map(call => Number(call.payload.sequence));
      const baseline = destination === "primary" ? stream === "heartbeat" ? 7 : 11 : 0;
      assert.equal(payload.sequence, Math.max(baseline, ...seen) + 1);
      receiver.events[key] = payload;
    }
    save();
    if (destination === "hosted" && phase === "lost-ack") throw Error("Synthetic acknowledgement loss after receiver commit");
    return new Response(JSON.stringify(prior
      ? { ok: true, idempotentReplay: true, sequence: payload.sequence, ...(stream === "receipt" ? { receiptId: key } : {}) }
      : stream === "heartbeat" ? { ok: true, acknowledged: new Date().toISOString() }
        : { ok: true, receiptId: key, nodeSignatureVerification: "verified_ed25519" }),
    { headers: { "content-type": "application/json" } });
  };
  const handle = await openTelemetryMirror(join(root, "mirror-config.json"), identity);
  const sequenceStateStore = createFileSequenceStateStore(join(root, "credential-state.json"), identity);
  const mirrorConfig = phase === "write-failure" ? { ...handle.config, store: {
    read: () => handle.config.store.read(),
    writeAtomic: async () => { throw Error("Synthetic mirror persistence failure"); },
  } } : handle.config;
  const client = new NucleusClient({ ...identity, nodeLabel: `SYNTHETIC ${role}`, mode: role as "encoder" | "decoder",
    nucleusApiUrl: "http://127.0.0.1:18080", heartbeatIntervalMs: 30000,
    initialHeartbeatSequence: sequenceStateStore.initialState.heartbeatSequence,
    initialReceiptSequence: sequenceStateStore.initialState.receiptSequence, sequenceStateStore,
    offlineEventQueue: { store: new FileOfflineEventQueueStore(join(root, "primary.enc")),
      key: Buffer.from(readFileSync(join(root, "primary.key"), "utf8"), "hex"), keyVersion: "fixture-v1" },
    telemetryMirror: mirrorConfig });
  let deliveryRejected = false;
  try {
    if (phase === "recover") await client.flushMirror();
    const attempt = async (work: Promise<void>) => { try { await work; } catch { deliveryRejected = true; } };
    await attempt(client.sendHeartbeat());
    if (phase !== "write-failure") await attempt(client.sendReceipt({ type: role === "encoder" ? "ENCODER-CRTA" : "DECODER-VERIFY",
        sourceReceiptId: phase === "recover" ? "fixture-source-next" : "fixture-source-first",
        sessionId: "synthetic-session", chainHead: "a".repeat(64), blockCount: 2, originalBytes: 128 }));
    if (phase === "capacity") await attempt(client.sendReceipt({ type: role === "encoder" ? "ENCODER-CRTA" : "DECODER-VERIFY",
        sourceReceiptId: "fixture-capacity-not-admitted", sessionId: "synthetic-extra", chainHead: "b".repeat(64),
        blockCount: 1, originalBytes: 64 }));
    await client.flushMirror();
    const result = { scope: "SYNTHETIC_PROCESS_REOPEN_NOT_MAC_REBOOT", role, phase, fingerprint,
      durableState: JSON.parse(readFileSync(join(root, "credential-state.json"), "utf8")),
      mirror: client.mirrorStatus(), deliveryRejected, networkCalls };
    if (phase === "crash") {
      // Deliberately bypass close/release in this disposable process only.
      process.stdout.write(JSON.stringify(result) + "\n", () => process.exit(0));
      await new Promise(() => {});
    }
    return result;
  } finally { await client.close(); handle.release(); }
}
main().then(result => { console.log(JSON.stringify(result)); }).catch(error => {
  console.log(JSON.stringify({ scope: "SYNTHETIC_PROCESS_REOPEN_NOT_MAC_REBOOT", role, phase, networkCalls,
    status: error?.code === "EEXIST" ? "FIXTURE_WRITER_LOCK_REFUSED" : "FIXTURE_FAILED",
    reason: error instanceof assert.AssertionError ? error.message : "FIXTURE_PRECONDITION_OR_RUNTIME_FAILED" }));
  process.exitCode = 1;
});
